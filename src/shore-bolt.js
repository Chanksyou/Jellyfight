// The Paleshore's other hazard: dry lightning. The far lightning on the horizon (shore-horizon.js) comes home to whatever stands tallest. On the breath of the
// sleeper that no tide follows (shore-tide.js), one tall thing near the jelly starts to spit cold sparks: a dead tree, a prism of the crater, a tower of salt.
// They crawl over the salt round its foot as far as it is dangerous there, and hop on any water the charge will run through. After `glows` s it is struck: it hurts
// whoever is by the tall thing, less whoever is in that water, the jelly and the bugs alike. Open flat ground is safe, and so is the air over the water. One at a
// time, never near the start, a road or a high ground, and never where the river has come.
//
// Like the tide it is no Warning: cold, no outline, nothing that fills. `tick` is its rules, `spark` draws it: ribbons of light thrown down anew every few
// hundredths of a second, one draw for all of them, and none between.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { juice } from './juice.js';
import { PLAY } from './jungle-land.js';
import { SHARED, standsOut } from './jungle-shader.js';
import { TIDE } from './shore-tide.js';

// Every number of it. All guesses, to be judged by playing. The one to change first: `glows`
export const BOLT = {
  at: TIDE.at + TIDE.every / 2,             // s into each `TIDE.every` that the sparks start: half way from one swell to the next
  glows: 3,                                 // s they do before it is struck
  seeks: [0.3, 2.2],                        // m from the jelly: how near and how far a thing may stand to be picked
  tall: 0.24,                               // m a thing has to stand over its foot
  near: 0.3, hurt: 4, push: 0.2,            // m round the tall thing, from its foot to its tip; Health there (before the stage's `power`), m thrown away from it
  runs: 0.9, wet: 2,                        // m the charge runs through water, Health in it
  bug: 40, bugWet: 25,                      // a bug's Health, by it and in the water
  lives: 0.3, gone: 1.3,                    // s it can still catch someone; s until the last glow is out
};
const MOST = 1500, TAU = Math.PI * 2, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), rnd = (a, b) => a + (b - a) * Math.random(), flat = (a, b, c, d) => Math.hypot(a - c, b - d);
const say = (what, pos, hard) => bus.emit('shore_sound', { what, pos, hard }), _a = V(), _b = V(), _c = V();

const VERTEX = /* glsl */`
#include <common>
#include <logdepthbuf_pars_vertex>
${SHARED}
attribute vec3 aTo; attribute vec4 aHow;      // which way it runs here (none: a round glow, facing you; straight up and 2 long: one lying flat); which side, how far along, how wide (m, its halo too), how bright
varying vec3 vOf; varying float vBright;
void main() {
  vec3 at = position, eye = cameraPosition - at; float far = length(eye), wide = max(aHow.z, far * 0.004); bool lies = aTo.y > 1.5, dot_ = lies || dot(aTo, aTo) < 1e-9;
  vec3 side = normalize(cross(aTo + vec3(0.0, 1e-5, 0.0), eye)); if (lies) at += vec3(aHow.x, 0.0, aHow.y) * aHow.z; else if (dot_) { vec3 x = normalize(cross(vec3(0.0, 1.0, 0.0), eye)); at += (x * aHow.x + normalize(cross(eye, x)) * aHow.y) * aHow.z; } else at += side * aHow.x * wide;
  vOf = vec3(aHow.xy, dot_ ? 1.0 : 0.0); vBright = aHow.w * (dot_ ? 1.0 : aHow.z / wide);
  vec4 mvPosition = viewMatrix * vec4(at, 1.0); vBright *= 1.0 - hazeAt(-mvPosition.z); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
  if (dot_) {       // a glow is judged by a point 3 cm nearer to you: a pool's low bank would cut a hard edge into its light
    vec4 near_ = projectionMatrix * viewMatrix * vec4(at + eye / far * min(0.03, far * 0.5), 1.0); gl_Position.z = near_.z / near_.w * gl_Position.w;
    #ifdef USE_LOGARITHMIC_DEPTH_BUFFER
      vFragDepth = 1.0 + near_.w;
    #endif
  }
}`;
const FRAGMENT = /* glsl */`
#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uBolt; varying vec3 vOf; varying float vBright;
void main() {
  #include <logdepthbuf_fragment>
  float off = vOf.z > 0.5 ? length(vOf.xy) : abs(vOf.x), halo = max(0.0, 1.0 - off); halo *= halo * halo;
  float core = vOf.z > 0.5 ? 0.0 : smoothstep(0.24, 0.06, off);
  gl_FragColor = vec4((uBolt * halo * 0.8 + mix(uBolt, vec3(1.0), 0.45) * core * 1.5) * vBright, min(1.0, (halo * 0.8 + core) * vBright));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// from a to b, never straight: each half breaks off to one side, by `rough` of its length
function jag(a, b, rough, deep) {
  let line = [a, b]; for (let d = 0; d < deep; d++) line = line.flatMap((p, i) => { const q = line[i + 1]; if (!q) return [p]; const l = p.distanceTo(q) * rough; return [p, p.clone().lerp(q, rnd(0.4, 0.6)).add(_a.set(rnd(-l, l), rnd(-l, l) * 0.6, rnd(-l, l)))]; });
  return line;
}

export class Bolt {
  constructor({ root, land, uniforms, awakeAt, start }) {
    this.land = land; this.awakeAt = awakeAt; this.start = start; this.uT = uniforms.uT; this.color = new THREE.Color(LOOK.color('shore-bolt', '#9db8ff'));
    const g = this.g = new THREE.BufferGeometry(), ix = []; for (let i = 0; i < MOST; i++) ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2);
    for (const [name, n] of [['position', 3], ['aTo', 3], ['aHow', 4]]) { const a = new THREE.BufferAttribute(new Float32Array(MOST * 4 * n), n); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); } g.setIndex(ix); g.setDrawRange(0, 0);
    const m = this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'shore bolt', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true, side: THREE.DoubleSide, forceSinglePass: true, uniforms: { ...uniforms, ...standsOut(), uBolt: { value: this.color } }, vertexShader: VERTEX, fragmentShader: FRAGMENT }));
    m.name = 'dry lightning'; m.frustumCulled = false; m.renderOrder = 2; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m);
    this.n = 0; this.clear();
  }
  get turn() { return Math.floor((this.uT.value - BOLT.at) / TIDE.every); }
  clear() { this.was = this.turn; this.on = null; this.n = 0; this.show(); }

  // --- what stands tall: { foot, tip, r }. Asked anew each time, since a tree may have come down
  tall() {
    const out = [], add = (x, y, z, tx, ty, tz, r) => { if (ty - y > BOLT.tall) out.push({ foot: V(x, y, z), tip: V(tx, ty, tz), r }); };
    for (const p of this.shore?.parts || []) {
      if (p.fallers) for (const t of p.trees) if (!t.state && t.bones.length) { const b = t.bones.reduce((a, c) => (c.y > a.y ? c : a)); add(t.x, t.y, t.z, t.x + b.x, t.y + b.y, t.z + b.z, t.thick); }
      if (p.crater) for (const k of p.crater.list) add(k.x, Math.max(k.y, this.land.at(k.x, k.z)), k.z, k.x + k.d[0] * k.long, k.y + k.d[1] * k.long, k.z + k.d[2] * k.long, k.rx);
      if (p.towers) for (const t of p.towers) add(t.x, t.y, t.z, t.x, t.y + t.h, t.z, t.r * 0.6);
    }
    return this.roads ||= this.land.roads.flat(), out;
  }
  // where a thing may be struck at all: on open ground a player has to cross, not on the way everyone takes or where an Elite fights
  fair({ foot: f }) {
    return Math.max(Math.abs(f.x), Math.abs(f.z)) < PLAY + 0.2 && this.awakeAt(f.x, f.z) < 0.5 && flat(f.x, f.z, this.start.x, this.start.z) > 1 + BOLT.near && this.land.tops.every((t) => flat(f.x, f.z, t.x, t.z) > 0.75 + BOLT.near)
      && this.roads.every(([x, z]) => flat(f.x, f.z, x, z) > BOLT.near + 0.08);
  }
  // the water the charge will run through: spots on it, no two nearer than 6 cm
  water({ foot: f }) {
    const { land } = this, out = []; for (let x = -BOLT.runs; x <= BOLT.runs; x += 0.06) for (let z = -BOLT.runs; z <= BOLT.runs; z += 0.06) if (Math.hypot(x, z) < BOLT.runs) { const y = land.level(f.x + x, f.z + z), deep = y - land.at(f.x + x, f.z + z); if (deep > 0.006) out.push(Object.assign(V(f.x + x, y + 0.004, f.z + z), { deep })); }
    return out;
  }
  pick(P) {
    const [least, most] = BOLT.seeks, all = this.tall().filter((c) => { const d = flat(c.foot.x, c.foot.z, P.x, P.z); return d > least && d < most && this.fair(c); }); if (!all.length) return null;
    const wet = all.map((c) => { c.wet = this.water(c); return 1 + 2 * Math.min(1, c.wet.length / 20); }); let k = Math.random() * wet.reduce((a, b) => a + b); return all.find((c, i) => (k -= wet[i]) <= 0) || all[0];      // (rather one by water)
  }

  tick(run, dt) {
    if (run.phase !== 'explore') { if (this.on) this.clear(); return; }      // (once the Boss is up it is over)
    const turn = this.turn; if (turn !== this.was) { this.was = turn; const c = this.pick(run.player.position); if (c) this.begin(c); }
    const o = this.on; if (!o) return;
    const was = o.t; o.t += dt;
    if (was < 0 && o.t >= 0) { if (!this.stands(o)) { this.clear(); return; } this.strike(o, run); }      // (the tree has come down since it began, or a river has come: nothing is struck)
    if (o.t >= 0 && o.t < BOLT.lives) this.catch(o, run);
    if (o.t > BOLT.gone) { this.clear(); return; }
    if ((o.beat -= dt) <= 0) { o.beat = o.t < 0 ? 0.07 : 0.05; this.spark(o); }
  }
  stands({ foot: f }) { return this.tall().some((c) => flat(c.foot.x, c.foot.z, f.x, f.z) < 0.01 && this.fair(c)); }
  begin(c) { this.on = { ...c, wet: c.wet || this.water(c), t: -BOLT.glows, beat: 0, hit: new Set() }; say('bolt-hum', c.foot.clone(), 1); }
  strike(o, run) {
    const P = run.player.position, far = flat(o.foot.x, o.foot.z, P.x, P.z); o.beat = 0; o.path = null; say('bolt-strike', o.foot.clone(), 1);
    if (far < 2.5) juice.feel(far < 0.9 ? 'impact-big' : 'impact');
    run.fx.burst(_c.copy(o.tip), [this.color], 10, 0.004, 0.5, o.foot.y);
    const R = this.shore?.ripples; if (R) for (let i = 0; i < 6 && o.wet.length; i++) { const w = o.wet[(Math.random() * o.wet.length) | 0]; R.push(w.x, w.z, 0.04, 1.2); }
  }
  // by the tall thing (from its foot to its tip), or in the water it has run into; each of them once
  catch(o, run) {
    const by = (p) => { _b.copy(o.tip).sub(o.foot); const u = Math.min(1, Math.max(0, _a.copy(p).sub(o.foot).dot(_b) / _b.lengthSq())); return _b.multiplyScalar(u).add(o.foot).distanceTo(p) < BOLT.near; };
    const wet = (p) => { const y = this.land.level(p.x, p.z); return flat(p.x, p.z, o.foot.x, o.foot.z) < BOLT.runs && y - this.land.at(p.x, p.z) > 0.006 && p.y < y + 0.012; };
    const away = (p) => { const d = V(p.x - o.foot.x, 0, p.z - o.foot.z); return d.lengthSq() < 1e-8 ? d.set(1, 0, 0) : d.normalize(); }, P = run.player.position;
    if (!o.hit.has(PLAYER) && !(run.polypT > 0)) { const near = by(P); if (near || wet(P)) { o.hit.add(PLAYER); bus.emit('damage_taken', { targetId: PLAYER, amount: near ? BOLT.hurt : BOLT.wet, source: 'lightning', knock: near, at: o.foot.clone() }); if (near) bus.emit('knockback', { targetId: PLAYER, dir: away(P), force: BOLT.push, launch: 0.35, slide: 0.16 }); } }
    for (const e of run.enemies.list) if (!e.dead && !e.under && !o.hit.has(e.id)) { const near = by(e.pos); if (!near && !wet(e.pos)) continue; o.hit.add(e.id); bus.emit('damage_taken', { targetId: e.id, amount: near ? BOLT.bug : BOLT.bugWet, color: this.color, source: 'lightning' }); }
  }

  // --- the light. One piece of ribbon, or a round glow
  quad(a, b, ta, tb, wide, bright) {
    if (this.n >= MOST) return; const { position: p, aTo: q, aHow: h } = this.g.attributes, k = this.n++ * 4;
    [[a, ta, -1, 0], [a, ta, 1, 0], [b, tb, -1, 1], [b, tb, 1, 1]].forEach(([at, to, x, y], i) => { p.setXYZ(k + i, at.x, at.y, at.z); q.setXYZ(k + i, to.x, to.y, to.z); h.setXYZW(k + i, x, y, wide, bright); });
  }
  glow(at, wide, bright, lies = 0) { if (this.n >= MOST) return; const { position: p, aTo: q, aHow: h } = this.g.attributes, k = this.n++ * 4; [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([x, y], i) => { p.setXYZ(k + i, at.x, at.y, at.z); q.setXYZ(k + i, 0, lies * 2, 0); h.setXYZW(k + i, x, y, wide, bright); }); }
  line(l, wide, bright, ends = 1) { const to = l.map((p, i) => l[Math.min(l.length - 1, i + 1)].clone().sub(l[Math.max(0, i - 1)]).normalize()); for (let i = 0; i < l.length - 1; i++) { const u = i / (l.length - 1); this.quad(l[i], l[i + 1], to[i], to[i + 1], wide * (1 - (1 - ends) * u), bright * (1 - 0.6 * (1 - ends) * u)); } }
  // a spark that crawls over the ground, from there, that way, that far
  crawl(x, z, a, long, wide, bright) { const { land } = this, l = jag(V(x, 0, z), V(x + Math.cos(a) * long, 0, z + Math.sin(a) * long), 0.3, 4); for (const p of l) p.y = Math.max(land.at(p.x, p.z), land.level(p.x, p.z)) + 0.005; this.line(l, wide, bright, 0.2); this.fork(l, long * 0.45, wide, bright); }
  // what it throws off to the side on the way: one or two thinner ones, along the same ground
  fork(l, long, wide, bright) { for (let i = 0; i < 2; i++) { const p = l[Math.floor(rnd(0.2, 0.8) * l.length)], a = Math.random() * TAU, far = long * rnd(0.4, 1), end = V(p.x + Math.cos(a) * far, p.y, p.z + Math.sin(a) * far); this.line(jag(p, end, 0.3, 3).map((q) => q.setY(p.y)), wide * 0.6, bright * 0.6, 0.1); } }
  hop(o, long, wide, bright) { const w = o.wet[(Math.random() * o.wet.length) | 0], near = o.wet.filter((q) => { const d = flat(q.x, q.z, w.x, w.z); return d > 0.03 && d < long; }); if (!near.length) return; const l = jag(w, near[(Math.random() * near.length) | 0], 0.3, 4); for (const p of l) p.y = w.y; this.line(l, wide, bright, 0.5); this.fork(l, long * 0.4, wide, bright); if (Math.random() < 0.5) this.glow(w, long * 0.8, bright * 0.3 * THREE.MathUtils.smoothstep(w.deep, 0.015, 0.04), 1); }      // (and the water round it is lit, not the bank)

  spark(o) {
    this.n = 0; const { foot, tip, t } = o;
    if (t < 0) {      // it is coming: more and more of them, and longer
      const k = 1 + t / BOLT.glows, on = 0.35 + 0.65 * k; this.glow(tip, 0.05 + 0.08 * k, on * rnd(0.6, 1)); this.glow(_c.copy(foot).setY(foot.y + 0.03), 0.1 + 0.14 * k, 0.6 * on * rnd(0.6, 1), 1);
      for (let i = 0, n = 5 + 9 * k; i < n; i++) { const a = Math.random() * TAU, l = (0.03 + 0.07 * k) * rnd(0.5, 1.2); this.line(jag(tip, V(tip.x + Math.cos(a) * l, tip.y + l * rnd(-0.2, 1.1), tip.z + Math.sin(a) * l), 0.25, 2), 0.006, on, 0.2); }
      for (let i = 0, n = 1 + 4 * k; i < n; i++) { const u = Math.random() * 0.8, a = Math.random() * TAU, at = (v) => foot.clone().lerp(tip, v).add(_a.set(Math.cos(a) * o.r * 1.1, 0, Math.sin(a) * o.r * 1.1)); this.line(jag(at(u), at(u + 0.2), 0.2, 3), 0.007, on); }
      for (let i = 0, n = 5 + 11 * k; i < n; i++) { const a = Math.random() * TAU, d = BOLT.near * Math.sqrt(Math.random()) * 0.8; this.crawl(foot.x + Math.cos(a) * d, foot.z + Math.sin(a) * d, a + rnd(-1.4, 1.4), rnd(0.05, 0.12), 0.005, on); }
      if (o.wet.length) for (let i = 0, n = 3 + 13 * k * Math.min(1, o.wet.length / 60); i < n; i++) this.hop(o, 0.14, 0.005, 0.8 * on);
    } else {      // three strokes down the one path, each weaker (with Reduce effects on, one that fades and never flickers), and then it glows out
      const stroke = juice.calm ? Math.max(0, 1 - t / 0.36) : t < 0.07 ? 1 : t < 0.12 ? 0.15 : t < 0.2 ? 0.75 : t < 0.27 ? 0.1 : t < 0.36 ? 0.4 : 0, left = Math.max(0, 1 - t / 0.5);
      if (stroke) {
        if (!o.path) { const top = V(tip.x + rnd(-0.7, 0.7), tip.y + 3.4, tip.z + rnd(-0.7, 0.7)), main = jag(top, tip, 0.15, 7); o.path = { main, off: Array.from({ length: 6 }, () => { const p = main[Math.floor(rnd(0.15, 0.85) * main.length)], l = rnd(0.25, 0.8); return jag(p, V(p.x + rnd(-l, l), p.y - l * rnd(0.4, 1), p.z + rnd(-l, l)), 0.22, 5); }), down: jag(tip, foot, 0.12, 5) }; }
        this.line(o.path.main, 0.05, stroke * 1.5); this.line(o.path.down, 0.04, stroke * 1.4); if (stroke > 0.3) for (const l of o.path.off) this.line(l, 0.022, stroke, 0.2);
        this.glow(tip, 0.35, stroke); this.glow(_c.copy(foot).setY(foot.y + 0.05), 0.55, stroke, 1);
      }
      if (left > 0) { for (let i = 0; i < 9; i++) this.crawl(foot.x, foot.z, (i + Math.random()) / 9 * TAU, BOLT.near * rnd(0.6, 1.1), 0.009, left); if (o.wet.length) for (let i = 0, n = 26 * Math.min(1, o.wet.length / 50); i < n; i++) this.hop(o, 0.26, 0.008, left); }
      const ember = Math.max(0, 1 - t / BOLT.gone); this.glow(tip, 0.07, 0.7 * ember * ember);
    }
    this.show();
  }
  show() { this.g.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0; if (this.n) for (const [name, n] of [['position', 3], ['aTo', 3], ['aHow', 4]]) { const a = this.g.attributes[name]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * n); a.needsUpdate = true; } }
  update(dt, { shore, glow }) {
    this.shore = shore; const o = this.on; if (!o || !glow) return;      // (and its light lies on everything round about)
    const k = o.t < 0 ? (0.25 + 0.4 * (1 + o.t / BOLT.glows)) * (juice.calm ? 0.85 : rnd(0.7, 1)) : 1.1 * Math.max(0, 1 - o.t / 0.45); if (k > 0) glow.hold(_c.copy(o.foot).setY(o.foot.y + 0.08), this.color, o.t < 0 ? BOLT.near : 1.1, k);
  }
}
export function buildBolt(ctx) { const bolt = new Bolt(ctx); return { bolt, tick: (run, dt) => bolt.tick(run, dt), update: (dt, view) => bolt.update(dt, view), sleep: () => bolt.clear() }; }
