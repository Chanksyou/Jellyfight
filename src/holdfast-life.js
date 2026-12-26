// The healed Holdfast's days (src/holdfast.js hands over here once it is well). What it held so hard for, the sea, it goes back into by itself: over the edge, down the columns, and in. It comes
// up rose red and sea green, shines a while, and climbs the highest column there is, where it lies facing the dawn with its eyes half shut; small crabs come out on its back and pick it clean. Between
// that it ambles about its rock, scrapes the green film off it, blows the last salt out of its nose, and nods to you when you come up to it. What it does next, where and for how long is rolled anew.
//
// Each thing it does is a generator in Life, that runs till it `yield`s for the next frame (`L.dt`); a new one is one more, with its place in `next`.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { LOOK } from './look.js';
import { SIZE, smooth, wrap } from './holdfast-model.js';

const { sin, cos, hypot, atan2, PI, abs, min, max, floor, exp } = Math, TAU = PI * 2, roll = (a, b) => a + (b - a) * Math.random(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), out3 = new Float64Array(3);
const AMBLE = { crest: [[0, 0.55]], eye: [[0, 1]], look: [[0, 0.5]] }, CRABS = 4;

// ------------------------------------------------------------------ the crabs: one draw, a shell with six legs and two claws each
function crabShape() {
  const p = [], n = [], ix = [], ball = (x, y, z, a, b, c, w) => { const k = p.length / 3; for (let j = 0; j <= 3; j++) for (let i = 0; i < 7; i++) { const u = i / 7 * TAU, v = j / 3 * PI, X = sin(v) * cos(u), Y = cos(v), Z = sin(v) * sin(u); p.push(x + X * a, y + Y * b, z + Z * c); n.push(X, Y, Z, w); } for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) { const q = k + j * 7 + i, r = k + j * 7 + (i + 1) % 7; ix.push(q, r, q + 7, r, r + 7, q + 7); } };
  ball(0, 0.55, 0, 1, 0.42, 0.72, 0); for (const s of [-1, 1]) { ball(s * 0.85, 0.42, 0.82, 0.32, 0.22, 0.42, 1); for (let i = 0; i < 3; i++) { const z = 0.35 - i * 0.42; ball(s * 1.12, 0.42, z, 0.5, 0.10, 0.10, 2 + i * 0.2 + (s > 0 ? 0.1 : 0)); ball(s * 1.62, 0.2, z * 1.15, 0.12, 0.26, 0.08, 2 + i * 0.2 + (s > 0 ? 0.1 : 0)); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 4)); g.setIndex(ix); return g;
}
const VERT = `${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aN; attribute vec2 aGo; varying vec3 vN, vAt; varying float vHaze, vTop;
void main() {
  vec3 p = position; float k = aN.w; if (k > 1.5) { float w = aGo.x * 26.0 + k * 30.0; p.y += 0.16 * max(0.0, sin(w)) * step(0.02, aGo.y); p.z += 0.14 * cos(w) * aGo.y; } else if (k > 0.5) p.yz += vec2(0.18, 0.05) * max(0.0, sin(uT * 3.1 + aGo.x * 5.0 + p.x)) * (1.0 - aGo.y);
  vec4 w = instanceMatrix * vec4(p, 1.0); vAt = w.xyz; vN = normalize(mat3(instanceMatrix) * aN.xyz); vTop = position.y; vec4 mv = viewMatrix * w; gl_Position = projectionMatrix * mv; vHaze = hazeAt(-mv.z);
  #include <logdepthbuf_vertex>
}`;
const FRAG = `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uShell; varying vec3 vN, vAt; varying float vHaze, vTop;
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(cameraPosition - vAt), j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float d = dot(j, j); vec3 col = uShell * (0.6 + 0.6 * vTop); col *= (mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * max(0.0, dot(n, uMoonDir))) * 1.7 + uJellyColor * uJellyLight / (d + 0.02); col += uSky * 0.25 * pow(1.0 - abs(dot(n, v)), 3.0);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Life {
  constructor(h) { this.h = h; this.crabs = Array.from({ length: CRABS }, (_, i) => ({ i, bone: 3, to: 3, side: 0, aside: 0, on: 0, wait: 0, step: i, gone: 0, yaw: 0 })); }
  reset() { this.day = null; this.last = null; this.met = 0; this.calm = 0; this.show = 0; if (this.mesh) this.mesh.visible = false; for (const c of this.crabs) c.on = 0; this.want = 0; }
  // the way the dawn is
  get dawn() { const M = this.h.jungle.uniforms.uMoonDir.value; return atan2(M.x, M.z); }
  start() { this.h.play('amble', 9e9, AMBLE); this.day = this.days(); this.last = null; }
  update(dt, you) { this.dt = dt; this.you = you; this.met = max(0, this.met - dt); this.day?.next(); this.creep(dt); this.h.wet += ((this.dry ?? 0.45) - this.h.wet) * (1 - exp(-dt * 0.12)); }
  *days() {
    yield* this.wait(1.2); yield* this.swim(); for (;;) { yield* this.bask(); for (let i = 0, n = 2 + floor(roll(0, 3)); i < n; i++) yield* this.next(); if (Math.random() < 0.6) yield* this.swim(); }
  }
  *next() { const can = ['graze', 'blow', 'stretch', 'gaze'].filter((a) => a !== this.last), a = this.last = can[floor(Math.random() * can.length)]; yield* this[a](); }
  // `secs` of whatever it is doing; and if you've come up to it, it says so
  *wait(secs) { const h = this.h; for (let t = 0; t < secs; t += this.dt) { yield; if (h.far < 0.5 && !this.met && h.move === 'amble') yield* this.greet(); } }
  // it turns to you, and nods, slowly, twice
  *greet() { const h = this.h; this.met = 14; h.play('greet', 2.6, { crest: [[0, 0.55], [0.6, 0.9], [2.6, 0.55]], eye: [[0, 1], [0.5, 0.35]], hp: [[0, 0], [0.7, 0.45], [1.05, -0.2], [1.4, 0.4], [1.8, -0.15], [2.4, 0.05]], neck: [[0, 0], [0.7, 0.25], [1.05, -0.1], [1.4, 0.2], [1.8, -0.1], [2.4, 0]], lids: [[1.8, 1], [2, 0.2], [2.4, 1]] }); h.sound('holdfast-well', 0.5); for (let t = 0; t < 2.6; t += this.dt) { h.turnTo(this.you + h.side * 0.5, 4, this.dt, 1.6); yield; } h.play('amble', 9e9, AMBLE); }
  // it ambles to (x, z), as far as there is rock for it, and not through you
  *walk(x, z, pace = 0.17) {
    const h = this.h; if (h.move !== 'amble') h.play('amble', 9e9, AMBLE); let v = 0; for (let t = 0; t < 12; t += this.dt) { const dx = x - h.x, dz = z - h.z, d = hypot(dx, dz); if (d < 0.02) break; const a = atan2(dx, dz), off = wrap(a - h.yaw); h.turnTo(a, 5, this.dt, 2.2); const near = h.far < 0.24 && abs(wrap(this.you - h.yaw)) < 1; v += ((near ? 0 : pace * smooth(1.1, 0.3, abs(off)) * min(1, 0.25 + d * 6)) - v) * (1 - exp(-6 * this.dt)); const X = h.x + sin(h.yaw) * v * this.dt, Z = h.z + cos(h.yaw) * v * this.dt; if (!h.open(X, Z, 0.08) && h.open(h.x, h.z, 0.08)) break; h.x = X; h.z = Z; yield; }
  }
  // somewhere else on its rock
  *elsewhere() { const h = this.h; for (let i = 0; i < 12; i++) { const a = roll(0, TAU), d = roll(0.15, 0.6), x = sin(a) * d, z = cos(a) * d; if (h.open(x, z) && hypot(x - h.x, z - h.z) > 0.2) { yield* this.walk(x, z); return; } } yield; }
  // up onto something, or down off it: gathered, over, and down on its forefeet
  *hop(x, z, yaw, high = 0.06) {
    const h = this.h, x0 = h.x, z0 = h.z, G = (a, b) => h.ground(h.home.x + a, h.home.z + b), y0 = G(x0, z0), y1 = G(x, z), secs = 0.42; h.play('hop', 1.1, { crouch: [[0, 0], [0.35, 0.8], [0.45, -0.2, 'out'], [0.8, 0], [0.88, 0.8, 'out'], [1.1, 0.4]], long: [[0, 0], [0.35, -0.8], [0.5, 0.9, 'out'], [0.9, -0.4], [1.1, 0]], reach: [[0.4, 0], [0.65, 1], [0.95, 0]], crest: [[0, 0.5], [0.6, 0.9], [1.1, 0.5]], eye: [[0, 0]] }); h.sound('holdfast-crouch', 0.3);
    for (let t = 0; t < 0.4; t += this.dt) { h.turnTo(atan2(x - x0, z - z0), 10, this.dt, 8); yield; } for (let t = 0; t < secs; t += this.dt) { const f = min(1, t / secs); h.x = x0 + (x - x0) * f; h.z = z0 + (z - z0) * f; h.hopY = max(0.004, y0 + (y1 - y0) * f + 4 * high * f * (1 - f) + max(0, y1 - y0) * f * (1 - f) - G(h.x, h.z)); h.hopTilt = (y1 > y0 ? 0.55 : -0.4) * sin(PI * min(1, f * 1.1)); yield; }
    h.x = x; h.z = z; h.hopY = h.hopTilt = 0; h.sound('holdfast-lands', 0.3); h.chips(x, z, 3, 0.25); for (let t = 0; t < 0.35; t += this.dt) { if (yaw !== undefined) h.turnTo(yaw, 6, this.dt, 5); yield; }
  }

  // into the sea: over the edge as in the fight, but as one who has the time; and a while later up over another, streaming
  *swim() {
    const h = this.h; if (!h.edges.length) { yield; return; } const A = h.edgeBy((E) => -hypot(E.x - h.x, E.z - h.z) + roll(0, 0.3)), far = (E) => hypot(E.x - A.x, E.z - A.z), B = h.edgeBy((E) => (far(E) > 0.3 ? 1 : 0) + roll(0, 1)), sea = h.home.y - 0.05; yield* this.walk(A.x - A.nx * 0.17, A.z - A.nz * 0.17, 0.2); if (hypot(h.x - A.x, h.z - A.z) > 0.24) { yield; return; }
    h.play('over', 9e9, { crest: [[0, 0.5]], eye: [[0, 0]], look: [[0, 0]] }); const a = atan2(A.nx, A.nz); for (let t = 0; t < 1 && abs(wrap(a - h.yaw)) > 0.06; t += this.dt) { h.turnTo(a, 7, this.dt, 3); yield; } const from = -hypot(A.x - h.x, A.z - h.z), foot = min(0.75, sea); h.hang(A, 1); const deep = h.model.fallen(foot);
    for (let t = 0, secs = 2.4; t < secs; t += this.dt) { const u = t / secs; h.s = from + (deep + 0.2 - from) * (u * u * (2.1 - 1.1 * u)); h.over = smooth(0, 0.22, u); h.yaw = a; this.edgeOf(A); if (!h.away && h.s > deep) { this.splash(A, foot, 16); h.away = true; } yield; }
    h.away = true; h.wet = 1; for (let t = 0, secs = roll(5, 9), next = 1; t < secs; t += this.dt) { const u = smooth(0, 1, t / secs); h.x = A.x + (B.x - A.x) * u; h.z = A.z + (B.z - A.z) * u; if (t > next) { next = t + roll(1, 2.2); h.sound('holdfast-swims', 0.4, h.spot(h.x + A.nx * 0.5, h.z + A.nz * 0.5, _w)); } yield; }
    h.hang(B, -1); const up = h.model.fallen(foot); h.over = 1; h.s = up + 0.1; h.yaw = atan2(-B.nx, -B.nz); this.edgeOf(B); h.putDown(); h.away = false; this.splash(B, foot, 10); h.play('over', 9e9, { crest: [[0, 0.2], [2.4, 0.4]], eye: [[0, 0]], look: [[0, 0], [2, 0.4]] }); const top = -0.40;
    for (let t = 0, secs = 2.8; t < secs; t += this.dt) { const u = t / secs, g = sin(u * 16); h.s = up + 0.1 + (top - up - 0.1) * (u + 0.012 * g) * 1; h.over = smooth(1, 0.86, u); this.edgeOf(B); if (Math.random() < this.dt * 14) h.owner.fx.burst(h.model.hipsAt, LOOK.list('holdfast-spray', ['#dff1f4', '#a9d5de', '#ffffff']), 1, 0.004, 0.2, h.home.y - 0.6); yield; }
    h.over = 0; h.s = 0; h.x = B.x + B.nx * top; h.z = B.z + B.nz * top; h.play('shake', 1.3, { shake: [[0, 0], [0.2, 1], [0.7, 0.9], [0.95, 0]], crest: [[0, 0.3], [0.3, 1.1], [0.9, 0.8], [1.3, 0.55]], roll: [[0, 0], [0.25, 0.2], [0.45, -0.2], [0.65, 0.15], [0.9, 0]], eye: [[0, 0]], look: [[0, 0]], lids: [[0, 1], [0.2, 0.1], [0.9, 1]] }); h.sound('holdfast-swims', 0.7); h.owner.fx.burst(h.model.chest, LOOK.list('holdfast-spray', ['#dff1f4', '#a9d5de', '#ffffff']), 14, 0.004, 0.6, h.home.y); yield* this.wait(1.2); h.blows(4);
  }
  edgeOf(E) { const h = this.h, k = max(-0.4, min(0.05, h.s)); h.x = E.x + E.nx * k; h.z = E.z + E.nz * k; }
  splash(E, foot, n) { const h = this.h, p = _v.set(h.home.x + E.x + E.nx * 0.05, E.y - foot, h.home.z + E.z + E.nz * 0.05); h.sound('holdfast-splash', 0.8, p); h.owner.fx.burst(p, LOOK.list('holdfast-spray', ['#dff1f4', '#a9d5de', '#ffffff']), n, 0.006, 0.8, p.y - 0.01); }

  // up on the highest column there is, its chest to the dawn. An eye opens for you, and shuts. The crabs come out
  *bask() {
    const h = this.h, q = h.tall.reduce((a, b) => (!a || b.y > a.y ? b : a), null), a = this.dawn, X = q ? q.x - h.home.x + sin(a) * 0.03 : 0, Z = q ? q.z - h.home.z + cos(a) * 0.03 : 0; if (q) { if (!h.nearest(X - sin(a) * 0.26, Z - cos(a) * 0.26, _v)) { yield; return; } yield* this.walk(_v.x, _v.z, 0.2); yield* this.hop(X, Z, a); }
    h.play('bask', 9e9, { crouch: [[0, 0.3], [1.5, 0.95]], crest: [[0, 0.6], [2, 0.95], [3.5, 0.7]], hp: [[0, 0], [1.6, 0.42]], neck: [[0, 0], [1.6, 0.2]], lids: [[0, 1], [2, 0.35], [6, 0.18]], look: [[0, 0.2], [2, 0]], eye: [[0, 0]], tail: [[0, 0], [2, 0.35]], long: [[0, 0], [2, 0.4]] }); this.calm = 1;
    for (let t = 0, secs = roll(24, 40), peek = 4; t < secs; t += this.dt) { h.turnTo(a, 3, this.dt, 1.5); if (t > 2.5) this.want = CRABS; if (t > secs - 3) this.want = 0; h.turnedBask = true; if (t > peek && h.far < 1) { peek = t + roll(4, 8); h.keys = { ...h.keys, wink: [[h.t, 0], [h.t + 0.3, wrap(this.you - h.yaw) > 0 ? -0.9 : 0.9], [h.t + 2, wrap(this.you - h.yaw) > 0 ? -0.9 : 0.9], [h.t + 2.5, 0]], lids: [[h.t, 0.2], [h.t + 0.35, 1], [h.t + 2, 0.95], [h.t + 2.6, 0.18]] }; } yield; }
    this.want = 0; this.calm = 0; yield* this.wait(0.8); if (q && h.nearest(X * 0.6, Z * 0.6, _v)) yield* this.hop(_v.x, _v.z); h.play('amble', 9e9, AMBLE);
  }
  // its nose to the rock: a scrape or two, a step on, another
  *graze() { const h = this.h; yield* this.elsewhere(); for (let i = 0, n = 2 + floor(roll(0, 3)); i < n; i++) { const s = Math.random() < 0.5 ? -1 : 1, T = 2.2; h.play('graze', T, { eye: [[0, 0]], look: [[0, 0]], crouch: [[0, 0.2], [0.5, 0.7], [T, 0.2]], neck: [[0, 0], [0.5, -0.45], [T - 0.4, -0.45], [T, 0]], hp: [[0, 0], [0.5, -0.7], [T - 0.4, -0.7], [T, 0]], hyaw: [[0.5, 0.3 * s], [0.9, -0.2 * s], [1.2, 0.25 * s], [1.6, -0.2 * s], [T, 0]], jaw: [[0.5, 0], [0.7, 0.5], [0.9, 0.05], [1.05, 0.5], [1.25, 0.05], [1.4, 0.4], [1.6, 0]], crest: [[0, 0.5]] }); for (let t = 0; t < T; t += this.dt) { if (h.now(0.9) || h.now(1.3)) h.sound('holdfast-claws', 0.12, h.model.nose); yield; } if (i < n - 1) yield* this.walk(h.x + sin(h.yaw + 0.5 * s) * 0.07, h.z + cos(h.yaw + 0.5 * s) * 0.07, 0.12); } h.play('amble', 9e9, AMBLE); yield* this.wait(roll(0.6, 1.6)); }
  *blow() { const h = this.h; yield* this.elsewhere(); yield* this.wait(0.8); h.play('sniff', 1.5, { hp: [[0, 0], [0.6, 0.4], [0.72, -0.1, 'in'], [1.2, 0.05]], puff: [[0, 0], [0.6, 0.5], [0.72, 0, 'in']], lids: [[0.4, 1], [0.65, 0.1], [1.1, 1]], crest: [[0, 0.55], [0.72, 0.8], [1.4, 0.55]] }); for (let t = 0; t < 1.5; t += this.dt) { if (h.now(0.7)) h.blows(7); yield; } h.play('amble', 9e9, AMBLE); yield* this.wait(roll(1, 2.5)); }
  *stretch() { const h = this.h; yield* this.elsewhere(); const s = Math.random() < 0.5 ? -1 : 1; h.play('stretch', 3.4, { long: [[0, 0], [1, 1.3], [2.2, 1.1], [3.2, 0]], arch: [[0, 0], [1, -0.9], [2.2, -0.7], [3.2, 0]], bend: [[0.8, 0], [1.6, 0.5 * s], [2.4, -0.4 * s], [3.2, 0]], hp: [[0, 0], [1, 0.5], [3.2, 0]], jaw: [[0.8, 0], [1.3, 0.9], [1.9, 0.8], [2.3, 0]], lids: [[0.7, 1], [1.2, 0.05], [2.2, 0.1], [2.6, 1]], crest: [[0, 0.55], [1.3, 1.15], [3.2, 0.55]], tail: [[0, 0], [1.4, -0.8 * s], [3.2, 0]], grip: [[0, 0], [1, 1], [2.4, 0]] }); yield* this.wait(3.4); h.play('amble', 9e9, AMBLE); yield* this.wait(roll(0.8, 2)); }
  // out to sea, from an edge
  *gaze() { const h = this.h; if (h.edges.length) { const E = h.edges[floor(Math.random() * h.edges.length)]; yield* this.walk(E.x - E.nx * 0.2, E.z - E.nz * 0.2); const a = atan2(E.nx, E.nz) + roll(-0.4, 0.4); h.play('gaze', 6, { look: [[0, 0]], eye: [[0, 0]], hp: [[0, 0], [1, 0.25]], neck: [[0, 0], [1, 0.2]], hyaw: [[0, 0], [2, 0.6], [3.4, 0.6], [4.4, -0.5], [6, 0]], crest: [[0, 0.55], [1.5, 0.8]], crouch: [[0, 0], [1, 0.35]] }); for (let t = 0; t < 6; t += this.dt) { h.turnTo(a, 3, this.dt, 1.4); yield; } h.play('amble', 9e9, AMBLE); } yield; }

  // ---- the crabs: out onto its back from under its sides, one after another; along it sideways, a stop, a peck; and gone again when it stirs
  creep(dt) {
    const h = this.h, any = this.want || this.crabs.some((c) => c.on > 0); if (!any) { if (this.mesh) this.mesh.visible = false; return; }
    if (!this.mesh) { const g = crabShape(); g.setAttribute('aN', g.getAttribute('normal')); g.deleteAttribute('normal'); g.setAttribute('aGo', this.go = new THREE.InstancedBufferAttribute(new Float32Array(CRABS * 2), 2).setUsage(THREE.DynamicDrawUsage)); const m = this.mesh = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ name: 'holdfast crabs', uniforms: { ...h.jungle.uniforms, uShell: { value: lit('holdfast-crab', '#e0713e') } }, vertexShader: VERT, fragmentShader: FRAG }), CRABS); m.name = 'holdfast crabs'; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; h.model.holder.add(m); }
    this.mesh.visible = true; const J = h.model.J; for (const c of this.crabs) {
      const want = c.i < this.want ? 1 : 0; if (!c.on && want && !c.wait) { c.wait = 0.4 + c.i * 1.1; c.bone = c.to = 2 + c.i * 1.6; c.side = c.i % 2 ? 1 : -1; c.a = 1.6; c.toA = 0.5; } if (c.wait > 0) c.wait = max(0, c.wait - dt); if (c.wait === 0 && want) c.on = min(1, max(c.on, 0.01) + dt * 2); if (!want) { c.toA = 1.75; if (c.a > 1.6) c.on = max(0, c.on - dt * 3); if (!c.on) c.wait = 0; }
      if (want && c.on === 1 && Math.random() < dt * 0.5) { c.to = max(1.6, min(8.4, c.bone + roll(-1.6, 1.6))); c.toA = roll(0.35, 1.1); } const was = c.bone, wasA = c.a, v = dt * 2.2; c.bone += max(-v, min(v, c.to - c.bone)); c.a += max(-v * 0.8, min(v * 0.8, c.toA - c.a)); const going = dt > 0 ? min(1, (abs(c.bone - was) + abs(c.a - wasA)) / v) : 0; c.gone += dt * going;
      const b = floor(c.bone), k = c.bone - b, A = J[b], B = J[min(14, b + 1)], a = c.a * c.side, r = (0.046 - 0.0025 * max(0, c.bone - 4) ** 1.3) * (c.a > 1.2 ? 1.05 : 1); out3[0] = sin(a); out3[1] = cos(a); for (let q = 0; q < 3; q++) { const n = A.R[q * 3] * out3[0] + A.R[q * 3 + 1] * out3[1]; _y.setComponent(q, n); _z.setComponent(q, A.R[q * 3 + 2]); _v.setComponent(q, A.at[q] * (1 - k) + B.at[q] * k + n * r); }
      _v.multiplyScalar(SIZE); _y.normalize(); _x.crossVectors(_y, _z).normalize(); _z.crossVectors(_x, _y); const s = 0.0125 * (1 - 0.16 * c.i) * c.on || 1e-6; c.yaw += (0.6 * sin(c.gone * 5 + c.i * 2) - c.yaw) * (1 - exp(-dt * 6)); _m.makeBasis(_x, _y, _z).multiply(_r.makeRotationY(PI / 2 * c.side + c.yaw)).scale(_s.setScalar(s)).setPosition(_v); this.mesh.setMatrixAt(c.i, _m); this.go.setXY(c.i, c.gone + c.i, going);
    } this.mesh.instanceMatrix.needsUpdate = this.go.needsUpdate = true;
  }
}
const _r = new THREE.Matrix4(), _s = new THREE.Vector3();
