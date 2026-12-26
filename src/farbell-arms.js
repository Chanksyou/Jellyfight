// The Farbell's great arms (farbell.js, stages 1 and 2): what the wet sand holds of it strikes up through the mirror. Up to six of them at once, dark wet glass with an ember running up inside.
//
// `Arms` is how they look and move, and knows nothing of the fight:
//   take(x, z, long)   one of them, still under the floor at (x, z); null if all are out. Its `swell` 0..1 lifts the water over it, `breaks()` sends it up, `sink()` takes it down again
//   arm.pose(yaw, e0, e1, e2, side)   which way it leans (rad, as rotation.y) and how steep it stands (rad; PI / 2 straight up, 0 flat, below 0 curling under) at its root, its middle and its end;
//                      `side`: how far its end is turned round from its root. arm.quick: how fast it follows (rad/s at the root; the end is much slower, so it arrives last)
//   arm.touches(P, body, out)   does any of it that is over the floor touch the jelly, where it is or where it has swept since the last frame?
// An arm is a chain that slides out through one hole in the floor, so it never cuts through it anywhere else. Every piece of it follows on a spring solved exactly, stepped at most 1/90 s at a time.
//
// What they do in the fight is farbell-attacks.js (`strike`).
//
// Three draws, and only while something is out: the arms, what the floor shows of them, and the water they break. Each pixel works out the sky it mirrors (coast-horizon.js); nothing takes a light.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { rng } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './coast-horizon.js';
import { hostile } from './vfx.js';

const { sin, cos, exp, min, max, sqrt, hypot, ceil, asin, PI } = Math, TAU = PI * 2, UP = PI / 2, clamp = (x) => max(0, min(1, x)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V();
export const MANY = 6; const N = 16, POOLS = 10;               // arms; points along one; how many places the water can be broken at once
const THICK = 0.06;                                           // m: half as thick as it is where it comes through, for one 1 m long
const DEEP = 0.07;                                           // m: how much of it stays under the floor when all of it is out
const thick = (m) => (1 - 0.8 * m) * (1 - smooth(0.93, 1, m) * 0.75);
const quad = (a, b, c, q) => { const p = 1 - q; return a * p * p + (2 * b - 0.5 * a - 0.5 * c) * 2 * p * q + c * q * q; };      // (through a, b and c at 0, a half and 1)

class Arm {
  constructor(i) {
    this.i = i; for (const n of ['el', 'ev', 'ya', 'yv', 'x', 'y', 'z', 'ox', 'oy', 'oz', 'nx', 'ny', 'nz', 'r']) this[n] = new Float32Array(N); this.at = V(); this.own = i * 2.399 % 1; this.t = i * 3.7; this.hide();
  }
  hide() { this.on = this.up = this.going = false; this.out = this.vout = this.swell = this.heat = this.hot = this.wet = 0; this.fresh = true; this.age = 9; this.idle = null; this.solid = 0; this.back = 0; }
  set(x, z, y0, long) { this.hide(); this.on = true; this.at.set(x, y0, z); this.long = long; this.quick = 26; this.stir = 0.12; this.roll = 0; this.pose(0, UP, UP, UP, 0); this.fresh = true; const R = THICK * sqrt(long); for (let j = 0; j < N; j++) this.r[j] = R * thick(j / (N - 1)); return this; }
  pose(yaw, e0, e1, e2, side = 0) { this.yaw = yaw; this.e0 = e0; this.e1 = e1; this.e2 = e2; this.side = side; if (this.fresh) { this.fresh = false; this.el.fill(e0); this.ya.fill(yaw); this.ev.fill(0); this.yv.fill(0); } }
  breaks() { if (this.up) return; this.up = true; this.going = false; this.age = 0; this.wet = 1; }
  sink() { if (this.back) { this.hide(); return; } this.up = false; this.going = true; this.swell = this.heat = this.solid = 0; this.idle = null; }
  tip(out) { return out.set(this.x[N - 1], this.y[N - 1], this.z[N - 1]); }
  // only its back shows, in loops, as it runs along just under the floor: its head at (x, z), going `yaw`; `k`: how much of it is out
  swims(x, z, yaw, k) { if (!this.up) { this.up = true; this.age = 0; this.wet = 1; } this.back = max(1e-3, k); this.at.x = x; this.at.z = z; this.yaw = yaw; }
  runs() {
    const dx = sin(this.yaw), dz = cos(this.yaw), ds = this.long / (N - 1) * 0.72; for (let j = 0; j < N; j++) { const s = j * ds, w = s * 17 + this.own * 6 - this.t * 7, off = 0.022 * sin(s * 9 + this.own * 20 - this.t * 5), on = this.back * smooth(0, 0.12, s) * smooth(this.long * 0.72, this.long * 0.45, s); this.x[j] = this.at.x - dx * s + dz * off; this.z[j] = this.at.z - dz * s - dx * off; this.y[j] = this.at.y - 0.075 + 0.13 * on * sin(w); this.nx[j] = dx * 0.3; this.ny[j] = -1; this.nz[j] = dz * 0.3; }
  }
  // on by h s. `slap(x, z, v)`: a piece of it hits the floor
  step(h, slap) {
    this.t += h; this.age += h; this.hot += (this.heat - this.hot) * (1 - exp(-12 * h)); this.wet = max(0.12, this.wet - 0.45 * h); if (this.back) { this.out = 1; this.runs(); return; }
    if (this.up || this.going) { const w = this.up ? 21 : 7, z = this.up ? 0.72 : 0.95, g = this.up ? 1 : -0.04, y = this.out - g, wd = w * sqrt(1 - z * z), e = exp(-z * w * h), c = cos(wd * h), s = sin(wd * h) / wd, v = this.vout; this.out = min(1.04, g + e * (y * c + (v + z * w * y) * s)); this.vout = e * (v * c - (z * w * v + w * w * y) * s); }
    if (this.going && this.out < 0.01) { this.hide(); return; }
    const L = this.long + DEEP, ds = L / (N - 1), s0 = -(1 - this.out) * L - 0.02 - DEEP, seen = max(0.05, L + s0), T = this.t, y0 = this.at.y, k = this.stir * (1 + 0.5 * this.hot), tremble = 0.05 * this.hot;
    // where each piece would go, and how it gets there: the end long after the root
    for (let j = 0; j < N; j++) {
      const u = j / (N - 1), s = s0 + (j + 0.5) * ds, q = clamp(s / seen), loose = q * q * k, w = this.quick * (1 - 0.66 * u), z = 0.62 - 0.14 * u, wd = w * sqrt(1 - z * z), e = exp(-z * w * h), c = cos(wd * h), sn = sin(wd * h) / wd;
      const el = quad(this.e0, this.e1, this.e2, q) + loose * (1.5 * sin(T * 1.9 + this.own * 9 - u * 4.5) + 0.9 * sin(T * 3.7 + this.own * 23 - u * 8)) + tremble * q * sin(T * 47 + u * 9), ya = this.yaw + this.side * q * q + loose * (1.7 * sin(T * 1.4 + this.own * 17 - u * 3.8) + 0.7 * sin(T * 3.1 + this.own * 5 - u * 7));
      let y = this.el[j] - el, v = this.ev[j]; this.el[j] = el + e * (y * c + (v + z * w * y) * sn); this.ev[j] = e * (v * c - (z * w * v + w * w * y) * sn); y = this.ya[j] - ya; v = this.yv[j]; this.ya[j] = ya + e * (y * c + (v + z * w * y) * sn); this.yv[j] = e * (v * c - (z * w * v + w * w * y) * sn);
    }
    // under the floor it lies straight below the hole, the way its root points, but always steep: one that lies flat would show where it ends
    const e0 = max(1.05, min(PI - 1.05, this.el[0])), a0 = this.ya[0]; let x = this.at.x + cos(e0) * sin(a0) * s0, y = y0 + sin(e0) * s0, z = this.at.z + cos(e0) * cos(a0) * s0;
    for (let j = 0; j < N; j++) {
      const s = s0 + (j + 0.5) * ds, b = smooth(-0.5 * ds, 0.09, s), el = mix(e0, this.el[j], b), ya = a0 + (this.ya[j] - a0) * b, ce = cos(el), se = sin(el), sa = sin(ya), ca = cos(ya), ro = this.roll * b, cr = cos(ro), sr = sin(ro); this.x[j] = x; this.y[j] = y; this.z[j] = z;
      this.nx[j] = se * sa * cr + ca * sr; this.ny[j] = -ce * cr; this.nz[j] = se * ca * cr - sa * sr;      // (the side its hooks are on: the way it bends over; `roll` turns that along the floor)
      x += ce * sa * ds; y += se * ds; z += ce * ca * ds; const low = y0 + this.r[min(N - 1, j + 1)] * 0.8; if (s > 0.05 && y < low) { if (this.ev[j] < -5 && j > 4) slap(this, x, z, -this.ev[j], j); if (this.ev[j] < 0) this.ev[j] *= -0.12; const was = this.y[j]; y = low; this.el[j] = asin(max(-1, min(1, (y - was) / ds))); }
    }
  }
  // the jelly's middle line against every piece of it over the floor, now and on its way here
  touches(P, body, out = _a, more = 0) {
    const lo = P.y + body.radius, hi = P.y + max(body.radius, body.height - body.radius), y0 = this.at.y; let far = 0; for (let j = 0; j < N; j++) far = max(far, hypot(this.x[j] - this.ox[j], this.y[j] - this.oy[j], this.z[j] - this.oz[j])); const steps = max(1, min(10, ceil(far / 0.03)));
    for (let i = steps; i > 0; i--) { const k = i / steps; for (let j = 0; j < N - 1; j++) for (let g = 0; g < 1; g += 0.5) { const x = mix(mix(this.ox[j], this.x[j], k), mix(this.ox[j + 1], this.x[j + 1], k), g), y = mix(mix(this.oy[j], this.y[j], k), mix(this.oy[j + 1], this.y[j + 1], k), g), z = mix(mix(this.oz[j], this.z[j], k), mix(this.oz[j + 1], this.z[j + 1], k), g); if (y < y0 - 0.01) continue; if (hypot(P.x - x, max(lo, min(hi, y)) - y, P.z - z) < this.r[j] + body.radius + more) { out.set(x, y, z); return true; } } }
    return false;
  }
}

// ------------------------------------------------------------------ how they look
const HEAD = `#include <common>\n#include <logdepthbuf_pars_vertex>\n${SHARED}`, PIXEL = `#include <common>\n#include <logdepthbuf_pars_fragment>\n${SHARED}${SKY}`, TAIL = '\ngl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n}', OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const CUPS = 21, cupAt = (m) => -Math.log(1 - 0.8 * m) * CUPS, atCup = (q) => (1 - exp(-q / CUPS)) / 0.8;      // its suckers stand as far apart as the arm is thick there
// position: round it (rad, 0 the side with the hooks), along it (0..1), how far out from its skin; aKind: 0 skin, 1 a hook (z: 1 its point), 2 its ragged back
const ARM_V = /* glsl */`${HEAD}
attribute float aKind, iOwn; uniform highp sampler2D uChain; uniform float uFloor; varying vec3 vW, vN, vX; varying vec4 vAt, vHow; varying float vKind;
vec4 joint(int i, int row) { return texelFetch(uChain, ivec2(clamp(i, 0, ${N - 1}), row), 0); }
void main() {
  int own = int(iOwn + 0.5) * 2; float m = position.y, a = position.x, t = m * ${(N - 1).toFixed(1)}; int i = min(int(t), ${N - 2}); float k = t - float(i), k2 = k * k, k3 = k2 * k; vec4 p0 = joint(i - 1, own), p1 = joint(i, own), p2 = joint(i + 1, own), p3 = joint(i + 2, own); if (i == 0) p0.xyz = 2.0 * p1.xyz - p2.xyz; if (i == ${N - 2}) p3.xyz = 2.0 * p2.xyz - p1.xyz;
  vec3 at = 0.5 * (2.0 * p1.xyz + (p2.xyz - p0.xyz) * k + (2.0 * p0.xyz - 5.0 * p1.xyz + 4.0 * p2.xyz - p3.xyz) * k2 + (3.0 * p1.xyz - p0.xyz - 3.0 * p2.xyz + p3.xyz) * k3), way = normalize((p2.xyz - p0.xyz) + 2.0 * (2.0 * p0.xyz - 5.0 * p1.xyz + 4.0 * p2.xyz - p3.xyz) * k + 3.0 * (3.0 * p1.xyz - p0.xyz - 3.0 * p2.xyz + p3.xyz) * k2 + vec3(0.0, 1e-6, 0.0));
  vec3 n = mix(joint(i, own + 1).xyz, joint(i + 1, own + 1).xyz, k); n = normalize(n - way * dot(n, way)); vec3 side = cross(way, n); vHow = texelFetch(uChain, ivec2(${N}, own), 0); float thick = mix(p1.w, p2.w, k), seed = vHow.z;
  vec3 out_ = n * cos(a) + side * sin(a); vec4 lump = texture2D(uNoise, vec2(m * 1.7 + seed, a * 0.15915)); float in_ = smoothstep(0.75, 0.2, abs(a)); vKind = aKind; vX = way; vN = out_;
  float r = thick * (1.0 + 0.34 * (lump.r - 0.5) + 0.05 * sin(m * 95.0 + lump.g * 5.0) - 0.16 * in_); r *= 1.0 + 0.1 * vHow.x * sin(m * 16.0 - uT * 9.0);      // (it swallows upward as it winds up)
  if (aKind < 0.5) { r *= smoothstep(1.0, 0.985, m); vW = at + out_ * r; }
  else if (aKind < 1.5) { float up = position.z, long_ = thick * (1.05 + 0.5 * fract(m * 57.3)) + 0.004; vW = at + out_ * (r * 0.8 + long_ * up * 0.8) - way * long_ * (0.75 * up * up - 0.2 * up); vN = normalize(out_ + (up < 0.5 ? out_ * 0.2 : -way)); }
  else { float torn = 0.45 + 1.1 * texture2D(uNoise, vec2(m * 4.3 + seed, 0.37)).g; vW = at + out_ * (r * 0.9 + position.z * thick * 0.95 * torn) + (side * sin(m * 23.0 + uT * 2.3 + seed * 9.0) * 0.5 - way * 0.6) * thick * position.z * torn; vN = normalize(side + out_ * 0.3); }
  vAt = vec4(a, m, position.z, vW.y - uFloor);
#ifdef MIRRORED
  { vec2 q = vW.xz * 7.0 + uT * vec2(0.5, -0.4); vW.xz += vec2(sin(q.y * 2.1 + vAt.w * 31.0), cos(q.x * 1.7 + vAt.w * 23.0)) * 0.012 * smoothstep(0.0, 0.4, vAt.w); }
  vec4 mvPosition = viewMatrix * vec4(vW.x, uFloor - 0.003 - max(vAt.w, 0.0), vW.z, 1.0);
#else
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);
#endif
${TAIL}`;
const ARM_F = /* glsl */`${PIXEL}
varying vec3 vW, vN, vX; varying vec4 vAt, vHow; varying float vKind; uniform float uFloor; uniform vec3 uHot, uArmDark, uArmSkin, uFoam; uniform vec4 uArmLook;      // vHow: how hot, how wet, its own number; uArmLook: the light on its skin, the dawn on its rim, the ember in it, how much it glistens
void main() {
  #include <logdepthbuf_fragment>
  float a = vAt.x, m = vAt.y, high = vAt.w, seed = vHow.z; if (high < -0.004) discard;
#ifdef MIRRORED
  vec3 from = vec3(cameraPosition.x, 2.0 * uFloor - cameraPosition.y, cameraPosition.z);      // (in the floor it is seen as from under it)
#else
  vec3 from = cameraPosition;
#endif
  vec3 eye = from - vW; float far = length(eye); vec3 v = eye / far;
#ifndef MIRRORED
  // it thins between the camera and the jelly, and right before the camera
  { vec3 j = uJ + vec3(0.0, 0.05, 0.0), e = cameraPosition - j; float l = length(e), k = clamp(dot(vW - j, e) / (l * l), 0.0, 1.0), open = max(smoothstep(0.05, 0.13, distance(vW, j + e * k)), smoothstep(0.12, 0.05, k * l)) * smoothstep(0.1, 0.34, far); if (open < 0.99 && open < 0.25 + 0.75 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }
#endif
#ifdef MIRRORED
  if (dot(vN, v) < 0.0) discard;      // (nothing there hides its far side)
#endif
  vec4 skin = texture2D(uNoise, vec2(m * 3.1 + seed, a * 0.31830)), fine = texture2D(uNoise, vec2(m * 11.0 + seed * 3.0, a * 0.95493)), run = texture2D(uNoise, vec2(a * 0.63662 + seed, high * 1.3 + uT * 0.55 + skin.g * 0.2));
  vec3 n = normalize(vN), way = normalize(vX), side = normalize(cross(way, n) + 1e-5); float pit = 0.0, lip = 0.0, cup = 0.0;
  if (vKind < 0.5) {
    // two rows of suckers, each round a dark hole with the ember in it
    float q = -log(1.0 - 0.8 * m) * ${CUPS.toFixed(1)}; vec2 c = vec2((abs(a) - 0.44) / 0.4, 0.0); q += step(a, 0.0) * 0.5; c.y = (fract(q) - 0.5) * 2.1; float r = length(c); cup = smoothstep(1.05, 0.9, r) * step(abs(a), 0.95) * smoothstep(0.985, 0.95, m); pit = smoothstep(0.62, 0.36, r) * cup; lip = exp(-pow2((r - 0.72) * 6.5)) * cup;
    n = normalize(n + (side * (skin.r - 0.5) * 0.9 + way * (skin.b - 0.5) * 0.8 + side * (fine.r - 0.5) * 0.5 + way * (fine.g - 0.5) * 0.5) * (1.0 - 0.7 * cup) + (side * c.x * sign(a) + way * c.y) * cup * (r > 0.72 ? 0.7 : -0.9) * smoothstep(0.1, 0.4, r)); }
  else if (vKind > 1.5) { float edge = vAt.z + 0.75 * (skin.g - 0.5) + 0.5 * (fine.b - 0.5); if (edge > 0.62) discard; if (dot(n, v) < 0.0) n = -n; n = normalize(n + way * (fine.r - 0.5)); }
  float nv = clamp(dot(n, v), 0.0, 1.0), rim = pow(1.0 - nv, 3.0), dawn = pow2(towardSun(normalize(-v.xz + 1e-5))), low = 1.0 - 0.75 * smoothstep(0.35, 0.0, high) * smoothstep(0.4, -0.6, n.y);
  // its skin, by the sky over it and the light under the horizon; then the wet on that
  float light = max(0.0, dot(n, normalize(vec3(uSunWay.x, 0.28, uSunWay.y)))); vec3 col = mix(uArmDark, uArmSkin, clamp(0.25 + 1.1 * (skin.r - 0.4) + 0.4 * (fine.g - 0.5) + 0.7 * lip, 0.0, 1.0)) * (uSky * (0.35 + 0.65 * n.y) * 1.1 + uUnder * 0.25 + (uApricot * 0.75 + uRose * 0.35) * light * 0.9) * uArmLook.x * low;
  vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.015; r = normalize(r); float gleam = (0.045 + 0.75 * rim) * mix(0.55, 1.2, smoothstep(0.35, 0.65, run.r)) * uArmLook.w; col = mix(col, skyAt(r), clamp(gleam, 0.0, 0.85) * low * (1.0 - 0.8 * pit)); col += mix(uSky * 0.6, uApricot * 1.1 + uRose * 0.5, 0.25 + 0.75 * dawn) * pow(1.0 - nv, 4.0) * uArmLook.y * low * (vKind < 0.5 ? 1.0 : 0.12); if (vKind > 1.5) col *= 0.6;
  col += (uApricot * 0.8 + uSky * 0.4) * pow(max(0.0, dot(r, normalize(vec3(uSunWay.x, 0.2, uSunWay.y)))), 40.0) * uArmLook.w * 0.9; col += uFoam * uSky * smoothstep(0.62, 0.8, run.g * 0.7 + run.b * 0.3 + 0.12 * vHow.y) * vHow.y * 0.8;
  col += uJellyColor * uJellyLight * 0.10 * max(0.0, dot(n, normalize(uJ + vec3(0.0, 0.05, 0.0) - vW))) / (dot(uJ - vW, uJ - vW) + 0.03);
  // the ember: deep in the glass, brightest where you look straight into it, going up it in long slow gulps; threads of it under the skin, and one in every sucker
  float gulp = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(m * 13.0 - uT * (2.2 + 7.0 * vHow.x) + seed * 20.0), 2.0), vein = smoothstep(0.042, 0.0, abs(skin.a * 0.7 + fine.r * 0.3 - 0.5)), hot = (0.13 + vHow.x) * uArmLook.z;
  if (vKind < 0.5) { col *= 1.0 - 0.85 * pit; col += uHot * hot * gulp * (0.035 * pow(nv, 3.0) + 0.95 * vein * (0.2 + 0.8 * nv) * (1.0 - cup) + 1.3 * pit + 0.05 * lip); } else if (vKind < 1.5) col = col * 0.5 + (uApricot * 0.5 + uSky * 0.3) * 0.35 * vAt.z * dawn + uHot * hot * 0.35 * (1.0 - vAt.z); else col += uHot * hot * 0.3 * smoothstep(0.55, 0.0, vAt.z) * gulp;
  { float wade = smoothstep(0.05, 0.0, high + 0.035 * (run.b - 0.5)); col = mix(col, uFoam * (uSky * 0.8 + uApricot * 0.12), wade * (0.25 + 0.6 * smoothstep(0.42, 0.6, fine.b))); }
  col = mix(col, hazeOf(-v), hazeAt(far) * 0.6);
#ifdef MIRRORED
  vec2 on = from.xz - v.xz * far * (uFloor - from.y) / max(1e-3, vW.y - from.y); float show = (0.3 + 0.7 * pow(1.0 - clamp(-v.y, 0.0, 1.0), 2.2)) * smoothstep(0.24, 0.42, texture2D(uNoise, on * vec2(1.7, 5.0) + uT * 0.013).g * 0.6 + texture2D(uNoise, on * 9.0 - uT * 0.02).r * 0.4 + 0.12 - 0.16 * smoothstep(0.1, 1.0, high)) * 0.94;
  gl_FragColor = vec4(col, 1.0);${OUT}gl_FragColor *= show;
#else
  gl_FragColor = vec4(col, 1.0);${OUT}
#endif
}`;

// the water one breaks: it heaves, is thrown up in a torn crown, and lies white round what stands in it. iAt: where, how wide (m), how long since it broke (s; below 0: not yet); iHow: how far it is heaved up (0..1), how strong the crown is, how much still churns there, its own number; iWay: which way it goes, and how fast (a bow wave)
const POOL_V = /* glsl */`${HEAD}
attribute vec4 iAt, iHow; attribute vec3 iWay; uniform float uFloor; varying vec3 vW, vN; varying vec4 vHow; varying vec3 vAt;
const float SKIRT = 0.4;
vec3 put(float a, float t, out float up) {
  float wide = iAt.z, age = iAt.w, c = max(age, 0.0), seed = iHow.w; vec2 d = vec2(sin(a), cos(a)); vec4 n = texture2D(uNoise, d * 0.21 + seed * 3.1), f = texture2D(uNoise, d * 0.9 + seed * 7.7 + age * 0.05);
  float heave = iHow.x, along = dot(d, iWay.xy); up = clamp((t - SKIRT) / (1.0 - SKIRT), 0.0, 1.0);
  // heaved up: a blister of it, shaking
  float r0 = t * wide * 1.9 * (1.0 + 0.25 * (n.r - 0.5)), y0 = wide * 1.15 * heave * pow(max(0.0, 1.0 - t * t), 1.6) * (1.0 + 0.5 * (f.r - 0.5) * t + 0.05 * sin(uT * 31.0 + a * 3.0));
  // thrown: the skirt runs out over the floor, the crown goes up and out, and falls
  float k = iHow.y, tall = max(0.0, 2.9 * c - 4.4 * c * c) * (0.55 + 0.95 * n.g + 0.5 * (f.g - 0.5)), r1 = wide * (0.72 + 1.15 * smoothstep(0.0, 0.2, t) * (0.5 + min(1.0, c * 2.5))), y1 = 0.0; if (t > 0.3) { r1 = wide * 0.86 + (0.35 * wide + 0.55 * c) * k * pow(up, 1.4) * (0.8 + 0.7 * f.b); y1 = tall * k * wide * 7.0 * up; }
  float broke = smoothstep(-0.02, 0.05, age), r = mix(r0, r1, broke), y = mix(y0, y1, broke);
  // a bow wave: heaped in front, drawn out behind
  if (iWay.z > 0.0) { float w = iWay.z; r = t * wide * (1.25 - 0.25 * along + 1.6 * smoothstep(0.0, -1.0, along)) * (1.0 + 0.3 * (f.r - 0.5)); y = w * wide * (0.62 * exp(-pow2((t - 0.6) * (t > 0.6 ? 4.6 : 2.6))) * smoothstep(-0.7, 0.8, along) + 0.13 * exp(-pow2((t - 0.62) * 5.0))) * (0.7 + 0.45 * n.g + 0.4 * f.g) * smoothstep(1.0, 0.86, t); up = exp(-pow2((t - 0.63) * 5.5)) * smoothstep(-0.6, 0.5, along); }
  return vec3(iAt.x + d.x * r, uFloor + 0.0035 + y, iAt.y + d.y * r);
}
void main() {
  float u, a = position.x, t = position.y; vW = put(a, t, u); vAt = vec3(a, t, u); float q; vec3 e = put(a + 0.1, t, q) - put(a - 0.1, t, q), g = put(a, min(1.0, t + 0.06), q) - put(a, max(0.0, t - 0.06), q); vN = normalize(cross(g, e) + vec3(0.0, 1e-6, 0.0)); vHow = vec4(iHow.xyz, iAt.w); if (iWay.z > 0.0) vHow.y = -iWay.z;
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);${TAIL}`;
const POOL_F = /* glsl */`${PIXEL}
varying vec3 vW, vN; varying vec4 vHow; varying vec3 vAt; uniform vec3 uTintA, uTintB, uFoam, uHot; uniform float uFloor;
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vW; float far = length(eye), a = vAt.x, t = vAt.y, up = vAt.z, age = vHow.w, bow = max(0.0, -vHow.y); vec3 v = eye / far, n = normalize(vN); if (dot(n, v) < 0.0) n = -n;
  vec4 s1 = texture2D(uNoise, vec2(a * 0.31831 + vHow.w * 0.1, up * 0.34 - age * 0.5)), s2 = texture2D(uNoise, vec2(a * 0.95493, up * 0.9 - age * 0.8)), w = texture2D(uNoise, vW.xz * 2.7 + uT * 0.02), w2 = texture2D(uNoise, vW.xz * 8.0 - uT * 0.03); if (bow > 0.0 || age < 0.0) { s1 = w; s2 = texture2D(uNoise, vW.xz * 5.0 + 0.4 - uT * 0.05); } float white, foam = min(abs(w.r + 0.4 * (w2.g - 0.5) - 0.5), abs(w2.r - 0.5) * 1.2);
  if (bow > 0.0) { white = max(smoothstep(0.78, 1.0, up + 0.8 * (w2.g - 0.5)) * 0.75, smoothstep(0.05, 0.01, foam) * (0.12 + 0.5 * up)); if (vW.y < uFloor + 0.012 && foam > 0.07) discard; }
  else if (age < 0.0) { white = 0.35 * smoothstep(0.55, 0.9, t) * smoothstep(0.5, 0.62, w2.g); if (t > 0.86 + 0.25 * (w.r - 0.5)) discard; }
  else if (t > 0.205 && t < 0.395) discard;      // (between what lies there and what flies up there is nothing)
  else if (t > 0.3) { float torn = s1.g * 0.55 + s2.r * 0.45, gone = smoothstep(0.0, 0.62, age); if (torn < 0.2 + 0.26 * up + 0.42 * gone || vW.y < uFloor + 0.002) discard; white = smoothstep(0.35, 0.65, s2.g * 0.6 + 0.45 * up + 0.3 * gone); }
  else { white = smoothstep(0.11, 0.02, foam); if (white * vHow.z < 0.22 + 0.7 * smoothstep(0.05, 0.2, t)) discard; }
  n = normalize(n + vec3(s1.r - 0.5, 0.3 * (s2.b - 0.5), s2.g - 0.5) * 0.45); float nv = abs(dot(n, v)), st = clamp(0.4 + 1.3 * (s1.r - 0.5) + 0.7 * (s2.g - 0.5), 0.0, 1.0); vec3 d = normalize(refract(-v, n, 0.86) + 1e-5), sky = skyAt(vec3(d.x, abs(d.y) + 0.01, d.z)), r = reflect(-v, n); r.y = abs(r.y) + 0.01;
  float dome = age < 0.0 ? 0.7 : bow > 0.0 ? 0.35 : 0.0; vec3 col = mix(sky * mix(uTintA, uTintB, st) * (0.7 + 0.8 * st), uTintA * uSky * 0.4, dome * 0.85) + skyAt(normalize(r)) * (0.12 + 0.88 * pow(1.0 - nv, 2.6)) * (0.6 + 0.4 * dome); col = mix(col, uFoam * (uSky * 0.85 + uApricot * 0.3 * towardSun(normalize(-v.xz + 1e-5)) + 0.01), clamp(white, 0.0, 1.0) * 0.85);
  if (age < 0.0) col += uHot * vHow.x * vHow.x * 0.22 * pow2(max(0.0, 1.0 - t * 1.25)) * (0.5 + s2.g);      // (what comes, seen through it)
  gl_FragColor = vec4(mix(col, hazeOf(-v), hazeAt(far) * 0.6), 1.0);${OUT}}`;

function armShape(sides, rings, extras) {
  const at = [], kind = [], ix = [], put = (a, m, z, k) => { at.push(a, m, z); kind.push(k); return kind.length - 1; };
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= sides; i++) { put((i / sides - 0.5) * TAU, j / rings, 0, 0); if (i && j) { const k = kind.length - 1, o = k - sides - 1; ix.push(o - 1, o, k - 1, k - 1, o, k); } }
  if (extras) {
    const random = rng(311); for (let q = 1; q < cupAt(0.97); q += random() < 0.2 ? 5 : 4) for (const s of [-1, 1]) { const m = atCup(q + (s < 0 ? 0 : 1.5)), dm = 0.35 * (1 - 0.8 * m) / (0.8 * CUPS), a = s * (0.9 + 0.12 * random()), b = [put(a - 0.2, m, 0, 1), put(a + 0.2, m, 0, 1), put(a, m + dm * 1.3, 0, 1)], e = put(a, m, 1, 1); ix.push(b[0], b[1], e, b[1], b[2], e, b[2], b[0], e); }
    for (const a of [PI * 0.93, -PI * 0.62]) { let was = null; for (let j = 0; j <= 14; j++) { const m = 0.04 + 0.86 * j / 14, p = [put(a, m, 0, 2), put(a, m, 1, 2)]; if (was) ix.push(was[0], was[1], p[0], p[0], was[1], p[1]); was = p; } }
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1)); g.setAttribute('iOwn', new THREE.InstancedBufferAttribute(new Float32Array(MANY), 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix); g.instanceCount = 0; return g;
}
function poolShape() {
  const at = [], ix = [], rows = [0, 0.2, 0.4, 0.6, 0.8, 1], across = 18; rows.forEach((t, j) => { for (let i = 0; i <= across; i++) { at.push(i / across * TAU, t, 0); if (i && j) { const k = at.length / 3 - 1, o = k - across - 1; ix.push(o - 1, k - 1, o, o, k - 1, k); } } });
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); for (const [n, w] of [['iAt', 4], ['iHow', 4], ['iWay', 3]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(POOLS * w), w).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; return g;
}

export class Arms {
  constructor(coast) {
    this.coast = coast; const c = (n, d) => ({ value: lit(n, d) }); this.all = Array.from({ length: MANY }, (_, i) => new Arm(i)); this.data = new Float32Array((N + 1) * MANY * 2 * 4); const tex = this.tex = new THREE.DataTexture(this.data, N + 1, MANY * 2, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    const U = this.uniforms = { ...coast.uniforms, uChain: { value: tex }, uFloor: { value: 0 }, uHot: { value: new THREE.Color(hostile('farbell')).convertSRGBToLinear() }, uArmDark: c('farbell-arm-dark', '#0d1220'), uArmSkin: c('farbell-arm-skin', '#3a3f55'), uArmLook: { value: new THREE.Vector4(...LOOK.nums('farbell-arm-look', [1, 1, 1, 1])) }, uTintA: c('farbell-arm-water', '#33515f'), uTintB: c('farbell-arm-water-lit', '#a9c4cc') };
    this.pools = Array.from({ length: POOLS }, () => ({ on: false, x: 0, z: 0, wide: 0.1, age: 0, heave: 0, crown: 0, churn: 0, seed: 0, dx: 0, dz: 1, bow: 0, by: null })); this.drips = LOOK.list('farbell-spray', ['#b9cfd8', '#7e98a8', '#dfeaee']);
    this.holder = new THREE.Group(); this.holder.name = 'the Farbell\'s arms'; coast.root.add(this.holder); this.holder.visible = false;
    const put = (name, g, order, vertexShader, fragmentShader, more) => { const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms: U, side: THREE.DoubleSide, ...more })); o.name = name; o.renderOrder = order; o.frustumCulled = false; o.userData.noCollide = o.userData.noCameraFade = true; this.holder.add(o); return o; };
    this.arms = put('the Farbell\'s arms', armShape(10, 26, true), 0, ARM_V, ARM_F); this.mirrored = put('the Farbell\'s arms in the floor', armShape(6, 15, false), -1, ARM_V, ARM_F, { defines: { MIRRORED: 1 }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, depthFunc: THREE.GreaterDepth });
    this.water = put('the Farbell\'s arms\' water', poolShape(), 0.1, POOL_V, POOL_F); this.floor = 0; this.slap = (...a) => this.slapped?.(...a);
  }
  clear() { for (const a of this.all) a.hide(); for (const p of this.pools) p.on = false; this.draw(); this.holder.visible = false; }
  take(x, z, long = 1) { const a = this.all.find((q) => !q.on); if (!a) return null; a.set(x, z, this.floor, long); a.pool = this.pool(x, z, THICK * sqrt(long) * 1.5, a); return a; }
  // the water at (x, z): `by`, an arm that breaks it, or nothing: then it is thrown up at once
  pool(x, z, wide, by = null, crown = 1) { let p = this.pools.find((q) => !q.on); if (!p) p = this.pools.reduce((b, q) => (q.by ? b : !b || q.age > b.age ? q : b), null) || this.pools[0]; Object.assign(p, { on: true, x, z, wide, by, crown, age: by ? -1 : 0, heave: 0, churn: by ? 0 : 1, seed: Math.random(), dx: 0, dz: 1, bow: 0 }); return p; }
  update(dt, fx) {
    let any = false; const n = max(1, ceil(dt * 90 - 1e-6)), h = dt / n;
    for (const a of this.all) {
      if (!a.on) continue; any = true; if (!a.up && !a.going) continue;
      const first = a.age <= 0, was = () => { a.ox.set(a.x); a.oy.set(a.y); a.oz.set(a.z); }; if (!first) was(); for (let k = 0; k < n && a.on; k++) a.step(h, this.slap); if (first) was(); if (!a.on) continue;
      // it runs with water, and lets it fall
      if (fx && Math.random() < dt * (4 + 46 * max(0, a.wet - 0.2)) * a.long) { const j = 2 + (Math.random() * (N - 3) | 0); if (a.y[j] > this.floor + 0.06) fx.burst(_b.set(a.x[j], a.y[j] - a.r[j], a.z[j]), this.drips, 1, 0.0045, 0.12, this.floor); }
    }
    for (const p of this.pools) {
      if (!p.on) continue; any = true; const a = p.by;
      if (!a) { if (!p.bow) { p.age += dt; p.churn -= dt * 1.1; if (p.age > 0.75 && p.churn <= 0) p.on = false; } }
      else if (!a.on || a.pool !== p) { p.by = null; p.age = max(p.age, 0.7); p.churn = max(p.churn, 0.6); }
      else { p.x = a.at.x; p.z = a.at.z; if (a.up && p.age < 0) p.age = 0; if (p.age < 0) p.heave = a.swell; else { p.age += dt; p.churn += ((a.going ? 1 : 0.35 + 0.65 * exp(-1.5 * p.age)) - p.churn) * (1 - exp(-8 * dt)); } }
    }
    this.holder.visible = any; if (any) this.draw();
  }
  draw() {
    const D = this.data; let n = 0; this.uniforms.uFloor.value = this.floor; const own = this.arms.geometry.attributes.iOwn, own2 = this.mirrored.geometry.attributes.iOwn;
    for (const a of this.all) { if (!a.on || a.out <= 0) continue; own.array[n] = own2.array[n] = a.i; n++; const o = a.i * 2 * (N + 1) * 4, q = o + (N + 1) * 4; for (let j = 0; j < N; j++) { const k = j * 4; D[o + k] = a.x[j]; D[o + k + 1] = a.y[j]; D[o + k + 2] = a.z[j]; D[o + k + 3] = a.r[j]; D[q + k] = a.nx[j]; D[q + k + 1] = a.ny[j]; D[q + k + 2] = a.nz[j]; } D[o + N * 4] = a.hot; D[o + N * 4 + 1] = a.wet; D[o + N * 4 + 2] = a.own; }
    this.tex.needsUpdate = own.needsUpdate = own2.needsUpdate = true; this.arms.geometry.instanceCount = this.mirrored.geometry.instanceCount = n; this.arms.visible = this.mirrored.visible = n > 0; const { iAt, iHow, iWay } = this.water.geometry.attributes; let w = 0;
    for (const p of this.pools) if (p.on && (p.bow ? p.bow > 0.02 : p.age >= 0 || p.heave > 0.01)) { iAt.setXYZW(w, p.x, p.z, p.wide, p.age); iHow.setXYZW(w, p.heave, p.crown, p.churn, p.seed); iWay.setXYZ(w, p.dx, p.dz, p.bow); w++; } iAt.needsUpdate = iHow.needsUpdate = iWay.needsUpdate = true; this.water.geometry.instanceCount = w; this.water.visible = w > 0;
  }
  // (all of it in sight, so that its shaders are built with the rest)
  warm() { for (const m of [this.arms, this.mirrored, this.water]) { m.geometry.instanceCount = 1; m.visible = true; } this.holder.visible = true; }
}
