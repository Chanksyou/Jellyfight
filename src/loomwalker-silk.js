// The strips the Loomwalker's Tune is about to swing (src/loomwalker.js): one along each string it tapped. As it taps, light runs out along the string
// from where it tapped; the string glows, brighter until the blow, in a strip with a thin outline and a nearly clear inside. Where strips cross they are
// drawn as one shape: only their joint outline, and no ground lit twice. A Warning like any other (vfx.js TeleMaterial: `progress`, laid on the hills),
// as wide as the string hits (`tune width=`). Its numbers: --loomwalker-silk* in content/look.css.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { TeleMaterial } from './vfx.js';

export const STRIPS = 3;   // how many it lights at most: the strings of one Tune that sound

export class SilkMaterial extends TeleMaterial {
  // half: half a strip's width (m)
  constructor(color, half) {
    super(color, 'plate', half);
    const own = (make) => ({ value: Array.from({ length: STRIPS }, make) });
    Object.assign(this.uniforms, {
      // every strip of this Tune, this one first: the line it lies along (x, z of its normal, how far off its spot it runs) and how long ago it was tapped (s; under 0: not yet), and where
      uLine: own(() => new THREE.Vector4(0, 0, 0, -1)), uTap: own(() => new THREE.Vector2()),
      uSilk: { value: new THREE.Vector4(...LOOK.nums('loomwalker-silk', [0.4, 0.08, 0.03, 0.5])) }, uRun: { value: LOOK.num('loomwalker-silk-run', 1.7) }, uDeep: { value: LOOK.num('loomwalker-silk-deep', 0.75) },
    });
    this.vertexShader = this.vertexShader.replace('varying vec2 vUv, vSize;', 'varying vec2 vAt; varying vec2 vUv, vSize;').replace('vUv = uv;', 'vUv = uv; vAt = position.xz;');
    this.fragmentShader = this.fragmentShader.split('float r, edge, inner')[0].replace('varying vec2 vUv, vSize;', `uniform vec4 uLine[${STRIPS}], uSilk; uniform vec2 uTap[${STRIPS}]; uniform float uRun, uDeep; varying vec2 vAt; varying vec2 vUv, vSize;`) + /* glsl */`
          float d = vUv.x * uHalf, run = uLine[0].w * uRun - distance(vAt, uTap[0]), other = 9.0;   // d: how far from its string
          for (int i = 1; i < ${STRIPS}; i++) if (uLine[i].w * uRun > distance(vAt, uTap[i])) other = min(other, abs(dot(vAt, uLine[i].xy) - uLine[i].z));   // (the light of that one is here already)
          float own = step(d, other), lit = smoothstep(0.0, 0.2, run) * smoothstep(0.0, 0.025, vUv.y), full = smoothstep(0.0, 1.0, uProgress);
          float string = (0.45 + 0.55 * full) * (uSilk.x * exp(-d / 0.01) + uSilk.y * exp(-d / 0.04)), inside = uSilk.z * (0.7 + full);
          float al = (lit * (own * (string + inside) + step(uHalf, other) * uSilk.w * thinLine(uHalf - d)) + own * 0.1 * exp(-run * run * 180.0)) * uOpacity;
          gl_FragColor = vec4(uColor * vec3(1.0, uDeep, uDeep) * al * uGlow, 0.1 * lit * uOpacity);   // (light, not paint: the ground shows through; a deeper rose than its other Warnings, or so much of it glows pale)
        }`;
  }
  clone() { return new SilkMaterial(this.uniforms.uColor.value, this.uniforms.uHalf.value); }
}
