// The Elderbell's root, in the lands after the jungle: one thin root of its own comes in over the edge where the player does and goes along the way in toward
// that land's ruler, the Elderbell's beat running along it. It is dark but for its first stretch; each Elite beaten sends a strong pulse down it and lights a stretch more.
//
// Each land has it weaker than the one before: laid beside the Underbell's own great root in the bog (mire.js), as the deep root the salt has nearly buried on the shore
// (shore-trees.js draws it: it only asks `ROOT` how bright), and a thread in the sand of the coast that gives out short of the Well.
//
// It is scenery: nothing stops at it, it has no lamp and no Warning's colour, and it dims where a bug is. One draw (none on the shore). `--elder-root-*` in look.css
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOOK } from './look.js';
import { BEAT, FAST, tube } from './jungle-elder.js';
import { HALF, rng, smooth } from './jungle-land.js';
import { SHARED, closeUp, lit } from './jungle-shader.js';
import { WOOD } from './jungle-wood.js';

const TAU = Math.PI * 2, START = 0.28;   // (START: how much of it is lit before any Elite is beaten)
const LONG_AGO = 99;

// How bright it is s metres from the edge: lit so far, the beat going by, and the strong pulse of an Elite's fall
export const ROOT = /* glsl */`
uniform vec4 uElder;      // s since the last beat, how much of it is lit (m), s since an Elite fell, how bright it is in this land
float passing(float t, float s, float tail) { float d = t * ${FAST.toFixed(1)} - s; return smoothstep(-0.06, 0.03, d) * exp(-max(0.0, d) * tail); }
float elderAt(float s) { return uElder.w * (smoothstep(uElder.y + 0.12, uElder.y - 0.35, s) * (0.4 + passing(uElder.x, s, 2.6)) + 1.6 * passing(uElder.z, s, 1.5) * smoothstep(uElder.y + 0.5, uElder.y, s)); }`;

export class ElderRoot {
  // uniforms: the land's, where the light is kept for whoever draws it. long: how long it is (m). bright: this land's. from: how far along it the player starts (m)
  constructor(uniforms, long, bright, from = 0) {
    this.long = long; this.from = from; this.freed = [false, false, false]; this.beat = 0; this.since = LONG_AGO; this.lit = 0;
    this.shown = (uniforms.uElder ||= { value: new THREE.Vector4() }).value; this.shown.w = bright; this.sleep();
  }

  // how much of it should be lit now (m)
  get reach() { return this.from + (this.long - this.from) * (START + (1 - START) * this.freed.filter(Boolean).length / 3); }

  // high ground `i`'s Elite is beaten (at_ 1: it was already, in a run picked up part way)
  wake(i, at_ = 0) { if (this.freed[i]) return; this.freed[i] = true; if (at_ >= 1) this.lit = this.reach; else this.since = 0; }
  // a new night: all as it was
  sleep() { this.freed.fill(false); this.lit = this.reach; this.since = LONG_AGO; this.beat = 0; this.set(); }

  update(dt) {
    this.beat = (this.beat + dt) % BEAT; this.since += dt;
    if (this.since * FAST > this.lit) this.lit = Math.min(this.reach, this.lit + dt * 0.5);   // (once the pulse has come to where the light ended, that goes on)
    this.set();
  }
  set() { this.shown.x = this.beat; this.shown.y = this.lit; this.shown.z = this.since; }

  // Its mesh, for a land with none of its own. way: [x, z] from the middle out to where the player starts; thick: half how thick it is at the edge (m); off: how far beside the
  // way it lies (m); stop: how far from the middle it gives out (m); dive: how much of it goes under the ground, 0..1; sky: the land's own shader pieces with `hazeOf` in them
  static lay(root, uniforms, { at, way, seed, thick, off, stop, dive, bright, sky, floor = -9 }) {
    const random = rng(seed + 404), own = random() * TAU, line = way.filter(([x, z]) => Math.hypot(x, z) > stop).reverse(), [hx, hz] = line[0], h = Math.hypot(hx, hz), k0 = (HALF - 0.05) / Math.max(Math.abs(hx), Math.abs(hz));
    for (let i = 1; i <= 14; i++) { const k = 1 + (k0 - 1) * i / 14; line.unshift([hx * k, hz * k]); }                // (from over the edge of the land)
    for (let g = 0; g < 20; g++) for (let i = 1; i < line.length - 1; i++) line[i] = [0, 1].map((k) => (line[i - 1][k] + 2 * line[i][k] + line[i + 1][k]) / 4);
    const pts = []; let s = 0;
    line.forEach(([x, z], i) => { if (!i) return; const [a, b] = line[i - 1], l = Math.hypot(x - a, z - b), n = Math.max(1, Math.round(l / 0.03)); for (let k = 0; k < n; k++) { const u = k / n; pts.push({ x: a + (x - a) * u, z: b + (z - b) * u, dx: (x - a) / l, dz: (z - b) / l, s: s + l * u }); } s += l; });
    const long = s, from = pts.reduce((a, p) => Math.hypot(p.x - hx, p.z - hz) < Math.hypot(a.x - hx, a.z - hz) ? p : a).s, strand = (P, r, away, sit) => P.map((p) => {
      const o = away(p.s), x = p.x - p.dz * o, z = p.z + p.dx * o, R = r(p.s), wave = 0.5 + 0.5 * Math.sin(own * 3 + p.s * 5.1 + 1.3 * Math.sin(p.s * 1.7 + own));
      return { x, z, s: p.s, r: R, y: Math.max(floor, at(x, z)) + R * sit - dive * (1 - wave ** 0.6) * R * 2.6 };
    });
    const thin = (v) => thick * (1 - 0.55 * v / long) * (1 + 0.14 * Math.sin(own + v * 8.3) + 0.08 * Math.sin(v * 19 + own * 3)) * smooth(0, 0.4, long - v) + 0.0004;
    const bend = (v) => off + 0.045 * Math.sin(own + v * 3.1) + 0.026 * Math.sin(own * 2 + v * 6.1), wind = (v) => bend(v) + thick * 1.5 * Math.sin(own * 5 + v * 7.7), P = [];
    P.push(tube(strand(pts, thin, bend, 0.4), 0, own, 8, 0.12), tube(strand(pts, (v) => thin(v) * 0.5, wind, 0.75), 0, own * 2, 6, 0.08));
    for (let q = 0, many = Math.round(long * 5); q < many; q++) {      // rootlets, feeling out on both sides
      const p = pts[Math.floor((q + random()) / many * (pts.length - 1))], o = bend(p.s), hand = q % 2 ? 1 : -1, far = thick * (5 + 9 * random()), a0 = Math.atan2(p.dz, p.dx) + hand * (0.5 + 0.6 * random()), turn = (random() - 0.5) * 1.6; let x = p.x - p.dz * o, z = p.z + p.dx * o;
      P.push(tube(Array.from({ length: 6 }, (_, i) => { if (i) { const a = a0 + turn * i / 5; x += Math.cos(a) * far / 5; z += Math.sin(a) * far / 5; } const r = thick * 0.36 * (1 - i / 5.5) * (1 - 0.4 * p.s / long); return { x, z, s: p.s + i * 0.02, r, y: Math.max(floor, at(x, z)) + r * (0.3 - 0.25 * i) }; }), 0, q * 1.7, 4));
    }
    const R = new ElderRoot(uniforms, long, bright, from); R.line = strand(pts, thin, bend, 0).map((p) => [p.x, p.z]);   // (from the edge in: the way a Treasure's light comes, treasure-seed.js)
    const m = R.mesh = new THREE.Mesh(mergeGeometries(P), new THREE.ShaderMaterial({
      name: 'the Elderbell\'s root', uniforms: { ...Object.assign(uniforms, { uElderLight: { value: lit('elder-root', '#8fe6d6') } }), uDetail: { value: closeUp() }, uElderDark: { value: lit('elder-root-dark', '#2b211c') }, uElderSkin: { value: lit('elder-root-skin', '#8f8370') }, uCrust: { value: lit('jungle-rim-lichen', '#7c897c') } },
      vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\n${SHARED}attribute vec3 aWay; attribute vec2 aOwn; varying vec3 vAt, vN, vWay; varying vec2 vOwn; uniform float uHer;
        void main() { vAt = position; if (uHer > 0.0) vAt.y -= 0.2 * smoothstep(1.44 * uHer + 0.12, 1.44 * uHer - 0.06, length(position.xz)); vN = normal; vWay = aWay; vOwn = aOwn; vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n}`,
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\n${SHARED}${WOOD}${sky}${ROOT}varying vec3 vAt, vN, vWay; varying vec2 vOwn; uniform vec3 uElderDark, uElderSkin, uElderLight, uCrust; uniform highp sampler2D uLand; uniform sampler2D uPaint;
        void main() {
        #include <logdepthbuf_fragment>
        vec3 eye = cameraPosition - vAt, j = uJ + vec3(0.0, 0.07, 0.0) - vAt; float far = length(eye), s = vWay.x, around = vWay.z * ${(1 / TAU).toFixed(5)}, d2 = dot(j, j);
        vec3 n0 = normalize(vN); vec4 w = texture2D(uWeave, onMap(vAt.xz));
        float foot = smoothstep(0.07, -0.004, vAt.y - texture2D(uLand, onMap(vAt.xz)).r), dark = texture2D(uPaint, onMap(vAt.xz)).g;
        Wood W = woodAt(vAt, n0, vec4(s, around, 2.0, vOwn.x), vOwn.y * 1.6, 1.0, far, uElderDark, uElderSkin, uElderDark, uElderSkin, uCrust); vec3 n = W.n, col = W.col * (0.7 + 0.7 * W.high) * (1.0 - 0.62 * foot * foot);
        col *= mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight * (1.0 - 0.45 * dark) + uMoon * canopy(vAt.xz) * (1.0 - 0.92 * dark) * max(0.0, dot(n, uMoonDir)) + uJellyColor * uJellyLight * 1.2 / (d2 + uJellySoft.x) * max(0.0, dot(j * inversesqrt(d2 + 1e-6), n));
        // the light is inside it, and shows down in its cracks along a few veins
        float rim = 1.0 - max(0.0, dot(n0, eye / far));
        col += uElderLight * uEmit * elderAt(s) * (1.5 * W.sap + 0.03 + 0.08 * rim * rim) * (1.0 - 0.85 * smoothstep(0.05, 0.4, w.b));
        col = mix(col, mistLit(vec3(0.0)), mistAt(vAt, 0.0, texture2D(uGlowMap, onMap(vAt.xz)).a) * 0.8);
        gl_FragColor = vec4(mix(col, hazeOf(-eye), hazeAt(far)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        }`,
    }));
    // (uHer: the Sourmere's, where the Underbell has cleared the ground for her fight: this goes under with her own roots, mire-underbell.js; 0 everywhere else)
    m.name = 'the Elderbell\'s root'; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
    return R;
  }
}
export const brightIn = (land, d) => LOOK.num(`elder-root-${land}`, d);
