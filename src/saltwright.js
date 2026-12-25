// The Saltwright's fight: the Paleshore's mason (its body: src/saltwright-model.js; its numbers: content/elites.kdl; the
// plates it kicks up: src/saltwright-plates.js; once it is well: src/saltwright-life.js).
//
// A smasher mantis shrimp that was meant to keep the cracks in the salt open, and was told to shut every one. It has knocked
// salt into them for an age, and salt has grown over it. You light the cracks wherever you step: you undo its work.
// Everything it hits, it hits again. What it does depends on where you are (`pick`), and every third time it means it:
//   jabs   close: quick blows, one arm and then the other, each down a narrow lane at where you are. Its hammer is only the
//          start of it: a smasher's punch is so fast that the crack of it runs on down the lane by itself
//   lift   further off: it pounds with both fists, light runs through the cracks to the plate you stand on, and that plate is
//          kicked up into the air. The Warning is the plate. Then the next one you're on
//   twice  every third: one circle on you. It darts in and hits it, and hits the same spot again, harder and wider: don't step
//          back in. The second blow drives its hammer into the salt, where it stays stuck for stuck= s. Your moment to hit it
// Under angry= of its Health it rears up, throws its arms wide to show the eyes painted on them, and the salt breaks off its
// back. From then on everything comes in pairs: both arms jab at once, one ahead of you as you go; two plates go up; it goes for
// two places before a hammer sticks. Beaten, it heals, and lives on its high ground, opening cracks (saltwright-life.js).
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over STAND, blended in from whatever
// it was doing; its six feet step by themselves, three at a time (`walk`), and its body rides on them (`draw`).
import * as THREE from 'three';
import { SaltwrightModel, REST, STANCE, STANDING, FRONT, REACH } from './saltwright-model.js';
import { Plates } from './saltwright-plates.js';
import { smooth } from './barrowback-model.js';
import { read } from './barrowback.js';
import { TeleMaterial, hostile, laneHits, blastHits } from './vfx.js';
import { bus, PLAYER } from './events.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { IS_TOUCH } from './touch.js';
import { Life } from './saltwright-life.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, PI, max, min, exp, round } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a));
export const STAND = { ...REST, ahead: 0, aside: 0, look: 1 }, CH = Object.keys(STAND);   // ahead, aside: its body off its feet; look: how much its head follows you
const ROAM = 0.5, DART = 0.62, STROLL = 0.17, TURN = 2.4, STEP = 0.07;    // how far from its spot it walks, and darts (m); how fast it walks (m/s) and turns (rad/s); the most the ground may rise or fall under it (m)
const LAND = REACH * 0.93, ARMS = ['cl', 'cr'], SETS = [[0, 3, 4], [1, 2, 5]];   // how far ahead of its middle a hammer comes down; the feet that step together
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3(), _w = new THREE.Vector3(), _dir = new THREE.Vector3(), _hot = new THREE.Color();

// ------------------------------------------------------------------ what it does between attacks
// alone: down on the salt, half grown over, its small arms at work, a hammer knocking salt into a crack; it stops, and knocks again
export const ALONE = { secs: 8, taps: [1.5, 1.9, 5.2], keys: { look: [[0, 0]], y: [[0, STANDING * 0.6]], rear: [[0, 0.08]], scan: [[0, 1]], feel: [[0, 0.1], [2.4, 0.1], [3, 0.6], [4.4, 0.6], [5, 0.1]], fan: [[0, 0.1]], hp: [[0, -0.3], [2.4, -0.3], [3, -0.1], [4.4, -0.12], [5, -0.3]],
  fuss: [[0, 0.7], [1.2, 0.2], [2.2, 0.9], [2.8, 0.1], [4.4, 0.1], [5.8, 0.8], [8, 0.7]], htilt: [[2.4, 0], [3, 0.3], [4.4, 0.3], [5, 0]], cr: [[0.8, 0], [1.4, 0.85], [1.5, 1, 'in'], [1.62, 0.86, 'out'], [1.8, 0.86], [1.9, 1, 'in'], [2.02, 0.87, 'out'], [2.6, 0]], cl: [[4.5, 0], [5.1, 0.85], [5.2, 1, 'in'], [5.35, 0.86, 'out'], [6.1, 0]] } };
// waking: it stops dead, both eyes swing onto you, it comes up off the salt and cracks its fists on the ground
const WAKE = { secs: 1.9, up: 0.55, knock: 1.3, keys: { look: [[0, 0], [0.3, 0.2], [0.6, 1]], scan: [[0, 1], [0.12, 0]], fuss: [[0, 0]], y: [[0, STANDING * 0.6], [0.45, STANDING * 0.5], [0.75, STANDING + 0.012, 'back'], [1.2, STANDING]], rear: [[0, 0.08], [0.5, 0], [0.85, 0.95, 'back'], [1.2, 0.85], [1.32, 0.25, 'in'], [1.9, 0.35]],
  shake: [[0.4, 0], [0.5, 0.9], [0.8, 0]], feel: [[0, 0.1], [0.3, 1, 'out'], [1.9, 0.4]], fan: [[0.5, 0.1], [0.85, 1, 'back'], [1.9, 0.4]], hp: [[0, -0.3], [0.3, 0.1], [0.9, 0.15], [1.32, -0.15], [1.9, 0]], cl: [[0.6, 0], [1.05, -1, 'out'], [1.2, -1], [1.3, 1, 'in'], [1.42, 1], [1.8, 0]], cr: [[0.6, 0], [1.05, -1, 'out'], [1.2, -1], [1.3, 1, 'in'], [1.42, 1], [1.8, 0]], squash: [[1.28, 0], [1.34, 0.3], [1.5, 0]] } };
// the change: it rears right up, arms thrown wide, the painted eyes on you; a shudder, and the salt it has worn for an age comes off in slabs
const SHOW = { secs: 2.4, open: 0.55, sheds: [0.75, 1.05, 1.4], slam: 2.02, keys: { look: [[0, 1]], scan: [[0, 0]], fuss: [[0, 0.1], [0.6, 1], [1.8, 1], [2, 0]], y: [[0, STANDING], [0.3, STANDING - 0.012], [0.6, STANDING + 0.014, 'out'], [1.85, STANDING + 0.014], [2.02, STANDING - 0.008, 'in'], [2.4, STANDING]],
  rear: [[0, 0.35], [0.25, 0.1], [0.6, 1, 'back'], [1.8, 1], [2.02, 0.1, 'in'], [2.4, 0.35]], wide: [[0.2, 0], [0.6, 1, 'back'], [1.65, 1], [1.85, 0]], cl: [[1.65, 0], [1.85, -1, 'out'], [1.92, -1], [2.02, 1, 'in'], [2.12, 1], [2.4, 0]], cr: [[1.65, 0], [1.85, -1, 'out'], [1.92, -1], [2.02, 1, 'in'], [2.12, 1], [2.4, 0]],
  shake: [[0.6, 0], [0.75, 1.1], [1.45, 0.9], [1.6, 0]], roll: [[0.6, 0], [0.8, 0.14], [1.05, -0.14], [1.3, 0.12], [1.6, 0]], hp: [[0.2, -0.3], [0.6, 0.3, 'back'], [1.8, 0.2], [2.05, -0.2], [2.4, 0]], fan: [[0.3, 0.3], [0.65, 1, 'back'], [2, 0.5]], curl: [[0.3, 0.2], [0.65, -0.5, 'back'], [2, 0]], feel: [[0.2, 0], [0.6, 1, 'back']], squash: [[1.99, 0], [2.06, 0.4], [2.3, 0]] } };
const HEAL = { secs: 7.2, rise: [1.1, 3.9], up: 4.3, call: 5.3, keys: { look: [[0, 0], [4.6, 0], [5.1, 1]], y: [[0, STANDING], [0.7, STANDING * 0.45, 'in'], [4.2, STANDING * 0.45], [4.9, STANDING, 'out']], squash: [[0.65, 0], [0.75, 0.3], [1, 0.05], [4.2, 0.05], [4.7, 0]], rear: [[0, 0.4], [0.7, 0, 'in'], [4.2, 0], [5, 0.75, 'out'], [6.6, 0.7], [7.2, 0.3]],
  hp: [[0, 0.1], [0.8, -0.5], [4.1, -0.5], [4.9, 0.2, 'out'], [7, 0]], scan: [[0, 0], [0.8, 0.15], [4.3, 0.15], [4.5, 1], [5.1, 0], [6.8, 0.6]], feel: [[0, 0.5], [0.8, 0], [4, 0], [4.9, 1, 'out'], [7, 0.45]], fuss: [[0, 0], [4.4, 0], [4.8, 0.8], [5.8, 0.2]], fan: [[0, 0.4], [0.8, 0], [1.6, 0], [2.2, 0.8], [4.2, 0.3], [5, 1, 'out'], [7, 0.3]], curl: [[0.4, 0], [0.9, 0.3], [2.4, 0], [5, -0.2], [7, 0]],
  wide: [[4.7, 0], [5.5, 0.7], [6.2, 0.7], [7, 0]], shake: [[4.2, 0], [4.35, 0.7], [4.8, 0]], cl: [[0, 0]], cr: [[0, 0]], hot: [[0, 0]] } };
// a hammer driven into the salt (`c`, the arm): it heaves at it, three times, braced on its legs, and tears it free at the end
const TUGS = (s) => [0.5, s * 0.5 + 0.1, s - 0.3];
function stuckKeys(s, c) {
  const K = { look: [[0, 0.2], [s - 0.2, 0.3], [s, 1]], scan: [[0, 1], [s - 0.2, 1], [s, 0.2]], rear: [[0, 0.05]], ahead: [[0, 0.012]], pitch: [[0, -0.05]], y: [[0, STANDING - 0.012]], roll: [[0, 0]], hp: [[0, -0.35]], fuss: [[0, 0.1], [0.4, 1], [s - 0.3, 1], [s, 0.2]], [c]: [[0, 1], [s - 0.14, 1], [s - 0.05, 0.4, 'out'], [s, 0]], fan: [[0, 0.8], [0.4, 0.2]], feel: [[0, 0.2], [0.4, 0.6]], curl: [[0, 0]], squash: [[0, 0.25], [0.15, 0]] }, side = c === 'cl' ? 1 : -1;
  for (const at of TUGS(s)) {
    K.ahead.push([at - 0.12, 0.012], [at, -0.022, 'out'], [at + 0.18, 0.008]); K.y.push([at - 0.12, STANDING - 0.016], [at, STANDING + 0.008, 'out'], [at + 0.18, STANDING - 0.012]); K.rear.push([at - 0.12, 0], [at, 0.28, 'out'], [at + 0.18, 0.05]);
    K.roll.push([at - 0.1, 0], [at, 0.09 * side, 'out'], [at + 0.2, 0]); K.hp.push([at - 0.12, -0.4], [at, 0.05, 'out'], [at + 0.18, -0.3]); K.curl.push([at - 0.1, 0], [at, -0.4, 'out'], [at + 0.2, 0]); K.squash.push([at - 0.1, 0.15], [at, -0.12, 'out'], [at + 0.15, 0]);
  }
  K.rear.push([s, 0.35]); K.ahead.push([s, 0]); K.pitch.push([s - 0.3, -0.05], [s, 0]); K.y.push([s, STANDING]); K.hp.push([s, 0]);
  return K;
}
// an arm's blow landing at `h`, `far` s after it began to be drawn back
const blow = (k, h, draw = 0.24, stay = 0.1, back = 0.2) => k.push([max(k[k.length - 1][0] + 0.01, h - draw), k[k.length - 1][1]], [h - 0.1, -1, 'out'], [h - 0.045, -1], [h, 1, 'in'], [h + stay, 1], [h + stay + back, 0]);

export class Saltwright {
  // spec.jungle: the world it lives in (shore.js makeStage)
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new SaltwrightModel(this.jungle, this.home); this.plates = new Plates(this.jungle, this.model.holder);
    this.pose = { ...STAND }; this.base = { ...STAND }; this.from = { ...STAND };
    this.feet = this.model.feet.map((f, i) => Object.assign(f, { i, t: 1, long: 1, x0: 0, z0: 0, x1: 0, z1: 0, high: 0 }));
    this.below = 0.03;                                                     // (low enough to fight in the player's own view; hit under its chest)
    const ph = IS_TOUCH ? '-phone' : ''; this.camera = { distance: LOOK.num('saltwright-camera-distance' + ph, 0.9), pitch: LOOK.num('saltwright-camera-tilt' + ph, 0.82), ahead: LOOK.num('saltwright-camera-ahead' + ph, 0.16) };   // its fight view (elites.js `view`): back a little, so its fists are in it when it lifts the salt under you
    this.life = new Life(this);
    this.reset();
  }
  reset() {
    Object.assign(this.base, STAND); this.x = this.z = 0; this.yaw = this.face; this.speed = 0; this.turning = 0;
    this.met = this.healed = false; this.gaze = 0; this.voice = 9; this.sick = 0.85; this.line = -1; this.salt = this.saltTo = 1; this.rage = 0; this.clock = 0; this.count = 0; this.force = null; this.due = false; this.did = null; this.vx = this.vz = 0;
    this.jig = this.jigV = 0; this.owed = this.skip = 0; this.lastSet = 0; this.hammer = 0; this.marks = []; this.lights = []; this.aim = null;
    this.plates.reset(); this.life.reset(); this.play('alone', ALONE.secs, ALONE.keys); this.t = 2.6; this.kneel();
    for (const f of this.feet) { this.wants(f.i, _a); f.x = _a.x; f.z = _a.z; f.t = f.long = 1; f.up = 0; }
    Object.assign(this.model.pose, REST, { yaw: this.yaw }); Object.assign(this.model, { sick: this.sick, line: -1, rage: 0, hope: 0.1, salt: 1, t: 0 }); this.model.reset();
  }
  clearPrints() { this.lights.length = 0; }
  dispose() { this.plates.dispose(); this.model.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys) { Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.14; }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  // is there ground under all of it at (x, z)? Its high ground ends in drops, and it never goes over one
  firm(x, z, r = FRONT) { const L = this.jungle.land, X = this.home.x + x, Z = this.home.z + z, y = L.at(X, Z); for (let i = 0; i < 8; i++) if (abs(L.at(X + sin(i * PI / 4) * r, Z + cos(i * PI / 4) * r) - y) > STEP) return false; return true; }
  // and nothing growing up out of the salt there
  open(x, z) { return this.firm(x, z) && !this.jungle.rooted?.some((p) => hypot(p.x - this.home.x - x, p.z - this.home.z - z) < p.r + 0.12); }
  // it goes to (x, z), if it can stand there (or is in a worse place already), no further from its spot than `most`
  goTo(x, z, most = ROAM) { const d = hypot(x, z), far = max(most, hypot(this.x, this.z)), k = d > far ? far / d : 1; if (!this.open(x * k, z * k) && this.open(this.x, this.z)) return false; this.x = x * k; this.z = z * k; return true; }
  // how far it can go that way from where it stands, `most` at the furthest
  runway(dx, dz, most) { let d = 0; for (; d < most; d += 0.02) { const x = this.x + dx * (d + 0.02), z = this.z + dz * (d + 0.02); if ((hypot(x, z) > DART && hypot(x, z) > hypot(this.x, this.z)) || !this.open(x, z)) break; } return min(d, most); }
  turnTo(yaw, rate, dt, most = TURN * (this.e?.angry ? 1.4 : 1)) { this.yaw += clamp(wrap(yaw - this.yaw) * (1 - exp(-rate * dt)), -most * dt, most * dt); }
  say(mood) { this.voice = 0; if (this.near) sfx.saltCall(mood); }
  // a point `f` ahead of its middle and `a` to its left, from its spot
  front(f, a = 0, to = _s) { return to.set(this.x + sin(this.yaw) * f + cos(this.yaw) * a, 0, this.z + cos(this.yaw) * f - sin(this.yaw) * a); }
  // where hammer `i` comes down
  aimFist(i, x, z, y = 0) { const h = this.model.hits[i]; h.x = x; h.z = z; h.y = y; }
  // both fists on the ground before it
  kneel() { for (const i of [0, 1]) { this.front(FRONT + 0.06, i ? -0.055 : 0.055); this.aimFist(i, _s.x, _s.z); } }

  // ---- its six feet: each stays where it was put until it steps, three at a time
  wants(i, to) { const [a, f] = STANCE[i], lead = this.speed * 0.4, y = this.yaw; return to.set(this.x + cos(y) * a + sin(y) * (f + lead), 0, this.z - sin(y) * a + cos(y) * (f + lead)); }
  step(i, x, z, long, high = 0.018) { const f = this.feet[i]; Object.assign(f, { x0: f.x, z0: f.z, x1: x, z1: z, t: 0, long, high }); }
  walk(dt, free) {
    for (const f of this.feet) {
      if (f.t >= 1) continue;
      f.t = min(1, f.t + dt / f.long); const k = smooth(0, 1, f.t);
      f.x = mix(f.x0, f.x1, k); f.z = mix(f.z0, f.z1, k); f.up = f.high * sin(PI * f.t ** 0.8);
      if (f.t >= 1) { f.up = 0; if (this.near && f.i % 2 === 0) sfx.saltStep(this.healed ? 0.25 : 0.45); }
    }
    if (!free || this.feet.some((f) => f.t < 1)) return;
    const need = (set) => max(...set.map((i) => this.wants(i, _a).distanceTo(_b.set(this.feet[i].x, 0, this.feet[i].z))));
    for (const k of [1 - this.lastSet, this.lastSet]) {               // (the three that waited go first)
      const far = need(SETS[k]); if (far < 0.018 + abs(this.speed) * 0.05) continue;
      const long = clamp(0.24 - abs(this.speed) * 0.2, 0.11, 0.24);
      for (const i of SETS[k]) { this.wants(i, _a); this.step(i, _a.x, _a.z, long, 0.012 + min(0.014, far * 0.3)); } this.lastSet = k; break;
    }
  }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: it knows you're there
  sense(dt, P, quiet) {
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.quiet = quiet; this.speed = 0;
    const ox = this.px ?? 0, oz = this.pz ?? 0; this.px = P.x - this.home.x; this.pz = P.z - this.home.z;
    if (dt > 0) { const k = 1 - exp(-8 * dt), v = hypot(this.px - ox, this.pz - oz) / dt, c = v > 1.5 ? 0 : 1 / dt; this.vx += ((this.px - ox) * c - this.vx) * k; this.vz += ((this.pz - oz) * c - this.vz) * k; }   // (which way you're going; put somewhere isn't going anywhere)
    this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2;
    return atan2(this.px - this.x, this.pz - this.z);
  }
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills, you = this.sense(dt, P, quiet), yaw0 = this.yaw; this.jelly = body; this.hit = hit; this.knock = knock;
    let free = true;
    if (e.state === 'windup') { free = this.move !== 'twice'; if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) this.alone(dt);
    else {
      if (!this.met) { this.met = true; this.kneel(); this.play('wake', WAKE.secs, WAKE.keys); e.cool = max(e.cool, WAKE.secs - 0.2); }
      else if (this.move === 'alone') this.play('stand', 9e9, {});
      if (!e.angry && e.hp < e.maxHp * e.def.angry && this.move !== 'wake' && this.move !== 'stuck') { e.angry = true; e.cool = max(e.cool, SHOW.secs); this.play('show', SHOW.secs, SHOW.keys); }
      if (this.move === 'wake') { this.plates.ready(this.home.x, this.home.z, 0.8); free = this.t > 0.9; if (this.now(0.35)) this.crumbs(8, 0.3); if (this.now(WAKE.up)) this.say('wake'); if (this.t < 1.2) { this.turnTo(you, 6, dt); this.kneel(); } if (this.now(WAKE.knock)) this.pound(1); }
      if (this.move === 'show') { free = false; this.show(you); }
      if (this.move === 'stuck') { free = false; this.stuck(); if (!e.angry && e.hp < e.maxHp * e.def.angry) e.cool = max(e.cool, 0.1); }   // (hurt enough to change: that comes before its next attack)
      if (this.t > this.secs) this.play('stand', 9e9, {});
      if (this.move === 'stand') {
        this.turnTo(you, 5, dt);
        // between attacks it keeps you a hammer's length and a bit away: little runs, side on when you're where it wants you
        const go = this.far > 0.46 ? 1 : this.far < 0.27 ? -0.8 : 0, v = STROLL * (e.angry ? 1.5 : 1), side = go ? 0 : sin(this.clock * 0.9) > 0 ? 0.5 : -0.5, x = this.x, z = this.z;
        this.speed = v * go; if (abs(wrap(you - this.yaw)) < 0.7) this.goTo(x + (sin(you) * go + cos(you) * side) * v * dt, z + (cos(you) * go - sin(you) * side) * v * dt); if (this.x === x && this.z === z) this.speed = 0;
      }
    }
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - exp(-10 * dt));
    this.sick += ((e.angry ? 1 : this.met ? 0.8 : 0.85) - this.sick) * (1 - exp(-3 * dt));
    this.shine(dt); this.plates.update(dt); this.walk(dt, free); this.draw(dt, you);
  }
  // which attack, by where you are (elites.js asks, then calls begin): every third the double strike; within its lanes the jabs,
  // but never twice running; else it lifts the salt under you
  pick() {
    const f = this.force, S = this.e.def.skills; this.force = null; if (f) { this.count++; return this.did = f; }
    if (this.count++ % 3 === 2) return this.did = 'twice';
    return this.did = this.far < FRONT + S.jabs.length * 0.75 && this.did !== 'jabs' ? 'jabs' : 'lift';
  }
  begin(name) { this.round = 0; this.marks = []; this.aim = null; this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e; e.clearTele(); e.state = 'idle'; e.locked = false; this.marks = [];
    if (this.move !== 'twice') { e.cool = S[this.move].rest; this.play('stand', 9e9, {}); return; }
    e.cool = e.angry ? S.twice.angryStuck : S.twice.stuck;             // the opening: a hammer deep in the salt
    this.play('stuck', e.cool, stuckKeys(e.cool, ARMS[this.hammer]));
  }
  cancel() { this.marks = []; this.lights.length = 0; this.aim = null; this.play('stand', 9e9, {}); }   // you left its ground (its Warnings are gone with e.tele)

  // nobody about: it goes back to its spot, settles down on the salt and knocks at its cracks
  alone(dt) {
    const d = hypot(this.x, this.z);
    if (d > 0.012) {
      if (this.move !== 'stand') this.play('stand', 9e9, {}); const a = atan2(-this.x, -this.z); this.turnTo(a, 4, dt);
      if (abs(wrap(a - this.yaw)) < 0.7) { this.speed = min(STROLL, d / max(dt, 1e-4)); const k = max(0, d - STROLL * dt) / d; this.x *= k; this.z *= k; } return;
    }
    this.x = this.z = 0; this.turnTo(this.face, 2, dt);
    if (this.move !== 'alone') this.play('alone', ALONE.secs, ALONE.keys);
    if (this.t >= this.secs) this.t -= this.secs;
    if (this.t < 0.7 || (this.t > 3 && this.t < 4.4)) this.kneel();
    if (this.near) ALONE.taps.forEach((at, i) => { if (!this.now(at)) return; const H = this.model.hits[i < 2 ? 1 : 0]; sfx.saltTap(); this.dust(H.x, H.z, 1); });
  }
  // the change: arms wide, painted eyes out, and the salt off its back in three heaves
  show(you) {
    this.turnTo(you, 5, this.dt); this.rage = smooth(0.2, 1.4, this.t); if (this.t < 1.9) this.kneel();
    if (this.now(SHOW.open)) { this.say('angry'); juice.feel('impact'); this.quake(this.x, this.z, 1); }
    SHOW.sheds.forEach((at, i) => { if (this.now(at)) { sfx.saltShed(); this.crumbs(14, 0.6); this.saltTo = 1 - (i + 1) / 3; } });
    this.salt = max(this.saltTo, this.salt - this.dt * 1.6);
    if (this.now(SHOW.slam)) this.pound(1.8);
  }
  // a hammer in the salt: it heaves at it, three times, and it comes free at the end
  stuck() {
    const s = this.secs, H = this.model.hits[this.hammer];
    TUGS(s).forEach((at, i) => {
      if (!this.now(at)) return; const last = i === 2; if (last) sfx.saltFree(); else sfx.saltStuck();
      this.dust(H.x, H.z, last ? 9 : 4); this.bounce(1.5); if (last) this.quake(H.x, H.z, 0.8);
      for (const f of SETS[i % 2]) { this.wants(f, _a); this.step(f, _a.x - sin(this.yaw) * 0.012, _a.z - cos(this.yaw) * 0.012, 0.13, 0.01); }   // (its legs scrabble)
    });
  }

  // ---- the attacks' pieces
  get color() { return this.hue ||= hostile('saltwright'); }
  tele(shape) { return (this.teles ||= {})[shape] ||= new TeleMaterial(this.color, shape); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) {
    const O = this.owner, at = this.spot(x, z, _w, 0.003), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume);
    v.rotation.y = yaw; this.e.tele.push(v);
    return [f, v];
  }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { if (w) this.owner.dropTele(this.e, w); }
  place(w, x, z, yaw) { const at = this.spot(x, z, _w, 0.003); for (const m of w) { m.position.copy(at); m.rotation.y = yaw; } }
  quake(x, z, k) { const W = this.jungle.weave; W.pulse(this.home.x + x, this.home.z + z, k); W.spot(W.press, this.home.x + x, this.home.z + z, 0.08 + 0.05 * k, 1); }
  dust(x, z, n, size = 0.004, speed = 0.45) { const p = this.spot(x, z, _b, 0.01); this.owner.fx.burst(p, LOOK.list('saltwright-chips', ['#d9e2ea', '#9fb0c0', '#5f6e80']), n, size, speed, p.y - 0.01); _hot.copy(this.powder ||= new THREE.Color(LOOK.color('saltwright-dust', '#5f6b78'))); for (let i = 0; i < 3; i++) this.owner.fx.glow.emit(p, _hot, 0.03 + n * 0.003, 0.07 + n * 0.006, 0.4, 0.14, _c.set((Math.random() - 0.5) * speed * 0.5, 0.05, (Math.random() - 0.5) * speed * 0.5), 2); }
  // pieces of the salt on its back
  crumbs(n, speed) { const p = _b.copy(this.model.backAt); this.owner.fx.burst(p, LOOK.list('saltwright-chips', ['#d9e2ea', '#9fb0c0', '#5f6e80']), n, 0.006, speed, this.home.y - 0.02); }
  streak(p, vx, vz, size = 0.012) { this.owner.fx.glow.emit(p, _hot.copy(this.color), size, size * 0.3, 0.2, 0.9, _c.set(vx, 0.12, vz), 0.5); }
  bounce(k) { this.jigV += k; }
  struck(dmg, from, push, launch) {
    const O = this.owner, P = this.P, c = _b.copy(P).setY(P.y + this.jelly.height * 0.5);
    this.hit(dmg, 'saltwright', from);
    if (launch) { _dir.copy(P).sub(from).setY(0); if (_dir.lengthSq() < 1e-6) _dir.set(sin(this.yaw), 0, cos(this.yaw)); bus.emit('knockback', { targetId: PLAYER, dir: _dir.clone().normalize(), force: push, launch }); } else this.knock(from, push);
    O.fx.impact(c, this.color, 0.034, 14); O.fx.burst(c, LOOK.list('saltwright-chips', ['#d9e2ea']), 5, 0.0035, 0.3, P.y);
  }
  // both fists on the salt
  pound(k) { for (const H of this.model.hits) this.dust(H.x, H.z, 5); sfx.saltPound(); juice.feel(k > 1.5 ? 'impact-big' : 'impact'); this.bounce(2 * k); this.front(FRONT + 0.06); this.quake(_s.x, _s.z, k); }
  // a hammer comes down on (x, z): chips, a scar, cracks running out from it in its own colour
  crack(x, z, k) {
    const O = this.owner, c = this.spot(x, z, _a, 0.015); O.fx.impact(c, this.color, 0.036 * k, round(14 * k)); this.dust(x, z, round(9 * k), 0.005, 0.55 * k); O.fx.splat(this.spot(x, z), LOOK.color('saltwright-scar', '#141a24'), 0.035 * k, 'dust');
    for (let i = 0, n = round(7 * k), a0 = Math.random() * TAU; i < n; i++) { const a = a0 + i / n * TAU; this.streak(this.spot(x + sin(a) * 0.04, z + cos(a) * 0.04, _w, 0.012), sin(a) * 1.1 * k, cos(a) * 1.1 * k, 0.014); }
    this.quake(x, z, 1.1 * k); this.bounce(3 * k);
  }
  // light running through the cracks from its fists to a plate: a crooked line of sparks, there when the plate begins to fill
  shine(dt) {
    for (let i = this.lights.length - 1; i >= 0; i--) {
      const L = this.lights[i], n = 5; const was = L.t; L.t += dt;
      for (let k = 0; k < n; k++) { const u = (was + dt * (k + Math.random()) / n) / L.secs; if (u > 1) break; const w = 0.035 * sin(u * 9 + L.w) * sin(u * PI), l = L.l; this.owner.fx.glow.emit(this.spot(mix(L.x, L.X, u) + L.nz * w, mix(L.z, L.Z, u) - L.nx * w, _w, 0.006), _hot.copy(this.color), 0.014, 0.004, 0.32, 0.9, _c.set(0, 0.03, 0), 0.4); if (l < 0.02) break; }
      if (L.t >= L.secs) this.lights.splice(i, 1);
    }
  }

  // Jabs: blow after blow, one arm and then the other, each down a lane of its own at where you are as its aim locks. Angry: both
  // arms at once, the second lane ahead of you, so that you slip between the two if you keep going (or beside you, if you're going nowhere)
  jabsStart(S) {
    const angry = this.e.angry, n = angry ? S.angryBlows : S.blows, every = angry ? S.angryEvery : S.every, K = { cl: [[0, 0]], cr: [[0, 0]], hot: [[0, 0]], ahead: [[0, 0]], squash: [[0, 0]], hp: [[0, 0]], rear: [[0, 0.35], [S.windup * 0.6, 0.6]], scan: [[0, 0]], feel: [[0, 0]], fan: [[0, 0.2]], roll: [[0, 0]], bend: [[0, 0]] };
    for (let i = 0; i < n; i++) {
      const h = S.windup + i * every, s = i % 2 ? -1 : 1; this.marks.push({ h, from: i ? h - every + 0.03 : 0, arm: i % 2, w: [], yaws: [] });
      for (const a of angry ? [0, 1] : [i % 2]) blow(K[ARMS[a]], h, min(0.3, every * 0.7), 0.07, min(0.2, every * 0.4));
      K.hot.push([h - 0.2, 0.3], [h - 0.03, 1], [h + 0.08, 0.1]); K.ahead.push([h - 0.08, -0.014], [h, 0.03, 'out'], [h + 0.16, 0]); K.squash.push([h - 0.08, 0.12], [h, -0.14, 'out'], [h + 0.12, 0.05]); K.hp.push([h - 0.08, 0.1], [h, -0.12, 'out'], [h + 0.16, 0]);
      if (!angry) { K.roll.push([h - 0.08, 0.07 * s], [h, -0.09 * s, 'out'], [h + 0.16, 0]); K.bend.push([h - 0.08, 0.12 * s], [h, -0.16 * s, 'out'], [h + 0.18, 0]); } K.fan.push([h - 0.02, 0.2], [h + 0.03, 0.9, 'out'], [h + 0.2, 0.3]);
    }
    this.play('jabs', S.windup + (n - 1) * every + S.settle, K); sfx.saltCock();
  }
  jabs(S) {
    const t = this.t, angry = this.e.angry, every = angry ? S.angryEvery : S.every;
    // it comes on between blows
    const M = this.marks.find((m) => t < m.h); if (this.far > 0.3 && M && M.h - t > every * 0.4) { const v = S.press; this.speed = v; if (!this.goTo(this.x + sin(this.yaw) * v * this.dt, this.z + cos(this.yaw) * v * this.dt)) this.speed = 0; }
    for (const m of this.marks) {
      if (m.done || t < m.from) continue;
      const lock = m.h - (m.h - m.from) * (1 - S.lock), n = angry ? 2 : 1;
      if (t < lock || !m.yaws.length) {
        const at = atan2(this.px - this.x, this.pz - this.z), off = (this.vx * cos(at) - this.vz * sin(at)) * (m.h - lock) * S.lead / max(this.far, 0.1);   // how far round it you'll be when the blow lands, lead= times over: swim on and you're between the two
        this.turnTo(at, 14, this.dt, TURN * 3); const best = clamp(wrap(at - this.yaw), -0.6, 0.6) + this.yaw;
        m.yaws[0] = best; if (n > 1) m.yaws[1] = best + (abs(off) > S.apart * 0.6 ? clamp(off, -1.2, 1.2) : S.apart * (m.arm ? -1 : 1));
        m.x = this.x; m.z = this.z;
      }
      for (let i = 0; i < n; i++) {
        const a = m.yaws[i], x = m.x + sin(a) * S.start, z = m.z + cos(a) * S.start;
        if (t < m.h - 1e-7) { m.w[i] ||= this.warn('lane', x, z, this.owner.stripGeo, this.tele('strip'), _a.set(S.width, 1, S.length), _c.set(S.width, S.height, S.length), a); this.place(m.w[i], x, z, a); this.fill(m.w[i], (t - m.from) / (m.h - m.from)); }
      }
      // its hammer goes down the lane that's on its own side
      if (this.now(m.h - 0.12)) { const two = n > 1 && wrap(m.yaws[0] - m.yaws[1]) < 0; m.yaws.forEach((a, i) => this.aimFist(n > 1 ? (two ? 1 - i : i) : m.arm, this.x + sin(a) * REACH, this.z + cos(a) * REACH, 0.045)); if (this.near) sfx.saltJab(0.12); }
      if (!this.now(m.h)) continue;
      m.done = true; let caught = false;
      for (let i = 0; i < n; i++) {
        this.drop(m.w[i]); const a = m.yaws[i], dx = sin(a), dz = cos(a), from = this.spot(m.x + dx * S.start, m.z + dz * S.start, new THREE.Vector3()), O = this.owner;
        if (!caught && laneHits(from, _dir.set(dx, 0, dz), S.length, S.width, S.height, this.P, this.jelly)) { caught = true; this.struck(S.dmg, from, S.knock); }
        // the crack of it runs on down the lane
        O.fx.impact(this.spot(m.x + dx * REACH, m.z + dz * REACH, _w, 0.045), this.color, 0.03, 10);
        for (let k = 0; k < 7; k++) { const d = S.start + S.length * (0.2 + 0.12 * k); this.streak(this.spot(m.x + dx * d, m.z + dz * d, _w, 0.03), dx * 1.6, dz * 1.6, 0.017 - k * 0.0012); }
        this.dust(m.x + dx * (S.start + S.length * 0.92), m.z + dz * (S.start + S.length * 0.92), 4, 0.004, 0.4); this.quake(m.x + dx * 0.4, m.z + dz * 0.4, 0.7);
      }
      juice.feel('impact'); this.bounce(1.5); if (this.marks.some((q) => !q.done)) sfx.saltCock();
    }
    return t >= this.secs;
  }

  // Lift: it rears and brings both fists down; light runs through the cracks to the plate under you, and up it goes. Then again
  liftStart(S) {
    const n = S.lifts, K = { cl: [[0, 0]], cr: [[0, 0]], hot: [[0, 0]], rear: [[0, 0.35]], y: [[0, STANDING]], squash: [[0, 0]], hp: [[0, 0]], scan: [[0, 0]], fan: [[0, 0.3]], curl: [[0, 0]], feel: [[0, 0.2]] };
    for (let i = 0; i < n; i++) {
      const h = S.windup + i * S.every, d = i ? S.every * 0.7 : S.windup * 0.9; this.marks.push({ h, at: h + S.fuse, plates: [] });
      for (const c of ARMS) blow(K[c], h, d, 0.1, min(0.2, S.every * 0.35));
      K.rear.push([h - 0.1, 0.95, 'out'], [h - 0.045, 0.95], [h, 0.12, 'in'], [h + 0.12, 0.15]); K.y.push([h - 0.08, STANDING + 0.014, 'out'], [h, STANDING - 0.01, 'in'], [h + 0.15, STANDING]); K.squash.push([h - 0.05, -0.15], [h + 0.03, 0.35, 'out'], [h + 0.15, 0]);
      K.hp.push([h - 0.1, 0.3], [h, -0.3, 'in'], [h + 0.2, 0]); K.curl.push([h - 0.1, 0.25], [h, -0.45, 'out'], [h + 0.25, 0]); K.fan.push([h, 0.3], [h + 0.05, 1, 'out'], [h + 0.3, 0.4]); K.hot.push([h - 0.15, 0.5], [h, 1], [h + 0.15, 0.2]);
    }
    this.play('lift', S.windup + (n - 1) * S.every + S.fuse + S.settle, K); sfx.saltCock();
  }
  lift(S) {
    const t = this.t; this.turnTo(atan2(this.px - this.x, this.pz - this.z), 5, this.dt); this.kneel();
    for (const m of this.marks) {
      if (this.now(m.h)) {
        this.pound(1); if (this.near) sfx.saltRun(S.fuse);
        const from = this.front(FRONT + 0.06), X = this.px, Z = this.pz, v = hypot(this.vx, this.vz), up = this.marks.flatMap((q) => q.plates.map((p) => p.o));
        const first = this.plateAt(X, Z, up); if (first !== null) m.plates.push({ o: first });
        // angry: the next one too, on the way you're going, or the side away from its fists
        if (this.e.angry && first !== null) { const a = v > 0.08 ? atan2(this.vx, this.vz) : atan2(X - from.x, Z - from.z) + (this.marks.indexOf(m) % 2 ? 1.6 : -1.6), C = this.plates.outline(first), o = this.plateAt(C.x - this.home.x + sin(a) * (C.r + 0.05), C.z - this.home.z + cos(a) * (C.r + 0.05), [...up, first]); if (o !== null) m.plates.push({ o }); }
        for (const p of m.plates) {
          const q = p.q = this.plates.outline(p.o), x = q.x - this.home.x, z = q.z - this.home.z, l = hypot(x - from.x, z - from.z) || 1;
          p.w = this.warn('disc', x, z, this.plates.cover(p.o), this.tele('plate'), _a.set(1, 1, 1), _c.set(q.r, S.height, q.r));
          this.lights.push({ x: from.x, z: from.z, X: x, Z: z, nx: (x - from.x) / l, nz: (z - from.z) / l, l, w: Math.random() * 6, t: 0, secs: S.run });
        }
      }
      if (t >= m.h && t < m.at - 1e-7) for (const p of m.plates) this.fill(p.w, (t - m.h) / S.fuse);
      if (!this.now(m.at)) continue;
      let caught = false;
      for (const p of m.plates) {
        const q = p.q, x = q.x - this.home.x, z = q.z - this.home.z, c = this.spot(x, z, new THREE.Vector3(), 0.01), O = this.owner; this.drop(p.w); p.w = null;
        const on = this.plates.hits(p.o, this.P, this.jelly, S.height); this.plates.kick(p.o, S.up, S.air);
        if (on && !caught) { caught = true; this.struck(S.dmg, c, S.knock, S.launch); }
        for (let i = 0; i < 10; i++) { const [a, b] = q.points[(i * 7) % q.points.length]; this.streak(_w.set(a, this.jungle.land.at(a, b) + 0.015, b), (a - q.x) * 3, (b - q.z) * 3, 0.014); }
        O.fx.impact(c, this.color, 0.035, 12); this.dust(x, z, 8); this.quake(x, z, 1.4);
        m.down = t + S.air; m.fell = m.fell || [x, z];
      }
      if (m.plates.length) { if (this.near) sfx.saltLift(); juice.feel('impact-big'); }
    }
    for (const m of this.marks) if (m.down && this.now(m.down)) { if (this.near) sfx.saltFall(); this.dust(m.fell[0], m.fell[1], 8); juice.feel('hit'); }
    return t >= this.secs;
  }
  // the plate at (x, z), or the nearest one to it that isn't in `not` (one it has just marked is on its way up, or down)
  plateAt(x, z, not) {
    for (let d = 0; d < 0.5; d += 0.06) for (let i = 0; i < (d ? 10 : 1); i++) { const a = i / 10 * TAU + d * 9, X = this.home.x + x + sin(a) * d, Z = this.home.z + z + cos(a) * d, o = this.plates.under(X, Z); if (!not.includes(o) && abs(this.jungle.land.at(X, Z) - this.home.y) < 0.2) return o; }
    return null;
  }

  // The double strike: a circle on you till it locks; it darts in, and one hammer lands in the middle of it; the same circle, wider,
  // fills again, and the other lands there, harder. After the last one that hammer is stuck. Angry: it does it all in a second place first
  twiceStart(S) {
    const angry = this.e.angry, w = (angry ? S.angryWindup : S.windup) * (this.round ? S.again : 1), h = w, g = w + S.second, last = this.round + 1 >= (angry ? S.angryDoubles : S.doubles), end = last ? g + 0.08 : g + S.settle;
    this.when = { w, h, g }; this.last = last; this.aim = null; this.hammer = this.round % 2; const c = ARMS[1 - this.hammer], d = ARMS[this.hammer], K = { cl: [[0, 0]], cr: [[0, 0]] };
    // the first arm is cocked all the way through its wind-up, for all to see; the second while the first is still down
    K[c].push([w * 0.45, -1, 'out'], [h - 0.05, -1], [h, 1, 'in'], [h + 0.1, 1], [h + 0.32, 0]);
    K[d].push([h - 0.02, 0], [h + S.second * 0.45, -1, 'out'], [g - 0.05, -1], [g, 1, 'in'], ...(last ? [] : [[g + 0.12, 1], [end, 0]]));
    this.play('twice', end, { ...K, look: [[0, 1], [g, 0.6]], scan: [[0, 0]], hot: [[0, 0.1], [h - 0.05, 0.9], [h + 0.06, 0.4], [g - 0.05, 1.2], [g + 0.1, 0]], fuss: [[0, 0]], feel: [[0, 0.8], [w * 0.5, 0]],
      rear: [[0, 0.35], [w * 0.45, 0.75, 'out'], [h - 0.05, 0.7], [h, 0.15, 'in'], [h + 0.1, 0.15], [h + S.second * 0.5, 1, 'out'], [g - 0.06, 1], [g, 0, 'in'], [end, last ? 0 : 0.3]], y: [[0, STANDING], [w * 0.4, STANDING - 0.014], [h - 0.06, STANDING + 0.006], [h, STANDING - 0.01, 'in'], [h + S.second * 0.5, STANDING + 0.014, 'out'], [g, STANDING - 0.014, 'in'], [end, STANDING - 0.01]],
      squash: [[0, 0], [w * 0.4, 0.2], [h - 0.1, -0.2], [h + 0.02, 0.3, 'out'], [h + 0.18, -0.05], [g - 0.05, -0.2], [g + 0.02, 0.45, 'out'], [end, 0.2]], hp: [[0, 0], [w * 0.45, 0.2], [h, -0.3, 'in'], [h + S.second * 0.5, 0.3, 'out'], [g, -0.4, 'in']], curl: [[w * 0.4, 0.15], [h, -0.3, 'out'], [h + S.second * 0.5, 0.25], [g, -0.6, 'out'], [end, -0.2]], fan: [[0, 0.2], [h, 0.9, 'out'], [h + 0.2, 0.3], [g, 1, 'out']] });
    sfx.saltCock();
  }
  twice(S) {
    const t = this.t, { h, g } = this.when, lock = h * S.lock;
    if (!this.aim) {                                                   // the circle stays on you, as far as it could go
      const x = this.px, z = this.pz, a = this.far < 0.03 ? this.yaw : atan2(x - this.x, z - this.z), far = this.far, run = far > LAND ? this.runway(sin(a), cos(a), min(S.dart, far - LAND)) : 0, back = far < LAND ? this.runway(-sin(a), -cos(a), LAND - far) : 0;
      const d = far > LAND ? min(far, run + LAND) : far; this.turnTo(a, 7, this.dt, TURN * 2);
      const cx = this.x + sin(a) * d, cz = this.z + cos(a) * d, way = run - back;
      if (!this.marks[0]) this.marks[0] = { w: this.warn('dome', cx, cz, this.owner.flat, this.tele('circle'), _a.setScalar(S.radius), _c.setScalar(S.radius)) };
      this.place(this.marks[0].w, cx, cz, 0);
      if (t >= lock) { this.aim = { x: cx, z: cz, a, sx: this.x, sz: this.z, ex: this.x + sin(a) * way, ez: this.z + cos(a) * way, yaw: this.yaw }; for (const i of [0, 1]) this.aimFist(i, cx, cz); if (abs(way) > 0.1) this.dust(this.x - sin(a) * 0.1, this.z - cos(a) * 0.1, 5); }
    }
    const A = this.aim, M = this.marks;
    if (A) {                                                           // darting in: it is there just before its hammer is
      const k = smooth(lock, h - 0.07, t), x = mix(A.sx, A.ex, k), z = mix(A.sz, A.ez, k), l = 1 - exp(-28 * this.dt); this.speed = hypot(x - this.x, z - this.z) / max(this.dt, 1e-4); this.x = x; this.z = z; this.yaw += wrap(A.a - this.yaw) * (1 - exp(-16 * this.dt));
      if (k < 1) for (const f of this.feet) { this.wants(f.i, _a); f.x += (_a.x - f.x) * l; f.z += (_a.z - f.z) * l; f.t = 1; f.up = min(0.014, this.speed * 0.02) * abs(sin(t * 34 + (SETS[0].includes(f.i) ? 0 : PI / 2))); } else for (const f of this.feet) if (f.t >= 1) { if (f.up) f.up = 0; this.wants(f.i, _a); if (hypot(_a.x - f.x, _a.z - f.z) > 0.025) this.step(f.i, _a.x, _a.z, 0.12, 0.01); }
    }
    if (M[0].w) this.fill(M[0].w, t / h);
    const land = (r, dmg, push, k) => { const c = this.spot(A.x, A.z, new THREE.Vector3()); this.drop(M[M.length - 1].w); M[M.length - 1].w = null; sfx.saltCrack(k); juice.feel('impact-big'); if (blastHits(c, r, this.P, this.jelly)) this.struck(dmg, c, push); this.crack(A.x, A.z, k); };
    if (this.now(h)) {
      land(S.radius, S.dmg, S.knock, 1);
      const R = S.radius * S.grow; M.push({ w: this.warn('dome', A.x, A.z, this.owner.flat, this.tele('circle'), _a.setScalar(R), _c.setScalar(R)) });
    }
    if (M[1]?.w) this.fill(M[1].w, (t - h) / S.second);
    if (this.now(g)) land(S.radius * S.grow, S.dmg2, S.knock * 1.3, 1.6);
    if (t < this.secs) return false;
    if (this.last) return true;
    this.round++; this.marks = []; this.twiceStart(S); return false;
  }

  // ---- beaten: it isn't broken, it's well
  beaten() { this.marks = []; this.lights.length = 0; this.healed = true; this.salt0 = this.salt; this.play('heal', HEAL.secs, HEAL.keys); }
  // for the rest of the run (elites.js decor): it lives on its high ground (saltwright-life.js)
  after(dt, P, quiet) {
    const you = this.sense(dt, P, quiet), yaw0 = this.yaw; this.jelly ||= { height: 0.1 };
    let free = true;
    if (this.move === 'heal') {
      free = this.t > HEAL.up + 0.3;
      const u = clamp((this.t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]), 0, 1); this.line = u > 0 ? mix(-0.02, 1.15, u) : -1; this.salt = this.salt0 * (1 - u); this.rage = max(0, this.rage - dt);
      if (this.now(HEAL.rise[0])) sfx.saltHeal();
      if (this.now(HEAL.rise[1])) this.quake(this.x, this.z, 1.6);
      if (this.t >= HEAL.rise[1]) { this.sick = 0; this.line = -1; this.rage = 0; }
      if (this.now(HEAL.up)) { this.bounce(2); this.dust(this.x, this.z, 6); }
      if (this.now(HEAL.call)) this.say('well');
      if (this.t > HEAL.up) this.turnTo(you, 2, dt);
      if (this.t >= HEAL.secs) this.life.start();
    } else free = this.life.update(dt, you);
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - exp(-10 * dt));
    this.plates.update(dt); this.walk(dt, free); this.draw(dt, you);
  }

  // ---- what it's doing now, onto the model
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0 : 1, F = this.feet;
    for (const q of CH) { const v = K[q] ? read(K[q], t) : STAND[q]; O[q] = B[q] = this.from[q] + (v - this.from[q]) * k; }
    // its body rides on its legs: a little up as three swing through, off the side that's up, leaning into a turn
    const upL = F[0].up + F[2].up + F[4].up, upR = F[1].up + F[3].up + F[5].up;
    O.y += 0.12 * (upL + upR) * calm; O.roll += (1.1 * (upR - upL) - clamp(this.turning, -3, 3) * 0.025) * calm; O.pitch += 0.8 * (F[0].up + F[1].up - F[4].up - F[5].up) * calm;
    if (this.move === 'stand') { O.scan = 0.15 + 0.6 * smooth(0.7, 1, sin(c * 0.9)); O.fuss += 0.5 * smooth(0.3, 0.9, sin(c * 1.7)); O.htilt += 0.12 * sin(c * 0.8) * calm; O.rear += 0.08 * sin(c * 1.1) * calm; O.feel += 0.25 * sin(c * 0.6); }
    const j = min(dt, 0.04); this.jigV += (-150 * this.jig - 10 * this.jigV) * j; this.jig += this.jigV * j; O.squash += clamp(this.jig * 0.05, -0.3, 0.3) * calm;
    const pop = e?.dead ? 0 : e?.hitPop || 0, alive = e?.dead ? 0 : 1; O.roll += (e?.flinch || 0) * 0.4 * alive; O.pitch += (e?.tilt || 0) * 0.3 * alive; O.squash += pop * 0.2; O.fan += pop * 0.4;
    if (pop > 0.9 && (this.hurtAt ?? -9) < c - 0.25 && this.near) { this.hurtAt = c; sfx.saltHurt(); }
    this.voice += dt; if (this.voice < 1) O.fuss = max(O.fuss, smooth(0.02, 0.12, this.voice) * smooth(1, 0.5, this.voice));
    const want = clamp(wrap(toward - this.yaw), -1.1, 1.1) * O.look; this.gaze += (want - this.gaze) * (1 - exp(-6 * dt)); O.hyaw += this.gaze;
    O.yaw = this.yaw; O.x = this.x + sin(this.yaw) * O.ahead + cos(this.yaw) * O.aside; O.z = this.z + cos(this.yaw) * O.ahead - sin(this.yaw) * O.aside;
    for (const q in M.pose) M.pose[q] = O[q];
    M.look.copy(this.P || this.home).y += 0.05; M.sick = this.sick; M.line = this.line; M.hope = this.healed ? 1 : this.met ? 0.2 : 0.1; M.rage = this.rage; M.salt = this.salt;
    M.uniforms.uFlash.value = pop * LOOK.num('saltwright-flash', 0.14); M.uniforms.uGround.value = this.home.y;
    this.owed += dt; if (this.far > 2.6 && e?.state !== 'windup' && ++this.skip % 4) return;
    M.update(this.owed); this.owed = 0;
  }
}
