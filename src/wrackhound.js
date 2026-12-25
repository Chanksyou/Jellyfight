// The Wrackhound's fight: the Paleshore's strandwolf, a brown hyena (its body: src/wrackhound-model.js; its numbers:
// content/elites.kdl; the dead round its ground: src/wrackhound-dead.js; once it is well: src/wrackhound-life.js).
//
// On a living shore it clears away what has died and carries it home, so nothing is wasted. The Stillclaw told it to keep
// them instead: it brings the dead to its high ground and stands them up in salt, and most of them are you.
// It hunts with its own reflection. Watch the floor, not the animal:
//   forerun  its reflection breaks loose from under its feet and runs a lane through where you are; `ahead=` s later the body
//            runs the same lane. While it is out, the floor under the body is empty. Every third run its feet go from under it
//            on the wet salt and it is down for slip= s: your moment. One run when you're far off; every third attack it
//            keeps running, aiming anew each time, until it slips
//   bites    close in front: three quick snaps of the jaws, each turned to where you are, the last one reaching further.
//            It turns slower than you do
//   shake    close, but not in front (it never does either of these two twice running): it shakes its coat out like a wet dog and the salt flies.
//            The outer ring of beads lands first, then the inner: start close, step out through the ring that has landed
// Under angry= of its Health it makes its own company: three reflections run three lanes, each from where the last one ended,
// overlapping, and the body runs them all in that order; it bites once more, and shakes a third ring out.
// Beaten, its reflection settles back under it, the salt round the dead thins and they swim away, and it lives on its ground.
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over STAND, blended in from whatever it
// was doing; at a walk its feet stay where they are put (`walk`), in a gallop the model takes them from `gait`.
import * as THREE from 'three';
import { WrackhoundModel, REST, STANCE, STRIDE, smooth } from './wrackhound-model.js';
import { Dead } from './wrackhound-dead.js';
import { TeleMaterial, hostile, laneHits, coneHits } from './vfx.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { Life } from './wrackhound-life.js';
import { read } from './barrowback.js';
import { IS_TOUCH } from './touch.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, PI, max, min } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a));
export const STAND = { ...REST, ahead: 0, look: 1 }, CH = Object.keys(STAND);   // ahead: the trunk off its feet; look: how much its head follows you
export const NOSE = 0.24;                                             // its nose, ahead of its middle (m)
const RUMP = 0.12, APEX = 0.04;                                        // how much of it behind its middle can hurt you as it runs; where its bites open from
const ROAM = 0.34, RUNROAM = 0.95, STROLL = 0.17, TURN = 2.4, STEP = 0.05;   // how far from its spot it walks, and runs; its walk (m/s) and turn (rad/s); STEP: the most the ground may rise or fall under it (m)
const ORDER = [2, 0, 3, 1];                                           // a hyena's walk: left hind, left fore, right hind, right fore, one after another
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3(), _dir = new THREE.Vector3(), _hot = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3();

// ------------------------------------------------------------------ what it does between attacks
// waking: its head comes up out of what it was doing, it looks at you, the mane goes up, and it whoops, low and rising
const WAKE = { secs: 2.3, call: 0.95, keys: {
  look: [[0, 0], [0.35, 1]], neck: [[0, -0.15], [0.4, 0.35, 'out'], [0.85, 0.1], [1.15, 0.5, 'out'], [1.8, 0.45], [2.3, 0]], hp: [[0, -0.2], [0.4, 0.1], [0.9, -0.15], [1.2, 0.5, 'out'], [1.75, 0.45], [2.3, 0]],
  jaw: [[0, 0.05], [0.9, 0.05], [1.15, 0.6, 'out'], [1.75, 0.5], [2.1, 0.12]], ears: [[0, 0.3], [0.35, 0], [0.9, 0], [1.2, 0.8], [2.1, 0.35]], mane: [[0, 0.2], [0.5, 0.35], [1.2, 1, 'out'], [2.3, 0.7]],
  eye: [[0, 0.8], [0.4, 1.2]], y: [[0.8, 0], [1.0, -0.02], [1.3, 0.012], [2.3, 0]], pitch: [[0.8, 0], [1.2, 0.07], [2.2, 0]], tl: [[0.5, 0], [1.2, 0.8], [2.3, 0.3]] } };
// hurt, it makes its own company: it throws its head back and calls, and its reflection comes apart into three that run round it
const PACK = { secs: 2.7, loose: 0.7, call: 0.75, keys: {
  look: [[0, 1], [0.2, 0.2], [2.2, 0.3], [2.6, 1]], y: [[0, 0], [0.5, -0.045], [0.8, 0.015, 'out'], [2.2, 0.01], [2.7, 0]], pitch: [[0.4, -0.04], [0.8, 0.14, 'out'], [2.1, 0.12], [2.6, 0]],
  neck: [[0, 0], [0.5, -0.25], [0.8, 0.7, 'back'], [2.1, 0.65], [2.6, 0.05]], hp: [[0, 0], [0.5, -0.3], [0.8, 0.75, 'back'], [2.1, 0.7], [2.6, 0]], jaw: [[0, 0.1], [0.6, 0.1], [0.8, 0.95, 'out'], [2.0, 0.85], [2.3, 0.15]],
  ears: [[0, 0.5], [0.5, 1]], mane: [[0, 0.6], [0.8, 1]], shake: [[0.5, 0], [0.7, 0.35], [1.9, 0.25], [2.2, 0]], tl: [[0, 0.3], [0.8, 1.1]], eye: [[0, 1.2], [0.6, 0.3], [0.8, 0.5], [2.2, 1.3]] } };
// down: legs slid out from under it, belly on the wet salt; it scrabbles, falls back, scrabbles, and gets up
const slipKeys = (s) => ({ look: [[0, 0], [s * 0.4, 0.4], [s, 1]],
  splay: [[0, 0.3], [0.18, 1, 'out'], [s * 0.42, 1], [s * 0.48, 0.72], [s * 0.54, 1, 'in'], [s - 0.42, 1], [s - 0.08, 0, 'out']], roll: [[0, 0], [0.16, 0.2, 'out'], [0.45, -0.07], [s * 0.45, 0.05], [s * 0.5, -0.12], [s * 0.6, 0.03], [s - 0.3, 0]],
  neck: [[0, 0.2], [0.2, -0.3, 'in'], [0.6, -0.2], [s * 0.47, 0.25], [s * 0.56, -0.2], [s - 0.35, 0.1], [s, 0]], hp: [[0, 0.3], [0.22, -0.2, 'in'], [s * 0.47, 0.25], [s * 0.56, -0.1], [s, 0]], jaw: [[0, 0.5], [0.22, 0.05], [0.4, 0.3], [s * 0.8, 0.35], [s, 0.1]],
  ears: [[0, 1], [s - 0.3, 0.9], [s, 0.4]], mane: [[0, 0.9], [0.3, 0.25], [s, 0.6]], eye: [[0, 1.2], [0.2, 0.2], [0.5, 0.8], [s, 1.1]], squash: [[0.1, 0], [0.2, 0.35, 'out'], [0.4, -0.05], [0.6, 0]], ty: [[0, 0], [0.2, 0.6], [s * 0.5, -0.5], [s, 0]] });
// beaten: it lies down, the mark goes out of it from its tail to its nose, its reflection comes home, it gets up, shakes, and looks at you
const HEAL = { secs: 7.4, rise: [1.3, 3.7], home: 3.9, up: 4.5, shake: 5.3, call: 6.3, keys: {
  look: [[0, 0], [4.8, 0], [6.4, 1]], lie: [[0, 0], [0.9, 1], [4.2, 1], [5.0, 0]], neck: [[0, 0], [1.0, -0.35], [4.2, -0.35], [5.0, 0.2], [6.2, 0.35], [7.4, 0]], hp: [[0, 0], [1.0, -0.25], [4.2, -0.2], [6.2, 0.3], [7.4, 0]],
  jaw: [[0, 0.3], [1.0, 0.05], [6.1, 0.05], [6.4, 0.35], [7.2, 0.05]], ears: [[0, 0.8], [3.9, 0.7], [4.4, 0]], mane: [[0, 0.7], [1.2, 0], [7.4, 0.15]], eye: [[0, 1], [0.9, 0.04], [3.8, 0.04], [4.1, 1]], shake: [[5.2, 0], [5.45, 0.8], [6.1, 0.5], [6.3, 0]], tl: [[4.5, 0], [5, 0.4], [7.4, 0.1]] } };

export class Wrackhound {
  // spec.jungle: the world it lives in (shore.js)
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new WrackhoundModel(this.jungle, this.home); this.dead = new Dead(this.jungle, this.home); this.jungle.root.add(this.dead.holder);
    this.pose = { ...STAND }; this.base = { ...STAND }; this.from = { ...STAND };
    this.feet = this.model.feet.map((f, i) => Object.assign(f, { i, t: 1, long: 1, x0: 0, z0: 0, x1: 0, z1: 0, high: 0 }));
    const ph = IS_TOUCH ? '-phone' : ''; this.camera = { distance: LOOK.num('wrackhound-camera-distance' + ph, 0.85), pitch: LOOK.num('wrackhound-camera-tilt' + ph, 0.72), ahead: LOOK.num('wrackhound-camera-ahead' + ph, 0.15) };   // its fight view (elites.js `view`): back and lower, so it, you and a whole lane are in it
    this.below = 0.12;                                                // (hit low in the chest, in a new jelly's Range)
    // the beads it shakes off, in flight: one draw
    this.beads = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: LOOK.color('wrackhound-bead', '#dfe9f4') }), 96); this.beads.frustumCulled = false; this.beads.visible = false;
    this.beads.userData.noCollide = this.beads.userData.noCameraFade = true; this.jungle.root.add(this.beads); this.flying = [];
    this.life = new Life(this);
    this.reset();
  }
  reset() {
    Object.assign(this.base, STAND); this.x = this.z = 0; this.yaw = this.face; this.speed = 0; this.turning = 0; this.went = 0;
    this.met = this.healed = false; this.gaze = 0; this.voice = 9; this.sick = 0.85; this.line = -1; this.clock = 0; this.count = this.ran = 0; this.force = null; this.last = null;
    this.jig = this.jigV = 0; this.owed = this.skip = 0; this.rage = 0; this.next = 0; this.run = this.gait = this.tense = 0; this.own = 1; this.slide = 0; this.dawdle = 0;
    this.lanes = []; this.cone = this.rings = null; this.flying.length = 0; this.beads.visible = false; this.errand = null; this.turns = 0;
    this.dead.reset(); this.life.reset(); this.play('alone', 9e9, {}); this.plant();
    Object.assign(this.model.pose, this.base, { yaw: this.yaw }); this.model.rage = 0; this.model.t = 0; this.model.reset();
  }
  clearPrints() { this.flying.length = 0; this.beads.visible = false; for (const g of this.model.ghosts) g.on = false; }
  dispose() { this.clearPrints(); this.dead.dispose(); this.beads.removeFromParent(); this.beads.geometry.dispose(); this.beads.material.dispose(); this.model.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys) { Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.16; }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  // is there ground under all of it at (x, z)? Its high ground ends in steps, and it never goes over one
  firm(x, z, r = 0.16) { const L = this.jungle.land, X = this.home.x + x, Z = this.home.z + z, y = L.at(X, Z); if (abs(y - this.home.y) > 0.09) return false; for (let i = 0; i < 8; i++) if (abs(L.at(X + sin(i * PI / 4) * r, Z + cos(i * PI / 4) * r) - y) > STEP) return false; return true; }
  // how far it can run that way from (x, z), `most` at the furthest, with ground under its body and its nose
  runway(x, z, dx, dz, most) { let d = 0; for (; d < most; d += 0.02) { const X = x + dx * (d + 0.02), Z = z + dz * (d + 0.02); if (hypot(X, Z) > max(RUNROAM, hypot(x, z)) || !this.firm(X, Z) || !this.firm(X + dx * NOSE, Z + dz * NOSE, 0.05)) break; } return min(d, most); }
  // it walks to (x, z), no further out than `roam`, or than where a run left it: it is never set back in one go
  keepIn(x, z, roam = ROAM) { const d = hypot(x, z), most = max(roam, hypot(this.x, this.z)), k = d > most ? most / d : 1; if (!this.firm(x * k, z * k) && this.firm(this.x, this.z)) return false; this.x = x * k; this.z = z * k; return true; }
  turnTo(yaw, rate, dt, most = TURN * (this.e?.angry ? 1.3 : 1)) { this.yaw += clamp(wrap(yaw - this.yaw) * (1 - Math.exp(-rate * dt)), -most * dt, most * dt); }
  say(mood) { this.voice = 0; if (this.near) sfx.wrackCall(mood); }
  front(k = NOSE, to = _s) { return to.set(this.x + sin(this.yaw) * k, 0, this.z + cos(this.yaw) * k); }
  // walk on, the way it faces, at `v` m/s (it curves round rather than turning on the spot). False: the ground ended
  amble(v, dt, roam) { const x = this.x, z = this.z; if (!this.keepIn(x + sin(this.yaw) * v * dt, z + cos(this.yaw) * v * dt, roam)) return false; this.speed = hypot(this.x - x, this.z - z) / max(dt, 1e-5) * Math.sign(v); return true; }

  // ---- its feet, at a walk: each stays where it was put until it steps, one after another, two never in the air on one side for long
  wants(i, to) { const [a, f] = STANCE[i], lead = this.speed * 0.26, y = this.yaw + clamp(this.turning, -2.5, 2.5) * 0.12; return to.set(this.x + cos(y) * a + sin(y) * (f + lead), 0, this.z - sin(y) * a + cos(y) * (f + lead)); }
  plant() { for (const f of this.feet) { this.wants(f.i, _a); f.x = _a.x; f.z = _a.z; f.t = f.long = 1; f.up = 0; } }
  walk(dt, free) {
    for (const f of this.feet) {
      if (f.t >= 1) continue;
      f.t = min(1, f.t + dt / f.long); const k = smooth(0, 1, f.t);
      f.x = mix(f.x0, f.x1, k); f.z = mix(f.z0, f.z1, k); f.up = f.high * sin(PI * f.t ** 0.8);
      if (f.t >= 1) { f.up = 0; this.tread(f); }
    }
    if (!free) return;
    const up = this.feet.filter((f) => f.t < 1); if (up.length > 1 || (up.length && up[0].t < 0.55)) return;
    const far = (i) => this.wants(i, _a).distanceTo(_b.set(this.feet[i].x, 0, this.feet[i].z));
    for (let q = 0; q < 4; q++) {                                     // (whose turn it is, unless it has no need to)
      const i = ORDER[(this.next + q) % 4], f = this.feet[i], need = far(i); if (f.t < 1 || need < 0.022) continue;
      const long = this.healed ? 0.36 : 0.27; this.wants(i, _a); Object.assign(f, { x0: f.x, z0: f.z, x1: _a.x, z1: _a.z, t: 0, long: long / (1 + abs(this.turning) * 0.25 + max(0, need - 0.09) * 5), high: 0.02 + min(0.025, need * 0.2) }); this.next = (ORDER.indexOf(i) + 1) % 4; break;
    }
  }
  tread(f) { if (!this.near) return; sfx.wrackStep(this.healed ? 0.35 : 0.55); const J = this.jungle; J.weave.spot(J.weave.press, this.home.x + f.x, this.home.z + f.z, 0.04, 0.8); J.ripples?.push(this.home.x + f.x, this.home.z + f.z, 0.03, 0.5); }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: it knows you're there
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills;
    this.sense(dt, P, quiet); this.jelly = body; this.hit = hit; this.knock = knock;
    const toward = this.toward, yaw0 = this.yaw;
    let free = true;
    this.speed = 0;
    if (e.state === 'windup') { free = this.move !== 'forerun' && !(this.move === 'shake' && this.t > 0.15); if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) this.alone(dt);
    else {
      if (!this.met) { this.met = true; this.setDown(); this.play('wake', WAKE.secs, WAKE.keys); e.cool = max(e.cool, WAKE.secs - 0.25); }
      else if (this.move === 'alone') { this.setDown(); this.play('stand', 9e9, {}); }
      if (!e.angry && e.hp < e.maxHp * e.def.angry && this.move !== 'wake' && (this.move !== 'slip' || this.t > this.secs - 0.1)) { e.angry = true; e.cool = max(e.cool, PACK.secs); this.play('pack', PACK.secs, PACK.keys); }
      if (this.move === 'wake' && this.now(WAKE.call)) { this.say('wake'); this.quake(this.x, this.z, 1); sfx.wrackChime(0.8); }
      if (this.move === 'pack') { free = false; this.company(); }
      if (this.move === 'slip') { free = false; this.slip(dt); }
      if (this.t > this.secs) this.play('stand', 9e9, {});
      if (this.move === 'stand' || this.move === 'wake') this.stalk(dt, toward);
    }
    this.own += (this.lanes.length || this.move === 'pack' ? -this.own : min(1 - this.own, dt * 4)) * 1; this.own = clamp(this.own, 0, 1);
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - Math.exp(-10 * dt));
    this.sick += ((e.angry ? 1 : this.met ? 0.8 : 0.85) - this.sick) * (1 - Math.exp(-3 * dt)); this.rage += ((e.angry ? 1 : 0) - this.rage) * (1 - Math.exp(-1.6 * dt));
    this.fly(dt); this.fade3(dt);
    if (this.run > 0.5) this.plant(); else this.walk(dt, free);
    this.dead.update(dt, this, P); this.draw(dt, toward);
  }
  sense(dt, P, quiet) {
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.quiet = quiet; this.px = P.x - this.home.x; this.pz = P.z - this.home.z;
    this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2.2; this.toward = atan2(this.px - this.x, this.pz - this.z);
  }
  // between attacks it stalks you: head low, going round you rather than at you, never far from its spot
  stalk(dt, toward) {
    const off = wrap(toward - this.yaw); if (this.move === 'wake' && this.t < 0.6) return;
    if ((this.dawdle -= dt) < 0) { this.dawdle = 2.5 + 2 * abs(sin(this.clock * 7.7)); this.turns = sin(this.clock * 3.1) > 0 ? 1 : -1; }
    const out = hypot(this.x, this.z), home = atan2(-this.x, -this.z), way = out > ROAM + 0.02 ? home : toward + this.turns * (this.far < 0.34 ? 1.9 : this.far < 0.6 ? 1.15 : 0.45);
    if (this.move !== 'stand' || (abs(off) > 1.2 && this.far < 0.6)) { this.turnTo(toward, 3, dt); return; }
    this.turnTo(way, 2.2, dt, TURN * 0.8); if (!this.amble(STROLL * (this.e.angry ? 1.35 : 1), dt)) { this.turnTo(home, 4, dt); this.turns = -this.turns; }
  }
  // which attack, by where you are (elites.js asks, then calls begin): every third it runs until it slips; close in front it bites, close anywhere else it
  // shakes, but neither twice running; far off, one run
  pick() {
    if (this.force) { const f = this.force; this.force = null; this.count++; this.many = f === 'forerun' ? this.toSlip() : 0; return (this.last = f); }
    const S = this.e.def.skills, n = this.count++, a = abs(wrap(this.toward - this.yaw));
    if (n % 3 === 2) { this.many = this.toSlip(); return (this.last = 'forerun'); }
    if (this.far > 0.55) { this.many = this.e.angry ? this.toSlip() : 1; return (this.last = 'forerun'); }
    const near = this.far < S.bites.reach + APEX + 0.05, want = near && a < 1.1 ? 'bites' : 'shake';
    if (want === this.last) { const other = want === 'bites' ? 'shake' : near ? 'bites' : 'forerun'; if (other === 'forerun') this.many = this.e.angry ? this.toSlip() : 1; return (this.last = other); }
    return (this.last = want);
  }
  // how many runs till the one that slips. Angry, it is always the whole pack
  toSlip() { if (this.e.angry) this.ran = 0; return this.e.angry ? this.e.def.skills.forerun.pack : 3 - this.ran % 3; }
  begin(name) { this.round = 0; this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e, slipped = this.move === 'forerun' && this.slipping;
    e.clearTele(); e.state = 'idle'; e.locked = false; this.lanes.length = 0;
    if (!slipped) { e.cool = S[this.move].rest; this.play('stand', 9e9, {}); return; }
    this.slipping = false; e.cool = e.angry ? S.forerun.angrySlip : S.forerun.slip;   // the opening: down on the wet salt
    this.play('slip', e.cool, slipKeys(e.cool)); this.fade = 0.08; sfx.wrackSkid(); juice.feel('impact'); this.slideAt = S.forerun.slide / 0.3; this.slideYaw = this.yaw;
  }
  cancel() { this.clearPrints(); this.lanes.length = 0; this.cone = this.rings = null; this.slipping = false; this.run = 0; this.plant(); this.play('stand', 9e9, {}); }   // you left its ground (its Warnings are gone with e.tele)

  // ---- alone: it goes from one of its dead to the next, picks it up, turns, stands it down again, very gently, and noses it straight
  alone(dt) {
    if (this.move !== 'alone') this.play('alone', 9e9, {});
    const D = this.dead, E = this.errand;
    if (!E) {
      const can = D.list.map((d, i) => i).filter((i) => i !== this.was && this.reach(D.list[i])); if (!can.length) return;
      const i = can[Math.floor(can.length * abs(sin(this.clock * 12.9 + this.home.x)))]; this.was = i; this.errand = { i, ...this.reach(D.list[i]), step: 'go', t: 0 }; return;
    }
    const d = D.list[E.i]; E.t += dt;
    const go = (x, z, near) => { const l = hypot(x - this.x, z - this.z); if (l < near) return true; this.turnTo(atan2(x - this.x, z - this.z), 3, dt, 1.4); if (abs(wrap(atan2(x - this.x, z - this.z) - this.yaw)) < 0.9) { const k = min(1, STROLL * 0.75 * dt / l); this.speed = STROLL * 0.75; this.x += (x - this.x) * k; this.z += (z - this.z) * k; } return false; };
    const to = (step, keys) => { E.step = step; E.t = 0; this.play('alone', 9e9, keys); this.fade = 0.4; };
    if (E.step === 'go') { if (go(E.x, E.z, 0.02)) to('face', { look: [[0, 0]] }); }
    else if (E.step === 'face') { this.turnTo(atan2(d.x - this.x, d.z - this.z), 3, dt, 1.2); if (E.t > 1.6) to('take', { look: [[0, 0]], neck: [[0, 0], [0.8, -0.3], [1.3, -0.3], [2.2, 0.3]], hp: [[0, 0], [0.8, -0.1], [2.2, 0.1]], jaw: [[0, 0.05], [0.6, 0.5], [0.95, 0.3]], ears: [[0, 0.2]] }); }
    else if (E.step === 'take') { if (E.t > 1 && D.carry !== E.i) { D.carry = E.i; if (this.near) sfx.wrackSet(); } if (E.t > 2.2) { E.yaw = this.yaw; to('hold', { look: [[0, 0]], neck: [[0, 0.3]], hp: [[0, 0.1], [1.2, 0.2], [2.4, 0.05]], htilt: [[0, 0], [1.2, 0.14], [2.4, -0.1], [3.2, 0]], jaw: [[0, 0.3]] }); } }
    else if (E.step === 'hold') { this.turnTo(E.yaw + 0.5 * sin(E.t * 1.3), 2, dt, 0.8); if (E.t > 3.4) { E.step = 'back'; E.t = 0; } }
    else if (E.step === 'back') { this.turnTo(E.yaw, 3, dt, 1); if (E.t > 1) to('set', { look: [[0, 0]], neck: [[0, 0.3], [1.1, -0.3], [1.5, -0.3], [2.2, 0]], hp: [[0, 0.05], [1.1, -0.1], [2.2, -0.2], [2.6, -0.05], [3.4, 0]], jaw: [[0, 0.3], [1.15, 0.3], [1.35, 0.45], [1.7, 0.05]], ahead: [[1.9, 0], [2.4, 0.02], [2.9, 0]] }); }
    else if (E.step === 'set') { if (E.t > 1.2 && D.carry === E.i) { D.put(E.i, d.x, d.z, d.yaw); if (this.near) sfx.wrackSet(); } if (E.t > 2.4 && !E.nudged) { E.nudged = true; D.nudge(E.i); } if (E.t > 4.2) { this.errand = null; this.play('alone', 9e9, {}); } }
  }
  // where it would stand to pick one up, if the ground there will have it
  reach(d) { const l = hypot(d.x, d.z) || 1, k = max(0, l - NOSE - 0.045) / l, x = d.x * k, z = d.z * k; return this.firm(x, z, 0.12) ? { x, z } : null; }
  // you: it lets go of the one it was holding, there where it stands
  setDown() { const D = this.dead, i = D.carry; this.errand = null; if (i == null) return; const m = this.model.mouth; D.put(i, m.x - this.home.x, m.z - this.home.z); if (this.near) sfx.wrackSet(); }

  // the pack: its reflection tears apart into three, and they run round it
  company() {
    const G = this.model.ghosts;
    if (this.now(PACK.loose)) { sfx.wrackLoose(); this.quake(this.x, this.z, 1.6); juice.feel('impact-big'); sfx.wrackGhost(1.6); }
    if (this.now(PACK.call)) { this.say('angry'); sfx.wrackChime(1); }
    const u = clamp((this.t - PACK.loose) / (PACK.secs - PACK.loose), 0, 1);
    G.forEach((g, i) => { if (!(g.on = u > 0 && u < 1)) return; const r = 0.1 + 0.34 * smooth(0, 0.35, u), a = i * TAU / 3 + u * 5.2; g.x = this.x + sin(a) * r; g.z = this.z + cos(a) * r; g.yaw = a + PI / 2 - 0.25; g.gait = u * 6 + i * 0.3; g.k = smooth(0, 0.12, u) * smooth(1, 0.8, u); });
  }
  // down on the wet salt: it slides on, scrabbles at half way, and gets up at the end
  slip(dt) {
    const s = this.secs; this.slideAt *= Math.exp(-dt / 0.3); this.run = max(0, this.run - dt * 9);
    if (this.slideAt > 0.02) { const x = this.x + sin(this.slideYaw) * this.slideAt * dt, z = this.z + cos(this.slideYaw) * this.slideAt * dt; if (this.firm(x, z)) { this.x = x; this.z = z; } this.yaw += dt * this.slideAt * 1.6 * this.turns; if (Math.random() < 50 * dt) this.splash(this.x, this.z, 1, 0.5); }
    if (this.now(0.2)) { this.bounce(4); this.quake(this.x, this.z, 1.5); this.splash(this.x, this.z, 12, 0.6); sfx.wrackChime(1); juice.feel('impact'); }
    if (this.now(s * 0.44) || this.now(s - 0.42)) { sfx.wrackScrabble(); this.splash(this.x, this.z, 4, 0.3); }
    this.plant();
  }

  // ---- the attacks' pieces
  get color() { return this.hue ||= hostile('wrackhound'); }
  tele(shape, half = 0.45) { const k = shape + half; return (this.teles ||= {})[k] ||= new TeleMaterial(this.color, shape, half); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) {
    const O = this.owner, at = this.spot(x, z, _w, 0.003), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume);
    v.rotation.y = yaw; this.e.tele.push(v);
    return [f, v];
  }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { if (w) this.owner.dropTele(this.e, w); }
  place(w, x, z, yaw) { const at = this.spot(x, z, _w, 0.003); for (const m of w) { m.position.copy(at); m.rotation.y = yaw; } }
  quake(x, z, k) { const J = this.jungle; J.weave.pulse?.(this.home.x + x, this.home.z + z, k); J.weave.spot(J.weave.press, this.home.x + x, this.home.z + z, 0.1 + 0.05 * k, 1); J.ripples?.push(this.home.x + x, this.home.z + z, 0.06, k); }
  splash(x, z, n, speed = 0.4) { const p = this.spot(x, z, _b, 0.01); this.owner?.fx.burst(p, LOOK.list('wrackhound-splash', ['#dfe9f4', '#8fa6c0', '#c8d4e2']), n, 0.004, speed, p.y - 0.01); }
  streak(p, vx, vz, size = 0.014) { this.owner.fx.glow.emit(p, _hot.copy(this.color), size, size * 0.3, 0.24, 0.9, _c.set(vx, 0.12, vz), 0.5); }
  bounce(k) { this.jigV += k; }
  struck(dmg, from, push) {
    const O = this.owner, c = _b.copy(this.P).setY(this.P.y + this.jelly.height * 0.5);
    this.hit(dmg, 'wrackhound', from); this.knock(from, push);
    O.fx.impact(c, this.color, 0.036, 14); O.fx.burst(c, LOOK.list('wrackhound-splash', ['#dfe9f4', '#8fa6c0', '#c8d4e2']), 6, 0.004, 0.35, this.P.y);
  }

  // Forerun. `lanes`: each shows under its aim, sets one reflection loose down it, and is then run by the body, in order. The Warning fills with the
  // reflection: where its line is, the reflection is, and when it is full the body comes
  forerunStart() {
    this.lanes.length = 0; this.at = 0; this.slipping = false;
    this.lanes.push({ t0: 0 });
    this.play('forerun', 9e9, { mane: [[0, 0.7], [0.3, 1]], ears: [[0, 0.4], [0.2, 1]], look: [[0, 1]], eye: [[0, 1.3]], tl: [[0, 0.2], [0.3, 0.7]] });
    sfx.wrackGrowl();
  }
  // where a lane from (x, z) goes: through you and `past=` beyond, no further than the ground; if there is no ground that way, the nearest way there is
  aim(L, S) {
    const to = atan2(this.px - L.x, this.pz - L.z), most = clamp(hypot(this.px - L.x, this.pz - L.z) + S.past, S.short, S.length); let best = null;
    for (let q = 0; q < 13 && !best; q++) { const a = to + (q % 2 ? 1 : -1) * Math.ceil(q / 2) * 0.24, len = this.runway(L.x, L.z, sin(a), cos(a), most); if (len >= S.short * 0.9 || len >= most - 0.021) best = { yaw: a, len }; }
    if (!best) { const a = atan2(-L.x, -L.z); best = { yaw: a, len: max(0.12, this.runway(L.x, L.z, sin(a), cos(a), S.short)) }; }
    const k = L.yaw === undefined ? 1 : 1 - Math.exp(-14 * this.dt); L.yaw = (L.yaw ?? best.yaw) + wrap(best.yaw - (L.yaw ?? best.yaw)) * k; L.dx = sin(L.yaw); L.dz = cos(L.yaw); L.len = min(best.len, this.runway(L.x, L.z, L.dx, L.dz, most));
  }
  forerun(S) {
    const t = this.t, dt = this.dt, angry = this.e.angry, w = angry ? S.angryWindup : S.windup, ahead = angry ? S.angryAhead : S.ahead;
    this.lanes.forEach((L, i) => {
      const u = t - L.t0; if (u < 0 || L.done) return;
      if (L.x === undefined) { const B = this.lanes[i - 1]; L.x = B ? B.x + B.dx * B.len : this.x; L.z = B ? B.z + B.dz * B.len : this.z; L.g = this.model.ghosts[i % 3]; }
      if (!L.loose) {
        if (u < w * S.lock || L.yaw === undefined) this.aim(L, S);
        L.warn ||= this.warn('lane', L.x, L.z, this.owner.stripGeo, this.tele('strip'), _a.set(S.width, 1, L.len + NOSE), _c.set(S.width, S.height, L.len + NOSE), L.yaw);
        this.place(L.warn, L.x, L.z, L.yaw); for (const m of L.warn) m.scale.z = L.len + NOSE; this.fill(L.warn, 0);
        if (u >= w) { L.loose = true; sfx.wrackLoose(); sfx.wrackGhost(ahead); this.quake(L.x, L.z, 1); this.splash(L.x, L.z, 5, 0.35); if (angry && i + 1 < this.many) this.lanes.push({ t0: L.t0 + S.every }); }
      }
      if (L.loose) {                                                  // the reflection, running
        const f = clamp((u - w) / ahead, 0, 1), g = L.g, d = f * L.len; L.f = f;
        if (L.warn) this.fill(L.warn, f);
        if (f < 1 || !L.out) { g.on = true; g.x = L.x + L.dx * d; g.z = L.z + L.dz * d; g.yaw = L.yaw; g.gait = d / STRIDE + i * 0.4; g.k = smooth(0, 0.12, f); g.fade = 0; }
        if (f >= 1 && !L.out) { L.out = true; g.fade = 1; }
        if (this.near && Math.random() < 30 * dt && f < 1) this.streak(this.spot(g.x + L.dx * 0.2, g.z + L.dz * 0.2, _c, 0.012), -L.dx * 0.3, -L.dz * 0.3, 0.01);
      }
    });
    const L = this.lanes[this.at];
    // the body: low, waiting, turned down the lane; then after its reflection, flat out
    if (!L || t < L.t0 || !L.loose || L.f < 1) {
      this.tense = min(1, this.tense + dt * 5); this.run = max(0, this.run - dt * 7);
      if (L?.yaw !== undefined) this.turnTo(L.yaw, 12, dt, this.at ? 11 : 5); return false;
    }
    if (!L.go) { L.go = true; L.d = 0; this.yaw = L.yaw; this.drop(L.warn); L.warn = null; this.x0 = this.x - L.x; this.z0 = this.z - L.z; sfx.wrackRush(L.len / S.speed); juice.feel('impact'); this.splash(this.x, this.z, 8, 0.6); }
    this.tense = max(0, this.tense - dt * 12); this.run = min(1, this.run + dt * 12);
    const v = S.speed * smooth(-0.04, 0.1, t - (L.start ??= t)), was = L.d; L.d = min(L.len, L.d + v * dt); this.gait += (L.d - was) / STRIDE;
    if (Math.floor(L.d / 0.28) !== Math.floor(was / 0.28)) { sfx.wrackRun(); this.splash(this.x - L.dx * 0.1, this.z - L.dz * 0.1, 4, 0.5); this.quake(this.x, this.z, 0.6); }
    const slack = max(0, 1 - L.d / 0.15); this.x = L.x + L.dx * L.d + this.x0 * slack; this.z = L.z + L.dz * L.d + this.z0 * slack; this.speed = v;
    if (Math.random() < 60 * dt) this.streak(this.spot(this.x + (Math.random() - 0.5) * 0.08, this.z + (Math.random() - 0.5) * 0.08, _c, 0.03 + 0.12 * Math.random()), -L.dx * 0.5, -L.dz * 0.5, 0.012);
    // what it sweeps: from its rump to its nose, never outside the lane that was shown
    const a = max(0, was - RUMP), b = min(L.len + NOSE, L.d + NOSE); _dir.set(L.dx, 0, L.dz); this.swept = max(this.swept || 0, b);
    if (!L.caught && laneHits(this.spot(L.x + L.dx * a, L.z + L.dz * a, _b), _dir, b - a, S.width, S.height, this.P, this.jelly)) { L.caught = true; this.struck(S.dmg, this.spot(this.x, this.z, _c), S.knock); juice.feel('impact-big'); }
    if (L.d < L.len) return false;
    L.done = true; this.at++; this.ran++; this.quake(this.x + L.dx * 0.1, this.z + L.dz * 0.1, 1.2); this.splash(this.x + L.dx * 0.12, this.z + L.dz * 0.12, 8, 0.55);
    if (this.at < this.many) { if (!angry) this.lanes.push({ t0: t + S.again }); return false; }
    this.slipping = this.ran % 3 === 0;                               // every third run its feet go
    return true;
  }
  // a reflection that has got to its end sinks away
  fade3(dt) { if (this.move === 'pack') return; for (const g of this.model.ghosts) if (g.on && g.fade) { g.k = max(0, g.k - dt * 5); if (g.k <= 0) g.on = false; } }

  // Bonebreak: three quick bites, each turned to where you are, but no faster than turn=; the last reaches further
  bitesStart(S) {
    const all = this.e.angry ? S.angryBites : S.bites, end = this.round === all - 1, w = (this.e.angry ? S.angryWindup : S.windup) * (this.round ? S.again : 1), h = w + S.strike, long = h + S.settle * (end ? 1 : 0.35), far = end ? 1 : 0.6;
    this.when = { w, h }; this.big = end ? S.last : 1; if (!this.round || end) sfx.wrackGrowl();
    this.play('bites', long, { look: [[0, 1], [w * S.lock, 0.8], [w, 0]], neck: [[0, 0], [w * 0.7, 0.28 * far + 0.1, 'out'], [w, 0.3 * far + 0.1], [h, -0.12, 'in'], [long, 0]], hp: [[0, 0], [w * 0.7, 0.3], [w, 0.3], [h, -0.18, 'in'], [long, 0]],
      jaw: [[0, 0.1], [w * 0.65, 0.9, 'out'], [h - 0.015, 1], [h + 0.02, 0, 'in'], [h + 0.2, 0.05], [long, 0.2]], ahead: [[0, 0], [w * 0.7, -0.035 * far, 'out'], [w, -0.04 * far], [h, 0.055 + 0.02 * far, 'out'], [long, 0]], y: [[0, 0], [w * 0.7, -0.03 * far], [h, 0.005], [long, 0]],
      pitch: [[0, 0], [w, 0.06], [h, -0.07, 'in'], [long, 0]], squash: [[0, 0], [w, 0.22], [h, -0.2, 'out'], [h + 0.15, 0.1], [long, 0]], ears: [[0, 0.7], [w, 1]], mane: [[0, 0.8], [w, 1], [long, 0.8]], eye: [[0, 1.2], [w, 1.4], [h, 0.4], [h + 0.15, 1.2]], htilt: [[0, 0], [w, 0.16 * (this.round % 2 ? 1 : -1)], [h, -0.2 * (this.round % 2 ? 1 : -1)], [long, 0]] });
  }
  bites(S) {
    const { w, h } = this.when, t = this.t, R = S.reach * this.big, dir = _dir;
    if (t < w * S.lock) this.turnTo(this.toward, 12, this.dt, S.turn * (this.round ? 1 : 2));   // (it whips round for the first)
    dir.set(sin(this.yaw), 0, cos(this.yaw)); const f = this.front(APEX), ax = f.x, az = f.z;
    if (t < h - 1e-7) {
      this.cone ||= this.warn('cone', ax, az, this.wedgeGeo(S.half), this.tele('wedge', S.half), _a.set(R, 1, R), _c.set(R * Math.tan(S.half), R * Math.tan(S.half), R), this.yaw);
      this.place(this.cone, ax, az, this.yaw); this.fill(this.cone, t / h);
    }
    if (this.now(h - 0.09)) sfx.wrackBite(0.09);
    if (this.now(h)) {
      this.drop(this.cone); this.cone = null; const apex = this.spot(ax, az), O = this.owner; juice.feel('impact-big'); this.bounce(3);
      if (coneHits(apex, dir, R, S.half, this.P, this.jelly)) this.struck(S.dmg, apex, S.knock);
      const tip = this.spot(ax + dir.x * R * 0.7, az + dir.z * R * 0.7); O.fx.impact(tip.setY(tip.y + 0.05), this.color, 0.045, 16); this.splash(ax + dir.x * R * 0.6, az + dir.z * R * 0.6, 6, 0.45);
      for (let i = -2; i <= 2; i++) { const a = this.yaw + i * S.half * 0.45; this.streak(this.spot(ax + sin(a) * R * 0.4, az + cos(a) * R * 0.4, _c, 0.04), sin(a) * 1.3, cos(a) * 1.3, 0.016); }
      this.quake(ax + dir.x * R * 0.6, az + dir.z * R * 0.6, 1.1);
      this.stepped = 0;
    }
    if (t > h && this.stepped < S.step) { const d = min(S.step - this.stepped, S.step / 0.16 * this.dt); this.stepped += d; if (this.far > 0.22) this.amble(d / this.dt, this.dt, ROAM + 0.2); }   // each bite carries it a step at you
    if (t < this.secs) return false;
    if (++this.round < (this.e.angry ? S.angryBites : S.bites)) { this.bitesStart(S); return false; }
    return true;
  }
  wedgeGeo(half) { return (this.geos ||= {})[half] ||= new THREE.RingGeometry(0, 1, 20, 9, -half, 2 * half).rotateX(-PI / 2).rotateY(-PI / 2); }   // (ringed, so it lies on the bumps)

  // Shake: it plants its feet and shakes from its head to its hips, and the salt flies: a ring of beads far out, then one close in, then (angry) the far one again
  shakeStart(S) {
    const n = this.e.angry ? S.angryWaves : S.waves, w = S.windup; this.when = { lands: Array.from({ length: n }, (_, i) => w + i * S.every) }; const last = this.when.lands[n - 1], end = last + S.settle;
    this.rings = []; this.x1 = this.x; this.z1 = this.z; this.y1 = this.yaw;
    this.play('shake', end, { look: [[0, 0.6], [0.15, 0]], y: [[0, 0], [0.2, -0.02], [last, -0.012], [end, 0]], shake: [[0, 0], [0.12, 0.35], [0.3, 1, 'out'], [last - 0.12, 1], [last + 0.1, 0]], mane: [[0, 0.8], [0.3, 1], [last, 1], [end, 0.5]], ears: [[0, 0.5], [0.2, 1], [last, 1], [end, 0.4]],
      eye: [[0, 1], [0.2, 0.05], [last, 0.05], [last + 0.15, 1.2]], jaw: [[0, 0.1], [0.3, 0.35], [last, 0.3], [end, 0.1]], neck: [[0, 0], [0.25, -0.12], [last, -0.05], [end, 0]], tl: [[0, 0.2], [0.3, 0.6], [end, 0.2]] });
    sfx.wrackShake(last - 0.05);
  }
  shake(S) {
    const t = this.t, { lands } = this.when, O = this.owner;
    lands.forEach((at, i) => {
      const near = i % 2, n = near ? S.inners : S.outers, R = near ? S.inner : S.outer, spin = this.y1 + (near ? PI / n : 0) + (i > 1 ? PI / n : 0), from = at - S.tell;
      if (this.now(from)) { this.rings[i] = this.warn('disc', this.x1, this.z1, this.beadGeo(i, n, R, S.radius, spin), this.tele('circle'), _a.set(1, 1, 1), _c.set(R + S.radius, S.height, R + S.radius), spin); for (let k = 0; k < n; k++) if (this.bead(spin + k * TAU / n, R)) for (let b = 0; b < 4; b++) this.flying.push({ t: -Math.random() * 0.1, long: S.tell - 0.02, a: spin + k * TAU / n, r: R, dx: (Math.random() - 0.5) * S.radius * 1.3, dz: (Math.random() - 0.5) * S.radius * 1.3, high: 0.12 + 0.16 * Math.random(), size: 0.007 + 0.009 * Math.random(), spin: Math.random() * 9 }); }
      const w = this.rings[i]; if (!w) return;
      if (t < at - 1e-7) { this.fill(w, (t - from) / S.tell); return; }
      this.drop(w); this.rings[i] = null; juice.feel('impact'); this.quake(this.x1, this.z1, 0.9);
      let hit = false;
      for (let k = 0; k < n; k++) {
        const a = spin + k * TAU / n; if (!this.bead(a, R)) continue; const x = this.x1 + sin(a) * R, z = this.z1 + cos(a) * R, c = this.spot(x, z, _w), P = this.P;
        if (k % 2 === 0) O.fx.impact(_c.copy(c).setY(c.y + 0.012), this.color, 0.022, 5); this.splash(x, z, 3, 0.35); if (k < 3) sfx.wrackBead();
        if (!hit && hypot(P.x - c.x, P.z - c.z) < S.radius + this.jelly.radius && P.y < c.y + S.height && P.y + this.jelly.height > c.y) { hit = true; this.struck(S.dmg, this.spot(x, z, new THREE.Vector3()), S.knock); }
      }
    });
    return t >= this.secs;
  }
  // a ring of circles in one shape, each finely ringed: one draw. Where one would lie past the edge of its ground there is none (`bead`)
  beadGeo(i, n, R, r, spin) {
    const at = (k) => k * TAU / n, g = (this.geos ||= {})['beads' + i] ||= (() => {
      const P = [], U = [], N = [], ix = []; for (let k = 0; k < n; k++) { const c = new THREE.RingGeometry(0, r, 20, 4), u = c.attributes.uv, from = P.length / 3; for (let q = 0; q < u.count; q++) { P.push(0, 0, 0); N.push(0, 1, 0); U.push(u.getX(q), u.getY(q)); } for (const q of c.index.array) ix.push(q + from); c.dispose(); }
      const G = new THREE.BufferGeometry(); for (const [name, a, size] of [['position', P, 3], ['normal', N, 3], ['uv', U, 2]]) G.setAttribute(name, new THREE.Float32BufferAttribute(a, size)); G.setIndex(ix); return G;   // (with normals, as every other Warning's shape has, it is the same shader)
    })(), p = g.attributes.position, u = g.attributes.uv, each = p.count / n;
    for (let k = 0; k < n; k++) { const a = at(k), on = this.bead(spin + a, R) ? 2 * r : 0; for (let q = k * each; q < (k + 1) * each; q++) p.setXYZ(q, sin(a) * R + (u.getX(q) - 0.5) * on, 0, cos(a) * R - (u.getY(q) - 0.5) * on); }
    p.needsUpdate = true; g.computeBoundingSphere(); return g;
  }
  bead(a, R, r = this.e.def.skills.shake.radius) { const X = this.home.x + this.x1, Z = this.home.z + this.z1, L = this.jungle.land; for (const [q, w] of [[0, 0], [r, 0], [-r, 0], [0, r / R], [0, -r / R]]) if (abs(L.at(X + sin(a + w) * (R + q), Z + cos(a + w) * (R + q)) - this.home.y) > 0.1) return false; return true; }
  // the beads in the air
  fly(dt) {
    const B = this.beads; let n = 0; if (!this.flying.length) { B.visible = false; return; }
    for (const f of this.flying) {
      f.t += dt; if (f.t < 0 || f.t > f.long || n >= 96) continue;
      const u = f.t / f.long, r = mix(0.06, f.r, u), p = this.spot(this.x1 + sin(f.a) * r + f.dx * u, this.z1 + cos(f.a) * r + f.dz * u, _b); p.y += mix(0.2, 0.004, u) + f.high * 4 * u * (1 - u);
      B.setMatrixAt(n++, _m.compose(p, _q.setFromEuler(_e.set(f.spin + f.t * 11, f.spin * 2 + f.t * 7, 0)), _s.setScalar(f.size)));
    }
    if (this.flying.every((f) => f.t > f.long)) this.flying.length = 0;
    B.count = n; B.visible = n > 0; B.instanceMatrix.needsUpdate = true;
  }

  // ---- beaten: it isn't broken, it's well
  beaten() {
    this.clearPrints(); this.healed = true; this.lanes.length = 0; this.cone = this.rings = null; this.slipping = false; this.run = this.tense = 0; this.plant(); this.thawed = 0;
    this.play('heal', HEAL.secs, HEAL.keys); this.show = HEAL.secs;   // (s its fight view stays, to see it get well)
  }
  // for the rest of the run (elites.js decor): it lives on its high ground (wrackhound-life.js)
  after(dt, P, quiet) {
    const W = this.e.spec.wake; this.show = max(this.show - dt, P.y > W.min[1] && P.x > W.min[0] && P.x < W.max[0] && P.z > W.min[2] && P.z < W.max[2] ? 1 : 0);   // on its ground with it, you still see all of it; off it, a second later, the view is your own
    this.sense(dt, P, quiet); this.speed = 0; this.jelly ||= { height: 0.1 }; const yaw0 = this.yaw;
    let free = true;
    if (this.move === 'heal') {
      free = this.t > HEAL.up + 0.4; this.own = smooth(HEAL.home, HEAL.home + 0.9, this.t);
      this.line = this.t < HEAL.rise[0] ? -1 : mix(-0.02, 1.15, clamp((this.t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]), 0, 1));
      if (this.now(HEAL.rise[0] + 0.1)) sfx.wrackHeal();
      if (this.now(HEAL.rise[1])) { this.sick = 0; this.line = -1; this.rage = 0; }
      if (this.now(HEAL.home)) this.quake(this.x, this.z, 1.8);
      if (this.now(HEAL.shake)) { sfx.wrackChime(1); this.splash(this.x, this.z, 14, 0.4); }
      if (this.now(HEAL.call)) this.say('well');
      if (this.t > HEAL.up + 0.5) this.turnTo(this.toward, 2, dt, 1);
      if (this.t >= HEAL.secs) this.life.start();
    } else { this.own = 1; free = this.life.update(dt, this.toward); this.thawed = min(1, this.thawed + dt / LOOK.num('wrackhound-thaw', 45)); }
    this.dead.thaw = this.thawed;                                     // and the salt round its dead thins, and one after another they go
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - Math.exp(-10 * dt));
    this.walk(dt, free); this.dead.update(dt, this, P); this.draw(dt, this.toward);
  }

  // ---- what it's doing now, onto the model
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0 : 1, F = this.feet;
    for (let i = 0; i < CH.length; i++) { const q = CH[i], v = K[q] ? read(K[q], t) : STAND[q]; O[q] = B[q] = this.from[q] + (v - this.from[q]) * k; }
    O.run = this.run; O.gait = this.gait; if (this.move !== 'forerun') { this.tense = max(0, this.tense - dt * 5); if (this.move !== 'slip') this.run = max(0, this.run - dt * 6); }
    // low and loaded before it runs
    O.y -= 0.045 * this.tense; O.ahead -= 0.02 * this.tense; O.pitch -= 0.05 * this.tense; O.neck -= 0.15 * this.tense; O.jaw += 0.12 * this.tense; if (this.run > 0) { O.neck += 0.1 * this.run; O.jaw += 0.35 * this.run; }
    // walking: the head swings low, the shoulders roll as each side swings through, and it leans into a turn
    const go = clamp(this.speed / STROLL, 0, 1.3) * (1 - this.run); this.went += this.speed * dt; const beat = this.went / 0.2 * TAU;
    O.y += 0.25 * (F[0].up + F[1].up + F[2].up + F[3].up) * 0.25; O.roll += (1.4 * (F[1].up + F[3].up - F[0].up - F[2].up) + 0.02 * go * sin(beat * 0.5)) * calm; O.pitch += 0.6 * (F[0].up + F[1].up - F[2].up - F[3].up) * calm;
    O.neck -= 0.1 * go; O.hp += 0.05 * go * sin(beat) * calm; O.nyaw += 0.1 * go * sin(beat * 0.5) * calm; O.bend += clamp(this.turning, -3, 3) * 0.13; O.roll -= clamp(this.turning, -3, 3) * 0.03 * calm; O.ty += 0.12 * sin(c * 0.9) + 0.2 * go * sin(beat * 0.5);
    if (this.move === 'stand' && this.met && !this.healed) { O.mane = max(O.mane, 0.6); O.ears = max(O.ears, 0.35 + 0.2 * sin(c * 1.3)); O.jaw += 0.12 * smooth(0.3, 1, sin(c * 0.8)); }
    this.jigV += (-150 * this.jig - 10 * this.jigV) * min(dt, 0.04); this.jig += this.jigV * min(dt, 0.04); O.squash += clamp(this.jig * 0.05, -0.3, 0.3) * calm;
    const pop = e?.dead ? 0 : e?.hitPop || 0, live = e?.dead ? 0 : 1; O.roll += (e?.flinch || 0) * 0.3 * live; O.pitch += (e?.tilt || 0) * 0.25 * live; O.squash += pop * 0.16; O.eye *= 1 - pop * 0.5; O.ears = max(O.ears, pop);
    if (pop > 0.9 && (this.hurtAt ?? -9) < c - 0.3 && this.near) { this.hurtAt = c; sfx.wrackHurt(); sfx.wrackChime(0.5); }
    this.voice += dt; if (this.voice < 1) O.jaw = max(O.jaw, smooth(0.02, 0.15, this.voice) * smooth(1, 0.6, this.voice) * 0.5);
    // its head keeps you in sight, its neck a little too
    const want = clamp(wrap(toward - this.yaw), -1.5, 1.5) * O.look * (1 - this.run); this.gaze += (want - this.gaze) * (1 - Math.exp(-6 * dt));
    O.nyaw += this.gaze * 0.45; O.hyaw += this.gaze * 0.55;
    O.yaw = this.yaw; O.x = this.x + sin(this.yaw) * O.ahead; O.z = this.z + cos(this.yaw) * O.ahead;
    for (const q in REST) M.pose[q] = O[q];
    M.sick = this.sick; M.line = this.line; M.hope = this.healed ? 1 : this.met ? 0.2 : 0.1; M.rage = this.healed ? 0 : this.rage; M.own = this.own;
    M.uniforms.uFlash.value = pop * LOOK.num('wrackhound-flash', 0.14);
    this.owed += dt; if (this.far > 2.8 && e?.state !== 'windup' && ++this.skip % 4) return;
    M.update(this.owed); this.owed = 0;
  }
}
