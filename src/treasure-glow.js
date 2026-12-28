// The floor glow under a Treasure's area (Glow Stick's aura, a Night-Light's pool, an Ice Cube puddle,
// the Disco Ball's spot, a Bath Bomb's reach): one shader program for every kind. Each pool mesh owns a
// clone of the material (same program, its own uniforms), made at load. A soft radial falloff, two
// octaves of drifting noise bands, a rim line at the area's real reach, a flash when it stings
// (uPulse 0..1, -1 off), one ripple (uRipple: x, z in the disc's own units, its age; age < 0 off), and
// uCharge (how charged it is). uTime is the caller's own clock: it stops still when looks are quiet.
// uGrow opens and shuts it inside its own shape, which stays where it was laid. One that is left somewhere is laid on the ground
// there (ground-look.js drape); one that goes along with you or a bug (uFollow 1) follows the open hills in the shader.
// Premultiplied over-blending: kinds that add light leave alpha near 0, the ice patch covers the floor.
import * as THREE from 'three';
import { shell } from './ground-look.js';
import { hills } from './vfx.js';

export const GLOW_KIND = { glow: 0, lamp: 1, wet: 2, spot: 3, fizz: 4, soft: 5 };
const DISC = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);

const base = new THREE.ShaderMaterial({
  uniforms: {
    uColor: { value: new THREE.Color() }, uOpacity: { value: 1 }, uTime: { value: 0 }, uKind: { value: 0 },
    uPulse: { value: -1 }, uCharge: { value: 0 }, uRipple: { value: new THREE.Vector3(0, 0, -1) },
    uGrow: { value: 1 }, uFollow: { value: 0 },
  },
  vertexShader: /* glsl */`
    #include <common>
    #include <logdepthbuf_pars_vertex>
    uniform float uGrow, uFollow;
    varying vec2 vP;
    #ifdef HILLS
    uniform sampler2D uHills; uniform vec2 uHillsMap;
    float hill(vec2 p) { return texture2D(uHills, p * uHillsMap.x + uHillsMap.y).r; }
    #endif
    void main() {
      vP = position.xz / uGrow;
      vec4 at = modelViewMatrix * vec4(position, 1.0);
      #ifdef HILLS
      if (uFollow > 0.5) {   // on the land (not on a root, nor in a jump) it lies on the slope
        vec4 w = modelMatrix * vec4(position, 1.0); vec3 c = modelMatrix[3].xyz;
        w.y = mix(hill(w.xz) + 0.003, w.y, smoothstep(0.02, 0.06, abs(c.y - hill(c.xz)))); at = viewMatrix * w;
      }
      at.xyz *= 0.995;   // a little nearer the eye, on the same pixel: its flat pieces don't sink into a bump
      #endif
      gl_Position = projectionMatrix * at;
      #include <logdepthbuf_vertex>
    }`,
  fragmentShader: /* glsl */`
    #include <logdepthbuf_pars_fragment>
    uniform vec3 uColor; uniform float uOpacity, uTime, uKind, uPulse, uCharge; uniform vec3 uRipple;
    varying vec2 vP;
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      #include <logdepthbuf_fragment>
      float r = length(vP);
      if (r > 1.0) discard;
      float fall = 1.0 - smoothstep(0.0, 1.0, r);
      vec3 col = uColor; float a, cover = 0.0;
      if (uKind >= 4.5) {           // soft: light spilled on the floor (floor-light.js): nothing at the edge, no ring, never a shape
        float n = noise(vP * 3.0 + vec2(uTime * 0.6, -uTime * 0.4)) * 0.65 + noise(vP * 7.0 - vec2(uTime * 0.9, uTime * 0.7)) * 0.35;
        a = fall * fall * (0.7 + n * 0.3); cover = 0.3;
      } else {
        float aa = fwidth(r) * 1.5;
        float rim = smoothstep(0.9 - aa, 0.955, r) * (1.0 - smoothstep(0.975, 1.0, r));   // the area's real reach
        if (uKind < 0.5) {          // glow: a living green glow, its bands quicker and brighter with charge
          float n = noise(vP * 3.0 + vec2(uTime * 0.6, -uTime * 0.4)) * 0.65 + noise(vP * 7.0 - vec2(uTime * 0.9, uTime * 0.7)) * 0.35;
          float bands = smoothstep(0.55, 0.95, sin((r * 5.0 - uTime) * 6.2832 + n * 4.0) * 0.5 + 0.5);
          float pulse = uPulse < 0.0 ? 0.0 : (1.0 - uPulse) * (1.0 - uPulse);
          a = fall * 0.12 + 0.05 + bands * (0.06 + 0.16 * uCharge) + rim * (0.5 + 0.3 * uCharge) + pulse * (0.14 + rim * 0.4);
          col += vec3(rim * 0.1); cover = 1.0;   // covers: stays green on a pale floor
        } else if (uKind < 1.5) {   // lamp: a soft pool of light, brightest under the lamp, a faint edge where it helps
          float n = noise(vP * 3.0 + vec2(uTime * 0.6, -uTime * 0.4)) * 0.65 + noise(vP * 7.0 - vec2(uTime * 0.9, uTime * 0.7)) * 0.35;
          a = fall * fall * 0.7 + n * fall * 0.2 + 0.03 + rim * 0.12; cover = 0.3;
        } else if (uKind < 2.5) {   // wet: a patch of ice; ragged frosted edge, cracks, a drifting sheen, ripples where bugs skid
          float age = uRipple.z;
          float ang = atan(vP.y, vP.x); vec2 dir = vec2(cos(ang), sin(ang));
          float edgeR = 0.72 + 0.12 * noise(dir * 2.2 + 7.0) + 0.07 * noise(dir * 6.0 + 3.0) + 0.03 * noise(dir * 19.0);   // never past 1: the real reach
          float inside = 1.0 - smoothstep(edgeR - aa * 2.0, edgeR, r);
          float ripple = age < 0.0 ? 0.0 : smoothstep(0.06, 0.0, abs(distance(vP, uRipple.xy) - age * 0.9)) * max(0.0, 1.0 - age / 0.6) * inside;
          float rime = smoothstep(edgeR - 0.22, edgeR - 0.02, r) * (0.55 + 0.45 * noise(vP * 34.0));   // frosted toward the edge
          float speck = step(0.72, noise(vP * 52.0)) * (1.0 - smoothstep(edgeR, edgeR + 0.09, r)) * smoothstep(edgeR - 0.05, edgeR, r);   // frost crystals thrown past it
          vec2 cp = vP * 2.3, cf = floor(cp), cl = fract(cp); float f1 = 9.0, f2 = 9.0;   // cracks: the seams between cells
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j)); float d = length(g + vec2(hash(cf + g), hash(cf + g + 17.3)) - cl);
            if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
          }
          float crack = (1.0 - smoothstep(0.0, 0.04, f2 - f1)) * smoothstep(0.1, 0.5, r + 0.4 * noise(vP * 4.0)) * (0.5 + 0.5 * noise(vP * 9.0));
          float glint = smoothstep(0.82, 1.0, sin((vP.x * 1.3 + vP.y) * 7.0 + noise(vP * 3.0) * 3.0 - uTime * 0.5) * 0.5 + 0.5) * 0.6;
          col = mix(uColor * 0.9, vec3(0.92, 0.98, 1.0), clamp(rime * 0.6 + crack * 0.45 + glint * 0.4 + ripple * 0.5, 0.0, 1.0));   // deep ice under pale frost, so it reads blue on any floor
          a = (0.5 + rime * 0.3 + crack * 0.12 + glint * 0.12 + ripple * 0.3) * inside + speck * 0.7; cover = 1.0;
        } else if (uKind < 3.5) {   // spot: a stage light's pool, glittering
          float glint = step(0.93, noise(vP * 14.0 + uTime * 1.5));
          a = fall * 0.35 + 0.1 + rim * 0.45 + glint * fall * 0.5; col += vec3(glint * 0.3); cover = 0.3;
        } else {                    // fizz: a bath bomb's reach filling as it fizzes, bubbles popping across it
          float bub = smoothstep(0.78, 0.95, noise(vP * 11.0 + vec2(0.0, uTime * 2.0)));
          a = 0.08 + fall * 0.2 * uCharge + bub * 0.35 * (0.4 + uCharge) + rim * (0.4 + 0.5 * uCharge); cover = 0.3;
        }
      }
      a = clamp(a, 0.0, 1.0) * uOpacity;
      gl_FragColor = vec4(col * a, a * cover);
    }`,
  transparent: true, depthWrite: false, toneMapped: false, forceSinglePass: true,
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  polygonOffset: true, polygonOffsetFactor: -1,
});
base.extensions = { derivatives: true };

// A floor pool of this kind, 1 m across (scale it to the area's radius), hidden. It draws itself, not
// through the batcher (userData.ownDraw): each pool has its own uniforms. Every clone shares the one program.
// lies: 'laid' (it will be draped where it is left) or 'follows' (it goes along with something); else it is flat
export function glowPool(kind, color, lies) {
  const mat = base.clone();
  mat.isTreasureGlow = true;
  mat.uniforms.uKind.value = GLOW_KIND[kind];
  mat.uniforms.uColor.value.set(color);
  if (hills.map) { mat.defines.HILLS = 1; mat.uniforms.uHills = { value: hills.map }; mat.uniforms.uHillsMap = { value: new THREE.Vector2(hills.scale, hills.offset) }; }
  if (lies === 'follows') mat.uniforms.uFollow.value = 1;
  const m = new THREE.Mesh(lies === 'laid' || (lies && hills.map) ? shell() : DISC, mat);
  if (lies === 'follows' && hills.map) m.frustumCulled = false;   // (its points are moved in the shader)
  m.visible = false; m.userData.ownDraw = true;
  return m;
}
