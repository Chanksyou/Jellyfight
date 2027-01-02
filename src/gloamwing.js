// The Gloamwing's fight: the Sourmere's moth (its body: src/gloamwing-model.js; its numbers: content/elites.kdl; once it
// is well: src/gloamwing-life.js).
//
// It sleeps on a sheaf of reeds on its high ground. A moth goes to a lamp, and you are the lamp: it isn't hunting you, it
// can't keep away. One idea, closer each time round:
//   circle  it flies round and round you, each turn tighter and faster, and every beat shakes the bog's dust off its wings:
//           a small circle on the ground behind it, that fills and bursts. The ring closes about you, and goes straight into:
//   dive    it climbs, spreads its wings (its eyespots glare) and drops on the spot you were on when its wings folded.
//           Miss, and it is on the ground, dazed, for daze= s: your moment. Hit, and it only tumbles for tumble= s
//   shade   come close in front of it and it climbs over you, wings wide, and its dust catches fire: it burns everywhere on
//           its ground, all the way up, on every beat of the song, but under its wings. A white circle flies with it, along
//           the same five-pointed star every time: stay in it. At each point it hangs and turns its body the way it goes
//           next, before it goes. Never twice running
// Under angry= of its Health its wings tear along their edges: it circles tighter and faster, dives again before it rests, and flies its star the
// other way round.
// It flies low (a new jelly's Bubbles reach it all the way round); only the top of a dive is out of reach, for a moment.
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over FLY, blended in from whatever
// it was doing. The wings beat by themselves (`amp`, `rate`, about `mid`), and its body rides on the beat.
import * as THREE from 'three';
import { GloamwingModel, REST, STANDING, SPAN } from './gloamwing-model.js';
import { smooth } from './barrowback-model.js';
import { read } from './barrowback.js';
import { FLAKE, PUFF } from './spray.js';
import { TeleMaterial, hostile, safeSpot, blastHits } from './vfx.js';
import { onBeat } from './on-beat.js';
import { PLAY } from './jungle-land.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { IS_TOUCH } from './touch.js';
import { Life } from './gloamwing-life.js';
import { ShadeFx } from './gloamwing-shade.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, PI, max, min, exp } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a));
export const FLY = { ...REST, y: 0.13, pitch: 0.22, mid: 0.22, amp: 0.72, rate: 4.4, look: 1, glare: 0, ahead: 0 }, CH = Object.keys(FLY);   // mid, amp, rate: its wingbeat (rad, rad, a second); glare: its eyespots lit; ahead: thrown forward (m); look: how much its head follows you
const ROAM = 0.95, KEEP = 0.34, HOVER = 0.55;                            // how far from its spot it goes; how far from you it hangs, and how fast it moves there (m/s)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3(), _dir = new THREE.Vector3(), _hot = new THREE.Color(), _pale = new THREE.Color(), _leg = { i: 0, u: 0 }, _pt = { x: 0, z: 0 };

// asleep on its reeds, wings shut over its back, opening them a little now and then
export const PERCHED = { mid: [[0, 1.32], [2.6, 1.32], [4.2, 0.95], [5.4, 1.0], [7, 1.34], [8, 1.32]], amp: [[0, 0]], legs: [[0, 1]], grip: [[0, 1]], pitch: [[0, 0.5]], curl: [[0, 0.5]], ant: [[0, 0.1], [4, 0.25], [6, 0.1]], look: [[0, 0]] };
// waking: its feathers come up, its head comes round, its wings open wide at you, it shivers its flight warm, and lifts off
const WAKE = { secs: 2.3, open: 0.7, off: 1.65, keys: { legs: [[0, 1], [1.6, 1], [1.9, 0]], grip: [[0, 1], [1.65, 1], [1.8, 0]], look: [[0, 0], [0.45, 1]], ant: [[0, 0.1], [0.35, 1, 'back']], curl: [[0, 0.5], [2, 0.2]],
  mid: [[0, 1.3], [0.35, 1.36], [0.8, 0.15, 'back'], [1.15, 0.25], [1.65, 1.1], [2.0, 0.2]], amp: [[0, 0], [1.05, 0], [1.2, 0.16], [1.6, 0.22], [1.7, 1.0], [2.3, 0.72]], rate: [[0, 13], [1.6, 13], [1.7, 5.5], [2.3, 4.4]],
  shake: [[1.05, 0], [1.2, 1], [1.6, 1], [1.7, 0]], pitch: [[0, 0.5], [0.8, 0.75, 'out'], [1.55, 0.5], [1.75, 0.9], [2.3, 0.22]], glare: [[0.5, 0], [0.8, 1, 'out'], [1.6, 0.5], [2.2, 0]], squash: [[1.45, 0], [1.62, 0.3], [1.75, -0.2], [2, 0]] } };
// torn: it hangs there shaking, the corruption burning in along its wings, and screams
const TORN = { secs: 2.1, cry: 0.75, keys: { look: [[0, 1], [0.3, 0], [1.6, 0], [2, 1]], y: [[0, 0.13], [0.6, 0.1], [0.85, 0.2, 'out'], [1.7, 0.19], [2.1, 0.13]], pitch: [[0, 0.22], [0.6, -0.15], [0.8, 0.95, 'back'], [1.6, 0.85], [2.1, 0.22]],
  mid: [[0, 0.2], [0.6, 0.9], [0.78, -0.12, 'out'], [1.6, 0], [2.1, 0.2]], amp: [[0, 0.7], [0.5, 0.2], [0.8, 0.12], [1.6, 0.2], [1.8, 0.9]], rate: [[0, 5], [0.6, 14], [1.6, 14], [1.75, 6]], shake: [[0.1, 0], [0.3, 1.2], [0.6, 0.6], [0.8, 1.6], [1.5, 1], [1.7, 0]],
  glare: [[0.6, 0], [0.8, 1.4, 'out'], [1.5, 1.2], [2.1, 0]], ant: [[0, 0.5], [0.6, 0], [0.8, 1, 'back']], curl: [[0.5, 0.2], [0.65, 0.9], [0.85, -0.2, 'out'], [2, 0.2]] } };
const SLAP = 0.12;                                                       // how long after its body its wings hit the ground (s)
// dazed: down flat, wings anyhow, trying one and then both; it gets its legs under it, shakes and takes off at the end
const dazed = (s) => ({ look: [[0, 0], [s - 0.5, 0], [s, 1]], y: [[0, 0.03], [SLAP, 0.028], [0.22, 0.05, 'out'], [0.34, 0.03, 'in'], [s - 0.75, 0.03], [s - 0.5, STANDING], [s - 0.32, 0.03], [s, 0.13, 'out']],
  pitch: [[0, -0.35], [0.12, 0.12], [0.3, -0.05], [s - 0.6, 0], [s - 0.35, 0.25], [s, 0.3]], roll: [[0, 0], [SLAP, 0], [0.24, 0.24, 'out'], [0.42, 0.1], [s * 0.5, 0.2], [s * 0.55, -0.12], [s - 0.6, -0.1], [s - 0.4, 0]], legs: [[0, 0.2], [0.3, 0.5], [s - 0.75, 0.5], [s - 0.5, 1], [s - 0.3, 1], [s - 0.1, 0]],
  mid: [[0, 0.95], [SLAP - 0.04, -0.3, 'in'], [SLAP, -0.25], [0.24, 0.42, 'out'], [0.36, -0.1, 'in'], [0.44, 0.03], [s - 0.8, 0.02], [s - 0.45, 0.8], [s - 0.32, 1.0], [s - 0.2, 0.2]], amp: [[0, 0], [s * 0.3, 0], [s * 0.34, 0.2], [s * 0.42, 0.16], [s * 0.45, 0], [s * 0.6, 0], [s * 0.64, 0.26], [s * 0.72, 0], [s - 0.32, 0], [s - 0.25, 1.05], [s, 0.75]], rate: [[0, 11], [s - 0.35, 11], [s - 0.3, 5.5]],
  asym: [[0, 0], [SLAP, 0], [0.24, -0.1], [s * 0.3, -0.05], [s * 0.36, 0.35], [s * 0.44, 0], [s - 0.6, 0]], sweep: [[0, 0.8], [0.14, 0.15, 'out'], [s - 0.6, 0.1], [s - 0.3, 0]], ant: [[0, 0], [s * 0.6, 0.12], [s - 0.5, 0.8, 'back']], nod: [[0, -0.5], [0.2, 0.1], [0.4, -0.4], [s - 0.6, -0.25], [s - 0.45, 0.2]],
  htilt: [[0, 0], [0.4, 0.35], [s * 0.5, -0.3], [s - 0.6, 0]], shake: [[s - 0.6, 0], [s - 0.5, 0.9], [s - 0.35, 0.2], [s - 0.3, 0]], squash: [[0, 0.65], [0.12, -0.15], [0.3, 0.2], [0.45, 0]], curl: [[0, 0.1], [0.4, 0.5], [s, 0.2]] });
// it hit you: thrown back up off you, over on its side, and catching itself
const tumbled = (s) => ({ y: [[0, 0.05], [s * 0.35, 0.16, 'out'], [s * 0.6, 0.11], [s, 0.13]], pitch: [[0, -0.4], [s * 0.25, 1.0, 'out'], [s * 0.6, 0.1], [s, 0.22]], roll: [[0, 0], [s * 0.3, 0.7], [s * 0.6, -0.3], [s, 0]], asym: [[0, 0], [s * 0.3, 0.35], [s * 0.7, 0]],
  mid: [[0, 0.6], [s * 0.2, -0.3, 'out'], [s * 0.5, 0.3]], amp: [[0, 0.1], [s * 0.25, 0.3], [s * 0.45, 1.0], [s, 0.72]], rate: [[0, 7], [s, 4.6]], sweep: [[0, 0.8], [s * 0.2, 0]], squash: [[0, 0.4], [s * 0.15, -0.2], [s * 0.4, 0]], look: [[0, 0], [s * 0.6, 1]] });
// healed: it flutters down and lies still, the violet drains out of it from its tails to its feathers, it opens its wings and shakes them clean
const HEAL = { secs: 7.4, land: 1.0, rise: [1.4, 4.0], clean: 4.8, call: 5.5, off: 6.7, keys: { look: [[0, 0], [4.8, 0], [5.3, 1]], y: [[0, 0.13], [0.35, 0.16], [1.0, 0.03], [4.3, 0.03], [4.9, STANDING], [6.6, STANDING], [7.4, 0.15, 'out']], legs: [[0, 0], [0.8, 0.6], [4.3, 0.6], [4.8, 1], [6.7, 1], [7, 0]],
  mid: [[0, 0.2], [0.9, 0.4], [1.15, 0.0], [4.2, -0.02], [4.9, 1.25], [5.4, 0.35, 'out'], [6.2, 1.1], [6.65, 1.2], [6.8, 0.2]], amp: [[0, 0.9], [0.8, 0.5], [1.1, 0], [4.7, 0], [4.85, 0.14], [5.3, 0.1], [5.4, 0], [6.65, 0], [6.75, 1], [7.4, 0.7]], rate: [[0, 6], [1, 3], [4.7, 13], [5.4, 12], [6.7, 4.6]],
  shake: [[4.7, 0], [4.85, 1.1], [5.3, 0.3], [5.4, 0]], pitch: [[0, 0.5], [1.0, 0.05], [4.4, 0], [4.9, 0.35], [6.6, 0.3], [6.9, 0.7], [7.4, 0.2]], ant: [[0, 0.2], [1, 0], [4.2, 0], [4.7, 1, 'back']], nod: [[0.9, 0], [1.2, -0.4], [4.2, -0.4], [4.8, 0.1]], curl: [[1, 0.2], [2, 0.45], [4.8, 0.1]], roll: [[0, 0.4], [0.5, -0.3], [1, 0]] } };
// asleep where it came down: its beat runs out and its wings settle flat on the moss
const DOZE = { look: [[0, 0]], amp: [[0, 0.75], [1.2, 0.4], [1.8, 0]], rate: [[0, 4.6], [1.7, 2.6]], mid: [[0, 0.2], [1.6, 0.45], [2.4, 0.02]], legs: [[0, 0], [1.6, 0.6]], ant: [[0, 0.4], [1.8, 0]], nod: [[1.2, 0], [2, -0.4]], curl: [[1, 0.2], [2.2, 0.45]], roll: [[0, 0], [0.8, 0.12], [1.7, 0]] };

export class Gloamwing {
  // spec.jungle: the world it lives in (mire.js makeStage); spec.stands: where its reeds are, from its spot
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new GloamwingModel(this.jungle, this.home, spec.stands); this.shadeFx = new ShadeFx(this.jungle, this.model.holder);
    this.pose = { ...FLY }; this.base = { ...FLY }; this.from = { ...FLY };
    this.puffs = []; this.below = 0.08; this.aloft = true;                 // (it is hit under its chest: as low as a new jelly's Bubbles fly)
    const ph = IS_TOUCH ? '-phone' : ''; this.camera = { distance: LOOK.num('gloamwing-camera-distance' + ph, 1), pitch: LOOK.num('gloamwing-camera-tilt' + ph, 0.85), ahead: LOOK.num('gloamwing-camera-ahead' + ph, 0.15) };   // its fight view (elites.js `view`): back a little, so its whole circle is in it
    this.life = new Life(this);
    this.reset();
  }
  reset() {
    Object.assign(this.base, FLY); const P = this.model.perches[0];
    this.x = P.x; this.z = P.z; this.yaw = this.face; this.vx = this.vz = 0; this.turning = this.bank = 0; this.phase = 0; this.flapped = 0;
    this.met = this.healed = false; this.gaze = 0; this.voice = 9; this.sick = 0.85; this.line = -1; this.clock = this.softTill = 0; this.hurtAt = -9; this.count = 0; this.force = null; this.did = null; this.flow = false; this.side = 1;
    this.jig = this.jigV = 0; this.owed = this.skip = 0; this.fray = 0; this.rage = 0; this.aim = this.dome = this.pall = this.lee = null;
    this.clearPrints(); this.life.reset(); this.perch(0);
    Object.assign(this.model.pose, REST, { x: this.x, z: this.z, y: P.y + 0.03, yaw: this.yaw, flap: 1.32, legs: 1, grip: 1, pitch: 0.5 }); this.model.t = 0; this.model.reset();
  }
  clearPrints() { for (const p of this.puffs) if (p.w && this.e) this.drop(p.w); this.puffs.length = 0; this.shadeFx.hide(); }
  dispose() { this.clearPrints(); this.model.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys, fade = 0.14) { Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = fade; }
  hover() { this.play('hover', 9e9, {}, 0.25); }
  perch(i) { const P = this.model.perches[i]; this.on = i; this.play('perch', 8, { ...PERCHED, y: [[0, P.y + 0.03]] }, 0.5); }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  // the nearest place to (x, z) it may be: near its spot, and inside the bog's wall
  inside(x, z, to, roam = ROAM) { const d = hypot(x, z), k = d > roam ? roam / d : 1, E = PLAY - 0.2; to.x = clamp(x * k, -E - this.home.x, E - this.home.x); to.z = clamp(z * k, -E - this.home.z, E - this.home.z); return to; }
  // how far the ground falls across a circle r wide at (x, z); level: it's all on its high ground. No Warning hangs down the side of it, and it never comes down there
  drops(x, z, r) { let lo = 9, hi = -9; for (let i = 0; i < 17; i++) { const a = i * TAU / 16, d = i < 16 ? r : 0, y = this.model.ground(x + sin(a) * d, z + cos(a) * d); lo = min(lo, y); hi = max(hi, y); } return hi - lo; }
  level(x, z, r) { return this.drops(x, z, r) < 0.045 + 0.15 * r; }
  // you at (to.x, to.z) on the brink: the nearest place a circle r wide lies whole on top, still over you (homeward first), or else the flattest
  landing(to, r) {
    if (this.level(to.x, to.z, r)) return; const { x, z } = to, a = atan2(-x, -z); let best = 9;
    for (let d = 0.04; d < r; d += 0.035) for (let i = 0; i < 8; i++) {
      const b = a + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * TAU / 8, X = x + sin(b) * d, Z = z + cos(b) * d, q = this.drops(X, Z, r); if (q < best) { best = q; to.x = X; to.z = Z; }
      if (q < 0.045 + 0.15 * r) { to.x = X; to.z = Z; return; }
    }
  }
  turnTo(yaw, rate, dt, most = 9) { this.yaw += clamp(wrap(yaw - this.yaw) * (1 - exp(-rate * dt)), -most * dt, most * dt); }
  // flying to (x, z): it speeds up and slows down, never stops dead or turns on the spot
  steer(x, z, most, dt, rate = 3.5) {
    const dx = x - this.x, dz = z - this.z, d = hypot(dx, dz) || 1e-6, v = min(most, d * 3), k = 1 - exp(-rate * dt);
    this.vx += (dx / d * v - this.vx) * k; this.vz += (dz / d * v - this.vz) * k; this.inside(this.x + this.vx * dt, this.z + this.vz * dt, _a, ROAM + 0.1); this.x = _a.x; this.z = _a.z; return d;
  }
  moveTo(x, z, dt) { if (dt > 0) { this.vx = (x - this.x) / dt; this.vz = (z - this.z) / dt; } this.x = x; this.z = z; }
  say(mood) { this.voice = 0; if (this.near) sfx.gloamCall(mood); }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: it knows you're there
  sense(dt, P, quiet) {
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.quiet = quiet;
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z; this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2;
    return atan2(this.px - this.x, this.pz - this.z);
  }
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills, you = this.sense(dt, P, quiet), yaw0 = this.yaw; this.jelly = body; this.hit = hit; this.knock = knock;
    if (e.state === 'windup') { if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) { if (this.owner?.asleep) this.doze(dt); else this.alone(dt); }
    else {
      if (!this.met) { this.met = true; this.play('wake', WAKE.secs, { ...WAKE.keys, y: [[0, this.base.y], [1.62, this.base.y - 0.008], [1.85, this.base.y + 0.07, 'out'], [2.3, 0.15]] }); e.cool = max(e.cool, WAKE.secs - 0.2); }
      else if (this.move === 'perch' || this.move === 'home') this.hover();
      if (!e.angry && e.hp < e.maxHp * e.def.angry && this.move === 'hover' && !this.flow) { e.angry = true; e.cool = max(e.cool, TORN.secs); this.play('torn', TORN.secs, TORN.keys); }
      if (this.move === 'wake') { if (this.now(WAKE.open)) { this.say('wake'); sfx.gloamOpen(); } if (this.now(WAKE.off)) { sfx.gloamFlap(1); this.scales(this.model.chest, 14, 0.3); } }
      if (this.move === 'torn') this.tear();
      if (this.move === 'daze') { if (this.now(SLAP)) { sfx.gloamDust(); this.jigV += 3; this.gust(this.x, this.z, 1); for (const T of this.model.tips) { this.ring(T.x - this.home.x, T.z - this.home.z, 0.05, 0.2, 7); this.scales(T, 10, 0.5); } } const k = exp(-7 * this.t); this.inside(this.x + this.vx * k * dt, this.z + this.vz * k * dt, _a, ROAM + 0.1); if (this.level(_a.x, _a.z, 0.08)) { this.x = _a.x; this.z = _a.z; } this.reel(); }
      if (this.t > this.secs) { this.vx = this.vz = 0; this.hover(); }
      // it hangs in the air before you, drifting round, no further off than the shortest Range reaches
      if (this.move === 'hover' || this.move === 'torn' || this.move === 'tumble' || (this.move === 'wake' && this.t > WAKE.off + 0.15)) {
        const a = atan2(this.x - this.px, this.z - this.pz) + 0.35 * this.side; this.inside(this.px + sin(a) * KEEP, this.pz + cos(a) * KEEP, _c); this.steer(_c.x, _c.z, HOVER, dt);
      }
      if (this.move !== 'daze') this.turnTo(you, 5, dt);
    }
    this.sick += ((e.angry ? 1 : this.met ? 0.85 : 0.8) - this.sick) * (1 - exp(-3 * dt));
    this.dusting(dt, S.circle); this.draw(dt, you, yaw0);
  }
  // which attack (elites.js asks, then calls begin): its shade if you are close in front of it, else it circles; a dive always follows a circle
  pick() {
    if (this.force) { const f = this.force; this.force = null; return f; }
    if (this.flow) return 'dive';
    const S = this.e.def.skills, a = abs(wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw));
    return this.far < S.shade.near && a < 1.1 && this.did !== 'shade' ? 'shade' : 'circle';
  }
  begin(name) { this.round = 0; this.did = name; this.flow = false; this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e, was = this.move; e.state = 'idle'; e.locked = false;
    if (was === 'circle') { this.flow = true; e.cool = 0; this.hover(); return; }   // (its last dust is still filling: those Warnings stay; the dive follows at once)
    if (was === 'shade') { e.cool = S.shade.rest; this.hover(); return; }
    e.cool = this.caught ? S.dive.tumble : e.angry ? S.dive.angryDaze : S.dive.daze;   // the opening: a missed dive leaves it on the ground
    if (this.caught) this.play('tumble', e.cool, tumbled(e.cool), 0.05); else this.play('daze', e.cool, dazed(e.cool), 0.05);
    e.cool += S.dive.rest;
  }
  // you are meant to be under it in its shade, so it can come up from there, and back down, without its body catching you
  get soft() { return this.clock < this.softTill; }
  cancel() { this.clearPrints(); this.dome = this.pall = this.lee = null; this.flow = false; this.vx = this.vz = 0; this.hover(); }   // you left its ground (its Warnings are gone with e.tele)

  // everything falls asleep (elites.js lull): it folds up on its reeds if it is on them; else it sinks out of the air to lie flat on the moss
  doze(dt) {
    if (this.move === 'perch') { this.alone(dt); return; }
    if (this.move !== 'doze') { this.vx = this.vz = 0; this.play('doze', 9e9, { ...DOZE, y: [[0, this.base.y], [1.7, 0.03]] }, 0.4); }
  }
  // nobody about: it flies back to its reeds and folds up on them
  alone(dt) {
    if (this.move === 'perch') { if (this.t >= this.secs) this.t -= this.secs; this.turnTo(this.face, 1.5, dt); return; }
    if (this.settle(0, dt)) this.perch(0);
  }
  // on its way to sheaf `i`: over to it, high enough to come down on it; true once its feet are on it
  settle(i, dt, pace = 0.5) {
    const P = this.model.perches[i], top = P.y + 0.03;
    if (this.move !== 'home') this.play('home', 9e9, { y: [[0, this.base.y], [0.9, top + 0.07]], look: [[0, 0]], amp: [[0, 0.8]] }, 0.3);
    const d = this.steer(P.x, P.z, pace, dt, 4); if (d > 0.08) this.turnTo(atan2(P.x - this.x, P.z - this.z), 5, dt);
    if (this.keys.down || d > 0.035 || this.t < 0.9) { if (!this.keys.down) return false; }
    else this.keys = { ...this.keys, down: [[0, 0]], y: [[0, top + 0.07], [this.t, top + 0.07], [this.t + 0.45, top]], legs: [[this.t, 0], [this.t + 0.3, 1]], grip: [[this.t + 0.1, 0], [this.t + 0.4, 1]], pitch: [[this.t, 0.22], [this.t + 0.4, 0.7]], amp: [[this.t, 0.8], [this.t + 0.45, 0.35]] }, this.landed = this.t + 0.47;
    if (this.t < this.landed) return false;
    this.x = P.x; this.z = P.z; this.vx = this.vz = 0; return true;
  }
  tear() {
    this.fray = smooth(0.2, 1.4, this.t); this.rage = smooth(0.3, 1.2, this.t);
    if (this.now(0.2)) sfx.gloamRip(); if (this.now(TORN.cry)) { this.say('angry'); juice.feel('impact'); this.scales(this.model.chest, 26, 0.6); this.gust(this.x, this.z, 1.4); }
  }
  // down and dazed: it scrabbles about, and each try at its wings knocks more dust off them
  reel() { const s = this.secs; for (const at of [s * 0.34, s * 0.64]) if (this.now(at)) { sfx.gloamTwitch(); this.scales(this.model.tips[at < s * 0.5 ? 0 : 1], 6, 0.2); } if (this.now(s - 0.3)) { sfx.gloamFlap(1); this.gust(this.x, this.z, 0.8); this.scales(this.model.chest, 10, 0.35); } }

  // ---- the attacks' pieces
  get color() { return this.hue ||= hostile('gloamwing'); }
  tele(shape, half = 0.45) { const k = shape + half; return (this.teles ||= {})[k] ||= new TeleMaterial(this.color, shape, half); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) {
    const O = this.owner, at = this.spot(x, z, _w, 0.003), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume); v.rotation.y = yaw; this.e.tele.push(v); return [f, v];
  }
  round_(x, z, r) { return this.warn('dome', x, z, this.owner.flat, this.tele('circle'), _a.set(r, r, r), _c.set(r, r, r)); }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { if (w) this.owner.dropTele(this.e, w); }
  place(w, x, z, yaw = 0) { const at = this.spot(x, z, _w, 0.003); for (const m of w) { m.position.copy(at); m.rotation.y = yaw; } }
  gust(x, z, k) { const W = this.jungle.weave; W.pulse?.(this.home.x + x, this.home.z + z, k); W.spot(W.press, this.home.x + x, this.home.z + z, 0.1 + 0.05 * k, 1); }
  get dust() { return LOOK.list('gloamwing-dust', ['#efe6d2', '#cfc0dc', '#b08ad0']); }
  scales(p, n, speed = 0.3) { this.owner?.fx.burst(p, this.dust, n, 0.0032, speed, this.jungle.land.at(p.x, p.z) + 0.004); }   // the scales of its wings, that come off as dust
  // a soft cloud of its dust: `n` pale breaths over radius r, spreading and going out
  cloud(at, r, n, alpha = 0.3) { for (let i = 0; i < n; i++) { const a = i * 2.4, d = r * Math.sqrt((i + 0.5) / n); this.owner.fx.glow.emit(_b.set(at.x + sin(a) * d, at.y + 0.012, at.z + cos(a) * d), _pale.set(this.dust[i % 3]), r * 0.45, r * 0.95, 0.45 + 0.15 * Math.random(), alpha, _w.set(sin(a) * r * 0.9, 0.05 + 0.06 * Math.random(), cos(a) * r * 0.9), 0); } }
  // soft dull dust driven out low along the ground, from r round (x, z) to `far`, that hangs where it stops and thins
  ring(x, z, r, far, n) { const J = this.jungle; J.spray.burst(PUFF, J.land, this.home.x + x, this.home.z + z, this.owner.fx.low() ? n >> 1 : n, r, far * 0.75, far, { secs: 0.32, high: 0.008, size: far * 0.2, life: 0.62, colors: this.silts ||= LOOK.list('gloamwing-silt', ['#77735d', '#5b594a']) }); }
  streak(p, vx, vy, vz, size = 0.014, life = 0.24) { this.owner.fx.glow.emit(p, _hot.copy(this.color), size, size * 0.3, life, 0.9, _w.set(vx, vy, vz), 0.5); }
  struck(dmg, from, push) {
    const O = this.owner, c = _b.copy(this.P).setY(this.P.y + this.jelly.height * 0.5);
    this.hit(dmg, 'gloamwing', from); this.knock(from, push); O.fx.impact(c, this.color, 0.034, 14); O.fx.burst(c, this.dust, 6, 0.0035, 0.35, this.P.y);
  }

  // Circle: round and round you, tighter and faster, its middle following you a little late; every beat of its wings
  // shakes down a patch of dust behind it, that fills and bursts
  circleStart(S) {
    const secs = this.e.angry ? S.angrySecs : S.secs, dx = this.x - this.px, dz = this.z - this.pz;
    this.mx = this.px; this.mz = this.pz; this.a = atan2(dx, dz); this.r0 = clamp(hypot(dx, dz), S.to, S.from); this.side = -this.side; this.shed = this.beat = 0; this.speed = hypot(this.vx, this.vz);
    this.play('circle', secs, { look: [[0, 1]], pitch: [[0, 0.22], [0.3, 0.05]], amp: [[0, 0.72], [0.3, 0.8]], rate: [[0, 4.4], [secs, this.e.angry ? 6.4 : 5.6]], curl: [[0, 0.2], [0.4, 0.05]], ant: [[0, 0.5], [0.4, 0.85]], glare: [[0, 0], [secs * 0.6, 0.15], [secs, 0.5]] }, 0.3);
    sfx.gloamCircle(secs);
  }
  circle(S) {
    const dt = this.dt, k = this.t / this.secs, to = this.e.angry ? S.angryTo : S.to, most = this.e.angry ? S.angryPace : S.pace, follow = 1 - exp(-S.follow * dt);
    this.mx += (this.px - this.mx) * follow; this.mz += (this.pz - this.mz) * follow;
    const out = smooth(0, 0.22, k), r = mix(mix(this.r0, S.from, out), to, smooth(0.1, 0.95, k)); this.speed += (mix(most * 0.75, most, k) - this.speed) * (1 - exp(-5 * dt));
    // it flies as moths do, a dart and then a hang in the air, staring at you: that is when Bubbles (slower than its dart) catch it
    const beat = this.t % (S.dart + S.hang), on = smooth(0, 0.09, beat) * smooth(S.dart + 0.07, S.dart - 0.07, beat); this.a += this.side * this.speed * (0.08 + 0.92 * on) / r * dt;
    this.inside(this.mx + sin(this.a) * r, this.mz + cos(this.a) * r, _c); const q = 1 - exp(-16 * dt); this.moveTo(mix(this.x, _c.x, q), mix(this.z, _c.z, q), dt);
    this.turnTo(on > 0.5 ? atan2(this.vx, this.vz) + this.side * 0.18 : atan2(this.px - this.x, this.pz - this.z), on > 0.5 ? 14 : 9, dt, 14);
    // the dust: a trail of patches off every dart, falling where it was
    if (beat < this.beat) this.shed = 0; this.beat = beat;
    if (beat > S.first + this.shed * S.every && beat < S.dart && this.t < this.secs - 0.12) {
      this.shed++; if (!this.level(this.x, this.z, S.radius)) return false;
      const p = { x: this.x, z: this.z, t: 0, fuse: S.fuse, w: null, S }; this.puffs.push(p); p.w = this.round_(p.x, p.z, S.radius); sfx.gloamDust();
      for (const T of this.model.tails) this.scales(T, 3, 0.12);
    }
    return this.t >= this.secs;
  }
  // it bursts: the scales fly up in a cloud as wide as it hurts, thick while it does; then they thin, and come down turning
  scaleCloud(x, z, r) {
    const { spray, land } = this.jungle, X = this.home.x + x, Z = this.home.z + z, colors = this.dust, hot = this.color;
    spray.burst(PUFF, land, X, Z, this.owner.fx.low() ? 5 : 10, r * 0.2, r * 0.3, r, { secs: 0.22, high: 0.03, size: r * 0.45, life: 0.6, colors: this.pales ||= this.dust.slice(0, 2), hot });
    spray.burst(FLAKE, land, X, Z, 40, r * 0.2, r * 0.35, r, { secs: 1.15, high: 0.075, size: 0.0065, life: 1.35, colors, hot });
  }
  // every patch of dust on the ground: drifting down onto it as it fills, then it bursts
  dusting(dt) {
    for (let i = this.puffs.length - 1; i >= 0; i--) {
      const p = this.puffs[i], S = p.S; p.t += dt; this.fill(p.w, p.t / p.fuse);
      if (this.near) for (p.owed = (p.owed || 0) + 70 * dt; p.owed >= 1; p.owed--) { const a = Math.random() * TAU, r = S.radius * Math.sqrt(Math.random()), at = this.spot(p.x + sin(a) * r, p.z + cos(a) * r, _b), secs = max(0.15, p.fuse - p.t); this.jungle.spray.throw(FLAKE, at.x, at.y + 0.02 + 0.2 * secs, at.z, at.x, at.y + 0.004, at.z, secs, 0, 0.0055 + 0.004 * Math.random(), secs + 0.12, this.dust[Math.random() * 3 | 0]); }
      if (p.t < p.fuse) continue;
      this.puffs.splice(i, 1); this.drop(p.w); const at = this.spot(p.x, p.z), O = this.owner;
      sfx.gloamPuff(); O.fx.impact(_c.copy(at).setY(at.y + 0.014), this.color, 0.024, 9); this.scaleCloud(p.x, p.z, S.radius);
      if (blastHits(at, S.radius, this.P, this.jelly)) { this.struck(S.dmg, at, S.knock); juice.feel('impact'); }
    }
  }

  // Dive: up and back, wings thrown wide, eyespots glaring; it hangs, folds them, and drops on you
  diveStart(S) {
    const again = this.round > 0, w = again ? S.again : this.e.angry ? S.angryWindup : S.windup, h = w + S.strike, dx = this.x - this.px, dz = this.z - this.pz;
    this.when = { w, h, lock: w * S.lock, up: w * 0.6 }; this.aim = null; this.dome = null; this.caught = this.caught && again; 
    // it climbs on the far side of you from the camera, where you see its eyespots light; from behind you it goes up over your head
    const cam = this.owner.camera.position, c = atan2(this.P.x - cam.x, this.P.z - cam.z), a = c + clamp(wrap(atan2(dx, dz) - c), -0.8, 0.8); this.ox = sin(a); this.oz = cos(a);
    this.play('dive', h, { look: [[0, 1], [w, 0.4], [h, 0]], y: [[0, this.base.y], [w * 0.14, max(0.05, this.base.y - 0.03)], [w * 0.62, S.high, 'out'], [w * 0.9, S.high + 0.02], [w, S.high + 0.025], [h, 0.035, 'in']],
      pitch: [[0, this.base.pitch], [w * 0.4, 0.75, 'out'], [w * 0.8, 0.95], [w * 0.97, 0.5], [w + 0.05, -0.95, 'out'], [h, -0.7]], mid: [[0, 0.2], [w * 0.55, 0.3], [w * 0.68, 0.12, 'back'], [w * 0.9, 0.22], [w, 0.7], [h, 0.55]],
      amp: [[0, 1.05], [w * 0.5, 0.95], [w * 0.62, 0.05], [w * 0.92, 0.09], [w, 0]], rate: [[0, 6.5], [w * 0.55, 6.5], [w * 0.62, 13]], sweep: [[w * 0.9, 0], [w + 0.04, 1.0, 'out'], [h, 1.05]], glare: [[0, 0.3], [w * 0.62, 1.3, 'out'], [w, 1.6], [h, 0.6]],
      ant: [[0, 0.6], [w * 0.7, 1], [w, 0.9], [w + 0.08, 0, 'out']], curl: [[0, 0.1], [w * 0.7, 0.6], [w, 0.5], [w + 0.06, -0.05, 'out']], shake: [[w * 0.6, 0], [w * 0.75, 0.5], [w * 0.95, 0.8], [w, 0]], squash: [[0, 0], [w * 0.14, 0.3], [w * 0.4, -0.15], [w * 0.7, 0], [w, 0.15], [w + 0.06, -0.3, 'out']] }, 0.1);
    sfx.gloamRise(w);
  }
  dive(S) {
    const t = this.t, dt = this.dt, { w, h, lock, up } = this.when;
    if (!this.aim) {
      const T = this.inside(this.px, this.pz, _c, ROAM + 0.05); this.landing(T, S.radius);
      this.tx = T.x; this.tz = T.z;
      this.dome ||= this.round_(T.x, T.z, S.radius); this.place(this.dome, T.x, T.z);
      if (t >= lock) { this.aim = { x: T.x, z: T.z }; if (this.near) sfx.gloamLock(); }
    }
    this.fill(this.dome || [], t / h);
    if (t < w) { this.inside(this.tx + this.ox * S.back, this.tz + this.oz * S.back, _c); this.steer(_c.x, _c.z, 1.1, dt, 6); this.turnTo(atan2(this.tx - this.x, this.tz - this.z), 14, dt, 14); this.x0 = this.x; this.z0 = this.z; if (t > up && Math.random() < 40 * dt) this.streak(_b.copy(this.model.tips[Math.random() < 0.5 ? 0 : 1]), 0, -0.1, 0, 0.008); return false; }
    const u = clamp((t - w) / S.strike, 0, 1), k = u ** 1.5, A = this.aim;
    if (this.now(w)) sfx.gloamDive(S.strike);
    this.moveTo(mix(this.x0, A.x, k), mix(this.z0, A.z, k), dt); this.yaw = atan2(A.x - this.x0, A.z - this.z0);
    for (const T of this.model.tails) this.streak(_b.copy(T), 0, 0.12, 0, 0.02, 0.28); this.streak(_b.copy(this.model.chest), 0, 0.2, 0, 0.03, 0.2);
    if (t < h) return false;
    // down: it hits the ground with its whole body
    this.drop(this.dome); this.dome = null; const at = this.spot(A.x, A.z), O = this.owner;
    sfx.gloamLand(); juice.feel('impact-big'); this.jigV += 5; this.gust(A.x, A.z, 2);
    const got = blastHits(at, S.radius, this.P, this.jelly); if (got) { this.caught = true; this.struck(S.dmg, at, S.knock); }
    O.fx.impact(_c.copy(at).setY(at.y + 0.02), this.color, 0.045, 18); this.cloud(at, S.radius * 1.1, 9, 0.4); this.scales(_c, 26, 0.7);
    this.ring(A.x, A.z, S.radius * 0.7, S.radius * 1.9, 16);
    for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; this.streak(this.spot(A.x + sin(a) * S.radius * 0.5, A.z + cos(a) * S.radius * 0.5, _b, 0.014), sin(a) * 0.9, 0.16, cos(a) * 0.9, 0.024, 0.28); }
    this.vx = sin(this.yaw) * 0.55; this.vz = cos(this.yaw) * 0.55;
    if (this.round < (this.e.angry ? S.angryDives : S.dives) - 1) { this.round++; this.diveStart(S); return false; }   // torn: straight back up for another
    return true;
  }

  // Shade: it climbs over you with its wings wide, its dust catches, and it flies its star, slower than you swim. The one
  // place the dust doesn't burn is under it
  shadeStart(S) {
    const Q = this.Q = onBeat(this.owner).Q, w = onBeat(this.owner).first(S.warn * Q), end = w + S.points * S.leg * Q, all = end + S.settle, B = this.base;
    this.when = { w, end }; this.pall = this.lee = null; this.burnt = -9; this.x0 = this.x; this.z0 = this.z;
    this.star(S);
    this.play('shade', all, { look: [[0, 1], [w * 0.7, 0.8], [w, 0.25], [end, 0.25], [all, 1]], y: [[0, B.y], [w * 0.22, max(0.06, B.y - 0.035)], [w * 0.75, S.high + 0.03, 'out'], [w - 0.1, S.high + 0.035], [w + 0.06, S.high - 0.02, 'in'], [w + 0.4, S.high], [end, S.high], [all, FLY.y]],
      pitch: [[0, 0.22], [w * 0.3, 0.05], [w * 0.7, 0.85, 'out'], [w - 0.1, 0.95], [w + 0.05, 0.02, 'in'], [w + 0.4, 0.12], [end, 0.12], [end + S.settle * 0.4, 0.5, 'out'], [all, 0.22]], mid: [[0, 0.2], [w * 0.5, 0.5], [w - 0.12, 1.05, 'out'], [w, -0.3, 'in'], [w + 0.2, 0.1], [end, 0.1], [all, 0.22]],
      amp: [[0, 0.72], [w * 0.55, 0.7], [w - 0.15, 0.06], [w + 0.05, 0.05], [w + 0.5 * Q, 0.42], [end, 0.42], [end + 0.1, 0.9, 'out'], [all, 0.72]], rate: [[0, 4.4], [w * 0.5, 2 / Q], [w, 1 / Q], [end, 1 / Q], [all, 4.4]],
      shake: [[0, 0], [w * 0.4, 0.2], [w * 0.8, 1], [w - 0.02, 1.1], [w + 0.05, 0], [end, 0], [end + 0.12, 0.9], [all, 0]], glare: [[0, 0.1], [w * 0.7, 1.3, 'out'], [w, 1.6], [w + 0.4, 0.7], [end, 0.7], [all, 0]], ant: [[0, 0.5], [w * 0.6, 1, 'back'], [w, 0.3, 'in'], [w + 0.4, 0.8], [end, 0.8], [all, 0.5]],
      curl: [[0, 0.2], [w * 0.7, 0.5], [w, -0.1, 'in'], [end, -0.05], [all, 0.2]], squash: [[0, 0], [w * 0.22, 0.25], [w * 0.5, -0.1], [w, 0.1], [w + 0.05, -0.25, 'out'], [w + 0.3, 0]] }, 0.16);
    sfx.gloamOpen(); sfx.gloamRise(w);
  }
  // where its star goes: the first point where it is, or nearer you if you're far off; the rest of it over you, or as near that as the whole star has level ground under it
  star(S) {
    const dx = this.x - this.px, dz = this.z - this.pz, d = hypot(dx, dz) || 1, k = min(1, S.near / d), fx = this.px + dx * k, fz = this.pz + dz * k, R = S.star, want = d > 0.02 ? atan2(-dx, -dz) : atan2(-fx, -fz);
    let best = 9;
    for (let near = 0; near <= 6; near++) for (let i = 0; i < 16; i++) {
      const a = want + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * TAU / 16, X = mix(fx, 0, near / 6), Z = mix(fz, 0, near / 6), cx = X + sin(a) * R, cz = Z + cos(a) * R, q = this.drops(cx, cz, R + S.radius * 0.8);
      if (q < best) { best = q; this.cx = cx; this.cz = cz; this.a0 = a + PI; } if (q < 0.1) return;
    }
  }
  // how far on it is `b` beats after the dust catches: which leg, how much of that leg it has flown, eased (it hangs `hang` beats at each point first), and the way that leg goes
  leg(S, b) { const i = clamp(Math.floor(b / S.leg), 0, S.points - 1), u = clamp((b - i * S.leg - S.hang) / (S.leg - S.hang), 0, 1), a = S.ease, m = 2 * a * (1 - a); _leg.i = i; _leg.u = u < a ? u * u / m : u > 1 - a ? 1 - (1 - u) ** 2 / m : (u - a / 2) / (1 - a); return _leg; }
  point(S, i) { const a = this.a0 + (this.e.angry ? -1 : 1) * i * 2 * TAU / S.points; _pt.x = this.cx + sin(a) * S.star; _pt.z = this.cz + cos(a) * S.star; return _pt; }
  where(S, b, to) { const { i, u } = this.leg(S, b), { x, z } = this.point(S, i), p = this.point(S, i + 1); to.x = mix(x, p.x, u); to.z = mix(z, p.z, u); return to; }
  shade(S) {
    this.softTill = this.clock + 0.8;
    const t = this.t, dt = this.dt, { w, end } = this.when, b = (t - w) / this.Q, O = this.owner, fl = O.fx, R = S.radius;
    // over to the first point; then round the star, turning toward the next leg `lean` beats before it sets off along it
    if (t < w) { this.where(S, 0, _c); const k = smooth(0, 0.85, t / w); this.moveTo(mix(this.x0, _c.x, k), mix(this.z0, _c.z, k), dt); }
    else { this.where(S, min(b, S.points * S.leg), _c); this.moveTo(_c.x, _c.z, dt); }
    { const n = clamp(Math.floor((b + S.lean - S.hang) / S.leg), 0, S.points - 1), { x, z } = this.point(S, n), q = this.point(S, n + 1), to = t < w * 0.5 ? atan2(this.px - this.x, this.pz - this.z) : t < end ? atan2(q.x - x, q.z - z) : this.yaw; this.turnTo(to, 9, dt, 9); }
    { const beat = TAU * b + PI - 0.4, on = smooth(w * 0.4, w, t); this.phase += wrap(beat - TAU * dt / this.Q - this.phase) * on * (1 - exp(-20 * dt)); }   // (its wings come down on every beat)
    if (t >= end) { if (this.pall) { this.drop(this.pall); O.dropTele(this.e, this.lee); this.pall = this.lee = null; this.shadeFx.hide(); sfx.gloamDust(); this.scales(this.model.chest, 16, 0.4); this.gust(this.x, this.z, 0.8); } return t >= this.secs; }
    if (!this.pall) {
      this.pall = this.warn('dome', this.cx, this.cz, O.flat, this.pallMat ||= this.faint(this.cutAt(new TeleMaterial(this.color), S.cut), 'ground'), _a.set(S.reach, S.reach, S.reach), _c.set(S.reach, S.height, S.reach));
      this.lee = [O.mark(this.e, O.flat, this.leeMat ||= this.faint(safeSpot(), 'lee'), this.spot(this.x, this.z, _w, 0.004), _a.set(R, R, R))]; this.lee[0].renderOrder = 4;
    }
    this.fill(this.pall, t / w); this.place(this.lee, this.x, this.z);
    const since = b - Math.floor(b), glow = t < w ? 0 : exp(-since * 5); this.pall[0].material.opacity = t < w ? 1 : 0.75 + 1.2 * glow;   // (it flares on the beat)
    { const [a, c] = this.model.tips, at = this.spot(this.cx, this.cz, _w); this.shadeFx.show(at.x, at.y, at.z, S.reach, S.cut, this.home.x + this.x, this.home.z + this.z, this.yaw, R, clamp(hypot(a.x - c.x, a.z - c.z) / (2 * SPAN), 0.3, 1), t < w ? t / w : 1, glow); }
    this.ash(S, b, dt);
    if (this.now(w)) { sfx.gloamClap(); juice.feel('impact-big'); this.gust(this.x, this.z, 2); fl.impact(_c.copy(this.model.chest), this.color, 0.05, 18); this.scales(_c, 24, 0.7); }
    // every beat it all goes up at once, from the ground to over any jump; whoever is out from under it is burnt, and then not again for `again` beats
    const n = Math.floor(b + 1e-6);
    if (t < w - 1e-7 || n >= S.points * S.leg || !this.now(w + n * this.Q)) return false;
    sfx.gloamPuff(); this.jigV += 1.4; this.flare(S);
    const y = this.spot(this.px, this.pz, _w).y, flat = abs(y - this.spot(this.cx, this.cz, _w).y) < S.cut;
    if (flat && b > this.burnt + S.again - 0.01 && this.P.y < y + S.height && hypot(this.px - this.cx, this.pz - this.cz) < S.reach && hypot(this.px - this.x, this.pz - this.z) > R) {
      this.burnt = b; this.struck(S.dmg, _dir.copy(this.P).multiplyScalar(2).sub(this.spot(this.x, this.z, _w)), S.knock); juice.feel('impact');   // (shoved back toward the shade)
    }
    return false;
  }
  // the dust and its shadow show the ground (gloamwing-shade.js): its Warnings are little more than their outlines
  faint(m, name) { const v = m.uniforms.uPlain.value; v.y = LOOK.num(`gloamwing-${name}-fill`, 0.005); v.z = LOOK.num(`gloamwing-${name}-filled`, 0.01); v.w = LOOK.num(`gloamwing-${name}-front`, 0.2); return m; }
  cutAt(m, cut) { m.uniforms.uCut.value = cut; return m; }
  // out in the open, over its ground, at (r, a) from it: false where the shade is now or will be `on` beats from now
  open(S, b, on) { const a = Math.random() * TAU, d = S.radius + 0.05 + (0.75 - S.radius) * Math.sqrt(Math.random()); _d.x = this.x + sin(a) * d; _d.z = this.z + cos(a) * d; this.where(S, max(0, b + on), _c); return hypot(_c.x - _d.x, _c.z - _d.z) > S.radius + 0.02 && abs(this.model.ground(_d.x, _d.z)) < S.cut; }
  // the dust coming down, more of it as the Warning fills, burning once it has caught
  ash(S, b, dt) {
    const lit = b > 0, many = LOOK.num('gloamwing-ash', 260) * (this.owner.fx.low() ? 0.6 : 1) * (lit ? 1 : smooth(-S.warn, 0, b)), secs = 0.8, J = this.jungle;
    for (this.owed2 = (this.owed2 || 0) + many * dt; this.owed2 >= 1; this.owed2--) {
      if (!this.open(S, b, secs / this.Q)) continue;
      const at = this.spot(_d.x, _d.z, _w), h = S.height * (0.35 + 0.65 * Math.random());
      J.spray.throw(FLAKE, at.x, at.y + h, at.z, at.x, at.y + 0.004, at.z, secs, 0, 0.009 + 0.007 * Math.random(), secs + 0.15, lit ? this.embers[Math.random() * 3 | 0] : this.dust[Math.random() * 3 | 0], lit ? this.color : null);
    }
  }
  get embers() { return LOOK.list('gloamwing-embers', ['#ffd070', '#ff9a00', '#ff6a10']); }
  // the beat: it flares in the air all round, as high as it burns
  flare(S) { const n = this.owner.fx.low() ? 44 : 80, b = (this.t - this.when.w) / this.Q; for (let i = 0; i < n; i++) if (this.open(S, b, 0.5)) { const at = this.spot(_d.x, _d.z, _b), h = S.height * (i / n) ** 1.3; at.y += h + 0.01; this.owner.fx.glow.emit(at, _hot.copy(this.color), 0.075 + 0.045 * Math.random(), 0.014, 0.32, 1, _w.set(0, 0.3, 0), 0); } }

  // ---- beaten: it isn't broken, it's well
  beaten() { this.softTill = 0; this.clearPrints(); this.healed = true; this.dome = this.pall = this.lee = null; this.vx = this.vz = 0; this.play('heal', HEAL.secs, HEAL.keys, 0.2); }
  // for the rest of the run (elites.js decor): it lives on its high ground (gloamwing-life.js)
  after(dt, P, quiet) {
    const you = this.sense(dt, P, quiet), yaw0 = this.yaw; this.jelly ||= { height: 0.1 };
    if (this.owner?.asleep) this.doze(dt);
    else if (this.move === 'heal') {
      this.line = this.t < HEAL.rise[0] ? -1 : mix(-0.02, 1.15, clamp((this.t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]), 0, 1));
      if (this.now(HEAL.land)) { sfx.gloamTwitch(); this.gust(this.x, this.z, 0.8); }
      if (this.now(HEAL.rise[0] + 0.1)) sfx.gloamHeal();
      this.fray = min(this.fray, smooth(HEAL.rise[1], HEAL.rise[0], this.t)); this.rage = min(this.rage, this.fray);
      if (this.now(HEAL.rise[1])) { this.sick = 0; this.line = -1; this.gust(this.x, this.z, 1.6); }
      if (this.now(HEAL.clean)) { sfx.gloamOpen(); this.scales(this.model.chest, 30, 0.45); }
      if (this.now(HEAL.call)) this.say('well');
      if (this.now(HEAL.off)) { sfx.gloamFlap(0.8); this.gust(this.x, this.z, 0.8); }
      if (this.t > HEAL.clean) this.turnTo(you, 2.5, dt);
      if (this.t >= HEAL.secs) this.life.start();
    } else this.life.update(dt, you);
    this.draw(dt, you, yaw0);
  }

  // ---- what it's doing now, onto the model
  draw(dt, toward, yaw0) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0.4 : 1;
    for (let i = 0; i < CH.length; i++) { const q = CH[i], v = K[q] ? read(K[q], t) : FLY[q]; O[q] = B[q] = this.from[q] + (v - this.from[q]) * k; }
    // the beat: down harder than up, its body lifted by each stroke, and dropping between two
    const was = this.phase; this.phase += TAU * O.rate * dt; const p = this.phase, air = smooth(0.05, 0.11, O.y) * (1 - O.grip), beat = clamp(O.amp / 0.7, 0, 1.4) * air;
    O.flap = O.mid + O.amp * sin(p + 0.45 * sin(p)); O.y += (0.011 * cos(p - 0.5) + 0.009 * sin(c * 1.9) + 0.005 * sin(c * 4.3)) * beat * calm; O.pitch += 0.09 * sin(p - 0.7) * beat * calm;
    if (O.amp > 0.4 && O.rate < 9 && Math.floor((was + PI) / TAU) !== Math.floor((p + PI) / TAU) && this.near) { sfx.gloamFlap(clamp(0.25 + (O.amp - 0.5) * 0.8, 0.2, 0.8) * (this.healed ? 0.5 : 1)); if (O.y < 0.2) { const W = this.jungle.weave; W.spot(W.press, this.home.x + this.x, this.home.z + this.z, 0.09, 0.35); } }
    // it leans into its turns and tips forward as it goes; a soft wander, as moths have
    const dts = max(dt, 1e-4), sy = sin(this.yaw), cy = cos(this.yaw), fwd = this.vx * sy + this.vz * cy, aside = this.vx * cy - this.vz * sy;
    this.turning += (wrap(this.yaw - (yaw0 ?? this.yaw)) / dts - this.turning) * (1 - exp(-9 * dt)); this.bank += (clamp(-this.turning * 0.13 - aside * 0.5, -0.85, 0.85) - this.bank) * (1 - exp(-8 * dt));
    if (this.move !== 'dive') O.pitch -= clamp(fwd, -0.6, 1.4) * 0.16 * air; O.roll += this.bank * air * calm;
    const wander = air * beat * (this.move === 'dive' || this.move === 'shade' ? 0 : 1) * calm;
    this.jigV += (-150 * this.jig - 10 * this.jigV) * min(dt, 0.04); this.jig += this.jigV * min(dt, 0.04); O.squash += clamp(this.jig * 0.05, -0.3, 0.3);
    const pop = e?.dead ? 0 : e?.hitPop || 0; O.roll += (e?.dead ? 0 : e?.flinch || 0) * 0.6; O.pitch += (e?.dead ? 0 : e?.tilt || 0) * 0.5; O.squash += pop * 0.25; O.flap += pop * 0.2;
    if (pop > 0.5 && this.hurtAt < c - 0.55 && this.near) { this.hurtAt = c; sfx.gloamHurt(); this.scales(M.chest, 3, 0.25); }   // (0.55 s apart: every hit at the Fire rate you start with, and never a drone at a fast one)
    this.voice += dt; if (this.voice < 0.8) O.ant += 0.3 * smooth(0, 0.1, this.voice) * smooth(0.8, 0.3, this.voice);
    this.gaze += (clamp(wrap(toward - this.yaw), -1.1, 1.1) * O.look - this.gaze) * (1 - exp(-7 * dt)); O.hyaw += this.gaze;
    O.yaw = this.yaw; O.x = this.x + sy * O.ahead + wander * (0.010 * sin(c * 2.7) + 0.006 * sin(c * 5.9)); O.z = this.z + cy * O.ahead + wander * (0.010 * cos(c * 2.2) + 0.006 * sin(c * 6.7 + 1));
    O.y = max(O.y, 0.024);
    for (const q in M.pose) M.pose[q] = O[q];
    M.sick = this.sick; M.line = this.line; M.hope = this.healed ? 1 : 0.1; M.rage = this.healed ? 0 : this.rage; M.fray = this.fray; M.glare = O.glare;
    M.uniforms.uFlash.value = pop * LOOK.num('gloamwing-flash', 0.12); M.uniforms.uGround.value = this.home.y;
    if (this.owner?.unseen(e)) return; this.owed += dt; if (this.far > 2.6 && e?.state !== 'windup' && ++this.skip % 4) return;
    M.update(this.owed); this.owed = 0;
  }
}
