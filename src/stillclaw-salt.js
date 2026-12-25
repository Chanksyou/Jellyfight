// The salt the Stillclaw leaves standing in its pan (stillclaw.js): walls and stumps of broken slabs, `most` at once. All of it, whole or flying to pieces, is one draw.
//
// A piece is a line of points on the floor with salt standing along it: { pts: [{x, z}…] (1 to 6), r (half as thick, m), h (how high, m), k (how far it has grown, 0..1),
// on (it stands: it stops things), mid {x, z}, crack (0..1: about to burst, lit from inside), air (m it hangs over the floor), fast (it is sliding: it shoves nothing aside) }.
//   put(pts, more)       a new one; over `most`, the oldest crumbles
//   crumble(q, how)      it is gone, in bits. how: 'crumble' quietly, 'burst' hard (whoever calls it says what that does to the jelly)
//   shift(q, x, z)       moved so that its middle is at (x, z)          turn(q, a)   turned by a (rad, as rotation.y goes) round its middle
//   reach(q, ux, uz)     how far it goes from its middle along (ux, uz) and across it: { along, across }
//   hit(ax, az, bx, bz, wide)   the first piece the line a..b runs into, { q, t (0..1 along it), x, z }, or null
//   near(x, z)           [the nearest piece, how far from its face (m, below 0 inside it)]
//   hold(P, r, dt, was)  puts P outside every piece it stands in, on the side it came from (`was`: where it was a moment ago); the last piece it touched, or null (`met`: all of them)
//   spikes(k)            the whole floor but its middle bristles, k 0..1 (the Offer)
import * as THREE from 'three';
import { LOOK } from './look.js';
import { SHARED, lit } from './jungle-shader.js';
import { rng } from './jungle-land.js';

const { hypot, max, min, sin, cos, abs, PI, exp } = Math, clamp = (x) => max(0, min(1, x)), TAU = PI * 2;
const MANY = 150, FIELD = 70, LIES = 1.5;     // slabs drawn at most (standing, and lying broken); spikes on the floor; s a broken slab lies there before it has crumbled away
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _c = new THREE.Vector3();

// A slab, 1 high, 1 across: six uneven sides, broken off at the top. The shader makes no two alike (aSlab.x)
export function slabShape() {
  const at = [], N = 6, ring = [[0, 1], [0.45, 0.94], [0.82, 0.8]], p = (i, j) => { const a = i % N / N * TAU; return [cos(a) * 0.5 * ring[j][1], ring[j][0], sin(a) * 0.5 * ring[j][1]]; };
  for (let i = 0; i < N; i++) { for (let j = 0; j < 2; j++) at.push(...p(i, j), ...p(i, j + 1), ...p(i + 1, j), ...p(i + 1, j), ...p(i, j + 1), ...p(i + 1, j + 1)); at.push(...p(i, 2), 0, 1, 0, ...p(i + 1, 2)); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
}
const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 aSlab;         // a number of its own; how cracked (0..1); how hot from below; how pale
varying vec3 vW; varying vec4 vS; varying float vUp;
float dice(float a) { return fract(sin(a * 91.7 + 3.1) * 4375.85); }
void main() {
  vec3 p = position; float a = floor(atan(p.z, p.x) * 0.9549 + 6.5), top = step(0.4, p.y);          // (which of its six sides)
  p.xz *= 0.78 + 0.5 * dice(aSlab.x + a) - 0.18 * top * dice(aSlab.x + a * 3.0); p.x += top * p.y * 0.24 * (dice(aSlab.x + 0.3) - 0.5); p.z += top * p.y * 0.24 * (dice(aSlab.x + 0.7) - 0.5);
  if (p.y > 0.7) p.y -= 0.30 * dice(aSlab.x + a * 1.7) * (1.0 + 0.6 * p.x);
  vS = aSlab; vUp = position.y; vec4 w = instanceMatrix * vec4(p, 1.0); vW = (modelMatrix * w).xyz;
  vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
uniform vec3 uPale, uDeep, uRim, uHot; varying vec3 vW; varying vec4 vS; varying float vUp;
void main() {
  #include <logdepthbuf_fragment>
  vec3 eye = cameraPosition - vW, v = normalize(eye), n = normalize(cross(dFdx(vW), dFdy(vW))); if (dot(n, v) < 0.0) n = -n;
  vec2 q = vec2(dot(vW.xz, normalize(vec2(-n.z, n.x) + 1e-4)) + vS.x, vW.y);   // (each face its own way round)
  vec4 a = texture2D(uNoise, q * vec2(3.1, 5.0)), b = texture2D(uNoise, q * vec2(9.0, 14.0) + 0.37);
  n = normalize(n + (b.rgb - 0.5) * 0.35);
  // clear and blue low down and inside, white and rough where it is broken off
  float white = smoothstep(0.35, 0.95, vUp + 0.55 * (a.g - 0.5)) * 0.85 + 0.25 * smoothstep(0.52, 0.7, b.g) + vS.w, foot = smoothstep(0.0, 0.16, vUp), edge = pow(1.0 - abs(dot(n, v)), 3.0);
  vec3 col = mix(uDeep, uPale, clamp(white, 0.0, 1.0)) * (0.7 + 0.6 * b.b) * mix(0.35, 1.0, foot);
  vec3 L = mix(uUnder, uSky, n.y * 0.5 + 0.5) + uMoon * max(0.0, dot(n, uMoonDir)) * 1.5, j = uJ + vec3(0.0, 0.06, 0.0) - vW; float d = dot(j, j);
  L += uJellyColor * uJellyLight * 1.4 / (d + uJellySoft.x) * mix(uJellySoft.y, 1.0, max(0.0, dot(j / sqrt(d + 1e-6), n)));
  col = col * L + uRim * edge * 0.5 * foot + uPale * pow(max(0.0, dot(reflect(-v, n), uMoonDir)), 14.0) * uMoon * 0.8;
  // cracks, and what is in them
  vec4 e = texture2D(uNoise, q * vec2(1.3, 1.7) + 0.11); float line = min(abs(e.r - 0.5), abs(a.g - 0.5) * 0.9), open = 0.05 * vS.y; col = mix(col, uHot * (0.5 + 1.6 * vS.y), smoothstep(open, open * 0.35, line) * step(0.02, vS.y));
  col += uHot * vS.z * (0.25 + 0.75 * (1.0 - vUp)) * 0.7;
  gl_FragColor = vec4(mix(col, uHaze, hazeAt(length(eye))), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
export const slabSalt = (shore) => new THREE.ShaderMaterial({ name: 'the Stillclaw\'s salt', vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms: { ...shore.uniforms, uPale: { value: lit('stillclaw-salt-pale', '#e4edf5') }, uDeep: { value: lit('stillclaw-salt-deep', '#3f6687') }, uRim: { value: lit('stillclaw-salt-rim', '#a9cfe8') }, uHot: { value: lit('stillclaw-salt-hot', '#ffb000') } } });
// a mesh of `most` slabs; `lay(n, at, tilt x, turn y, tilt z, wide, high, deep, own, crack, hot, pale)` sets the n-th
export function slabs(shore, most, name) {
  const m = new THREE.InstancedMesh(slabShape(), slabSalt(shore), most), on = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage); m.geometry.setAttribute('aSlab', on);
  m.name = name; m.frustumCulled = false; m.userData.noCollide = m.userData.noCameraFade = true; m.count = 0;
  m.lay = (n, p, x, y, z, wide, high, deep, own, crack, warm, pale) => { m.setMatrixAt(n, _m.compose(p, _q.setFromEuler(_e.set(x, y, z)), _s.set(wide, high, deep))); on.setXYZW(n, own, crack, warm, pale); };
  m.send = (n) => { m.count = n; m.instanceMatrix.needsUpdate = on.needsUpdate = true; }; return m;
}

export class Salt {
  constructor(scene, shore, fight, most = 6) {
    this.scene = scene; this.shore = shore; this.fight = fight; this.most = most; this.list = []; this.bits = []; this.bristle = 0; this.at_ = {}; this.to_ = {}; this.near_ = [null, 9]; this.met = [];
    this.dust = LOOK.list('stillclaw-bits', ['#d5dee8', '#9fb0c2', '#f2f6fa']); this.mesh = slabs(shore, MANY + FIELD, 'salt the Stillclaw left'); scene.add(this.mesh);
    const r = rng(41); this.field = Array.from({ length: FIELD }, (_, i) => { const a = i * 2.39996, d = 0.27 + 1.03 * Math.sqrt((i + 0.5) / FIELD); return { x: sin(a) * d, z: cos(a) * d, h: 0.09 + 0.13 * r(), w: 0.035 + 0.03 * r(), a: r() * TAU, own: r() * 50, late: 0.3 * r() }; });
  }
  put(pts, { r = 0.05, h = 0.24, grow = 0.18 } = {}) {
    const q = { pts: pts.map((p) => ({ x: p.x, z: p.z })), r, h, grow, k: 0, t: 0, on: true, crack: 0, air: 0, fast: false, jolt: 0, mid: { x: 0, z: 0 }, slabs: [] }; this.middle(q);
    // slabs along it, shoulder to shoulder, the tallest in the middle; then small ones thrown up against its foot
    let long = 0; for (let i = 1; i < q.pts.length; i++) long += hypot(q.pts[i].x - q.pts[i - 1].x, q.pts[i].z - q.pts[i - 1].z);
    const n = pts.length < 2 ? 4 : min(12, Math.round(long / 0.052) + 1), rnd = (a, b) => a + (b - a) * Math.random();
    for (let i = 0; i < n + Math.ceil(n * 0.7); i++) {
      const small = i >= n, u = small ? Math.random() : (i + 0.5) / n, side = small ? (i % 2 ? 1 : -1) * r * rnd(0.85, 1.25) : rnd(-0.3, 0.3) * r, tall = small ? rnd(0.22, 0.45) : pts.length < 2 ? rnd(0.7, 1.12) : rnd(0.88, 1.16) - 0.16 * abs(u * 2 - 1) ** 2;
      const s = { u, side, h: h * tall, w: small ? rnd(0.035, 0.055) : r * rnd(1.7, 2.3), d: small ? rnd(0.03, 0.05) : r * rnd(1.7, 2.3), a: Math.random() * TAU, lean: (small ? 0.5 : 0.13) * (side > 0 ? 1 : -1) * rnd(0.5, 1.2), roll: rnd(-0.14, 0.14), own: Math.random() * 60, late: abs(u - 0.5) * 0.6 + (small ? 0.25 : 0) };
      if (pts.length < 2) { const a = i / n * TAU; s.ox = sin(a) * r * (small ? 1 : 0.42); s.oz = cos(a) * r * (small ? 1 : 0.42); } q.slabs.push(s);
    }
    this.list.push(q); while (this.standing.length > this.most) this.crumble(this.standing[0]); return q;
  }
  get standing() { return this.list.filter((q) => q.on); }
  middle(q) { q.mid.x = q.pts.reduce((a, p) => a + p.x, 0) / q.pts.length; q.mid.z = q.pts.reduce((a, p) => a + p.z, 0) / q.pts.length; }
  shift(q, x, z) { const dx = x - q.mid.x, dz = z - q.mid.z; for (const p of q.pts) { p.x += dx; p.z += dz; } q.mid.x = x; q.mid.z = z; }
  turn(q, a) { const s = sin(a), c = cos(a), { x, z } = q.mid; for (const p of q.pts) { const u = p.x - x, v = p.z - z; p.x = x + u * c + v * s; p.z = z - u * s + v * c; } }
  // the way its line runs (rad, as rotation.y goes)
  way(q) { const a = q.pts[0], b = q.pts.at(-1); return Math.atan2(b.x - a.x, b.z - a.z); }
  reach(q, ux, uz, o = this.to_) { o.along = o.across = 0; for (const p of q.pts) { const x = p.x - q.mid.x, z = p.z - q.mid.z; o.along = max(o.along, abs(x * ux + z * uz)); o.across = max(o.across, abs(x * uz - z * ux)); } o.along += q.r; o.across += q.r; return o; }
  crumble(q, how = 'crumble') {
    const i = this.list.indexOf(q); if (i < 0) return; q.on = false; this.list.splice(i, 1); const hard = how === 'burst', { fx } = this.fight;
    for (const p of q.pts) fx.burst(_c.set(p.x, this.y(p) + q.air + q.h * 0.5, p.z), this.dust, hard ? 7 : 3, 0.0075, hard ? 0.9 : 0.35, this.y(p));
    for (const s of q.slabs) { this.place(q, s, _p); const x = _p.x - q.mid.x, z = _p.z - q.mid.z, l = hypot(x, z) || 1, v = hard ? 0.35 + 0.5 * Math.random() : 0.08 + 0.1 * Math.random();
      this.bits.push({ s, h: s.h * 0.62, x: _p.x, y: _p.y + s.h * 0.2, z: _p.z, vx: (x / l + Math.random() - 0.5) * v, vy: hard ? 0.7 + 0.8 * Math.random() : 0.15, vz: (z / l + Math.random() - 0.5) * v, tx: 0, tz: 0, sx: (Math.random() - 0.5) * (hard ? 16 : 7), sz: (Math.random() - 0.5) * (hard ? 16 : 7), t: 0, down: false, hot: q.crack }); }
    if (this.bits.length > MANY / 2) this.bits.splice(0, this.bits.length - MANY / 2);
    _c.set(q.mid.x, this.y(q.mid), q.mid.z); fx.splat(_c, this.dust[0], this.reach(q, 1, 0).along * 0.8, 'dust');
  }
  clear() { this.list.length = this.bits.length = 0; this.bristle = 0; }
  spikes(k) { this.bristle = k; }
  y(p) { return this.shore.land.at(p.x, p.z); }
  // how far (x, z) is from the line through a piece's points, and the nearest spot of it
  from(q, x, z, o = this.at_) {
    o.d = 9; const n = q.pts.length; for (let i = 0; i < max(1, n - 1); i++) { const a = q.pts[i], b = q.pts[min(n - 1, i + 1)], ux = b.x - a.x, uz = b.z - a.z, u = clamp(((x - a.x) * ux + (z - a.z) * uz) / (ux * ux + uz * uz + 1e-9)), px = a.x + ux * u, pz = a.z + uz * u, d = hypot(x - px, z - pz); if (d < o.d) { o.d = d; o.x = px; o.z = pz; } } return o;
  }
  near(x, z, but = null) { const o = this.near_; o[0] = null; o[1] = 9; for (const q of this.list) if (q.on && q !== but) { const l = this.from(q, x, z).d - q.r; if (l < o[1]) { o[1] = l; o[0] = q; } } return o; }
  hit(ax, az, bx, bz, wide = 0) { const l = hypot(bx - ax, bz - az), n = Math.ceil(l / 0.02); for (let i = 1; i <= n; i++) { const t = i / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, [q, d] = this.near(x, z); if (q && d < wide) return { q, t, x, z }; } return null; }
  hold(P, r, dt = 1, was = null) {
    const { x: sx, z: sz } = P, met = this.met; met.length = 0; let on = null, back = false; for (const q of this.list) {
      if (!q.on || P.y > this.y(q.mid) + q.h * q.k) continue; const o = this.from(q, P.x, P.z), by = q.r + r - o.d; if (by <= 0) continue; on = q; met.push(q); let nx = o.d ? (P.x - o.x) / o.d : 1, nz = o.d ? (P.z - o.z) / o.d : 0, go = by;
      if (q.k < 1 || q.fast) go = min(by, 2.2 * dt);                                                                  // still coming up: it shoves aside what stands there
      else if (was) { const { x, z, d } = o, w = this.from(q, was.x, was.z, this.was_ ||= {}); if (w.d > q.r + r - 0.015) { const wx = (was.x - w.x) / w.d, wz = (was.z - w.z) / w.d; if (nx * wx + nz * wz < 0) { nx = wx; nz = wz; go = q.r + r + d; back = true; } } o.x = x; o.z = z; }   // (so quick that it is past the middle: back it goes)
      P.x += nx * go; P.z += nz * go;
    }
    // (where two pieces meet, what the second did may have put it back in the first)
    if (met.length > 1) for (let n = 0; n < 3; n++) for (const q of met) if (q.k >= 1 && !q.fast) { const o = this.from(q, P.x, P.z), by = q.r + r - o.d; if (by > 0 && o.d) { P.x += (P.x - o.x) / o.d * by; P.z += (P.z - o.z) / o.d * by; } }
    // (two pieces shoving at once are no harder than one: never a jump. But as far as it came in one frame it can be put back)
    const l = hypot(P.x - sx, P.z - sz), most = max(2.6 * dt, was ? hypot(sx - was.x, sz - was.z) : 0); if (l > most && !back) { P.x = sx + (P.x - sx) / l * most; P.z = sz + (P.z - sz) / l * most; }
    return on;
  }
  // where slab s of piece q stands now
  place(q, s, o) {
    if (s.ox !== undefined) { o.set(q.mid.x + s.ox, 0, q.mid.z + s.oz); s.way = Math.atan2(s.ox, s.oz) - PI / 2; } else { const n = q.pts.length - 1, f = s.u * n, i = min(n - 1, f | 0), a = q.pts[i], b = q.pts[i + 1], x = b.x - a.x, z = b.z - a.z, l = hypot(x, z) || 1; o.set(a.x + x * (f - i) + z / l * s.side, 0, a.z + z * (f - i) - x / l * s.side); s.way = Math.atan2(x, z); }
    o.y = this.y(o) + q.air - 0.008; return o;
  }
  update(dt) {
    const m = this.mesh; let n = 0;
    for (const q of this.list) {
      q.t += dt; q.k = min(1, q.t / q.grow); q.jolt = max(0, q.jolt - dt * 4); const shake = q.jolt * 0.05 + q.crack * 0.018;
      for (const s of q.slabs) { if (n >= MANY) break; const u = clamp((q.t - s.late * q.grow) / q.grow), up = 1 - (1 - u) ** 3 + 0.22 * sin(u * PI), w = shake ? sin(q.t * 61 + s.own) * shake : 0; this.place(q, s, _p); m.lay(n++, _p, s.roll + w, s.way, -s.lean + w * 0.6, s.w * min(1, 0.4 + up), s.h * max(0.01, up), s.d * min(1, 0.4 + up), s.own, q.crack, 0.22 * exp(-q.t * 7) + q.crack * 0.35, 0); }
    }
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i], s = b.s; b.t += dt; if (b.t > LIES || n >= MANY) { this.bits.splice(i, 1); continue; }
      if (!b.down) { b.vy -= 4.2 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.tx += b.sx * dt; b.tz += b.sz * dt; const y = this.y(b); if (b.y < y && b.vy < 0) { b.y = y - 0.004; b.down = true; b.tx = 1.35 * Math.sign(b.sx || 1); b.tz = 0; } }
      const k = 1 - clamp((b.t - 0.7 - 0.3 * (s.own % 1)) / 0.5); m.lay(n++, _p.set(b.x, b.y - (1 - k) * 0.03, b.z), b.tx, s.way, b.tz, s.w * k, b.h * k, s.d * k, s.own, b.hot * exp(-b.t * 6), 0, 0.15);
    }
    if (this.bristle > 0) for (const f of this.field) { const k = clamp((this.bristle - f.late) / 0.6); if (k > 0) m.lay(n++, _p.set(f.x, this.y(f) - 0.006, f.z), 0.12 * sin(f.own), f.a, 0.12 * cos(f.own), f.w, f.h * k, f.w, f.own, 0, 0.5 * k, 0.1); }
    m.send(n);
  }
  warm() { this.put([{ x: 0, z: 0.4 }]); this.update(0.01); this.clear(); this.mesh.count = 1; }
  dispose() { this.clear(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
