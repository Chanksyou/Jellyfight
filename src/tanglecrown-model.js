// The Tanglecrown's body: a crowned serpent 4 m long, grown out of strangler fig. What it does is tanglecrown.js.
//
// It is built once, laid along straight curves, and bent in the vertex shader: every curve of it (the body, the head,
// the jaw, the tongue, the twelve-odd tines of its crown) is one row of a small texture (`spines`), rewritten each frame
// with where its points are, so a thousand scales follow the body without a bone.
//
//   scales    real ones, laid like slates over a dark wet skin, tips toward the tail: dark plum saddles edged in old gold down
//             a bronze back. They stand up (`lift`, point by point; and where it was just hit) and its sap shows between them.
//   belly     broad pale plates.
//   head      sculpted as one soft solid (`skull`, `mandible`: distances, walked out along rays into a sheet), plated in
//             front and scaled behind, with a heavy brow, horns, a hinged jaw and fangs that swing forward as it gapes.
//   crown     thirteen roots round the back of its skull with leaf-skin between them. Folded along its neck when it is calm; it
//             flares (`flare`) before it strikes, an eye of light on each leaf. That is its tell.
//   tail      a rattle of paper lanterns, fig pods with an ember in each.
//   lights    seven of the Elderbell's soldiers, small jellies still lit, in its flanks (tanglecrown-lights.js says where each is: they come loose).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { SHARED, lit } from './jungle-shader.js';
import { rng } from './jungle-land.js';

const TAU = Math.PI * 2, { sin, cos, exp, hypot, PI, max, min, abs, pow, sqrt, atan2, round, sign } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const bump = (x, at, w) => exp(-(((x - at) / w) ** 2));
const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

export const LONG = 4.2;            // m, from the back of its skull to the tip of the rattle
export const NB = 128;              // points along the body (3.3 cm apart)
export const SEG = LONG / (NB - 1);
export const HEAD = 0.30;           // m, the back of the skull to the snout
const NH = 8, NT = 10, NC = 12;     // points along the head, each tine of the tongue, each tine of the crown
export const CROWN = 13;
export const LIGHTS = 7;            // soldiers' lights caught in its flanks
const ROW = { body: 0, head: 1, jaw: 2, tongue: 3, crown: 5, husk: 5 + CROWN, light: 6 + CROWN }, ROWS = ROW.light + 1, W = NB * 3;
const KIND = { skin: 0, scale: 1, pod: 2, soul: 3, head: 4, eye: 5, flesh: 6, tooth: 7, horn: 8, leaf: 9, fig: 10, tongue: 11, cheek: 12 };

// ------------------------------------------------------------------ its build
// how thick it is (m, the radius) a share `u` of the way from the back of the head to the tail
const GIRTH = [[0, 0.052], [0.035, 0.050], [0.12, 0.060], [0.28, 0.084], [0.48, 0.094], [0.66, 0.082], [0.82, 0.054], [0.92, 0.028], [0.96, 0.018], [1, 0.008]];
export function girth(u) {
  for (let i = 1; i < GIRTH.length; i++) if (u <= GIRTH[i][0]) { const [a, x] = GIRTH[i - 1], [b, y] = GIRTH[i], s = (u - a) / (b - a); return x + (y - x) * s * s * (3 - 2 * s); }
  return 0.008;
}
const RATTLE = 0.945, BACK = 2.35;   // from here on it is pods; how far round from the spine its scales reach (rad), the rest is belly
const off = (w) => abs(atan2(sin(w - PI / 2), cos(w - PI / 2)));   // rad from the middle of its back
// half its width and its height at a point round it: a low ridge along the spine, a belly that lies flat
function section(z, w) {
  const r = girth(z / LONG), t = off(w);
  return [r * 1.05, r * (sin(w) < 0 ? 0.84 : 1.0 + 0.07 * exp(-((t / 0.45) ** 2)))];
}
// its pattern: 0 the ground colour, 1 a dark saddle (and the spots between them low on its sides), 2 the pale edge round them, 3 a saddle's ember heart
const PERIOD = 0.40;
function pattern(t, z, jag) {
  const c = ((z / PERIOD + 0.2) % 1 + 1) % 1, d = t / 1.25 + abs(c - 0.5) * 1.9 + jag * 0.07;
  if (d < 0.17) return 3;
  if (d < 0.66) return 1;
  if (d < 0.86) return 2;
  const e = ((z / PERIOD + 0.7) % 1 + 1) % 1, s = hypot((t - 1.72) / 0.55, (e - 0.5) / 0.21) + jag * 0.1;
  return s < 0.62 ? 1 : s < 1.02 ? 2 : 0;
}

// ------------------------------------------------------------------ shapes, laid along a straight curve
const STEP_OF = Array.from({ length: ROWS }, (_, r) => r === ROW.head || r === ROW.jaw ? HEAD / (NH - 1) : r >= ROW.crown && r < ROW.husk ? 0.3 / (NC - 1) : r === ROW.tongue || r === ROW.tongue + 1 ? 0.012 : r === ROW.light ? 1 : SEG);   // m between two points of a row
class Shape {
  constructor() { this.at = []; this.n = []; this.row = []; this.uv = []; this.fx = []; this.to = []; this.ix = []; this.seed = rng(23); }
  // f(u, v) -> [aside, up, along] (m) off the start of row `row`. fx(u, v) -> 4 numbers the shaders read; uv -> 2; to(u, v) -> [another row, how far toward it]
  sheet(row, kind, nu, nv, f, fx = NONE, uv = SAME, id = this.seed(), to = HERE) {
    const from = this.at.length / 3, e = 1e-3, step = STEP_OF[row];
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) {
      const u = i / nu, v = j / nv, p = f(u, v), u0 = f(max(0, u - e), v), u1 = f(min(1, u + e), v), v0 = f(u, max(0, v - e)), v1 = f(u, min(1, v + e));
      const a = [u1[0] - u0[0], u1[1] - u0[1], u1[2] - u0[2]], b = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]];
      const n = [b[1] * a[2] - b[2] * a[1], b[2] * a[0] - b[0] * a[2], b[0] * a[1] - b[1] * a[0]], l = hypot(...n) || 1;
      this.at.push(p[0], p[1], 0); this.n.push(n[0] / l, n[1] / l, n[2] / l);
      this.row.push(row, p[2] / step, kind, id); this.uv.push(...uv(u, v)); this.fx.push(...fx(u, v, p, n.map((q) => q / l))); this.to.push(...to(u, v));
      if (i < nu && j < nv) { const k = from + i * (nv + 1) + j; this.ix.push(k, k + 1, k + nv + 1, k + 1, k + nv + 2, k + nv + 1); }
    }
  }
  // a tube along the row from z0 to z1 (m): r(z, angle) -> [half width, half height]
  tube(row, kind, nu, nv, z0, z1, r, fx, uv, id, to) { this.sheet(row, kind, nu, nv, (u, v) => { const w = v * TAU, z = mix(z0, z1, u), [a, b] = r(z, w, u); return [cos(w) * a, sin(w) * b, z]; }, fx, uv, id, to); }
  ball(row, kind, [x, y, z], [rx, ry, rz], fx, nu = 8, nv = 10, id) { this.sheet(row, kind, nu, nv, (u, v) => { const a = u * PI, w = v * TAU; return [x + rx * sin(a) * cos(w), y + ry * sin(a) * sin(w), z - rz * cos(a)]; }, fx, (u, v) => [v, u], id); }
  // a horn, a tooth or a tine: from `at` along `dir`, `long` m, bending toward `bend`, `r` thick at its foot
  spike(row, kind, at, dir, long, r, bend = [0, 0, 0], fx = (u) => [u, 0, 0, 0], nu = 8, nv = 7, blunt = 0.9) {
    const D = V().fromArray(dir).normalize(), B = V().fromArray(bend), A = V().set(abs(D.y) > 0.9 ? 1 : 0, abs(D.y) > 0.9 ? 0 : 1, 0).cross(D).normalize(), C = V().crossVectors(D, A);
    this.sheet(row, kind, nu, nv, (u, v) => {
      const w = v * TAU, t = r * pow(1 - u, blunt) + 0.0003, q = u * long, b = u * u * long, ring = 1 + 0.06 * sin(u * 34);
      return [0, 1, 2].map((k) => at[k] + D.getComponent(k) * q + B.getComponent(k) * b + (A.getComponent(k) * cos(w) + C.getComponent(k) * sin(w)) * t * ring);
    }, fx, (u, v) => [v, u]);
  }
  // a scale lying on the skin(z, w) -> [half width, half height] at (z, w), `long` toward `way` along the row, half `wide` across, its tip `out` off the skin
  scale(row, skin, { z, w, long, wide, out, way = 1, fx, nu = 3, id }) {
    const [ra, rb] = skin(z, w), r = (ra + rb) / 2;
    this.sheet(row, KIND.scale, nu, 2, (u, v) => {
      const c = v * 2 - 1, edge = u < 0.34 ? mix(0.55, 1, u / 0.34) : u < 0.7 ? mix(1, 0.8, (u - 0.34) / 0.36) : mix(0.8, 0.1, (u - 0.7) / 0.3), W = w + c * edge * wide / r, Z = z + way * long * u, [a, b] = skin(Z, W), o = (0.0006 + out * pow(u, 1.2)) * (1 - 0.55 * c * c);
      return [cos(W) * (a + o), sin(W) * (b + o), Z];
    }, (u) => fx(u), (u, v) => [v * 2 - 1, u], id);
  }
  geometry() {
    const g = new THREE.BufferGeometry(), f = (name, a, n) => g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    f('position', this.at, 3); f('normal', this.n, 3); f('aRow', this.row, 4); f('aUv', this.uv, 2); f('aFx', this.fx, 4); f('aTo', this.to, 2); g.setIndex(this.ix);
    return g;
  }
}
const NONE = () => [0, 0, 0, 0], SAME = (u, v) => [v, u], HERE = () => [0, 0];

// ------------------------------------------------------------------ its head, in head lengths: x aside, y up from the lip line, z from the back of the skull to the snout (1)
const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; }, smax = (a, b, k) => -smin(-a, -b, k);
const egg = (x, y, z, cx, cy, cz, rx, ry, rz) => { const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = hypot(a, b, c), k1 = hypot(a / rx, b / ry, c / rz); return k0 < 1e-6 ? -min(rx, ry, rz) : k0 * (k0 - 1) / k1; };
const rod = (x, y, z, ax, ay, az, bx, by, bz, ra, rb) => { const dx = bx - ax, dy = by - ay, dz = bz - az, h = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz)); return hypot(x - ax - dx * h, y - ay - dy * h, z - az - dz * h) - mix(ra, rb, h); };
const EYE = [0.196, 0.118, 0.560], EYE_R = 0.062;
function skull(x, y, z) {
  x = abs(x);
  let d = egg(x, y, z, 0, 0.055, 0.26, 0.225, 0.165, 0.36);                          // the brain case
  d = smin(d, egg(x, y, z, 0.215, 0.045, 0.15, 0.140, 0.115, 0.215), 0.07);          // the jaw's muscles: the wide back of a viper's head
  d = smin(d, rod(x, y, z, 0.075, 0.060, 0.50, 0.056, 0.048, 0.90, 0.120, 0.082), 0.08);   // the muzzle
  d = smin(d, egg(x, y, z, 0, 0.075, 0.90, 0.090, 0.075, 0.105), 0.04);               // a blunt, upturned snout
  d = smin(d, rod(x, y, z, 0.215, 0.205, 0.34, 0.128, 0.158, 0.71, 0.040, 0.026), 0.045);  // the brow, falling toward the snout: it always glares
  d = smax(d, -egg(x, y, z, 0.225, 0.112, 0.570, 0.075, 0.066, 0.095), 0.03);         // the eye's socket under it
  d = smax(d, -egg(x, y, z, 0.160, 0.062, 0.775, 0.034, 0.030, 0.040), 0.018);        // the heat pit
  d = smax(d, -egg(x, y, z, 0.075, 0.098, 0.985, 0.022, 0.018, 0.030), 0.012);        // the nostril
  d -= 0.012 * exp(-(((y - 0.018) / 0.016) ** 2));                                    // the lip
  return smax(d, -y - 0.004, 0.012);
}
function mandible(x, y, z) {
  x = abs(x);
  let d = rod(x, y, z, 0.225, -0.055, 0.06, 0.080, -0.042, 0.88, 0.085, 0.046);
  d = smin(d, egg(x, y, z, 0, -0.052, 0.88, 0.100, 0.044, 0.085), 0.05);
  d = smin(d, egg(x, y, z, 0, -0.075, 0.45, 0.170, 0.045, 0.50), 0.05);
  d = smin(d, egg(x, y, z, 0, -0.080, 0.02, 0.200, 0.095, 0.20), 0.08);
  d -= 0.010 * exp(-(((y + 0.016) / 0.015) ** 2));
  d = smax(d, -egg(x, y, z, 0, 0.0, 0.50, 0.125, 0.058, 0.40), 0.02);                 // the mouth's floor
  return smax(d, y - 0.002, 0.010);
}
// a closed shape round a line along the head (at height `mid`) as a sheet: each point walked out from the line until it leaves the shape
function cast(solid, mid, back, front, u, v) {
  const w = v * TAU, side = clamp(u / 0.74), tilt = clamp((u - 0.74) / 0.26) * PI / 2, dx = cos(w) * cos(tilt), dy = sin(w) * cos(tilt), dz = sin(tilt), z = mix(back, front, side);
  let t = 0.004;
  for (let i = 0; i < 48; i++) { const d = solid(dx * t, mid + dy * t, z + dz * t); if (d > -2e-4) break; t += max(3e-4, -d * 0.85); }
  return [dx * t * HEAD, (mid + dy * t) * HEAD, (z + dz * t) * HEAD];
}

function headShape() {
  const S = new Shape(), R = rng(9), H = HEAD, at = (x, y, z) => [x * H, y * H, z * H];
  // what the skin is there: outside (0) or the inside of the mouth (1), told by which way it faces; and where on the head it is
  const paint = (low) => (u, v, p, n) => [p[0] / H, p[1] / H, p[2] / H, low ? smooth(0.35, 0.75, n[1] * sign(-1)) : 0];
  const facing = (solid, p) => { const e = 2e-3, x = p[0] / H, y = p[1] / H, z = p[2] / H; return (solid(x, y + e, z) - solid(x, y - e, z)) / (2 * e); };
  const top = (u, v) => cast(skull, 0.055, -0.10, 0.80, u, v), low = (u, v) => cast(mandible, -0.072, -0.06, 0.78, u, v);
  S.sheet(ROW.head, KIND.head, 64, 64, top, (u, v, p) => [p[0] / H, p[1] / H, p[2] / H, p[1] < 0.02 * H ? smooth(-0.5, -0.85, facing(skull, p)) : 0], (u, v) => [0, 0]);
  S.sheet(ROW.jaw, KIND.head, 48, 40, low, (u, v, p) => [p[0] / H, p[1] / H, p[2] / H, smooth(0.45, 0.8, facing(mandible, p))], (u, v) => [1, 0]);
  // small scales over the back of the skull and the cheeks, swept back
  const around = 23, hide = (Z, W) => { const q = cast(skull, 0.055, 0, 1, clamp(Z / H) * 0.74, W / TAU), x = q[0], y = q[1] - 0.055 * H; return [hypot(x, y), hypot(x, y), 0.055 * H]; };
  for (let i = 0; i < 13; i++) {
    const z = (0.485 - 0.038 * i) * H;
    for (let j = 0; j <= around; j++) {
      const w = PI / 2 + ((j + (i % 2 ? 0.5 : 0)) / around - 0.5) * 2 * 2.02; if (abs(w - PI / 2) > 2.02) continue;
      const t = off(w), front = z / H; if (front > 0.42 - 0.35 * smooth(0.9, 0.5, t) + (t > 1.55 ? 0.05 : 0)) continue;   // (its face is plated)
      const mask = abs(t - 1.35 - (0.40 - front) * 0.35) < 0.13 ? 2 : t < 0.85 ? 1 : 0, id = R();
      const long = 0.066 * H, wide = 0.036 * H, r = hide(z, w)[0];
      S.sheet(ROW.head, KIND.scale, 3, 2, (u, v) => {
        const c = v * 2 - 1, edge = u < 0.34 ? mix(0.55, 1, u / 0.34) : u < 0.7 ? mix(1, 0.8, (u - 0.34) / 0.36) : mix(0.8, 0.1, (u - 0.7) / 0.3), A = w + c * edge * wide / r, Z = z - long * u, q = hide(max(0, Z), A), o = q[0] + (0.0006 + 0.0042 * pow(u, 1.2)) * (1 - 0.55 * c * c);
        return [cos(A) * o, sin(A) * o + q[2], Z];
      }, (u) => [mask, 1, 0, 0.010 * u], (u, v) => [v * 2 - 1, u], id);
    }
  }
  for (const s of [-1, 1]) {
    // an eye, looking out and forward, its pole the pupil
    const ax = V().set(s * 0.80, 0.10, 0.52).normalize(), up = V().set(0, 1, 0).addScaledVector(ax, -ax.y).normalize(), aside = V().crossVectors(up, ax);
    S.sheet(ROW.head, KIND.eye, 14, 20, (u, v) => { const a = u * PI * 0.62, w = v * TAU, c = cos(a) * EYE_R, x = sin(a) * cos(w) * EYE_R, y = sin(a) * sin(w) * EYE_R; return [0, 1, 2].map((k) => (EYE[k] * (k ? 1 : s) + ax.getComponent(k) * c + aside.getComponent(k) * x + up.getComponent(k) * y) * H); }, NONE, (u, v) => [sin(u * PI * 0.62) * cos(v * TAU), sin(u * PI * 0.62) * sin(v * TAU)]);
    // horns: down the brow like lashes, at the corner of the jaw, and on the snout
    for (let i = 0; i < 4; i++) S.spike(ROW.head, KIND.horn, at(s * mix(0.215, 0.150, i / 3), mix(0.225, 0.172, i / 3), mix(0.34, 0.64, i / 3)), [s * 0.55, 0.75, -0.55 + 0.1 * i], (0.20 - 0.034 * i) * H, 0.024 * H, [s * 0.10, 0.25, -0.55]);
    for (let i = 0; i < 4; i++) S.spike(ROW.head, KIND.horn, at(s * (0.325 - 0.014 * i), 0.10 - 0.045 * i, 0.10 + 0.035 * i), [s * 0.8, 0.22 - 0.16 * i, -0.75], (0.20 - 0.028 * i) * H, 0.026 * H, [-s * 0.15, 0.1, -0.35]);
    S.spike(ROW.head, KIND.horn, at(s * 0.050, 0.130, 0.905), [s * 0.35, 1, 0.12], 0.085 * H, 0.020 * H, [0, 0.1, -0.5]);
    for (let i = 0; i < 3; i++) S.spike(ROW.jaw, KIND.horn, at(s * (0.215 - 0.045 * i), -0.115 + 0.006 * i, 0.16 + 0.17 * i), [s * 0.35, -0.8, -0.6], (0.085 - 0.014 * i) * H, 0.016 * H, [0, 0, -0.3]);
    // fangs: long, hollow, hinged at the front of the palate (fx.y 1: they swing forward as it gapes); and the small teeth behind them
    const fang = (row, x, y, z, long, r, way, hinge, id) => S.spike(row, KIND.tooth, at(s * x, y, z), [s * 0.04, way, hinge ? 0.10 : 0], long * H, r * H, [0, 0, hinge ? -0.42 : -0.25], (u) => [u, hinge, y * H, z * H], 9, 8, 0.75);
    fang(ROW.head, 0.088, 0.012, 0.875, 0.215, 0.021, -1, 1); S.ball(ROW.head, KIND.flesh, at(s * 0.088, 0.004, 0.868), [0.036 * H, 0.030 * H, 0.050 * H], () => [0.4, 0, 0, 0], 7, 9);
    for (let i = 0; i < 6; i++) fang(ROW.head, 0.128 + 0.022 * i - 0.002 * i * i, 0.004, 0.76 - 0.085 * i, 0.052 - 0.004 * i, 0.010, -1, 0);
    fang(ROW.jaw, 0.062, -0.004, 0.895, 0.095, 0.013, 1, 0);
    for (let i = 0; i < 6; i++) fang(ROW.jaw, 0.092 + 0.021 * i, -0.004, 0.80 - 0.095 * i, 0.046 - 0.003 * i, 0.009, 1, 0);
    // the cheek: skin stretched between the jaws at the corner of the mouth
    S.sheet(ROW.head, KIND.cheek, 10, 8, (u, v) => { const z = mix(0.13, 0.50, u), x = 0.318 - 0.30 * max(0, z - 0.12) - 0.06 * sin(PI * v) * (1 - 0.5 * u); return at(s * x, mix(0.006, -0.012, v), z); }, (u, v) => [u, v, 0, 0], (u, v) => [u, v], 0.5, (u, v) => [ROW.jaw, v]);
  }
  S.spike(ROW.head, KIND.horn, at(0, 0.142, 0.875), [0, 1, 0.05], 0.13 * H, 0.026 * H, [0, 0.1, -0.55]);
  // the forked tongue
  for (let i = 0; i < 2; i++) S.tube(ROW.tongue + i, KIND.tongue, 16, 6, 0, 0.012 * (NT - 1), (z, w, u) => { const r = 0.0042 * (1 - 0.75 * u) + 0.0004; return [r * 1.3, r * 0.8]; });
  return S.geometry();
}

// N: how many scales go round it (its husk, only ever seen lying there, has fewer, and no lights)
function bodyShape(N = 15, lights = true) {
  const S = new Shape(), R = rng(5), last = LONG * RATTLE;
  // the skin under its scales, and the belly's plates: each a step up from the one behind it
  const plate = 0.034;
  S.tube(ROW.body, KIND.skin, 330, 26, 0, last, (z, w) => { const [a, b] = section(z, w), t = off(w), under = smooth(BACK - 0.15, BACK + 0.1, t), k = 0.955 + under * (0.03 + 0.05 * ((z / plate) % 1)); return [a * k, b * k]; }, (u, v) => [off(v * TAU) / PI, 0, u, 0], (u, v) => [v, u * last]);
  // its scales, row on row
  let row = 0;
  for (let z = -0.012; z < last - 0.02; row++) {
    const r = girth(clamp(z / LONG)), wide = 2 * BACK * r / N, dz = wide * 0.82;
    for (let j = 0; j <= N - 1; j++) {
      const w = PI / 2 + (j - (N - 1) / 2 + (row % 2 ? 0.5 : 0)) * 2 * BACK / N, t = off(w), id = R(), tone = pattern(t, max(0, z), id * 2 - 1), ridge = exp(-((t / 0.2) ** 2));
      S.scale(ROW.body, section, { z: max(0.0005, z), w, long: dz * 2.05, wide: wide * 0.64, out: 0.05 * r * (1 + 0.5 * ridge) + 0.0012, id, fx: (u) => [tone, 1 - t / PI, z / LONG, 0.24 * r * pow(u, 1.15)] });
    }
    z += dz;
  }
  // a crest down its back: flat thorns, edge on, leaning back; taller at the nape, every third one tall
  for (let z = 0.05, i = 0; z < last - 0.15; i++) {
    const u = z / LONG, r = girth(u), tall = r * mix(1.0, 0.45, smooth(0, 0.35, u)) * (i % 3 ? 0.55 : 1) * mix(1, 0.6, smooth(0.6, 0.95, u)), base = section(z, PI / 2)[1], id = R();
    S.sheet(ROW.body, KIND.scale, 5, 8, (k, v) => { const w = v * TAU, thin = pow(1 - k, 0.8); return [cos(w) * r * 0.075 * thin, base * 0.95 + tall * k * (1 - 0.25 * k), z + tall * (0.30 * k + 0.75 * k * k) + sin(w) * r * 0.30 * thin]; }, (k) => [i % 3 ? 1 : 2, 0.9, u, 0.30 * r * k], (k, v) => [cos(v * TAU) * 0.4, 0.45 + 0.55 * k], id);
    z += r * 0.46;
  }
  // the rattle: paper lanterns, one inside the next, ribbed, a slit of ember between the ribs
  const end = LONG - last;
  for (let i = 0; i < 8; i++) {
    const z0 = last - 0.02 + end * i / 8, long = end / 8 * 1.75, r0 = mix(0.032, 0.013, i / 7);
    S.tube(ROW.body, KIND.pod, 10, 18, z0, z0 + long, (z, w, u) => { const k = r0 * pow(sin(PI * clamp(0.04 + 0.93 * u)), 0.55) * (1 - 0.35 * u) * (1 + 0.10 * cos(w * 6)); return [k, k * 0.9]; }, (u) => [u, i / 7, 0.96, 0]);
  }
  // the soldiers' lights, each between two points of a row of their own (`light`): arms at the first, the top of its bell at the second, its face up (y)
  if (lights) for (let i = 0; i < LIGHTS; i++) {
    const z = i * 2, row = ROW.light, bell = (u) => (0.004 + 0.31 * pow(max(0, 1 - u * u), 0.42)) * (1 + 0.10 * exp(-u * 14));
    S.tube(row, KIND.soul, 12, 20, z + 0.44, z + 0.97, (_, w, u) => { const r = bell(u) * (1 + 0.05 * cos(w * 8) * exp(-u * 9)); return [r, r]; }, (u) => [0, u, 0, 0], (u, v) => [v, u], i);
    S.tube(row, KIND.soul, 3, 20, z + 0.50, z + 0.44, (_, w, u) => { const r = mix(0.05, bell(0) * (1 + 0.05 * cos(w * 8)), u); return [r, r]; }, (u) => [2, u, 0, 0], (u, v) => [v, u], i);
    for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + 0.3, x = cos(a) * 0.17, y = sin(a) * 0.17, end = k % 2 ? 0.03 : 0.14; S.sheet(row, KIND.soul, 7, 5, (u, v) => { const r = 0.052 * (1 - 0.8 * u); return [x + cos(v * TAU) * r, y - sin(v * TAU) * r, z + mix(0.5, end, u)]; }, (u) => [1, u, k * 1.3, 0], undefined, i); }
  }
  return S.geometry();
}

// the crown: roots round the back of its skull, leaf-skin between each and the next, a fig at each tip
const TINE = (i) => { const k = abs(i / (CROWN - 1) - 0.5) * 2; return 0.36 * (1 - 0.42 * k * k); };   // m, how long each is: the tallest over its brow
function crownShape() {
  const S = new Shape(), long = 0.3;   // (a row is laid 0.3 m long; its points are spaced to each tine's length)
  for (let i = 0; i < CROWN; i++) {
    const row = ROW.crown + i;
    S.tube(row, KIND.horn, 26, 7, 0, long, (z, w, u) => { const r = (0.0105 * pow(1 - u, 0.8) + 0.0016) * (1 + 0.14 * sin(u * 40 + i) + 0.12 * cos(w * 3 + u * 16)); return [r, r]; }, (u) => [u * 0.9, 1, i / CROWN, 0], (u, v) => [v, u * 3]);
    S.ball(row, KIND.fig, [0, 0, long * 0.985], [0.0085, 0.0085, 0.0115], () => [i / CROWN, 0, 0, 0], 8, 10);
    if (i < CROWN - 1) S.sheet(row, KIND.leaf, 18, 10, (u, v) => { const lip = 0.90 - 0.24 * pow(sin(PI * v), 0.7); return [0, 0, long * (0.03 + (lip - 0.03) * u)]; }, (u, v) => { const lip = 0.90 - 0.24 * pow(sin(PI * v), 0.7); return [0.03 + (lip - 0.03) * u, v, u, i / CROWN]; }, (u, v) => [v * 2 - 1, u], (i * 0.377) % 1, (u, v) => [row + 1, v]);
  }
  return S.geometry();
}

// ------------------------------------------------------------------ how it is drawn
const VERTEX = /* glsl */`
${SHARED}
#include <common>
#include <logdepthbuf_pars_vertex>
uniform highp sampler2D uSpine; uniform float uBreath, uGape, uFloor, uHusk, uFlutter; uniform vec4 uHit; uniform vec3 uRoot, uRootGlow, uSapGlow;
attribute vec4 aRow, aFx; attribute vec2 aUv, aTo;
centroid varying vec3 vN, vV, vL, vAt; centroid varying vec4 vFx; centroid varying vec2 vUv2; centroid varying float vHaze, vSap, vHit, vLift;
flat varying vec2 vKind;
struct Bone { vec3 p, side, up, dir; float fat, sap, lift; };
Bone bone(float row, float s) {
  int y = int(row + 0.5), i = min(int(max(s, 0.0)), row < 0.5 || row > ${(ROW.husk - 0.5).toFixed(1)} ? ${NB - 2} : row < 2.5 ? ${NH - 2} : row < ${(ROW.crown - 0.5).toFixed(1)} ? ${NT - 2} : ${NC - 2}); float k = s - float(i), h = clamp(k, 0.0, 1.0), k2 = h * h, k3 = k2 * h;
  vec4 p0 = texelFetch(uSpine, ivec2(i * 3, y), 0), p1 = texelFetch(uSpine, ivec2(i * 3 + 3, y), 0), a0 = texelFetch(uSpine, ivec2(i * 3 + 1, y), 0), a1 = texelFetch(uSpine, ivec2(i * 3 + 4, y), 0), d0 = texelFetch(uSpine, ivec2(i * 3 + 2, y), 0), d1 = texelFetch(uSpine, ivec2(i * 3 + 5, y), 0);
  float gap = distance(p0.xyz, p1.xyz); Bone b;
  b.p = (2.0 * k3 - 3.0 * k2 + 1.0) * p0.xyz + (k3 - 2.0 * k2 + h) * gap * d0.xyz + (3.0 * k2 - 2.0 * k3) * p1.xyz + (k3 - k2) * gap * d1.xyz;
  b.dir = normalize(mix(d0.xyz, d1.xyz, h)); b.p += b.dir * (k - h) * gap;
  b.side = mix(a0.xyz, a1.xyz, h); b.side = normalize(b.side - b.dir * dot(b.side, b.dir)); b.up = cross(b.dir, b.side);
  b.fat = mix(p0.w, p1.w, h); b.sap = mix(a0.w, a1.w, h); b.lift = mix(d0.w, d1.w, h);
  return b;
}
void main() {
  float kind = aRow.z, row = aRow.x + (uHusk > 0.5 ? ${ROW.husk.toFixed(1)} : 0.0);
  Bone B = bone(row, aRow.y);
  vec3 o = position, nn = normal;
  o.xy *= B.fat * (1.0 + uBreath * 0.022 * step(row, 0.5) * smoothstep(0.08, 0.35, aFx.z) * smoothstep(0.85, 0.6, aFx.z));
  if (kind > ${KIND.tooth - 0.5} && kind < ${KIND.tooth + 0.5} && aFx.y > 0.5) {   // a fang folded back along the palate, swung forward as it gapes
    float a = (1.0 - uGape) * 1.25, c = cos(a), s = sin(a), z = (aRow.y * ${(HEAD / (NH - 1)).toFixed(6)}) - aFx.w, y = o.y - aFx.z;
    B.p += B.dir * ((z * c + y * s) - z); o.y = aFx.z + y * c - z * s; nn = vec3(nn.x, nn.y * c - nn.z * s, nn.z * c + nn.y * s);
  }
  vec3 here = B.p + B.side * o.x + B.up * o.y, n = normalize(B.side * nn.x + B.up * nn.y + B.dir * nn.z);
  if (kind > ${KIND.soul - 0.5} && kind < ${KIND.soul + 0.5}) { if (aFx.x > 0.5 && aFx.x < 1.5) here += (B.side * sin(uT * 3.0 + aFx.y * 4.0 + aFx.z) + B.up * cos(uT * 2.3 + aFx.y * 3.0 + aFx.z)) * B.fat * aFx.y * 0.07; else here += (B.side * o.x + B.up * o.y) * 0.07 * sin(uT * 3.4 + aRow.w * 1.7); }   // a light's arms sway, its bell breathes
  float near = uHit.w * exp(-dot(here - uHit.xyz, here - uHit.xyz) * 70.0);
  float lift = (B.lift + near * 0.9 + uHusk * 0.25) * aFx.w;
  if (kind < ${KIND.scale + 0.5}) here += normalize(B.side * o.x + B.up * o.y + 1e-6) * lift;                 // scales on end
  if (aTo.x > 0.5) {                                     // skin stretched from this row to another
    Bone C = bone(aTo.x, aRow.y); vec3 there = C.p + C.side * o.x + C.up * o.y, across = there - here;
    if (kind > ${KIND.leaf - 0.5} && kind < ${KIND.leaf + 0.5}) {
      float belly = sin(aTo.y * 3.14159), wide = length(across); n = normalize(cross(mix(B.dir, C.dir, aTo.y), across + 1e-6));
      here = mix(here, there, aTo.y) + n * belly * (wide * 0.20 * aFx.x + uFlutter * 0.012 * aFx.z * sin(uT * 9.0 + aFx.x * 9.0 + aFx.w * 37.0));
    } else { here = mix(here, there, aTo.y); n = normalize(cross(B.dir, across + 1e-6)); }
  }
  // the light in its Hollow: the sky through the hole far overhead, the Elderbell's taproot in the middle, the sap underfoot, the jelly
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) * 0.9 + uMoon * max(0.0, (dot(n, uMoonDir) + 0.2) / 1.2) * 1.35;
  vec3 r = uRoot - here; r.y = clamp(r.y, -0.35, 0.35); float r2 = dot(r, r);
  L += uRootGlow * 0.30 / (r2 + 0.10) * max(0.0, dot(r / sqrt(r2 + 1e-5), n) * 0.8 + 0.2);
  L += uSapGlow * 0.22 * exp(-max(0.0, here.y - uFloor) * 7.0) * max(0.0, 0.35 - n.y);
  vec3 j = uJ + vec3(0.0, 0.05, 0.0) - here; float d2 = dot(j, j);
  L += uJellyColor * uJellyLight * 1.7 / (d2 + 0.006) * (0.3 + 0.7 * max(0.0, dot(j / sqrt(d2 + 1e-6), n)));
  L *= mix(0.42, 1.0, smoothstep(0.0, 0.10, here.y - uFloor));                                             // its own shadow, where it lies on the ground
  vL = L * 1.05; vN = n; vV = cameraPosition - here; vUv2 = aUv; vFx = aFx; vKind = vec2(kind, aRow.w); vAt = here; vSap = B.sap; vHit = near; vLift = B.lift + near;
  vec4 mvPosition = viewMatrix * vec4(here, 1.0); gl_Position = projectionMatrix * mvPosition; vHaze = hazeAt(-mvPosition.z) * 0.8;
  #include <logdepthbuf_vertex>
}`;
const COMMON = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform sampler2D uNoise; uniform vec3 uJ, uHaze, uMoon, uMoonDir, uPulse, uRoot, uRootGlow, uGround, uSaddle, uGold, uSkin, uSap, uBelly, uEye, uFig, uPod, uSoul, uRaw, uHuskCol, uLeafA, uLeafB, uFlesh, uHorn;
uniform float uT, uFlash, uShed, uSplit, uHeal, uSlit, uHeat, uRage, uFlare, uShake, uHusk, uWhole; uniform vec4 uKin[${LIGHTS}], uKinB[${LIGHTS}], uCrack; uniform vec3 uCrackCol;
centroid varying vec3 vN, vV, vL, vAt; centroid varying vec4 vFx; centroid varying vec2 vUv2; centroid varying float vHaze, vSap, vHit, vLift;
flat varying vec2 vKind;
vec4 noise(vec2 p) { return texture2D(uNoise, p); }
// a relief h (m) seen on the surface: the normal it would have
vec3 relief(vec3 n, float h) { vec3 dx = dFdx(vAt), dy = dFdy(vAt), a = cross(dy, n), b = cross(n, dx); float det = dot(dx, a); return normalize(abs(det) * n - sign(det) * (dFdx(h) * a + dFdy(h) * b) + n * 1e-9); }
// it is often between you and the jelly: there, and right in front of the lens, it thins out
void thin() {
  vec3 e = vAt + vV, j = uJ + vec3(0.0, 0.05, 0.0), ray = j - e; float len = length(ray), k = clamp(dot(vAt - e, ray) / (len * len), 0.0, 1.0), d = length(vV);
  float show = min(smoothstep(0.16, 0.42, d), mix(1.0, smoothstep(0.05, 0.16, distance(vAt, e + ray * k)), smoothstep(0.95, 0.80, k) * 0.85));
  show = max(show, uWhole);   // (a scene of its own, framed clear of it: tanglecrown-arrival.js)
  if (show < 0.99) { vec2 q = mod(floor(gl_FragCoord.xy), 4.0); float h = fract(dot(q, vec2(0.25, 0.5625)) + 0.5 * mod(q.x + q.y, 2.0)); if (h >= show) discard; }
}
vec3 shine(vec3 n, vec3 v, float tight, float k) { vec3 r = normalize(uRoot - vAt); return (uMoon * pow(max(0.0, dot(n, normalize(v + uMoonDir))), tight) + uRootGlow * 0.8 * pow(max(0.0, dot(n, normalize(v + r))), tight * 0.6)) * k; }
// the edge light that cuts it out of the dark: the taproot's on the side toward it, the sky's from above
vec3 edge(vec3 n, vec3 v, float k) { float f = pow(max(0.0, 1.0 - abs(dot(n, v))), 3.0); vec3 r = normalize(uRoot - vAt); return (uRootGlow * (0.15 + 0.85 * max(0.0, dot(n, r))) + uMoon * 0.7 * max(0.0, n.y)) * f * k; }
`;
const END = /* glsl */`
  col += own + (uSap * 0.7 + uGold * 0.5) * vHit * 0.42 + uGold * uFlash * pow(max(0.0, 1.0 - abs(dot(n, v))), 2.0) * 0.35;
  gl_FragColor = vec4(mix(clamp(col, 0.0, 6.0), uHaze, vHaze), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
// its shadow, lying on the ground under it: soft, wider and paler the higher that part of it is
const SHADOW_V = VERTEX.slice(0, VERTEX.indexOf('void main() {')) + /* glsl */`
void main() {
  Bone B = bone(aRow.x, aRow.y); float up = max(0.0, B.p.y - uFloor - aUv.y), wide = aUv.y * (1.25 + up * 2.2) + up * 0.10; vec3 a = vec3(-B.dir.z, 0.0, B.dir.x); float l = length(a); a = l > 0.05 ? a / l : vec3(1.0, 0.0, 0.0);
  vec3 here = vec3(B.p.x, uFloor + 0.004, B.p.z) - vec3(uMoonDir.x, 0.0, uMoonDir.z) * up * 0.35 + a * aUv.x * wide;
  vUv2 = vec2(aUv.x, exp(-up * 5.0) * smoothstep(0.0, 0.02, aUv.y) * smoothstep(-0.5, 0.5, (B.p.y - uFloor) / max(aUv.y, 0.01)));   // (none from what is under the ground)
  gl_Position = projectionMatrix * viewMatrix * vec4(here, 1.0);
  #include <logdepthbuf_vertex>
}`;
const SHADOW_F = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
centroid varying vec2 vUv2;
void main() {
  #include <logdepthbuf_fragment>
  float k = 1.0 - vUv2.x * vUv2.x; gl_FragColor = vec4(0.0, 0.0, 0.0, k * k * 0.72 * vUv2.y);
}`;
function shadowShape() {
  const row = [], uv = [], ix = [], n = NB - 1;
  for (const [r, m, thick] of [[ROW.body, n, (i) => girth(i / n)], [ROW.head, NH - 1, (i) => HEAD * mix(0.30, 0.12, i / (NH - 1))]]) {
    const from = row.length / 4;
    for (let i = 0; i <= m; i++) for (const x of [-1, -0.5, 0, 0.5, 1]) { row.push(r, i, 0, 0); uv.push(x, thick(i)); }
    for (let i = 0; i < m; i++) for (let j = 0; j < 4; j++) { const k = from + i * 5 + j; ix.push(k, k + 1, k + 5, k + 1, k + 6, k + 5); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(row.length / 4 * 3), 3)); g.setAttribute('aRow', new THREE.Float32BufferAttribute(row, 4)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
}
// scales, the skin under them, the rattle and the lights
const BODY = /* glsl */`${COMMON}
void main() {
  #include <logdepthbuf_fragment>
  if (uHusk < 0.5) thin();
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n;
  float kind = vKind.x, id = vKind.y; vec3 col, own = vec3(0.0);
  float healed = uHeal > 0.0 ? smoothstep(uHeal * 1.06, uHeal * 1.06 - 0.06, 1.0 - vFx.z) : 0.0;   // beaten: the Elderbell's light climbs it from the tail
  float crack = uCrack.w * exp(-dot(vAt - uCrack.xyz, vAt - uCrack.xyz) * 60.0);   // its side cracked over a light: that shines out between its scales, in place of its sap
  vec3 sapC = mix(mix(uSap, uPulse, healed), uCrackCol, smoothstep(0.04, 0.30, crack)); float beat = 0.6 + 0.4 * sin(uT * 2.1 - vFx.z * 16.0);
  float hot = 0.10 * beat + 0.30 * uRage + 0.35 * uShed + 1.6 * vSap + 0.9 * clamp(vLift, 0.0, 1.5) + 3.0 * crack;   // how much of its sap shows between its scales
  if (uHusk > 0.5) {                                     // the skin it shed: dry, pale, thin enough to see light through, torn open along its back
    if (kind > ${KIND.scale + 0.5}) discard;
    float back = kind < 0.5 ? 1.0 - vFx.x : vFx.y, tear = smoothstep(0.80, 0.90, back + 0.09 * (noise(vec2(vFx.z * 9.0, 0.3)).r - 0.5)) * uSplit;
    if (tear > 0.4 || (kind > 0.5 && fract(id * 7.13) > 0.93)) discard;
    float g = noise(vec2(id * 3.0 + vUv2.x * 0.2, vUv2.y * 0.4 + vFx.z * 5.0)).g, lip = kind > 0.5 ? smoothstep(0.55, 1.0, max(abs(vUv2.x), vUv2.y)) : 0.3;
    col = uHuskCol * (0.40 + 0.35 * g + 0.45 * lip) * vL * 0.9 + uHuskCol * (uMoon * max(0.0, -dot(n, uMoonDir)) * 0.45 + uRootGlow * 0.10) * (0.5 + g);
    if (!gl_FrontFacing) col *= 0.55;
    col += edge(n, v, 0.35);
    gl_FragColor = vec4(mix(col, uHaze, vHaze), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    return;
  }
  if (kind < 0.5) {                                      // the skin: black and wet, its sap in it; low down, the belly's plates
    float t = vFx.x, under = smoothstep(${((BACK - 0.12) / PI).toFixed(3)}, ${((BACK + 0.08) / PI).toFixed(3)}, t), f = fract(vUv2.y / 0.034), g = noise(vec2(vUv2.x * 2.0, vUv2.y * 3.0)).g;
    vec3 belly = mix(uBelly, uGold * 0.55, smoothstep(0.1, 0.0, abs(t - 0.79)) * 0.5) * (0.62 + 0.5 * g) * mix(0.42, 1.05, smoothstep(0.0, 0.5, f)) * (1.0 - 0.35 * smoothstep(0.9, 1.0, f));
    belly = mix(belly, uRaw * 0.8, uShed * 0.6);
    col = mix(uSkin * (0.7 + 0.6 * g), belly, under) * vL + shine(n, v, 30.0, 0.25 * under + 0.35 * (1.0 - under));
    own = sapC * (1.0 - under) * hot * (0.35 + 0.65 * smoothstep(0.35, 0.65, g)) + sapC * under * smoothstep(0.10, 0.0, f) * (0.05 + 0.7 * vSap + 0.15 * uRage);
  } else if (kind < ${KIND.scale + 0.5}) {               // a scale: tucked dark under the one above it, a keel, a worn bright lip
    float x = abs(vUv2.x), y = vUv2.y, tone = floor(vFx.x + 0.5), g = noise(vec2(vUv2.x * 0.16 + id * 5.0, y * 0.22 + id * 3.0)).g, fibre = 0.5 + 0.5 * sin(vUv2.x * 19.0 + g * 9.0 + id * 20.0);
    float keel = smoothstep(0.20, 0.0, x) * smoothstep(0.05, 0.5, y), lip = smoothstep(0.62, 1.0, max(x * 0.96, y * 1.02 + x * 0.16 - 0.06));
    vec3 base = tone < 0.5 ? mix(uGround * 0.75, uGround * 1.2, id) : tone < 1.5 ? mix(uSaddle * 0.8, uSaddle * 1.35, id) : tone < 2.5 ? mix(uGold * 0.72, uGold, id) : uSaddle * 0.9;
    base = mix(base, base * vec3(0.55, 0.8, 0.75) + uRootGlow * 0.02, smoothstep(0.55, 0.8, noise(vAt.xz * 0.0 + vec2(vFx.z * 5.0, vFx.y * 1.3)).r) * step(tone, 0.5) * 0.7);   // moss on the old parts of it
    vec3 fresh = mix(uRaw * 0.55, uRaw * 1.25, id) * (tone > 1.5 && tone < 2.5 ? 1.6 : tone > 0.5 ? 0.45 : 0.9); base = mix(base, fresh, uShed);
    n = relief(n, 0.0022 * keel + 0.0005 * fibre - 0.0010 * lip);
    float tuck = mix(0.16, 1.0, smoothstep(0.02, 0.58, y));
    col = base * (0.72 + 0.42 * g + 0.12 * fibre) * tuck * vL;
    col += (base * 1.1 + 0.05) * lip * vL * 0.55 + shine(n, v, mix(16.0, 34.0, uShed), (0.10 + 0.22 * g + 0.25 * uShed) * tuck);
    col += edge(n, v, 0.75 * tuck);
    float gap = 1.0 - smoothstep(0.0, 0.42, y);
    own = sapC * (gap * hot * 1.1 + (tone > 2.5 ? (0.22 + 0.25 * beat + 0.9 * uRage + 0.8 * vSap) * (0.35 + lip + keel * 0.6) : 0.0));
    own += uPulse * healed * (lip * 0.45 + keel * 0.35 + gap * 0.6);
  } else if (kind < ${KIND.pod + 0.5}) {                 // a lantern of the rattle: dry leaf, ribs, an ember inside
    float rib = pow(0.5 + 0.5 * cos(vUv2.x * 6.2832 * 6.0), 3.0), g = noise(vec2(vUv2.x * 2.0, vUv2.y * 0.5 + vFx.y)).g, net = smoothstep(0.07, 0.0, abs(noise(vec2(vUv2.x * 1.6 + vFx.y, vUv2.y * 0.7)).g - 0.5));
    col = uPod * (0.45 + 0.4 * g + 0.35 * rib) * vL + shine(n, v, 14.0, 0.08) + edge(n, v, 0.5);
    own = mix(sapC, uGold, 0.35) * (1.0 - rib) * (0.10 + 1.25 * uShake) * (0.45 + 0.55 * abs(dot(n, v))) * (0.7 + 0.5 * g) * (1.0 - 0.6 * net);
  } else {                                               // a soldier's light: a small jelly, its own colour lit from inside, asleep till it is woken (uKinB.w)
    int who = int(id + 0.5); vec3 C = uKin[who].rgb, A = uKinB[who].rgb, lum = vec3(0.3, 0.6, 0.1); C = max(vec3(0.0), mix(vec3(dot(C, lum)), C, 1.45)); A = max(vec3(0.0), mix(vec3(dot(A, lum)), A, 1.45));   // (deeper than on the creator's screen: this is light, and the picture pales it)
    float k = uKin[who].a, wake = uKinB[who].a, u = vFx.y, f = pow(1.0 - abs(dot(n, v)), 2.0);
    k *= 0.88 + 0.12 * sin(uT * 1.3 + id * 1.7); col = C * 0.12 * vL + shine(n, v, 40.0, 0.5);
    if (vFx.x > 1.5) own = C * mix(1.1, 0.35, u) * k;                                                    // under its bell
    else if (vFx.x > 0.5) own = mix(C, A, 0.5) * (0.85 - 0.45 * u) * k;                                  // an arm
    else {
      float band = smoothstep(0.17, 0.08, u), rib = smoothstep(0.55, 1.0, cos(vUv2.x * 50.265)) * smoothstep(0.75, 0.15, u), core = pow(abs(dot(n, v)), 3.0) * smoothstep(0.0, 0.3, u), aside = (vUv2.x - 0.25) * 1.9;
      own = (mix(C * (0.17 + 0.30 * u), A * 0.75, max(band * 0.8, rib * 0.35)) + mix(C, vec3(1.0), 0.12) * core * 0.25 + mix(C, uSoul, 0.35) * f * 1.05) * k;
      vec2 e = vec2(abs(aside) - 0.125, (u - 0.40) * 0.62); float eye = smoothstep(0.070, 0.054, length(e * vec2(1.0, 0.72))), lid = smoothstep(0.020, 0.010, abs(length(e - vec2(0.0, 0.035)) - 0.050)) * step(e.y, 0.020), look = mix(lid, eye, step(0.5, wake));
      own = mix(own, vec3(1.0) * wake * smoothstep(0.022, 0.012, distance(e, vec2(0.014, 0.022))), look); col *= 1.0 - 0.9 * look;
    }
  }
${END}`;
// the head, the mouth and the crown
const FACE = /* glsl */`${COMMON}
// the plates of its face: how far inside the nearest one (0 at a seam), and which it is
const vec2 PLATE[12] = vec2[12](vec2(0.0, 0.52), vec2(0.0, 0.76), vec2(0.0, 0.93), vec2(0.085, 0.66), vec2(0.075, 0.84), vec2(0.12, 0.46), vec2(0.06, 0.36), vec2(0.17, 0.60), vec2(0.13, 0.76), vec2(0.19, 0.42), vec2(0.15, 0.90), vec2(0.0, 0.24));
vec2 plates(vec2 p) { float a = 9.0, b = 9.0, who = 0.0; for (int i = 0; i < 12; i++) { float d = distance(p * vec2(1.25, 1.0), PLATE[i] * vec2(1.25, 1.0)); if (d < a) { b = a; a = d; who = float(i); } else if (d < b) b = d; } return vec2(b - a, who); }
void main() {
  #include <logdepthbuf_fragment>
  thin();
  vec3 n = normalize(vN), v = normalize(vV); if (!gl_FrontFacing) n = -n;
  float kind = vKind.x, id = vKind.y; vec3 col, own = vec3(0.0);
  float healed = smoothstep(0.92, 1.0, uHeal); vec3 sapC = mix(uSap, uPulse, healed), dark = mix(uSaddle, uRaw * 0.35, uShed), gold = mix(uGold, uGold * vec3(1.15, 0.75, 0.55), uShed);
  if (kind > ${KIND.head - 0.5} && kind < ${KIND.head + 0.5}) {
    vec3 p = vFx.xyz; float x = abs(p.x), jaw = vUv2.x, in_ = vFx.w, g = noise(p.xz * 1.7 + p.y).g, fine = noise(p.xz * 7.0 + p.y * 5.0).g;
    // its face in big plates; along both lips a row of square ones
    vec2 c = plates(vec2(x, p.z)); float lipLine = jaw > 0.5 ? smoothstep(-0.075, -0.055, p.y) : smoothstep(0.066, 0.050, p.y), tile = abs(fract(p.z * 12.5) - 0.5), who = mix(c.y, 20.0 + floor(p.z * 12.5), step(0.5, lipLine));
    float seam = mix(smoothstep(0.0, 0.030, c.x), smoothstep(0.5, 0.38, tile) * smoothstep(0.0, 0.25, abs(lipLine - 0.5)), step(0.02, lipLine));
    if (jaw > 0.5 && lipLine < 0.5) seam = smoothstep(0.5, 0.40, abs(fract(p.z * 9.0 + x * 2.0) - 0.5));
    n = relief(n, (0.0032 * seam + 0.0009 * fine) * (1.0 - in_));
    float mask = smoothstep(0.045, 0.02, abs(p.y - 0.075 - (p.z - 0.45) * 0.18)) * smoothstep(0.62, 0.42, p.z) * (1.0 - jaw), crownMark = smoothstep(0.03, 0.012, abs(x - (0.70 - p.z) * 0.38)) * smoothstep(0.70, 0.62, p.z) * step(0.14, p.y);
    vec3 base = mix(mix(dark * 1.25, uGround * 0.95, smoothstep(0.17, 0.05, p.y)), uBelly * 0.8, jaw * smoothstep(-0.04, -0.09, p.y));
    base = mix(base, gold * 0.9, max(max(mask, crownMark) * 0.85, lipLine * 0.42)) * (0.72 + 0.35 * g + 0.25 * fine) * (0.85 + 0.3 * fract(who * 0.618));
    col = base * mix(0.28, 1.0, seam) * vL + shine(n, v, 20.0, 0.22 + 0.2 * uShed) + edge(n, v, 0.85);
    // the hollows under the brow, in the pits
    float pit = smoothstep(0.050, 0.020, distance(vec2(p.z, p.y), vec2(0.775, 0.062))) * step(0.08, x) * (1.0 - jaw), socket = smoothstep(0.115, 0.06, distance(vec2(p.z, p.y), vec2(0.565, 0.112))) * step(0.10, x) * (1.0 - jaw);
    col *= 1.0 - 0.75 * max(pit, socket * 0.9);
    own = sapC * (pit * (0.02 + 0.9 * uHeat) + (1.0 - seam) * (1.0 - in_) * (0.015 + 0.30 * uHeat + 0.22 * uRage)) + uEye * socket * 0.16 * (0.5 + uHeat);
    // inside: wet, ridged across, darker down the throat, a glow behind it as it heats
    float ridge = 0.5 + 0.5 * sin(p.z * 95.0 + x * x * 60.0 + g * 3.0), deep = smoothstep(0.75, 0.10, p.z);
    vec3 meat = uFlesh * (0.40 + 0.6 * g + 0.10 * ridge * (1.0 - jaw)) * mix(0.75, 0.16, deep) * (vL + 0.10) + shine(relief(n, (0.0008 * ridge * (1.0 - jaw) + 0.0010 * fine)), v, 26.0, 0.22);
    col = mix(col, meat, in_); own = mix(own, sapC * deep * (0.05 + 0.50 * uHeat), in_);
  } else if (kind < ${KIND.scale + 0.5}) {               // small scales behind its face
    float x = abs(vUv2.x), y = vUv2.y, tone = floor(vFx.x + 0.5), g = noise(vec2(vUv2.x * 0.2 + id * 5.0, y * 0.3 + id * 3.0)).g, keel = smoothstep(0.22, 0.0, x) * smoothstep(0.05, 0.5, y), lip = smoothstep(0.62, 1.0, max(x * 0.96, y));
    vec3 base = (tone < 0.5 ? uGround : tone < 1.5 ? dark * 1.2 : gold) * (0.75 + 0.45 * id); base = mix(base, uRaw * (0.5 + 0.6 * id), uShed * 0.7 * step(tone, 0.5));
    n = relief(n, 0.0018 * keel); float tuck = mix(0.2, 1.0, smoothstep(0.02, 0.58, y));
    col = base * (0.75 + 0.45 * g) * tuck * vL + (base + 0.05) * lip * vL * 0.5 + shine(n, v, 18.0, 0.22 * tuck) + edge(n, v, 0.75 * tuck);
    own = sapC * (1.0 - smoothstep(0.0, 0.4, y)) * (0.06 + 0.5 * uHeat + 0.25 * uRage);
  } else if (kind < ${KIND.eye + 0.5}) {                 // an eye: molten gold round a slit, a wet glint, lit from inside
    vec2 q = vUv2 / 0.93; float r = length(q), a = atan(q.y, q.x), streak = noise(vec2(a * 0.32, r * 0.22)).g, slit = smoothstep(0.05, 0.0, abs(q.x) - (0.05 + 0.26 * uSlit) * sqrt(max(0.0, 1.0 - q.y * q.y * 1.35)));
    vec3 iris = mix(uEye * vec3(1.0, 0.45, 0.12), uEye * vec3(1.15, 1.05, 0.7), smoothstep(0.85, 0.15, r) * 0.75 + 0.5 * (streak - 0.4));
    iris = mix(iris, uPulse + 0.2, healed);
    float lid = smoothstep(-0.03, 0.03, q.y - 0.36 + q.x * 0.22);
    col = mix(vec3(0.004), dark * 0.7 * vL, lid); own = (1.0 - lid) * iris * (1.0 - slit) * smoothstep(0.98, 0.80, r) * (0.62 + 0.75 * uHeat + 0.45 * uRage) * mix(1.0, 0.45, smoothstep(0.1, 0.75, q.y));   // (shaded by its brow)
    own += (1.0 - lid) * vec3(0.9, 1.0, 1.0) * smoothstep(0.12, 0.06, distance(q, vec2(-0.26, 0.14))) * 0.8; col += shine(n, v, 80.0, 0.7);
  } else if (kind < ${KIND.flesh + 0.5}) {
    col = uFlesh * 0.8 * vL + shine(n, v, 24.0, 0.4);
  } else if (kind < ${KIND.tooth + 0.5}) {               // a tooth: old ivory, dark at the root, wet
    float u = vFx.x; col = mix(vec3(0.30, 0.17, 0.10), vec3(0.93, 0.87, 0.72), smoothstep(0.0, 0.35, u)) * (0.35 + 0.75 * vL) + shine(n, v, 40.0, 0.7); own = sapC * smoothstep(0.75, 1.0, u) * uHeat * 0.6 * vFx.y;
  } else if (kind < ${KIND.horn + 0.5}) {                // horn and crown root: ringed bark, pale at the tip
    float u = vFx.x, g = noise(vec2(vUv2.x * 0.7 + id * 3.0, vUv2.y * 0.8 + id)).g, ring = 0.5 + 0.5 * sin(u * 60.0 + g * 5.0); n = relief(n, 0.0010 * ring + 0.0012 * g);
    col = mix(uHorn * 0.55, uGold * 0.95, smoothstep(0.45, 1.0, u)) * (0.55 + 0.55 * g + 0.15 * ring) * vL + shine(n, v, 18.0, 0.25) + edge(n, v, 0.8);
    own = sapC * smoothstep(0.62, 0.78, g + 0.25 * sin(vUv2.y * 9.0)) * vFx.y * (0.05 + 0.95 * uFlare) * 0.7;
  } else if (kind < ${KIND.leaf + 0.5}) {                // a leaf of the crown: seen through, veined, an eye of light near its edge
    float s = vFx.x, k = vUv2.x, x = abs(k), y = vUv2.y, g = noise(vec2(k * 0.22 + vFx.w * 7.0, s * 0.9)).g, tear = noise(vec2(k * 0.5 + vFx.w * 11.0, s * 1.6 + 0.4)).r;
    if (y > 0.985 - 0.10 * tear * smoothstep(0.7, 1.0, y) || (tear > 0.80 && y > 0.55)) discard;
    float mid = smoothstep(0.07, 0.0, x), side = smoothstep(0.16, 0.0, abs(fract(s * 15.0 - x * 2.1) - 0.5)) * (1.0 - 0.5 * x), net = smoothstep(0.05, 0.0, abs(noise(vec2(k * 0.5 + vFx.w, s * 3.0)).g - 0.5)), rim = smoothstep(0.90, 0.985, y);
    vec2 e = vec2(k * 0.80, (y - 0.66) * 1.9); float d = length(e), pupil = smoothstep(0.20, 0.13, length(e * vec2(2.2, 0.85))), iris = smoothstep(0.40, 0.33, d), halo = smoothstep(0.10, 0.0, abs(d - 0.43)), out_ = smoothstep(0.07, 0.0, abs(d - 0.60));
    vec3 base = mix(uLeafA, uLeafB, smoothstep(0.15, 0.95, y)) * (0.55 + 0.7 * g); base = mix(base, dark * 0.5, iris * 0.55);
    float through = max(0.0, -dot(n, uMoonDir)) * 0.8 + 0.25, open_ = 0.10 + 0.90 * uFlare;
    col = base * vL * 1.15 + base * (uMoon * through * 0.55 + uRootGlow * 0.12) + gold * (rim * 0.45 + halo * 0.35 + side * 0.10 + mid * 0.20) * vL + shine(n, v, 12.0, 0.06) + edge(n, v, 0.30);
    float wave = 0.65 + 0.35 * sin(uT * 7.0 - y * 7.0 + vFx.w * 5.0);
    own = 0.75 * sapC * open_ * wave * (mid * 0.55 + side * 0.32 + net * 0.10 + rim * 0.55 + out_ * 0.18) + 0.62 * mix(uEye, sapC, 0.35) * open_ * (iris * (1.0 - pupil) * (0.10 + 0.55 * smoothstep(0.16, 0.36, d) * (0.6 + 0.4 * g)) + halo * 0.55 + smoothstep(0.03, 0.0, abs(length(e * vec2(2.2, 0.85)) - 0.18)) * 0.5) + sapC * 0.8 * vSap * (mid + side + 0.2);
  } else if (kind < ${KIND.fig + 0.5}) {                 // a fig: a jewel on the crown
    float g = noise(vUv2 * 0.7 + id).g, net = smoothstep(0.06, 0.0, abs(noise(vUv2 * vec2(1.3, 0.8) + id).g - 0.5));
    col = uFig * (0.6 + 0.6 * g) * vL + shine(n, v, 22.0, 0.35) + edge(n, v, 0.7); own = mix(sapC, uEye, 0.3) * ((0.12 + 1.2 * uFlare) * (0.35 + net * 0.8));
  } else if (kind < ${KIND.tongue + 0.5}) {
    col = uFlesh * 0.35 * vL + shine(n, v, 24.0, 0.5);
  } else {                                               // the cheek: skin stretched thin, lit through
    float fold = 0.5 + 0.5 * sin(vUv2.y * 40.0 + vUv2.x * 9.0), g = noise(vUv2 * 0.8).g; n = relief(n, 0.0016 * fold);
    col = mix(uFlesh, dark, 0.55) * (0.35 + 0.5 * g + 0.25 * fold) * vL + shine(n, v, 22.0, 0.3); own = sapC * (0.01 + 0.10 * uHeat) * (0.2 + g) * (0.6 + 0.4 * fold);
  }
${END}`;

// ------------------------------------------------------------------ posing it
const _d = V(), _s = V(), _p = V(), _q = V(), _r = V(), _u = V(), _side = V(), _jaw = V(), _hinge = V(), _c = new THREE.Color();
const line = (n) => new Float32Array(n * 3);
export class TanglecrownModel {
  // uniforms: the jungle's (jungle-shader.js); hollow: where it lives (jungle-hollow.js)
  constructor(uniforms, hollow) {
    this.hollow = hollow; this.t = 0;
    this.points = line(NB);                                       // its body, head first: set by its owner every frame
    this.fat = new Float32Array(NB).fill(1);                      // how much thicker than built each point is (a swallow, a squeeze)
    this.sap = new Float32Array(NB);                              // light sent along it
    this.lift = new Float32Array(NB);                             // how far its scales stand up
    this.head = { at: V(), F: new THREE.Vector3(0, 0, 1), U: new THREE.Vector3(0, 1, 0), S: new THREE.Vector3(1, 0, 0), jaw: 0, tongue: 0, flick: 0 };   // S: its own side (U x F)
    this.flare = 0;                                               // how far its owner wants the crown open, 0 .. 1
    this.tines = Array.from({ length: CROWN }, () => ({ open: 0, speed: 0 })); this.wasAt = V(); this.drag = V();
    this.data = new Float32Array(W * ROWS * 4);
    this.spines = new THREE.DataTexture(this.data, W, ROWS, THREE.RGBAFormat, THREE.FloatType);
    const c = (n, d) => ({ value: lit(n, d) }), v = (x = 0) => ({ value: x });
    this.uniforms = { ...uniforms, uSpine: { value: this.spines }, uBreath: v(), uGape: v(), uFlutter: v(), uHusk: v(), uWhole: v(), uHit: { value: new THREE.Vector4() }, uFlash: v(), uShed: v(), uSplit: v(), uHeal: v(), uSlit: v(0.4), uHeat: v(), uRage: v(), uKin: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) }, uKinB: { value: Array.from({ length: LIGHTS }, () => new THREE.Vector4()) }, uCrack: { value: new THREE.Vector4() }, uCrackCol: { value: new THREE.Color() }, uFlare: v(), uShake: v(),
      uRoot: { value: hollow.center.clone().setY(hollow.y + 0.35) }, uFloor: { value: hollow.y }, uRootGlow: c('hollow-taproot', '#5fd9c6'), uSapGlow: c('hollow-sap', '#ff3a12'),
      uGround: c('tanglecrown-ground', '#7a5a38'), uSaddle: c('tanglecrown-saddle', '#2c1822'), uGold: c('tanglecrown-gold', '#d9a552'), uSkin: c('tanglecrown-skin', '#170c0f'), uSap: c('tanglecrown-sap', '#ff4a14'), uBelly: c('tanglecrown-belly', '#b59a6c'),
      uEye: c('tanglecrown-eye', '#ffb21f'), uFig: c('tanglecrown-fig', '#5a2338'), uPod: c('tanglecrown-pod', '#b8935c'), uSoul: c('tanglecrown-soul', '#9fe8ff'), uRaw: c('tanglecrown-raw', '#9c2413'), uHuskCol: c('tanglecrown-husk', '#c7b492'),
      uLeafA: c('tanglecrown-leaf', '#4a1a2c'), uLeafB: c('tanglecrown-leaf-edge', '#8e2f22'), uFlesh: c('tanglecrown-flesh', '#a8343a'), uHorn: c('tanglecrown-horn', '#5d4a38') };
    this.holder = new THREE.Group(); this.holder.name = 'tanglecrown';
    const mesh = (geo, frag, name, more) => {
      const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: more ? { ...this.uniforms, ...more } : this.uniforms, vertexShader: VERTEX, fragmentShader: frag, side: THREE.DoubleSide }));
      m.name = name; m.userData.noCollide = m.userData.noCameraFade = true; m.frustumCulled = false;   // its points are the world's (it is never far off in its Hollow)
      m.matrixAutoUpdate = m.matrixWorldAutoUpdate = false; m.matrixWorld.identity();
      this.holder.add(m); return m;
    };
    this.body = mesh(bodyShape(), BODY, 'tanglecrown body');
    this.face = mesh(headShape(), FACE, 'tanglecrown head');
    this.crown = mesh(crownShape(), FACE, 'tanglecrown crown');
    this.husk = mesh(bodyShape(10, false), BODY, 'tanglecrown husk', { uHusk: v(1) }); this.husk.visible = false;
    const shade = mesh(shadowShape(), SHADOW_F, 'tanglecrown shadow'); shade.material.vertexShader = SHADOW_V; Object.assign(shade.material, { transparent: true, depthWrite: false }); shade.renderOrder = 1;
    this.eyes = [V(), V()]; this.mouth = V();
    this._tongue = line(NT); this._tine = line(NC);
  }
  // the tip of its snout
  snout(to) { return to.copy(this.head.at).addScaledVector(this.head.F, HEAD * 0.98); }
  // it was hit at p: the scales round there jump up, lit
  struck(p, k = 1) { const h = this.uniforms.uHit.value; h.set(p.x, p.y, p.z, Math.min(1.2, h.w * 0.5 + k)); }

  // how its body lies at point i: place, side, its back (up), the way to its tail (dir)
  frame(i, to) { const d = this.data, k = i * 12; to.p.fromArray(d, k); to.side.fromArray(d, k + 4); to.dir.fromArray(d, k + 8); to.up.crossVectors(to.dir, to.side); }
  // light i's colours, and where it is now (its middle), the way it looks, the way its bell points, how long it is (m; 0: gone), how lit, how far awake
  wear(i, color, accent) { const U = this.uniforms; [[U.uKin, color], [U.uKinB, accent]].forEach(([u, c]) => { _c.copy(c).convertSRGBToLinear(); u.value[i].set(_c.r, _c.g, _c.b, 0); }); }
  light(i, at, face, axis, size, glow, wake) {
    const U = this.uniforms; U.uKin.value[i].w = glow; U.uKinB.value[i].w = wake; _s.crossVectors(face, axis).normalize();
    for (let k = 0; k < 2; k++) this.put(ROW.light, i * 2 + k, _p.copy(at).addScaledVector(axis, (k - 0.5) * size), _s, axis, size);
  }
  // its side cracked over light L (null: whole)
  crack(L) { const U = this.uniforms; if (!L) { U.uCrack.value.w = 0; return; } U.uCrack.value.set(L.at.x, L.at.y, L.at.z, smooth(0, 0.25, L.t)); U.uCrackCol.value.copy(L.color).convertSRGBToLinear(); }

  // point i of row `row`: place, side, way, how fat, how lit, how far its scales stand up
  put(row, i, p, side, dir, fat = 1, light = 0, lift = 0) {
    const d = this.data, k = (row * W + i * 3) * 4;
    d[k] = p.x; d[k + 1] = p.y; d[k + 2] = p.z; d[k + 3] = fat;
    d[k + 4] = side.x; d[k + 5] = side.y; d[k + 6] = side.z; d[k + 7] = light;
    d[k + 8] = dir.x; d[k + 9] = dir.y; d[k + 10] = dir.z; d[k + 11] = lift;
  }
  // a curve of n points (P: x, y, z of each), its side carried along it from `side` without twisting; `level`: its back kept up where it lies flat
  lay(row, n, P, side, fat, light, lift, level = 0) {
    _side.copy(side);
    for (let i = 0; i < n; i++) {
      const a = max(0, i - 1) * 3, b = min(n - 1, i + 1) * 3;
      _d.set(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); if (_d.lengthSq() < 1e-12) _d.set(0, 0, 1); _d.normalize();
      _side.addScaledVector(_d, -_side.dot(_d)).normalize();
      if (level) { _q.crossVectors(UP, _d); const flat = _q.length(); if (flat > 0.35) { _side.lerp(_q.divideScalar(flat), level * smooth(0.35, 0.9, flat)); _side.addScaledVector(_d, -_side.dot(_d)).normalize(); } }
      this.put(row, i, _p.fromArray(P, i * 3), _side, _d, fat ? fat[i] : 1, light ? light[i] : 0, lift ? lift[i] : 0);
    }
  }

  // Draw what its owner set (points, fat, sap, lift, head, flare), dt later
  update(dt) {
    this.t += dt;
    const U = this.uniforms, H = this.head, t = this.t;
    U.uBreath.value = sin(t * 1.3); U.uHit.value.w *= exp(-dt * 6);
    H.S.crossVectors(H.U, H.F).normalize();
    // the body leaves the back of its head the other way round, its back still up
    this.lay(ROW.body, NB, this.points, _r.copy(H.S).negate(), this.fat, this.sap, this.lift, 0.35);
    const step = HEAD / (NH - 1);
    for (let i = 0; i < NH; i++) this.put(ROW.head, i, _p.copy(H.at).addScaledVector(H.F, i * step), H.S, H.F, 1, this.sap[0]);
    const gape = clamp(H.jaw) * 1.18, hinge = 0.10 * HEAD;   // the jaw swings down from its corner
    _jaw.copy(H.F).multiplyScalar(cos(gape)).addScaledVector(H.U, -sin(gape));
    _hinge.copy(H.at).addScaledVector(H.F, hinge);
    for (let i = 0; i < NH; i++) this.put(ROW.jaw, i, _p.copy(_hinge).addScaledVector(_jaw, i * step - hinge), H.S, _jaw);
    U.uGape.value = smooth(0.15, 0.7, H.jaw);
    this.snout(this.mouth);
    for (let k = 0; k < 2; k++) this.eyes[k].copy(H.at).addScaledVector(H.F, EYE[2] * HEAD).addScaledVector(H.S, (k ? 1 : -1) * (EYE[0] + 0.05) * HEAD).addScaledVector(H.U, EYE[1] * HEAD);
    this.tongue(t, H); this.fan(dt, H);
    this.spines.needsUpdate = true;
  }
  // flicked out and back, its two ends spreading and quivering
  tongue(t, H) {
    const out = clamp(H.tongue) * 0.13, P = this._tongue;
    _s.copy(H.at).addScaledVector(H.F, HEAD * 0.84).addScaledVector(H.U, -0.003 - 0.03 * clamp(H.jaw));
    for (let s = 0; s < 2; s++) {
      const side = s ? 1 : -1;
      for (let i = 0; i < NT; i++) {
        const u = i / (NT - 1), split = smooth(0.6, 1, u);
        _p.copy(_s).addScaledVector(H.F, out * u + 0.001 * i).addScaledVector(H.S, side * (0.0016 + split * 0.018 * (0.6 + H.flick)) + sin(t * 38 + side) * 0.010 * split * H.flick).addScaledVector(H.U, -0.012 * u * u + 0.010 * sin(t * 26) * u * H.flick);
        _p.toArray(P, i * 3);
      }
      this.lay(ROW.tongue + s, NT, P, H.S, null, null, null);
    }
  }
  // the crown: each tine springs open after its owner's `flare` (the middle first), and trails as the head is thrown about
  fan(dt, H) {
    if (dt > 0) { _d.subVectors(H.at, this.wasAt).divideScalar(dt); if (_d.lengthSq() > 64) _d.set(0, 0, 0); this.drag.lerp(_d, 1 - exp(-dt * 14)); }
    this.wasAt.copy(H.at);
    let sum = 0; const P = this._tine, mid = (CROWN - 1) / 2;
    for (let i = 0; i < CROWN; i++) {
      const T = this.tines[i], far = abs(i - mid) / mid, want = clamp(this.flare * 1.35 - far * 0.35 * (1 - this.flare));
      for (let k = 0, n = dt > 0.012 ? 2 : 1; k < n; k++) { const h = dt / n; T.speed += ((want - T.open) * 210 - T.speed * 17) * h; T.open += T.speed * h; }
      sum += T.open;
      const a = mix(-0.42, PI + 0.42, i / (CROWN - 1)), idle = 0.05 * sin(this.t * 1.6 + i * 0.7) * (1 - this.flare), open = 0.16 + 1.42 * T.open + idle, long = TINE(i) * (0.90 + 0.10 * T.open);
      // out from the skull, and which way "out" is for it
      _u.copy(H.S).multiplyScalar(cos(a)).addScaledVector(H.U, sin(a));
      _p.copy(H.at).addScaledVector(H.F, HEAD * 0.07).addScaledVector(H.S, cos(a) * 0.255 * HEAD).addScaledVector(H.U, (0.035 + sin(a) * 0.165) * HEAD);
      const dl = long / (NC - 1); _q.copy(_p);
      for (let k = 0; k < NC; k++) {
        const u = k / (NC - 1); _q.toArray(P, k * 3);
        const b = open * (0.72 + 0.55 * u) - 0.35 * T.open * u * u;   // (it opens further out along itself, its tip curling forward a little less)
        _r.copy(H.F).multiplyScalar(-cos(b)).addScaledVector(_u, sin(b)).addScaledVector(this.drag, -0.10 * u); _r.y -= 0.10 * u * (1 - T.open);
        _q.addScaledVector(_r.normalize(), dl);
      }
      _r.crossVectors(_u, H.F).normalize();   // across the fan
      this.lay(ROW.crown + i, NC, P, _r, null, null, null);
      const d = this.data; for (let k = 0; k < NC; k++) d[((ROW.crown + i) * W + k * 3) * 4 + 7] = this.sap[0];
    }
    this.uniforms.uFlare.value = clamp(sum / CROWN); this.uniforms.uFlutter.value = 0.25 + 0.75 * clamp(sum / CROWN);
  }
  // the husk keeps the body's shape as it is now
  shed() { this.data.copyWithin(ROW.husk * W * 4, 0, W * 4); for (let i = 0; i < NB; i++) this.data[(ROW.husk * W + i * 3) * 4 + 3] *= 1.04; this.husk.visible = true; this.spines.needsUpdate = true; }
  dispose() { this.holder.removeFromParent(); for (const m of this.holder.children) { m.geometry.dispose(); m.material.dispose(); } this.spines.dispose(); }
}
export { LOOK };
