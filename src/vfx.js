// The combat visual language (think Returnal): everything that can hurt you, and everything you
// do, is lit from inside and impossible to mistake in the dark.
//
//   hostile vs friendly   enemy attacks are hot, saturated colours, each source its own hue
//                         (--hostile-* in content/look.css); the jelly's are cool (cyan, teal,
//                         white). They never share a colour.
//   projectiles           a white-hot core in a coloured glow, leaving a short glowing trail
//                         (Fx.orb / Fx.orbTick)
//   warnings              a flat shape on the floor (circle, wedge or strip) with a thin bright
//                         outline, hardly any fill, a line running out to the edge until the
//                         moment it hits, and faint stripes (TeleMaterial, --warning-* in
//                         content/look.css). Only the floor shape
//                         is drawn: the hex shell of the space the attack will fill
//                         (VolumeMaterial) is still built and placed, but hidden (ADR 0004)
//   blasts                a hit is anything of the jelly inside a sphere round where it goes off
//                         (blastHits): half a sphere on a surface, a whole one in mid-air
//   lanes, rings, cones   a box over a floor strip (laneHits), a low wall spreading out
//                         (ringHits), a spray rising as it spreads (coneHits), a low wall
//                         turning across a wedge (arcHits, the 'arc' volumes), each with the
//                         height the attack really has: jumping clears a low one
//   impacts               a flash, sparks and a shockwave (Fx.impact)
//
// Every glow (halos, trails, sparks, flashes) is one particle in one GlowPoints draw call, so a
// screen full of bullets stays cheap on phones. Everything here is unlit and skips tone mapping:
// it reads at full strength whatever the room's lighting.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { DRAWN } from './pacing.js';
import { upload } from './batch.js';

// The hostile palette (content/look.css), by the source of the attack
export const HOSTILE = {};
const DEFAULTS = { laser: '#ff2a4a', controller: '#ff3ad0', mug: '#ff8a1a', kettle: '#ffd23a', leap: '#ff3a2a', vacuum: '#b04aff', spit: '#ff2a4a', web: '#ff5ad8', fly: '#ff5a14', millipede: '#ffa000', soap: '#ff4a9a', clock: '#ffc23a', whipper: '#a65aff', missile: '#ff2020', clog: '#d8ff3a', croc: '#3d5cff', bull: '#ff0a1a', coffer: '#e02bff', dragonfly: '#ff2a80', mantis: '#ffcc00', worm: '#ff3c00', wasp: '#ffe600', butterfly: '#ffb300', firefly: '#e6ff00', beetle: '#ff9a1f', cicada: '#9dff00', bowl: '#ff7a14', pillow: '#e040ff', headphones: '#5a40ff', 'headphones-right': '#ff0a38', bite: '#ff5c48', egg: '#ff6430', boil: '#ff9a1f' };
export function hostile(name) {
  return (HOSTILE[name] ||= new THREE.Color(LOOK.color('hostile-' + name, DEFAULTS[name] || '#ff3a3a')));
}
export const FRIENDLY = () => new THREE.Color(LOOK.color('friendly', '#5ff0ff'));
// a critical hit: brighter than an ordinary friendly hit, still cool
export const CRIT = () => new THREE.Color(LOOK.color('crit', '#e6fbff'));

// logarithmic depth (desktop) needs these chunks in custom shaders, or depth comes out wrong
export const LOGV_PARS = '#include <common>\n#include <logdepthbuf_pars_vertex>';
export const LOGF_PARS = '#include <logdepthbuf_pars_fragment>';

// ------------------------------------------------------------------ floor warnings
// A warning shape on a surface. shape: 'circle' (a CircleGeometry: fills from the middle out),
// 'wedge' (a sector of one: half = its half-angle; fills from the apex out) or 'strip' (a plane
// along +z, uv.y 0 -> 1: fills from the near end). progress 0..1 is how close the hit is.
// 'plate': a cracked plate of ground, any outline (saltwright-plates.js `cover`): uv.x runs from its middle (0) to its edge (1), uv.y is how far inside that edge (m).
export const ARC_IN = 0.4;   // a ring's or a sweep's safe middle, as a share of its radius
const PLATE_EDGE = '0.009';   // m: how wide a 'plate' Warning's outline is
const SHAPE = { circle: 0, annulus: 0.3, wedge: 1, strip: 2, square: 3, triangle: 4, x: 5, plate: 6 };
// Open hills (jungle.js): the ground's height as a picture, so a floor Warning lies on the slope. Set before any
// Warning is made; null (every room) leaves the shader as it was.
export const hills = { map: null, scale: 0, offset: 0 };
// The jungle's bugs are corrupted (jungle.js). on: their materials are built with its glowing streaks (critters.js); uT: the clock they throb by;
// salt: on the Paleshore, what else its shader needs to draw the salt that grows on a bug (kept for the Stillclaw's fight)
export const corruption = { on: false, uT: null, salt: null };

export class TeleMaterial extends THREE.ShaderMaterial {
  constructor(color = '#ff3a3a', shape = 'circle', half = 0.45) {
    super({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uProgress: { value: 0 },
        uTime: { value: 0 },
        uShape: { value: SHAPE[shape] ?? 0 },
        uHalf: { value: half },
        uOpacity: { value: 1 },
        uWash: { value: 0 },   // over 0: mostly outline, the inside one flat wash this strong, with a thin line running out to the rim as the hit nears
        uRing: { value: 0.05 },   // how wide that outline is, as a share of the radius
        uLanes: { value: 0 },  // over 0, with a wash: its straight sides are drawn too, as wide on screen at any size, and a strip has this many lanes marked in it
        uFlow: { value: shape === 'circle' ? 1 : -1 },   // stripes run in to the middle of a circle, out along a wedge or strip
        uGlow: { value: LOOK.num('warning-floor-glow', 1.45) },
        uPlain: { value: new THREE.Vector4(LOOK.num('warning-line', 0.004), LOOK.num('warning-fill', 0.04), LOOK.num('warning-filled', 0.07), LOOK.num('warning-front', 0.45)) },   // (without a wash) how wide its outline is (m), and how strong the inside, what has filled and the filling edge are
        uSpot: { value: new THREE.Vector4(0, 0, 0, 0) },   // (a Vector4's own last number is 1.) On open hills, with a far end: bright only round a spot of the map (x, z), whole up to z from it and nearly dark past w (lightRound)
        uCut: { value: 0 },    // over 0, on open hills: none of it is drawn where the ground is further than this (m) above or below its middle. The hit has to end there too
        ...(hills.map && { uHills: { value: hills.map }, uHillsMap: { value: new THREE.Vector2(hills.scale, hills.offset) } }),
      },
      defines: hills.map ? { HILLS: 1 } : {},
      vertexShader: /* glsl */`
        ${LOGV_PARS}
        varying vec2 vUv, vSize;
        #ifdef HILLS
        uniform sampler2D uHills; uniform vec2 uHillsMap; varying vec3 vOn;
        #endif
        void main() {
          vUv = uv; vSize = vec2(length(modelMatrix[0].xyz), length(modelMatrix[2].xyz));   // how big it is laid (m), so its outline is as thin on a big one as on a small one
          vec4 at = modelViewMatrix * vec4(position, 1.0);
          #ifdef HILLS
          vec4 w = modelMatrix * vec4(position, 1.0); vOn = vec3(w.xz * uHillsMap.x + uHillsMap.y, modelMatrix[3].y);
          if (abs(modelMatrix[3].y - texture2D(uHills, modelMatrix[3].xz * uHillsMap.x + uHillsMap.y).r) < 0.05) w.y = max(texture2D(uHills, w.xz * uHillsMap.x + uHillsMap.y).r, modelMatrix[3].y - 0.07) + 0.004;   // (a wide one doesn't hang down a cliff)
          at = viewMatrix * w;
          at.xyz *= 0.995;   // a few millimetres nearer the eye, on the same pixel: a big shape's flat pieces don't sink into a bump
          #endif
          gl_Position = projectionMatrix * at;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        ${LOGF_PARS}
        uniform vec3 uColor; uniform float uProgress, uTime, uShape, uHalf, uOpacity, uFlow, uGlow, uWash, uRing, uLanes, uCut; uniform vec4 uPlain, uSpot;
        varying vec2 vUv, vSize;
        // a line along an edge that is d metres away: uPlain.x wide, never thinner than two pixels
        float thinLine(float d) { float px = max(1e-6, fwidth(d)); return 1.0 - smoothstep(0.0, px, d - max(uPlain.x, 2.0 * px)); }
        #ifdef HILLS
        uniform sampler2D uHills; varying vec3 vOn;
        #endif
        void main() {
          #include <logdepthbuf_fragment>
          #ifdef HILLS
          if (uCut > 0.0 && abs(texture2D(uHills, vOn.xy).r - vOn.z) > uCut) discard;
          #endif
          float r, edge, inner = 0.0, rim;   // edge: the outline a wash is drawn with. rim: the plain one
          if (uShape > 5.5) {
            r = vUv.x; float aa = fwidth(vUv.y);              // its outline is as wide all the way round, however near its middle the edge comes
            edge = (1.0 - smoothstep(${PLATE_EDGE}, ${PLATE_EDGE} + aa * 1.5, vUv.y)) * smoothstep(-0.5 * aa, 0.5 * aa, vUv.y);
            rim = thinLine(vUv.y);
          } else if (uShape < 1.5) {
            vec2 p = vUv * 2.0 - 1.0;
            r = length(p);
            rim = thinLine((0.996 - r) * vSize.x);   // (a circle's mesh has flat sides: just inside them)
            if (uShape > 0.1 && uShape < 0.5) rim = max(rim, thinLine((r - ${ARC_IN}) * vSize.x));
            float aa = fwidth(r) * 1.5;
            if (uShape > 0.1 && uShape < 0.5) { inner = 1.0 - smoothstep(0.02, 0.02 + aa, r - ${ARC_IN}); r = (r - ${ARC_IN}) / ${(1 - ARC_IN).toFixed(2)}; }   // a ring with a safe middle: it fills from there out
            edge = smoothstep(0.86 - aa, 0.93, r) * (1.0 - smoothstep(0.97, 1.0 + aa, r));
            if (uShape > 0.5) {                              // the wedge's two straight sides
              float a = abs(atan(p.y, p.x)), side = (uHalf - a) * r;
              edge = max(edge * step(a, uHalf), (1.0 - smoothstep(0.0, 0.035, side)) * step(0.06, r));
              rim = max(rim, thinLine(side * vSize.x));
            }
          } else if (uShape > 2.5) {
            vec2 p = vUv * 2.0 - 1.0;
            if (uShape < 3.5) r = max(abs(p.x), abs(p.y));
            else if (uShape < 4.5) r = max(-2.0 * p.y, 1.7320508 * abs(p.x) + p.y);
            else {
              vec2 q = abs(vec2(p.x + p.y, p.y - p.x) * 0.70710678);
              r = min(max(q.x, q.y / 0.25), max(q.x / 0.25, q.y));
            }
            edge = smoothstep(0.86, 0.94, r);
            vec2 q = abs(p), x = abs(vec2(p.x + p.y, p.y - p.x) * 0.70710678);
            rim = thinLine(uShape < 3.5 ? min((1.0 - q.x) * vSize.x, (1.0 - q.y) * vSize.y) : vSize.x * (uShape < 4.5 ? (1.0 - r) * 0.5 : max(min(1.0 - x.x, 0.25 - x.y), min(1.0 - x.y, 0.25 - x.x))));
          } else {
            r = 1.0 - vUv.y;                                  // a strip plane's uv.y runs from its far end (0) to the start (1)
            float sx = min(vUv.x, 1.0 - vUv.x);
            edge = max(1.0 - smoothstep(0.0, 0.12, sx), smoothstep(0.96, 1.0, r));
            rim = thinLine(min(sx * vSize.x, vUv.y * vSize.y));
          }
          edge = max(edge, inner);
          float filled = step(r, uProgress);
          float front = smoothstep(0.08, 0.0, abs(r - uProgress)) * step(0.01, uProgress);   // the bright leading edge of the fill
          float stripes = smoothstep(0.55, 1.0, sin((r * 14.0 + uFlow * uTime * 5.0) * 3.14159)) * (1.0 - filled);
          float a = max(rim * 0.95, uPlain.y + filled * uPlain.z + smoothstep(0.4, 0.9, front) * uPlain.w + stripes * uPlain.z * 0.5), shown = sqrt(max(0.0, uOpacity));   // (sqrt: one kept quiet, many at once, still has an outline to read)
          vec3 col = uColor * (1.0 + rim * 0.6);   // an over-bright outline blooms on desktop
          if (uWash > 0.0) {
            float line = smoothstep(0.03, 0.0, abs(r - uProgress)) * step(0.01, uProgress);
            a = uWash + max(uLanes > 0.0 ? rim : max(inner, edge * smoothstep(0.97 - uRing, 1.0 - uRing, r)), line * 0.35);
            if (uLanes > 0.0 && uShape > 0.6 && uShape < 2.5) {
              float by, one, thin = 0.0;
              if (uShape < 1.5) { vec2 q = vUv * 2.0 - 1.0; by = (uHalf - abs(atan(q.y, q.x))) * r; one = fwidth(by); thin = step(1.0, r); }
              else { by = min(vUv.x, 1.0 - vUv.x); one = fwidth(vUv.x); float lane = abs(fract(vUv.x * uLanes + 0.5) - 0.5); thin = 0.3 * (1.0 - smoothstep(0.5, 1.5, lane / max(1e-5, fwidth(vUv.x * uLanes)))); float end = min(vUv.y, 1.0 - vUv.y); thin = max(thin, 1.0 - smoothstep(1.5, 3.0, end / max(1e-5, fwidth(vUv.y)))); }
              a = max(a, max(thin, 1.0 - smoothstep(2.0, 4.0, by / max(1e-5, one))));
            }
            if (uLanes > 0.0) a += uWash * 0.8 * step(r, uProgress);   // (and what has filled is a little stronger)
            col = uColor; shown = uOpacity;
          }
          #ifdef HILLS
          if (uSpot.w > 0.0) shown *= mix(1.0, 0.04, smoothstep(uSpot.z, uSpot.w, distance(vOn.xy, uSpot.xy)));
          #endif
          float al = clamp(a, 0.0, 1.0) * shown;
          gl_FragColor = vec4(col * al * uGlow, al);   // premultiplied and boosted: lights up a dark stove, still covers a pale floor
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
      // over-blending (premultiplied, boosted): adds light on dark surfaces like additive would,
      // but still covers what's underneath, so the colour stays saturated on a pale floor too
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    this.shape = shape;
    this.extensions = { derivatives: true };
  }
  // so code that fades a warning (material.opacity = …) keeps working
  get opacity() { return this.uniforms ? this.uniforms.uOpacity.value : 1; }
  set opacity(v) { if (this.uniforms) this.uniforms.uOpacity.value = v; }
  get progress() { return this.uniforms.uProgress.value; }
  set progress(v) { this.uniforms.uProgress.value = v; }
  clone() { const m = new TeleMaterial(this.uniforms.uColor.value, this.shape, this.uniforms.uHalf.value); m.opacity = this.opacity; for (const k of ['uWash', 'uRing', 'uGlow', 'uCut', 'uPlain']) m.uniforms[k].value = this.uniforms[k].value; return m; }
  // a wide one, bright only round `p` (world): whole up to `from` m, nearly dark past `to`
  lightRound(p, from, to) { const k = hills.scale; this.uniforms.uSpot.value.set(p.x * k + hills.offset, p.z * k + hills.offset, from * k, to * k); }
  onBeforeRender() { this.uniforms.uTime.value = performance.now() / 1000; }
}

// The spot an attack spares: white, and filled in strongly, so it reads "go here" beside a Warning
export function safeSpot(shape) { const m = new TeleMaterial(LOOK.color('safe-spot', '#ffffff'), shape); const v = m.uniforms.uPlain.value; v.y = LOOK.num('safe-spot-fill', 0.14); v.z = LOOK.num('safe-spot-filled', 0.5); return m; }

// ------------------------------------------------------------------ warning volumes
// The space an attack will fill, drawn over its floor Warning as a faint hex shell in the same
// hostile colour, filling as a band rising from the floor to the moment of the hit (progress 0..1,
// set with the floor shape's). Every kind shares one shader and one set of flags, so all of them
// cost one GPU program, built behind Play (Elites.warm). Warnings are flat (ADR 0004): a Warning's
// volume is still made, placed and filled (stories and hit rules read it) but not drawn unless
// --warning-volume-show is 1; a shell that isn't a Warning (the Encore's force
// field) passes warning = false and always draws. A kind is a unit geometry plus where its
// bottom is and how tall it is in local units: to add one (a lane, a ring wall), add an entry here.
// A cone (a spray from a muzzle: the Kettle's steam, the Cream Whipper's cream) lies on the floor
// from its apex along +z to z = 1, as wide as its floor wedge (half-width z at z) and rising as it
// spreads: each cross-section is a half ellipse CONE_RISE times as tall as it is half wide. Scale it
// (w, w, length) with w = length * tan(the wedge's half-angle), so its sides follow the wedge's.
export const CONE_RISE = 1.5;
function coneGeometry(segZ = 8, segA = 16) {
  const pos = [], idx = [], row = segA + 1;
  const ring = (z) => { for (let j = 0; j <= segA; j++) { const a = Math.PI * j / segA; pos.push(Math.cos(a) * z, CONE_RISE * Math.sin(a) * z, z); } };
  for (let i = 0; i <= segZ; i++) ring(i / segZ);
  for (let i = 0; i < segZ; i++) for (let j = 0; j < segA; j++) { const a = i * row + j, b = a + row; idx.push(a, b, a + 1, a + 1, b, b + 1); }
  const cap = pos.length / 3;            // the far end: a half-ellipse fan round its floor centre (own vertices, own normals)
  ring(1); pos.push(0, 0, 1);
  for (let j = 0; j < segA; j++) idx.push(cap + row, cap + j, cap + j + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// An arc: one piece of a low slab over a floor wedge's outer band (a sweep across a wedge: the
// shark's tail spin): from ARC_IN (above) to 1 of its radius, ARC_STEP radians wide, centred on +z.
// Lay pieces side by side (rotation.y) to cover a wedge, each at the height of the bed under it;
// scale (radius, height, radius).
export const ARC_STEP = Math.PI / 12;
export const CRESCENT_OUT = 1.18;   // a 'crescent' runs from 1 to this, in shares of its scale
function arcGeometry(seg = 4, wide = ARC_STEP, inner = ARC_IN, outer = 1) {
  const pos = [], idx = [], P = (r, t, y) => [Math.sin(t) * r, y, Math.cos(t) * r];
  const quad = (a, b, c, d) => { const n = pos.length / 3; pos.push(...a, ...b, ...c, ...d); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
  for (let i = 0; i < seg; i++) {
    const t0 = -wide / 2 + (i * wide) / seg, t1 = t0 + wide / seg;
    quad(P(outer, t0, 0), P(outer, t1, 0), P(outer, t1, 1), P(outer, t0, 1));                       // its outer wall
    quad(P(inner, t1, 0), P(inner, t0, 0), P(inner, t0, 1), P(inner, t1, 1));   // its inner wall
    quad(P(inner, t0, 1), P(inner, t1, 1), P(outer, t1, 1), P(outer, t0, 1));             // its top
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
// One outline defines each symbol's floor warning, low prism and hit footprint.
export const FLOOR_SHAPES = ['circle', 'square', 'triangle', 'x'];
const CROSS = [[-1,-.25],[-.25,-.25],[-.25,-1],[.25,-1],[.25,-.25],[1,-.25],[1,.25],[.25,.25],[.25,1],[-.25,1],[-.25,.25],[-1,.25]];
const OUTLINES = {
  circle: Array.from({ length: 48 }, (_, i) => [Math.cos(i*Math.PI/24), Math.sin(i*Math.PI/24)]),
  square: [[-1,-1],[1,-1],[1,1],[-1,1]],
  triangle: [[0,1],[-Math.sqrt(3)/2,-.5],[Math.sqrt(3)/2,-.5]],
  x: CROSS.map(([x,y]) => [(x-y)*Math.SQRT1_2, (x+y)*Math.SQRT1_2]),
};
function symbolGeometry(kind, volume) {
  const shape = new THREE.Shape(OUTLINES[kind].map(([x,y]) => new THREE.Vector2(x,y)));
  const g = volume ? new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false, steps: 1 }) : new THREE.ShapeGeometry(shape);
  if (!volume) {
    const p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i)+1)/2, (p.getY(i)+1)/2);
  }
  return g.rotateX(-Math.PI/2);
}
const FLOOR_GEO = {};
export const floorShapeGeometry = kind => (FLOOR_GEO[kind] ||= symbolGeometry(kind, false));
// A low prism: the body's footprint touches the polygon and its height overlaps the prism.
export function floorShapeHits(kind, at, radius, height, feet, body) {
  if (feet.y >= at.y+height || feet.y+body.height <= at.y) return false;
  const x = (feet.x-at.x)/radius, y = -(feet.z-at.z)/radius, reach = body.radius/radius;
  if (kind === 'circle') return Math.hypot(x,y) < 1+reach;
  const poly = OUTLINES[kind]; let inside = false;
  for (let i = 0, j = poly.length-1; i < poly.length; j = i++) {
    const [ax,ay] = poly[j], [bx,by] = poly[i], dx = bx-ax, dy = by-ay;
    if ((ay > y) !== (by > y) && x < ax+(y-ay)*dx/dy) inside = !inside;
    const t = Math.max(0, Math.min(1, ((x-ax)*dx+(y-ay)*dy)/(dx*dx+dy*dy)));
    if (Math.hypot(x-ax-t*dx, y-ay-t*dy) < reach) return true;
  }
  return inside;
}
const VOLUME = {
  disc: { bottom: 0, height: 1, geo: () => new THREE.CylinderGeometry(1, 1, 1, 48).translate(0, 0.5, 0) }, // finite-height circular melee and pool warnings
  ...Object.fromEntries(FLOOR_SHAPES.map(kind => ['symbol-'+kind, { bottom: 0, height: 1, geo: () => symbolGeometry(kind, true) }])),
  arc: { bottom: 0, height: 1, geo: () => arcGeometry() },   // a piece of a low slab over a floor wedge's outer band: see arcGeometry
  annulus: { bottom: 0, height: 1, geo: () => arcGeometry(48, Math.PI * 2) },   // the same all the way round: safe inside ARC_IN of its radius (the Veilcrane's Turn)
  crescent: { bottom: 0, height: 1, geo: () => arcGeometry(8, Math.PI * 0.235, 1, CRESCENT_OUT) },   // a piece of a low ring an eighth of the way round, centred on +z, just outside radius 1: where a ripple rises (the Shellwarden's Reach)
  dome: { bottom: 0, height: 1, geo: () => new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI / 2) },   // a floor Blast: half a sphere standing on y = 0; scale = radius
  sphere: { bottom: -1, height: 2, geo: () => new THREE.SphereGeometry(1, 28, 16) },                                // a mid-air Blast: centred; scale = radius
  cone: { bottom: 0, height: CONE_RISE, geo: () => coneGeometry() },   // a cone over a floor wedge: see coneGeometry; scale (half-width, half-width, length) at the far end
  lane: { bottom: 0, height: 1, geo: () => new THREE.BoxGeometry(1, 1, 1, 1, 1, 4).translate(0, 0.5, 0.5) },   // a box over a floor strip, from its start along +z; scale (width, height, length), turn it like the strip
  ring: { bottom: 0, height: 1, geo: () => new THREE.CylinderGeometry(1, 1, 1, 48, 1, true).translate(0, 0.5, 0) },   // a low wall round its centre; scale (radius, height, radius)
  half: { bottom: 0, height: 1, geo: () => new THREE.CylinderGeometry(1, 1, 1, 24, 1, false, -Math.PI / 2, Math.PI).translate(0, 0.5, 0) },   // a low slab over a floor half circle pointing +z; scale (radius, height, radius), turn it like the half circle
};
const VOLUME_GEO = {};
// the shared unit geometry of a kind of volume (scale and place the mesh, never the geometry)
export const volumeGeometry = (kind) => (VOLUME_GEO[kind] ||= VOLUME[kind].geo());
export class VolumeMaterial extends THREE.ShaderMaterial {
  constructor(color = '#ff3a3a', kind = 'dome', warning = true) {
    const k = VOLUME[kind];
    super({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uProgress: { value: 0 },
        uOpacity: { value: 1 },
        uBottom: { value: k.bottom },
        uHeight: { value: k.height },
        uHex: { value: LOOK.num('warning-volume-hex', 90) },
        uGlow: { value: LOOK.num('warning-volume-glow', 1.1) },
      },
      vertexShader: /* glsl */`
        ${LOGV_PARS}
        varying vec3 vLocal, vWorld, vN;
        varying vec2 vWarning;
        uniform float uProgress, uOpacity;
        #ifdef USE_INSTANCING
          attribute float instanceOpacity, instanceExtra;
        #endif
        void main() {
          vLocal = position;                                 // unit-geometry coords: how far up the volume
          mat4 world = modelMatrix;
          #ifdef USE_INSTANCING
            world *= instanceMatrix;
            vWarning = vec2(instanceExtra, instanceOpacity);
          #else
            vWarning = vec2(uProgress, uOpacity);
          #endif
          vec4 w = world * vec4(position, 1.0);
          vWorld = w.xyz;                                    // the hex grid is in world space: cells keep their size at any scale
          vN = normalize(mat3(world) * normal);
          gl_Position = projectionMatrix * viewMatrix * w;
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        ${LOGF_PARS}
        uniform vec3 uColor; uniform float uBottom, uHeight, uHex, uGlow;
        varying vec2 vWarning;
        varying vec3 vLocal, vWorld, vN;
        float hex(vec2 p) {                                  // distance to the nearest hex cell edge (0 on the line)
          p *= vec2(1.0, 1.1547);
          vec2 a = mod(p, vec2(1.0, 1.732)) - vec2(0.5, 0.866), b = mod(p - vec2(0.5, 0.866), vec2(1.0, 1.732)) - vec2(0.5, 0.866);
          vec2 g = abs(dot(a, a) < dot(b, b) ? a : b);
          return 0.5 - max(dot(g, vec2(0.5, 0.8660254)), g.x);
        }
        void main() {
          #include <logdepthbuf_fragment>
          float h = (vLocal.y - uBottom) / uHeight;          // 0 at the bottom of the volume, 1 at the top
          vec3 view = normalize(cameraPosition - vWorld);
          float rim = pow(1.0 - abs(dot(normalize(vN), view)), 2.0);
          float lines = 1.0 - smoothstep(0.0, 0.07, hex(vWorld.xz * uHex + vec2(vWorld.y * uHex, 0.0)));
          float filled = step(h, vWarning.x), front = smoothstep(0.08, 0.0, abs(h - vWarning.x));
          float a = clamp(lines * (0.18 + filled * 0.55) + front * 0.8 + rim * 0.25 + filled * 0.08, 0.0, 1.0) * vWarning.y;
          vec3 col = uColor * (1.0 + a * 0.6);
          gl_FragColor = vec4(col * a * uGlow, a);           // premultiplied and boosted, like the floor Warning
        }`,
      transparent: true,
      depthWrite: false,
      side: THREE.FrontSide,
      toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,   // the floor Warning's over-blend
    });
    this.kind = kind;
    this.warning = warning;
    this.visible = !warning || LOOK.num('warning-volume-show', 0) > 0;   // a hidden material is no draw call
  }
  get opacity() { return this.uniforms ? this.uniforms.uOpacity.value : 1; }
  set opacity(v) { if (this.uniforms) this.uniforms.uOpacity.value = v; }
  get progress() { return this.uniforms.uProgress.value; }
  set progress(v) { this.uniforms.uProgress.value = v; }
  clone() { const m = new VolumeMaterial(this.uniforms.uColor.value, this.kind, this.warning); m.opacity = this.opacity; return m; }
}

// ------------------------------------------------------------------ blasts
// The one hit rule for a Blast: anything of the jelly inside a sphere of radius r round `centre`.
// On a surface (centre on it) that is a half sphere, in mid-air a whole one. The jelly is its
// collision capsule: `feet` (player.position) up to body.height, body.radius round (CONFIG.player).
const _spine = new THREE.Vector3();
export function blastHits(centre, r, feet, body) {
  const lo = feet.y + body.radius, hi = feet.y + Math.max(body.radius, body.height - body.radius);
  _spine.set(feet.x, Math.min(hi, Math.max(lo, centre.y)), feet.z);   // the capsule's spine point nearest the centre
  return _spine.distanceTo(centre) < r + body.radius;
}

// ------------------------------------------------------------------ shots
// Where a Shot aims (fx.shot): the jelly's middle where it is now, mid-jump included, no leading;
// or, for a volley, `height` above `floor` (default: the feet) straight over the jelly. Floor-level
// volley Shots fly at the jelly's middle on the floor, jump-height ones over a grounded jelly's head.
// The two volley heights (m above the floor), shared by every volley that mixes them: the
// Soap Dispenser's bubble rings, the Vacuum's spin and the Clog's spray.
export const SHOT_HEIGHT = { floor: 0.045, jump: 0.16 };
export function shotTarget(feet, body, height = null, floor = feet.y, out = new THREE.Vector3()) {
  return height == null ? out.set(feet.x, feet.y + body.height * 0.5, feet.z) : out.set(feet.x, floor + height, feet.z);
}
// does a Shot (a ball of radius `size` at `pos`) touch the jelly's body (its capsule)?
export const shotHits = (pos, size, feet, body) => blastHits(pos, size, feet, body);
// The hit rule for a cone (see CONE_RISE): anything of the jelly over its floor wedge (apex, unit
// `dir` along the floor, `len` long, `half` its half-angle), under the drawn cone's top: CONE_RISE
// times its half-width as far out as the jelly's body reaches, so it is low near the muzzle (jump
// over it there) and too tall to jump further out; stepping out of the wedge clears it too, past its round
// end as well as its sides.
// `tall`: the half-angle its height goes by, for a narrow stream that sweeps a wider cone.
export function coneHits(apex, dir, len, half, feet, body, tall = half) {
  const dx = feet.x - apex.x, dz = feet.z - apex.z;
  const along = dx * dir.x + dz * dir.z, across = Math.abs(dx * dir.z - dz * dir.x);
  const top = apex.y + CONE_RISE * Math.min(len, along + body.radius) * Math.tan(tall);
  return along > 0 && Math.hypot(dx, dz) < len + body.radius && across < along * Math.tan(half) + body.radius / Math.cos(half)
    && feet.y > apex.y - body.height && feet.y < top;
}
// A cone volume (kind 'cone') from `apex` along `heading` (rad, like the floor wedge's rotation.y),
// `len` long, its sides following a wedge of half-angle `half`. Added by `fx`; returns it.
const _cone = new THREE.Vector3();
export function coneVolume(fx, color, apex, heading, len, half) {
  const w = len * Math.tan(half), m = fx.volume(color, 'cone', apex, _cone.set(w, w, len));
  m.rotation.y = heading;
  return m;
}
// The hit rule for a lane (volume 'lane'): anything of the jelly in the box over a floor strip from
// `start` along unit `dir` (flat), `len` long, `width` wide, `height` tall from start.y. Jumping
// higher than the lane clears it.
export function laneHits(start, dir, len, width, height, feet, body) {
  const dx = feet.x - start.x, dz = feet.z - start.z;
  const along = dx * dir.x + dz * dir.z, across = Math.abs(dx * dir.z - dz * dir.x);
  return along > -body.radius && along < len + body.radius && across < width / 2 + body.radius
    && feet.y < start.y + height && feet.y + body.height > start.y;
}
// The hit rule for a ring wall (volume 'ring'): anything of the jelly where the wall round `centre`
// passes as it spreads from radius `from` to `to` (flat), up to `height` above centre.y. Jumping
// higher than the wall clears it.
export function ringHits(centre, from, to, height, feet, body) {
  const d = Math.hypot(feet.x - centre.x, feet.z - centre.z);
  return d > from - body.radius && d < to + body.radius && feet.y < centre.y + height && feet.y + body.height > centre.y;
}
// The hit rule for a sweep (volumes 'arc'): anything of the jelly that a low wall turning round
// `centre` passes as it turns from bearing `from` to `to` (rad, like rotation.y: atan2(dx, dz)),
// between `inner` and `reach` (flat) of it, up to `height` above centre.y (the bed under the
// jelly). Jumping higher than the wall clears it.
export function arcHits(centre, inner, reach, from, to, height, feet, body) {
  const dx = feet.x - centre.x, dz = feet.z - centre.z, d = Math.hypot(dx, dz);
  if (d < inner - body.radius || d > reach + body.radius || feet.y >= centre.y + height || feet.y + body.height <= centre.y) return false;
  const turn = (a) => Math.atan2(Math.sin(a - from), Math.cos(a - from));   // round from `from`
  const span = turn(to), at = turn(Math.atan2(dx, dz)), slack = Math.asin(Math.min(1, body.radius / Math.max(d, 1e-3)));
  return span >= 0 ? at > -slack && at < span + slack : at < slack && at > span - slack;
}

// ------------------------------------------------------------------ glow particles
// Every soft light the combat makes, drawn as one THREE.Points: transient particles (trails,
// sparks, flashes) that move and fade on their own, plus "holds" submitted each frame (the halo
// around every bullet). Each has a colour, a size in meters and a strength.
const SPARK = 12;   // numbers per spark in GlowPoints: x y z, vx vy vz, size from, size to, strength, age, life, gravity
export class GlowPoints {
  constructor(scene, cap = 900) {
    this.cap = cap;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(cap * 3);
    this.col = new Float32Array(cap * 3);
    this.size = new Float32Array(cap);
    this.alpha = new Float32Array(cap);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('alpha', new THREE.BufferAttribute(this.alpha, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uScale: { value: 500 } },
      vertexShader: /* glsl */`
        ${LOGV_PARS}
        attribute float size; attribute float alpha; attribute vec3 color;
        uniform float uScale;
        varying vec3 vColor; varying float vAlpha;
        void main() {
          vColor = color; vAlpha = alpha;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(size * uScale / max(0.001, -mv.z), 1.0, 256.0);
          #include <logdepthbuf_vertex>
        }`,
      fragmentShader: /* glsl */`
        ${LOGF_PARS}
        varying vec3 vColor; varying float vAlpha;
        void main() {
          #include <logdepthbuf_fragment>
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float core = smoothstep(0.32, 0.0, d), glow = exp(-d * d * 3.5) * (1.0 - d);
          gl_FragColor = vec4(mix(vColor, vec3(1.0), core * 0.85), (glow * 0.9 + core) * vAlpha);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = 4;
    scene.add(this.points);
    // transient sparks, kept flat so a spark costs no object: 12 numbers each (doubles, as a plain object held them), its colour beside
    this.d = new Float64Array(cap * SPARK);
    this.cs = new Array(cap).fill(null);
    this.count = 0;           // how many are alive
    this.holds = [];          // this frame's held glows: [x, y, z, r, g, b, size, alpha], the first `held` numbers of it (never shortened: that would drop its room, to grow it back next frame)
    this.held = 0;
    this.n = 0;
  }

  // a particle that lives `life` s: grows/shrinks from size s0 to s1, fades out, drifts with v
  emit(p, color, s0, s1, life, a = 1, v = null, gravity = 0) {
    if (this.count > this.cap - 64) return;
    const d = this.d, o = this.count * SPARK;
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = v?.x || 0; d[o + 4] = v?.y || 0; d[o + 5] = v?.z || 0;
    d[o + 6] = s0; d[o + 7] = s1; d[o + 8] = a; d[o + 9] = 0; d[o + 10] = life; d[o + 11] = gravity;
    this.cs[this.count++] = color;
  }
  // a glow drawn this frame only (a bullet's halo): call it every frame while it should show
  hold(p, color, size, a = 1) { const H = this.holds, o = this.held; H[o] = p.x; H[o + 1] = p.y; H[o + 2] = p.z; H[o + 3] = color.r; H[o + 4] = color.g; H[o + 5] = color.b; H[o + 6] = size; H[o + 7] = a; this.held = o + 8; }

  update(dt, camera, renderer) {
    let n = 0, w = 0, dP = false, dC = false, dS = false, dA = false;   // what changed since last frame: an unchanged buffer isn't sent again
    const P = this.pos, C = this.col, S = this.size, A = this.alpha, d = this.d, cs = this.cs, count = this.count;
    for (let i = 0; i < count; i++) {
      let o = i * SPARK;
      const life = d[o + 10], tt = d[o + 9] + dt;
      d[o + 9] = tt;
      if (tt >= life) continue;
      if (w !== i) { d.copyWithin(w * SPARK, o, o + SPARK); cs[w] = cs[i]; o = w * SPARK; }
      w++;
      const vy = d[o + 4] - d[o + 11] * dt;
      d[o + 4] = vy;
      const x = d[o] += d[o + 3] * dt, y = d[o + 1] += vy * dt, z = d[o + 2] += d[o + 5] * dt;
      const k = tt / life, c = cs[w - 1];
      const j = n * 3;
      const px = P[j], py = P[j + 1], pz = P[j + 2], cr = C[j], cg = C[j + 1], cb = C[j + 2], sz = S[n], al = A[n];
      P[j] = x; P[j + 1] = y; P[j + 2] = z;
      C[j] = c.r; C[j + 1] = c.g; C[j + 2] = c.b;
      S[n] = d[o + 6] + (d[o + 7] - d[o + 6]) * k;
      A[n] = d[o + 8] * (1 - k) * (1 - k * 0.3);
      if (P[j] !== px || P[j + 1] !== py || P[j + 2] !== pz) dP = true;
      if (C[j] !== cr || C[j + 1] !== cg || C[j + 2] !== cb) dC = true;
      if (S[n] !== sz) dS = true;
      if (A[n] !== al) dA = true;
      n++;
    }
    for (let i = w; i < count; i++) cs[i] = null;   // let go of the colours of the dead
    this.count = w;
    const H = this.holds;
    for (let i = 0; i < this.held && n < this.cap; i += 8, n++) {
      const j = n * 3;
      const px = P[j], py = P[j + 1], pz = P[j + 2], cr = C[j], cg = C[j + 1], cb = C[j + 2], sz = S[n], al = A[n];
      P[j] = H[i]; P[j + 1] = H[i + 1]; P[j + 2] = H[i + 2];
      C[j] = H[i + 3]; C[j + 1] = H[i + 4]; C[j + 2] = H[i + 5];
      S[n] = H[i + 6]; A[n] = H[i + 7];
      if (P[j] !== px || P[j + 1] !== py || P[j + 2] !== pz) dP = true;
      if (C[j] !== cr || C[j + 1] !== cg || C[j + 2] !== cb) dC = true;
      if (S[n] !== sz) dS = true;
      if (A[n] !== al) dA = true;
    }
    this.held = 0;
    const grew = n > this.n;   // slots past last frame's count were never sent: send them whatever they hold
    this.n = n;
    this.points.visible = n > 0;
    const g = this.points.geometry;
    g.setDrawRange(0, n);
    if (n > 0) {
      const attrs = g.attributes;
      if (dP || grew) upload(attrs.position, n * 3);
      if (dC || grew) upload(attrs.color, n * 3);
      if (dS || grew) upload(attrs.size, n);
      if (dA || grew) upload(attrs.alpha, n);
      // sizes are in meters: pixels per meter at 1 m away
      if (renderer && camera) this.mat.uniforms.uScale.value = renderer.getDrawingBufferSize(_size).y * DRAWN.part / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
    }
  }

  clear() { this.cs.fill(null); this.count = 0; this.held = 0; }
}
const _size = new THREE.Vector2();

// the ground inside `pts` ([x, z], a ring round 0, 0), for a Warning of any shape (a 'plate')
export function plateGeometry(pts) {
  const far = (x, z) => { let d = 9; for (let i = 0; i < pts.length; i++) { const [a, b] = pts[i], [c, e] = pts[(i + 1) % pts.length], u = c - a, v = e - b, k = THREE.MathUtils.clamp(((x - a) * u + (z - b) * v) / (u * u + v * v), 0, 1); d = Math.min(d, Math.hypot(x - a - u * k, z - b - v * k)); } return d; };
  const RINGS = [0.02, 0.2, 0.4, 0.6, 0.78, 0.9, 0.96, 1], pos = [], uv = [], ix = [], M = pts.length; for (const t of RINGS) for (const [x, z] of pts) { pos.push(x * t, 0, z * t); uv.push(t, t === 1 ? 0 : far(x * t, z * t)); }
  for (let k = 0; k < RINGS.length - 1; k++) for (let i = 0; i < M; i++) { const a = k * M + i, b = k * M + (i + 1) % M; ix.push(a, b, a + M, b, b + M, a + M); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 1)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
}
