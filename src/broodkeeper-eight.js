// The Broodkeeper's figure of eight (src/broodkeeper.js `eight`): the figure itself, and what his body leaves standing over it. The water he drags up as he swims stands as tall as a jelly can't jump,
// its lip torn and foaming, and comes apart behind him; weed he has torn loose streams after him in it; and when a loop pulls tight, the same water is thrown
// up all round it, wall inside wall, and falls in on its middle. One draw, only while he swims it; nothing is allocated.
//
//   F = { x, z, ax, az, size, hand, mid, from }   an eight round (x, z), long way (ax, az); hand: which way round it goes; mid: where he turns back (NEVER: nowhere); from: where he came onto it
//   along(F, s, to)                         the place `s` rad on: 0 its middle, 0..PI the one loop, PI..2 PI the other
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { LOOK } from './look.js';
import { hostile, plateGeometry } from './vfx.js';

const { sin, cos, sqrt, PI, hypot } = Math;
export const LONG = 0.52, WIDE = 0.27, EYE = 0.3, SOFT = 0.12, NEVER = 1e3;       // m from its middle to its ends, and to each side; how far out along it the middle of a loop is; how softly he turns back (rad)
const WEEDS = 16;                                                      // how many ribbons of weed stream after him
const COILS = 3;                                                      // how many walls of water close, one in another
export const back = (F, s) => (s > F.mid - 1 ? F.mid - sqrt((s - F.mid) ** 2 + SOFT * SOFT) : s);      // (from mid on he comes back the way he went)
export function along(F, raw, to) { const s = back(F, raw), u = sin(s) * LONG * F.size, v = sin(2 * s) * WIDE * F.size * F.hand; to.x = F.x + F.ax * u + F.az * v; to.z = F.z + F.az * u - F.ax * v; return to; }
export const pace = (F, raw) => hypot(cos(raw) * LONG, 2 * cos(2 * raw) * WIDE) * F.size;      // m to a rad, there
// is (x, z) inside a loop (side 1: 0..PI, -1: the other), by less than r?
export function inside(F, side, x, z, r) { const dx = x - F.x, dz = z - F.z, u = (dx * F.ax + dz * F.az) * side, v = dx * F.az - dz * F.ax, k = u / (LONG * F.size); return k > 0 && u > r && u < LONG * F.size + r && Math.abs(v) < 2 * WIDE * F.size * k * sqrt(Math.max(0, 1 - k * k)) + r; }
// a loop's ground, round its own middle, for a Warning
export const loopGeometry = () => plateGeometry(Array.from({ length: 40 }, (_, i) => { const s = 0.05 + (i + 0.5) / 40 * (PI - 0.1); return [sin(s) * LONG - EYE, sin(2 * s) * WIDE]; }));

const COMMON = `
uniform vec4 uAt, uEight, uGo, uShut; uniform vec3 uHot; uniform vec3 uPearl, uSkin, uLeafA, uLeafB; uniform float uTall, uLow, uBody; varying vec4 vQ; varying vec3 vAt, vOut;`;
const SHADE = [`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uLand;${COMMON}
vec2 eight(float s) { vec2 p = vec2(sin(s), sin(2.0 * s)) * uEight.xy; return uAt.xy + uAt.zw * p.x + vec2(uAt.w, -uAt.z) * p.y; }
void main() {
  float q = position.x, up = position.y, k = position.z, tall, lift = 0.0; vec2 on, next;
  if (k > 9.5) {      // weed, each ribbon caught on him a little further back than the last, snaking after him at about his own height
    float i = k - 10.0, a = fract(i * 0.618), b = fract(i * 0.382 + 0.3), s = uGo.x - 0.04 - 0.6 * a - q * (0.55 + 0.4 * b), t = s - 0.02; if (s > uGo.y - 1.0) { s = uGo.y - sqrt((s - uGo.y) * (s - uGo.y) + ${(SOFT * SOFT).toFixed(4)}); t = uGo.y - sqrt((t - uGo.y) * (t - uGo.y) + ${(SOFT * SOFT).toFixed(4)}); }
    on = eight(s); next = eight(t); tall = uTall; vec2 w = normalize(next - on + 1e-5), side = vec2(w.y, -w.x); float wide = (0.008 + 0.01 * b) * pow(sin(3.14159 * pow(q * 0.97 + 0.02, 0.6)), 0.7) * min(1.0, uGo.z), ruf = (up - 0.5) * 2.0;
    on += side * ((0.02 + 0.07 * q) * sin(q * 5.5 - uT * 6.5 + i * 2.1) + (b - 0.5) * 0.05 + wide * ruf * 0.45 * sin(q * 4.0 + i)); lift = max(0.02, uBody - uLow + 0.16 * (b - 0.4) + 0.04 * q * sin(q * 4.5 - uT * 5.0 + i) - 0.07 * q * q) + wide * ruf * (1.0 + 0.25 * sin(q * 46.0 + i)); up = 0.0;
  } else if (k < 0.5) {      // off him, and away behind him
    float s = uGo.x + 0.25 - q * 3.2, t = s - 0.02; if (s > uGo.y - 1.0) { s = uGo.y - sqrt((s - uGo.y) * (s - uGo.y) + ${(SOFT * SOFT).toFixed(4)}); t = uGo.y - sqrt((t - uGo.y) * (t - uGo.y) + ${(SOFT * SOFT).toFixed(4)}); }
    on = eight(s); next = eight(t); tall = uTall * mix(1.0, 0.3, smoothstep(0.2, 0.6, q)) * smoothstep(-0.03, 0.16, q); vec2 w = normalize(next - on + 1e-5); on += vec2(w.y, -w.x) * (0.03 * sin(q * 17.0 - uT * 5.0) * up + 0.07 * up * up * up * sin(q * 9.0 - uT * 2.0));      // (its lip hangs over, now this way, now that)
  } else {      // coils: each closes a little after the one outside it
    float shut = smoothstep(0.0, 1.0, clamp(uShut.x * 1.35 - (k - 1.0) * 0.16, 0.0, 1.0)), s = 3.14159265 * (0.02 + 0.96 * q) + (uEight.w < 0.0 ? 3.14159265 : 0.0), big = mix(1.0 - 0.13 * (k - 1.0), 0.16 + 0.05 * k, shut); vec2 c = uAt.xy + uAt.zw * uEight.z * uEight.w; on = c + (eight(s) - c) * big; next = c + (eight(s + 0.03) - c) * big;
    tall = uTall * uShut.y * (1.0 - 0.12 * (k - 1.0)); vec2 w = normalize(next - on); on += vec2(w.y, -w.x) * 0.022 * sin(q * 19.0 + uT * 13.0) * up + (c - on) * 0.32 * up * up * shut;      // (its lip goes in ahead of it)
  }
  float ground = k > 9.5 ? uLow : max(uLow, texture2D(uLand, onMap(on)).r) - 0.01; vAt = vec3(on.x, ground + up * tall + lift, on.y);      // (never down off the edge of his rock)
  vec2 w = normalize(next - on + 1e-5); vOut = vec3(w.y, 0.0, -w.x); vQ = vec4(q, position.y, k, tall); vec4 mv = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`, `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>${COMMON}
// water, a along it and up it: a torn lip with foam on it, runnels falling down it, and holes that open as it gets old
void water(float a, float up, float old, out vec3 col, out float al) {
  vec4 n = texture2D(uNoise, vec2(a * 0.3, up * 0.22 + uT * 0.05)), m = texture2D(uNoise, vec2(a * 1.3 + 0.3 + 0.08 * n.r, up * 0.3 + uT * 0.3)), h = texture2D(uNoise, vec2(a * 0.75, up * 0.6 + uT * 0.12));
  float lip = 0.68 + 0.32 * smoothstep(0.3, 0.65, h.b * 0.6 + m.r * 0.4) - 0.12 * old, whole = smoothstep(lip, lip - 0.05, up), hole = h.g * 0.65 + m.b * 0.35 + 0.16 * up, left = smoothstep(0.78, 0.68, hole + 0.34 * old), run = smoothstep(0.45, 0.72, m.g), foam = smoothstep(lip - 0.2, lip - 0.02, up) * smoothstep(0.3, 0.6, m.r), rim = left * (1.0 - left) * 4.0;
  al = whole * left * (0.3 + 0.38 * run + 0.5 * foam + 0.3 * rim + 0.3 * smoothstep(0.14, 0.0, up)); col = mix(uSkin * 0.9, uHot, 0.3 + 0.6 * run) + uHot * 0.3 * rim; col = mix(col, uPearl * 0.85, 0.75 * foam + 0.25 * rim);
}
void main() {
  #include <logdepthbuf_fragment>
  float q = vQ.x, up = vQ.y, al; vec3 col, to = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition, by = vAt - cameraPosition; float near = mix(0.25, 1.0, smoothstep(0.04, 0.2, distance(by, to * clamp(dot(by, to) / dot(to, to), 0.0, 1.1))));      // (you are never lost behind it)
  if (vQ.z > 9.5) {      // a rib down it, its edges his pink
    float e = abs(up * 2.0 - 1.0), n = texture2D(uNoise, vec2(q * 0.9 + vQ.z * 0.37, up * 0.25)).g, gone = smoothstep(0.0, 0.3, uGo.x - q * 0.75 - 0.35 - uGo.w); col = mix(uLeafA, uLeafB, smoothstep(0.35, 0.75, n + 0.4 * q)) * (0.25 + 0.75 * n) * 0.5 * (1.0 - 0.45 * smoothstep(0.16, 0.0, e)); col += uHot * (0.3 * smoothstep(0.6, 1.0, e) + 0.12 * q * q);
    al = smoothstep(1.0, 0.8, e + 0.35 * (n - 0.5)) * smoothstep(0.0, 0.06, q) * min(1.0, uGo.z) * gone;
  } else if (vQ.z < 0.5) {      // the water he drags up
    float a = q * 3.2 - uGo.x; water(a, up, smoothstep(0.06, 0.6, q), col, al); al *= smoothstep(0.0, 0.08, q) * smoothstep(1.0, 0.5, q) * min(1.0, uGo.z) * smoothstep(0.0, 0.3, 0.25 - a - uGo.w);
  } else {      // and the same water thrown up all round a loop, wall inside wall, falling in on its middle
    float e = min(q, 1.0 - q), n = texture2D(uNoise, vec2(q * 2.0 + vQ.z * 0.3, up * 0.5)).g - 0.5; water(q + vQ.z * 0.37, up / mix(0.3, 1.0, smoothstep(0.0, 0.2, e + 0.1 * n)), 0.1 * vQ.z + 0.4 * uShut.x * uShut.x, col, al); al *= uShut.z * (vQ.z < 1.5 ? 1.0 : 0.6) * smoothstep(0.01, 0.1, e + 0.12 * n);      // (torn away at its two ends, not cut)
  }
  al *= near; gl_FragColor = vec4(col * al, al * 0.88);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`];

export class Eight {
  // drawn in `holder`, there from the start so its shader is built with the world's; `leaves`: his own leaves' uniforms, for the weed
  constructor(world, holder, leaves) {
    const p = [], ix = [], sheet = (k, X, Y) => { const o = p.length / 3; for (let i = 0; i <= X; i++) for (let j = 0; j <= Y; j++) { p.push(i / X, j / Y, k); if (i && j) { const q = o + i * (Y + 1) + j; ix.push(q - Y - 2, q - 1, q, q - Y - 2, q, q - Y - 1); } } }; sheet(0, 72, 6); for (let k = 0; k < WEEDS; k++) sheet(10 + k, 18, 2); for (let k = 1; k <= COILS; k++) sheet(k, 48, 6);
    const g = new THREE.BufferGeometry(), v = () => ({ value: new THREE.Vector4() }), c = (q) => ({ value: q.clone().convertSRGBToLinear() }); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const U = this.uniforms = { ...world.uniforms, uAt: v(), uEight: v(), uGo: v(), uShut: v(), uTall: { value: 0.6 }, uLow: { value: 0 }, uBody: { value: 0 }, uHot: c(hostile('broodkeeper')), uPearl: { value: new THREE.Color(LOOK.color('broodkeeper-pearl-a', '#f2e4dc')) }, uSkin: { value: new THREE.Color(LOOK.color('broodkeeper-plum', '#3a1f3a')) }, uLeafA: leaves.uLeafA, uLeafB: leaves.uLeafB };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'broodkeeper eight', uniforms: U, vertexShader: SHADE[0], fragmentShader: SHADE[1], side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.name = 'broodkeeper eight'; m.frustumCulled = m.visible = false; m.renderOrder = 5; m.userData.noCollide = m.userData.noCameraFade = true; holder.add(m);
  }
  // he is `raw` rad along F, his curtain `k` strong; `shut`: how far the loop on that `side` has closed (0..1), `up` how far its coils stand, `bright`; `body`: how high he swims, `low`: the lowest of his ground
  show(F, home, height, raw, k, side, shut, up, bright, body, low) {
    const U = this.uniforms; this.mesh.visible = true; U.uAt.value.set(home.x + F.x, home.z + F.z, F.ax, F.az); U.uEight.value.set(LONG * F.size, WIDE * F.size * F.hand, EYE * F.size, side); U.uGo.value.set(raw, F.mid, k, F.from - 0.2); U.uShut.value.set(shut, up, bright, 0); U.uTall.value = height; U.uBody.value = body; U.uLow.value = low;
  }
  hide() { this.mesh.visible = false; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
