// The dead jellies the Stillclaw wears (stillclaw.js): the player's last one and two more of their own (deaths.js `pastSelves`), each with its own type's attack where the pool of six has it, the rest dealt anew each fight, never two alike; sitting in the salt on its back with their long arms hanging over the
// rim of its shell. They hang limp, and swing as it moves, until the second part (`light`); then they jerk awake, and each keeps to its own Element's attack, laid over whatever the crab itself is doing.
//
//   each is its own target with its own small Health. What can be reached of it is its arms, at the rim on its side: stand in front of the crab and you hit the crab,
//   stand to a side of it or behind and you hit the jelly there (`aside`). Broken, its attack is gone and so is all it had begun, and its light goes into the ground
//   one attack begins at a time, none while `fight.busy`, and never the same jelly twice running while there is another
//
// An attack is a function of CASTS: `name(c, dt, P)`, called every frame until it sets c.over. c.t: s in; c.now(t): is this the frame that passes t? Its Warnings are c.mark(…)
// (gold: the crab's), gone with it. What it leaves on the ground is `this.leave(…)`, which bites or slides whoever stands on it, by itself.
// Every blow of theirs is answered by the floor (`fight.dread`), always inside what was marked.
// How all of it looks is stillclaw-worn-looks.js. Numbers: content/bosses.kdl (worn, and one line for each).
import * as THREE from 'three';
import { pastSelves } from './deaths.js';
import { coloursOf } from './underbell-kept.js';
import { BEAM, BOLT, CLOUD, FLAME, GUST, ICE, POISON, SCORCH, WornLooks } from './stillclaw-worn-looks.js';
import { PAN } from './stillclaw-pan.js';
import { SIZE } from './stillclaw-model.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { TeleMaterial, blastHits, laneHits } from './vfx.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';

const { sin, cos, hypot, max, min, exp, atan2, abs, PI, sqrt } = Math, V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), _q = new THREE.Quaternion(), _p = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const clamp = (x) => max(0, min(1, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, turn = (a) => atan2(sin(a), cos(a)), bits = () => LOOK.list('stillclaw-bits', ['#d5dee8', '#9fb0c2', '#f2f6fa']);
export const POOL = ['wind', 'lightning', 'fire', 'ice', 'poison', 'prism'];
const RIM = [[0.37, -0.03, 0], [-0.37, -0.03, 0], [0, -0.03, -0.26]];     // where each one's arms go over the edge of the shell (the crab's own m: x its left, z ahead)
const UNDER = 0.3 * SIZE;                                                  // m from the middle of the crab: under its shell, where no ember is thrown
const RAYS = 56;                                                          // how finely the wind feels for the salt it breaks on
// how far from (x, z) along the unit (dx, dz) it is to a circle r m round the middle of the pan
const toRim = (x, z, dx, dz, r = PAN) => { const b = x * dx + z * dz; return max(0, -b + sqrt(max(0, b * b - (x * x + z * z - r * r)))); };

export class Worn {
  constructor(scene, shore, fight) {
    this.scene = scene; this.shore = shore; this.fight = fight; this.S = fight.def.skills; this.looks = new WornLooks(scene, shore.uniforms.uJ); this.size = LOOK.num('stillclaw-worn-size', 1.7) * SIZE; this.heart = 0;
    this.t = 0; this.lit = false; this.push = V(); this.cast = null; this.wait = this.S.worn.first; this.bag = []; this.left = []; this.bit = {}; this.was = V(); this.going = V();
    this.dead = pastSelves('stillclaw', 'shore', 3, true); this.jellies = [0, 1, 2].map((i) => new Bell(this, i, this.dead[i])); this.deal(this.draw()); this.place(0);
  }
  draw() {
    const three = [0, 1, 2].map((i) => { const own = this.dead[i]?.jelly; return POOL.includes(own) && this.dead.findIndex((d) => d.jelly === own) === i ? own : null; }), l = POOL.filter((n) => !three.includes(n));
    return three.map((n) => n || l.splice(Math.floor(Math.random() * l.length), 1)[0]);
  }
  deal(three) { this.three = three; this.jellies.forEach((j, i) => { j.name = three[i]; j.color.set(LOOK.color('stillclaw-worn-' + j.name, '#ffffff')); }); }
  get alive() { let n = 0; for (const j of this.jellies) if (!j.dead) n++; return n; }
  // they wake: from now on they can be hit, and cast
  light() { if (this.lit) return; this.lit = true; const hp = Math.round(this.fight.maxHp * this.S.worn.hp); for (const j of this.jellies) { j.hp = j.maxHp = hp; j.wakes = 0.28 * j.i; this.fight.enemies.addProxy(j); } }
  // jelly i's light is let go (the ending): it is empty then, and nothing breaks
  free(i) { const j = this.jellies[i]; if (j.freed) return null; j.freed = j.dead = true; this.unlist(j); return j.at; }
  leaves() { return this.jellies.map((j) => (j.dead && !j.freed ? 'broken' : 'whole')); }
  unlist(j) { if (j.entry) { j.entry.dead = true; this.fight.enemies.byId.delete(j.entry.id); j.entry = null; } }

  update(dt, P) {
    const F = this.fight, S = this.S.worn; this.t += dt; this.push.set(0, 0, 0);
    // which way the jelly has been going, over the last 0.2 s or so
    if (dt > 0) { _a.subVectors(P, this.was).setY(0).divideScalar(dt); if (_a.lengthSq() < 9) this.going.lerp(_a, 1 - exp(-8 * dt)); this.was.copy(P); }
    this.place(dt);
    if (F.dead || F.changing) { this.stop(); if (F.dead) for (const l of this.left) l.life = min(l.life, l.t + 0.6); }
    else if (this.lit && !this.cast && !F.busy && this.alive && (this.wait -= dt) <= 0) { const j = this.next(); this.begin(j.name, j); this.wait = S.every * (F.part > 2 ? S.faster : 1) * S.fewer ** (3 - this.alive); }
    const c = this.cast; if (c) { c.was = c.t; c.t += dt; CASTS[c.name].call(this, c, dt, P); if (c.over) this.stop(); }
    this.lie(dt, P); this.looks.update(dt);
  }
  next() {   // (never the same one twice running while another is left)
    const up = (i) => !this.jellies[i].dead; if (!this.bag.some(up)) this.bag = [0, 1, 2].sort(() => Math.random() - 0.5);
    const on = this.bag.filter(up), i = on.find((i) => i !== this.last) ?? on[0]; this.bag.splice(this.bag.indexOf(i), 1); this.last = i; return this.jellies[i];
  }
  begin(name, j = this.jellies[0]) {
    this.stop(); const F = this.fight, c = this.cast = { name, j, S: this.S[name], t: 0, was: 0, marks: [], orbs: [], lines: [], from: V().set(F.at.x, F.y0, F.at.z), aim: atan2(this.was.x - F.at.x, this.was.z - F.at.z) };
    c.now = (t) => c.t >= t && c.was < t; c.mark = (...a) => { const w = F.mark(...a); c.marks.push(w); return w; }; c.unmark = (w) => { const i = c.marks.indexOf(w); if (i >= 0) { c.marks.splice(i, 1); F.unmark(w); } return null; };
    return c;
  }
  stop() { const c = this.cast; if (!c) return; for (const w of c.marks) this.fight.unmark(w); for (const m of c.orbs) this.fight.fx.free(m); for (const l of c.lines) l.life = min(l.life, l.t + 0.12); this.cast = null; }

  // ---------------------------------------------------------------- the three of them
  // they are not its own flesh: each is a dead weight on a stalk, and lags behind whatever the crab does. Slack they swing a long way and slowly; lit they jerk upright, shiver, and clench with its heart
  place(dt) {
    const F = this.fight, M = F.model, was = this.heart, beat = F.dread?.F?.uBeat?.value.z; this.heart = juice.calm ? 0.3 : beat ?? (this.lit ? lub(this.t * [1, 1.4, 2][F.part - 1]) : 0); this.looks.heart.value = this.heart; const thump = this.heart > 0.45 && was <= 0.45;      // (stillclaw-dread.js has its heart)
    for (const j of this.jellies) {
      const s = M.seats[j.i], c = this.cast?.j === j ? this.cast : null, W = j.sways; j.at.copy(s.at).addScaledVector(s.up, 0.028 * SIZE); M.out(...RIM[j.i], j.position);
      j.show = min(1, j.show + dt * 1.6); if (this.lit && !j.awake && (j.wakes -= dt) <= 0) { j.awake = true; j.strain = 1; W.vx = s.up.x * 9 + 11 * sin(j.i * 2.4 + this.t); W.vz = s.up.z * 9 + 11 * cos(j.i * 2.4 + this.t); sfx.stillLight(j.i); F.fx.burst(j.at, bits(), 14, 0.007, 0.7, F.y0); F.fx.glow.emit(j.at, j.color, 0.16, 0.5, 0.45, 1); F.fx.impact(j.at, j.color, 0.05, 14); }
      const want = j.freed ? 0 : j.awake ? 1 : 0.06 + 0.05 * sin(this.t * 1.3 + j.i * 2); j.lit += (want - j.lit) * (1 - exp(-(j.awake ? 14 : 4) * dt)); j.strain += ((c && !c.gone ? 1 : 0) - j.strain) * (1 - exp(-(c ? 5 : 3) * dt)); j.kick *= exp(-7 * dt); j.flash = max(0, j.flash - dt * 6);
      if (j.dead) { j.lit *= exp(-6 * dt); j.broken = j.freed ? 0 : min(1, j.broken + dt * 5); this.sink(j, dt); }
      // limp it lies outward over the rim; awake it stands up; to strike it leans out over the jelly it is after, and is thrown back as it lets go. All of it on a spring, that the crab's own starts and stops jerk
      _a.subVectors(j.position, j.at).setY(0).normalize(); _b.subVectors(this.was, j.at).setY(0).normalize(); const up = j.awake && !j.dead, limp = 0.70 * (1 - j.lit) + 0.3 * j.broken, lean = 0.62 * j.strain + 0.10 * j.lit - 0.8 * j.kick, shiver = up && !juice.calm ? (0.02 + 0.07 * j.strain) * sin(this.t * 71 + j.i * 2) : 0;
      if (dt > 0 && j.seen) { _d.subVectors(j.at, j.old).divideScalar(dt); if (_d.lengthSq() > 16) _d.setLength(4); W.vx -= (_d.x - j.goes.x) * 3.2; W.vz -= (_d.z - j.goes.z) * 3.2; j.goes.copy(_d); if (up && thump) { const a = j.i * 2.1 + this.t * 5; W.vx += 1.1 * sin(a); W.vz += 1.1 * cos(a); } } j.old.copy(j.at); j.seen ||= dt > 0;
      const gx = _a.x * limp + _b.x * lean, gz = _a.z * limp + _b.z * lean; swing(W, gx, gz, up ? 15 : 6.5, up ? 0.32 : 0.13, dt); const l = hypot(W.x, W.z); if (l > 1.1) { W.x *= 1.1 / l; W.z *= 1.1 / l; }
      _c.copy(s.up); _c.x += W.x + shiver * _b.z; _c.z += W.z - shiver * _b.x; _c.normalize(); _q.setFromUnitVectors(UP, _c);
      const yaw = atan2(_b.x, _b.z), rest = atan2(_a.x, _a.z); j.yaw += turn((up ? yaw : rest) - j.yaw) * (1 - exp(-(c ? 12 : 5) * dt)); _q.multiply(_p.setFromAxisAngle(UP, j.yaw));
      this.looks.bell(j.i, j.at, _q, this.size, j.position, j.color, j.own, j.show, j.lit, j.strain, j.flash, j.broken, (W.x - gx) * 0.22, (W.z - gz) * 0.22);
      if (up) F.fx.glow.hold(j.at, j.color, 0.14 + 0.05 * this.heart + 0.12 * j.strain, 0.08 + 0.12 * this.heart + 0.32 * j.strain);
    }
  }
  hurt(j, amount, color, feedback) {
    const F = this.fight; j.hp -= amount; j.flash = 1; F.fx.number(_a.copy(j.position).setY(j.position.y + 0.06), amount, color, 15, feedback); F.fx.burst(j.position, [j.color, '#e8eef5'], 3, 0.004, 0.3, F.y0);
    if (j.hp > 0) return;
    j.hp = 0; j.dead = true; j.entry = null; if (this.cast?.j === j) this.stop(); for (const l of this.left) if (l.j === j) l.life = min(l.life, l.t + 0.6);
    sfx.stillOut(); juice.feel('kill-big'); F.fx.impact(j.at, j.color, 0.08, 22); F.fx.burst(j.at, [...bits(), j.color], 18, 0.008, 0.8, F.y0); j.soul = { p: j.at.clone(), t: 0 };
  }
  // what lit it runs down off the shell and away into the ground
  sink(j, dt) {
    const s = j.soul; if (!s) return; s.t += dt; const F = this.fight, u = clamp(s.t / 0.9); _a.copy(j.at).lerp(j.position, min(1, u * 1.6)); if (u > 0.6) _a.y = F.y0 + (j.position.y - F.y0) * (1 - smooth(0.6, 1, u)); s.p.copy(_a);
    F.fx.glow.hold(s.p, j.color, 0.10 * (1 - 0.5 * u), 1 - 0.4 * u); F.fx.glow.emit(s.p, j.color, 0.03, 0.005, 0.5, 0.7);
    if (u >= 1) { this.shore.weave?.pulse(s.p.x, s.p.z, 1); F.fx.impact(s.p, j.color, 0.05, 12); this.looks.floor(SCORCH, s.p.x, F.y0 + 0.004, s.p.z, 0, 0.02, 0.10, 2.5, j.color); j.soul = null; }
  }
  // the player to one side of the crab, with a living jelly of its there in reach: that is what is hit, so the crab itself stands back. (Called once the fight has found the crab's own nearest)
  aside(P) {
    if (!this.lit) return; const F = this.fight, M = F.model, at = atan2(P.x - M.at.x, P.z - M.at.z); if (abs(turn(at - M.face)) < 0.55) return;
    let best = null, far = 9; for (const j of this.jellies) { const d = abs(turn(atan2(j.position.x - M.at.x, j.position.z - M.at.z) - at)); if (d < far) { far = d; best = j; } }
    if (best.dead || best.immune || hypot(best.position.x - P.x, best.position.y - P.y - 0.06, best.position.z - P.z) - best.r > 0.34) return; M.out(0, 0.02, 0, F.pos); F.r = 0.04;
  }

  // ---------------------------------------------------------------- what they leave on the ground
  leave(kind, x, z, yaw, wide, long, life, S, j) { const l = this.looks.floor(kind, x, this.fight.y0 + 0.004, z, yaw, wide, long, life, j.color); l.j = j; l.S = S; this.left.push(l); return l; }
  on(l, P, by = 0) { const dx = P.x - l.x, dz = P.z - l.z; if (l.kind !== ICE) return hypot(dx, dz) < l.wide + by; const s = sin(l.yaw), c = cos(l.yaw), u = dx * s + dz * c; return abs(dx * c - dz * s) < l.wide + by && u > -l.long - by && u < l.long * (2 * l.run - 1) + by; }
  lie(dt, P) {
    const F = this.fight; let n = 0; for (const l of this.left) if (l.t < l.life) this.left[n++] = l; this.left.length = n;
    for (const l of this.left) {
      const S = l.S; if (l.kind === FLAME && Math.random() < dt * 16) { const a = Math.random() * 6.3, r = l.wide * sqrt(Math.random()) * 0.85; F.fx.glow.emit(_a.set(l.x + sin(a) * r, l.y + 0.008, l.z + cos(a) * r), l.color, 0.05, 0.012, 0.55, 0.8 * min(1, (l.life - l.t) * 2), _b.set(0, 0.17, 0)); }
      if (l.kind === POISON && Math.random() < dt * 7) { const a = Math.random() * 6.3, r = l.wide * Math.random(); F.fx.glow.emit(_a.set(l.x + sin(a) * r, l.y + 0.01, l.z + cos(a) * r), l.color, 0.035, 0.07, 1.1, 0.28, _b.set(0, 0.06, 0)); }
      if (F.dead || l.life - l.t < 0.3 || l.t < 0.25 || P.y > l.y + 0.045 || !this.on(l, P, 0.012)) continue;
      if (l.kind === ICE) { bus.emit('status_applied', { targetId: PLAYER, status: 'slip', duration: 0.3 }); continue; }
      if (l.kind === POISON) bus.emit('status_applied', { targetId: PLAYER, status: 'slow', duration: 0.25, strength: S.slow });
      if (this.t - (this.bit[l.kind] ?? -9) < S.gap) continue; this.bit[l.kind] = this.t;          // (a small hit, over and over while you stand in it: no shake, no shove)
      bus.emit('damage_taken', { targetId: PLAYER, amount: S.bite, source: 'boss', from: 'stillclaw-' + l.j.name, at: _a.set(l.x, l.y, l.z).clone() }); F.fx.impact(_b.copy(P).setY(P.y + 0.03), l.color, 0.03, 8);
    }
  }
  // a lane of Warning from (ax, az) to (bx, bz)
  lane(w, ax, az, bx, bz) { const l = hypot(bx - ax, bz - az); w.move(ax, az); w.turn(atan2(bx - ax, bz - az)); w.len = l; w.floor.scale.z = w.vol.scale.z = max(0.01, l); }
  // whether the jelly is in that lane
  inLane(w, P) { return laneHits(_a.set(w.x, this.fight.y0, w.z), _b.set(sin(w.yaw), 0, cos(w.yaw)), w.len, w.width, w.height, P, this.fight.body); }
  // it lets go: its light bursts out of it, it is thrown back on its stalk, the crab under it is jolted and the eye is knocked the way it struck
  let_(c, big = 1) {
    const F = this.fight, j = c.j, W = j.sways; c.gone = true; j.kick = big; _c.subVectors(this.was, j.at).setY(0).normalize(); W.vx -= _c.x * 8 * big; W.vz -= _c.z * 8 * big; F.fx.impact(j.at, j.color, 0.07 * big, 20); F.fx.burst(j.at, [j.color, ...bits()], Math.round(7 * big), 0.006, 0.8, F.y0);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; F.fx.glow.emit(j.at, j.color, 0.05, 0.01, 0.35, 0.8, _d.set(sin(a) * 0.5 + _c.x * 0.7, 0.25 * (i % 3), cos(a) * 0.5 + _c.z * 0.7)); } F.dread.kick(_c, 0.4 * big); _c.negate(); F.model.jolt(_c, 0.3 * big);
  }
  dispose() { this.stop(); for (const j of this.jellies) this.unlist(j); this.left.length = 0; this.looks.dispose(); }
  warm() { const L = this.looks; for (const k of [FLAME, ICE, POISON, SCORCH]) L.floor(k, 0, 0.1, 0.4, 0, 0.1, 0.1, 0.1, this.jellies[0].color); for (const k of [BOLT, BEAM, GUST, CLOUD]) L.line(k, _a.set(0, 0.2, 0.4), _b.set(0.2, 0.2, 0.4), 0.01, 0.1, this.jellies[0].color); L.update(0); }
}

// a weight on a spring, two ways at once: toward (gx, gz), `w` how stiff (rad/s), `z` how damped. Solved exactly, whatever dt is
function swing(s, gx, gz, w, z, dt) { const wd = w * sqrt(1 - z * z), e = exp(-z * w * dt), c = cos(wd * dt), k = sin(wd * dt) / wd, x = s.x - gx, y = s.z - gz, vx = s.vx, vy = s.vz; s.x = gx + e * (x * c + (vx + z * w * x) * k); s.vx = e * (vx * c - (z * w * vx + w * w * x) * k); s.z = gz + e * (y * c + (vy + z * w * y) * k); s.vz = e * (vy * c - (z * w * vy + w * w * y) * k); }
// a heart, 0..1, `t` beats in: lub, dub, and a wait
const lub = (t) => { t -= Math.floor(t); return exp(-(((t - 0.08) / 0.055) ** 2)) + 0.75 * exp(-(((t - 0.32) / 0.075) ** 2)); };

// one of them, as the player's shots know it (enemies.js addProxy): `position` is where its arms go over the rim, the part of it that can be reached
class Bell {
  constructor(worn, i, dead) { Object.assign(this, { worn, i, own: dead ? coloursOf(dead, true) : null,      // (own: its own colours, when it was the player's)
    name: '', color: new THREE.Color(), position: V(), at: V(), r: 0.07, hp: 1, maxHp: 1, dead: false, freed: false, awake: false, wakes: 0, show: 0, lit: 0, strain: 0, kick: 0, sways: { x: 0, z: 0, vx: 0, vz: 0 }, old: V(), goes: V(), seen: false, flash: 0, broken: 0, yaw: 0, soul: null }); }
  center(out = V()) { return out.copy(this.position); }
  get immune() { return !this.awake || this.worn.fight.immune; }
  damage(amount, color = '#fff', feedback = {}) { if (!this.dead && !this.immune) this.worn.hurt(this, amount, color, feedback); }
}

const CASTS = {
  // ---------------------------------------------------------------- Wind: the whole of a fan, but for what stands behind salt
  wind(c, dt, P) {
    const S = c.S, F = this.fight, k = c.t / S.windup, on = c.t - S.windup;
    if (!c.w) {                                                                 // one Warning of its own shape: every ray of it ends where the wind does (normals only so that the shader the other Warnings built fits it)
      sfx.stillGustUp(S.windup); c.reach = new Float32Array(RAYS + 1); const w = c.w = c.mark('wedge', c.from.x, c.from.z, { r: PAN, half: S.half, yaw: c.aim, height: 0.3 }), at = new Float32Array((RAYS + 1) * 9 * 3), uv = [], ix = [];
      for (let i = 0; i <= RAYS; i++) for (let q = 0; q <= 8; q++) { uv.push(i / RAYS, 1 - q / 8); if (i && q) { const o = i * 9 + q; ix.push(o - 10, o - 9, o, o - 10, o, o - 1); } }
      const g = c.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(at.length), 3)); g.setIndex(ix); w.floor.geometry = g; w.floor.material.dispose(); w.floor.material = new TeleMaterial(F.color, 'strip'); w.floor.scale.setScalar(1); w.wind = c; const done = w.done; w.done = () => { done(); g.dispose(); };
    }
    let sum = 0; for (const q of F.salt.list) if (q.on) sum += 1 + q.mid.x * 3.7 + q.mid.z * 7.1;
    if (sum !== c.sum) { c.sum = sum; feel(this, c); }
    const a = turn(atan2(P.x - c.from.x, P.z - c.from.z) - c.aim), d = hypot(P.x - c.from.x, P.z - c.from.z), i = Math.round((a / S.half + 1) / 2 * RAYS), open = abs(a) < S.half && d < c.reach[i] + 0.01;
    if (on < 0) { c.w.set(k); if (Math.random() < dt * 30 * k) { const s = (Math.random() * 2 - 1) * S.half * 1.4 + c.aim, r = 0.5 + 0.4 * Math.random(); F.fx.glow.emit(_a.set(c.from.x + sin(s) * r, F.y0 + 0.1 + Math.random() * 0.3, c.from.z + cos(s) * r), c.j.color, 0.012, 0.004, 0.45, 0.7, _b.subVectors(c.j.at, _a).multiplyScalar(1.9)); } return; }   // (it breathes in: the air runs back to it)
    if (c.now(S.windup)) { c.w = c.unmark(c.w) || c.marks[0] || {}; this.let_(c, 1); c.gone = false; sfx.stillGust(S.time); juice.shake(LOOK.num('stillclaw-gust-shake', 0.16)); _c.set(sin(c.aim), 0.15, cos(c.aim)); F.dread.spray(_d.copy(c.from).addScaledVector(_c, 0.4), _c, 0.9); if (open) F.struck(S.dmg, c.from, S.knock, 'wind', P); }
    const force = smooth(0, 0.12, on) * smooth(S.time, S.time - 0.35, on); if (open) this.push.set(P.x - c.from.x, 0, P.z - c.from.z).normalize().multiplyScalar(S.speed * force);
    for (c.owed = (c.owed || 0) + dt * 120 * force; c.owed >= 1; c.owed--) {     // streaks of it, and salt off the floor; each dies where the wind does
      const u = Math.random(), s = c.aim + (u * 2 - 1) * S.half * 0.97, far = c.reach[Math.round(u * RAYS)], from = 0.34 + Math.random() * 0.3, y = F.y0 + 0.02 + Math.random() ** 2 * 0.24, v = 2.3; if (far - from < 0.12) continue; _c.set(sin(s), 0, cos(s));
      const l = this.looks.line(GUST, _a.copy(c.from).addScaledVector(_c, from).setY(y), _b.copy(_a).addScaledVector(_c, min(0.34, far - from - 0.05)), 0.008 + 0.012 * Math.random(), max(0.08, (far - from - 0.24) / v), c.j.color); l.v.copy(_c).multiplyScalar(v);
      F.fx.glow.emit(_a.setY(F.y0 + 0.015), this.dust ||= new THREE.Color('#dfe6ee'), 0.018, 0.03, 0.5, 0.7, _d.copy(_c).multiplyScalar(1.5).setY(0.1));
    }
    if (on >= S.time) { c.gone = true; c.over = true; }
  },

  // ---------------------------------------------------------------- Lightning: from piece to piece of what stands
  lightning(c, dt, P) {
    const S = c.S, F = this.fight, y = F.y0, end = S.windup;
    if (!c.on) {                                                                // its way: from the piece nearest the crab, each time on to the nearest it has not been to
      sfx.stillBoltUp(end); c.gap = 0; c.on = []; const all = F.salt.standing; let x = c.from.x, z = c.from.z; while (all.length && c.on.length < S.most) { let b = 0, far = 9; all.forEach((q, i) => { const d = hypot(q.mid.x - x, q.mid.z - z); if (d < far) { far = d; b = i; } }); const q = all.splice(b, 1)[0]; c.on.push(q); x = q.mid.x; z = q.mid.z; }
      c.pts = Array.from({ length: S.most }, () => ({ x: 0, z: 0 })); c.go = [];
    }
    if (c.t < end || c.now(end)) {
      let n = 0; for (const q of c.on) if (q.on) { c.pts[n].x = q.mid.x; c.pts[n++].z = q.mid.z; }
      if (n < 2) { if (!n) { c.pts[0].x = c.from.x + sin(c.aim) * 0.3; c.pts[0].z = c.from.z + cos(c.aim) * 0.3; } c.to ??= { x: P.x, z: P.z }; const a = c.pts[0], dx = c.to.x - a.x, dz = c.to.z - a.z, l = hypot(dx, dz) || 1, far = toRim(a.x, a.z, dx / l, dz / l); c.pts[1].x = a.x + dx / l * far; c.pts[1].z = a.z + dz / l * far; n = 2; }
      while (c.go.length < n - 1) c.go.push(c.mark('strip', 0, 0, { width: S.width, len: 1, height: S.height })); while (c.go.length > n - 1) c.unmark(c.go.pop());
      c.go.forEach((w, i) => { this.lane(w, c.pts[i].x, c.pts[i].z, c.pts[i + 1].x, c.pts[i + 1].z); w.set(c.t / end); });
      if ((c.gap -= dt) <= 0 && c.t < end) { const k = c.t / end; c.gap = 0.30 - 0.2 * k; const i = Math.floor(Math.random() * n); _a.set(c.pts[i].x, y + 0.24, c.pts[i].z); F.fx.glow.emit(_a, c.j.color, 0.05 + 0.05 * k, 0.02, 0.16, 0.9); this.looks.line(BOLT, _a, _b.copy(_a).add(_c.set(Math.random() - 0.5, -0.1 + Math.random() * 0.5, Math.random() - 0.5).multiplyScalar(0.12 + 0.1 * k)), 0.006, 0.1, c.j.color); if (k > 0.35) this.looks.line(BOLT, c.j.at, _b.copy(c.j.at).add(_c.set(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(0.25)), 0.006, 0.09, c.j.color); }   // (each piece hums, and spits)
      if (!c.now(end)) return;
      this.let_(c, 1.3); sfx.stillBolt(); juice.shake(LOOK.num('stillclaw-bolt-shake', 0.24)); this.looks.line(BOLT, c.j.at, _b.set(c.pts[0].x, y + 0.2, c.pts[0].z), 0.045, S.on + 0.12, c.j.color); for (let i = 0; i <= c.go.length; i++) { const q = c.pts[i]; F.dread.quake(q.x, q.z, 0.45); this.looks.line(BOLT, _a.set(q.x, y + 0.02, q.z), _b.set(q.x + 0.1 * sin(i * 5), y + 0.6, q.z + 0.1 * cos(i * 5)), 0.02, S.on, c.j.color); } F.dread.spray(_b.set(c.pts[c.go.length].x, y, c.pts[c.go.length].z), UP, 0.7); c.lanes = c.go.map((w) => ({ x: w.x, z: w.z, yaw: w.yaw, len: w.len, width: w.width, height: w.height }));
      for (const w of c.lanes) { const s = sin(w.yaw), k = cos(w.yaw), x = w.x + s * w.len, z = w.z + k * w.len; this.looks.line(BOLT, _a.set(w.x, y + 0.10, w.z), _b.set(x, y + 0.10, z), 0.045, S.on + 0.12, c.j.color); this.looks.line(BOLT, _a.setY(y + 0.03), _b.setY(y + 0.03), 0.02, S.on + 0.05, c.j.color); this.looks.floor(SCORCH, w.x + s * w.len / 2, y + 0.004, w.z + k * w.len / 2, w.yaw, S.width / 2, w.len / 2, 2.4, c.j.color); F.fx.impact(_b.setY(y + 0.06), c.j.color, 0.05, 12); F.fx.burst(_b, bits(), 6, 0.005, 0.5, y); }
      while (c.go.length) c.unmark(c.go.pop());
    }
    if (c.t < end + S.on) { for (const w of c.lanes) if (this.inLane(w, P)) F.struck(S.dmg, _d.set(P.x - cos(w.yaw) * side(w, P), P.y, P.z + sin(w.yaw) * side(w, P)), S.knock, 'lightning', P, 0.08); } else c.over = true;
  },

  // ---------------------------------------------------------------- Fire: embers, one after another, along the way the jelly is going
  fire(c, dt, P) {
    const S = c.S, F = this.fight, y = F.y0, edge = PAN - S.radius * 0.8;
    if (!c.spots) {
      const v = this.going; let a = hypot(v.x, v.z) > 0.12 ? atan2(v.x, v.z) : c.aim + (Math.random() < 0.5 ? 1 : -1) * PI / 2, x = P.x, z = P.z; c.spots = [];
      for (let i = 0; i < S.count; i++) { let nx, nz, k = 0; const s = turn(atan2(x, z) - a) > 0 ? -1 : 1; do { const b = a - s * k * 0.12; nx = x + sin(b) * S.apart; nz = z + cos(b) * S.apart; if (hypot(nx, nz) < edge && hypot(nx - c.from.x, nz - c.from.z) > UNDER) { a = b; break; } } while (++k < 27); x = nx; z = nz; c.spots.push({ x, z }); }   // (where the pan ends, the row bends along its rim)
    }
    c.spots.forEach((q, i) => {
      const t = c.t - i * S.next; if (t < 0 || q.down) return;
      if (!q.w) { q.w = c.mark('disc', q.x, q.z, { r: S.radius }); sfx.stillEmber(i); c.j.kick = 0.55; F.fx.impact(c.j.at, c.j.color, 0.03, 8); q.from = c.j.at.clone(); q.orb = F.fx.orb(c.j.color, 0.016); c.orbs.push(q.orb); }
      const u = t / S.windup; q.w.set(u); q.orb.position.lerpVectors(q.from, _a.set(q.x, y, q.z), min(1, u)); q.orb.position.y += 0.42 * 4 * u * (1 - u) * 0.6; F.fx.orbTick(q.orb, dt, 0.8);
      if (u < 1) return;
      q.down = true; q.w = c.unmark(q.w); F.fx.free(q.orb); c.orbs.splice(c.orbs.indexOf(q.orb), 1); sfx.stillFlame(); juice.feel('hit-big'); _a.set(q.x, y, q.z); F.dread.quake(q.x, q.z, 0.4); F.dread.spray(_a, UP, 0.35); F.fx.impact(_d.copy(_a).setY(y + 0.02), c.j.color, 0.07, 18); F.fx.burst(_d, [c.j.color, '#ffc566', '#382b28'], 9, 0.006, 0.6, y);
      if (blastHits(_a, S.radius, P, F.body)) F.struck(S.dmg, _a, S.knock, 'fire', P); this.leave(FLAME, q.x, q.z, 0, S.radius, S.radius, S.burns, S, c.j);
    });
    if (c.t >= (S.count - 1) * S.next) c.gone = true; if (c.spots.every((q) => q.down)) c.over = true;
  },

  // ---------------------------------------------------------------- Ice: a fan of lanes, and the gaps between them
  ice(c, dt, P) {
    const S = c.S, F = this.fight, end = S.windup, y = F.y0;
    if (!c.go) { sfx.stillIceUp(end); c.go = Array.from({ length: S.count }, () => c.mark('strip', 0, 0, { width: S.width, len: 1, height: S.height })); }
    if (c.t < end || c.now(end)) {
      if (end - c.t > S.lock || !c.laid) { c.laid = true; c.aim += turn(atan2(P.x - c.from.x, P.z - c.from.z) - c.aim) * (1 - exp(-6 * dt)); c.go.forEach((w, i) => { const a = c.aim + (i - (S.count - 1) / 2) * S.spread, s = sin(a), k = cos(a), x = c.from.x + s * 0.32, z = c.from.z + k * 0.32; this.lane(w, x, z, x + s * toRim(x, z, s, k), z + k * toRim(x, z, s, k)); }); }
      for (const w of c.go) w.set(c.t / end); if (Math.random() < dt * 26) F.fx.glow.emit(_a.copy(c.j.at).add(_b.set(Math.random() - 0.5, Math.random() * 0.6, Math.random() - 0.5).multiplyScalar(0.3)), c.j.color, 0.012, 0.003, 0.4, 0.9, _b.multiplyScalar(-2));
      if (!c.now(end)) return;
      this.let_(c, 1.2); sfx.stillIce(); juice.shake(LOOK.num('stillclaw-ice-shake', 0.18)); _b.set(sin(c.aim), 0.3, cos(c.aim)); F.dread.quake(c.from.x + _b.x * 0.35, c.from.z + _b.z * 0.35, 0.6); F.dread.spray(_a.copy(c.from).addScaledVector(_b, 0.35), _b, 0.6); c.lanes = c.go.map((w) => { const l = { x: w.x, z: w.z, yaw: w.yaw, len: w.len, width: w.width, height: w.height }, s = sin(w.yaw), k = cos(w.yaw); l.ice = this.leave(ICE, w.x + s * w.len / 2, w.z + k * w.len / 2, w.yaw, S.width / 2, w.len / 2, S.stay + S.run, S, c.j); l.ice.run = 0; this.looks.line(BEAM, c.j.at, _a.set(w.x, y + 0.02, w.z), 0.012, 0.22, c.j.color); return l; }); while (c.go.length) c.unmark(c.go.pop());
    }
    const run = min(1, (c.t - end) / S.run); for (const w of c.lanes) {
      const s = sin(w.yaw), k = cos(w.yaw), full = w.len; w.ice.run = run; _a.set(w.x + s * full * run, y + 0.03, w.z + k * full * run); F.fx.glow.emit(_a, c.j.color, 0.09, 0.03, 0.22, 0.9); if (Math.random() < dt * 40) F.fx.burst(_a, ['#e6f6ff', c.j.color], 4, 0.009, 0.7, y);
      w.len = full * run; if (this.inLane(w, P)) F.struck(S.dmg, _d.set(P.x - s * 0.1, P.y, P.z - k * 0.1), S.knock, 'ice', P); w.len = full;
    }
    if (run >= 1) c.over = true;
  },

  // ---------------------------------------------------------------- Poison: a cloud that comes after you, stops, and bursts
  poison(c, dt, P) {
    const S = c.S, F = this.fight, y = F.y0, stop = S.falls + S.follow, end = stop + S.windup;
    if (!c.at) { sfx.stillCloud(end); c.at = V().copy(c.j.at); c.low = V().set(c.from.x + sin(c.aim) * 0.5, y, c.from.z + cos(c.aim) * 0.5); c.j.kick = 0.8; c.fog = [0, 1].map(() => { const l = this.looks.line(CLOUD, c.at, c.at, 0.1, end, c.j.color); c.lines.push(l); return l; }); c.puffs = Array.from({ length: 7 }, (_, i) => ({ a: i * 0.9, r: i ? 0.5 + 0.12 * (i % 3) : 0, h: 0.06 + 0.035 * (i % 4) })); }
    if (c.t < S.falls) { const u = smooth(0, 1, c.t / S.falls); c.at.lerpVectors(c.j.at, _a.copy(c.low).setY(y + 0.1), u); }
    else {
      if (!c.w) { c.gone = true; c.w = c.mark('disc', c.at.x, c.at.z, { r: S.radius }); }
      if (c.t < stop) { const dx = P.x - c.at.x, dz = P.z - c.at.z, l = hypot(dx, dz), go = min(l, S.speed * dt); if (l > 1e-4) { c.at.x += dx / l * go; c.at.z += dz / l * go; } const r = hypot(c.at.x, c.at.z), most = PAN - S.radius * 0.7; if (r > most) { c.at.x *= most / r; c.at.z *= most / r; } c.w.move(c.at.x, c.at.z); } else c.w.set((c.t - stop) / S.windup);
    }
    const big = min(1, 0.35 + c.t / S.falls * 0.65), swell = c.t > stop ? 1 + 0.25 * sin((c.t - stop) * (8 + 14 * (c.t - stop))) * (c.t - stop) / S.windup : 1;
    for (const q of c.puffs) { const a = q.a + this.t * 0.9; _a.set(c.at.x + sin(a) * q.r * S.radius * big * swell, c.t < S.falls ? c.at.y - 0.05 + q.h : y + 0.03 + q.h + 0.012 * sin(this.t * 3 + q.a), c.at.z + cos(a) * q.r * S.radius * big * swell); F.fx.glow.hold(_a, c.j.color, 0.2 * big * swell, 0.25); }
    for (let i = 0; i < 2; i++) { const l = c.fog[i]; if (l) { const w = S.radius * big * swell * (i ? 0.75 : 1.08), low = c.t < S.falls ? c.at.y - 0.08 : y - 0.03; l.a.set(c.at.x + (i ? 0.05 : -0.03), low, c.at.z + (i ? 0.06 : -0.04)); l.b.copy(l.a).setY(low + (i ? 0.17 : 0.24) * big * swell); l.wide = w; } }
    if (Math.random() < dt * 14) F.fx.glow.emit(_a.set(c.at.x + (Math.random() - 0.5) * S.radius * 1.6, y + 0.01, c.at.z + (Math.random() - 0.5) * S.radius * 1.6), c.j.color, 0.03, 0.06, 0.8, 0.35, _b.set(0, 0.05, 0));
    if (!c.now(end)) return;
    c.w = c.unmark(c.w); sfx.stillPoison(); juice.shake(LOOK.num('stillclaw-poison-shake', 0.18)); _a.set(c.at.x, y, c.at.z); F.dread.quake(_a.x, _a.z, 0.7); F.dread.spray(_a, UP, 0.7); F.fx.impact(_d.copy(_a).setY(y + 0.05), c.j.color, 0.1, 24); F.fx.burst(_d, [c.j.color, '#c8ffb8', '#2c6a28'], 16, 0.008, 0.75, y); for (let i = 0; i < 9; i++) F.fx.glow.emit(_d, c.j.color, 0.08, 0.16, 0.7, 0.5, _b.set(sin(i * 0.7) * 0.5, 0.12, cos(i * 0.7) * 0.5));
    if (blastHits(_a, S.radius, P, F.body)) F.struck(S.dmg, _a, S.knock, 'poison', P); this.leave(POISON, c.at.x, c.at.z, 0, S.radius, S.radius, S.stay, S, c.j); c.over = true;
  },

  // ---------------------------------------------------------------- Prism: a beam that every piece it meets splits in two
  prism(c, dt, P) {
    const S = c.S, F = this.fight, y = F.y0, end = S.windup;
    if (!c.go) {
      sfx.stillPrismUp(end); c.go = []; const salt = F.salt, way = [{ x: c.from.x + sin(c.aim) * 0.3, z: c.from.z + cos(c.aim) * 0.3, a: c.aim, deep: 0, by: null }];
      while (way.length) {
        const w = way.shift(), s = sin(w.a), k = cos(w.a); if (w.by) for (let i = 0; i < 20 && salt.near(w.x, w.z)[0] === w.by && salt.near(w.x, w.z)[1] < 0.02; i++) { w.x += s * 0.02; w.z += k * 0.02; }   // (out of the piece that split it)
        const far = toRim(w.x, w.z, s, k); if (far < 0.08) continue; const h = salt.hit(w.x, w.z, w.x + s * far, w.z + k * far), x = h ? h.x : w.x + s * far, z = h ? h.z : w.z + k * far; c.go.push({ ax: w.x, az: w.z, bx: x, bz: z, from: w.deep * S.next, w: null });
        if (h && w.deep < S.deep) for (const i of [-1, 1]) way.push({ x, z, a: w.a + i * S.half, deep: w.deep + 1, by: h.q });
      }
    }
    if (c.t < end) {
      for (const g of c.go) { if (c.t < g.from) continue; if (!g.w) { g.w = c.mark('strip', 0, 0, { width: S.width, len: 1, height: S.height }); this.lane(g.w, g.ax, g.az, g.bx, g.bz); F.fx.glow.emit(_a.set(g.ax, y + 0.1, g.az), c.j.color, 0.1, 0.02, 0.25, 0.9); } g.w.set((c.t - g.from) / (end - g.from)); }
      if ((c.gap = (c.gap || 0) - dt) <= 0) { c.gap = 0.09; const thin = 0.004 + 0.004 * c.t / end; this.looks.line(BEAM, c.j.at, _a.set(c.go[0].ax, y + 0.05, c.go[0].az), thin, 0.13, c.j.color); for (const g of c.go) if (g.w) this.looks.line(BEAM, _a.set(g.ax, y + 0.05, g.az), _b.set(g.bx, y + 0.05, g.bz), thin, 0.13, c.j.color); }   // (a thread of it runs the whole way first)
      return;
    }
    if (c.now(end)) { this.let_(c, 1.3); sfx.stillPrism(); juice.shake(LOOK.num('stillclaw-beam-shake', 0.2)); { const g = c.go[0]; F.dread.scar(g.ax, g.az, 0.05, g.w.yaw, g.w.len); F.dread.quake(g.bx, g.bz, 0.6); F.dread.spray(_b.set(g.bx, y, g.bz), UP, 0.6); } this.looks.line(BEAM, c.j.at, _a.set(c.go[0].ax, y + 0.05, c.go[0].az), 0.03, S.on + 0.12, c.j.color); for (const g of c.go) { this.looks.line(BEAM, _a.set(g.ax, y + 0.05, g.az), _b.set(g.bx, y + 0.05, g.bz), 0.045, S.on + 0.12, c.j.color); const l = g.w.len, a = g.w.yaw; this.looks.floor(SCORCH, (g.ax + g.bx) / 2, y + 0.004, (g.az + g.bz) / 2, a, S.width / 2, l / 2, 2.2, c.j.color); F.fx.impact(_b, c.j.color, 0.05, 12); F.fx.burst(_b, bits(), 5, 0.005, 0.5, y); g.lane = { x: g.ax, z: g.az, yaw: a, len: l, width: S.width, height: S.height }; g.w = c.unmark(g.w); } }
    if (c.t < end + S.on) { for (const g of c.go) if (this.inLane(g.lane, P)) F.struck(S.dmg, _d.set(P.x - cos(g.lane.yaw) * side(g.lane, P), P.y, P.z + sin(g.lane.yaw) * side(g.lane, P)), S.knock, 'prism', P, 0.06); if (Math.random() < dt * 30) { const g = c.go[Math.floor(Math.random() * c.go.length)]; F.fx.glow.emit(_a.set(g.bx, y + 0.05, g.bz), c.j.color, 0.05, 0.01, 0.25, 0.9, _b.set(Math.random() - 0.5, 0.5, Math.random() - 0.5).multiplyScalar(0.5)); } } else c.over = true;
  },
};
// which side of a lane's middle line the jelly is on (0.1 or -0.1 m), so that it is thrown out of it and not along it
const side = (w, P) => ((P.x - w.x) * cos(w.yaw) - (P.z - w.z) * sin(w.yaw) >= 0 ? 0.1 : -0.1);
// how far the wind gets along each of its rays: to the rim of the pan, or the first salt that stands; and its Warning to that shape
function feel(worn, c) {
  const F = worn.fight, at = c.geo.attributes.position, { x, z } = c.from, near = 0.3; for (let i = 0; i <= RAYS; i++) {
    const a = c.aim + (i / RAYS * 2 - 1) * c.S.half, s = sin(a), k = cos(a), rim = toRim(x, z, s, k), h = F.salt.hit(x + s * near, z + k * near, x + s * rim, z + k * rim), far = c.reach[i] = h ? near + h.t * (rim - near) : rim;
    for (let q = 0; q <= 8; q++) { const r = near + max(0, far - near) * q / 8, o = i * 9 + q; at.setXYZ(o, s * r, 0, k * r); }
  }
  at.needsUpdate = true; c.w?.floor && (c.w.floor.rotation.y = 0);
}
