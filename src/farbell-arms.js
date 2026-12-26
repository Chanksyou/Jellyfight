// The Farbell's great arms (farbell.js, stages 1 and 2): what the wet sand holds of it strikes up through the mirror. Up to six of them at once. They are the arms of the great one under the glass (farbell-model.js `Great`): the same wet black skin, thin ember bands, lit cracks along them and a long horn hook.
//
// `Arms` is how they look and move, and knows nothing of the fight:
//   take(x, z, long)   one of them, still under the floor at (x, z); null if all are out. Its `swell` 0..1 lifts the water over it, `breaks()` sends it up, `sink()` takes it down again
//   arm.pose(yaw, e0, e1, e2, side)   which way it leans (rad, as rotation.y) and how steep it stands (rad; PI / 2 straight up, 0 flat, below 0 curling under) at its root, its middle and its end;
//                      `side`: how far its end is turned round from its root. arm.hook: how far its claw curls over, on top of that (rad). arm.quick: how fast it follows (rad/s at the root; the end is much slower, so it arrives last)
//   splash(p, n, size, speed)   drops of water thrown up from p
//   arm.touches(P, body, out)   does any of it that is over the floor touch the jelly, where it is or where it has swept since the last frame?
// An arm is a chain that slides out through one hole in the floor, so it never cuts through it anywhere else. Every piece of it follows on a spring solved exactly, stepped at most 1/90 s at a time.
//
// What they do in the fight is farbell-attacks.js (`strike`).
//
// Four draws, and only while something is out: the arms, what the floor shows of them, the water they break, and the drops of it. Each pixel works out the sky it mirrors (coast-horizon.js); nothing takes a light.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './coast-horizon.js';
import { hostile } from './vfx.js';

const { sin, cos, exp, min, max, sqrt, hypot, ceil, asin, PI } = Math, TAU = PI * 2, UP = PI / 2, clamp = (x) => max(0, min(1, x)), mix = (a, b, k) => a + (b - a) * k, smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const wrap = (a) => a - TAU * Math.round(a / TAU), V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V();
export const MANY = 6; const N = 16, POOLS = 10;               // arms; points along one; how many places the water can be broken at once
const THICK = 0.06;                                           // m: half as thick as it is where it comes through, for one 1 m long
const DEEP = 0.07;                                           // m: how much of it stays under the floor when all of it is out
const CLAW = 0.74, DROPS = 160, FALLS = 3.2;                   // where along it the horn begins; drops in the air at once, and how hard they fall (m/s2)
const thick = (m) => (0.70 * (1 - m) ** 1.15 + 0.30 * (1 - 0.55 * m)) * (1 - 0.88 * smooth(CLAW + 0.04, 1, m));      // (as the great one's are)
const quad = (a, b, c, q) => { const p = 1 - q; return a * p * p + (2 * b - 0.5 * a - 0.5 * c) * 2 * p * q + c * q * q; };      // (through a, b and c at 0, a half and 1)

class Arm {
  constructor(i) {
    this.i = i; for (const n of ['el', 'ev', 'ya', 'yv', 'x', 'y', 'z', 'ox', 'oy', 'oz', 'nx', 'ny', 'nz', 'r']) this[n] = new Float32Array(N); this.at = V(); this.own = i * 2.399 % 1; this.t = i * 3.7; this.hide();
  }
  hide() { this.on = this.up = this.going = false; this.out = this.vout = this.swell = this.heat = this.hot = this.wet = 0; this.fresh = true; this.age = 9; this.idle = null; this.solid = 0; this.back = 0; this.by = 0; }
  set(x, z, y0, long) { this.hide(); this.on = true; this.at.set(x, y0, z); this.long = long; this.quick = 26; this.stir = 0.12; this.roll = 0; this.hook = 1.2; this.pose(0, UP, UP, UP, 0); this.fresh = true; const R = THICK * sqrt(long); for (let j = 0; j < N; j++) this.r[j] = R * thick(j / (N - 1)); return this; }
  // (the short way round; and the first time it is bent like that already, under the floor)
  pose(yaw, e0, e1, e2, side = 0) { this.yaw = this.fresh ? yaw : this.yaw + wrap(yaw - this.yaw); this.e0 = e0; this.e1 = e1; this.e2 = e2; this.side = side; if (this.fresh) { this.fresh = false; for (let j = 0; j < N; j++) { const q = j / (N - 1); this.el[j] = this.bend(q); this.ya[j] = yaw + side * q * q; } this.ev.fill(0); this.yv.fill(0); } }
  bend(q) { return quad(this.e0, this.e1, this.e2, q) - this.hook * smooth(0.66, 0.96, q); }
  breaks() { if (this.up) return; this.up = true; this.going = false; this.age = 0; this.wet = 1; }
  sink() { if (this.back) { this.hide(); return; } this.up = false; this.going = true; this.swell = this.heat = this.solid = 0; this.idle = null; }
  tip(out) { return out.set(this.x[N - 1], this.y[N - 1], this.z[N - 1]); }
  // only its back shows, in loops, as it runs along just under the floor: its head at (x, z), going `yaw`; `k`: how much of it is out
  swims(x, z, yaw, k) { if (!this.up) { this.up = true; this.age = 0; this.wet = 1; } this.back = max(1e-3, k); this.at.x = x; this.at.z = z; this.yaw = yaw; }
  runs() {
    const dx = sin(this.yaw), dz = cos(this.yaw), ds = this.long / (N - 1) * 0.72; for (let j = 0; j < N; j++) { const s = j * ds, w = s * 10.5 + this.own * 6 - this.t * 6, off = 0.022 * sin(s * 9 + this.own * 20 - this.t * 5), on = this.back * smooth(0, 0.12, s) * smooth(this.long * 0.72, this.long * 0.45, s); this.x[j] = this.at.x - dx * s + dz * off; this.z[j] = this.at.z - dz * s - dx * off; this.y[j] = this.at.y - 0.085 + 0.105 * on * sin(w); this.nx[j] = dx * 0.3; this.ny[j] = -1; this.nz[j] = dz * 0.3; }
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
      const el = this.bend(q) + loose * (1.5 * sin(T * 1.9 + this.own * 9 - u * 4.5) + 0.9 * sin(T * 3.7 + this.own * 23 - u * 8)) + tremble * q * sin(T * 47 + u * 9), ya = this.yaw + this.side * q * q + loose * (1.7 * sin(T * 1.4 + this.own * 17 - u * 3.8) + 0.7 * sin(T * 3.1 + this.own * 5 - u * 7));
      let y = this.el[j] - el, v = this.ev[j]; this.el[j] = el + e * (y * c + (v + z * w * y) * sn); this.ev[j] = e * (v * c - (z * w * v + w * w * y) * sn); y = this.ya[j] - ya; v = this.yv[j]; this.ya[j] = ya + e * (y * c + (v + z * w * y) * sn); this.yv[j] = e * (v * c - (z * w * v + w * w * y) * sn);
    }
    // under the floor it lies straight below the hole, the way its root points, but always steep: one that lies flat would show where it ends
    const e0 = max(1.05, min(PI - 1.05, this.el[0])), a0 = this.ya[0]; let x = this.at.x + cos(e0) * sin(a0) * s0, y = y0 + sin(e0) * s0, z = this.at.z + cos(e0) * cos(a0) * s0;
    for (let j = 0; j < N; j++) {
      const s = s0 + (j + 0.5) * ds, b = smooth(-0.6 * ds, 0.13, s), el = mix(e0, this.el[j], b), ya = a0 + (this.ya[j] - a0) * b, ce = cos(el), se = sin(el), sa = sin(ya), ca = cos(ya), ro = this.roll * b, cr = cos(ro), sr = sin(ro); this.x[j] = x; this.y[j] = y; this.z[j] = z;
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
// position: round it (rad, 0 the side it bends to), along it (0..1)
const ARM_V = /* glsl */`${HEAD}
attribute float iOwn; uniform highp sampler2D uChain; uniform float uFloor; varying vec3 vW, vN, vX; varying vec4 vAt, vHow;
vec4 joint(int i, int row) { return texelFetch(uChain, ivec2(clamp(i, 0, ${N - 1}), row), 0); }
void main() {
  int own = int(iOwn + 0.5) * 2; float m = position.y, a = position.x, t = m * ${(N - 1).toFixed(1)}; int i = min(int(t), ${N - 2}); float k = t - float(i), k2 = k * k, k3 = k2 * k; vec4 p0 = joint(i - 1, own), p1 = joint(i, own), p2 = joint(i + 1, own), p3 = joint(i + 2, own); if (i == 0) p0.xyz = 2.0 * p1.xyz - p2.xyz; if (i == ${N - 2}) p3.xyz = 2.0 * p2.xyz - p1.xyz;
  vec3 at = 0.5 * (2.0 * p1.xyz + (p2.xyz - p0.xyz) * k + (2.0 * p0.xyz - 5.0 * p1.xyz + 4.0 * p2.xyz - p3.xyz) * k2 + (3.0 * p1.xyz - p0.xyz - 3.0 * p2.xyz + p3.xyz) * k3), way = normalize((p2.xyz - p0.xyz) + 2.0 * (2.0 * p0.xyz - 5.0 * p1.xyz + 4.0 * p2.xyz - p3.xyz) * k + 3.0 * (3.0 * p1.xyz - p0.xyz - 3.0 * p2.xyz + p3.xyz) * k2 + vec3(0.0, 1e-6, 0.0));
  vec3 n = mix(joint(i, own + 1).xyz, joint(i + 1, own + 1).xyz, k); n = normalize(n - way * dot(n, way)); vec3 side = cross(way, n); vHow = texelFetch(uChain, ivec2(${N}, own), 0); float seed = vHow.z, flesh = 1.0 - smoothstep(${(CLAW - 0.03).toFixed(2)}, ${(CLAW + 0.05).toFixed(2)}, m);
  // long muscles down its sides, knuckles where it bends, a groove at every band; the claw is flat at its sides and sharp along its inside
  vec3 out_ = n * cos(a) + side * sin(a); vec4 lump = texture2D(uNoise, vec2(m * 1.7 + seed, a * 0.15915)); float knee = exp(-pow2((m - 0.40) / 0.06)) + 0.8 * exp(-pow2((m - 0.68) / 0.045)), band = smoothstep(0.80, 1.0, sin(m * 58.0 + seed * 9.0 + 0.9 * sin(m * 17.0 + seed * 31.0)));
  float r = mix(p1.w, p2.w, k) * (1.0 + flesh * (0.26 * (lump.r - 0.5) + 0.05 * cos(a * 4.0 + m * 5.0) - 0.07 * band) + 0.20 * knee - (1.0 - flesh) * 0.34 * abs(sin(a))); r *= 1.0 + 0.09 * vHow.x * flesh * sin(m * 16.0 - uT * 9.0);      // (it swallows upward as it winds up)
  vW = at + out_ * r; vX = way; vN = out_; vAt = vec4(a, m, knee, vW.y - uFloor);
#ifdef MIRRORED
  { vec2 q = vW.xz * 7.0 + uT * vec2(0.5, -0.4); vW.xz += vec2(sin(q.y * 2.1 + vAt.w * 31.0), cos(q.x * 1.7 + vAt.w * 23.0)) * 0.012 * smoothstep(0.0, 0.4, vAt.w); }
  vec4 mvPosition = viewMatrix * vec4(vW.x, uFloor - 0.003 - max(vAt.w, 0.0), vW.z, 1.0);
#else
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);
#endif
${TAIL}`;
const ARM_F = /* glsl */`${PIXEL}
#ifdef MIRRORED
#define RIM 0.25
#else
#define RIM 0.9
#endif
varying vec3 vW, vN, vX; varying vec4 vAt, vHow; uniform float uFloor; uniform vec3 uHot, uAbyss, uFoam; uniform vec4 uDeepLook, uArmLook;      // vHow: how hot, how wet, its own number; uDeepLook: the great one's (farbell-model.js); uArmLook: the light on its skin, the dawn on its rim, the ember in it, how much it glistens
void main() {
  #include <logdepthbuf_fragment>
  float a = vAt.x, m = vAt.y, knee = vAt.z, high = vAt.w, seed = vHow.z; if (high < -0.004) discard;
#ifdef MIRRORED
  vec3 from = vec3(cameraPosition.x, 2.0 * uFloor - cameraPosition.y, cameraPosition.z);      // (in the floor it is seen as from under it)
#else
  vec3 from = cameraPosition;
#endif
  vec3 eye = from - vW; float far = length(eye); vec3 v = eye / far;
#ifndef MIRRORED
  // it thins between the camera and the jelly, and right before the camera
  { vec3 j = uJ + vec3(0.0, 0.05, 0.0), e = cameraPosition - j; float l = length(e), k = clamp(dot(vW - j, e) / (l * l), 0.0, 1.0), open = max(smoothstep(0.05, 0.13, distance(vW, j + e * k)), smoothstep(0.12, 0.05, k * l)) * smoothstep(0.1, 0.34, far); if (open < 0.99 && open < 0.25 + 0.75 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard; }
#else
  if (dot(vN, v) < 0.0) discard;      // (nothing there hides its far side)
#endif
  // the great one's own skin (Great in farbell-model.js: keep the two alike), as it is with the sky on it and no water over it
  float u = a * 0.15915, claw = smoothstep(${(CLAW - 0.02).toFixed(2)}, ${(CLAW + 0.06).toFixed(2)}, m); vec4 grain = texture2D(uNoise, vec2(u * 3.0 + seed * 3.7, m * 1.1)), fine = texture2D(uNoise, vec2(u * 11.0 + seed, m * 4.0)), run = texture2D(uNoise, vec2(u * 4.0 + seed, high * 1.3 + uT * 0.55 + grain.g * 0.2));
  vec3 n = normalize(vN), way = normalize(vX), side = normalize(cross(way, n) + 1e-5); float turn_ = m * 58.0 + seed * 9.0 + 0.9 * sin(m * 17.0 + seed * 31.0) + 0.5 * (grain.r - 0.5), ring = sin(turn_), seam = smoothstep(0.90, 0.995, ring) * (1.0 - claw) * (0.25 + 0.75 * fract(floor(turn_ * 0.15915 + 0.25) * 0.618 + seed));
  n = normalize(n + (vec3(fine.r, grain.g, fine.g) - 0.5) * 0.55 * (1.0 - 0.7 * claw) + way * cos(turn_) * smoothstep(0.55, 0.95, ring) * 0.35 * (1.0 - claw) + side * sin(a * 4.0 + m * 5.0) * 0.16 * (1.0 - claw));
  float nv = clamp(dot(n, v), 0.0, 1.0), rim = pow(1.0 - nv, 2.4), dawn = pow2(towardSun(normalize(-v.xz + 1e-5))), low = 1.0 - 0.7 * smoothstep(0.35, 0.0, high) * smoothstep(0.4, -0.6, n.y), light = max(0.0, dot(n, normalize(vec3(uSunWay.x, 0.28, uSunWay.y)))), along = 1.0 - 0.85 * smoothstep(0.45, 0.9, abs(dot(v, way)));      // (along: one that points at the lens is all edge, and would be all light)
  vec3 sky = mix(uUnder, uSky, 0.5 + 0.5 * n.y), lay = normalize(vec3(uMoonDir.x, 0.8, uMoonDir.z)), col = uAbyss * (0.35 + 0.65 * n.y * n.y * step(0.0, n.y)) + sky * uDeepLook.y * uArmLook.x * (0.50 * rim * along * (0.35 + 0.9 * grain.b) + 0.17 * max(0.0, 0.35 + 0.65 * n.y) * grain.g); col += uMoon * pow(max(0.0, dot(reflect(-v, n), lay)), 24.0) * 0.45 * uDeepLook.y;
  col *= 0.65; col += sky * uDeepLook.y * 0.14 * knee * grain.g + (uApricot * 0.6 + uRose * 0.4) * light * (0.08 + 0.16 * grain.b) * uArmLook.x;
  vec3 horn = uAbyss * 0.6 + uMoon * 0.5 * pow(max(0.0, dot(reflect(-v, n), lay)), 40.0) + sky * 0.35 * rim * along; col = mix(col, horn, claw) * low;
  // wet: the sky in it, broken where it runs, and the dawn along its edge
  vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.015; r = normalize(r); float gleam = (0.07 + 0.62 * along * pow(1.0 - nv, 3.0)) * mix(0.35, 1.5, smoothstep(0.40, 0.62, run.r)) * uArmLook.w; col = mix(col, skyAt(r), clamp(gleam, 0.0, 0.8) * low);
  col += mix(uSky * 0.35, uApricot * 1.0 + uRose * 0.55, 0.15 + 0.85 * dawn) * pow(1.0 - nv, 4.5) * RIM * along * uArmLook.y * low; col += (uApricot * 0.8 + uSky * 0.4) * pow(max(0.0, dot(r, normalize(vec3(uSunWay.x, 0.2, uSunWay.y)))), 60.0) * uArmLook.w * 0.7;
  col += uJellyColor * uJellyLight * 0.10 * max(0.0, dot(n, normalize(uJ + vec3(0.0, 0.05, 0.0) - vW))) / (dot(uJ - vW, uJ - vW) + 0.03);
  // the ember, only in its bands and in the cracks that run up it: smoldering, and up it in long gulps as it winds up
  float gulp = 0.55 + 0.45 * sin(m * 13.0 - uT * (1.6 + 7.0 * vHow.x) + seed * 20.0), smolder = smoothstep(0.42, 0.66, texture2D(uNoise, vec2(u * 2.3 + seed * 2.1, m * 0.8 + uT * 0.021)).r), hot = (uDeepLook.z * 0.60 * smolder + (0.25 + 1.5 * uDeepLook.w * gulp) * vHow.x) * uArmLook.z;
  float vein = smoothstep(0.060 * (1.0 - 0.8 * m), 0.0, abs(fract(u * 2.0 + 0.5 + 0.12 * sin(m * 11.0 + seed * 9.0) + 0.06 * sin(m * 31.0 + seed * 5.0)) - 0.5)) * smoothstep(0.38, 0.55, grain.b); col *= 1.0 - 0.6 * max(vein, 0.7 * seam);
  col += uHot * hot * (1.1 * vein + 0.34 * seam * smoothstep(0.38, 0.62, fine.b * 0.6 + grain.a * 0.4)) * (1.0 - claw) * (1.0 - 0.55 * m) + vec3(1.0, 0.55, 0.2) * hot * 0.22 * vein * vein * vHow.x * (1.0 - claw);
  { float wade = smoothstep(0.035, 0.0, high + 0.03 * (run.b - 0.5)); col = mix(col, uFoam * (uSky * 0.7 + uRose * 0.15), wade * 0.45 * smoothstep(0.42, 0.62, fine.b)); }
  col = mix(col, hazeOf(-v), hazeAt(far) * 0.6);
#ifdef MIRRORED
  col *= 0.75;
  vec2 on = from.xz - v.xz * far * (uFloor - from.y) / max(1e-3, vW.y - from.y); float show = (0.3 + 0.7 * pow(1.0 - clamp(-v.y, 0.0, 1.0), 2.2)) * smoothstep(0.24, 0.42, texture2D(uNoise, on * vec2(1.7, 5.0) + uT * 0.013).g * 0.6 + texture2D(uNoise, on * 9.0 - uT * 0.02).r * 0.4 + 0.12 - 0.16 * smoothstep(0.1, 1.0, high)) * 0.94 * (1.0 - smoothstep(0.45, 0.92, m));      // (gone before its end, as the great one's arms are before their root)
  gl_FragColor = vec4(col, 1.0);${OUT}gl_FragColor *= show;
#else
  gl_FragColor = vec4(col, 1.0);${OUT}
#endif
}`;

// the water one breaks. First it is the wet floor itself that bulges, the sky still lying in it; then that bursts, a thin sheet of it goes up and tears, and a ring of foam runs out from there and is gone.
// position: round it (rad), across it (0..1), 0 what lies on the floor or 1 what flies. iAt: where, how wide (m), how long since it broke (s; below 0: not yet); iHow: how far it is heaved up (0..1), how strong the crown is, how much still churns there, its own number; iWay: which way it goes, and how fast (a bow wave)
const POOL_V = /* glsl */`${HEAD}
attribute vec4 iAt, iHow; attribute vec3 iWay; uniform float uFloor; varying vec3 vW, vN; varying vec4 vHow; varying vec3 vAt;
vec3 put(float a, float t) {
  float wide = iAt.z, age = iAt.w, c = max(age, 0.0), seed = iHow.w, r, y; vec2 d = vec2(sin(a), cos(a)); vec4 n = texture2D(uNoise, d * 0.21 + seed * 3.1), f = texture2D(uNoise, d * 0.9 + seed * 7.7 + age * 0.05);
  if (position.z > 0.5) {      // thrown: up and out in fingers, thinner and thinner, and down again
    float k = iHow.y, tall = max(0.0, 2.9 * c - 4.4 * c * c) * (0.35 + 0.9 * smoothstep(0.35, 0.7, n.g) + 0.75 * smoothstep(0.42, 0.68, f.g)); r = wide * 0.80 + (0.30 * wide + 0.50 * c) * k * pow(t, 1.5) * (0.75 + 0.8 * f.b); y = tall * k * wide * 6.2 * t;
  } else if (iWay.z > 0.0) {      // a bow wave: heaped in front, drawn out behind
    float w = iWay.z, along = dot(d, iWay.xy); r = t * wide * (1.25 - 0.25 * along + 1.6 * smoothstep(0.0, -1.0, along)) * (1.0 + 0.3 * (f.r - 0.5)); y = w * wide * (0.62 * exp(-pow2((t - 0.6) * (t > 0.6 ? 4.6 : 2.6))) * smoothstep(-0.7, 0.8, along) + 0.13 * exp(-pow2((t - 0.62) * 5.0))) * 1.25 * (0.7 + 0.45 * n.g + 0.4 * f.g) * smoothstep(1.0, 0.86, t);
  } else if (age < 0.0) {      // heaved up: low, and flat at its edge; it shivers
    float k = iHow.x, l = 1.0 - t * t; vec2 q = d * t; r = t * wide * 2.3 * (1.0 + 0.16 * (n.r - 0.5) * t); y = wide * k * l * l * (0.62 + 0.10 * dot(q, vec2(sin(seed * 40.0), cos(seed * 40.0))) + 0.035 * sin(q.x * 9.0 - uT * 23.0 + seed * 9.0) * sin(q.y * 8.0 + uT * 19.0));
  } else {      // and the ring that runs out; once that is gone, a little that turns round what still stands there
    float away = 1.0 - exp(-2.4 * c), stay = smoothstep(0.9, 1.3, c), mid = mix(wide * (1.0 + 2.3 * away), wide * 0.95, stay), band = wide * mix(0.45 + 0.5 * away, 0.35, stay); r = mid + (t - 0.5) * 2.0 * band * (1.0 + 0.5 * (f.r - 0.5)) + wide * 0.5 * (n.r - 0.5); y = wide * 0.16 * sin(3.14159 * t) * max(0.0, 1.0 - 2.5 * c);
  }
  return vec3(iAt.x + d.x * r, uFloor + 0.0035 + y, iAt.y + d.y * r);
}
void main() {
  if (position.z > 0.5 && (iAt.w < 0.0 || iAt.w > 0.68 || iWay.z > 0.0)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float a = position.x, t = position.y; vW = put(a, t); vAt = position; vec3 e = put(a + 0.1, t) - put(a - 0.1, t), g = put(a, min(1.0, t + 0.06)) - put(a, max(0.0, t - 0.06)); vN = normalize(cross(g, e) + vec3(0.0, 1e-6, 0.0)); if (iAt.w < 0.0 && iWay.z <= 0.0) vN = normalize(mix(vec3(0.0, 1.0, 0.0), vN, smoothstep(0.02, 0.30, t))); vHow = vec4(iHow.xyz, iAt.w); if (iWay.z > 0.0) vHow.y = -iWay.z;
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0);${TAIL}`;
const POOL_F = /* glsl */`${PIXEL}
varying vec3 vW, vN; varying vec4 vHow; varying vec3 vAt; uniform vec3 uTintA, uFoam, uHot; uniform float uFloor;
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vW; float far = length(eye), a = vAt.x, t = vAt.y, age = vHow.w, bow = max(0.0, -vHow.y), solid = 0.0; vec3 v = eye / far, n = normalize(vN), glow = vec3(0.0); if (dot(n, v) < 0.0) n = -n;
  // nothing of it right before the lens, and little of it on the lens' side of the jelly
  float near = smoothstep(0.30, 0.50, far); { vec3 j = uJ + vec3(0.0, 0.045, 0.0), e = cameraPosition - j; float l = length(e), k = clamp(dot(vW - j, e) / (l * l), 0.0, 1.0); near *= mix(bow > 0.0 ? 0.35 : 0.08, 1.0, max(smoothstep(0.05, 0.15, distance(vW, j + e * k)), smoothstep(0.03, 0.0, k * l))); } if (near < 0.01) discard;
  vec4 w = texture2D(uNoise, vW.xz * 2.7 + uT * 0.02), w2 = texture2D(uNoise, vW.xz * 8.0 - uT * 0.03); vec3 lit_ = uFoam * (uSky * 0.75 + uRose * 0.25 + uApricot * 0.35 * towardSun(normalize(-v.xz + 1e-5)));
  if (vAt.z > 0.5) {
    // the sheet: long threads up the way it flies. Clear in the middle, gathered at every edge, where the light is; it tears from its top down
    vec4 s1 = texture2D(uNoise, vec2(a * 0.95493, t * 0.22 - age * 0.35)), s2 = texture2D(uNoise, vec2(a * 3.18310, t * 0.42 - age * 0.7)), s3 = texture2D(uNoise, vec2(a * 4.77465, t * 1.3 - age * 1.3));
    float h = s1.g * 0.34 + s2.r * 0.40 + s3.b * 0.26, open = 0.33 + 0.17 * t + 0.28 * smoothstep(0.05, 0.60, age), body = smoothstep(open - 0.01, open + 0.07, h), edge = smoothstep(open, open + 0.035, h) * smoothstep(open + 0.10, open + 0.035, h), thread = smoothstep(0.045, 0.0, abs(s2.g * 0.6 + s3.r * 0.4 - 0.5)) * body;
    n = normalize(n + vec3(s2.r - 0.5, 0.4 * (s1.b - 0.5), s3.g - 0.5) * 0.9); float nv = abs(dot(n, v)), fres = 0.06 + 0.94 * pow(1.0 - nv, 3.0); vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.01;
    float fade = smoothstep(0.66, 0.42, age) * smoothstep(0.0, 0.05, vW.y - uFloor + 0.03); solid = body * (0.16 + 0.30 * (1.0 - t)) + 0.18 * edge + 0.12 * thread; glow = body * (skyAt(normalize(r)) * fres * 0.42 + uTintA * uSky * 0.05) + (edge * (0.16 + 0.5 * s3.g) + thread * 0.45 * (0.3 + s1.b)) * lit_ * (0.55 + 0.45 * t) * (1.0 - 0.45 * t) + lit_ * 0.8 * pow(max(0.0, dot(normalize(r), normalize(vec3(uSunWay.x, 0.25, uSunWay.y)))), 30.0) * body; glow *= fade; solid *= fade;
  } else if (bow > 0.0 || age < 0.0) {
    // the floor, risen: what it mirrors slides over it
    n = normalize(n + vec3(w.g - 0.5, 0.0, w2.r - 0.5) * (bow > 0.0 ? 0.30 : 0.16)); float nv = clamp(dot(n, v), 0.0, 1.0), fres = 0.10 + 0.90 * pow(1.0 - nv, 3.2); vec3 r = reflect(-v, n); r.y = abs(r.y) + 0.008; vec3 sky = skyAt(normalize(r));
    if (bow > 0.0) { solid = smoothstep(1.0, 0.74, t) * smoothstep(0.001, 0.02, vW.y - uFloor - 0.0035) * 0.92; float crest = smoothstep(0.62, 0.95, smoothstep(0.30, 0.70, w.r * 0.45 + w2.g * 0.55) * 0.70 + exp(-pow2((t - 0.63) * 5.0)) * 0.50); glow = (sky * (0.08 + fres) + uTintA * uSky * 0.18) * solid + lit_ * crest * 0.85 * solid; }
    else { float k = vHow.x, mid = max(0.0, 1.0 - t); solid = smoothstep(1.0, 0.45, t) * smoothstep(0.0, 0.25, k) * (0.88 - 0.35 * k * mid); glow = (sky * fres + uTintA * uSky * 0.07) * solid; glow += uHot * k * k * (0.10 * mid * mid * mid + 0.12 * mid * mid * smoothstep(0.09, 0.0, abs(w.r * 0.6 + w2.b * 0.4 - 0.5))); }
  } else {
    float stay = smoothstep(0.9, 1.3, age), band = exp(-pow2((t - 0.5) * 3.6)), much = mix(pow2(max(0.0, 1.0 - age)) * 0.75, 0.30 * vHow.z, stay); float web = smoothstep(0.10, 0.0, abs(w.r * 0.55 + w2.g * 0.45 - 0.5)) * 0.65 + smoothstep(0.48, 0.70, w2.r * 0.6 + w.b * 0.4) * 0.8; solid = band * min(1.0, web) * much; glow = lit_ * solid * 0.9;
  }
  solid *= near; if (solid < 0.004 && dot(glow, glow) < 1e-5) discard; float mist = hazeAt(far) * 0.6; gl_FragColor = vec4(mix(glow * near, hazeOf(-v) * solid, mist), 1.0);${OUT}gl_FragColor.a = clamp(solid, 0.0, 1.0); }`;

// a drop of it: a clear bead, drawn out along the way it flies. iFrom: where from, when (uClock); iGo: how it went, how big (m)
const DROP_V = /* glsl */`${HEAD}
attribute vec4 iFrom, iGo; uniform float uFloor, uClock; varying vec2 vAt; varying vec3 vW; varying float vMuch;
void main() {
  float t = uClock - iFrom.w; vec3 p = iFrom.xyz + iGo.xyz * t, go = iGo.xyz; p.y -= ${(FALLS / 2).toFixed(2)} * t * t; go.y -= ${FALLS.toFixed(2)} * t; vAt = position.xy; vW = p; vec4 mvPosition = viewMatrix * vec4(p, 1.0); vMuch = smoothstep(0.32, 0.52, -mvPosition.z) * smoothstep(0.0, 0.02, p.y - uFloor);
  if (t < 0.0 || t > 1.6 || p.y < uFloor || vMuch < 0.01) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec2 way = (viewMatrix * vec4(go, 0.0)).xy; float fast = length(way); way = fast > 1e-4 ? way / fast : vec2(0.0, 1.0); mvPosition.xy += (way * position.y * (1.0 + 2.6 * fast) + vec2(way.y, -way.x) * position.x * (1.0 - 0.3 * min(1.0, fast))) * iGo.w;${TAIL}`;
const DROP_F = /* glsl */`${PIXEL}
varying vec2 vAt; varying vec3 vW; varying float vMuch; uniform vec3 uTintA, uFoam;
void main() {
  #include <logdepthbuf_fragment>
  float r2 = dot(vAt, vAt); if (r2 > 1.0) discard; vec3 v = normalize(cameraPosition - vW); float rim = smoothstep(0.25, 0.95, r2), solid = smoothstep(1.0, 0.72, r2) * vMuch; vec3 d = normalize(vec3(-v.x, 0.12 + 0.35 * rim, -v.z));
  vec3 c = uTintA * uSky * 0.15 + (skyAt(d) + uSky * 0.35) * (0.25 + 0.85 * rim) + uFoam * (uSky * 0.6 + uApricot * 0.5) * smoothstep(0.16, 0.0, dot(vAt - vec2(0.28, 0.38), vAt - vec2(0.28, 0.38))) * 0.9; solid *= 0.35 + 0.5 * rim; gl_FragColor = vec4(c * solid, 1.0);${OUT}gl_FragColor.a = solid; }`;

function armShape(sides, rings) {
  const at = [], ix = []; for (let j = 0; j <= rings; j++) for (let i = 0; i <= sides; i++) { at.push((i / sides - 0.5) * TAU, j / rings, 0); if (i && j) { const k = at.length / 3 - 1, o = k - sides - 1; ix.push(o - 1, o, k - 1, k - 1, o, k); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('iOwn', new THREE.InstancedBufferAttribute(new Float32Array(MANY), 1).setUsage(THREE.DynamicDrawUsage)); g.setIndex(ix); g.instanceCount = 0; return g;
}
function poolShape() {
  const at = [], ix = []; for (const [part, rows, across] of [[0, 7, 22], [1, 6, 30]]) for (let j = 0; j <= rows; j++) for (let i = 0; i <= across; i++) { at.push(i / across * TAU, j / rows, part); if (i && j) { const k = at.length / 3 - 1, o = k - across - 1; ix.push(o - 1, k - 1, o, o, k - 1, k); } }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); for (const [n, w] of [['iAt', 4], ['iHow', 4], ['iWay', 3]]) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(POOLS * w), w).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0; return g;
}
function dropShape() {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const n of ['iFrom', 'iGo']) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(DROPS * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = DROPS; return g;
}

export class Arms {
  constructor(coast) {
    this.coast = coast; const c = (n, d) => ({ value: lit(n, d) }); this.all = Array.from({ length: MANY }, (_, i) => new Arm(i)); this.data = new Float32Array((N + 1) * MANY * 2 * 4); const tex = this.tex = new THREE.DataTexture(this.data, N + 1, MANY * 2, THREE.RGBAFormat, THREE.FloatType); tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    const U = this.uniforms = { ...coast.uniforms, uChain: { value: tex }, uFloor: { value: 0 }, uHot: { value: new THREE.Color(hostile('farbell')).convertSRGBToLinear() }, uAbyss: c('farbell-abyss', '#070a14'), uDeepLook: { value: new THREE.Vector4(...LOOK.nums('farbell-likeness-look', [0.94, 1, 0.5, 1.6])) }, uClock: { value: 0 }, uArmLook: { value: new THREE.Vector4(...LOOK.nums('farbell-arm-look', [1, 1, 1, 1])) }, uTintA: c('farbell-arm-water', '#33515f') };
    this.pools = Array.from({ length: POOLS }, () => ({ on: false, x: 0, z: 0, wide: 0.1, age: 0, heave: 0, crown: 0, churn: 0, seed: 0, dx: 0, dz: 1, bow: 0, by: null })); this.clock = 0; this.wetTill = -1; this.next = 0;
    this.holder = new THREE.Group(); this.holder.name = 'the Farbell\'s arms'; coast.root.add(this.holder); this.holder.visible = false;
    const put = (name, g, order, vertexShader, fragmentShader, more) => { const o = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, vertexShader, fragmentShader, uniforms: U, side: THREE.DoubleSide, ...more })); o.name = name; o.renderOrder = order; o.frustumCulled = false; o.userData.noCollide = o.userData.noCameraFade = true; this.holder.add(o); return o; };
    this.arms = put('the Farbell\'s arms', armShape(11, 32), 0, ARM_V, ARM_F); this.mirrored = put('the Farbell\'s arms in the floor', armShape(6, 15), -1, ARM_V, ARM_F, { defines: { MIRRORED: 1 }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, depthWrite: false, depthFunc: THREE.GreaterDepth });
    const clear = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }; this.water = put('the Farbell\'s arms\' water', poolShape(), 3.4, POOL_V, POOL_F, clear); this.beads = put('the Farbell\'s arms\' drops', dropShape(), 3.5, DROP_V, DROP_F, clear); this.floor = 0; this.slap = (...a) => this.slapped?.(...a);
  }
  clear() { for (const a of this.all) a.hide(); for (const p of this.pools) p.on = false; this.wetTill = -1; this.draw(); this.holder.visible = false; }
  take(x, z, long = 1) { const a = this.all.find((q) => !q.on); if (!a) return null; a.set(x, z, this.floor, long); a.pool = this.pool(x, z, THICK * sqrt(long) * 1.5, a); return a; }
  // the water at (x, z): `by`, an arm that breaks it, or nothing: then it is thrown up at once
  pool(x, z, wide, by = null, crown = 1) { let p = this.pools.find((q) => !q.on); if (!p) p = this.pools.reduce((b, q) => (q.by ? b : !b || q.age > b.age ? q : b), null) || this.pools[0]; Object.assign(p, { on: true, x, z, wide, by, crown, age: by ? -1 : 0, heave: 0, churn: by ? 0 : 1, seed: Math.random(), dx: 0, dz: 1, bow: 0 }); return p; }
  splash(p, n, size, speed) {
    const { iFrom, iGo } = this.beads.geometry.attributes; for (let k = 0; k < n; k++) { const i = this.next = (this.next + 1) % DROPS, a = Math.random() * TAU, up = 0.55 + 0.45 * Math.random(), s = speed * (0.45 + 1.25 * Math.random() ** 2), l = sqrt(1 - up * up * 0.85); iFrom.setXYZW(i, p.x, max(p.y, this.floor + 0.004), p.z, this.clock); iGo.setXYZW(i, sin(a) * l * s, up * s * 1.35, cos(a) * l * s, size * (0.45 + 0.8 * Math.random() ** 2)); } iFrom.needsUpdate = iGo.needsUpdate = true; this.wetTill = this.clock + 1.6; this.holder.visible = true;
  }
  update(dt, few = 1) {
    this.clock += dt; let any = this.clock < this.wetTill; const n = max(1, ceil(dt * 90 - 1e-6)), h = dt / n;
    for (const a of this.all) {
      if (!a.on) continue; any = true; if (!a.up && !a.going) continue;
      const first = a.age <= 0, was = () => { a.ox.set(a.x); a.oy.set(a.y); a.oz.set(a.z); }; if (!first) was(); for (let k = 0; k < n && a.on; k++) a.step(h, this.slap); if (first) was(); if (!a.on) continue;
      // it runs with water, and lets it fall
      if (few && Math.random() < few * dt * (5 + 70 * max(0, a.wet - 0.2)) * a.long) { const j = 2 + (Math.random() * (N - 3) | 0); if (a.y[j] > this.floor + 0.06) this.splash(_b.set(a.x[j], a.y[j] - a.r[j], a.z[j]), 1, 0.0042, 0.10); }
    }
    for (const p of this.pools) {
      if (!p.on) continue; any = true; const a = p.by;
      if (!a) { if (!p.bow) { p.age += dt; p.churn -= dt * 1.1; if (p.age > 1) p.on = false; } }
      else if (!a.on || a.pool !== p) { p.by = null; p.age = p.age < 0 ? 2 : 0.35; p.crown = 0; p.churn = 0; }
      else { p.x = a.at.x; p.z = a.at.z; if (a.up && p.age < 0) p.age = 0; if (p.age < 0) p.heave = a.swell; else { p.age += dt; p.churn += ((a.going ? 1 : 0.35 + 0.65 * exp(-1.5 * p.age)) - p.churn) * (1 - exp(-8 * dt)); } }
    }
    this.holder.visible = any; if (any) this.draw();
  }
  draw() {
    const D = this.data; let n = 0; this.uniforms.uFloor.value = this.floor; const own = this.arms.geometry.attributes.iOwn, own2 = this.mirrored.geometry.attributes.iOwn;
    for (const a of this.all) { if (!a.on || a.out <= 0) continue; own.array[n] = own2.array[n] = a.i; n++; const o = a.i * 2 * (N + 1) * 4, q = o + (N + 1) * 4; for (let j = 0; j < N; j++) { const k = j * 4; D[o + k] = a.x[j]; D[o + k + 1] = a.y[j]; D[o + k + 2] = a.z[j]; D[o + k + 3] = a.r[j]; D[q + k] = a.nx[j]; D[q + k + 1] = a.ny[j]; D[q + k + 2] = a.nz[j]; } D[o + N * 4] = a.hot; D[o + N * 4 + 1] = a.wet; D[o + N * 4 + 2] = a.own; }
    this.uniforms.uClock.value = this.clock; this.beads.visible = this.clock < this.wetTill; this.tex.needsUpdate = own.needsUpdate = own2.needsUpdate = true; this.arms.geometry.instanceCount = this.mirrored.geometry.instanceCount = n; this.arms.visible = this.mirrored.visible = n > 0; const { iAt, iHow, iWay } = this.water.geometry.attributes; let w = 0;
    for (const p of this.pools) if (p.on && (p.bow ? p.bow > 0.02 : p.age >= 0 || p.heave > 0.01)) { iAt.setXYZW(w, p.x, p.z, p.wide, p.age); iHow.setXYZW(w, p.heave, p.crown, p.churn, p.seed); iWay.setXYZ(w, p.dx, p.dz, p.bow); w++; } iAt.needsUpdate = iHow.needsUpdate = iWay.needsUpdate = true; this.water.geometry.instanceCount = w; this.water.visible = w > 0;
  }
  // (all of it in sight, so that its shaders are built with the rest)
  warm() { for (const m of [this.arms, this.mirrored, this.water, this.beads]) { m.geometry.instanceCount ||= 1; m.visible = true; } this.holder.visible = true; }
}
