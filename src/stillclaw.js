// The Stillclaw: the Boss of the Paleshore (?shore=1), a crab as old as the shore that never dared to shed, fought in the pan where it slept as a hill.
// Its body is stillclaw-model.js; what it does is stillclaw-attacks.js; the salt it leaves standing stillclaw-salt.js; the dead jellies it wears
// stillclaw-worn.js; how it stands up, and how it ends, stillclaw-rise.js; its numbers content/bosses.kdl.
//
// One rule: what it puts down, stays. At most `salt.most` pieces stand at once, and it uses them: it flicks them, makes them burst, and runs through them.
//
//   part 1   Set Down, Flick, Sidle, Growl, about every other one straight after the last; now and then a second claw, or it turns and runs back. Bait the Sidle through its own walls and it trips
//   part 2   from `wear.at` of its Health the three jellies on its back light up and lay their attacks over its own; it always strikes twice, mostly comes back; with Gate, Walk Over and Drop In, now and then twice
//   on a Bad Night, in any part, Dead Still (stillclaw-stare.js): while it looks, nothing may move
//   part 3   from `grip.at`: nearly dark, three blows on end, no rest but after it has lain open, and the Offer; at `throwing.at`, once, it throws everything that still stands
//
// How it moves: dead still, then far too fast, then dead still. It runs sideways round the jelly and never into it (`scuttle`), it makes as if to strike and does not (`feint`: no Warning, because
// nothing there can hit), and every real blow has its Warning, filled to the frame it lands. After a run of blows it is stuck, tired or tripped for longer than after one, and never goes straight on from that.
//
// (Not `dying` for any method here: main.js starts the cat's finish on a Boss's `dying`)
import * as THREE from 'three';
import { ATTACKS } from './stillclaw-attacks.js';
import { STARE } from './stillclaw-stare.js';
import { ENDING } from './stillclaw-end.js';
import { PAN } from './stillclaw-pan.js';
import { Salt } from './stillclaw-salt.js';
import { Crust } from './stillclaw-crust.js';
import { Worn } from './stillclaw-worn.js';
import { Dread } from './stillclaw-dread.js';
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { TeleMaterial, hostile } from './vfx.js';
import { SlapRipples } from './shellwarden-ripples.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';

const { sin, cos, hypot, max, min, abs, exp, atan2, PI } = Math, smooth = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, clamp = (x) => max(0, min(1, x));
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), _dir = V(), _push = V();
export const turn = (a) => atan2(sin(a), cos(a));                  // an angle, -PI..PI

const AFTER = { offer: 'growl', throwing: 'growl' };               // never straight after: the salt it has just shut round you does not burst in your face
const LONG = 0.9;                                                  // s it has lain open, after which it does not go straight on, only bursts off
const DARK = [0.35, 0.6, 0.85], STORM = [0.3, 0.6, 1], HEART = [0.15, 0.5, 1];      // in each part: how dark the night is, how hard the salt blows round the pan, how its seams beat (stillclaw-dread.js)

export class Stillclaw {
  static bugs = ['roach', 'mantis'];                               // what climbs in over the edge, in shells of salt (run.js stageBugs warms them; how many of each: bosses.kdl swarm)
  constructor(scene, enemies, fx, B, world) {
    this.scene = scene; this.enemies = enemies; this.fx = fx; this.B = B; this.world = world; this.shore = B.shore; this.rise = B.rise;
    this.kind = 'stillclaw'; this.music = 'stillclaw'; this.def = CONTENT.bosses.stillclaw; this.hp = this.maxHp = this.def.hp; this.color = hostile('stillclaw'); this.y0 = B.rise.pan.y;
    this.model = B.rise.crab; this.model.at.y = this.y0; this.model.awake(); this.pos = V(); this.r = 0.1; this.t = this.st = this.was = this.dt = 0; this.state = 'first'; this.part = 1; this.lately = []; this.since = {}; this.hurtT = this.swarms = this.pinned = 0; this.A = {}; this.queue = []; this.open = this.belly = this.face_ = this.thrown = false;
    this.warn = []; this.signs = []; this.last = {}; this.salt = new Salt(scene, B.shore, this); this.crust = new Crust(scene, B.shore, this); this.worn = new Worn(scene, B.shore, this); this.dread = new Dread(scene, B.shore, this);
    this.v = { x: 0, z: 0 }; this.spin = this.idle = this.snarl = 0; this.then = null;
    this.waves = new SlapRipples(B.shore.land, scene, this.color); this.caught = (w) => this.struck(this.def.skills.leap.ringDmg, _b.set(w.x, this.y0, w.z), this.def.skills.leap.ringKnock, 'leap'); this.passing = (w, x, z) => fx.burst(_c.set(x, this.y0 + 0.02, z), this.salt.dust, 1, 0.004, 0.35, this.y0);
    this.camera = { ...B.view }; this.view = { ...B.view }; this.outro = LOOK.num('stillclaw-outro', 9500); this.model.onStep = (i, foot) => this.stepped(i, foot); this.P = V(); this.before = V();
    this.nearest(_a.set(0, this.y0, 0.6));
  }
  get position() { return this.pos; }
  center(out = new THREE.Vector3()) { return out.copy(this.pos); }
  get stompTop() { return this.pos.y + this.r; }
  get at() { return this.model.at; }                               // the ground under its middle
  get changing() { return this.state === 'wear' || this.state === 'grip'; }
  get away() { return this.at.y > this.y0 + 0.5; }                 // up out of the picture (Drop In): nothing reaches it
  get immune() { return this.dead || this.changing || this.away; }
  get angry() { return this.part > 1; }
  // no worn jelly starts anything while this is so (stillclaw-worn.js)
  get busy() { return this.dead || this.changing || this.state === 'first' || this.state === 'offer' || this.state === 'throwing' || this.state === 'leap' || this.state === 'stare'; }
  leaves() { return this.worn.leaves(); }                          // how it leaves the three it wears (run.js `selves`)
  skill(name) { return this.def.skills[name]; }
  wind(S) { return S.windup * (1 - (1 - this.def.skills.rest.quicker) * (this.part - 1) / 2); }     // each part winds up a little faster

  // how much more a hit does now: on its soft side (tripped, spent, or from right under it), on its face in the Offer, and for each jelly broken off it the bare shell there
  get soft() { const S = this.def.skills.soft; return 1 + (this.open ? S.belly : this.belly ? S.belly : 0) + (this.face_ ? S.face : 0) + (this.part > 1 ? S.bare * (3 - (this.worn.alive ?? 3)) / 3 : 0); }
  damage(amount, color = '#fff', feedback = {}) {
    if (this.immune) return; const S = this.def.skills, H = this.maxHp; amount *= this.soft;
    this.hp -= amount; this.model.flash = max(this.model.flash, amount >= 8 ? 1 : 0.6); this.fx.number(_a.copy(this.pos).setY(this.pos.y + 0.07), amount, color, this.soft > 1.2 ? 19 : 16, feedback); if (this.face_) sfx.stillFace(); else if (this.hurtT <= 0 && amount >= 8) { this.hurtT = 0.7; this.snarl = 0.35; sfx.stillHurt(); this.model.jolt(_d.subVectors(this.at, this.P).setY(0.25).normalize(), min(1, amount / 24)); }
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
    if (this.dead || this.t - (this.last[what] ?? -9) < gap) return false; this.last[what] = this.t; amount = this.crust.worse(amount);
    bus.emit('damage_taken', { targetId: PLAYER, amount, source: 'boss', from: 'stillclaw-' + what, at: from.clone() });
    _dir.subVectors(P, from).setY(0); if (_dir.lengthSq() < 1e-8) _dir.set(0, 0, 1); _dir.normalize(); bus.emit('knockback', { targetId: PLAYER, dir: _dir.clone(), force: knock, launch });
    this.dread.kick(_dir, min(1, amount / 12)); const c = _b.copy(P).setY(P.y + 0.04); this.fx.impact(c, this.color, 0.07, 22); this.fx.burst(c, this.salt.dust, 7, 0.005, 0.45, P.y); juice.feel(amount >= 11 ? 'launched' : 'impact-big'); return true;
  }
  // where something of its lands: salt thrown up, a flash in its colour, a ring through the ground
  thud(at, big = 1) { _a.copy(at).setY(this.y0 + 0.012); this.fx.impact(_a, this.color, 0.05 * big, 16); this.fx.burst(_a, this.salt.dust, Math.round(12 * big), 0.0055, 0.6 * min(1.4, big), this.y0); this.shore.ripples?.push(at.x, at.z, 0.06, big); this.shore.weave?.pulse(at.x, at.z, min(1, 0.7 * big)); }

  // a blow of its lands at (x, z), going (ux, uz): on this one frame the ground, the salt, the air and the eye all answer. k 0..1.5; what it breaks is `r` m round, or `len` m long on `yaw`
  slam(x, z, ux, uz, k, r = 0.16, yaw = 0, len = 0) {
    const D = this.dread; this.thud(_a.set(x, 0, z), k); D.quake(x, z, k); D.scar(x, z, r, yaw, len); D.spray(_a.set(x, this.y0 + 0.02, z), _dir.set(ux * 0.7, 1, uz * 0.7).normalize(), k); D.kick(_dir.set(ux * 0.4, -1, uz * 0.4).normalize(), 0.7 * k); sfx.stillSlam?.(min(1, k));
  }

  // a wave out from (x, z) through the floor, all the way to the rim, `late` s ago: low, so hop it (eight pieces of a ring, each laid over the next)
  wave(x, z, late = 0) { const S = this.def.skills.leap, far = (PAN + hypot(x, z)) / 0.75; for (let i = 0; i < 8; i++) this.waves.send(x, z, i * PI / 4, 0.42, 0.1 + S.ringSpeed * late, far, S.ringSpeed, S.ringHeight); this.dread.quake(x, z, 0.8); }

  // a little salt off the ground at `at`, `rate` bits a second
  grit(at, dt, rate) { if (Math.random() < rate * dt) this.fx.burst(_c.set(at.x, this.y0 + 0.01, at.z), this.salt.dust, 1, 0.004, 0.3, this.y0); }
  stepped(i, foot) { sfx.stillStep(this.state === 'sidle' ? 0.6 : 0.25); if (Math.random() < 0.6) this.fx.burst(_c.copy(foot).setY(this.y0 + 0.006), this.salt.dust, 2, 0.0035, 0.25, this.y0); }

  // ---------------------------------------------------------------- the fight
  update(dt, player) {
    const P = player.position, W = this.model.want; this.dt = dt; this.t += dt; this.was = this.st; this.st += dt; this.hurtT -= dt; this.tickStare(dt); this.P = P; this.player = player; this.body ||= { radius: player.cfg.radius, height: player.cfg.height };
    this.model.reset(); this.drove = this.dead; if (this.state !== 'leap' && !this.dead && this.at.y > this.y0) this.at.y = max(this.y0, this.at.y - 3 * dt); W.look = P; W.cracks = [0.15, 0.55, 1][this.part - 1]; W.brows = 0.3 * (this.part - 1); this.open = this.belly = this.face_ = false;
    if (dt || this.st) this[this.state](dt, P);      // (Stunned just as an attack begins, it begins it once)
    if (!this.drove) this.v.x = this.v.z = 0; if ((this.snarl -= dt) > 0) { W.mouth = max(W.mouth, 0.9); W.brows = 1; W.roar = max(W.roar || 0, 0.5); W.still = 0; } if (!this.dead) this.swarm(dt);
    this.waves.update(dt, P, this.body, this.caught, this.passing); if (this.state !== 'offer') this.crust.grow(dt, P, false, this.def.skills.crust);
    this.worn.update(dt, P); this.salt.update(dt); this.crust.update(dt, P); this.model.update(dt); this.dread.update(dt, P); this.nearest(P); if (!this.dead && !this.away) this.lookOver(dt, P);
    if (!this.dead || this.st < 1.6) bus.emit('boss_health', { name: this.dead && this.st > 1.2 ? null : this.B.name, hp: max(0, this.hp), maxHp: this.maxHp, shielded: this.changing && !this.dead, shieldText: 'CHANGING' });
    return { push: this.carry(player, dt) };
  }
  // the eye stays low, and it towers. Only when its body itself (never a claw in the air, or a blow coming down) has hidden the jelly for more than a moment does the eye go up over it, no higher than `over`, and quickly back
  lookOver(dt, P) {
    // (and by itself it comes round, till the crab stands before the jelly: camera.js `toward`)
    this.camera.toward = juice.calm ? null : this.at; this.camera.turn = LOOK.num('stillclaw-camera-turn', 1.5);
    const C = this.camera, V_ = this.view, a = this.shore.yaw || 0, x = sin(a), z = cos(a); let up = 0;
    for (let i = 0; i < 5; i++) { const { p, r } = this.model.points[i], dx = p.x - P.x, dz = p.z - P.z, s = dx * x + dz * z, sees = P.y + 0.05 + s * Math.tan(V_.pitch); if (s > 0.08 && s < V_.distance && abs(dx * z - dz * x) < r + 0.03 && sees < p.y + r && sees > p.y - r) up = max(up, atan2(p.y + r + 0.03 - P.y, s)); }
    this.hid = up ? min(0.6, (this.hid || 0) + dt) : max(0, (this.hid || 0) - 2 * dt); const pitch = this.hid > 0.25 ? min(LOOK.num('stillclaw-camera-over', 0.7), max(V_.pitch, up || C.pitch)) : V_.pitch, k = 1 - exp(-(pitch > C.pitch ? 5 : 3.5) * dt); C.pitch += (pitch - C.pitch) * k; C.distance += (V_.distance * (1 + pitch - V_.pitch) - C.distance) * k;
  }
  now(t) { return this.st >= t && this.was < t; }                  // (`was` is 0 on a state's first frame, and only there: frames are never all as long as each other)
  go(state) { if (this.state === 'stare' && !this.dead) this.mood(this.part, 0.6); for (const c of this.model.claws) c.free(); for (const w of this.signs) this.unmark(w); this.signs.length = 0; this.salt.spikes(0); for (const l of this.model.legs) { l.to = null; l.hot = 0; } for (const q of this.salt.list.slice()) if (!q.on) this.salt.crumble(q); else { q.crack = 0; q.fast = false; } this.A = {}; this.state = state; this.st = this.was = 0; }
  // it lets you look at it; then it shows you what it is, and the night closes in
  first(dt, P) {
    const S = this.def.skills.rest, W = this.model.want, t = this.st, up = smooth(0.55, 0.8, t) * smooth(S.start, S.start - 0.35, t); this.square(dt, P, 5); W.still = t < 0.5 ? 1 : 0; W.brows = 1; W.lids = 1.4; W.threat = 0.7 * up; W.roar = W.mouth = up * smooth(0.7, 0.9, t); W.growl = 0.7 * W.roar; W.pitch = -0.1 * up; W.high = 0.23;
    if (this.now(0.1)) sfx.stillHush?.(); if (this.now(0.7)) { this.mood(1, 1.1); (sfx.stillRoar || sfx.stillGrowl)(0.8); juice.feel('impact-big'); this.dread.quake(this.at.x, this.at.z, 0.7); }
    if (t > S.start) { this.idle = t; this.next(); }
  }
  // the night, the storm and its heart, as they are in part n
  mood(n, secs) { const D = this.dread; D.dark(DARK[n - 1] ?? 0, secs); D.gust(STORM[n - 1] ?? 0); D.beat(HEART[n - 1] ?? 0); }

  // ---------------------------------------------------------------- what next
  // The last throw comes once, as soon as it is due; then whatever an attack said comes straight after it (`then`); else it waits its moment, and does one of what fits where the jelly is and
  // what stands, by weight: never the same twice running
  next() {
    let what = this.then; this.then = null; if (this.due) return this.go('rest'); if (what) this.took(what); else if (!(this.idle > LONG) && Math.random() < this.def.skills.rest.on * (this.part + 1) / 2) what = this.pick(this.P); this.go(what || 'rest');      // (the later, the oftener it does not wait at all)
  }
  get due() { return !this.thrown && this.hp <= this.maxHp * this.def.skills.throwing.at; }

  // Between two attacks: `beats` of dead stillness, bursts round the jelly, blows it does not finish. None is long, and there are few after it has lain open for a while
  rest(dt, P) {
    const S = this.def.skills.rest, A = this.A, W = this.model.want; if (!A.beats) { A.beats = this.beats(S); A.from = 0; this.idle = 0; }
    W.high = [0.26, 0.24, 0.21][this.part - 1]; const [what, secs] = A.beats[0], t = this.st - A.from; this[what](dt, P, t, secs); if (t < secs) return;
    A.beats.shift(); A.from = this.st; A.arc = null; if (A.beats.length) return;
    if (this.due) { this.thrown = true; return this.go('throwing'); }
    const pick = this.pick(P); this.go(pick);
  }
  beats(S) {
    const n = this.part - 1, q = Math.random(), still = S.still * [1, 0.95, 0.9][n], wait = ['freeze', still], run = ['scuttle', 0.45], end = ['freeze', 0.6 * still], sham = [this.near > 0.2 ? 'feint' : 'threaten', 0.55];
    // (between the eye and the jelly it is only a back: it does not stay there)
    if (((this.at.x - this.P.x) * sin(this.shore.yaw || 0) + (this.at.z - this.P.z) * cos(this.shore.yaw || 0)) / (hypot(this.at.x - this.P.x, this.at.z - this.P.z) || 1) > 0.2) return n ? [run, ['scuttle', 0.45], end] : [run, run.slice(), end];
    if (this.idle > LONG) return [run, end]; if (n === 2) return q < 0.5 ? [run, end] : q < 0.75 ? [run, ['scuttle', 0.45], end] : [end, sham];
    return q < 0.4 ? [wait, run, end] : q < 0.65 ? [wait, sham, end] : q < 0.85 ? [['prowl', 0.45], end] : [['threaten', 0.45], run, end];
  }
  // nothing of it moves but its eyes
  freeze(dt, P) { this.drive(dt, 0, 0, 16); this.square(dt, P, 3); const W = this.model.want; W.still = 1; W.lids = 1.3; W.brows = 0.8; }
  // low, slowly, sideways round the jelly
  prowl(dt, P, t, secs) { const A = this.at, W = this.model.want, x = P.x - A.x, z = P.z - A.z, d = hypot(x, z) || 1, S = this.def.skills.rest, way = this.A.way ||= Math.random() < 0.5 ? 1 : -1, v = S.speed * smooth(secs, secs - 0.15, t), in_ = max(-1, min(1, (d - S.near) * 4)) * 0.6; this.drive(dt, (z / d * way + x / d * in_) * v, (-x / d * way + z / d * in_) * v); this.square(dt, P, 6); W.crouch = 0.55; W.high = 0.21; W.brows = 1; }
  threaten(dt, P, t, secs) { const W = this.model.want, k = smooth(0, 0.16, t) * smooth(secs, secs - 0.2, t); this.drive(dt, 0, 0, 14); this.square(dt, P, 6); W.threat = 0.8 * k; W.roar = 0.6 * k; W.mouth = k; W.growl = 0.5 * k; W.pitch = -0.12 * k; W.brows = 1; if (t < dt * 1.5) sfx.stillRoar?.(0.45); }
  // it makes as if to: coils, throws itself and its claw at you, and stops dead over your head. Nothing there can hit, so nothing is marked
  feint(dt, P, t, secs) {
    const A = this.A, M = this.model, W = M.want, c = M.claws[A.c ??= Math.random() < 0.6 ? 0 : 1], f = M.face, s = sin(f), k = cos(f), go = t > 0.24 && t < 0.34, room = this.near > 0.22; W.brows = 1; this.square(dt, P, 6);
    this.drive(dt, s * (t < 0.2 ? -0.35 : go && room ? 1.7 : 0), k * (t < 0.2 ? -0.35 : go && room ? 1.7 : 0), go ? 40 : 22); if (t > secs - 0.25) return; const up = smooth(0, 0.2, t), over = smooth(0.24, 0.36, t); c.guard = false; c.open = 0.9; c.w = t < 0.24 ? 12 : 34;
    c.to.set(this.at.x + s * (0.2 + 0.6 * over) + k * c.side * 0.3 * (1 - over), this.y0 + 0.5 + 0.55 * up - 0.42 * over, this.at.z + k * (0.2 + 0.6 * over) - s * c.side * 0.3 * (1 - over)); c.way.set(s * (over - 0.2), 0.9 - 1.1 * over, k * (over - 0.2)).normalize();
    W.crouch = up * (1 - over); W.threat = 0.6 * over; W.mouth = W.roar = over; W.pitch = -0.16 * up + 0.2 * over; W.still = t > 0.4 ? 1 : 0; if (t >= 0.24 && t - dt < 0.24) { sfx.stillScuttle?.(0.15); sfx.stillRoar?.(0.35); this.fx.burst(_b.copy(this.at).setY(this.y0 + 0.01), this.salt.dust, 6, 0.005, 0.5, this.y0); }
  }
  chances(P) {
    const n = this.salt.standing.length, d = hypot(P.x - this.at.x, P.z - this.at.z), run = this.runway(P), C = {};
    C.set = (n > 4 ? 0.3 : 1) * (d > 1.4 ? 0.5 : 1) * (this.part > 1 ? 1.8 : 1); C.flick = this.flickable(P) ? (d > 1.05 ? 1.5 : 0.8) : 0; C.sidle = run < 0.55 ? 0 : n > 4 ? 6 : (0.4 + 0.3 * n) * (this.since.sidle > 4 ? 3 : 1); C.growl = n > 2 ? 0.4 + 0.2 * n : 0;
    if (this.part > 1) { C.gate = (n > 4 ? 0.3 : 1) * (d < 1.25 ? 1.1 : 0.4); C.over = run < 0.35 ? 0 : 1; C.leap = [0, 0.9, 1][this.part - 1] * (this.since.leap > 3 ? 2 : 1); }
    if (this.part > 2) C.offer = this.since.offer === undefined ? 4 : this.since.offer > 3 ? 1 : 0;
    const [a, b] = this.lately; if (a) C[a] = 0; if (b) C[b] *= 0.5; if (AFTER[a]) C[AFTER[a]] = 0; return C;
  }
  pick(P) {
    if (this.stares()) return 'stare';
    const C = this.chances(P); let all = 0; for (const k in C) all += C[k]; let what = this.lately[0] === 'set' ? 'sidle' : 'set';      // (nothing fits: one of these always can)
    if (all > 0) { let r = Math.random() * all; for (const k in C) { if (!C[k]) continue; what = k; if ((r -= C[k]) <= 0) break; } }
    this.took(what); return what;
  }
  took(what) { for (const k in this.since) this.since[k]++; this.since[what] = 0; this.since.sidle ??= 0; this.lately.unshift(what); this.lately.length = min(3, this.lately.length); }

  // ---------------------------------------------------------------- its weight: it starts, stops and turns with a push, the same at any frame rate
  // its speed goes to (vx, vz) m/s, `a` (1/s) how hard; never further than `far` from the middle of the pan, nor into a wall of its own. In a frame it is not called it stands where it is put
  drive(dt, vx, vz, a = 10, far = 0.72) {
    const A = this.at, v = this.v, e = exp(-a * dt), k = (1 - e) / a, x = A.x + vx * dt + (v.x - vx) * k, z = A.z + vz * dt + (v.z - vz) * k, was = hypot(A.x, A.z), l = hypot(x, z), most = max(far, was); this.drove = true; v.x = vx + (v.x - vx) * e; v.z = vz + (v.z - vz) * e;
    const [q, near] = this.salt.near(x, z); if (q && near < 0.30 && near < this.salt.near(A.x, A.z)[1]) { v.x = v.z = 0; return; }
    const by = l > most ? most / l : 1; A.x = x * by; A.z = z * by; if (by < 1) { const out = max(0, (v.x * x + v.z * z) / l); v.x -= x / l * out; v.z -= z / l * out; }
  }
  // its face comes round to `to`, on a spring of `w` rad/s that never overshoots; a long way round at one pace
  turnTo(dt, to, w = 7) { const M = this.model; for (let n = max(1, Math.round(dt * 120)), h = dt / n, e = exp(-w * h); n--;) { const y = max(-1.1, min(1.1, turn(M.face - to))), u = this.spin + w * y; M.face += (y + u * h) * e - y; this.spin = (this.spin - w * u * h) * e; } }
  square(dt, P, w) { this.turnTo(dt, atan2(P.x - this.at.x, P.z - this.at.z), w); }
  // it goes till (x, z) is `off` from it
  reachFor(dt, x, z, off, far, speed = 0.5) { const A = this.at, dx = x - A.x, dz = z - A.z, d = hypot(dx, dz) || 1e-4, go = max(-speed, min(speed, (d - off) * 7)); this.drive(dt, dx / d * go, dz / d * go, 10, far); }
  stalk(dt, P, off, speed) { this.reachFor(dt, P.x, P.z, off, 0.72, speed); }
  // a burst sideways to somewhere else round the jelly, facing it all the way, so what was clear of the jelly stays clear of it; `secs` is as long as it may take
  scuttle(dt, P, t) {
    const A = this.A, at = this.at, S = this.def.skills.rest; this.drove = true;
    if (!A.arc) {
      const x = at.x - P.x, z = at.z - P.z, d = hypot(x, z) || 1e-3, a = atan2(x, z); let best = 0; A.arc = { a, d, to: a, off: d, x: P.x, z: P.z, secs: 0.05 };
      // (rather to where you see all of it, beyond the jelly from the eye, than between the two)
      const ex = sin(this.shore.yaw || 0), ez = cos(this.shore.yaw || 0); for (let i = 0; i < 18; i++) { const w = a + (i % 2 ? 1 : -1) * (0.35 + 0.07 * i), off = S.near * (0.92 + 0.2 * Math.random()); let X = P.x + sin(w) * off, Z = P.z + cos(w) * off; const l = hypot(X, Z); if (l > 0.72) { X *= 0.72 / l; Z *= 0.72 / l; }
        const u = X - P.x, v = Z - P.z, o = hypot(u, v), go = hypot(X - at.x, Z - at.z); if (go < 0.25 || go > 1.15 || o < min(0.72, d - 0.02) || this.salt.near(X, Z)[1] < 0.34 || this.salt.near((X + at.x) / 2, (Z + at.z) / 2)[1] < 0.3) continue; const good = go + 0.3 * Math.random() - 1.4 * (u * ex + v * ez) / o + 1.4; if (good > best) { best = good; Object.assign(A.arc, { to: a + turn(atan2(u, v) - a), off: o, secs: max(0.18, go / S.burst) }); } }
      if (best) { sfx.stillScuttle?.(A.arc.secs); this.fx.burst(_b.copy(at).setY(this.y0 + 0.01), this.salt.dust, 8, 0.005, 0.6, this.y0); }
    }
    const { arc } = A, u = min(1, t / arc.secs), k = u < 0.4 ? u * u / 0.4 : 1 - (1 - u) ** 2 / 0.6, c = 1 - exp(-8 * dt), W = this.model.want; arc.x += (P.x - arc.x) * c; arc.z += (P.z - arc.z) * c;       // (off like a shot, and down to nothing)
    if (!arc.there) { arc.there = u >= 1; const a = arc.a + (arc.to - arc.a) * k, d = arc.d + (arc.off - arc.d) * k; let x = arc.x + sin(a) * d, z = arc.z + cos(a) * d; const l = hypot(x, z), most = max(0.72, hypot(at.x, at.z)); if (l > most) { x *= most / l; z *= most / l; } this.v.x = this.v.z = 0; at.x = x; at.z = z; this.turnTo(dt, a + PI, 22); W.crouch = 0.35; W.roll = -0.10 * Math.sign(arc.to - arc.a); W.brows = 1; W.rate = 16; this.grit(at, dt, 40); }
    else this.freeze(dt, P); if (t > arc.secs + 0.06) A.from = min(A.from, this.st - 9);
  }

  // the swarm: at each of its marks, once, they come in over the edge from all sides, each in a shell of salt
  swarm(dt) {
    const S = this.def.skills.swarm; if (this.swarms < 3 && this.hp <= this.maxHp * [S.first, S.second, S.third][this.swarms]) { this.swarms++; const each = Stillclaw.bugs.flatMap((k) => Array(S[k] || 0).fill(k)), a = Math.random() * 6; each.forEach((kind, i) => this.queue.push({ kind, a: a + i / each.length * PI * 2, t: 0.2 + 0.09 * i })); }
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i]; if ((q.t -= dt) > 0) continue; this.queue.splice(i, 1); const at = new THREE.Vector3(sin(q.a) * (PAN - 0.07), this.y0 + 0.003, cos(q.a) * (PAN - 0.07)), e = this.enemies.spawn(q.kind, at, S.tough / CONTENT.enemies[q.kind].hp); if (!e) continue;
      this.crust.shell(e); this.fx.burst(_b.copy(at).setY(this.y0 + 0.03), this.salt.dust, 6, 0.006, 0.6, this.y0); sfx.stillCrumble(0.3);
    }
    for (const e of this.enemies.list) if (!e.proxy && !e.dead && !e.T.fly) { this.salt.hold(e.pos, e.r * 0.7, dt); const l = hypot(e.pos.x, e.pos.z), out = l - (PAN - e.r * 0.5); if (out > 0) { e.pos.x -= e.pos.x / l * out; e.pos.z -= e.pos.z / l * out; } }
  }

  // the changes: nothing can hurt it till they are over. The jellies on its back wake, all at once, and scream
  wear(dt, P) {
    const S = this.def.skills.wear, W = this.model.want, k = this.st / S.time, up = smooth(0.16, 0.26, k) * smooth(0.86, 0.80, k); this.square(dt, P, 5); W.brows = 1; W.lids = 1.4; W.still = k < 0.12 ? 1 : 0; W.crouch = 0.8 * smooth(0, 0.12, k) * (1 - smooth(0.14, 0.2, k)) + 0.7 * smooth(0.8, 0.86, k); W.threat = 0.8 * up; W.roar = W.mouth = up; W.growl = 0.7 * up; W.pitch = -0.12 * up; W.high = 0.23 + 0.02 * up; W.cracks = 0.15 + 0.4 * k; W.rate = 12;
    if (this.now(0.04)) { sfx.stillHush?.(); this.dread.dark(DARK[1], 1.1); }
    if (this.now(S.time * 0.2)) { this.worn.light(); (sfx.stillRoar || sfx.stillGrowl)(1); this.dread.gust(STORM[1]); this.dread.beat(HEART[1]); this.dread.quake(this.at.x, this.at.z, 0.8); juice.feel('impact-big'); }
    if (this.now(S.time * 0.85)) { this.slam(this.at.x, this.at.z, 0, 0, 1.1, 0.4); this.model.land(0.8); juice.shake(LOOK.num('stillclaw-sidle-shake', 0.14)); }
    if (k >= 1) { this.part = 2; this.idle = S.time; this.next(); }
  }
  // it tears at its own shell, with both claws, twice; the night is nearly black; and up it goes
  grip(dt, P) {
    const S = this.def.skills.grip, M = this.model, W = M.want, t = this.st, k = t / S.time, tears = [0.24, 0.46], up = smooth(0.56, 0.64, k) * smooth(1, 0.93, k), f = M.face; this.square(dt, P, 5); W.brows = 1; W.lids = 1.5; W.rate = 12; W.cracks = 0.55 + 0.45 * k; W.still = k < 0.08 ? 1 : 0; W.crouch = 0.8 * smooth(0, 0.1, k) * (1 - up); W.high = 0.21 + 0.04 * up; W.growl = 0.5 + 0.5 * up; W.mouth = 0.5 + 0.5 * up; W.threat = 0.8 * up; W.roar = up; W.pitch = 0.16 * (1 - up) - 0.12 * up;
    if (k < 0.52) for (const c of M.claws) { const dig = (tears.some((x) => k > x - 0.03 && k < x + 0.06) ? 1 : 0), out = 0.34 - 0.18 * dig; c.guard = false; c.hot = 1; c.open = 1 - dig; c.w = dig ? 40 : 14; c.to.set(this.at.x + cos(f) * c.side * out + sin(f) * 0.12, this.y0 + 0.86 - 0.26 * dig, this.at.z - sin(f) * c.side * out + cos(f) * 0.12); c.way.set(-cos(f) * c.side * 0.6 - sin(f) * 0.3, -0.7, sin(f) * c.side * 0.6 - cos(f) * 0.3).normalize(); } else for (const c of M.claws) c.hot = 1;
    if (this.now(0.04)) { sfx.stillHush?.(); this.dread.dark(DARK[2], 0.9); } tears.forEach((x, i) => { if (this.now(S.time * x)) { _b.set(this.at.x, this.y0 + 0.55, this.at.z); this.fx.impact(_b, this.color, 0.09, 22); this.fx.burst(_b, this.salt.dust, 16, 0.008, 1.1, this.y0); this.dread.spray(_b, _d.set(i ? 0.6 : -0.6, 1, 0).normalize(), 1); M.jolt(_d.set(i ? 1 : -1, 0.3, 0).normalize(), 0.8); sfx.stillSmash(); juice.feel('impact'); } });
    if (this.now(S.time * 0.58)) { (sfx.stillRoar || sfx.stillGrowl)(1); this.dread.gust(STORM[2]); this.dread.beat(HEART[2]); this.dread.quake(this.at.x, this.at.z, 1.2); juice.feel('impact-big'); for (let i = 0; i < 6; i++) this.thud(_b.set(this.at.x + sin(i) * 0.7, 0, this.at.z + cos(i) * 0.7), 0.8); }
    if (k >= 1) { this.part = 3; this.then = 'leap'; this.next(); }
  }
  clearAll() { this.mood(0, 3); this.waves.clear(); this.then = null; this.go(this.state); this.clearWarnings(); this.queue.length = 0; this.crust.off(false); }

  // the pan's edge, its salt and its own body: solid to the jelly. Never two of them at once for long: salt that pins the jelly against anything gives way
  carry(player, dt) {
    const P = player.position, R = player.cfg.radius, d = hypot(P.x, P.z), out = d - (PAN - R); _push.copy(this.worn.push); if (out > 0) { P.x -= P.x / d * out; P.z -= P.z / d * out; }
    const wall = this.salt.hold(P, R, dt, this.before.lengthSq() ? this.before : null); let tight = wall && (hypot(P.x, P.z) > PAN - R + 0.01 || this.salt.near(P.x, P.z)[1] < R - 0.012); this.before.copy(P);
    // (where a claw lies stuck beside a wall, the wall alone holds the jelly)
    if (!this.dead) for (let i = 0; i < this.model.points.length; i++) { const { p, r } = this.model.points[i]; if ((wall && i > 4 && i < 11 && this.model.claws[i < 8 ? 0 : 1].stuck) || P.y > p.y + r || P.y + player.cfg.height < p.y - r) continue; const dx = P.x - p.x, dz = P.z - p.z, l = hypot(dx, dz) || 1e-4, by = r + R - l; if (by > 0) { _push.x += dx / l * by * 20; _push.z += dz / l * by * 20; tight ||= by > 0.015; } }
    // (neither what its body shoves it into nor its own swimming carries it into any wall it is held against, only to be thrown back the next frame)
    for (const q of this.salt.met) { const o = this.salt.from(q, P.x, P.z), nx = (P.x - o.x) / (o.d || 1), nz = (P.z - o.z) / (o.d || 1); for (const v of [_push, player.velocity]) { const into = min(0, v.x * nx + v.z * nz); v.x -= nx * into; v.z -= nz * into; } }
    this.pinned = tight && wall ? this.pinned + dt : 0; if (this.pinned > 0.25) { const [q, d] = this.salt.near(P.x, P.z); this.salt.crumble(d < R - 0.012 ? q : wall); sfx.stillCrumble(0.5); this.pinned = 0.19; }
    const l = _push.length(); if (l > 1.6) _push.multiplyScalar(1.6 / l); return _push;
  }
  // the nearest of it to the jelly: what its attacks aim at
  nearest(P) { let best = 1e9; for (const { p, r } of this.model.points) { const d = hypot(p.x - P.x, (p.y - P.y - 0.04) * 0.7, p.z - P.z) - r; if (d < best) { best = d; this.pos.copy(p); this.r = r; } } this.near = best; this.worn.aside(P); }

  warm() { this.warmed = [this.mark('disc', 0, 0.4, { r: 0.1 }), this.mark('strip', 0, 0.4, { width: 0.1, len: 0.3 }), this.mark('ring', 0, 0.4, { r: 0.1, inner: 0.02 }), this.mark('wedge', 0, 0.4, { r: 0.1, half: this.skill('gate').half })]; this.salt.warm(); this.crust.mesh.count = 1; this.worn.warm?.(); this.dread.warm(); this.model.awake(); }
  dispose() { this.clearWarnings(); this.waves.dispose(); this.salt.dispose(); this.crust.dispose(); this.worn.dispose(); this.dread.dispose(); this.model.onStep = null; this.model.sleep(); }
}
// a flat shape 1 m across its middle, in rings fine enough to lie over uneven ground; a ring's own middle is `inner` of the way out
function flatShape(shape, inner, half) {
  if (shape === 'strip') return new THREE.PlaneGeometry(1, 1, 3, 28).rotateX(-PI / 2).translate(0, 0, 0.5);
  if (shape === 'wedge') return new THREE.RingGeometry(1e-4, 1, 40, 20, -half, half * 2).rotateX(-PI / 2).rotateY(-PI / 2);
  const g = new THREE.RingGeometry(shape === 'ring' ? inner : 1e-4, 1, 96, shape === 'ring' ? 8 : 16);
  if (shape === 'ring') { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = hypot(x, y), k = (0.4 + 0.6 * (r - inner) / (1 - inner)) / r * 0.5; uv.setXY(i, x * k + 0.5, y * k + 0.5); } }
  return g.rotateX(-PI / 2);
}
Object.assign(Stillclaw.prototype, ATTACKS, STARE, ENDING);
