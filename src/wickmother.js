// The Wickmother's fight: the Sourmere's lamplighter (her body: src/wickmother-model.js; her numbers: content/elites.kdl;
// once she is well: src/wickmother-life.js).
//
// A great black salamander who carries the bog's cold flames on her back as eggs, and warms them. The Underbell's mark is
// on her, and the light she lights is the Underbell's now. The jelly is a light that isn't hers, near her young. Her tail
// lays a wet line of marsh gas wherever she walks, and what she has laid, she lights: watch where she has been.
// What she does depends on where you are (`pick`), and every third time she rings you:
//   wick    she comes at you, brushes past and curls round, her tail drawing a line of gas over where you stood. Then she
//           licks a flame, it runs down her back from egg to egg into her tail, and the whole line goes up from there
//   breath  close in front: her throat fills with gas till it glows, and she breathes it out alight, one stream from her mouth
//           that swings from one side of a cone to the other with her head. She turns slowly: go round her
//   squares further off: gas comes up through all her ground in squares, two colours like a chequered board, and she beats time
//           on it with her tail. Every beat of it one colour goes up, far over any jump: be on the other. They take turns, but
//           for once, when the same squares go up twice running. The same tune every time
//   vigil   every third: she runs a ring right round you. When it closes, all the gas inside it goes up at once: be out of
//           it before then. It takes everything her flames have: they gutter, and she lies spent for spent= s. Hit her then
// Under angry= of her Health two eggs hatch into Wisps and drift off (the bog's own, harmless), and the rest burn high:
// she walks faster and further, the double in her squares comes sooner, and she gets her breath back in angrySpent= s.
// Beaten, she heals, and lives on her high ground for the rest of the run (wickmother-life.js).
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over STAND, blended in from
// whatever she was doing. She only ever goes the way she faces (`go`); her body follows her shoulders (the model's chain)
// and her feet step by themselves (`walk`).
import * as THREE from 'three';
import { WickmotherModel, REST, STANCE, EGGS, smooth } from './wickmother-model.js';
import { TeleMaterial, hostile, blastHits, coneHits } from './vfx.js';
import { onBeat } from './on-beat.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { Life } from './wickmother-life.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, asin, abs, PI, max, min, exp, floor, ceil } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a)), bump = (x, at, wide) => exp(-(((x - at) / wide) ** 2)), hash = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
export const STAND = { ...REST, look: 1, wide: 1 }, CH = Object.keys(STAND);   // look: how much her head follows you; wide: how far out her feet stand
const ROAM = 0.44, RUN = 0.62, STROLL = 0.1, TURN = 1.5, WAYS = 72, EDGE = 0.1;               // how far from her spot she goes, and running; how fast she walks (m/s) and turns on the spot (rad/s); her ground is measured this many ways round, and she keeps this far inside its edge (m)
const PIECE = 0.03, MOST = 72;                                          // a line of gas is laid in pieces this long, at most this many
const TUNE = [0, 2, 4, 6, 9, 11, 13, 16], SIDE = 13, HALF = (SIDE - 1) / 2;                 // squares: the beats a colour goes up on, from the first (never closer than 2: about 1 s to react); the board is this many squares a side, as many as her ground could need
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3(), _dir = new THREE.Vector3();

const EASE = { in: (u) => u * u * u, out: (u) => 1 - (1 - u) ** 3, lin: (u) => u, back: (u) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2 };
export function read(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const [a, x] = keys[i - 1], [b, y, ease] = keys[i], u = (t - a) / (b - a);
    return x + (y - x) * (ease ? EASE[ease](u) : u * u * (3 - 2 * u));
  }
  return keys[keys.length - 1][1];
}

// ------------------------------------------------------------------ what she does between attacks
// alone: asleep, curled round on her high ground with her chin on her tail, her flames low; now and then an eye opens
export const ASLEEP = { secs: 11, keys: {
  look: [[0, 0]], curl: [[0, 0.8]], y: [[0, 0.025]], hy: [[0, -0.002]], hyaw: [[0, 0.5]], hp: [[0, -0.06]], htilt: [[0, 0.12]], gill: [[0, 0.1], [6.2, 0.1], [6.6, 0.4], [7.4, 0.12]], jaw: [[0, 0]], wide: [[0, 0.85]],
  eye: [[0, 0.04], [6.2, 0.04], [6.5, 0.7], [7.4, 0.6], [7.8, 0.04]], lit: [[0, 0.42], [2, 0.5], [4, 0.4], [6.6, 0.62], [9, 0.42], [11, 0.42]] } };
// waking: an eye, then her flames stand up one after another, she uncurls, and lifts her head to see what it is
const WAKE = { secs: 2.5, call: 1.35, keys: {
  look: [[0, 0], [0.9, 0], [1.5, 1]], curl: [[0, 0.8], [0.35, 0.86], [1.3, 0]], y: [[0, 0.025], [0.5, 0.024], [1.2, 0.045, 'out'], [1.8, 0.034]], wide: [[0, 0.85], [1.1, 1]], hyaw: [[0, 0.5], [0.3, 0.45], [1.1, 0]],
  hy: [[0, -0.002], [0.9, 0], [1.4, 0.032, 'back'], [2.1, 0.026], [2.5, 0.006]], hp: [[0, -0.06], [1.0, -0.15], [1.4, 0.42, 'back'], [2.0, 0.3], [2.5, 0]], cl: [[0, 0], [0.9, 0], [1.4, 0.022, 'back'], [2.1, 0.016], [2.5, 0]], htilt: [[0, 0.12], [1, 0]],
  jaw: [[0, 0], [1.25, 0], [1.42, 0.75, 'out'], [2.0, 0.55], [2.4, 0.02]], throat: [[0, 0], [1.1, 0.9], [1.4, 0.2, 'out'], [1.7, 0.7], [2.3, 0]], gill: [[0, 0.1], [1.0, 0.2], [1.4, 1.3, 'back'], [2.2, 1], [2.5, 0.5]],
  eye: [[0, 0.04], [0.12, 0.9, 'out'], [0.8, 0.8], [1.3, 1.25], [2.5, 1]], lit: [[0, 0.42], [0.3, 0.42], [1.2, 1], [1.4, 1.5, 'out'], [2.2, 1]], ts: [[1.0, 0], [1.4, 0.5], [1.9, -0.35], [2.4, 0]] } };
// the frenzy: she rears, every flame goes up, and two eggs open
const FRENZY = { secs: 2.6, cry: 0.95, hatch: [1.35, 1.75], keys: {
  look: [[0, 1], [0.3, 0.3], [2.0, 0.4], [2.5, 1]], y: [[0, 0.034], [0.6, 0.024], [0.95, 0.046, 'out'], [1.9, 0.042], [2.3, 0.034]], squash: [[0, 0], [0.6, 0.6], [0.95, -0.25, 'out'], [1.3, 0]], shake: [[0, 0], [0.25, 0.8], [0.7, 1.1], [0.95, 0.3], [1.3, 0.5], [2.2, 0]],
  cl: [[0, 0], [0.6, -0.008], [0.95, 0.055, 'back'], [1.9, 0.045], [2.3, 0, 'in']], hy: [[0, 0.006], [0.6, -0.004], [0.95, 0.035, 'back'], [1.9, 0.03], [2.3, 0.006]], hp: [[0, 0], [0.6, -0.3], [0.95, 0.65, 'back'], [1.9, 0.5], [2.3, 0]], arch: [[0, 0], [0.6, 0.022], [0.95, 0], [1.4, 0.008], [2, 0]],
  jaw: [[0, 0.02], [0.75, 0], [0.98, 1, 'out'], [1.8, 0.85], [2.2, 0.1]], throat: [[0, 0], [0.7, 1.2], [1.0, 0.2, 'out'], [1.5, 0.6], [2.2, 0]], gill: [[0, 0.4], [0.6, 0], [0.95, 1.4, 'back'], [2.6, 0.9]], eye: [[0, 1], [0.6, 0.2], [0.95, 1.3, 'out']],
  lit: [[0, 1], [0.6, 0.35], [0.95, 2.1, 'out'], [1.8, 1.7], [2.6, 1.25]], tl: [[0, 0], [0.6, 0.1], [0.95, 0.75, 'back'], [2.0, 0.4], [2.5, 0]], ts: [[0.9, 0], [1.2, 0.7], [1.6, -0.7], [2.0, 0.4], [2.4, 0]] } };
// spent: down on her belly, flames gutted, panting; they come back as she gets her breath
const spentKeys = (s) => {
  const K = { look: [[0, 0], [s - 0.4, 0.1], [s, 1]], y: [[0, 0.034], [0.18, 0.021, 'in'], [s - 0.45, 0.021], [s - 0.1, 0.036, 'out'], [s, 0.034]], wide: [[0, 1], [0.2, 1.28, 'out'], [s - 0.4, 1.28], [s - 0.1, 1]], squash: [[0, 0], [0.18, 0.7, 'in'], [0.32, 0.25]],
    hy: [[0, 0.006], [0.2, -0.006, 'in'], [s - 0.4, -0.004], [s, 0.006]], hp: [[0, 0], [0.2, -0.12, 'in'], [s - 0.4, -0.08], [s - 0.15, 0.2, 'out'], [s, 0]], htilt: [[0, 0], [0.3, 0.16], [s - 0.4, 0.12], [s - 0.2, 0]], eye: [[0, 1], [0.25, 0.32], [s - 0.4, 0.4], [s - 0.2, 1.2, 'out'], [s, 1]],
    gill: [[0, 1], [0.35, 0.02], [s - 0.4, 0.06], [s - 0.15, 1, 'back'], [s, 0.4]], jaw: [[0, 0.4], [0.25, 0.22]], throat: [[0, 0]], lit: [[0, 1.6], [0.12, 0.5, 'out'], [0.22, 0.85], [0.34, 0.22], [0.44, 0.45], [0.6, 0.07], [s - 0.5, 0.07], [s - 0.3, 0.6], [s, 1]], tl: [[0, 0]], ts: [[0, 0], [0.5, 0.25], [s - 0.5, 0.2], [s, 0]] };
  for (let t = 0.45; t < s - 0.6; t += 0.36) { K.squash.push([t, 0.45], [t + 0.18, 0.16]); K.throat.push([t, 0.55], [t + 0.18, 0.05]); K.jaw.push([t, 0.32], [t + 0.18, 0.18]); }
  K.squash.push([s - 0.3, 0.1], [s, 0]); K.throat.push([s - 0.3, 0]); K.jaw.push([s - 0.2, 0.02]);
  return K;
};
// healed: she lies down and her flames go out. The violet drains from her tail to her nose; then they light again, one
// by one, the colour they always were
const HEAL = { secs: 7.4, out: 0.5, rise: [1.4, 3.7], light: 3.9, up: 4.9, call: 5.9, keys: {
  look: [[0, 0], [5.2, 0], [5.8, 1], [7.4, 0.4]], y: [[0, 0.034], [0.5, 0.021, 'in'], [4.8, 0.021], [5.4, 0.036, 'out'], [6, 0.034]], wide: [[0, 1], [0.6, 1.2], [4.8, 1.2], [5.3, 1]], squash: [[0.45, 0], [0.55, 0.5], [0.8, 0.1], [4.6, 0.1], [5.2, 0]], shake: [[0, 0.6], [0.5, 0], [5.3, 0], [5.5, 0.5], [5.9, 0]],
  hy: [[0, 0.006], [0.6, -0.006, 'in'], [4.8, -0.005], [5.5, 0.022, 'out'], [7.4, 0.01]], hp: [[0, 0.2], [0.6, -0.1, 'in'], [4.8, -0.08], [5.5, 0.3, 'out'], [7.4, 0.06]], jaw: [[0, 0.5], [0.6, 0.05], [5.8, 0.02], [5.95, 0.3], [6.4, 0.02]], throat: [[5.4, 0], [5.8, 0.8], [6.1, 0.1], [6.4, 0.5], [6.8, 0]],
  eye: [[0, 0.8], [0.7, 0.03, 'in'], [4.0, 0.03], [4.5, 0.5], [4.7, 0.1], [5.1, 1.1, 'out']], gill: [[0, 1], [0.6, 0], [4.4, 0.05], [5.5, 1.2, 'out'], [7.4, 0.5]], curl: [[0, 0], [0.8, 0.12], [4.8, 0.12], [5.5, 0]], ts: [[5.3, 0], [5.8, 0.5], [6.4, -0.3], [7, 0]], rage: [[0, 1], [1.2, 1], [3.6, 0]] } };

export class Wickmother {
  // spec.jungle: the world she lives in (mire.js makeStage)
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new WickmotherModel(this.jungle, this.home);
    this.room = this.survey();
    this.plate = new THREE.RingGeometry(0, 1, 48, 8).rotateX(-PI / 2);        // her round Warnings (ringed, so they lie on the bumps)
    this.pose = { ...STAND }; this.base = { ...STAND }; this.from = { ...STAND };
    this.feet = this.model.feet.map((f, i) => Object.assign(f, { i, t: 1, long: 1, x0: 0, z0: 0, x1: 0, z1: 0, high: 0 }));
    this.trail = Array.from({ length: MOST }, () => ({ x: 0, z: 0, mx: 0, mz: 0, nx: 0, nz: 0, at: 9e9 })); this.laid = 0;   // the line she is laying: where, the smoothed line that is drawn (mx, mz) and the way across it (nx, nz), and when each piece of it catches
    this.fires = Array.from({ length: 96 }, () => Object.assign(new THREE.Vector3(), { size: 0, t: 9, secs: 1, seed: 0, lx: 0, lz: 0 })); this.nextFire = 0;   // flames on the ground: born at t 0, each burns for secs
    this.boards = [0, 1].map(board); this.cells = Array.from({ length: SIDE * SIDE }, () => ({ x: 0, z: 0, c: 0, near: false, seed: 0 })); this.laidOut = 0;   // squares: each colour in one mesh, and where each square on level ground is
    this.camera = null; this.below = 0.03;                   // (low enough to fight in the player's own view; hit at her chest)
    this.life = new Life(this);
    this.reset();
  }
  reset() {
    Object.assign(this.base, STAND); this.x = this.z = 0; this.yaw = this.face; this.speed = 0; this.turning = 0;
    this.met = this.healed = false; this.gaze = 0; this.voice = 9; this.sick = 0.85; this.line = -1; this.clock = 0; this.hurtAt = -9; this.count = 0; this.last = null; this.force = null;
    this.jig = this.jigV = 0; this.owed = this.skip = 0; this.rage = 0; this.lastPair = 0; this.sway0 = this.sway1 = this.model.phase = 0; this.waveAt = -9; this.gleam = 0;
    this.gas = this.cone = this.disc = null; this.marks = []; this.laid = 0; this.jetting = false;
    for (const e of this.model.eggs) { e.lit = 1; e.out = 1; e.back = 0; }
    this.clearPrints(); this.life.reset(); this.play('asleep', ASLEEP.secs, ASLEEP.keys); this.t = 1.6;
    for (const k of CH) this.base[k] = ASLEEP.keys[k] ? read(ASLEEP.keys[k], this.t) : STAND[k];
    Object.assign(this.model.pose, this.base, { x: 0, z: 0, yaw: this.yaw }); this.model.rage = 0; this.model.t = 0; this.model.reset();
    for (const f of this.feet) { this.wants(f.i, _a); f.x = _a.x; f.z = _a.z; f.t = f.long = 1; f.up = 0; }
    this.model.update(0);
  }
  clearPrints() { for (const f of this.fires) f.t = 9; this.laidOut = 0; }
  dispose() { this.clearPrints(); this.model.dispose(); this.ribbon?.dispose(); this.wall?.dispose(); for (const g of this.boards) g.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys) { if (move !== 'wick' && move !== 'vigil') this.kindleAt = 0; Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.16; }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  // ground she can walk on: near enough to her spot, and not falling away
  // how far from her spot her ground is good, each way round: to EDGE short of where a bank falls or rises, so her sides and feet stay on it
  survey() {
    const M = this.model, level = (x, z) => { for (let i = 0; i < 8; i++) if (abs(M.ground(x + sin(i * PI / 4) * EDGE, z + cos(i * PI / 4) * EDGE)) > 0.05) return false; return true; };
    return Array.from({ length: WAYS }, (_, i) => { const a = i / WAYS * TAU; let r = 0.1; while (r < 0.7 && level(sin(a) * r, cos(a) * r)) r += 0.015; return r; });
  }
  reach(x, z) { const k = (atan2(x, z) / TAU + 1) * WAYS, i = floor(k); return mix(this.room[i % WAYS], this.room[(i + 1) % WAYS], k - i); }
  fits(x, z, roam = ROAM) { return hypot(x, z) < min(roam, this.reach(x, z)); }
  // on to there, or along the edge of her ground if that is past it
  slide(x, z, roam) {
    const r = hypot(x, z), most = min(roam, this.reach(x, z)); if (r > most && r > hypot(this.x, this.z) - 1e-6) { x *= most / r; z *= most / r; if (hypot(x - this.x, z - this.z) > 0.03) return; }
    this.x = x; this.z = z;
  }
  turnTo(yaw, rate, dt, most = TURN * (this.e?.angry ? 1.35 : 1)) { const d = wrap(yaw - this.yaw); this.yaw += clamp(d * (1 - exp(-rate * dt)), -most * dt, most * dt); }
  // walk the way she faces, coming round toward `yaw` (turn: rad/s at most); at the edge of her ground she bears off along it
  go(yaw, speed, turn, dt, roam = ROAM) {
    const ahead = 0.07 + 0.8 * this.speed / turn, free = (a) => this.fits(this.x + sin(a) * ahead, this.z + cos(a) * ahead, roam) && this.fits(this.x + sin(a) * 0.07, this.z + cos(a) * 0.07, roam);
    if (!free(yaw)) { let best = atan2(-this.x, -this.z); for (let i = 1; i < 9; i++) { const l = yaw + i * 0.3, r = yaw - i * 0.3, s = abs(wrap(l - this.yaw)) < abs(wrap(r - this.yaw)); if (free(s ? l : r)) { best = s ? l : r; break; } if (free(s ? r : l)) { best = s ? r : l; break; } } yaw = best; }
    const open = free(this.yaw), on = open || this.fits(this.x + sin(this.yaw) * 0.05, this.z + cos(this.yaw) * 0.05, roam); this.turnTo(yaw, 14, dt, open ? turn : turn * 1.3); this.speed += ((open ? speed : min(speed, on ? 0.32 : 0.06)) - this.speed) * (1 - exp(-9 * dt));   // (she slows to turn at the edge)
    this.slide(this.x + sin(this.yaw) * this.speed * dt, this.z + cos(this.yaw) * this.speed * dt, roam + 0.05);
  }
  halt(dt, rate = 10) { this.speed *= exp(-rate * dt); if (this.speed < 0.004) this.speed = 0; else this.slide(this.x + sin(this.yaw) * this.speed * dt, this.z + cos(this.yaw) * this.speed * dt, RUN + 0.05); }
  say(mood) { this.voice = 0; if (this.near) sfx.wickCall(mood); }

  // ---- her four feet: each stays where it was put until it steps, two at a time across from each other
  wants(i, to) {
    const [a, f] = STANCE[i], H = this.model.hip, front = i < 2, y = front ? this.yaw : H.yaw, w = a * this.base.wide, d = f + max(min(0.07, this.speed * 0.06), 0.03 * smooth(0, 0.06, this.speed));   // (she reaches ahead of where a foot would stand)
    const bx = front ? this.x : H.x, bz = front ? this.z : H.z; to.set(bx + cos(y) * w + sin(y) * d, 0, bz - sin(y) * w + cos(y) * d);
    for (let n = 0; n < 4 && abs(this.model.ground(to.x, to.z)) > 0.05; n++) { to.x = mix(to.x, bx, 0.3); to.z = mix(to.z, bz, 0.3); }   // (nearer in, where that is over the edge)
    return to;
  }
  step(i, x, z, long, high) { const f = this.feet[i]; Object.assign(f, { x0: f.x, z0: f.z, x1: x, z1: z, t: 0, long, high }); }
  walk(dt, free) {
    for (const f of this.feet) {
      if (f.t >= 1) continue;
      f.t = min(1, f.t + dt / f.long); const k = smooth(0, 1, f.t);
      if (this.speed > 0.2) { this.wants(f.i, _a); f.x1 = _a.x; f.z1 = _a.z; }   // (running, the ground moves on under a foot in the air)
      f.x = mix(f.x0, f.x1, k); f.z = mix(f.z0, f.z1, k); f.up = f.high * sin(PI * f.t ** 0.8);
      if (f.t >= 1) { f.up = 0; if (this.near) this.tread(f); }
    }
    { const f = this.feet[this.lastPair]; if (this.sway1) this.model.phase = mix(this.sway0, this.sway1, smooth(0, 1, f.t)); if (f.t >= 1 && this.sway1 > 1e3) this.sway1 = this.sway0 = this.model.phase %= TAU; }
    if (!free) return;
    const down = (i) => this.feet[i].t >= 1, need = (i) => this.wants(i, _a).distanceTo(_b.set(this.feet[i].x, 0, this.feet[i].z));
    const v = this.speed, reach = (this.healed && v < 0.01 ? 0.03 : 0.016) + min(0.05, v * 0.045) + 0.034 * smooth(0, 0.05, v) * smooth(0.35, 0.15, v);   // how far a foot is left behind: long slow strides at a walk, quick ones at a run
    for (const p of this.lastPair ? [0, 1] : [1, 0]) {                  // the pair that waited goes first
      const q = 3 - p, o = 1 - p;
      if (!down(p) || !down(q)) continue;
      const far = max(need(p), need(q)); if (far < 0.09 && !(down(o) && down(3 - o) && (v < 0.02 || v > 0.35 || max(need(o), need(3 - o)) > reach / 2))) continue;   // (springing off, she doesn't wait for the other two)
      if (far > reach) {
        const long = clamp(0.07 / (this.speed + 0.06), 0.055, this.healed ? 0.5 : 0.3);
        for (const i of [p, q]) { this.wants(i, _a); this.step(i, _a.x, _a.z, long, 0.011 + min(0.014, far * 0.3)); } this.lastPair = p;
        this.sway0 = this.model.phase; this.sway1 = (floor(this.sway0 / PI + 0.01) + 1) * PI; if (((this.sway1 / PI + 0.5) & 1) !== p) this.sway1 += PI;   // (her back is bowed out to this front foot's side, an even turn the left, by the time it lands)
        break;
      }
    }
  }
  tread(f) { sfx.wickStep(this.healed ? 0.2 : 0.25 + min(0.4, this.speed * 0.5)); const W = this.jungle.weave; W.spot(W.press, this.home.x + f.x, this.home.z + f.z, 0.03, 0.6); }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: she knows you're there
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills;
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.jelly = body; this.hit = hit; this.knock = knock; this.quiet = quiet;
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z;
    const dx = this.px - this.x, dz = this.pz - this.z, toward = atan2(dx, dz), yaw0 = this.yaw;
    this.far = hypot(dx, dz); this.near = this.far < 2;
    if (e.state === 'windup') { if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) { if (this.owner?.asleep) this.doze(dt); else this.alone(dt); }
    else {
      if (!this.met) { this.met = true; this.play('wake', WAKE.secs, WAKE.keys); this.fade = 0.3; e.cool = max(e.cool, WAKE.secs - 0.2); sfx.wickFlare(); }
      else if (this.move === 'asleep' || this.move === 'settle') this.play('stand', 9e9, {});
      if (!e.angry && e.hp < e.maxHp * e.def.angry && this.move !== 'wake' && this.move !== 'spent') { e.angry = true; e.cool = max(e.cool, FRENZY.secs); this.play('frenzy', FRENZY.secs, FRENZY.keys); }
      if (this.move === 'wake') { for (let i = 0; i < EGGS; i++) this.model.eggs[i].lit = 1 + 1.1 * bump(this.t, 0.45 + i * 0.07, 0.09); if (this.now(WAKE.call)) { this.say('wake'); juice.feel('impact'); this.quake(this.x, this.z, 0.8); } }
      if (this.move === 'frenzy') this.frenzy();
      if (this.move === 'spent') this.spent();
      if (this.t > this.secs) this.play('stand', 9e9, {});
      if (this.move === 'stand') {
        // between attacks she walks: round you more than at you, never quite still, always keeping you in front of her
        const side = sin(this.clock * 0.7) > 0 ? 1 : -1, near = this.far < 0.24, a = toward + side * (this.far > 0.5 ? 0.5 : near ? 2.3 : 1.25);
        if (this.far > 0.2 && this.far < 0.34 && abs(wrap(toward - this.yaw)) > 0.9) { this.halt(dt); this.turnTo(toward, 3, dt); }
        else this.go(a, STROLL * (e.angry ? 1.6 : 1), TURN, dt);
      } else { this.halt(dt); if (this.move === 'wake' ? this.t > 1.2 : this.move !== 'spent') this.turnTo(toward, 2.5, dt); }
    }
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - exp(-10 * dt));
    this.sick += ((e.angry ? 0.95 : this.met ? 0.75 : 0.85) - this.sick) * (1 - exp(-3 * dt));
    this.walk(dt, this.move !== 'spent' || this.t < 0.4); this.draw(dt, toward);
  }
  // which attack, by where you are (elites.js asks, then calls begin): every third the ring; close in front a breath;
  // far off her squares; else a line, and never the breath or the squares twice running
  pick() {
    if (this.force) { const f = this.force; this.force = null; this.count++; return (this.last = f); }
    const S = this.e.def.skills, n = this.count++, a = abs(wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw));
    const p = n % 3 === 2 ? 'vigil' : this.far < S.breath.reach && a < 0.9 && this.last !== 'breath' ? 'breath' : this.far > 0.5 && this.last !== 'squares' ? 'squares' : 'wick';
    return (this.last = p);
  }
  begin(name) { this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e;
    e.clearTele(); e.state = 'idle'; e.locked = false; this.gas = this.cone = this.disc = null; this.marks = [];
    if (this.move !== 'vigil') { e.cool = S[this.move].rest; this.play('stand', 9e9, {}); return; }
    e.cool = e.angry ? S.vigil.angrySpent : S.vigil.spent;             // the opening: her flames are out
    this.play('spent', e.cool, spentKeys(e.cool)); sfx.wickGutter();
  }
  cancel() { this.clearPrints(); this.gas = this.cone = this.disc = null; this.marks = []; this.laid = 0; this.play('stand', 9e9, {}); }   // you left her ground (her Warnings are gone with e.tele)

  // everything falls asleep (elites.js lull): she curls up where she is
  doze(dt) { if (this.move !== 'asleep') { this.play('asleep', ASLEEP.secs, ASLEEP.keys); this.fade = 1.2; } this.alone(dt); }
  // asleep on her spot, or on her way back to it
  alone(dt) {
    const d = hypot(this.x, this.z);
    if (this.move === 'asleep') { this.halt(dt); if (this.t >= this.secs) this.t -= this.secs; return; }
    if (d > 0.03 && this.move !== 'settle') { if (this.move !== 'stand') this.play('stand', 9e9, {}); this.go(atan2(-this.x, -this.z), STROLL, 2.2, dt); return; }
    // she turns to face the bog, and curls up
    if (this.move !== 'settle') this.play('settle', 9e9, {});
    this.halt(dt); this.turnTo(this.face, 2, dt);
    if (abs(wrap(this.face - this.yaw)) < 0.05) { this.play('asleep', ASLEEP.secs, ASLEEP.keys); this.fade = 1.2; }
  }
  frenzy() {
    const M = this.model, T = this.jungle.hazards;
    this.rage = smooth(0.3, 1.1, this.t);
    if (this.now(0.12)) sfx.wickFlare();
    if (this.now(FRENZY.cry)) { this.say('angry'); juice.feel('impact-big'); this.quake(this.x, this.z, 1.8); this.bounce(4); for (const e of M.eggs) this.owner.fx.burst(e.at, LOOK.list('wickmother-sparks', ['#ff5a1a', '#ffd98a']), 3, 0.004, 0.45, this.home.y); }
    FRENZY.hatch.forEach((at, i) => { if (this.now(at)) { const e = M.eggs[i ? 6 : 3]; e.out = 0; e.back = 6; sfx.wickHatch(); T?.light?.(e.at.x, e.at.y + 0.05, e.at.z, null); this.owner.fx.puff(e.at, this.model.glow, 0.03, 0.5, 0.3); } });
  }
  // nothing comes from her: she lies panting, and now and then one flame tries and fails
  spent() {
    const s = this.secs, M = this.model; for (let i = 0; i < EGGS; i++) M.eggs[i].lit = 1 + 5 * bump(this.t, 0.8 + 0.37 * ((i * 4) % EGGS), 0.05) * (this.t < s - 0.7 ? 1 : 0);
    if (this.now(0.18)) { this.quake(this.x, this.z, 0.7); this.dust(this.x, this.z, 5); }
    if (this.now(s - 0.32)) { sfx.wickFlare(); }
  }

  // ---- the attacks' pieces
  get color() { return this.hue ||= hostile('wickmother'); }
  tele(shape, half = 0.45) { const k = shape + half; return (this.teles ||= {})[k] ||= new TeleMaterial(this.color, shape, half); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) {
    const O = this.owner, at = this.spot(x, z, _w, 0.003), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume);
    v.rotation.y = yaw; this.e.tele.push(v);
    return [f, v];
  }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { if (w) this.owner.dropTele(this.e, w); }
  place(w, x, z, yaw) { const at = this.spot(x, z, _w, 0.003); for (const m of w) { m.position.copy(at); m.rotation.y = yaw; } }
  quake(x, z, k) { const W = this.jungle.weave; W.pulse?.(this.home.x + x, this.home.z + z, k); W.spot(W.press, this.home.x + x, this.home.z + z, 0.08 + 0.04 * k, 1); }
  scorch(x, z, r) { const W = this.jungle.weave; W.spot(W.press, this.home.x + x, this.home.z + z, r, 1); }
  dust(x, z, n) { const p = this.spot(x, z, _b, 0.01); this.owner.fx.burst(p, LOOK.list('wickmother-mud', ['#2a2418', '#3d3a22', '#4a3a24']), n, 0.004, 0.35, p.y - 0.01); }
  bounce(k) { this.jigV += k; }
  // a flame on the ground, `size` big, `after` s from now, burning `secs`, its top blown over (lx, lz)
  flame(x, z, size, secs, after = 0, lx = 0, lz = 0) { const f = this.fires[this.nextFire++ % this.fires.length]; this.spot(x, z, f); f.size = size; f.secs = secs; f.t = -after; f.seed = hash(this.nextFire * 1.7); f.lx = lx; f.lz = lz; }
  struck(dmg, from, push) {
    const O = this.owner, P = this.P, c = _b.copy(P).setY(P.y + this.jelly.height * 0.5);
    this.hit(dmg, 'wickmother', from); this.knock(from, push);
    O.fx.impact(c, this.color, 0.034, 14); O.fx.burst(c, LOOK.list('wickmother-sparks', ['#ff5a1a', '#ffd98a']), 8, 0.004, 0.45, P.y);
  }
  // she licks a flame, and it runs from egg to egg down her back and out along her tail: `at` when it gets to the tip
  kindle(at) {
    const M = this.model, t = this.t - (at - KINDLE), E = M.eggs; if (this.now(at - KINDLE - 0.14)) this.round = wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw) < 0 ? -1 : 1;   // (round the side you're on, so you see it)
    const near = E[this.round > 0 ? 2 : 1];
    if (t < 0 || t > KINDLE + 0.12) { for (const e of E) e.lit = 1; return; }
    M.lick.copy(near.at).y += 0.02;
    if (this.now(at - KINDLE + 0.1)) { sfx.wickLick(); this.owner.fx.glow.emit(near.at, _hot.copy(this.color), 0.05, 0.01, 0.2, 1); }
    for (let i = 0; i < EGGS; i++) E[i].lit = 1 + 1.6 * bump(t, 0.13 + i * 0.016, 0.035);
    const k = (t - 0.27) / (KINDLE - 0.27);                             // along her tail
    if (k > 0 && k <= 1) { const T = M.tailP, i = min(T.length - 1, floor(k * T.length)); M.world(T[i].p, _c).y += 0.012; for (let q = 0; q < 2; q++) this.owner.fx.glow.emit(_c, _hot.copy(this.color), 0.026, 0.004, 0.25, 1, _w.set((hash(this.clock + q) - 0.5) * 0.2, 0.18, (hash(this.clock * 3 + q) - 0.5) * 0.2), 0.3); }
  }
  // the keys her body plays while she kindles: head round to her back, tongue out, then the tail slaps down
  kindling(K, at) {
    const s = this.kindleAt = at - KINDLE, add = (c, ...k) => (K[c] ||= [[0, STAND[c]]]).push(...k);
    add('hyaw', [s - 0.14, 0], [s + 0.06, 1.25, 'out'], [s + 0.2, 1.2], [s + 0.38, 0]); add('hp', [s - 0.14, 0], [s + 0.06, 0.3, 'out'], [s + 0.16, 0.25], [s + 0.34, 0]); add('hy', [s - 0.14, 0.006], [s + 0.06, 0.026, 'out'], [s + 0.34, 0.006]);
    add('jaw', [s, 0.02], [s + 0.06, 0.45], [s + 0.18, 0.3], [s + 0.24, 0]); add('tongue', [s + 0.02, 0], [s + 0.09, 1, 'out'], [s + 0.17, 1], [s + 0.24, 0, 'in']); add('look', [s - 0.2, 0.4], [s - 0.05, 0]); add('curl', [s - 0.14, 0], [s + 0.08, -0.14], [s + 0.36, 0]);
    add('tl', [s + 0.1, 0], [at - 0.07, 0.55, 'out'], [at, -0.05, 'in']); add('gill', [s, 0.6], [at, 1.2], [at + 0.5, 0.5]); add('squash', [at - 0.05, 0], [at + 0.05, 0.3], [at + 0.25, 0]);
    return K;
  }

  // ---- Wick. She comes at you, brushes past and curls round; her tail draws the line. She stops, kindles, and it goes up
  wickStart(S) {
    const g = S.gather, w = g + (this.e.angry ? S.angryWalk : S.walk), h = w + KINDLE + 0.12, end = h + S.run + S.settle;
    this.when = { g, w, h }; this.laid = 0; this.caught = false; this.gas = null; this.back = false;
    // the side of you with more room for her
    const d = this.far || 1, nx = (this.pz - this.z) / d, nz = -(this.px - this.x) / d; this.side = hypot(this.px + nx * 0.2, this.pz + nz * 0.2) < hypot(this.px - nx * 0.2, this.pz - nz * 0.2) ? 1 : -1;
    this.play('wick', end, this.kindling({ look: [[0, 1], [g, 0.7]], y: [[0, 0.034], [g * 0.7, 0.024], [g + 0.1, 0.034, 'out'], [w, 0.034]], hy: [[0, 0.006], [g, -0.002], [w, 0.002]], squash: [[0, 0], [g * 0.7, 0.45], [g + 0.08, -0.2, 'out'], [g + 0.3, 0]], gill: [[0, 0.4], [g * 0.7, 1.1], [g + 0.2, 0.15]],
      hl: [[0, 0], [g * 0.7, 0.012], [g + 0.1, 0]], lit: [[0, 1], [g, 1.35], [w, 0.8], [h - 0.1, 1.5], [h + 0.3, 1]], eye: [[0, 1], [g * 0.5, 0.6], [g, 1.25]] }, h));
    sfx.wickInhale();
  }
  wick(S) {
    const { g, w, h } = this.when, t = this.t + 1e-7, dt = this.dt, v = S.speed * (this.e.angry ? S.angrySpeed : 1);
    if (this.now(g)) sfx.wickSlick();
    if (t < g) { this.halt(dt); this.turnTo(atan2(this.px - this.x, this.pz - this.z), 8, dt, 3); }
    else if (t < w) {
      const a = atan2(this.px - this.x, this.pz - this.z), rel = wrap(a - this.yaw), off = this.far < 0.6 && abs(rel) < 1.4 ? asin(min(0.95, S.pass / max(S.pass, this.far))) * this.side : 0;
      if (this.far < 0.32 && !this.fits(this.px, this.pz, RUN)) this.back = true;   // you're out past the edge: she swings round in front of you and runs back
      this.go(this.back ? atan2(-this.x, -this.z) + 0.4 * this.side : a + off, v, S.turn, dt, RUN); this.lay(t);
    } else { this.halt(dt, 14); if (t < h - 0.1) this.lay(t); }
    this.kindle(h); this.line_(S, t, h, S.run);
    if (this.now(h)) { sfx.wickRun(S.run); juice.feel('impact'); const T = this.trail[this.laid - 1]; if (T) { this.quake(T.x, T.z, 1.4); this.owner.fx.impact(this.spot(T.x, T.z, _c, 0.02), this.color, 0.045, 16); } this.bounce(3); }
    return t >= this.secs;
  }
  // where her hips have been the ground is wet: the line comes out from under her tail
  lay(t) {
    const { x, z } = this.model.hip, n = this.laid, p = this.trail[n - 1];
    if (n < MOST && (!p || hypot(p.x - x, p.z - z) > PIECE)) {
      Object.assign(this.trail[n], { x, z, at: 9e9, lit: false }); this.laid++;
      const W = this.jungle.weave; W.spot(W.press, this.home.x + x, this.home.z + z, 0.05, 1);
      if (n % 3 === 0) this.owner.fx.puff(this.spot(x, z, _c, 0.008), LOOK.color('wickmother-gas', '#5a5a48'), 0.014, 0.7, 0.05);
    }
  }
  // the line's Warning (one ribbon over the ground), its fill, and the fire that runs back along it from her tail once it catches at `h`
  line_(S, t, h, run) {
    const n = this.laid, T = this.trail; if (n < 2) return;
    if (t < h) {
      if (!this.gas) { this.gas = this.ribbons(); this.born = t; }
      this.shape(n, S.width, S.height); this.fill(this.gas, (t - this.born) / (h - this.born)); return;
    }
    if (this.now(h)) { this.drop(this.gas); this.gas = null; for (let i = 0; i < n; i++) T[i].at = h + run * (n - 1 - i) / (n - 1); }
    for (let i = n - 1; i >= 0; i--) {
      const p = T[i], q = T[i + (i < n - 1 ? 1 : -1)]; if (t < p.at) break;
      if (!p.lit) {
        p.lit = true; const dx = q.x - p.x, dz = q.z - p.z, d = hypot(dx, dz) || 1, s = (i % 2 ? 1 : -1) * S.width * 0.24 * (0.6 + 0.6 * hash(i * 3.3));
        this.flame(p.x - dz / d * s, p.z + dx / d * s, 0.021 + 0.011 * hash(i * 1.9), S.burn + 0.25 + 0.2 * hash(i));
        this.owner.fx.glow.emit(this.spot(p.x, p.z, _c, 0.02), _hot.copy(this.color), 0.06, 0.02, 0.3, 0.9, _w.set(0, 0.25, 0), -0.2);
        if (i % 4 === 0) { this.owner.fx.burst(_c, LOOK.list('wickmother-sparks', ['#ff5a1a', '#ffd98a']), 2, 0.003, 0.4, _c.y - 0.02); this.scorch(p.x, p.z, S.width * 0.55); }
      }
      if (!this.caught && t < p.at + S.burn && i > 0 && t >= T[i - 1].at - 0.02 && this.burns(p, T[i - 1], S)) {
        const dx = T[i - 1].mx - p.mx, dz = T[i - 1].mz - p.mz, d = hypot(dx, dz) || 1, s = (this.px - p.mx) * -dz + (this.pz - p.mz) * dx < 0 ? -1 : 1;
        this.caught = true; this.struck(S.dmg, _c.copy(this.P).add(_w.set(-dz / d, 0, dx / d).multiplyScalar(-0.1 * s)), S.knock); juice.feel('impact-big');
      }
    }
  }
  // is any of the jelly over this piece of the ribbon, from its corners as they were drawn? What the Warning covered burns, no more
  burns(p, q, S) {
    const y = this.home.y + this.model.ground(p.mx, p.mz), half = S.width / 2; if (this.P.y >= y + S.height || this.P.y + this.jelly.height <= y) return false;
    const X = (i) => { const o = i % 3 ? q : p; return o.mx + o.nx * (i < 2 ? half : -half) - this.px; }, Z = (i) => { const o = i % 3 ? q : p; return o.mz + o.nz * (i < 2 ? half : -half) - this.pz; };   // its corners in turn, from the jelly
    let inside = false, near = 9;
    for (let i = 0; i < 4; i++) {                                         // round its four sides: how near each comes, and whether the jelly's middle is between them
      const x = X(i), z = Z(i), dx = X((i + 1) % 4) - x, dz = Z((i + 1) % 4) - z, u = clamp(-(x * dx + z * dz) / (dx * dx + dz * dz || 1), 0, 1);
      near = min(near, hypot(x + dx * u, z + dz * u)); if (z > 0 !== z + dz > 0 && x - z * dx / dz > 0) inside = !inside;
    }
    return inside || near < this.jelly.radius;
  }
  // the ribbon's two meshes: on the ground, and the wall over it (hidden, like every Warning's volume). Points are laid from her spot
  ribbons() {
    if (!this.ribbon) {
      const make = (per) => { const g = new THREE.BufferGeometry(), ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * per * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(MOST * per * 3).fill(1), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(MOST * per * 2), 2).setUsage(THREE.DynamicDrawUsage));
        for (let i = 0; i < MOST - 1; i++) for (let j = 0; j < (per === 4 ? 4 : per - 1); j++) { const a = i * per + j, b = i * per + (j + 1) % per; ix.push(a, b, a + per, b, b + per, a + per); } g.setIndex(ix); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 12); return g; };
      this.ribbon = make(ACROSS); this.wall = make(4);
    }
    const O = this.owner, e = this.e, f = O.mark(e, this.ribbon, this.tele('strip'), _a.set(this.home.x, DEEP, this.home.z), _c.set(1, 1, 1), 0), v = O.volume(this.color, 'lane', _a.set(this.home.x, this.home.y, this.home.z), 1);
    v.geometry = this.wall; e.tele.push(v);                             // (hers alone: no other Warning in her colour is a lane)
    return [f, v];
  }
  shape(n, width, height) {
    const T = this.trail, P = this.ribbon.attributes.position, U = this.ribbon.attributes.uv, W = this.wall.attributes.position, half = width / 2, at = (i) => T[clamp(i, 0, n - 1)];
    for (let i = 0; i < n; i++) {
      // (each point is the middle of its neighbours and the way across is taken over a few, so the edges run smooth)
      let x = 0, z = 0; for (let q = -2; q <= 2; q++) { const k = (3 - abs(q)) / 9, m = min(abs(q), i, n - 1 - i) * Math.sign(q); x += at(i + m).x * k; z += at(i + m).z * k; }
      T[i].mx = x; T[i].mz = z; const a = at(i - 4), b = at(i + 4), dx = b.x - a.x, dz = b.z - a.z, d = hypot(dx, dz) || 1, nx = -dz / d, nz = dx / d, v = 1 - i / (n - 1); T[i].nx = nx; T[i].nz = nz;
      for (let j = 0; j < ACROSS; j++) { const u = j / (ACROSS - 1), k = (u * 2 - 1) * half, px = x + nx * k, pz = z + nz * k; P.setXYZ(i * ACROSS + j, px, this.model.ground(px, pz) + this.home.y - DEEP + 0.006, pz); U.setXY(i * ACROSS + j, u, v); }
      for (const q of [0, 1]) { const k = (q * 2 - 1) * half, px = x + nx * k, pz = z + nz * k, y = this.model.ground(px, pz); W.setXYZ(i * 4 + q, px, y, pz); W.setXYZ(i * 4 + 3 - q, px, y + height, pz); }
    }
    P.needsUpdate = U.needsUpdate = W.needsUpdate = true; this.ribbon.setDrawRange(0, (n - 1) * 6 * (ACROSS - 1)); this.wall.setDrawRange(0, (n - 1) * 24);
  }

  // ---- Breath: she plants herself, her throat fills, her head goes back; then out it comes, alight
  breathStart(S) {
    const w = this.e.angry ? S.angryWindup : S.windup, out = w + S.burn, end = out + S.settle, q = this.swing = -(this.swing || 1), A = (S.half - S.stream) * q;
    this.when = { w, out }; this.cone = null; this.caught = false; this.jetting = false;
    this.play('breath', end, { look: [[0, 1], [w * S.lock, 0.8], [w * 0.85, 0], [out, 0], [end, 0.6]], y: [[0, 0.034], [w * 0.2, 0.029], [w * 0.85, 0.043], [w, 0.031, 'in'], [out, 0.032], [end, 0.034]], cl: [[0, 0], [w * 0.2, -0.006], [w * 0.8, 0.046, 'out'], [w - 0.06, 0.05], [w + 0.03, 0.004, 'in'], [w + 0.12, 0.012], [out, 0.012], [end, 0]],
      nf: [[0, 0], [w * 0.8, -0.016], [w + 0.03, 0.022, 'in'], [out, 0.016], [end, 0]], hy: [[0, 0.006], [w * 0.8, 0.036], [w + 0.03, 0.024, 'in'], [out, 0.028], [end, 0.006]], hp: [[0, 0], [w * 0.2, -0.12], [w * 0.8, 0.62, 'out'], [w - 0.05, 0.7], [w + 0.04, 0.1, 'in'], [out, 0.16], [out + 0.12, 0.3], [end, 0]],
      hyaw: [[0, 0], [w * 0.5, 0], [w - 0.04, -A * 1.1], [w + HOLD, -A], [out - HOLD, A, 'lin'], [out, A], [end, 0]], curl: [[0, 0], [w * 0.8, 0.22 * q], [w + HOLD, 0.24 * q], [out, -0.24 * q], [end, 0]], roll: [[0, 0], [w * 0.8, 0.12 * q], [out, -0.14 * q], [end, 0]],
      throat: [[0, 0], [w * 0.35, 0.8], [w * 0.5, 0.7], [w * 0.92, 1.5], [w + 0.05, 0.8, 'out'], [out, 0.1], [end, 0]], gulp: [[0, 0], [w * 0.35, 0.3], [w * 0.5, 0.35], [w * 0.95, 1.2], [w + 0.05, 1.4], [out, 0.3], [end, 0]], jaw: [[0, 0.02], [w * 0.15, 0.6, 'out'], [w * 0.45, 0.45], [w * 0.6, 0], [w - 0.05, 0], [w + 0.03, 1, 'out'], [out, 0.9], [out + 0.1, 0, 'in'], [end, 0.02]],
      gill: [[0, 0.4], [w * 0.9, 1.4], [w + 0.06, 0.1, 'out'], [out, 0.2], [end, 0.6]], squash: [[0, 0], [w * 0.8, -0.45], [w + 0.05, 0.4, 'out'], [out, 0.1], [end, 0]], eye: [[0, 1], [w * 0.7, 0.6], [w, 0.3], [out, 0.4], [end, 1]], tl: [[0, 0], [w * 0.85, 0.5, 'out'], [w + 0.08, 0.05, 'in'], [end, 0]], tc: [[0, 0], [w * 0.85, 0.5], [w + 0.08, 0], [end, 0]],
      ts: [[0, 0], [w * 0.7, 0.7 * q], [w + HOLD, 0.7 * q], [out, -0.8 * q], [end, 0]], lit: [[0, 1], [w * 0.9, 0.55], [w + 0.05, 1.5, 'out'], [end, 1]], hl: [[0, 0], [w * 0.8, -0.008], [w + 0.05, 0.014, 'out'], [out, 0.004], [end, 0]], shake: [[0, 0], [w * 0.6, 0], [w, 0.5], [w + 0.08, 0.35], [out, 0.2], [out + 0.1, 0.7], [end, 0]] });
    sfx.wickInhale();
  }
  // which way the fire that left her mouth at `t` went: held on one side, across, held on the other (as her head's keys go)
  aim(S, t) { const { w, out } = this.when; return this.yaw + (S.half - S.stream) * this.swing * (2 * clamp((t - w - HOLD) / (out - w - 2 * HOLD), 0, 1) - 1); }
  breath(S) {
    const { w, out } = this.when, t = this.t + 1e-7, R = S.reach, O = this.owner, M = this.model;
    this.halt(this.dt); if (t < w * S.lock) this.turnTo(atan2(this.px - this.x, this.pz - this.z), 8, this.dt, TURN * 1.5);
    const dx = sin(this.yaw), dz = cos(this.yaw), ax = this.x + dx * NOSE, az = this.z + dz * NOSE;
    if (t < w) {
      this.cone ||= this.warn('cone', ax, az, this.wedge(S.half), this.tele('wedge', S.half), _a.set(R, 1, R), _c.set(R * Math.tan(S.half), R * Math.tan(S.half), R), this.yaw);
      this.place(this.cone, ax, az, this.yaw); this.fill(this.cone, t / w);
      if (this.dt > 0 && t < w * 0.55 && hash(this.clock * 31) < 0.6) { const h = hash(this.clock * 17), a = this.yaw + (h - 0.5) * 1.4, d = 0.12 + 0.1 * hash(h * 9); _c.copy(M.mouth).add(_w.set(sin(a) * d, (hash(h * 5) - 0.6) * 0.06, cos(a) * d)); O.fx.glow.emit(_c, _hot.copy(this.color), 0.006, 0.012, 0.22, 0.7, _w.subVectors(M.mouth, _c).multiplyScalar(4.5)); }   // she draws the air in, and sparks with it
      return false;
    }
    if (this.now(w)) { this.drop(this.cone); this.cone = null; sfx.wickBreath(); juice.feel('impact-big'); this.bounce(-5); O.fx.impact(this.spot(ax + dx * 0.09, az + dz * 0.09, _c, 0.05), this.color, 0.04, 14); this.quake(ax + dx * R * 0.5, az + dz * R * 0.5, 1.5); }
    this.jetting = t < out + LAG;
    if (this.dt > 0 && t >= w + LAG * 0.5 && t < out) {   // (a Stun's frames are 0 s long: they add no fire)
      // where it lands the ground catches, and burns out behind it
      for (let i = 0; i < 2; i++) { const h = hash(this.clock * 61 + i * 0.37), k = 0.3 + 0.68 * h, a = this.aim(S, t - LAG * k) + (hash(h * 13) - 0.5) * 2 * S.stream, x = ax + sin(a) * R * k, z = az + cos(a) * R * k; this.flame(x, z, 0.012 + 0.014 * hash(h * 7), 0.22 + 0.2 * hash(h * 3), 0, sin(a) + cos(a) * this.swing, cos(a) - sin(a) * this.swing); if (h < 0.35) this.scorch(x, z, 0.09); }
      const a = this.aim(S, t - LAG), h = hash(this.clock * 47), v = 0.5 + 0.7 * h; O.fx.glow.emit(this.spot(ax + sin(a) * R * 0.92, az + cos(a) * R * 0.92, _c, 0.03), _hot.copy(this.color), 0.02, 0.05, 0.25, 0.5, _w.set(sin(a) * v, 0.25 + 0.3 * h, cos(a) * v), 0.2);
    }
    if (this.now(out + 0.08)) for (let i = 0; i < 3; i++) O.fx.puff(_c.copy(M.mouth).add(_w.set(dx * 0.02 * i, 0.008 * i, dz * 0.02 * i)), LOOK.color('wickmother-gas', '#5a5a48'), 0.014 + 0.006 * i, 0.5 + 0.1 * i, 0.12);   // what is left of it, out of a shut mouth
    // it burns what the stream is on, where it is now: further out, what left her mouth a moment ago
    const far = hypot(this.px - ax, this.pz - az) / R, k = min(1, far) * LAG, a = this.aim(S, t - k);
    if (!this.caught && t - k >= w && t - k < out && coneHits(this.spot(ax, az, _c), _dir.set(sin(a), 0, cos(a)), R, S.stream, this.P, this.jelly, S.half)) { this.caught = true; this.struck(S.dmg, _c, S.knock); }
    return t >= this.secs;
  }
  // the stream, from her mouth as it is this frame to where the fire lands
  stream(S) {
    const J = this.model.jet; if (this.move !== 'breath' || !this.jetting || this.e?.state !== 'windup') { J.hide(); return; }
    const { w, out } = this.when, t = this.t, m = this.model.mouth, ax = this.home.x + this.x + sin(this.yaw) * NOSE, az = this.home.z + this.z + cos(this.yaw) * NOSE, end = (a) => _w.set(ax + sin(a) * S.reach - m.x, 0, az + cos(a) * S.reach - m.z);
    end(this.aim(S, t)); const yaw = atan2(_w.x, _w.z), long = hypot(_w.x, _w.z); end(this.aim(S, t - LAG)); const last = atan2(_w.x, _w.z), land = this.model.ground(m.x + _w.x - this.home.x, m.z + _w.z - this.home.z) + this.home.y;
    J.draw(m, { yaw, long, bend: wrap(yaw - last), fall: clamp(m.y - land - 0.045, -0.05, 0.3), wide: S.reach * S.stream * 1.35, front: min(1.15, 0.1 + (t - w) / LAG), back: (t - out) / LAG, on: LOOK.num('wickmother-breath', 0.62) });
    const G = this.owner.fx.glow; for (const k of [0.25, 0.7]) G.hold(_a.set(m.x + sin(last) * long * k, m.y - (m.y - land) * k + 0.03, m.z + cos(last) * long * k), this.model.glow, 0.2 + 0.25 * k, 0.2);
  }
  wedge(half) { return (this.geos ||= {})[half] ||= new THREE.RingGeometry(0, 1, 20, 9, -half, 2 * half).rotateX(-PI / 2).rotateY(-PI / 2); }   // (ringed, so it lies on the bumps)

  // ---- Squares: gas comes up through her ground in a chequered board; she lights a colour of it with each beat of her tail
  squaresStart(S) {
    const Q = onBeat(this.owner).Q, w = onBeat(this.owner).first(S.warn * Q), twice = this.e.angry ? S.angryDouble : S.double, end = w + TUNE[TUNE.length - 1] * Q + S.settle;
    this.when = { w, Q }; this.caughtAt = -9; this.layBoard(S);
    // each colour's turn: when it goes up, and when its Warning comes, once the last one's have gone out
    this.marks = []; for (let i = 0, c = 0; i < TUNE.length; i++) {
      if (i && i !== twice) c = 1 - c;
      const at = w + TUNE[i] * Q; this.marks.push({ at, c, from: i ? at - S.lead * Q : 0, w: null, done: false });
    }
    // her tail beats time: up over her back between the beats, down flat on each; she sinks into each blow and her flames leap
    const K = { look: [[0, 1]], tl: [[0, 0]], tc: [[0, 0]], ts: [[0, 0]], hl: [[0, 0]], cl: [[0, 0]], hyaw: [[0, 0]], curl: [[0, 0]], roll: [[0, 0]], y: [[0, 0.034]], hy: [[0, 0.006]], hp: [[0, 0]], gill: [[0, 0.4]], squash: [[0, 0]], eye: [[0, 1.15]], arch: [[0, 0]], jaw: [[0, 0.02]], throat: [[0, 0]], lit: [[0, 1], [w * 0.8, 1.7]] };
    this.marks.forEach(({ at: h }, i) => {
      const s = i ? this.marks[i - 1].at + 0.2 : 0.1, p = mix(s, h, 0.5), c = h - 0.09, big = i ? 1 : 1.2, q = i % 2 ? -1 : 1;   // up; the top of it; which side she leans to
      // it runs through all of her: her head goes back first, then her chest comes up, her back arches, her hips, and last her tail; and down again the same way
      K.hp.push([s, 0], [p, 0.35], [c - 0.06, 0.62 * big, 'out'], [h - 0.03, -0.22, 'in'], [h + 0.16, 0]); K.hy.push([s, 0.006], [p, 0.02], [c - 0.06, 0.036, 'out'], [h - 0.03, 0, 'in'], [h + 0.16, 0.006]); K.hyaw.push([s, 0], [c - 0.04, 0.3 * q], [h, 0, 'in']);
      K.cl.push([s + 0.02, 0], [c - 0.04, 0.05 * big, 'out'], [h - 0.02, -0.01, 'in'], [h + 0.14, 0]); K.arch.push([s + 0.04, 0], [p, -0.004], [c, 0.02], [h, -0.006, 'in'], [h + 0.14, 0]);
      K.hl.push([s + 0.06, 0], [p, -0.008], [c + 0.02, 0.024 * big], [h, -0.01, 'in'], [h + 0.12, 0.004]); K.curl.push([s, 0], [c, 0.3 * q], [h + 0.02, -0.1 * q, 'in'], [h + 0.18, 0]); K.roll.push([s, 0], [c, 0.16 * q], [h, 0, 'in']);
      K.tl.push([s, 0], [p, 0.85 * big], [c, 1.15 * big, 'out'], [h, -0.06, 'in'], [h + 0.08, 0.22, 'out'], [h + 0.18, 0]); K.tc.push([s, 0], [p, 1.0], [c, 0.6], [h, 0, 'in'], [h + 0.08, 0.25], [h + 0.18, 0]); K.ts.push([p, 0.5 * q], [h, 0, 'in']);
      K.squash.push([p, -0.08], [c, -0.3], [h, 0.6, 'in'], [h + 0.18, 0]); K.gill.push([p, 0.7], [c, 1.4], [h, 0.1, 'in']); K.jaw.push([c, 0.1], [h, 0.6, 'out'], [h + 0.16, 0.05]); K.throat.push([p, 0.6], [h, 0]); K.lit.push([c, 1], [h, 1.8, 'in'], [h + 0.16, 1.1]);
    });
    K.lit.push([end, 1]); this.play('squares', end, K); sfx.wickInhale();
  }
  // The board, square to the way you stand from her, and you `skew` of a square off the middle of yours: the next one is a short step aside. Turned till that step is on level ground
  layBoard(S) {
    const a0 = atan2(this.px - this.x, this.pz - this.z), s = S.cell, ok = (x, z) => { for (let i = 0; i < 9; i++) if (abs(this.model.ground(x + (i % 3 - 1) * s * 0.3, z + (floor(i / 3) - 1) * s * 0.3)) > 0.06) return false; return true; };
    let yaw = a0, side = 1, y = 0;
    for (let i = 0; i < 8; i++) { yaw = a0 + (i >> 1) * PI / 4; side = i & 1 ? -1 : 1; if (ok(this.px + cos(yaw) * side * s * (1 - S.skew), this.pz - sin(yaw) * side * s * (1 - S.skew))) break; }
    // its middle square is one of your colour near her spot, so all of her ground is on it however far out you are
    const c = cos(yaw), n = sin(yaw), ox = this.px - c * side * s * S.skew, oz = this.pz + n * side * s * S.skew; let u = Math.round((-ox * c + oz * n) / s), v = Math.round((-ox * n - oz * c) / s); if ((u + v) % 2) v -= Math.sign(v) || 1;
    const B = this.board = { x: ox + (u * c + v * n) * s, z: oz + (-u * n + v * c) * s, yaw, c, n }; y = this.model.ground(B.x, B.z); B.y = y;
    this.laidOut = 0;
    for (let i = 0; i < SIDE * SIDE; i++) {
      const p = (i % SIDE - HALF) * s, q = (floor(i / SIDE) - HALF) * s, x = B.x + p * c + q * n, z = B.z - p * n + q * c; if (abs(this.model.ground(x, z) - y) > S.cut || hypot(x, z) > S.reach) continue;
      const o = this.cells[this.laidOut++]; o.x = x; o.z = z; o.c = (i % SIDE + floor(i / SIDE)) & 1; o.seed = hash(i * 1.3);
    }
  }
  // only the squares about you are lit: the rest of the board is there, dark, and lights up as you come to it
  close(o) { return hypot(o.x - this.px, o.z - this.pz) < LIT; }
  // is any of the jelly over a square of colour `c`? (B.c, B.n: the board's way round)
  over(S, c) {
    const B = this.board, s = S.cell, r = this.jelly.radius, dx = this.px - B.x, dz = this.pz - B.z, p = (dx * B.c - dz * B.n) / s + 0.5, q = (dx * B.n + dz * B.c) / s + 0.5, i = floor(p), j = floor(q);
    const y = this.model.ground(this.px, this.pz); if (abs(y - B.y) > S.cut || this.P.y >= this.home.y + y + S.height) return false;
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (((i + a + j + b + SIDE * 2) & 1) === c) { const u = max(0, abs(p - i - a - 0.5) - 0.5 + GAP) * s, v = max(0, abs(q - j - b - 0.5) - 0.5 + GAP) * s; if (hypot(u, v) < r) return true; }
    return false;
  }
  squares(S) {
    const t = this.t + 1e-7, B = this.board, half = S.cell / 2; this.halt(this.dt); this.turnTo(atan2(this.px - this.x, this.pz - this.z), 3, this.dt, 1.2);
    if (this.now(0.12)) sfx.wickSlick();
    for (const m of this.marks) {
      if (m.done || t < m.from) continue;
      if (t < m.at) {
        if (!m.w) { m.w = this.warn('symbol-square', B.x, B.z, this.boards[m.c], this.chequer ||= new TeleMaterial(this.color, 'square'), _a.set(half, half, half), _c.set(S.reach, S.height, S.reach), B.yaw); { const U = m.w[0].material.uniforms; U.uCut.value = S.cut; U.uWash.value = 0; } sfx.wickLick(); }
        m.w[0].material.lightRound(this.P, LIT * 0.55, LIT + 0.12); this.fill(m.w, (t - m.from) / (m.at - m.from)); if (this.now(m.at - 0.08)) sfx.wickWhip(); continue;
      }
      if (this.now(m.at)) this.goUp(S, m);
      if (t < m.at + S.burn) { if (m.at > this.caughtAt + S.again * this.when.Q && this.over(S, m.c)) { this.caughtAt = m.at; this.struck(S.dmg, this.aside(S, m.c), S.knock); } }
      // the squares glow hot under their flames, and go dark with them
      if (t > m.at + FALL) { m.done = true; this.drop(m.w); m.w = null; } else if (m.w) m.w[0].material.uniforms.uWash.value = 0.4 * smooth(FALL, S.burn * 0.5, t - m.at);
    }
    return t >= this.secs;
  }
  // where a hit throws you from: the middle of the burning square you're nearest, so it's off its nearest side
  aside(S, c) { let best = 9, o = this.cells[0]; for (let i = 0; i < this.laidOut; i++) { const q = this.cells[i]; if (q.c !== c) continue; const d = hypot(q.x - this.px, q.z - this.pz); if (d < best) { best = d; o = q; } } return this.spot(o.x, o.z, _dir); }
  // her tail comes down, and every square of that colour goes up at once
  goUp(S, m) {
    const O = this.owner, T = this.model.tailTip;
    sfx.wickBurst(); juice.feel('impact'); this.bounce(4); O.fx.impact(_c.copy(T).setY(this.home.y + this.model.ground(T.x - this.home.x, T.z - this.home.z) + 0.02), this.color, 0.04, 12); this.quake(this.px, this.pz, 1.2);
    // the light runs out from under her tail to every square of them
    for (let i = 0; i < 18; i++) { const a = (i + hash(m.at + i)) / 18 * TAU, v = 2.2 + 1.4 * hash(i * 3 + m.at); O.fx.glow.emit(_c, _hot.copy(this.color), 0.05, 0.012, 0.22, 0.9, _w.set(sin(a) * v, 0.1, cos(a) * v), 0.4); }
    for (let i = 0; i < this.laidOut; i++) {
      const o = this.cells[i]; if (o.c !== m.c || !this.close(o)) continue;
      this.scorch(o.x, o.z, S.cell * 0.5);
      for (let k = 0; k < 2; k++) { const h = hash(o.seed * 9 + k + m.at); this.spot(o.x + (h - 0.5) * S.cell * 0.8, o.z + (hash(h * 7) - 0.5) * S.cell * 0.8, _c, S.height * (0.3 + 0.6 * h)); O.fx.glow.emit(_c, _hot.copy(this.color), 0.02, 0.004, 0.45, 0.9, _w.set((h - 0.5) * 0.25, 0.35, (hash(h * 3) - 0.5) * 0.25), 0.4); }   // sparks off the tips
    }
  }
  // the board's fire this frame: low licks in the squares about to go, and those that went, standing `height` tall for as long as they hurt, then sinking at once
  blaze(S) {
    if (this.move !== 'squares') return; const low = this.owner.fx.low(), cam = this.owner.camera.position, M = this.model, full = S.height / 3.35;
    // how much a flame at (x, z) is in the way of `o`, as you see it: 0 not at all
    const cx = cam.x - this.home.x, cz = cam.z - this.home.z, hides = (x, z, ox, oz) => { const dx = ox - cx, dz = oz - cz, l = dx * dx + dz * dz, u = ((x - cx) * dx + (z - cz) * dz) / l; return u > 1.02 ? 0 : smooth(0.17, 0.07, abs((x - cx) * dz - (z - cz) * dx) / Math.sqrt(l)); };
    for (const m of this.marks) {
      const d = this.t - m.at; if (this.t < m.from || d > FALL) continue;
      const up = d < 0 ? 0.1 * smooth(m.from, m.at, this.t) : (0.8 + 0.2 * smooth(0, 0.05, d)) * smooth(FALL, S.burn, d); if (up < 0.03) continue;
      for (let i = 0; i < this.laidOut; i++) {
        const o = this.cells[i]; if (o.c !== m.c || !this.close(o)) continue;
        // one flame as tall as it burns, and lower ones filling the square's floor; thin where it stands between you and the camera, or before her
        const n = d < 0 || low ? 1 : 4, thin = d < 0 ? 0.7 : LOOK.num('wickmother-squares-flame', 0.8) * (1 - 0.8 * max(hides(o.x, o.z, this.px, this.pz), hides(o.x, o.z, this.x, this.z)));
        for (let k = 0; k < n; k++) { const b = o.seed * 7 + k * 2.1, r = k ? S.cell * 0.28 : 0, s = full * up * (k ? 0.34 : 0.9 + 0.1 * o.seed); this.spot(o.x + sin(b) * r, o.z + cos(b) * r, _a); const f = FLARE(_a, s, 0, 0, thin * (k ? 1.4 : 1), (o.seed + k * 0.31) % 1, s); f.low = -9; M.fires.push(f); }   // (low: no light on the water from so many)
      }
    }
  }

  // ---- Vigil: she runs a ring right round you, closes it, kindles, and everything inside it goes up. Then she is spent
  vigilStart(S) {
    const g = S.gather, w = g + (this.e.angry ? S.angryLap : S.lap), h = w + KINDLE, end = h + S.burn;
    // round you, or as near as there is room for all of the ring on her ground
    const run = S.radius + 0.05; let cx = this.px, cz = this.pz;
    for (let n = 0; n < 40; n++) {
      let over = 0.004, ox = 0, oz = 0;
      for (let i = 0; i < 24; i++) { const s = sin(i / 24 * TAU), c = cos(i / 24 * TAU), x = cx + s * run, z = cz + c * run, past = hypot(x, z) - min(RUN, this.reach(x, z)); if (past > over) { over = past; ox = s; oz = c; } }
      if (over <= 0.004) break; cx -= ox * over * 0.6; cz -= oz * over * 0.6;
    }
    { const d = hypot(cx - this.px, cz - this.pz), most = S.radius * 0.75; if (d > most) { cx = this.px + (cx - this.px) * most / d; cz = this.pz + (cz - this.pz) * most / d; } }   // (never so far that you stand outside it)
    this.when = { g, w, h }; this.ring = { x: cx, z: cz }; this.disc = null; this.swept = 0; this.laid = 0;
    const a = atan2(this.x - cx, this.z - cz), tan = wrap(a + PI / 2 - this.yaw); this.way = abs(tan) < PI / 2 ? 1 : -1; this.angle = a;   // whichever way round she already faces
    this.play('vigil', end, this.kindling({ look: [[0, 0.5], [g, 0]], y: [[0, 0.034], [g * 0.8, 0.023], [g + 0.12, 0.036, 'out'], [w, 0.034]], squash: [[0, 0], [g * 0.8, 0.55], [g + 0.1, -0.25, 'out'], [g + 0.35, 0]], roll: [[g, 0], [g + 0.3, 0.16 * this.way], [w - 0.1, 0.16 * this.way], [w + 0.1, 0]],
      gill: [[0, 0.4], [g * 0.8, 1.3], [g + 0.2, 0.05]], lit: [[0, 1], [g, 1.5], [w, 1.3], [h - 0.1, 1.8], [h, 2.2], [end, 1.6]], hyaw: [[0, 0], [g + 0.2, 0.3 * this.way], [w, 0.2 * this.way]], eye: [[0, 1.2]], jaw: [[0, 0.02], [g, 0.2], [w, 0.1]] }, h));
    sfx.wickInhale();
  }
  vigil(S) {
    const { g, w, h } = this.when, t = this.t + 1e-7, dt = this.dt, C = this.ring, R = S.radius, O = this.owner, run = R + 0.05;
    if (t < h) {
      this.disc ||= this.warn('dome', C.x, C.z, this.plate, this.tele('circle'), _a.set(R, R, R), _c.set(R, R, R));
      this.fill(this.disc, t / h);
    }
    const a = atan2(this.x - C.x, this.z - C.z), far = hypot(this.x - C.x, this.z - C.z);
    this.swept += wrap(a - this.angle) * this.way; this.angle = a;
    if (this.now(g)) sfx.wickSlick();
    if (t < g) { this.halt(dt); this.turnTo(a + this.way * PI / 2, 6, dt, 4); }
    else if (t < w) {
      const lead = 0.55 * this.way, tx = C.x + sin(a + lead) * run, tz = C.z + cos(a + lead) * run, left = max(0.15, w - t);   // toward the ring a little ahead of her, as fast as closing it in time takes
      const v = clamp((TAU + 0.45 - this.swept) * max(far, run * 0.7) / left, 0.35, S.speed * (this.e.angry ? S.angrySpeed : 1));
      this.go(atan2(tx - this.x, tz - this.z), v, 6.5, dt, RUN + 0.1); this.lay(t);
    } else this.halt(dt, 14);
    this.kindle(h);
    if (this.now(h)) {
      this.drop(this.disc); this.disc = null; const c = this.spot(C.x, C.z);
      sfx.wickVigil(); juice.feel('impact-big'); this.bounce(6); this.quake(C.x, C.z, 2.6); this.quake(this.x, this.z, 1.5);
      if (blastHits(c, R, this.P, this.jelly)) this.struck(S.dmg, c, S.knock);
      // the edge first, then the fire closes over the middle, tallest there, all of it whirling round the way she ran
      const whirl = (b, k, size, secs, after) => this.flame(C.x + sin(b) * R * k, C.z + cos(b) * R * k, size, secs, after, (cos(b) * this.way * 1.7 - sin(b) * 0.8) * k, (-sin(b) * this.way * 1.7 - cos(b) * 0.8) * k);
      for (let i = 0; i < 20; i++) whirl((i + 0.6 * hash(i * 7)) / 20 * TAU, 0.86 + 0.1 * hash(i * 11), 0.028 + 0.026 * hash(i), S.burn + 0.3 + 0.3 * hash(i * 3), 0);
      for (let i = 0; i < 26; i++) { const k = Math.sqrt((i + 0.5) / 26) * 0.8; whirl(i * 2.4, k, (0.085 - 0.045 * k) * (0.65 + 0.6 * hash(i * 13)), S.burn + 0.1 + 0.3 * hash(i * 5), (1 - k) * 0.1); }
      for (let i = 0; i < 26; i++) { const b = i * 2.4, k = R * Math.sqrt(i / 26); O.fx.glow.emit(this.spot(C.x + sin(b) * k, C.z + cos(b) * k, _c, 0.03), _hot.copy(this.color), 0.09, 0.03, 0.55, 0.9, _w.set(sin(b) * 0.15, 0.55 + 0.5 * hash(i), cos(b) * 0.15), -0.1); }
      O.fx.impact(this.spot(C.x, C.z, _c, 0.03), this.color, 0.09, 26); O.fx.burst(_c, LOOK.list('wickmother-sparks', ['#ff5a1a', '#ffd98a']), 24, 0.005, 0.9, _c.y - 0.03);
      for (let i = 0; i < 6; i++) this.scorch(C.x + sin(i) * R * 0.5, C.z + cos(i) * R * 0.5, R * 0.45);
    }
    return t >= this.secs;
  }

  // ---- beaten: she isn't broken, she's well
  beaten() { this.clearPrints(); this.healed = true; this.gas = this.cone = this.disc = null; this.marks = []; this.play('heal', HEAL.secs, HEAL.keys); }
  // for the rest of the run (elites.js decor): she lives on her high ground (wickmother-life.js)
  after(dt, P, quiet) {
    this.dt = dt; this.t += dt; this.clock += dt; this.quiet = quiet; this.P = P; this.jelly ||= { height: 0.1 };
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z; this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2;
    const you = atan2(this.px - this.x, this.pz - this.z), E = this.model.eggs;
    if (this.owner?.asleep) this.doze(dt);
    else if (this.move === 'heal') {
      const t = this.t; this.halt(dt);
      this.line = t < HEAL.rise[0] ? -1 : mix(-0.02, 1.15, clamp((t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]), 0, 1));
      for (let i = 0; i < EGGS; i++) { const j = EGGS - 1 - i, on = HEAL.light + j * 0.14, off = HEAL.out + i * 0.07; E[i].out = max(E[i].out, smooth(0, 1, t / 3)); E[i].back = 0; E[i].lit = t < HEAL.light - 0.1 ? smooth(off + 0.1, off, t) : smooth(on, on + 0.25, t) * (1 + 1.2 * bump(t, on + 0.22, 0.12)); if (this.now(on)) sfx.wickHatch(); }
      if (this.now(0.05)) sfx.wickGutter();
      if (this.now(HEAL.rise[0] + 0.1)) sfx.wickHeal();
      if (this.now(HEAL.rise[1])) { this.sick = 0; this.line = -1; this.quake(this.x, this.z, 1.6); }
      if (this.now(HEAL.call)) this.say('well');
      if (t > HEAL.up) this.turnTo(you, 2, dt);
      if (t >= HEAL.secs) { for (const e of E) e.lit = 1; this.life.start(); }
    } else this.life.update(dt, you);
    this.walk(dt, this.move !== 'heal' || this.t < 0.6 || this.t > HEAL.up); this.draw(dt, you);
  }

  // ---- what she's doing now, onto the model
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0 : 1, F = this.feet;
    for (let i = 0; i < CH.length; i++) { const q = CH[i], v = K[q] ? read(K[q], t) : STAND[q]; B[q] = this.from[q] + (v - this.from[q]) * k; O[q] = B[q]; }
    if (this.kindleAt && t > this.kindleAt - 0.14) { O.hyaw *= this.round; O.curl *= this.round; }
    if (K.rage) this.rage = min(this.rage, read(K.rage, t));
    // her shoulders and hips dip and rise with her steps, and she leans into a turn
    O.cl += 0.16 * (F[0].up + F[1].up) - 0.0015 * min(1, this.speed * 4); O.hl += 0.16 * (F[2].up + F[3].up); O.roll += (1.6 * (F[1].up - F[0].up) - clamp(this.turning, -4, 4) * 0.025) * calm;
    if (this.move === 'stand') { O.gill += 0.1 * sin(c * 0.9); O.hp += 0.03 * sin(c * 0.7) * calm; O.ts += 0.12 * sin(c * 0.6); }
    this.jigV += (-150 * this.jig - 10 * this.jigV) * min(dt, 0.04); this.jig += this.jigV * min(dt, 0.04); O.squash += clamp(this.jig * 0.06, -0.35, 0.35) * calm; O.cl += clamp(this.jig * 0.004, -0.012, 0.012) * calm;
    const alive = e?.dead ? 0 : 1, pop = alive * (e?.hitPop || 0); O.roll += alive * (e?.flinch || 0) * 0.4; O.hp += alive * (e?.tilt || 0) * 0.3; O.squash += pop * 0.35; O.eye *= 1 - pop * 0.6; O.gill += pop * 0.5; O.hyaw += pop * 0.25 * (hash(floor(c * 3)) > 0.5 ? 1 : -1) * calm;
    if (pop > 0.5 && this.hurtAt < c - 0.55 && this.near) { this.hurtAt = c; sfx.wickHurt(); }   // (0.55 s apart: every hit at the Fire rate you start with, and never a drone at a fast one)
    this.voice += dt; if (this.voice < 1) { O.jaw = max(O.jaw, smooth(0.02, 0.12, this.voice) * smooth(1, 0.5, this.voice) * 0.6); O.throat += 0.6 * abs(sin(this.voice * 9)) * (1 - this.voice); }
    const blink = (c * 0.31) % 1; if (blink > 0.965 && O.eye > 0.5) O.eye *= 0.15;
    // her head keeps you in sight, as far round as a short neck goes
    const want = clamp(wrap(toward - this.yaw), -0.95, 0.95) * O.look; this.gaze += (want - this.gaze) * (1 - exp(-6 * dt)); O.hyaw = clamp(O.hyaw + this.gaze, -1.4, 1.4);
    O.x = this.x; O.z = this.z; O.yaw = this.yaw;
    for (const q in REST) M.pose[q] = O[q];
    // an egg that hatched grows again
    for (const g of M.eggs) if (g.back > 0) { g.back -= dt; g.out = max(g.out, smooth(2.2, 0, g.back)); }
    M.sick = this.sick; M.line = this.line; M.hope = this.healed && this.move !== 'heal' ? 1 : this.healed ? smooth(HEAL.light - 0.2, HEAL.light, t) : 0; M.rage = this.healed ? min(this.rage, 1) * (this.move === 'heal' ? 1 : 0) : this.rage;
    M.uniforms.uFlash.value = pop * LOOK.num('wickmother-flash', 0.14);
    const G = this.owner?.fx.glow;
    if (e?.def) this.blaze(e.def.skills.squares);
    for (const f of this.fires) {
      if (f.t >= f.secs) continue; f.t += dt; if (f.t < 0) continue;
      const u = f.t / f.secs, on = smooth(0, 0.07, f.t) * smooth(1, 0.55, u), s = f.size * (0.35 + 0.65 * smooth(0, 0.1, f.t)) * (1 - 0.45 * u * u);
      M.fires.push(FLARE(f, s, f.lx, f.lz, on * 0.65, f.seed, s));
      if (G && f.seed < 0.3) G.hold(_a.set(f.x, f.y + s * 1.5, f.z), M.glow, s * 5, 0.22 * on);
    }
    const unseen = this.owner?.unseen(e); if (!unseen) this.owed += dt; if (unseen || this.far > 2.6 && e?.state !== 'windup' && ++this.skip % 4) { M.fires.length = 0; M.jet.hide(); return; }
    if (G && M.eggs[4].at.y) G.hold(_a.copy(M.eggs[4].at).setY(M.eggs[4].at.y + 0.02), M.glow, 0.17, 0.16 * M.uniforms.uLit.value);
    M.update(this.owed); this.owed = 0; if (e?.def) this.stream(e.def.skills.breath);
  }
}
const LIT = 0.52;                                                      // squares: how far from you they are lit, and burn to be seen (m)
const GAP = 0.03, FALL = 0.28;                                             // squares: the gap round each (a share of it), so two colours never touch; and how long its flames are to be seen (s)
// one colour of the board: its squares in one mesh, each 2 wide (scale it by half a square), cut small so they lie on the bumps
const board = (c) => {
  const at = [], uv = [], ix = [], n = 3, k = 1 - 2 * GAP;
  for (let i = 0; i < SIDE * SIDE; i++) if (((i % SIDE + floor(i / SIDE)) & 1) === c) {
    const from = at.length / 3; for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) { at.push((i % SIDE - HALF) * 2 + (u / n * 2 - 1) * k, 0, (floor(i / SIDE) - HALF) * 2 + (v / n * 2 - 1) * k); uv.push(u / n, v / n); if (u < n && v < n) { const q = from + v * (n + 1) + u; ix.push(q, q + n + 1, q + 1, q + 1, q + n + 1, q + n + 2); } }
  }
  // (it has normals only so that it shares the other Warnings' shader)
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(at, 3)).setAttribute('normal', new THREE.BufferAttribute(new Float32Array(at.length).fill(1), 3)).setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)).setIndex(ix);
};
const LAG = 0.12, HOLD = 0.1, NOSE = 0.08;                     // breath: how long the fire takes to reach its end, and how long it is held on either side (s); how far ahead of her shoulders the cone begins (m)
const KINDLE = 0.52, DEEP = -9, ACROSS = 5, _hot = new THREE.Color();                // KINDLE: from her head going round to the flame reaching the tip of her tail (s); DEEP: the ribbon hangs from here, its points at their true height (a Warning near the ground is laid over it by the shader, flat across); ACROSS: points across it
// flames handed to the model this frame, from a pool: nothing is allocated
const POOL = Array.from({ length: 192 }, () => ({ x: 0, y: 0, z: 0, size: 0, on: 1, seed: 0.5, lx: 0, lz: 0, low: 0 })); let next = 0;
const FLARE = (p, size, lx = 0, lz = 0, on = 1.1, seed = 0.4, up = 0) => { const f = POOL[next++ % POOL.length]; f.x = p.x; f.y = p.y + up * 0.7; f.z = p.z; f.size = size; f.on = on; f.seed = seed; f.lx = lx * 0.5; f.lz = lz * 0.5; f.low = up ? p.y : p.y - 1; return f; };
