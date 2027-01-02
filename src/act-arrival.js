// How the jelly comes into a land, as it left the one before (act-opening.js `WalkIn` plays it at the end of the flight; leaving.js is the other half):
//
//   FallIn   the bog: over the edge with the jungle's river, down its fall on to the shelf, into the shallows there, and out
//   RootIn   the shore: down the last of the great roots, on to the salt (shore-trees.js draws it)
//   WaveIn   the coast: a wave sets it down on the sand, and draws back
//
// Each is a way: `place(t)` is where the jelly is t s into it, `secs` how long it takes, and it ends where the run starts. `side`: which side of that the camera is to
// come round on (1, -1), to see it. Their times are `--arrive-*` in content/look.css. Reduce effects: the jelly walks in, as it did.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { smooth } from './jungle-land.js';
import { fallsOf } from './jungle-falls.js';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './coast-horizon.js';
import { sfx } from './sfx.js';

const { sin, cos, max, min, hypot, exp, PI } = Math, mix = (a, b, k) => a + (b - a) * k;

class Arrival {
  // on: the WalkIn it is for (`end`: where the run starts; ix, iz: the way in from there)
  constructor(world, on) { this.world = world; this.end = on.end; this.t = -1; this.ix = on.ix; this.iz = on.iz; this.side = 1; this.at = { x: 0, y: 0, z: 0, dx: on.ix, dz: on.iz, swims: false }; }
  // which side of the way in a spot is on
  sideOf(x, z) { return (z - this.end.z) * this.ix - (x - this.end.x) * this.iz > 0 ? 1 : -1; }
  ground(x, z) { return this.world.land.at(x, z); }
  // out: from (x, z) to where the run starts, u of the way
  over(x, z, u) { const A = this.at, l = hypot(this.end.x - x, this.end.z - z) || 1; A.x = mix(x, this.end.x, u); A.z = mix(z, this.end.z, u); A.dx = (this.end.x - x) / l; A.dz = (this.end.z - z) / l; A.y = this.ground(A.x, A.z); return A; }
  begin() {}
  // each step of it: from s `was` to `t`
  moved() {}
}

export class FallIn extends Arrival {
  constructor(mire, on) {
    super(mire, on); this.parts = LOOK.nums('arrive-fall-secs', [0.9, 0.45, 0.75, 1.6]); this.secs = this.parts.reduce((a, b) => a + b);
    this.river = mire.land.river; this.fall = fallsOf(this.river)[0];      // (the last but one: the jelly starts on the shelf, and the last goes off that into the bog)
    const p = this.fall.path; this.foot = p[p.length - 1]; this.side = this.sideOf(this.foot.x, this.foot.z); this.under = LOOK.num('arrive-fall-under', 0.05);
  }
  place(t) {
    const A = this.at, [rides, falls, dips, out] = this.parts, { river, fall, foot } = this, [fx, fz] = fall.dir; A.swims = t < rides + falls + dips;
    if (t < rides) {      // on the river, and over
      const i = max(0, fall.i - (1 - t / rides) * 14), a = river[i | 0], b = river[min(fall.i, (i | 0) + 1)], k = i % 1; A.x = mix(a.x, b.x, k); A.z = mix(a.z, b.z, k); A.y = mix(a.y, b.y, k) - 0.01; A.dx = fx; A.dz = fz; return A;
    }
    if (t < rides + falls) { const q = (t - rides) / falls, p = fall.path, i = min(p.length - 1.001, q * (0.35 + 0.65 * q) * (p.length - 1)), a = p[i | 0], b = p[(i | 0) + 1], k = i % 1, o = 0.03 * smooth(0, 0.3, q); A.x = mix(a.x, b.x, k) + fx * o; A.y = mix(a.y, b.y, k); A.z = mix(a.z, b.z, k) + fz * o; A.dx = fx; A.dz = fz; return A; }
    const d = (t - rides - falls) / dips, x = foot.x + fx * 0.03, z = foot.z + fz * 0.03, u = d < 1 ? 0.14 * d * d : 0.14 + 0.86 * (1 - (1 - min(1, (d - 1) * dips / out)) ** 1.35), sunk = d < 2 ? exp(-1.1 * d) * sin(PI * d) * this.under * (d < 1 ? 1.35 : 0.3) : 0;
    this.over(x, z, u); A.y = max(A.y - 0.004, mix(fall.foot - 0.012, A.y, smooth(0.14, 0.34, u)) - sunk); return A;      // (d 0 to 1: down to the bed of the shallows, and up; then a last small bob)
  }
  moved(was, t) {
    const [rides, falls, dips] = this.parts, hit = rides + falls, A = this.at, R = this.world.ripples, at = (s) => was < s && t >= s;
    if (at(hit)) { sfx.land(1); R.push(A.x, A.z, 0.07, 1.5); this.spray(A, 16, 0.75); }
    if (at(hit + dips * 0.72)) { R.push(A.x, A.z, 0.05, 1); this.spray(A, 7, 0.4); }
    if (t > hit && t < hit + dips + 0.3 && ((t * 7) | 0) !== ((was * 7) | 0)) R.push(A.x, A.z, 0.03, 0.6);
  }
  spray(A, n, up) { this.fx?.burst({ x: A.x, y: this.fall.foot + 0.01, z: A.z, clone() { return new THREE.Vector3(this.x, this.y, this.z); } }, LOOK.list('arrive-fall-drops', ['#cfe8e0', '#5f7f78']), n, 0.007, up, this.fall.foot - 0.02); }
}

export class RootIn extends Arrival {
  // line: along the back of the root, { x, y, z }, from over the edge down to the salt
  constructor(shore, on, line) {
    super(shore, on); [this.comes, this.stays] = LOOK.nums('arrive-root-secs', [2.6, 1]); this.secs = this.comes + this.stays; this.side = LOOK.num('arrive-root-side', 1);
    const P = this.line = line.map((p) => ({ x: p.x, y: p.y, z: p.z })); let s = 0; P.push({ x: on.end.x, y: on.end.y + 0.002, z: on.end.z }); P.forEach((p, i) => { if (i) s += hypot(p.x - P[i - 1].x, p.y - P[i - 1].y, p.z - P[i - 1].z); p.s = s; }); this.long = s;
  }
  place(t) {
    const A = this.at, P = this.line, u = min(1, t / this.comes), s = this.long * (0.1 + 0.9 * (u < 1 ? 1 - (1 - u) ** 1.25 : 1)); let i = 1; while (i < P.length - 1 && P[i].s < s) i++;
    const a = P[i - 1], b = P[i], k = min(1, (s - a.s) / (b.s - a.s || 1)), l = hypot(b.x - a.x, b.z - a.z) || 1; A.x = mix(a.x, b.x, k); A.y = max(mix(a.y, b.y, k), this.ground(mix(a.x, b.x, k), mix(a.z, b.z, k))); A.z = mix(a.z, b.z, k); A.dx = (b.x - a.x) / l; A.dz = (b.z - a.z) / l; return A;
  }
  moved(was, t) { const A = this.at, on = this.world.weave; if (t < this.comes && ((t * 5) | 0) !== ((was * 5) | 0)) on.pulse(A.x, A.z, 0.45); }
}

// The wave is a thin sheet of water over the ground from the sea's edge to a little past where the run starts: how far up it its front has got is all that moves. One draw, only while it is about
const ALONG = 44, ACROSS = 34;
export class WaveIn extends Arrival {
  constructor(coast, on) {
    super(coast, on); const { end } = this; [this.comes, this.stays, this.goes] = LOOK.nums('arrive-wave-secs', [1.5, 0.35, 1.9]); this.drifts = 0.7; this.after = LOOK.num('arrive-wave-after', 1.1); this.secs = this.drifts + this.comes + this.after;
    // the nearest sea
    let far = 9, way = 0; for (let i = 0; i < 48; i++) { const a = i * PI / 24; for (let r = 0.2; r < min(far, 2); r += 0.03) if (this.ground(end.x + cos(a) * r, end.z + sin(a) * r) < -0.015) { far = r; way = a; break; } }
    this.ok = far < 2; if (!this.ok) return;
    this.sx = -cos(way); this.sz = -sin(way); this.far = far; this.out = 0.34; this.long = far + this.out + 0.3; this.wide = LOOK.num('arrive-wave-wide', 0.75); this.thick = LOOK.num('arrive-wave-thick', 0.04); this.side = -this.sideOf(end.x - this.sx, end.z - this.sz);
    const at = [], on_ = [], ix = [], n = ACROSS + 1; for (let i = 0; i <= ALONG; i++) for (let j = 0; j <= ACROSS; j++) { const d = i / ALONG * (this.long + 0.2), c = (j / ACROSS * 2 - 1), x = end.x - this.sx * (far + this.out - d) - this.sz * c * this.wide, z = end.z - this.sz * (far + this.out - d) + this.sx * c * this.wide; at.push(x, max(0, this.ground(x, z)), z); on_.push(d, c); if (i && j) { const k = i * n + j; ix.push(k, k - n, k - 1, k - 1, k - n, k - n - 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aOn', new THREE.Float32BufferAttribute(on_, 2)); g.setIndex(ix);
    this.u = { uWave: { value: new THREE.Vector4(0, this.long, this.thick, 0) } };      // how far up its front is, how long it is, how thick, and how far on its going is (0..1)
    const m = this.sheet = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'the wave it comes in on', transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      uniforms: { ...coast.uniforms, ...this.u, uShoalIn: { value: lit('arrive-wave-water', '#2f6f74') }, uFoamIn: { value: lit('arrive-wave-foam', '#dfeaf0') } },
      vertexShader: `#include <common>
        #include <logdepthbuf_pars_vertex>
        ${SHARED}
        attribute vec2 aOn; uniform vec4 uWave; varying vec3 vAt; varying vec3 vOn;
        void main() {
          float ragged = 0.07 * sin(aOn.y * 5.0 + 1.0) + 0.035 * sin(aOn.y * 13.0 + uWave.x * 3.0), behind = uWave.x - 0.3 * aOn.y * aOn.y + ragged - aOn.x, deep = uWave.z * smoothstep(0.0, 0.2, behind) * (1.0 - 0.72 * uWave.w) * (1.0 + 0.5 * exp(-pow((behind - 0.16) / 0.09, 2.0)) * (1.0 - uWave.w));
          vAt = position + vec3(0.0, deep + 0.003, 0.0); vOn = vec3(behind, aOn.y, deep); vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;
        #include <logdepthbuf_vertex>
        }`,
      fragmentShader: `#include <common>
        #include <logdepthbuf_pars_fragment>
        ${SHARED}${SKY}
        uniform vec4 uWave; uniform vec3 uShoalIn, uFoamIn; varying vec3 vAt, vOn;
        void main() {
        #include <logdepthbuf_fragment>
        float behind = vOn.x, side = 1.0 - smoothstep(0.62, 0.98, abs(vOn.y)); if (behind < 0.0 || side < 0.01) discard;
        vec3 eye = cameraPosition - vAt, v = normalize(eye), to = uJ + vec3(0.0, 0.05, 0.0) - vAt; vec2 p = vAt.xz; vec4 a = texture2D(uNoise, p * 1.9 + uT * 0.03), b = texture2D(uNoise, p * 5.3 - uT * 0.05 + 0.37);
        vec3 n = normalize(vec3((a.g - 0.5) * 0.5 + (b.r - 0.5) * 0.3, 1.0, (a.b - 0.5) * 0.5 + (b.g - 0.5) * 0.3)), light = uSky * 0.62 + uMoon * 0.42 + uJellyColor * uJellyLight * 0.35 / (dot(to, to) + 0.05), r = reflect(-v, n); r.y = abs(r.y);
        float glance = 0.04 + 0.96 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 4.0), web = min(abs(a.r + 0.35 * (b.g - 0.5) - 0.5), abs(a.g + 0.3 * (b.r - 0.5) - 0.5)), old = smoothstep(0.05, 0.55, behind);
        float lip = smoothstep(0.0, 0.012, behind) * smoothstep(0.1 + 0.07 * a.r, 0.015, behind), lace = smoothstep(0.06 * (1.0 - 0.65 * old), 0.006, web) * (1.0 - 0.85 * old) * smoothstep(0.3, 0.6, a.b + 0.3 * (1.0 - old)), foam = clamp(lip * (0.55 + 0.6 * b.b) * (1.0 - 0.5 * uWave.w) + lace * 0.55, 0.0, 1.0);
        vec3 col = mix(uShoalIn * light, skyAt(r), glance); col = mix(col, uFoamIn * light * 0.95, foam);
        float cover = max(foam * 0.9, mix(0.3, 0.8, glance) * smoothstep(0.0, 0.03, behind)) * side * smoothstep(0.0, 0.3, uWave.y - behind - 0.0) * (1.0 - smoothstep(0.75, 1.0, uWave.w));
        gl_FragColor = vec4(mix(col, hazeOf(-v), hazeAt(length(eye))), cover);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }` })); m.name = 'the wave it comes in on'; m.visible = false; m.frustumCulled = false; m.renderOrder = 2; m.userData.noCollide = m.userData.noCameraFade = true; coast.root.add(m);
  }
  // how far up its front is, t s in
  front(t) { const s = t - this.drifts, top = this.long + 0.02, up = min(1, max(0, s / this.comes)); return s < this.comes + this.stays ? top * (1 - (1 - up) ** 1.7) : top * (1 - min(1, (s - this.comes - this.stays) / this.goes) ** 1.6); }
  place(t) {
    const A = this.at, { end, sx, sz, far, out } = this, s = t - this.drifts, whole = far + out, set = this.comes * 0.8, d = s < 0 ? 0.06 * smooth(-0.9, 0, s) : s > set ? whole : max(0.06, min(whole, this.front(t) - 0.13)), rides = s < set;
    A.x = end.x - sx * (whole - d); A.z = end.z - sz * (whole - d); const low = max(0, this.ground(A.x, A.z)), deep = this.thick * smooth(0, 0.2, this.front(t) - d); A.swims = rides; A.dx = mix(sx, this.ix, smooth(set - 0.2, set + 0.5, s)); A.dz = mix(sz, this.iz, smooth(set - 0.2, set + 0.5, s));
    A.y = low + (s < 0 ? -0.02 + 0.006 * sin(t * 4) : deep * 0.8 * smooth(set + 0.5, set - 0.1, s) * (0.8 + 0.3 * sin(t * 9))); return A;
  }
  begin() { this.sheet.visible = false; this.t = -1; }
  moved(was, t) { const s = this.drifts; this.t = t; if (was < s && t >= s) sfx.waveIn?.(this.comes, this.stays + this.goes); }
  // (it draws back on into play: the land's own clock sees it out, coast.js)
  flows(dt, on) {
    if (this.t < 0) return; if (!on) this.t += dt; const s = this.t - this.drifts, gone = s - this.comes - this.stays; this.sheet.visible = s > 0 && gone < this.goes; if (gone >= this.goes) this.t = -1;
    this.u.uWave.value.x = this.front(this.t); this.u.uWave.value.w = min(1, max(0, gone / this.goes));
  }
}
