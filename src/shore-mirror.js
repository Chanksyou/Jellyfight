// What stands by the Paleshore's still water stands in it too, upside down: the same shape drawn once more, turned over about the water's height (`likeness`),
// and laid where the water is, so that whatever is in front of the water is in front of it. Only where there is a mirror (shore-salt.js `glassAt`).
//
// A shape that wants one makes a second material of its own shader: in the vertex, after `gl_Position` and <logdepthbuf_vertex>, `likeness(world, y);` with
// where the point stands and how high the water lies there; in the fragment, first thing, `float seen = mirrored(); if (seen < 0.02) discard;`, and at the end
// alpha times `seen` (`vGlass`: where in the water it is). It is transparent, writes no depth, and is drawn after the ground and the brine and before all else (`LIKENESS`).
import { SALT } from './shore-salt.js';
import { CELL } from './jungle-land.js';

// how high most of the water stands among these spots ([x, z]): one small pool higher up would have all of it seen hanging over the rest
export function mostly(land, spots) {
  const n = new Map(); for (const [x, z] of spots) { const y = land.level(x, z); if (y > -1) n.set(y, (n.get(y) || 0) + 1); }
  return [...n].reduce((a, b) => (b[1] > a[1] ? b : a), [-9, 0])[0];
}
// and among all that lies within r of here
export function mostlyBy(land, x, z, r) { const spots = []; for (let a = -r; a <= r; a += CELL) for (let b = -r; b <= r; b += CELL) if (Math.hypot(a, b) < r) spots.push([x + a, z + b]); return mostly(land, spots); }

export const LIKENESS = { transparent: true, depthWrite: false, renderOrder: -1 };
export const LIKENESS_VERTEX = /* glsl */`
varying vec4 vUnder;               // where the point seems to stand, under the water, and how high the water lies
vec3 vGlass;                       // where in the water it is
void likeness(vec3 p, float y, float over) {      // (over: how far above the water it is laid, m)
  vec3 under = vec3(p.x, 2.0 * y - p.y, p.z), way = under - cameraPosition; vUnder = vec4(under, y);
  vGlass = cameraPosition + way * clamp((y - cameraPosition.y) / min(way.y, -1e-4), 0.0, 1.0);      // (where the eye's ray to it goes in)
  // it is as far off as the water is (and that much over it): a plane, so this is exact all over a triangle, one that comes up out of the water too
  vec4 eye = projectionMatrix * viewMatrix * vec4(cameraPosition, 1.0); gl_Position = projectionMatrix * viewMatrix * vec4(way, 0.0); gl_Position.z += eye.z * way.y / min(y + over - cameraPosition.y, -1e-4);
}
void likeness(vec3 p, float y) { likeness(p, y, 0.003); }`;
// (needs SHARED first, and declares `uLand` for the shader it goes into)
export const LIKENESS_FRAGMENT = /* glsl */`
varying vec4 vUnder; vec3 vGlass;
uniform highp sampler2D uLand;
${SALT}
float mirrored() {
  float y = vUnder.w; vec3 way = vUnder.xyz - cameraPosition; vGlass = cameraPosition + way * clamp((y - cameraPosition.y) / min(way.y, -1e-4), 0.0, 1.0);       // (worked out at every pixel: it doesn't run evenly over a triangle)
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
  gl_FragDepth = log2(0.994 - (viewMatrix * vec4(vGlass, 1.0)).z) * logDepthBufFC * 0.5;
  #endif
  if (vUnder.y > y || cameraPosition.y < y + 0.004) return 0.0;      // (what is under the water already has no likeness, and none is seen from below)
  // a pool shows it if its own brine stands that high (past the edge of a hill the same height is in the air, over other pools); the film on the plates only where the
  // ground is level on every side and about as high as that, not where it runs up or down past it
  vec2 m = onMap(vGlass.xz); vec2 land = texture2D(uLand, m).rg; float deep = y - land.r, runs = length(max(abs(vec2(texture2D(uLand, m + vec2(0.006, 0.0)).r, texture2D(uLand, m + vec2(0.0, 0.006)).r) - land.r), abs(vec2(texture2D(uLand, m - vec2(0.006, 0.0)).r, texture2D(uLand, m - vec2(0.0, 0.006)).r) - land.r))), film = max(step(texture2D(uKind, m).g, 0.2) * smoothstep(0.016, 0.008, abs(y - land.g)), smoothstep(0.024, 0.01, deep) * smoothstep(-0.006, -0.002, deep) * smoothstep(0.016, 0.007, runs));
  vec3 v = normalize(cameraPosition - vGlass); return film * glassAt(vGlass.xz) * (0.3 + 0.7 * pow(1.0 - max(0.0, v.y), 2.0));
}`;
