// The Broodkeeper once he is well (src/broodkeeper.js hands over here): for the rest of the run his pearls crack, one at a time. Out of each a dragon no longer than your tentacle goes up, once
// round his head, and off over the sea on the wind; he watches every one of them till it is out of sight. The Comb's one note becomes a chord, a voice for each that has gone (`brood-chord`).
//
// Between them he has his days: he hangs in the weed, goes through the arch and back, looks to the eggs that are left, breathes a note through his wall, comes and looks at you. What comes next,
// where and how long is rolled anew each time, and never the last thing again. A new thing for him to do is one entry in ACTS: `odds`, and a `make(b)` that says how long (`secs`), how he
// holds himself (`keys`, as in broodkeeper.js), where he goes (`to`: [x, z, how high]), which way he turns (`yaw`), where his two eyes look (`eyes`: 0 you, 1 his eggs), and what happens (`cues`).
import * as THREE from 'three';
import { EGGS, REST, smooth } from './broodkeeper-model.js';
import { SHARED, lit } from './jungle-shader.js';
import { LOOK } from './look.js';

const { sin, cos, hypot, atan2, PI, max, min, exp, floor } = Math, TAU = PI * 2, random = () => Math.random(), roll = (a, b) => a + (b - a) * random();      // (a story swaps Math.random for a seeded one)
const MOST = 8, GONE = 15;                                            // the most of them in the air at once; s one is seen for
const near = (b, r) => { const a = roll(-PI, PI), p = b.best((q) => -Math.abs(hypot(q.x, q.z) - r) + 0.5 * cos(atan2(q.x, q.z) - a) - max(0, 0.3 - hypot(q.x - b.px, q.z - b.pz)) * 4, 0.1); return [p.x, p.z]; };
const nod = (t, k) => [[0, REST.head], [t, REST.head - k], [t + 0.5, REST.head + 0.2 * k], [t + 1.1, REST.head]];

export const ACTS = {
  // in among the weed, bowing when it bows
  weed: { odds: 2, make(b) { const C = b.model.clumps.filter((q) => q.grown > 0.8), c = C[floor(random() * C.length)] || { x: 0, z: 0 }, a = roll(-PI, PI); return { secs: roll(6, 10), to: [c.x + sin(a) * 0.12, c.z + cos(a) * 0.12, 0.2], yaw: a + PI / 2, eyes: [1, 0], keys: { pitch: [[0, REST.pitch], [1.5, 0.95]], neck: [[0, REST.neck], [1.5, 0.3]], head: [[0, REST.head], [1.5, -1.0]], spread: [[0, 0], [2, 0.8]], tail: [[1, REST.tail], [2.4, 0.25]] }, cues: [[2.2, (q) => { q.blow(0.8); q.sound('brood-rustle', 0.4); }], [5, (q) => q.blow(0.6)]] }; } },
  // out through the arch, and back in over it
  arch: { odds: 1.6, make(b) { const A = b.arch; return { secs: 7, path: [[A.x - A.nx * 0.25, A.z - A.nz * 0.25, 0.2], [A.x + A.nx * 0.22, A.z + A.nz * 0.22, 0.22], [A.x + A.nx * 0.1 + A.nz * 0.3, A.z + A.nz * 0.1 - A.nx * 0.3, 0.5], [A.x - A.nx * 0.3 + A.nz * 0.2, A.z - A.nz * 0.3 - A.nx * 0.2, 0.3]], eyes: [1, 0], keys: { pitch: [[0, 0.1], [2.6, 0.1], [3.6, 0.9], [5.2, -0.2], [7, REST.pitch]], tail: [[0, REST.tail], [1, 0.15], [6, 0.15], [7, REST.tail]], curl: [[0, REST.curl], [1, 0.6], [6, 0.6], [7, REST.curl]] } }; } },
  // his eggs, those that are left; and he is not counting now
  tend: { odds: 2, make: () => ({ secs: roll(4, 7), eyes: [1, 1], keys: { pitch: [[0, REST.pitch], [0.8, 0.7]], neck: [[0, REST.neck], [0.8, 0.25]], head: [[0, REST.head], [0.9, -1.9], [2.2, -1.7], [3, -2.0]], belly: [[0, REST.belly], [1, 0.45]], tail: [[0, REST.tail], [1, 0.95]], hyaw: [[1, 0], [1.6, 0.25], [2.4, -0.2], [3.2, 0]] }, cues: [[1.6, (b) => b.sound('brood-count', 0.7, b.model.eggsAt)], [2.6, (b) => b.sound('brood-count', 0.9, b.model.eggsAt)]] }) },
  // a breath through the wall, soft: one hole, one note
  pipe: { odds: 1.4, make(b) { const H = b.wall.holes, h = H[floor(random() * H.length)]; return { secs: 6, to: [h.x + h.nx * 0.24, h.z + h.nz * 0.24, 0.15], yaw: atan2(-h.nx, -h.nz), eyes: [0, 1], keys: { pitch: [[0, REST.pitch], [2.4, 0.1]], neck: [[0, REST.neck], [2.2, 0.35]], head: [[0, REST.head], [2.4, -0.55], [5, -0.55], [6, REST.head]], breath: [[1.6, 0], [2.6, 1.7], [4.4, -0.8], [5.4, 0]], gape: [[2.4, 0], [2.8, 0.7], [4.3, 0.7], [4.6, 0]] }, cues: [[2.8, (q) => { q.sound('brood-chord', 0.4); q.dust(h.x + h.nx * 0.05, h.z + h.nz * 0.05, 4, 0.25); }]] }; } },
  // you
  greet: { odds: 1.4, make(b) { const a = b.toward + PI + 0.6; return b.far > 1.5 ? ACTS.tend.make(b) : { secs: 5.5, to: [b.px + sin(a) * 0.3, b.pz + cos(a) * 0.3, 0.17], you: true, eyes: [0, 0], keys: { head: nod(2.4, 0.5), neck: [[0, REST.neck], [1.8, 0.45]], roll: [[1.6, 0], [2.4, 0.25], [3.6, -0.2], [4.6, 0]], spread: [[2, 0], [2.8, 1], [4.5, 0]] }, cues: [[2.6, (q) => q.sound('brood-stir', 0.4)]] }; } },
};

export class Life {
  constructor(brain) {
    this.b = brain; this.watching = new THREE.Vector3(); this.young = []; this.every = LOOK.nums('broodkeeper-hatch-every', [5, 9]);
    // the young, in the air: one draw
    const g = new THREE.InstancedBufferGeometry(), G = small(); for (const k in G.attributes) g.setAttribute(k, G.attributes[k]); g.setIndex(G.index); this.at = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); this.way = new THREE.InstancedBufferAttribute(new Float32Array(MOST * 4), 4); for (const a of [this.at, this.way]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iAt', this.at); g.setAttribute('iWay', this.way); g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'broodkeeper young', uniforms: { ...brain.jungle.uniforms, uYoung: { value: lit('broodkeeper-young', '#ffc48a') }, uYoungTip: { value: lit('broodkeeper-young-tip', '#f2e4dc') } }, vertexShader: YOUNG_VERTEX, fragmentShader: YOUNG_FRAGMENT, side: THREE.DoubleSide })); this.mesh.name = 'broodkeeper young'; this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true; brain.jungle.root.add(this.mesh);
  }
  dispose() { this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
  reset() { this.young.length = 0; this.mesh.visible = false; this.gone = 0; this.next = 0; this.act = this.name = null; this.crack = 0; this.sang = 0; }
  start() { this.next = roll(...this.every); this.pick(); }
  // the next thing he does (or `name`)
  pick(name) {
    const b = this.b, all = Object.keys(ACTS).filter((q) => q !== this.name); let r = random() * all.reduce((s, q) => s + ACTS[q].odds, 0); if (!name) for (const q of all) { name = q; if ((r -= ACTS[q].odds) < 0) break; }
    this.name = name; const A = this.act = ACTS[name].make(b); if (!A.to && !A.path) A.to = [...near(b, roll(0.1, 0.6)), 0.2]; b.play('life', A.secs, A.keys); b.fade = 0.7; this.yaw = A.yaw ?? b.yaw + roll(-1.4, 1.4);
  }
  // one of them is out
  hatch() {
    const b = this.b; if (this.gone >= EGGS) return; const n = this.gone++; this.crack = n; b.sound('brood-hatch', (n % 7) / 6, b.model.eggsAt); b.sound('brood-chord', min(1, 0.3 + this.gone / 12)); b.model.hatched = n;
    const p = b.model.eggsAt; this.young.push({ t: 0, x: p.x, y: p.y, z: p.z, vx: 0, vy: 0.05, vz: 0, own: random(), hand: n % 2 ? 1 : -1, a: atan2(p.x - b.model.eyeAt.x, p.z - b.model.eyeAt.z) }); if (this.young.length > MOST) this.young.shift();
    for (let i = 0; i < 5; i++) b.streak(new THREE.Vector3(p.x, p.y, p.z), sin(i * 1.3) * 0.3, cos(i * 1.3) * 0.3, 0.009, 0.5, 0.25); this.lookUp = 5.5;
  }
  // his day; he leaves off to watch one go
  update(dt) {
    const b = this.b, A = this.act; if ((this.next -= dt) < 0) { this.next = roll(...this.every); this.hatch(); }
    if (A.path) { const k = min(0.999, b.t / A.secs) * A.path.length, i = floor(k), p = A.path[i]; b.swim(p[0], p[1], p[2], 0.42, dt, 2.4); } else { if (A.you) { const a = b.toward + PI + 0.6; A.to[0] = b.px + sin(a) * 0.3; A.to[1] = b.pz + cos(a) * 0.3; if (!b.firm(A.to[0], A.to[1], 0.06)) { A.to[0] = b.x; A.to[1] = b.z; } } b.swim(...A.to, 0.2, dt, 1.8); }
    const go = hypot(b.vx, b.vz); b.turnTo(go > 0.07 ? atan2(b.vx, b.vz) : A.you ? b.toward + 1.1 : this.yaw, go > 0.07 ? 1.8 : 1.2, dt); for (const [at, what] of A.cues || []) if (b.now(at)) what(b);
    b.eyes = this.lookUp > 0 && this.young.length ? [2, 2] : A.eyes; if (b.t >= A.secs) this.pick();
  }
  // those in the air: up and once round his head, then the wind has them
  fly(dt) {
    const b = this.b, M = b.model, W = b.wall, C = this.crack; this.lookUp = max(0, (this.lookUp || 0) - dt); if (this.gone) M.hatched = min(this.gone, max(M.hatched, C) + dt * 0.8);
    for (const Y of this.young) {
      Y.t += dt; const e = M.eyeAt, t = Y.t, off = smooth(3.2, 5.2, t); Y.a += dt * 1.9 * Y.hand * (1 - off); const r = 0.10 + 0.05 * sin(Y.own * 9 + t), k = 1 - exp(-3 * dt), wind = 0.16 + 0.055 * max(0, t - 4);
      const wx = mix((e.x + sin(Y.a) * r - Y.x) * 2.6, W.ox * wind + W.oz * 0.10 * sin(t * 0.9 + Y.own * 6), off), wz = mix((e.z + cos(Y.a) * r - Y.z) * 2.6, W.oz * wind - W.ox * 0.10 * sin(t * 0.9 + Y.own * 6), off), wy = mix((e.y + 0.03 + 0.04 * sin(t * 1.7) - Y.y) * 2, 0.05 + 0.05 * sin(t * 1.3 + Y.own * 5), off);
      Y.vx += (wx - Y.vx) * k; Y.vy += (wy - Y.vy) * k; Y.vz += (wz - Y.vz) * k; Y.x += Y.vx * dt; Y.y += Y.vy * dt; Y.z += Y.vz * dt;
    }
    this.young = this.young.filter((Y) => Y.t < GONE); const last = this.young.at(-1); if (last) { if (last.t < dt * 1.5) this.watching.set(last.x, last.y, last.z); else this.watching.lerp(_p.set(last.x, last.y, last.z), 1 - exp(-6 * dt)); }
    this.young.forEach((Y, i) => { this.at.setXYZW(i, Y.x, Y.y, Y.z, 0.052 * smooth(0, 1.4, Y.t) * smooth(GONE, GONE - 3, Y.t)); this.way.setXYZW(i, atan2(Y.vx, Y.vz), Math.atan2(Y.vy, hypot(Y.vx, Y.vz) + 0.05), Y.own, smooth(2.5, 0.2, Y.t)); }); this.at.needsUpdate = this.way.needsUpdate = true; this.mesh.geometry.instanceCount = this.young.length; this.mesh.visible = this.young.length > 0;
  }
}
const _p = new THREE.Vector3(), mix = (a, b, k) => a + (b - a) * k;

// one of them, 1 long: a thread of a body along z with a nose, and a pair of leaves here and there
let made = null;
function small() {
  if (made) return made; const at = [], nor = [], on = [], ix = [], put = (x, y, z, N, u, leaf) => { at.push(x, y, z); nor.push(...N); on.push(u, leaf); return at.length / 3 - 1; }, fat = [0.012, 0.022, 0.02, 0.055, 0.035, 0.07, 0.06, 0.035, 0.022, 0.004], n = fat.length;
  for (let j = 0; j < n; j++) for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; put(cos(a) * fat[j], sin(a) * fat[j] * 1.3, 0.5 - j / (n - 1), [cos(a), sin(a), 0], j / (n - 1), 0); } for (let j = 0; j < n - 1; j++) for (let i = 0; i < 5; i++) { const a = j * 5 + i, b = j * 5 + (i + 1) % 5; ix.push(a, b, a + 5, a + 5, b, b + 5); }
  for (const [u, up, long] of [[0.36, 1, 0.26], [0.36, -1, 0.18], [0.58, 1, 0.30], [0.58, -1, 0.22], [0.78, 1, 0.22], [0.92, -1, 0.16]]) for (const s of [-1, 1]) { const z = 0.5 - u, a = put(0, 0, z + 0.03, [s, 0, 0], u, 0), b = put(s * long * 0.4, up * long * 0.75, z + 0.03, [s, 0, 0], u, 0.6), c = put(s * long * 0.35, up * long * 0.55, z - long * 0.35, [s, 0, 0], u, 0.6), d = put(s * long * 0.6, up * long * 1.05, z - long * 0.4, [s, 0, 0], u, 1); ix.push(a, b, c, c, b, d); }
  made = new THREE.BufferGeometry(); made.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); made.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); made.setAttribute('aOn', new THREE.Float32BufferAttribute(on, 2)); made.setIndex(ix); return made;
}
const YOUNG_VERTEX = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec2 aOn; attribute vec4 iAt, iWay; varying vec3 vN, vP; varying vec3 vOn; varying float vHaze;   // iWay: which way it goes, how steeply, a number of its own, how curled it still is
void main() {
  vec3 p = position; float u = aOn.x, t = uT * 7.0 + iWay.z * 40.0; p.x += 0.10 * u * sin(t - u * 5.0) + aOn.y * 0.05 * sin(t * 0.8 - u * 5.0 - 1.0); p.y += 0.05 * u * sin(t * 0.6 - u * 3.0);
  { float a = iWay.w * (0.5 - p.z) * 4.5, c = cos(a), s = sin(a), r = 0.5 - p.z; p.z = 0.5 - r * mix(1.0, 0.45, iWay.w) * c; p.y -= r * mix(1.0, 0.45, iWay.w) * s; }      // (it uncurls as it goes)
  float cp = cos(iWay.y), sp = sin(iWay.y), cy = cos(iWay.x), sy = sin(iWay.x); mat3 M = mat3(cy, 0.0, -sy, 0.0, 1.0, 0.0, sy, 0.0, cy) * mat3(1.0, 0.0, 0.0, 0.0, cp, -sp, 0.0, sp, cp);
  vP = iAt.xyz + M * p * iAt.w; vN = M * normal; vOn = vec3(aOn, iWay.z); vec4 mv = viewMatrix * vec4(vP, 1.0); gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const YOUNG_FRAGMENT = /* glsl */`${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uYoung, uYoungTip; varying vec3 vN, vP, vOn; varying float vHaze;
void main() {
  #include <logdepthbuf_fragment>
  vec3 v = normalize(cameraPosition - vP), n = normalize(vN); if (dot(n, v) < 0.0) n = -n; float nv = dot(n, v);
  vec3 col = mix(uYoung, uYoungTip, max(vOn.y, 0.7 * pow(1.0 - nv, 2.0))) * (mix(uUnder, uSky, n.y * 0.5 + 0.5) * 0.8 + 0.85 + 0.2 * sin(uT * 2.0 + vOn.z * 20.0)); col *= 1.0 - 0.9 * smoothstep(0.045, 0.02, abs(vOn.x - 0.33)) * step(vOn.y, 0.01) * smoothstep(0.7, 0.9, abs(n.x));
  gl_FragColor = vec4(mix(col, uHaze, vHaze * 0.6), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
