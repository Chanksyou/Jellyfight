// The Saltlings: one flock of small pale waders that goes about as one body, a hand or two over the ground, and lives where the player looks. They harm nobody and nothing harms them.
//
//   down     they lie along a pool's edge or on open salt like a scatter of grain, heads to the wind, and feed: a peck or two, and a run goes through them all from one side
//   the lift the jelly, a bug or a hard landing comes near: those by it run, then go up, and the rest after them in a wave from that side
//   up       they pour over the picture after a leader no one sees (`G`), each `aft` m behind it and off to its own side, so a turn runs back through them; the sheet they fly in twists and
//            folds as it goes, and a roll passes down it (`rolls`): dark backs, then pale bellies in the moon. They part round the jelly, the bugs and the line from the camera to either, and close behind
//   away     out of the picture they are nowhere: a few seconds later they come in from outside it (`enter`), and they always leave by its edge
//   the Pin  now and then a small quick hunter stoops through them. They burst round it and close up tight. It never gets one
//
// Costs: 2 draws (them and the Pin; their shade), 23 triangles each. Everything is in typed arrays: nothing is made while it plays but the place of a sound.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { CELL, HALF, N, PLAY, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './shore-horizon.js';
import { CLEAR } from './mire-wood.js';
import { SHORE_PLANTS } from './shore-plants.js';
import { upload } from './batch.js';

const { sin, cos, min, max, abs, atan2, exp, sqrt, PI, floor } = Math, TAU = PI * 2;
const clamp = (x, a, b) => min(b, max(a, x)), wrap = (a) => a - TAU * floor((a + PI) / TAU), ease = (rate, dt) => 1 - exp(-rate * dt), hypot = (a, b, c = 0, d = 0) => sqrt(a * a + b * b + c * c + d * d);      // (Math.hypot is many times slower)
const mid = (i) => (i + 0.5) * CELL - HALF, col = (x) => clamp(floor((x + HALF) / CELL), 0, N - 1), square = (x, z) => col(z) * N + col(x);

const DOWN = 0, UP = 1, IN = 2;                       // what a bird is doing: on its feet, flying, coming down
const EACH = 12, STEP = 0.02, TRAIL = 256;            // numbers a bird; m from one mark on the leader's trail to the next, and how many are kept
const PACE = 0.56, WILD = LOOK.nums('shore-wild-pace', [0.5])[0];                                    // m/s they fly at, by their own clock; and how fast that clock goes (`update`)
const LONG = 0.43, WIDE = 0.22, THICK = 0.075;        // the sheet they fly in (m): along, across, and how far its edges rise and dip
const PATCH = [0.27, 0.135];                          // half the length and breadth of the ground they settle on (m)
const ROOM = { jelly: 0.19, bug: 0.13, pin: 0.12 };   // m they leave round each in the air
const BIG_FIGHT = 1.7;                                // an Elite or a Boss as near as this to the jelly, or to the middle of the picture (m): the flock goes
const FAR = [4.5, 6.5];                               // m from the jelly: from here on they are drawn smaller, and here they are too far off to see (looking along the ground nothing else would ever end the picture)
const THREATS = 9;                                    // the jelly, the Pin and the nearest bugs

// --- one of them, 1 long from bill to tail, facing +z, its left to +x: its wings out, and where each corner of a wing lies when it is shut (aShut)
const ROOT = 0.06, WRIST = 0.4;
function birdShape() {
  const at = [], shut = [], how = [], nor = [], index = [];      // how: which side's wing (0: none), how pale it is over and under
  const put = (p, s, over, under, n = [0, 1, 0], q = p) => { at.push(...p); shut.push(...q); how.push(s, over, under); nor.push(...n); return at.length / 3 - 1; };
  const ring = (z, w, h, pale) => [put([w, 0, z], 0, pale + 0.3, 1, [0.9, 0.35, 0]), put([0, h, z], 0, pale, pale, [0, 1, 0.1]), put([-w, 0, z], 0, pale + 0.3, 1, [-0.9, 0.35, 0])];
  const face = put([0, 0.02, 0.41], 0, 0.45, 0.8, [0, 0.4, 0.9]), head = ring(0.31, 0.056, 0.075, 0.12), breast = ring(0.08, 0.105, 0.09, 0), tail = [put([0.06, 0.015, -0.42], 0, 0.75, 0.9), put([-0.06, 0.015, -0.42], 0, 0.75, 0.9)];
  const [hl, ht, hr] = head, [bl, bt, br] = breast, [tl, tr] = tail;
  index.push(face, hl, ht, face, ht, hr, face, hr, hl, hl, bl, bt, hl, bt, ht, ht, bt, br, ht, br, hr, hr, br, bl, hr, bl, hl, bl, tl, bt, tl, tr, bt, bt, tr, br, bl, br, tr, bl, tr, tl);
  index.push(put([0.017, 0.012, 0.38], 0, -0.9, -0.9), put([0, 0, 0.6], 0, -1, -1), put([-0.017, 0.012, 0.38], 0, -0.9, -0.9));      // its bill
  for (const s of [1, -1]) {
    const a = put([s * ROOT, 0.03, 0.17], s, 0, 0.8, undefined, [s * 0.07, 0.07, 0.13]), b = put([s * WRIST, 0.03, 0.26], s, -0.25, 0.75, undefined, [s * 0.108, 0.045, 0.1]), c = put([s * 0.9, 0.03, -0.1], s, -0.9, 0.15, undefined, [s * 0.02, 0.05, -0.52]);
    const d = put([s * (WRIST + 0.02), 0.03, -0.08], s, 0.95, 1, undefined, [s * 0.085, 0.075, -0.22]), e = put([s * ROOT, 0.03, -0.15], s, 0.3, 0.9, undefined, [s * 0.015, 0.1, -0.12]);
    index.push(...(s > 0 ? [a, b, d, a, d, e, b, c, d] : [a, d, b, a, e, d, b, d, c]));
  }
  const g = new THREE.InstancedBufferGeometry(), F = (v) => new THREE.Float32BufferAttribute(v, 3); g.setAttribute('position', F(at)); g.setAttribute('normal', F(nor)); g.setAttribute('aShut', F(shut)); g.setAttribute('aHow', F(how)); g.setIndex(index);
  return g;
}

const HEAD = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aAt, aRot, aDo;      // where, how big · turned, tipped up, rolled, its own number (2: the Pin) · its wings' beat (rad), how wide, how far shut, how far its feet are off the ground (m)
${SHARED}`;
const VERTEX = /* glsl */`
${HEAD}
uniform sampler2D uPaint; uniform vec3 uBack, uBelly, uTip, uPin;
attribute vec3 aShut, aHow; varying vec3 vAt, vN, vOver, vUnder; varying vec3 vOn;
void spin(inout vec2 a, float r) { float s = sin(r), c = cos(r); a = vec2(a.x * c - a.y * s, a.x * s + a.y * c); }
vec3 tone(float k) { return k < 0.0 ? mix(uBack, uTip, -k) : mix(uBack, uBelly, k); }
void main() {
  vec3 p = position, n = normal; float s = aHow.x, pin = step(2.0, aRot.w), own = fract(aRot.w);
  if (s != 0.0) {
    // a wing: out to the wrist, and the hand beyond it a little behind in the beat, drawn in on the way up
    float up = aDo.y * sin(aDo.x) + 0.1, hand = aDo.y * 1.3 * sin(aDo.x - 0.8) + 0.04, a = min(abs(p.x), ${WRIST.toFixed(2)}) - ${ROOT.toFixed(2)}, b = max(0.0, abs(p.x) - ${WRIST.toFixed(2)}) * mix(1.0, 0.9, pin), bends = max(0.0, cos(aDo.x)) * aDo.y;
    p = vec3(s * (${ROOT.toFixed(2)} + a * cos(up) + b * cos(hand)), p.y + a * sin(up) + b * sin(hand), p.z * mix(1.0, 0.72, pin) - b * (0.3 * bends + 0.35 * pin));
    n = normalize(vec3(-s * sin(b > 0.05 ? hand : up) * 0.55, 1.0, 0.0)); p = mix(p, aShut, aDo.z); n = normalize(mix(n, vec3(s * 0.5, 1.0, 0.0), aDo.z));
  }
  p *= aAt.w; spin(p.xy, aRot.z); spin(n.xy, aRot.z); spin(p.zy, aRot.y); spin(n.zy, aRot.y); spin(p.zx, aRot.x); spin(n.zx, aRot.x); p += aAt.xyz;
  vec2 m = onMap(p.xz); vAt = p; vN = n; float shade = 0.9 + 0.2 * own; vOver = mix(tone(aHow.y), uPin, pin * 0.8) * shade; vUnder = mix(tone(aHow.z), uPin, pin * 0.35) * shade;
  vOn = vec3(texture2D(uPaint, m).g * smoothstep(0.2, 0.02, aDo.w), mistAt(p, max(0.0, aDo.w), texture2D(uGlowMap, m).a), aDo.w);
  vec4 mvPosition = viewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vAt, vN, vOver, vUnder; varying vec3 vOn; uniform float uFlockLight;
${SHARED}
${SKY}
void main() {
  #include <logdepthbuf_fragment>
  ${CLEAR}
  vec3 eye = cameraPosition - vAt, n = normalize(vN); float far = length(eye); eye /= far; bool over = gl_FrontFacing; if (dot(n, eye) < 0.0) n = -n;
  vec3 col = over ? vOver : vUnder, j = uJ + vec3(0.0, 0.05, 0.0) - vAt; float d = dot(j, j), m = dot(n, uMoonDir), open_ = 1.0 - 0.8 * vOn.x;
  // the moon on what is turned to it, some of it through a thin wing, and a soft flash off feathers that lie just so
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight + uMoon * open_ * (max(0.0, m * 0.85 + 0.15) + 0.3 * max(0.0, -m)) + uJellyColor * uJellyLight / (d + uJellySoft.x * 2.0) * (0.3 + 0.5 * max(0.0, dot(j, n) / sqrt(d + 1e-6)));
  col = col * L * uFlockLight + uMoon * open_ * col * 0.55 * pow(max(0.0, dot(n, normalize(eye + uMoonDir))), 10.0);
  col = mix(col, mistLit(vec3(0.0)), vOn.y); gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// the shade of each: a small soft smudge, under it on the ground and a little off it, down the moon's light, when it flies. (Not so far off as the low moon would throw it: it has to be seen to be theirs)
const SHADE_VERTEX = /* glsl */`
${HEAD}
uniform highp sampler2D uLand; varying vec2 vQ; varying float vDark;
void main() {
  float up = max(0.0, aDo.w), s = sin(aRot.x), c = cos(aRot.x), big = aAt.w * (0.9 + up * 5.0), wide = mix(1.0, 0.55, aDo.z); vec2 q = vec2(position.x * wide, position.y) * big, w = aAt.xz + vec2(q.x * c + q.y * s, q.y * c - q.x * s) - normalize(uMoonDir.xz) * (up * 0.35 + aAt.w * 0.12);
  vec2 land = texture2D(uLand, onMap(w)).rg; vec4 mvPosition = viewMatrix * vec4(w.x, max(land.r, land.g) + 0.002, w.y, 1.0); vQ = position.xy; vDark = mix(0.7, 0.1, smoothstep(0.0, 0.1, up)) * smoothstep(0.55, 0.2, up) * (1.0 - hazeAt(-mvPosition.z)); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
  vFragDepth -= 0.012;      // (it lies on the salt, however that is bent)
  #endif
}`;
const SHADE_FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec2 vQ; varying float vDark;
void main() {
  #include <logdepthbuf_fragment>
  float r = dot(vQ, vQ); if (r > 1.0) discard; gl_FragColor = vec4(0.012, 0.016, 0.03, vDark * (1.0 - r) * (1.0 - r));
}`;

export function buildFlock(ctx) { return new Flock(ctx); }

class Flock {
  constructor(ctx) {
    this.ctx = ctx; this.land = ctx.land; this.random = rng(ctx.seed + 977); const [many, size] = LOOK.nums('shore-flock', [190, 0.015]), all = this.all = many; this.size = size; this.many = many;
    const F = (w = 1) => new Float32Array(all * w);
    this.x = F(); this.y = F(); this.z = F(); this.vx = F(); this.vy = F(); this.vz = F(); this.yaw = F(); this.tip = F(); this.roll = F(); this.beat = F(); this.wide = F(); this.shut = F(); this.feet = F();
    this.px = F(); this.py = F(); this.pz = F();                      // how the others push it
    this.a = F(); this.b = F();                                       // its place in the sheet: 1 the front .. -1 the back, 1 the left .. -1 the right; the place it likes is (A, B)
    this.A = F(); this.B = F(); this.own = F(); this.big = F();
    this.gx = F(); this.gz = F(); this.when = F().fill(1e9);          // where it comes down; and when it goes up, or down
    this.run = F(); this.go = F(); this.way = F(); this.peck = F();   // on its feet: s left of a run (below 0: s since), how fast, which way; and where in a peck it is
    this.doing = new Uint8Array(all);
    for (let i = 0; i < all; i++) {      // (a lobed blob, evenly filled, each a little out of line)
      const t = i * 2.39996, r = sqrt((i + 0.5) / all), k = r * (0.86 + 0.16 * sin(2 * t + 1) + 0.1 * sin(3 * t + 2.2)); this.A[i] = this.a[i] = k * cos(t) + 0.09 * (this.random() - 0.5); this.B[i] = this.b[i] = k * sin(t) + 0.09 * (this.random() - 0.5);
      this.own[i] = this.random(); this.big[i] = size * (0.9 + 0.2 * this.random()); this.beat[i] = this.random() * TAU;
    }
    this.G = { x: 0, z: 0, yaw: 0, turn: 0, v: PACE, up: 0.14, far: 0 }; this.trail = new Float64Array(TRAIL * 4);     // the leader; and where it has been: x, z, how high over what stands there, which way
    this.F = { x: 0, z: 0, rx: 1, rz: 0, fx: 0, fz: 1, w: 0.7, h: 0.5, vx: 0, vz: 0 };                                 // the picture on the ground: its middle, its right and its way ahead, half its size (m), and how fast it moves
    this.goals = new Float64Array(8); this.stops = 0; this.goal = 0; this.spot = { x: 0, z: 0, ax: 1, az: 0 }; this.to = { x: 0, z: 0 };
    this.threats = Array.from({ length: THREATS }, () => ({ who: null, kind: '', d: 0, x: 0, y: 0, z: 0, r: 0, lx: 0, lz: 0 })); this.rolls = Array.from({ length: 4 }, () => ({ at: 9, side: 1, far: 0 })); this.nextRoll = 0; this.close = [];
    this.pin = { on: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, roll: 0, beat: 0, past: false, wait: 30 };
    this.t = this.frame = this.slow = this.rolling = this.landing = this.tight = this.pass = this.from = this.round = 0; this.grip = 1;      // (grip: how wide the sheet is spread)
    this.passed = false; this.stat = { lifts: 0, landings: 0, entries: 0, stoops: 0 }; this.survey(); this.make();
    bus.on('land', ({ pos, drop }) => this.startle(pos.x, pos.z, 0.22 + min(0.4, drop * 2.5), drop)); bus.on('impact', ({ pos, size: s = 0.05 }) => this.startle(pos.x, pos.z, 0.2 + min(0.3, s * 2), 0.3));
    this.sleep();
  }
  sleep() { this.fresh = 3; this.state = 'away'; this.clock = 0; this.wait = 9; this.pin.on = false; this.pin.wait = 24 + 20 * this.random(); }
  reset() { this.sleep(); }

  // --- the land as they know it: how high they must fly to clear what stands there (`roof`), what is too tall to go over (`tall`, soft at its edges), and where they can stand (`open`)
  survey() {
    const { land, ctx } = this, { at, level } = land, up = new Float32Array(N * N), wall = new Float32Array(N * N), v = [0, 1, 2].map(() => new THREE.Vector3()), lift = (x, z, y) => { const k = square(x, z); up[k] = max(up[k], y - land.H[k]); };
    for (const m of ctx.solids) {
      m.updateMatrixWorld(true); const { position: p, index = m.geometry.index } = m.geometry.attributes;
      for (let t = 0, n = index ? index.count : p.count; t < n; t += 3) {
        for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(p, index ? index.getX(t + k) : t + k).applyMatrix4(m.matrixWorld); const [a, b, c] = v, q = Math.ceil(max(a.distanceTo(b), a.distanceTo(c), b.distanceTo(c)) / CELL * 1.5) || 1; if (q > 60) continue;
        for (let i = 0; i <= q; i++) for (let j = 0; j <= q - i; j++) { const g = i / q, h = j / q, o = 1 - g - h; lift(a.x * g + b.x * h + c.x * o, a.z * g + b.z * h + c.z * o, a.y * g + b.y * h + c.y * o); }
      }
    }
    for (const s of ctx.spikes) lift(s.x, s.z, s.y + s.r);
    const tops = Float32Array.from(up, (h, k) => { wall[k] = h > 0.26 ? 1 : 0; return max(land.H[k], land.W[k]) + min(h, 0.22); });
    const soften = (map, q, how) => { const out = new Float32Array(N * N), line = new Float32Array(N * N); for (const [from, to, s] of [[map, line, 1], [line, out, N]]) for (let k = 0; k < N * N; k++) { let sum = how ? -9 : 0; for (let d = -q; d <= q; d++) { const i = k % N, j = (k / N) | 0, o = from[s === 1 ? j * N + clamp(i + d, 0, N - 1) : clamp(j + d, 0, N - 1) * N + i]; sum = how ? max(sum, o) : sum + o / (2 * q + 1); } to[k] = sum; } return out; };
    this.roof = soften(soften(tops, 2, true), 2); this.tall = soften(soften(wall, 1, true), 2);
    const bed = ctx.uniforms.uKind.value.image.data; this.open = new Uint8Array(N * N);
    for (let k = 0; k < N * N; k++) { const x = mid(k % N), z = mid((k / N) | 0); this.open[k] = +(max(abs(x), abs(z)) < PLAY - 0.15 && level(x, z) < -1 && this.tall[k] < 0.03 && up[k] < 0.004 && bed[k * 4 + 3] < 60 && land.slope(x, z) < 0.3); }
    for (const p of ctx.rooted) { const q = Math.ceil(p.r / CELL) + 1; for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const x = p.x + i * CELL, z = p.z + j * CELL; if (hypot(i, j) * CELL < p.r + 0.02) this.open[square(x, z)] = 0; } }
  }
  read(map, x, z) { x = clamp((x + HALF) / CELL - 0.5, 0, N - 1.001); z = clamp((z + HALF) / CELL - 0.5, 0, N - 1.001); const i = x | 0, j = z | 0, u = x - i, v = z - j, k = j * N + i; return (map[k] * (1 - u) + map[k + 1] * u) * (1 - v) + (map[k + N] * (1 - u) + map[k + N + 1] * u) * v; }
  // (the plants are planted after they are built: none stands among anything taller than itself)
  mind(spots) { this.minded = true; for (const [name, s] of Object.entries(spots)) for (let i = 0, tall = SHORE_PLANTS[name]?.tall || 0; i < s.length; i += 8) { const h = tall * s[i + 3], r = h > 0.045 ? 0.04 : 0; if (h > 0.022) for (const a of [-r, r]) for (const b of [-r, r]) this.open[square(s[i] + a, s[i + 2] + b)] = 0; } }

  make() {
    const { all } = this, { root, uniforms } = this.ctx, data = this.data = new THREE.InstancedInterleavedBuffer(new Float32Array((all + 1) * EACH), EACH).setUsage(THREE.DynamicDrawUsage), names = ['aAt', 'aRot', 'aDo'];
    const own = { ...uniforms, uBack: { value: lit('shore-flock-back', '#808ca2') }, uBelly: { value: lit('shore-flock-belly', '#efe8d6') }, uTip: { value: lit('shore-flock-tip', '#2c3240') }, uPin: { value: lit('shore-flock-pin', '#7f6650') }, uFlockLight: { value: LOOK.num('shore-flock-light', 1.22) } };
    const mesh = (name, g, material, order) => { names.forEach((n, i) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(data, 4, i * 4))); const m = new THREE.Mesh(g, material); m.name = name; g.instanceCount = 0; m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); return m; };
    const quad = new THREE.InstancedBufferGeometry(); quad.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0], 3)); quad.setIndex([0, 1, 2, 1, 3, 2]);
    this.birds = mesh('shore flock', birdShape(), new THREE.ShaderMaterial({ name: 'shore flock', uniforms: own, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide }), 0);
    this.shades = mesh('shore flock shade', quad, new THREE.ShaderMaterial({ name: 'shore flock shade', uniforms: own, vertexShader: SHADE_VERTEX, fragmentShader: SHADE_FRAGMENT, side: THREE.DoubleSide, forceSinglePass: true, transparent: true, depthWrite: false }), -1.5);
  }
  living(add) { if (this.state !== 'away') for (let i = 0; i < this.many; i++) add('saltling', this.x[i], this.y[i], this.z[i], this.doing[i] !== DOWN || this.go[i] > 0.01); if (this.pin.on) add('pin', this.pin.x, this.pin.y, this.pin.z, true); }
  say(what, x, z, hard) { bus.emit('shore_sound', { what, pos: new THREE.Vector3(x, this.land.at(x, z) + 0.05, z), hard }); }

  update(dt, view) {
    dt *= this.fight ? 1 : WILD;      // (all they do goes by one slower clock, so wings, turns and way stay matched; but from a great fight they hurry off)
    if (!this.minded) this.mind(view.shore.spots);
    this.view = view; this.P = view.player.position; this.many = view.low ? this.all >> 1 : this.all; this.frameOf(dt, view); if (this.fresh && dt > 0) { this.fresh = this.still ? this.fresh - 1 : 3; if (!this.fresh) this.begin(); }
    if (dt > 0) { dt = min(dt, 0.05); this.t += dt; this.frame++; this.look(dt, view); this.plan(dt); this.stoop(dt); if (this.state !== 'away') { this.crowd(); this.move(dt); } }
    this.draw();
  }
  // the picture, as a frame on the ground
  frameOf(dt, { camera, eye, shore }) {
    const F = this.F, t = 1 / hypot(1, camera.aspect), c = cos(shore.yaw), s = sin(shore.yaw), k = dt > 0 ? ease(3, dt) : 0, X = (eye.x - F.x) / (dt || 1), Z = (eye.z - F.z) / (dt || 1);
    if (hypot(X, Z) < 3) { F.vx += (X - F.vx) * k; F.vz += (Z - F.vz) * k; } else F.vx = F.vz = 0;
    this.still = hypot(eye.x - F.x, eye.z - F.z, c - F.rx, s + F.rz) < 0.03; F.x = eye.x; F.z = eye.z; F.rx = c;      // (a new night's camera takes a frame or two to come round)
    F.rz = -s; F.fx = -s; F.fz = -c; F.w = min(1.1, eye.r * t * camera.aspect); F.h = min(0.75, eye.r * t / max(0.5, camera.matrixWorld.elements[9]));
  }
  put(u, w, to = this.to) { const F = this.F; to.x = F.x + F.rx * u * F.w + F.fx * w * F.h; to.z = F.z + F.rz * u * F.w + F.fz * w * F.h; return to; }

  // what they keep clear of: the jelly, the Pin and the bugs nearest to them; each also all along the line from the camera to it, so that they never hide it
  look(dt, { foes, camera }) {
    const T = this.threats, E = camera.matrixWorld.elements, F = this.F; T[0].who = this.P; T[0].kind = 'jelly'; T[1].who = this.pin.on ? this.pin : null; T[1].kind = 'pin';
    if ((this.slow -= dt) <= 0) { this.slow = 0.16; const by = this.state === 'down' ? this.spot : this.state === 'up' ? this.G : F; let n = 2; this.crowded = 0; this.fight = null; for (const e of foes) { const d = hypot(e.pos.x - F.x, e.pos.z - F.z); if (e.proxy && (d < BIG_FIGHT || hypot(e.pos.x - this.P.x, e.pos.z - this.P.z) < BIG_FIGHT)) this.fight = e.pos; if (d < 1) this.crowded++; const near = hypot(e.pos.x - by.x, e.pos.z - by.z); if (min(d, near) > 1.5 || n === THREATS && near >= T[n - 1].d) continue; let i = n < THREATS ? n++ : n - 1; for (; i > 2 && T[i - 1].d > near; i--) { T[i].who = T[i - 1].who; T[i].d = T[i - 1].d; } T[i].who = e; T[i].d = near; T[i].kind = 'bug'; } for (; n < THREATS; n++) T[n].who = null; }
    for (const q of T) { if (!q.who) continue; const p = q.who.pos || q.who; q.x = p.x; q.y = p.y; q.z = p.z; q.r = ROOM[q.kind] + (q.kind === 'bug' ? q.who.r || 0 : 0); const h = max(0.3, E[13] - p.y), on = q.kind === 'pin' ? 0 : 1; q.lx = (E[12] - p.x) / h * on; q.lz = (E[14] - p.z) / h * on; }
  }
  about(x, z) { return atan2(x - this.P.x, z - this.P.z); }      // which way (x, z) lies from the jelly
  // how far (x, z) is from the nearest of them (m)
  clear(x, z) { let d = 9; for (const q of this.threats) if (q.who) d = min(d, hypot(q.x - x, q.z - z) - (q.kind === 'bug' ? 0 : 0.05)); return d; }
  // how far the ground they would lie on, about (x, z) and along (ax, az), is from the nearest of them (m)
  beside(x, z, ax, az) { let d = 9; for (const q of this.threats) if (q.who) { const X = q.x - x, Z = q.z - z; d = min(d, hypot(max(0, abs(X * ax + Z * az) - PATCH[0]), max(0, abs(Z * ax - X * az) - PATCH[1]))); } return d; }

  // --- what the flock does as one
  begin() { this.state = 'away'; this.when.fill(1e9); this.clock = this.unseen = this.visit = 0; this.show = 14; this.wait = 0.1 + 0.3 * this.random(); this.chat = 1; if (!this.find(true)) return; const s = this.spot; this.settleAt(1); for (let i = 0; i < this.all; i++) { this.stand(i, this.gx[i], this.gz[i]); } this.G.x = s.x; this.G.z = s.z; this.state = 'down'; this.stay = 9 + 6 * this.random(); }
  stand(i, x, z) { const W = this.view.shore.wind; this.x[i] = x; this.z[i] = z; this.y[i] = this.land.at(x, z); this.vx[i] = this.vy[i] = this.vz[i] = this.roll[i] = this.tip[i] = this.go[i] = this.feet[i] = this.wide[i] = 0; this.yaw[i] = this.way[i] = atan2(-W.x, -W.z) + (this.own[i] - 0.5) * 1.1; this.shut[i] = 1; this.run[i] = -this.random(); this.peck[i] = this.random() * 3; this.doing[i] = DOWN; this.when[i] = 1e9; }
  // open ground in the picture, out of everyone's way, the best of a few dozen tries: a pool's edge if there is one, and ahead if the jelly is going somewhere. false: there is none
  find(first = false) {
    const { F, random, open, to, spot, land } = this, speed = hypot(F.vx, F.vz); let best = 0;
    for (let t = 0; t < 90; t++) {
      this.put((random() * 2 - 1) * 0.72, random() * 1.3 - 0.55); const x = to.x + F.vx * 1.4, z = to.z + F.vz * 1.4, d = hypot(x - this.P.x, z - this.P.z); if (first && (x - F.x) * F.fx + (z - F.z) * F.fz < -0.05) continue; if (d < 0.4 || !this.view.sees(x, land.at(x, z), z, -0.12) && speed < 0.1) continue;
      const shore = land.shore(x, z), e = 0.05, gx = land.shore(x + e, z) - land.shore(x - e, z), gz = land.shore(x, z + e) - land.shore(x, z - e), l = hypot(gx, gz), by = shore > 0 && shore < 0.2 && l > 1e-4, turn = random() * PI, ax = by ? -gz / l : cos(turn), az = by ? gx / l : sin(turn); if (this.beside(x, z, ax, az) < 0.34) continue;
      let n = 0; for (let i = 0; i < 24; i++) { const a = this.A[i * 3 % 60] * PATCH[0], b = this.B[i * 3 % 60] * PATCH[1]; for (const k of [0.5, 1]) n += open[square(x + (ax * a - az * b) * k * 1.5, z + (az * a + ax * b) * k * 1.5)]; }
      const score = n / 48 + (by ? 0.18 : 0) - 0.25 * abs(d - 0.55) + 0.12 * random() - (first ? 0.3 * smooth(0.1, 0.5, abs((x - this.P.x) * F.rx + (z - this.P.z) * F.rz) / F.w - 0.3) : 0); if (n > 29 && score > best) { best = score; spot.x = x; spot.z = z; spot.ax = ax; spot.az = az; }
    }
    return best > 0;
  }
  // each its own place on that ground. side: which end of it the front of the flock comes to
  settleAt(side) {
    const { spot, open, random } = this; for (let i = 0; i < this.all; i++) { let x = spot.x, z = spot.z; for (let t = 0; t < 12; t++) { const k = 1 - t * 0.05, a = side * (this.a[i] * k + 0.1 * t * (random() - 0.5)) * PATCH[0], b = side * (this.b[i] * k + 0.16 * t * (random() - 0.5)) * PATCH[1]; x = spot.x + spot.ax * a - spot.az * b; z = spot.z + spot.az * a + spot.ax * b; if (open[square(x, z)]) break; }
      for (let t = 0; t < 40 && !open[square(x, z)]; t++) { const a = (random() * 2 - 1) * PATCH[0], b = (random() * 2 - 1) * PATCH[1]; x = spot.x + spot.ax * a - spot.az * b; z = spot.z + spot.az * a + spot.ax * b; }      // (a pool lies there: anywhere dry among the rest)
      this.gx[i] = x; this.gz[i] = z; }
  }
  // the leader is put down at (x, z), and its trail straight behind it
  lead(x, z, yaw, up = 0.14) { const G = this.G; G.x = x; G.z = z; G.yaw = yaw; G.turn = 0; G.up = up; G.far = TRAIL * STEP; for (let i = 0; i < TRAIL; i++) { const back = (TRAIL - 1 - i) * STEP; this.mark(i + 1, x - sin(yaw) * back, z - cos(yaw) * back, up, yaw); } this.mark(TRAIL + 1, x + sin(yaw) * STEP, z + cos(yaw) * STEP, up, yaw); }
  mark(i, x, z, up, yaw) { const o = (i & (TRAIL - 1)) * 4, T = this.trail; T[o] = x; T[o + 1] = z; T[o + 2] = up; T[o + 3] = yaw; }

  // Something hard has come down at (x, z): those within r of it go up, and the rest after them
  startle(x, z, r, hard) { if (this.state !== 'down') return; for (let i = 0; i < this.many; i++) if (this.doing[i] !== UP && hypot(this.x[i] - x, this.z[i] - z) < r) { this.lift(x, z, min(1, 0.4 + hard * 2)); return; } }
  lift(x, z, hard = 0.5) {
    let cx = 0, cz = 0, near = 9; const n = this.many; for (let i = 0; i < n; i++) { cx += this.x[i] / n; cz += this.z[i] / n; near = min(near, hypot(this.x[i] - x, this.z[i] - z)); } const G = this.G, away = atan2(cx - x, cz - z); this.state = 'up'; this.clock = this.landing = 0; this.stat.lifts++;      // (a landing broken off, last night's too, is not gone on with)
    this.ways(cx, cz, sin(away), cos(away)); const to = this.put(this.goals[0], this.goals[1]), yaw = atan2(to.x - cx, to.z - cz), s = sin(yaw), c = cos(yaw); this.lead(cx + s * LONG / 2, cz + c * LONG / 2, yaw, 0.1); G.v = 0.3; this.round = 0;
    for (let i = 0; i < n; i++) { const X = this.x[i] - cx, Z = this.z[i] - cz; this.a[i] = clamp((X * s + Z * c) / (LONG / 2), -1.15, 1.15); this.b[i] = clamp((X * c - Z * s) / (WIDE / 2), -1.5, 1.5); if (this.doing[i] === UP) { this.when[i] = 1e9; continue; } this.when[i] = this.t + (hypot(this.x[i] - x, this.z[i] - z) - near) / 0.9 + 0.12 * this.random(); }
    this.rollOver(); this.say('flock-rise', cx, cz, hard);
  }
  // one to three places to go through in the picture, well round whoever is in it; kept as places in the picture, so they go with it and turn with it
  ways(x, z, ax = 0, az = 0) {
    const { goals, random, to } = this; this.stops = 1 + floor(random() * 2.6); this.goal = 0; let px = x, pz = z; const from = this.about(x, z);
    for (let i = 0; i < this.stops; i++) { let best = -9; for (let t = 0; t < 9; t++) { const u = (random() * 2 - 1) * 0.62, w = random() * 1.05 - 0.45; this.put(u, w); const d = hypot(to.x - px, to.z - pz) || 1, score = min(this.clear(to.x, to.z), 0.42) * 2 - 0.4 * max(0, abs(this.round + wrap(this.about(to.x, to.z) - from)) - 1.2) - abs(d - 0.7) + (i ? 0 : 0.7 * ((to.x - px) * ax + (to.z - pz) * az) / d); if (score > best) { best = score; goals[i * 2] = u; goals[i * 2 + 1] = w; } } this.put(goals[i * 2], goals[i * 2 + 1]); px = to.x; pz = to.z; }
  }
  // in from outside the picture: all of them are put where none is seen, already flying
  enter() {
    const { random, to, F, view, land } = this; let best = -9, x = 0, z = 0; this.round = 0; this.ways(F.x, F.z); this.put(this.goals[0], this.goals[1]); const gx = to.x, gz = to.z;
    for (let t = 0; t < 10; t++) { const a = random() * TAU; this.put(cos(a) * 1.15, sin(a) * 1.15); const s = min(0.4, this.clear(to.x, to.z)) + 0.5 * hypot(to.x - gx, to.z - gz) + 0.3 * sin(a) + 0.2 * random() + 2 * ((to.x - F.x) * F.vx + (to.z - F.z) * F.vz); if (s > best) { best = s; x = to.x; z = to.z; } }
    const yaw = atan2(gx - x, gz - z), sx = -sin(yaw), sz = -cos(yaw);
    for (let t = 0; t < 14; t++, x += sx * 0.1, z += sz * 0.1) { let seen = false; for (const b of [-0.24, 0, 0.24]) for (const h of [0, 0.34]) { const X = x + sz * b, Z = z - sx * b; seen ||= view.sees(X, land.at(X, Z) + h, Z, 0.06); } if (!seen) break; }
    if (view.sees(x, land.at(x, z) + 0.1, z, 0)) { this.wait = 1; this.clock = 0; return; }      // (looking along the ground there may be no such place)
    x += sx * 0.06; z += sz * 0.06; this.lead(x, z, yaw, 0.2); this.G.v = PACE; this.state = 'up'; this.clock = this.visit = this.landing = 0; this.show = 11 + 7 * random(); this.passed = false; this.stat.entries++;
    for (let i = 0; i < this.all; i++) { this.a[i] = this.A[i]; this.b[i] = this.B[i]; this.doing[i] = UP; this.when[i] = 1e9; this.place(i); this.x[i] = this.tx; this.y[i] = this.ty; this.z[i] = this.tz; this.vx[i] = -sx * PACE; this.vz[i] = -sz * PACE; this.vy[i] = 0; this.yaw[i] = yaw; this.roll[i] = this.tip[i] = this.shut[i] = 0; this.wide[i] = 0.7; }
  }
  seen(i, more) { return hypot(this.x[i] - this.P.x, this.z[i] - this.P.z) < FAR[1] && this.view.sees(this.x[i], this.y[i], this.z[i], more); }
  gone(wait) { for (let i = 0; i < this.many; i++) if (this.seen(i, 0.02)) { this.unseen = 0; return; } this.state = 'away';      // (not while a single one is still in the picture)
    this.clock = this.unseen = 0; this.wait = wait; }
  rollOver() { const r = this.rolls[this.nextRoll++ & 3]; r.at = 1.35; r.side = this.random() < 0.5 ? -1 : 1; r.far = 1.05 + 0.5 * this.random(); }

  plan(dt) {
    const { G, F, random, many, view, land } = this; this.clock += dt; this.visit += dt;
    // (an Elite that is awake or a Boss is no place for them: they go, and stay away until it is over)
    if (this.state === 'away') { if (this.clock > this.wait && !this.fight) this.enter(); return; }
    if (this.fight && (this.state === 'down' || this.landing || this.goal < this.stops)) { if (this.state === 'down') this.lift(this.fight.x, this.fight.z, 0.8); this.landing = 0; this.leave(); }
    // (is any of them in the picture? asked of an eighth of them a frame)
    let seen = false; for (let i = this.frame & 7; i < many && !seen; i += 8) seen = this.seen(i, 0.1); this.unseen = seen ? 0 : this.unseen + dt;
    for (const r of this.rolls) if (r.at > -1.6) r.at -= dt * 3.1;
    if (this.state === 'down') {
      if (this.unseen > 2.5) return this.gone(1 + 3 * random());
      if ((this.chat -= dt) <= 0) { this.chat = 1.4 + 2.4 * random(); this.pass = this.t; this.from = random() * TAU; if (this.unseen < 0.2) this.say('flock-chatter', this.spot.x, this.spot.z, 0.3 + 0.4 * random()); }
      // (left behind by whoever they were by, they come along)
      const v = hypot(F.vx, F.vz); if (v > 0.12 && ((this.spot.x - F.x) * F.vx + (this.spot.z - F.z) * F.vz) / v < -0.22) return this.lift(this.spot.x - F.vx, this.spot.z - F.vz, 0.4);
      if (this.clock > this.stay) { const a = random() * TAU; this.lift(this.spot.x + cos(a) * 0.4, this.spot.z + sin(a) * 0.4, 0.3); }
      return;
    }
    if (this.unseen > (this.visit < this.show && this.goal < this.stops ? 1.2 : 0.3) && this.clock > 2.5) return this.gone((this.crowded > 5 ? 1.5 : 0.3) + 1.2 * random());
    // the leader: it leans into each turn and never flies quite straight
    // (a place in a picture that moves: it aims where that will be)
    const last = this.goal >= this.stops, to = last ? null : this.put(this.goals[this.goal * 2], this.goals[this.goal * 2 + 1]), soon = last ? 0 : min(0.9, hypot(to.x - G.x, to.z - G.z) / G.v), gx = last ? this.outX : to.x + F.vx * soon, gz = last ? this.outZ : to.z + F.vz * soon, d = hypot(gx - G.x, gz - G.z), off = wrap(atan2(gx - G.x, gz - G.z) - G.yaw), calm = this.landing ? 0.3 : 1;
    // (it goes by the jelly on one side, wide enough for them all; and once half round it, off and away: they never ring it)
    const P = this.P, hx = P.x - G.x, hz = P.z - G.z, ahead = hx * sin(G.yaw) + hz * cos(G.yaw), aside = hx * cos(G.yaw) - hz * sin(G.yaw), shy = ahead > -0.1 && ahead < 0.85 ? max(0, 1 - abs(aside) / 0.46) * min(1, (0.85 - ahead) / 0.35) : 0, was_ = this.about(G.x, G.z);
    G.turn += (((clamp(off * 3.6, -3.3, 3.3) * (1 - shy)) - (aside < 0 ? -1 : 1) * 3.6 * shy) * G.v / PACE + calm * (0.9 * sin(this.t * 1.7) + 0.7 * sin(this.t * 0.9 + 2)) - G.turn) * ease(5.5, dt); G.yaw += G.turn * dt; const late = !last && !view.sees(G.x, land.at(G.x, G.z) + 0.1, G.z, -0.1) ? 0.3 : 0; G.v += (PACE + min(0.5, 0.8 * hypot(F.vx, F.vz)) + late - G.v) * ease(2.5, dt);
    G.up += ((this.landing ? 0.05 : 0.11 + 0.045 * sin(this.t * 0.8)) - G.up) * ease(1.6, dt); G.x += sin(G.yaw) * G.v * dt; G.z += cos(G.yaw) * G.v * dt; if (hypot(hx, hz) < 0.9) this.round += wrap(this.about(G.x, G.z) - was_); if (!last && !this.landing && abs(this.round) > 2.5) return this.rest();
    const was = floor(G.far / STEP); G.far += G.v * dt; const now = floor(G.far / STEP); for (let i = was + 1; i <= now + 1; i++) { const on = i * STEP - G.far; this.mark(i, G.x + sin(G.yaw) * on, G.z + cos(G.yaw) * on, G.up, G.yaw); }
    if (!this.passed && this.unseen === 0 && hypot(G.x - this.P.x, G.z - this.P.z) < 0.5) { this.passed = true; this.say('flock-pass', G.x, G.z, 0.6); }
    if ((this.rolling -= dt) <= 0 || (abs(G.turn) > 2.4 && this.rolling < 1.1)) { this.rolling = 1.5 + 1.4 * random(); this.rollOver(); }
    if (this.landing) { if (d < 0.3) this.comeDown(); else if (this.clock - this.landing > 3 || this.clear(gx, gz) < 0.3) { this.landing = 0; this.leave(); } return; }
    if (last) { if (this.clock - this.left > 4) this.leave(); return; }
    if (d < 0.2 || (d < 0.36 && abs(off) > 1.3)) { this.goal++; if (this.goal >= this.stops) this.rest(this.visit < this.show); }
  }
  // it has been where it was going: down on open ground, if there is any; else about the picture again (`more`), or off
  rest(more) { const { G, spot } = this; if (this.clock > 1.2 && this.crowded < 7 && this.random() < 0.9 && this.find()) { this.goal = this.stops; this.landing = this.clock; this.outX = spot.x; this.outZ = spot.z; } else if (more) this.ways(G.x, G.z, sin(G.yaw), cos(G.yaw)); else this.leave(); }
  // off by whichever edge is before them; from a great fight by the nearest there is, so that a flock only just come in wheels round and goes
  leave() {
    const { G, F } = this; let a = G.yaw + 0.6 * (this.random() - 0.5); if (this.fight) {
      const u = ((G.x - F.x) * F.rx + (G.z - F.z) * F.rz) / F.w, w = ((G.x - F.x) * F.fx + (G.z - F.z) * F.fz) / F.h; let best = 99;
      for (let i = 0; i < 12; i++) { const b = G.yaw + i * TAU / 12, s = sin(b), c = cos(b), p = (s * F.rx + c * F.rz) / F.w, q = (s * F.fx + c * F.fz) / F.h, off = abs(wrap(b - G.yaw)), out = min(p ? ((p < 0 ? -1.2 : 1.2) - u) / p : 9, q ? ((q < 0 ? -1.2 : 1.2) - w) / q : 9), v = max(0, out) + 0.12 * off; if (v < best) { best = v; a = b; } }
    }
    this.goal = this.stops; this.left = this.clock; this.outX = G.x + sin(a) * 4 + F.vx; this.outZ = G.z + cos(a) * 4 + F.vz;
  }
  comeDown() {
    const { G, spot } = this, side = spot.ax * sin(G.yaw) + spot.az * cos(G.yaw) < 0 ? -1 : 1; this.landing = 0; this.state = 'down'; this.clock = 0; this.stay = 8 + 8 * this.random(); this.chat = 2; this.stat.landings++; this.passed = false; this.settleAt(side);
    for (let i = 0; i < this.many; i++) this.when[i] = this.t + max(0, 1 - this.a[i]) * 0.36 + 0.22 * this.random(); this.say('flock-settle', spot.x, spot.z, 0.5);
  }

  // the Pin: from outside the picture, down through the thick of them, and out at the other side
  stoop(dt) {
    const p = this.pin, { G, F, view, land } = this;
    if (!p.on) { if ((p.wait -= dt) > 0 || this.state !== 'up' || this.landing || this.goal >= this.stops || this.unseen > 0 || this.clock < 1.2 || this.clear(G.x, G.z) < 0.3) return;
      const a = G.yaw + PI + (this.random() - 0.5) * 1.6; let r = 0.5, x = 0, z = 0; do { r += 0.1; x = G.x + sin(a) * r; z = G.z + cos(a) * r; } while (r < 2 && view.sees(x, land.at(x, z) + 0.36, z, 0.08)); if (r >= 2) { p.wait = 1; return; }
      p.on = true; p.past = false; p.x = x; p.z = z; p.y = land.at(x, z) + 0.36; p.yaw = a + PI; p.vx = sin(p.yaw) * 1.1; p.vz = cos(p.yaw) * 1.1; p.vy = 0; p.t = 0; this.stat.stoops++; }
    p.t += dt; const m = 20, X = this.x[m], Y = this.y[m], Z = this.z[m], d = hypot(X - p.x, Z - p.z), was = p.yaw; if (!p.past && (d < 0.06 || p.t > 2.2)) { p.past = true; this.rollOver(); this.tight = 1.6; }
    const want = p.past ? p.yaw : atan2(X - p.x + this.vx[m] * 0.15, Z - p.z + this.vz[m] * 0.15), v = 1.25; p.yaw += clamp(wrap(want - p.yaw), -4.5 * dt, 4.5 * dt); const turned = wrap(p.yaw - was) / dt;
    p.vx = sin(p.yaw) * v; p.vz = cos(p.yaw) * v; const floor_ = this.read(this.roof, p.x, p.z) + 0.07, y = max(floor_, p.past ? floor_ + 0.28 : d > 0.3 ? Y + 0.1 : Y); p.vy += ((y - p.y) * 5 - p.vy) * ease(7, dt); p.x += p.vx * dt; p.z += p.vz * dt; p.y += p.vy * dt;
    const jx = p.x - this.P.x, jz = p.z - this.P.z, j = hypot(jx, jz) + 1e-4; if (j < 0.19) { p.x += jx / j * (0.19 - j); p.z += jz / j * (0.19 - j); }      // (round the jelly, not at it)
    p.roll += (clamp(-turned * 0.35, -1.2, 1.2) - p.roll) * ease(9, dt); p.beat += dt * (p.past ? 34 : 22); if (p.past && !view.sees(p.x, p.y, p.z, 0.1)) { p.on = false; p.wait = 40 + 35 * this.random(); }
  }

  // --- each of them
  // how the others push it: a third of them asked each frame
  crowd() {
    const { x, y, z, px, py, pz, many, doing } = this;
    for (let i = this.frame % 3; i < many; i += 3) {
      const X = x[i], Y = y[i], Z = z[i], r = doing[i] === DOWN ? 0.026 : 0.032; let u = 0, v = 0, w = 0;
      for (let j = 0; j < many; j++) { const a = X - x[j]; if (a > r || a < -r) continue; const c = Z - z[j]; if (c > r || c < -r || i === j) continue; const b = Y - y[j], d = a * a + b * b + c * c; if (d > r * r) continue; const l = sqrt(d) + 1e-4, k = (1 - l / r) / l; u += a * k; v += b * k; w += c * k; }
      px[i] = u; py[i] = v; pz[i] = w;
    }
  }
  // where the sheet has bird i now (tx, ty, tz), and which way it goes there (tyaw), and how that part of the sheet lies (tlie)
  place(i) {
    const G = this.G, T = this.trail, t = this.t, a = this.a[i], b = this.b[i], long = LONG * (1 + 0.28 * sin(t * 0.73)) * this.grip, q = (G.far - (1 - a) * long / 2) / STEP, k = min(floor(q), floor(G.far / STEP)), f = q - k, o = (k & (TRAIL - 1)) * 4, e = ((k + 1) & (TRAIL - 1)) * 4;
    const yaw = T[o + 3] + (T[e + 3] - T[o + 3]) * f, s = sin(yaw), c = cos(yaw), lie = 1.15 * sin(t * 1.15 + a * 1.9) + 0.35 * sin(t * 2.3 - a * 3), wide = WIDE / (1 + 0.28 * sin(t * 0.73)) * this.grip * (0.95 + 0.3 * sin(a * 2.4 - t * 1.3));
    const side = b * wide / 2 * cos(lie) + 0.05 * sin(a * 2.8 + t * 2.1), own = this.own[i];
    this.tx = T[o] + (T[e] - T[o]) * f + c * side; this.tz = T[o + 1] + (T[e + 1] - T[o + 1]) * f - s * side; this.tyaw = yaw; this.tlie = lie;
    this.ty = this.read(this.roof, this.tx, this.tz) + max(0.035, T[o + 2] + (T[e + 2] - T[o + 2]) * f + b * THICK * sin(lie) + 0.045 * (own - 0.5));
  }
  move(dt) {
    const { x, y, z, vx, vy, vz, yaw, tip, roll, beat, wide, shut, feet, px, py, pz, doing, when, own, land, t, many, close } = this, wind = this.view.shore.wind, G = this.G, up = atan2(-wind.x, -wind.z), P = this.P, speed = hypot(this.F.vx, this.F.vz);
    this.tight = max(0, this.tight - dt); this.grip += ((this.pin.on && !this.pin.past ? 1.18 : this.tight ? 0.74 : 1) - this.grip) * ease(3, dt); close.length = 0; for (const q of this.threats) if (q.who && (this.state === 'down' ? hypot(q.x - this.spot.x, q.z - this.spot.z) < 1.1 : hypot(q.x - G.x, q.z - G.z) < 1.4)) close.push(q); const swirl = 0.16 * dt, cs = cos(swirl), sn = sin(swirl); let scare = null, near = 9;
    for (let i = 0; i < many; i++) {
      const me = own[i];
      if (doing[i] === DOWN) {
        if (when[i] <= t) { doing[i] = UP; when[i] = 1e9; vy[i] = 0.42 + 0.14 * me; vx[i] += sin(G.yaw) * 0.12; vz[i] += cos(G.yaw) * 0.12; beat[i] = 0.6 + me; continue; }
        // on its feet. What comes near it runs from; nearer still, and they all go
        let ux = px[i] * 0.03, uz = pz[i] * 0.03, run = 0; for (const q of close) { if (q.kind === 'pin') continue; const dx = x[i] - q.x, dz = z[i] - q.z, d = hypot(dx, dz) - q.r + 0.13; if (d < 0.36) { const k = smooth(0.36, 0.2, d); if (k > run) run = k; ux += dx / (d + 0.05) * k * 0.2; uz += dz / (d + 0.05) * k * 0.2; if (d < near) { near = d; scare = q; } } }
        // a run goes through them from one side; whoever it comes to trots on a little way, into the wind or along it, stops and pecks
        this.run[i] -= dt; const over = (t - this.pass) * 0.42 - ((x[i] - this.spot.x) * cos(this.from) + (z[i] - this.spot.z) * sin(this.from)) - 0.3; if (over > 0 && over < 0.42 * dt * 1.5 && me < 0.8 && !run) { this.run[i] = 0.22 + 0.4 * ((me * 17.3 + t) % 1); this.way[i] = up + (((me * 7.7 + t * 0.3) % 1) - 0.5) * 1.5; }
        const trot = this.run[i] > 0 ? 0.075 + 0.04 * me : 0; ux += sin(this.way[i]) * trot; uz += cos(this.way[i]) * trot; const k = ease(12, dt); vx[i] += (ux - vx[i]) * k; vz[i] += (uz - vz[i]) * k; vy[i] = 0; let go = hypot(vx[i], vz[i]);
        // (as x and z will hold it: rounded after the asking, one could end up over the edge of the square it asked about, in the water)
        const X = Math.fround(x[i] + vx[i] * dt), Z = Math.fround(z[i] + vz[i] * dt); if (this.open[square(X, Z)] || !this.open[square(x[i], z[i])]) { x[i] = X; z[i] = Z; } else { vx[i] *= -0.4; vz[i] *= -0.4; this.run[i] = -0.2; go = 0; }
        const face = go > 0.022 ? atan2(vx[i], vz[i]) : up + (me - 0.5) * 1.1 + 0.25 * sin(t * 0.5 + me * 40); yaw[i] += clamp(wrap(face - yaw[i]) * 9, -9, 9) * dt; this.go[i] = go;
        this.peck[i] += dt * (0.8 + 0.5 * me); const c = this.peck[i] % 3, nod = go > 0.03 || c > 1.5 ? 0 : max(0, sin(c / 1.5 * PI * 3)); tip[i] += ((nod > 0.2 ? -0.62 : 0.06) - tip[i]) * ease(20, dt); roll[i] += (0 - roll[i]) * ease(10, dt);
        const g = land.at(x[i], z[i]); y[i] += (g - y[i]) * ease(40, dt); feet[i] = max(0, y[i] - g); shut[i] += (1 - shut[i]) * ease(9, dt); wide[i] += (0 - wide[i]) * ease(12, dt); continue;
      }
      if (doing[i] === UP && when[i] <= t && this.state === 'down') { doing[i] = IN; when[i] = 1e9; } else if (doing[i] === IN && when[i] <= t) { doing[i] = UP; when[i] = 1e9; }
      const { a, b, A, B } = this; let ax, ay, az; const la = A[i]; A[i] = la * cs - B[i] * sn; B[i] = la * sn + B[i] * cs;      // (they change places all the while, slowly)
      const g = land.at(x[i], z[i]); let lie = 0;
      if (doing[i] === UP) {
        const k = ease(0.7, dt); a[i] += (A[i] - a[i]) * k; b[i] += (B[i] - b[i]) * k; this.place(i); lie = this.tlie; let X = this.tx, Y = this.ty, Z = this.tz;
        // the way opens where someone is: every place in the sheet moves out from them, most the nearest, so it flows round
        for (const q of close) { const h = Y - q.y, dx = X - q.x - q.lx * h, dz = Z - q.z - q.lz * h, d = hypot(dx, dz), r = q.r * (0.92 + 0.3 * me); if (d < r * 2.4) { const o = Math.cbrt(d * d * d + r * r * r) / (d + 1e-3); X += dx * (o - 1); Z += dz * (o - 1); } }
        const kk = 30 * (0.65 + 0.7 * me), c = 1.7 * sqrt(kk); ax = (X - x[i]) * kk + (sin(this.tyaw) * G.v - vx[i]) * c; az = (Z - z[i]) * kk + (cos(this.tyaw) * G.v - vz[i]) * c; ay = (Y - y[i]) * kk * 0.8 - vy[i] * c;
      } else {      // down to its own place: it glides in, holds up its wings, and drops the last of it
        const dx = this.gx[i] - x[i], dz = this.gz[i] - z[i], d = hypot(dx, dz), v = min(0.5, 0.1 + d * 3), l = d + 1e-4, dry = this.open[square(x[i], z[i])]; ax = (dx / l * v - vx[i]) * 9; az = (dz / l * v - vz[i]) * 9; ay = (g - 0.01 + min(0.16, max(0, d - 0.075) * 0.6) + (dry ? 0 : 0.03) - y[i]) * 42 - vy[i] * 11;
        if (dry && d < 0.09 && y[i] - g < 0.007) { doing[i] = DOWN; this.run[i] = 0.12 + 0.2 * me; this.way[i] = yaw[i]; this.peck[i] = 1.5 + me; continue; }
      }
      if (doing[i] === UP) { ax += px[i] * 5; ay += py[i] * 4; az += pz[i] * 5; }      // (what stands below holds up nobody who comes down, but none touches down in a pool it has yet to cross)
      const tall = doing[i] === UP ? this.read(this.tall, x[i], z[i]) : 0; if (tall > 0.02) { const e = 0.06, u = this.read(this.tall, x[i] + e, z[i]) - this.read(this.tall, x[i] - e, z[i]), w = this.read(this.tall, x[i], z[i] + e) - this.read(this.tall, x[i], z[i] - e); ax -= u * 14; az -= w * 14; ay += tall * 5; }
      const l = hypot(ax, ay, az), most = 13; if (l > most) { ax *= most / l; ay *= most / l; az *= most / l; }
      // (someone comes right among them: they burst away from it, harder than they ever turn)
      for (const q of close) { const h = y[i] - q.y, dx = x[i] - q.x - q.lx * h, dz = z[i] - q.z - q.lz * h, d = hypot(dx, dz), r = q.r * 0.95; if (d < r) { const o = 45 * (1 - d / r) / (d + 0.01); ax += dx * o; az += dz * o; } }
      vx[i] += ax * dt; vy[i] += ay * dt; vz[i] += az * dt; x[i] += vx[i] * dt; y[i] += vy[i] * dt; z[i] += vz[i] * dt; if (doing[i] === UP && y[i] < g + 0.012) { y[i] = g + 0.012; vy[i] = max(vy[i], 0); } else if (y[i] < g) y[i] = g; feet[i] = max(0, y[i] - g);
      const v = hypot(vx[i], vz[i]), want = v > 0.06 ? atan2(vx[i], vz[i]) : yaw[i], turned = clamp(wrap(want - yaw[i]) * 11, -8, 8); yaw[i] += turned * dt;
      let r = clamp(-turned * v * 0.75, -1.1, 1.1) + 0.7 * lie; if (doing[i] === UP) for (const q of this.rolls) { const d = (a[i] - q.at) / 0.3; if (d > -2.4 && d < 2.4) r += q.side * q.far * exp(-d * d); } else r *= 0.3;
      roll[i] += (clamp(r, -1.7, 1.7) - roll[i]) * ease(13, dt); const slow = doing[i] === IN ? smooth(0.34, 0.1, v) : 0; tip[i] += (clamp(vy[i] * 1.1, -0.5, 0.7) + 0.55 * slow - tip[i]) * ease(10, dt);
      const hard = clamp(vy[i] * 2.2, 0, 1), glide = max(smooth(0.8, 1.3, abs(roll[i])), doing[i] === IN ? 1 - slow : 0); beat[i] = (beat[i] + dt * TAU * (7.4 + 1.6 * me + 3.5 * hard + 2 * slow)) % (TAU * 16); wide[i] += ((0.62 + 0.28 * hard + 0.2 * slow) * (1 - 0.72 * glide) - wide[i]) * ease(12, dt); shut[i] += (0 - shut[i]) * ease(18, dt);
    }
    if (scare && this.state === 'down' && near < 0.2 + min(0.14, speed * 0.35)) this.lift(scare.x, scare.z, 0.6);
  }

  draw() {
    const D = this.data.array, { x, y, z, yaw, tip, roll, beat, wide, shut, feet, own, big } = this, p = this.pin; let n = 0;
    if (this.state !== 'away') for (let i = 0; i < this.many; i++) { const o = n++ * EACH, s = big[i] * smooth(FAR[1], FAR[0], hypot(x[i] - this.P.x, z[i] - this.P.z)); D[o] = x[i]; D[o + 1] = y[i] + s * 0.2; D[o + 2] = z[i]; D[o + 3] = s; D[o + 4] = yaw[i]; D[o + 5] = tip[i]; D[o + 6] = roll[i]; D[o + 7] = own[i]; D[o + 8] = beat[i]; D[o + 9] = wide[i]; D[o + 10] = shut[i]; D[o + 11] = feet[i]; }
    if (p.on) { const o = n++ * EACH; D[o] = p.x; D[o + 1] = p.y; D[o + 2] = p.z; D[o + 3] = this.size * 1.75; D[o + 4] = p.yaw; D[o + 5] = clamp(p.vy, -0.6, 0.6); D[o + 6] = p.roll; D[o + 7] = 2.5; D[o + 8] = p.beat; D[o + 9] = p.past ? 0.55 : 0.12; D[o + 10] = p.past ? 0 : 0.3; D[o + 11] = p.y - this.land.at(p.x, p.z); }
    this.birds.geometry.instanceCount = this.shades.geometry.instanceCount = n; if (n) upload(this.data, n * EACH);
  }
}
