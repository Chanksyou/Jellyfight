// The Nightmantle's fight: the Morrowstrand's manta ray (its body: src/nightmantle-model.js; what it does to the sand: src/nightmantle-sand.js; its numbers: content/elites.kdl;
// once it is well: src/nightmantle-life.js).
//
// It was afraid of the light, so it ate it. It swims in its dune as in the sea, and the sand closes over it. You always know where it is: the sand lifts over its back, and where it
// is going to strike the ground says so first. The light in its gills goes out just before it does.
//   furrow     it comes at you under the sand and cuts two furrows with its wingtips, one of them through you. Stay between them, or jump one
//   fold       the sand sinks in its own shape under you: it comes up and shuts its wings like a book. Out past its head or its tail, never past a wing
//   breach     it leaps, hangs, and falls flat; its shadow and the circle close together. One low wave of sand runs out from there: jump it.
//              Miss, and it lies stranded for strand= s: your moment. Bring it down under the crest, and the slide it starts buries it too (buried= s)
//   undertow   it shuts you in: it swims round and round you, half out of the dune, and the sand stands up behind it in a wall you can't jump, that closes in as the middle drains away. The one
//              way out is ahead of its jaws, and it goes round with it. Still inside when the wall falls, and it comes up through the middle, mouth first. Hurt, it turns about half way
//   nightfall  seven stars light on its back and fall at you, one after another, each to where you are then. This is what finds you far off
//   constellation  five stars come down round you, light runs from each to the next, and the shape they make goes up, far over any jump. Out over the nearest side of it, twice
//   daybreak   only when it is hurt: it rears up, the light runs along its gills into its throat, and it pours the dawn out over the sand from one side of you to the other and back.
//              Out of the wedge, or over it as it comes by
// It strikes where you are going, and every other blow of a string where you are (`ahead`): run on in a circle and you run into it. It opens with the undertow and comes back to it every sixth time, never does the same twice
// running, and every third is the breach. Under angry= of its Health it doesn't dive to strike any more: it skims the ground, its shadow is what warns you, it cuts three
// times, folds three times, draws three constellations and leaps three times running, the last wave has a second behind it, half its stars go where you are going, and with every wound more of the dawn gets out, so the fight goes from night to morning as it gets harder.
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over FLY, blended in from whatever it was doing. What they ask for its body then follows on
// springs (FLOW), and its wings and tail come later still (the model bends them along where they have been). Between moves it never stops: it flies round you, its head turned
// to you on its neck and level while its body beats, and opens its jaws at you now and then. `digs`: it is on its way into the sand; at any other time nothing of it can go in (firm).
import * as THREE from 'three';
import { NightmantleModel, REST, STARS, front, back } from './nightmantle-model.js';
import { NightmantleSand } from './nightmantle-sand.js';
import { SlapRipples } from './shellwarden-ripples.js';
import { smooth } from './barrowback-model.js';
import { read } from './barrowback.js';
import { onBeat } from './on-beat.js';
import { TeleMaterial, hostile, laneHits, coneHits, blastHits, plateGeometry, shotTarget } from './vfx.js';
import { PLAY } from './jungle-land.js';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { juice } from './juice.js';
import { IS_TOUCH } from './touch.js';
import { Life } from './nightmantle-life.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, asin, abs, PI, max, min, exp, random } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a));
export const FLY = { ...REST, flap: 0.1, amp: 0.5, rate: 0.72, sand: 0 }, CH = Object.keys(FLY);      // flap: what its wings beat about; amp, rate: how wide and how often (rad, a second); sand: how high it lifts the sand it is under (m)
export const ROAM = 0.8, KEEP = 0.28, SPEED = 0.5;                         // how far from the middle of its ground it goes; how far from you it flies round you (m), and how fast (m/s)
const AHEAD = [[0, 0], [0.08, 0], [0.16, 0], [0.16, 0.1], [0.16, -0.1], [0.38, 0], [0.62, 0], ...[0.2, 0.4].flatMap((w) => [[0, w], [0, -w], [0.3, w], [0.3, -w]])];      // where it looks for a bank to rise over: how far on, how far to the side (m)
const UNDER = -0.13, DISH = [1.2, 1.14];                                   // how deep it swims (m); how much wider and longer than itself the ground it folds over is
// how its body follows what it is told, channel by channel: how fast (Hz), how damped (under 1 it swings past and settles), how much it leads
const FLOW = { y: [2.6, 0.62, 1.4], pitch: [2.2, 0.5, 1.3], roll: [1.7, 0.45, 1], flap: [2.4, 0.42, 1.2], curl: [1.9, 0.4, 1], asym: [1.8, 0.4, 1], arch: [2.4, 0.42, 1.2], mouth: [3.4, 0.6, 1.2], lobe: [2.6, 0.45, 1.1], ty: [2.4, 0.4, 1.2], tl: [2.0, 0.4, 1], bend: [1.7, 0.5, 1.2], nod: [2.0, 0.5, 1.2], scowl: [3, 0.7, 1.2], bristle: [3.6, 0.3, 1.3] }, FLOWS = Object.keys(FLOW);
// the constellation, 1 across from its middle to its furthest star; +z is the way you are from it: a side, never a star, lies straight ahead of you
const SIGN = [[0.6, 0.76], [0.93, -0.27], [0.02, -1], [-0.97, -0.2], [-0.55, 0.8]], STARFALL = 0.32, APART = 0.04, BURNS = 0.5;      // how long a star falls, how long after the last the next lands, how long what goes up burns (s)
const LEAD = 0.6;                                                          // how far ahead of you it ever aims (m)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3(), _dir = new THREE.Vector3(), _pull = new THREE.Vector3(), _i = { x: 0, z: 0 }, _t = { x: 0, z: 0 };

// ------------------------------------------------------------------ what it does besides its attacks
// asleep in the top of its dune, the sand half over it, its gills opening on each breath
const ASLEEP = { y: [[0, 0.012]], lie: [[0, 1]], amp: [[0, 0]], flap: [[0, 0]], curl: [[0, 0]], mouth: [[0, 0], [1.6, 0.1], [3.2, 0]], lobe: [[0, 0.9]], dawn: [[0, 0.1], [1.7, 0.55], [3.4, 0.1]], right: [[0, 0]], left: [[0, 0]], pitch: [[0, 0]], tl: [[0, 0]] };
// waking: one eye, the other; its horns unroll; it lifts one wing, then the other, sand running off them, and goes up on a single stroke
const WAKE = { secs: 2.6, call: 0.9, off: 1.55, keys: { lie: [[0, 1], [1.2, 1], [1.7, 0]], right: [[0.05, 0], [0.3, 1, 'out']], left: [[0.3, 0], [0.55, 1, 'out']], lobe: [[0.3, 0.9], [0.9, -0.15, 'back'], [2, 0.3]], y: [[0, 0.012], [0.9, 0.03], [1.5, 0.022], [1.95, 0.24, 'out'], [2.6, 0.16]],
  asym: [[0.4, 0], [0.75, 0.35, 'out'], [1.1, -0.3], [1.45, 0]], flap: [[0.4, 0], [0.8, 0.25], [1.2, 0.3], [1.5, 0.95, 'out'], [1.85, -0.55], [2.3, 0.1]], amp: [[0, 0], [2.0, 0], [2.6, 0.42]], pitch: [[0.8, 0], [1.1, 0.12], [1.5, 0.05], [1.8, 0.35, 'out'], [2.6, 0.04]],
  mouth: [[0.7, 0], [1.0, 0.85, 'out'], [1.6, 0.6], [2.3, 0.12]], dawn: [[0, 0.2], [1.0, 1.7, 'out'], [1.7, 1], [2.6, 0.6]], arch: [[0.6, 0], [1.0, 0.8, 'out'], [1.7, -0.3], [2.3, 0]], curl: [[0, 0], [1.5, -0.2], [1.9, 0.7], [2.5, 0.3]], ty: [[0.5, 0], [1.1, 0.5], [1.7, -0.3], [2.4, 0]], sand: [[0, 0]] } };
// torn: it curls in on what it swallowed, and it bursts out along every scar
const TORN = { secs: 2.3, cry: 0.85, keys: { y: [[0, 0.16], [0.6, 0.11], [0.95, 0.27, 'out'], [1.8, 0.24], [2.3, 0.17]], pitch: [[0, 0], [0.6, -0.35], [0.95, 0.85, 'back'], [1.7, 0.7], [2.3, 0.05]], arch: [[0, 0], [0.6, -1.4], [0.95, 1.8, 'out'], [1.7, 1.1], [2.3, 0]], flap: [[0, 0.1], [0.6, -0.95], [0.95, 0.85, 'back'], [1.7, 0.6], [2.1, -0.2], [2.3, 0.1]],
  amp: [[0, 0.3], [0.5, 0], [1.0, 0.07], [1.7, 0.07], [2.3, 0.45]], rate: [[0, 0.6], [0.9, 9], [1.6, 9], [1.8, 0.8]], curl: [[0, 0.3], [0.6, -0.6], [1.0, 0.8], [2.3, 0.3]], lobe: [[0, 0.3], [0.6, 1.1], [0.95, -0.5, 'back'], [2.1, 0.3]], mouth: [[0, 0.1], [0.6, 0], [0.9, 1.25, 'out'], [1.7, 1.1], [2.2, 0.15]],
  dawn: [[0, 0.6], [0.65, 0.05], [0.95, 2.6, 'out'], [1.7, 2.0], [2.3, 1]], right: [[0.3, 1], [0.5, 0], [0.8, 0], [0.95, 1.1]], left: [[0.3, 1], [0.5, 0], [0.8, 0], [0.95, 1.1]], ty: [[0.5, 0], [0.9, -0.7, 'out'], [1.4, 0.5], [2.2, 0]] } };
// stranded: flat on the sand; it tries its wings, first one, then both, and gets off at the end
const stranded = (s) => ({ lie: [[0, 1], [s - 0.55, 1], [s - 0.15, 0]], y: [[0, 0.014], [s - 0.6, 0.014], [s - 0.4, 0.004], [s, 0.17, 'out']], amp: [[0, 0]], pitch: [[0, -0.02], [s * 0.35, 0.02], [s * 0.45, 0.1], [s * 0.55, 0], [s - 0.5, -0.05], [s - 0.2, 0.3, 'out'], [s, 0.05]], arch: [[0, -0.2], [0.3, 0.3], [s * 0.45, 0.9], [s * 0.6, 0], [s - 0.5, -0.4], [s - 0.2, 0.6], [s, 0]],
  asym: [[0, 0], [s * 0.18, 0.4, 'out'], [s * 0.3, -0.05], [s * 0.42, -0.42, 'out'], [s * 0.55, 0]], flap: [[0, 0.3], [0.12, -0.06, 'out'], [s * 0.18, 0.2], [s * 0.3, 0], [s * 0.42, 0.22], [s * 0.55, 0], [s * 0.64, 0.32, 'out'], [s * 0.72, 0], [s - 0.42, 0.85, 'out'], [s - 0.12, -0.5], [s, 0]], curl: [[0, 0.4], [0.2, 0], [s - 0.4, 0.1], [s, 0.5]],
  mouth: [[0, 0.7], [0.4, 0.3], [s * 0.45, 0.65], [s * 0.6, 0.3], [s * 0.8, 0.6], [s, 0.15]], lobe: [[0, 0.9], [0.5, 0.5], [s * 0.6, 0.8], [s, 0.3]], dawn: [[0, 1.6], [0.5, 1], [s, 0.7]], ty: [[0, 0], [s * 0.2, 0.8], [s * 0.45, -0.7], [s * 0.7, 0.5], [s, 0]], tl: [[0, 0.3], [0.3, 0]], rate: [[0, 0.8]] });
// it has hit you, or come back up out of the sand: a turn, sand running off it
const RISEN = (s, y) => ({ y: [[0, y], [s * 0.5, 0.24, 'out'], [s, 0.16]], pitch: [[0, 0.4], [s * 0.5, 0.25], [s, 0.03]], flap: [[0, 0.6], [s * 0.35, -0.6, 'out'], [s * 0.7, 0.35], [s, 0.1]], amp: [[0, 0], [s, 0.42]], arch: [[0, 0.5], [s, 0]], dawn: [[0, 0.3], [s * 0.5, 1.1], [s, 0.6]], sand: [[0, 0.02], [s * 0.2, 0]] });
// healed: it settles, opens its mouth wide, and lets the morning out; then the night runs off its back, tail to nose, and it goes up grey and white
const HEAL = { secs: 8.2, land: 0.9, lets: 1.6, rise: [2.6, 5.4], off: 6.9, keys: { y: [[0, 0.16], [0.9, 0.03], [1.5, 0.03], [2.1, 0.09], [5.6, 0.1], [6.8, 0.04], [7.4, 0.26, 'out'], [8.2, 0.2]], lie: [[0, 0], [0.7, 0], [0.9, 0.6], [1.6, 0]], pitch: [[0, 0.1], [0.9, 0], [2.1, 0.62], [5.0, 0.55], [6.6, 0], [7.2, 0.35], [8.2, 0.04]], arch: [[0, 0], [2.0, 1.0], [5.2, 0.8], [6.4, -0.2], [7.4, 0.4], [8.2, 0]],
  flap: [[0, 0.5], [0.9, -0.05, 'out'], [2.2, 0.35], [5.2, 0.3], [6.7, 0.95], [7.1, -0.5], [7.8, 0.1]], amp: [[0, 0], [2.4, 0.06], [5.4, 0.08], [6.4, 0], [7.4, 0], [8.2, 0.45]], rate: [[0, 0.5]], curl: [[0, 0.3], [2, 0.6], [6, 0.1], [7.3, 0.7], [8.2, 0.3]], mouth: [[0, 0.3], [1.3, 0.1], [2.0, 1.45, 'out'], [4.8, 1.3], [6.0, 0.1]], lobe: [[0, 0.8], [1.3, 0.9], [2.1, -0.4], [5, -0.3], [6.2, 0.3]],
  dawn: [[0, 1], [1.4, 0.7], [2.1, 3, 'out'], [4.6, 2.2], [5.6, 0], [8.2, 0]], right: [[0, 0.3], [1.0, 0], [5.2, 0], [5.7, 1]], left: [[0, 0.3], [1.0, 0], [5.4, 0], [5.9, 1]], ty: [[0, 0], [1.5, 0.5], [3.5, -0.4], [5.5, 0.3], [7, 0]] } };

export class Nightmantle {
  // spec.jungle: the world it lives in (coast.js)
  constructor(spec) {
    this.jungle = spec.jungle; this.land = this.jungle.land; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0; const l = hypot(this.home.x, this.home.z) || 1;
    this.mid = { x: -this.home.x / l * 0.12, z: -this.home.z / l * 0.12 };      // the middle of the ground it may use: a little inward of its spot, away from the wall behind
    this.model = new NightmantleModel(this.jungle, this.home); this.sand = new NightmantleSand(this.jungle, this.home, this.model);
    this.wave = new SlapRipples(this.land, this.model.holder, this.color); this.sand.beam.material.uniforms.uColor.value.copy(this.color); this.wave.material.uniforms.uSalt.value.set(LOOK.color('nightmantle-wave', '#d8c2ae')); this.wave.material.uniforms.uGlow.value = LOOK.num('nightmantle-wave-glow', 0.4); this.wave.mesh.name = 'nightmantle wave';
    this.pose = { ...FLY }; this.base = { ...FLY }; this.from = { ...FLY }; this.flow = Object.fromEntries(FLOWS.map((q) => [q, { x: 0, y: NaN, v: 0 }]));
    this.cuts = []; this.shots = []; this.below = 0.07; this.aloft = true; this.when = {}; this.dish = this.outline(); this.shape = plateGeometry(SIGN.flatMap((a, i) => { const b = SIGN[(i + 1) % 5]; return [0, 1, 2, 3, 4, 5].map((k) => [mix(a[0], b[0], k / 6), mix(a[1], b[1], k / 6)]); }));
    const ph = IS_TOUCH ? '-phone' : ''; this.camera = { distance: LOOK.num('nightmantle-camera-distance' + ph, 1.1), pitch: LOOK.num('nightmantle-camera-tilt' + ph, 0.72), ahead: LOOK.num('nightmantle-camera-ahead' + ph, 0.12) };
    this.show = 0; this.firm = 1; this.life = new Life(this); this.reset();
  }
  reset() {
    Object.assign(this.base, FLY); this.x = this.mid.x; this.z = this.mid.z; this.yaw = this.face; this.sp = 0; this.turning = this.bank = 0; this.phase = 0; this.floor = null;
    this.met = this.healed = false; this.clock = 0; this.voice = 9; this.sick = 1; this.line = -1; this.leak = 0; this.count = 0; this.force = null; this.did = null; this.side = 1; this.round = 0; this.caught = false; this.buried = 0; this.tail = 0; this.firm = 1; this.chin = 0; this.vx = this.vz = this.veer = 0; this.lx = null; this.gapeAt = 3; this.gape = 9; this.look = null;
    this.turnedAt = this.hurtAt = this.criedAt = this.blinkAt = this.beatAt = -9; this.popped = 0; this.wink = [9, 9]; this.lid = 9; this.nextBlink = 2; this.lastHp = null; this.gx = this.gy = 0; this.owed = this.skip = 0; this.shut = -9; this.pour = 0; this.far = 9; this.near = false;
    for (const q of FLOWS) this.flow[q].y = NaN; this.clearPrints(); this.life.reset(); this.sleep(); this.digs = this.dug = false; Object.assign(this.base, { y: 0.012, lie: 1, amp: 0, flap: 0, curl: 0, right: 0, left: 0, lobe: 0.9 }); this.fade = 0; this.model.stars.fill(0);
    for (const q in REST) this.model.pose[q] = this.base[q]; Object.assign(this.model.pose, { x: this.x, z: this.z, yaw: this.yaw }); this.model.floor = this.land.at(this.home.x + this.x, this.home.z + this.z); this.model.leak = 0; this.model.sick = 1; this.model.line = -1; this.model.reset(); this.sand.reset(); this.heap(0.024);
  }
  clearPrints() { this.stretch = 1; for (const s of this.shots) if (!s.done) { this.owner.fx.free(s.m); s.done = true; } this.shots.length = 0; this.wave.clear(); this.warnA = this.warnB = null; this.pitAt = null; this.echo = null; this.look = null; this.sand.pour(null); this.sand.sign(null); this.sand.wall(null); this.up = this.fell = null; const U = this.sand.uniforms; U.uPit.value.z = U.uDish.value.z = U.uMound.value.z = 0; this.sand.cutting = false; }
  dispose() { this.clearPrints(); this.wave.dispose(); this.sand.dispose(); this.model.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys, fade = 0.16) { Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = fade; this.dug = this.pose.y < 0; this.digs = this.dug || !!keys.y?.some((k) => k[1] < -0.05); }
  hover() { this.play('hover', 9e9, this.e?.angry && !this.healed ? { y: [[0, 0.17]], rate: [[0, 0.8]], dawn: [[0, 0.9]] } : {}, 0.45); }
  sleep() { this.play('sleep', 3.4, ASLEEP, 0.9); }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.ground(x, z) + h, this.home.z + z); }
  ground(x, z) { return this.land.at(this.home.x + x, this.home.z + z); }
  // the nearest place to (x, z) that is its to use: near the middle of its ground, and inside the stage's wall
  inside(x, z, to, roam = ROAM) { const u = x - this.mid.x, v = z - this.mid.z, d = hypot(u, v), k = d > roam ? roam / d : 1, E = PLAY - 0.12; to.x = clamp(this.mid.x + u * k, -E - this.home.x, E - this.home.x); to.z = clamp(this.mid.z + v * k, -E - this.home.z, E - this.home.z); return to; }
  // where you will be in `secs` if you go on as you are; on every other blow of a string, where you are
  ahead(secs, most = LEAD) {
    const v = hypot(this.vx, this.vz), k = this.round % 2 ? 0 : min(max(0, secs), most / max(v, 1e-3)), a = this.veer * k, c = abs(a) > 1e-3 ? sin(a) / a : 1, n = abs(a) > 1e-3 ? (1 - cos(a)) / a : 0;      // (round the bend you are on)
    _t.x = this.px + (this.vx * c + this.vz * n) * k; _t.z = this.pz + (this.vz * c - this.vx * n) * k; return _t;
  }
  // the same as seen from where it is, and never nearer than 30 cm (or you, if you are): come at it, and what it lines up on you doesn't swing round to where you'd be behind it
  onto(secs) {
    const T = this.ahead(secs), dx = this.px - this.x, dz = this.pz - this.z, d = max(hypot(dx, dz), 1e-3), u = dx / d, v = dz / d, x = T.x - this.x, z = T.z - this.z, k = max(0, min(d, 0.3) - x * u - z * v); T.x += u * k; T.z += v * k; return T;
  }
  // how far the ground falls across a circle r wide; level: it is all on its dune. No Warning hangs down the side of it
  drops(x, z, r) { let lo = 9, hi = -9; for (let i = 0; i < 17; i++) { const a = i * TAU / 16, d = i < 16 ? r : 0, y = this.ground(x + sin(a) * d, z + cos(a) * d); lo = min(lo, y); hi = max(hi, y); } return hi - lo; }
  level(x, z, r) { return this.drops(x, z, r) < 0.05 + 0.16 * r; }
  // you at (to.x, to.z) on the brink: the nearest place a circle r wide lies whole on top, still over you (homeward first), or else the flattest
  landing(to, r) {
    if (this.level(to.x, to.z, r)) return to; const { x, z } = to, a = atan2(this.mid.x - x, this.mid.z - z); let best = 9;
    for (let d = 0.04; d < r; d += 0.04) for (let i = 0; i < 8; i++) { const b = a + (i & 1 ? 1 : -1) * ((i + 1) >> 1) * TAU / 8, X = x + sin(b) * d, Z = z + cos(b) * d, q = this.drops(X, Z, r); if (q < best) { best = q; to.x = X; to.z = Z; } if (q < 0.05 + 0.16 * r) return to; }
    return to;
  }
  // how far a furrow can run from here before the ground falls away
  runs(x, z, yaw, len, least = 0.3) { const y = this.ground(x, z), s = sin(yaw), c = cos(yaw); for (let d = 0.05; d < len; d += 0.05) { const X = x + s * d, Z = z + c * d, E = PLAY - 0.05; if (abs(this.ground(X, Z) - y) > 0.13 || abs(X + this.home.x) > E || abs(Z + this.home.z) > E) return max(least, d - 0.05); } return len; }
  turnTo(yaw, rate, dt, most = 9) { this.yaw += clamp(wrap(yaw - this.yaw) * (1 - exp(-rate * dt)), -most * dt, most * dt); }
  // it only ever swims the way it faces: it turns toward (x, z) and goes, and banks into the turn
  swim(x, z, pace, dt, rate = 3, most = 3) { const dx = x - this.x, dz = z - this.z, d = hypot(dx, dz); if (d > 0.02) this.turnTo(atan2(dx, dz), rate, dt, most); this.sp += (pace * min(1, d * 6) - this.sp) * (1 - exp(-2.6 * dt)); this.glide(dt); return d; }
  glide(dt) { this.inside(this.x + sin(this.yaw) * this.sp * dt, this.z + cos(this.yaw) * this.sp * dt, _i, ROAM + 0.12); this.x = _i.x; this.z = _i.z; }
  slide(x, z, pace, dt) { const dx = x - this.x, dz = z - this.z, d = hypot(dx, dz), k = min(1, pace * dt / (d || 1)); this.x += dx * k; this.z += dz * k; return d * (1 - k); }
  say(kind, x = this.x, z = this.z, size = 1) { if (this.near) bus.emit('coast_sound', { kind: 'mantle-' + kind, pos: { x: this.home.x + x, z: this.home.z + z }, size }); }
  heap(h) { this.sand.uniforms.uHeap.value.set(this.home.x + this.x, this.home.z + this.z, h); if (h > 0) this.sand.lay(this.x, this.z, this.yaw, 0.5, 0.4); }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: it knows you're there
  sense(dt, P, quiet) {
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.quiet = quiet; this.px = P.x - this.home.x; this.pz = P.z - this.home.z; this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2.2;
    if (dt > 0) { const k = 1 - exp(-9 * dt), q = (now_, was) => clamp((now_ - was) / dt, -1, 1); if (this.lx !== null) { const was = atan2(this.vx, this.vz); this.vx += (q(this.px, this.lx) - this.vx) * k; this.vz += (q(this.pz, this.lz) - this.vz) * k; this.veer += ((hypot(this.vx, this.vz) > 0.15 ? clamp(wrap(atan2(this.vx, this.vz) - was) / dt, -3, 3) : 0) - this.veer) * (1 - exp(-5 * dt)); } this.lx = this.px; this.lz = this.pz; }      // (which way you are going, and how you turn)
    return atan2(this.px - this.x, this.pz - this.z);
  }
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills, you = this.sense(dt, P, quiet), yaw0 = this.yaw; this.jelly = body; this.hit = hit; this.knock = knock; this.lastHp ??= e.hp;
    if (e.state === 'windup') { if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) this.alone(dt);
    else {
      if (!this.met) { this.met = true; this.play('wake', WAKE.secs, WAKE.keys, 0.3); e.cool = max(e.cool, WAKE.secs - 0.3); }
      else if (this.move === 'sleep' || this.move === 'home') this.hover();
      if (!e.angry && e.hp < e.maxHp * e.def.angry && (this.move === 'hover' || this.move === 'risen')) { e.angry = true; e.cool = max(e.cool, TORN.secs); this.play('torn', TORN.secs, TORN.keys); this.force = 'daybreak'; this.shut = -9; }
      if (this.move === 'wake') this.waking(); if (this.move === 'torn') this.tear(); if (this.move === 'strand') this.reel(dt);
      if (this.t > this.secs) this.hover();
      if (this.move === 'hover' || this.move === 'risen' || (this.move === 'wake' && this.t > WAKE.off + 0.2)) this.round_you(dt); else if (this.move === 'torn') { this.sp *= exp(-2 * dt); this.glide(dt); this.turnTo(you, 2, dt); }
    }
    this.leak += ((e.angry ? 0.3 : 0) + 0.7 * (1 - e.hp / e.maxHp) - this.leak) * (1 - exp(-1.5 * dt)); this.falling(dt, S.nightfall); this.burning(dt); this.settling(dt, S.undertow); this.rolling(dt, S.breach); this.sand.update(dt); this.draw(dt, you, yaw0);
  }
  // round you and round you, side on, so that one eye is always on you; when its ground ends it goes the other way about
  round_you(dt) {
    const out = atan2(this.x - this.px, this.z - this.pz), off = clamp((this.far - KEEP) * 8, -1.1, 1.3), at = (s) => out + s * (PI / 2 + off), ahead = (s) => this.inside(this.x + sin(at(s)) * 0.3, this.z + cos(at(s)) * 0.3, _i) && hypot(_i.x - this.x - sin(at(s)) * 0.3, _i.z - this.z - cos(at(s)) * 0.3);
    if (this.clock > this.turnedAt + 1.2 && ahead(this.side) > 0.1 && ahead(-this.side) < ahead(this.side) - 0.05) { this.side = -this.side; this.turnedAt = this.clock; }
    this.turnTo(at(this.side), 3.2, dt, 3.4); this.sp += (SPEED * (this.e.angry ? 1.4 : 1) * (0.85 + 0.25 * sin(this.phase + 2.4)) - this.sp) * (1 - exp(-2.4 * dt)); this.glide(dt);
  }
  // which attack (elites.js asks, then calls begin)
  pick() {
    if (this.force) { const f = this.force; this.force = null; return f; }
    const to = atan2(this.px - this.x, this.pz - this.z), level = hypot(this.px - this.mid.x, this.pz - this.mid.z) < ROAM + 0.15 && this.level(this.px, this.pz, 0.2);
    if (this.count % 3 === 2 && this.did !== 'breach') return 'breach';
    if (this.count - this.shut > 4 && level && this.far < 1.2 && this.roomy()) return 'undertow';      // (how it opens, every sixth after that, and again once it is torn)
    if (this.e.angry && level && this.far > 0.8 && this.did !== 'daybreak' && random() < 0.5) return 'daybreak'; if (!level || this.far > 0.8) return this.did !== 'nightfall' ? 'nightfall' : this.runs(this.x, this.z, to, this.far) >= this.far - 0.05 ? 'furrow' : 'fold';      // (a furrow only where the ground runs on as far as you)
    const pool = ['furrow', 'fold', 'nightfall', 'constellation', ...(this.e.angry ? ['daybreak'] : [])].filter((q) => q !== this.did && q !== this.before); return pool[Math.floor(random() * pool.length)];
  }
  // is there ground enough round you to shut you in on?
  roomy() { const r = this.e.def.skills.undertow.radius, T = this.landing(this.inside(this.px, this.pz, _i), r); return this.drops(T.x, T.z, r) < 0.05 + 0.3 * r; }
  begin(name) { this.before = this.did; this.round = 0; this.count++; this.did = name; this.caught = false; this.buried = 0; this.warnA = this.warnB = null; this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e, was = this.move, K = S[was]; e.state = 'idle'; e.locked = false; this.sand.cutting = false; this.sand.uniforms.uMound.value.z = 0;
    if (was === 'breach' && !this.caught) { const s = this.buried ? K.buried : e.angry ? K.angryStrand : K.strand; e.cool = s + K.rest; this.play('strand', s, stranded(s), 0.05); if (this.buried) { this.say('buried'); } this.sp = 0; return; }
    this.look = null; e.cool = K.rest * (e.angry ? 0.6 : 1); const s = was === 'nightfall' || was === 'constellation' ? 0 : 0.8; if (s) this.play('risen', s, RISEN(s, this.base.y), 0.1); else this.hover();
  }
  cancel() { this.clearPrints(); this.sp = 0; this.hover(); }                         // you left its ground (its Warnings are gone with e.tele)
  // nobody about: it swims back to the middle of its dune, and lets the sand cover it
  alone(dt) {
    if (this.move === 'sleep') { if (this.t >= this.secs) this.t -= this.secs; const h = this.sand.uniforms.uHeap.value; this.heap(h.z + (0.024 - h.z) * (1 - exp(-0.8 * dt))); this.sp = 0; return; }
    if (this.owner?.asleep) { this.sleep(); return; }
    if (this.move !== 'home') this.play('home', 9e9, {}, 0.4); if (this.swim(this.mid.x, this.mid.z, 0.4, dt) < 0.06) { this.met = false; this.sleep(); }
  }
  waking() {
    const h = this.sand.uniforms.uHeap.value; if (h.z > 0) this.heap(max(0, h.z - this.dt * 0.03)); if (this.t > 0.5 && this.t < 2.2) this.pour = 1;
    if (this.now(WAKE.call)) { this.say('wake'); this.voice = 0; juice.shake(0.12); } if (this.now(WAKE.off)) { this.say('out'); this.sand.spray(this.x, this.z, 0.2, 40, 0.7, 0.5, 6); this.gust(1.2); }
  }
  tear() { if (this.t > TORN.cry && this.t < 1.7) { this.glow(3, 0.16, 0.5); if (random() < this.dt * 12) juice.shake(0.09); } if (this.now(TORN.cry)) { this.say('torn'); this.voice = 0; juice.feel('impact'); this.gust(2); this.glow(46, 0.1, 1.2); this.sand.spray(this.x, this.z, 0.25, 60, 0.8, 1.1, 14); if (this.far < 0.75) this.knock(this.spot(this.x, this.z, _a), 0.9); } }
  // down on the sand: every try at its wings throws a little of it about
  reel(dt) {
    const s = this.secs; for (const at of [s * 0.18, s * 0.42, s * 0.64]) if (this.now(at)) { this.say('under', this.x, this.z, 0.4); this.sand.spray(this.x, this.z, 0.25, 12, 0.35, 0.3, 2); }
    if (this.buried) this.heap(0.06 * smooth(0, 0.35, this.t) * smooth(s, s - 0.7, this.t)); if (this.now(s - 0.4)) { this.say('out'); this.sand.spray(this.x, this.z, 0.22, this.buried ? 60 : 30, 0.7, 0.6, 6); this.gust(1); } if (this.t > s - 0.5) this.pour = 1; if (this.now(s * 0.5)) this.glow(5, 0.08, 0.2);
  }

  // ---- the attacks' pieces
  get soft() { return !this.healed && (this.move === 'undertow' || this.digs); }      // (on its way through the sand, or round you, there is nothing of it to run into: its wall and what it does as it comes up are its blows)
  get color() { return this.hue ||= hostile('nightmantle'); }
  tele(shape, half = 0.45) { const k = shape + half; return (this.teles ||= {})[k] ||= new TeleMaterial(this.color, shape, half); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) { const O = this.owner, at = this.spot(x, z, _w, 0.004), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume); v.rotation.y = yaw; this.e.tele.push(v); return [f, v]; }
  circle(x, z, r) { return this.warn('dome', x, z, this.owner.flat, this.tele('circle'), _a.set(r, r, r), _c.set(r, r, r)); }
  lane(x, z, yaw, len, wide, high) { return this.warn('lane', x, z, this.owner.stripGeo, this.tele('strip'), _a.set(wide, 1, len), _c.set(wide, high, len), yaw); }
  fill(w, k) { if (w) for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { if (w) this.owner.dropTele(this.e, w); return null; }
  place(w, x, z, yaw = 0, len = 0) { const at = this.spot(x, z, _w, 0.004); for (const m of w) { m.position.copy(at); m.rotation.y = yaw; if (len) m.scale.z = len; } }
  gust(k) { const W = this.jungle.weave, x = this.home.x + this.x, z = this.home.z + this.z; W.pulse?.(x, z, k); W.spot(W.press, x, z, 0.1 + 0.05 * k, 1); }
  // the light that leaks from it: `n` motes out of its body
  glow(n, r, speed) { const c = this.model.chest; for (let i = 0; i < n; i++) { const a = random() * TAU, d = r * random(); this.sand.fly(2, c.x + sin(a) * d, c.y + 0.02 * random(), c.z + cos(a) * d, sin(a) * speed * random(), 0.1 * random() + 0.1 * speed, cos(a) * speed * random(), 0.9 + 1.1 * random(), 0.006 + 0.007 * random()); } }
  struck(dmg, from, push) { const c = _b.copy(this.P).setY(this.P.y + this.jelly.height * 0.5); this.caught = true; this.hit(dmg, 'nightmantle', from); this.knock(from, push); this.owner.fx.impact(c, this.color, 0.034, 14); juice.feel('impact'); }
  // on its way under the sand: the ground lifts over it, and falls in again behind
  mound(k = 1) { const U = this.sand.uniforms.uMound.value; U.set(this.home.x + this.x, this.home.z + this.z, 0.07 * k * smooth(0.03, -0.06, this.pose.y), this.yaw); if (U.z > 0.001 && this.near && random() < this.dt * 40) this.sand.spray(this.x - sin(this.yaw) * 0.08, this.z - cos(this.yaw) * 0.08, 0.16, 2, 0.25, 0.12, random() < 0.15 ? 1 : 0); }

  // Furrow: it backs off and goes under, and comes along a line that puts one wingtip through you. Hurt, it skims over the sand instead and dips its tips, and comes back across it
  furrowStart(S) {
    this.caught = false; const low = this.e.angry, again = this.round > 0, w = again ? S.again : low ? S.angryWindup : S.windup, h = w + S.run, end = h + S.settle; this.when = { w, h, lock: w * S.lock }; this.line_ = null; this.side_ = again ? -this.side_ : random() < 0.5 ? 1 : -1; this.shot = false;
    this.play('furrow', end, low ? { y: [[0, this.base.y], [w * 0.5, 0.22, 'out'], [w, 0.19], [w + 0.08, 0.15], [h, 0.15], [end, 0.2]], flap: [[0, 0.1], [w * 0.4, 0.55, 'out'], [w * 0.85, 0.75], [w + 0.06, -0.42, 'out'], [h, -0.42], [end, 0.4]], pitch: [[0, 0], [w * 0.5, 0.28], [w, -0.22], [h, -0.05], [end, 0.25]] }
      : { y: [[0, this.base.y], [w * 0.16, this.base.y + 0.045, 'out'], [w * 0.46, UNDER, 'in'], [h, UNDER], [end, 0.1, 'out']], flap: [[0, 0.1], [w * 0.16, 0.7, 'out'], [w * 0.42, -0.25], [w * 0.75, 0.2], [w, 0.95], [h, 0.95], [end, -0.2]], pitch: [[0, 0], [w * 0.16, 0.3, 'out'], [w * 0.4, -0.75], [w * 0.6, 0], [h, 0], [h + S.settle * 0.5, 0.7, 'out'], [end, 0.4]] });
    Object.assign(this.keys, { amp: [[0, 0.3], [w * 0.2, 0], [end, 0]], curl: [[0, 0.3], [w * 0.8, 0.5], [w, 0.1], [h, 0.1], [end, 0.6]], dawn: [[0, 0.7], [w - 0.18, 0.7], [w - 0.05, 0.05], [h, 0.1], [end, 1.4, 'out']], mouth: [[0, 0.1], [w, 0], [h, 0], [h + 0.1, 0.7, 'out'], [end, 0.2]], lobe: [[0, 0.3], [w * 0.7, 1], [h, 1], [end, 0.2]], asym: [[0, 0]], ty: [[0, 0], [w * 0.5, 0.3], [w, 0], [end, 0]] });
    this.say(low ? 'beat' : 'under');
  }
  furrow(S) {
    const t = this.t, dt = this.dt, { w, h, lock } = this.when, U = this.sand.uniforms;
    if (t < lock) {      // it lines up: off to a run-up from you, one tip's line through you
      const a = atan2(this.x - this.px, this.z - this.pz) + (this.round && t < 0.2 ? this.side_ * 5 * dt : 0); this.inside(this.px + sin(a) * S.back, this.pz + cos(a) * S.back, _i, ROAM + 0.05); this.slide(_i.x, _i.z, this.e.angry ? 1.2 : 0.8, dt);
      const T = this.onto(w + S.run * 0.5 - t), d = max(S.side + 0.02, hypot(T.x - this.x, T.z - this.z)), yaw = atan2(T.x - this.x, T.z - this.z) - this.side_ * asin(S.side / d); this.turnTo(yaw, 11, dt, 11); const len = this.runs(this.x, this.z, this.yaw, S.length), y = this.ground(this.x, this.z), c = cos(this.yaw) * S.side, n = sin(this.yaw) * S.side;
      // (each furrow as far as its own ground goes; none where that has fallen away already. The first one through you always comes as far as you)
      this.line_ = { x: this.x, z: this.z, yaw: this.yaw, len, at: 0, lens: [1, -1].map((s) => { const X = this.x + c * s, Z = this.z - n * s, on = abs(this.ground(X, Z) - y) < 0.13 ? min(len, this.runs(X, Z, this.yaw, S.length, 0)) : 0; return s === this.side_ && !this.round ? max(on, min(S.length, Math.sqrt(d * d - S.side * S.side) + 0.05)) : on; }) }; this.line_.len = max(...this.line_.lens);
    }
    const L = this.line_, sx = sin(L.yaw), sz = cos(L.yaw), from = (s) => [L.x + sz * s * S.side, L.z - sx * s * S.side];
    if (this.now(lock) || !this.shot) { if (!this.shot && t < lock) this.say('runs'); this.shot = true; }
    if (t < w) {
      for (const s of [1, -1]) { const [x, z] = from(s), k = s > 0 ? 'warnA' : 'warnB', len = L.lens[s > 0 ? 0 : 1]; if (len < 0.1) { this[k] = this.drop(this[k]); continue; } this[k] ||= this.lane(x, z, L.yaw, len, S.width, S.height); this.place(this[k], x, z, L.yaw, len); this.fill(this[k], t / w); }
      this.sand.lay(this.x, this.z, this.yaw, 0.42, 0.42); if (!this.e.angry) this.mound(); if (t > lock) { const back_ = 0.06 * smooth(lock, w, t); this.x = L.x - sx * back_; this.z = L.z - sz * back_; } if (this.now(w * 0.46) && !this.e.angry) { this.sand.spray(this.x, this.z, 0.16, 26, 0.55, 0.35, 4); this.gust(0.8); } return false;
    }
    const k = clamp((t - w) / S.run, 0, 1), at = L.len * (k * (0.45 + 0.55 * k)), was = L.at; L.at = at;
    if (this.now(w)) { this.warnA = this.drop(this.warnA); this.warnB = this.drop(this.warnB); this.say('cuts'); juice.shake(0.18); this.sand.lay(L.x + sx * L.len / 2, L.z + sz * L.len / 2, L.yaw, S.side + 0.16, L.len / 2 + 0.16); U.uCutWay.value.set(sx, sz); this.sand.cutting = true; U.uHot.value = this.e.angry ? 1 : 0; }
    if (t < h + dt) {
      this.x = L.x + sx * at; this.z = L.z + sz * at; this.sp = 1.2; if (!this.e.angry) this.mound(0.8);
      [1, -1].forEach((s, i) => { const [x, z] = from(s), X = x + sx * at, Z = z + sz * at, c = U.uCuts.value[i], len = L.lens[i]; if (len < 0.1) { c.w = 0; return; } c.set(this.home.x + x, this.home.z + z, max(0.01, min(at, len)), 1); if (at > len) return; this.spot(X, Z, _a, 0.01);
        for (let n = 0; n < 7; n++) { const o = (random() - 0.3) * 1.1 * s, up = 0.45 + 0.75 * random(); this.sand.fly(0, _a.x, _a.y, _a.z, sz * o + sx * 0.4, up, -sx * o + sz * 0.4, 0.55 + 0.6 * up, 0.0024); } if (random() < 0.75) this.sand.fly(1, _a.x, _a.y + 0.02, _a.z, sz * s * 0.25, 0.22, -sx * s * 0.25, 1, 0.065); if (this.e.angry) for (let n = 0; n < 2; n++) this.sand.fly(2, _a.x, _a.y, _a.z, (random() - 0.5) * 0.3, 0.3 + 0.4 * random(), (random() - 0.5) * 0.3, 0.8 + 0.5 * random(), 0.007 + 0.006 * random()); this.owner.fx.glow.emit(_a, this.color, 0.03, 0.006, 0.18, 0.8, _w.set(0, 0.12, 0), 0);
        if (!this.caught && at > was) { this.spot(x + sx * was, z + sz * was, _b, 0); _b.y = min(_b.y, this.P.y + 0.02) ; _b.y = this.ground(this.px, this.pz); if (laneHits(_b, _dir.set(sx, 0, sz), at - was + 0.04, S.width, S.height, this.P, this.jelly)) this.struck(S.dmg, this.spot(this.x, this.z, _a), S.knock); } });
      if (this.now(h - 0.02)) this.sand.cutting = false; return false;
    }
    this.sand.cutting = false; this.glide(dt); this.sp *= exp(-3 * dt); this.pour = 1; U.uMound.value.z = 0; if (this.now(h + S.settle * 0.25) && !this.e.angry) { this.say('out'); this.sand.spray(this.x, this.z, 0.2, 30, 0.6, 0.4, 4); }
    if (t < this.secs) return false; if (this.round < (this.e.angry ? S.angryPasses : S.passes) - 1) { this.round++; this.furrowStart(S); return false; } return true;
  }

  // Fold: the sand sinks under you in its own shape. It comes up out of it and shuts its wings over what is there. Hurt, it does it from above, and shuts them downward
  outline() {
    const P = [], N = 14; for (let i = -N; i <= N; i++) P.push([i / N * 0.35, front(abs(i) / N)]); for (let i = N - 1; i > -N; i--) P.push([i / N * 0.35, back(abs(i) / N)]);
    return plateGeometry(P.map(([x, z]) => [x * DISH[0], z * DISH[1]]));
  }
  // is any of the jelly over the ground it folds over?
  folded(x, z, yaw, height) { const dx = this.px - x, dz = this.pz - z, u = abs(dx * cos(yaw) - dz * sin(yaw)) / DISH[0], v = (dx * sin(yaw) + dz * cos(yaw)) / DISH[1], r = this.jelly.radius; if (u > 0.35 + r) return false; const s = min(1, u / 0.35); return v < front(s) + r && v > back(s) - r && this.P.y < this.ground(x, z) + height; }
  foldStart(S) {
    this.caught = false; const low = this.e.angry, w = this.round ? S.again : low ? S.angryWindup : S.windup, h = w + S.strike, end = h + S.settle; this.when = { w, h, lock: w * S.lock }; this.at = null;
    this.play('fold', end, low ? { y: [[0, this.base.y], [w * 0.55, S.high, 'out'], [w, S.high + 0.02], [h, 0.13, 'in'], [h + 0.25, 0.12], [end, 0.17]], flap: [[0, 0.3], [w * 0.5, 0.5], [w - 0.14, 0.9], [w - 0.02, -1.25, 'in'], [h + 0.22, -1.3], [end, 0.2, 'out']], pitch: [[0, 0.3], [w * 0.4, 0.4], [w * 0.8, 0], [end, 0]], curl: [[0, 0.3], [w, 0.5], [h, -0.7, 'in'], [end, 0.3]] }
      : { y: [[0, this.base.y], [w * 0.18, this.base.y + 0.05, 'out'], [w * 0.46, UNDER, 'in'], [w, UNDER], [h, 0.05, 'out'], [h + 0.25, 0.09], [end, 0.16]], flap: [[0, 0.1], [w * 0.18, 0.7, 'out'], [w * 0.45, -0.2], [w * 0.7, 0], [w, -0.12], [h, 1.42, 'in'], [h + 0.26, 1.5], [end, 0.1, 'out']], pitch: [[0, 0], [w * 0.18, 0.3], [w * 0.4, -0.7], [w * 0.62, 0], [end, 0]], curl: [[0, 0.3], [w, 0], [h, 0.5, 'in'], [h + 0.2, 0.3], [end, 0.3]] });
    Object.assign(this.keys, { amp: [[0, 0.2], [w * 0.2, 0], [end, 0]], dawn: [[0, 0.7], [w - 0.18, 0.8], [w - 0.05, 0.05], [h, 0.1], [h + 0.1, 1.9, 'out'], [end, 0.7]], mouth: [[0, 0.1], [w, 0], [h, 0.8, 'in'], [h + 0.25, 0.7], [end, 0.15]], lobe: [[0, 0.3], [w, 0.9], [h, -0.2], [end, 0.3]], arch: [[0, 0], [w, 0.3], [h, -0.9, 'in'], [h + 0.25, -0.6], [end, 0]] });
    this.say(low ? 'beat' : 'under'); this.say('sinks', this.px, this.pz);
  }
  fold(S) {
    const t = this.t, dt = this.dt, { w, h, lock } = this.when, D = this.sand.uniforms.uDish.value, low = this.e.angry;
    if (t < lock) { if (!this.at) this.at = { yaw: atan2(this.px - this.x, this.pz - this.z) }; const Y = this.ahead(h - t), T = this.landing(this.inside(Y.x, Y.z, _i, ROAM + 0.12), 0.2); this.at.x = T.x; this.at.z = T.z; }
    const A = this.at;
    if (t < w) {
      this.slide(A.x, A.z, 1.6 * smooth(0, w * 0.4, t), dt); this.turnTo(A.yaw, 9, dt); this.warnA ||= this.warn('dome', A.x, A.z, this.dish, this.tele('plate'), _a.set(1, 1, 1), _c.set(0.35 * DISH[0], S.height, 0.15), A.yaw); this.place(this.warnA, A.x, A.z, A.yaw); this.fill(this.warnA, t / w);
      if (!low) { D.set(this.home.x + A.x, this.home.z + A.z, 0.032 * smooth(w * 0.25, w * 0.9, t), A.yaw); this.sand.uniforms.uDishBy.value.set(...DISH); this.sand.lay(A.x, A.z, A.yaw, 0.52, 0.3); this.mound(smooth(w * 0.7, w * 0.4, t)); if (this.now(w * 0.46)) { this.sand.spray(this.x, this.z, 0.16, 20, 0.5, 0.3, 3); this.gust(0.8); } }
      return false;
    }
    if (this.now(w)) { this.say('folds'); this.x = A.x; this.z = A.z; this.yaw = A.yaw; if (!low) this.sand.spray(A.x, A.z, 0.3, 90, 0.95, 0.4, 14); }
    if (this.now(h)) { this.warnA = this.drop(this.warnA); juice.feel('impact'); this.gust(1.4); if (this.folded(A.x, A.z, A.yaw, S.height)) this.struck(S.dmg, this.spot(A.x, A.z, _a), S.knock); for (const T of this.model.tips) this.owner.fx.impact(T, this.color, 0.04, 12); this.sand.spray(A.x, A.z, 0.24, 70, 0.95, 0.8, 14); if (low) this.glow(16, 0.12, 0.8); }
    D.z = max(0, D.z - dt * 0.05); if (t > h && t < h + 0.5) this.pour = 1; if (t < this.secs - (this.round ? 0 : S.settle * 0.45)) return false; if (this.round < (low ? S.angryClaps : S.claps) - 1) { this.round++; this.foldStart(S); return false; } return true;
  }

  // Breach: under, away to where it has room, and up: it hangs over you spread out, and comes down flat
  breachStart(S) {
    const again = this.round > 0, w = again ? S.again : this.e.angry ? S.angryWindup : S.windup, end = w + 0.12; this.when = { w, up: w * 0.36, lock: w * S.lock }; this.aim = null; const under = this.e.angry ? 0.09 : UNDER;
    this.play('breach', end, { y: [[0, this.base.y], [w * 0.1, this.base.y + 0.03], [w * 0.28, under], [w * 0.36, under], [w * 0.7, S.high, 'out'], [w * 0.8, S.high + 0.015], [w, 0.045, 'in'], [end, 0.026]], pitch: [[0, 0], [w * 0.1, 0.2], [w * 0.24, -0.7], [w * 0.36, 0.9, 'out'], [w * 0.55, 1.1], [w * 0.78, 0.12], [w, -0.05], [end, 0]], roll: [[w * 0.36, 0], [w * 0.6, 0.35 * this.side], [w * 0.85, 0]],
      flap: [[0, 0.1], [w * 0.1, 0.6, 'out'], [w * 0.28, -0.3], [w * 0.36, 0.5], [w * 0.5, -0.75, 'out'], [w * 0.72, 0.25], [w * 0.85, 0.12], [w, 0.55, 'in'], [end, -0.08, 'out']], amp: [[0, 0.2], [w * 0.15, 0]], curl: [[0, 0.3], [w * 0.5, -0.4], [w * 0.75, 0.15], [w, 0.6], [end, 0]], arch: [[0, 0], [w * 0.36, 0.6], [w * 0.65, -0.9], [w * 0.8, 0.2], [w, 0.7], [end, -0.2]],
      dawn: [[0, 0.7], [w * 0.36, 0.5], [w * 0.5, 1.6, 'out'], [w - 0.2, 1.1], [w - 0.06, 0.05], [w, 0.05], [end, 1.6, 'out']], mouth: [[0, 0.1], [w * 0.4, 0.9, 'out'], [w * 0.8, 0.5], [w, 0.2], [end, 0.8]], lobe: [[0, 0.3], [w * 0.3, 1], [w * 0.5, -0.4], [w, 0.4]], ty: [[w * 0.36, 0], [w * 0.6, 0.6 * this.side], [w * 0.9, 0]], tl: [[0, 0], [w * 0.7, -0.4], [w, 0.7], [end, 0.4]] }, 0.1);
    if (!this.e.angry) this.say('under');
  }
  breach(S) {
    const t = this.t, dt = this.dt, { w, up, lock } = this.when;
    if (!this.aim || t < lock) { const Y = this.ahead(w - t), T = this.landing(this.inside(Y.x, Y.z, _i, ROAM + 0.05), S.radius), a = atan2(this.x - T.x, this.z - T.z); this.aim = { x: T.x, z: T.z, a: this.aim?.a ?? a }; }
    const A = this.aim; if (t > w - 0.12) this.chin = max(this.chin, 0.45 * smooth(w - 0.12, w + 0.04, t));      // (it lands on its chest: its head whips up, not into the sand)
    if (t < w) {
      this.warnA ||= this.circle(A.x, A.z, S.radius); this.place(this.warnA, A.x, A.z); this.fill(this.warnA, t / w);
      if (t < up) { this.inside(A.x + sin(A.a) * S.back, A.z + cos(A.a) * S.back, _i, ROAM + 0.1); this.slide(_i.x, _i.z, 1.3, dt); this.turnTo(A.a + PI, 10, dt, 10); if (!this.e.angry) { this.sand.lay(this.x, this.z, this.yaw, 0.42, 0.42); this.mound(); } this.x0 = this.x; this.z0 = this.z; }
      else { const k = smooth(up, w * 0.86, t); this.x = mix(this.x0, A.x, k); this.z = mix(this.z0, A.z, k); this.turnTo(A.a + PI, 10, dt, 10); this.sand.uniforms.uMound.value.z *= exp(-9 * dt); if (t < up + 0.45) this.pour = 1.6; }
      if (this.now(up)) { this.say('leaps'); this.sand.spray(this.x, this.z, 0.2, this.e.angry ? 24 : 110, 1.05, 0.5, 20); this.gust(1.4); juice.shake(0.15); } if (this.now(w - S.fall)) this.say('falls', A.x, A.z);
      return false;
    }
    if (this.now(w)) {
      this.warnA = this.drop(this.warnA); const at = this.spot(A.x, A.z, _a), O = this.owner; this.x = A.x; this.z = A.z; this.say('lands'); juice.feel('impact-big'); this.gust(2);
      if (blastHits(at, S.radius, this.P, this.jelly)) this.struck(S.dmg, at, S.knock); O.fx.impact(_c.copy(at).setY(at.y + 0.02), this.color, 0.05, 18); this.sand.spray(A.x, A.z, S.radius, 170, 1.05, 0.95, 40); this.ring(at.x, at.z, S);
      const slip = this.jungle.hazards?.slip, hit = !this.caught && slip?.shed(at.x, at.z, S.brow); if (hit) this.buried = 1; if (this.e.angry && this.round >= S.angryLeaps - 1) this.echo = { at: this.clock + S.apart, x: at.x, z: at.z }; if (this.e.angry) this.glow(26, 0.2, 0.9);
    }
    if (t < this.secs) return false; if (this.e.angry && this.round < S.angryLeaps - 1 && !this.caught) { this.round++; this.side = -this.side; this.breachStart(S); return false; } return true;
  }
  ring(x, z, S) { const one = { hit: false }; for (let i = 0; i < 6; i++) { this.wave.send(x, z, (i + 0.5) * TAU / 6, PI / 6, S.radius * 0.8, S.reach, S.speed, S.wave); this.wave.all.at(-1).one = one; } }
  // what its leap set going, on its way out: the slide at the brow, and the low wave it throws up
  rolling(dt, S) {
    if (this.echo && this.clock >= this.echo.at) { this.ring(this.echo.x, this.echo.z, S); this.say('folds', this.echo.x - this.home.x, this.echo.z - this.home.z, 0.5); this.echo = null; }
    this.jungle.hazards?.slip.flow({ player: { position: this.P }, enemies: this.owner.enemies }, dt, true);
    this.wave.update(dt, this.P, this.jelly, (w) => { if (w.one?.hit) return; if (w.one) w.one.hit = true; const was = this.caught; this.struck(S.waveDmg, _a.set(w.x, this.P.y, w.z), S.knock * 0.6); this.caught = was; }, (w, x, z) => { const y = this.land.at(x, z); this.sand.fly(1, x, y + 0.02, z, 0, 0.12, 0, 0.7, 0.03); this.sand.fly(0, x, y + 0.03, z, (random() - 0.5) * 0.3, 0.35, (random() - 0.5) * 0.3, 0.6, 0.0022); });
  }

  // Undertow: it goes under and round you, and comes up half out of the sand, one wing standing in it like a fin. A wall of sand stands up behind it and closes in as it swims, the middle drains
  // and takes you along; ahead of its jaws there is none. Then the wall falls and it comes up through the middle. Get out, and it lets the wall go at once
  undertowStart(S) {
    this.shut = this.count; const w = S.windup, b = w + S.hold, h = b + S.burstWarn, end = h + S.settle; this.when = { w, b, h, lock: w * S.lock }; this.nextHit = this.free = 0; this.turned = false;
    const s = this.way = this.turn = random() < 0.5 ? 1 : -1; this.spin = 0; this.th = atan2(this.x - this.px, this.z - this.pz) + s * S.speed / S.radius * w; this.pitAt = { x: this.px, z: this.pz }; const fin = 0.95 * s;
    this.play('undertow', end, { y: [[0, this.base.y], [0.14, this.base.y + 0.04, 'out'], [0.42, UNDER, 'in'], [w - 0.12, UNDER], [w + 0.1, 0.035, 'out'], [b, 0.03], [b + 0.3, -0.17], [h - 0.12, -0.24], [h, -0.1, 'in'], [h + 0.22, 0.42, 'out'], [end, 0.24]], pitch: [[0, 0], [0.14, 0.3], [0.36, -0.8], [0.6, 0], [b, 0], [b + 0.2, -0.7], [b + 0.4, 1.35], [h, 1.4], [h + 0.25, 1.1], [end, 0.3]],
      roll: [[0, 0], [w - 0.15, 0], [w + 0.12, fin, 'back'], [b, fin], [b + 0.25, 0]], flap: [[0, 0.1], [0.14, 0.7, 'out'], [0.4, -0.2], [w, 0.35], [b, 0.35], [h, 0.5], [h + 0.2, -0.7, 'out'], [end, 0.2]], amp: [[0, 0.2], [0.2, 0], [w, 0], [w + 0.2, 0.16], [b, 0.16], [b + 0.2, 0]], rate: [[0, 0.6], [w, 1.7]], curl: [[0, 0.3], [w, 0.7], [b, 0.7], [h, 0.3]],
      mouth: [[0, 0.1], [w, 0], [w + 0.2, 0.9, 'out'], [b, 1.1], [b + 0.3, 1.4], [h - 0.05, 1.4], [h + 0.08, 0.1, 'in'], [end, 0.2]], lobe: [[0, 0.3], [w * 0.6, 1], [w + 0.2, -0.3], [h, -0.3], [end, 0.3]], dawn: [[0, 0.7], [w - 0.15, 0.1], [w + 0.1, 1.8, 'out'], [b, 1.8], [b + 0.1, 0.05], [h, 0.05], [h + 0.1, 2.2, 'out'], [end, 0.6]], ty: [[0, 0], [w, 0], [w + 0.3, 0.7 * s], [b, 0.7 * s], [h, 0]] });
    this.say('under');
  }
  // the ring it warns with: as wide as the wall that will stand there, with the gap left out of it; it fills round it, the way it swims
  band(S) {
    if (this.ringGeo) return this.ringGeo; const N = 72, span = TAU - S.gap, half = S.wide / 2, pos = [], uv = [], ix = [];
    for (let i = 0; i <= N; i++) for (let j = -2; j <= 2; j++) { const u = i / N, a = S.gap / 2 + u * span, q = 1 + j / 2 * half / S.radius, k = i * 5 + j + 2; pos.push(sin(a) * q, 0, cos(a) * q); uv.push(u, min(half * (1 - abs(j) / 2), min(u, 1 - u) * span * S.radius)); if (i && j > -2) ix.push(k - 6, k - 1, k, k - 6, k, k - 5); }
    const g = this.ringGeo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => +(i % 3 === 1)), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); return g;
  }
  undertow(S) {
    const t = this.t + 1e-7 /* now()'s slack: these times fall on whole frames */, dt = this.dt, { w, b, h, lock } = this.when, A = this.pitAt, U = this.sand.uniforms, low = this.e.angry, v = low ? S.angrySpeed : S.speed;
    if (t < lock) { const Y = this.ahead(0.35), T = this.landing(this.inside(Y.x, Y.z, _i), S.radius); A.x = T.x; A.z = T.z; }
    const dx = this.px - A.x, dz = this.pz - A.z, d = hypot(dx, dz) || 1e-6, at = atan2(dx, dz);
    if (t < w) {      // round once under the sand, along the ring it marks
      const th = this.th - this.way * v / S.radius * (w - t); this.slide(A.x + sin(th) * S.radius, A.z + cos(th) * S.radius, 1.9 * smooth(0, 0.4, t), dt); this.turnTo(th + this.way * PI / 2, 10, dt, 10); this.sand.lay(this.x, this.z, this.yaw, 0.42, 0.42); this.mound(); if (this.now(0.42)) { this.sand.spray(this.x, this.z, 0.16, 20, 0.5, 0.3, 3); this.say('runs'); }
      const yaw = this.th + this.way * S.gap / 2; this.warnA ||= this.warn('ring', A.x, A.z, this.band(S), this.tele('plate'), _a.set(this.way * S.radius, 1, S.radius), _c.set(S.radius, S.height, S.radius), yaw); this.place(this.warnA, A.x, A.z, yaw); this.fill(this.warnA, t / w); return false;
    }
    const k = clamp((t - w) / S.hold, 0, 1), R = mix(S.radius, S.small, k);
    if (t < b) {
      if (this.now(w)) { this.warnA = this.drop(this.warnA); U.uMound.value.z = 0; this.say('cuts'); this.say('drains', A.x, A.z); juice.feel('impact'); this.gust(1.8); }
      if (low && !this.turned && k > 0.5) { const fin = this.pose.roll; this.turned = true; this.keys.roll = [[t, fin], [t + 0.3, -0.95 * this.way, 'out'], [b, -0.95 * this.way], [b + 0.25, 0]]; this.say('out'); juice.shake(0.1); }      // (hurt, it turns about: the gap goes with it)
      const way = this.turned ? -this.way : this.way; this.turn += clamp(way - this.turn, -4 * dt, 4 * dt);
      this.th += this.turn * v / R * dt; this.spin += this.turn * v * dt; this.x = A.x + sin(this.th) * R; this.z = A.z + cos(this.th) * R; this.turnTo(this.th + way * PI / 2, 14, dt, 14); this.sp = v;
      const gap = this.th + this.turn * S.gap / 2, up = smooth(w, w + 0.14, t); this.sand.wall(A, R, up, gap, S.gap / 2, this.spin, S.height, low ? 1 : 0); this.sand.lay(A.x, A.z, 0, 0.42, 0.42); U.uPit.value.set(this.home.x + A.x, this.home.z + A.z, 0.62 * smooth(0, 0.5, k), 1);
      for (let n = dt * 150; n > random(); n--) { const a = this.th - this.turn * random() * random() * 2.4, q = R + (random() - 0.5) * S.wide, p = this.spot(A.x + sin(a) * q, A.z + cos(a) * q, _a, 0.01), f = random(), c = cos(a) * this.turn * v, e = -sin(a) * this.turn * v; if (f < 0.8 || !low) this.sand.fly(f < 0.86 ? 0 : 1, p.x, p.y, p.z, c * 0.6, 0.5 + 0.7 * random(), e * 0.6, 0.8, f < 0.86 ? 0.0028 : 0.06); else this.sand.fly(2, p.x, p.y, p.z, c * 0.5, 0.3 + 0.3 * random(), e * 0.5, 0.8, 0.009); }
      if (random() < dt * 8) juice.shake(0.05); if (this.now(w + S.hold * 0.55)) this.say('runs');
      if (d < R) { const g = smooth(0.03, 0.12, d) * S.pull; this.owner.pull = _pull.set((-dx * g + dz * this.turn * S.whirl) / d, 0, (-dz * g - dx * this.turn * S.whirl) / d); }
      // the wall: whoever is in it, but where it leaves the gap
      const off = abs(wrap(at - gap)); if (t >= this.nextHit && abs(d - R) < S.wide / 2 + this.jelly.radius && off > S.gap / 2 - 0.5 * this.jelly.radius / R && this.P.y < this.ground(this.px, this.pz) + S.height) { this.nextHit = t + S.every; const q = d < R + 0.02 ? R + 0.2 : 0; this.struck(S.dmg, this.spot(A.x + dx / d * q, A.z + dz / d * q, _a), S.knock); }
      const F = this.fell ||= {}; F.x = A.x; F.z = A.z; F.R = R; F.gap = gap; F.low = low; F.t = 0; this.free = d > R + S.wide / 2 + this.jelly.radius + 0.02 ? this.free + dt : 0; if (this.free < 0.25) return false; this.say('folds', A.x, A.z); this.pour = 1; return true;      // (you are out: it is over)
    }
    // the wall is down, and it is under you
    if (t < h) {
      this.slide(A.x, A.z, 1.6, dt); U.uPit.value.z = max(0.62, smooth(b, b + 0.4, t)); if (this.now(b)) { this.say('sinks', A.x, A.z); this.gust(1.4); juice.shake(0.1); } this.warnA ||= this.circle(A.x, A.z, S.burst); this.fill(this.warnA, (t - b) / (h - b)); if (random() < dt * 60) this.sand.spray(A.x, A.z, S.burst * 0.8, 2, 0.3, 0.05, random() < 0.2 ? 1 : 0);
      U.uPit.value.w = 1 - smooth(b + 0.12, b + 0.4, t) * smooth(h, h - 0.07, t); return false;      // (its jaws open at the bottom of the pit, and shut as it comes)
    }
    if (this.now(h)) { this.warnA = this.drop(this.warnA); const o = this.spot(A.x, A.z, _a); this.x = A.x; this.z = A.z; this.say('bites', A.x, A.z); this.say('leaps'); juice.feel('impact-big'); this.sand.spray(A.x, A.z, S.burst * 0.8, 130, 1.25, 0.6, 22); this.glow(22, 0.12, 0.9); this.gust(1.8); this.sp = 0.3; if (blastHits(o, S.burst, this.P, this.jelly)) this.struck(S.burstDmg, o, S.knock); }
    U.uPit.value.w = 1; this.pour = 1; this.glide(dt); return t >= this.secs;
  }
  // its wall falls outward, and the pit fills, whatever it does next
  settling(dt, S) {
    const F = this.fell, U = this.sand.uniforms.uPit.value; if (this.move !== 'undertow' || this.t >= this.when.h) U.z = max(0, U.z - dt * 2.4); if (!F || (this.move === 'undertow' && this.t < this.when.b)) return;
    F.t += dt; if (F.t > 0.45) { this.fell = null; this.sand.wall(null); } else this.sand.wall(F, F.R + 0.25 * F.t, smooth(0.45, 0, F.t), F.gap, S.gap / 2, this.spin += this.turn * 0.4 * dt, S.height, F.low ? 1 : 0);
  }

  // Nightfall: it tips its back to you, the seven it could save light one after another, and it shakes them off
  nightfallStart(S) {
    const w = S.windup, out = S.count * S.every, end = w + out + S.settle; this.when = { w, out }; this.gone = 0;
    this.play('nightfall', end, { y: [[0, this.base.y], [w * 0.7, 0.25, 'out'], [w + out, 0.24], [end, 0.16]], pitch: [[0, 0], [w * 0.7, -0.62, 'out'], [w, -0.5], [w + out, -0.42], [end, 0]], flap: [[0, 0.1], [w * 0.7, 0.25], [end, 0.1]], amp: [[0, 0.3], [w * 0.6, 0.05], [w, 0.12], [w + out, 0.12], [end, 0.4]], rate: [[0, 0.6], [w, 1 / S.every / 2], [w + out, 1 / S.every / 2], [end, 0.6]], curl: [[0, 0.3], [w, 0.1], [end, 0.3]], arch: [[0, 0], [w, -0.7], [end, 0]], dawn: [[0, 0.7], [w * 0.8, 0.05], [w + out, 0.05], [end, 0.8]], lobe: [[0, 0.3], [w, 0.8], [end, 0.3]], ty: [[0, 0], [w, 0.4], [w + out, -0.4], [end, 0]] });
    this.say('lights');
  }
  nightfall(S) {
    const t = this.t, dt = this.dt, { w } = this.when, M = this.model; this.turnTo(atan2(this.px - this.x, this.pz - this.z), 5, dt, 5); this.sp *= exp(-3 * dt); this.glide(dt);
    for (let i = this.gone; i < STARS; i++) M.stars[i] = 1.4 * smooth(w * i / S.count, w * i / S.count + 0.12, t);
    if (this.gone < S.count && t >= w + this.gone * S.every) { const i = this.gone++, p = M.star(i % STARS, _a); M.stars[i % STARS] = 0; this.shots.push(this.owner.fx.shot(this.color, p, shotTarget(this.P, this.jelly), { speed: S.speed, size: S.size, life: S.far / S.speed })); if (this.e.angry && this.gone % 2 === 0) { const T = shotTarget(this.P, this.jelly), q = _b.copy(p).distanceTo(T) / S.speed; T.x += this.vx * q; T.z += this.vz * q; this.shots.push(this.owner.fx.shot(this.color, p, T, { speed: S.speed, size: S.size, life: S.far / S.speed })); } this.say('star'); this.shove('pitch', -1.6); this.shove('roll', (i & 1 ? 1 : -1) * 1.5); }
    return t >= this.secs;
  }
  falling(dt, S) {
    for (let i = 0; i < STARS; i++) if (this.move !== 'nightfall' && this.move !== 'constellation') this.model.stars[i] = max(0, this.model.stars[i] - dt); if (!this.shots.length) return;
    for (const s of this.shots) if (this.owner.fx.shotStep(s, dt, this.owner.world, this.P, this.jelly)) { const was = this.caught; this.struck(S.dmg, _a.copy(s.m.position), S.knock); this.caught = was; } this.shots = this.shots.filter((s) => !s.done);
  }

  // Constellation: it backs off and tips the stars off its back, high over you. They come down round you, light runs from each to the next, its tail comes round over its head and cracks,
  // and all that is inside them goes up. The next one is drawn where you are as that lands, turned half a side about. Every blow is on the act's beat
  constellationStart(S, late = 0) {
    this.caught = false; const again = this.round > 0, B = onBeat(this.owner), Q = B.Q, w = again ? S.again * Q : B.first(S.warn * Q), end = w + S.settle, L = w - 2 * Q, s = this.tail = again ? -this.tail : this.side; this.when = { w, L, Q }; this.lit = 0;
    const a = again ? this.sign.way : atan2(this.px - this.x, this.pz - this.z); this.sign = { x: this.px, z: this.pz, way: a, yaw: a + this.round * PI / 5 }; this.when.lock = min(S.lock, L - 4 * APART - STARFALL);
    this.play('constellation', end, { y: [[0, this.base.y], [L * 0.6, 0.25, 'out'], [w - Q, 0.24], [w - 0.13, 0.33, 'out'], [w, 0.15, 'in'], [end, 0.17]], pitch: [[0, 0], [L * 0.6, -0.6, 'out'], [L, -0.45], [w - 0.13, 0.6], [w, -0.25, 'in'], [end, 0]], roll: [[L, 0], [w - Q, 0.3 * s], [w, -0.2 * s, 'in'], [end, 0]],
      flap: [[0, again ? -0.9 : 0.1], [L * 0.5, 0.3, 'out'], [L, 0.15], [w - 0.13, 1.05, 'out'], [w, -0.95, 'in'], [w + 0.14, -0.6], [end, 0.15]], amp: [[0, 0.3], [L * 0.5, 0.05], [w, 0], [end, 0.4]], curl: [[0, 0.3], [L, 0.1], [w - 0.1, 0.8], [w, -0.6, 'in'], [end, 0.3]], arch: [[0, 0], [L, -0.7], [w - 0.13, 1.5], [w, -1, 'in'], [end, 0]],
      ty: [[0, 0], [L, 1.4 * s, 'out'], [w - Q, -1.3 * s], [w - 0.1, 1.6 * s, 'out'], [w, -0.3 * s, 'in'], [end, 0]], tl: [[0, 0], [L, 0.6], [w - 0.1, 1.1], [w, -0.3, 'in'], [end, 0.05]], dawn: [[0, 0.7], [L, 0.5], [w - 0.2, 0.9], [w - 0.05, 0.05], [w + 0.06, 2.4, 'out'], [end, 0.8]], mouth: [[0, 0.1], [w - 0.13, 0], [w, 1.4, 'in'], [w + 0.2, 0.9], [end, 0.15]], lobe: [[0, 0.3], [L, 0.8], [w - 0.13, 1], [w, -0.6, 'in'], [end, 0.3]] }, 0.1);
    this.t = late; this.say('lights');
  }
  // is any of the jelly over the ground inside its stars, and under where it reaches?
  within(A, S) { const { corners } = A; let out = -9; for (let i = 0; i < 5; i++) { const a = corners[i], b = corners[(i + 1) % 5], u = b.x - a.x, v = b.y - a.y; out = max(out, ((this.P.z - a.y) * u - (this.P.x - a.x) * v) / hypot(u, v)); } return out < this.jelly.radius && this.P.y < this.ground(A.x, A.z) + S.height; }
  constellation(S) {
    const t = this.t, dt = this.dt, A = this.sign, M = this.model, { w, L, Q, lock } = this.when; if (t < lock) { const Y = this.ahead(w - t, S.lead), T = this.landing(this.inside(Y.x, Y.z, _i, ROAM + 0.12), S.radius * 0.8); A.x = T.x; A.z = T.z; } const { x, z } = A;
    if (t < w) {
      const a = atan2(this.x - x, this.z - z); this.inside(x + sin(a) * S.back, z + cos(a) * S.back, _i, ROAM + 0.1); this.slide(_i.x, _i.z, 0.7 * smooth(0, 0.2, t), dt); this.turnTo(a + PI, 8, dt, 6); this.sp *= exp(-4 * dt);
      if (t >= lock) A.corners ||= SIGN.map(([u, v]) => { const s = sin(A.yaw), c = cos(A.yaw), r = S.radius; return new THREE.Vector2(this.home.x + x + (u * c + v * s) * r, this.home.z + z + (v * c - u * s) * r); });
      this.warnA ||= this.warn('dome', x, z, this.shape, this.tele('plate'), _a.setScalar(S.radius), _c.set(S.radius, S.height, S.radius), A.yaw); if (t < lock) this.place(this.warnA, x, z, A.yaw); this.fill(this.warnA, t / w);
      const first = L - 4 * APART - STARFALL; for (let i = 0; i < 5; i++) { const on = first * (0.15 + 0.12 * i), off = first + i * APART - 0.12; M.stars[i] = 1.5 * smooth(on, on + 0.1, t) * (t < off ? 1 : 0); if (this.now(off)) { M.star(i, _a); for (let n = 0; n < 5; n++) this.sand.fly(2, _a.x, _a.y, _a.z, (random() - 0.5) * 0.2, 1.2 + 0.8 * random(), (random() - 0.5) * 0.2, 0.35, 0.01); this.shove('pitch', -1); } }
      if (t >= first && !this.up) this.sand.sign(A, (t - first) / STARFALL, smooth(L, L + Q, t), 0, 1);
      while (this.lit < 5 && t >= L - (4 - this.lit) * APART - 1e-6) { const c = A.corners[this.lit++], y = this.land.at(c.x, c.y); this.say('star', c.x - this.home.x, c.y - this.home.z); this.sand.spray(c.x - this.home.x, c.y - this.home.z, 0.03, 9, 0.4, 0.4, 1); this.owner.fx.impact(_a.set(c.x, y + 0.015, c.y), this.color, 0.03, 8); }
      if (this.now(L)) { this.say('tail'); juice.shake(0.08); } this.stretch = 1 + 0.45 * smooth(w - 0.12, w, t); return false;
    }
    this.stretch = 1 + 0.45 * smooth(w + 0.3, w, t);
    if (this.now(w)) {
      this.warnA = this.drop(this.warnA); this.up = { ...A, t: t - w }; this.say('lash'); this.say('daybreak', x, z); juice.feel('impact'); this.gust(1.6); if (this.within(A, S)) this.struck(S.dmg, this.spot(x, z, _a), S.knock);
      this.sand.spray(x, z, S.radius * 0.8, 60, 1.1, 0.4, 8); for (let n = 0; n < 34; n++) { const i = n % 5, k = random(), q = Math.sqrt(random()), c = A.corners[i], d = A.corners[(i + 1) % 5], X = mix(this.home.x + x, mix(c.x, d.x, k), q), Z = mix(this.home.z + z, mix(c.y, d.y, k), q); this.sand.fly(2, X, this.land.at(X, Z) + 0.01, Z, 0, 0.9 + 0.9 * random(), 0, 0.5 + 0.4 * random(), 0.008 + 0.008 * random()); }
      if (this.round < (this.e.angry ? S.angryTimes : S.times) - 1) { this.round++; this.constellationStart(S, t - w); return false; }
    }
    this.sp *= exp(-3 * dt); this.glide(dt); if (t < this.secs) return false; this.stretch = 1; return true;
  }
  // what has gone up burns out, whatever it does next
  burning(dt) { const A = this.up; if (!A) return; this.sand.sign(A, 9, 1, smooth(0, 0.09, A.t), smooth(BURNS, 0.16, A.t)); if ((A.t += dt) > BURNS) { this.up = null; this.sand.sign(null); } }

  // Daybreak: it can't hold it any more. It backs off and rears, the light runs along its gills into its throat, its jaws come open; and it pours the dawn over the sand, across and back
  daybreakStart(S) {
    const w = S.windup, h = w + S.sweep * S.sweeps + S.turn * (S.sweeps - 1), end = h + S.settle; this.when = { w, h, lock: w * S.lock }; this.burnt = -1; this.first = random() < 0.5 ? 1 : -1; this.aim = null;
    this.play('daybreak', end, { y: [[0, this.base.y], [w * 0.55, 0.3, 'out'], [w * 0.85, 0.31], [w, 0.13, 'in'], [h, 0.13], [h + 0.2, 0.2], [end, 0.17]], pitch: [[0, 0], [w * 0.55, 0.6, 'out'], [w * 0.85, 0.7], [w, -0.12, 'in'], [h, -0.08], [h + 0.25, 0.3], [end, 0]], arch: [[0, 0], [w * 0.6, 1.4], [w * 0.88, 1.8], [w, -0.7, 'in'], [h, -0.4], [end, 0]],
      flap: [[0, 0.1], [w * 0.6, 0.75, 'out'], [w * 0.88, 0.95], [w, 0.3, 'in'], [h, 0.4], [end, 0.1]], amp: [[0, 0.3], [w * 0.3, 0.03], [w, 0.05], [h, 0.05], [end, 0.4]], rate: [[0, 0.7], [w * 0.4, 7], [h, 8], [end, 0.8]], curl: [[0, 0.3], [w * 0.8, 0.8], [w, -0.2], [end, 0.3]], mouth: [[0, 0.1], [w * 0.35, 0], [w * 0.75, 0.5], [w, 1.6, 'in'], [h, 1.5], [h + 0.2, 0.2], [end, 0.15]], lobe: [[0, 0.3], [w * 0.5, 1], [w, -0.7, 'in'], [h, -0.6], [end, 0.3]],
      dawn: [[0, 0.7], [w * 0.3, 0.2], [w * 0.9, 2.4, 'in'], [w, 3, 'out'], [h, 2.6], [h + 0.15, 0.2, 'out'], [end, 0.7]], ty: [[0, 0], [w * 0.7, 0.9 * this.first], [w, -0.5 * this.first], [h, 0.5 * this.first], [end, 0]], tl: [[0, 0], [w * 0.8, 0.6], [w, 0.1], [end, 0]] }, 0.14);
    this.say('dawns');
  }
  daybreak(S) {
    const t = this.t, dt = this.dt, { w, h, lock } = this.when, R = S.reach, to = atan2(this.px - this.x, this.pz - this.z), Y = this.onto(w + S.sweep / 2 - t), you = to + clamp(wrap(atan2(Y.x - this.x, Y.z - this.z) - to), -0.6, 0.6); this.sp *= exp(-5 * dt);
    if (t < lock || this.aim === null) { this.inside(this.px - sin(to) * S.back, this.pz - cos(to) * S.back, _i, ROAM); this.slide(_i.x, _i.z, 0.9, dt); this.turnTo(you, 9, dt, 9); this.aim = t < lock ? you : this.yaw; this.root = { x: this.x + sin(you) * 0.1, z: this.z + cos(you) * 0.1 }; }
    const A = this.root;
    if (t < w) {
      if (t >= lock) this.turnTo(this.aim, 9, dt, 9); this.look = 0; this.warnA ||= this.warn('cone', A.x, A.z, this.wedge ||= new THREE.RingGeometry(0, 1, 20, 9, -S.half, 2 * S.half).rotateX(-PI / 2).rotateY(-PI / 2), this.tele('wedge', S.half), _a.set(R, 1, R), _c.set(R * Math.tan(S.half), R * Math.tan(S.half), R), this.aim); this.place(this.warnA, A.x, A.z, this.aim); this.fill(this.warnA, t / w);
      if (t > w * 0.3) { const m = this.model.mouth; for (let n = dt * 80 * smooth(w * 0.3, w, t); n > random(); n--) { const a = random() * TAU, d = 0.12 + 0.14 * random(), q = 0.4 + 0.2 * random(); this.sand.fly(2, m.x + sin(a) * d, m.y + 0.1 * (random() - 0.3), m.z + cos(a) * d, -sin(a) * d / q * 1.4, 0, -cos(a) * d / q * 1.4, q, 0.007); } }      // (light drawn in to its jaws)
      return false;
    }
    if (this.now(w)) { this.warnA = this.drop(this.warnA); this.say('daybreak'); juice.feel('impact'); this.gust(1.8); }
    if (t < h) {
      const each = S.sweep + S.turn, i = Math.floor((t - w) / each), u = min(1, (t - w - i * each) / S.sweep), side = this.first * (i % 2 ? -1 : 1), k = u * (0.6 + 0.4 * u * (3 - 2 * u)), a = side * (S.half - S.width / 2 / R) * (1 - 2 * k), yaw = this.aim + a, sx = sin(yaw), sz = cos(yaw), m = this.model.mouth; this.turnTo(this.aim + a * 0.6, 16, dt, 9); this.look = wrap(yaw - this.yaw);
      this.sand.pour(m, atan2(this.home.x + A.x + sx * R - m.x, this.home.z + A.z + sz * R - m.z), hypot(this.home.x + A.x + sx * R - m.x, this.home.z + A.z + sz * R - m.z), smooth(w - 0.02, w + 0.07, t) * smooth(h, h - 0.08, t)); if (random() < dt * 14) juice.shake(0.08);
      _b.set(this.home.x + A.x, this.ground(this.px, this.pz), this.home.z + A.z); _c.set(sin(this.aim), 0, cos(this.aim));
      if (this.burnt < i && u < 1 && coneHits(_b, _c, R, S.half, this.P, this.jelly) && laneHits(_b, _dir.set(sx, 0, sz), R, S.width, S.height, this.P, this.jelly)) { this.burnt = i; this.struck(S.dmg, this.spot(this.x, this.z, _a), S.knock); }      // (off its Warning it misses, near its mouth too)
      for (let n = dt * 260; n > random(); n--) { const d = R * Math.sqrt(random()), o = (random() - 0.5) * S.width, q = this.spot(A.x + sx * d + sz * o, A.z + sz * d - sx * o, _a, 0.01), up = 0.2 + 0.6 * random(), f = random(); if (f < 0.55) this.sand.fly(2, q.x, q.y, q.z, sx * 0.5 + (random() - 0.5) * 0.4, up, sz * 0.5 + (random() - 0.5) * 0.4, 0.7 + 0.7 * random(), 0.006 + 0.008 * random()); else if (f < 0.9) this.sand.fly(0, q.x, q.y, q.z, sx * 0.5 + (random() - 0.5) * 0.5, up, sz * 0.5 + (random() - 0.5) * 0.5, 0.8, 0.0028); else this.sand.fly(1, q.x, q.y + 0.02, q.z, sx * 0.4, 0.15, sz * 0.4, 1.1, 0.06); }
      return false;
    }
    if (this.now(h) || this.look !== null) { this.sand.pour(null); this.look = null; } return t >= this.secs;
  }


  // ---- beaten: it isn't broken, it's well
  beaten() { this.clearPrints(); this.healed = true; this.stretch = 1; this.sp = 0; this.play('heal', HEAL.secs, HEAL.keys, 0.35); this.heap(0); }
  // for the rest of the run (elites.js decor): it lives here now (nightmantle-life.js)
  after(dt, P, quiet) {
    const you = this.sense(dt, P, quiet), yaw0 = this.yaw; this.jelly ||= { height: 0.1, radius: 0.03 };
    if (this.move === 'heal') {
      const t = this.t, [a, b] = HEAL.rise; this.show = 1; this.shed_ = smooth(a, b, t); this.line = t < a ? -1 : mix(-0.05, 1.12, clamp((t - a) / (b - a), 0, 1)); this.leak = max(0, this.leak - dt * 0.12);
      if (this.now(HEAL.land)) { this.sand.spray(this.x, this.z, 0.25, 24, 0.4, 0.4, 5); this.gust(0.9); } if (this.now(HEAL.lets)) { this.say('heals'); this.voice = 0; }
      if (t > HEAL.lets + 0.2 && t < 5.2) { const m = this.model.mouth, s = sin(this.yaw), c = cos(this.yaw); if (random() < dt * 90) { const o = random() - 0.5; this.sand.fly(2, m.x + c * o * 0.06, m.y + 0.01, m.z - s * o * 0.06, s * 0.6 + c * o * 0.8, 0.45 + 0.4 * random(), c * 0.6 - s * o * 0.8, 2 + 1.5 * random(), 0.008 + 0.012 * random()); } }
      if (this.now(b)) { this.sick = 0; this.line = -1; this.leak = 0; this.gust(1.6); } if (this.now(HEAL.off)) { this.say('out'); this.sand.spray(this.x, this.z, 0.2, 30, 0.6, 0.4, 4); this.gust(1); } if (t > 6 && t < 7.8) this.pour = 1;
      if (t > 5.8) this.turnTo(you + 0.9, 1.5, dt); if (t >= HEAL.secs) this.life.start();
    } else this.life.update(dt, you);
    this.jungle.hazards?.slip.flow({ player: { position: P }, enemies: this.owner.enemies }, dt, true); this.sand.update(dt); this.draw(dt, you, yaw0);
  }

  // ---- what it's doing now, onto the model
  shove(q, by) { const s = this.flow[q]; if (Number.isFinite(s.y)) s.v += by; }
  draw(dt, toward, yaw0) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = this.fade > 0 ? smooth(0, this.fade, t) : 1, e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0.3 : 1, dts = max(dt, 1e-4);
    for (let i = 0; i < CH.length; i++) { const q = CH[i], v = K[q] ? read(K[q], t) : FLY[q]; O[q] = B[q] = this.from[q] + (v - this.from[q]) * k; }
    // the beat: a strong stroke down and a slow one up, then it glides; its body goes up as its wings go down
    const was = this.phase; this.phase += TAU * O.rate * dt * (O.rate < 2 ? 0.75 + 0.5 * smooth(-0.3, 0.8, sin(c * 0.53)) : 1); const p = this.phase, beat = sin(p + 0.4 * sin(p)), rest = O.rate < 2 ? 0.55 + 0.45 * smooth(-0.6, 0.5, sin(c * 0.37 + 1)) : 1, air = smooth(0.03, 0.1, O.y);
    O.flap += O.amp * rest * beat; O.curl -= O.amp * rest * 0.75 * cos(p - 0.5); O.y += (-0.022 * O.amp / 0.42 * rest * sin(p - 0.7) + 0.006 * sin(c * 1.3)) * air * calm; O.pitch += (0.1 * O.amp / 0.42 * rest * cos(p - 0.4)) * air * calm;
    if (O.amp > 0.25 && O.rate < 2 && Math.floor((was - PI / 2) / TAU) !== Math.floor((p - PI / 2) / TAU) && air > 0.5) { this.say('beat', this.x, this.z, this.healed ? 0.5 : 0.8); if (O.y < 0.24) { const W = this.jungle.weave; W.spot(W.press, this.home.x + this.x, this.home.z + this.z, 0.12, 0.35); } }
    // it leans into its turns, the inner wing dipping first; beside you it lifts the near one, to see you under it
    this.turning += (wrap(this.yaw - yaw0) / dts - this.turning) * (1 - exp(-6 * dt)); this.bank += (clamp(this.turning * 0.2, -0.6, 0.6) - this.bank) * (1 - exp(-4 * dt)); O.roll += this.bank * air * calm; O.asym -= this.bank * 0.35 * air * calm; O.ty += clamp(this.turning * 0.16, -0.5, 0.5) * air + 0.12 * sin(c * 1.1);
    const off = wrap(toward - this.yaw), right = off > 0 ? 1 : -1, beside = abs(sin(off)) * smooth(0.75, 0.35, this.far) * air * (this.healed ? 0.4 : 1); if (this.move === 'hover' || this.move === 'swim') { O.asym += right * 0.2 * beside; O.roll += right * 0.14 * beside; }
    // it breathes: its gills light on every breath in, its mouth and horns work a little
    const air_ = 0.5 + 0.5 * sin(c * 2.1 + 0.6 * sin(c * 2.1)); if (this.move !== 'sleep') { O.dawn *= 0.7 + 0.45 * air_; O.mouth += 0.05 * air_; O.lobe += 0.08 * sin(c * 0.9) + 0.05 * sin(c * 2.3 + 1); } O.dawn += this.healed ? 0 : 0.55 * this.leak * (O.dawn > 0.15 ? 1 : 0);
    this.voice += dt; if (this.voice < 1.2) { O.mouth = max(O.mouth, 0.7 * smooth(0, 0.12, this.voice) * smooth(1.2, 0.7, this.voice)); }
    // its eyes: the one on your side follows you; both blink, not quite together
    const you = cos(off) * 0.9, down = clamp(((this.P?.y ?? 0) - (this.model.floor + O.y)) / max(0.15, this.far), -0.8, 0.5), g = 1 - exp(-10 * dt); this.gx += (you - this.gx) * g; this.gy += (down - this.gy) * g; O.gx = this.gx; O.gy = this.gy;
    if (c > this.blinkAt + this.nextBlink) { this.blinkAt = c; this.nextBlink = 1.6 + 3 * abs(sin(c * 91.7)); this.lid = 0; } this.lid += dt; for (let i = 0; i < 2; i++) { this.wink[i] += dt; const l = this.lid - 0.05 * i, shut = max(smooth(0, 0.07, l) * smooth(0.2, 0.1, l), smooth(0, 0.05, this.wink[i]) * smooth(0.85, 0.55, this.wink[i])); O[i ? 'left' : 'right'] *= 1 - shut; }
    // hit: it flinches off to the far side; a big one shuts the eye that was on you and folds that wing in
    const pop = e?.dead ? 0 : e?.hitPop || 0;
    if (pop > 0.5 && pop > this.popped && c > this.hurtAt + 0.12) {
      const lost = (this.lastHp ?? e.hp) - e.hp, big = lost >= 15 || lost >= e.maxHp * 0.05, q = (this.move !== 'hover' ? 0.45 : 1) * (c - this.hurtAt < 0.7 ? 0.5 : 1) * calm; this.hurtAt = c; if (c > this.criedAt + 0.55) { this.criedAt = c; this.say('hurt'); }
      this.shove('bend', -right * 6 * q); this.shove('bristle', 9 * q); this.shove('scowl', 6 * q); this.shove('roll', -right * 3 * q); this.shove('y', -0.35 * q); this.shove('arch', -5 * q); this.shove('lobe', 7 * q); this.shove('flap', 3.2 * q); if (big) { this.wink[right > 0 ? 0 : 1] = 0; this.shove('asym', right * 7 * q); this.shove('curl', 7 * q); this.shove('pitch', 2 * q); } this.glow(big ? 8 : 2 + Math.round(3 * this.leak), 0.1, 0.35);
    }
    this.popped = pop; this.lastHp = e ? e.hp : null;
    // its head: turned to you, held level while its body beats, its brows down and its thorns up as it draws back to strike; and now and then it opens its jaws at you
    const blow = e?.state === 'windup' && this.when.w ? smooth(0, this.when.w * 0.8, t) * smooth(this.when.w + 0.7, this.when.w, t) : 0, awake = this.move === 'sleep' || O.lie > 0.5 && !this.buried && this.move !== 'strand' ? 0 : 1, to = this.look ?? off, held = awake * smooth(1.1, 0.7, this.far) * (abs(to) > 2.5 ? 0.6 : 1);
    if (this.look === null || this.move === 'daybreak') { O.bend += clamp(to, -0.62, 0.62) * held; O.nod += clamp(down * 0.7 - O.pitch * 0.45, -0.45, 0.4) * held; } O.bend += clamp(this.turning * 0.1, -0.3, 0.3) * air; const mad = this.healed ? 0 : e?.angry ? 0.25 : 0; O.scowl = this.healed ? 0.35 * (1 - (this.shed_ ?? 1)) : O.scowl * awake + mad + 0.6 * blow; O.bristle = this.healed ? 1 - (this.shed_ ?? 1) : 0.8 + 0.2 * awake + 0.6 * mad + 0.55 * blow; O.breath = air_ * 2 - 1; O.rip = (0.7 + 1.1 * smooth(0.2, 1.2, abs(this.sp))) * (1 - 0.9 * O.lie) * calm;
    if (this.move === 'hover' && !this.healed) { this.gapeAt -= dt; if (this.gapeAt < 0) { this.gapeAt = 1.6 + 2.4 * random(); this.gape = 0; } } this.gape += dt; if (this.gape < 0.8) { const q = smooth(0, 0.22, this.gape) * smooth(0.62, 0.55, this.gape); O.mouth = max(O.mouth, 1.05 * q); O.lobe -= 0.45 * q; O.scowl += 0.5 * q; O.dawn += 0.6 * q; if (this.gape - dt < 0.55 && this.gape >= 0.55) { this.shove('nod', -2.5); this.say('snap'); } }
    if (this.digs) { if (O.y < 0) this.dug = true; else if (this.dug && O.y > 0.09) this.digs = false; } this.firm += ((this.digs ? 0 : 1) - this.firm) * (1 - exp(-20 * dt)); O.firm = this.digs ? 0 : this.firm;
    { const m = M.mouth, low = O.firm > 0.5 && dt > 0 ? this.land.at(m.x, m.z) + 0.024 - m.y : -1; this.chin = clamp(this.chin + (low > 0 ? low * 300 : -1.2) * dt, 0, 0.8); O.nod += this.chin; }      // (it keeps its chin off the sand)
    this.settle(O, dt); O.scowl = clamp(O.scowl, -0.1, 1.25); O.bristle = max(0, O.bristle); O.yaw = this.yaw; O.x = this.x; O.z = this.z; if (this.move !== 'breach' && this.move !== 'undertow' && O.lie < 0.5 && O.sand === 0 && this.base.y > 0.05) O.y = max(O.y, 0.05);
    if (this.move === 'breach' && t > this.when.up + 0.3 && O.y < 0.01) { const s = this.flow.y; O.y = s.y = 0.01; s.v = max(0, s.v); }      // (it falls on the sand, not into it)
    // the ground it is over, evened out: it doesn't ride every ripple
    const X = this.x, Z = this.z; let y = (this.ground(X, Z) * 2 + this.ground(X + 0.12, Z) + this.ground(X - 0.12, Z) + this.ground(X, Z + 0.12) + this.ground(X, Z - 0.12)) / 6; if (this.healed) {      // (well, it goes out over the water, and rises in good time for a bank ahead of it or beside it)
      const s = sin(this.yaw), q = cos(this.yaw); y = max(y, this.jungle.level(this.home.x + X, this.home.z + Z)); if (O.y > 0.05) for (const [f, w] of AHEAD) y = max(y, this.ground(X + s * f + q * w, Z + q * f - s * w) - 0.05);
    }
    if (this.floor === null || !(dt > 0)) { this.floor = y; this.lift = 0; } else { const w = this.healed ? 7 : 12, n = Math.ceil(dt / 0.02), h = dt / n; for (let i = 0; i < n; i++) { this.lift += (w * w * (y - this.floor) - 2 * w * this.lift) * h; this.floor += this.lift * h; } } M.floor = this.floor;
    // sand runs off its wings when it has been in it; and the morning leaks from it
    if (this.pour > 0 && this.near) for (let n = this.pour * dt * 130; n > random(); n--) { const w = random() < 0.5 ? 0 : 1, T = M.tips[w], q = random(), a = M.chest; this.sand.fly(0, mix(a.x, T.x, q), mix(a.y, T.y, q) - 0.004, mix(a.z, T.z, q), (random() - 0.5) * 0.08, -0.05, (random() - 0.5) * 0.08, 0.7, 0.0026); } this.pour = max(0, this.pour - dt * 3);
    if (!this.healed && this.leak > 0.12 && this.near && random() < dt * 16 * this.leak) this.glow(1, 0.2, 0.05);
    for (const q in REST) M.pose[q] = O[q]; M.pose.breath = O.breath;
    M.sick = this.sick; M.line = this.line; M.leak = this.leak; M.stretch = this.stretch || 1; M.flash = pop * (this.flash ??= LOOK.num('nightmantle-flash', 0.12)); if (this.owner?.unseen(e)) return; this.owed += dt; if (this.far > 2.8 && e?.state !== 'windup' && ++this.skip % 4) return; M.update(this.owed); this.sand.trail(M.tips, this.owed, O.y > -0.02 && !this.healed ? 0.35 + 0.65 * this.leak : 0); this.owed = 0;
  }
  // it has turned over `n` times: all it remembers of that is wound back, so it doesn't unwind it in the air
  unwind(n) { const a = n * TAU, f = this.flow.pitch; this.base.pitch -= a; this.from.pitch -= a; this.pose.pitch -= a; f.x -= a; f.y -= a; for (const p of this.model.past) p.pitch -= a; }
  // what it is told, through its body's springs (FLOW), in small steps so it is the same at any frame rate
  settle(O, dt) {
    const n = max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < FLOWS.length; i++) {
      const q = FLOWS[i], s = this.flow[q], [hz, damp, lead] = FLOW[q], x = O[q]; if (!Number.isFinite(s.y) || !(dt > 0)) { s.y = s.x = x; s.v = 0; continue; }
      const w = TAU * hz, go = (x - s.x) / dt; for (let j = 1; j <= n; j++) { s.v += (w * w * (s.x + go * h * j - s.y) + damp * w * (lead * go - 2 * s.v)) * h; s.y += s.v * h; } s.x = x; O[q] = s.y;
    }
  }
}
