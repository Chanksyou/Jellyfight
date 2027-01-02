// The Loomwalker's fight: the jungle's third Elite of its own (its body: src/loomwalker-model.js; its numbers: content/elites.kdl).
//
// It keeps the Weave's threads, the lines that carry the pools' light to the Heartroots. The sickness in its root has
// soured them, and it guards them on its high ground; the jelly's light running along them is a fault to be got rid of.
// It walks like a harvestman: its body glides and bounces on six long legs that each step when they must, its feelers
// (legs II) tapping the ground ahead, and when it is alarmed it bobs. What it does depends on where you are (`pick`):
//   spear  it rears up on its back legs and drives its two front legs into the ground where you are, two circles.
//          They stick there for stuck= s while it tugs them free: your moment to hit it (one at least every third attack)
//   snap   close in front: it folds down on its legs and pounces, fangs first, a wedge, snaps= times
//   pluck  you are on one of its threads: it hooks it with a front leg, draws it up taut and lets go; the whole thread
//          whips up into a ringing wall
//   tune   further off, and now and then: it taps its threads one after another, a beat each, and leaves two out: those are
//          silent, and stay dark. A strip lights along each it tapped, and then those all swing at once, higher than you can jump. Be off the strips
// Under angry= of its Health it frenzies: it bobs and rasps, spears angryStrikes= times in a row (stuck angryStuck= s),
// snaps angrySnaps= times, plucks twice, and plays a Tune more. Beaten, it heals, and for the rest of the run lives as a
// well harvestman does (src/loomwalker-life.js): strolls, grooms, taps about, mends and plucks its threads, rests.
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over STAND, blended in from
// whatever it was doing; the legs step by themselves (`walk`), an attack holds the ones it uses (`hold`), and the body
// rides on springs over them (`draw`).
import * as THREE from 'three';
import { LoomwalkerModel, REST, LEGS, FEELERS, WALKERS, THREADS } from './loomwalker-model.js';
import { smooth } from './lampback-model.js';
import { TeleMaterial, hostile, laneHits, blastHits, coneHits } from './vfx.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { IS_TOUCH } from './touch.js';
import { Life } from './loomwalker-life.js';
import { onBeat } from './on-beat.js';
import { SilkMaterial } from './loomwalker-silk.js';

const { sin, cos, hypot, atan2, abs, PI, max, min, sign, exp, floor } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a));
const STAND = { ...REST, ahead: 0, aside: 0, splay: 1, fold: 0, feel: 0, look: 1 }, CH = Object.keys(STAND);   // ahead, aside: the body off its feet; splay: its stance wider; fold: legs drawn in; feel: feelers raised
const HIGH = REST.y, ROAM = 0.42, STROLL = 0.17, TURN = 2.2;   // its height standing; how far from its spot it walks; how fast it walks (m/s) and turns (rad/s)
const SET = { 0: 0, 5: 0, 6: 0, 1: 1, 4: 1, 7: 1 };                 // its two sets of three walking legs
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3(), _dir = new THREE.Vector3(), _hot = new THREE.Color();
const hash = (n) => { const v = sin(n * 127.1 + 311.7) * 43758.5453; return v - floor(v); };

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
// startled: it rises tall on its legs, feelers up, bobs hard and chitters
const STARTLE = { secs: 1.6, keys: { y: [[0, HIGH], [0.2, 0.19, 'out'], [1.2, 0.18], [1.6, HIGH]], feel: [[0, 0], [0.2, 1, 'back'], [1.2, 0.8], [1.6, 0.3]], palp: [[0, 0], [0.3, 1, 'back'], [1.4, 0.6]], eye: [[0, 1], [0.2, 1.8, 'out'], [1.6, 1.3]], abd: [[0, 0], [0.3, 0.6], [1.6, 0.2]] } };
// frenzy: the sickness takes it; it bobs, rasps, throws its feelers about and stamps
const FRENZY = { secs: 2.2, cry: 0.35, keys: { y: [[0, HIGH], [0.3, 0.1, 'in'], [0.5, 0.2, 'back'], [1.8, 0.17], [2.2, HIGH]], feel: [[0, 0.3], [0.4, 1.2, 'back'], [1.0, 0.4], [1.4, 1.1], [2.2, 0.5]], palp: [[0, 0.5], [0.35, 1.6, 'back'], [1.2, 1], [2.2, 0.7]], chel: [[0.3, 0], [0.4, 1], [1.4, 0.6], [2, 0]],
  abd: [[0, 0], [0.4, 1], [2.2, 0.4]], eye: [[0, 1.2], [0.35, 2, 'out'], [2.2, 1.6]], puff: [[0.3, 0], [0.5, 1], [2.2, 0.3]], splay: [[0, 1], [0.5, 1.12], [2.2, 1.05]] } };
// stuck: both front legs deep in the ground; it hangs off them, tugs, and pulls them free at the end
const stuckKeys = (s) => ({ y: [[0, 0.115], [0.18, 0.09, 'out'], [s - 0.3, 0.095], [s - 0.1, 0.165, 'back'], [s, HIGH]], pitch: [[0, -0.28], [0.2, -0.36], [s - 0.3, -0.3], [s - 0.1, 0.12], [s, 0]],
  ahead: [[0, 0.04], [s - 0.3, 0.03], [s, 0]], abd: [[0, 0.5], [s - 0.2, 0.4], [s, 0]], palp: [[0, 0.6], [s, 0.2]], feel: [[0, 0.6], [s - 0.4, 0.5], [s, 0.2]], eye: [[0, 0.7], [s - 0.3, 0.8], [s, 1.2]], chel: [[0, 0.3], [s, 0]] });
// healed: it sinks down flat, the light comes up its legs, then it rises and stretches
const HEAL = { secs: 6.2, rise: [0.8, 3.0], up: 3.3, call: 4.2, keys: { y: [[0, HIGH], [0.5, 0.06, 'out'], [3.3, 0.06], [4.0, 0.17, 'back'], [4.6, HIGH]], splay: [[0, 1], [0.5, 1.3], [3.3, 1.3], [4.2, 1]], feel: [[0, 0.5], [0.6, 0], [3.4, 0], [4.2, 1.2, 'back'], [5.4, 0.4]],
  eye: [[0, 1], [0.5, 0.2], [3.0, 0.2], [3.4, 1.6, 'out'], [6, 1.2]], palp: [[0, 0.5], [0.6, 0], [4.3, 0.8], [5.2, 0]], abd: [[0, 0], [0.6, -0.2], [3.4, -0.2], [4.2, 0.4], [5, 0]] } };

export class Loomwalker {
  // spec.jungle: the world it lives in (jungle.js makeStage)
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new LoomwalkerModel(this.jungle, this.home);
    this.pose = { ...STAND }; this.base = { ...STAND }; this.from = { ...STAND };
    this.feet = this.model.feet.map((f, i) => Object.assign(f, { i, t: 1, long: 1, x0: 0, z0: 0, x1: 0, z1: 0, u0: 0, high: 0, held: false, lands: null }));
    const ph = IS_TOUCH ? '-phone' : '', cam = (n, d) => LOOK.num(`loomwalker-camera-${n}${ph}`, d);
    this.camera = { distance: cam('distance', 0.8), pitch: cam('tilt', 0.68), ahead: cam('ahead', 0.24) }; this.below = 0.08;   // its fight view (elites.js `view`): in the player's own, its body was at the top edge of the screen
    this.reset();
  }
  reset() {
    Object.assign(this.base, STAND); this.x = this.z = 0; this.yaw = this.face; this.speed = 0; this.vel = 0; this.turning = 0;
    this.met = this.healed = false; this.voice = 9; this.sick = 0.85; this.line = -1; this.clock = 0; this.count = 0; this.since = 0; this.last = null; this.force = null;
    this.bob = 0; this.jig = this.jigV = 0; this.owed = this.skip = 0; this.fidget = 1.5; this.groom = 6; this.probes = [{ t: 9, d: 0, a: 0, f: 0.3 }, { t: 9, d: 0, a: 0, f: 0.3 }]; this.eager = 0; this.gust = 0; this.going = true; this.sway = { y: 0, v: 0 }; this.lastSet = 0; this.setAt = -9; this.life = null; this.stuck = null;
    this.sy = { y: HIGH, v: 0 }; this.sp = { y: 0, v: 0 }; this.sr = { y: 0, v: 0 }; this.stiff = 1;
    this.marks = []; this.tunes = []; this.cone = this.leap = null; this.lane = null; this.th = -1;
    for (const th of this.model.threads) { th.well = 0; th.hot = 0; th.lift = 0; th.ring = 0; }
    this.play('alone', 9e9, {});
    for (const f of this.feet) { this.wants(f.i, _a); f.x = _a.x; f.z = _a.z; f.t = f.long = 1; f.up = f.curl = 0; f.held = false; f.lands = null; f.landed = -9; }
    Object.assign(this.model.pose, this.base, { yaw: this.yaw }); this.model.t = 0; this.model.reset();
  }
  clearPrints() { for (const th of this.model.threads) { th.lift = 0; th.hot = 0; th.blur = 0; } }
  // the strips' shader and the swinging strings', built before play (elites.js warm)
  warm(at) {
    this.model.blurs.visible = !!at; this.warmed?.removeFromParent(); this.warmed = null; if (!at) return;
    const half = this.e.def.skills.tune.width / 2; this.strips ||= this.model.threads.map((_, i) => this.model.strip(i, half)); this.silk ||= new SilkMaterial(this.color, half); this.warmed = new THREE.Mesh(this.strips[0], this.silk); this.warmed.position.copy(at); this.model.holder.add(this.warmed);
  }
  dispose() { for (const g of this.strips || []) g.dispose(); this.model.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys) { Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.18; }
  now(at) { return this.t >= at - 1e-7 && this.t - this.dt < at - 1e-7; }   // (the frame it passes `at`: times like 0.25 land on a frame boundary, give or take a rounding)
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  keepIn(x, z, roam = ROAM) { const d = hypot(x, z), k = d > roam ? roam / d : 1; this.x = x * k; this.z = z * k; }
  turnTo(yaw, rate, dt, most = TURN * (this.e?.angry ? 1.5 : 1)) { const d = wrap(yaw - this.yaw), step = clamp(d * (1 - exp(-rate * dt)), -most * dt, most * dt); this.yaw += step; }
  say(mood) { this.voice = 0; if (this.near) sfx.loomCall(mood); }

  // ---- its legs: each tip stays where it was put until it steps
  wants(i, to, lead = this.vel * 0.24) {
    const [a, f] = LEGS[i].at, k = this.base.splay, y = this.yaw, vx = sin(this.heading ?? y), vz = cos(this.heading ?? y);
    return to.set(this.x + (cos(y) * a + sin(y) * f) * k + vx * lead, 0, this.z + (-sin(y) * a + cos(y) * f) * k + vz * lead);
  }
  step(i, x, z, long, high, lands = null, wait = 0) { const f = this.feet[i]; Object.assign(f, { x0: f.x, z0: f.z, x1: x, z1: z, u0: f.up, t: -wait / long, long, high, lands, held: false }); }
  // an attack holds a leg: its tip eases to (x, z), up off the ground, quick: how fast
  hold(i, x, z, up, quick = 14, curl = 0) {
    const f = this.feet[i], k = 1 - exp(-quick * this.dt);
    f.held = true; f.t = 1; f.lands = null; f.x += (x - f.x) * k; f.z += (z - f.z) * k; f.up += (up - f.up) * k; f.curl += (curl - f.curl) * k;
  }
  let(i) { const f = this.feet[i]; if (!f.held) return; f.held = false; this.wants(i, _a); this.step(i, _a.x, _a.z, 0.16, 0.025); }
  letAll() { for (const f of this.feet) this.let(f.i); }
  walk(dt, free) {
    let up = 0;
    for (const f of this.feet) {
      if (f.held) { up++; continue; }
      if (f.t >= 1) { f.curl *= exp(-8 * dt); continue; }
      up++;
      f.t = min(1, f.t + dt / f.long); if (f.t <= 0) continue;   // (its turn in the ripple hasn't come: it stays down)
      // picked up fast and curled under, swung round out wide of the body, then reached out and set down softly
      const k = smooth(0, 1, f.t), wx = (f.x0 + f.x1) / 2 - this.x, wz = (f.z0 + f.z1) / 2 - this.z, wide = 0.2 * min(0.1, hypot(f.x1 - f.x0, f.z1 - f.z0)) * sin(PI * k) / (hypot(wx, wz) || 1);
      f.x = mix(f.x0, f.x1, k) + wx * wide; f.z = mix(f.z0, f.z1, k) + wz * wide; f.up = f.u0 * (1 - k) + f.high * sin(PI * f.t ** 0.62); f.curl = 0.85 * sin(PI * min(1, f.t * 1.25));
      if (f.t >= 1) { f.up = 0; f.landed = this.clock; const done = f.lands; f.lands = null; if (done) done(); else if (this.near && !FEELERS.includes(f.i)) this.tread(f); }
    }
    this.feel(dt);
    if (!free) return;
    // two sets of three (0, 5, 6 and 1, 4, 7) take turns: a leg may go while the other set is all down, the set that
    // waited first; in a hurry all three of its set go, each when it must, standing it shifts one leg at a time
    const busy = [false, false];
    for (const i of WALKERS) if (this.feet[i].t < 1) busy[SET[i]] = true;
    let went = false;
    for (const g of [1 - this.lastSet, this.lastSet]) {
      if (busy[1 - g] || (busy[g] && (this.vel < 0.05 || this.clock - this.setAt > 0.07))) continue;   // (a set's legs leave within a moment of each other, then it's the other's turn)
      let best = -1, far = 0.024 + this.vel * 0.2;
      for (const i of WALKERS) {
        const f = this.feet[i]; if (SET[i] !== g || f.t < 1 || f.held || this.clock - f.landed < 0.05) continue;
        const d = this.wants(i, _a).distanceTo(_b.set(f.x, 0, f.z));
        if (d > far) { if (this.vel >= 0.05) this.go(i, d, 0.035 * (3 - (i >> 1))); else { far = d; best = i; } }
      }
      if (best >= 0) this.go(best, far);
      if (best >= 0 || this.feet.some((f) => f.t <= 0)) { if (!busy[g]) this.setAt = this.clock; this.lastSet = g; went = true; break; }
    }
    if (!went && !busy[0] && !busy[1] && (this.fidget -= dt) <= 0 && this.move !== 'stuck') {
      // standing, now and then it shifts one leg a little, as a real one never stands quite still
      const i = WALKERS[floor(hash(this.clock * 7) * 6)], f = this.feet[i];
      if (!f.held) { this.wants(i, _a); this.step(i, _a.x + (hash(this.clock) - 0.5) * 0.03, _a.z + (hash(this.clock + 1) - 0.5) * 0.03, 0.2, 0.022); }
      this.fidget = 1.4 + 2.4 * hash(this.clock * 3);
    }
  }
  // (walking, its back leg goes first, then the middle one, then the front: a ripple up each set)
  go(i, far, wait = 0) {
    const j = (hash(this.clock * 13 + i) - 0.5) * 0.012, long = clamp(0.26 - this.vel * 0.3, 0.16, 0.24) / (this.e?.angry ? 1.2 : 1);
    this.wants(i, _a, this.vel * (0.24 + long + wait)); this.step(i, _a.x + j, _a.z - j, long * (0.92 + 0.16 * hash(this.clock + i)), 0.032 + min(0.04, far * 0.45), null, wait);
    this.fidget = 1.2 + 2 * hash(this.clock);
  }
  // its feelers: each reaches out somewhere new ahead, taps the ground there two or three times, drags a little, and lifts
  // on to the next place, each in its own time (faster when it walks; `eager`: seconds more of that this frame)
  feel(dt) {
    const c = this.clock, raise = this.base.feel, go = dt * (1 + this.vel * 4) + this.eager, y = this.yaw; this.eager = 0;
    for (let q = 0; q < 2; q++) {
      const i = FEELERS[q], f = this.feet[i], p = this.probes[q], s = q ? 1 : -1; if (f.held) continue;
      const was = p.t; p.t += go;
      if (p.t >= p.d) {
        const r = (n) => hash(c * 5.3 + q * 17 + n);
        Object.assign(p, { t: 0, a0: p.a, f0: p.f, a: s * (0.05 + 0.75 * r(1)), f: 0.3 + 0.12 * r(2), swing: 0.28 + 0.25 * r(3), taps: 2 + floor(r(4) * 2), high: 0.04 + 0.05 * r(5), drag: (r(6) - 0.5) * 0.12 }); p.d = p.swing + p.taps * 0.15 + 0.1 + 0.35 * r(7);
      }
      const k = smooth(0, 1, p.t / p.swing), tt = p.t - p.swing, a = mix(p.a0, p.a, k) + p.drag * max(0, tt - p.taps * 0.15), d = mix(p.f0, p.f, k) * (1 - 0.25 * raise) + this.vel * 0.12;
      const up = tt < 0 ? p.high * sin(PI * k) : tt < p.taps * 0.15 ? 0.014 * abs(sin(PI * tt / 0.15)) : 0;
      if (this.near && raise < 0.3) for (let n = 0; n < p.taps; n++) { const at = p.swing + n * 0.15; if (was < at && p.t >= at) sfx.loomTap(); }
      const e = 1 - exp(-20 * dt); f.x += (this.x + sin(y + a) * d - f.x) * e; f.z += (this.z + cos(y + a) * d - f.z) * e; f.up += (up + 0.002 + raise * (0.2 + 0.03 * sin(c * 3.1 + q * 2)) - f.up) * (1 - exp(-26 * dt)); f.curl = 0.15 + 0.3 * raise; f.t = 1;
    }
  }
  tread(f) { sfx.loomStep(0.3); const W = this.jungle.weave; W.spot(W.press, this.home.x + f.x, this.home.z + f.z, 0.02, 0.5); }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: it knows you're there
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills;
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.jelly = body; this.hit = hit; this.knock = knock; this.quiet = quiet;
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z;
    const dx = this.px - this.x, dz = this.pz - this.z, toward = atan2(dx, dz), yaw0 = this.yaw;
    this.far = hypot(dx, dz); this.near = this.far < 2;
    for (const T of this.model.threads) T.hot = max(0, T.hot - dt * 1.6);
    let free = true, go = 0;
    if (e.state === 'windup') { free = this.move === 'pluck' || this.move === 'tune' || (this.move === 'snap' && !this.leap); if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) go = this.alone(dt);
    else {
      if (!this.met) { this.met = true; this.play('startle', STARTLE.secs, STARTLE.keys); this.say('alarm'); this.bob = 1.6; sfx.loomBob(); e.cool = max(e.cool, STARTLE.secs - 0.3); }
      else if (this.move === 'alone') this.play('stand', 9e9, {});
      if (!e.angry && e.hp < e.maxHp * e.def.angry && this.move !== 'stuck') { e.angry = true; e.cool = max(e.cool, FRENZY.secs); this.play('frenzy', FRENZY.secs, FRENZY.keys); this.bob = 1.4; sfx.loomBob(); }
      if (this.move === 'frenzy' && this.now(FRENZY.cry)) { this.say('rage'); this.quake(this.x, this.z, 1.2); juice.feel('impact'); }
      if (this.move === 'frenzy' && this.t > 1.2 && this.now(1.2)) { this.bob = 1.2; sfx.loomBob(); }
      if (this.move === 'stuck') { free = false; this.tug(); }
      if (this.t > this.secs) this.play('stand', 9e9, {});
      if (this.move !== 'stuck') this.turnTo(toward, 3, dt);
      // between attacks it keeps a leg's reach from you, never far from its spot
      if (this.move === 'stand') {
        const want = this.far > 0.36 ? 1 : this.far < 0.18 ? -0.6 : 0;
        // (in short runs with a dead stop between, as a real one does; as fast on the whole as walking steadily; a Stun's frames are 0 s long: no step, and no speed to work out)
        if ((this.gust -= dt) <= 0) { this.going = !this.going; this.gust = this.going ? 0.5 + 0.5 * hash(this.clock * 3) : 0.18 + 0.12 * hash(this.clock * 3); }
        if (want && this.going && dt > 0) { const x = this.x, z = this.z; this.keepIn(x + sin(toward) * STROLL * dt * want * 2, z + cos(toward) * STROLL * dt * want * 2); go = hypot(this.x - x, this.z - z) / dt; this.heading = atan2(this.x - x, this.z - z); }
      }
    }
    this.vel += (go - this.vel) * (1 - exp(-10 * dt)); this.speed = this.vel;
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - exp(-10 * dt));
    this.sick += ((e.angry ? 0.9 : this.met ? 0.7 : 0.8) - this.sick) * (1 - exp(-3 * dt));
    this.walk(dt, free); this.draw(dt, toward);
  }
  // which attack, by where you are (elites.js asks, then calls begin)
  pick() {
    const S = this.e.def.skills; let p;
    if (this.force) { p = this.force; this.force = null; }
    else if (this.since >= 2) p = 'spear';
    else if (this.last !== 'tune' && (this.far > S.tune.near || this.count % 5 === 1)) p = 'tune';
    else if (this.last !== 'pluck' && this.onThread() >= 0) p = 'pluck';
    else if (this.far < S.snap.radius && abs(wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw)) < 1.2) p = 'snap';
    else p = 'spear';
    this.count++; this.since = p === 'spear' ? 0 : this.since + 1; this.last = p;
    return p;
  }
  // the thread the jelly is on (its index), or -1
  onThread(not = -1) {
    const w = this.e.def.skills.pluck.width; let best = -1, near = w / 2 + 0.035;
    for (let i = 0; i < THREADS; i++) { if (i === not) continue; const d = this.across(i, this.px, this.pz); if (d.d < near) { near = d.d; best = i; } }
    return best;
  }
  across(i, x, z) { const th = this.model.threads[i], lx = th.bx - th.ax, lz = th.bz - th.az, l2 = lx * lx + lz * lz, s = clamp(((x - th.ax) * lx + (z - th.az) * lz) / l2, 0, 1); return { s, d: hypot(th.ax + lx * s - x, th.az + lz * s - z) }; }
  begin(name) { this.stage = 0; this.round = 0; this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e;
    e.clearTele(); e.state = 'idle'; e.locked = false; this.marks = []; this.cone = this.lane = this.leap = null; this.stiff = 1;
    if (this.move !== 'spear') { e.cool = S[this.move].rest; this.letAll(); this.play('stand', 9e9, {}); return; }
    e.cool = e.angry ? S.spear.angryStuck : S.spear.stuck;           // the opening: its front legs are stuck in the ground
    this.play('stuck', e.cool, stuckKeys(e.cool)); this.tugT = 0.35;
  }
  cancel() { this.marks = []; this.cone = this.lane = this.leap = null; this.stiff = 1; this.clearPrints(); for (const f of this.feet) f.lands = null; this.letAll(); this.play('stand', 9e9, {}); }   // you left its ground (its Warnings are gone with e.tele)

  alone(dt) {
    const d = hypot(this.x, this.z);
    if (d > 0.01) { if (this.move !== 'stand') this.play('stand', 9e9, {}); const k = max(0, d - STROLL * dt) / d; this.heading = atan2(-this.x, -this.z); this.turnTo(this.heading, 4, dt); this.x *= k; this.z *= k; return STROLL; }
    this.x = this.z = 0; this.turnTo(this.face, 1.5, dt);
    if (this.move !== 'alone') this.play('alone', 9e9, {});
    // now and then it grooms: draws a front leg up through its fangs
    if ((this.groom -= dt) < 0) {
      const g = -this.groom, i = this.feet[0].held || g < 1.6 ? 0 : -1;
      if (i === 0 && g < 1.6) { const m = this.model.mouth; this.hold(0, m.x - this.home.x, m.z - this.home.z, max(0.02, m.y - this.jungle.land.at(m.x, m.z) - 0.01), 8, 0.8); this.base.chel = 0.6 + 0.4 * sin(g * 18); this.base.palp = 0.6; }
      else { this.let(0); this.groom = 7 + 5 * hash(this.clock); }
    }
    return 0;
  }
  // stuck: every so often it hauls on its legs; at the end they come free
  tug() {
    const s = this.secs;
    for (const i of [0, 1]) { const f = this.feet[i]; f.held = true; f.t = 1; f.up = 0; f.curl = 0; }
    if ((this.tugT -= this.dt) <= 0 && this.t < s - 0.45) { this.tugT = 0.55; this.jigV -= 2.5; this.base.ahead -= 0.012; if (this.near) sfx.loomTug(); for (const i of [0, 1]) this.dust(this.feet[i].x, this.feet[i].z, 1, 0.003, 0.25); }
    if (this.now(s - 0.18)) { if (this.near) sfx.loomFree(); this.bounce(2); for (const i of [0, 1]) { this.dust(this.feet[i].x, this.feet[i].z, 5, 0.004, 0.45); this.feet[i].held = false; this.wants(i, _a); this.step(i, _a.x, _a.z, 0.2, 0.06); } }
  }

  // ---- the attacks' pieces
  get color() { return this.hue ||= hostile('loomwalker'); }
  tele(shape, half = 0.45) { const k = shape + half; return (this.teles ||= {})[k] ||= new TeleMaterial(this.color, shape, half); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) {
    const O = this.owner, at = this.spot(x, z, _a, 0.003), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume);
    v.rotation.y = yaw; this.e.tele.push(v);
    return [f, v];
  }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  unwarn(w) { if (w) this.owner.dropTele(this.e, w); }
  place(w, x, z, yaw) { const at = this.spot(x, z, _a, 0.003); for (const m of w) { m.position.copy(at); m.rotation.y = yaw; } }
  quake(x, z, k) { const W = this.jungle.weave; W.pulse(this.home.x + x, this.home.z + z, k); W.spot(W.press, this.home.x + x, this.home.z + z, 0.08 + 0.05 * k, 1); }
  foul(x, z, r) { const W = this.jungle.weave; W.spot(W.fear, this.home.x + x, this.home.z + z, r, 0.8); }
  dust(x, z, n, size = 0.004, speed = 0.4) { const p = this.spot(x, z, _b, 0.01); this.owner.fx.burst(p, LOOK.list('loomwalker-litter', ['#2c4a3a', '#4a3a2c', '#5a6b3a']), n, size, speed, p.y - 0.01); this.owner.fx.puff(p, LOOK.color('loomwalker-dust', '#55604e'), 0.02 + n * 0.0015, 0.4, 0.16); }
  streak(p, vx, vy, vz, size = 0.012) { this.owner.fx.glow.emit(p, _hot.copy(this.color), size, size * 0.3, 0.22, 0.9, _s.set(vx, vy, vz), 0.5); }
  struck(dmg, from, push) {
    const O = this.owner, P = this.P, c = _b.copy(P).setY(P.y + this.jelly.height * 0.5);
    this.hit(dmg, 'loomwalker', from); this.knock(from, push);
    O.fx.impact(c, this.color, 0.032, 14); O.fx.burst(c, LOOK.list('loomwalker-bits', ['#3a2e2a', '#ff4d6d']), 6, 0.0035, 0.3, P.y);
    sfx.loomHurt(); this.jigV += 3;
  }
  bounce(k) { this.jigV += k; }
  aim(reach) { const dx = this.px - this.x, dz = this.pz - this.z, d = max(1e-4, hypot(dx, dz)), k = min(d, reach) / d; return [this.x + dx * k, this.z + dz * k]; }

  // Spear: it rears back on its hind legs, both front legs raised high over its body, and drives them down into two
  // circles where you are. Angry, it pulls them up and drives them down again, angryStrikes= in all
  spearStart(S) {
    const n = this.strikes = this.e.angry ? S.angryStrikes : S.strikes, w = S.windup, end = w + (n - 1) * S.every + 0.2;
    this.marks = []; this.stiff = 2.2;
    const K = { y: [[0, HIGH], [w * 0.2, 0.12], [w * 0.75, 0.2, 'out'], [w, 0.205]], pitch: [[0, 0], [w * 0.2, -0.1], [w * 0.75, 0.42, 'back'], [w, 0.45]], ahead: [[0, 0], [w * 0.75, -0.035], [w, -0.04]],
      abd: [[0, 0], [w * 0.7, -0.4], [w, -0.5]], feel: [[0, 0.2], [w * 0.5, 1.1, 'back'], [w, 1]], palp: [[0, 0.2], [w * 0.6, 1.2, 'back'], [w, 1.3]], eye: [[0, 1.1], [w, 1.8]], chel: [[w * 0.5, 0], [w, 0.8]] };
    for (let k = 0; k < n; k++) {
      const h = w + k * S.every;
      K.y.push([h, 0.12, 'in'], [h + 0.06, 0.105], [h + S.every * 0.55, k < n - 1 ? 0.19 : 0.115]); K.pitch.push([h, -0.3, 'in'], [h + 0.08, -0.36], [h + S.every * 0.55, k < n - 1 ? 0.38 : -0.28]);
      K.ahead.push([h, 0.05, 'in'], [h + S.every * 0.55, k < n - 1 ? -0.03 : 0.04]); K.abd.push([h, 0.6, 'in'], [h + 0.2, 0.5]); K.chel.push([h, 0], [h + 0.15, 0.3]); K.palp.push([h, 2, 'in'], [h + 0.3, 0.6]);
    }
    this.play('spear', end, K); sfx.loomRear();
  }
  spear(S) {
    const t = this.t, M = this.marks, w = S.windup;
    // the next strike's two circles come up as it rears for it
    if (M.length < this.strikes && t >= (M.length ? w + (M.length - 1) * S.every + 0.08 : 0)) {
      const at = w + M.length * S.every; M.push({ at, born: t, lock: at - (at - t) * (1 - S.lock), w: [], x: 0, z: 0, y: 0 });
    }
    for (const m of M) {
      if (m.done) continue;
      if (t < m.lock || !m.w.length) {
        [m.x, m.z] = this.aim(S.reach); m.y = atan2(m.x - this.x, m.z - this.z);
        if (!m.w.length) for (let q = 0; q < 2; q++) m.w.push(this.warn('dome', 0, 0, this.owner.flat, this.tele('circle'), _s.set(S.radius, S.radius, S.radius), _c.set(S.radius, S.radius, S.radius)));
        if (t < m.lock) this.turnTo(m.y, 12, this.dt, TURN * 3);
      }
      for (let q = 0; q < 2; q++) { const s = q ? 1 : -1, ox = cos(m.y) * S.apart * s, oz = -sin(m.y) * S.apart * s; this.place(m.w[q], m.x + ox, m.z + oz, 0); this.fill(m.w[q], (t - m.born) / (m.at - m.born)); }
      if (this.now(m.at)) {
        m.done = true; for (const x of m.w) this.unwarn(x); m.w = [];
        sfx.loomSpear(); juice.feel('impact-big'); this.bounce(3);
        let caught = false;
        for (let q = 0; q < 2; q++) {
          const s = q ? 1 : -1, x = m.x + cos(m.y) * S.apart * s, z = m.z - sin(m.y) * S.apart * s, at = this.spot(x, z);
          const f = this.feet[q]; f.x = x; f.z = z; f.up = 0; f.curl = 0;
          if (!caught && blastHits(at, S.radius, this.P, this.jelly)) { caught = true; this.struck(S.dmg, at, S.knock); }
          this.owner.fx.impact(_c.copy(at).setY(at.y + 0.01), this.color, 0.03, 12); this.owner.fx.splat(at, LOOK.color('loomwalker-scar', '#221a14'), 0.025, 'dust');
          this.dust(x, z, 6, 0.004, 0.55); this.streak(this.spot(x, z, _c, 0.03), 0, 0.9, 0, 0.014); this.quake(x, z, 1.2); this.foul(x, z, S.radius * 1.3);
        }
      }
    }
    // the front legs: raised high over its front while it rears, driven down on the strike, pulled up between strikes
    const m = M.find((q) => !q.done), last = M[M.length - 1];
    for (let q = 0; q < 2; q++) {
      const s = q ? 1 : -1;
      if (m && t < m.at) {
        const k = smooth(m.at - 0.12, m.at, t), y = this.yaw, hx = this.x + sin(y) * 0.13 + cos(y) * s * 0.1, hz = this.z + cos(y) * 0.13 - sin(y) * s * 0.1;
        const tx = m.x + cos(m.y) * S.apart * s, tz = m.z - sin(m.y) * S.apart * s;
        this.hold(q, mix(hx, tx, k), mix(hz, tz, k), mix(0.3 + 0.02 * sin(t * 9 + q), 0, k), k > 0 ? 60 : 9, mix(0.9, 0, k));
      } else { const f = this.feet[q]; f.held = true; f.t = 1; f.up = 0; }
    }
    return t >= this.secs && last?.done;
  }

  // Snap: it sinks back on its folded legs, front legs raised, and springs: off the ground, long as it can stretch, and
  // down on you with fangs shut and all its legs splayed; snaps= times, turning to you between. Its feelers stay up as it lands: they are solid, and would catch you past the wedge
  snapStart(S) {
    const n = this.snaps = this.e.angry ? S.angrySnaps : S.snaps, w = S.windup, f = S.fly, end = w + (n - 1) * S.every + 0.5;
    const K = { y: [[0, HIGH], [w * 0.22, 0.165, 'out']], pitch: [[0, 0], [w * 0.22, -0.12]], ahead: [[0, 0], [w * 0.22, 0.015]], abd: [[0, 0]], palp: [[0, 0.2]], chel: [[0, 0]], feel: [[0, 0.3], [w * 0.5, 1.1, 'back']], splay: [[0, 1]], eye: [[0, 1.2], [w, 1.9]] };
    for (let k = 0; k < n; k++) {
      const h = w + k * S.every, up = h - f, low = up - (k ? 0.08 : w * 0.25);   // lands, leaves the ground, is folded down
      K.y.push([low, 0.07], [up, 0.056], [up + f * 0.55, 0.165, 'out'], [h, 0.075, 'in'], [h + 0.07, 0.05], [h + 0.2, 0.125, 'back']);
      K.pitch.push([low, 0.3], [up, 0.36], [up + f * 0.5, 0.2], [h, -0.46, 'in'], [h + 0.09, -0.4], [h + 0.22, 0.06]);
      K.ahead.push([low, -0.055], [up, -0.075], [up + f * 0.6, 0.03, 'out'], [h, 0.05], [h + 0.2, -0.015]);
      K.abd.push([low, -0.5], [up, -0.6], [h, 0.9, 'in'], [h + 0.22, 0]);
      K.palp.push([low, 1.2, 'back'], [up, 1.3], [h, 2, 'in'], [h + 0.22, 0.9]); K.chel.push([low, 1], [up, 1], [h, 0, 'in'], [h + 0.22, 0.4]);
      K.feel.push([up, 1.1], [h + 0.22, 1.1]); K.splay.push([low, 0.94], [up, 0.94], [h, 1.16], [h + 0.22, 1]);
    }
    for (const [c, v] of [['y', HIGH], ['pitch', 0], ['ahead', 0], ['palp', 0.2], ['chel', 0]]) K[c].push([end, v]);
    this.play('snap', end, K); this.cone = this.leap = null; this.done = 0; this.stiff = 2.2; sfx.loomRear();
  }
  snap(S) {
    const t = this.t, R = S.radius, k = this.done; if (k >= this.snaps) return t >= this.secs;
    const h = S.windup + k * S.every, up = h - S.fly, born = k ? h - S.every + 0.06 : 0, y = this.yaw;
    if (t < min(up, born + (h - born) * S.lock)) this.turnTo(atan2(this.px - this.x, this.pz - this.z), 12, this.dt, TURN * 4);
    if (t < born) return false;
    if (t < up - 1e-7 || !this.leap) {                                    // folded down, front legs up and apart, ready
      const dir = [sin(this.yaw), cos(this.yaw)], x = this.x + dir[0] * 0.03, z = this.z + dir[1] * 0.03, raise = smooth(born, born + (up - born) * 0.6, t);
      this.cone ||= this.warn('cone', x, z, this.coneGeo(S.half), this.tele('wedge', S.half), _s.set(R, 1, R), _c.set(R * Math.tan(S.half), R * Math.tan(S.half), R), this.yaw);
      this.place(this.cone, x, z, this.yaw); this.apex = [x, z];
      for (const q of [0, 1]) { const s = q ? 1 : -1; this.hold(q, this.x + dir[0] * 0.2 + dir[1] * s * 0.19, this.z + dir[1] * 0.2 - dir[0] * s * 0.19, (0.31 + 0.012 * sin(t * 21 + q * 2)) * raise, 13, 0.5); }
    }
    this.fill(this.cone, (t - born) / (h - born));
    if (t >= up - 1e-7) {
      if (!this.leap) {                                                   // off the ground: it comes down just short of you
        const go = clamp(this.far - 0.1, 0.03, S.leap), x = this.x, z = this.z; this.keepIn(x + sin(y) * go, z + cos(y) * go);
        this.leap = { x0: x, z0: z, x1: this.x, z1: this.z }; this.x = x; this.z = z; sfx.loomBob();
        for (const F of this.feet) F.off = [F.x, F.z, F.up];
        for (const i of [4, 5, 6, 7]) this.dust(this.feet[i].x, this.feet[i].z, 2, 0.003, 0.4);
      }
      const L = this.leap, u = clamp((t - up) / S.fly, 0, 1); this.x = mix(L.x0, L.x1, u); this.z = mix(L.z0, L.z1, u);
      // its front legs come down either side of you, inside the wedge; the others trail behind it, then swing under and land with it
      for (const i of WALKERS) {
        const front = i < 2, [a, f] = front ? [LEGS[i].side * 0.09, 0.15] : LEGS[i].at, back = front ? 0 : sin(PI * min(1, u * 1.15)) * (i < 6 ? 0.1 : 0.16), wide = front ? 1 : 1.16, F = this.feet[i], q = smooth(0, 1, u);
        const gx = L.x1 + (cos(y) * a + sin(y) * f) * wide, gz = L.z1 + (-sin(y) * a + cos(y) * f) * wide;
        F.held = true; F.t = 1; F.x = mix(F.off[0], gx, q) - sin(y) * back; F.z = mix(F.off[1], gz, q) - cos(y) * back;
        F.up = front ? mix(F.off[2], 0, u * u) : 0.075 * sin(PI * u); F.curl = (front ? 0.5 : 0.8) * (1 - u);
      }
    }
    if (t < h - 1e-7) return false;
    const [ax, az] = this.apex, dir = _dir.set(sin(y), 0, cos(y)), at = this.spot(ax, az);
    this.done++; this.unwarn(this.cone); this.cone = this.leap = null; sfx.loomSnap(); juice.feel('impact'); this.bounce(3);
    if (coneHits(at, dir, R, S.half, this.P, this.jelly)) this.struck(S.dmg, at, S.knock);
    for (const i of WALKERS) { const F = this.feet[i]; F.held = false; F.up = 0; F.landed = this.clock + (i < 2 ? 0.3 : 0); this.dust(F.x, F.z, i < 2 ? 5 : 2, 0.004, 0.5); }   // (all its feet down at once; its front ones stay in the wedge a moment)
    this.owner.fx.impact(_b.copy(this.model.mouth), this.color, 0.034, 12); this.owner.fx.splat(this.spot(ax + dir.x * R * 0.6, az + dir.z * R * 0.6), LOOK.color('loomwalker-scar', '#221a14'), 0.035, 'dust');
    for (let i = 0; i < 5; i++) { const a = y + (i / 2 - 1) * S.half, x = ax + sin(a) * R * 0.8, z = az + cos(a) * R * 0.8; this.dust(x, z, 2, 0.003, 0.5); this.streak(this.spot(x, z, _c, 0.015), sin(a) * 0.8, 0.12, cos(a) * 0.8, 0.013); }
    this.quake(ax + dir.x * R * 0.5, az + dir.z * R * 0.5, 1.3);
    return false;
  }
  coneGeo(half) { return (this.geos ||= {})[half] ||= new THREE.CircleGeometry(1, 24, -half, 2 * half).rotateX(-PI / 2).rotateY(-PI / 2); }

  // Pluck: it reaches out, hooks the thread you're on with a front leg, draws it up taut over its whole length, and
  // lets go: the thread whips up into a ringing wall
  pluckStart(S) {
    const w = S.windup, end = w + 0.5;
    this.th = this.onThread(); if (this.th < 0) this.th = this.nearestThread();
    const T = this.model.threads[this.th], c = this.across(this.th, this.x, this.z);
    this.hookS = clamp(c.s, 0.15, 0.85); this.hookX = mix(T.ax, T.bx, this.hookS); this.hookZ = mix(T.az, T.bz, this.hookS);
    const side = sin(wrap(atan2(this.hookX - this.x, this.hookZ - this.z) - this.yaw)) > 0 ? 0 : 1; this.hand = side;   // the front leg on the thread's side (0 its left)
    this.lane = null;
    this.play('pluck', end, { y: [[0, HIGH], [w * 0.3, 0.13], [w * 0.9, 0.18, 'out'], [w, 0.185], [w + 0.1, 0.14, 'in'], [end, HIGH]], pitch: [[0, 0], [w * 0.3, -0.12], [w * 0.9, 0.2], [w + 0.1, -0.08], [end, 0]],
      roll: [[0, 0], [w * 0.9, (side ? 1 : -1) * 0.12], [w + 0.15, 0]], abd: [[0, 0], [w * 0.9, 0.5], [w + 0.1, -0.2], [end, 0]], feel: [[0, 0.3], [w * 0.5, 0.8], [end, 0.4]], palp: [[0, 0.2], [w, 1], [end, 0.4]], eye: [[0, 1.1], [w, 1.6], [end, 1.2]] });
    sfx.loomPluck();
  }
  pluck(S) {
    const t = this.t, w = S.windup, T = this.model.threads[this.th], f = this.feet[this.hand];
    const len = hypot(T.bx - T.ax, T.bz - T.az), yaw = atan2(T.bx - T.ax, T.bz - T.az);
    if (t < w) {
      this.lane ||= this.warn('lane', T.ax, T.az, this.owner.stripGeo, this.tele('strip'), _s.set(S.width, 1, len), _c.set(S.width, S.height, len), yaw);
      this.fill(this.lane, t / w);
      // reach out and hook it, then haul it up and back
      const hooked = smooth(0.2, 0.38, t / w), haul = smooth(0.4, 1, t / w), y = this.yaw;
      const bx = this.x + sin(y) * 0.12 + cos(y) * (this.hand ? 0.08 : -0.08), bz = this.z + cos(y) * 0.12 - sin(y) * (this.hand ? 0.08 : -0.08);
      this.hold(this.hand, mix(this.hookX, bx, haul * 0.6), mix(this.hookZ, bz, haul * 0.6), hooked < 1 ? 0.06 * (1 - hooked) + 0.005 : 0.005 + 0.11 * haul, hooked < 1 ? 10 : 18, 0.9);
      T.hookS = this.hookS; T.lift = hooked >= 1 ? (0.005 + 0.11 * haul) * smooth(0.35, 0.45, t / w) : 0; T.hot = 0.4 * haul;
      this.turnTo(atan2(this.hookX - this.x, this.hookZ - this.z) + (this.hand ? -0.5 : 0.5), 4, this.dt);
    }
    if (this.now(w)) {
      this.unwarn(this.lane); this.lane = null; T.lift = 0; T.ring = S.height * 0.9; T.ringT = 0; T.hot = 1;
      sfx.loomTwang(); juice.feel('impact-big'); this.bounce(3); this.let(this.hand);
      const a = this.spot(T.ax, T.az), dir = _dir.set(sin(yaw), 0, cos(yaw));
      if (laneHits(a, dir, len, S.width, S.height, this.P, this.jelly)) { const c = this.across(this.th, this.px, this.pz); this.struck(S.dmg, this.spot(mix(T.ax, T.bx, c.s), mix(T.az, T.bz, c.s)), S.knock); }
      for (let i = 0; i <= 8; i++) { const u = i / 8, x = mix(T.ax, T.bx, u), z = mix(T.az, T.bz, u); this.streak(this.spot(x, z, _c, 0.02), 0, 0.7 + 0.5 * sin(PI * u), 0, 0.013); if (i % 2) this.dust(x, z, 2, 0.003, 0.4); }
      this.quake(this.hookX, this.hookZ, 1.3); this.foul(mix(T.ax, T.bx, 0.5), mix(T.az, T.bz, 0.5), len * 0.3);
    }
    if (t < this.secs) return false;
    T.hot = 0;
    // angry: the thread you're on next, at once
    if (this.e.angry && !this.round) { const n = this.onThread(this.th); if (n >= 0) { this.round = 1; this.pluckStart(S); this.th = n; this.pluckStart2(); return false; } }
    return true;
  }
  pluckStart2() { const T = this.model.threads[this.th], c = this.across(this.th, this.x, this.z); this.hookS = clamp(c.s, 0.15, 0.85); this.hookX = mix(T.ax, T.bx, this.hookS); this.hookZ = mix(T.az, T.bz, this.hookS); this.hand = sin(wrap(atan2(this.hookX - this.x, this.hookZ - this.z) - this.yaw)) > 0 ? 0 : 1; }
  nearestThread() { let best = 0, d = 9; for (let i = 0; i < THREADS; i++) { const q = this.across(i, this.px, this.pz).d; if (q < d) { d = q; best = i; } } return best; }

  // Tune: it taps its threads in turn, one every `gap` beats, always round the same way, and at two of them it lifts its leg and
  // doesn't: the rests in the tune. A strip lights along each it taps (loomwalker-silk.js). Then it rears, and as it
  // comes down all of those swing at once, as wide as their strips. Another tune follows, quicker, with other silent threads
  tuneStart(S) {
    const n = this.e.angry ? S.angryTunes : S.tunes, B = onBeat(this.owner), Q = B.Q; let at = B.first(0.45);
    const K = { y: [[0, HIGH], [0.3, 0.165]], pitch: [[0, 0], [0.3, 0.1]], ahead: [[0, 0]], abd: [[0, 0], [0.3, 0.3]], feel: [[0, 0.3], [0.3, 0.9, 'back']], palp: [[0, 0.2]], eye: [[0, 1.1], [0.3, 1.4]], chel: [[0, 0]], roll: [[0, 0]] };
    this.tunes = [];
    for (let k = 0; k < n; k++) {
      const gap = (k ? S.quick : S.gap) * Q, hit = at + 4 * gap + S.wait * Q, up = hit - Q; this.tunes.push({ at, gap, hit, silent: null, w: [], taps: [] });
      for (let i = 0; i < THREADS; i++) { const h = at + i * gap; K.y.push([h - 0.1, 0.172], [h, 0.152, 'in'], [h + 0.09, 0.165]); K.roll.push([h, i % 2 ? 0.07 : -0.07], [h + 0.12, 0]); K.palp.push([h, 1, 'out'], [h + 0.12, 0.4]); }
      K.y.push([up - 0.1, 0.12], [hit - 0.13, 0.215, 'out'], [hit, 0.1, 'in'], [hit + 0.25, HIGH]); K.pitch.push([up - 0.1, -0.1], [hit - 0.13, 0.45, 'out'], [hit, -0.32, 'in'], [hit + 0.35, 0.05]); K.ahead.push([up - 0.1, 0], [hit - 0.13, -0.04], [hit, 0.05, 'in'], [hit + 0.35, 0]);
      K.abd.push([up, -0.3], [hit - 0.13, -0.5], [hit, 0.7, 'in'], [hit + 0.35, 0.3]); K.feel.push([up, 1.1], [hit, 0.2, 'in'], [hit + 0.35, 0.8]); K.eye.push([up, 1.5], [hit - 0.1, 1.9], [hit + 0.35, 1.3]); K.chel.push([up, 0], [hit - 0.13, 1], [hit, 0]); K.palp.push([hit - 0.13, 1.4], [hit, 2, 'in'], [hit + 0.35, 0.4]);
      at = hit + Q;
    }
    this.play('tune', at - Q + 0.7, K);
  }
  // the two threads to leave out: never two that come one after the other, nor the one you're by, nor the same two as last time
  quietOnes() {
    const by = this.nearestThread(), can = [[0, 2], [0, 3], [1, 3], [1, 4], [2, 4]].filter((p) => !p.includes(by) && `${p}` !== this.wasSilent);
    const p = can[floor(Math.random() * can.length)]; this.wasSilent = `${p}`; return p;
  }
  // which leg taps thread i, and where: the nearest foot to it that hasn't tapped yet
  tapper(i, used) {
    const T = this.model.threads[i], mid = this.across(i, this.x, this.z).s; let best = null;
    for (const s of [-0.2, 0.2]) { const u = clamp(mid + s / T.long, 0.05, 0.95), x = mix(T.ax, T.bx, u), z = mix(T.az, T.bz, u); for (const q of WALKERS) { if (used.includes(q)) continue; const f = this.feet[q], d = hypot(f.x - x, f.z - z); if (!best || d < best.d) best = { leg: q, x, z, u, d }; } }
    return best;
  }
  // is the jelly in the strip along thread i: the hit rule, and the Warning's shape
  inStrip(S, i) { const M = this.model, l = M.along(i, this.px, this.pz); return M.off(i, this.px, this.pz) < S.width / 2 && l > 0 && l < M.threads[i].long; }
  tune(S) {
    const t = this.t, M = this.model, k = this.round, U = this.tunes[k]; if (!U) return t >= this.secs;
    if (!U.silent) { U.silent = this.quietOnes(); this.strips ||= M.threads.map((_, i) => M.strip(i, S.width / 2)); }
    for (let i = U.taps.length; i < THREADS && t >= U.at + i * U.gap - 0.2; i++) U.taps.push({ ...this.tapper(i, U.taps.slice(-3).map((q) => q.leg)), i, at: U.at + i * U.gap });
    for (const q of U.taps) {                                          // the leg up, and down on it (over a silent one it stops short, and draws back)
      if (q.over) continue; const mute = U.silent.includes(q.i), u = (t - q.at + 0.2) / 0.2;
      if (u < 1) this.hold(q.leg, q.x, q.z, 0.09 * sin(PI * min(1, u * 0.95 + 0.02)) + (mute ? 0.05 : 0), 26, 0.3);
      if (t >= q.at - 1e-7 && !q.rung) {
        q.rung = true; if (mute) continue;
        const T = M.threads[q.i]; T.hot = 1; T.hookS = q.u; T.ring = 0.035; T.ringT = 0; sfx.loomNote(q.i); this.bounce(1); this.streak(this.spot(q.x, q.z, _c, 0.01), 0, 0.5, 0, 0.012); this.quake(q.x, q.z, 0.35);
        const w = this.warn('dome', 0, 0, this.strips[q.i], this.silk ||= new SilkMaterial(this.color, S.width / 2), _s.set(1, 1, 1), _c.set(0.3, S.height, 0.3)); U.w.push({ i: q.i, x: q.x, z: q.z, from: t, w });
      }
      if (t > q.at + 0.1) { q.over = true; this.let(q.leg); }
    }
    for (const q of U.w) {
      this.fill(q.w, (t - q.from) / (U.hit - q.from)); M.threads[q.i].hot = max(0.6, M.threads[q.i].hot);
      const { uLine, uTap } = q.w[0].material.uniforms; let k = 1;       // (its own strip first, then the others; one not tapped yet is off)
      for (const l of uLine.value) l.w = -1;
      for (const o of U.w) { const T = M.threads[o.i], n = o === q ? 0 : k++; uLine.value[n].set(T.dz, -T.dx, T.ax * T.dz - T.az * T.dx, t - o.from); uTap.value[n].set(o.x, o.z); }
    }
    if (this.now(U.at + 4 * U.gap + 0.25)) sfx.loomClimb(U.hit - t);   // every one it tapped drawn taut
    if (this.now(U.hit - 0.2)) sfx.loomDrop();
    if (t > U.hit - 0.75 * 60 / (this.owner.bpm || 120)) {            // both front legs high, then down
      const d = smooth(U.hit - 0.13, U.hit, t), y = this.yaw; for (const q of [0, 1]) { const s = q ? 1 : -1; this.hold(q, this.x + sin(y) * 0.2 + cos(y) * s * 0.1, this.z + cos(y) * 0.2 - sin(y) * s * 0.1, 0.24 * (1 - d), d > 0 ? 60 : 10, 0.8 * (1 - d)); }
    }
    this.turnTo(atan2(this.px - this.x, this.pz - this.z), 3, this.dt);
    if (t < U.hit - 1e-7) return false;
    sfx.loomTwang(); sfx.loomLand(); juice.feel('impact-big'); this.bounce(4); this.let(0); this.let(1); this.quake(this.x, this.z, 1.8);
    const on = U.w.filter((q) => this.inStrip(S, q.i)).sort((a, b) => M.off(a.i, this.px, this.pz) - M.off(b.i, this.px, this.pz))[0]?.i;   // (one blow, however many strips cross here)
    for (const q of U.w) {
      this.unwarn(q.w); const T = M.threads[q.i]; T.hot = 1; T.blur = 1; T.high = S.height; T.half = S.width / 2; T.ring = 0.05; T.ringT = 0;
      for (let i = 1; i < 6; i++) { const u = i / 6, x = mix(T.ax, T.bx, u), z = mix(T.az, T.bz, u); this.streak(this.spot(x, z, _c, 0.03), 0, 1.6, 0, 0.016); if (i % 2) this.dust(x, z, 1, 0.003, 0.5); }
      if (q.i === on && this.P.y < this.spot(this.px, this.pz, _a).y + S.height) { const c = this.across(on, this.px, this.pz); this.struck(S.dmg, this.spot(mix(T.ax, T.bx, c.s), mix(T.az, T.bz, c.s)), S.knock); }
    }
    this.round++; return false;
  }

  // ---- beaten: it isn't broken, it's well
  beaten() {
    this.clearPrints(); this.healed = true; this.cone = this.lane = this.leap = null; this.marks = []; this.stiff = 1; this.letAll();
    this.play('heal', HEAL.secs, HEAL.keys); this.life = null;
  }
  // for the rest of the run (elites.js decor): once it has risen, its own life (src/loomwalker-life.js)
  after(dt, P, quiet) {
    this.dt = dt; this.t += dt; this.clock += dt; this.quiet = quiet; this.P = P; this.jelly ||= { height: 0.1 };
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z; this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2;
    const you = atan2(this.px - this.x, this.pz - this.z), yaw0 = this.yaw;
    let free = true, go = 0;
    if (this.move === 'heal') {
      free = this.t > HEAL.up + 0.3;
      this.line = this.t < HEAL.rise[0] ? -1 : mix(-0.02, 1.2, clamp((this.t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]), 0, 1));
      if (this.now(HEAL.rise[1])) { this.sick = 0; this.line = -1; this.quake(this.x, this.z, 1.6); }
      if (this.now(HEAL.up)) { this.bounce(2); this.dust(this.x, this.z, 6); this.bob = 0.6; }
      if (this.now(HEAL.call)) this.say('well');
      if (this.t > HEAL.up) this.turnTo(you, 3, dt);
      if (this.t >= HEAL.secs) this.life = new Life(this);
    } else go = this.life.tick(dt, you);
    this.vel += (go - this.vel) * (1 - exp(-10 * dt)); this.speed = this.vel;
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - exp(-10 * dt));
    this.walk(dt, free); this.draw(dt, you);
  }

  // ---- what it's doing now, onto the model
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0 : 1, F = this.feet;
    for (let i = 0; i < CH.length; i++) { const q = CH[i], v = K[q] ? read(K[q], t) : STAND[q]; if (q === 'ahead' && this.move === 'stuck') { B[q] += (v - B[q]) * (1 - exp(-6 * dt)); continue; } if ((q === 'chel' || q === 'palp') && this.move === 'alone' && this.feet[0].held) continue; B[q] = this.from[q] + (v - this.from[q]) * k; }
    this.life?.pose(B);
    for (let i = 0; i < CH.length; i++) O[CH[i]] = B[CH[i]];
    // the body rides its legs: it sinks a touch toward a lifted leg, leans into turns and forward as it hurries
    let upL = 0, upR = 0, upF = 0, upB = 0;
    for (const i of WALKERS) { const u = F[i].held ? 0 : F[i].up; if (LEGS[i].side < 0) upL += u; else upR += u; if (LEGS[i].at[1] > 0) upF += u; else upB += u; }
    O.y -= 0.12 * (upL + upR) / 3; O.roll += 1.2 * (upR - upL) * calm; O.pitch += 0.8 * (upB - upF) * calm;
    O.roll -= clamp(this.turning, -3, 3) * 0.05 * calm; O.pitch -= this.vel * 0.35; O.hyaw += clamp(this.turning, -3, 3) * 0.06;
    // walking, it rides its steps, as measured on real ones: it dips as each set of legs swings and is thrown up as they
    // land, rocks over to the set it stands on, and surges a little with each push
    let swing = 0, set = 0; for (const i of WALKERS) if (!F[i].held && F[i].t > 0 && F[i].t < 1) { const u = sin(PI * F[i].t) / 3; swing += u; set += SET[i] ? u : -u; }
    const pace = min(1, this.vel / 0.1) * calm;
    { const w = this.sway, h = min(dt, 0.033); w.v += ((set * pace - w.y) * 260 - 16 * w.v) * h; w.y += w.v * h; }
    O.y += (0.006 - 0.02 * swing) * pace; O.aside += 0.017 * this.sway.y; O.roll += 0.07 * this.sway.y; O.hyaw -= 0.1 * this.sway.y; O.ahead += 0.012 * (swing - 0.5) * pace; O.pitch += 0.05 * (swing - 0.5) * pace;
    // it is never still: a slow sway on its legs, breath, and its alarm bobbing (fast, up and down)
    const idle = this.move === 'stand' || this.move === 'alone' || this.move === 'startle' || (this.life && this.move !== 'stroll' && this.move !== 'mend');
    if (idle) { O.y += (0.005 * sin(c * 1.1) + 0.003 * sin(c * 2.7 + 1)) * calm; O.aside += (0.008 * sin(c * 0.63) + 0.005 * sin(c * 1.47 + 2)) * calm; O.ahead += (0.007 * sin(c * 0.41 + 1) + 0.004 * sin(c * 1.13)) * calm; O.roll += 0.035 * sin(c * 0.63 + 0.6) * calm; O.hp += 0.05 * sin(c * 0.8); }
    if (e?.angry && !this.healed && idle && hash(floor(c * 0.4)) > 0.7 && this.bob < 0.05) this.bob = 0.7;
    this.bob = max(0, this.bob - dt * 1.6); O.y += 0.016 * min(1, this.bob) * sin(c * 38) * calm;
    // a spring in it: each impact bounces it, and it wobbles back
    this.jigV += (-160 * this.jig - 10 * this.jigV) * min(dt, 0.04); this.jig += this.jigV * min(dt, 0.04); O.y -= clamp(this.jig * 0.004, -0.03, 0.03) * calm;
    const pop = e?.dead ? 0 : e?.hitPop || 0; O.roll += (e?.flinch || 0) * 0.5 * (e?.dead ? 0 : 1); O.pitch += (e?.tilt || 0) * 0.4 * (e?.dead ? 0 : 1); O.puff += pop * 0.6; O.y -= pop * 0.012;
    this.voice += dt; if (this.voice < 0.8) O.chel = max(O.chel, smooth(0.02, 0.1, this.voice) * smooth(0.8, 0.4, this.voice));
    // its body hangs on its legs like on springs: height, pitch and roll follow a little late and overshoot a little
    // (in steps short enough for how stiff it is: with this z, one of 1.18 / wn s or longer flings the body out of the world)
    const wn = 17 * this.stiff, z = 0.55, n = Math.ceil(wn * min(dt, 0.033) / 1.15), h = min(dt, 0.033) / n;
    const spring = (s, to) => { for (let i = 0; i < n; i++) { s.v += ((to - s.y) * wn * wn - 2 * z * wn * s.v) * h; s.y += s.v * h; } return s.y; };
    O.y = spring(this.sy, O.y); O.pitch = spring(this.sp, O.pitch); O.roll = spring(this.sr, O.roll);
    O.hyaw += clamp(wrap(toward - this.yaw), -0.45, 0.45) * O.look;
    O.yaw = this.yaw;
    O.x = this.x + sin(this.yaw) * O.ahead + cos(this.yaw) * O.aside; O.z = this.z + cos(this.yaw) * O.ahead - sin(this.yaw) * O.aside;
    Object.assign(M.pose, O);
    M.jelly.copy(this.P || this.home); M.sick = this.sick; M.line = this.line; M.hope = this.healed ? 1 : this.met ? 0.25 : 0.1;
    M.uniforms.uFlash.value = pop * LOOK.num('loomwalker-flash', 0.16); M.uniforms.uGround.value = this.home.y;
    if (this.owner?.unseen(e)) return; this.owed += dt; if (this.far > 2.6 && e?.state !== 'windup' && ++this.skip % 4) return;
    M.update(this.owed); this.owed = 0;
  }
}
