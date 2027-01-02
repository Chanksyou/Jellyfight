// The Lampback's fight: the jungle's second Elite of its own (its body: src/lampback-model.js; its numbers: content/elites.kdl).
//
// It plants the jungle's Lantern boughs: their buds grow on its back, between its leaves, until they are ripe. The
// sickness in its root stopped them ripening, so it curls round them on the high ground. The buds lean to the jelly's
// light, and it takes the jelly for a thief: it is afraid, not angry, and always turns to face you (slowly).
// It walks as a real pangolin does: upright on its back legs, leaning forward, its paws wringing at its chest, rolling from
// foot to foot (`waddle`); fighting for its life it drops to all fours and gallops after you (`bound`).
// What it does depends on where you are (`pick`), and every third time it rolls:
//   stomp close: it dances on the spot, a foot on every beat. Half the ground round it, left then right then left: you
//         sway from side to side in time with it. Then it throws up its arms and flops on its belly on you
//   row   further off: it marches on the spot, and a row of sick buds comes up out of the ground, one every half beat, creeping
//         after you: it can only bend so fast, so lead it round. Never twice in a row
//   tail  behind it: the tail cracks round low through the half circle behind it (jump it), goes on up over its back, and
//         comes down where you were
//   roll  every third, and after a row if you're still far: five sick buds come up in a ring round you; it curls up and is
//         knocked from one to the next like a pinball, a star it draws before it starts. Last of all it comes straight at you
//         and ends on its side, legs kicking, for tip= s: your moment to hit it
// Under angry= of its Health a bud on its back opens by itself and its Glimmers go to you. It panics: it gallops, it dances
// on after its first go, its row splits in two, its roll comes back at you, and it gets up after angryTip= s.
// Beaten, it heals, and for the rest of the run lives on its high ground (src/lampback-life.js).
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over STAND, blended in from
// whatever it was doing; the legs step by themselves (`walk`), and the body rides on them (`draw`).
// `tall` is how upright it stands: `draw` adds TALL to the pose, so a move's keys are the same on two legs or four.
import * as THREE from 'three';
import { LampbackModel, REST, STANCE, BALL, RIPE, smooth } from './lampback-model.js';
import { TeleMaterial, hostile, laneHits, arcHits, blastHits, floorShapeHits } from './vfx.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { Life } from './lampback-life.js';
import { onBeat } from './on-beat.js';
import { IS_TOUCH } from './touch.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, PI, max, min, sign } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a));
const STAND = { ...REST, ahead: 0, aside: 0, twist: 0, look: 1 }, CH = Object.keys(STAND);   // ahead, aside: the body off its feet; twist: the body off its heading; look: how much its head follows you
const LOW = REST.y, ROAM = 0.4, ROLLROAM = 0.72, STROLL = 0.15, GALLOP = 0.32, TURN = 2.0;   // its height on all fours; how far from its spot it walks, and rolls; how fast it walks and gallops (m/s) and turns (rad/s)
const TALL = { pitch: 0.74, y: 0.056, bow: 0.6, hp: -0.62, tb: 1.0 }, UPRIGHT = new Set(['stand', 'stroll', 'greet', 'row', 'stomp']);   // what standing up adds; the moves it does on two legs
// its brows (worried, or - furious) and ears (up, or - flat back) in each move
const MOOD = { stand: [0.5, 0.6], startle: [1, -0.6], panic: [1, -1], alone: [0.2, -0.7], tip: [1, -0.5], heal: [0.8, 0.2], stomp: [-1, -0.7], row: [-0.8, 0.9], tail: [-1, -1], roll: [-0.6, -1],
  nap: [0.2, -0.8], greet: [0.9, 1.1], stroll: [0.5, 0.7], dig: [0, 0.4], chase: [-0.4, 1], sun: [0.4, 0] };
const STAR = TAU * 2 / 5;                                             // from one point of its star to the next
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
export class Lampback {
  // spec.jungle: the world it lives in (jungle.js makeStage)
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new LampbackModel(this.jungle, this.home);
    this.pose = { ...STAND }; this.base = { ...STAND }; this.from = { ...STAND };
    this.feet = this.model.feet.map((f, i) => Object.assign(f, { i, t: 1, long: 1, x0: 0, z0: 0, x1: 0, z1: 0, high: 0, lands: null }));
    this.marks = []; this.below = 0.05;
    const ph = IS_TOUCH ? '-phone' : '', cam = (n, d) => LOOK.num(`lampback-camera-${n}${ph}`, d);
    this.camera = { distance: cam('distance', 0.95), pitch: cam('tilt', 0.7), ahead: cam('ahead', 0.22) };   // its fight view (elites.js `view`): standing up, its face was behind the health bar
    this.reset();
  }
  reset() {
    Object.assign(this.base, STAND); this.x = this.z = 0; this.yaw = this.face; this.speed = 0; this.turning = 0;
    this.met = this.healed = false; this.gaze = 0; this.voice = 9; this.sick = 0.85; this.line = -1; this.clock = 0; this.count = 0; this.force = null;
    this.spin = this.hop = this.jig = this.jigV = 0; this.owed = this.skip = 0; this.planted = 0; this.life = null;
    this.tall = this.over = this.overV = this.vx = this.vz = 0; this.brow = 0.2; this.ear = -0.7; this.round = 1; this.lastFoot = 2;   // upright; leaning over one foot; how it really moves; its face; which way round you it goes
    this.did = this.glimmers = null; this.forget();
    this.clearPrints(); this.model.clearPlants(); this.play('alone', ALONE.secs, ALONE.keys); this.t = 1.6;
    for (const f of this.feet) { this.wants(f.i, _a); f.x = _a.x; f.z = _a.z; f.t = f.long = 1; f.up = 0; f.lands = null; }
    Object.assign(this.model.pose, this.base, { yaw: this.yaw }); this.model.t = 0; this.model.reset();
  }
  forget() { this.half = this.lane = this.aim = this.flop = this.star = null; this.blows = []; }   // the Warnings it was showing (they go with e.tele), and what they were for
  // what's still out there: its row's buds, and its star's
  clearPrints() { for (const m of this.marks) if (m.bud) m.bud.on = m.bud.sick = false; this.marks = []; }
  dispose() { this.clearPrints(); this.model.dispose(); }
  // what fights it (elites.js) once, before it does anything
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys) { Object.assign(this.from, this.base); this.move = move; this.t = this.since = 0; this.secs = secs; this.keys = keys; this.fade = 0.16; }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  // a point on the ground, (x, z) from its spot, h up
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  // no further out than `roam`, or than it already is (its roll ends further out: it walks back from there, never jumps)
  keepIn(x, z, roam = ROAM) { roam = max(roam, hypot(this.x, this.z)); const d = hypot(x, z), k = d > roam ? roam / d : 1; this.x = x * k; this.z = z * k; }
  turnTo(yaw, rate, dt, most = TURN * (this.e?.angry ? 2 : 1)) { const d = wrap(yaw - this.yaw), step = clamp(d * (1 - Math.exp(-rate * dt)), -most * dt, most * dt); this.yaw += step; }
  say(mood) { this.voice = 0; if (this.near) sfx.lampCall(mood); }

  // ---- its four feet: each stays where it was put until it steps, two at a time across from each other (a trot)
  wants(i, to) { const k = i > 1 ? 1 - 0.4 * this.tall : 1, a = STANCE[i][0] * k, f = STANCE[i][1] * k, lead = this.speed * 0.14 * (1 - this.tall), y = this.yaw; return to.set(this.x + cos(y) * a + sin(y) * (f + lead), 0, this.z - sin(y) * a + cos(y) * (f + lead)); }
  // stomp: it goes up slowly, hangs, and comes down in the last fifth
  step(i, x, z, long, high = 0.018, lands = null, stomp = false) { const f = this.feet[i]; Object.assign(f, { x0: f.x, z0: f.z, x1: x, z1: z, t: 0, long, high, lands, stomp }); }
  walk(dt, free) {
    for (const f of this.feet) {
      if (f.t >= 1) continue;
      f.t = min(1, f.t + dt / f.long); const k = smooth(0, 1, f.t);
      f.x = mix(f.x0, f.x1, k); f.z = mix(f.z0, f.z1, k); f.up = f.high * (f.stomp ? smooth(0, 0.5, f.t) * (1 - clamp((f.t - 0.82) / 0.18, 0, 1) ** 2) : sin(PI * f.t ** 0.8));
      if (f.t >= 1) { f.up = 0; const done = f.lands; f.lands = null; if (done) done(); else if (this.near) this.tread(f); }
    }
    if (this.tall > 0.5) for (const i of [0, 1]) { const f = this.feet[i]; this.wants(i, _a); f.x = _a.x; f.z = _a.z; f.t = 1; f.up = 0; f.lands = null; }   // (its front feet are its hands: they come down wherever it is)
    if (!free) return;
    if (this.tall > 0.5) this.waddle(); else if (this.e?.angry && !this.healed) this.bound(); else this.trot();
  }
  // upright: one foot, then the other, each swung well past where it stands; standing still it only puts right what has got left behind
  waddle() {
    const F = this.feet, i = this.lastFoot === 2 ? 3 : 2, v = hypot(this.vx, this.vz), go = v > 0.03; if (F[2].t < 1 || F[3].t < 1) return;
    for (const k of go ? [i] : [i, 5 - i]) {
      this.wants(k, _a); const x = _a.x - F[k].x, z = _a.z - F[k].z, along = go ? (x * this.vx + z * this.vz) / v : 0, off = go ? abs(x * this.vz - z * this.vx) / v : hypot(x, z);
      if (along < 0.010 && off < 0.018) continue;
      const long = clamp(0.36 - v * 0.6, 0.24, 0.34); this.step(k, _a.x + this.vx * long * 1.8, _a.z + this.vz * long * 1.8, long, 0.020 + min(0.014, v * 0.1)); this.lastFoot = k; return;
    }
  }
  // a gallop: both back feet, then both front, each pair leaving just before the other lands
  bound() {
    const F = this.feet, [p, q] = this.lastPair === 2 ? [0, 1] : [2, 3], o = p ? 0 : 2, v = hypot(this.vx, this.vz); if (F[p].t < 1 || F[q].t < 1 || F[o].t < 0.65) return;
    const need = (i) => this.wants(i, _a).distanceTo(_b.set(F[i].x, 0, F[i].z)); if (max(need(p), need(q)) < 0.014) { if (v < 0.03) this.lastPair = p; return; }
    const long = clamp(0.2 - v * 0.15, 0.13, 0.2); for (const i of [p, q]) { this.wants(i, _a); this.step(i, _a.x + this.vx * long * 1.5, _a.z + this.vz * long * 1.5, long, 0.014 + min(0.022, v * 0.1)); } this.lastPair = p;
  }
  // on all fours at its ease: two at a time across from each other. A pair goes when either of it is far from where it wants to be, and the other pair is down
  trot() {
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
  // it comes up to you, backs off if you're on its toes, and otherwise goes round you, one way and then the other when its ground runs out
  pace(dt, toward) {
    const wild = this.e.angry, off = this.far > 0.5 ? 0 : this.far < 0.2 ? PI : this.round * PI / 2, way = toward + off, v = (wild ? GALLOP : STROLL) * min(1, (this.t - this.since) / 0.4), x = this.x, z = this.z, out = hypot(x, z), home = out > ROAM ? v * dt * 0.7 / out : 0;   // (`since`: when it last turned round; `home`: out past its ground after a roll, it drifts in as it goes)
    this.turnTo(toward + (abs(off) === PI / 2 ? this.round * 0.8 : 0), 4, dt); this.speed = v; this.keepIn(x + sin(way) * v * dt, z + cos(way) * v * dt); this.x -= x * home; this.z -= z * home;
    if (hypot(this.x - x, this.z - z) < v * dt * 0.4) { this.speed = 0; if (this.t - this.since > 0.4 && this.far <= 0.5) { this.round = -this.round; this.since = this.t - 0.1; } }
  }
  tread(f) { sfx.lampStep(0.3); this.bounce(this.tall > 0.5 ? 0.9 : 0.5); const W = this.jungle.weave; W.spot(W.press, this.home.x + f.x, this.home.z + f.z, 0.035, 0.7); }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: it knows you're there
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills;
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.jelly = body; this.hit = hit; this.knock = knock; this.quiet = quiet;
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z;
    const dx = this.px - this.x, dz = this.pz - this.z, toward = atan2(dx, dz), yaw0 = this.yaw, x0 = this.x, z0 = this.z;
    this.far = hypot(dx, dz); this.near = this.far < 2;
    let free = true;
    this.speed = 0;
    if (e.state === 'windup') { free = this.move === 'row' || this.feetFree(); if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) this.alone(dt);
    else {
      if (!this.met) { this.met = true; this.play('startle', STARTLE.secs, STARTLE.keys); this.say('fear'); e.cool = max(e.cool, STARTLE.secs - 0.4); free = false; }
      else if (this.move === 'alone') this.play('stand', 9e9, {});
      if (!e.angry && e.hp < e.maxHp * e.def.angry && this.move !== 'startle' && this.move !== 'tip') { e.angry = true; e.cool = max(e.cool, PANIC.secs); this.play('panic', PANIC.secs, PANIC.keys); }
      if (this.move === 'panic') this.panic();
      if (this.move === 'tip') { free = false; this.tipped(dt); }
      if (this.move === 'startle') free = this.t > 0.6;
      if (this.t > this.secs) this.play('stand', 9e9, {});
      if (this.move === 'stand') this.pace(dt, toward); else if (this.move !== 'tip' && this.move !== 'startle') this.turnTo(toward, 3, dt);
    }
    this.moved(dt, x0, z0);
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - Math.exp(-10 * dt));
    this.sick += ((e.angry ? 0.9 : this.met ? 0.7 : 0.8) - this.sick) * (1 - Math.exp(-3 * dt));
    if (this.move !== 'panic' && this.model.open >= 0) this.model.openK += (0.3 - this.model.openK) * (1 - Math.exp(-0.8 * dt));   // (empty, the bud that opened burns low)
    this.fly(dt);
    this.walk(dt, free); this.draw(dt, toward);
    this.model.leaves.visible = this.model.lights.visible = awake || this.far < 3.6;   // (asleep across the map, nothing of them shows: 17,000 triangles)
  }
  moved(dt, x0, z0) { const k = 1 - Math.exp(-12 * dt), d = max(dt, 1e-4); this.vx += ((this.x - x0) / d - this.vx) * k; this.vz += ((this.z - z0) / d - this.vz) * k; }
  // which attack, by where you are (elites.js asks, then calls begin): every third a roll (never two running); behind it the tail; close in its dance (not twice running); else a row, and a roll if it has just made one
  pick() {
    const S = this.e.def.skills, n = this.count++, a = wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw), f = this.force; this.force = null;
    return this.did = f || (n % 3 === 2 && this.did !== 'roll' ? 'roll' : abs(a) > 1.9 && this.far < S.tail.radius + 0.08 ? 'tail' : this.far < S.stomp.radius - 0.04 && this.did !== 'stomp' ? 'stomp' : this.did === 'row' ? 'roll' : 'row');
  }
  begin(name) { this.sting = 0; this.forget(); this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e;
    e.clearTele(); e.state = 'idle'; e.locked = false;
    this.clearPrints(); if (this.move !== 'roll') { e.cool = S[this.move].rest; this.play('stand', 9e9, {}); return; }
    e.cool = e.angry ? S.roll.angryTip : S.roll.tip;                   // the opening: on its side, kicking
    this.play('tip', e.cool, tipKeys(e.cool)); this.spin = wrap(this.spin);
    sfx.lampTip(); juice.feel('impact'); this.quake(this.x, this.z, 1.2); this.dust(this.x, this.z, 10, 0.005, 0.5);
  }
  cancel() { this.clearPrints(); this.forget(); for (const f of this.feet) f.lands = null; this.hop = 0; this.play('stand', 9e9, {}); }   // you left its ground (its Warnings are gone with e.tele)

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
    if (this.now(PANIC.open[0])) { M.open = RIPE; sfx.lampOpen(); this.glimmers = M.motes.map((m, i) => ({ m, t0: PANIC.glimmers[0] + i * 0.09, a: i * 2.4 })); }
    M.openK = smooth(PANIC.open[0], PANIC.open[1], this.t);
    if (this.now(PANIC.cry)) { this.say('panic'); sfx.lampRattle(); this.quake(this.x, this.z, 1.2); juice.feel('impact'); }
    for (let i = 0; i < 6; i++) { const at = PANIC.cry + 0.1 + i * 0.16; if (this.now(at)) { const f = this.feet[i % 2]; this.wants(i % 2, _a); this.step(i % 2, _a.x + (Math.random() - 0.5) * 0.02, _a.z, 0.12, 0.02); f.lands = () => { if (this.near) sfx.lampStep(0.6); }; } }
  }
  // Glimmers flying to the jelly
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
  streak(p, vx, vz, size = 0.012, up = 0.15) { this.owner.fx.glow.emit(p, _hot.copy(this.color), size, size * 0.3, 0.22, 0.9, _s.set(vx, up, vz), 0.5); }
  struck(dmg, from, push) {
    const O = this.owner, P = this.P, c = _b.copy(P).setY(P.y + this.jelly.height * 0.5);
    this.hit(dmg, 'lampback', from); this.knock(from, push);
    O.fx.impact(c, this.color, 0.032, 14); O.fx.burst(c, LOOK.list('lampback-bits', ['#3a5a3e', '#ff7a3a']), 6, 0.0035, 0.3, P.y);
    sfx.lampHurt(); this.jigV += 3;
  }
  bounce(k) { this.jigV += k; }

  // while it still turns to aim, its feet keep stepping under it
  feetFree() { const t = this.t; return this.move === 'stomp' ? t < this.blows[0].from : this.move === 'tail' ? t > this.when.h + 0.3 && t < this.when.o - 0.3 : this.move === 'roll' && t < this.when.curl; }

  // Stomp: a dance on the spot. It leans over one foot with the other high in the air and its arms flung wide, hangs there, and
  // brings it down on the beat: that half of the ground round it goes. Then the other. Last it leaps up and comes down flat on its belly
  stompStart(S) {
    const B = onBeat(this.owner), Q = this.Q = B.Q, one = B.first(S.warn * Q + 0.3), first = this.round; this.blows = []; this.struckAll = false;
    const set = (from, n, side) => { for (let i = 0; i < n; i++) { const at = from + i * Q; this.blows.push({ at, from: i ? at - Q : at - S.warn * Q, side: i % 2 ? -side : side, aims: !i }); } return from + (n - 1) * Q; };
    let last = set(one, S.beats, first); if (this.e.angry) last = set(last + S.warn * Q, S.more, -first);
    const f = last + S.warn * Q, c = f - 0.62, j = f - 0.40, top = f - 0.17, end = f + S.settle; this.flop = { at: f, from: last, j };
    const K = { look: [[0, 1], [c, 1], [f, 0.2], [end, 1]], aside: [[0, 0]], roll: [[0, 0]], y: [[0, LOW]], squash: [[0, 0]], fling: [[0, 0], [0.3, 0.2]], ty: [[0, 0]], bend: [[0, 0]], jaw: [[0, 0]], hp: [[0, 0]], lamp: [[0, 1]], raise: [[0, 0.5], [0.3, 1.1, 'back']], rattle: [[0, 0]], pitch: [[0, 0]],
      eye: [[0, 1.1], [0.3, 1.35], [top, 1.6], [f, 0.1, 'in'], [f + 0.6, 0.2], [f + 0.8, 1.2, 'out']], fe: [[0, 0.6], [0.3, 1.1]], tb: [[0, 0]] };
    for (const b of this.blows) {
      const h = b.at, s = b.side, d = h - min(0.30, Q * 0.56), hold = h - 0.09, up = h + 0.14, P = (k, ...v) => K[k].push(...v);
      P('aside', [d, 0], [hold, -s * 0.030, 'out'], [h, s * 0.024, 'in'], [up, s * 0.012]); P('roll', [d, 0], [hold, s * 0.46, 'out'], [h, -s * 0.34, 'in'], [up, -s * 0.10]); P('y', [d, LOW], [hold, LOW + 0.018, 'out'], [h, LOW - 0.014, 'in'], [up, LOW + 0.006]);
      P('squash', [d, 0], [hold, -0.22, 'out'], [h, 0.45, 'in'], [up, -0.12]); P('fling', [d, 0.35], [hold, 1, 'out'], [h, 0.9], [up, 0.35]); P('ty', [d, 0], [hold, -s * 0.8], [h, s, 'in'], [up, s * 0.5]); P('bend', [d, 0], [hold, -s * 0.5], [h, s * 0.6, 'in'], [up, 0]);
      P('jaw', [hold, 0], [h, 0.7, 'in'], [up, 0]); P('hp', [d, 0], [hold, 0.18, 'out'], [h, -0.35, 'in'], [up, 0]); P('lamp', [hold, 1], [h, 2, 'in'], [up, 1.2]); P('raise', [hold, 1.1], [h, 1.7, 'back'], [up, 1.2]); P('rattle', [hold, 0.1], [h, 1.1], [up, 0.2]);
    }
    const E = { aside: [[c, 0]], roll: [[c, 0]], bend: [[c, 0]], ty: [[c, 0], [top, 0.5], [f, -0.5], [f + 0.3, 0.3], [end, 0]], y: [[c, LOW], [j, LOW - 0.03], [top, LOW + 0.085, 'out'], [f, LOW - 0.082, 'in'], [f + 0.12, LOW - 0.066, 'out'], [f + 0.24, LOW - 0.080], [f + 0.7, LOW - 0.080], [end, LOW]],
      pitch: [[c, 0], [j, -0.2], [top, 0.25, 'out'], [f, -0.80, 'in'], [f + 0.7, -0.78], [end, 0]], hp: [[c, 0], [j, -0.2], [top, 0.45], [f, 0.55, 'in'], [f + 0.7, 0.6], [end, 0]], tb: [[c, 0], [f, -0.8], [f + 0.7, -0.8], [end, 0]],
      squash: [[c, 0], [j, 0.4], [top, -0.35, 'out'], [f, 0.75, 'in'], [f + 0.12, 0.25, 'out'], [f + 0.24, 0.45], [f + 0.7, 0.38], [end - 0.2, -0.1], [end, 0]], fling: [[c, 0.35], [j, 0], [top, 1, 'out'], [f + 0.7, 1], [end, 0]], jaw: [[c, 0], [top, 0.9], [f, 0.2], [f + 0.3, 0]],
      lamp: [[c, 1], [top, 1.6], [f, 2.4, 'in'], [f + 0.5, 0.7], [end, 1]], raise: [[c, 1.1], [top, 1.6], [f, 0.2, 'in'], [f + 0.1, 1.8, 'back'], [end, 0.6]], rattle: [[f, 0], [f + 0.05, 1.2], [f + 0.6, 0]], fe: [[f, 1.1], [f + 0.2, 0.2], [end, 0.8]] };
    for (const [k, v] of Object.entries(E)) K[k].push(...v);
    this.play('stomp', end, K); sfx.lampRear(); sfx.lampRattle();
  }
  stomp(S) {
    const t = this.t, dt = this.dt, R = S.radius, Q = this.Q, O = this.owner, L = this.flop, jr = this.jelly.radius; this.sting -= dt;
    const you = atan2(this.px - this.x, this.pz - this.z); this.turnTo(t > L.from ? t < L.j ? you : this.yaw : this.aim ? this.aim.yaw : you, 14, dt, TURN * 2);
    for (const b of this.blows) {
      if (b.done || t < b.from - 1e-7) continue;
      if (!b.w) {
        if (b.aims) this.aim = { yaw: you };                           // (the line between its two halves runs through you)
        b.yaw = this.aim.yaw + b.side * PI / 2; b.w = this.warn('half', this.x, this.z, O.halfGeo, this.tele('wedge', PI / 2), _s.set(R, 1, R), _c.set(R, S.height, R), b.yaw);
      }
      this.fill(b.w, (t - b.from) / (b.at - b.from));
      if (this.now(b.at - 0.42)) { const i = b.side > 0 ? 2 : 3; this.wants(i, _a); this.step(i, _a.x + sin(b.yaw) * 0.012, _a.z + cos(b.yaw) * 0.012, 0.42, 0.055, () => {}, true); }
      if (t < b.at - 1e-7) continue;
      b.done = true; this.drop(b.w); const at = this.spot(this.x, this.z), dx = sin(b.yaw), dz = cos(b.yaw), across = (this.px - this.x) * dx + (this.pz - this.z) * dz, foot = this.spot(this.x + dx * 0.05, this.z + dz * 0.05, _c, 0.01);
      sfx.lampSlam(); juice.feel('impact'); this.bounce(3); this.quake(this.x + dx * R * 0.5, this.z + dz * R * 0.5, 1.4); this.foul(this.x + dx * R * 0.5, this.z + dz * R * 0.5, R * 0.5); O.fx.impact(foot, this.color, 0.036, 12);
      // the ground jumps all over that half, further out a little later
      for (let i = 0; i < 9; i++) { const a = b.yaw + ((i * 0.382) % 1 - 0.5) * 2.7, r = R * (0.35 + 0.6 * ((i * 0.618) % 1)), x = this.x + sin(a) * r, z = this.z + cos(a) * r; if (i % 3 === 0) this.dust(x, z, 3, 0.004, 0.5); this.streak(this.spot(x, z, _c, 0.01), sin(a) * 0.15, cos(a) * 0.15, 0.014, 0.7); }
      if (this.sting <= 0 && across > -jr * 0.5 && this.far < R + jr && this.P.y < at.y + S.height) { this.sting = S.gap * Q; this.struck(S.dmg, at, S.knock); }
    }
    // the belly flop: onto you, or as far toward you as it can leap
    if (t >= L.from - 1e-7 && !L.done) {
      if (!L.w) {
        const go = min(S.leap, this.far), x = this.x, z = this.z; this.keepIn(x + sin(you) * go, z + cos(you) * go); Object.assign(L, { x0: x, z0: z, x: this.x, z: this.z }); this.x = x; this.z = z;
        L.w = this.warn('disc', L.x, L.z, O.flat, this.tele('circle'), _s.setScalar(S.flop), _c.set(S.flop, S.height, S.flop));
      }
      this.fill(L.w, (t - L.from) / (L.at - L.from));
      if (this.now(L.j)) { sfx.lampRear(); const x = this.x, z = this.z; this.x = L.x; this.z = L.z; for (const i of [2, 3]) { this.wants(i, _a); this.step(i, _a.x - sin(this.yaw) * 0.03, _a.z - cos(this.yaw) * 0.03, L.at - L.j, 0.075, () => {}); } this.x = x; this.z = z; }
      if (t > L.j) { const k = smooth(L.j, L.at, t); this.x = mix(L.x0, L.x, k); this.z = mix(L.z0, L.z, k); }
      if (t >= L.at - 1e-7) {
        L.done = true; this.drop(L.w); const at = this.spot(L.x, L.z), r = S.flop; sfx.lampSlam(); sfx.lampTip(); juice.feel('impact-big'); this.bounce(4); this.quake(L.x, L.z, 2); this.foul(L.x, L.z, r); O.fx.splat(at, LOOK.color('lampback-scar', '#221a14'), 0.05, 'dust'); O.fx.impact(_c.copy(at).setY(at.y + 0.02), this.color, 0.05, 18);
        for (let i = 0; i < 10; i++) { const a = i * TAU / 10, x = L.x + sin(a) * r * 0.7, z = L.z + cos(a) * r * 0.7; if (i % 2) this.dust(x, z, 3, 0.005, 0.6); this.streak(this.spot(x, z, _c, 0.015), sin(a) * 0.7, cos(a) * 0.7, 0.018, 0.25); }
        if (floorShapeHits('circle', at, r, S.height, this.P, this.jelly)) this.struck(S.dmg, at, S.knock * 2);
      }
    }
    return t >= this.secs;
  }

  // Row: it marches on the spot, a foot on every beat, and under the ground its buds run on toward you: one comes up every half
  // beat, swells for warn= beats and bursts. Each is a step on from the last, and the row bends only turn= at a time. Angry, it splits
  rowStart(S) {
    const B = onBeat(this.owner), Q = this.Q = B.Q, one = this.one = B.first(S.warn * Q + 0.35), end = one + (S.buds - 1) * Q / 2, K = { look: [[0, 1]], squash: [[0, 0]], y: [[0, LOW]], raise: [[0, 0.6], [0.3, 1.4, 'back'], [end, 1.1]], hp: [[0, 0]], pitch: [[0, 0]], eye: [[0, 1.15], [0.3, 1.5]], fe: [[0, 0.8], [0.3, 1.1]], rattle: [[0, 0]], jaw: [[0, 0]],
      fling: [[0, 0], [0.25, 0.3]], roll: [[0, 0]], aside: [[0, 0]], ty: [[0, 0]], lamp: [[0, 1]] }; let s = 1;
    for (let h = one - S.warn * Q; h <= end; h += Q, s = -s) {
      const d = h - 0.26, on = h - 0.08, off = h + 0.16, P = (k, ...v) => K[k].push(...v);
      P('squash', [on, -0.16, 'out'], [h, 0.34, 'in'], [off, 0]); P('y', [on, LOW + 0.012, 'out'], [h, LOW - 0.012, 'in'], [off, LOW]); P('roll', [d, 0], [on, s * 0.24, 'out'], [h, -s * 0.12, 'in'], [off, 0]); P('aside', [d, 0], [on, -s * 0.016, 'out'], [h, s * 0.008, 'in'], [off, 0]);
      P('hp', [on, 0.25, 'out'], [h, -0.2, 'in'], [off, 0]); P('fling', [on, s > 0 ? 0.75 : 0.45, 'out'], [h, 0.15, 'in'], [off, 0.3]); P('ty', [on, -s * 0.5], [h, s * 0.6, 'in']); P('lamp', [on, 1], [h, 1.9, 'in'], [off, 1.1]); P('rattle', [on, 0.1], [h, 1], [off, 0.1]); P('jaw', [on, 0], [h, 0.35, 'in'], [off, 0]);
    }
    for (const [k, v] of Object.entries({ squash: 0, y: LOW, raise: 0.6, hp: 0, pitch: 0, eye: 1.15, fe: 0.8, rattle: 0, fling: 0, roll: 0, aside: 0, ty: 0, lamp: 1 })) K[k].push([end + S.settle, v]);
    this.play('row', end + S.settle, K); this.clearPrints(); this.made = 0; this.drum = 0;
    const a = atan2(this.px - this.x, this.pz - this.z); this.heads = [{ x: this.x + sin(a) * 0.08, z: this.z + cos(a) * 0.08, a }];
  }
  row(S) {
    const t = this.t, Q = this.Q, M = this.marks, first = this.one - S.warn * Q; this.sting -= this.dt;
    for (let k = 0; k < S.buds / 2; k++) if (this.now(first + k * Q - 0.34)) { const i = k % 2 ? 3 : 2; this.wants(i, _a); this.step(i, _a.x, _a.z, 0.34, 0.045, () => {}, true); }
    while (this.made < S.buds && t >= this.one + this.made * Q / 2 - S.warn * Q - 1e-7) {
      const at = this.one + this.made * Q / 2;
      if (this.e.angry && this.made === S.split) { const h = this.heads[0]; this.heads.push({ ...h, a: h.a + S.apart }); h.a -= S.apart; }
      for (const h of this.heads) {
        h.a += clamp(wrap(atan2(this.px - h.x, this.pz - h.z) - h.a), -S.turn, S.turn); const x = h.x + sin(h.a) * S.step, z = h.z + cos(h.a) * S.step;
        if (abs(this.jungle.land.at(this.home.x + x, this.home.z + z) - this.home.y) > 0.07) continue;   // (it doesn't leave its level ground: it waits there, turning after you)
        h.x = x; h.z = z; const bud = this.model.plants.find((p) => !p.on), r = S.radius;
        if (bud) Object.assign(bud, { on: true, sick: true, x: this.home.x + x, z: this.home.z + z, yaw: h.a + this.made, k: 0 });
        M.push({ at, from: t, x, z, bud, w: this.warn('disc', x, z, this.owner.flat, this.tele('circle'), _s.set(r, r, r), _c.set(r, S.height, r)) });
      }
      if (this.made % 2 === 0) { const f = this.feet[this.drum++ % 2 ? 3 : 2]; sfx.lampStep(0.9); this.bounce(1.2); this.quake(f.x, f.z, 0.6); this.dust(f.x, f.z, 2, 0.003, 0.35); sfx.lampLob(); }
      this.made++;
    }
    for (const m of M) {
      const k = clamp((t - m.from) / (m.at - m.from), 0, 1); this.fill(m.w, k); if (m.bud) m.bud.k = 0.25 + 1.5 * k * k + 0.08 * sin(t * 30) * k;
      if (t < m.at - 1e-7) continue;
      m.done = true; this.drop(m.w); if (m.bud) m.bud.on = m.bud.sick = false;
      const at = this.spot(m.x, m.z), O = this.owner; sfx.lampBud(); juice.feel('impact'); this.quake(m.x, m.z, 0.8); this.foul(m.x, m.z, S.radius * 1.2); this.dust(m.x, m.z, 2);   // (each crumb is a draw, and a bud goes every half beat)
      O.fx.impact(_c.copy(at).setY(at.y + 0.03), this.color, 0.028, 10);
      for (let i = 0; i < 5; i++) { const a = i * 2.4 + m.x * 40; this.streak(this.spot(m.x + sin(a) * 0.04, m.z + cos(a) * 0.04, _c, 0.02), sin(a) * 0.12, cos(a) * 0.12, 0.016, 0.75); }
      if (this.sting <= 0 && floorShapeHits('circle', at, S.radius, S.height, this.P, this.jelly)) { this.sting = S.gap * Q; this.struck(S.dmg, at, S.knock); }
    }
    this.marks = M.filter((m) => !m.done);
    this.turnTo(atan2(this.heads[0].x - this.x, this.heads[0].z - this.z), 4, this.dt);
    return t >= this.secs;
  }

  // Tail: its head snaps round to see you behind it; it winds its body the other way, shivers, and throws its hips round so the
  // tail cracks through the half circle behind it, low. It doesn't stop there: the tail goes on up, high over its back, and
  // comes straight down where you were when it cracked
  tailStart(S) {
    const B = onBeat(this.owner), h = B.first(S.windup + S.whip), w = h - S.whip, o = h + S.over * B.Q, end = o + S.settle, behind = wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw - PI), s = this.side = behind < 0 ? -1 : 1, u = o - 0.42, top = o - 0.13;
    this.when = { w, h, o }; this.heading = this.yaw + PI; this.last = null; this.caught = false;
    this.play('tail', end, { look: [[0, 1]],
      twist: [[0, 0], [w * 0.7, -s * 0.55], [w, -s * 0.62], [h, s * 0.52, 'in'], [h + 0.12, s * 0.64, 'out'], [h + 0.35, s * 0.15], [u, 0]],
      ty: [[0, 0], [w * 0.6, -s * 1.6, 'back'], [w * 0.9, -s * 1.75], [w, -s * 1.7], [h, s * 2.1, 'in'], [h + 0.08, s * 2.3, 'out'], [h + 0.25, s * 1.1], [u, 0]],
      tlag: [[0, 1], [w * 0.5, 0.7], [w - 0.05, 0.22], [h + 0.15, 0.22], [h + 0.4, 0.8], [top, 0.5], [o, 0.12, 'out'], [end, 1]],
      tl: [[0, 0], [w * 0.6, 0.35], [w, 0.42], [h - 0.04, -0.14, 'in'], [h + 0.15, -0.05], [u, 1.2], [top, 2.0, 'out'], [o, -0.25, 'in'], [o + 0.1, 0.18, 'out'], [o + 0.22, -0.1], [end, 0]],
      tb: [[h + 0.2, 0], [top, 1.1, 'out'], [o, 0, 'in']], tc: [[0, 0], [w * 0.6, 0.6], [w, 0.65], [h, -0.25, 'in'], [h + 0.3, 0], [top, -0.45], [o, 0.1, 'in'], [end, 0]],
      htilt: [[w * 0.3, 0], [w * 0.6, -0.3 * s], [w, -0.3 * s], [h, 0.2 * s], [h + 0.4, 0]], squash: [[0, 0], [w * 0.6, 0.32], [w, 0.36], [h, -0.18, 'in'], [h + 0.15, 0.22], [u, 0.3], [top, -0.3, 'out'], [o, 0.4, 'in'], [o + 0.15, -0.1], [o + 0.35, 0]],
      y: [[0, LOW], [w * 0.6, 0.05], [w, 0.048], [h, 0.068, 'in'], [h + 0.15, 0.055], [u, 0.05], [top, 0.086, 'out'], [o, 0.052, 'in'], [end, LOW]], roll: [[0, 0], [w, -s * 0.26], [h, s * 0.34, 'in'], [h + 0.2, s * 0.1], [u, 0]],
      pitch: [[h, 0], [u, 0.16], [top, -0.42, 'out'], [o, 0.25, 'in'], [o + 0.2, 0.02], [end, 0]], hunch: [[h + 0.2, 0], [top, 0.9], [o, -0.3, 'in'], [end, 0]],
      raise: [[0, 0.5], [w * 0.6, 1.3, 'back'], [w, 1.4], [h, 0.6], [h + 0.1, 1.6, 'back'], [top, 1.7], [o, 0.3, 'in'], [o + 0.1, 1.6, 'back'], [end, 0.7]], rattle: [[w * 0.7, 0], [w * 0.8, 1], [w, 1.15], [h, 0.2], [h + 0.1, 1], [h + 0.5, 0], [o, 0], [o + 0.05, 1.1], [end, 0]],
      eye: [[0, 1.1], [w * 0.25, 1.6, 'out'], [w, 1.45], [h, 0.6], [h + 0.2, 1.25], [top, 1.5], [o, 0.3, 'in'], [o + 0.2, 1.2]], jaw: [[w * 0.5, 0], [w, 0.5], [h, 1], [h + 0.3, 0], [top, 0.4], [o, 1, 'in'], [o + 0.3, 0]], fe: [[0, 0.5], [w * 0.4, 1.1], [end, 0.7]] });
    sfx.lampWind(w);
  }
  tail(S) {
    const { w, h, o } = this.when, t = this.t, R = S.radius, M = this.model, O = this.owner;
    if (t < h) {
      this.half ||= this.warn('half', this.x, this.z, O.halfGeo, this.tele('wedge', PI / 2), _s.set(R, 1, R), _c.set(R, S.height, R), this.heading);
      this.place(this.half, this.x, this.z, this.heading); this.fill(this.half, t / h);
    }
    if (this.now(w - 0.11) || this.now(o - 0.22)) sfx.lampWhip();
    // the sweep: from where the tail's tip was last frame to where it is now, low round its middle
    const c = this.spot(this.x, this.z, _a), now = atan2(M.tip.x - c.x, M.tip.z - c.z), hit = () => { this.caught = true; this.struck(S.dmg, this.spot(this.x, this.z), S.knock); juice.feel('impact-big'); this.bounce(2); };
    if (t > w && t < h + 0.22) {
      if (this.last !== null && !this.caught && arcHits(c, 0.04, R, this.side > 0 ? this.last : now, this.side > 0 ? now : this.last, S.height, this.P, this.jelly)) hit();
      const go = wrap(now - (this.last ?? now)) / this.dt, v = abs(go) * 0.12;
      if (v > 0.3) for (let k = 0; k < 3; k++) { const a = now - go * this.dt * k / 3, p = _b.set(c.x + sin(a) * R * 0.85, M.tip.y + 0.006, c.z + cos(a) * R * 0.85); this.streak(p, cos(a) * go * 0.02, -sin(a) * go * 0.02, 0.014); }
      if (M.tip.y - this.jungle.land.at(M.tip.x, M.tip.z) < 0.02 && Math.random() < 0.6) this.dust(M.tip.x - this.home.x, M.tip.z - this.home.z, 2, 0.003, 0.5);
    }
    this.last = now;
    if (this.now(h)) {
      this.drop(this.half); this.half = null; juice.feel('impact'); O.fx.impact(_b.copy(M.tip).setY(M.tip.y + 0.01), this.color, 0.03, 12); this.quake(M.tip.x - this.home.x, M.tip.z - this.home.z, 1.1); this.dust(M.tip.x - this.home.x, M.tip.z - this.home.z, 8, 0.004, 0.6);
      // where it comes down: along a lane from its middle to you, as far round as it can turn in time
      const yaw = this.heading + clamp(wrap(atan2(this.px - this.x, this.pz - this.z) - this.heading), -1.4, 1.4); this.aim = { yaw };
      this.lane = this.warn('lane', this.x, this.z, O.stripGeo, this.tele('strip'), _s.set(S.width, 1, S.length), _c.set(S.width, S.high, S.length), yaw);
    }
    if (t < h) return false;
    if (t < o) { this.fill(this.lane, (t - h) / (o - h)); if (t > h + 0.2) this.turnTo(this.aim.yaw + PI, 12, this.dt, 5); }
    if (this.now(o)) {
      const a = this.aim.yaw, dir = _dir.set(sin(a), 0, cos(a)); this.drop(this.lane); this.lane = null; juice.feel('impact-big'); sfx.lampSlam(); this.bounce(3);
      if (!this.caught && laneHits(c, dir, S.length, S.width, S.high, this.P, this.jelly)) hit();
      for (let i = 1; i < 6; i++) { const r = S.length * i / 5.5, x = this.x + dir.x * r, z = this.z + dir.z * r; if (i % 2) this.dust(x, z, 4, 0.004, 0.6); for (const q of [-1, 1]) this.streak(this.spot(x, z, _c, 0.012), dir.z * q * 0.5, -dir.x * q * 0.5, 0.016, 0.3); }
      const x = this.x + dir.x * S.length * 0.75, z = this.z + dir.z * S.length * 0.75, end = this.spot(x, z, _c, 0.01); O.fx.impact(end, this.color, 0.045, 16); O.fx.splat(end, LOOK.color('lampback-scar', '#221a14'), 0.03, 'dust'); this.quake(x, z, 1.6); this.foul(x, z, S.width);
    }
    return t >= this.secs;
  }

  // Roll: five sick buds come up in a ring round you, It curls up, rolls back to the first and is
  // knocked from bud to bud, one a beat, bursting each, a star: only the next ways it goes are lit, so there is always dark ground
  // to go to, and its middle and the gaps between its points stay dark all through.
  // Then it spins on the spot and comes straight at you (angry: and back again), bangs into the end and tips over
  rollStart(S) {
    const B = onBeat(this.owner), Q = this.Q = B.Q, go = B.first(S.windup * Q), curl = go * 0.36, h = this.round; let R = S.radius, V, cx, cz;
    for (; ; R -= 0.04) {                                              // as wide as its level ground lets it be, with you in the middle
      const d = hypot(this.px, this.pz), k = min(1, max(0, ROLLROAM - R) / max(d, 1e-4)), a = atan2(this.x - (cx = this.px * k), this.z - (cz = this.pz * k)); V = Array.from({ length: 5 }, (_, i) => ({ x: cx + sin(a + i * STAR * h) * R, z: cz + cos(a + i * STAR * h) * R }));
      if (R < 0.34 || V.every((p) => abs(this.jungle.land.at(this.home.x + p.x, this.home.z + p.z) - this.home.y) < 0.07)) break;
    }
    const legs = V.map((p, i) => { const n = V[(i + 1) % 5], dx = n.x - p.x, dz = n.z - p.z; return this.leg(p, atan2(dx, dz), hypot(dx, dz), go + i * Q, go + (i + 1) * Q, go + (i - S.warn) * Q); });
    this.when = { go, curl }; this.star = { V, legs, x: this.x, z: this.z, yaw: legs[0].yaw, buds: 0, at: 0 };
    this.play('roll', 9e9, { look: [[0, 1], [curl, 0]], curl: [[0, 0], [curl * 0.8, 0], [curl + 0.2, 1.1, 'back'], [curl + 0.3, 1]], y: [[0, LOW], [curl * 0.7, 0.05], [curl + 0.2, BALL, 'out']], pitch: [[0, 0], [curl * 0.6, 0.18], [curl + 0.2, 0]],
      squash: [[0, 0], [curl * 0.8, 0.3], [curl + 0.1, -0.2], [curl + 0.3, 0.1], [curl + 0.4, 0]], raise: [[0, 0.6], [curl * 0.5, 1.5, 'back'], [curl + 0.2, 0.05]], eye: [[0, 1.2], [curl, 1.4], [curl + 0.2, 0.15]], rattle: [[0.05, 0.9], [curl, 0]], hp: [[0, -0.1], [curl, -0.4]], lamp: [[0, 1], [curl, 2], [curl + 0.3, 1.2]] });
    sfx.lampRattle();
  }
  // one way it rolls: from p, along `yaw` for `long`, between `from` and `to` s; its strip shows from `show`
  leg(p, yaw, long, from, to, show) { return { x: p.x, z: p.z, yaw, long, from, to, show, w: null }; }
  roll(S) {
    const t = this.t, dt = this.dt, Q = this.Q, A = this.star, { go, curl } = this.when, O = this.owner, L = A.legs; this.sting -= dt;
    while (A.buds < 5 && t >= A.buds * Q / 2 - 1e-7) {                 // the buds come up, half a beat apart
      const p = A.V[A.buds++], bud = this.model.plants.find((q) => !q.on); if (bud) Object.assign(bud, { on: true, sick: true, x: this.home.x + p.x, z: this.home.z + p.z, yaw: A.buds, k: 0 });
      this.marks.push({ bud, x: p.x, z: p.z }); sfx.lampLob(); this.dust(p.x, p.z, 2, 0.003, 0.3); this.quake(p.x, p.z, 0.4);
    }
    for (const m of this.marks) if (m.bud?.on) m.bud.k = min(1.5, m.bud.k + dt * 4) + 0.03 * sin(t * 24 + m.x * 40);
    for (const l of L) if (!l.done && t >= l.show - 1e-7 && t < l.to) { l.w ||= this.warn('lane', l.x, l.z, O.stripGeo, this.tele('strip'), _s.set(S.width, 1, l.long), _c.set(S.width, S.height, l.long), l.yaw); this.fill(l.w, (t - l.show) / (l.from - l.show)); }
    if (t < curl) { this.turnTo(A.yaw, 12, dt, TURN * 3); return false; }
    { const k = min(1, 20 * dt); for (const f of this.feet) { f.x += (this.x - f.x) * k; f.z += (this.z - f.z) * k; f.t = 1; f.up = 0; } }   // drawn in under it once it curls
    const x0 = this.x, z0 = this.z, l = L[A.at], near = this.near;
    const at = (x, z, hop) => { this.x = x; this.z = z; this.hop = hop; };
    const face = (yaw, rate) => { this.yaw += wrap(yaw - this.yaw) * (1 - Math.exp(-rate * dt)); };
    if (l && t >= l.from - 1e-7) {
      // on its way: straight, with a low bounce. Every other leg it rolls backwards: a ball knocked back off a bud spins the other way
      const u = min(1, (t - l.from) / (l.to - l.from)), dx = sin(l.yaw), dz = cos(l.yaw), back = A.at < 5 && A.at % 2 ? -1 : 1;
      if (!l.off) { l.off = true; this.burst(A.at < 5 ? A.at : -1); this.dust(this.x, this.z, 5, 0.004, 0.5); if (A.at % 2 === 0 || A.at > 4) sfx.lampRoll((A.at < 4 ? 2 * Q : l.to - l.from)); }
      face(l.yaw + (back < 0 ? PI : 0), 30); at(l.x + dx * l.long * u, l.z + dz * l.long * u, 0.022 * abs(sin(u * PI * 2)));
      this.spin += back * hypot(this.x - x0, this.z - z0) / 0.05;
      if (Math.random() < 30 * dt) { const b = this.spot(this.x - dx * 0.05, this.z - dz * 0.05, _b, 0.01); O.fx.burst(b, LOOK.list('lampback-litter', ['#2c4a3a', '#4a3a2c', '#5a6b3a']), 1, 0.003, 0.3, b.y - 0.01); }
      this.streak(this.spot(this.x, this.z, _c, 0.05 + this.hop), -dx * 0.2, -dz * 0.2, 0.03, 0.02);
      if (near) { const W = this.jungle.weave; W.spot(W.press, this.home.x + this.x, this.home.z + this.z, 0.06, 4 * dt); }
      if (this.sting <= 0 && blastHits(this.spot(this.x, this.z, _c, BALL), 0.075, this.P, this.jelly)) { this.sting = S.gap * Q; this.struck(S.dmg, _c, S.knock); juice.feel('impact-big'); }
      if (u < 1) return false;
      l.done = true; this.drop(l.w); A.at++; sfx.lampBump(); this.bounce(4); this.quake(this.x, this.z, 1.1); O.fx.impact(this.spot(this.x + dx * 0.05, this.z + dz * 0.05, _c, 0.06), this.color, 0.036, 12);
      if (A.at < 5) return false;
      const n = A.at - 5; if (n > (this.e.angry ? 1 : 0)) { this.dust(this.x + dx * 0.06, this.z + dz * 0.06, 9, 0.005, 0.55); return true; }
      // the last: straight at you, from here to the far edge of its ground; and angry, back at you again
      this.burst(-1); const a = atan2(this.px - this.x, this.pz - this.z), ax = sin(a), az = cos(a), along = this.x * ax + this.z * az, c2 = this.x * this.x + this.z * this.z - ROLLROAM * ROLLROAM, long = clamp(-along + Math.sqrt(max(0, along * along - c2)), 0, S.length), from = l.to + (n ? S.back : S.wait) * Q;
      if (long < 0.2) return true;                                    // (you're out past the edge of its ground and so is it: nowhere to roll to, it tips over)
      L.push(this.leg(this, a, long, from, from + max(Q, long / S.speed), l.to)); return false;
    }
    // before it goes: it rolls back to the first bud, bumping over the ground; between the star and the last it spins where it is, hopping on every beat
    if (A.at < 5) { const k = smooth(curl + 0.2, go - 0.2, t), p = A.V[0]; face(A.yaw, 12); at(mix(A.x, p.x, k), mix(A.z, p.z, k), 0.02 * abs(sin(k * PI * 3))); this.spin -= hypot(this.x - x0, this.z - z0) / 0.05; if (this.now(go - 0.2)) { this.bounce(3); this.dust(this.x, this.z, 5); } }
    else { const b = L[A.at - 1].to, k = (t - b) / Q; face(l.yaw, 5); this.spin += dt * (6 + 14 * k); at(this.x, this.z, 0.07 * abs(sin(k * PI))); if (Math.random() < 20 * dt) this.dust(this.x, this.z, 1, 0.003, 0.5); for (let i = 1; i < 4; i++) if (this.now(b + i * Q)) { sfx.lampBump(); this.bounce(2); this.quake(this.x, this.z, 0.8); } }
    return false;
  }
  // the ball knocks a bud: it bursts (i: which of the star's; -1 the first again, already gone)
  burst(i) {
    const m = this.marks[i]; if (!m?.bud?.on) return; m.bud.on = m.bud.sick = false; const at = this.spot(m.x, m.z, _c, 0.03); sfx.lampBud(); juice.feel('impact'); this.quake(m.x, m.z, 1); this.foul(m.x, m.z, 0.1);
    this.owner.fx.impact(at, this.color, 0.034, 12); for (let k = 0; k < 6; k++) { const a = k * TAU / 6; this.streak(this.spot(m.x + sin(a) * 0.03, m.z + cos(a) * 0.03, _c, 0.03), sin(a) * 0.35, cos(a) * 0.35, 0.016, 0.5); }
  }
  // on its side: it can't get up; its legs paddle the air
  tipped(dt) {
    this.spin *= Math.exp(-14 * dt); this.hop = 0;
    if (this.t > 0.4 && this.t < this.secs - 0.5 && (this.kickT = (this.kickT || 0) - dt) <= 0) { this.kickT = 0.42; if (this.near) sfx.lampKick(); this.dust(this.x, this.z, 1, 0.003, 0.25); }
    if (this.now(this.secs - 0.22)) { sfx.lampRattle(); this.quake(this.x, this.z, 0.8); this.dust(this.x, this.z, 6); this.bounce(2); }
  }

  // ---- beaten: it isn't broken, it's well
  beaten() {
    this.clearPrints(); this.healed = true; this.forget(); this.spin = wrap(this.spin);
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
      if (this.t >= HEAL.secs) { this.life = new Life(this); this.life.next(); }
    } else free = this.life.tick(dt, you);
    for (const p of M.plants) if (p.on && p.k < 1) p.k = min(1, p.k + dt / 1.6);
    this.walk(dt, free); this.draw(dt, you);
  }

  // ---- what it's doing now, onto the model
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0 : 1, F = this.feet;
    for (let i = 0; i < CH.length; i++) { const q = CH[i], v = K[q] ? read(K[q], t) : STAND[q]; B[q] = this.from[q] + (v - this.from[q]) * k; }
    for (let i = 0; i < CH.length; i++) O[CH[i]] = B[CH[i]];
    const still = this.move === 'stand' || this.move === 'startle', wild = e?.angry && !this.healed;
    // up on its back legs, or down on all fours; its paws at its chest, wringing while it has nothing else to do
    const up = UPRIGHT.has(this.move) && !(wild && this.move === 'stand') ? 1 : 0; this.tall += clamp(up - this.tall, -4 * dt, 3 * dt); const T = smooth(0, 1, this.tall), four = 1 - T, fx = sin(this.yaw), fz = cos(this.yaw);
    for (const q in TALL) O[q] += TALL[q] * T; O.rear = max(O.rear, T); O.clasp = T * (1 - clamp(O.fling, 0, 1)); O.wring = still ? 1 - 0.6 * min(1, this.speed / STROLL) : 0.3;
    { const M0 = MOOD[this.move] || MOOD.stroll, r = 1 - Math.exp(-9 * dt); this.brow += ((still && wild ? -0.8 : M0[0]) - this.brow) * r; this.ear += ((still && wild ? -0.9 : M0[1]) - this.ear) * r; O.brow = this.brow; O.ear = this.ear; if (wild) O.lamp *= 1.25; }
    // on two legs all its weight goes over one foot as the other swings: it leans, dips its tail the other way, and turns its hips with its stride
    const swung = (i) => (F[i].t < 1 ? sin(PI * F[i].t) : 0); { const to = F[2].t < 1 ? -1 : F[3].t < 1 ? 1 : 0, s = min(dt, 0.04); this.overV += ((to - this.over) * 120 - this.overV * 12) * s; this.over += this.overV * s; }
    if (T > 0.01) {
      const k = T * calm, d = (F[2].x - F[3].x) * fx + (F[2].z - F[3].z) * fz;
      O.y += 0.010 * (swung(2) + swung(3)) * k; O.aside += this.over * 0.016 * k; O.roll -= this.over * 0.2 * k; O.htilt += this.over * 0.15 * k; O.ty -= this.over * 0.45 * k; O.yaw = -d * 1.5 * k; O.bend += d * 6 * k; O.hyaw += d * 1.5 * k;
      if (still && this.met) { const g = smooth(0.90, 0.97, sin(c * 0.55)) * 1.7 * sign(sin(c * 0.275)) * k; O.hyaw += g; O.hp += abs(g) * 0.2; O.look *= 1 - min(1, abs(g)); }   // now and then a quick look over its shoulder: are they still there?
    } else O.yaw = 0;
    // on four it lifts as a pair swings through, rolls off the side that's up, and leans into a turn; at a gallop it bunches up and stretches out
    const upL = F[0].up + F[2].up, upR = F[1].up + F[3].up, upF = F[0].up + F[1].up, upB = F[2].up + F[3].up, bound = wild && this.move === 'stand' ? 1 : 0;
    O.y += 0.35 * (upL + upR) * 0.5 * four; O.roll += 3 * (upR - upL) * calm * four * (1 - bound); O.pitch += (bound ? -2.2 : 1.2) * (upB - upF) * calm * four;
    if (bound) { const g = ((F[0].x + F[1].x - F[2].x - F[3].x) * fx + (F[0].z + F[1].z - F[2].z - F[3].z) * fz) / 2 - 0.126; O.bow -= clamp(g * 9, -1, 1) * four; O.y += 0.3 * (upF + upB) * 0.5 * four; O.tl += 0.3 * four; }
    O.roll -= clamp(this.turning, -3, 3) * 0.035 * calm; O.ty -= clamp(this.turning, -3, 3) * 0.25; O.hunch += this.speed * 1.5 * four;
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
    O.hyaw += this.gaze + 0.75 * O.bend * T * 0.3;
    O.yaw += this.yaw + O.twist;
    O.x = this.x + sin(this.yaw) * O.ahead + cos(this.yaw) * O.aside; O.z = this.z + cos(this.yaw) * O.ahead - sin(this.yaw) * O.aside;
    Object.assign(M.pose, O);
    M.jelly.copy(this.P || this.home); M.sick = this.sick; M.line = this.line; M.hope = this.healed ? 1 : this.met ? 0.25 : 0.1; M.fear = this.healed ? 0 : this.met ? 1 : 0.2;
    M.uniforms.uFlash.value = pop * LOOK.num('lampback-flash', 0.16); M.uniforms.uGround.value = this.home.y;
    if (this.healed) O.lean = this.far < 0.7 ? 1 : 0.3;
    // far off and only pottering about, it is worked out anew one frame in four
    if (this.owner?.unseen(e)) return; this.owed += dt; if (this.far > 2.6 && e?.state !== 'windup' && ++this.skip % 4) return;
    M.update(this.owed); this.owed = 0;
  }
}
