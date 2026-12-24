// The Lampback's fight: the jungle's second Elite of its own (its body: src/lampback-model.js; its numbers: content/elites.kdl).
//
// It plants the jungle's Lantern boughs: their buds grow on its back, between its leaves, until they are ripe. The
// sickness in its root stopped them ripening, so it curls round them on the high ground. The buds lean to the jelly's
// light, and it takes the jelly for a thief: it is afraid, not angry, and always turns to face you (slowly).
// What it does depends on where you are (`pick`), and every third time it rolls:
//   slam  close in front: it backs up, rears high and crashes its whole front down, a wedge before it
//   lob   further off: its tail picks a sick bud off its back and flicks it at you, one dome each, throws= in a row
//   tail  behind it: its head snaps round, it winds its body the other way, and the tail cracks round low behind it.
//         The one attack you jump
//   roll  every third: it curls into a ball, rocks, and rolls down a lane; it can't stop, and ends on its side,
//         legs kicking, for tip= s: your moment to hit it
// Under angry= of its Health a bud on its back opens by itself and its Glimmers go to you. It panics: it turns twice
// as fast, slams twice, throws angryThrows=, its roll comes back along the lane, and it gets up after angryTip= s.
// Beaten, it heals, and for the rest of the run walks its high ground planting new boughs.
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over STAND, blended in from
// whatever it was doing; the legs step by themselves (`walk`), and the body rides on them (`draw`).
import * as THREE from 'three';
import { LampbackModel, REST, STANCE, BALL, smooth } from './lampback-model.js';
import { TeleMaterial, hostile, laneHits, arcHits, blastHits, coneHits } from './vfx.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, PI, max, min, sign } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a));
const STAND = { ...REST, ahead: 0, aside: 0, twist: 0, look: 1 }, CH = Object.keys(STAND);   // ahead, aside: the body off its feet; twist: the body off its heading; look: how much its head follows you
const LOW = REST.y, ROAM = 0.4, ROLLROAM = 0.72, STROLL = 0.13, TURN = 2.0;   // its height standing; how far from its spot it walks, and rolls; how fast it walks (m/s) and turns (rad/s)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3(), _dir = new THREE.Vector3(), _hot = new THREE.Color();

const EASE = { in: (u) => u * u * u, out: (u) => 1 - (1 - u) ** 3, lin: (u) => u, back: (u) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2 };
function read(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const [a, x] = keys[i - 1], [b, y, ease] = keys[i], u = (t - a) / (b - a);
    return x + (y - x) * (ease ? EASE[ease](u) : u * u * (3 - 2 * u));
  }
  return keys[keys.length - 1][1];
}

// ------------------------------------------------------------------ what it does between attacks
// alone: curled round its buds on the sick root; now and then it peeks out, looks about, and curls up again
const ALONE = { secs: 7, keys: {
  look: [[0, 0]], curl: [[0, 1], [3, 1], [3.5, 0.72, 'out'], [5.2, 0.72], [5.8, 1, 'in']], y: [[0, BALL]], eye: [[0, 0.05], [3.3, 0.05], [3.6, 0.9], [4.6, 0.85], [4.75, 0.1], [4.85, 0.9], [5.5, 0.6], [5.8, 0.05]],
  hyaw: [[3.4, 0], [3.9, 0.6], [4.4, 0.55], [4.7, -0.5], [5.3, -0.45], [5.7, 0]], hp: [[3.3, -0.3], [3.8, 0.1], [5.4, 0.05], [5.8, -0.3]], fe: [[3.3, 0.1], [3.9, 0.9], [5.4, 0.7], [5.8, 0.1]],
  raise: [[0, 0.05]], lean: [[0, 0.15]], hunch: [[0, 0], [1.5, 0.15], [3, 0]] } };
// startled: the buds lean to your light, it springs open with a hop and bristles all over
const STARTLE = { secs: 2.0, keys: {
  look: [[0, 0.3], [0.3, 1]], curl: [[0, 1], [0.12, 1.1], [0.34, -0.12, 'back'], [0.55, 0]], y: [[0, BALL], [0.12, 0.078], [0.3, 0.112, 'out'], [0.46, 0.048, 'in'], [0.62, 0.068, 'out'], [0.9, LOW]],
  squash: [[0, 0], [0.12, 0.35], [0.28, -0.35, 'out'], [0.46, 0.45, 'in'], [0.6, -0.1], [0.8, 0.05], [1, 0]], pitch: [[0, 0], [0.3, 0.25], [0.46, -0.1], [0.8, 0]],
  eye: [[0, 0.05], [0.1, 0.4], [0.2, 1.6, 'out'], [1.2, 1.35], [2, 1.15]], raise: [[0, 0.05], [0.25, 0.3], [0.46, 1.7, 'back'], [1.4, 1.2], [2, 0.9]], rattle: [[0.4, 0], [0.5, 1.2], [1.3, 0.6], [1.8, 0]],
  fe: [[0, 0.1], [0.3, 1.1, 'back'], [1.5, 0.8]], hp: [[0, -0.3], [0.3, 0.35, 'out'], [1.2, 0.1], [2, -0.05]], jaw: [[0.2, 0], [0.35, 0.8], [0.9, 0.2], [1.3, 0]], lean: [[0, 0.2], [0.2, 1], [0.6, 0.4]],
  tl: [[0.2, 0], [0.4, 0.7, 'out'], [1.2, 0.2]], ty: [[0.4, 0], [0.6, 0.6], [0.9, -0.5], [1.3, 0.2]] } };
// panic: the bud it guarded opens by itself; it looks round at its back and shrieks
const PANIC = { secs: 2.8, cry: 1.35, open: [0.3, 1.0], glimmers: [0.9, 2.2], keys: {
  look: [[0, 1], [0.9, 1], [1.05, 0], [1.3, 0], [1.6, 1]], hyaw: [[0.9, 0], [1.1, 2.2, 'back'], [1.3, 2.1], [1.45, 0, 'back']], hp: [[0.9, -0.1], [1.1, 0.5], [1.3, 0.45], [1.5, 0.55], [2.3, 0.1]], htilt: [[1.0, 0], [1.2, 0.4], [1.35, 0]],
  eye: [[0, 1.1], [1.0, 1.1], [1.1, 1.7, 'out'], [2.8, 1.45]], jaw: [[1.3, 0], [1.4, 1, 'out'], [2.2, 0.6], [2.5, 0]], fe: [[1.0, 0.5], [1.4, 1.1], [2.8, 0.9]], lean: [[0.1, 0.3], [0.8, 1], [1.4, 1], [1.6, 0]],
  raise: [[0, 0.6], [1.3, 0.6], [1.45, 1.8, 'back'], [2.8, 1.4]], rattle: [[1.3, 0], [1.45, 1.3], [2.8, 0.8]], hunch: [[1.3, 0.3], [1.5, 1]], squash: [[1.3, 0], [1.42, 0.35], [1.55, -0.2], [1.7, 0.1], [1.9, 0]],
  ty: [[1.3, 0.3], [1.5, -0.8, 'back'], [1.8, 0.7], [2.1, -0.5], [2.5, 0.3]], tl: [[1.3, 0], [1.5, 0.6]], y: [[1.3, LOW], [1.42, 0.05], [1.6, 0.07, 'out'], [1.9, LOW]] } };
// on its side after a roll, legs kicking, for s; at the end it flops back over and shakes out its leaves
const tipKeys = (s) => ({ look: [[0, 0], [s - 0.4, 0], [s, 1]],
  roll: [[0, 0], [0.2, 1.95, 'out'], [0.34, 1.68], [0.46, 1.78], [s - 0.45, 1.75], [s - 0.22, -0.32, 'back'], [s - 0.1, 0.12], [s, 0]], curl: [[0, 1], [0.25, 0.35], [s - 0.45, 0.35], [s - 0.25, 0]],
  y: [[0, BALL], [0.1, BALL + 0.03, 'out'], [0.24, 0.07, 'in'], [0.32, 0.078], [s - 0.45, 0.074], [s - 0.25, 0.07], [s - 0.1, LOW + 0.012, 'out'], [s, LOW]], squash: [[0.2, 0], [0.26, 0.4], [0.4, -0.1], [0.55, 0], [s - 0.22, 0.3], [s - 0.1, -0.15], [s, 0]],
  kick: [[0.3, 0], [0.42, 1], [s - 0.5, 1], [s - 0.38, 0]], eye: [[0, 0.1], [0.4, 0.15], [s - 0.45, 0.2], [s - 0.25, 1.3, 'out'], [s, 1.1]], tl: [[0.2, 0.5], [s - 0.45, 0.45], [s - 0.25, 0]], hp: [[0.3, -0.35], [0.6, 0.1], [s - 0.5, 0.05], [s - 0.3, -0.1]],
  raise: [[0, 0.05], [s - 0.3, 0.05], [s - 0.12, 1.5, 'back'], [s, 1]], rattle: [[s - 0.25, 0], [s - 0.15, 1.3], [s, 0.6]], fe: [[0.3, 0.2], [s - 0.4, 0.2], [s - 0.2, 0.9]] });
// healed: still on its side, the light comes up it from its feet; it rights itself, shakes, and looks at you glad
const HEAL = { secs: 6.4, rise: [1.0, 3.0], up: 3.4, call: 4.4, keys: {
  look: [[0, 0], [3.8, 0], [4.4, 1]], roll: [[0, 1.75], [3.4, 1.75], [3.75, -0.25, 'back'], [3.95, 0.1], [4.2, 0]], curl: [[0, 0.3], [3.4, 0.3], [3.7, 0]], y: [[0, 0.074], [3.4, 0.074], [3.8, LOW + 0.012, 'out'], [4.1, LOW]],
  kick: [[0.2, 1], [0.8, 0]], eye: [[0, 0.1], [2.8, 0.1], [3.2, 0.9], [3.35, 0.1], [3.5, 1.1], [4.4, 1.2]], fe: [[2.9, 0.1], [3.6, 1], [6, 0.7]], hp: [[0, -0.3], [3.4, -0.3], [4.2, 0.25], [6, 0]],
  raise: [[0, 0.05], [3.6, 0.05], [3.9, 1.4, 'back'], [4.6, 0.5]], rattle: [[3.8, 0], [3.9, 1.2], [4.5, 0]], lean: [[3.0, 0], [4.4, 1]], htilt: [[4.3, 0], [4.6, 0.35], [5.1, -0.3], [5.5, 0]],
  ty: [[3.9, 0], [4.3, 0.8], [4.6, -0.8], [4.9, 0.6], [5.2, -0.4], [5.6, 0.2], [6.2, 0]], tl: [[3.9, 0], [4.4, 0.5], [6, 0.2]] } };
// gardening: it scratches a hole with its front claws and puts a bud in it
const DIG = { secs: 2.6, plant: 1.6, scratch: [0.35, 0.65, 0.95, 1.25], keys: {
  look: [[0, 0.3], [2.1, 0.3], [2.6, 1]], hp: [[0, -0.1], [0.3, -0.75], [1.4, -0.7], [1.6, -0.85], [2.2, -0.2]], pitch: [[0, 0], [0.3, -0.16], [1.6, -0.18], [2.2, 0]], y: [[0, LOW], [0.3, 0.056], [1.6, 0.054], [2.2, LOW]],
  fe: [[0, 0.6], [0.3, 1], [2.2, 0.7]], hunch: [[0, 0], [0.3, 0.5], [1.7, 0.5], [2.3, 0]], raise: [[1.5, 0.3], [1.7, 0.9, 'back'], [2.4, 0.3]], ty: [[0.3, 0], [0.6, 0.5], [0.9, -0.4], [1.2, 0.4], [1.5, -0.2], [1.8, 0]], tl: [[0, 0], [0.4, 0.45], [1.7, 0.4], [2.2, 0.1]] } };

export class Lampback {
  // spec.jungle: the world it lives in (jungle.js makeStage)
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new LampbackModel(this.jungle, this.home);
    this.pose = { ...STAND }; this.base = { ...STAND }; this.from = { ...STAND };
    this.feet = this.model.feet.map((f, i) => Object.assign(f, { i, t: 1, long: 1, x0: 0, z0: 0, x1: 0, z1: 0, high: 0, lands: null }));
    this.shots = []; this.camera = null; this.below = 0.05;                             // (low enough to fight in the player's own view)
    this.reset();
  }
  reset() {
    Object.assign(this.base, STAND); this.x = this.z = 0; this.yaw = this.face; this.speed = 0; this.turning = 0;
    this.met = this.healed = false; this.gaze = 0; this.voice = 9; this.sick = 0.85; this.line = -1; this.clock = 0; this.count = 0; this.force = null;
    this.spin = this.hop = this.jig = this.jigV = 0; this.owed = this.skip = 0; this.goal = null; this.planted = 0; this.pause = 0; this.dug = 0;
    this.lane = this.cone = this.half = this.aim = null; this.marks = []; this.glimmers = null;
    this.clearPrints(); this.model.clearPlants(); this.play('alone', ALONE.secs, ALONE.keys); this.t = 1.6;
    for (const f of this.feet) { this.wants(f.i, _a); f.x = _a.x; f.z = _a.z; f.t = f.long = 1; f.up = 0; f.lands = null; }
    Object.assign(this.model.pose, this.base, { yaw: this.yaw }); this.model.t = 0; this.model.reset();
  }
  // what's still out there: its buds in flight (their Warnings go with e.tele)
  clearPrints() { for (const s of this.shots) this.owner?.fx.free(s.m); this.shots.length = 0; }
  dispose() { this.clearPrints(); this.model.dispose(); }
  // what fights it (elites.js) once, before it does anything
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys) { Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.16; }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  // a point on the ground, (x, z) from its spot, h up
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  keepIn(x, z, roam = ROAM) { const d = hypot(x, z), k = d > roam ? roam / d : 1; this.x = x * k; this.z = z * k; }
  turnTo(yaw, rate, dt, most = TURN * (this.e?.angry ? 2 : 1)) { const d = wrap(yaw - this.yaw), step = clamp(d * (1 - Math.exp(-rate * dt)), -most * dt, most * dt); this.yaw += step; }
  say(mood) { this.voice = 0; if (this.near) sfx.lampCall(mood); }

  // ---- its four feet: each stays where it was put until it steps, two at a time across from each other (a trot)
  wants(i, to) { const [a, f] = STANCE[i], lead = this.speed * 0.14, y = this.yaw; return to.set(this.x + cos(y) * a + sin(y) * (f + lead), 0, this.z - sin(y) * a + cos(y) * (f + lead)); }
  step(i, x, z, long, high = 0.018, lands = null) { const f = this.feet[i]; Object.assign(f, { x0: f.x, z0: f.z, x1: x, z1: z, t: 0, long, high, lands }); }
  walk(dt, free) {
    for (const f of this.feet) {
      if (f.t >= 1) continue;
      f.t = min(1, f.t + dt / f.long); const k = smooth(0, 1, f.t);
      f.x = mix(f.x0, f.x1, k); f.z = mix(f.z0, f.z1, k); f.up = f.high * sin(PI * f.t ** 0.8);
      if (f.t >= 1) { f.up = 0; const done = f.lands; f.lands = null; if (done) done(); else if (this.near) this.tread(f); }
    }
    if (!free) return;
    // a pair goes when either of it is far from where it wants to be, and the other pair is down
    const down = (i) => this.feet[i].t >= 1, need = (i) => this.wants(i, _a).distanceTo(_b.set(this.feet[i].x, 0, this.feet[i].z));
    for (const [p, q] of this.lastPair ? [[0, 3], [1, 2]] : [[1, 2], [0, 3]]) {   // the pair that waited goes first
      const other = p ? [0, 3] : [1, 2];
      if (!down(p) || !down(q) || !down(other[0]) || !down(other[1])) continue;
      const far = max(need(p), need(q));
      if (far > 0.016 + this.speed * 0.06) {
        const long = clamp(0.2 - this.speed * 0.25, 0.13, 0.2) / (this.e?.angry ? 1.25 : 1);
        for (const i of [p, q]) { this.wants(i, _a); this.step(i, _a.x, _a.z, long, 0.012 + min(0.016, far * 0.35)); } this.lastPair = p;
        break;
      }
    }
  }
  tread(f) { sfx.lampStep(0.3); const W = this.jungle.weave; W.spot(W.press, this.home.x + f.x, this.home.z + f.z, 0.035, 0.7); }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: it knows you're there
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills;
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.jelly = body; this.hit = hit; this.knock = knock; this.quiet = quiet;
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z;
    const dx = this.px - this.x, dz = this.pz - this.z, toward = atan2(dx, dz), yaw0 = this.yaw;
    this.far = hypot(dx, dz); this.near = this.far < 2;
    let free = true;
    this.speed = 0;
    if (e.state === 'windup') { free = this.move === 'lob' || this.feetFree(S[this.move]); if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) this.alone(dt);
    else {
      if (!this.met) { this.met = true; this.play('startle', STARTLE.secs, STARTLE.keys); this.say('fear'); e.cool = max(e.cool, STARTLE.secs - 0.4); free = false; }
      else if (this.move === 'alone') this.play('stand', 9e9, {});
      if (!e.angry && e.hp < e.maxHp * e.def.angry && this.move !== 'startle' && this.move !== 'tip') { e.angry = true; e.cool = max(e.cool, PANIC.secs); this.play('panic', PANIC.secs, PANIC.keys); }
      if (this.move === 'panic') this.panic();
      if (this.move === 'tip') { free = false; this.tipped(dt); }
      if (this.move === 'startle') free = this.t > 0.6;
      if (this.t > this.secs) this.play('stand', 9e9, {});
      if (this.move !== 'tip' && this.move !== 'startle') this.turnTo(toward, 3, dt);
      // between attacks it shuffles to keep a little way off you, never far from its spot
      if (this.move === 'stand' && (this.far > 0.42 || this.far < 0.16)) {
        const go = this.far > 0.42 ? 1 : -0.6, x = this.x, z = this.z; this.speed = STROLL * abs(go);
        this.keepIn(x + sin(toward) * this.speed * dt * sign(go), z + cos(toward) * this.speed * dt * sign(go)); if (hypot(this.x - x, this.z - z) < 1e-5) this.speed = 0;
      }
    }
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - Math.exp(-10 * dt));
    this.sick += ((e.angry ? 0.9 : this.met ? 0.7 : 0.8) - this.sick) * (1 - Math.exp(-3 * dt));
    this.fly(dt);
    this.walk(dt, free); this.draw(dt, toward);
  }
  // which attack, by where you are (elites.js asks, then calls begin): every third a roll; behind it the tail; close in a slam; else a lob
  pick() {
    if (this.force) { const f = this.force; this.force = null; this.count++; return f; }
    const S = this.e.def.skills, n = this.count++, a = wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw);
    if (n % 3 === 2) return 'roll';
    if (abs(a) > 1.9 && this.far < S.tail.radius + 0.08) return 'tail';
    return this.far < S.slam.radius + 0.04 ? 'slam' : 'lob';
  }
  begin(name) { this.stage = 0; this.round = 0; this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e;
    e.clearTele(); e.state = 'idle'; e.locked = false;
    if (this.move !== 'roll') { e.cool = S[this.move].rest; this.play('stand', 9e9, {}); return; }
    e.cool = e.angry ? S.roll.angryTip : S.roll.tip;                   // the opening: on its side, kicking
    this.play('tip', e.cool, tipKeys(e.cool)); this.spin = wrap(this.spin);
    sfx.lampTip(); juice.feel('impact'); this.quake(this.x, this.z, 1.2); this.dust(this.x, this.z, 10, 0.005, 0.5);
  }
  cancel() { this.clearPrints(); this.lane = this.cone = this.half = this.aim = null; this.marks = []; for (const f of this.feet) f.lands = null; this.hop = 0; this.play('stand', 9e9, {}); }   // you left its ground (its Warnings are gone with e.tele)

  alone(dt) {
    const d = hypot(this.x, this.z);
    if (d > 0.01) { if (this.move !== 'stand') this.play('stand', 9e9, {}); this.speed = STROLL; const k = max(0, d - STROLL * dt) / d; this.turnTo(atan2(-this.x, -this.z), 4, dt); this.x *= k; this.z *= k; return; }
    this.x = this.z = 0; this.turnTo(this.face, 2, dt);
    if (this.move !== 'alone') this.play('alone', ALONE.secs, ALONE.keys);
    if (this.t >= this.secs) this.t -= this.secs;
  }
  // its bud opens, and the Glimmers in it go to the jelly
  panic() {
    const M = this.model;
    if (this.now(PANIC.open[0])) { M.open = 5; sfx.lampOpen(); this.glimmers = M.motes.map((m, i) => ({ m, t0: PANIC.glimmers[0] + i * 0.09, a: i * 2.4 })); }
    M.openK = smooth(PANIC.open[0], PANIC.open[1], this.t);
    if (this.now(PANIC.cry)) { this.say('panic'); sfx.lampRattle(); this.quake(this.x, this.z, 1.2); juice.feel('impact'); }
    for (let i = 0; i < 6; i++) { const at = PANIC.cry + 0.1 + i * 0.16; if (this.now(at)) { const f = this.feet[i % 2]; this.wants(i % 2, _a); this.step(i % 2, _a.x + (Math.random() - 0.5) * 0.02, _a.z, 0.12, 0.02); f.lands = () => { if (this.near) sfx.lampStep(0.6); }; } }
  }
  // Glimmers flying to the jelly, and buds in flight
  fly(dt) {
    const G = this.glimmers, M = this.model;
    if (G) {
      M.backAt && _c.copy(M.backAt);
      let left = 0;
      for (const g of G) {
        const u = (this.t - g.t0) / 1.1; if (this.move !== 'panic' || u < 0) { g.m.on = this.move === 'panic' && u < 0 ? false : g.m.on && u < 1.3; left += u < 1.3 ? 1 : 0; continue; }
        const k = smooth(0, 1, min(1, u)), orb = min(1, u) * 0.04 * (1 - k * 0.6), a = g.a + this.t * 3;
        g.m.on = u < 1.15; left++;
        g.m.x = mix(_c.x, this.P.x, k) + cos(a) * orb; g.m.z = mix(_c.z, this.P.z, k) + sin(a) * orb; g.m.y = mix(_c.y, this.P.y + this.jelly.height * 0.6, k) + 0.06 * sin(PI * min(1, u)) + 0.015 * sin(a * 1.3);
      }
      if (!left || this.move !== 'panic' && this.t > 1.5) { for (const g of G) g.m.on = false; this.glimmers = null; }
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t += dt;
      if (s.t < 0) { s.m.position.copy(this.model.tip); s.m.scale.setScalar(0.004 + 0.008 * smooth(-0.35, 0, s.t)); this.owner.fx.orbTick(s.m, dt, 0.7); continue; }   // in its tail, still being picked
      if (!s.away) { s.away = true; s.from.copy(this.model.tip); }
      const u = min(1, s.t / s.flight), d = s.from.distanceTo(s.to);
      s.m.position.lerpVectors(s.from, s.to, u); s.m.position.y += (0.14 + d * 0.3) * 4 * u * (1 - u);
      s.m.scale.setScalar(0.012); this.owner.fx.orbTick(s.m, dt);
      if (u >= 1) { this.burst(s); this.owner.fx.free(s.m); this.shots.splice(i, 1); }
    }
  }

  // ---- the attacks' pieces
  get color() { return this.hue ||= hostile('lampback'); }
  tele(shape, half = 0.45) { const k = shape + half; return (this.teles ||= {})[k] ||= new TeleMaterial(this.color, shape, half); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) {
    const O = this.owner, at = this.spot(x, z, _a, 0.003), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume);
    v.rotation.y = yaw; this.e.tele.push(v);
    return [f, v];
  }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { if (w) this.owner.dropTele(this.e, w); }
  place(w, x, z, yaw) { const at = this.spot(x, z, _a, 0.003); for (const m of w) { m.position.copy(at); m.rotation.y = yaw; } }
  quake(x, z, k) { const W = this.jungle.weave; W.pulse(this.home.x + x, this.home.z + z, k); W.spot(W.press, this.home.x + x, this.home.z + z, 0.1 + 0.05 * k, 1); }
  foul(x, z, r) { const W = this.jungle.weave; W.spot(W.fear, this.home.x + x, this.home.z + z, r, 0.8); }
  dust(x, z, n, size = 0.004, speed = 0.4) { const p = this.spot(x, z, _b, 0.01); this.owner.fx.burst(p, LOOK.list('lampback-litter', ['#2c4a3a', '#4a3a2c', '#5a6b3a']), n, size, speed, p.y - 0.01); this.owner.fx.puff(p, LOOK.color('lampback-dust', '#55604e'), 0.02 + n * 0.0015, 0.4, 0.16); }
  // a streak of its colour along where something fast just went (the tail's crack, the slam's shock)
  streak(p, vx, vz, size = 0.012) { this.owner.fx.glow.emit(p, _hot.copy(this.color), size, size * 0.3, 0.22, 0.9, _s.set(vx, 0.15, vz), 0.5); }
  struck(dmg, from, push) {
    const O = this.owner, P = this.P, c = _b.copy(P).setY(P.y + this.jelly.height * 0.5);
    this.hit(dmg, 'lampback', from); this.knock(from, push);
    O.fx.impact(c, this.color, 0.032, 14); O.fx.burst(c, LOOK.list('lampback-bits', ['#3a5a3e', '#ff7a3a']), 6, 0.0035, 0.3, P.y);
    sfx.lampHurt(); this.jigV += 3;
  }
  bounce(k) { this.jigV += k; }

  // Slam: it backs up and crouches, rears up high on its back legs, hangs, and crashes its whole front down
  slamStart(S) {
    const w = this.e.angry ? S.angryWindup : S.windup, h = w + S.crash, end = h + S.settle;
    this.when = { w, h }; this.aim = null;
    this.play('slam', end, { look: [[0, 1], [w, 0.6], [h, 0.2], [end, 1]],
      ahead: [[0, 0], [w * 0.35, -0.028], [w, -0.022], [h, 0.05, 'in'], [h + 0.3, 0.03], [end, 0]],
      y: [[0, LOW], [w * 0.35, 0.046], [w * 0.8, 0.116, 'out'], [w, 0.118], [h, 0.044, 'in'], [h + 0.09, 0.078, 'out'], [h + 0.2, 0.056], [end, LOW]],
      pitch: [[0, 0], [w * 0.35, -0.16], [w * 0.8, 1.0, 'back'], [w, 0.94], [h, -0.3, 'in'], [h + 0.12, 0.1], [h + 0.25, -0.05], [end, 0]],
      squash: [[0, 0], [w * 0.35, 0.38], [w * 0.7, -0.32, 'out'], [w, -0.28], [h, 0.55, 'in'], [h + 0.1, -0.15], [h + 0.22, 0.1], [h + 0.35, 0]],
      rear: [[w * 0.3, 0], [w * 0.75, 1, 'out'], [w, 1], [h, 0, 'in']], kick: [[w * 0.55, 0], [w * 0.7, 0.35], [w - 0.05, 0.35], [w, 0]],
      raise: [[0, 0.5], [w * 0.35, 1.2], [w, 1.7, 'back'], [h, 0.15, 'in'], [h + 0.1, 1.8, 'back'], [end, 0.7]], rattle: [[w * 0.5, 0], [w * 0.7, 0.9], [w, 1], [h, 0], [h + 0.05, 1.1], [h + 0.6, 0]],
      hp: [[0, -0.2], [w * 0.35, -0.45], [w * 0.8, 0.75], [h, -0.6, 'in'], [h + 0.3, -0.2], [end, -0.12]], jaw: [[w * 0.5, 0], [w * 0.85, 1], [h, 0.3], [h + 0.2, 0]],
      eye: [[0, 1.1], [w * 0.8, 1.6], [h, 0.3], [h + 0.15, 1.25]], tl: [[0, 0], [w * 0.5, -0.35], [w, -0.4], [h, 0.8, 'out'], [h + 0.45, 0]], tlag: [[h - 0.05, 1], [h, 0.5], [h + 0.4, 1]], fe: [[0, 0.5], [w, 1.1], [h, 0.1], [h + 0.4, 0.6]] });
    sfx.lampRattle(); sfx.lampRear();
  }
  slam(S) {
    const { w, h } = this.when, t = this.t, R = S.radius, dir = _dir.set(sin(this.yaw), 0, cos(this.yaw));
    if (t < w * S.lock) this.turnTo(atan2(this.px - this.x, this.pz - this.z), 14, this.dt, TURN * (this.e.angry ? 3 : 2));
    else if (!this.aim) this.aim = { yaw: this.yaw };
    const ax = this.x + dir.x * 0.03, az = this.z + dir.z * 0.03;
    if (t < h) {
      this.cone ||= this.warn('cone', ax, az, this.slamGeo(S.half), this.tele('wedge', S.half), _s.set(R, 1, R), _c.set(R * Math.tan(S.half), R * Math.tan(S.half), R), this.yaw);
      this.place(this.cone, ax, az, this.yaw); this.fill(this.cone, t / h);
    }
    // the front feet come down with it, a short fast step to just ahead of where they stood
    if (this.now(h - 0.1)) for (const i of [0, 1]) { this.wants(i, _a); this.step(i, _a.x + dir.x * 0.06, _a.z + dir.z * 0.06, 0.1, 0.004); }
    if (this.now(h)) {
      this.drop(this.cone); this.cone = null;
      const apex = this.spot(ax, az), O = this.owner;
      sfx.lampSlam(); juice.feel('impact-big'); this.bounce(4);
      if (coneHits(apex, dir, R, S.half, this.P, this.jelly)) this.struck(S.dmg, apex, S.knock);
      const tip = this.spot(this.x + dir.x * 0.1, this.z + dir.z * 0.1); O.fx.impact(tip.setY(tip.y + 0.01), this.color, 0.04, 16); O.fx.splat(tip, LOOK.color('lampback-scar', '#221a14'), 0.03, 'dust');
      // the shock runs out across the wedge: dust, a lit streak and sour ground all the way to its edge
      for (let i = 0; i < 7; i++) {
        const a = this.yaw + (i / 6 - 0.5) * 2 * S.half, r = R * (0.55 + 0.4 * (i % 2)), x = this.x + sin(a) * r, z = this.z + cos(a) * r;
        this.dust(x, z, 3, 0.004, 0.5); this.streak(this.spot(x, z, _c, 0.02), sin(a) * 0.8, cos(a) * 0.8, 0.016);
      }
      this.quake(this.x + dir.x * R * 0.5, this.z + dir.z * R * 0.5, 1.8); this.foul(this.x + dir.x * R * 0.5, this.z + dir.z * R * 0.5, R * 0.6);
    }
    if (t < this.secs) return false;
    if (this.e.angry && !this.round) { this.round = 1; this.slamStart({ ...S, angryWindup: S.angryWindup * 0.8 }); return false; }
    return true;
  }
  // while it still turns to aim (before the lock), its feet keep stepping under it
  feetFree(S) { const m = this.move; return (m === 'slam' && this.t < this.when.w * S.lock) || (m === 'roll' && this.t < S.windup * Math.min(S.lock, 0.55)); }
  slamGeo(half) { return (this.geos ||= {})[half] ||= new THREE.CircleGeometry(1, 24, -half, 2 * half).rotateX(-PI / 2).rotateY(-PI / 2); }

  // Lob: hunched, its tail curls up over its back, picks a bud, and flicks it at you; one dome where each comes down
  lobStart(S) {
    const n = this.throws = this.e.angry ? S.angryThrows : S.throws, K = { look: [[0, 1]], hunch: [[0, 0.4]], squash: [[0, 0]], tl: [[0, 0]], tc: [[0, 0]], tlag: [[0, 1]], pitch: [[0, 0]], y: [[0, LOW]], raise: [[0, 0.6]], hp: [[0, -0.1]], jaw: [[0, 0]], eye: [[0, 1.15]], fe: [[0, 0.8]] };
    for (let i = 0; i < n; i++) {
      const h = S.windup + i * S.every;
      K.hunch.push([h - 0.45, 1.0], [h, 0.1, 'out'], [h + 0.3, 0.6]); K.squash.push([h - 0.4, 0.32], [h - 0.05, 0.36], [h + 0.02, -0.28, 'out'], [h + 0.22, 0.05]);
      K.tl.push([h - 0.45, 1.35, 'back'], [h - 0.08, 1.45], [h + 0.04, -0.18, 'in'], [h + 0.3, 0.2]); K.tc.push([h - 0.45, 1.1], [h - 0.08, 1.22], [h + 0.04, -0.45, 'in'], [h + 0.35, 0]);
      K.tlag.push([h - 0.1, 1], [h - 0.05, 0.3], [h + 0.2, 0.3], [h + 0.4, 1]); K.pitch.push([h - 0.4, -0.18], [h, 0.32, 'out'], [h + 0.3, 0]); K.y.push([h - 0.4, 0.05], [h + 0.02, 0.072, 'out'], [h + 0.25, LOW]);
      K.raise.push([h - 0.3, 0.3], [h, 1.4, 'back'], [h + 0.4, 0.7]); K.hp.push([h - 0.3, -0.35], [h, 0.45], [h + 0.4, -0.1]); K.jaw.push([h - 0.1, 0], [h + 0.05, 0.7], [h + 0.3, 0]); K.fe.push([h - 0.3, 0.3], [h, 1.1], [h + 0.4, 0.7]);
    }
    const end = S.windup + (n - 1) * S.every + S.flight + S.settle;
    this.play('lob', end, K); this.marks = [];
  }
  lob(S) {
    const M = this.marks;
    if (M.length < this.throws && this.t >= S.windup + M.length * S.every - S.windup) {   // the next one's dome comes up as its bud is picked
      const at = S.windup + M.length * S.every;
      M.push({ at, born: this.t, w: null, x: 0, z: 0, lock: at - S.windup * (1 - S.lock) });
    }
    for (const m of M) {
      if (m.done) continue;
      if (this.t < m.lock || !m.w) {                                    // it aims at where you are, as far as it can throw
        const dx = this.px - this.x, dz = this.pz - this.z, d = max(1e-4, hypot(dx, dz)), k = min(d, S.reach) / d; m.x = this.x + dx * k; m.z = this.z + dz * k;
        m.w ||= this.warn('dome', m.x, m.z, this.owner.flat, this.tele('circle'), _s.set(S.radius, S.radius, S.radius), _c.set(S.radius, S.radius, S.radius));
        this.place(m.w, m.x, m.z, 0);
      }
      this.fill(m.w, (this.t - m.born) / (m.at + S.flight - m.born));
      if (this.now(m.at - 0.35)) { sfx.lampRattle(); this.shots.push({ m: this.owner.fx.orb(this.color, 0.004), t: -0.35, flight: S.flight, from: new THREE.Vector3(), to: this.spot(m.x, m.z, new THREE.Vector3(), 0.01), mark: m, S }); }
      if (this.now(m.at)) { sfx.lampLob(); this.bounce(1.5); const s = this.shots.find((q) => q.mark === m); if (s) s.to.copy(this.spot(m.x, m.z, _a, 0.01)); }
    }
    this.turnTo(atan2(this.px - this.x, this.pz - this.z), 4, this.dt);
    return this.t >= this.secs && !this.shots.length;
  }
  // a bud comes down: it bursts, sour
  burst(s) {
    const m = s.mark, S = s.S, at = this.spot(m.x, m.z), O = this.owner;
    m.done = true; this.drop(m.w); m.w = null;
    sfx.lampBud(); juice.feel('impact'); this.quake(m.x, m.z, 1); this.foul(m.x, m.z, S.radius * 1.2); this.dust(m.x, m.z, 6);
    O.fx.impact(_c.copy(at).setY(at.y + 0.012), this.color, 0.028, 12); O.fx.splat(at, LOOK.color('lampback-sour', '#5a2a12'), S.radius * 0.7, 'splash');
    if (blastHits(at, S.radius, this.P, this.jelly)) this.struck(S.dmg, at, S.knock);
  }

  // Tail: its head snaps round to see you behind it; it winds its body the other way, shivers, and throws
  // its hips round so the tail cracks through the half circle behind it, low. Overshoots, recoils, and settles
  tailStart(S) {
    const w = S.windup, h = w + S.whip, end = h + S.settle, behind = wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw - PI), s = this.side = behind < 0 ? -1 : 1;
    this.when = { w, h }; this.heading = this.yaw + PI; this.last = null; this.caught = false; this.half = null;
    this.play('tail', end, { look: [[0, 1]],
      twist: [[0, 0], [w * 0.7, -s * 0.45], [w, -s * 0.5], [h, s * 0.42, 'in'], [h + 0.12, s * 0.52, 'out'], [h + 0.35, s * 0.2], [end, 0]],
      ty: [[0, 0], [w * 0.6, -s * 1.5, 'back'], [w * 0.9, -s * 1.65], [w, -s * 1.6], [h, s * 2.1, 'in'], [h + 0.08, s * 2.3, 'out'], [h + 0.25, s * 1.2], [h + 0.42, s * 1.55], [end, 0]],
      tlag: [[0, 1], [w * 0.5, 0.7], [w - 0.05, 0.22], [h + 0.15, 0.22], [end, 1]], tl: [[0, 0], [w * 0.6, 0.35], [w, 0.42], [h - 0.04, -0.14, 'in'], [h + 0.15, -0.05], [h + 0.35, 0.25], [end, 0]], tc: [[0, 0], [w * 0.6, 0.6], [w, 0.65], [h, -0.25, 'in'], [h + 0.3, 0]],
      htilt: [[w * 0.3, 0], [w * 0.6, -0.3 * s], [w, -0.3 * s], [h, 0.2 * s], [h + 0.4, 0]], squash: [[0, 0], [w * 0.6, 0.32], [w, 0.36], [h, -0.18, 'in'], [h + 0.15, 0.22], [h + 0.35, 0]],
      y: [[0, LOW], [w * 0.6, 0.05], [w, 0.048], [h, 0.068, 'in'], [h + 0.15, 0.055], [end, LOW]], roll: [[0, 0], [w, -s * 0.2], [h, s * 0.28, 'in'], [h + 0.2, s * 0.1], [end, 0]],
      raise: [[0, 0.5], [w * 0.6, 1.3, 'back'], [w, 1.4], [h, 0.6], [h + 0.1, 1.6, 'back'], [end, 0.7]], rattle: [[w * 0.7, 0], [w * 0.8, 1], [w, 1.15], [h, 0.2], [h + 0.1, 1], [h + 0.5, 0]],
      eye: [[0, 1.1], [w * 0.25, 1.6, 'out'], [w, 1.45], [h, 0.6], [h + 0.2, 1.25]], jaw: [[w * 0.5, 0], [w, 0.5], [h, 1], [h + 0.3, 0]], fe: [[0, 0.5], [w * 0.4, 1.1], [h + 0.3, 0.7]] });
    sfx.lampWind(w);
  }
  tail(S) {
    const { w, h } = this.when, t = this.t, R = S.radius, M = this.model;
    if (t < h) {
      this.half ||= this.warn('half', this.x, this.z, this.owner.halfGeo, this.tele('wedge', PI / 2), _s.set(R, 1, R), _c.set(R, S.height, R), this.heading);
      this.place(this.half, this.x, this.z, this.heading); this.fill(this.half, t / h);
    }
    if (this.now(w - 0.11)) sfx.lampWhip();
    // the sweep: from where the tail's tip was last frame to where it is now, low round its middle
    const c = this.spot(this.x, this.z, _a), now = atan2(M.tip.x - c.x, M.tip.z - c.z);
    if (t > w && t < h + 0.22) {
      if (this.last !== null && !this.caught && arcHits(c, 0.04, R, this.side > 0 ? this.last : now, this.side > 0 ? now : this.last, S.height, this.P, this.jelly)) {
        this.caught = true; this.struck(S.dmg, c, S.knock); juice.feel('impact-big'); this.bounce(2);
      }
      const go = wrap(now - (this.last ?? now)) / this.dt, v = abs(go) * 0.12;
      if (v > 0.3) for (let k = 0; k < 3; k++) { const a = now - go * this.dt * k / 3, p = _b.set(c.x + sin(a) * R * 0.85, M.tip.y + 0.006, c.z + cos(a) * R * 0.85); this.streak(p, cos(a) * go * 0.02, -sin(a) * go * 0.02, 0.014); }
      if (M.tip.y - this.jungle.land.at(M.tip.x, M.tip.z) < 0.02 && Math.random() < 0.6) this.dust(M.tip.x - this.home.x, M.tip.z - this.home.z, 2, 0.003, 0.5);
    }
    this.last = now;
    if (this.now(h)) { this.drop(this.half); this.half = null; juice.feel('impact'); this.owner.fx.impact(_b.copy(M.tip).setY(M.tip.y + 0.01), this.color, 0.03, 12); this.quake(M.tip.x - this.home.x, M.tip.z - this.home.z, 1.1); this.dust(M.tip.x - this.home.x, M.tip.z - this.home.z, 8, 0.004, 0.6); }
    return t >= this.secs;
  }

  // Roll: it tucks into a ball, rocks back and forth, and goes down the lane. It can't stop: it hits the end,
  // bounces, and ends up on its side (angry: it rebounds back along the lane first)
  rollStart(S) {
    const w = S.windup;
    this.lane = null; this.aim = null; this.leg = 0; this.caught = false;
    this.play('roll', 9e9, { look: [[0, 1], [w * 0.4, 0]], curl: [[0, 0], [w * 0.25, 0], [w * 0.55, 1.1, 'back'], [w * 0.7, 1]], y: [[0, LOW], [w * 0.2, 0.05], [w * 0.55, BALL, 'out']],
      kick: [[0, 0], [w * 0.06, 1], [w * 0.3, 1], [w * 0.4, 0]], squash: [[w * 0.5, 0], [w * 0.6, 0.25], [w * 0.75, -0.1], [w, 0.2], [w + 0.1, 0]], ahead: [[w * 0.55, 0], [w * 0.9, -0.03], [w, -0.035]],
      raise: [[0, 0.6], [w * 0.4, 0.05]], eye: [[0, 1.2], [w * 0.5, 0.15]], rattle: [[w * 0.15, 0.9], [w * 0.5, 0]], hp: [[0, -0.1], [w * 0.4, -0.4]] });
    sfx.lampRattle();
  }
  roll(S) {
    const t = this.t, w = S.windup;
    if (!this.aim && t >= w * S.lock) {                                 // where it goes, and how far before it hits its own edge
      const a = this.yaw, dx = sin(a), dz = cos(a); let len = S.length;
      const along = this.x * dx + this.z * dz, c2 = this.x * this.x + this.z * this.z - ROLLROAM * ROLLROAM; len = min(len, max(0.25, -along + Math.sqrt(max(0, along * along - c2))));
      this.aim = { dx, dz, len, x: this.x, z: this.z, yaw: a };
    } else if (!this.aim) this.turnTo(atan2(this.px - this.x, this.pz - this.z), 10, this.dt, TURN * (this.e.angry ? 3 : 2));
    const A = this.aim;
    if (A && !this.lane) this.lane = this.warn('lane', A.x, A.z, this.owner.stripGeo, this.tele('strip'), _s.set(S.width, 1, A.len), _c.set(S.width, S.height, A.len), A.yaw);
    // rocking: the ball rolls back, then forward, back further, and goes
    if (t < w) { this.fill(this.lane || [], t / w); const k = smooth(w * 0.55, w, t); this.spin = -0.35 * sin((t - w * 0.55) * 22) * k * (1 - k * 0.2) * (t > w * 0.55 ? 1 : 0); if (this.now(w * 0.6)) this.dust(this.x - sin(this.yaw) * 0.06, this.z - cos(this.yaw) * 0.06, 6); return false; }
    if (this.now(w)) { this.drop(this.lane); this.lane = null; this.dist = 0; sfx.lampRoll(A.len / S.speed); this.bounce(1); }
    // rolling: faster for its first moment, a hop every so often, dust and pressed ground behind it
    const dt = this.dt, v = S.speed * smooth(w, w + 0.18, t) * (this.leg ? 0.85 : 1), go = this.leg ? -1 : 1;
    if (this.leg === 1 && t < this.back) { this.spin += (this.spin > 0 ? -1 : 1) * 0; if (!this.lane) this.lane = this.warn('lane', A.x + A.dx * A.len, A.z + A.dz * A.len, this.owner.stripGeo, this.tele('strip'), _s.set(S.width, 1, A.len), _c.set(S.width, S.height, A.len), A.yaw + PI); this.fill(this.lane, 1 - (this.back - t) / S.back); this.hop = 0.02 * abs(sin((this.back - t) * 18)) * (this.back - t) / S.back; return false; }
    if (this.leg === 1 && this.lane) { this.drop(this.lane); this.lane = null; sfx.lampRoll(A.len / S.speed / 0.85); this.caught = false; }
    this.dist = min(A.len, this.dist + v * dt); const d = this.leg ? A.len - this.dist : this.dist;
    this.x = A.x + A.dx * d; this.z = A.z + A.dz * d; this.spin += go * v * dt / 0.05; this.hop = 0.016 * abs(sin(this.dist / 0.2 * PI));
    if (t > w * Math.min(S.lock, 0.55)) { const k = min(1, 20 * dt); for (const f of this.feet) { f.x += (this.x - f.x) * k; f.z += (this.z - f.z) * k; f.t = 1; f.up = 0; } }   // drawn in under it once it curls
    if (Math.random() < 30 * dt) { const b = this.spot(this.x - A.dx * go * 0.05, this.z - A.dz * go * 0.05, _b, 0.01); this.owner.fx.burst(b, LOOK.list('lampback-litter', ['#2c4a3a', '#4a3a2c', '#5a6b3a']), 1, 0.003, 0.3, b.y - 0.01); }
    if (this.near) { const W = this.jungle.weave; W.spot(W.press, this.home.x + this.x, this.home.z + this.z, 0.06, 4 * dt); }
    if (!this.caught && blastHits(this.spot(this.x, this.z, _c, BALL), 0.075, this.P, this.jelly)) { this.caught = true; this.struck(S.dmg, _c, S.knock); juice.feel('impact-big'); }
    if (this.dist < A.len) return false;
    // the end of the lane: it bangs into it and bounces
    sfx.lampBump(); this.bounce(3); this.quake(this.x, this.z, 1.3); this.dust(this.x + A.dx * go * 0.06, this.z + A.dz * go * 0.06, 9, 0.005, 0.55);
    if (this.e.angry && !this.leg) { this.leg = 1; this.dist = 0; this.back = t + S.back; return false; }
    return true;
  }
  // on its side: it can't get up; its legs paddle the air
  tipped(dt) {
    this.spin *= Math.exp(-14 * dt); this.hop = 0;
    if (this.t > 0.4 && this.t < this.secs - 0.5 && (this.kickT = (this.kickT || 0) - dt) <= 0) { this.kickT = 0.42; if (this.near) sfx.lampKick(); this.dust(this.x, this.z, 1, 0.003, 0.25); }
    if (this.now(this.secs - 0.22)) { sfx.lampRattle(); this.quake(this.x, this.z, 0.8); this.dust(this.x, this.z, 6); this.bounce(2); }
  }

  // ---- beaten: it isn't broken, it's well
  beaten() {
    this.clearPrints(); this.healed = true; this.lane = this.cone = this.half = null; this.spin = wrap(this.spin); this.pause = 0; this.goal = null;
    this.play('heal', HEAL.secs, HEAL.keys);
  }
  // for the rest of the run (elites.js decor): it gardens its high ground, planting boughs
  after(dt, P, quiet) {
    this.dt = dt; this.t += dt; this.clock += dt; this.speed = 0; this.quiet = quiet; this.P = P; this.jelly ||= { height: 0.1 };
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z; this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2;
    const you = atan2(this.px - this.x, this.pz - this.z), M = this.model;
    let free = true;
    this.spin *= Math.exp(-14 * dt); this.hop = 0;
    if (this.move === 'heal') {
      free = this.t > HEAL.up + 0.4;
      this.line = this.t < HEAL.rise[0] ? -1 : mix(-0.02, 1.2, clamp((this.t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]), 0, 1));
      if (this.now(HEAL.rise[1])) { this.sick = 0; this.line = -1; this.quake(this.x, this.z, 1.6); sfx.lampOpen(); }
      if (this.now(HEAL.up)) { this.bounce(2); this.dust(this.x, this.z, 6); sfx.lampRattle(); }
      if (this.now(HEAL.call)) this.say('well');
      if (this.t > HEAL.up) this.turnTo(you, 3, dt);
      if (this.t >= HEAL.secs) this.play('stand', 9e9, {});
    } else if (this.move === 'dig') {
      free = false;
      for (const s of DIG.scratch) if (this.now(s)) { const i = this.dug++ % 2; this.wants(i, _a); this.step(i, _a.x + sin(this.yaw) * 0.02, _a.z + cos(this.yaw) * 0.02, 0.13, 0.016, () => { if (this.near) sfx.lampStep(0.4); this.dust(this.x + sin(this.yaw) * 0.09, this.z + cos(this.yaw) * 0.09, 2, 0.003, 0.3); }); }
      if (this.now(DIG.plant)) {
        const p = M.plants[this.planted++ % M.plants.length], x = this.x + sin(this.yaw) * 0.1, z = this.z + cos(this.yaw) * 0.1;
        Object.assign(p, { on: true, x: this.home.x + x, z: this.home.z + z, yaw: this.yaw + 1.3 * this.planted, k: 0.05 });
        if (this.near) sfx.lampPlant(); this.jungle.feed?.(this.home.x + x, this.home.z + z);
      }
      if (this.t >= DIG.secs) { this.play('stand', 9e9, {}); this.goal = null; this.pause = 2 + Math.random() * 2; }
    } else {
      // it walks its ground from spot to spot, digs, plants, and looks at you a while if you're near
      if (!this.goal && (this.pause -= dt) <= 0) { const a = this.clock * 2.3 + this.planted * 2.1, r = 0.22 + 0.16 * ((this.planted * 0.618) % 1); this.goal = { x: sin(a) * r, z: cos(a) * r }; }
      const G = this.goal;
      if (G) {
        const dx = G.x - this.x, dz = G.z - this.z, d = hypot(dx, dz), a = atan2(dx, dz);
        this.turnTo(a, 4, dt);
        if (d > 0.02) { if (abs(wrap(a - this.yaw)) < 0.6) { this.speed = STROLL * 0.8; this.x += dx / d * this.speed * dt; this.z += dz / d * this.speed * dt; } }
        else { this.dug = 0; this.play('dig', DIG.secs, DIG.keys); }
      } else if (this.far < 0.8) this.turnTo(you, 2.5, dt);
    }
    for (const p of M.plants) if (p.on && p.k < 1) p.k = min(1, p.k + dt / 1.6);
    this.walk(dt, free); this.draw(dt, you);
  }

  // ---- what it's doing now, onto the model
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0 : 1, F = this.feet;
    for (let i = 0; i < CH.length; i++) { const q = CH[i], v = K[q] ? read(K[q], t) : STAND[q]; B[q] = this.from[q] + (v - this.from[q]) * k; }
    for (let i = 0; i < CH.length; i++) O[CH[i]] = B[CH[i]];
    const still = this.move === 'stand' || this.move === 'startle';
    // the body rides on its legs: it lifts as a pair swings through, rolls off the side that's up, and leans into a turn
    const upL = F[0].up + F[2].up, upR = F[1].up + F[3].up, upF = F[0].up + F[1].up, upB = F[2].up + F[3].up;
    O.y += 0.35 * (upL + upR) * 0.5; O.roll += 3 * (upR - upL) * calm; O.pitch += 1.2 * (upB - upF) * calm;
    O.roll -= clamp(this.turning, -3, 3) * 0.035 * calm; O.ty -= clamp(this.turning, -3, 3) * 0.25; O.hunch += this.speed * 1.5;
    // breath and small starts: it never quite settles while you're there
    if (still) { O.hyaw += 0.08 * sin(c * 0.9) * calm; O.fe += 0.25 * sin(c * 1.7); O.ty += 0.25 * sin(c * 1.1); O.tl += 0.05 * sin(c * 0.7); if (this.met && !this.healed) O.rattle += 0.12 * smooth(0.8, 0.98, sin(c * 2.3)) * calm; }
    if (this.move === 'tip' && t < this.secs - 0.5) { O.htilt += 0.35 * sin(c * 3.1) * calm; O.hyaw += 0.3 * sin(c * 2.3) * calm; }   // dizzy
    // a spring in its body: each impact squashes it, and it wobbles back
    this.jigV += (-170 * this.jig - 11 * this.jigV) * min(dt, 0.04); this.jig += this.jigV * min(dt, 0.04); O.squash += clamp(this.jig * 0.06, -0.35, 0.35) * calm;
    const pop = e?.dead ? 0 : e?.hitPop || 0; O.roll += (e?.flinch || 0) * 0.7 * (e?.dead ? 0 : 1); O.pitch += (e?.tilt || 0) * 0.5 * (e?.dead ? 0 : 1); O.raise += pop * 1.2; O.rattle += pop * 0.8; O.squash += pop * 0.25;
    O.pitch += this.spin; O.y += this.hop;
    this.voice += dt; if (this.voice < 0.8) O.jaw = max(O.jaw, smooth(0.02, 0.1, this.voice) * smooth(0.8, 0.4, this.voice));
    // its head keeps you in sight
    const want = clamp(wrap(toward - this.yaw - O.twist), -1.75, 1.75) * O.look; this.gaze += (want - this.gaze) * (1 - Math.exp(-(this.move === 'tail' ? 20 : 7) * dt));
    O.hyaw += this.gaze;
    const y = this.yaw + O.twist; O.yaw = y;
    O.x = this.x + sin(this.yaw) * O.ahead + cos(this.yaw) * O.aside; O.z = this.z + cos(this.yaw) * O.ahead - sin(this.yaw) * O.aside;
    Object.assign(M.pose, O);
    M.jelly.copy(this.P || this.home); M.sick = this.sick; M.line = this.line; M.hope = this.healed ? 1 : this.met ? 0.25 : 0.1; M.fear = this.healed ? 0 : this.met ? 1 : 0.2;
    M.uniforms.uFlash.value = pop * LOOK.num('lampback-flash', 0.16); M.uniforms.uGround.value = this.home.y;
    if (this.healed) O.lean = this.far < 0.7 ? 1 : 0.3;
    // far off and only pottering about, it is worked out anew one frame in four
    this.owed += dt; if (this.far > 2.6 && e?.state !== 'windup' && ++this.skip % 4) return;
    M.update(this.owed); this.owed = 0;
  }
}
