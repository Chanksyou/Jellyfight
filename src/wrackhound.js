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
//   abreast  close in front: it rears and comes down, and its reflection comes up out of the floor as a whole row of hounds, right across its ground, taller
//            than you can jump. One is missing. Row after row crosses you on the beat, and each has its gap one lane over from the last one's (0, 1, 2, 1, 0,
//            then the other way), and it runs there itself, so the row parts round it: read the row behind, or it, and slide over as this one goes by
//   shake    close, but not in front (it never does either of these two twice running): it throws its coat out like a wet dog, nose to tail, once a ring, and the salt flies.
//            The outer ring of beads lands first, then the inner: start close, step out through the ring that has landed
// Under angry= of its Health it makes its own company: three reflections run three lanes, each from where the last one ended,
// overlapping, and the body runs them all in that order; the gap in its rows skips a lane, and it shakes a third ring out.
// Beaten, its reflection settles back under it, the salt round the dead thins and they swim away, and it lives on its ground.
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over STAND, blended in from whatever it
// was doing; at a walk its feet stay where they are put (`walk`), in a gallop the model takes them from `gait`. What the keys ask
// for its body then follows on springs (`FLOW`): it sets off before it gets there, goes a little past, and settles, so one move runs
// on into the next. Only its jaws, eyes and feet are where they are told on the frame.
import * as THREE from 'three';
import { WrackhoundModel, REST, STANCE, STRIDE, smooth } from './wrackhound-model.js';
import { Dead } from './wrackhound-dead.js';
import { TeleMaterial, hostile, laneHits, safeSpot } from './vfx.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { Life } from './wrackhound-life.js';
import { read } from './barrowback.js';
import { CHIP, PUFF } from './spray.js';
import { onBeat } from './on-beat.js';
import { IS_TOUCH } from './touch.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, PI, max, min } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a));
export const STAND = { ...REST, ahead: 0, look: 1 }, CH = Object.keys(STAND);   // ahead: the trunk off its feet; look: how much its head follows you
export const NOSE = 0.24;                                             // its nose, ahead of its middle (m)
const RUMP = 0.12;                                                    // how much of it behind its middle can hurt you as it runs
const LANES = 13, LONGWAYS = 28;                                      // `abreast`: the most hounds in a row, and how finely each lane's mark lies on the bumps
const BEADS = 200, THROW = 0.42;                                     // `shake`: drops in the air at most; how long before a ring lands the throw that sends it starts at its nose (s)
const ROAM = 0.34, RUNROAM = 0.95, STROLL = 0.17, TURN = 2.4, STEP = 0.05;   // how far from its spot it walks, and runs; its walk (m/s) and turn (rad/s); STEP: the most the ground may rise or fall under it (m)
// how its body follows what it is told, channel by channel: how fast (Hz), how damped (under 1 it swings past and settles), how much it leads.
// The trunk is quick and heavy, the neck and the head follow it, looser
const FLOW = { y: [4.6, 0.55, 1.5], ahead: [4.6, 0.6, 1.6], pitch: [4.2, 0.5, 1.5], roll: [3.6, 0.42, 1], bend: [3.8, 0.5, 1.2], arch: [4, 0.5, 1.4], sway: [3.4, 0.45, 1], squash: [6, 0.5, 1.5],
  neck: [3.8, 0.5, 1.6], hp: [4.2, 0.48, 1.6], nyaw: [3.6, 0.5, 1.5], hyaw: [4.4, 0.48, 1.6], htilt: [3.4, 0.42, 1.3], mane: [2.6, 0.55, 1], snarl: [5, 0.8, 1] };
const FLOWS = Object.keys(FLOW);
const ORDER = [2, 0, 3, 1];                                           // a hyena's walk: left hind, left fore, right hind, right fore, one after another
const _up = new THREE.Vector3(0, 1, 0), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3(), _dir = new THREE.Vector3(), _hot = new THREE.Color(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3();

// ------------------------------------------------------------------ what it does between attacks
// waking: its head comes up out of what it was doing, it looks at you, the mane goes up, and it whoops, low and rising
const WAKE = { secs: 2.3, call: 0.95, keys: {
  look: [[0, 0], [0.35, 1]], neck: [[0, -0.15], [0.4, 0.35, 'out'], [0.85, 0.1], [1.15, 0.5, 'out'], [1.8, 0.45], [2.3, 0]], hp: [[0, -0.2], [0.4, 0.1], [0.9, -0.15], [1.2, 0.5, 'out'], [1.75, 0.45], [2.3, 0]],
  jaw: [[0, 0.05], [0.9, 0.05], [1.15, 0.6, 'out'], [1.75, 0.5], [2.1, 0.12]], ears: [[0, 0.3], [0.35, 0], [0.9, 0], [1.2, 0.8], [2.1, 0.35]], mane: [[0, 0.2], [0.5, 0.35], [1.2, 1, 'out'], [2.3, 0.7]],
  eye: [[0, 0.8], [0.4, 1.2]], y: [[0.8, 0], [1.0, -0.02], [1.3, 0.012], [2.3, 0]], pitch: [[0.8, 0], [1.2, 0.07], [2.2, 0]], tl: [[0.5, 0], [1.2, 0.8], [2.3, 0.3]] } };
// hurt, it makes its own company: it throws its head back and calls, and its reflection comes apart into three that run round it
const PACK = { secs: 2.7, loose: 0.7, call: 0.75, keys: {
  look: [[0, 1], [0.2, 0.2], [2.2, 0.3], [2.6, 1]], y: [[0, 0], [0.5, -0.055], [0.8, 0.018, 'out'], [1.05, -0.004], [1.25, 0.016], [1.5, -0.004], [1.72, 0.014], [2.2, 0], [2.7, 0]], pitch: [[0.1, 0], [0.5, -0.10], [0.8, 0.20, 'out'], [1.05, 0.09], [1.25, 0.19], [1.5, 0.08], [1.72, 0.17], [2.2, 0.06], [2.6, 0]],
  ahead: [[0, 0], [0.5, -0.035], [0.8, 0.02, 'out'], [1.6, 0.01], [2.6, 0]], arch: [[0, 0], [0.5, 0.45], [0.8, -0.32, 'out'], [1.05, -0.05], [1.25, -0.28], [1.5, -0.02], [1.72, -0.24], [2.3, 0]], bend: [[0.4, 0], [0.8, 0.10], [1.25, -0.12], [1.72, 0.10], [2.3, 0]],
  neck: [[0, 0], [0.5, -0.38], [0.8, 0.66, 'out'], [1.05, 0.42], [1.25, 0.72], [1.5, 0.45], [1.72, 0.70], [2.1, 0.35], [2.6, 0.02]], hp: [[0, 0], [0.5, -0.35], [0.8, 0.72, 'out'], [1.05, 0.48], [1.25, 0.78], [1.5, 0.5], [1.72, 0.76], [2.1, 0.3], [2.6, 0]], nyaw: [[0.5, 0], [0.8, 0.12], [1.25, -0.16], [1.72, 0.16], [2.3, 0]],
  jaw: [[0, 0.1], [0.6, 0.08], [0.8, 0.95, 'out'], [1.03, 0.45], [1.22, 1, 'out'], [1.48, 0.45], [1.68, 0.95, 'out'], [2.0, 0.7], [2.3, 0.2]], snarl: [[0, 0.4], [0.5, 1], [2.2, 0.9], [2.7, 0.5]],
  ears: [[0, 0.5], [0.5, 1]], mane: [[0, 0.6], [0.8, 1]], shake: [[0.5, 0], [0.7, 0.35], [1.9, 0.18], [2.2, 0]], tl: [[0, 0.3], [0.5, 0], [0.8, 1.2], [1.3, 0.8], [1.75, 1.1]], eye: [[0, 1.2], [0.6, 0.2], [0.8, 0.45], [1.9, 0.4], [2.2, 1.3]] } };
// down: legs slid out from under it, belly on the wet salt; it scrabbles, falls back, scrabbles, and gets up
const slipKeys = (s) => ({ look: [[0, 0], [s * 0.4, 0.4], [s, 1]],
  splay: [[0, 0.3], [0.18, 1, 'out'], [s * 0.40, 1], [s * 0.47, 0.62], [s * 0.54, 1, 'in'], [s - 0.55, 1], [s - 0.42, 0.7], [s - 0.32, 0.8], [s - 0.06, 0, 'out']], roll: [[0, 0], [0.16, 0.34, 'out'], [0.42, -0.16], [s * 0.36, 0.06], [s * 0.47, -0.2], [s * 0.56, 0.14], [s * 0.68, 0], [s - 0.36, 0.12], [s - 0.1, 0]],
  paddle: [[0, 1], [0.35, 0.3], [s * 0.34, 0.15], [s * 0.42, 1], [s * 0.56, 0.9], [s * 0.64, 0.1], [s - 0.62, 0.2], [s - 0.45, 1], [s - 0.12, 0]], bend: [[0, 0], [0.2, 0.4, 'out'], [0.5, -0.15], [s * 0.45, 0.25], [s * 0.56, -0.2], [s - 0.4, 0.12], [s - 0.1, 0]], pitch: [[0, 0], [0.2, -0.16, 'in'], [0.5, 0], [s * 0.47, 0.12], [s * 0.55, -0.05], [s - 0.4, 0.13], [s - 0.1, 0]],
  neck: [[0, 0.3], [0.2, -0.42, 'in'], [0.36, -0.12, 'out'], [0.6, -0.26], [s * 0.36, -0.1], [s * 0.47, 0.32], [s * 0.57, -0.3], [s * 0.7, -0.14], [s - 0.4, 0.22], [s, 0]], hp: [[0, 0.35], [0.22, -0.3, 'in'], [0.4, 0.08], [s * 0.36, -0.05], [s * 0.47, 0.3], [s * 0.57, -0.2], [s * 0.7, -0.05], [s, 0]],
  hyaw: [[0.4, 0], [0.55, 0.32], [0.68, -0.32], [0.8, 0.22], [0.92, -0.1], [1.05, 0]], htilt: [[0, 0], [0.2, 0.35], [0.55, -0.22], [0.68, 0.24], [0.85, -0.1], [1.05, 0]],   // (it shakes the knock out of its head)
  jaw: [[0, 0.5], [0.22, 0.02], [0.4, 0.35], [s * 0.36, 0.2], [s * 0.45, 0.55], [s * 0.8, 0.3], [s, 0.1]], snarl: [[0, 0.8], [0.3, 0.1], [s * 0.4, 0.2], [s * 0.48, 0.8], [s, 0.6]],
  ears: [[0, 1], [s - 0.3, 0.9], [s, 0.4]], mane: [[0, 0.9], [0.3, 0.25], [s, 0.6]], eye: [[0, 1.2], [0.2, 0.05], [0.42, 0.3], [0.55, 0.05], [0.7, 0.5], [0.85, 0.9], [s, 1.1]], squash: [[0.1, 0], [0.2, 0.35, 'out'], [0.4, -0.05], [0.6, 0]], ty: [[0, 0], [0.2, 0.9], [0.5, -0.6], [s * 0.5, 0.7], [s * 0.7, -0.4], [s, 0]], tl: [[0, 0.8], [0.25, 0], [s * 0.47, 0.5], [s * 0.6, 0]] });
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
    this.beads = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 1), new THREE.MeshBasicMaterial({ color: LOOK.color('wrackhound-bead', '#dfe9f4') }), BEADS); this.beads.frustumCulled = false; this.beads.visible = false;
    this.beads.userData.noCollide = this.beads.userData.noCameraFade = true; this.jungle.root.add(this.beads); this.flying = [];
    this.life = new Life(this); this.flow = Object.fromEntries(FLOWS.map((q) => [q, { y: NaN, v: 0, x: NaN }]));   // (its body's springs: where each is, how fast it goes, and what it was last told)
    this.reset();
  }
  reset() {
    Object.assign(this.base, STAND); this.x = this.z = 0; this.yaw = this.face; this.speed = 0; this.turning = 0;
    this.met = this.healed = false; this.gaze = 0; this.voice = 9; this.sick = 0.85; this.line = -1; this.clock = 0; this.count = this.ran = 0; this.force = null; this.last = null;
    this.jig = this.jigV = 0; this.owed = this.skip = 0; this.rage = 0; this.next = 0; this.run = this.gait = this.tense = 0; this.own = 1; this.slide = 0; this.dawdle = 0;
    this.lanes = []; this.rows = this.rings = null; this.flying.length = 0; this.beads.visible = false; this.errand = null; this.turns = 0;
    this.hip = this.yaw; this.hipV = 0; this.pace = 0; this.brake = this.rear = this.wind = this.air = 0; this.reared = false; this.blink = 2; this.flicks = 1.5; this.ear = this.popped = 0; this.lid = 1; this.hurtAt = this.criedAt = -9; for (const q of FLOWS) this.flow[q].y = this.flow[q].x = NaN;
    this.dead.reset(); this.life.reset(); this.play('alone', 9e9, {}); this.plant();
    Object.assign(this.model.pose, this.base, { yaw: this.yaw }); this.model.rage = 0; this.model.t = 0; this.model.reset();
  }
  clearPrints() { this.flying.length = 0; this.beads.visible = false; this.model.pack.n = 0; for (const g of this.model.ghosts) g.on = false; }
  dispose() { this.clearPrints(); this.dead.dispose(); this.beads.removeFromParent(); this.beads.geometry.dispose(); this.beads.material.dispose(); for (const g of this.bands || []) g.dispose(); this.model.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys) { Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.16; }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  // is there ground under all of it at (x, z)? Its high ground ends in steps, and it never goes over one
  firm(x, z, r = 0.16) { const L = this.jungle.land, X = this.home.x + x, Z = this.home.z + z, y = L.at(X, Z); if (abs(y - this.home.y) > 0.09) return false; for (let i = 0; i < 8; i++) if (abs(L.at(X + sin(i * PI / 4) * r, Z + cos(i * PI / 4) * r) - y) > STEP) return false; return true; }
  // how far it can run that way from (x, z), `most` at the furthest, with ground under its body and its nose
  runway(x, z, dx, dz, most) { let d = 0; for (; d < most; d += 0.02) { const X = x + dx * (d + 0.02), Z = z + dz * (d + 0.02); if (hypot(X, Z) > max(RUNROAM, hypot(x, z)) || !this.firm(X, Z) || !this.firm(X + dx * NOSE, Z + dz * NOSE, 0.05) || !this.wet(X, Z)) break; } return min(d, most); }
  // under the film that mirrors it (shore-salt.js `sheetAt`): its reflection runs nowhere else, as it could not be seen there
  wet(x, z) {
    const { uNoise, uMirror: { value: M } } = this.jungle.uniforms, { data, width: n } = uNoise.value.image, X = this.home.x + x, Z = this.home.z + z, wrap_ = (i) => ((i % n) + n) % n;
    const read = (u, v) => { u = u * n - 0.5; v = v * n - 0.5; const i = Math.floor(u), j = Math.floor(v), p = u - i, q = v - j, at = (a, b) => data[(wrap_(j + b) * n + wrap_(i + a)) * 4 + 1]; return mix(mix(at(0, 0), at(1, 0), p), mix(at(0, 1), at(1, 1), p), q) / 255; };
    return hypot(X - M.x, Z - M.y) + 0.5 * (read(X * 0.43 + 0.3, Z * 0.43 + 0.3) - 0.5) + 0.25 * (read(X * 1.9, Z * 1.9) - 0.5) < M.z - 0.025;
  }
  // it walks to (x, z), no further out than `roam`, or than where a run left it: it is never set back in one go
  keepIn(x, z, roam = ROAM) { const d = hypot(x, z), most = max(roam, hypot(this.x, this.z)), k = d > most ? most / d : 1; if (!this.firm(x * k, z * k) && this.firm(this.x, this.z)) return false; this.x = x * k; this.z = z * k; return true; }
  turnTo(yaw, rate, dt, most = TURN * (this.e?.angry ? 1.3 : 1)) { this.yaw += clamp(wrap(yaw - this.yaw) * (1 - Math.exp(-rate * dt)), -most * dt, most * dt); }
  say(mood) { this.voice = 0; if (this.near) sfx.wrackCall(mood); }
  front(k = NOSE, to = _s) { return to.set(this.x + sin(this.yaw) * k, 0, this.z + cos(this.yaw) * k); }
  // walk on, the way it faces, at `v` m/s (it curves round rather than turning on the spot). False: the ground ended
  amble(v, dt, roam) { v = this.pace += (v - this.pace) * (1 - Math.exp(-5 * dt)); const x = this.x, z = this.z; if (!this.keepIn(x + sin(this.yaw) * v * dt, z + cos(this.yaw) * v * dt, roam)) return false; this.speed = hypot(this.x - x, this.z - z) / max(dt, 1e-5) * Math.sign(v); this.paced = true; return true; }

  // ---- its feet, at a walk: each stays where it was put until it steps, one after another, two never in the air on one side for long
  wants(i, to, lead = this.speed * 0.26) { const [a, f] = STANCE[i], y = (i < 2 ? this.yaw : this.hip) + clamp(this.turning, -4, 4) * 0.10; return to.set(this.x + cos(y) * a + sin(y) * (f + lead), 0, this.z - sin(y) * a + cos(y) * (f + lead)); }   // (its forefeet under its chest, its hind feet under its hips)
  plant() { for (const f of this.feet) { this.wants(f.i, _a, f.i < 2 ? 0.07 * this.brake : 0.03 * this.brake); f.x = _a.x; f.z = _a.z; f.t = f.long = 1; f.up = 0; } }   // (braking, its feet are out ahead of it)
  step(f, long, high, lead) { this.wants(f.i, _a, lead); Object.assign(f, { x0: f.x, z0: f.z, x1: _a.x, z1: _a.z, t: 0, long, high }); }
  paw(i) { const f = this.feet[i]; this.step(f, 0.17, 0.03, -0.02); this.wants(i, _a, 0.075); f.x0 = _a.x; f.z0 = _a.z; }   // (a forefoot scrapes the ground back under it)
  walk(dt, free) {
    for (const f of this.feet) {
      if (f.t >= 1) continue;
      f.t = min(1, f.t + dt / f.long); const k = smooth(0, 1, f.t);
      f.x = mix(f.x0, f.x1, k); f.z = mix(f.z0, f.z1, k); f.up = f.high * sin(PI * f.t ** 0.85) ** 1.5;
      if (f.t >= 1) { f.up = 0; this.tread(f); }
    }
    if (this.rear > 0.02 || this.reared) {                            // up on its hind legs: its forefeet hang under its chest, and come down together
      for (const f of this.feet) if (f.i < 2) { this.wants(f.i, _a, 0.05); f.x = mix(f.x, _a.x, this.rear); f.z = mix(f.z, _a.z, this.rear); f.t = 1; f.up = (0.075 + 0.018 * f.i) * this.rear; if (this.reared && this.rear <= 0.02) { f.up = 0; this.tread(f); } }
      this.reared = this.rear > 0.02; if (this.reared) return;
    }
    if (!free) return;
    const quick = abs(this.turning) > 1.6, up = this.feet.filter((f) => f.t < 1); if (up.length > 1 || (up.length && up[0].t < (quick ? 0.2 : 0.55))) return;   // (whipping round, two at a time)
    const far = (i) => this.wants(i, _a).distanceTo(_b.set(this.feet[i].x, 0, this.feet[i].z));
    for (let q = 0; q < 4; q++) {                                     // (whose turn it is, unless it has no need to)
      const i = ORDER[(this.next + q) % 4], f = this.feet[i], need = far(i); if (f.t < 1 || need < 0.022) continue;
      const long = this.healed ? 0.36 : 0.27; this.step(f, long / (1 + abs(this.turning) * 0.25 + max(0, need - 0.09) * 5), 0.024 + min(0.026, need * 0.25)); this.next = (ORDER.indexOf(i) + 1) % 4; break;
    }
  }
  tread(f) { if (!this.near) return; sfx.wrackStep(this.healed ? 0.35 : 0.55); const J = this.jungle; J.weave.spot(J.weave.press, this.home.x + f.x, this.home.z + f.z, 0.04, 0.8); J.ripples?.push(this.home.x + f.x, this.home.z + f.z, 0.03, 0.5); }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: it knows you're there
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills;
    this.sense(dt, P, quiet); this.jelly = body; this.hit = hit; this.knock = knock;
    const toward = this.toward, yaw0 = this.yaw;
    let free = true;
    this.speed = 0; this.rear = 0; this.paced = false;
    if (e.state === 'windup') { free = this.move !== 'forerun' ? !(this.move === 'shake' && this.t > 0.15) : this.run < 0.05 && abs(this.turning) > 0.4; if (this[this.move](S[this.move])) this.rest(S); }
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
    this.own += (this.lanes.length || this.rows || this.move === 'pack' ? -this.own : min(1 - this.own, dt * 4)) * 1; this.own = clamp(this.own, 0, 1);
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - Math.exp(-10 * dt));
    this.sick += ((e.angry ? 1 : this.met ? 0.8 : 0.85) - this.sick) * (1 - Math.exp(-3 * dt)); this.rage += ((e.angry ? 1 : 0) - this.rage) * (1 - Math.exp(-1.6 * dt));
    if (!this.paced) this.pace *= Math.exp(-8 * dt);
    this.follow(dt); this.fly(dt); this.fade3(dt);
    if (this.run > 0.5) this.plant(); else this.walk(dt, free);
    this.dead.update(dt, this, P); this.draw(dt, toward);
  }
  // its hips come round after its chest, and swing a little past; a hard stop, and being out of breath, pass off
  follow(dt) {
    const n = max(1, Math.ceil(dt / 0.008)), h = dt / n, w = this.run > 0.5 ? 22 : 12; for (let k = 0; k < n; k++) { this.hipV += (w * w * wrap(this.yaw - this.hip) - 1.15 * w * this.hipV) * h; this.hip += this.hipV * h; }
    const lag = clamp(wrap(this.yaw - this.hip), -0.95, 0.95); this.hip = this.yaw - lag; this.brake *= Math.exp(-5.5 * dt);
    this.wind = clamp(this.wind + (this.run > 0.5 || this.base.shake > 0.5 ? 1.6 : -0.22) * dt, 0, 1); this.air += dt * (1.9 + 8 * this.wind);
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
  // which attack, by where you are (elites.js asks, then calls begin): every third it runs until it slips; close in front its pack runs abreast, close anywhere else it
  // shakes, but neither twice running; far off, one run
  pick() {
    if (this.force) { const f = this.force; this.force = null; this.count++; this.many = f === 'forerun' ? this.toSlip() : 0; return (this.last = f); }
    const S = this.e.def.skills, n = this.count++, a = abs(wrap(this.toward - this.yaw));
    if (n % 3 === 2) { this.many = this.toSlip(); return (this.last = 'forerun'); }
    if (this.far > 0.55) { this.many = this.e.angry ? this.toSlip() : 1; return (this.last = 'forerun'); }
    const near = this.far < S.abreast.near, want = near && a < 1.1 ? 'abreast' : 'shake';
    if (want === this.last) { const other = want === 'abreast' ? 'shake' : near ? 'abreast' : 'forerun'; if (other === 'forerun') this.many = this.e.angry ? this.toSlip() : 1; return (this.last = other); }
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
    this.play('slip', e.cool, slipKeys(e.cool)); this.fade = 0.08; this.brake *= 0.4; sfx.wrackSkid(); juice.feel('impact'); this.slideAt = S.forerun.slide / 0.3; this.slideYaw = this.yaw;
  }
  cancel() { this.clearPrints(); this.lanes.length = 0; this.rows = this.rings = null; this.slipping = false; this.run = 0; this.plant(); this.play('stand', 9e9, {}); }   // you left its ground (its Warnings are gone with e.tele)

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
  // a bead of salt water bursts at (x, z): grains and drops out to its edge, spray standing up in the middle
  spatter(x, z, r) {
    const { spray, land } = this.jungle, X = this.home.x + x, Z = this.home.z + z, colors = LOOK.list('wrackhound-splash', ['#dfe9f4', '#8fa6c0', '#c8d4e2']);
    spray.burst(CHIP, land, X, Z, 13, r * 0.15, r * 0.5, r, { secs: 0.28, high: 0.08, size: 0.0085, life: 1, colors, hot: this.color });
    spray.burst(PUFF, land, X, Z, this.owner.fx.low() ? 1 : 2, r * 0.1, r * 0.2, r, { secs: 0.3, high: 0.05, size: 0.05, life: 0.5, colors, hot: this.color });
  }
  streak(p, vx, vz, size = 0.014) { this.owner.fx.glow.emit(p, _hot.copy(this.color), size, size * 0.3, 0.24, 0.9, _c.set(vx, 0.12, vz), 0.5); }
  bounce(k) { this.jigV += k; }
  shove(q, v) { this.flow[q].v += v; }                                // knock one of its body's springs: it gives, swings past, and settles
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
    this.play('forerun', 9e9, { mane: [[0, 0.7], [0.3, 1]], ears: [[0, 0.4], [0.2, 1]], look: [[0, 1]], eye: [[0, 1.3], [0.3, 0.75]], tl: [[0, 0.2], [0.15, 0], [0.45, 0.8]], snarl: [[0, 0.3], [0.3, 1]] });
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
        if (u >= w) { L.loose = true; sfx.wrackLoose(); sfx.wrackGhost(ahead); this.quake(L.x, L.z, 1); this.splash(L.x, L.z, 5, 0.35); if (i === this.at) { this.shove('y', 0.35); this.shove('neck', 3.4); this.shove('hp', -3); this.shove('arch', 4); } if (angry && i + 1 < this.many) this.lanes.push({ t0: L.t0 + S.every }); }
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
    if (!L.go) { L.go = true; L.d = 0; this.yaw = L.yaw; this.drop(L.warn); L.warn = null; this.x0 = this.x - L.x; this.z0 = this.z - L.z; sfx.wrackRush(L.len / S.speed); juice.feel('impact'); this.splash(this.x, this.z, 8, 0.6); this.gait = 0.1; this.brake = 0; this.bounce(-5); this.shove('pitch', 2.6); this.shove('arch', -5); this.shove('ahead', 0.5); }   // (off its hind legs, long)
    this.tense = max(0, this.tense - dt * 12); this.run = min(1, this.run + dt * 12);
    const v = S.speed * smooth(-0.04, 0.1, t - (L.start ??= t)) * mix(0.4, 1, smooth(0, 0.18, L.len - (L.d || 0))), was = L.d;   // (it brakes over its last strides)
    L.d = min(L.len, L.d + v * dt); this.gait += (L.d - was) / STRIDE;
    if (Math.floor(L.d / 0.28) !== Math.floor(was / 0.28)) { sfx.wrackRun(); this.splash(this.x - L.dx * 0.1, this.z - L.dz * 0.1, 4, 0.5); this.quake(this.x, this.z, 0.6); }
    const slack = max(0, 1 - L.d / 0.15); this.x = L.x + L.dx * L.d + this.x0 * slack; this.z = L.z + L.dz * L.d + this.z0 * slack; this.speed = v;
    if (Math.random() < 60 * dt) this.streak(this.spot(this.x + (Math.random() - 0.5) * 0.08, this.z + (Math.random() - 0.5) * 0.08, _c, 0.03 + 0.12 * Math.random()), -L.dx * 0.5, -L.dz * 0.5, 0.012);
    // what it sweeps: from its rump to its nose, never outside the lane that was shown
    const a = max(0, was - RUMP), b = min(L.len + NOSE, L.d + NOSE); _dir.set(L.dx, 0, L.dz); this.swept = max(this.swept || 0, b);
    if (!L.caught && laneHits(this.spot(L.x + L.dx * a, L.z + L.dz * a, _b), _dir, b - a, S.width, S.height, this.P, this.jelly)) { L.caught = true; this.struck(S.dmg, this.spot(this.x, this.z, _c), S.knock); juice.feel('impact-big'); }
    if (L.d < L.len) return false;
    L.done = true; this.at++; this.ran++; this.brake = 1; this.bounce(3); this.shove('pitch', -1.6);   // (`brake` carries what is left of its way on over its forefeet)
    this.quake(this.x + L.dx * 0.1, this.z + L.dz * 0.1, 1.2); this.splash(this.x + L.dx * 0.12, this.z + L.dz * 0.12, 8, 0.55);
    if (this.at < this.many) { if (!angry) this.lanes.push({ t0: t + S.again }); return false; }
    this.slipping = this.ran % 3 === 0;                               // every third run its feet go
    return true;
  }
  // a reflection that has got to its end sinks away
  fade3(dt) { if (this.move === 'pack') return; for (const g of this.model.ghosts) if (g.on && g.fade) { g.k = max(0, g.k - dt * 5); if (g.k <= 0) g.on = false; } }

  // Abreast: rows of its reflection run its ground from end to end, from its side of you to yours, each with one hound missing. Lengths in beats: the first row
  // comes up `warn=` in, each `every=` after the last, and `from=` after it comes up its noses are at the line you stood on
  abreastStart(S) {
    const { Q, first } = onBeat(this.owner), angry = this.e.angry, go = first(S.warn * Q), every = (angry ? S.angryEvery : S.every) * Q, from = S.from * Q, n = angry ? S.angryRows : S.rows, L = this.jungle.land;
    const yaw = this.toward, dx = sin(yaw), dz = cos(yaw), T = this.track = { x: this.px, z: this.pz, dx, dz, yaw, from: -S.speed * from, to: 0, lanes: [] };
    // its lanes, side by side, you in the middle one; each as long as the level ground is there
    const level = (o, s) => { for (const w of [-0.5, -0.25, 0, 0.25, 0.5]) { const a = o + w * S.lane, y = L.at(this.home.x + T.x + dx * s + dz * a, this.home.z + T.z + dz * s - dx * a) - this.home.y; if (y > 0.035 || y < -0.06) return false; } return true; };   // (not up the rocks at its edge)
    for (let i = 0; i < LANES; i++) {
      const o = (i - (LANES - 1) / 2) * S.lane, one = { o, a: 0, b: 0 }; let a = null;
      for (let s = T.from; s < 1.6; s += 0.05) { if (level(o, s)) { a ??= s; if (s - a > one.b - one.a) { one.a = a; one.b = s; } } else a = null; }
      T.lanes.push(one); T.to = max(T.to, one.b);
    }
    // the gap walks a lane a row (angry: it skips one), two lanes out and back through you to the other side, where there is ground to stand on
    const mid = (LANES - 1) / 2, open = (k) => { const l = T.lanes[mid + k]; return l.a < -0.08 && l.b > 0.08; }, step = angry ? S.angryStep : S.step; let k = 0, way = this.turns < 0 ? -1 : 1;
    if (!open(way * step) || (!open(way * 2) && open(-way * 2))) way = -way;
    this.rows = Array.from({ length: n }, (_, i) => {
      if (i) { if (abs(k + way * step) > 2 || !open(k + way * step)) way = -way; if (open(k + way * step)) k += way * step; }
      return { go: go + i * every, cross: go + i * every + from, gap: mid + k, nose: T.from };
    });
    const end = this.rows[n - 1].cross + S.settle * Q; this.Q = Q; this.when = { go, end }; this.led = { i: 0, s: min((this.x - T.x) * dx + (this.z - T.z) * dz, -0.5), spring: 0 };
    // its body: it sinks, coils and shuts its mouth, rears, and comes down on the beat with its head thrown up as the first row comes out of the floor; for each row after,
    // it dips and barks them on; then it lets go of it, shakes its head, and is itself again
    const K = { look: [[0, 1], [go - 0.1, 0.3], [go + Q, 0.6], [end, 1]], y: [[0, 0], [go * 0.55, -0.055]], pitch: [[0, 0], [go * 0.5, -0.1]], ahead: [[0, 0], [go * 0.55, -0.05]], arch: [[0, 0.1], [go * 0.55, 0.5]], neck: [[0, 0], [go * 0.5, -0.42]], hp: [[0, 0], [go * 0.5, -0.3]],
      jaw: [[0, 0.2], [go * 0.4, 0.03]], squash: [[0, 0], [go * 0.55, 0.25]], bend: [[0, 0]], nyaw: [[0, 0]], tl: [[0, 0.3], [go * 0.5, 0]], snarl: [[0, 0.5], [go * 0.5, 1], [end - Q, 0.9], [end, 0.4]], mane: [[0, 0.7], [go, 1], [end - Q, 1], [end, 0.6]], ears: [[0, 0.4], [go * 0.4, 1], [end - Q, 0.9], [end, 0.4]], eye: [[0, 1.2], [go * 0.6, 0.35], [go, 1.4], [end, 1.1]] };
    this.rows.forEach(({ go: t }, i) => {
      const k = i ? 0.6 : 1, q = i % 2 ? 1 : -1, up = min(0.2, Q * 0.4), on = (c, ...v) => K[c].push(...v.map(([a, x, how]) => [t + a, x, how]));
      on('y', [-up, i ? -0.04 : 0.02], [0, -0.02 * k, 'in'], [0.16, 0.016 * k, 'out'], [Q * 0.9, 0]); on('pitch', [-up, i ? -0.05 : 0.34], [0, -0.12 * k, 'in'], [0.14, 0.16 * k, 'out'], [Q * 0.9, 0.02]); on('ahead', [-up, -0.04 * k], [0, 0.05 * k, 'in'], [Q * 0.9, 0]); on('arch', [-up, 0.4 * k], [0, -0.35 * k, 'out'], [Q * 0.9, 0]);
      on('neck', [-up, i ? -0.2 : 0.2], [0, 0.1], [0.12, 0.62 * k, 'out'], [Q * 0.8, i ? 0 : 0.5], [Q * 1.2, 0]); on('hp', [-up, -0.2], [0.12, 0.7 * k, 'out'], [Q * 0.8, i ? 0.05 : 0.6], [Q * 1.2, 0]); on('jaw', [-up, 0.05], [0.06, 1, 'out'], [i ? 0.2 : Q * 0.8, i ? 0.7 : 0.8], [Q, 0.15]);
      on('squash', [-up, i ? 0.2 : -0.2], [0, 0.3 * k, 'in'], [0.16, -0.14 * k, 'out'], [Q * 0.9, 0]); on('bend', [-up, 0.12 * q], [0.1, -0.1 * q, 'out'], [Q, 0]); on('nyaw', [-up, 0.2 * q], [0.12, -0.12 * q, 'out'], [Q, 0]); on('tl', [0.1, 1.1, 'out'], [Q, 0.4]);
    });
    K.htilt = [[end - Q * 1.6, 0], [end - Q * 1.35, 0.3], [end - Q * 1.05, -0.28], [end - Q * 0.75, 0.18], [end - Q * 0.4, 0]]; K.shake = [[end - Q * 1.6, 0], [end - Q * 1.2, 0.35], [end - Q * 0.5, 0]];
    this.play('abreast', end, K); sfx.wrackGrowl();
  }
  abreast(S) {
    const t = this.t, R = this.rows, T = this.track, P = this.P, M = this.model.pack, { go } = this.when, body = this.jelly, long = T.to - T.from, mine = (this.px - T.x) * T.dx + (this.pz - T.z) * T.dz, over = (this.px - T.x) * T.dz - (this.pz - T.z) * T.dx;
    if (t < go) this.turnTo(T.yaw, 8, this.dt, 5);
    if (t < go * 0.6 && (this.x - T.x) * T.dx + (this.z - T.z) * T.dz > this.led.s) this.amble(-0.16, this.dt);   // (its weight goes back as it sinks)
    this.rear = smooth(go * 0.55, go - 0.12, t) * smooth(go, go - 0.09, t);
    if (t >= go) this.lead(S, t);
    if (this.now(go - 0.02)) { sfx.wrackLoose(); this.quake(this.x, this.z, 1.6); juice.feel('impact-big'); }
    if (this.now(go)) this.say('angry');
    const beat = (t - go) / this.Q; M.n = 0; M.x = T.x; M.z = T.z; M.yaw = T.yaw; M.beat = beat;
    let ahead = null;                                                  // (the row in front of this one)
    R.forEach((r, i) => {
      if (r.done || (i && t < r.go)) return;
      const was = r.nose, on = t >= r.go; r.nose = on ? S.speed * (t - r.cross) - body.radius : T.from;
      if (!r.warn) {
        const at = this.spot(T.x, T.z, _w, 0.003), g = this.band(i % 4, 0), O = this.owner; r.warn = this.warn('lane', T.x, T.z, g, this.tele('strip'), _a.set(S.lane, 1, long), _c.set(S.lane, S.height, long), T.yaw);
        r.safe = O.mark(this.e, this.band(i % 4, 1), this.white ||= safeSpot('strip'), at, _a.set(S.lane, 1, long), T.yaw);
        if (i) { sfx.wrackGhost(S.from * this.Q); this.quake(this.x, this.z, 0.9); }
      }
      const to = ahead ? ahead.nose - S.depth : T.to, back = r.nose - S.depth; this.lay(r, on ? back : T.from, to, long, S); this.fill(r.warn, on ? (r.nose - T.from) / long : 0);
      // its hounds: up out of the floor where their lane begins, gone into it where it ends, or once they are past you, so they don't stand in your view; and only the lanes near yours have theirs up
      for (let k = 0; on && k < LANES; k++) {
        const l = T.lanes[k], s = r.nose - S.depth / 2; if (k === r.gap || l.b - l.a < 0.1) continue;
        const show = smooth(l.a - 0.02, l.a + 0.16, s) * smooth(l.b + 0.06, l.b - 0.06, s) * smooth(mine + 0.22, mine - 0.06, back) * smooth(S.lane * 3.2, S.lane * 2.2, abs(l.o - over)), x = T.x + T.dx * s + T.dz * l.o, z = T.z + T.dz * s - T.dx * l.o; if (show < 0.02) continue;
        M.put(x, z, show);
        if (this.near && s > l.a && s < l.b && abs(l.o) < 0.5) { if (Math.floor(beat * 2) !== Math.floor((t - this.dt - go) / this.Q * 2)) this.splash(x, z, 3, 0.75); if (Math.random() < 9 * this.dt) this.streak(this.spot(x, z, _c, 0.1 + 0.4 * Math.random()), -T.dx * 0.4, -T.dz * 0.4, 0.013); }
      }
      if (this.now(r.cross - 0.09)) sfx.wrackBite(0.09);
      if (this.now(r.cross)) { juice.feel('impact'); this.quake(T.x, T.z, 0.8); }
      // what it sweeps: every lane but the gap, from where its noses were to where they are, as deep as they are long
      if (on && !r.caught) for (let k = 0; k < LANES; k++) {
        const l = T.lanes[k], a = max(l.a, was - S.depth), b = min(l.b, r.nose); if (k === r.gap || b <= a) continue;
        _dir.set(T.dx, 0, T.dz); if (!laneHits(this.spot(T.x + T.dx * a + T.dz * l.o, T.z + T.dz * a - T.dx * l.o, _b), _dir, b - a, S.width, S.height, P, body)) continue;
        r.caught = true; this.struck(S.dmg, _c.set(P.x - T.dx * 0.1, P.y, P.z - T.dz * 0.1), S.knock); juice.feel('impact-big'); break;
      }
      if (back > T.to || back > mine + 0.55) { r.done = true; this.drop(r.warn); this.drop([r.safe]); }
      ahead = r;
    });
    if (t < this.when.end || R.some((r) => !r.done)) return false;
    this.rows = null; return true;
  }
  // it leads them: it runs in the gap of the row that is on it, a stride or two along with them, and as they pull away it springs across to the next row's gap, a little back again.
  // So the row parts round it, and where it goes the way through is
  lead(S, t) {
    const T = this.track, R = this.rows, L = this.led, dt = this.dt, s = (this.x - T.x) * T.dx + (this.z - T.z) * T.dz, by = (r) => r.cross + (L.s + 0.12 - RUMP) / S.speed;   // (when a row's noses have come up to its hips)
    let i = 0; while (i < R.length - 1 && t > by(R[i + 1]) - 0.42) i++;   // (the row it is with, or springs to)
    const r = R[i], u = t - by(r), mine = (this.px - T.x) * T.dx + (this.pz - T.z) * T.dz, side = abs((this.px - T.x) * T.dz - (this.pz - T.z) * T.dx - T.lanes[r.gap].o);
    if (!i && u < -0.45) return;                                       // (it calls first)
    if (L.i !== i) { L.i = i; L.spring = i ? 1 : 0; if (i) { sfx.wrackScrabble(); this.splash(this.x, this.z, 6, 0.5); } }
    const o = T.lanes[r.gap].o, along = 0.16 * smooth(0, 0.55, u), most = side < 0.45 ? mine - 0.4 : 9, to = min(L.s + along, most), x = T.x + T.dx * to + T.dz * o, z = T.z + T.dz * to - T.dx * o, dx = x - this.x, dz = z - this.z, d = hypot(dx, dz);
    const v = min(d / max(dt, 1e-5), min(0.95, d * 9 + 0.05)); if (d > 1e-4 && dt > 0) { const X = this.x + dx / d * v * dt, Z = this.z + dz / d * v * dt; if (this.firm(X, Z, 0.12)) { this.x = X; this.z = Z; } }
    const moves = smooth(0.12, 0.4, v); this.run = moves > this.run ? min(moves, this.run + dt * 12) : this.run; this.gait += (v * dt / STRIDE + (moves > 0.1 ? dt * 0.8 : 0)) * (dx * sin(this.yaw) + dz * cos(this.yaw) < -0.5 * d ? -1 : 1);   // (backing off, its legs go backwards)
    this.turnTo(T.yaw + clamp((dx * T.dz - dz * T.dx) * 3, -0.75, 0.75) * moves, 12, dt, 7);
    if (L.spring && this.run < 0.35 && u > -0.12) { L.spring = 0; this.brake = 0.6; this.bounce(2); this.quake(this.x, this.z, 0.7); this.splash(this.x, this.z, 5, 0.4); }
  }
  // a row's mark: a strip down every lane that will be run (white: the one that won't), from its hounds to the tails of the row before. One shape, one draw
  band(i, white) {
    return (this.bands ||= [])[i * 2 + white] ||= (() => {
      const n = white ? 1 : LANES, P = new Float32Array(n * (LONGWAYS + 1) * 6), N = P.map((_, q) => (q % 3 === 1 ? 1 : 0)), U = new Float32Array(n * (LONGWAYS + 1) * 4), ix = [], G = new THREE.BufferGeometry();
      for (let k = 0; k < n; k++) for (let j = 0; j <= LONGWAYS; j++) { const q = (k * (LONGWAYS + 1) + j) * 2; U[q * 2 + 2] = 1; if (j < LONGWAYS) ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); }
      G.setAttribute('position', new THREE.BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage)); G.setAttribute('normal', new THREE.BufferAttribute(N, 3)); G.setAttribute('uv', new THREE.BufferAttribute(U, 2).setUsage(THREE.DynamicDrawUsage)); G.setIndex(ix); G.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3); return G;
    })();
  }
  lay(r, from, to, long, S) {
    const T = this.track, i = this.rows.indexOf(r) % 4;
    for (let white = 0; white < 2; white++) {
      const { position: p, uv } = this.band(i, white).attributes;
      for (let k = 0; k < (white ? 1 : LANES); k++) {
        const l = T.lanes[white ? r.gap : k], a = max(l.a, from), b = min(l.b, to), none = b <= a || (!white && k === r.gap), w = none ? 0 : 0.47;
        for (let j = 0; j <= LONGWAYS; j++) { const s = none ? 0 : mix(a, b, j / LONGWAYS), q = (k * (LONGWAYS + 1) + j) * 2, y = 1 - (s - T.from) / long; for (let e = 0; e < 2; e++) { p.setXYZ(q + e, l.o / S.lane + (e ? w : -w), 0, s / long); uv.setY(q + e, y); } }
      }
      p.needsUpdate = uv.needsUpdate = true;
    }
  }

  // Shake: it plants its feet and shakes from its head to its hips, and the salt flies: a ring of beads far out, then one close in, then (angry) the far one again
  shakeStart(S) {
    const n = this.e.angry ? S.angryWaves : S.waves, w = S.windup; this.when = { lands: Array.from({ length: n }, (_, i) => w + i * S.every) }; const last = this.when.lands[n - 1], end = last + S.settle;
    this.rings = []; this.x1 = this.x; this.z1 = this.z; this.y1 = this.yaw;
    // for each ring one throw of its whole coat: its head goes down and off to one side, whips over, and that runs down its neck, its mane, its back, its hips and out at the tip of its tail
    const K = { look: [[0, 0.6], [0.12, 0]], whip: [[0, 0]], wave: [[0, -0.2]], shake: [[0, 0]], y: [[0, 0]], pitch: [[0, 0]], ahead: [[0, 0]], arch: [[0, 0]], neck: [[0, 0]], hp: [[0, 0]], nyaw: [[0, 0]], htilt: [[0, 0]], sway: [[0, 0]], tl: [[0, 0.2]], ty: [[0, 0]], squash: [[0, 0]], mane: [[0, 0.6]], jaw: [[0, 0.1]],
      snarl: [[0, 0.4], [0.3, 0.7], [end, 0.4]], ears: [[0, 0.5], [0.2, 1], [last, 1], [end, 0.4]], eye: [[0, 1], [0.2, 0.05], [last, 0.05], [last + 0.15, 1.2]] };
    this.when.lands.forEach((at, i) => {
      const q = i % 2 ? -1 : 1, t = at - THROW, on = (c, ...v) => K[c].push(...v.map(([a, x, how]) => [t + a, x, how]));
      on('whip', [-0.04, 0], [0.04, 1, 'out'], [0.4, 0.9], [0.48, 0]); on('wave', [-0.04, -0.2], [0.02, -0.05], [0.4, 1.05]);
      on('y', [-0.02, -0.05], [0.16, 0.012, 'out'], [0.3, -0.015], [0.44, 0]); on('pitch', [-0.02, -0.12], [0.18, 0.1, 'out'], [0.34, -0.06], [0.46, 0]); on('ahead', [-0.02, 0.045], [0.24, -0.03], [0.46, 0]); on('arch', [-0.02, 0.4], [0.2, -0.22], [0.34, 0.25], [0.46, 0.05]);
      on('neck', [-0.02, -0.5], [0.16, 0.12, 'out'], [0.42, 0]); on('hp', [-0.02, -0.3], [0.16, 0.2, 'out'], [0.42, 0]); on('nyaw', [-0.02, 0.5 * q], [0.1, -0.35 * q, 'out'], [0.26, 0.12 * q], [0.4, 0]); on('htilt', [-0.02, 0.5 * q], [0.1, -0.4 * q, 'out'], [0.3, 0]);
      on('sway', [0.1, 0], [0.24, 0.3 * q], [0.36, -0.2 * q], [0.46, 0]); on('squash', [-0.02, 0.35], [0.16, -0.2, 'out'], [0.4, 0]); on('mane', [-0.02, 0.15], [0.14, 1, 'out'], [0.42, 0.8]); on('jaw', [-0.02, 0.05], [0.1, 0.4], [0.4, 0.15]); on('tl', [0.2, 0.1], [0.36, 1.1, 'out'], [0.5, 0.3]);
    });
    K.neck.push([last + 0.14, 0.34, 'out'], [end, 0]); K.hp.push([last + 0.14, 0.28, 'out'], [end, 0]); this.play('shake', end, K);
    sfx.wrackShake(last - 0.05);
  }
  shake(S) {
    const t = this.t, { lands } = this.when, O = this.owner;
    // the water leaves it as the throw goes by: off its head, its mane, its back
    lands.forEach((at) => { for (let k = 0; k < 4; k++) if (this.now(at - THROW + 0.08 + k * 0.06)) { const f = 0.17 - 0.09 * k; this.owner.fx.burst(this.spot(this.x + sin(this.yaw) * f, this.z + cos(this.yaw) * f, _b, 0.24 - 0.02 * k), LOOK.list('wrackhound-splash', ['#dfe9f4', '#8fa6c0', '#c8d4e2']), 9, 0.004, 0.75, this.home.y); } });
    lands.forEach((at, i) => {
      const near = i % 2, n = near ? S.inners : S.outers, R = near ? S.inner : S.outer, spin = this.y1 + (near ? PI / n : 0) + (i > 1 ? PI / n : 0), from = at - S.tell;
      if (this.now(from)) { this.rings[i] = this.warn('disc', this.x1, this.z1, this.beadGeo(i, n, R, S.radius, spin), this.tele('circle'), _a.set(1, 1, 1), _c.set(R + S.radius, S.height, R + S.radius), spin); for (let k = 0; k < n; k++) if (this.bead(spin + k * TAU / n, R)) for (let b = 0; b < 10; b++) { const u = Math.random(), off = S.tell - THROW + 0.1 + 0.16 * u; this.flying.push({ t: -off, long: S.tell - 0.02 - off, from: 0.15 - 0.28 * u, a: spin + k * TAU / n, r: R, dx: (Math.random() - 0.5) * S.radius * 1.3, dz: (Math.random() - 0.5) * S.radius * 1.3, high: 0.05 + 0.1 * Math.random(), size: 0.003 + 0.004 * Math.random() }); } }
      const w = this.rings[i]; if (!w) return;
      if (t < at - 1e-7) { this.fill(w, (t - from) / S.tell); return; }
      this.drop(w); this.rings[i] = null; juice.feel('impact'); this.quake(this.x1, this.z1, 0.9);
      let hit = false;
      for (let k = 0; k < n; k++) {
        const a = spin + k * TAU / n; if (!this.bead(a, R)) continue; const x = this.x1 + sin(a) * R, z = this.z1 + cos(a) * R, c = this.spot(x, z, _w), P = this.P;
        O.fx.impact(_c.copy(c).setY(c.y + 0.012), this.color, 0.022, 5); this.spatter(x, z, S.radius); if (k < 3) sfx.wrackBead();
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
      f.t += dt; if (f.t < 0 || f.t > f.long || n >= BEADS) continue;
      // off its back, over and down: a drop, drawn out along the way it flies
      const u = f.t / f.long, X = this.x1 + sin(this.y1) * f.from, Z = this.z1 + cos(this.y1) * f.from, tx = this.x1 + sin(f.a) * f.r + f.dx, tz = this.z1 + cos(f.a) * f.r + f.dz, p = this.spot(mix(X, tx, u), mix(Z, tz, u), _b); p.y += mix(0.23, 0.004, u) + f.high * 4 * u * (1 - u);
      _dir.set(tx - X, -0.226 + f.high * 4 * (1 - 2 * u), tz - Z); const v = _dir.length() || 1; B.setMatrixAt(n++, _m.compose(p, _q.setFromUnitVectors(_up, _dir.divideScalar(v)), _s.set(f.size, f.size * 5, f.size)));
    }
    if (this.flying.every((f) => f.t > f.long)) this.flying.length = 0;
    B.count = n; B.visible = n > 0; B.instanceMatrix.needsUpdate = true;
  }

  // ---- beaten: it isn't broken, it's well
  beaten() {
    this.clearPrints(); this.healed = true; this.lanes.length = 0; this.rows = this.rings = null; this.slipping = false; this.tense = 0; if (this.run > 0.5) this.plant(); this.run = 0; this.thawed = 0;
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
    this.rear = 0; this.follow(dt); this.walk(dt, free); this.dead.update(dt, this, P); this.draw(dt, this.toward);
  }

  // ---- what it's doing now, onto the model
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0 : 1, F = this.feet;
    for (let i = 0; i < CH.length; i++) { const q = CH[i], v = K[q] ? read(K[q], t) : STAND[q]; O[q] = B[q] = this.from[q] + (v - this.from[q]) * k; }
    O.run = this.run; O.gait = this.gait; if (this.move !== 'forerun') { this.tense = max(0, this.tense - dt * 5); if (this.move !== 'slip') this.run = max(0, this.run - dt * 6); }
    // low and loaded before it runs, treading from hip to hip, faster and wider as its reflection nears the end; its head up and its forelegs out to stop
    const T = this.tense, rock = T * (0.5 + 0.5 * (this.lanes[this.at]?.f || 0)) * sin(c * 17); O.y -= 0.052 * T; O.ahead -= 0.045 * T; O.pitch -= 0.09 * T; O.arch += 0.28 * T; O.neck -= 0.2 * T; O.hp += 0.12 * T; O.jaw += 0.12 * T; O.sway += 0.14 * rock; O.bend += 0.08 * rock; O.ty += 0.4 * rock;
    if (this.run > 0) { O.neck += 0.1 * this.run; O.jaw += this.move === 'abreast' ? 0 : 0.35 * this.run; }   // (calling its pack, its mouth is for that)
    const stop = this.brake * (1 - this.run * 0.6); O.pitch -= 0.17 * stop; O.neck += 0.42 * stop; O.arch += 0.42 * stop; O.ahead += 0.06 * stop; O.y -= 0.022 * stop;
    // walking: everything comes from its feet. The chest turns with the foreleg that reaches, the hips with the hind one, so its back winds from side to side; the side
    // whose foot is off the ground drops; it sinks between two strides, head after shoulders
    const go = clamp(this.speed / STROLL, 0, 1.3) * (1 - this.run), on = 1 - this.run, reach = (f) => { const y = f.i < 2 ? this.yaw : this.hip; return clamp((f.x - this.x) * sin(y) + (f.z - this.z) * cos(y) - STANCE[f.i][1], -0.09, 0.09); }, a = F.map(reach), fore = (a[1] - a[0]) * on, hind = (a[3] - a[2]) * on;
    const lag = wrap(this.yaw - this.hip); O.yaw = this.yaw - lag * 0.5 + (fore + hind) * 0.8; O.bend += lag + (fore - hind) * 2;
    O.y += 0.06 * (F[0].up + F[1].up + F[2].up + F[3].up) - 0.18 * (abs(fore) + abs(hind)); O.roll += (2.2 * (F[1].up - F[0].up) + 1.2 * (F[3].up - F[2].up)) * calm; O.sway += 4 * (F[3].up - F[2].up) * calm; O.pitch += (1.5 * (F[0].up + F[1].up) - 0.9 * (F[2].up + F[3].up) - 0.5 * (abs(fore) - abs(hind))) * (1 - this.rear) * calm;
    O.neck -= 0.12 * go + 2.4 * abs(fore) * calm; O.hp += 1.5 * abs(fore) * calm; O.nyaw -= fore * 1.7 * calm; O.roll -= clamp(this.turning, -4, 4) * 0.035 * calm; O.htilt += clamp(this.turning, -3, 3) * 0.05 * calm; O.ty += 0.12 * sin(c * 0.9) - hind * 3;
    if (this.move === 'stand' && this.met && !this.healed) { O.mane = max(O.mane, 0.6); O.ears = max(O.ears, 0.35 + 0.2 * sin(c * 1.3)); O.snarl = max(O.snarl, 0.35 + 0.35 * smooth(0.2, 1, sin(c * 0.8))); O.jaw += 0.12 * smooth(0.3, 1, sin(c * 0.8)); }
    // alive: it breathes, harder after a run; stands on one side, then the other; blinks; an ear turns; as it snarls it quivers
    const rest = 1 - max(go, this.run, T), chance = abs(sin(c * 91.7)); O.puff = sin(this.air) * (0.45 + 0.55 * this.wind); O.jaw += (0.05 + 0.09 * sin(this.air)) * this.wind; O.neck += 0.03 * O.puff; O.sway += 0.05 * sin(c * 0.71) * rest * calm; O.roll += 0.03 * sin(c * 0.71 - 0.5) * rest * calm; O.hyaw += 0.06 * sin(c * 0.53) * sin(c * 1.7) * rest; O.jaw += 0.025 * O.snarl * sin(c * 47);
    if ((this.blink -= dt) < 0) { this.blink = 1.2 + 3.4 * chance; this.lid = 0; } this.lid += dt; O.eye *= 1 - 0.95 * smooth(0, 0.06, this.lid) * smooth(0.17, 0.09, this.lid);
    if ((this.flicks -= dt) < 0) { this.flicks = 0.7 + 2.6 * chance; this.ear = chance > 0.5 ? 1 : -1; } this.ear *= Math.exp(-9 * dt); O.flick += this.ear;
    this.jigV += (-150 * this.jig - 10 * this.jigV) * min(dt, 0.04); this.jig += this.jigV * min(dt, 0.04); O.squash += clamp(this.jig * 0.05, -0.3, 0.3) * calm;
    // hit: it buckles away from you, its head thrown aside, ears flat, eyes shut, teeth bared; less while it is at something, or was hit a moment ago
    const pop = e?.dead ? 0 : e?.hitPop || 0, live = e?.dead ? 0 : 1; O.roll += (e?.flinch || 0) * 0.3 * live; O.pitch += (e?.tilt || 0) * 0.25 * live; O.squash += pop * 0.16; O.eye *= 1 - pop * 0.7; O.ears = max(O.ears, pop); O.snarl = max(O.snarl, pop);
    if (pop > 0.5 && pop > this.popped && this.hurtAt < c - 0.3) {
      const was = this.hurtAt; this.hurtAt = c;
      if (this.near && this.criedAt < c - 0.55) { this.criedAt = c; sfx.wrackHurt(); sfx.wrackChime(0.5); }   // (its yelp lasts 0.27 s: any closer and a fast attack makes it one long whine)
      const k = (e.state === 'windup' ? 0.4 : 1) * (c - was < 1 ? 0.65 : 1) * calm, off = wrap(toward - this.yaw), q = abs(off) < 0.15 ? (chance > 0.5 ? 1 : -1) : off > 0 ? 1 : -1; this.shove('nyaw', -10 * q * k); this.shove('htilt', 9 * q * k); this.shove('bend', -6 * q * k); this.shove('roll', 3.4 * q * k); this.shove('neck', -6 * k); this.shove('y', -0.6 * k); this.shove('ahead', -0.9 * cos(off) * k);
    }
    this.popped = pop;
    this.voice += dt; if (this.voice < 1) O.jaw = max(O.jaw, smooth(0.02, 0.15, this.voice) * smooth(1, 0.6, this.voice) * 0.5);
    // its head keeps you in sight, its neck a little too
    const want = clamp(wrap(toward - this.yaw), -1.5, 1.5) * O.look * (1 - this.run); this.gaze += (want - this.gaze) * (1 - Math.exp(-9 * dt));
    O.nyaw += this.gaze * 0.45; O.hyaw += this.gaze * 0.55; O.bend += 0.24 * O.nyaw * on; O.arch -= 0.18 * O.neck * on; O.pitch += 0.08 * O.neck * on; O.y += 0.007 * O.shake * abs(sin(c * 15.5)) * calm;   // (its shoulders go some of the way with its head)
    this.settle(O, dt); O.x = this.x + sin(this.yaw) * O.ahead; O.z = this.z + cos(this.yaw) * O.ahead;
    for (const q in REST) M.pose[q] = O[q];
    M.sick = this.sick; M.line = this.line; M.hope = this.healed ? 1 : this.met ? 0.2 : 0.1; M.rage = this.healed ? 0 : this.rage; M.own = this.own;
    M.uniforms.uFlash.value = pop * LOOK.num('wrackhound-flash', 0.14);
    if (this.owner?.unseen(e)) return; this.owed += dt; if (this.far > 2.8 && e?.state !== 'windup' && ++this.skip % 4) return;
    M.update(this.owed); this.owed = 0;
  }
  // what it is told, through its body's springs (FLOW), in small steps so it is the same at any frame rate
  settle(O, dt) {
    const n = max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < FLOWS.length; i++) {
      const q = FLOWS[i], s = this.flow[q], [hz, damp, lead] = FLOW[q], x = O[q]; if (!Number.isFinite(s.y) || !(dt > 0)) { s.y = s.x = x; s.v = 0; continue; }
      const w = TAU * hz, go = (x - s.x) / dt; for (let k = 1; k <= n; k++) { s.v += (w * w * (s.x + go * h * k - s.y) + damp * w * (lead * go - 2 * s.v)) * h; s.y += s.v * h; } s.x = x; O[q] = s.y;
    }
  }
}
