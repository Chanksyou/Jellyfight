// The Tanglecrown's body: the test jungle's Boss (its fight is src/tanglecrown.js, its numbers content/bosses.kdl).
//
// A constrictor grown out of strangler fig: six roots braided round a dark, wet body, crossing each other down its
// length like a fig's lattice, red sap glowing in the gaps between them; wide pale plates under its belly; a broad
// head of woody plates with heat pits along the lip, slit amber eyes and a hinged jaw; a crown of aerial roots
// hanging from its brow with hard figs on them; a rattle of dried fig pods at the tail; and, caught in the gaps, the
// cold lights of the Elderbell's soldiers it has killed before.
//
// Like the Veilcrane (veilcrane-model.js) nothing on it is a rigid part: every part is a curve (a row of `spines`),
// its shapes are modelled along a straight line and bent on the graphics chip. Its owner sets `points` (the body,
// head first) and `head` (where the head is, which way it faces, the jaw, tongue and eyes) each frame; the crown
// and the tongue work themselves out here. Two draws: the body (with the husk it sheds) and nothing else.
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { rng } from './jungle-land.js';
import { LOOK } from './look.js';

const TAU = Math.PI * 2, { sin, cos, exp, hypot, PI, max, min, abs, pow, sqrt } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const bump = (v, at, wide) => exp(-(((v - at) / wide) ** 2));
const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export const LONG = 3.2;            // m, head to the tip of the rattle
export const NB = 112;              // points along the body (2.9 cm apart)
export const SEG = LONG / (NB - 1);
export const HEAD = 0.19;           // m, the back of the skull to the snout
const NH = 16, NT = 10, NC = 10;     // points along the head, each tine of the tongue, each root of the crown
const CROWN = 12;                    // roots hanging from its brow
export const LIGHTS = 9;             // soldiers' lights caught in its body
const ROW = { body: 0, head: 1, jaw: 2, tongue: 3, crown: 5, husk: 5 + CROWN }, ROWS = ROW.husk + 1, W = NB * 3;
const KIND = { body: 0, skull: 1, eye: 2, mouth: 3, tooth: 4, root: 5, fig: 6, pod: 7, light: 8, tongue: 9 };

// ------------------------------------------------------------------ its build
// how thick it is (m, the radius) a share `u` of the way from the back of the head to the tail
export function girth(u) {
  const k = [[0, 0.037], [0.06, 0.04], [0.2, 0.05], [0.42, 0.054], [0.62, 0.049], [0.8, 0.036], [0.92, 0.021], [0.965, 0.012], [1, 0.006]];
  for (let i = 1; i < k.length; i++) if (u <= k[i][0]) { const [a, x] = k[i - 1], [b, y] = k[i], s = (u - a) / (b - a); return x + (y - x) * s * s * (3 - 2 * s); }
  return 0.006;
}
const RATTLE = 0.955;                // from here on it is pods, not roots
// the braid: six roots round it, three winding one way and three the other, so they cross in a lattice. 1 on a root's crest
const STRANDS = 6, TWIST = TAU / 0.62;   // a root goes once round it in 62 cm
function strandAngle(k, z) { return k * TAU / STRANDS + (k % 2 ? 1 : -1) * z * TWIST * (0.85 + 0.1 * (k % 3)); }
function braid(w, z) {
  let h = 0;
  for (let k = 0; k < STRANDS; k++) { const d = Math.atan2(sin(w - strandAngle(k, z)), cos(w - strandAngle(k, z))); h = max(h, exp(-((d / 0.55) ** 2))); }
  return h;
}
const BRAID_GLSL = /* glsl */`
float braid(float w, float z) {
  float h = 0.0;
  for (int k = 0; k < ${STRANDS}; k++) {
    float fk = float(k), a = fk * ${(TAU / STRANDS).toFixed(5)} + (mod(fk, 2.0) > 0.5 ? 1.0 : -1.0) * z * ${TWIST.toFixed(4)} * (0.85 + 0.1 * mod(fk, 3.0));
    float d = atan(sin(w - a), cos(w - a));
    h = max(h, exp(-(d * d) / 0.3025));
  }
  return h;
}`;
// how far a point round it is from its belly (0 on the belly line, 1 on its back)
const belly = (w) => clamp(abs(Math.atan2(sin(w + PI / 2), cos(w + PI / 2))) / 1.05);

// ------------------------------------------------------------------ shapes, laid along a straight curve
class Shape {
  constructor() { this.at = []; this.n = []; this.row = []; this.uv = []; this.fx = []; this.ix = []; this.seed = rng(23); }
  // f(u, v) -> [aside, up, ahead] off the curve's point s(u) (points, not metres); fx -> 4 numbers the shaders read; uv -> 2
  sheet(row, kind, nu, nv, s, f, fx, uv, id = this.seed()) {
    const from = this.at.length / 3, e = 1e-3;
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, p = f(u, v), u0 = f(max(0, u - e), v), u1 = f(min(1, u + e), v), v0 = f(u, max(0, v - e)), v1 = f(u, min(1, v + e));
      const da = s(min(1, u + e)) - s(max(0, u - e)), a = [u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2] + da * SEG_OF[row]], b = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
      if (b[0] === 0 && b[1] === 0 && b[2] === 0) b[0] = 1e-6;   // (a pole)
      const n = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]], l = hypot(...n) || 1;
      this.at.push(p[0], p[1], p[2]); this.n.push(n[0] / l, n[1] / l, n[2] / l);
      this.row.push(row, s(u), kind, id); this.uv.push(...uv(u, v)); this.fx.push(...fx(u, v));
      if (i < nu && j < nv) { const k = from + i * (nv + 1) + j; this.ix.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1); }
    }
  }
  // a tube round a curve from point s0 to s1: r(u, angle) -> [half width, half height]
  tube(row, kind, nu, nv, [s0, s1], r, fx, uv) {
    this.sheet(row, kind, nu, nv, (u) => mix(s0, s1, u), (u, v) => { const w = v * TAU, [a, b] = r(u, w); return [cos(w) * a, sin(w) * b, 0]; }, fx || (() => [0, 0, 0, 0]), uv || ((u, v) => [v, u]));
  }
  // a little ball at point s, `at` off it (aside, up, ahead), radii rx, ry, rz
  ball(row, kind, s, at, [rx, ry, rz], fx, nu = 7, nv = 10, id) {
    this.sheet(row, kind, nu, nv, () => s, (u, v) => { const a = u * PI, w = v * TAU; return [at[0] + rx * sin(a) * cos(w), at[1] + ry * sin(a) * sin(w), at[2] - rz * cos(a)]; }, fx || (() => [0, 0, 0, 0]), (u, v) => [v, u], id);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    f('position', this.at, 3); f('normal', this.n, 3); f('aRow', this.row, 4); f('aUv', this.uv, 2); f('aFx', this.fx, 4); g.setIndex(this.ix);
    return g;
  }
}
// metres between two points of each row (how a shape's normal sees a step along it)
const SEG_OF = Array.from({ length: ROWS }, (_, r) => r === ROW.head || r === ROW.jaw ? HEAD / (NH - 1) : r >= ROW.crown && r < ROW.husk ? 0.009 : r === ROW.tongue || r === ROW.tongue + 1 ? 0.007 : SEG);

// the head's outline, `u` from the back of the skull (0) to the snout (1): half its width, the top over the lip line, the jaw under it
const headW = (u) => 0.044 + 0.021 * bump(u, 0.2, 0.17) + 0.012 * smooth(0.05, 0.4, u) * (1 - smooth(0.45, 1.0, u)) - 0.03 * smooth(0.55, 1.02, u) ** 1.3;
const headTop = (u) => 0.032 + 0.006 * bump(u, 0.22, 0.2) - 0.014 * smooth(0.5, 1.0, u) + 0.0032 * bump(u, 0.45, 0.06);   // (the brow over the eye)
const jawLow = (u) => 0.022 - 0.011 * smooth(0.2, 1.0, u) + 0.004 * bump(u, 0.12, 0.1);

function bodyShape() {
  const S = new Shape(), R = rng(5);
  // the body: braided roots over it, plates under it; along it 4 rings a point, round it 30
  const nu = (NB - 1) * 3, last = (NB - 1) * RATTLE;
  S.tube(ROW.body, KIND.body, nu, 30, [0, last], (u, w) => {
    const z = u * last * SEG, g = girth(u * RATTLE), b = belly(w), h = braid(w, z);
    const relief = mix(1, 0.86 + 0.17 * h, b), flat = sin(w) < 0 ? mix(0.8, 1, b) : 1;   // its belly lies flat on the ground
    const plates = (1 - b) * 0.035 * max(0, sin(z / 0.026 * PI)) ** 6;                     // the edge of each belly plate
    return [g * relief * (1 + plates) * 1.02, g * relief * flat * (1 + plates)];
  }, (u, v) => { const w = v * TAU, z = u * last * SEG; return [braid(w, z), belly(w), u * RATTLE, 0]; }, (u, v) => [v, u * last * SEG]);
  // the rattle: dried pods one inside the next, each a little smaller, ridged
  for (let i = 0; i < 7; i++) {
    const s0 = last + i * (NB - 1 - last) / 7 - 0.3, s1 = s0 + (NB - 1 - last) / 7 + 0.45, r0 = girth(RATTLE) * (1.25 - i * 0.09);
    S.tube(ROW.body, KIND.pod, 8, 14, [s0, s1], (u, w) => { const k = sin(PI * clamp(u * 1.08)) ** 0.6 * (0.55 + 0.45 * (1 - u)), rib = 1 + 0.07 * cos(w * 6); return [r0 * k * rib, r0 * k * rib * 0.86]; }, (u) => [0, 0, i / 6, u], (u, v) => [v, u]);
  }
  // the soldiers' lights: beads sunk between the roots, here and there along it
  for (let i = 0; i < LIGHTS; i++) {
    const u = 0.12 + 0.74 * ((i * 0.618 + 0.13) % 1), s = u * (NB - 1), z = s * SEG, g = girth(u);
    let w = PI / 2 + (R() - 0.5) * 2.2, best = 9; for (let k = 0; k < 24; k++) { const q = PI / 2 + (k / 24 - 0.5) * 2.6, h = braid(q, z); if (h < best) { best = h; w = q; } }   // (in a gap)
    S.ball(ROW.body, KIND.light, s, [cos(w) * g * 0.9, sin(w) * g * 0.9, 0], [0.011, 0.011, 0.013], () => [i / LIGHTS, 0, 0, 0], 6, 8);
  }
  // the head: the skull and upper jaw over the lip line, a palate under it
  S.sheet(ROW.head, KIND.skull, 30, 22, (u) => u * (NH - 1), (u, v) => {
    const a = v * PI, x = cos(a), y = sin(a), sq = pow(abs(y), 0.62);   // (squarish: a flat crown, steep sides)
    const brow = 0.004 * bump(u, 0.46, 0.08) * bump(abs(x), 0.62, 0.22), cheek = 0.003 * bump(u, 0.18, 0.12) * bump(abs(x), 0.95, 0.2);
    return [x * (headW(u) + cheek), sq * headTop(u) + brow + 0.0015, 0];
  }, (u, v) => [0, 0, 0, 0], (u, v) => [cos(v * PI), u]);
  S.sheet(ROW.head, KIND.mouth, 24, 8, (u) => u * (NH - 1), (u, v) => { const x = (v * 2 - 1); return [x * headW(u) * 0.94, 0.0012 + 0.008 * (1 - x * x) * (1 - u), 0]; }, () => [0, 0, 0, 0], (u, v) => [v * 2 - 1, u]);
  // the lower jaw, hinged at the back of the mouth; its floor, and the throat between them
  S.sheet(ROW.jaw, KIND.skull, 26, 16, (u) => u * (NH - 1), (u, v) => { const a = PI + v * PI, x = cos(a); return [x * headW(u) * 0.93, -pow(abs(sin(a)), 0.7) * jawLow(u), 0]; }, () => [0, 1, 0, 0], (u, v) => [cos(PI + v * PI), u]);
  S.sheet(ROW.jaw, KIND.mouth, 22, 8, (u) => u * (NH - 1), (u, v) => { const x = (v * 2 - 1); return [-x * headW(u) * 0.9, -0.0008 - 0.006 * (1 - x * x) * (1 - u), 0]; }, () => [1, 0, 0, 0], (u, v) => [v * 2 - 1, u]);
  // eyes, in the brow's shade
  for (const s of [-1, 1]) {
    const u = 0.47, sx = headW(u) * 0.86, sy = headTop(u) * 0.62;
    S.sheet(ROW.head, KIND.eye, 8, 14, () => u * (NH - 1), (q, v) => { const a = q * PI, w = v * TAU; return [s * (sx + 0.0045 * cos(a)), sy + 0.0105 * sin(a) * sin(w), 0.0115 * sin(a) * cos(w)]; }, () => [s, 0, 0, 0], (q, v) => [v, q]);   // (its pole looks out to the side)
  }
  // fangs, long ones at the front and short ones down the sides, curving back
  const fang = (u, side, long, id) => S.sheet(ROW.head, KIND.tooth, 6, 6, () => u * (NH - 1), (t, v) => {
    const w = v * TAU, r = 0.0028 * (long / 0.016) * (1 - t) ** 0.8 + 0.0002;
    return [side * headW(u) * 0.78 + cos(w) * r, -long * t, -0.006 * t * t + sin(w) * r];
  }, (t) => [t, 0, 0, 0], (t, v) => [v, t], id);
  fang(0.9, -1, 0.017, 0.1); fang(0.9, 1, 0.017, 0.2);
  for (let i = 0; i < 4; i++) { fang(0.55 + i * 0.09, -1, 0.006, 0.3 + i * 0.1); fang(0.55 + i * 0.09, 1, 0.006, 0.35 + i * 0.1); }
  // the forked tongue
  for (let i = 0; i < 2; i++) S.tube(ROW.tongue + i, KIND.tongue, 14, 6, [0, NT - 1], (u) => { const r = 0.0021 * (1 - 0.7 * u) + 0.0003; return [r * 1.4, r * 0.8]; });
  // the crown: aerial roots hanging from its brow, figs strung on them
  for (let i = 0; i < CROWN; i++) {
    const row = ROW.crown + i, s = NC - 1, thin = 0.0032 - 0.0012 * ((i * 0.37) % 1);
    S.tube(row, KIND.root, 18, 6, [0, s], (u, w) => { const r = thin * (1 - 0.7 * u) * (1 + 0.15 * cos(w * 3 + u * 14)) + 0.0006; return [r, r]; }, (u) => [u, i / CROWN, 0, 0], (u, v) => [v, u * 0.12]);
    const figs = 1 + (i % 3 === 0 ? 1 : 0);
    for (let f = 0; f < figs; f++) S.ball(row, KIND.fig, s * (0.62 + 0.3 * f), [0.002, 0, 0], [0.0062, 0.0062, 0.0072], () => [(i * 0.31 + f * 0.5) % 1, 0, 0, 0], 6, 8);
  }
  return S.geometry();
}
// the husk it sheds: the body's own shape on a row of its own
function huskShape() {
  const S = new Shape(), last = (NB - 1) * RATTLE;
  S.tube(ROW.husk, KIND.body, (NB - 1) * 2, 22, [0, last], (u, w) => { const z = u * last * SEG, g = girth(u * RATTLE) * 1.05, h = braid(w, z), b = belly(w); return [g * mix(1, 0.9 + 0.14 * h, b), g * mix(1, 0.9 + 0.14 * h, b) * (sin(w) < 0 ? mix(0.8, 1, b) : 1)]; },
    (u, v) => { const w = v * TAU, z = u * last * SEG; return [braid(w, z), belly(w), u * RATTLE, 1]; }, (u, v) => [v, u * last * SEG]);
  return S.geometry();
}

// ------------------------------------------------------------------ how it is drawn
const VERTEX = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform highp sampler2D uSpine; uniform float uBreath, uSqueeze;
attribute vec4 aRow, aFx; attribute vec2 aUv;
centroid varying vec3 vN, vV, vL, vAt; centroid varying vec4 vFx; centroid varying vec2 vUv2; varying float vHaze, vSap;
flat varying vec2 vKind;
vec4 at(int i, int k) { return texelFetch(uSpine, ivec2(i * 3 + k, int(aRow.x)), 0); }
uniform vec3 uRoot; uniform vec3 uRootGlow, uSapGlow; uniform float uFloor;
void main() {
  float s = max(aRow.y, 0.0); int i = int(floor(max(s - 1e-4, 0.0))); float k = s - float(i), k2 = k * k, k3 = k2 * k;
  vec4 p0 = at(i, 0), p1 = at(i + 1, 0), a0 = at(i, 1), a1 = at(i + 1, 1), d0 = at(i, 2), d1 = at(i + 1, 2);
  float gap = distance(p0.xyz, p1.xyz);
  vec3 p = (2.0 * k3 - 3.0 * k2 + 1.0) * p0.xyz + (k3 - 2.0 * k2 + k) * gap * d0.xyz + (3.0 * k2 - 2.0 * k3) * p1.xyz + (k3 - k2) * gap * d1.xyz;
  vec3 dir = normalize(mix(d0.xyz, d1.xyz, k)), side = mix(a0.xyz, a1.xyz, k); side = normalize(side - dir * dot(side, dir));
  vec3 up = cross(dir, side), o = position;
  float fat = mix(p0.w, p1.w, k), kind = aRow.z;
  o.xy *= fat * (1.0 + uBreath * 0.03 * step(aRow.x, 0.5) * smoothstep(0.1, 0.4, aFx.z) * smoothstep(0.85, 0.6, aFx.z));
  vec3 here = p + side * o.x + up * o.y + dir * o.z;
  vec3 n = normalize(side * normal.x + up * normal.y + dir * normal.z);
  // the light in its Hollow: the sky through the hole far overhead, the Elderbell's taproot in the middle, the sap in the floor's roots
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * max(0.0, (dot(n, uMoonDir) + 0.25) / 1.25) * 0.8;
  vec3 r = uRoot - here; r.y = clamp(r.y, -0.2, 0.3); float r2 = dot(r, r);
  L += uRootGlow * 0.05 / (r2 + 0.02) * (0.35 + 0.65 * max(0.0, dot(normalize(r), n)));
  L += uSapGlow * 0.1 * exp(-max(0.0, here.y - uFloor) * 9.0) * max(0.0, 0.4 - n.y);
  vec3 j = uJ + vec3(0.0, 0.05, 0.0) - here; float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.5 / (d2 + 0.006) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
  vL = L * 0.62; vN = n; vV = cameraPosition - here; vUv2 = aUv; vFx = aFx; vKind = vec2(kind, aRow.w); vAt = here;
  vSap = mix(a0.w, a1.w, k);                            // the sap sent along it (fight: before an attack)
  vec4 mvPosition = viewMatrix * vec4(here, 1.0); gl_Position = projectionMatrix * mvPosition; vHaze = hazeAt(-mvPosition.z);
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise; uniform vec3 uHaze, uMoon, uMoonDir, uPulse, uBark, uBarkDark, uFlesh, uSap, uPlate, uEye, uFig, uPod, uSoul, uRaw, uHuskCol;
uniform float uT, uFlash, uShed, uSplit, uHeal, uSlit, uHeat, uRage, uSoulK;
centroid varying vec3 vN, vV, vL, vAt; centroid varying vec4 vFx; centroid varying vec2 vUv2; varying float vHaze, vSap;
flat varying vec2 vKind;
${BRAID_GLSL}
float grain(vec2 p) { return texture2D(uNoise, p).g; }
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n;
  float kind = vKind.x, id = vKind.y, rim = pow(1.0 - abs(dot(n, v)), 2.2), husk = vFx.w;
  // healed (beaten): the Elderbell's light climbs it from the tail
  float healed = uHeal > 0.0 ? smoothstep(uHeal - 0.05, uHeal + 0.02, 1.0 - vFx.z) : 0.0;
  vec3 sapC = mix(uSap, uPulse, healed), col, own = vec3(0.0);
  if (kind < 0.5) {                                      // the body: roots braided over dark flesh, plates under it
    float w = vUv2.x * 6.2832, z = vUv2.y, h = braid(w, z), b = vFx.y;
    if (husk > 0.5) {                                    // the husk: dry, pale, split open along its back
      float open = smoothstep(0.32, 0.18, abs(atan(sin(w - 1.5708), cos(w - 1.5708)))) * uSplit;
      if (open > 0.5 + 0.3 * grain(vec2(z * 0.9, 0.3))) discard;
      float tone = 0.55 + 0.45 * grain(vec2(w * 0.35, z * 2.1));
      col = uHuskCol * tone * mix(0.62, 1.0, h) * vL * 1.2;
      col += uHuskCol * uMoon * max(0.0, -dot(n, uMoonDir)) * 0.25;  // thin: the light comes through
      gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      return;
    }
    float strand = smoothstep(0.3, 0.6, h) * b, plates = 1.0 - b;
    float g1 = grain(vec2(w * 0.5 + z * 0.4, z * 1.6)), g2 = grain(vec2(w * 1.7, z * 7.0) + 0.37);
    // bark along each root: long fibres, darker where two cross
    float fibre = 0.5 + 0.5 * sin((w * 3.0 + z * 40.0) + g1 * 6.0);
    vec3 bark = mix(uBarkDark, uBark, 0.35 + 0.45 * g1 + 0.2 * fibre) * (0.75 + 0.35 * g2);
    vec3 raw = mix(uRaw * 0.35, uRaw * 0.75, g1);
    bark *= 0.8 + 0.35 * smoothstep(0.3, 0.9, h) - 0.3 * smoothstep(0.08, 0.0, abs(fract(z * 18.0 + g1 * 1.5) - 0.5));   // rounded roots, their bark split across here and there
    bark = mix(bark, raw, uShed * 0.85);
    // the flesh between them: dark and wet, the sap glowing through it
    vec3 flesh = uFlesh * (0.6 + 0.6 * g2);
    float plate = smoothstep(0.92, 0.6, abs(sin(z / 0.026 * 3.14159))) ;
    vec3 under = uPlate * (0.7 + 0.3 * g1) * mix(0.55, 1.0, plate);
    col = mix(flesh, bark, strand);
    col = mix(col, under, smoothstep(0.35, 0.05, b));
    float shine = pow(max(0.0, dot(n, normalize(v + uMoonDir))), mix(9.0, 40.0, 1.0 - strand)) * (strand > 0.5 ? 0.05 : 0.35 + 0.3 * uShed);
    col = col * vL + uMoon * shine * 0.4;
    float gapGlow = (1.0 - smoothstep(0.04, 0.3, h)) * b;
    float beat = 0.55 + 0.45 * sin(uT * 2.2 - z * 3.0);
    own += sapC * gapGlow * (0.012 + 0.016 * beat + 0.9 * vSap + 0.04 * uRage + 0.02 * uShed) * (1.0 - 0.6 * healed);
    own += uPulse * healed * (gapGlow * 1.4 + strand * 0.25 + rim * 0.3);
    own += sapC * rim * 0.015;
  } else if (kind < 1.5) {                               // the head: woody plates, a lit brow, heat pits along the lip
    vec2 q = vUv2 * vec2(5.0, 9.0);
    float cell = grain(q * 0.17), cr = smoothstep(0.05, 0.0, abs(fract(cell * 7.0) - 0.5) - 0.42);
    float g = grain(vUv2 * vec2(1.4, 3.0) + 0.21);
    col = mix(uBarkDark, uBark, 0.3 + 0.5 * g) * (1.0 - 0.45 * cr);
    if (vFx.y > 0.5) col = mix(col, uPlate * 0.6, 0.25);  // the jaw's underside, a little paler
    col = mix(col, uRaw * (0.6 + 0.5 * g), uShed * 0.7);
    col *= vL;
    float lip = smoothstep(0.25, 0.0, abs(abs(vUv2.x) - 0.92)) * step(0.5, vUv2.y) * step(vFx.y, 0.5);
    float pits = lip * smoothstep(0.35, 0.15, abs(fract(vUv2.y * 9.0) - 0.5));
    col *= 1.0 - pits * 0.75;
    own += sapC * pits * (0.15 + 1.6 * uHeat) + sapC * cr * 0.05 * (0.4 + uRage);
    col += uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), 14.0) * 0.12;
  } else if (kind < 2.5) {                               // an eye: amber, a slit that narrows, a wet glint
    vec2 e = vec2(vUv2.x, vUv2.y);
    float a = e.x * 6.2832, r = e.y;                     // (round its ball: r from its front)
    vec3 d = vec3(sin(r * 3.14159) * cos(a), sin(r * 3.14159) * sin(a), cos(r * 3.14159));
    float front = smoothstep(0.55, 0.0, r);
    float slit = smoothstep(uSlit * 0.16 + 0.02, uSlit * 0.16, abs(d.x)) * step(r, 0.45);
    vec3 iris = uEye * (0.65 + 0.5 * grain(vec2(a * 0.3, r)));
    col = mix(uBarkDark * 0.4, iris, smoothstep(0.62, 0.45, r));
    col = mix(col, vec3(0.01), slit);
    own += uEye * front * (0.25 + 0.5 * uRage) * (1.0 - slit) + vec3(1.0) * smoothstep(0.06, 0.0, distance(d.xy, vec2(-0.25, 0.3))) * 0.6;
    col *= 0.6 + 0.4 * vL;
  } else if (kind < 3.5) {                               // inside the mouth: wet, dark red
    float g = grain(vUv2 * vec2(0.6, 1.5) + 0.5);
    col = uFlesh * vec3(1.3, 0.6, 0.6) * (0.4 + 0.4 * g) * (0.3 + 0.5 * vUv2.y) * vL;
    col += pow(max(0.0, dot(n, normalize(v + uMoonDir))), 30.0) * vec3(0.5, 0.3, 0.3);
    own += sapC * 0.08 * (1.0 - vUv2.y);
  } else if (kind < 4.5) {                               // a fang: ivory to a dark tip
    col = mix(vec3(0.82, 0.78, 0.66), vec3(0.18, 0.12, 0.1), smoothstep(0.6, 1.0, vFx.x)) * (0.5 + 0.7 * vL);
  } else if (kind < 5.5) {                               // an aerial root: fine bark, its tip lit from inside
    float g = grain(vec2(vUv2.x * 0.5 + vFx.y * 3.0, vUv2.y * 4.0));
    col = mix(uBarkDark, uBark, 0.4 + 0.5 * g) * vL;
    own += sapC * smoothstep(0.7, 1.0, vFx.x) * (0.25 + 0.3 * sin(uT * 1.7 + vFx.y * 20.0)) + sapC * 0.6 * vSap;
  } else if (kind < 6.5) {                               // a fig: dark, dusty, a drop of sap at its eye
    float g = grain(vUv2 * 0.7 + id);
    col = uFig * (0.6 + 0.5 * g) * vL;
    own += sapC * smoothstep(0.25, 0.0, vUv2.y) * 0.9 + uFig * rim * 0.3;
  } else if (kind < 7.5) {                               // a rattle pod: dry, papery, ribbed
    float rib = 0.5 + 0.5 * cos(vUv2.x * 6.2832 * 6.0);
    col = uPod * (0.55 + 0.35 * rib + 0.2 * grain(vUv2 * vec2(2.0, 0.4) + vFx.z)) * (0.6 + 0.4 * smoothstep(0.0, 0.4, vFx.w)) * vL * 1.2;
    col += uPod * max(0.0, -dot(n, uMoonDir)) * uMoon * 0.25;
  } else if (kind < 8.5) {                               // a soldier's light: cold, slow, a jelly's glow under glass
    float wake = 0.55 + 0.45 * sin(uT * 0.9 + vFx.x * 17.0);
    float core = smoothstep(0.75, 0.0, vUv2.y);
    col = uSoul * 0.15 * vL;
    own += uSoul * (0.35 + 1.4 * core) * wake * uSoulK * (1.0 - 0.6 * healed) + uSoul * rim * 0.4;
  } else {                                               // the tongue: black-red, wet
    col = vec3(0.12, 0.02, 0.03) * vL + pow(max(0.0, dot(n, normalize(v + uMoonDir))), 24.0) * 0.4;
  }
  col += own + uFlash * vec3(1.0, 0.75, 0.6) * (0.4 + rim);
  gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ posing it
const _a = V(), _b = V(), _d = V(), _s = V(), _p = V(), _q = V(), _side = V(), _up = V(), _jaw = V(), _tip = V(), _hingeAt = V();
export class TanglecrownModel {
  // uniforms: the jungle's (jungle-shader.js); hollow: where it lives (jungle-hollow.js)
  constructor(uniforms, hollow) {
    this.hollow = hollow; this.t = 0;
    this.points = new Float32Array(NB * 3);                       // its body, head first: set by its owner every frame
    this.fat = new Float32Array(NB).fill(1);                      // how much thicker than built each point is (a squeeze)
    this.sap = new Float32Array(NB);                              // light sent along it
    this.head = { at: V(), F: V(0, 0, 1), R: V(1, 0, 0), U: V(0, 1, 0), jaw: 0, tongue: 0, flick: 0 };
    this.crown = Array.from({ length: CROWN }, () => Array.from({ length: NC }, () => ({ p: V(), o: V() })));
    this.data = new Float32Array(W * ROWS * 4);
    this.spines = new THREE.DataTexture(this.data, W, ROWS, THREE.RGBAFormat, THREE.FloatType);
    const c = (n, d) => ({ value: lit(n, d) });
    this.uniforms = { ...uniforms, uSpine: { value: this.spines }, uBreath: { value: 0 }, uSqueeze: { value: 0 }, uFlash: { value: 0 }, uShed: { value: 0 }, uSplit: { value: 0 }, uHeal: { value: 0 }, uSlit: { value: 0.5 }, uHeat: { value: 0 }, uRage: { value: 0 }, uSoulK: { value: 1 },
      uRoot: { value: hollow.center.clone().setY(hollow.y + 0.18) }, uFloor: { value: hollow.y }, uRootGlow: c('hollow-taproot', '#5fd9c6'), uSapGlow: c('hollow-sap', '#ff3a12'),
      uBark: c('tanglecrown-bark', '#6b5a44'), uBarkDark: c('tanglecrown-bark-dark', '#2b241c'), uFlesh: c('tanglecrown-flesh', '#2a0d0c'), uSap: c('tanglecrown-sap', '#ff3a12'), uPlate: c('tanglecrown-plate', '#8f8a6e'),
      uEye: c('tanglecrown-eye', '#ffb21f'), uFig: c('tanglecrown-fig', '#3d2a3a'), uPod: c('tanglecrown-pod', '#a48c66'), uSoul: c('tanglecrown-soul', '#9fe8ff'), uRaw: c('tanglecrown-raw', '#8a1c12'), uHuskCol: c('tanglecrown-husk', '#b7a684') };
    this.holder = new THREE.Group(); this.holder.name = 'tanglecrown';
    const mesh = (geo, name) => {
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, side: THREE.DoubleSide }));
      m.name = name; m.userData.noCollide = m.userData.noCameraFade = true; m.frustumCulled = false;   // its points are the world's (it is never far off in its Hollow)
      m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.matrixWorld.identity();
      this.holder.add(m); return m;
    };
    this.body = mesh(bodyShape(), 'tanglecrown body');
    this.husk = mesh(huskShape(), 'tanglecrown husk'); this.husk.visible = false;
    this.eyes = [V(), V()]; this.mouth = V();
  }
  // the head's tip, and where it opens
  snout(to) { return to.copy(this.head.at).addScaledVector(this.head.F, HEAD * 0.98); }

  // point i of row `row`: place, side, way, how fat, how lit
  put(row, i, p, side, dir, fat = 1, light = 0) {
    const d = this.data, k = (row * W + i * 3) * 4;
    d[k] = p.x; d[k + 1] = p.y; d[k + 2] = p.z; d[k + 3] = fat;
    d[k + 4] = side.x; d[k + 5] = side.y; d[k + 6] = side.z; d[k + 7] = light;
    d[k + 8] = dir.x; d[k + 9] = dir.y; d[k + 10] = dir.z; d[k + 11] = 0;
  }
  // a curve of n points (at(i, to)), its side carried along it from side0 without twisting, kept level where it can be
  lay(row, n, at, side0, fat, light, level = 0) {
    _side.copy(side0);
    for (let i = 0; i < n; i++) {
      at(min(n - 1, i + 1), _d); at(max(0, i - 1), _s); _d.sub(_s); if (_d.lengthSq() < 1e-12) _d.set(0, 0, 1); _d.normalize();
      _side.addScaledVector(_d, -_side.dot(_d)).normalize();
      if (level) {                                                  // (a snake's belly stays down unless it rears)
        _q.crossVectors(UP, _d); const flat = _q.length();
        if (flat > 0.2) { _side.lerp(_q.divideScalar(flat), level * smooth(0.2, 0.7, flat)); _side.addScaledVector(_d, -_side.dot(_d)).normalize(); }
      }
      at(i, _p); this.put(row, i, _p, _side, _d, fat ? fat(i) : 1, light ? light(i) : 0);
    }
  }

  // Draw what its owner set (points, fat, sap, head), dt later
  update(dt) {
    this.t += dt;
    const U = this.uniforms, P = this.points, H = this.head, t = this.t;
    U.uBreath.value = sin(t * 1.3);
    // the body, from the back of its head
    this.lay(ROW.body, NB, (i, to) => to.fromArray(P, i * 3), H.R, (i) => this.fat[i], (i) => this.sap[i], 1);
    // the head: straight along F from the back of the skull; the jaw swung down from its hinge
    for (let i = 0; i < NH; i++) { const f = i / (NH - 1) * HEAD; this.put(ROW.head, i, _p.copy(H.at).addScaledVector(H.F, f), H.R, H.F); }
    const gape = clamp(H.jaw) * 1.25, hinge = 0.13 * HEAD;
    _jaw.copy(H.F).multiplyScalar(cos(gape)).addScaledVector(H.U, -sin(gape));
    _hingeAt.copy(H.at).addScaledVector(H.F, hinge).addScaledVector(H.U, -0.002);
    for (let i = 0; i < NH; i++) { const f = i / (NH - 1) * HEAD - hinge; _p.copy(_hingeAt).addScaledVector(f < 0 ? H.F : _jaw, f); this.put(ROW.jaw, i, _p, H.R, f < 0 ? H.F : _jaw); }
    this.snout(this.mouth);
    for (const [k, s] of [[0, -1], [1, 1]]) this.eyes[k].copy(H.at).addScaledVector(H.F, HEAD * 0.47).addScaledVector(H.R, s * 0.05).addScaledVector(H.U, 0.02);
    this.tongue(t, H); this.crownRoots(dt, H);
    this.spines.needsUpdate = true;
  }
  // flicked out and back, its two tines spreading and quivering at the end
  tongue(t, H) {
    const out = clamp(H.tongue) * 0.075, from = _a.copy(H.at).addScaledVector(H.F, HEAD * 0.86).addScaledVector(H.U, -0.004 - 0.02 * clamp(H.jaw));
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1;
      this.lay(ROW.tongue + s, NT, (i, to) => {
        const u = i / (NT - 1), split = smooth(0.62, 1, u), q = sin(t * 38 + side) * 0.006 * split * H.flick;
        return to.copy(from).addScaledVector(H.F, out * u).addScaledVector(H.R, side * (0.0012 + split * 0.009 * (0.6 + H.flick)) + q).addScaledVector(H.U, -0.006 * u * u + 0.004 * sin(t * 26) * u * H.flick);
      }, H.R, () => (out > 0.002 ? 1 : 0.001));
    }
  }
  // each aerial root hangs from its brow and swings after the head, a beat late
  crownRoots(dt, H) {
    const g = 9.8 * dt * dt, len = 0.009, fresh = !this.crowned; this.crowned = true;
    for (let i = 0; i < CROWN; i++) {
      const a = (i / (CROWN - 1) - 0.5) * 3.4, ch = this.crown[i];
      _b.copy(H.at).addScaledVector(H.F, HEAD * (0.32 + 0.16 * abs(sin(a * 1.3)))).addScaledVector(H.R, sin(a) * 0.05).addScaledVector(H.U, 0.012 + 0.025 * cos(a));
      for (let k = 0; k < NC; k++) {
        const c = ch[k];
        if (k === 0) { c.p.copy(_b); c.o.copy(_b); continue; }
        if (fresh) { c.p.copy(ch[k - 1].p).addScaledVector(H.F, -len * 0.5).y -= len * 0.85; c.o.copy(c.p); continue; }
        _d.subVectors(c.p, c.o).multiplyScalar(0.92); c.o.copy(c.p); c.p.add(_d); c.p.y -= g;
        if (c.p.y < this.hollow.y + 0.004) c.p.y = this.hollow.y + 0.004;
      }
      for (let n = 0; n < 3; n++) for (let k = 1; k < NC; k++) { const A = ch[k - 1].p, B = ch[k].p; _d.subVectors(B, A); const l = _d.length() || 1e-6, f = (l - len) / l; if (k > 1) { A.addScaledVector(_d, f * 0.5); B.addScaledVector(_d, -f * 0.5); } else B.addScaledVector(_d, -f); }
      this.lay(ROW.crown + i, NC, (k, to) => to.copy(ch[k].p), H.R, null, (k) => this.sap[0] * 0.5);
    }
  }
  // the husk keeps the body's shape as it is now
  shed() {
    this.data.copyWithin(ROW.husk * W * 4, 0, W * 4);
    this.husk.visible = true;
  }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } this.spines.dispose(); }
}
export { ROW, KIND, CROWN, NC, LOOK };
