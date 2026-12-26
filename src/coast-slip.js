// The Slip: sand stands on a dune's lee as steep as it can. Weight on the crest is too much for it.
//
// The crest hums and trembles for a moment and runs of sand trickle off it, and then its slip face lets go: a sheet of sand runs down it in tongues and out over its foot,
// slows and stops. What is on the face, or in the way at its foot, it carries along and hurts, the jelly and the bugs alike: step off the crest in time, back up the wind's side,
// and it takes only what was coming up at you. The same face can go again after a rest, once the wind has put the ripples back.
//
// The ground itself never changes. What runs is a skin over it: a strip for each slip, laid on the ground when that begins, drawn by the sand's own shader (coast-sand.js `RUN`)
// so it is the same sand, only smooth, until it fades and the ripples under it are back. Two draws, and only while a face is moving or at rest: the skins, and the dust over them.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { juice } from './juice.js';
import { rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { SKY } from './coast-horizon.js';
import { sandMaterial } from './coast-sand.js';
import { Grip } from './coast-wave.js';

// Every number of its rules. First guesses, to be judged by playing. The ones to change first: `hum`, `bug`
export const SLIP = {
  near: 0.08,                      // m from the crest's line that counts as on it
  hum: 1.1,                        // s it hums and trembles before it goes
  runs: 1.7, bites: 1.15,          // s from its going till it has stopped, and for how much of that it is fast enough to take anything along
  rest: 12,                        // s until the same face can go again, and its ripples are back
  half: 0.42, out: 0.24,           // m of crest to each side that goes with it, and how far past the foot it runs
  hurt: 3, push: 0.75, slide: 0.7, // Health (before the stage's `power`), m/s down the face, and s without grip, that the jelly gets
  bug: 45, carry: 0.8, step: 0.05, drag: 0.03,      // a bug's Health; then for `carry` s, every `step` s, `drag` m down with it
};
const LIP = 0.06;                  // m from one spot on a crest to the next

// Every slip face of a coast: { x, z, y } of each spot along its crest, the way down from there (dx, dz), how high it stands over its foot (drop) and how far sand runs from it (run).
// Found in the ground itself, from where the dunes were laid: water, trails and high grounds have since cut into them. None whose sand would get to a trail (`ways`), the start or a high ground; and it stops where water begins
export function faces(land, ways, start) {
  const { at, tops } = land, all = [], river = land.river.slice(0, land.still + 1), road = ways.flat(), clear = (x, z) => Math.hypot(x - start.x, z - start.z) > 0.7 && !tops.some((t) => t.out(x, z) < 0.1) && !road.some(([a, b]) => Math.abs(a - x) < 0.24 && Math.hypot(a - x, b - z) < 0.24), dry = (x, z) => at(x, z) > 0.004 && !river.some((p) => Math.hypot(p.x - x, p.z - z) < p.half + 0.04);
  for (const d of land.dunes) {
    const c = Math.cos(d.turn), s = Math.sin(d.turn); let run = [];
    const end = () => { if (run.length > 4) all.push(run); run = []; };
    for (let Y = -d.wide * 0.92; Y <= d.wide * 0.92; Y += LIP) {
      let top = -9, X = 0; for (let q = d.bow * Y * Y - 0.3; q <= d.bow * Y * Y + 0.3; q += 0.02) { const h = at(d.x + q * c - Y * s, d.z + q * s + Y * c); if (h > top) { top = h; X = q; } }
      const x = d.x + X * c - Y * s, z = d.z + X * s + Y * c, e = 0.05, bx = x + c * 0.12, bz = z + s * 0.12, gx = at(bx - e, bz) - at(bx + e, bz), gz = at(bx, bz - e) - at(bx, bz + e), g = Math.hypot(gx, gz) || 1;
      let dx = gx / g + 0.7 * c, dz = gz / g + 0.7 * s; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      let foot = 0.12, y = top; while (foot < 1.1 && at(x + dx * (foot - 0.04), z + dz * (foot - 0.04)) - at(x + dx * (foot + 0.04), z + dz * (foot + 0.04)) > 0.08 * 0.2) foot += 0.03;
      y = at(x + dx * foot, z + dz * foot); let far = foot; while (far < foot + SLIP.out && dry(x + dx * (far + 0.03), z + dz * (far + 0.03)) && at(x + dx * (far + 0.03), z + dz * (far + 0.03)) < y + 0.02) far += 0.03;
      let ok = top - y > 0.075 && Math.max(Math.abs(x), Math.abs(z)) < 3.4 && land.rockAt[0](x, z) < 0.2; for (let v = 0; ok && v <= far + 0.03; v += 0.06) ok = clear(x + dx * v, z + dz * v) && (v > far || dry(x + dx * v, z + dz * v));
      const was = run.at(-1); if (ok && was && Math.hypot(was.x - x, was.z - z) > 0.16) end();
      if (ok) run.push({ x, z, y: top, dx, dz, drop: top - y, run: far }); else end();
    }
    end();
  }
  return all;
}

// The brow of the great dune, where its top breaks off toward the middle of the coast, as faces of its own (two, where the road parts it): { x, z, y, dx, dz, drop, run } along it, but for where the road climbs it. No weight on
// it sets it off, or its Elite's ground would never be safe: only the Nightmantle coming down on it does (`shed`)
export function brow(land, ways) {
  const { at, tops } = land, t = tops.find((q) => q.make === 'dune'), road = ways.flat(), all = []; if (!t) return all; const home = Math.atan2(-t.x, -t.z);
  for (let a = -1.3; a <= 1.3; a += 0.055) {
    const s = Math.sin(home + a), c = Math.cos(home + a), y = (d) => at(t.x + s * d, t.z + c * d); let r = 0.7; while (r < 1.6 && y(r) - y(r + 0.12) < 0.05) r += 0.02; if (r >= 1.6) continue;
    const x = t.x + s * r, z = t.z + c * r, e = 0.05, bx = x + s * 0.1, bz = z + c * 0.1, gx = at(bx - e, bz) - at(bx + e, bz), gz = at(bx, bz - e) - at(bx, bz + e), g = Math.hypot(gx, gz) || 1; let dx = gx / g + 0.7 * s, dz = gz / g + 0.7 * c; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
    let far = 0.12; while (far < 0.9 && at(x + dx * (far - 0.04), z + dz * (far - 0.04)) - at(x + dx * (far + 0.04), z + dz * (far + 0.04)) > 0.016) far += 0.03; const drop = at(x, z) - at(x + dx * far, z + dz * far);
    if (drop > 0.075 && Math.max(Math.abs(x), Math.abs(z)) < 3.4 && !road.some(([u, v]) => Math.hypot(u - x, v - z) < 0.2 || Math.hypot(u - x - dx * far, v - z - dz * far) < 0.16)) { const was = all.at(-1)?.at(-1); if (!was || Math.hypot(was.x - x, was.z - z) > 0.16) all.push([]); all.at(-1).push({ x, z, y: at(x, z), dx, dz, drop, run: far + 0.06 }); }
  }
  return all.filter((q) => q.length > 3);
}

const SLOTS = 3, U = 17, V = 21, PUFFS = 18, GRAINS = 26, _d = new THREE.Vector3(), _a = new THREE.Vector3(), mix = (a, b, k) => a + (b - a) * k;
// How far down the sand has got, `t` s after the crest began to hum: a little of it trickles first. The shader has the same, torn into tongues
const gone = (t) => { const x = Math.min(1, Math.max(0, (t - SLIP.hum) / SLIP.runs)); return 1 - (1 - x) * (1 - x); };
const side = (u) => mix(0.3, 1, smooth(1, 0.5, Math.abs(u)));

// aRun: across it (-1..1), down it (m), how far it runs here (m). aHow: which way that is (x, z), a number of its own, which of uSlips is its clock (s since it began to hum, below 0: idle)
const FLOW = /* glsl */`
uniform vec3 uSlips; varying vec4 vRun; varying vec4 vHow;
const vec2 BACK = vec2(${(SLIP.hum + SLIP.runs + 2.5).toFixed(2)}, ${(SLIP.hum + SLIP.rest).toFixed(2)});      // from when to when the ripples come back
float slipT(float slot) { return slot < 0.5 ? uSlips.x : slot < 1.5 ? uSlips.y : uSlips.z; }
float goneAt(float t) { float x = clamp((t - ${SLIP.hum.toFixed(2)}) / ${SLIP.runs.toFixed(2)}, 0.0, 1.0); return 1.0 - (1.0 - x) * (1.0 - x); }
// how far its front has got at u: long tongues and short ones, and before that a trickle here and there
float frontAt(float u, float run, float own, float t) {
  float n = texture2D(uNoise, vec2(u * 0.23 + own, own * 0.7)).r * 0.65 + texture2D(uNoise, vec2(u * 0.71 - own, own * 1.3)).g * 0.35, tongue = 0.62 + 0.38 * smoothstep(0.34, 0.66, n);
  float drip = 0.17 * smoothstep(0.0, ${SLIP.hum.toFixed(2)}, t) * smoothstep(0.5, 0.68, texture2D(uNoise, vec2(u * 1.3 + own * 3.0, own)).b);
  return max(drip, run * tongue * mix(0.3, 1.0, smoothstep(1.0, 0.5, abs(u))) * goneAt(t));
}
// how thick it lies: a rolling lip in front, a skin behind that the face drains of
float thickAt(float v, float front, float run, float t) { float x = goneAt(t), d = front - v; return smoothstep(0.0, 0.05, d) * (0.011 * mix(1.0, 0.3 + 0.7 * smoothstep(0.0, 0.5 * run, v), x) + 0.009 * exp(-(d - 0.045) * (d - 0.045) * 700.0) * (1.0 - 0.55 * x)); }
`;
const SKIN = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
${FLOW}
attribute vec3 aRun; attribute vec4 aHow;
varying vec3 vAt, vN;
void main() {
  float t = slipT(aHow.w), front = frontAt(aRun.x, aRun.z, aHow.z, t), thick = thickAt(aRun.y, front, aRun.z, t), next = thickAt(aRun.y + 0.02, front, aRun.z, t);
  vRun = vec4(aRun, t); vHow = vec4(aHow.xyz, front); vAt = position + vec3(0.0, 0.0015 + thick, 0.0); vN = normalize(normal - vec3(aHow.x, 0.0, aHow.y) * (next - thick) / 0.02);
  vec4 mvPosition = viewMatrix * vec4(vAt, 1.0); gl_Position = projectionMatrix * mvPosition * step(0.0, t);
  #include <logdepthbuf_vertex>
  #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
    vFragDepth -= 0.008;      // (a hair nearer than the ground it lies on)
  #endif
}`;
const DUST = [/* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
${FLOW}
attribute vec4 aFrom, aGo;      // where on the crest, and what it is (0 dust, 1 a grain); which way it goes and how far (x, y down, z), a number of its own; and which clock
attribute float aSlot;
varying vec2 vC; varying vec3 vW; varying vec4 vD;
void main() {
  float own = aGo.w, s = fract(own * 7.31), t = slipT(aSlot) - ${SLIP.hum.toFixed(2)} - 0.75 * s, life = aFrom.w < 0.5 ? 2.6 : 0.6 + 0.5 * fract(own * 3.7), k = t / life, on = step(0.0, t) * step(k, 1.0);
  float got = goneAt(${SLIP.hum.toFixed(2)} + 0.75 * s + min(t, 0.9)) * (0.45 + 0.5 * fract(own * 5.9)); vec3 at = aFrom.xyz + aGo.xyz * got; float big, show;
  if (aFrom.w < 0.5) { at.y += 0.015 + 0.07 * (1.0 - exp(-t * 1.3)); at.xz += aGo.xz * 0.05 * t; big = 0.05 + 0.1 * (1.0 - exp(-t * 1.6)); show = 0.17 * smoothstep(0.0, 0.14, k) * smoothstep(1.0, 0.25, k); }
  else { float f = k * life; at.y += 0.006 + (0.16 + 0.2 * fract(own * 9.1)) * f - 1.0 * f * f; big = 0.0011 + 0.0014 * fract(own * 11.3); show = 0.8 * smoothstep(1.0, 0.7, k); }
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); float a = own * 40.0 + 0.4 * t; mvPosition.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * big * on;
  vC = position.xy; vW = at; vD = vec4(own * 9.0, on * show * smoothstep(0.1, 0.4, -mvPosition.z), hazeAt(-mvPosition.z), aFrom.w); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}`, /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
${SKY}
uniform vec3 uDust; varying vec2 vC; varying vec3 vW; varying vec4 vD;
void main() {
  #include <logdepthbuf_fragment>
  float soft = 1.0 - dot(vC, vC); if (soft <= 0.0 || vD.y < 0.004) discard;
  float torn = texture2D(uNoise, vC * 0.22 + vD.x).r * 0.6 + texture2D(uNoise, vC * 0.6 - vD.x).g * 0.4, cover = vD.w < 0.5 ? soft * soft * smoothstep(0.3, 0.68, torn) : smoothstep(0.0, 0.6, soft);
  vec3 to = uJ + vec3(0.0, 0.05, 0.0) - vW, v = normalize(cameraPosition - vW); cover *= vD.y * (1.0 - 0.7 * smoothstep(0.12, 0.04, length(cross(to, v))) * step(0.0, -dot(to, v)));      // (thinner before the jelly, so it hides no one)
  vec3 col = uDust * (uSky * 0.62 + uMoon * 0.24 + uJellyColor * uJellyLight * 0.7 / (dot(to, to) + 0.03));
  gl_FragColor = vec4(mix(col, hazeOf(-v), vD.z), cover);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`];

export class Slip {
  constructor({ root, uniforms, land, ways, start, seed }) {
    this.land = land; this.faces = faces(land, ways, start); this.brow = brow(land, ways); this.random = rng(seed + 409);
    this.clock = uniforms.uSlips = { value: new THREE.Vector3(-1, -1, -1) };
    this.slots = Array.from({ length: SLOTS }, (_, i) => ({ i, t: -1, face: null, a: 0, b: 0, mid: null, grip: new Grip(SLIP, 'sand-slide', LOOK.color('coast-dust', '#b3a9ae')), way: (p, out) => { const l = this.under(this.slots[i], p); return l && out.set(l.dx, 0, l.dz); } }));
    // the skins: a strip of ground for each
    const g = this.skin = new THREE.BufferGeometry(), n = SLOTS * U * V, ix = []; for (const [name, size] of [['position', 3], ['normal', 3], ['aRun', 3], ['aHow', 4]]) g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n * size), size));
    for (let s = 0; s < SLOTS; s++) for (let v = 0; v < V - 1; v++) for (let u = 0; u < U - 1; u++) { const k = s * U * V + v * U + u; ix.push(k, k + U, k + 1, k + 1, k + U, k + U + 1); } g.setIndex(ix);
    const mesh = (geometry, material, name, order) => { const m = new THREE.Mesh(geometry, material); m.name = name; m.visible = m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); return m; };
    this.mesh = mesh(g, sandMaterial({ ...uniforms, uHush: { value: 0 } }, { name: 'coast slip', vertexShader: SKIN, defines: { RUN: 1 }, flow: FLOW, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), 'the slip', -4);
    // the dust and the grains thrown up
    const d = this.dust = new THREE.InstancedBufferGeometry(), m = SLOTS * (PUFFS + GRAINS); d.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); d.setIndex([0, 1, 2, 0, 2, 3]); d.instanceCount = m;
    for (const [name, size] of [['aFrom', 4], ['aGo', 4], ['aSlot', 1]]) d.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(m * size), size));
    this.haze = mesh(d, new THREE.ShaderMaterial({ name: 'coast slip dust', transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...uniforms, uHush: { value: 0 }, uDust: { value: lit('coast-dust', '#b3a9ae') } }, vertexShader: DUST[0], fragmentShader: DUST[1] }), 'the slip dust', 2);
  }
  sleep() { this.end(); }
  end() { for (const s of this.slots) this.stop(s); this.show(); }
  stop(s) { s.t = -1; s.face = null; s.grip.clear(); }
  show() { this.mesh.visible = this.haze.visible = this.slots.some((s) => s.t >= 0); const [a, b, c] = this.slots; this.clock.value.set(a.t, b.t, c.t); }

  tick(run, dt) {
    const P = run.player.position;
    if (run.player.grounded) for (const face of this.faces) for (let i = 0; i < face.length; i++) { const l = face[i]; if (Math.abs(l.x - P.x) < SLIP.near && Math.hypot(l.x - P.x, l.z - P.z) < SLIP.near && Math.abs(P.y - l.y) < 0.05) { this.start(face, i); break; } }
    this.flow(run, dt);
  }
  // what is moving goes on. (own: what the Nightmantle shed. That is part of its fight, which moves it on itself, also while the hazards are held)
  flow(run, dt, own = false) {
    const P = run.player.position; let busy = false;
    for (const s of this.slots) {
      if (s.t < 0 || !!s.own !== own) continue; busy = true; const was = s.t, far = Math.hypot(P.x - s.mid.x, P.z - s.mid.z); s.t += dt;
      if (s.t < SLIP.hum) { if (far < 1 && Math.floor(s.t / 0.16) > Math.floor(was / 0.16)) juice.shake(0.05 + 0.05 * s.t); }
      else if (was < SLIP.hum) { bus.emit('coast_sound', { kind: 'dune-slips', pos: { x: s.mid.x, y: s.mid.y, z: s.mid.z }, size: Math.min(1, s.mid.drop * 3) }); if (far < 1.2) juice.shake(0.3); }
      if (s.t >= SLIP.hum && s.t < SLIP.hum + SLIP.bites) this.catch(s, run);
      s.grip.tick(dt); if (s.t > SLIP.hum + SLIP.rest) this.stop(s);
    }
    if (busy) this.show();
  }
  // weight on a crest: that much of it to each side goes, unless some of it is still at rest
  start(face, i) {
    const need = Math.round(SLIP.half / LIP), a = Math.max(0, i - need), b = Math.min(face.length - 1, i + need); if (this.slots.some((s) => s.face === face && s.a <= b && a <= s.b)) return;
    const s = this.slots.find((q) => q.t < 0); if (!s) return;
    Object.assign(s, { t: 0, own: this.brow.includes(face), face, a, b, mid: face[(a + b) >> 1] }); this.lay(s); this.show();
    bus.emit('coast_sound', { kind: 'dune-hum', pos: { x: s.mid.x, y: s.mid.y, z: s.mid.z }, size: Math.min(1, s.mid.drop * 3) });
  }
  // something heavy has come down at (x, z): if that is within `near` m of the great dune's brow, it goes there, almost at once. True if it does (not where the last one still lies)
  shed(x, z, near) {
    let i = -1, d = near, face = null; for (const f of this.brow) f.forEach((l, k) => { const q = Math.hypot(l.x - x, l.z - z); if (q < d) { d = q; i = k; face = f; } }); if (!face) return false;
    this.start(face, i); const s = this.slots.find((q) => q.own && q.t === 0); if (s) s.t = SLIP.hum - 0.12; return !!s;
  }
  // its skin laid on the ground from the crest to past the foot, and its dust along the crest
  lay({ i, face, a, b }) {
    const { land } = this, own = this.random(), { position, normal, aRun, aHow } = this.skin.attributes, { aFrom, aGo, aSlot } = this.dust.attributes;
    const lip = (u) => { const q = a + (b - a) * (u + 1) / 2, j = Math.min(b - 1, Math.floor(q)), k = q - j, A = face[j], B = face[j + 1]; return ['x', 'y', 'z', 'dx', 'dz', 'run', 'drop'].map((n) => mix(A[n], B[n], k)); };
    for (let c = 0; c < U; c++) { const u = c / (U - 1) * 2 - 1, [x, , z, dx, dz, run] = lip(u); for (let r = 0; r < V; r++) {
      const k = i * U * V + r * U + c, v = mix(-0.03, run, r / (V - 1)), X = x + dx * v, Z = z + dz * v, e = 0.03, y = land.at(X, Z); _a.set(land.at(X - e, Z) - land.at(X + e, Z), 2 * e, land.at(X, Z - e) - land.at(X, Z + e)).normalize();
      position.setXYZ(k, X, y, Z); normal.setXYZ(k, _a.x, _a.y, _a.z); aRun.setXYZ(k, u, v, run); aHow.setXYZW(k, dx, dz, own, i);
    } }
    for (let j = 0; j < PUFFS + GRAINS; j++) { const k = i * (PUFFS + GRAINS) + j, u = this.random() * 1.6 - 0.8, [x, y, z, dx, dz, run, drop] = lip(u); aFrom.setXYZW(k, x, y, z, j < PUFFS ? 0 : 1); aGo.setXYZW(k, dx * run, -drop, dz * run, this.random()); aSlot.setX(k, i); }
    for (const q of [position, normal, aRun, aHow, aFrom, aGo, aSlot]) q.needsUpdate = true;
  }
  // which spot of the crest the sand under p came from, if there is any; else null
  under(s, p) {
    if (!s.face || p.y - this.land.at(p.x, p.z) > 0.045) return null; let best = null, near = 0.06;
    for (let i = s.a; i <= s.b; i++) { const l = s.face[i], x = p.x - l.x, z = p.z - l.z, v = x * l.dx + z * l.dz, off = Math.abs(x * l.dz - z * l.dx); if (off < near && v > -0.045 && v < l.run * 0.85 * side((i - s.a) / Math.max(1, s.b - s.a) * 2 - 1) * gone(s.t) + 0.03) { near = off; best = l; } }
    return best;
  }
  // (the Nightmantle's own goes with next to no notice, so the jelly is spared it)
  catch(s, run) {
    const P = run.player.position, l = !s.own && !(run.polypT > 0) && !s.grip.has(PLAYER) && this.under(s, P);
    if (l) s.grip.jelly(_a.set(l.x, P.y + 0.03, l.z), _d.set(l.dx, 0, l.dz), 0.12);
    for (const e of run.enemies.list) if (!e.dead && !e.under && !e.T.fly && !s.grip.has(e.id) && this.under(s, e.pos)) s.grip.bug(e, s.way);
  }
}
