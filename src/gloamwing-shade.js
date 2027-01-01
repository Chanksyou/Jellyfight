// What the Gloamwing's shade looks like (src/gloamwing.js `shade`): over its ground the fallen dust smoulders, drifted in banks, and flares on the beat; under it the ground is clear and pale, and on that lies its
// own shadow, a moth's, wings beating as its wings beat, tails trailing. One draw, only while it flies its star; nothing is allocated.
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { hostile } from './vfx.js';
import { LOOK } from './look.js';
import { FORE, HIND, SPAN } from './gloamwing-model.js';

const RINGS = 26, ROUND = 56;
// a line through `at` ([x, value], ...), read off at x
const curve = (name, x, at) => `float ${name} = ${at[0][1].toFixed(4)};` + at.slice(1).map(([b, v], i) => ` ${name} = mix(${name}, ${v.toFixed(4)}, clamp((${x} - ${at[i][0].toFixed(4)}) * ${(1 / (b - at[i][0])).toFixed(3)}, 0.0, 1.0));`).join('');
const COMMON = `
uniform vec4 uOver, uMoth, uLit; uniform vec3 uHot; uniform float uCut; uniform vec3 uAsh, uPale; varying vec3 vAt;`;      // uOver: its ground's middle, how far it reaches, how high that is; uMoth: where it is, how wide its shade, how wide its wings are spread (0..1); uLit: which way it faces (sin, cos), how far the dust has caught, how it flares
const SHADE = [`${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform sampler2D uLand;${COMMON}
void main() {
  vec2 on = uOver.xy + position.xz * uOver.z; vAt = vec3(on.x, texture2D(uLand, onMap(on)).r + 0.003, on.y); vec4 mv = viewMatrix * vec4(vAt, 1.0); mv.xyz *= 0.995; gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`, `${SHARED}
#include <common>
#include <logdepthbuf_pars_fragment>${COMMON}
// how far inside its own outline p is (m; x across it, y ahead), its wings spread (wide): less than 0 outside
float moth(vec2 p, float wide) {
  float x = abs(p.x) / max(0.25, wide), u = x / ${SPAN}, y = p.y; ${curve('lead', 'u', FORE.lead)} ${curve('trail', 'u', FORE.trail)} ${curve('inner', '-y', HIND.z.map(([, z], i) => [-z, HIND.inner[i][1]]))} ${curve('outer', '-y', HIND.z.map(([, z], i) => [-z, HIND.outer[i][1]]))}
  float sway = 0.014 * smoothstep(-0.1, -0.27, y) * sin(y * 26.0 - uT * 3.5), fore = min(min(lead - y, y - trail), ${SPAN} - x), hind = min(min(x - inner - sway, outer + sway - x), min(0.012 - y, y + 0.276));
  return max(max(fore, hind), 0.02 - length(vec2(x, max(0.0, abs(y + 0.03) - 0.055))));
}
void main() {
  #include <logdepthbuf_fragment>
  vec2 d = vAt.xz - uOver.xy, m = vAt.xz - uMoth.xy; float r = length(d) / uOver.z, level = smoothstep(uCut, uCut * 0.8, abs(vAt.y - uOver.w)), away = length(m) / uMoth.z; if (level < 0.01 || r > 1.0 || (uLit.z * 1.25 < r - 0.25 && away > 1.2)) discard;      // (nothing there yet)
  vec4 n = texture2D(uNoise, d * 0.9 + vec2(uT * 0.012, -uT * 0.008)), k = texture2D(uNoise, d * 2.7 - vec2(uT * 0.03, uT * 0.017));
  float fine = texture2D(uNoise, d * 9.0).g * 0.6 + texture2D(uNoise, d * 23.0).b * 0.4, lie = texture2D(uNoise, d * 0.55 + vec2(uT * 0.006, 0.0)).r * 0.7 + k.g * 0.3, bank = smoothstep(0.5, 0.7, lie), edge = smoothstep(0.5, 0.58, lie) * smoothstep(0.7, 0.585, lie), spark = smoothstep(0.54, 0.66, fine) * smoothstep(0.5, 0.7, n.b) * bank;
  float caught = smoothstep(r - 0.25, r, uLit.z * 1.25) * smoothstep(1.0, 0.86, r) * smoothstep(1.0, 1.2, away), fire = caught * ((0.012 + 0.05 * bank + 0.2 * edge * edge + 0.1 * uLit.w) * (0.3 + 1.4 * smoothstep(0.36, 0.64, fine)) * (0.6 + 1.5 * uLit.w) + spark * (0.25 + 0.5 * uLit.w));      // (it lies in broad drifts, bare ground between, each burning brightest along its edge, and sparks running through; on the beat all of it flares, bare ground too)
  vec2 q = vec2(m.x * uLit.y - m.y * uLit.x, m.x * uLit.x + m.y * uLit.y) * 0.255 / uMoth.z - vec2(0.0, 0.05); float dark = away < 1.2 ? smoothstep(-0.006, 0.01, moth(q, uMoth.w)) * smoothstep(0.02, 0.5, uLit.z) : 0.0;
  float clear = smoothstep(1.0, 0.9, away) * smoothstep(0.02, 0.5, uLit.z); vec3 col = mix(uHot, vec3(1.0, 0.72, 0.3), 0.3 * spark + 0.25 * uLit.w) * fire + uAsh * 0.05 * caught + uPale * clear * (1.0 - dark) * (0.07 + 0.06 * fine); float al = max(0.86 * dark, 0.28 * caught * (1.0 - 0.5 * fire));
  gl_FragColor = vec4(col * level, al * level);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`];

export class ShadeFx {
  // drawn in `holder`, there from the start so its shader is built with the world's
  constructor(world, holder) {
    const p = [0, 0, 0], ix = []; for (let i = 1; i <= RINGS; i++) for (let j = 0; j < ROUND; j++) { const a = j / ROUND * Math.PI * 2, r = i / RINGS, o = 1 + (i - 1) * ROUND, n = (j + 1) % ROUND; p.push(Math.sin(a) * r, 0, Math.cos(a) * r); if (i === 1) ix.push(0, 1 + j, 1 + n); else ix.push(o - ROUND + j, o + j, o + n, o - ROUND + j, o + n, o - ROUND + n); }
    const g = new THREE.BufferGeometry(), v = () => ({ value: new THREE.Vector4() }); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix);
    const U = this.uniforms = { ...world.uniforms, uOver: v(), uMoth: v(), uLit: v(), uCut: { value: 0 }, uHot: { value: hostile('gloamwing').clone().convertSRGBToLinear() }, uPale: { value: new THREE.Color(LOOK.color('gloamwing-wing', '#dfeccf')) }, uAsh: { value: new THREE.Color(LOOK.color('gloamwing-margin', '#6b3350')) } };
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'gloamwing shade', uniforms: U, vertexShader: SHADE[0], fragmentShader: SHADE[1], side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })); m.name = 'gloamwing shade'; m.frustumCulled = m.visible = false; m.renderOrder = 3; m.userData.noCollide = m.userData.noCameraFade = true; holder.add(m);
  }
  // over (x, y, z) as far as `reach`, and no further up or down than `cut`, as it burns you; the moth at (mx, mz), facing yaw, `wide` its shade, `spread` its wings; lit, flare: how far the dust has caught, and how hard it flares now
  show(x, y, z, reach, cut, mx, mz, yaw, wide, spread, lit, flare) { const U = this.uniforms; this.mesh.visible = true; U.uCut.value = cut; U.uOver.value.set(x, z, reach, y); U.uMoth.value.set(mx, mz, wide, spread); U.uLit.value.set(Math.sin(yaw), Math.cos(yaw), lit, flare); }
  hide() { this.mesh.visible = false; }
}
