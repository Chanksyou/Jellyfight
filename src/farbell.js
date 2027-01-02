// The Farbell: the Boss of the Morrowstrand (?coast=1). The first soldier the Elderbell ever made: it got as far as the sea, never went back, took the sea for its own, and lets nobody go home.
// It has the jelly's own moves and stands well over it (`look big`), till its reflection gets up and it is the jelly's own size again. What it does is farbell-attacks.js; its last stage and its end farbell-last.js; its body and the past selves farbell-model.js; the
// arena and how it comes farbell-tide.js; the standing sea farbell-sea.js; its sounds farbell-sound.js; its numbers content/bosses.kdl.
//
//   part 1   the duel. Between attacks it is the jelly in a mirror: across the Well from it, step for step, and off the ground when it is. It can't help that: jump over the Well and it
//            jumps too, and you meet over the light (`meet`): it drops, and is Stunned
//   part 2   the pale ones on the sea floor stand up (`call`). Some go with it, some with the jelly: `sides`
//   part 3   what was only its reflection stands up (`stands`), a bell of sea, and the small one is its heart
//   In parts 2 and 3 it fights in combos (`combos` in content/bosses.kdl): attacks that run straight on into each other, some with another laid over them (`lays`), and after the last it is spent (`limp`)
//   part 4   the bell comes down over everything (`swallow`), and in there the small one hangs in the middle (farbell-inside.js)
//
// Each part has a Health bar of its own (`bars`): when it is empty that part is over, and the next begins with a full one. `hp` counts all of them, for the score and the run log
//
// (Not `dying` for any method here: main.js starts the cat's finish on a Boss's `dying`)
import * as THREE from 'three';
import { Arms } from './farbell-arms.js';
import { ATTACKS } from './farbell-attacks.js';
import { Double, TWO } from './farbell-two.js';
import { Inner, LAST, REST3 } from './farbell-last.js';
import { Selves } from './farbell-model.js';
import { pastSelves } from './deaths.js';
import { coloursOf } from './underbell-kept.js';
import { Standing } from './farbell-sea.js';
import { ARENA } from './farbell-tide.js';
import { SlapRipples } from './shellwarden-ripples.js';
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { TeleMaterial, hostile } from './vfx.js';
import { juice } from './juice.js';
import { caughtUp, halfBeat, onBeat, ranBy } from './on-beat.js';

const { sin, cos, hypot, max, min, exp, atan2, PI } = Math, smooth = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, clamp = (x) => max(0, min(1, x));
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), _dir = V(), _push = V(), _where = V();
export const turn = (a) => atan2(sin(a), cos(a));                  // an angle, -PI..PI
const CROWD = new Set(['rush', 'rank', 'among']);                  // what takes all of the pale ones
export const MOST = 14;                                            // the past selves in its crowd

export class Farbell {
  static bugs = [];                                                // no bug goes near it
  // ctx.selves: how each past self was left in the fights before this one, this run: 'whole', 'used' or 'broken' (run.js keeps what each Boss's `leaves` says; none is fine)
  constructor(scene, enemies, fx, B, world, ctx = {}) {
    Object.assign(this, { scene, enemies, fx, B, world, coast: B.coast, tide: B.tide, throws: ctx.jelly, record: ctx.selves || [] });
    this.kind = 'farbell'; this.music = null; this.def = CONTENT.bosses.farbell; this.hp = this.maxHp = this.def.hp; this.color = hostile('farbell'); this.y0 = B.tide.y;
    this.model = B.tide.soldier; this.selves = B.tide.selves ||= new Selves(this.coast); this.sea = B.tide.standing ||= new Standing(this.coast); this.inner = B.tide.inner ||= new Inner(this.coast); this.arms = B.tide.arms ||= new Arms(this.coast); this.armsAwake(); this.core = V(); this.model.awake();
    this.pos = V(); this.r = 0.055; this.P = V(); this.t = this.st = this.was = this.dt = 0; this.state = 'comes'; this.part = 1; this.A = {}; this.lately = []; this.last = {}; this.hurtT = 0; this.met = -99; this.tolls = 0;
    this.warn = []; this.signs = []; this.shots = []; this.bites = []; this.fans = []; this.waves = new SlapRipples(this.coast.land, scene, this.color); this.caught = (w) => this.struck(w.dmg, _b.set(w.x, this.y0, w.z), w.knock, w.what); this.passing = (w, x, z) => { if (Math.random() < 0.3) this.coast.ripples?.push(x, z, 0.03, 0.5); };
    this.sides = [0, 1, 2, 3].map(() => ({ near: 0, tall: 1, dark: 0 })); this.S3 = { x: 0, v: 0, low: 0, torn: 0, wide: 0, hem: 0, burn: 0, hot: 0, lx: 0, lz: 0 }; this.to3 = { ...REST3 }; this.view = { ...B.view }; this.camera = { ...B.view, over: false }; this.outro = true; this.crowd();
    this.sea.show(false); this.nearest(_a.set(0, this.y0, 1));
  }
  get position() { return this.pos; }
  center(out = new THREE.Vector3()) { return out.copy(this.pos); }
  get stompTop() { return this.part < 3 ? min(this.pos.y + this.r, this.at.y + 0.14) : this.pos.y + this.r; }      // (its knees, while it stands over the jelly: a plain jump reaches them)
  get at() { return this.model.at; }
  get changing() { return this.state === 'call' || this.state === 'stands' || this.state === 'swallow'; }
  // how much of all its Health (0..1) is left as the bar of part `n` is empty; and how full the bar of this part is
  left(n) { const S = this.def.skills.bars; return n > 3 ? 0 : 1 - (n > 0 ? S.one : 0) - (n > 1 ? S.two : 0) - (n > 2 ? S.three : 0); }
  get bar() { const low = this.left(this.part); return clamp((this.hp / this.maxHp - low) / (this.left(this.part - 1) - low)); }
  get away() { return this.part < 3 && this.at.y > this.y0 + 0.45; }      // up out of sight: nothing finds it
  get immune() { return this.dead || this.changing || this.away || this.state === 'comes' || this.state === 'ends' || (this.state === 'inside' && !this.reached()); }
  get angry() { return this.part > 1; }
  skill(name) { return this.def.skills[name]; }
  wind(S) { const R = this.def.skills.rest; return S.windup * (this.part > 2 ? R.third : this.part > 1 ? R.second : 1); }

  // how much more a hit does now: while it lies Stunned, while it brakes, and on its heart
  get soft() { const S = this.def.skills.soft; return 1 + (this.open ? S.stun : this.brakes ? S.brake : 0) + (this.part > 2 && this.onHeart ? S.heart : 0); }
  damage(amount, color = '#fff', feedback = {}) {
    if (this.immune) return; if (this.state === 'inside') { if (!feedback.tick && !feedback.dot) this.hits(); return; }      // (in there a hit is a hit, however hard; what a Burn or Poison does is none)
    if (this.state === 'among' && this.A.mixed && (feedback.tick || feedback.dot)) return;      // (in the crowd it has to be found: no Burn or Poison points it out)
    const low = this.left(this.part) * this.maxHp; amount *= this.soft; this.hp = max(low, this.hp - amount); this.model.flash = max(this.model.flash, amount >= 8 ? 1 : 0.6); this.fx.number(_a.copy(this.pos).setY(this.pos.y + this.r + 0.025), amount, color, this.soft > 1.2 ? 19 : 16, feedback);
    if (this.hurtT <= 0 && amount >= 8) { this.hurtT = 0.7; this.say(this.part > 2 && this.onHeart ? 'heart' : 'hurt', this.pos); this.model.wince?.(_dir.subVectors(this.pos, this.P).setY(0).normalize()); }
    if (this.hp <= low) this.go(['call', 'stands', 'swallow'][this.part - 1]); else if (this.state === 'among' && this.A.mixed) this.go('found');
  }

  // ---------------------------------------------------------------- Warnings
  // a floor shape in its colour with the volume over it (vfx.js); `set` fills both, and they go together. disc: r. ring: r, inner. wedge: r, half, yaw. strip: from (x, z), width, len, yaw. `wash`: a big one, mostly outline.
  // It is there till `unmark`; `sign` is the same, but goes by itself when the state changes. (As the Stillclaw's: this floor is level, so they need no fine mesh)
  mark(shape, x, z, { r = 1, inner = 0, half = 0.5, width = 0.1, len = 1, yaw = 0, height = 0.12, wash = 0 } = {}) {
    const key = shape + (shape === 'ring' ? (inner / r).toFixed(2) : shape === 'wedge' ? half.toFixed(2) : ''), G = (Farbell.geo ||= {}), y = this.y0, m = new THREE.Mesh(G[key] ||= flatShape(shape, inner / r, half), new TeleMaterial(this.color, shape === 'ring' ? 'annulus' : shape === 'disc' ? 'circle' : shape, half));
    m.position.set(x, y + 0.008, z); m.scale.set(shape === 'strip' ? width : r, 1, shape === 'strip' ? len : r); m.rotation.y = yaw; m.renderOrder = 3; m.name = 'farbell warning'; m.userData.noCollide = m.userData.noCameraFade = true; m.frustumCulled = false; this.scene.add(m); if (wash) { m.material.uniforms.uWash.value = wash; m.material.uniforms.uLanes.value = 1; }
    const v = this.fx.volume(this.color, { disc: 'dome', ring: 'annulus', wedge: 'cone', strip: 'lane' }[shape], _c.set(x, y, z), shape === 'strip' ? _d.set(width, height, len) : shape === 'wedge' ? _d.set(r * Math.tan(min(1.3, half)), height, r) : shape === 'disc' ? r : _d.set(r, height, r)); v.rotation.y = yaw;
    const w = { floor: m, vol: v, shape, inner, half, x, z, yaw, len, width, height, r, set: (k) => { m.material.progress = v.material.progress = clamp(k); }, turn: (a) => { w.yaw = m.rotation.y = v.rotation.y = a; }, fade: (k) => { m.material.opacity = k; }, size: (wide, l) => { w.width = m.scale.x = v.scale.x = wide; w.len = m.scale.z = v.scale.z = l; }, move: (X, Z) => { w.x = X; w.z = Z; m.position.set(X, y + 0.008, Z); v.position.set(X, y, Z); }, done: () => { m.removeFromParent(); m.material.dispose(); v.removeFromParent(); v.material.dispose(); } };
    this.warn.push(w); return w;
  }
  unmark(w) { if (!w) return null; w.done(); const i = this.warn.indexOf(w); if (i >= 0) this.warn.splice(i, 1); return null; }
  sign(...a) { const w = this.mark(...a); this.signs.push(w); return w; }
  unsign(w) { const i = this.signs.indexOf(w); if (i >= 0) this.signs.splice(i, 1); return this.unmark(w); }
  clearWarnings() { for (const w of this.warn) w.done(); this.warn.length = this.signs.length = 0; }

  // nothing of what it has begun or thrown is left
  calms() { this.clearWarnings(); this.waves.clear(); for (const s of this.shots) this.fx.free(s.m); this.shots.length = this.bites.length = this.fans.length = 0; if (this.fallen) this.fallen.length = 0; }

  // it, or one of its own, caught the jelly: no more than once in `gap` s from the same thing. One that stands with the jelly takes the hit for it, and is gone
  struck(amount, from, knock, what, launch = 0.06, gap = 0.7) {
    if (this.dead || this.thrown || this.t - (this.last[what] ?? -9) < gap) return false; this.last[what] = this.t; const P = this.P, c = _where.copy(P).setY(P.y + 0.04);      // (its own vector: `from` may be any of the others)
    _dir.subVectors(P, from).setY(0); if (_dir.lengthSq() < 1e-8) _dir.set(0, 0, 1); _dir.normalize();
    if (P === this.double?.pos) { _dir.negate(); this.shared(this.player.position); }      // (the other one of you flies off that way, so you fly off this way)
    const mine = this.part === 2 && this.mine[0]; if (mine) { this.lose(mine, c); return false; }
    bus.emit('damage_taken', { targetId: PLAYER, amount, source: 'boss', from: 'farbell-' + what, at: from.clone() }); bus.emit('knockback', { targetId: PLAYER, dir: _dir.clone(), force: knock, launch });
    this.fx.impact(c, this.color, 0.07, 22); juice.punch(_dir, min(1.3, amount / 12)); juice.feel(amount >= 13 ? 'launched' : 'impact-big'); return true;
  }
  // where something of its lands: water thrown up, a flash in its colour, a ring through the still floor
  thud(x, z, big = 1) { _a.set(x, this.y0 + 0.012, z); this.fx.impact(_a, this.color, 0.05 * big, 16); this.fx.burst(_a, this.spray ||= LOOK.list('farbell-spray', ['#b9cfd8', '#7e98a8', '#dfeaee']), Math.round(12 * big), 0.005, 0.6 * min(1.4, big), this.y0); this.coast.ripples?.push(x, z, 0.06, big); this.coast.weave?.pulse(x, z, min(1, 0.7 * big)); }
  shake(n, d) { juice.shake(LOOK.num(`farbell-${n}-shake`, d)); }
  say(what, at = this.at, size = 1) { bus.emit('coast_sound', { kind: 'farbell-' + what, pos: { x: at.x, z: at.z }, size }); }
  // a wave out from (x, z) through the floor, low, so hop it (eight pieces of a ring). dmg, knock, what: as `struck`
  wave(x, z, from, far, S, what) { for (let i = 0; i < 8; i++) { const n = this.waves.all.length; this.waves.send(x, z, i * PI / 4, 0.42, from, far, S.ringSpeed, S.ringHeight); if (this.waves.all.length > n) Object.assign(this.waves.all[n], { dmg: S.ringDmg, knock: S.ringKnock ?? 0.6, what: what + '-ring' }); } }

  // a Shot at where the jelly is now. It throws what the jelly throws: Fire's bites on, Ice's chills
  shoot(from, S, what) { _a.copy(from); _b.copy(this.P).setY(this.P.y + this.body.height * 0.5); const s = this.fx.shot(this.color, _a, _b, { speed: S.speed, size: S.size, life: S.reach / S.speed }); s.S = S; s.what = what; s.lit = 0; this.kindles(s, 0); this.shots.push(s); this.fx.impact(_a, this.color, 0.02, 6); this.say('shot', from); return s; }
  // (a Shot lights up from nothing, its glow with it)
  kindles(s, dt) { if (s.lit >= 1) return; s.lit = min(1, s.lit + dt / 0.11); const k = max(0.02, s.lit * (2 - s.lit)); s.m.scale.setScalar(s.size * k); s.m.userData.orb.size = s.size * k; }
  flying(dt) {
    for (const s of this.shots) this.kindles(s, dt); for (const s of this.shots) if (this.fx.shotStep(s, dt, this.world, this.P, this.body)) {
      if (!this.struck(s.S.dmg, _c.copy(s.m.position).addScaledVector(s.v, -0.05), s.S.knock, s.what, 0.03, 0.12)) continue; const E = this.def.skills.throws;
      if (this.throws === 'fire') this.bites.push({ n: E.bites, t: E.apart }); else if (this.throws === 'ice') bus.emit('status_applied', { targetId: PLAYER, status: 'slow', duration: E.chill, strength: E.slow });
    }
    this.shots = this.shots.filter((s) => !s.done);
    for (const b of this.bites) if ((b.t -= dt) <= 0) { b.t += this.def.skills.throws.apart; b.n--; bus.emit('damage_taken', { targetId: PLAYER, amount: this.def.skills.throws.bite, source: 'boss', from: 'farbell-burn', at: this.P.clone() }); this.fx.burst(_c.copy(this.P).setY(this.P.y + 0.05), [this.color, '#ffc08a'], 4, 0.004, 0.25, this.y0); }
    this.bites = this.bites.filter((b) => b.n > 0);
  }

  // ---------------------------------------------------------------- the fight
  update(dt, player) {
    ranBy(this, dt, player.position); if (this.enemies.timeScale(this) < 1) this.song = null; if (this.song) dt = caughtUp(this.song, this.enemies, dt); const P = player.position, M = this.model, W = M.want; this.dt = dt; this.t += dt; if (this.tide.t < this.tide.long + 1) this.tide.at(min(this.tide.long + 1, this.tide.t + dt)); this.was = this.st; this.st += dt; this.hurtT -= dt; this.P = P; this.player = player; this.body ||= { radius: player.cfg.radius, height: player.cfg.height };
    this.floats = P.y - this.y0; Object.assign(W, { lean: 0, low: 0, spread: 0, gather: 0, lids: 1, stun: 0, pale: 0, dim: 0, big: this.part < 3 && !this.dead ? this.def.skills.look.big : 1, look: P, rage: this.dead ? 0 : clamp((1 - this.hp / this.maxHp) / 0.7) }); M.ribs = 0; M.likeness.size += (this.under - M.likeness.size) * (1 - exp(-3 * dt)); this.open = this.brakes = this.onHeart = false; this.pull = 0;
    this.tide.mirror.uDraw.value *= exp(-4 * dt);      // (what draws on the water says so anew each frame: 0 Health can cut any of it short)
    Object.assign(this.to3, REST3); if (!this.dead && this.crossing(P)) this.go('meet');
    this.tickTwo(dt, player); if (dt || this.st) this[this.state](dt, P);      // (stunned just as an attack begins, it begins it once)
    this.overlay(P); this.crowdOn(dt, P); W.rage *= 1 - W.pale; this.flying(dt); this.fansOn(dt, P); this.waves.update(dt, P, this.body, this.caught, this.passing); this.strikesOn(dt, P); this.stand(dt, P); M.update(dt); this.selves.update(dt); if (this.part > 2 || this.state === 'stands') this.bell(dt); this.nearest(P); this.look(dt); this.walls(dt);
    if (!this.dead || this.st < 1.6) bus.emit('boss_health', { name: this.dead && this.st > 1.2 ? null : this.B.name, ...this.health(), shielded: (this.changing || (this.inside_ && !this.open_)) && !this.dead, shieldText: this.changing ? 'CHANGING' : 'IT CLOSES UP' });
    return { push: this.carry(player) };
  }
  // how big the wet sand shows it, times its size: true to it till it is hurt, then what it has become rises under it, whole when the first bar is empty (`from`: as big there as the body over it. Below that the great one would be the smaller of the two)
  get under() { const S = this.def.skills.look, lost = 1 - this.bar; return this.part > 1 ? S.size : lost < S.stirs ? 1 : S.from + (S.size - S.from) * lost; }
  // what its bar shows: the one of this part, and while it changes the next one filling up
  health() { const n = min(4, this.part + this.changing), fills = this.changing ? smooth(0.35, 0.95, this.st / this.changes) : this.bar; return { hp: this.dead ? 0 : fills, maxHp: 1, bars: [n, 4], cells: n > 3 ? this.def.skills.bars.hits : 0 }; }
  get changes() { const S = this.def.skills; return this.state === 'swallow' ? S.swallow.windup : S[this.state].time; }
  // it keeps the song's time: Q s to a beat, and `first(least)` s from now to the first beat at least `least` s away. Asked once, as an attack begins: every blow of it is then a whole or half Q on (on-beat.js)
  onBeat() { this.song = { beat: this.enemies.beat, t: 0 }; return onBeat(this.enemies); }
  // the same for the soldier's own blows once it fights in combos: s from now to the first beat or half beat at least `least` s away, and s in a beat
  landing(least) { return this.part > 1 ? halfBeat(this.enemies, least).at : least; }
  get stringing() { return this.chain > 0 || this.part > 1; }       // it does not stop after this attack
  get beatLong() { return onBeat(this.enemies).Q; }
  now(t) { return this.st >= t && this.was < t; }                  // (`was` is 0 on a state's first frame, and only there)
  go(state) { this.withdraw(); for (const w of this.signs) this.unmark(w); this.signs.length = 0; this.A = {}; this.song = null; if (state !== this.state) this.lays(null); if (CROWD.has(state)) this.callBack(); this.state = state; this.st = this.was = 0; }
  // what comes now: a howl, if one is due; the next attack of its combo; or a breath, and then a new one
  next() {
    const n = this.owed(); if (n) { this.howls = n; this.go('howl'); return; } if (this.twos() && (this.part < 2 ? !this.chain : !this.combo?.length)) { this.go('two'); return; } if (this.part < 2) { this.go(this.follow() || 'rest'); return; }
    const step = this.combo?.shift(); if (!step) { this.go('rest'); return; } if (step[0] !== 'limp') this.note(step[0]); this.go(step[0]); if (this.part === 2 && !CROWD.has(this.state)) this.onBeat(); this.lays(step[1]);
  }
  // it walks in from the dawn, and only then looks up
  comes(dt, P) {
    const S = this.def.skills.rest, T = this.tide.walks ?? 0, M = this.model; if (this.st <= T + dt) this.tide.walkIn(this.st); M.want.look = this.st < T ? null : P;
    if (this.st >= T) this.square(dt, P, 6); if (this.st > T + S.start) this.next();
  }

  // Between attacks: the jelly in a mirror. It stands still when the jelly stands still
  rest(dt, P) {
    const S = this.def.skills.rest; if (this.part > 2) this.hover(dt, P); else this.mirror(dt, P, S);
    if (this.st < [S.one, S.two, S.three][this.part - 1] || (this.part < 3 && this.at.y > this.y0 + 0.02)) return;
    const what = this.pick(P); if (what) this.go(what); else this.next();
  }
  mirror(dt, P, S) {
    const d = hypot(P.x, P.z) || 1e-3, r = max(S.near, min(S.far, d)); this.reach(dt, -P.x / d * r, -P.z / d * r, S.speed); this.square(dt, P, 8);
    const up = max(0, this.floats); this.at.y += (this.y0 + (up > 0.012 ? up : 0) - this.at.y) * (1 - exp(-26 * dt)); if (up <= 0.012 && this.at.y < this.y0 + 0.004) this.at.y = this.y0; this.model.air = this.at.y > this.y0 + 0.01;
  }
  // it goes toward (x, z), `speed` m/s at most, and never off the flat
  reach(dt, x, z, speed) { const A = this.at, dx = x - A.x, dz = z - A.z, d = hypot(dx, dz); if (d < 0.004) return d; const go = min(d, min(speed, d * 7) * dt); A.x += dx / d * go; A.z += dz / d * go; const l = hypot(A.x, A.z); if (l > ARENA) { A.x *= ARENA / l; A.z *= ARENA / l; } return d; }
  // it goes round the jelly, and off from one that is too near; at the flat's edge it turns back
  stalk(dt, P) {
    const S = this.def.skills.rest, A = this.A, at = this.at, d = hypot(at.x - P.x, at.z - P.z) || 1, x = (at.x - P.x) / d, z = (at.z - P.z) / d, off = d < S.keeps ? 0.2 : 0; A.way ||= Math.random() < 0.5 ? -1 : 1;
    if (hypot(at.x, at.z) > ARENA - 0.02 && (z * at.x - x * at.z) * A.way > 0) A.way = -A.way; this.reach(dt, at.x + z * A.way * 0.2 + x * off, at.z - x * A.way * 0.2 + z * off, S.stalks);
  }
  square(dt, P, rate) { const M = this.model; M.face += max(-rate * dt, min(rate * dt, turn(atan2(P.x - M.at.x, P.z - M.at.z) - M.face))); }
  grounded(dt) { this.at.y = max(this.y0, this.at.y - 2.4 * dt); this.model.air = this.at.y > this.y0 + 0.01; }

  // what next in the first part: one of what fits where the jelly is, by weight, never the same twice running
  chances(P) {
    const d = hypot(P.x - this.at.x, P.z - this.at.z), C = {}; { C.volley = d > 0.5 ? 1.2 : 0.5; C.skip = d > 0.35 ? 1.2 : 0.3; C.drop = 1; C.lash = d < 1.1 ? 1.8 : 0.5; C.grasp = d > 0.6 ? 1.5 : 1; }
    if (this.lately[0]) C[this.lately[0]] = 0; if (this.lately[1]) C[this.lately[1]] *= 0.5; return C;
  }
  pick(P) {
    if (this.part > 1) { this.combo = this.strings(); this.say('rage', this.at, 1); return null; }
    let what = null; { const C = this.chances(P); let all = 0; for (const k in C) all += C[k]; let r = Math.random() * all; for (const k in C) { if (!C[k]) continue; what = k; if ((r -= C[k]) <= 0) break; } }
    this.plan(what); return this.note(what);
  }
  // the next combo of the second part or the third: as they are written, and then any but the last one that does not begin with what it did last
  strings() {
    const all = this.def.combos[this.part > 2 ? 'third' : 'second'], n = this.round?.part === this.part ? this.round.n + 1 : 0, can = all.filter((c) => c !== this.round?.combo && c[0][0] !== this.lately[0]), combo = n < all.length ? all[n] : can[Math.floor(Math.random() * can.length)];
    this.round = { part: this.part, n, combo }; return combo.slice();
  }
  // spent after a combo: it sinks down, dark, where it is, and a hit does more; the great bell lets its heart hang where the jelly can reach it
  limp(dt, P) {
    const S = this.skill('spent'), T = this.part > 2 ? S.third : S.second, t = this.st, k = smooth(0, 0.3, t) * smooth(T, T - 0.35, t), W = this.model.want; this.brakes = true; if (this.was === 0) { this.say('skid'); if (this.part < 3) this.settle(); }
    if (this.part > 2) Object.assign(this.to3, { low: t < T - 0.4 ? 1 : 0, x: 1 - 0.16 * k, lean: 0.3 - 0.15 * k, gape: 0.5 + 0.2 * sin(t * 6), burn: 0.6 - 0.45 * k, roll: 0.12 * k, stance: 1 + 0.15 * k, w: 5 });
    else { this.grounded(dt); this.square(dt, P, 3); W.low = 0.9 * k; W.lean = 0.45 * k; W.spread = 0.6 * k; W.lids = 1 - 0.65 * k; W.stun = 0.3 * k; }
    if (t >= T) this.next();
  }
  note(what) { this.lately.unshift(what); this.lately.length = min(3, this.lately.length); return what; }

  // ---------------------------------------------------------------- the light in the middle
  // is the jelly in the air over the Well now, having jumped there? It copies that, whatever it was about to do
  crossing(P) {
    if (this.part > 2 || this.immune || this.floats < 0.05 || this.t - this.met < this.def.skills.meet.again) return false; if (hypot(P.x, P.z) > this.def.skills.meet.near) return false;
    return ['rest', 'volley', 'lash', 'grasp'].includes(this.state) || (this.state === 'skip' && !this.A.gone);
  }
  meet(dt, P) {
    const S = this.def.skills.meet, A = this.A, M = this.model, t = this.st; if (this.was === 0) { this.met = this.t; A.x = this.at.x; A.z = this.at.z; A.y = this.at.y; this.say('leap'); const l = hypot(A.x - P.x, A.z - P.z) || 1; A.nx = (A.x - P.x) / l; A.nz = (A.z - P.z) / l; }
    if (t < S.leaps) { const k = t / S.leaps, by = 0.075 * this.def.skills.look.big, X = P.x + A.nx * by, Z = P.z + A.nz * by; this.at.set(A.x + (X - A.x) * k, max(this.y0, A.y + (P.y - A.y) * k + 0.05 * sin(PI * k)), A.z + (Z - A.z) * k); M.air = true; M.want.lean = 0.7 * k; this.square(dt, P, 20); return; }
    if (this.now(S.leaps)) { this.thud(this.at.x, this.at.z, 1.3); this.fx.impact(_a.copy(this.at).setY(this.at.y + 0.05), LOOK.color('farbell-ivory', '#fff1d6'), 0.09, 26); this.say('stun'); juice.feel('impact-big'); this.shake('meet', 0.3); bus.emit('coast_farbell_met', {}); }
    this.lie(dt, t - S.leaps, S.stun);
  }
  // Stunned: it drops where it is and lies there, open, for `secs`
  lie(dt, on, secs) { const M = this.model; this.at.y = max(this.y0, this.at.y - (0.4 + 3 * on) * dt); M.air = this.at.y > this.y0 + 0.01; M.want.stun = smooth(0, 0.12, on) * smooth(secs, secs - 0.3, on); M.want.lids = 0.4; this.open = on < secs; if (on > secs) { if (this.state === 'found' && this.combo?.[0]?.[0] === 'limp') this.combo.shift(); this.next(); } }

  // ---------------------------------------------------------------- the crowd
  // the past selves, lying out on the sea floor till they are called. `side`: -1 its, 0 nobody's, 1 the jelly's.
  // `own`: the colours of one that is the player's own dead (deaths.js `pastSelves`), which show while it has no side, and when it is `freed` (farbell-model.js)
  crowd() {
    this.selves.list.forEach((s, i) => { const a = (i + 0.5) / MOST * PI * 2; Object.assign(s, { i, show: 0, down: 0, side: 0, to: 0, was: null, shoots: 0, hot: 0, wrong: 0, lean: 0, low: 0, out: false, home: a, go: null, own: null, freed: 0 }); s.at.set(sin(a) * (ARENA + 0.22), this.y0, cos(a) * (ARENA + 0.22)); s.face = a + PI; });
    pastSelves('farbell', 'coast', MOST).forEach((d, i) => { this.selves.list[(i * 5) % MOST].own = coloursOf(d, true); });
    this.record.slice(0, MOST).forEach((how, i) => { this.selves.list[(i * 5) % MOST].was = how; });
  }
  get up() { return this.selves.list.filter((s) => !s.out && s.show > 0.5); }
  get mine() { return this.selves.list.filter((s) => !s.out && s.show > 0.5 && s.to > 0); }
  get its() { return this.selves.list.filter((s) => !s.out && s.show > 0.5 && s.to < 0); }
  sideWith(s, side) { if (!s || s.out || s.to === side || (side > 0 && this.mine.length >= this.def.skills.call.most)) return; s.to = side; this.say('chooses', s.at, side > 0 ? 1 : 0); this.fx.impact(_a.copy(s.at).setY(this.y0 + 0.06), side > 0 ? LOOK.color('farbell-teal', '#7fe9d8') : this.color, 0.035, 8); }
  // one that stood with the jelly takes a hit for it, and goes out
  lose(s, at) { s.out = true; s.at.set(at.x, this.y0, at.z); s.guard = 0.9; this.say('guard', at); this.fx.impact(at, LOOK.color('farbell-teal', '#7fe9d8'), 0.06, 20); juice.feel('impact-big'); }
  // each of them goes where it has been sent, or home to the edge; the jelly's own keep behind it
  stand(dt, P) {
    if (this.part !== 2 && this.state !== 'call') return; let n = 0; const speed = this.def.skills.rank.gather;
    for (const s of this.selves.list) {
      s.side += ((s.shoots ? -1 : s.to) - s.side) * (1 - exp(-5 * dt)); if (s.out) { s.guard -= dt; s.show = max(0, min(1, s.guard * 2)); s.low = 1 - s.show; continue; } if (s.show < 0.02 && !s.go) continue;
      let x = sin(s.home) * (ARENA + 0.16), z = cos(s.home) * (ARENA + 0.16), v = speed; if (s.go) { x = s.go.x; z = s.go.z; v = s.go.v ?? speed; } else if (s.to > 0) { const a = atan2(P.x - this.at.x, P.z - this.at.z) + (n % 2 ? 1 : -1) * (1.25 + 0.4 * (n >> 1)); n++; x = P.x + sin(a) * 0.32; z = P.z + cos(a) * 0.32; v = 1.2; }
      const dx = x - s.at.x, dz = z - s.at.z, d = hypot(dx, dz), go = min(d, min(v, d * 6) * dt); if (d > 0.003) { s.at.x += dx / d * go; s.at.z += dz / d * go; } s.far = d;
      const to = s.go?.face ?? atan2(P.x - s.at.x, P.z - s.at.z); s.face += turn(to - s.face) * (1 - exp(-6 * dt)); s.lean = min(0.4, d * 2) * (v > 0 ? 1 : 0); if (!s.shoots) s.hot = max(0, s.hot - 3 * dt);
    }
  }
  scatter() { for (const s of this.selves.list) { s.go = null; s.shoots = 0; s.wrong = 0; } }

  // ---------------------------------------------------------------- where things are
  // the flat's edge, and in the third part the column: solid to the jelly. And what drags at it
  carry(player) {
    const P = player.position, R = player.cfg.radius, d = hypot(P.x, P.z) || 1e-4, out = d - (ARENA - R); _push.set(0, 0, 0); if (out > 0 && !this.home) { P.x -= P.x / d * out; P.z -= P.z / d * out; }
    if (this.state === 'two' && this.A.on) this.apart(P, R, _push); if (this.part > 2 && !this.inside_ && !this.dead) { const by = 0.2 + R - d; if (by > 0) { _push.x += P.x / d * by * 20; _push.z += P.z / d * by * 20; } }
    if (this.pull) { _push.x -= P.x / d * this.pull; _push.z -= P.z / d * this.pull; } const l = _push.length(); if (l > 1.6) _push.multiplyScalar(1.6 / l); return _push;
  }
  // what the jelly's attacks aim at: the soldier, its bell and its legs (what rolls or lies on the floor under it hits it too); in the third part whatever of the standing sea is nearest, its heart when that hangs low
  nearest(P) {
    if (this.dead) { this.pos.set(0, -50, 0); return; } if (this.part < 3) { const { p, r } = this.model.points[0]; this.r = r || 0.055; if (r) this.pos.copy(p).y = min(p.y, this.at.y + r * 1.1); else this.pos.copy(this.at).setY(this.at.y + 0.06); return; }
    let best = 1e9; const put = (x, y, z, r, heart) => { const d = hypot(x - P.x, (y - P.y - 0.04) * 0.7, z - P.z) - r; if (d < best) { best = d; this.pos.set(x, y, z); this.r = r; this.onHeart = heart; } };
    const low = this.S3.low > 0.5 || this.part > 3; this.heart(_c); if (low) put(_c.x, _c.y, _c.z, this.part > 3 ? 0.16 : 0.1, true); else { for (const f of this.sea.feet) for (const k of [0, 0.35]) put(this.sea.uniforms.uAt.value.x + f.x * (1 - 0.3 * k), this.y0 + 0.06 + 0.6 * k, this.sea.uniforms.uAt.value.z + f.z * (1 - 0.3 * k), 0.06, false); put(0, this.y0 + 0.12, 0, 0.18, false); }
  }
  // the eye: close and low for the duel, back and up under the bell; and it comes round till what matters stands before the jelly
  look(dt) {
    const S = this.def.skills, V_ = this.state === 'two' ? this.skill('two') : this.dead && this.st > 1 ? S.seaward : this.inside_ ? S.swim : this.part > 2 || this.state === 'stands' ? S.under : this.state === 'comes' ? this.view : S.duel, C = this.camera, k = 1 - exp(-1.6 * dt), far = this.part > 2; for (const n of ['distance', 'pitch', 'ahead', 'up', 'rise', 'wide']) C[n] = (C[n] || 0) + ((V_[n] || 0) - (C[n] || 0)) * k;
    if (far && !this.inside_ && !this.dead) { const up = max(0, this.S3.rear || 0), q = 1 - exp(-5 * dt); C.up += (S.under.up + S.under.rears * up - C.up) * q; C.distance += (S.under.distance + 0.5 * S.under.rears * up - C.distance) * q; }      // (when it rears the eye goes up with its head)
    C.toward = this.state === 'two' ? this.A.mid : juice.calm ? null : this.inside_ ? this.core : this.dead ? (this.mid ||= V()).set(this.tide.toDawn.x * 40, this.y0, this.tide.toDawn.z * 40) : far ? (this.mid ||= V()).set(0, this.y0, 0) : this.state === 'among' ? null : this.state === 'rank' ? this.A.eye : this.at; C.turn = LOOK.num('farbell-camera-turn', 1.2) * (this.state === 'rank' ? 1.5 : 1);
  }

  // the sea it holds back: three sides of it, each as near, as tall and as dark as whatever moves it says this frame, and else going back to where they stand
  side(i, near, tall, dark) { Object.assign(this.sides[i], { near, tall, dark, held: true }); }
  walls(dt) { if (this.dead || this.tide.t < this.tide.long + 1) return; const k = 1 - exp(-1.7 * dt); this.sides.forEach((s, i) => { if (i === this.tide.landSide) return; if (!s.held) { if (s.tall < 0.05) s.near = 0; s.near -= s.near * k; s.tall += (1 - s.tall) * k; s.dark -= s.dark * k; } s.held = false; this.tide.wall(i, s.near, s.tall, s.dark); }); }

  warm() { this.tide.warm(); this.warmed = [this.mark('disc', 0, 0.4, { r: 0.1 }), this.mark('strip', 0, 0.4, { width: 0.1, len: 0.3 }), this.mark('wedge', 0, 0.4, { r: 0.1, half: 1 })]; this.model.awake(); this.sea.show(true); this.inner.go(this, 1, 0); this.arms.warm(); for (const s of this.selves.list) s.show = 1; this.selves.update(0); }
  dispose() { this.double?.dispose(); this.land(true); this.tide.run?.hud.tells(); this.arms.clear(); this.strikes.length = 0; this.clearWarnings(); for (const s of this.shots) this.fx.free(s.m); this.shots.length = 0; this.waves.dispose?.(); for (const s of this.selves.list) s.show = 0; this.selves.afloat = false; this.selves.update(0); this.sea.show(false); this.inner.go(this, 0, 0); this.model.shines = 1; this.model.sleep(); this.daybreak(0); this.tide.mirror.uDraw.value = 0; this.tide.cool(); }
}
// a flat shape 1 m across its middle; a ring's own middle is `inner` of the way out
function flatShape(shape, inner, half) {
  if (shape === 'strip') return new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0, 0.5);
  if (shape === 'wedge') return new THREE.RingGeometry(1e-4, 1, 64, 1, -half, half * 2).rotateX(-PI / 2).rotateY(-PI / 2);
  const g = new THREE.RingGeometry(shape === 'ring' ? inner : 1e-4, 1, 64, 1); if (shape === 'ring') { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = hypot(x, y), k = (0.4 + 0.6 * (r - inner) / (1 - inner)) / r * 0.5; uv.setXY(i, x * k + 0.5, y * k + 0.5); } }
  return g.rotateX(-PI / 2);
}
Object.assign(Farbell.prototype, ATTACKS, TWO, LAST);
