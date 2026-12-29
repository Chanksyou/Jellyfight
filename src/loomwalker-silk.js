// The ground the Loomwalker's Tune is about to swing over (src/loomwalker.js): silk. As it taps a thread, light runs out from where it tapped,
// along the thread and off to both sides, and an orb web comes up out of the ground behind it: fine strands hung between the threads, beads of dew
// where they cross. It brightens from the thread out until the blow. It is a Warning like any other (vfx.js TeleMaterial: `progress`, laid on the hills),
// only drawn its own way, and it draws an outline only where the ground beside it is safe, so two lit sections side by side are one web.
// Its numbers: --loomwalker-silk-* in content/look.css.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { TeleMaterial } from './vfx.js';

export class SilkMaterial extends TeleMaterial {
  constructor(color) {
    super(color, 'plate');
    const v = LOOK.nums('loomwalker-silk', [0.05, 0.42, 0.6]);
    Object.assign(this.uniforms, {
      uTap: { value: new THREE.Vector2() }, uAge: { value: 0 },        // where it was tapped (from the Loomwalker's spot, m), and how long ago (s)
      uSilk: { value: new THREE.Vector3(...v) }, uGap: { value: LOOK.num('loomwalker-silk-gap', 0.05) }, uRun: { value: LOOK.num('loomwalker-silk-run', 1.7) }, uDew: { value: new THREE.Color(LOOK.color('loomwalker-silk-dew', '#ffb3a8')) },
    });
    // aSilk: 1 where the ground across its edge is safe; how far that edge is; how far the thread's end is (m)
    this.vertexShader = this.vertexShader.replace('varying vec2 vUv, vSize;', 'attribute vec3 aSilk; varying vec3 vSilk; varying vec2 vAt; varying vec2 vUv, vSize;').replace('vUv = uv;', 'vUv = uv; vSilk = aSilk; vAt = position.xz;');
    this.fragmentShader = this.fragmentShader.split('float r, edge, inner')[0].replace('varying vec2 vUv, vSize;', 'uniform vec2 uTap; uniform float uAge, uGap, uRun; uniform vec3 uSilk, uDew; varying vec3 vSilk; varying vec2 vAt; varying vec2 vUv, vSize;') + /* glsl */`
          float a = vUv.x, side = vSilk.y, r = length(vAt), run = uAge * uRun - distance(vAt, uTap);
          float lit = smoothstep(0.0, 0.2, run), wave = exp(-run * run * 180.0), b = a * mix(0.35, 1.0, min(1.0, vSilk.x / max(a, 1e-3))), full = smoothstep(b - 0.35, b + 0.05, uProgress * 1.1);      // b: how far out, or much less toward ground that is as dangerous, so no dark gap is left between two lit sections
          // the strands across: each hangs in toward the middle between two threads, and no two are quite as far apart
          float q = r * (1.0 + 0.2 * a * a) / uGap; q += 0.28 * sin(q * 2.3) + 0.2 * sin(q * 0.9);
          float s = a * 3.0, wq = fwidth(q), ws = fwidth(s), dq = abs(fract(q) - 0.5), ds = abs(fract(s + 0.5) - 0.5);
          float strand = (1.0 - smoothstep(0.2, 1.2, dq / max(wq, 1e-5))) * (1.0 - smoothstep(0.18, 0.4, wq));
          strand = max(strand, 0.55 * (1.0 - smoothstep(0.1, 1.1, ds / max(ws, 1e-5))) * (1.0 - smoothstep(0.12, 0.3, ws)));
          // dew, where they cross
          vec2 cell = vec2(floor(q), floor(s + 0.5)); float wink = fract(sin(dot(cell, vec2(12.99, 78.23))) * 43758.5), wide = side / max(0.02, 1.0 - a) / 3.0;
          float dew = exp(-(dq * dq * uGap * uGap + ds * ds * wide * wide) / 0.000014) * step(0.35, wink) * (0.55 + 0.45 * sin(uTime * (2.0 + 3.0 * wink) + wink * 40.0));
          float flow = 0.7 + 0.3 * sin(r * 16.0 - uTime * 4.0), rim = max(vSilk.x * max(thinLine(side), 0.35 * exp(-side / 0.022)), 0.7 * thinLine(vSilk.z));
          float body = uSilk.x * (0.3 + 0.9 * full) * (0.6 + 1.0 * exp(-b * 3.0) + 0.6 * vSilk.x * exp(-side / 0.03)), web = strand * uSilk.y * (0.25 + 0.75 * full) * flow * (0.35 + 0.65 * smoothstep(0.75, 0.0, r));
          float al = clamp(lit * (body + max(web, rim * uSilk.z)) + wave * (0.1 + 0.4 * strand), 0.0, 1.0) * uOpacity, bead = dew * lit * (0.35 + 0.65 * full) * uOpacity;
          vec3 col = mix(uColor, uDew, strand * full * 0.2);
          gl_FragColor = vec4(col * al * uGlow + uDew * bead, lit * (0.3 + 0.25 * full) * uOpacity);   // (light, not paint: the ground goes darker under it and shows through)
        }`;
  }
  clone() { return new SilkMaterial(this.uniforms.uColor.value); }
}
