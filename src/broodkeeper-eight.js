// The Broodkeeper's figure of eight (src/broodkeeper.js `eight`): the figure itself, and what his body leaves standing over it. The pearl light that streams off him as he swims is a curtain as tall as
// a jelly can't jump; and when a loop pulls tight, his long body's shine stands up all round it, coil on coil, and closes on its middle. One draw, only while he swims it; nothing is allocated.
//
//   F = { x, z, ax, az, size, hand, mid, from }   an eight round (x, z), long way (ax, az); hand: which way round it goes; mid: where he turns back (NEVER: nowhere); from: where he came onto it
//   along(F, s, to)                         the place `s` rad on: 0 its middle, 0..PI the one loop, PI..2 PI the other
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { LOOK } from './look.js';
import { hostile, plateGeometry } from './vfx.js';

const { sin, cos, sqrt, PI, hypot } = Math;
export const LONG = 0.52, WIDE = 0.27, EYE = 0.3, SOFT = 0.12, NEVER = 1e3;       // m from its middle to its ends, and to each side; how far out along it the middle of a loop is; how softly he turns back (rad)
const COILS = 3;                                                      // how many coils close, one in another
export const back = (F, s) => (s > F.mid - 1 ? F.mid - sqrt((s - F.mid) ** 2 + SOFT * SOFT) : s);      // (from mid on he comes back the way he went)
export function along(F, raw, to) { const s = back(F, raw), u = sin(s) * LONG * F.size, v = sin(2 * s) * WIDE * F.size * F.hand; to.x = F.x + F.ax * u + F.az * v; to.z = F.z + F.az * u - F.ax * v; return to; }
export const pace = (F, raw) => hypot(cos(raw) * LONG, 2 * cos(2 * raw) * WIDE) * F.size;      // m to a rad, there
// is (x, z) inside a loop (side 1: 0..PI, -1: the other), by less than r?
export function inside(F, side, x, z, r) { const dx = x - F.x, dz = z - F.z, u = (dx * F.ax + dz * F.az) * side, v = dx * F.az - dz * F.ax, k = u / (LONG * F.size); return k > 0 && u > r && u < LONG * F.size + r && Math.abs(v) < 2 * WIDE * F.size * k * sqrt(Math.max(0, 1 - k * k)) + r; }
// a loop's ground, round its own middle, for a Warning
export const loopGeometry = () => plateGeometry(Array.from({ length: 40 }, (_, i) => { const s = 0.05 + (i + 0.5) / 40 * (PI - 0.1); return [sin(s) * LONG - EYE, sin(2 * s) * WIDE]; }));

const COMMON = `
uniform vec4 uAt, uEight, uGo, uShut; uniform vec3 uHot; uniform vec3 uPearl, uSkin; uniform float uTall; varying vec4 vQ; varying vec3 vAt, vOut;`;
const SHADE = [`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uLand;${COMMON}
vec2 eight(float s) { vec2 p = vec2(sin(s), sin(2.0 * s)) * uEight.xy; return uAt.xy + uAt.zw * p.x + vec2(uAt.w, -uAt.z) * p.y; }
void main() {
  float q = position.x, up = position.y, k = position.z, tall; vec2 on, next;
  if (k < 0.5) {      // off him, and away behind him
    float s = uGo.x + 0.25 - q * 3.2, t = s - 0.02; if (s > uGo.y - 1.0) { s = uGo.y - sqrt((s - uGo.y) * (s - uGo.y) + ${(SOFT * SOFT).toFixed(4)}); t = uGo.y - sqrt((t - uGo.y) * (t - uGo.y) + ${(SOFT * SOFT).toFixed(4)}); }
    on = eight(s); next = eight(t); tall = uTall * mix(1.0, 0.16, smoothstep(0.2, 0.55, q)) * smoothstep(-0.02, 0.1, q) * (0.85 + 0.15 * sin(q * 40.0 + uT * 9.0)); vec2 w = normalize(next - on + 1e-5); on += vec2(w.y, -w.x) * 0.018 * sin(up * 5.0 + q * 23.0 - uT * 8.0) * up;
  } else {      // coils: each closes a little after the one outside it
    float shut = smoothstep(0.0, 1.0, clamp(uShut.x * 1.35 - (k - 1.0) * 0.16, 0.0, 1.0)), s = 3.14159265 * (0.02 + 0.96 * q) + (uEight.w < 0.0 ? 3.14159265 : 0.0), big = mix(1.0 - 0.13 * (k - 1.0), 0.16 + 0.05 * k, shut); vec2 c = uAt.xy + uAt.zw * uEight.z * uEight.w; on = c + (eight(s) - c) * big; next = c + (eight(s + 0.03) - c) * big;
    tall = uTall * uShut.y * (1.0 - 0.12 * (k - 1.0)); vec2 w = normalize(next - on); on += vec2(w.y, -w.x) * (0.014 * sin(up * 31.4 + q * 6.28) + 0.02 * sin(q * 19.0 + uT * 13.0) * up);
  }
  float ground = texture2D(uLand, onMap(on)).r; vAt = vec3(on.x, ground - 0.01 + up * tall, on.y); vec2 w = normalize(next - on + 1e-5); vOut = vec3(w.y, 0.0, -w.x); vQ = vec4(q, up, k, tall); vec4 mv = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`, `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>${COMMON}
void main() {
  #include <logdepthbuf_fragment>
  float q = vQ.x, up = vQ.y, al; vec3 col, to = uJ + vec3(0.0, 0.05, 0.0) - cameraPosition, by = vAt - cameraPosition; float near = mix(0.25, 1.0, smoothstep(0.04, 0.2, distance(by, to * clamp(dot(by, to) / dot(to, to), 0.0, 1.1))));      // (you are never lost behind it)
  if (vQ.z < 0.5) {
    float a = q * 3.2 - uGo.x, gone = smoothstep(0.0, 0.3, 0.25 - a - uGo.w); vec4 n = texture2D(uNoise, vec2(a * 0.22, up * 0.9 + a * 0.12 - uT * 0.12)), m = texture2D(uNoise, vec2(a * 0.5 + 0.3, up * 1.7 + a * 0.3 + uT * 0.1)); float edge = 1.0 - smoothstep(0.5, 1.0, up + 0.45 * n.g), streak = smoothstep(0.42, 0.7, n.b * 0.55 + m.g * 0.5);      // (long strands, lying back along the way he went)
    al = edge * (0.16 + 0.6 * streak + 0.35 * smoothstep(0.3, 0.0, up)) * smoothstep(0.0, 0.1, q) * smoothstep(1.0, 0.45, q) * min(1.0, uGo.z) * gone * 1.1; col = mix(uHot, uPearl, smoothstep(0.6, 0.95, m.b * 0.8 + 0.3 * streak) * 0.6) * (0.6 + 0.6 * streak);
  } else {      // round and round it, thick as he is, wet light along the top of each turn
    float turn = up * 5.0 - q, f = fract(turn), fat = sqrt(max(0.0, 1.0 - pow(f * 2.0 - 1.0, 2.0))), scale = texture2D(uNoise, vec2(q * 6.0, turn * 0.9)).g, wet = smoothstep(0.6, 0.78, f) * smoothstep(0.92, 0.8, f);
    col = uSkin * 1.1 * fat * scale + uHot * (0.1 + 0.9 * smoothstep(0.75, 0.1, fat) + 0.45 * smoothstep(0.5, 0.75, scale) * fat) + uPearl * 0.28 * wet; al = (0.8 + 0.2 * fat) * smoothstep(1.0, 0.86, up + 0.1 * scale) * uShut.z * (vQ.z < 1.5 ? 0.9 : 0.75);
  }
  al *= near; gl_FragColor = vec4(col * al, al * 0.88);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`];

export class Eight {
  // drawn in `holder`, there from the start so its shader is built with the world's
  constructor(world, holder) {
    const p = [], ix = [], sheet = (k, X, Y) => { const o = p.length / 3; for (let i = 0; i <= X; i++) for (let j = 0; j <= Y; j++) { p.push(i / X, j / Y, k); if (i && j) { const q = o + i * (Y + 1) + j; ix.push(q - Y - 2, q - 1, q, q - Y - 2, q, q - Y - 1); } } }; sheet(0, 72, 3); for (let k = 1; k <= COILS; k++) sheet(k, 48, 4);
    const g = new THREE.BufferGeometry(), v = () => ({ value: new THREE.Vector4() }), c = (q) => ({ value: q.clone().convertSRGBToLinear() }); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const U = this.uniforms = { ...world.uniforms, uAt: v(), uEight: v(), uGo: v(), uShut: v(), uTall: { value: 0.6 }, uHot: c(hostile('broodkeeper')), uPearl: { value: new THREE.Color(LOOK.color('broodkeeper-pearl-a', '#f2e4dc')) }, uSkin: { value: new THREE.Color(LOOK.color('broodkeeper-plum', '#3a1f3a')) } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'broodkeeper eight', uniforms: U, vertexShader: SHADE[0], fragmentShader: SHADE[1], side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.name = 'broodkeeper eight'; m.frustumCulled = m.visible = false; m.renderOrder = 5; m.userData.noCollide = m.userData.noCameraFade = true; holder.add(m);
  }
  // he is `raw` rad along F, his curtain `k` strong; `shut`: how far the loop on that `side` has closed (0..1), `up` how far its coils stand, `bright`
  show(F, home, height, raw, k, side, shut, up, bright) {
    const U = this.uniforms; this.mesh.visible = true; U.uAt.value.set(home.x + F.x, home.z + F.z, F.ax, F.az); U.uEight.value.set(LONG * F.size, WIDE * F.size * F.hand, EYE * F.size, side); U.uGo.value.set(raw, F.mid, k, F.from - 0.2); U.uShut.value.set(shut, up, bright, 0); U.uTall.value = height;
  }
  hide() { this.mesh.visible = false; }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}
