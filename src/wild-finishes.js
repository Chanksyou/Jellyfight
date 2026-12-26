// The new world's finishes ("Again, Little Light"): what the clear outer bell is made of. Unlike the plain finishes
// (character.js FINISH), which only change the shell's material values, each of these is drawn in the shell's own
// shader, on the same geometry and in the same one draw. The bell's bend compiles it in (bell-flex.js `wearSkin`),
// and Low draws it too. A finish never hides the colour the player picked: it is mixed from uBase and uAcc.
//
//   values: as FINISH's, for the material under it; skin: works on diffuseColor (rgb, a) and
//   totalEmissiveRadiance, from: vP the place on the bell (its own units), eye the way to the eye there, nv how
//   squarely it is seen (1 head on, 0 at its edge), uTop the crown's height, uSkinT seconds (holds still under Reduce effects)
import * as THREE from 'three';
import { LOOK } from './look.js';

const HASH = /* glsl */`
  vec3 hash3(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
  float soft(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash3(i).x, hash3(i + vec3(1,0,0)).x, f.x), mix(hash3(i + vec3(0,1,0)).x, hash3(i + vec3(1,1,0)).x, f.x), f.y),
               mix(mix(hash3(i + vec3(0,0,1)).x, hash3(i + vec3(1,0,1)).x, f.x), mix(hash3(i + vec3(0,1,1)).x, hash3(i + vec3(1,1,1)).x, f.x), f.y), f.z); }`;

export const WILD_FINISHES = {
  // The inside of a great shell: laid down in soft folds, one over another, the colours turning as you go round it
  nacre: {
    name: 'Mother-of-pearl', values: [0.8, 0.16, 0.1, '#f3eee6', 0.05, 0.62, true, 0.35],
    head: HASH,
    skin: /* glsl */`
      vec3 warp = vec3(soft(vP * 5.0), soft(vP * 5.0 + 9.0), soft(vP * 5.0 + 23.0)) - 0.5;
      float lay = vP.y * 9.0 + 5.5 * warp.x + 2.0 * soft((vP + 0.1 * warp) * 13.0), fold = fract(lay), lip = smoothstep(0.86, 1.0, fold) + 0.35 * smoothstep(0.25, 0.0, fold);
      float edge = pow(1.0 - nv, 2.0), turn = 0.55 * nv + 0.5 * lay + 0.8 * warp.y + 0.35 * eye.x;
      vec3 pearl = 0.62 + 0.38 * cos(6.28318 * (turn + vec3(0.0, 0.33, 0.62)));   // rose, green and blue, by turns
      vec3 own = mix(vec3(0.92, 0.89, 0.86), uBase, 0.4);
      diffuseColor.rgb = own * mix(vec3(0.95), pearl, 0.7) * (0.78 + 0.22 * fold);
      diffuseColor.a = mix(0.84, 0.98, edge);
      totalEmissiveRadiance = own * pearl * (0.12 + 0.25 * lip + 0.75 * edge) + mix(uAcc, vec3(1.0), 0.4) * 0.16 * lip * nv;`,
  },
  // Salt grown into a bell: a skin of flat crystals, each catching the light at its own angle, clear at their hearts and white along their seams
  saltglass: {
    name: 'Salt glass', values: [0.5, 0.08, 0, '#f2fbff', 0.05, 0.5, true, 1],
    head: HASH,
    skin: /* glsl */`
      vec3 q = vP * vec3(15.0, 9.0, 15.0), cell = floor(q), own = vec3(0.0); float a = 9.0, b = 9.0;
      for (int i = 0; i < 27; i++) {
        vec3 o = vec3(float(i % 3) - 1.0, float((i / 3) % 3) - 1.0, float(i / 9) - 1.0), h = hash3(cell + o), t = o + 0.15 + 0.7 * h - (q - cell);
        float d = max(max(abs(t.x + 0.4 * t.y), abs(t.y - 0.3 * t.z)), abs(t.z + 0.3 * t.x));
        if (d < a) { b = a; a = d; own = h; } else b = min(b, d);
      }
      float seam = smoothstep(0.07, 0.0, b - a), bevel = smoothstep(0.3, 0.0, b - a), facet = dot(normalize(own - 0.5), eye), edge = pow(1.0 - nv, 2.0);
      float glint = smoothstep(0.86, 1.0, facet), face = 0.5 + 0.5 * facet;
      vec3 ice = mix(uBase, vec3(0.86, 0.95, 1.0), 0.25 + 0.55 * own.y);
      diffuseColor.rgb = mix(ice * (0.25 + 0.9 * face), vec3(0.97, 0.99, 1.0), 0.6 * seam);
      diffuseColor.a = clamp(0.16 + 0.5 * face * face + 0.16 * bevel + 0.3 * seam + 0.45 * edge + glint, 0.0, 0.96);
      totalEmissiveRadiance = ice * (0.1 * bevel + 0.3 * edge + 0.22 * face * face) + mix(vec3(1.0), uAcc, 0.35) * glint * (0.35 + 0.65 * bevel) + uAcc * 0.3 * own.x * own.x * face * (1.0 - bevel);`,
  },
  // The sea at night, held in a bell: dark all through, its edge keeping the last of the light, and small living lights adrift inside
  nightglass: {
    name: 'Night glass', values: [0.8, 0.05, 0.1, '#04070f', 0.05, 0.92, true, 0.12],
    head: HASH + /* glsl */`
    float motes(vec3 p, float n) {
      vec3 q = p * n, i = floor(q), h = hash3(i); float d = length(fract(q) - 0.3 - 0.4 * h);
      return step(0.5, h.z) * (smoothstep(0.13, 0.03, d) + 0.35 * smoothstep(0.3, 0.0, d)) * (0.5 + 0.5 * sin(uSkinT * (0.5 + h.x) + h.y * 40.0));
    }`,
    skin: /* glsl */`
      vec3 drift = vec3(0.012 * sin(uSkinT * 0.21), -0.01 * uSkinT, 0.012 * cos(uSkinT * 0.17));
      float edge = pow(1.0 - nv, 2.6), low = 1.0 - clamp(vP.y / uTop, 0.0, 1.0);
      // (each deeper layer is looked at further along the way the eye sees through the bell, so they part as it turns)
      float near = motes(vP + drift, 13.0), mid = motes(vP - eye * 0.07 + drift * 0.7, 17.0), far = motes(vP - eye * 0.15 + drift * 0.4, 24.0);
      float milk = soft((vP - eye * 0.1) * vec3(6.0, 9.0, 6.0) + drift * 9.0); milk = smoothstep(0.5, 0.95, milk);
      diffuseColor.rgb = uBase * 0.03;
      diffuseColor.a = 0.95;
      totalEmissiveRadiance = uBase * (edge * 1.25 + 0.16 * milk + 0.1 * low * low) + mix(uAcc, vec3(1.0), 0.3) * (1.8 * near + 1.1 * mid + 0.6 * far) + uAcc * 0.12 * milk * milk;`,
  },
};

// The skin of one jelly's shell: what bell-flex.js compiles in, and the clock character.js runs
export function growSkin(id, base, acc, top) {
  const { head, skin } = WILD_FINISHES[id], uniforms = { uBase: { value: base.clone() }, uAcc: { value: acc.clone() }, uTop: { value: top }, uSkinT: { value: 0 }, uLive: { value: 1 }, uDry: { value: 0 }, uDryTint: { value: new THREE.Color(LOOK.color('sun-dry-tint', '#5e4b32')) },
    uRest: { value: 1 }, uAs: { value: new THREE.Color() }, uAsMix: { value: 0 }, uAsGlow: { value: 1 } };
  return skinOf(id, head, skin, uniforms);
}
function skinOf(id, head, skin, uniforms) {
  return {
    copy: () => skinOf(id, head, skin, Object.fromEntries(Object.entries(uniforms).map(([k, { value }]) => [k, { value: value.clone ? value.clone() : value }]))),
    key: id, uniforms,   // uLive: how brightly it is lit just now (a hit, low Health, joy), as the inner bell is; uDry: dried out by the sun
    // uRest: the material's own opacity, so that fading the material fades the skin; uAs…: a copy's colour (bell-flex.js tintSkin)
    compile(shader) {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vP, vE;')
        .replace('#include <project_vertex>', '#include <project_vertex>\nvP = position; vE = -mvPosition.xyz * mat3(modelViewMatrix);');   // (turned back into the bell's own space)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vP, vE; uniform vec3 uBase, uAcc; uniform float uTop, uSkinT, uLive, uDry, uRest, uAsMix, uAsGlow; uniform vec3 uDryTint, uAs;${head}`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n{ float seen = diffuseColor.a / uRest; vec3 eye = normalize(vE); float nv = saturate(abs(dot(normal, normalize(vViewPosition))));${skin}
        totalEmissiveRadiance *= uLive; diffuseColor.rgb = mix(diffuseColor.rgb, uDryTint, 0.5 * uDry);
        diffuseColor.rgb = mix(diffuseColor.rgb, uAs, uAsMix); diffuseColor.a *= seen;
        totalEmissiveRadiance = mix(totalEmissiveRadiance, uAs * dot(totalEmissiveRadiance, vec3(0.33)), uAsMix) * uAsGlow; }`);
    },
  };
}
