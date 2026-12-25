// The Stillclaw: the Boss of the Paleshore (?shore=1), a crab as old as the shore that never dared to shed, fought in the pan where it slept as a hill.
// Its body is stillclaw-model.js; what it does is stillclaw-attacks.js; the salt it leaves standing stillclaw-salt.js; the dead jellies it wears
// stillclaw-worn.js; how it stands up, and how it ends, stillclaw-rise.js; its numbers content/bosses.kdl.
//
// One rule: what it puts down, stays. At most `salt.most` pieces stand at once, and it uses them: it flicks them, makes them burst, and runs through them.
//
//   part 1   it clears you away: Set Down, Flick, Sidle, Growl. Bait the Sidle through its own walls and it trips
//   part 2   from `wear.at` of its Health the three jellies on its back light up and lay their attacks over its own; with Gate and Walk Over
//   part 3   from `grip.at`: faster, and the Offer; at `throwing.at`, once, it throws everything that still stands
//
// (Not `dying` for any method here: main.js starts the cat's finish on a Boss's `dying`)
import * as THREE from 'three';
import { ATTACKS } from './stillclaw-attacks.js';
import { ENDING } from './stillclaw-end.js';
import { PAN } from './stillclaw-pan.js';
import { Salt } from './stillclaw-salt.js';
import { Crust } from './stillclaw-crust.js';
import { Worn } from './stillclaw-worn.js';
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { TeleMaterial, hostile } from './vfx.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';

const { sin, cos, hypot, max, min, abs, exp, atan2, PI } = Math, smooth = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, clamp = (x) => max(0, min(1, x));
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), _dir = V(), _push = V();
export const turn = (a) => atan2(sin(a), cos(a));                  // an angle, -PI..PI

const AFTER = { gate: 'growl', offer: 'growl', throwing: 'growl' };    // never straight after: the salt it has just shut round you does not burst in your face

export class Stillclaw {
  static bugs = ['roach', 'mantis'];                               // what climbs in over the edge, in shells of salt (run.js stageBugs warms them; how many of each: bosses.kdl swarm)
  constructor(scene, enemies, fx, B, world) {
    this.scene = scene; this.enemies = enemies; this.fx = fx; this.B = B; this.world = world; this.shore = B.shore; this.rise = B.rise;
    this.kind = 'stillclaw'; this.def = CONTENT.bosses.stillclaw; this.hp = this.maxHp = this.def.hp; this.color = hostile('stillclaw'); this.y0 = B.rise.pan.y;
    this.model = B.rise.crab; this.model.at.y = this.y0; this.model.awake(); this.pos = V(); this.r = 0.1; this.t = this.st = this.was = this.dt = 0; this.state = 'first'; this.part = 1; this.lately = []; this.since = {}; this.hurtT = this.swarms = this.pinned = 0; this.A = {}; this.queue = []; this.open = this.belly = this.face_ = this.thrown = false;
    this.warn = []; this.signs = []; this.last = {}; this.salt = new Salt(scene, B.shore, this, this.def.skills.salt.most); this.crust = new Crust(scene, B.shore, this); this.worn = new Worn(scene, B.shore, this);
    this.camera = { ...B.view }; this.view = { ...B.view }; this.outro = LOOK.num('stillclaw-outro', 9500); this.model.onStep = (i, foot) => this.stepped(i, foot); this.P = V(); this.before = V();
    this.nearest(_a.set(0, this.y0, 0.6));
  }
  get position() { return this.pos; }
  center(out = new THREE.Vector3()) { return out.copy(this.pos); }
  get stompTop() { return this.pos.y + this.r; }
  get at() { return this.model.at; }                               // the ground under its middle
  get changing() { return this.state === 'wear' || this.state === 'grip'; }
  get immune() { return this.dead || this.changing; }
  get angry() { return this.part > 1; }
  // no worn jelly starts anything while this is so (stillclaw-worn.js)
  get busy() { return this.dead || this.changing || this.state === 'first' || this.state === 'offer' || this.state === 'throwing'; }
  skill(name) { return this.def.skills[name]; }
  wind(S) { return S.windup * (this.part > 2 ? this.def.skills.rest.quicker : 1); }     // the last part winds up a little faster

  // how much more a hit does now: on its soft side (tripped, spent, or from right under it), on its face in the Offer, and for each jelly broken off it the bare shell there
  get soft() { const S = this.def.skills.soft; return 1 + (this.open ? S.belly : this.belly ? S.belly : 0) + (this.face_ ? S.face : 0) + (this.part > 1 ? S.bare * (3 - (this.worn.alive ?? 3)) / 3 : 0); }
  damage(amount, color = '#fff', feedback = {}) {
    if (this.immune) return; const S = this.def.skills, H = this.maxHp; amount *= this.soft;
    this.hp -= amount; this.model.flash = max(this.model.flash, amount >= 8 ? 1 : 0.6); this.fx.number(_a.copy(this.pos).setY(this.pos.y + 0.07), amount, color, this.soft > 1.2 ? 19 : 16, feedback); if (this.face_) sfx.stillFace(); else if (this.hurtT <= 0 && amount >= 8) { this.hurtT = 0.7; sfx.stillHurt(); }
    if (this.part === 1 && this.hp <= H * S.wear.at) { this.hp = max(this.hp, H * S.wear.at * 0.96); this.go('wear'); }
    else if (this.part === 2 && this.hp <= H * S.grip.at) { this.hp = max(this.hp, H * S.grip.at * 0.92); this.go('grip'); }
    if (this.hp <= 0) { if (this.thrown || this.maxHp <= 0) { this.hp = 0; this.die(); } else { this.hp = 1; } }          // (it always has its last throw)
  }

  // ---------------------------------------------------------------- Warnings
  // a floor shape in its colour, laid on the ground, with the volume over it (vfx.js); `set` fills both, and they go together. disc: r. ring: r, inner. wedge: r, half, yaw.
  // strip: from (x, z), width, len, yaw (`size` changes them). It is there till `unmark`; `sign` is the same, but goes by itself when the state changes
  mark(shape, x, z, { r = 1, inner = 0, half = 0.5, width = 0.1, len = 1, yaw = 0, height = 0.12, kind } = {}) {
    const key = shape === 'ring' ? 'ring' + (inner / r).toFixed(2) : shape === 'wedge' ? 'wedge' + half.toFixed(2) : shape, G = (Stillclaw.geo ||= {}), m = new THREE.Mesh(G[key] ||= flatShape(shape, inner / r, half), new TeleMaterial(this.color, shape === 'ring' ? 'annulus' : shape === 'disc' ? 'circle' : shape, half)), y = this.y0;
    m.position.set(x, y + 0.004, z); m.scale.set(shape === 'strip' ? width : r, 1, shape === 'strip' ? len : r); m.rotation.y = yaw; m.renderOrder = 3; m.name = 'stillclaw warning'; m.userData.noCollide = m.userData.noCameraFade = true; m.frustumCulled = false; this.scene.add(m);
    const v = this.fx.volume(this.color, kind || { disc: 'dome', ring: 'annulus', wedge: 'cone', strip: 'lane' }[shape], _c.set(x, y, z), shape === 'strip' ? _d.set(width, height, len) : shape === 'wedge' ? _d.set(r * Math.tan(min(1.3, half)), height, r) : shape === 'disc' && !kind ? r : _d.set(r, height, r)); v.rotation.y = yaw;
    const w = { floor: m, vol: v, shape, inner, half, x, z, yaw, len, width, height, r, set: (k) => { m.material.progress = v.material.progress = clamp(k); }, turn: (a) => { w.yaw = m.rotation.y = v.rotation.y = a; }, fade: (k) => { m.material.opacity = k; }, size: (wide, l) => { w.width = m.scale.x = v.scale.x = wide; w.len = m.scale.z = v.scale.z = l; }, move: (X, Z) => { w.x = X; w.z = Z; m.position.set(X, y + 0.004, Z); v.position.set(X, y, Z); }, done: () => { m.removeFromParent(); m.material.dispose(); v.removeFromParent(); v.material.dispose(); } };
    this.warn.push(w); return w;
  }
  unmark(w) { if (!w) return null; w.done(); const i = this.warn.indexOf(w); if (i >= 0) this.warn.splice(i, 1); return null; }
  sign(...a) { const w = this.mark(...a); this.signs.push(w); return w; }
  unsign(w) { const i = this.signs.indexOf(w); if (i >= 0) this.signs.splice(i, 1); return this.unmark(w); }
  clearWarnings() { for (const w of this.warn) w.done(); this.warn.length = this.signs.length = 0; }

  // it (or what it wears) caught the jelly. No more than once in `gap` s from the same thing
  struck(amount, from, knock, what, P = this.P, launch = 0.06, gap = 0.7) {
    if (this.dead || this.t - (this.last[what] ?? -9) < gap) return false; this.last[what] = this.t; amount *= this.crust.worse();
    bus.emit('damage_taken', { targetId: PLAYER, amount, source: 'boss', from: 'stillclaw-' + what, at: from.clone() });
    _dir.subVectors(P, from).setY(0); if (_dir.lengthSq() < 1e-8) _dir.set(0, 0, 1); _dir.normalize(); bus.emit('knockback', { targetId: PLAYER, dir: _dir.clone(), force: knock, launch });
    const c = _b.copy(P).setY(P.y + 0.04); this.fx.impact(c, this.color, 0.07, 22); this.fx.burst(c, this.salt.dust, 7, 0.005, 0.45, P.y); juice.feel('impact-big'); return true;
  }
  // where something of its lands: salt thrown up, a flash in its colour, a ring through the ground
  thud(at, big = 1) { _a.copy(at).setY(this.y0 + 0.012); this.fx.impact(_a, this.color, 0.05 * big, 16); this.fx.burst(_a, this.salt.dust, Math.round(12 * big), 0.0055, 0.6 * min(1.4, big), this.y0); this.shore.ripples?.push(at.x, at.z, 0.06, big); this.shore.weave?.pulse(at.x, at.z, min(1, 0.7 * big)); }

  // a little salt off the ground at `at`, `rate` bits a second
  grit(at, dt, rate) { if (Math.random() < rate * dt) this.fx.burst(_c.set(at.x, this.y0 + 0.01, at.z), this.salt.dust, 1, 0.004, 0.3, this.y0); }
  stepped(i, foot) { sfx.stillStep(this.state === 'sidle' ? 0.6 : 0.25); if (Math.random() < 0.6) this.fx.burst(_c.copy(foot).setY(this.y0 + 0.006), this.salt.dust, 2, 0.0035, 0.25, this.y0); }

  // ---------------------------------------------------------------- the fight
  update(dt, player) {
    const P = player.position, W = this.model.want; this.dt = dt; this.t += dt; this.was = this.st; this.st += dt; this.hurtT -= dt; this.P = P; this.player = player; this.body ||= { radius: player.cfg.radius, height: player.cfg.height };
    this.model.reset(); W.look = P; W.cracks = [0.15, 0.55, 1][this.part - 1]; W.brows = 0.3 * (this.part - 1); this.open = this.belly = this.face_ = false;
    this[this.state](dt, P); if (!this.dead) this.swarm(dt); if (this.state !== 'offer') this.crust.grow(dt, P, false, this.def.skills.crust);
    const far = hypot(this.at.x, this.at.z); if (!this.dead && far > 0.96) { this.at.x *= 0.96 / far; this.at.z *= 0.96 / far; }      // (its feet stay in the pan)
    this.worn.update(dt, P); this.salt.update(dt); this.crust.update(dt, P); this.model.update(dt); this.nearest(P); if (!this.dead) this.lookOver(dt, P);
    if (!this.dead || this.st < 1.6) bus.emit('boss_health', { name: this.dead && this.st > 1.2 ? null : this.B.name, hp: max(0, this.hp), maxHp: this.maxHp, shielded: this.immune && !this.dead, shieldText: 'CHANGING' });
    return { push: this.carry(player, dt) };
  }
  // where it stands between the eye and the jelly, the eye goes up and out over it; and back, slower, once it is out of the way
  lookOver(dt, P) {
    const C = this.camera, V_ = this.view, a = this.shore.yaw || 0, x = sin(a), z = cos(a); let up = 0;
    for (const { p, r } of this.model.points) { const dx = p.x - P.x, dz = p.z - P.z, s = dx * x + dz * z; if (s > 0.06 && s < V_.distance && abs(dx * z - dz * x) < r + 0.07) up = max(up, atan2(p.y + r + 0.03 - P.y, s)); }
    const pitch = min(1.05, max(V_.pitch, up)), k = 1 - exp(-(pitch > C.pitch ? 5 : 1.2) * dt); C.pitch += (pitch - C.pitch) * k; C.distance += (V_.distance * (1 + pitch - V_.pitch) - C.distance) * k;
  }
  now(t) { return this.st >= t && this.was < t; }                  // (`was` is 0 on a state's first frame, and only there: frames are never all as long as each other)
  go(state) { for (const w of this.signs) this.unmark(w); this.signs.length = 0; this.salt.spikes(0); for (const l of this.model.legs) { l.to = null; l.hot = 0; } for (const q of this.salt.list.slice()) if (!q.on) this.salt.crumble(q); else { q.crack = 0; q.fast = false; } this.A = {}; this.state = state; this.st = this.was = 0; }
  first() { if (this.st > this.def.skills.rest.start) this.next(); }

  // what next. The last throw comes once, as soon as it is due; else one of what fits where the jelly is and what stands, by weight: never the same twice running
  next() { this.go('rest'); }
  rest(dt, P) {
    const S = this.def.skills; this.stalk(dt, P, S.rest.near, S.rest.speed); this.square(dt, P, 1.8); this.model.want.high = 0.26 + 0.008 * sin(this.t * 2.1);
    if (this.st < [S.rest.one, S.rest.two, S.rest.three][this.part - 1]) return;
    if (!this.thrown && this.hp <= this.maxHp * S.throwing.at) { this.thrown = true; return this.go('throwing'); }
    this.go(this.pick(P));
  }
  chances(P) {
    const n = this.salt.standing.length, d = hypot(P.x - this.at.x, P.z - this.at.z), run = this.runway(P), C = {};
    C.set = (n > 4 ? 0.3 : 1) * (d > 1.15 ? 0.5 : 1); C.flick = this.flickable(P) ? (d > 0.75 ? 1.5 : 0.8) : 0; C.sidle = run < 0.55 ? 0 : n > 4 ? 6 : (0.4 + 0.3 * n) * (this.since.sidle > 4 ? 3 : 1); C.growl = n > 2 ? 0.4 + 0.2 * n : 0;
    if (this.part > 1) { C.gate = (n > 4 ? 0.3 : 1) * (d < 1 ? 1.1 : 0.4); C.over = run < 0.35 ? 0 : 0.9; }
    if (this.part > 2) C.offer = this.since.offer === undefined ? 4 : this.since.offer > 3 ? 1.6 : 0;
    const [a, b] = this.lately; if (a) C[a] = 0; if (b) C[b] *= 0.5; if (AFTER[a]) C[AFTER[a]] = 0; return C;
  }
  pick(P) {
    const C = this.chances(P); let all = 0; for (const k in C) all += C[k]; let what = this.lately[0] === 'set' ? 'sidle' : 'set';      // (nothing fits: one of these always can)
    if (all > 0) { let r = Math.random() * all; for (const k in C) { if (!C[k]) continue; what = k; if ((r -= C[k]) <= 0) break; } }
    for (const k in this.since) this.since[k]++; this.since[what] = 0; this.since.sidle ??= 0; this.lately.unshift(what); this.lately.length = min(3, this.lately.length); return what;
  }

  // it turns to the jelly, `rate` rad/s at most
  square(dt, P, rate) { const M = this.model, to = atan2(P.x - M.at.x, P.z - M.at.z); M.face += max(-rate * dt, min(rate * dt, turn(to - M.face))); }
  // it walks so that (x, z) is `off` from it, never further than `far` from the middle of the pan, nor into a wall of its own
  reachFor(dt, x, z, off, far, speed = 0.5) {
    const A = this.at, dx = x - A.x, dz = z - A.z, d = hypot(dx, dz) || 1e-4, go = max(-speed * dt, min(speed * dt, d - off)); let nx = A.x + dx / d * go, nz = A.z + dz / d * go; const l = hypot(nx, nz), was = hypot(A.x, A.z), most = max(far, was - speed * dt); if (l > most) { nx *= most / l; nz *= most / l; }
    const [q, near] = this.salt.near(nx, nz); if (q && near < 0.24 && near < this.salt.near(A.x, A.z)[1]) return; A.x = nx; A.z = nz;
  }
  stalk(dt, P, off, speed) { this.reachFor(dt, P.x, P.z, off, 0.5, speed); }

  // the swarm: at each of its marks, once, they come in over the edge from all sides, each in a shell of salt
  swarm(dt) {
    const S = this.def.skills.swarm; if (this.swarms < 3 && this.hp <= this.maxHp * [S.first, S.second, S.third][this.swarms]) { this.swarms++; const each = Stillclaw.bugs.flatMap((k) => Array(S[k] || 0).fill(k)), a = Math.random() * 6; each.forEach((kind, i) => this.queue.push({ kind, a: a + i / each.length * PI * 2, t: 0.2 + 0.09 * i })); }
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i]; if ((q.t -= dt) > 0) continue; this.queue.splice(i, 1); const at = new THREE.Vector3(sin(q.a) * (PAN - 0.07), this.y0 + 0.003, cos(q.a) * (PAN - 0.07)), e = this.enemies.spawn(q.kind, at, S.tough / CONTENT.enemies[q.kind].hp); if (!e) continue;
      this.crust.shell(e); this.fx.burst(_b.copy(at).setY(this.y0 + 0.03), this.salt.dust, 6, 0.006, 0.6, this.y0); sfx.stillCrumble(0.3);
    }
    for (const e of this.enemies.list) if (!e.proxy && !e.dead && !e.T.fly) { this.salt.hold(e.pos, e.r * 0.7, dt); const l = hypot(e.pos.x, e.pos.z), out = l - (PAN - e.r * 0.5); if (out > 0) { e.pos.x -= e.pos.x / l * out; e.pos.z -= e.pos.z / l * out; } }
  }

  // the changes: it rears up, its cracks open, and it cannot be hurt till it is down again
  wear(dt, P) {
    const S = this.def.skills.wear, W = this.model.want, k = this.st / S.time; this.square(dt, P, 1.5); W.high = 0.26 + 0.12 * smooth(0, 0.3, k) * smooth(1, 0.8, k); W.pitch = -0.3 * smooth(0, 0.3, k) * smooth(1, 0.8, k); W.growl = 0.6 * smooth(0.2, 0.4, k) * smooth(0.9, 0.7, k); W.mouth = 0.8 * smooth(0.2, 0.4, k) * smooth(1, 0.8, k); W.cracks = 0.15 + 0.4 * k; W.brows = 1;
    if (this.now(0.05)) { sfx.stillGrowl(S.time * 0.6); juice.feel('impact-big'); } if (this.now(S.time * 0.4)) this.worn.light(); if (this.now(S.time * 0.85)) { this.thud(this.at, 1.6); juice.shake(LOOK.num('stillclaw-sidle-shake', 0.14)); }
    if (k >= 1) { this.part = 2; this.next(); }
  }
  grip(dt, P) {
    const S = this.def.skills.grip, W = this.model.want, k = this.st / S.time; this.square(dt, P, 1.5); W.high = 0.20 + 0.12 * smooth(0.5, 0.7, k); W.growl = smooth(0, 0.4, k) * smooth(1, 0.8, k); W.mouth = smooth(0.4, 0.6, k); W.cracks = 0.55 + 0.45 * k; W.brows = 1; for (const c of this.model.claws) c.hot = smooth(0.2, 0.7, k);
    if (this.now(0.05)) { sfx.stillGrowl(S.time * 0.8); juice.feel('impact-big'); } if (this.now(S.time * 0.6)) for (let i = 0; i < 6; i++) this.thud(_b.set(this.at.x + sin(i) * 0.5, 0, this.at.z + cos(i) * 0.5), 0.8);
    if (k >= 1) { this.part = 3; this.next(); }
  }
  clearAll() { this.go(this.state); this.clearWarnings(); this.queue.length = 0; this.crust.off(false); }

  // the pan's edge, its salt and its own body: solid to the jelly. Never two of them at once for long: salt that pins the jelly against anything gives way
  carry(player, dt) {
    const P = player.position, R = player.cfg.radius, d = hypot(P.x, P.z), out = d - (PAN - R); _push.copy(this.worn.push); if (out > 0) { P.x -= P.x / d * out; P.z -= P.z / d * out; }
    const wall = this.salt.hold(P, R, dt, this.before.lengthSq() ? this.before : null); let tight = wall && (hypot(P.x, P.z) > PAN - R + 0.01 || this.salt.near(P.x, P.z)[1] < R - 0.012); this.before.copy(P);
    if (!this.dead) for (const { p, r } of this.model.points) { if (P.y > p.y + r || P.y + player.cfg.height < p.y - r) continue; const dx = P.x - p.x, dz = P.z - p.z, l = hypot(dx, dz) || 1e-4, by = r + R - l; if (by > 0) { _push.x += dx / l * by * 20; _push.z += dz / l * by * 20; tight ||= by > 0.015; } }
    // (what its body shoves it into would only throw it back: that way there is no shove)
    if (wall && _push.lengthSq()) { const o = this.salt.from(wall, P.x, P.z), nx = (P.x - o.x) / (o.d || 1), nz = (P.z - o.z) / (o.d || 1), into = min(0, _push.x * nx + _push.z * nz); _push.x -= nx * into; _push.z -= nz * into; }
    this.pinned = tight && wall ? this.pinned + dt : 0; if (this.pinned > 0.25) { const [q, d] = this.salt.near(P.x, P.z); this.salt.crumble(d < R - 0.012 ? q : wall); sfx.stillCrumble(0.5); this.pinned = 0.19; }
    const l = _push.length(); if (l > 1.6) _push.multiplyScalar(1.6 / l); return _push;
  }
  // the nearest of it to the jelly: what its attacks aim at
  nearest(P) { let best = 1e9; for (const { p, r } of this.model.points) { const d = hypot(p.x - P.x, (p.y - P.y - 0.04) * 0.7, p.z - P.z) - r; if (d < best) { best = d; this.pos.copy(p); this.r = r; } } this.near = best; this.worn.aside(P); }

  warm() { this.warmed = [this.mark('disc', 0, 0.4, { r: 0.1 }), this.mark('strip', 0, 0.4, { width: 0.1, len: 0.3 }), this.mark('ring', 0, 0.4, { r: 0.1, inner: 0.02 }), this.mark('wedge', 0, 0.4, { r: 0.1, half: this.skill('gate').half })]; this.salt.warm(); this.crust.mesh.count = 1; this.worn.warm?.(); this.model.awake(); }
  dispose() { this.clearWarnings(); this.salt.dispose(); this.crust.dispose(); this.worn.dispose(); this.model.onStep = null; this.model.sleep(); }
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
