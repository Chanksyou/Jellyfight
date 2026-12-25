// The Stillclaw: the Boss of the Paleshore (?shore=1), a crab as old as the shore that never dared to shed, fought in the pan where it slept as a hill.
// Its body is stillclaw-model.js; what it does is stillclaw-attacks.js; the salt it leaves standing stillclaw-salt.js; the dead jellies it wears
// stillclaw-worn.js; how it stands up, and how it ends, stillclaw-rise.js; its numbers content/bosses.kdl.
//
// One rule: what it puts down, stays. At most `salt.most` pieces stand at once, and it uses them: it flicks them, makes them burst, and runs through them.
//
//   part 1   it clears you away: Set Down, Flick, Sidle, Growl
//   part 2   from `wear.at` of its Health the three jellies on its back light up and lay their attacks over its own; with Gate and Walk Over
//   part 3   from `grip.at`: faster, and the Offer; at `throwing.at`, once, it throws everything that still stands
//
// (Not `dying` for any method here: main.js starts the cat's finish on a Boss's `dying`)
import * as THREE from 'three';
import { ATTACKS } from './stillclaw-attacks.js';
import { ENDING } from './stillclaw-end.js';
import { PAN } from './stillclaw-pan.js';
import { Salt } from './stillclaw-salt.js';
import { Worn } from './stillclaw-worn.js';
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { TeleMaterial, hostile } from './vfx.js';
import { juice } from './juice.js';

const { sin, cos, hypot, max, min, exp, atan2, PI } = Math, clamp = (x) => max(0, min(1, x));
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), _dir = V(), _push = V();
export const turn = (a) => atan2(sin(a), cos(a));                  // an angle, -PI..PI
const bits = () => LOOK.list('stillclaw-bits', ['#d5dee8', '#9fb0c2', '#f2f6fa']);

export class Stillclaw {
  static bugs = ['roach'];                                         // what climbs in over the edge (run.js stageBugs warms them)
  constructor(scene, enemies, fx, B, world) {
    this.scene = scene; this.enemies = enemies; this.fx = fx; this.B = B; this.world = world; this.shore = B.shore; this.rise = B.rise;
    this.kind = 'stillclaw'; this.def = CONTENT.bosses.stillclaw; this.hp = this.maxHp = this.def.hp; this.color = hostile('stillclaw'); this.y0 = B.rise.pan.y;
    this.model = B.rise.crab; this.model.awake(); this.pos = V(); this.r = 0.1; this.t = this.st = this.was = this.dt = 0; this.state = 'first'; this.part = 1; this.moves = 0; this.lately = []; this.hurtT = 0; this.swarms = 0;
    this.warn = []; this.signs = []; this.last = {}; this.salt = new Salt(scene, B.shore, this, this.def.skills.salt.most); this.worn = new Worn(scene, B.shore, this);
    this.camera = { ...B.view }; this.outro = LOOK.num('stillclaw-outro', 9500); this.model.onStep = (i, foot) => this.stepped?.(i, foot);
    this.nearest(_a.set(0, this.y0, 0.6));
  }
  get position() { return this.pos; }
  center(out = new THREE.Vector3()) { return out.copy(this.pos); }
  get stompTop() { return this.pos.y + this.r; }
  get at() { return this.model.at; }                               // the ground under its middle
  get changing() { return this.state === 'wear' || this.state === 'grip'; }
  get immune() { return this.dead || this.changing; }
  get angry() { return this.part > 1; }
  skill(name) { return this.def.skills[name]; }

  damage(amount, color = '#fff', feedback = {}) {
    if (this.immune) return; const S = this.def.skills, H = this.maxHp;
    this.hp -= amount; this.model.flash = 1; this.fx.number(_a.copy(this.pos).setY(this.pos.y + 0.07), amount, color, 16, feedback);
    if (this.part === 1 && this.hp <= H * S.wear.at) { this.hp = max(this.hp, H * S.wear.at * 0.96); this.go('wear'); }
    else if (this.part === 2 && this.hp <= H * S.grip.at) { this.hp = max(this.hp, H * S.grip.at * 0.92); this.go('grip'); }
    if (this.hp <= 0) { this.hp = 0; this.die(); }
  }

  // ---------------------------------------------------------------- Warnings
  // a floor shape in its colour, laid on the ground, with the volume over it (vfx.js); `set` fills both, and they go together. disc: r. ring: r, inner. wedge: r, half, yaw.
  // strip: from (x, z), width, len, yaw. It is there till `unmark`; `sign` is the same, but goes by itself when the state changes
  mark(shape, x, z, { r = 1, inner = 0, half = 0.5, width = 0.1, len = 1, yaw = 0, height = 0.12, kind } = {}) {
    const key = shape === 'ring' ? 'ring' + (inner / r).toFixed(2) : shape === 'wedge' ? 'wedge' + half.toFixed(2) : shape, G = (Stillclaw.geo ||= {}), m = new THREE.Mesh(G[key] ||= flatShape(shape, inner / r, half), new TeleMaterial(this.color, shape === 'ring' ? 'annulus' : shape === 'disc' ? 'circle' : shape, half)), y = this.y0;
    m.position.set(x, y + 0.004, z); m.scale.set(shape === 'strip' ? width : r, 1, shape === 'strip' ? len : r); m.rotation.y = yaw; m.renderOrder = 3; m.name = 'stillclaw warning'; m.userData.noCollide = m.userData.noCameraFade = true; m.frustumCulled = false; this.scene.add(m);
    const v = this.fx.volume(this.color, kind || { disc: 'dome', ring: 'annulus', wedge: 'cone', strip: 'lane' }[shape], _c.set(x, y, z), shape === 'strip' ? _d.set(width, height, len) : shape === 'wedge' ? _d.set(r * Math.tan(min(1.3, half)), height, r) : shape === 'disc' && !kind ? r : _d.set(r, height, r)); v.rotation.y = yaw;
    const w = { floor: m, vol: v, shape, inner, half, x, z, yaw, len, width, height, r, set: (k) => { m.material.progress = v.material.progress = clamp(k); }, turn: (a) => { w.yaw = m.rotation.y = v.rotation.y = a; }, fade: (k) => { m.material.opacity = k; }, move: (X, Z) => { w.x = X; w.z = Z; m.position.set(X, y + 0.004, Z); v.position.set(X, y, Z); }, done: () => { m.removeFromParent(); m.material.dispose(); v.removeFromParent(); v.material.dispose(); } };
    this.warn.push(w); return w;
  }
  unmark(w) { if (!w) return null; w.done(); const i = this.warn.indexOf(w); if (i >= 0) this.warn.splice(i, 1); return null; }
  sign(...a) { const w = this.mark(...a); this.signs.push(w); return w; }
  unsign(w) { const i = this.signs.indexOf(w); if (i >= 0) this.signs.splice(i, 1); return this.unmark(w); }
  clearWarnings() { for (const w of this.warn) w.done(); this.warn.length = this.signs.length = 0; }

  // it (or what it wears) caught the jelly. No more than once in `gap` s from the same thing
  struck(amount, from, knock, what, P = this.P, launch = 0.06, gap = 0.7) {
    if (this.dead || this.t - (this.last[what] ?? -9) < gap) return false; this.last[what] = this.t;
    bus.emit('damage_taken', { targetId: PLAYER, amount, source: 'boss', from: 'stillclaw-' + what, at: from.clone() });
    _dir.subVectors(P, from).setY(0); if (_dir.lengthSq() < 1e-8) _dir.set(0, 0, 1); _dir.normalize(); bus.emit('knockback', { targetId: PLAYER, dir: _dir.clone(), force: knock, launch });
    const c = _b.copy(P).setY(P.y + 0.04); this.fx.impact(c, this.color, 0.07, 22); this.fx.burst(c, bits(), 7, 0.005, 0.45, P.y); juice.feel('impact-big'); return true;
  }
  // where something of its lands: salt thrown up, a flash in its colour, a ring through the ground
  thud(at, big = 1) { _a.copy(at).setY(this.y0 + 0.012); this.fx.impact(_a, this.color, 0.05 * big, 16); this.fx.burst(_a, bits(), Math.round(12 * big), 0.0055, 0.6 * min(1.4, big), this.y0); this.shore.ripples?.push(at.x, at.z, 0.06, big); this.shore.weave?.pulse(at.x, at.z, min(1, 0.7 * big)); }

  // ---------------------------------------------------------------- the fight
  update(dt, player) {
    const P = player.position; this.dt = dt; this.t += dt; this.was = this.st; this.st += dt; this.hurtT -= dt; this.P = P; this.player = player; this.body ||= { radius: player.cfg.radius, height: player.cfg.height };
    this.model.reset(); this[this.state](dt, P); this.worn.update(dt, P); this.salt.update(dt); this.model.update(dt); this.nearest(P);
    if (!this.dead || this.st < 1.6) bus.emit('boss_health', { name: this.dead && this.st > 1.2 ? null : this.B.name, hp: max(0, this.hp), maxHp: this.maxHp, shielded: this.immune && !this.dead, shieldText: 'CHANGING' });
    return { push: this.carry(player) };
  }
  now(t) { return this.st >= t && this.was < t; }                  // (`was` is 0 on a state's first frame, and only there: frames are never all as long as each other)
  go(state) { for (const w of this.signs) this.unmark(w); this.signs.length = 0; this.state = state; this.st = this.was = 0; }
  first() { if (this.st > 1) this.next(); }
  // what next: never the same twice running
  next() { this.moves++; this.go('rest'); }
  rest(dt, P) { this.square(dt, P, 1.6); if (this.st > 0.8) this.go(this.pick()); }
  pick() { const can = ['set'].filter((x) => x !== this.lately[0] || true), what = can[Math.floor(Math.random() * can.length)]; this.lately.unshift(what); this.lately.length = min(3, this.lately.length); return what; }
  // it turns to the jelly, `rate` rad/s at most
  square(dt, P, rate) { const M = this.model, to = atan2(P.x - M.at.x, P.z - M.at.z); M.face += max(-rate * dt, min(rate * dt, turn(to - M.face))); }
  wear() { if (this.st > 1.6) { this.part = 2; this.worn.light(); this.next(); } }
  grip() { if (this.st > 1.2) { this.part = 3; this.next(); } }
  die() { this.dead = true; this.clearWarnings(); this.go('beaten'); }
  beaten() {}

  // the pan's edge, its salt and its own body: solid to the jelly
  carry(player) {
    const P = player.position, R = player.cfg.radius; _push.set(0, 0, 0); const d = hypot(P.x, P.z), out = d - (PAN - R); if (out > 0) { P.x -= P.x / d * out; P.z -= P.z / d * out; }
    this.salt.hold(P, R);
    if (!this.dead) for (const { p, r } of this.model.points) { if (P.y > p.y + r || P.y + player.cfg.height < p.y - r) continue; const dx = P.x - p.x, dz = P.z - p.z, l = hypot(dx, dz) || 1e-4, by = r + R - l; if (by > 0) { _push.x += dx / l * by * 20; _push.z += dz / l * by * 20; } }
    const l = _push.length(); if (l > 1.6) _push.multiplyScalar(1.6 / l); return _push;
  }
  // the nearest of it to the jelly: what its attacks aim at
  nearest(P) { let best = 1e9; for (const { p, r } of this.model.points) { const d = hypot(p.x - P.x, (p.y - P.y - 0.04) * 0.7, p.z - P.z) - r; if (d < best) { best = d; this.pos.copy(p); this.r = r; } } this.near = best; }

  warm() { this.warmed = [this.mark('disc', 0, 0.4, { r: 0.1 }), this.mark('strip', 0, 0.4, { width: 0.1, len: 0.3 })]; this.salt.warm(); this.worn.warm?.(); this.model.awake(); }
  dispose() { this.clearWarnings(); this.salt.dispose(); this.worn.dispose(); this.model.onStep = null; this.model.sleep(); }
}
// a flat shape 1 m across its middle, in rings fine enough to lie over uneven ground; a ring's own middle is `inner` of the way out
function flatShape(shape, inner, half) {
  if (shape === 'strip') return new THREE.PlaneGeometry(1, 1, 3, 28).rotateX(-PI / 2).translate(0, 0, 0.5);
  if (shape === 'wedge') return new THREE.RingGeometry(1e-4, 1, 40, 20, -half, half * 2).rotateX(-PI / 2).rotateY(-PI / 2);
  const g = new THREE.RingGeometry(shape === 'ring' ? inner : 1e-4, 1, 96, shape === 'ring' ? 8 : 16);
  if (shape === 'ring') { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = hypot(x, y), k = (0.4 + 0.6 * (r - inner) / (1 - inner)) / r * 0.5; uv.setXY(i, x * k + 0.5, y * k + 0.5); } }
  return g.rotateX(-PI / 2);
}
Object.assign(Stillclaw.prototype, ATTACKS, ENDING);
