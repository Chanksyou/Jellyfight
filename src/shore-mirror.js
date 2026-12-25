// What stands by the Paleshore's still water stands in it too, upside down: the same shape drawn once more, turned over about the water's height (`likeness`),
// and laid where the water is, so that whatever is in front of the water is in front of it. Only where there is a mirror (shore-salt.js `glassAt`).
//
// A shape that wants one makes a second material of its own shader: in the vertex, after `gl_Position` and <logdepthbuf_vertex>, `likeness(world, y);` with
// where the point stands and how high the water lies there; in the fragment, first thing, `float seen = mirrored(); if (seen < 0.02) discard;`, and at the end
// alpha times `seen`. It is transparent, writes no depth, and is drawn after the ground and the brine and before all else (`LIKENESS`).
import { SALT } from './shore-salt.js';

export const LIKENESS = { transparent: true, depthWrite: false, renderOrder: -1 };
export const LIKENESS_VERTEX = /* glsl */`
varying vec3 vGlass;
void likeness(vec3 p, float y) {
  vec3 under = vec3(p.x, 2.0 * y - p.y, p.z), way = under - cameraPosition;
  vGlass = cameraPosition + way * clamp((y - cameraPosition.y) / min(way.y, -1e-4), 0.0, 1.0);      // where the eye's ray to it goes into the water
  gl_Position = projectionMatrix * viewMatrix * vec4(under, 1.0);
  vec4 at = projectionMatrix * viewMatrix * vec4(vGlass + normalize(cameraPosition - vGlass) * 0.006, 1.0);
  gl_Position.z = at.z / at.w * gl_Position.w;                                                       // (it is as far off as the water is: a plane, so this is exact all over a triangle)
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
  vFragDepth = 1.0 + at.w;
  #endif
}`;
// (needs SHARED first)
export const LIKENESS_FRAGMENT = /* glsl */`
varying vec3 vGlass;
${SALT}
float mirrored() { vec3 v = normalize(cameraPosition - vGlass); return glassAt(vGlass.xz) * (0.3 + 0.7 * pow(1.0 - max(0.0, v.y), 2.0)); }`;
