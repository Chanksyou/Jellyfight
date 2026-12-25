// The mark the Stillclaw leaves on the shore's own Elites (the Wrackhound, the Saltwright, the Shellwarden): one look for all three, so they match.
// Streaks of the shore's corruption (`--shore-corrupt`, a pinkish magenta), never a tint all over: the animal keeps its colours. A streak is not a clean line
// but salt that has caught light, broken into grains, with a few loose ones strewn beside it (Chan, Dec 25: "a little bit gritty").
//
// In a body's fragment shader, which has the jungle's `uNoise` and `uT` already (FHEAD in barrowback-model.js does), put `${MARK}` after them, and once the
// skin is lit and before the mist:
//     col = shoreMark(col, p, own, sick, rim);
//   p      where the point is on the body at rest, in metres. Not where a bone has taken it, or the streaks swim
//   own    a number of the animal's own, so no two are marked alike
//   sick   1 marked .. 0 free, a pixel's own if the mark goes in a sweep
//   rim    how edge-on the skin is, 0..1: the outline that reads from the game camera
// Fur can ask `markAt` once a strand, at its root (.x how lit, .y how bruised): whole strands then light or don't, which is the grain.
// Its uniforms: `{ ...world.uniforms, ...markUniforms(world.uniforms) }`. Three reads of the noise picture for the streaks and two for the grain.
import { LOOK } from './look.js';
import * as THREE from 'three';

// uMarkK: how bright, how wide a streak (m), how fine the grain, how bright the outline
export const markUniforms = ({ uCorrupt, uCorruptEdge }) => ({ uMark: uCorrupt, uMarkEdge: uCorruptEdge, uMarkK: { value: new THREE.Vector4(...LOOK.nums('shore-mark-look', [1.5, 0.009, 2, 0.5])) } });

export const MARK = /* glsl */`
uniform vec3 uMark, uMarkEdge; uniform vec4 uMarkK;
vec2 markAt(vec3 p, float own) {
  vec2 a = p.xz + p.y * vec2(0.62, -0.47) + own, b = vec2(p.y * 1.2 + p.x * 0.5, p.z - p.x * 0.4) + own * 1.7;   // two slanting looks through the noise: no side of a body has both drawn out
  vec4 na = texture2D(uNoise, a * 1.15), nb = texture2D(uNoise, b * 1.15);
  float pixel = max(length(fwidth(p)), 1e-5), s = 0.4 * na.r + 0.4 * nb.a + 0.1 * na.g + 0.1 * nb.g - 0.5;
  float off = abs(s) / max(length(vec2(dFdx(s), dFdy(s))) / pixel, 1.6), wide = max(uMarkK.y, pixel * 0.9);        // how far off the nearest streak is (m); never thinner than a pixel can show
  float on = smoothstep(0.42, 0.6, texture2D(uNoise, a * 0.5 + 0.37).r);                                       // it comes and goes
  float g = 0.55 * texture2D(uNoise, a * uMarkK.z).b + 0.45 * texture2D(uNoise, b * uMarkK.z + 0.3).b, far = smoothstep(0.5, 1.1, pixel * uMarkK.z * 64.0);   // the grain, gone where it would only shimmer
  float hole = mix(0.06 + 0.94 * smoothstep(0.44, 0.53, g), 0.55, far), loose = smoothstep(0.57, 0.63, g) * exp(-off * off / (wide * wide * 9.0)) * (1.0 - far);
  return vec2(min(1.0, smoothstep(wide, wide * 0.35, off) * hole + 0.8 * loose), exp(-off / (wide * 2.2))) * on;
}
vec3 shoreMark(vec3 col, vec3 p, float own, float sick, float rim) {
  vec2 m = markAt(p, own) * sick;
  float throb = 0.82 + 0.18 * sin(uT * 2.6 - p.z * 14.0 + own * 9.0);
  col *= 1.0 - 0.75 * max(m.x, 0.8 * m.y);                                                                      // the skin round a streak goes dark, so the streak keeps its colour on any skin
  return col + (mix(uMarkEdge * 0.5, uMark, smoothstep(0.1, 0.5, m.x)) * m.x * throb + uMarkEdge * 0.1 * m.y) * uMarkK.x + uMarkEdge * rim * sick * uMarkK.w;
}`;
