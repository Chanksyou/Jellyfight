// The Shellwarden's fight: the Paleshore's octopus (her body: src/shellwarden-model.js; her arms: src/shellwarden-arms.js; her shells and the
// crabs that want them: src/shellwarden-shells.js; her numbers: content/elites.kdl; once she is well: src/shellwarden-life.js).
//
// She carries home every big shell on the shore. The small crabs here can only grow when a bigger shell is left for them, and she used to leave them;
// the Stillclaw wants them all kept. So she sits by her heap, and the jelly has come too near it. Her arms each have an idea of their own.
// What she does depends on where you are (`pick`), and every third time it is a great one that leaves her open, the Thicket and the long Reach by turns:
//   reach   all eight arms go up, then come down one after another, all the way round her: a ripple. Each has a lane of its own, and several
//           fill at once. Where an arm has just come down is safe: step in behind it. It goes round one way and then back the other, aimed afresh at you each
//           time; the long one goes round once more, and leaves all eight arms flat on the salt, stuck by their own suckers, her head down among them: hit her then.
//           Each slap sends a ripple on past the end of its arm (shellwarden-ripples.js), out over her ground: close by you step aside, farther off you jump
//   shell   an arm takes a shell off the heap and throws it where you are. It stays there; then a lane fills from it to her, another arm
//           shoots out, takes hold and drags it home through whatever stands between
//   rope    a skipping rope. She closes in, winds up, turned away from you, and lays one long arm flat on the salt; then she turns on the spot and it sweeps
//           round and round like a clock's hand, faster each round, stops, and swings back. Hop it each time it comes. Swim out past the arm and she throws a shell after you
//   thicket all eight arms dive into the salt and come up in a ring round you, wherever you are on her ground. One after another they come down across it, on the beat, and are up again
//           round where you went; then all of them at once, and they end in a knot where you were: hit her then
// Under angry= of her Health she blanches and all her horns stand up: the ripples run both ways round at once and cross, three shells go out
// and all come back, a second arm comes down to sweep across from the first, and in the Thicket two arms fall on every beat.
// Beaten, she is well again, and lives by her heap for the rest of the run (shellwarden-life.js).
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over STAND, blended in from whatever she was doing. None of it is worn
// as it is: every channel is a soft thing of its own (`FLOW`) that is late, goes past and settles, so no two parts of her stop at once. A move throws her
// weight about with `heave` (which way, how hard), and says where she looks with `eyeOn`; her eyes go there first, then her head, then the rest of her. Her arms walk by
// themselves (arms.js); what an attack wants of them it orders each frame. A shell in play runs on a clock of its own (`Fling`), so she can stow one while she turns to the next thing.
import * as THREE from 'three';
import { ShellwardenModel, Sway, REST } from './shellwarden-model.js';
import { ARMS, Arms, azimuth } from './shellwarden-arms.js';
import { Shells, Shellkin } from './shellwarden-shells.js';
import { SlapRipples } from './shellwarden-ripples.js';
import { TeleMaterial, CRESCENT_OUT, hostile, arcHits, blastHits, laneHits } from './vfx.js';
import { LOOK } from './look.js';
import { IS_TOUCH } from './touch.js';
import { juice } from './juice.js';
import { onBeat, ranBy } from './on-beat.js';
import { sfx } from './sfx.js';
import { ShellLife } from './shellwarden-life.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, PI, max, min, exp, floor, round, sqrt } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a)), hash = (n) => { const s = sin(n * 127.1 + 311.7) * 43758.5453; return s - floor(s); };
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
// what a move can say, besides her pose: how much her eyes follow you; and all her arms at once: gathered under her, spread in the air (their tips hanging), stuck flat to the ground
export const STAND = { ...REST, look: 1, tuck: 0, spread: 0, droop: 0, stuck: 0 }, CH = Object.keys(STAND).filter((k) => k !== 'x' && k !== 'z' && k !== 'yaw');
// how each channel follows what its move asks: times a second it would swing, and how soon that dies away (0 never, nearly 1 no swing at all). Her neck and mantle are the slowest and swing longest
const FLOW = { y: [5.5, 0.62], pitch: [3.6, 0.5], roll: [3.2, 0.46], squash: [4.2, 0.42], puff: [3.2, 0.5], bagx: [3, 0.6], bagz: [3, 0.6], wart: [3.5, 0.75], web: [5, 0.7], eye: [7, 0.7], slit: [4, 0.75], leanx: [2.5, 0.36], leanz: [2.7, 0.38], twist: [2.3, 0.55] }, SOFT = Object.keys(FLOW);
const SHIFT = { all: 0.13, reach: 0.04, none: 0 }, FIXED = new Set(['rope', 'thicket', 'asleep', 'heal', 'stuck']);   // how far a heave carries her over her own arms (m for each radian): hardly, while her lanes are measured from her; not at all as she sweeps or lying down
const ROAM = 0.6, STROLL = 0.13, TURN = 1.7, WAYS = 72, BODY = 0.13, STEP = 0.05;   // how far from her spot she goes, how fast she crawls (m/s) and turns (rad/s); her ground is measured this many ways round, wide enough for the ring her arms begin at, and level to within STEP (m)
const INNER = 0.07, LIFT = 0.22, SLAM = 0.2, SEG = TAU / ARMS, FLAT = 0.985, LEAD = 0.3;                    // a lane of her Reach begins this far from her middle; an arm takes this long to come up again, and to come down (s). FLAT: an arm down on the ground, but still going where it is told (arms.js: a whole slam lies where it fell). LEAD: half the angle shown before a sweeping arm
const RISE = 0.3, REEL = 0.2, FALL = 0.36, SOONER = 0.55, RINGS = [0.4, 0.33, 0.26], ASIDE = [0, 0.2, -0.2, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 2, -2, 2.7, -2.7];   // her Thicket: how long an arm takes to come up out of the salt, to be drawn back in, and to cock and come down; how long before its Warning it sees whether you are still by it (s); how far from you it comes up, and how far aside of its place in the ring, if the ground is bad there
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3(), _dir = new THREE.Vector3(), _hot = new THREE.Color(), _q = new THREE.Quaternion(), _axis = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const _o = { lean: 0, curl: 0, out: 0, secs: 1e-3 }, _g = { r: 0.03, high: 0.1, secs: 1e-3 }, NOW = { secs: 1e-3 }, SOON = { secs: 0.12 }, WIDE = { secs: 0.3 };   // orders to her arms, read at once and never kept (secs: how fast an arm may take up what it is told. A move that eases by itself wants it exactly)

const EASE = { in: (u) => u * u * u, out: (u) => 1 - (1 - u) ** 3, lin: (u) => u, back: (u) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2 };
// between two keys with no ease of their own it goes through them without stopping, unless it turns back there
const slope = (K, i) => { if (i < 1 || i > K.length - 2 || K[i][2] || K[i + 1][2]) return 0; const p = (K[i][1] - K[i - 1][1]) / (K[i][0] - K[i - 1][0]), q = (K[i + 1][1] - K[i][1]) / (K[i + 1][0] - K[i][0]); return p * q > 0 ? 2 * p * q / (p + q) : 0; };
export function read(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const [a, x] = keys[i - 1], [b, y, ease] = keys[i], u = (t - a) / (b - a);
    if (ease) return x + (y - x) * EASE[ease](u);
    const v = 1 - u; return x + (y - x) * u * u * (3 - 2 * u) + (b - a) * u * v * (slope(keys, i - 1) * v - slope(keys, i) * u);
  }
  return keys[keys.length - 1][1];
}
// a blow of hers, `t` s after it lands: she draws back from it, throws herself after it, and swings home
const blow = (t) => (t < -0.36 ? 0 : t < -0.13 ? -0.55 * smooth(-0.36, -0.15, t) : t < 0 ? -0.55 + 1.55 * ((t + 0.13) / 0.13) ** 2 : exp(-7 * t));

// ------------------------------------------------------------------ what she does between attacks
// asleep beside her heap, arms curled in under her, eyes shut, skin the colour of the salt; now and then an eye opens a little
export const ASLEEP = { secs: 12, keys: {
  look: [[0, 0]], y: [[0, 0.05]], squash: [[0, 0.32], [3, 0.24], [6, 0.32], [9, 0.24], [12, 0.32]], puff: [[0, -0.2], [3, 0.35], [6, -0.2], [9, 0.35], [12, -0.2]], tuck: [[0, 0.8]], bagz: [[0, -0.12]], pitch: [[0, -0.08]], leanx: [[0, 0.16], [6, 0.24], [12, 0.16]], leanz: [[0, 0.1]],
  eye: [[0, 0], [7, 0], [7.4, 0.35], [8.6, 0.3], [9, 0]], slit: [[0, 0.3]], wart: [[0, 0.12]], hide: [[0, 0.72]] } };
// waking: one long look first, then the colour runs back into her, then she is up on her arms with her horns out
const WAKE = { secs: 2.3, up: 0.95, keys: {
  look: [[0, 0], [0.35, 0], [0.7, 1]], eye: [[0, 0], [0.18, 1.15, 'out'], [0.9, 0.9], [1.25, 1.4, 'out'], [2.3, 1]], slit: [[0, 0.2], [0.5, 0.25], [1.2, 1.3], [2.3, 1]], hide: [[0, 0.72], [0.5, 0.72], [1.15, 0]],
  y: [[0, 0.05], [0.75, 0.044], [1.25, 0.125, 'back'], [1.8, 0.105], [2.3, 0.085]], squash: [[0, 0.3], [0.75, 0.45], [1.2, -0.4, 'out'], [1.7, -0.12], [2.3, 0]], puff: [[0, 0], [0.7, -0.5], [1.2, 1.2, 'out'], [1.9, 0.5], [2.3, 0]], tuck: [[0, 0.8], [0.7, 0.9], [1.15, 0, 'out']],
  bagz: [[0, -0.12], [0.8, -0.2], [1.25, 0.3, 'back'], [2.3, 0]], pitch: [[0, -0.08], [0.8, -0.1], [1.25, 0.2, 'back'], [2.3, 0]], wart: [[0, 0.12], [0.75, 0.15], [1.2, 1.2, 'out'], [2.3, 0.6]], blanch: [[0.8, 0], [1.05, 0.5, 'out'], [1.5, 0]], shake: [[0.8, 0], [1.1, 0.5], [1.6, 0]],
  leanx: [[0, 0.18], [0.5, 0.1], [0.9, 0]], leanz: [[0, 0.1], [0.55, 0.05], [0.85, 0.3], [1.2, -0.34, 'out'], [1.7, 0.12], [2.3, 0]], twist: [[0.2, 0], [0.5, 0.3], [0.8, -0.18], [1.1, 0]] } };
// the frenzy: she goes white, every wart on her stands up into a horn, all her arms go up and come down at once
const RAGE = { secs: 2.3, cry: 0.75, slam: 1.35, keys: {
  look: [[0, 1], [0.4, 0.5], [1.7, 1]], blanch: [[0, 0], [0.3, 1, 'out'], [0.7, 0.9], [1.1, 0]], wart: [[0, 0.6], [0.35, 0], [0.8, 1.3, 'out'], [2.3, 1]], shake: [[0, 0], [0.3, 0.6], [0.8, 1.2], [1.3, 0.4], [1.6, 0]],
  y: [[0, 0.085], [0.45, 0.05], [0.8, 0.14, 'back'], [1.22, 0.145], [1.35, 0.05, 'in'], [1.7, 0.09, 'out'], [2.3, 0.085]], squash: [[0, 0], [0.45, 0.5], [0.8, -0.5, 'out'], [1.22, -0.45], [1.36, 0.6, 'in'], [1.7, -0.1], [2.3, 0]], puff: [[0, 0], [0.4, -0.9], [0.8, 1.5, 'out'], [1.25, 1.3], [1.4, -0.4], [2.3, 0.2]],
  pitch: [[0, 0], [0.45, -0.12], [0.8, 0.28, 'back'], [1.22, 0.3], [1.36, -0.15, 'in'], [1.8, 0]], bagz: [[0, 0], [0.8, -0.3, 'out'], [1.36, 0.35, 'in'], [2, 0]], eye: [[0, 1], [0.35, 0.15], [0.75, 1.4, 'out'], [1.24, 1.3], [1.36, 0.4, 'in'], [1.75, 1.2]], slit: [[0, 1], [0.75, 0.3], [2.3, 0.6]], leanz: [[0, 0], [0.45, 0.34], [0.8, -0.36, 'out'], [1.2, -0.42], [1.36, 0.45, 'in'], [1.9, 0]], web: [[0, 0], [0.8, 0.5], [1.22, 0.55], [1.4, 0]] } };
// stuck: eight arms pressed flat, her head down among them; she heaves at them, `tugs` times, and comes loose at the end
const tugs = (s) => [0.42, s * 0.5 + 0.05, s - 0.42];
const stuckKeys = (s, knot) => {
  const K = { look: [[0, 0.6]], stuck: [[0, 0], [0.12, 1, 'out'], [s - 0.24, 1], [s - 0.16, 0]], y: [[0, 0.07], [0.16, 0.036, 'in']], squash: [[0, 0], [0.16, 0.55, 'in']], pitch: [[0, 0], [0.18, -0.24]], puff: [[0, 0.4], [0.2, -0.5]], bagz: [[0, 0], [0.16, 0.25, 'in'], [0.4, 0.05]], bagx: [[0, 0]], roll: [[0, 0]],
    eye: [[0, 1], [0.12, 0.2], [0.26, 0.9]], slit: [[0, 1], [0.4, 1.4]], wart: [[0, 0.8], [0.3, 0.25]], leanz: [[0, 0.1], [0.2, 0.34]], shake: [[0, 0]], blanch: [[0, 0], [0.2, 0.25], [0.8, 0]] };
  tugs(s).forEach((t, i) => { const w = i & 1 ? 1 : -1; K.y.push([t - 0.12, 0.034], [t + 0.05, 0.062, 'out'], [t + 0.2, 0.036, 'in']); K.squash.push([t - 0.12, 0.6], [t + 0.05, -0.05, 'out'], [t + 0.2, 0.6, 'in']); K.pitch.push([t - 0.12, -0.26], [t + 0.05, -0.06, 'out'], [t + 0.2, -0.26]); K.roll.push([t - 0.12, 0], [t + 0.05, 0.14 * w, 'out'], [t + 0.2, 0]); K.bagx.push([t - 0.1, 0], [t + 0.08, 0.35 * w], [t + 0.24, 0]); K.puff.push([t - 0.1, -0.5], [t + 0.05, 0.7], [t + 0.2, -0.5]); K.shake.push([t - 0.12, 0], [t, 0.5], [t + 0.16, 0]);
    K.eye.push([t - 0.13, 1.1], [t - 0.02, 0.18], [t + 0.08, 0.25], [t + 0.19, 1.25]); K.leanz.push([t - 0.12, 0.36], [t + 0.06, 0.02], [t + 0.2, 0.34]); });   // (eyes screwed shut as she heaves, wide when nothing comes of it)
  K.y.push([s - 0.02, 0.11, 'back']); K.squash.push([s - 0.02, -0.25, 'out']); K.pitch.push([s - 0.02, 0.12]); K.puff.push([s - 0.02, 0.6]); K.wart.push([s - 0.3, 0.25], [s, 0.8]); K.leanz.push([s - 0.02, -0.4, 'out']); K.eye.push([s, 1.35]);
  if (knot) delete K.stuck;                                            // (her arms are far off, under the ground)
  return K;
};
// healed: she lies down among her arms. The mark drains out of her from the tips of them to her head; the horns go down, the colour comes warm, and she looks at you
const HEAL = { secs: 7, rise: [1.1, 3.7], up: 4.5, call: 5.3, keys: {
  look: [[0, 0], [4.3, 0], [4.9, 1]], y: [[0, 0.085], [0.6, 0.036, 'in'], [4.4, 0.036], [5.2, 0.095, 'out'], [7, 0.085]], squash: [[0, 0], [0.6, 0.6, 'in'], [0.9, 0.45], [4.4, 0.4], [5.1, -0.15, 'out'], [7, 0]], puff: [[0, 0.5], [0.7, -0.7], [2.4, 0.2], [4.2, -0.2], [5, 1, 'out'], [6.4, 0.2]], pitch: [[0, 0], [0.6, -0.22], [4.4, -0.2], [5.2, 0.12], [7, 0]],
  bagx: [[0, 0], [0.7, 0.3], [4.4, 0.25], [5.1, 0]], leanx: [[0, 0], [0.35, -0.16], [0.95, 0.34], [2.4, 0.28], [4.3, 0.3], [5.0, -0.1], [6, 0.08], [7, 0]], leanz: [[0, 0], [0.3, -0.28], [0.8, 0.3], [4.3, 0.26], [5, -0.12], [6.2, 0]], eye: [[0, 1], [0.7, 0], [3.7, 0], [4.1, 0.5], [4.3, 0.15], [4.7, 1.2, 'out'], [7, 1]], slit: [[0, 0.5], [4, 1.5], [7, 1.2]], wart: [[0, 1], [1.1, 0.9], [3.6, 0.1]], shake: [[0, 0.7], [0.5, 0], [4.4, 0], [4.7, 0.4], [5.1, 0]], blanch: [[0, 0.6], [0.9, 0]], rage: [[0, 1], [1.1, 1], [3.4, 0]] } };

// a shell in play: thrown, lying, dragged home and put back (`fly`)
class Fling {
  constructor() { this.on = false; this.at = new THREE.Vector3(); this.turn = new THREE.Quaternion(); this.from = new THREE.Vector3(); this.rest = new THREE.Vector3(); this.lies = new THREE.Quaternion(); this.point = new THREE.Vector3(); this.was = new THREE.Vector3(); this.spin = new THREE.Vector3(); }
}

export class Shellwarden {
  // spec.jungle: the world she lives in (shore.js elites)
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new ShellwardenModel(this.jungle, this.home); this.arms = new Arms(this.model);
    this.shells = new Shells(this.jungle, this.home, this.model.holder); this.kin = new Shellkin(this.jungle, this.home, this.model.holder);
    const H = this.jungle.land.heap; this.hoard = H ? { x: H.x - this.home.x, z: H.z - this.home.z, r: H.r } : { x: 0, z: 0.7, r: 0.22 }; this.shells.heap(this.hoard); this.ripples = new SlapRipples(this.jungle.land, this.model.holder, this.color);
    this.room = this.survey();
    this.pose = { ...STAND }; this.base = { ...STAND }; this.from = { ...STAND }; this.flow = Object.fromEntries(SOFT.map((k) => [k, new Sway(...FLOW[k])])); this.over = [new Sway(2, 0.5), new Sway(2, 0.5)];
    this.lanes = Array.from({ length: 4 * ARMS }, () => ({ at: 0, born: 0, arm: 0, lap: 0, yaw: 0, len: 0, w: null, done: false })); this.laid = 0;   // one Reach: each strike of it, in order
    this.grove = Array.from({ length: ARMS }, () => ({ x: 0, z: 0, face: 0, down: 0, up: 0, fall: 0, run: 0.3, bow: 0, bx: 0, bz: 0, dive: 0, rise: 9e9, sink: 9e9, put: false })); this.blows = Array.from({ length: 4 * ARMS }, () => ({ at: 0, born: 0, arm: 0, lead: 0, aside: 0, yaw: 0, len: 0, w: null, seen: false, done: false })); this.planned = 0; this.knot = false;   // her Thicket: each arm where it stands, and each blow of it, in order
    this.flings = [new Fling(), new Fling(), new Fling()]; this.feeler = { a: -1, t: 0, secs: 1, side: 0, wait: 1, point: new THREE.Vector3() };
    this.arms.on((a, x, z, force) => this.tread(x, z, force));
    const ph = IS_TOUCH ? '-phone' : ''; this.camera = { distance: LOOK.num('shellwarden-camera-distance' + ph, 1), pitch: LOOK.num('shellwarden-camera-tilt' + ph, 0.7), ahead: LOOK.num('shellwarden-camera-ahead' + ph, 0.2) };   // her fight view (elites.js `view`): her head and the lanes round you both in it
    this.below = 0.05;                                                  // (hit under her eyes)
    this.life = new ShellLife(this);
    this.reset();
  }
  reset() {
    Object.assign(this.base, STAND); this.x = this.z = 0; this.yaw = this.face; this.vx = this.vz = 0; this.speed = 0; this.turning = 0; this.up = this.model.ground(0, 0);
    this.met = this.healed = this.long = this.held = false; this.sick = 0.85; this.line = -1; this.rage = 0; this.clock = 0; this.count = 0; this.last = this.great = null; this.force = null; this.gazeX = this.gazeY = 0;
    this.show = this.jig = this.jigV = 0; this.owed = this.skip = 0; this.gap = 0; this.hands = null; this.voice = 9; this.hurtAt = -9;
    this.pulled = 0; this.spin = this.kick = this.pull = this.wince = this.sx = this.sz = 0; this.eyeOn = null; this.aim = this.aimAt = 0; this.blink = 2; this.bout = { left: 0, side: 0, go: false }; this.glance = { left: 1, a: 0 };
    this.clearPrints(); this.kin.hideAll(); this.shells.reset(); this.life.reset(); this.play('asleep', ASLEEP.secs, ASLEEP.keys); this.t = 1.5;
    for (const k of CH) this.base[k] = ASLEEP.keys[k] ? read(ASLEEP.keys[k], this.t) : STAND[k];
    for (const w of this.over) w.set(0); for (const k of SOFT) this.flow[k].set(this.base[k] + (k === 'y' ? this.up : 0)); this.model.t = 0; this.model.rage = 0; this.stance(); this.arms.reset(); this.arms.loose(); this.model.reset(); this.gather(); for (let i = 0; i < 30; i++) this.arms.update(1 / 30); this.model.update(0);
  }
  // nothing of an attack left lying about: shells back on the heap, her Warnings forgotten
  clearPrints() { for (const s of this.flings) this.stow(s); this.laid = 0; this.hands = null; this.ripples.clear(); }
  dispose() { this.life.leave(); this.clearPrints(); this.wedge?.dispose(); this.ripples.dispose(); this.shells.dispose(); this.kin.dispose(); this.model.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys) { Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.16; }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }

  // ---- where she can be. How far from her spot her ground is good, each way round: level under the ring her arms begin at, and short of her heap
  firm(x, z) {
    const M = this.model, y = M.ground(x, z), H = this.hoard; if (abs(y) > 0.06 || hypot(x - H.x, z - H.z) < H.r + BODY) return false;
    for (let i = 0; i < 8; i++) if (abs(M.ground(x + sin(i * PI / 4) * BODY, z + cos(i * PI / 4) * BODY) - y) > STEP) return false;
    return true;
  }
  survey() { return Array.from({ length: WAYS }, (_, i) => { const a = i / WAYS * TAU; let r = 0.06; while (r < ROAM && this.firm(sin(a) * (r + 0.015), cos(a) * (r + 0.015))) r += 0.015; return r; }); }
  reachable(x, z) { const k = (atan2(x, z) / TAU + 1) * WAYS, i = floor(k); return min(this.room[i % WAYS], this.room[(i + 1) % WAYS]); }
  fits(x, z) { return hypot(x, z) <= this.reachable(x, z) + 1e-6; }
  // on to there, or along the edge of her ground if that is past it
  slide(x, z) { const r = hypot(x, z), most = max(this.reachable(x, z), 0); if (r > most && r > hypot(this.x, this.z) - 1e-6) { x *= most / r; z *= most / r; if (hypot(x - this.x, z - this.z) > 0.03) return; } this.x = x; this.z = z; }
  // an octopus goes any way it likes, whichever way it looks: (vx, vz) m/s, eased into
  creep(vx, vz, dt) {
    const k = 1 - exp(-6 * dt); this.vx += (vx - this.vx) * k; this.vz += (vz - this.vz) * k; if (!vx && !vz && hypot(this.vx, this.vz) < 0.003) this.vx = this.vz = 0;
    const x = this.x, z = this.z; if (this.vx || this.vz) { const k = dt * (0.4 + 1.25 * this.pull); this.slide(x + this.vx * k, z + this.vz * k); }   // (she surges as an arm takes hold, and flags)
    this.speed = dt > 0 ? hypot(this.x - x, this.z - z) / dt : 0;
  }
  // toward (x, z), slowing as she comes; -> how far it still is
  crawl(x, z, speed, dt) { const dx = x - this.x, dz = z - this.z, d = hypot(dx, dz), v = min(speed, d * 3) / (d || 1); this.creep(d > 0.012 ? dx * v : 0, d > 0.012 ? dz * v : 0, dt); return d; }
  still() { this.flow.twist.v += this.spin * 0.8; this.spin = 0; }           // (she stops turning; her head doesn't, at once)
  halt(dt) { this.creep(0, 0, dt); }
  turnTo(yaw, rate, dt, most = TURN * (this.e?.angry ? 1.3 : 1)) { this.spin += (clamp(wrap(yaw - this.yaw) * rate, -most, most) - this.spin) * (1 - exp(-9 * dt)); this.yaw += this.spin * dt; this.turns = true; }
  // her weight thrown that way over the ground, for this frame (`draw` bends her neck and tips her after it)
  heave(dx, dz, k) { this.sx += dx * k; this.sz += dz * k; }
  say(mood) { this.voice = 0; if (this.near) sfx.shellCall(mood); }
  // an arm of hers has taken hold: she is pulled along by it, and dips toward it
  tread(x, z, force = 0.4) {
    const dx = x - this.home.x - this.x, dz = z - this.home.z - this.z, l = hypot(dx, dz) || 1, s = sin(this.yaw), c = cos(this.yaw), k = 0.45 * min(1, 0.4 + force); if (this.clock - this.pulled > 0.36) { this.pulled = this.clock; this.kick = 1.6; } this.flow.leanx.v += (dx * c - dz * s) / l * k; this.flow.leanz.v += (dx * s + dz * c) / l * k; this.jigV += 0.5 * k;
    if (!this.near) return; sfx.shellStep(clamp(0.2 + force * 0.2, 0.2, 0.4));
  }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: she knows you're there
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills;
    this.sx = this.sz = 0; this.eyeOn = null; this.turns = false;
    this.dt = dt; this.t += dt; this.clock += dt; this.gap -= dt; this.P = P; ranBy(this, dt, P); this.jelly = body; this.hit = hit; this.knock = knock; this.quiet = quiet;
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z;
    const dx = this.px - this.x, dz = this.pz - this.z, toward = this.toward = atan2(dx, dz), yaw0 = this.yaw;
    this.far = hypot(dx, dz); this.near = this.far < 2.2;
    if (e.state === 'windup') { if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) this.alone(dt);
    else {
      if (!this.met) { this.met = true; this.play('wake', WAKE.secs, WAKE.keys); this.fade = 0.12; e.cool = max(e.cool, WAKE.secs - 0.2); }
      else if (this.move === 'asleep') this.play('stand', 9e9, {});
      const due = !e.angry && e.hp < e.maxHp * e.def.angry;
      if (due && this.move === 'stuck') e.cool = max(e.cool, 0.15);       // (stuck, it waits; but nothing else comes before it once she is loose)
      if (due && this.move !== 'wake' && this.move !== 'stuck') { e.angry = true; e.cool = max(e.cool, RAGE.secs); this.unfeel(); this.play('rage', RAGE.secs, RAGE.keys); }
      if (this.move === 'wake' && this.now(WAKE.up)) { this.quake(this.x, this.z, 0.9); this.dust(this.x, this.z, 6); juice.feel('impact'); }
      if (this.move === 'rage') this.frenzy(dt);
      if (this.move === 'stuck') this.stuck();
      if (this.t > this.secs) this.play('stand', 9e9, {});
      if (this.move === 'stand') { this.roam(dt, S); this.feel(dt); }
      else { this.halt(dt); if (this.move === 'rage' || (this.move === 'wake' && this.t > 0.9)) this.turnTo(toward, 3, dt); }
    }
    if (!this.turns) this.still();
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - exp(-10 * dt));
    this.sick += ((e.angry ? 1 : this.met ? 0.85 : 0.7) - this.sick) * (1 - exp(-3 * dt));
    this.fly(dt); this.ripples.update(dt, P, body, (w) => this.rippled(w), (w, x, z) => this.stir(w, x, z)); this.draw(dt, toward);
  }
  // Which attack, by where you are (elites.js asks, then calls begin). The second and every third after it is a great one that leaves her open, the Thicket and the long Reach by turns; the one before
  // is never a Reach, and nothing comes twice running (but for a short Reach after the long one: you had your opening between). Past where an arm can throw her arms come up round you or send ripples; far off
  // she throws; close by she reaches; in between she sweeps. (`force`: a story names it, 'long' for the long Reach)
  pick() {
    const n = this.count++, f = this.force; this.force = null;
    if (f) { this.long = f === 'long'; return (this.last = this.long ? 'reach' : f); }
    this.long = false; if (n % 3 === 1) { this.great = this.great === 'thicket' || this.last === 'thicket' ? 'reach' : 'thicket'; this.long = this.great === 'reach'; return (this.last = this.great); }
    const order = this.far > 0.85 ? OUT : this.far > 0.5 ? FAR : this.far < 0.1 ? UNDER : this.far < 0.34 ? CLOSE : MID;
    for (const p of order) if (p !== (this.last === 'reach' ? '' : this.last) && !(p === 'reach' && n % 3 === 0)) return (this.last = p);
    return (this.last = 'rope');
  }
  begin(name) { this.unfeel(); this.hands = null; this.knot = false; this.laid = 0; this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e, move = this.move, long = move === 'thicket' || (move === 'reach' && this.long);
    e.clearTele(); e.state = 'idle'; e.locked = false; this.laid = 0; this.hands = null;
    if (!long) { e.cool = S[this.move].rest; this.play('stand', 9e9, {}); return; }
    e.cool = e.angry ? S[move].angryStuck : S[move].stuck;              // the opening: every arm she has is stuck to the ground, or knotted with the rest of them where you were
    this.knot = move === 'thicket'; this.play('stuck', e.cool, stuckKeys(e.cool, this.knot)); sfx.shellStuck();
  }
  cancel() { this.clearPrints(); this.arms.loose(); this.play('stand', 9e9, {}); }   // you left her ground (her Warnings are gone with e.tele)

  // asleep on her spot, or on her way back to it
  alone(dt) {
    if (this.move === 'asleep') { this.halt(dt); if (this.t >= this.secs) this.t -= this.secs; return; }
    if (this.move !== 'stand') { this.unfeel(); this.knot = false; this.arms.loose(); this.play('stand', 9e9, {}); }   // (her arms may be stuck or knotted: nothing cancels that, it is no attack)
    const d = this.crawl(0, 0, STROLL, dt); this.turnTo(this.face, 2, dt);
    if (d < 0.02 && abs(wrap(this.face - this.yaw)) < 0.06) { this.unfeel(); this.play('asleep', ASLEEP.secs, ASLEEP.keys); this.fade = 1.4; }
  }
  // between attacks: near enough to reach you, not so near that you are under her; round you a little, one way and then the other, always facing you
  roam(dt) {
    const e = this.e, v = STROLL * (e.angry ? 1.5 : 1), d = max(this.far, 0.01), on = this.far > 0.01, ux = on ? (this.px - this.x) / d : sin(this.yaw), uz = on ? (this.pz - this.z) / d : cos(this.yaw);   // (right under her: she backs off)
    // a few pulls one way, a breath with her weight settling, a few more: never a steady glide
    const B = this.bout, go = d > 0.46 ? 1 : d < 0.3 ? -1 : 0; if ((B.left -= dt) <= 0) { const h = hash(this.clock * 3.1); B.go = !B.go; B.left = B.go ? 1 + 1.4 * h : (e.angry ? 0.2 : 0.4) + 0.5 * h; if (B.go) B.side = hash(this.clock * 5.3) < 0.3 ? B.side || 1 : -(B.side || 1); }
    const side = B.go ? 0.7 * B.side : 0, l = hypot(go, side) || 1, g = B.go || go ? v / l : 0;
    this.creep((ux * go + uz * side) * g, (uz * go - ux * side) * g, dt); this.turnTo(this.toward, 3.4, dt);
    // she cranes toward you while you are out there, draws back when you come close, and looks you over with her head on one side
    const near = smooth(0.42, 0.2, d), c = this.clock; this.heave(ux, uz, 0.13 - 0.34 * near + 0.05 * sin(c * 1.3)); this.heave(uz, -ux, 0.13 * sin(c * 0.83 + 2 * sin(c * 0.31)));
    const G = this.glance; if ((G.left -= dt) <= 0) { const h = hash(this.clock * 7.7); G.a = G.a || h < 0.45 ? 0 : (h - 0.72) * 2.6; G.left = G.a ? 0.3 + 0.3 * h : 0.9 + 1.8 * h; } if (G.a) this.eyeOn = this.toward + G.a;
  }
  // an arm of hers comes up and tastes the air toward you, then goes down again; then another
  feel(dt) {
    const F = this.feeler, A = this.arms;
    if (F.a < 0) { if ((F.wait -= dt) > 0 || this.far > 1.1) return; const k = this.clock * 1.7; F.side = hash(floor(k)) - 0.5; F.a = this.armTo(this.toward + F.side * 0.9); F.t = 0; F.secs = 0.9 + 0.7 * hash(k); }
    F.t += dt; const u = F.t / F.secs;
    if (u >= 1) { A.loose(F.a); F.a = -1; F.wait = 0.25 + 0.6 * hash(this.clock); return; }
    const r = min(0.36, max(0.2, this.far * 0.8)), a = this.toward + F.side * 0.5 + 0.16 * sin(F.t * 5), P = this.spot(this.x + sin(a) * r, this.z + cos(a) * r, F.point, 0.075 + 0.035 * sin(F.t * 7 + F.side * 9));
    _g.r = 0; _g.high = 0.1; A.grab(F.a, P, 0.85 * smooth(0, 0.3, u) * smooth(1, 0.72, u), _g);
  }
  unfeel() { if (this.feeler.a >= 0) { this.arms.loose(this.feeler.a); this.feeler.a = -1; } this.feeler.wait = 0.4; }
  // the arm whose place on her is nearest the world's `yaw`; none of those already holding something
  armTo(yaw, not = -1) { let best = 0, off = 9; for (let a = 0; a < ARMS; a++) { if (a === not || this.flings.some((s) => s.on && (s.a === a || s.b === a)) || this.hands?.some((h) => h.arm === a)) continue; const d = abs(wrap(yaw - this.yaw - azimuth(a))); if (d < off) { off = d; best = a; } } return best; }

  frenzy() {
    const t = this.t, A = this.arms; this.rage = smooth(0.35, 1.1, t);
    if (this.now(0.05)) sfx.shellRage();
    if (this.now(RAGE.cry)) { this.say('angry'); juice.feel('impact'); this.quake(this.x, this.z, 1.4); }
    { const w = smooth(0.7, 0.85, t) * smooth(1.28, 1.1, t); this.heave(cos(this.yaw), -sin(this.yaw), 0.42 * w * sin(t * 15)); this.eyeOn = this.toward + 0.8 * w * sin(t * 15 + 0.9); }   // (she throws her head about as she cries)
    if (t < RAGE.slam + 0.25) for (let a = 0; a < ARMS; a++) { const late = 0.07 * ((a * 3) % 8) / 7, u = smooth(0.32 + late, 0.76 + late, t), k = clamp((t - RAGE.slam + SLAM + 0.07 - late) / SLAM, 0, 1), y = this.yaw + azimuth(a); if (k > 0) A.slam(a, y, 0.46, k, NOW); else { _o.lean = y; _o.curl = 0.4 * sin(t * 9 + a * 2); _o.out = 0.75; A.raise(a, u, _o); _o.out = 0; } this.hot(a, u * (1 - smooth(RAGE.slam, RAGE.slam + 0.25, t))); }
    if (this.now(RAGE.slam)) { sfx.shellSlam(1); juice.feel('impact-big'); this.bounce(5); this.quake(this.x, this.z, 2); for (let i = 0; i < 8; i++) this.dust(this.x + sin(i * SEG) * 0.36, this.z + cos(i * SEG) * 0.36, 3); }
    if (this.now(RAGE.slam + 0.25)) A.loose();
  }
  // stuck to the salt by her own suckers. Nothing comes from her
  stuck() {
    const s = this.secs; tugs(s).forEach((t, i) => { const a = this.yaw + (i & 1 ? 1.2 : -1.2) + PI; this.heave(sin(a), cos(a), (0.15 + 0.07 * i) * blow(this.t - t - 0.04)); });   // (away from her arms, one side and then the other, harder each time)
    for (const t of tugs(s)) if (this.now(t)) { if (t > 0.5 && t < s - 0.5) sfx.shellStuck(); this.dust(this.x + sin(t * 9) * 0.3, this.z + cos(t * 9) * 0.3, 3); }
    if (this.knot) this.untie(s);
    if (this.now(s - 0.2)) { sfx.shellFree(); this.quake(this.x, this.z, 0.8); for (let i = 0; i < 8; i++) this.dust(this.x + sin(i * SEG) * 0.33, this.z + cos(i * SEG) * 0.33, 2); }
  }

  // ---- the attacks' pieces
  get color() { return this.hue ||= hostile('shellwarden'); }
  tele(shape, half = 0.45) { return (this.teles ||= {})[shape] ||= new TeleMaterial(this.color, shape, half); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) {
    const O = this.owner, at = this.spot(x, z, _w, 0.003), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume);
    v.rotation.y = yaw; this.e.tele.push(v);
    return [f, v];
  }
  round(x, z, r) { return this.warn('dome', x, z, this.owner.flat, this.tele('circle'), _a.set(r, r, r), _c.set(r, r, r)); }
  crescent(x, z, yaw, r, height) { return this.warn('crescent', x, z, crescentGeo(), this.tele('strip'), _a.set(r, 1, r), _c.set(r, height, r), yaw); }
  lane(x, z, yaw, len, width, height) { return this.warn('lane', x, z, this.owner.stripGeo, this.tele('strip'), _a.set(width, 1, len), _c.set(width, height, len), yaw); }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { if (w) this.owner.dropTele(this.e, w); }
  place(w, x, z) { const at = this.spot(x, z, _w, 0.003); for (const m of w) m.position.copy(at); }
  quake(x, z, k) { const J = this.jungle, W = J.weave, X = this.home.x + x, Z = this.home.z + z; W.pulse?.(X, Z, k); W.spot(W.press, X, Z, 0.08 + 0.04 * k, 1); J.ripples?.push(X, Z, 0.045, 0.5 + 0.5 * k); }
  press(x, z, r) { const W = this.jungle.weave; W.spot(W.press, this.home.x + x, this.home.z + z, r, 1); }
  dust(x, z, n) { const p = this.spot(x, z, _b, 0.008); this.owner.fx.burst(p, LOOK.list('shellwarden-grit', ['#a9b0bc', '#6d7686', '#4a515f']), n, 0.004, 0.35, p.y - 0.008); }
  hot(a, k) { this.arms.heat(a, k * 0.42); }                            // (short of a flat purple: you still see it is an arm)
  bounce(k) { this.jigV += k; }
  streak(p, vx, vz, size = 0.014) { this.owner.fx.glow.emit(p, _hot.copy(this.color), size, size * 0.3, 0.24, 0.9, _w.set(vx, 0.18, vz), 0.5); }
  struck(dmg, from, push) {
    const O = this.owner, P = this.P, c = _b.copy(P).setY(P.y + this.jelly.height * 0.5);
    this.hit(dmg, 'shellwarden', from); this.knock(from, push);
    O.fx.impact(c, this.color, 0.036, 14); O.fx.burst(c, LOOK.list('shellwarden-grit', ['#a9b0bc', '#6d7686', '#4a515f']), 6, 0.0035, 0.35, P.y);
  }

  // ---- Reach. All eight arms up; then down, one after another, round and round. Each strike is one of `lanes`: an arm, which way, how far, and when.
  // Calm, one ripple runs from two arms short of you, round past you, and the next lap comes back the other way. Angry, two leave the same seam both ways round, cross on the far side and
  // come on back. Every lap goes for where you are as it begins
  reachStart(S) {
    const both = this.e.angry, laps = this.long ? (both ? S.angryLongLaps : S.longLaps) : both ? S.angryLaps : S.laps, n = both ? ARMS / 2 : ARMS, lap = n * S.every + (both ? S.angryAgain : S.again);
    const near = round(wrap(this.toward - this.yaw - SEG / 2) / SEG), way = hash(this.count * 3.7) < 0.5 ? 1 : -1, s = near - way * S.ahead, aim = wrap(this.toward - this.yaw - azimuth((near + ARMS) % ARMS));   // (the arm nearest you comes down on where you are, not beside it)
    let i = 0;
    const strike = (at, arm, off, lap) => { const q = this.lanes[i++], a = ((arm % ARMS) + ARMS) % ARMS; q.at = at; q.born = at - S.warn; q.arm = a; q.lap = lap; q.yaw = this.yaw + azimuth(a) + aim + off; q.len = this.laneLen(q.yaw, S.reach); q.w = null; q.done = false; };
    for (let l = 0; l < laps; l++) for (let k = 0; k < n; k++) {
      const at = S.windup + l * lap + k * S.every, off = l & 1 ? SEG / 2 : 0;
      if (!both) strike(at, l & 1 ? s + way * (4 - k) : s + way * k, off, l);
      else if (l & 1) { strike(at, s + way * (4 + k), off, l); strike(at, s + way * (3 - k), off, l); }
      else { strike(at, s + way * k, off, l); strike(at, s - way * (1 + k), off, l); }
    }
    this.laid = i; this.lap = 0; this.hits = 0;
    const first = S.windup, last = this.lanes[i - 1].at, end = last + (this.long ? 0.12 : S.settle), r = S.rear; this.lastAt = last;
    this.play('reach', end, { look: [[0, 1]], y: [[0, 0.085], [r * 0.4, 0.06], [r + 0.1, 0.12, 'back'], [first, 0.112], [last - 0.1, 0.1], [last, 0.075, 'in'], [end, this.long ? 0.06 : 0.085]], squash: [[0, 0], [r * 0.4, 0.4], [r, -0.4, 'out'], [last - 0.1, -0.2], [last, 0.3, 'in'], [end, this.long ? 0.3 : 0]],
      puff: [[0, 0], [r * 0.4, -0.5], [r, 1.1, 'out'], [first, 0.9], [last, 0.2]], wart: [[0, 0.6], [r, 1.15, 'out'], [last, 0.9], [end, 0.6]], pitch: [[0, 0], [r * 0.4, -0.1], [r, 0.14, 'back'], [last, 0.02], [end, 0]], bagz: [[0, 0], [r * 0.4, 0.15], [r, -0.25, 'out'], [last, 0]], eye: [[0, 1], [r * 0.45, 0.45], [r, 1.35, 'out'], [first - 0.12, 1.25], [first, 0.62, 'in'], [last, 0.55], [last + 0.12, 1.25, 'out'], [max(end, last + 0.13), 1]], slit: [[0, 1], [r, 0.5], [end, 1]], leanz: [[0, 0], [r * 0.45, 0.28], [r + 0.05, -0.22, 'out'], [first, -0.12], [first + 0.15, 0]], web: [[0, 0], [r, 0.25], [first, 0.12], [last, 0]] });
    sfx.shellRear();
  }
  // a ripple of hers has met you
  rippled(w) {
    const S = this.e.def.skills.reach; if (this.gap > 0) return; this.gap = S.gap; this.hits++;
    this.struck(S.rippleDmg, _c.copy(this.P).add(_w.set(-sin(w.yaw), 0, -cos(w.yaw)).multiplyScalar(0.1)), S.rippleKnock); juice.feel('impact');
  }
  // what one does to her ground on its way: the grass bends, the pools ring, salt jumps
  stir(w, x, z) {
    const J = this.jungle, W = J.weave, X = x - this.home.x, Z = z - this.home.z; W.spot(W.press, x, z, 0.06, 1); J.ripples?.push(x, z, 0.03, 0.5); this.dust(X, Z, 2); this.streak(this.spot(X, Z, _c, w.high * w.up), sin(w.yaw) * 0.5, cos(w.yaw) * 0.5, 0.012);
  }
  // how far a lane runs that way before the ground leaves it: a bank, or a drop
  laneLen(yaw, most, x = this.x, z = this.z, r = 0.2, up = this.up) { const M = this.model; let y = M.ground(x + sin(yaw) * r, z + cos(yaw) * r); for (; r < most; r += 0.03) { const h = M.ground(x + sin(yaw) * (r + 0.03), z + cos(yaw) * (r + 0.03)); if (abs(h - y) > 0.05 || abs(h - up) > 0.1) break; y = h; } return min(r, most); }
  reach(S) {
    const t = this.t + 1e-7, dt = this.dt, A = this.arms, L = this.lanes, n = this.laid; this.halt(dt);
    for (let i = 0; i < n; i++) { const q = L[i]; this.heave(sin(q.yaw), cos(q.yaw), 0.24 * blow(t - q.at)); }   // (her whole weight goes round with the arms)
    for (let i = 0; i < n; i++) {
      const q = L[i]; if (q.done || t < q.born) continue;
      if (q.lap > this.lap) { this.lap = q.lap; const d = wrap(this.toward - q.yaw), turn = d - SEG * round(d / SEG); for (let j = i; j < n; j++) if (L[j].lap === q.lap) { L[j].yaw += turn; L[j].len = this.laneLen(L[j].yaw, S.reach); } }   // (each round goes for where you are by then)
      const dx = sin(q.yaw), dz = cos(q.yaw), x = this.x + dx * INNER, z = this.z + dz * INNER;
      if (t < q.at) { q.w ||= [...this.lane(x, z, q.yaw, q.len - INNER, S.width, S.height), ...this.crescent(this.x, this.z, q.yaw, q.len, S.rippleHeight)]; this.fill(q.w, (t - q.born) / S.warn); continue; }
      this.drop(q.w); q.w = null; q.done = true;
      const O = this.owner;
      sfx.shellSlam(0.55 + 0.25 * hash(i + this.clock)); juice.feel(i === n - 1 ? 'impact-big' : 'hit-big'); this.bounce(2.4);
      for (const k of [0.45, 0.75, 1]) { const px = this.x + dx * q.len * k, pz = this.z + dz * q.len * k; this.press(px, pz, S.width * 0.5); this.dust(px, pz, 2); for (const side of [1, -1]) this.streak(this.spot(px, pz, _c, 0.012), dz * side * 0.6 + dx * 0.2, -dx * side * 0.6 + dz * 0.2); }
      O.fx.impact(this.spot(this.x + dx * q.len * 0.9, this.z + dz * q.len * 0.9, _c, 0.014), this.color, 0.024, 7); this.quake(this.x + dx * q.len * 0.7, this.z + dz * q.len * 0.7, 0.7);
      this.ripples.send(this.home.x + this.x, this.home.z + this.z, q.yaw, SEG / 2, q.len, S.ripple, S.rippleSpeed, S.rippleHeight); if (this.near) sfx.shellRipple();
      _dir.set(dx, 0, dz); const from = this.spot(x, z, _a); from.y = min(from.y, this.P.y + 0.03);   // (the ground is uneven: a jelly standing a step below her is under the arm all the same)
      if (this.gap <= 0 && laneHits(from, _dir, q.len - INNER, S.width, S.height, this.P, this.jelly)) { this.gap = S.gap; this.hits++; const side = (this.px - this.x) * dz - (this.pz - this.z) * dx < 0 ? -1 : 1; this.struck(S.dmg, _c.copy(this.P).add(_w.set(-dz * side - dx * 0.3, 0, dx * side - dz * 0.3).multiplyScalar(0.1)), S.knock); juice.feel('impact-big'); }
    }
    // her arms: up, leaning over the lane that is theirs next; down on it; and up again
    for (let a = 0; a < ARMS; a++) {
      let q = null, was = null; for (let i = 0; i < n; i++) if (L[i].arm === a) { if (!q || t >= q.at + S.lie) { was = q; q = L[i]; } else break; }
      if (!q) continue;
      const k = clamp((t - q.at + SLAM) / SLAM, 0, 1);
      if (t > q.at + S.lie) { if (!this.long) A.loose(a); this.hot(a, 0); continue; }
      if (k > 0) A.slam(a, q.yaw, q.len, k, NOW);
      else if (was && t < was.at + S.lie + LIFT) { const u = smooth(was.at + S.lie, was.at + S.lie + LIFT, t); A.slam(a, was.yaw + wrap(q.yaw - was.yaw) * u, mix(was.len, q.len, u), 1 - u, NOW); }
      else { _o.lean = q.yaw; const c = smooth(q.at - 0.5, q.at - SLAM, t), w = smooth(S.rear * 0.6, S.rear, t); _o.curl = mix(1.15 + (0.4 + 0.4 * sin(t * 5 - a * PI / 4) - 1.15) * w, -0.25, c); _o.out = (0.6 + 0.35 * sin(t * 3.4 - a * PI / 4 + 1)) * (1 - c); _o.secs = was ? 0.25 : 1e-3; A.raise(a, smooth(0.03 * ((a * 3) % 8) * 0.5, S.rear, t), _o); _o.out = 0; _o.secs = 1e-3; }   // (rolled up, then opened out like a flower, a wave running round them; and each is cocked, straight and tall, before it falls)
      this.hot(a, t < q.at ? smooth(q.born, q.at, t) : 1 - smooth(q.at, q.at + S.lie, t));
    }
    return this.t >= this.secs;
  }

  // ---- Out and back. The arm nearest her heap takes a shell from it (or one from under her, if the heap is too far), cocks it over her, and throws.
  // From there on it is the shell's own clock (`fly`)
  shellStart(S) {
    this.throws = this.e.angry ? S.angryThrows : S.throws; this.thrown = 0;
    const end = (this.throws - 1) * S.every + S.windup + S.flight + S.wait + S.drag + S.settle, K = { look: [[0, 1]], y: [[0, 0.085]], pitch: [[0, 0]], bagz: [[0, 0]], squash: [[0, 0]], puff: [[0, 0]], eye: [[0, 1.15]], wart: [[0, 0.6]] };
    for (let i = 0; i < this.throws; i++) {
      const h = i * S.every + S.windup, c = h - 0.14, g = h + S.flight + S.wait, w = g + S.drag;
      K.y.push([h - 0.42, 0.075], [c, 0.1, 'out'], [h, 0.068, 'in'], [h + 0.3, 0.085]); K.pitch.push([h - 0.42, 0], [c, 0.24, 'out'], [h, -0.2, 'in'], [h + 0.35, 0]); K.bagz.push([h - 0.42, 0], [c, -0.3], [h, 0.4, 'in'], [h + 0.35, 0]); K.squash.push([h - 0.42, 0.1], [c, -0.25], [h, 0.3, 'in'], [h + 0.3, 0]); K.puff.push([h - 0.42, 0], [c, 1.3], [h, -0.7, 'in'], [h + 0.35, 0]); K.wart.push([c, 1], [h + 0.4, 0.7]); K.eye.push([h - 0.4, 1.1], [c, 0.55], [h, 0.6], [h + 0.16, 1.3, 'out']);
      if (i === this.throws - 1) { K.pitch.push([g - 0.12, 0], [g, -0.14, 'in'], [w - 0.05, 0.22, 'out'], [w + 0.2, 0]); K.squash.push([g, 0.2], [w, -0.2], [w + 0.2, 0]); K.y.push([g, 0.07], [w, 0.1], [w + 0.2, 0.085]); K.eye.push([g - 0.15, 1.2], [g, 0.45, 'in'], [w, 0.5], [w + 0.18, 1.1, 'out']); }
    }
    this.play('shell', end, K);
  }
  shell(S) {
    this.halt(this.dt); if (this.thrown < this.throws && this.t >= this.thrown * S.every) this.fling(S, this.thrown++);
    if (!this.flings.some((s) => s.on && s.lane)) this.turnTo(this.toward, 4, this.dt);
    return this.t >= this.secs;
  }
  fling(S, i, t = this.t - i * S.every - this.dt) {
    const s = this.flings.find((q) => !q.on) || this.flings[0]; this.stow(s);
    Object.assign(s, { on: true, t, S, h: -1, n: -1, w: null, lane: null, x: 0, z: 0, caught: false, b: -1, i });
    const H = this.hoard, d = hypot(H.x - this.x, H.z - this.z); s.a = -1; let from = -1;
    if (d < 0.72) { from = this.shells.heapPick(); this.shells.heapPut(from); }   // (which one it will be; it is taken when the arm gets there)
    s.like = from; const l = this.shells.lying[from];
    if (l) { s.from.copy(l.at); s.turn.copy(l.turn); } else { const a = this.yaw + PI + (i ? 0.6 : -0.6); this.spot(this.x + sin(a) * 0.07, this.z + cos(a) * 0.07, s.from, 0.03); s.turn.setFromAxisAngle(UP, a); }
    s.a = this.armTo(l ? atan2(s.from.x - this.home.x - this.x, s.from.z - this.home.z - this.z) : this.toward + (i ? 0.8 : -0.8)); s.at.copy(s.from); s.point.copy(s.from);
  }
  // it is put back on the heap, or under her, and forgotten
  stow(s) { if (!s.on) return; s.on = false; if (s.n >= 0) this.shells.give(s.n); if (s.h >= 0) this.shells.heapPut(s.h); if (s.a >= 0) this.arms.loose(s.a); if (s.b >= 0) this.arms.loose(s.b); s.a = s.b = -1; s.w = s.lane = null; }
  // every shell in play, wherever it is in its journey
  fly(dt) {
    const A = this.arms, H = this.shells, O = this.owner;
    for (const s of this.flings) {
      if (!s.on) continue;
      const S = s.S, hits = (at) => t >= at && t - dt < at, throwAt = S.windup, land = throwAt + S.flight, pull = land + S.wait, home = pull + S.drag, put = home + S.stow, lockAt = throwAt * S.lock; s.t += dt; const t = s.t + 1e-7;   // (slack, as in `now`)
      _g.r = 0.03; _g.high = 0.12;
      // her weight in it: over to the heap, back with the shell, after it as it goes; out to it again, and hauling
      { const l = hypot(s.from.x - this.home.x - this.x, s.from.z - this.home.z - this.z) || 1, d = t < throwAt ? smooth(0.05, S.pick, t) * smooth(throwAt - 0.36, S.pick, t) : 0; if (d > 0) { this.heave((s.from.x - this.home.x - this.x) / l, (s.from.z - this.home.z - this.z) / l, 0.26 * d); if (d > 0.35) this.eyeOn = atan2(s.from.x - this.home.x - this.x, s.from.z - this.home.z - this.z); }
        if (t < land) { if (s.w) this.heave(s.dx, s.dz, t < throwAt ? -0.36 * smooth(S.pick, throwAt - 0.13, t) * smooth(throwAt, throwAt - 0.1, t) : 0.42 * exp(-4.5 * (t - throwAt))); }
        else if (t < home + 0.4) { this.heave(-s.dx, -s.dz, t < pull ? 0.24 * smooth(land + 0.1, pull - 0.05, t) : -0.4 * smooth(pull, pull + 0.1, t) * smooth(home + 0.4, home, t)); if (t > land + 0.08 && t < home) this.eyeOn = atan2(s.at.x - this.home.x - this.x, s.at.z - this.home.z - this.z); } }
      // its circle, where you are going (every second one: where you are), until it locks
      if (t < land) {
        if (t < lockAt || !s.w) {
          const ahead = s.i & 1 ? 0 : S.ahead, dx = this.px + this.ran.x * ahead - this.x, dz = this.pz + this.ran.z * ahead - this.z, d = max(1e-4, hypot(dx, dz)), k = clamp(d, 0.2, S.reach) / d; s.x = this.x + dx * k; s.z = this.z + dz * k; s.dx = dx / d; s.dz = dz / d;
          s.w ||= this.round(s.x, s.z, S.radius); this.place(s.w, s.x, s.z);
        }
        this.fill(s.w, t / land);
      }
      if (t < throwAt) {                                                // an arm goes out to it, brings it up over her, and back
        const P = s.point, out = smooth(S.pick, throwAt - 0.13, t), whip = clamp((t - throwAt + 0.13) / 0.13, 0, 1) ** 2, r = mix(-0.1, 0.19, whip), X = this.home.x + this.x + s.dx * r, Z = this.home.z + this.z + s.dz * r, Y = this.home.y + this.up + mix(0.36, 0.3, whip);
        P.set(mix(s.from.x, X, out), mix(s.from.y, Y, out) + 0.1 * sin(PI * out), mix(s.from.z, Z, out)); A.grab(s.a, P, smooth(0, S.pick, t), _g); this.hot(s.a, 0.8 * out);
        if (hits(S.pick)) { s.h = s.like >= 0 ? H.heapPick() : -1; const l = H.lying[s.h]; s.size = l ? l.size : 0.092; s.n = H.take(l ? l.kind : (this.count + s.i) % 2, s.size, s.h); if (this.near) { sfx.shellGrab(); sfx.shellClack(); } }
        if (s.n >= 0) { A.tip(s.a, s.at); s.at.lerpVectors(P, s.at, smooth(S.pick, S.pick + 0.2, t)); A.tipQuat(s.a, _q); s.turn.slerp(_q, 1 - exp(-12 * dt)); }
      } else if (t < land) {
        if (hits(throwAt)) {                                             // away it goes
          s.from.copy(s.at); this.spot(s.x, s.z, s.rest, s.size * 0.3); const a = hash(this.clock) * TAU; s.lies.setFromUnitVectors(UP, _axis.set(-s.dx, 0.35, -s.dz).normalize()).multiply(_q.setFromAxisAngle(UP, a)); s.spin.set(s.dz, 0.25, -s.dx).normalize();
          sfx.shellThrow(); juice.feel('impact'); this.bounce(3); O.fx.puff(this.model.siphon, LOOK.color('shellwarden-jet', '#7f8a9c'), 0.03, 0.35, 0.3); O.fx.impact(s.at, this.color, 0.02, 6);
        }
        const u = (t - throwAt) / S.flight, d = s.from.distanceTo(s.rest); s.at.lerpVectors(s.from, s.rest, u); s.at.y += (0.06 + d * 0.28) * 4 * u * (1 - u);
        s.turn.setFromAxisAngle(s.spin, (u - 1) * 15).multiply(s.lies);
        O.fx.glow.hold(s.at, this.color, 0.14, 0.5); if (floor(t * 60) % 2) O.fx.glow.emit(s.at, _hot.copy(this.color), 0.045, 0.008, 0.28, 0.8);
        _o.lean = atan2(s.dx, s.dz); _o.curl = 0; if (u < 0.55) A.raise(s.a, 0.8 * (1 - u / 0.55), _o); else if (s.a >= 0 && !s.free) { A.loose(s.a); s.free = true; } this.hot(s.a, 1 - u);
      } else if (t < home) {
        if (hits(land)) this.landed(s, S);
        if (t < pull) {                                                 // it lies where it fell, and its lane fills to her
          if (!s.lane) { const dx = this.x - s.x, dz = this.z - s.z, d = hypot(dx, dz) || 1; s.dx = dx / d; s.dz = dz / d; s.long = max(0.04, d - 0.11); s.lane = this.lane(s.x - s.dx * 0.03, s.z - s.dz * 0.03, atan2(s.dx, s.dz), s.long + 0.03, S.width, S.height); s.b = this.armTo(atan2(-s.dx, -s.dz), s.a); }
          this.fill(s.lane, (t - land) / S.wait);
          const go = clamp((t - pull + 0.24) / 0.24, 0, 1); s.point.copy(s.at); if (go > 0) A.grab(s.b, s.point, go * go * (3 - 2 * go), _g); else { _o.lean = atan2(-s.dx, -s.dz); _o.curl = -0.3; A.raise(s.b, 0.75 * smooth(land + 0.05, pull - 0.26, t), _o); }
          this.hot(s.b, smooth(land, pull, t)); if (go > 0.6) s.at.y = s.rest.y + 0.006 * sin(t * 90) * go;
        } else {                                                        // and home it comes
          if (hits(pull)) { this.drop(s.lane); s.lane = null; sfx.shellGrab(); sfx.shellDrag(clamp(S.drag, 0.34, 0.48)); juice.feel('impact'); this.quake(s.x, s.z, 1); this.dust(s.x, s.z, 6); s.gone = 0; s.lies.copy(s.turn); }
          const u = ((t - pull) / S.drag) ** 1.5, gone = u * s.long, x = s.x + s.dx * gone, z = s.z + s.dz * gone; s.was.copy(s.at); this.spot(x, z, s.at, s.size * 0.32 + 0.012 * abs(sin(gone * 34)));
          this.pass(s, S, gone); s.gone = gone;
          s.turn.setFromAxisAngle(s.spin, 0.5 * sin(gone * 26)).multiply(s.lies); s.point.copy(s.at); A.grab(s.b, s.point, 1, _g); this.press(x, z, S.width * 0.4); if (floor(gone * 25) !== floor((gone - 0.03) * 25)) this.dust(x, z, 2); this.streak(s.at, -s.dx * 0.5, -s.dz * 0.5, 0.018);
        }
      } else {                                                          // in under her, round to the side the heap is on, and up onto it
        if (hits(home)) { this.pass(s, S, s.long); this.bounce(2.5); if (this.near) sfx.shellClack(); s.a = s.h >= 0 ? this.armTo(atan2(this.hoard.x - this.x, this.hoard.z - this.z), s.b) : -1; s.was.copy(s.at); }
        const u = (t - home) / S.stow, l = H.lying[s.h], by = l ? 0.4 : 1, a0 = atan2(-s.dx, -s.dz), a1 = l ? atan2(this.hoard.x - this.x, this.hoard.z - this.z) : a0, a = a0 + wrap(a1 - a0) * smooth(0, by, u), r = l ? 0.11 : mix(0.11, 0.05, u);
        this.spot(this.x + sin(a) * r, this.z + cos(a) * r, s.at, s.size * 0.32); if (l) { const k = smooth(by, 1, u); s.at.lerp(l.at, k); s.at.y += 0.12 * sin(PI * k); s.turn.slerp(l.turn, 1 - exp(-9 * dt)); if (u > by - 0.15) { s.point.copy(s.at); A.grab(s.a, s.point, smooth(by - 0.15, by + 0.05, u), _g); } }
        if (u < by) { s.point.copy(s.at); A.grab(s.b, s.point, 1 - smooth(0, by, u), _g); } else if (s.b >= 0) { A.loose(s.b); s.b = -1; }
        if (t >= put) { if (l && this.near) sfx.shellClack(); this.stow(s); continue; }
      }
      if (s.n >= 0) H.set(s.n, s.at, s.turn, t < throwAt ? 0.4 * smooth(S.pick, throwAt, t) : t < home ? 1 : 1 - smooth(home, put, t));
    }
  }
  landed(s, S) {
    const O = this.owner, at = this.spot(s.x, s.z, _a); this.drop(s.w); s.w = null; s.free = false; s.at.copy(s.rest); s.turn.copy(s.lies);
    sfx.shellLand(); juice.feel('impact-big'); this.quake(s.x, s.z, 1.4); this.dust(s.x, s.z, 9);
    O.fx.impact(_c.copy(at).setY(at.y + 0.02), this.color, 0.045, 16); O.fx.splat(at, LOOK.color('shellwarden-scar', '#3a4150'), S.radius * 0.6, 'dust');
    if (blastHits(at, S.radius, this.P, this.jelly)) this.struck(S.dmg, at, S.knock);
  }
  // what the shell went through since the last frame, on its way home: from where it was to where it is, as wide as its lane
  pass(s, S, gone) {
    if (s.caught) return; _dir.set(s.dx, 0, s.dz); const from = this.spot(s.x + s.dx * s.gone, s.z + s.dz * s.gone, _a);
    if (laneHits(from, _dir, max(0, gone - s.gone), S.width, S.height, this.P, this.jelly)) { s.caught = true; this.struck(S.dragDmg, _c.set(this.P.x - s.dx * 0.1, this.P.y, this.P.z - s.dz * 0.1), S.dragKnock); juice.feel('impact-big'); }
  }

  // ---- Thicket. All eight arms go down into the salt beside her and come up in a ring round you, out to the edge of her ground. Then on every beat one of them comes down across the ring, three places
  // further round each time: it turns with you until lock= of its Warning. Every other one goes for where you are, the ones between for where you are going (angry: two at once, from both sides
  // of you, one of each). Each goes under again and comes up round where you are by then. Then all sink; and all eight come up at once and fall in on the middle of the ring. The way out is between
  // two of them, at the rim. They end in a knot: her opening
  thicketStart(S) {
    const { Q, first } = onBeat(this.owner), up = first(S.dive), way = hash(this.count * 3.7) < 0.5 ? 1 : -1, from = floor(hash(this.count * 5.9) * ARMS), warn = S.warn * Q, angry = this.e.angry; let i = 0;
    const blow = (at, arm, lead, aside, w) => Object.assign(this.blows[i++], { at, born: at - w, arm: ((arm % ARMS) + ARMS) % ARMS, lead, aside, yaw: 0, len: 0, w: null, seen: false, done: false });
    for (let k = 0; k < S.blows; k++) { const at = up + warn + k * Q, arm = from + 3 * way * k; blow(at, arm, k & 1 ? S.ahead : 0, 0, warn); if (angry) blow(at, arm + 4, k & 1 ? 0 : S.ahead, S.aside * way * (k & 2 ? 1 : -1), warn); }
    const last = this.blows[i - 1].at, burst = last + 1.5 * Q, all = burst + S.allWarn * Q; this.singles = i; for (let a = 0; a < ARMS; a++) blow(all, a, 0, 0, S.allWarn * Q); this.planned = i;
    this.when = { up, last, burst, all, x: 0, z: 0, ring: this.toward + PI }; this.hits = 0;
    this.grove.forEach((g, a) => Object.assign(g, { down: 0, up: 0, fall: 0, run: S.reach, bow: 0, face: 0, x: this.x, z: this.z, rise: up - RISE + 0.012 * ((a * 3) % 8), sink: 9e9, put: false, dive: S.dive * 0.42 + 0.02 * ((a * 3) % 8) }));
    const d = S.dive * 0.42, end = all + 0.12;
    this.play('thicket', end, { look: [[0, 1]], y: [[0, 0.085], [d * 0.6, 0.13, 'back'], [d, 0.14], [d + 0.34, 0.058, 'in'], [d + 0.6, 0.07], [last, 0.064], [last + 0.4, 0.095], [all - 0.2, 0.115], [all, 0.05, 'in'], [end, 0.06]], squash: [[0, 0], [d * 0.6, -0.35, 'out'], [d, -0.4], [d + 0.34, 0.5, 'in'], [d + 0.6, 0.25], [last, 0.25], [all - 0.2, -0.35], [all, 0.5, 'in'], [end, 0.4]], puff: [[0, 0], [d, 1.3, 'out'], [d + 0.34, -0.5, 'in'], [d + 0.7, 0.4], [last, 0.2], [all - 0.15, 1.3], [all, -0.5, 'in']],
      wart: [[0, 0.6], [d, 1.2, 'out'], [end, 0.9]], pitch: [[0, 0], [d, 0.14], [d + 0.34, -0.16, 'in'], [d + 0.7, -0.06], [last, -0.06], [all - 0.2, 0.14], [all, -0.2, 'in']], eye: [[0, 1], [d, 1.35, 'out'], [d + 0.34, 0.45, 'in'], [d + 0.6, 0.75], [last, 0.7], [all - 0.2, 1.4], [all, 0.4, 'in']], slit: [[0, 1], [d, 0.4], [end, 0.6]], bagz: [[0, 0], [d, -0.25], [d + 0.34, 0.3, 'in'], [d + 0.8, 0]] });
    sfx.shellRear();
  }
  // where an arm comes up: `at` round (x, z), or nearer, or as little aside of it as it takes to come down right across that, clear of the other arms (`all` at once: each keeps its own side)
  foothold(g, at, x, z, all) {
    const H = this.hoard; let best = -1; g.x = x + sin(at) * RINGS[2]; g.z = z + cos(at) * RINGS[2];
    for (let i = 0; i < (all ? 5 : ASIDE.length); i++) for (const r of RINGS) {
      const q = at + ASIDE[i], X = x + sin(q) * r, Z = z + cos(q) * r; if (hypot(X - this.x, Z - this.z) < 0.25 || hypot(X - H.x, Z - H.z) < H.r + 0.06 || this.steep(X, Z) || this.grove.some((o) => o !== g && o.put && hypot(X - o.x, Z - o.z) < 0.12)) continue;
      const k = min(1, this.fallLen(X, Z, q + PI, r + 0.06) / (r + 0.02)); if (k > best + 0.01) { best = k; g.x = X; g.z = Z; } if (k >= 1) return;
    }
  }
  // is it at the foot of a rock, or on the brink of a drop? (a Warning laid there would run up the one or over the other)
  steep(x, z) { const M = this.model, y = M.ground(x, z); for (let i = 0; i < 6; i++) if (abs(M.ground(x + sin(i * PI / 3) * 0.09, z + cos(i * PI / 3) * 0.09) - y) > STEP) return true; return false; }
  // how far an arm that stands at (x, z) can fall that way: to where the ground leaves it, short of her own body and of her heap
  fallLen(x, z, yaw, most) {
    const dx = sin(yaw), dz = cos(yaw), H = this.hoard, short = (cx, cz, r) => { const X = cx - x, Z = cz - z, on = X * dx + Z * dz, off = abs(X * dz - Z * dx); return on > 0 && off < r ? on - sqrt(r * r - off * off) : 9; };
    return max(0, this.laneLen(yaw, min(most, short(this.x, this.z, 0.18), short(H.x, H.z, H.r + 0.03)), x, z, 0, this.model.ground(x, z)));
  }
  thicket(S) {
    const t = this.t + 1e-7, dt = this.dt, A = this.arms, W = this.when, B = this.blows, G = this.grove, O = this.owner, n = this.planned, v = this.ran; this.halt(dt);
    if (this.now(S.dive * 0.42)) sfx.shellCloak(); if (this.now(S.dive * 0.42 + 0.3)) { sfx.shellDrop(); juice.feel('impact-big'); this.bounce(4); this.quake(this.x, this.z, 1.8); }
    if (this.now(W.burst)) { W.x = this.px + v.x * 0.25; W.z = this.pz + v.z * 0.25; sfx.shellDrop(); juice.feel('impact'); }
    for (let i = 0; i < n; i++) {
      const b = B[i], g = G[b.arm], all = i >= this.singles; if (b.done) continue;
      // unable to come down on you where you will be by then, it goes under and comes up again before its Warning
      if (!b.seen && t >= b.born - SOONER) { b.seen = true; if (!all && g.put && t < g.sink) { const x = this.px + v.x * (SOONER + b.lead) - g.x, z = this.pz + v.z * (SOONER + b.lead) - g.z, d = hypot(x, z), y = atan2(x, z); if (d > S.reach - 0.12 || d < 0.2 || this.fallLen(g.x, g.z, y, d) < d - 0.03) { g.sink = t; g.rise = t + REEL; } } }
      if (t < b.born || !g.put) continue;
      if (!b.w && !all && this.fallLen(g.x, g.z, atan2(this.px - g.x, this.pz - g.z), S.reach) < RINGS[2]) { b.done = true; continue; }   // (boxed in by rock, it stays up: no Warning, no blow)
      if (t < b.at) {
        const k = (t - b.born) / (b.at - b.born);
        if (!b.w || (k < S.lock && !all)) {
          const x = all ? W.x : this.px + v.x * b.lead, z = all ? W.z : this.pz + v.z * b.lead, y = atan2(x - g.x, z - g.z) + (b.aside ? atan2(b.aside, max(0.2, hypot(x - g.x, z - g.z))) : 0); b.yaw = b.w ? b.yaw + clamp(wrap(y - b.yaw), -S.turn * dt, S.turn * dt) : y;
          b.len = max(0.14, this.fallLen(g.x, g.z, b.yaw, all ? hypot(W.x - g.x, W.z - g.z) + 0.08 : S.reach)); b.w ||= this.lane(g.x, g.z, b.yaw, b.len, S.width, S.height); for (const m of b.w) { m.rotation.y = b.yaw; m.scale.z = b.len; }
        }
        this.fill(b.w, k); g.face = b.yaw; g.run = b.len; g.fall = clamp((t - b.at + FALL) / FALL, 0, 1); this.hot(b.arm, smooth(0, 1, k)); continue;
      }
      this.drop(b.w); b.w = null; b.done = true; g.fall = 1;
      const dx = sin(b.yaw), dz = cos(b.yaw), last = i === n - 1;
      if (!all || last) { sfx.shellSlam(all ? 1 : 0.7 + 0.2 * hash(i + this.clock)); juice.feel(all ? 'impact-big' : 'hit-big'); this.bounce(all ? 5 : 1.6); }
      for (const k of [0.3, 0.65, 1]) { const x = g.x + dx * b.len * k, z = g.z + dz * b.len * k; this.press(x, z, S.width * 0.5); this.dust(x, z, 2); for (const side of [1, -1]) this.streak(this.spot(x, z, _c, 0.012), dz * side * 0.6 + dx * 0.2, -dx * side * 0.6 + dz * 0.2); }
      O.fx.impact(this.spot(g.x + dx * b.len * 0.9, g.z + dz * b.len * 0.9, _c, 0.014), this.color, 0.024, 7); this.quake(g.x + dx * b.len * 0.6, g.z + dz * b.len * 0.6, 0.8);
      this.heave(dx, dz, 0.5);
      _dir.set(dx, 0, dz); const from = this.spot(g.x, g.z, _a); from.y = min(from.y, this.P.y + 0.03);
      if (this.gap <= 0 && laneHits(from, _dir, b.len, S.width, S.height, this.P, this.jelly)) { this.gap = S.gap; this.hits++; const side = (this.px - g.x) * dz - (this.pz - g.z) * dx < 0 ? -1 : 1; this.struck(all ? S.allDmg : S.dmg, _c.copy(this.P).add(_w.set(-dz * side - dx * 0.3, 0, dx * side - dz * 0.3).multiplyScalar(0.1)), S.knock); juice.feel('impact-big'); }
      if (!all) { g.sink = b.at + S.lie; g.rise = 9e9; for (let j = i + 1; j < this.singles; j++) if (B[j].arm === b.arm) { g.rise = g.sink + REEL + 0.12; break; } }
    }
    if (this.now(W.last + 0.25)) for (const g of G) { g.sink = min(g.sink, t); g.rise = 9e9; }
    if (this.now(W.burst - 0.12)) for (const g of G) g.rise = W.burst;
    for (let a = 0; a < ARMS; a++) this.stem(a, G[a], S, t);
    return this.t >= this.secs;
  }
  // one arm of it: into the ground, up where it is wanted, and back
  stem(a, g, S, t) {
    g.down = smooth(g.dive, g.dive + 0.3, t);
    if (t >= g.dive && t - this.dt < g.dive + 1e-7) { const y = this.yaw + azimuth(a); this.dust(this.x + sin(y) * 0.17, this.z + cos(y) * 0.17, 4); if (this.near) sfx.shellStep(0.4); }
    if (t >= g.sink && g.put) { g.up = 1 - smooth(g.sink, g.sink + REEL, t); if (g.up <= 0) { g.put = false; g.fall = 0; g.sink = 9e9; this.hot(a, 0); this.dust(g.x, g.z, 2); } }
    else if (t >= g.rise) {
      if (!g.put) {                                                    // where: its own place in the ring, round where you will be when its Warning shows
        const W = this.when, last = t >= W.burst, x = last ? W.x : this.px + this.ran.x * SOONER, z = last ? W.z : this.pz + this.ran.z * SOONER; this.foothold(g, W.ring + a * SEG, x, z, last); g.put = true; g.sink = 9e9; g.face = atan2(x - g.x, z - g.z); g.fall = 0;
        this.quake(g.x, g.z, 0.9); this.dust(g.x, g.z, 6); if (this.near) sfx.shellFree();
        for (let i = 1; i < 5; i++) this.dust(mix(this.x, g.x, i / 5), mix(this.z, g.z, i / 5), 1);   // (the salt jumps along the way it came)
      }
      const u = clamp((t - g.rise) / RISE, 0, 1); g.up = EASE.back(u);
    }
    // it bends out of your way
    const X = g.x - this.px, Z = g.z - this.pz, d = hypot(X, Z) || 1; g.bow = g.put ? 1.6 * smooth(0.13, 0.04, d) : 0; g.bx = X / d; g.bz = Z / d;
    if (t > 0.03 * ((a * 3) % 8)) this.arms.burrow(a, g);
  }
  // the knot they end in: she hauls at it, and at last they slip apart and come home
  untie(s) { const t = this.t; if (t > s - 0.42) { this.knot = false; this.arms.loose(); return; } let pull = 0; for (const q of tugs(s)) pull += smooth(q - 0.14, q + 0.02, t) * smooth(q + 0.24, q + 0.06, t); this.grove.forEach((g, a) => { g.up = 1 - 0.14 * pull * (0.6 + 0.4 * (a & 1)); g.bow = 0; this.arms.burrow(a, g); }); }

  // ---- Rope. One arm (`hands`; angry, a second across from it) laid flat, and she turns on the spot with it. `way` round, by `turn`: how many times round it has been, 0 where you were as it
  // came down. `keys` say when, in beats from there, it is where: it passes you at whole turns (angry: at half turns, one arm and then the other), each time sooner than the last, but never
  // under back= or angryHalf= beats apart, so that no jump over one comes down on the next
  ropeStart(S) {
    const { Q, first } = onBeat(this.owner), angry = this.e.angry, down = first(S.warn * Q), way = hash(this.count * 3.7) < 0.5 ? 1 : -1, K = [[0, -S.from], [0.6, -S.from], [S.first, 0]], passes = [S.first];
    for (let i = 1, at = S.first; i <= (angry ? S.angryHalves : S.rounds); i++) { at += angry ? S.angryHalf : S.round - (i - 1) * S.faster; K.push([at, angry ? i / 2 : i]); passes.push(at); }
    const [last, far] = K[K.length - 1]; K.push([last + S.back * 0.45, far + S.over], [last + S.back, far], [last + S.back + S.settle, far - 0.22]); passes.push(last + S.back);
    const a = way > 0 ? 7 : 0, over = (last + S.back + 0.45) * Q + down, hand = (arm, off, falls) => ({ arm, off, falls, w: null, lead: null, len: S.reach, was: null, caught: false }), end = down + (last + S.back + S.settle) * Q;
    this.hands = [hand(a, 0, down), ...(angry ? [hand((a + 4) % ARMS, 0.5, down + (S.first + S.joins) * Q)] : [])]; this.when = { Q, down, way, K, passes: passes.map((b) => down + b * Q), over, yaw0: this.yaw, base: this.toward, a };
    const d = down, turnAt = down + (last + S.back * 0.45) * Q;
    this.play('rope', end, { look: [[0, 1]], y: [[0, 0.085], [d * 0.35, 0.062], [d - 0.24, 0.125, 'out'], [d, 0.052, 'in'], [d + 0.25, 0.066], [turnAt, 0.058], [over, 0.07], [end, 0.085]], squash: [[0, 0], [d * 0.35, 0.35], [d - 0.24, -0.4, 'out'], [d, 0.45, 'in'], [d + 0.3, 0.12], [turnAt - 0.3, 0.05], [turnAt, 0.35], [turnAt + 0.3, 0.05], [over, 0.15], [end, 0]], puff: [[0, 0], [d * 0.35, -0.4], [d - 0.24, 1.2, 'out'], [d + 0.05, -0.5, 'in'], [d + Q * 2, 0.5], [turnAt, 0.9], [over, -0.4], [end, 0]],
      wart: [[0, 0.6], [d - 0.2, 1.15], [d + 0.3, 0.8], [turnAt, 1.1], [end, 0.6]], eye: [[0, 1], [d * 0.4, 0.5], [d - 0.24, 1.35, 'out'], [d, 0.5, 'in'], [d + 0.3, 1.1], [turnAt, 0.6], [over, 1.2], [end, 1]], slit: [[0, 1], [d, 0.5], [end, 1]], web: [[0, 0], [d, 0.35], [over, 0.25], [end, 0]], pitch: [[0, 0], [d - 0.24, 0.16], [d, -0.14, 'in'], [d + 0.3, 0], [end, 0]], shake: [[turnAt - 0.25, 0], [turnAt, 0.35], [turnAt + 0.2, 0]] });
    sfx.shellRear();
  }
  wedgeGeo() { return this.wedge ||= new THREE.RingGeometry(0.16, 1, 14, 7, -LEAD, 2 * LEAD).rotateX(-PI / 2).rotateY(-PI / 2); }
  // how long her arm can lie that way: to where the ground leaves it, or to her heap
  handLen(yaw, most) { const H = this.hoard, dx = H.x - this.x, dz = H.z - this.z, d = hypot(dx, dz), side = abs(d * sin(yaw - atan2(dx, dz))), on = cos(yaw - atan2(dx, dz)) > 0 && side < H.r + 0.03; return min(this.laneLen(yaw, most), on ? max(0.16, d * cos(yaw - atan2(dx, dz)) - sqrt((H.r + 0.03) ** 2 - side * side)) : most); }
  rope(S) {
    const t = this.t + 1e-7, dt = this.dt, W = this.when, { Q, down, way, over, a } = W, A = this.arms, turn = t < down ? -S.from : read(W.K, (t - down) / Q);
    // to near= m from you, closing in or backing off, as you go; then all but still, creeping after you
    if (t < down - S.lock - 0.15) { const v = clamp((this.far - S.near) * 6, -1, 1) * S.speed; this.creep(sin(this.toward) * v, cos(this.toward) * v, dt); } else if (t > down && t < over && this.far > S.near) this.creep(sin(this.toward) * S.press, cos(this.toward) * S.press, dt); else this.halt(dt);
    if (t < down - S.lock) W.base = this.toward; else if (!W.locked) { W.locked = true; const edge = Math.asin(min(1, (S.width / 2 + this.jelly.radius) / max(this.far, 0.1))) / TAU, n = W.passes.length; for (let i = 0; i < n; i++) W.K[i + (i === n - 1 ? 3 : 2)][1] += i === n - 1 ? edge : -edge; }   // (its near side is at you on the beat, not its middle)
    // out of its way altogether is no way out: she throws a shell there, and creeps after you
    if (t > down && t < over - 2 && this.far > S.reach + 0.05 && !this.flings.some((s) => s.on && s.t < S.apart)) this.fling(this.e.def.skills.shell, this.tossed = (this.tossed | 0) + 1 & 1, -dt);
    // she turns with it, and first, winding up, the other way: turned from you, the arm behind her
    const hand = W.base + way * turn * TAU, body = hand - azimuth(a); let yaw = body;
    if (t < down) { const back = ((way * (W.yaw0 - body)) % TAU + TAU) % TAU; yaw = body + way * (back > 5 ? back - TAU : back) * (1 - smooth(down * 0.12, down - 0.3, t)); }
    const was = this.yaw; this.yaw = yaw; this.turns = true; this.spin = dt > 0 ? clamp(wrap(yaw - was) / dt, -3, 3) : 0;
    if (this.now(down * 0.55)) sfx.shellCloak();
    for (const h of this.hands) {
      const g = this.yaw + azimuth(h.arm), from = h.off ? h.falls - S.joinTell * Q : 0.12, k = clamp((t - h.falls + SLAM) / SLAM, 0, 1), dx = sin(g), dz = cos(g); if (t < from) continue;
      if (t > over) { if (h.w) { this.drop([...h.w, h.lead]); h.w = h.lead = null; sfx.shellFree(); this.quake(this.x + dx * 0.3, this.z + dz * 0.3, 0.7); } A.loose(h.arm); this.hot(h.arm, 0); continue; }
      const len = this.handLen(t < h.falls ? body + azimuth(h.arm) : g, S.reach); h.len += clamp(len - h.len, -4 * dt, 1.2 * dt); if (h.len > len + 0.04 || t < h.falls - SLAM) h.len = len;
      // its Warning: where it comes down, filling till it does, and then under it as it goes
      const wy = t < h.falls && !h.off ? body + azimuth(h.arm) : g, x = this.x + sin(wy) * INNER, z = this.z + cos(wy) * INNER, long = h.len - INNER; h.w ||= this.lane(x, z, wy, long, S.width, S.height);
      this.place(h.w, x, z); for (const m of h.w) { m.rotation.y = wy; m.scale.z = long; } this.fill(h.w, (t - from) / (h.falls - from));
      // the arm itself: up and coiled, then down on the salt, then dragged round over it
      if (k > 0) A.slam(h.arm, g, h.len + 0.015, k * FLAT, NOW); else { const u = smooth(from, from + 0.5, t); _o.lean = g; _o.curl = mix(1.1, -0.3, smooth(h.falls - 0.7, h.falls - SLAM, t)); _o.out = 0.3 * (1 - u); _o.secs = 0.2; A.raise(h.arm, u, _o); _o.out = 0; _o.secs = 1e-3; }
      this.hot(h.arm, t < h.falls ? smooth(from, h.falls, t) : 1);
      // and where it is going: a paler wedge before it (behind it as it stops: there it goes next)
      if (t >= h.falls) { const u = read(W.K, (t - down) / Q + 0.35) < turn ? -1 : 1, at = this.spot(this.x, this.z, _w, 0.003); h.lead ||= this.owner.mark(this.e, this.wedgeGeo(), this.tele('wedge', LEAD), at, _a.setScalar(1)); h.lead.position.copy(at); h.lead.scale.set(h.len, 1, h.len); h.lead.rotation.y = g + way * u * LEAD; h.lead.material.opacity = 0.55 * smooth(h.falls, h.falls + 0.25, t); }
      this.heave(dx, dz, t < h.falls ? 0.3 * blow(t - h.falls) : 0.2);
      if (this.now(h.falls)) { sfx.shellDrop(); juice.feel('impact-big'); this.bounce(4); this.quake(this.x + dx * 0.35, this.z + dz * 0.35, 1.8); for (let i = 1; i < 6; i++) this.dust(this.x + dx * h.len * i / 5.5, this.z + dz * h.len * i / 5.5, 3); h.was = g; }
      if (h.was === null) continue;
      // what it goes through since the last frame; each time it comes round it can hit you once
      const P = this.P, d = max(this.far, 0.05), wide = Math.asin(min(1, S.width / 2 / d)), step = wrap(g - h.was), go = step < 0 ? -1 : 1, off = abs(wrap(this.toward - g)); if (off > 0.6) h.caught = false;
      if (!h.caught && arcHits(_c.set(this.home.x + this.x, this.jungle.land.at(P.x, P.z), this.home.z + this.z), INNER, h.len, h.was - go * wide, g + go * wide, S.height, P, this.jelly)) {
        h.caught = true; this.struck(S.dmg, _c.copy(P).sub(_w.set(dx * 0.08 + dz * go * 0.05, 0, dz * 0.08 - dx * go * 0.05)), S.knock); juice.feel('impact-big');
      }
      h.was = g;
      // salt and water thrown off its leading side, and the ground it has gone over
      if (abs(step) > 1e-4) { const r = h.len * (0.25 + 0.75 * Math.random()), X = this.x + dx * r, Z = this.z + dz * r, sx = dz * go, sz = -dx * go; if (Math.random() < 45 * dt) this.streak(this.spot(X + sx * 0.03, Z + sz * 0.03, _c, 0.02), sx * 0.8, sz * 0.8, 0.013); if (Math.random() < 22 * dt) this.dust(X, Z, 2); this.press(X, Z, 0.05); }
    }
    for (const at of W.passes) { if (this.now(at - 0.4)) sfx.shellDrag(0.4); if (this.now(at)) { juice.feel('hit'); this.bounce(1); } }
    return this.t >= this.secs;
  }

  // ---- beaten: she isn't broken, she's well
  beaten() { this.clearPrints(); this.unfeel(); this.still(); this.healed = true; this.vx = this.vz = 0; this.arms.loose(); this.play('heal', HEAL.secs, HEAL.keys); }
  // for the rest of the run (elites.js decor): she lives on her high ground (shellwarden-life.js)
  after(dt, P, quiet) {
    this.sx = this.sz = 0; this.eyeOn = null; this.turns = false;
    this.dt = dt; this.t += dt; this.clock += dt; this.quiet = quiet; this.P = P; this.jelly ||= { height: 0.1 };
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z; this.toward = atan2(this.px - this.x, this.pz - this.z); this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2.2; const yaw0 = this.yaw;
    this.show = this.move === 'heal' || this.far < (this.show ? 1.25 : 1) ? 1 : 0;   // up close her fight view stays, or her head is off the top of the screen (elites.js)
    if (this.move === 'heal') {
      const t = this.t, A = this.arms; this.halt(dt);
      this.line = t < HEAL.rise[0] ? -1 : mix(-0.05, 1.12, clamp((t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]), 0, 1)); this.shells.sick = 1 - smooth(HEAL.rise[0], HEAL.rise[1], t);
      if (t < HEAL.up) for (let a = 0; a < ARMS; a++) A.slam(a, this.yaw + azimuth(a) + 0.22 * sin(a * 2.3), 0.4 + 0.05 * sin(a * 1.7), smooth(0, 0.55 + 0.04 * a, t), NOW);   // (they go down where they will, and lie)
      if (this.now(0.5)) { this.quake(this.x, this.z, 1); this.dust(this.x, this.z, 6); }
      if (this.now(HEAL.rise[1])) { this.sick = 0; this.line = -1; this.quake(this.x, this.z, 1.6); }
      if (this.now(HEAL.up)) A.loose();
      if (this.now(HEAL.call)) this.say('well');
      { const k = smooth(4.9, 5.5, t) * smooth(6.6, 6.1, t); if (k > 0) { _o.lean = this.yaw + azimuth(0) * 0.6; _o.curl = 0.5 + 0.5 * sin(t * 4); _o.out = 0.5; A.raise(0, k, _o); _o.out = 0; if (t < 6.2) this.eyeOn = this.yaw + azimuth(0) * 0.9; } else if (t > 6.6 && t - dt <= 6.6) A.loose(0); }   // (up again, she lifts an arm and looks it over: her own skin)
      if (t > HEAL.up) this.turnTo(this.toward, 2, dt);
      if (t >= HEAL.secs) { this.play('stand', 9e9, WELL); this.life.start(P); }
    } else this.life.update(dt, P, quiet);
    if (!this.turns) this.still();
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - exp(-10 * dt)); this.kin.update(dt); this.draw(dt, this.toward);
  }

  // ---- what she's doing now, onto her arms and the model
  // her arms all at once, as the move's own channels say; let go when none does
  gather() {
    const O = this.pose, A = this.arms, on = max(O.tuck, O.spread, O.stuck) > 0.02;
    if (on) { if (O.stuck >= O.tuck && O.stuck >= O.spread) A.stuck(O.stuck, SOON); else if (O.spread >= O.tuck) A.spread(O.spread, O.droop, WIDE); else A.tuck(O.tuck, SOON); } else if (this.held) A.loose();
    this.held = on;
  }
  stance() {
    const B = this.base, O = this.pose; for (let i = 0; i < CH.length; i++) O[CH[i]] = B[CH[i]]; O.x = this.x; O.z = this.z; O.yaw = this.yaw; O.y += this.up;
    const M = this.model.pose; for (const q in REST) M[q] = O[q];
  }
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0 : 1;
    for (let i = 0; i < CH.length; i++) { const q = CH[i], v = K[q] ? read(K[q], t) : STAND[q]; B[q] = this.from[q] + (v - this.from[q]) * k; O[q] = B[q]; }
    if (K.rage) this.rage = min(this.rage, read(K.rage, t));
    { let y = M.ground(this.x, this.z); for (let i = 0; i < 4; i++) y += M.ground(this.x + sin(i * PI / 2) * 0.08, this.z + cos(i * PI / 2) * 0.08); this.up += (y / 5 - this.up) * (1 - exp(-9 * dt)); }   // the ground under her
    // she is never still: her mantle sways, her warts rise and sink, she leans the way she goes and into a turn
    if (this.move === 'stand') { O.bagx += 0.12 * sin(c * 0.9) * calm; O.puff += 0.25 * sin(c * 1.3); O.wart += 0.18 * sin(c * 0.6) + 0.12 * sin(c * 1.9); O.y += 0.006 * sin(c * 1.1); O.slit += 0.25 * sin(c * 0.5); }
    if (this.healed && this.move !== 'heal') { O.leanx += 0.07 * sin(c * 0.7 + 2 * sin(c * 0.29)) * calm; O.leanz += 0.05 * sin(c * 0.9) * calm; }
    { const s = sin(this.yaw), z = cos(this.yaw), ahead = this.vx * s + this.vz * z, side = this.vx * z - this.vz * s; O.pitch -= 0.5 * ahead * calm; O.roll += 0.5 * side * calm; O.bagz -= 0.7 * ahead; O.bagx -= 0.7 * side + clamp(this.turning, -3, 3) * 0.06;
      // her weight, thrown about: most of it in her neck, the rest tips all of her
      const f = clamp(this.sx * s + this.sz * z, -0.6, 0.6) * calm, l = clamp(this.sx * z - this.sz * s, -0.6, 0.6) * calm; O.leanz += 1.5 * f + 0.5 * ahead * calm; O.leanx += 1.5 * l + 0.5 * side * calm; O.pitch -= 0.4 * f; O.roll -= 0.4 * l; }
    { const k = calm * SHIFT[this.move === 'reach' ? 'reach' : FIXED.has(this.move) ? 'none' : 'all']; O.x = this.over[0].to(this.sx * k, dt); O.z = this.over[1].to(this.sz * k, dt); }   // (and she slides over arms that stay where they hold)
    this.kick *= exp(-7 * dt); this.pull += (this.kick - this.pull) * (1 - exp(-20 * dt)); O.y -= 0.012 * this.pull * calm;
    this.jigV += (-150 * this.jig - 10 * this.jigV) * min(dt, 0.04); this.jig += this.jigV * min(dt, 0.04); O.squash += clamp(this.jig * 0.06, -0.3, 0.3) * calm;
    const alive = e?.dead ? 0 : 1, pop = alive * (e?.hitPop || 0); O.roll += alive * (e?.flinch || 0) * 0.35; O.pitch += alive * (e?.tilt || 0) * 0.3; O.squash += pop * 0.25; O.eye *= 1 - pop * 0.6; O.wart += pop * 0.4; O.blanch = max(O.blanch, pop * 0.35);
    if (pop > 0.6 && this.hurtAt < c - 0.25 && this.near) { this.hurtAt = c; sfx.shellHurt(); this.wince = 1;
      const a = toward + PI - this.yaw, F = this.flow; F.leanx.v += 2.4 * sin(a) * calm; F.leanz.v += 2.4 * cos(a) * calm; F.twist.v += 3 * (hash(c) - 0.5) * calm; F.squash.v += 5 * calm; }   // (it knocks her head back, away from you)
    this.voice += dt; if (this.voice < 1) O.puff += 0.8 * sin(this.voice * 11) * (1 - this.voice);
    // what she looks at: her eyes jump there and stay a while, her head comes round after them, and the rest of her last
    const F = this.flow, look = (this.eyeOn ?? toward) - this.yaw, want = clamp(wrap(look), -1.25, 1.25) * O.look, high = (this.P ? this.P.y + (this.jelly?.height || 0.1) * 0.5 : this.home.y) - M.eyeAt.y;
    if ((this.aimAt -= dt) <= 0 || abs(want - this.aim) > 0.16) { this.aim = want; this.aimAt = 0.12 + 0.25 * hash(c); }
    this.gazeX += (this.aim - this.gazeX) * (1 - exp(-26 * dt)); this.gazeY += (clamp(atan2(high, max(0.1, this.far || 1)), -0.5, 0.5) * O.look - this.gazeY) * (1 - exp(-8 * dt)); O.twist += 0.6 * clamp(want + O.lookx, -1.1, 1.1); O.y += this.up;
    // nothing of her takes up what it is told all at once
    for (const q of SOFT) { const G = F[q]; O[q] = G.to(O[q], dt); }
    O.lookx += this.gazeX - O.twist; O.looky += this.gazeY + 0.5 * O.leanz;
    this.wince *= exp(-7 * dt); O.eye *= 1 - 0.75 * this.wince; { const w = this.blink -= dt; if (w < 0.17) { O.eye = min(O.eye, max(0, mix(O.eye, -0.1, w > 0.11 ? (0.17 - w) / 0.06 : max(0, w) / 0.11))); if (w <= 0) this.blink = hash(c * 1.9) < 0.22 ? 0.26 : 1.4 + 3.4 * hash(c * 2.3); } }
    O.x += this.x; O.z += this.z; O.yaw = this.yaw; for (const q in REST) M.pose[q] = O[q];
    this.gather(); this.arms.rate = this.move === 'asleep' ? 0.15 : this.healed ? 0.7 : e?.angry ? 1.4 : 1;
    M.sick = this.sick; M.line = this.line; M.hope = this.healed ? (this.move === 'heal' ? smooth(HEAL.rise[0], HEAL.rise[1] + 0.4, t) : 1) : 0; M.rage = this.healed && this.move !== 'heal' ? 0 : this.rage; M.uniforms.uFlash.value = pop * LOOK.num('shellwarden-flash', 0.14);
    if (this.owner?.unseen(e)) return; this.owed += dt; if (this.far > 2.6 && e?.state !== 'windup' && ++this.skip % 4) return;
    this.arms.update(this.owed); M.update(this.owed); this.shells.update(this.owed); this.owed = 0;
  }
}
const WELL = { wart: [[0, 0.15]], slit: [[0, 1.2]] };                    // how she stands, once well
const OUT = ['reach', 'thicket', 'rope'], FAR = ['shell', 'rope'], MID = ['rope', 'shell', 'reach'], CLOSE = ['reach', 'rope', 'shell'], UNDER = ['rope', 'reach', 'shell'];
// the Warning at the end of an arm's lane, where its ripple rises: a piece of a ring as wide as that arm's share of the way round, radius 1 at the arm's tip. (uv as a strip's: it fills outward, its two ends outlined as thin as its long edges)
let CRESCENT = null;
function crescentGeo() {
  if (CRESCENT) return CRESCENT;
  const at = [], uv = [], ix = [], across = [0, 0.02, 0.04, ...Array.from({ length: 13 }, (_, i) => 0.1 + i / 12 * 0.8), 0.96, 0.98, 1], m = 5;
  across.forEach((q, i) => { const a = (q * 2 - 1) * SEG * 0.47, e = min(q, 1 - q), v = e < 0.04 ? e * 3 : 0.12 + (e - 0.04) * 0.38 / 0.46; for (let j = 0; j <= m; j++) { const r = 0.98 + (CRESCENT_OUT - 0.98) * j / m; at.push(sin(a) * r, 0, cos(a) * r); uv.push(q < 0.5 ? v : 1 - v, 1 - j / m); if (i && j) { const k = i * (m + 1) + j; ix.push(k - m - 2, k - 1, k, k - m - 2, k, k - m - 1); } } });
  CRESCENT = new THREE.BufferGeometry(); CRESCENT.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); CRESCENT.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); CRESCENT.setIndex(ix); CRESCENT.computeVertexNormals(); return CRESCENT;
}
