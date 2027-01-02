// The Broodkeeper's fight: the Morrowstrand's leafy sea dragon father (his body and his weed: src/broodkeeper-model.js; his numbers: content/elites.kdl; the low holed wall and its arch behind
// him: `pipes` in src/coast-rocks.js; his life once he is well: src/broodkeeper-life.js).
//
// He kept his eggs so safe that they can't get out: each has a pearl grown round it. He hangs in the air as if the sea still stood there, sways when the weed sways, and never comes straight at
// you: side on, one eye on you and the other on the eggs.
//   sip      his head tips back and every leaf lies flat: then a long lane drags you in to his mouth, and it snaps. Step aside, or jump
//   whistle  he blows down into the wall and the wind comes out along its foot, one hole after another. Stand before the hole that has just blown. Then he turns away from
//            you and counts his eggs, for count= s: your moment
//   drift    he goes out like a light, and there is one clump of weed more than there was. All of them bow together when the wind comes; one bows late. Hit it and he is Stunned; leave it, and
//            his pearls light up and he strikes out of it
//   swing    his tail takes hold of the arch and he swings out over the ground on a curve through you, and back the same way
//   curl     too close: he draws a breath and rolls up, his rings lock, and every spine stands out; angry, the spines fly
//   eight    his whole length swims a figure of eight round you, and each loop in turn pulls tight on what is in it. Change loops just before he crosses the middle (its figure: src/broodkeeper-eight.js)
// And up on his wall nobody stays: the weed bows, and the wind takes you down to him (`shrug`).
// Never the same twice running; every third is the whistle. Under angry= of his Health his leaves tear off and take root, false clumps that keep time with the rest; then he hardly rests: he bites
// twice, strikes from three places, swings twice, turns back on his figure of eight and blows the row there and back.
// Between attacks he comes at you and doesn't: `THREATS`.
//
// How he moves: `swim` takes him to a place, no faster than he can turn his weight; every move is a set of `keys` (channel: [[time, value, ease], …], s) read over REST, and what they ask for
// follows on springs (FLOW), so one move runs into the next. His tail and his leaves are later still: the model does that by itself.
import * as THREE from 'three';
import { BroodkeeperModel, REST, TORN, smooth } from './broodkeeper-model.js';
import { TeleMaterial, blastHits, coneHits, hostile, laneHits } from './vfx.js';
import { Eight, EYE, LONG, NEVER, WIDE, along, back, inside, loopGeometry, pace } from './broodkeeper-eight.js';
import { onBeat } from './on-beat.js';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { juice } from './juice.js';
import { Life } from './broodkeeper-life.js';
import { read } from './barrowback.js';
import { IS_TOUCH } from './touch.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, PI, max, min, exp, floor } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a)), CH = Object.keys(REST).filter((q) => !['x', 'y', 'z', 'yaw'].includes(q));
const HIGH = 0.29, SNOUT = 0.25, LATE = 0.42, SEEN = 0.42, GUST = { warn: 0.3, at: 0.75, push: 1.6, fall: 0.7 };              // how high he hangs (m); how far his mouth is before his middle; how late his clump bows (s); how near you must be to make him out in it; the wind over his wall: s up there till the weed bows, till it takes you, and how fast (m/s) off the wall and as you fall
// how what he is told reaches his body: how fast (Hz), how damped (under 1 it swings past and settles), how much it leads
const FLOW = { pitch: [2.6, 0.5, 1.2], roll: [2.4, 0.45, 1], neck: [3, 0.5, 1.4], nyaw: [2.8, 0.5, 1.2], head: [3.8, 0.5, 1.6], hyaw: [3.6, 0.5, 1.4], belly: [2.6, 0.5, 1.1], tail: [2.6, 0.42, 1.2], tail2: [2.4, 0.4, 1.2], curl: [2.3, 0.4, 1.2], tyaw: [2.4, 0.42, 1.1], tyaw2: [2.1, 0.38, 1.1], ruff: [6, 0.42, 1.6], flat: [3.4, 0.6, 1.4], spread: [2.8, 0.4, 1.2], breath: [3, 0.6, 1.2], leaf: [3, 0.7, 1], gape: [7, 0.55, 1.2] };
const FLOWS = Object.keys(FLOW), CLUMPS = 5;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3(), _dir = new THREE.Vector3(), _hot = new THREE.Color();

// ------------------------------------------------------------------ what he does between attacks
// round his eggs, head bent to them: how he waits, and how he counts
const NEST = { pitch: 0.75, neck: 0.08, head: -2.1, belly: 0.55, tail: 1.05, tail2: 1.1, curl: 2.2 };
const nest = (from = 0, k = 1) => Object.fromEntries(Object.entries(NEST).map(([q, v]) => [q, [[from, REST[q]], [from + 0.5, mix(REST[q], v, k)]]]));
// he sees you: up out of his coil, a breath all the way down him, and then he roars at you with everything he has standing out
const WAKE = { secs: 3, call: 1.05, keys: { pitch: [[0, 0.75], [0.7, 1.15, 'out'], [0.95, 1.2], [1.15, 0.1, 'out'], [2.3, 0.2], [3, REST.pitch]], neck: [[0, 0.1], [0.8, 1.2, 'out'], [1.0, 1.25], [1.15, 0.1, 'out'], [2.2, 0.2], [3, REST.neck]], head: [[0, -2.1], [0.45, -1.5, 'out'], [0.95, -1.9], [1.15, -0.35, 'out'], [2.2, -0.45], [3, REST.head]], tail: [[0, 1.05], [0.9, 0.2], [1.2, 0.6], [3, REST.tail]], tail2: [[0, 1.1], [0.9, -1.2, 'out'], [3, REST.tail2]], curl: [[0, 2.2], [0.9, -3, 'out'], [1.25, -0.9, 'out'], [3, REST.curl]], ruff: [[0.5, 0], [1.0, 0.3], [1.15, 2, 'out'], [2.3, 1.5], [3, 0.2]], spread: [[0.6, 0], [1.0, -0.4], [1.15, 2.4, 'out'], [2.2, 1.4], [3, 0]], breath: [[0.2, 0], [0.95, 2], [1.2, -0.4], [2.2, -1], [3, 0]], gape: [[0.8, 0.06], [1.0, 0.2], [1.12, 1.25, 'out'], [2.2, 1.1], [2.5, 0.06]], eye: [[0, 0.7], [0.3, 1]] } };
// hurt past bearing: he shudders from his nose down, the leaves come off him, and what is under them is worse
const TEAR = { secs: 2.6, loose: [0.65, 1.5], call: 0.75, keys: { pitch: [[0, REST.pitch], [0.55, 1.2, 'out'], [0.8, -0.1, 'out'], [1.8, 0.1], [2.6, REST.pitch]], head: [[0, REST.head], [0.5, -2.2, 'out'], [0.8, -0.3, 'out'], [1.7, -0.4], [2.4, REST.head]], neck: [[0, REST.neck], [0.5, -0.3, 'out'], [0.8, 1.0, 'out'], [1.7, 0.8], [2.6, REST.neck]], nyaw: [[0.6, 0], [0.8, 0.6], [1.0, -0.6], [1.2, 0.5], [1.4, -0.45], [1.6, 0.25], [1.9, 0]], roll: [[0.6, 0], [0.85, -0.6], [1.05, 0.6], [1.25, -0.5], [1.45, 0.4], [1.8, 0]], tyaw: [[0.6, 0], [0.9, 0.9], [1.1, -0.9], [1.3, 0.7], [1.5, -0.5], [1.9, 0]], tail: [[0, REST.tail], [0.55, 1.3], [0.85, 0.2, 'out'], [2.4, REST.tail]], curl: [[0, REST.curl], [0.55, 2.6, 'out'], [0.85, -2.4, 'out'], [2.4, REST.curl]], breath: [[0, 0], [0.5, 1.8], [0.9, -0.8], [2, 0]], ruff: [[0.4, 0], [0.75, 2.4, 'out'], [1.8, 1.7], [2.6, 0.5]], spread: [[0.4, -0.4], [0.7, 2.6, 'out'], [1.6, 1], [2.6, 0]], gape: [[0.5, 0.06], [0.72, 1.3, 'out'], [1.8, 1.1], [2.1, 0.06]], eye: [[0, 1], [0.4, 0.2], [0.65, 1]] } };
// found out: his leaves fly up, his tail lets go of everything, and he hangs there
const STUN = (s) => ({ pitch: [[0, 0.9], [0.2, -0.4, 'out'], [s * 0.7, 0], [s, REST.pitch]], roll: [[0, 0], [0.25, 0.9, 'out'], [0.6, -0.4], [s, 0]], neck: [[0, 0.9], [0.2, -0.5, 'out'], [s * 0.8, -0.2], [s + 0.2, REST.neck]], head: [[0, -0.5], [0.25, -1.1], [0.5, -0.5], [s, REST.head]], tail: [[0, 0], [0.3, -0.1], [s, REST.tail]], tail2: [[0, 0.1], [0.3, -0.2], [s, REST.tail2]], curl: [[0, 0.4], [s * 0.8, 0.2], [s + 0.2, REST.curl]], spread: [[0, 0], [0.12, 2.4, 'out'], [s, 0.4], [s + 0.3, 0]], ruff: [[0, 0], [0.1, 1], [0.6, 0]], gape: [[0, 0], [0.1, 1.1], [s, 0.3], [s + 0.2, 0.06]], eye: [[0, 1], [0.12, 0.05], [0.5, 0.4], [0.62, 0.05], [s, 1]] });
// between attacks, none of it hits: he darts his jaws at you and snatches them back; rears with his sail up; shudders till his armor rattles. [s, what is heard and when, m/s at you, keys]
const THREATS = [
  { secs: 0.85, cue: [0.2, 'brood-hiss', 1], at: 0.24, go: 0.75, keys: { neck: [[0, REST.neck], [0.2, 1.3, 'out'], [0.34, -0.15, 'out'], [0.48, 0], [0.85, REST.neck]], head: [[0, REST.head], [0.2, -1.8, 'out'], [0.34, -0.5, 'out'], [0.85, REST.head]], pitch: [[0, REST.pitch], [0.2, 0.85, 'out'], [0.36, 0.05, 'out'], [0.85, REST.pitch]], gape: [[0.05, 0.1], [0.3, 1.1, 'out'], [0.42, 0, 'in'], [0.6, 0.06]], curl: [[0, REST.curl], [0.2, -2.9], [0.5, -1.2], [0.85, REST.curl]], ruff: [[0, 0], [0.3, 0.8, 'out'], [0.85, 0]] } },
  { secs: 1.2, cue: [0.15, 'brood-stir', 0.9], at: 9, go: 0, keys: { pitch: [[0, REST.pitch], [0.4, 1.1, 'out'], [0.8, 1.05], [1.2, REST.pitch]], neck: [[0, REST.neck], [0.4, 0.9, 'out'], [1.2, REST.neck]], head: [[0, REST.head], [0.4, -2.2, 'out'], [0.8, -2.15], [1.2, REST.head]], ruff: [[0, 0], [0.4, 1.5, 'out'], [0.8, 1.4], [1.2, 0]], spread: [[0, 0], [0.4, 1.8, 'out'], [1.2, 0]], breath: [[0, 0], [0.45, 1.6], [1.1, -0.4], [1.2, 0]], gape: [[0.1, 0.06], [0.4, 0.55], [0.9, 0.45], [1.2, 0.06]], tail2: [[0, REST.tail2], [0.5, -1.3], [1.2, REST.tail2]] } },
  { secs: 0.9, cue: [0.05, 'brood-rustle', 0.9], at: 9, go: 0, keys: { roll: [[0, 0], [0.12, 0.35], [0.24, -0.35], [0.36, 0.3], [0.48, -0.25], [0.6, 0.15], [0.8, 0]], nyaw: [[0, 0], [0.14, -0.3], [0.26, 0.3], [0.38, -0.25], [0.5, 0.2], [0.75, 0]], tyaw: [[0, 0], [0.18, 0.5], [0.3, -0.5], [0.42, 0.45], [0.54, -0.35], [0.8, 0]], ruff: [[0, 0], [0.2, 1.2, 'out'], [0.6, 0.9], [0.9, 0]], curl: [[0, REST.curl], [0.4, -2.8], [0.9, REST.curl]] } },
];
// well again. He sinks round his eggs; the pearl goes out of his skin from the tip of his tail to his nose; and he looks up, and one of them moves
const HEAL = { secs: 8, rise: [1.4, 3.8], up: 4.4, first: 5.4, keys: { ...nest(0.3, 1), eye: [[0, 1], [1, 0.1], [3.9, 0.1], [4.3, 1]], spread: [[0, 1], [1, -0.3], [3.8, -0.3], [4.8, 1], [7, 0.3]], breath: [[0, 0.5], [1, -0.6], [4.2, -0.4], [4.8, 1.2], [6, 0]], leaf: [[0, 1]] } };

export class Broodkeeper {
  // spec.jungle: the world he lives in (coast.js)
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new BroodkeeperModel(this.jungle, this.home); this.pose = { ...REST }; this.base = { ...REST }; this.from = { ...REST };
    const ph = IS_TOUCH ? '-phone' : ''; this.camera = { distance: LOOK.num('broodkeeper-camera-distance' + ph, 0.95), pitch: LOOK.num('broodkeeper-camera-tilt' + ph, 0.62), ahead: LOOK.num('broodkeeper-camera-ahead' + ph, 0.2) };   // his fight view (elites.js `view`): lower and further back, so he and his wall are in it
    this.below = 0.09; this.aloft = true; this.flow = Object.fromEntries(FLOWS.map((q) => [q, { y: NaN, v: 0, x: NaN }]));
    this.eightFx = new Eight(this.jungle, this.model.holder, this.model.leaves); this.survey(); this.life = new Life(this); this.reset();
  }
  // what his ground is like: his wall in his own measures, where he can hang (`posts`), and where the weed stands
  survey() {
    const W = this.jungle.rocks.pipes, x0 = this.home.x, z0 = this.home.z, E = W.eye; this.wall = { ox: W.ox, oz: W.oz, holes: W.holes.map((h) => ({ x: h.x - x0, z: h.z - z0, y: h.y - this.home.y, nx: h.nx, nz: h.nz })) };
    this.arch = { x: E.x - x0, z: E.z - z0, y: E.y - this.home.y + E.high, nx: E.nx, nz: E.nz };                  // (its crown, and the way through it out to sea)
    this.ahead = (x, z) => { const q = this.wall, u = x - (W.x - x0), v = z - (W.z - z0), t = u * q.oz - v * q.ox; return -(u * q.ox + v * q.oz) - 0.17 * (t / W.long) ** 2; };      // (how far before the wall a place is)
    this.posts = []; for (let x = -1.1; x < 1.11; x += 0.11) for (let z = -1.1; z < 1.11; z += 0.11) if (hypot(x, z) < 1.12 && this.firm(x, z, 0.17) && this.ahead(x, z) > 0.2) this.posts.push({ x, z });
    // the weed: round the edges of his ground, off his wall's holes, each as far from the rest as there is room for
    const own = Math.abs(sin(x0 * 91.7 + z0 * 37.3)), list = [], far = (p) => min(...list.map((q) => hypot(q.x - p.x, q.z - p.z)), 9); for (let i = 0; i < CLUMPS + 3; i++) { let best = null, good = -9; for (const p of this.posts) { const s = min(far(p), 0.75) + 1.1 * min(hypot(p.x, p.z), 0.7) - 0.6 * max(0, 0.36 - this.ahead(p.x, p.z)) + 0.12 * sin((p.x * 7 + own * 20) * 3 + p.z * 11 + i); if (s > good && far(p) > 0.3) { good = s; best = p; } } if (best) list.push(best); }
    this.model.clumps = list.map((p, i) => ({ x: p.x, z: p.z, tall: 0.21 + 0.07 * abs(sin(i * 7.3 + own * 9)), grown: 0, own: (i * 0.618 + own) % 1, sway: new THREE.Vector3(), turn: i * 2.1 }));
  }
  reset() {
    Object.assign(this.base, REST); this.x = this.arch.x - this.arch.nx * 0.2; this.z = this.arch.z - this.arch.nz * 0.2; this.vx = this.vz = this.vh = 0; this.h = 0.3; this.yaw = atan2(-this.arch.nx, -this.arch.nz) + 1.2; this.turnV = 0; this.side = 1; this.hold = 0;
    this.clearQuills?.call(this.quills ? this : { quills: [] }); this.eightFx.hide(); this.met = this.healed = false; this.sick = 0.9; this.line = -1; this.clock = 0; this.count = 0; this.turn = {}; this.force = null; this.last = null; this.rage = 0; this.show = 0; this.hidden = false; this.warns = []; this.lids = 1; this.blink = 2; this.hurtAt = this.criedAt = -9; this.popped = 0; this.eyes = [0, 1]; this.post = null; this.dwell = 0; this.owed = this.skip = this.perch = 0; this.blown = false; this.gust = 0; this.bowed = 0; this.shed = 0; this.hues = 0; this.beat = 0; this.mood = 1; this.ease = 1; this.glare = 0; this.quills = []; this.blowing = null; this.swoop = null;
    for (const q of FLOWS) this.flow[q].y = this.flow[q].x = NaN; this.model.clumps.forEach((C, i) => { C.grown = i < CLUMPS ? 1 : 0; C.sway.set(0, 0, 0); });
    this.model.torn = 0; this.model.hatched = 0; this.model.rage = 0; this.model.heat = null; this.model.t = 0; this.life.reset(); this.play('alone', 9e9, nest()); Object.assign(this.model.pose, this.base, { x: this.x, z: this.z, y: this.h, yaw: this.yaw }); this.model.reset();
  }
  clearPrints() { this.blowing = null; this.clearQuills(); this.eightFx.hide(); }
  dispose() { this.life.dispose(); this.model.dispose(); this.ribbon?.dispose(); this.track?.dispose(); this.loopGeo?.dispose(); this.eightFx.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }

  // a turn head over tail counts as none once it is done
  unwind() { const n = Math.round((this.base.pitch - REST.pitch) / TAU) * TAU; if (!n) return; this.base.pitch -= n; this.flow.pitch.y -= n; this.flow.pitch.x -= n; this.model.unwind(n); }
  play(move, secs, keys) { this.unwind(); Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.2; }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  level(x, z, off = 0.07) { return abs(this.jungle.land.at(this.home.x + x, this.home.z + z) - this.home.y) < off; }
  firm(x, z, r = 0.1) { if (!this.level(x, z)) return false; for (let i = 0; i < 8; i++) if (!this.level(x + sin(i * PI / 4) * r, z + cos(i * PI / 4) * r)) return false; return true; }
  // how far a lane from (x, z) stays on his ground, `most` at the furthest
  runway(x, z, dx, dz, most, w = 0.06) { let d = 0; for (; d < most; d += 0.03) for (const s of w ? [-w, 0, w] : [0]) if (!this.level(x + dx * (d + 0.03) + dz * s, z + dz * (d + 0.03) - dx * s, 0.1)) return d; return most; }
  // how far he can throw himself that way, over his ground and short of his wall
  room(dx, dz, most, { x, z } = this) { const on = this.runway(x, z, dx, dz, most, 0.04); let d = 0; while (d < on && this.ahead(x + dx * (d + 0.03), z + dz * (d + 0.03)) > 0.12) d += 0.03; return min(d, on); }
  // a lane's Warning cut off the same way, each strip of its width for itself; how far the longest goes is its `len`. `from`: m before (x, z) starts to count
  // (`rock`: and where his wall is)
  cutLane(name, x, z, dx, dz, wide, most, from = 0, rock = true) {
    const whole = this.owner.stripGeo, g = (this.cuts ||= {})[name] ||= whole.clone(), a = whole.attributes.position, b = g.attributes.position, n = whole.parameters.widthSegments + 1, far = [];
    for (let i = 0; i < n; i++) { const s = a.getX(i) * wide; const x0 = x + dx * from + dz * s, z0 = z + dz * from - dx * s, on = this.runway(x0, z0, dx, dz, most, 0); let d = rock ? 0 : on; while (d < on && this.ahead(x0 + dx * (d + 0.03), z0 + dz * (d + 0.03)) > 0) d += 0.03; far.push(from + min(d, on)); }
    for (let i = 1; i < n - 1; i++) far[i] = max(far[i], min(max(...far.slice(0, i)), max(...far.slice(i + 1))));
    const short = min(...far); if (max(...far) - short < 0.3) far.fill(short);      // (no notch in its end, and a straight one where the edge is only ragged)
    g.len = max(0.05, ...far); for (let q = 0; q < a.count; q++) b.setXYZ(q, a.getX(q), 0, a.getZ(q) * far[q % n] / g.len); b.needsUpdate = true; return g;
  }
  // a round or wedge Warning cut off where the ground ends, each way for itself (its uv stay, so it still fills to its rim)
  cut(name, whole, x, z, yaw, reach) {
    const g = (this.cuts ||= {})[name] ||= whole.clone(), a = whole.attributes.position, b = g.attributes.position, n = whole.parameters.thetaSegments + 1;
    for (let i = 0; i < n; i++) { const j = a.count - n + i, w = yaw + atan2(a.getX(j), a.getZ(j)), k = this.runway(x, z, sin(w), cos(w), reach, 0) / reach; for (let q = i; q < a.count; q += n) b.setXYZ(q, a.getX(q) * k, 0, a.getZ(q) * k); }
    b.needsUpdate = true; return g;
  }
  sound(kind, size = 0.7, at = this.model.chest) { if (this.near) bus.emit('coast_sound', { kind, pos: at, size }); }

  // ---- he swims: to (x, z), h over the ground, no faster than `v` m/s, and his weight takes a moment to turn (`grip`: how quick he is off). True once he is there
  swim(x, z, h, v, dt, grip = 4) {
    const dx = x - this.x, dz = z - this.z, d = hypot(dx, dz), go = min(v, d * 3.4), k = 1 - exp(-grip * dt); this.vx += (dx / (d || 1) * go - this.vx) * k; this.vz += (dz / (d || 1) * go - this.vz) * k; this.vh += ((h - this.h) * 3.4 - this.vh) * k;
    this.x += this.vx * dt; this.z += this.vz * dt; this.h += this.vh * dt; this.moved = true; const a = this.healed || this.move === 'alone' || this.move === 'swing' ? 1 : this.ahead(this.x, this.z); if (a < 0.06) { this.x -= this.wall.ox * (0.06 - a); this.z -= this.wall.oz * (0.06 - a); } return d < 0.05;
  }
  // winding up he stands half side on to you, so all of him shows, and comes straight before he strikes: how far off the line, `u` of the way there, straight `by` then
  sideOn(u, by) { return 0.8 * smooth(0, 0.35, u) * smooth(by, by - 0.2, u); }
  turnTo(yaw, rate, dt, damp = 1.7) { const n = max(1, Math.ceil(dt / 0.01)), h = dt / n; for (let i = 0; i < n; i++) { this.turnV += (rate * rate * wrap(yaw - this.yaw) - damp * rate * this.turnV) * h; this.yaw += this.turnV * h; } }
  // the post that is best by `how(p)`; none beside a clump of weed
  best(how, clear = 0.2) { let to = null, good = -1e9; for (const p of this.posts) { if (this.model.clumps.some((C) => C.grown > 0.3 && hypot(C.x - p.x, C.z - p.z) < clear)) continue; const s = how(p, hypot(p.x - this.px, p.z - this.pz)); if (s > good) { good = s; to = p; } } return to || this.posts[0] || { x: 0, z: 0 }; }

  // how well a place shows in your picture (even a phone's narrow one): out past you, and not far to a side
  shows(p) { const E = this.owner.camera.matrixWorld.elements, l = hypot(E[8], E[10]) || 1; const x = p.x - this.px, z = p.z - this.pz; return min(0.5, -(x * E[8] + z * E[10]) / l) - 0.8 * max(0, abs(x * E[10] - z * E[8]) / l - 0.15); }

  // how much of the ground behind you is not there, seen from `p`, d from you (0 to 3)
  brink(p, d, reach) { const dx = (this.px - p.x) / (d || 1), dz = (this.pz - p.z) / (d || 1); let n = 0; for (const q of [0.08, 0.16, 0.24]) if (d + q < reach && !this.level(this.px + dx * q, this.pz + dz * q, 0.1)) n++; return n; }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: he knows you're there
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills; this.sense(dt, P, quiet); this.jelly = body; this.hit = hit; this.knock = knock;
    if (e.state === 'windup') { if (this[this.move](S[this.move], dt)) this.rest(S); }
    else if (!awake) this.alone(dt);
    else {
      if (!this.met) { this.met = true; this.play('wake', WAKE.secs, WAKE.keys); e.cool = max(e.cool, WAKE.secs - 0.2); this.sound('brood-stir', 0.6); }
      else if (this.move === 'alone') this.play('stand', 9e9, {});
      if (e.angry && this.near && this.clock - this.beat > 0.95) { this.beat = this.clock; this.sound('brood-heart', 0.8); }
      if (!e.angry && e.hp < e.maxHp * e.def.angry && !['wake', 'count', 'stun'].includes(this.move)) { e.angry = true; e.cool = max(e.cool, TEAR.secs); this.play('tear', TEAR.secs, TEAR.keys); }
      if (this.move === 'wake' && this.now(WAKE.call)) this.roar();
      if (this.move === 'tear') this.tearing();
      if (this.move === 'count') this.counting(dt); else if (this.move === 'stun') this.swim(this.x, this.z, 0.13, 0.1, dt); else this.sway(dt);
      if (this.t > this.secs) { this.play('stand', 9e9, {}); this.fade = 0.3; }
    }
    if (this.quills.length) this.fly(dt); if (awake || e.state === 'windup') this.shrug(dt);
    this.sick += ((e.angry ? 1 : 0.9) - this.sick) * (1 - exp(-3 * dt)); this.rage += ((e.angry ? 1 : 0) - this.rage) * (1 - exp(-1.6 * dt)); this.draw(dt);
  }
  // the wall is his, and so is the wind over it: stay up on it (or on its arch) and all the weed bows, and then you are blown down to him
  shrug(dt) {
    const W = this.wall, was = this.perch, high = this.P.y > this.home.y + 0.12, up = high && this.ahead(this.px, this.pz) < 0.12; this.perch = clamp(was + (up ? dt : -0.4 * dt), 0, GUST.at + 0.3);
    if (up && was < GUST.warn && this.perch >= GUST.warn) { this.sound('brood-breath', 1, this.P); this.blow(1.4); } if (up && this.perch >= GUST.at && !this.blown) { this.blown = true; this.sound('brood-blow', 1, this.P); } if (!high) this.blown = false; if (!this.blown) return;
    const v = up ? GUST.push : GUST.fall; this.owner.pull = (this.pulling ||= new THREE.Vector3()).set(-W.ox * v, 0, -W.oz * v);      // (off it, and on inland till you are down)
    if (Math.random() < 70 * dt) this.streak(_a.set(this.P.x + W.ox * 0.15 + (Math.random() - 0.5) * 0.3 * W.oz, this.P.y + 0.12 * Math.random(), this.P.z + W.oz * 0.15 - (Math.random() - 0.5) * 0.3 * W.ox), -W.ox * 2, -W.oz * 2, 0.012, 0.28, 0);
  }
  sense(dt, P, quiet) {
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.quiet = quiet; this.px = P.x - this.home.x; this.pz = P.z - this.home.z; this.moved = false;
    this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2.6; this.toward = atan2(this.px - this.x, this.pz - this.z);
  }
  // alone: he hangs before the arch, bent round his eggs, turning them to what light there is
  alone(dt) {
    if (this.move !== 'alone') { this.play('alone', 9e9, nest()); this.fade = 0.8; }
    const A = this.arch, c = this.clock; this.swim(A.x - A.nx * (0.2 + 0.05 * sin(c * 0.31)) + A.nz * 0.08 * sin(c * 0.43), A.z - A.nz * (0.2 + 0.05 * sin(c * 0.31)) - A.nx * 0.08 * sin(c * 0.43), 0.25 + 0.02 * sin(c * 0.7), 0.25, dt, 2); this.turnTo(atan2(-A.nx, -A.nz) + 1.2 + 0.5 * sin(c * 0.23), 1.2, dt); this.eyes = [1, 1];
  }
  // between attacks he keeps abreast of you, side on, near enough to be hit; now and then he goes to your other side, round and never at you
  sway(dt) {
    this.eyes = this.side > 0 ? [0, 1] : [1, 0]; if (this.move === 'wake' && this.t < 0.7) { this.turnTo(this.toward - this.side * 1.2, 4, dt); return; }
    if ((this.dwell -= dt) < 0 || !this.post || hypot(this.post.x - this.px, this.post.z - this.pz) > 0.75) { this.dwell = (this.e.angry ? 0.6 : 0.9) + 0.9 * abs(sin(this.clock * 7.7)); const a = this.toward; this.post = this.best((p, d) => { const b = abs(wrap(atan2(p.x - this.x, p.z - this.z) - a)), go = hypot(p.x - this.x, p.z - this.z); return -3 * abs(d - (this.e.angry ? 0.36 : 0.34)) - 0.7 * abs(go - 0.45) - (b < 0.7 && go > this.far * 0.5 ? 1.2 : 0) + 0.12 * sin(p.x * 31 + p.z * 17 + this.clock); }, 0.12); }
    const T = THREATS.find((q) => q.keys === this.keys), at = T && this.t > T.at && this.t < T.at + 0.12; if (at && this.room(sin(this.toward), cos(this.toward), 0.2) > 0.15) { this.vx += sin(this.toward) * T.go * dt * 9; this.vz += cos(this.toward) * T.go * dt * 9; } if (T && this.now(T.cue[0])) this.sound(T.cue[1], T.cue[2]);
    const w = this.clock * 1.1; this.swim(this.post.x + 0.07 * sin(w), this.post.z + 0.07 * cos(w * 1.27), HIGH + 0.04 * sin(this.clock * 1.7), this.move === 'tear' ? 0.05 : this.e.angry ? 0.55 : 0.4, dt, 2.6);
    if (this.move === 'stand' && (this.mood -= dt) < 0 && this.e.cool > 0.3 && this.far < 1.2) { const n = floor(this.clock * 3.7) % THREATS.length, q = THREATS[this.last === 'curl' ? 1 : n]; this.mood = (this.e.angry ? 0.5 : 1.0) + q.secs; this.play('threat', q.secs, q.keys); }
    const off = wrap(this.yaw - this.toward); if (abs(off) < 0.5 && abs(off) > 0.02) this.side = off < 0 ? 1 : -1; this.turnTo(this.toward - this.side * (T ? 0.75 : 1.1), T ? 5 : 3.4, dt);
  }
  roar() { const c = this.model.mouth; this.sound('brood-roar', 1); this.blow(1.5); this.quake(this.x, this.z, 1.7); juice.feel('impact-big'); this.dust(this.x, this.z, 12, 0.9); for (let i = 0; i < 14; i++) { const a = this.yaw + (Math.random() - 0.5) * 1.1; this.streak(_a.copy(c), sin(a) * 1.4, cos(a) * 1.4, 0.013, 0.4, -0.25 + 0.4 * Math.random()); } }
  tearing() {
    const [a, b] = TEAR.loose, k = smooth(a, b, this.t); this.model.torn = k; if (this.now(TEAR.loose[0])) this.sound('brood-tear', 1); if (this.now(TEAR.call)) this.roar();
    const n = floor(k * TORN.length + 0.01); while (this.shed < n) { this.shed++; const p = this.model.chest, i = this.shed * 2.4; for (let q = 0; q < 3; q++) this.leafBit(_a.copy(p).add(_b.set(sin(i + q) * 0.09, 0.05 - 0.05 * q, cos(i + q) * 0.09)), sin(i + q) * 0.5, cos(i + q) * 0.5); }
    this.model.clumps.forEach((C, i) => { if (i >= CLUMPS) { const g = smooth(b - 0.3, TEAR.secs, this.t - 0.12 * (i - CLUMPS)); if (g > 0 && C.grown === 0) { this.quake(C.x, C.z, 0.6); this.dust(C.x, C.z, 5); } C.grown = max(C.grown, g); } });
  }

  // which attack, by where you are (elites.js asks, then calls begin): every third is the whistle; right by him he curls up; else one of the other four, never the same twice running
  pick() {
    if (this.force) { const f = this.force; this.force = null; this.count++; return (this.last = f); }
    const n = this.count++; if (n % 3 === 2) return (this.last = 'whistle');
    if (this.far < 0.3 && this.last !== 'curl') return (this.last = 'curl');
    const all = ['sip', 'drift', 'swing', 'eight'].filter((q) => q !== this.last && (q !== 'eight' || this.site(this.px, this.pz).fits)), like = { sip: 1 + (this.far > 0.55 ? 1 : 0), eight: this.far < 0.75 ? 1.4 : 0.5, drift: 1.2, swing: hypot(this.px - this.arch.x, this.pz - this.arch.z) < 1.5 ? 1.2 : 0.3 }; for (const q of all) like[q] *= n + 1 - (this.turn[q] ?? -1);      // (the longer one hasn't been seen, the likelier: none is left out of a fight)
    let r = ((this.clock * 7.31 + n * 0.618) % 1) * all.reduce((s, q) => s + like[q], 0);
    this.last = all.find((q) => (r -= like[q]) < 0) ?? all[0]; this.turn[this.last] = n; return this.last;
  }
  begin(name) { this.round = 0; this.post = null; this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e, was = this.move, D = S[was]; e.clearTele(); this.eightFx.hide(); e.state = 'idle'; e.locked = false; this.warns.length = 0; this.hidden = false; this.model.heat = null; this.hold = 0; this.swoop = this.blowing = null; this.base.hide = 0; this.mood = min(this.mood, 0.1); e.cool = D.rest * (e.angry ? 0.5 : 1);
    if (was === 'whistle') { e.cool = e.angry ? D.angryCount : D.count; this.play('count', e.cool, { ...nest(0, 1), head: [[0, REST.head], [0.5, -2.1]], leaf: [[0, 1]], spread: [[0, 0], [0.5, -0.35]] }); this.counted = 0; this.nook = this.best((p, d) => -2 * abs(d - 0.38) - 0.4 * hypot(p.x - this.x, p.z - this.z), 0.14); this.aside = wrap(this.toward + PI + 0.5 * this.side); }      // the opening: his back to you
    else { this.play('stand', 9e9, {}); this.fade = 0.3; }
  }
  cancel() { this.clearQuills(); this.eightFx.hide(); this.warns.length = 0; this.hidden = false; this.model.heat = null; this.hold = 0; this.swoop = this.blowing = null; this.base.hide = 0; this.play('stand', 9e9, {}); }   // you left his ground (his Warnings are gone with e.tele)
  // off his wall to somewhere quiet, near enough to be hit; there one after another he touches them with his nose, and each answers a little
  counting(dt) { this.eyes = [1, 1]; this.swim(this.nook.x, this.nook.z, 0.225, 0.7, dt, 3); this.turnTo(this.aside, 3, dt); const n = floor(this.t / 0.32); if (n > this.counted && this.t < this.secs - 0.25) { this.counted = n; this.sound('brood-count', 0.3 + 0.1 * (n % 6), this.model.eggsAt); } }

  // ---- the attacks' pieces
  get color() { return this.hue ||= hostile('broodkeeper'); }
  tele(shape, half = 0.45) { const k = shape + half; return (this.teles ||= {})[k] ||= new TeleMaterial(this.color, shape, half); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) {
    const O = this.owner, at = this.spot(x, z, _w, 0.003), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume); v.rotation.y = yaw; this.e.tele.push(v); return [f, v];
  }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { if (w) this.owner.dropTele(this.e, w); return null; }
  place(w, x, z, yaw) { const at = this.spot(x, z, _w, 0.003); for (const m of w) { m.position.copy(at); m.rotation.y = yaw; } }
  quake(x, z, k) { const J = this.jungle; J.weave.pulse?.(this.home.x + x, this.home.z + z, k); J.weave.spot(J.weave.press, this.home.x + x, this.home.z + z, 0.1 + 0.05 * k, 1); }
  dust(x, z, n, speed = 0.4) { const p = this.spot(x, z, _b, 0.01); this.owner?.fx.burst(p, LOOK.list('broodkeeper-dust', ['#c9b49a', '#a8937c', '#e2d2ba']), n, 0.004, speed, p.y - 0.01); }
  leafBit(p, vx, vz) { this.owner?.fx.burst(p, LOOK.list('broodkeeper-leaf-bits', ['#8a7a3c', '#5c6640', '#a0584e']), 2, 0.007, 0.3, this.home.y); this.streak(p, vx, vz, 0.01, 0.35); }
  streak(p, vx, vz, size = 0.014, life = 0.24, up = 0.08) { this.owner?.fx.glow.emit(p, _hot.copy(this.healed ? this.model.uniforms.uYolk.value : this.color), size, size * 0.3, life, 0.9, _c.set(vx, up, vz), 0.3); }
  shove(q, v) { this.flow[q].v += v; }                                // knock one of his springs: he gives, swings past, and settles
  blow(k) { this.gust = max(this.gust, k); this.bowed = this.clock; }  // the wind comes: every leaf on his ground bows
  struck(dmg, from, push) {
    const O = this.owner, c = _b.copy(this.P).setY(this.P.y + this.jelly.height * 0.5); this.hit(dmg, 'broodkeeper', from); this.knock(from, push); O.fx.impact(c, this.color, 0.036, 14); O.fx.burst(c, LOOK.list('broodkeeper-dust', ['#c9b49a', '#a8937c', '#e2d2ba']), 6, 0.004, 0.35, this.P.y);
  }

  // Sip. He rears back off you, his head tips up and his leaves go flat along him; the lane follows you until lock=, and then what is in it is drawn to his mouth, and he throws himself down it, jaws
  // first. Angry, he does it twice, the second quicker (again=: of the first's wind-up)
  sipStart(S) {
    const more = this.round + 1 < (this.e.angry ? S.angryTimes : 1), w = S.windup * (this.round ? S.again : 1), h = w + S.hold, end = h + (more ? 0.3 : S.settle), R = REST; this.lane = null; this.caught = false; this.when = { w, h, end }; this.aim = this.toward;
    this.play('sip', end, { head: [[0, R.head], [w * 0.75, -0.3, 'out'], [w, -0.25], [w + 0.08, -1.5, 'in'], [h - 0.14, -1.55], [h - 0.02, -0.15, 'out'], [h + 0.2, -0.9], [end, R.head]], neck: [[0, R.neck], [w * 0.75, 1.35, 'out'], [w, 1.4], [w + 0.1, 0.7, 'in'], [h - 0.15, 1.2], [h - 0.03, 0.05, 'out'], [h + 0.24, 0.35], [end, R.neck]], pitch: [[0, R.pitch], [w * 0.8, 1.15, 'out'], [w + 0.1, 0.5, 'in'], [h - 0.15, 0.95], [h - 0.02, -0.3, 'out'], [h + 0.25, 0.1], [end, R.pitch]], belly: [[0, R.belly], [w, 0.6], [h - 0.12, 0.3], [h, -0.3, 'out'], [end, R.belly]], tail: [[0, R.tail], [w, 0.2], [h - 0.1, -0.3], [h + 0.04, 0.1, 'out'], [end, R.tail]], tail2: [[0, R.tail2], [w, -1.3], [h - 0.1, -1.4], [h + 0.06, 0.2, 'out'], [end, R.tail2]], curl: [[0, R.curl], [w, -3.2], [h - 0.08, -2.6], [h + 0.08, 0.3, 'out'], [end, R.curl]],
      flat: [[0, 0], [w * 0.8, 0.2], [w + 0.05, 1, 'out'], [h, 1], [h + 0.14, 0]], spread: [[0, 0], [w * 0.7, 1.5, 'out'], [w, 1.4], [w + 0.06, 0], [h, 0], [h + 0.08, 2, 'out'], [end, 0]], breath: [[0, 0], [w * 0.7, -1.1], [w, -1.2], [h - 0.05, 1.9], [h + 0.15, 0.2], [end, 0]], gape: [[0, 0.06], [w * 0.5, 0.35], [w, 0.8, 'out'], [h - 0.05, 1.25, 'in'], [h + 0.03, 0, 'in'], [end, 0.06]], ruff: [[0, 0], [w, 0.6], [h, 1.3], [end, 0]], eye: [[0, 1], [w, 1.1], [h + 0.02, 0.1], [h + 0.2, 1]] }); this.sound('brood-draw', 0.7 + 0.2 * this.round);
  }
  sip(S, dt) {
    const t = this.t, { w, h, end } = this.when, L = this.lane ||= { warn: null, len: 0 }; this.eyes = [0, 0];
    if (t < w * S.lock) { this.aim += wrap(this.toward - this.aim) * (1 - exp(-12 * dt)); const m = clamp(this.far - 0.08, 0, SNOUT * 0.6), mx = this.x + sin(this.aim) * m, mz = this.z + cos(this.aim) * m; L.x = mx; L.z = mz; L.dx = sin(this.aim); L.dz = cos(this.aim); L.geo = this.cutLane('sip', mx, mz, L.dx, L.dz, S.width, S.length); L.len = L.geo.len; }
    this.turnTo(this.aim + this.sideOn(t / w, 0.98) * (this.side > 0 ? 1 : -1), 11, dt); this.swim(this.x - (t < w ? sin(this.aim) * 0.05 : 0), this.z - (t < w ? cos(this.aim) * 0.05 : 0), t < w ? 0.33 : t < h ? 0.24 : 0.2, 0.2, dt, t < h ? 5 : 6);
    if (t < h) { L.warn ||= this.warn('lane', L.x, L.z, L.geo, this.tele('strip'), _a.set(S.width, 1, L.len), _c.set(S.width, S.height, L.len), this.aim); this.place(L.warn, L.x, L.z, this.aim); for (const m of L.warn) m.scale.z = L.len; this.fill(L.warn, t / w); }
    if (this.now(h - 0.1)) { const on = this.lunge = this.room(L.dx, L.dz, S.lunge); this.vx += L.dx * on * 7; this.vz += L.dz * on * 7; }      // (on his way before his jaws shut)
    const from = this.spot(L.x, L.z, _b); _dir.set(L.dx, 0, L.dz);
    if (this.now(w)) { this.sound('brood-sip', 1); this.quake(L.x + L.dx * L.len * 0.5, L.z + L.dz * L.len * 0.5, 0.8); juice.feel('impact'); }
    if (t >= w && t < h) {      // everything in it comes his way
      if (Math.random() < 120 * dt) { const d = L.len * Math.random(), s = (Math.random() - 0.5) * S.width; this.streak(this.spot(L.x + L.dx * d + L.dz * s, L.z + L.dz * d - L.dx * s, _a, 0.02 + 0.06 * Math.random()), -L.dx * 1.9, -L.dz * 1.9, 0.011, 0.3, 0.05); if (Math.random() < 0.3) this.dust(L.x + L.dx * d, L.z + L.dz * d, 1, 0.3); }
      if (laneHits(from, _dir, L.len, S.width, S.height, this.P, this.jelly)) { this.caught = true; const d = (this.px - L.x) * L.dx + (this.pz - L.z) * L.dz, v = S.pull * smooth(0.02, 0.16, d); this.owner.pull = (this.pulling ||= new THREE.Vector3()).set(-L.dx * v, 0, -L.dz * v); }      // (to his mouth, and no further)
    }
    if (this.now(h)) {
      L.warn = this.drop(L.warn); this.sound('brood-snap', 1); juice.feel('impact-big'); const on = this.lunge, m = this.spot(L.x + L.dx * (0.08 + on * 0.7), L.z + L.dz * (0.08 + on * 0.7), _a, 0.06); this.owner.fx.impact(m, this.color, 0.085, 24); for (let i = 0; i < 10; i++) { const a = this.aim + (i - 4.5) * 0.28; this.streak(m, sin(a) * 1.3, cos(a) * 1.3, 0.02, 0.28, 0.2); } this.blow(0.7);
      if (laneHits(from, _dir, min(L.len, S.snap), S.width, S.height, this.P, this.jelly)) this.struck(S.dmg, this.spot(this.x, this.z, _c), S.knock); this.quake(L.x + L.dx * on, L.z + L.dz * on, 1.1); this.dust(L.x + L.dx * on, L.z + L.dz * on, 8, 0.6);
    }
    if (t < end) return false; if (++this.round < (this.e.angry ? S.angryTimes : 1)) { this.sipStart(S); return false; } return true;
  }

  // Eight. His whole length swims a figure of eight laid round you, with a curtain streaming off him too tall to jump; and as he comes through the middle, the loop he has just been round pulls tight on
  // all that is in it, coil on coil as high as the curtain. You are in the first. Change loops through the middle before he comes to it, and then again. Angry, half way round the second he turns back
  eightStart(S) {
    const { Q, first } = onBeat(this.owner), n = S.times, w = first(S.warn * Q), F = this.figure = this.site(this.px, this.pz); this.lay(F, S.width); if (this.e.angry) F.mid = 1.5 * PI; F.from = PI * (1 - (w - 1.5 * Q) / (S.every * Q)); this.when = { Q, w, gap: S.every * Q, end: w + (n - 1) * S.every * Q + S.settle }; this.from8 = { x: this.x, z: this.z, h: this.h }; this.stung = this.stungAt = -9; this.stream = null; this.loops = Array.from({ length: n }, () => null);
    const long = { pitch: 0.02, neck: 0.3, head: -0.5, belly: 0.05, tail: 0.05, tail2: -0.05, curl: -0.25, ruff: 0.8, spread: 0.5, flat: 0.45, gape: 0.35, breath: 0 }, drawn = { pitch: 0.3, neck: 1.1, head: -1.7, belly: 0.25, tail: 0.3, tail2: -0.4, curl: -1.6, ruff: 0.1, spread: -0.4, flat: 0.8, gape: 0.1, breath: 1.8 }, thrown = { pitch: -0.12, neck: -0.2, head: -0.15, belly: -0.1, tail: -0.1, tail2: 0.25, curl: 0.7, ruff: 3, spread: 2.4, flat: 0, gape: 1.3, breath: -0.9 };
    const K = {}; for (const q in long) { K[q] = [[0, REST[q]], [Q, long[q], 'out']]; for (let k = 0; k < n; k++) { const h = w + k * this.when.gap; K[q].push([h - 1.4 * Q, long[q]], [h - 0.35 * Q, drawn[q], 'out'], [h, thrown[q], 'in'], [h + 0.3 * Q, thrown[q] * 0.8 + long[q] * 0.2], [h + 1.1 * Q, long[q]]); } K[q].push([this.when.end + 0.2, REST[q]]); } this.play('eight', this.when.end, K); this.sound('brood-rustle', 0.7);
  }
  // where the eight goes: you a little way out along it, all of it on his ground and before his wall; of those the one that lies across your picture, and begins near him
  site(px, pz) {
    let best = null, good = -1e9; const E = this.owner.camera.matrixWorld.elements, l = hypot(E[8], E[10]) || 1, p = _a;
    for (const size of [1, 0.92]) { for (let a = 0; a < 12; a++) for (const out of [0.15, 0.2, 0.26]) {
      const ax = sin(a * PI / 6), az = cos(a * PI / 6), F = { x: px - ax * out * size, z: pz - az * out * size, ax, az, size, hand: 1, mid: NEVER }; let off = 0; for (let i = 0; i < 28; i++) { along(F, i / 14 * PI, p); if (!this.level(p.x, p.z, 0.09) || this.ahead(p.x, p.z) < 0.11) off++; } F.fits = !off;
      for (const hand of [1, -1]) { F.hand = hand; along(F, 0.6, p); const s = -10 * off - abs(out - 0.15) - 0.5 * abs(ax * E[8] + az * E[10]) / l - 0.5 * hypot(p.x - this.x, p.z - this.z); if (s > good) { good = s; best = { ...F }; } }
    } if (best.fits) break; } return best;
  }
  // the strip his body goes along, all the way round, for its Warning
  lay(F, width) {
    const G = this.track ||= new THREE.PlaneGeometry(1, 1, 4, 96), pos = G.attributes.position, uv = G.attributes.uv, nor = G.attributes.normal; for (let j = 0; j <= 96; j++) { const s = j / 96 * TAU; along(F, s - 0.01, _a); along(F, s + 0.01, _b); const dx = _b.x - _a.x, dz = _b.z - _a.z, d = hypot(dx, dz); for (let i = 0; i <= 4; i++) { const w = (i / 4 - 0.5) * width, q = j * 5 + i; pos.setXYZ(q, (_a.x + _b.x) / 2 + dz / d * w, 0, (_a.z + _b.z) / 2 - dx / d * w); uv.setXY(q, i / 4, 1 - j / 96); nor.setXYZ(q, 0, 1, 0); } } pos.needsUpdate = uv.needsUpdate = nor.needsUpdate = true; (G.boundingSphere ||= new THREE.Sphere()).set(_a.set(0, 0, 0), 3);
  }
  eight(S, dt) {
    const t = this.t + 1e-7, { Q, w, gap, end } = this.when, F = this.figure, raw = PI * (1 + (t - w + 0.5 * Q) / gap), on = smooth(0, Q, t), p = along(F, raw, _a), x = mix(this.from8.x, p.x, on), z = mix(this.from8.z, p.z, on), n = this.loops.length, last = w + (n - 1) * gap; this.eyes = [0, 0];
    this.vx = (x - this.x) / max(dt, 1e-4); this.vz = (z - this.z) / max(dt, 1e-4); this.vh = 0; this.x = x; this.z = z; this.h = mix(this.from8.h, S.low, on); this.moved = true;
    { const s = back(F, raw), go = atan2(F.ax * cos(s) * LONG + 2 * F.az * cos(2 * s) * WIDE * F.hand, F.az * cos(s) * LONG - 2 * F.ax * cos(2 * s) * WIDE * F.hand); this.turnTo(go + PI * F.hand * smooth(F.mid - 0.35, F.mid + 0.35, raw), 24, dt, 1.9); }
    const side = (k) => (k % 2 ? -1 : 1), yaw = (s) => atan2(-F.az * s, F.ax * s); this.stream ||= this.warn('disc', 0, 0, this.track, this.tele('strip'), _b.set(1, 1, 1), _c.set(0.1, S.height, 0.1)); this.fill(this.stream, t / Q); if (t > last) for (const m of this.stream) m.material.opacity = clamp((end - t) / (end - last), 0, 1);
    let shut = 0, up = 0, bright = 0, which = 1;
    for (let k = 0; k < n; k++) {
      const h = w + k * gap, from = k ? h - gap + 0.1 * Q : 0, s = side(k), mx = F.x + F.ax * EYE * F.size * s, mz = F.z + F.az * EYE * F.size * s; if (t < from) break;
      if (t < h) { if (!this.loops[k]) { this.loops[k] = this.warn('dome', mx, mz, this.loopGeo ||= loopGeometry(), this.tele('plate'), _b.setScalar(F.size), _c.set(WIDE * F.size, S.height, WIDE * F.size), yaw(s)); this.sound('brood-coil', min(1, 0.4 + 0.2 * k)); } this.fill(this.loops[k], (t - from) / (h - from)); }
      if (this.now(h - 0.5 * Q)) this.sound('brood-swoop', 1);
      if (this.now(h)) {
        this.loops[k] = this.drop(this.loops[k]); this.sound('brood-crack', 1); juice.feel('impact-big'); this.blow(1.2); this.quake(mx, mz, 1.6); this.owner.fx.impact(this.spot(mx, mz, _b, 0.1), this.color, 0.09, 24);
        for (let i = 0; i < 24; i++) { along({ ...F, mid: NEVER }, (k % 2 ? PI : 0) + (i + 0.5) / 24 * PI, _dir); const X = _dir.x, Z = _dir.z; this.streak(this.spot(X, Z, _b, 0.03 + S.height * (i * 0.618 % 1)), (mx - X) * 3.4, (mz - Z) * 3.4, 0.02, 0.26, 0.15); if (i % 3 === 0) { this.dust(X, Z, 3, 0.5); this.quake(X, Z, 0.8); } }
        if (inside(F, s, this.px, this.pz, this.jelly.radius)) this.bitten(S, this.spot(2 * this.px - mx, 2 * this.pz - mz, _c));
      }
      const k1 = smooth(h - 0.5 * Q, h, t) * smooth(h + 1.1 * Q, h + 0.5 * Q, t); if (k1 > 0) { which = s; shut = clamp((t - h + 0.1 * Q) / (0.55 * Q), 0, 1); up = smooth(h - 0.5 * Q, h - 0.05 * Q, t); bright = k1; }
    }
    this.eightFx.show(F, this.home, S.height, raw, on * smooth(end, last, t), which, shut, up, bright, this.model.chest.y, this.home.y - 0.09);
    if (Math.random() < 60 * dt) this.streak(this.spot(x + (Math.random() - 0.5) * 0.12, z + (Math.random() - 0.5) * 0.12, _b, 0.05 + 0.4 * Math.random()), -this.vx * 0.2, -this.vz * 0.2, 0.013); if (Math.random() < 20 * dt) this.dust(x, z, 1, 0.4);
    if (t > Q && t < last + 0.5 * Q && this.brushed(F, raw, S)) { this.bitten(S, this.spot(2 * this.px - _b.x, 2 * this.pz - _b.z, _c, 0)); juice.feel('impact-big'); }
    return t >= end;
  }
  // are you against his body: from his snout to the tip of his tail, along the way he has come
  brushed(F, raw, S) {
    if (this.P.y > this.home.y + S.height) return false; const r = S.body + this.jelly.radius, at = (s) => { along(F, s, _b); return hypot(_b.x - this.px, _b.z - this.pz) < r; };
    for (let d = 0, s = raw; d < SNOUT; d += 0.05) { if (at(s)) return true; s += 0.05 / pace(F, s); } for (let d = 0, s = raw; d < S.tail && s > F.from; d += 0.05) { if (at(s)) return true; s -= 0.05 / pace(F, s); } return false;
  }
  bitten(S, from) { const { w, gap } = this.when, loop = Math.ceil((this.t - w - 0.03) / gap); if (this.P.y > this.home.y + S.height || loop === this.stung || this.t - this.stungAt < 0.45 * gap) return; this.stung = loop; this.stungAt = this.t; this.struck(S.dmg, from, S.knock); }      // (one hit to a loop, by either)

  // Whistle. He goes to his wall, puts his mouth to it and blows; along the foot of it one hole after another whistles, puffs dust, and the wind comes out of it
  whistleStart(S) {
    const H = this.wall.holes, q = this.wall, px = this.px, pz = this.pz, mid = { x: (H[1].x + H[2].x) / 2, z: (H[1].z + H[2].z) / 2 }, straight = atan2(-q.ox, -q.oz), to = clamp(wrap(atan2(px - mid.x, pz - mid.z) - straight), -S.slant, S.slant);
    const near = [...H].map((h, i) => [hypot(h.x - px, h.z - pz), i]).sort((a, b) => a[0] - b[0])[0][1], up = near >= H.length / 2 ? 1 : 0;      // (it begins at the end you are not at)
    const order = H.map((_, i) => (up ? i : H.length - 1 - i)); if (this.e.angry) order.push(...order.slice(0, -1).reverse()); this.aim = straight + to;
    const k = H[order[0]]; this.stand = { x: k.x - q.ox * 0.1, z: k.z - q.oz * 0.1, yaw: atan2(q.ox, q.oz) }; this.rows = order.map((i, n) => ({ i, at: S.go + S.windup + n * S.every })); this.end = this.rows.at(-1).at + S.settle; const g = S.go, e = this.end;
    this.play('whistle', e, { pitch: [[0, REST.pitch], [g * 0.7, 1.2, 'out'], [g, 0.7, 'in'], [e - 0.3, 0.65], [e, REST.pitch]], neck: [[0, REST.neck], [g * 0.75, 1.4, 'out'], [g, 0.6, 'in'], [e - 0.2, 0.55]], head: [[0, REST.head], [g * 0.7, -0.5], [g, -1.75, 'in'], [e - 0.2, -1.7]], breath: [[0, 0], [g * 0.8, 2.2], [g, 2.2], ...this.rows.flatMap((R, i) => [[R.at - 0.1, 1.9 - 0.3 * i / this.rows.length], [R.at + 0.05, 0.6]]), [e, 0]], gape: [[0, 0.06], [g * 0.8, 0.9], [g, 0.3], [e - 0.3, 0.3], [e - 0.1, 0.06]], spread: [[0, 0], [g * 0.8, 1.4], [g + 0.15, -0.3], [e, 0.4]], flat: [[g, 0], [g + 0.3, 0.35], [e - 0.3, 0.35], [e, 0]], tail: [[0, REST.tail], ...this.rows.flatMap((R, i) => [[R.at - 0.12, 0.7], [R.at + 0.06, -0.1, 'out']]), [e, REST.tail]], tail2: [[0, REST.tail2], [g, -1.2], [e, REST.tail2]], curl: [[0, REST.curl], [g, -3], [e, REST.curl]], ruff: [[g * 0.5, 0], [g, 1], [e - 0.2, 0.8], [e, 0]] }); this.sound('brood-breath', 0.8);
  }
  whistle(S, dt) {
    const t = this.t, H = this.wall.holes, q = this.stand; this.swim(q.x, q.z, 0.36, 2, dt, 7); this.turnTo(q.yaw, 8, dt); this.eyes = this.side > 0 ? [0, 1] : [1, 0]; const dx = sin(this.aim), dz = cos(this.aim);
    if (this.now(S.go)) this.quake(this.x, this.z, 0.6);
    for (const R of this.rows) {
      const from = R.at - S.windup, h = H[R.i], x = h.x + dx * 0.03, z = h.z + dz * 0.03;
      if (this.now(from)) { const geo = this.cutLane('whistle' + this.rows.indexOf(R), x, z, dx, dz, S.width, S.length, 0.05, false); R.len = geo.len; R.warn = this.warn('lane', x, z, geo, this.tele('strip'), _a.set(S.width, 1, R.len), _c.set(S.width, S.height, R.len), this.aim); this.sound('brood-whistle', R.i / 3, this.spot(x, z, _a, 0.05).clone()); this.dust(x + dx * 0.04, z + dz * 0.04, 4, 0.3); }
      if (R.warn && t < R.at) { this.fill(R.warn, (t - from) / S.windup); if (Math.random() < 14 * dt) this.dust(x + dx * 0.05, z + dz * 0.05, 1, 0.35); }
      if (this.now(R.at)) {
        R.warn = this.drop(R.warn); this.sound('brood-blow', 0.6 + 0.13 * R.i, this.spot(x, z, _a, 0.05).clone()); juice.feel('impact'); this.gale = { x, z, len: R.len, t: 0 }; this.blow(0.8); this.quake(x + dx * R.len * 0.4, z + dz * R.len * 0.4, 1);
        for (let i = 0; i < 16; i++) { const d = R.len * i / 16, s = (Math.random() - 0.5) * S.width * 0.8; this.streak(this.spot(x + dx * d + dz * s, z + dz * d - dx * s, _a, 0.015 + 0.08 * Math.random()), dx * 2.4, dz * 2.4, 0.015, 0.28, 0.06); } this.dust(x + dx * 0.1, z + dz * 0.1, 8, 0.8);
        if (laneHits(this.spot(x, z, _b), _dir.set(dx, 0, dz), R.len, S.width, S.height, this.P, this.jelly)) this.struck(S.dmg, this.spot(this.px - dx * 0.2, this.pz - dz * 0.2, _c), S.knock);
      }
    }
    return t >= this.end;
  }

  // Drift. He goes out; a clump of weed comes up where there was none; the wind comes over, and it bows late. Then the pearls in it light, and he strikes
  driftStart(S) {
    const again = this.round, out = again ? S.out * 0.8 : S.out, still = this.e.angry ? S.angryStill : S.still, w = out + S.come + still, h = w + S.windup, end = h + S.settle; this.when = { out, w, h, end, gusts: [out + S.come * 0.7, out + S.come + still * 0.5].filter((q, i) => !i || w - q > 0.7) }; this.cone = null;      // (a gust each time long enough before the next, or before he shows, for you to see who bows late)
    this.to = null; this.eyes = [0, 0];
    this.play('drift', end, { hide: [[0, 0], [out, 1], [w, 1], [w + S.windup * 0.5, 0], [end, 0]], up: [[0, 0], [out, 0], [out + 0.02, 1], [w, 1], [w + S.windup * 0.6, 0]], leaf: [[0, 1], [out * 0.9, 0.25], [out + 0.02, 0.05], [out + S.come, 1.25, 'out'], [w, 1.25], [w + S.windup * 0.6, 1]], spread: [[0, 0], [out * 0.6, 1.4], [out, 0], [w, 0], [w + S.windup * 0.7, 2.2], [h - 0.05, 2.2], [h + 0.06, -0.4, 'out'], [end, 0]], pitch: [[0, REST.pitch], [out, 1.25], [w, 1.15], [w + S.windup * 0.7, 1.3, 'out'], [h - 0.08, 1.35], [h + 0.05, -0.45, 'in'], [h + 0.25, 0], [end, REST.pitch]], neck: [[0, REST.neck], [out, 0.1], [w, 0.1], [h - 0.08, 1.35, 'out'], [h + 0.05, -0.4, 'in'], [end, REST.neck]], head: [[0, REST.head], [out, -0.4], [w, -0.4], [h - 0.08, -2.1, 'out'], [h + 0.05, -0.45, 'in'], [end, REST.head]],
      tail: [[0, REST.tail], [out, 0.1], [w, 0.1], [h - 0.08, -0.5], [h + 0.06, 0.4, 'in'], [end, REST.tail]], tail2: [[out, 0.2], [w, 0.2], [h - 0.08, -1.3], [h + 0.08, 0.3, 'in'], [end, REST.tail2]], curl: [[0, REST.curl], [out, 1], [w, 1], [h - 0.05, -3], [h + 0.12, 0.6, 'in'], [end, REST.curl]], glow: [[w - 0.02, 0], [w + 0.12, 1], [h, 1], [h + 0.2, 0]], ruff: [[w, 0], [h, 1.8], [end, 0]], swim: [[0, 1], [out, 0.1], [w, 0.1], [h, 1]], gape: [[0, 0.06], [out, 0], [w + S.windup * 0.5, 0], [h - 0.06, 1.25], [h + 0.07, 0, 'in'], [end, 0.06]] }); if (!again) this.sound('brood-gone', 0.8); this.blow(0.9);
  }
  drift(S, dt) {
    const t = this.t, { out, w, h, end } = this.when;
    if (t < out) this.swim(this.x + sin(this.yaw) * 0.1, this.z + cos(this.yaw) * 0.1, 0.24, 0.35, dt, 3);
    if (this.now(out)) {      // gone; and up again somewhere else, no nearer than a stride, not where he was
      const x0 = this.x, z0 = this.z, turn = this.clock * 3; for (let i = 0; i < 7; i++) this.leafBit(this.spot(x0 + (Math.random() - 0.5) * 0.2, z0 + (Math.random() - 0.5) * 0.2, _a, 0.1 + 0.2 * Math.random()), Math.random() - 0.5, Math.random() - 0.5);
      const p = this.best((p, d) => -4 * abs(d - S.near) + min(0.7, hypot(p.x - x0, p.z - z0)) + 0.35 * sin(p.x * 13 + p.z * 23 + turn) + 1.2 * this.shows(p) - 0.5 * this.brink(p, d, S.reach), 0.24); this.x = p.x; this.z = p.z; this.vx = this.vz = this.vh = 0; this.h = 0.24; this.yaw = this.toward = atan2(this.px - p.x, this.pz - p.z); this.far = hypot(this.px - p.x, this.pz - p.z); this.turnV = 0; this.model.loose = true; this.quake(p.x, p.z, 0.5); this.dust(p.x, p.z, 4, 0.25);
    }
    const hiding = t >= out && t < w + S.windup * 0.35; this.hidden = hiding && this.far > SEEN;
    if (t >= out && t < w) { this.swim(this.x, this.z, 0.24, 0.1, dt); this.vx = this.vz = 0; for (const at of this.when.gusts) if (this.now(at)) { this.blow(1.25); this.sound('brood-rustle', 0.7); } }
    if (t < h && t >= out && this.e.direct !== this.felt) { this.found(S); return false; }      // you found him (a Burn on him doesn't)
    this.felt = this.e.direct;
    if (t >= w && t < h) {
      const u = (t - w) / S.windup; if (u < S.lock) this.turnTo(this.toward, 14, dt); else this.turnV *= exp(-20 * dt); this.aim = u < S.lock ? this.toward : this.aim; this.swim(this.x, this.z, 0.32, 0.1, dt);
      this.cone ||= this.warn('cone', this.x, this.z, this.cut('wedge', this.wedgeGeo(S.half), this.x, this.z, this.aim, S.reach), this.tele('wedge', S.half), _a.set(S.reach, 1, S.reach), _c.set(S.reach * Math.tan(S.half), S.reach * Math.tan(S.half), S.reach), this.aim); this.place(this.cone, this.x, this.z, this.aim); if (u < S.lock) this.cut('wedge', this.wedgeGeo(S.half), this.x, this.z, this.aim, S.reach); this.fill(this.cone, u); if (this.now(w)) this.sound('brood-glow', 1, this.model.eggsAt);
    }
    if (this.now(h)) {
      this.cone = this.drop(this.cone); const dx = sin(this.aim), dz = cos(this.aim), from = this.spot(this.x, this.z, _c).clone(); juice.feel('impact-big'); this.sound('brood-lash', 1); this.sound('brood-snap', 0.8); this.blow(1); const on = this.room(dx, dz, 0.35) * 6; this.vx += dx * on; this.vz += dz * on; this.quake(this.x + dx * 0.4, this.z + dz * 0.4, 1.2);
      for (let i = -3; i <= 3; i++) { const a = this.aim + i * S.half / 3.4; for (const d of [0.25, 0.5]) this.streak(this.spot(this.x + sin(a) * d, this.z + cos(a) * d, _a, 0.05), sin(a) * 1.5, cos(a) * 1.5, 0.018, 0.26); } this.owner.fx.impact(this.spot(this.x + dx * S.reach * 0.65, this.z + dz * S.reach * 0.65, _a, 0.05), this.color, 0.045, 16); this.dust(this.x + dx * 0.5, this.z + dz * 0.5, 8, 0.5);
      if (coneHits(from, _dir.set(dx, 0, dz), this.runway(this.x, this.z, sin(this.toward), cos(this.toward), S.reach, 0), S.half, this.P, this.jelly)) this.struck(S.dmg, from, S.knock);
    }
    if (t > h) this.swim(this.x, this.z, t < h + 0.2 ? 0.2 : HIGH, 0.1, dt, 5);
    if (t < end) return false; if (++this.round < (this.e.angry ? S.angryTimes : S.times)) { this.driftStart(S); return false; } return true;
  }
  found(S) { const e = this.e; e.clearTele(); e.state = 'idle'; e.cool = S.stun; this.cone = null; this.hidden = false; this.warns.length = 0; this.play('stun', S.stun, STUN(S.stun)); this.fade = 0.06; this.base.hide = this.from.hide = 0; this.from.up = 0; this.sound('brood-hurt', 1); juice.feel('impact-big'); this.vh = 0.5; for (let i = 0; i < 8; i++) this.leafBit(_a.copy(this.model.chest), sin(i) * 0.6, cos(i) * 0.6); this.owner.fx.impact(_a.copy(this.model.chest), this.color, 0.05, 18); this.blow(0.8); }
  wedgeGeo(half) { return (this.geos ||= {})[half] ||= new THREE.RingGeometry(0, 1, 20, 9, -half, 2 * half).rotateX(-PI / 2).rotateY(-PI / 2); }      // (ringed, so it lies on the bumps)

  // Swing. His tail takes the arch by its crown, he leans out behind it with every leaf flat, and lets the wind take him: out on a curve through you, round, and home the same way
  swingStart(S) {
    const g = S.go * (this.round ? 0.45 : 1), w = g + S.windup, A = this.arch; this.curve = null; const L = S.length / S.speed, h = w + L, b = h + S.turn, e = b + L, end = e + S.settle; this.when = { g, w, h, b, e, end }; this.passed = [false, false]; this.hold *= 0.5; const ax = atan2(-A.nx, -A.nz); this.stand = { x: A.x - A.nx * 0.05, z: A.z - A.nz * 0.05, yaw: ax };
    this.play('swing', end, { tail: [[0, REST.tail], [g, -0.5], [w - 0.05, -0.7], [w + 0.12, 0.1], [h, 0.2], [e, 0.1], [end, REST.tail]], tail2: [[0, REST.tail2], [g, -0.7], [w - 0.05, -0.9], [w + 0.15, 0.3], [w + L * 0.5, -0.4], [h, 0.5], [b + 0.1, -0.3], [e, 0.1], [end, REST.tail2]], curl: [[0, REST.curl], [g * 0.8, -1.2], [g, -3.4, 'in'], [w, -3.4], [w + 0.12, 0.2, 'out'], [w + L * 0.5, -0.9], [h, 0.7], [b + 0.1, -0.6], [e - 0.05, -0.4], [e + 0.1, -2.6], [end, REST.curl]], pitch: [[0, REST.pitch], [g, -0.2], [w - 0.1, 0.35], [w + 0.1, -0.15, 'in'], [w + L * 0.5, 0.05], [h, 0.7], [b, 0.3], [b + 0.12, -0.05], [b + L * 0.6, 0.05], [e, 0.6], [end, REST.pitch]], neck: [[0, REST.neck], [g, 0.5], [w - 0.05, 0.9], [w + 0.1, 0.35, 'in'], [h, 0.7], [b + 0.1, 0.35], [e, 0.6]], head: [[0, REST.head], [w - 0.1, -1.4], [w + 0.1, -0.35, 'in'], [h, -0.6], [b + 0.12, -0.35], [e, REST.head]], belly: [[w - 0.1, 0.35], [w + 0.1, -0.1], [h, 0.4], [b + 0.1, -0.1], [end, REST.belly]],
      flat: [[0, 0], [g, 0.4], [g + S.windup * 0.5, 1, 'out'], [e, 0.8], [end, 0]], roll: [[w, 0], [h - 0.1, 0.5], [b, 0], [e - 0.1, -0.5], [end, 0]], ruff: [[g, 0], [w, 1.2], [e, 1], [end, 0]], breath: [[g, 0], [w, 1.3], [w + 0.2, 0]], gape: [[0, 0.06], [w - 0.05, 0.1], [w + 0.05, 1.2, 'out'], [e, 0.7], [end, 0.06]], swim: [[g, 1], [w, 0.2], [w + 0.1, 0.5], [end, 1]] }); this.sound('brood-rustle', 0.4);
  }
  swing(S, dt) {
    const t = this.t + 1e-7, { g, w, h, b, e, end } = this.when, A = this.arch, q = this.stand; this.eyes = [0, 0]; const u = clamp((t - g) / S.windup, 0, 1);
    if (t < w) {
      const back = 0.22 * smooth(0.35, 0.95, u) ; this.swim(q.x + A.nx * back, q.z + A.nz * back, max(0.2, A.y - 0.34), 2.2, dt, 8); this.turnTo(q.yaw, 8, dt); this.hold = smooth(g * 0.7, g, t);      // (held by the tail: he leans out over the sea)
      if (this.now(g)) { this.sound('brood-creak', 0.8); this.quake(A.x, A.z, 0.6); }
      if (t >= g && u < S.lock) this.bend(S); if (t >= g && this.curve) { this.curve.warn ||= this.warn('disc', 0, 0, this.curve.geo, this.tele('strip'), _a.set(1, 1, 1), _c.set(0.1, S.height, 0.1)); this.fill(this.curve.warn, u); }
      return false;
    }
    const C = this.curve; this.hold = max(0, this.hold - dt * 9); if (!C) return true;
    if (this.now(w)) { this.sound('brood-swoop', 1); juice.feel('impact'); this.blow(1.1); this.fromX = this.x; this.fromZ = this.z; this.fromH = this.h; } if (this.now(b)) this.sound('brood-swoop', 0.8);
    const L = h - w, k = t < h ? (t - w) / L : t < b ? 1 : clamp(1 - (t - b) / L, 0, 1), ease = (v) => mix(v, v * v * (3 - 2 * v), 0.55), s = ease(k) * C.long, p = this.along(s), low = sin(PI * clamp(s / C.long, 0, 1)), was = [this.x, this.z];
    const join = t < h ? smooth(0.18, 0, (t - w) / L) : 0; this.x = mix(p.x, this.fromX, join); this.z = mix(p.z, this.fromZ, join); this.h = mix(mix(0.29, 0.13, low ** 0.7), this.fromH, join); this.vx = (this.x - was[0]) / max(dt, 1e-4); this.vz = (this.z - was[1]) / max(dt, 1e-4); this.vh = 0; this.moved = true;
    const way = atan2(p.dx, p.dz) + (t < h ? 0 : PI), over = smooth(h, b, t); if (t < h || t >= b) this.turnTo(way, 26, dt, 1.9); else this.turnTo(atan2(p.dx, p.dz) + PI * over * C.hand, 26, dt, 1.9);
    if (Math.random() < 70 * dt) this.streak(this.spot(this.x + (Math.random() - 0.5) * 0.16, this.z + (Math.random() - 0.5) * 0.16, _a, 0.03 + 0.1 * Math.random()), -this.vx * 0.2, -this.vz * 0.2, 0.013); if (Math.random() < 26 * dt) this.dust(this.x, this.z, 1, 0.4);
    if (C.warn) { this.fill(C.warn, 1); for (const m of C.warn) m.material.opacity = t < b ? 1 : clamp((e - t) / L, 0.25, 1); if (t >= e) C.warn = this.drop(C.warn); }
    const pass = t < h ? 0 : t >= b ? 1 : -1; if (pass >= 0 && t < e && !this.passed[pass] && this.P.y < this.home.y + S.height && hypot(this.px - this.x, this.pz - this.z) < S.body + this.jelly.radius && this.within(S.width / 2 + this.jelly.radius)) { this.passed[pass] = true; const d = pass ? -1 : 1; this.struck(S.dmg, this.spot(this.px - p.dx * d * 0.2, this.pz - p.dz * d * 0.2, _c), S.knock); juice.feel('impact-big'); }
    if (this.now(e)) { this.sound('brood-creak', 0.6); }
    if (t > e) this.swim(A.x - A.nx * 0.24, A.z - A.nz * 0.24, HIGH, 0.6, dt, 4);
    if (this.e.angry && !this.round && t >= e + 0.12) { this.round = 1; this.swingStart(S); return false; }      // (angry: and straight out again, to where you are now)
    return t >= end;
  }
  // his curve: a piece of a circle from the arch through you and on past= beyond, bowed to the side there is more ground on, cut off where the ground ends
  bend(S) {
    const A = this.arch, x0 = A.x - A.nx * 0.12, z0 = A.z - A.nz * 0.12, C = this.curve ||= { geo: this.ribbon ||= new THREE.PlaneGeometry(1, 1, 6, 40), pts: Array.from({ length: 41 }, () => ({ x: 0, z: 0, dx: 0, dz: 1 })), a: null, d: 0, hand: 0 };
    let a = atan2(this.px - x0, this.pz - z0), d = min(hypot(this.px - x0, this.pz - z0) + S.past, S.length * 0.94); const out = atan2(-A.nx, -A.nz); a = out + clamp(wrap(a - out), -1.25, 1.25); d = max(d, 0.5); const k = C.a === null ? 1 : 1 - exp(-12 * this.dt); C.a = C.a === null ? a : C.a + wrap(a - C.a) * k; C.d += (d - C.d) * k; C.hand ||= wrap(atan2(-x0, -z0) - a) > 0 ? 1 : -1;
    // the bow of it is widest half way: it is the ground under you it must cross, so the circle goes through where you stand
    const at = (S.past < d ? (d - S.past) / d : 0.5), sag = S.bow * C.d * C.hand, X = sin(C.a), Z = cos(C.a), off = 4 * sag * at * (1 - at); let long = 0, n = 0; const P = C.pts;
    for (let i = 0; i <= 40; i++) { const v = i / 40, s = 4 * sag * v * (1 - v) - off * v / at, p = P[i]; p.x = x0 + X * C.d * v + Z * s; p.z = z0 + Z * C.d * v - X * s; if (i && n === i - 1 && (i < 14 || this.level(p.x, p.z, 0.1))) n = i; }
    for (let i = n + 1; i <= 40; i++) Object.assign(P[i], { x: P[n].x, z: P[n].z }); for (let i = 0; i <= 40; i++) { const p = P[i], q = P[min(n, i + 1)], r = P[max(0, min(n - 1, i - 1))], l = hypot(q.x - r.x, q.z - r.z) || 1; p.dx = (q.x - r.x) / l; p.dz = (q.z - r.z) / l; p.s = long; if (i < 40) long += hypot(P[i + 1].x - p.x, P[i + 1].z - p.z); } C.long = long;
    const G = C.geo, pos = G.attributes.position, uv = G.attributes.uv, nor = G.attributes.normal; for (let j = 0; j <= 40; j++) for (let i = 0; i <= 6; i++) { const q = j * 7 + i, p = P[j], w = (i / 6 - 0.5) * S.width; pos.setXYZ(q, p.x + p.dz * w, 0, p.z - p.dx * w); uv.setXY(q, i / 6, 1 - p.s / (long || 1)); nor.setXYZ(q, 0, 1, 0); } pos.needsUpdate = uv.needsUpdate = nor.needsUpdate = true; G.boundingSphere = (G.boundingSphere || new THREE.Sphere()).set(_a.set(0, 0, 0), 3);
  }
  along(s) { const P = this.curve.pts; let i = 0; while (i < 39 && P[i + 1].s <= s) i++; const a = P[i], b = P[i + 1], k = clamp((s - a.s) / ((b.s - a.s) || 1), 0, 1); return { x: mix(a.x, b.x, k), z: mix(a.z, b.z, k), dx: mix(a.dx, b.dx, k), dz: mix(a.dz, b.dz, k) }; }
  within(r) { return this.curve.pts.some((p) => hypot(p.x - this.px, p.z - this.pz) < r); }      // (you are on the strip that was shown)

  // Curl. A breath, his rings lock, and every spine on him stands out
  curlStart(S) {
    const w = S.windup, end = w + S.settle, n = this.e.angry ? S.quills : 0; this.ringed = null; this.rays = Array.from({ length: n }, (_, i) => ({ a: this.toward + (i + 0.5) / n * TAU })); this.vx *= 0.2; this.vz *= 0.2; this.when = { w, end }; this.play('curl', end, { pitch: [[0, REST.pitch], [w * 0.7, 0.95, 'out'], [w, 0.95], [w + 0.05, 0.3, 'out'], [end, REST.pitch]], neck: [[0, REST.neck], [w * 0.7, -0.5, 'out'], [w, -0.55], [w + 0.06, 0.7, 'out'], [end, REST.neck]], head: [[0, REST.head], [w * 0.7, -2.1, 'out'], [w, -2.15], [w + 0.06, -0.8, 'out'], [end, REST.head]], belly: [[0, REST.belly], [w * 0.7, 0.9, 'out'], [w, 0.95], [w + 0.05, 0, 'out'], [end, REST.belly]], tail: [[0, REST.tail], [w * 0.7, 1.7, 'out'], [w, 1.75], [w + 0.06, 0.1, 'out'], [end, REST.tail]], tail2: [[0, REST.tail2], [w * 0.7, 1.8, 'out'], [w, 1.85], [w + 0.07, 0, 'out'], [end, REST.tail2]], curl: [[0, REST.curl], [w * 0.7, 3.6], [w + 0.08, -1.6, 'out'], [end, REST.curl]],
      breath: [[0, 0], [w * 0.8, 2.0, 'out'], [w, 2.2], [w + 0.06, -0.5], [end, 0]], ruff: [[0, 0], [w * 0.8, -0.3], [w - 0.02, -0.3], [w + 0.03, 4.4, 'out'], [w + 0.22, 3.4], [end, 0]], flat: [[0, 0], [w * 0.6, 1], [w, 1], [w + 0.04, 0, 'out']], spread: [[w, 0], [w + 0.05, 2.6, 'out'], [end, 0]], eye: [[0, 1], [w * 0.6, 0.35], [w, 0.1], [w + 0.05, 1.1]], swim: [[0, 1], [w * 0.5, 0], [w, 0], [end, 1]] }); this.sound('brood-breath', 1); this.model.heat = () => this.hues;
  }
  curl(S, dt) {
    const t = this.t, { w, end } = this.when; this.swim(this.x, this.z, t < w * 0.8 ? 0.2 : t < w ? 0.17 : HIGH + 0.06, 0.1, dt, 6); this.vx *= exp(-8 * dt); this.vz *= exp(-8 * dt); this.hues = t < w ? 0.55 * smooth(0.2, 1, t / w) : max(0, this.hues - dt * 2.4);
    if (t < w) { this.ringed ||= this.warn('disc', this.x, this.z, this.cut('disc', this.discGeo(), this.x, this.z, 0, S.radius), this.tele('circle'), _a.set(S.radius, S.radius, S.radius), _c.setScalar(S.radius)); this.place(this.ringed, this.x, this.z, 0); this.fill(this.ringed, t / w);
      // angry: and where each spine will fly
      for (const [i, R] of this.rays.entries()) { const dx = sin(R.a), dz = cos(R.a); if (!R.warn) { const geo = this.cutLane('quill' + i, this.x, this.z, dx, dz, S.quillWidth, S.quillReach - S.radius, S.radius); R.len = geo.len; R.warn = R.len > S.radius + 0.06 ? this.warn('lane', this.x, this.z, geo, this.tele('strip'), _a.set(S.quillWidth, 1, R.len), _c.set(S.quillWidth, S.height, R.len), R.a) : []; } this.place(R.warn, this.x, this.z, R.a); this.fill(R.warn, t / w); } }
    if (this.now(w)) {
      this.ringed = this.drop(this.ringed); this.hues = 1; juice.feel('impact-big'); this.sound('brood-spines', 1); this.quake(this.x, this.z, 1.5); this.blow(1); const c = this.spot(this.x, this.z, _c, 0.05).clone(); this.owner.fx.impact(c, this.color, 0.06, 20); this.dust(this.x, this.z, 10, 0.6);
      for (let i = 0; i < 18; i++) { const a = i / 18 * TAU; this.streak(_a.set(c.x + sin(a) * 0.14, c.y + 0.08 * (i % 3), c.z + cos(a) * 0.14), sin(a) * 1.7, cos(a) * 1.7, 0.016, 0.24, 0.1 * (i % 3)); }
      const inside = blastHits(c, S.radius, this.P, this.jelly); if (inside) this.struck(S.dmg, c, S.knock);
      for (const R of this.rays) { this.drop(R.warn); if (R.len > S.radius + 0.06) this.quills.push({ x: this.x, z: this.z, dx: sin(R.a), dz: cos(R.a), d: 0.1, len: R.len, S, m: this.owner.fx.orb(this.color, 0.011), spent: inside }); } if (this.rays.length) for (const i of [0, 1, 2]) this.sound('brood-quill', 0.7 + 0.15 * i);
    }
    return t >= end;
  }
  // the spines he has let fly, each down its own lane; one touch and it is spent
  fly(dt) {
    this.quills = this.quills.filter((q) => {
      const S = q.S; q.d += S.quillSpeed * dt; const x = q.x + q.dx * q.d, z = q.z + q.dz * q.d; const on = S.quillSpeed * dt; this.spot(x + q.dx * on, z + q.dz * on, q.m.position, 0.05); this.owner.fx.orbTick(q.m, dt, 0.8); this.spot(x, z, q.m.position, 0.05); q.m.scale.set(0.006, 0.006, 0.05); q.m.rotation.set(0, atan2(q.dx, q.dz), 0);      // (long, like a spine; its glow is drawn a frame late, so it is laid a frame ahead)
       if (Math.random() < 40 * dt) this.streak(q.m.position, -q.dx * 0.2, -q.dz * 0.2, 0.008, 0.2, 0);
      const along = (this.px - q.x) * q.dx + (this.pz - q.z) * q.dz, off = abs((this.px - q.x) * q.dz - (this.pz - q.z) * q.dx), hit = !q.spent && off < S.quillWidth / 2 + this.jelly.radius && along < q.d + this.jelly.radius && along > q.d - S.quillSpeed * dt - this.jelly.radius && this.P.y < this.home.y + S.height && along < q.len + this.jelly.radius;
      if (hit) for (const o of this.quills) o.spent = true; if (hit) this.struck(S.quillDmg, this.spot(q.x, q.z, _c), S.knock * 0.6); if (!hit && q.d < q.len) return true; if (!hit) this.dust(x, z, 3, 0.3); this.owner.fx.free(q.m); return false;
    });
  }
  clearQuills() { for (const q of this.quills) this.owner?.fx.free(q.m); this.quills = []; }
  discGeo() { return (this.geos ||= {}).disc ||= new THREE.RingGeometry(0, 1, 32, 6).rotateX(-PI / 2); }

  // ---- beaten: he isn't broken, he's well
  beaten() { this.clearPrints(); this.healed = true; this.hidden = false; this.warns.length = 0; this.hold = 0; this.curve = null; this.model.heat = null; this.play('heal', HEAL.secs, HEAL.keys); this.show = HEAL.secs; this.eyes = [1, 1]; this.tornAt = this.model.torn; }   // (show: s his fight view stays, to see him get well)
  // for the rest of the run (elites.js decor): he lives on his high ground, and lets them go (broodkeeper-life.js)
  after(dt, P, quiet) {
    const W = this.e.spec.wake; this.show = max(this.show - dt, P.y > W.min[1] && P.x > W.min[0] && P.x < W.max[0] && P.z > W.min[2] && P.z < W.max[2] ? 1 : 0); this.sense(dt, P, quiet); this.jelly ||= { height: 0.1, radius: 0.04 };
    if (this.move === 'heal') {
      const u = (this.t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]); this.line = u < 0 ? -1 : mix(1.1, -0.1, clamp(u, 0, 1)); this.swim(this.x, this.z, this.t < HEAL.up ? 0.13 : HIGH, 0.1, dt, 1.6); this.turnTo(this.yaw, 1, dt); this.model.torn = this.tornAt * smooth(HEAL.up + 1.5, HEAL.up, this.t);      // (his leaves come again)
      if (this.now(0.3)) this.sound('brood-fall', 0.8); if (this.now(HEAL.rise[0])) this.sound('brood-well', 1); if (this.now(HEAL.rise[1])) { this.sick = 0; this.line = -1; this.rage = 0; } if (this.now(HEAL.up)) { this.blow(0.7); this.quake(this.x, this.z, 1.6); } if (this.now(HEAL.first)) this.life.hatch(); if (this.t >= HEAL.secs) this.life.start();
    } else this.life.update(dt);
    this.model.clumps.forEach((C, i) => { if (i >= CLUMPS && this.move !== 'heal') C.grown = max(0, C.grown - dt * 0.2); }); this.life.fly(dt); this.draw(dt);
  }

  // ---- the weed, and the wind in it: all of it bows at once; the clump that is him, late
  weed(dt) {
    const M = this.model, c = this.clock, J = this.jungle, since = c - this.bowed, bow = (s) => (s < 0 ? 0 : sin(min(1, s / 0.35) * PI / 2) * exp(-max(0, s - 0.35) * 1.9) * cos(max(0, s - 0.35) * 5.2)), W = this.wall, still = 0.03 + 0.02 * sin(c * 0.6);
    for (const C of M.clumps) { const k = this.gust * 0.09 * bow(since), a = still + 0.022 * sin(c * 1.15), b = 0.02 * sin(c * 0.83); C.sway.set((-W.ox * (k + a) + W.oz * b) * C.tall / 0.3, -0.25 * k, (-W.oz * (k + a) - W.ox * b) * C.tall / 0.3); }
    const k = this.gust * bow(since - 0.05), g = J.wind?.at?.(this.home.x + this.x, this.home.z + this.z) || 0; M.wind.set(-W.ox, 0.05 * sin(c * 2.1), -W.oz).multiplyScalar(0.10 + 0.1 * g + 0.9 * k);
    if (this.base.up > 0.001) { const C = M.self ||= { tall: 0.25, own: 0.4, sway: new THREE.Vector3(), turn: 0.7 }, q = this.gust * 0.09 * bow(since - LATE), a = still + 0.022 * sin(c * 1.15); Object.assign(C, { x: this.x, z: this.z, grown: this.base.up * min(1, this.base.leaf) }); C.sway.set(-W.ox * (q + a), -0.25 * q, -W.oz * (q + a)).multiplyScalar(C.tall / 0.3); } if (since > 3) this.gust = 0;
  }
  // ---- what he's doing now, onto the model
  draw(dt) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0 : 1; if (!this.moved) this.swim(this.x, this.z, this.h, 0.1, dt);
    for (const q of CH) { const v = K[q] ? read(K[q], t) : REST[q]; O[q] = B[q] = this.from[q] + (v - this.from[q]) * k; } if (this.move === 'drift' || this.move === 'stun') { B.hide = O.hide = K.hide ? read(K.hide, t) : 0; B.up = O.up = K.up ? read(K.up, t) : 0; }
    // he leans into the way he goes, and his neck, his belly and his tail take it up after him
    const s = sin(this.yaw), z = cos(this.yaw), go = this.vx * s + this.vz * z, across = this.vx * z - this.vz * s, on = (1 - clamp(this.hold, 0, 1)) * (this.move === 'swing' || this.move === 'eight' ? 0.35 : 1);      // (in the swing he is low, and leaning further would put his nose in the ground)
    O.pitch -= clamp(go * 0.42, -0.35, 0.55) * on; O.roll -= clamp(across * 0.7 + this.turnV * 0.05, -0.7, 0.7) * on; O.nyaw += clamp(this.turnV * 0.10, -0.5, 0.5); O.hyaw += clamp(this.turnV * 0.06, -0.3, 0.3); O.belly -= clamp(go * 0.2, -0.2, 0.3) * on; O.neck -= clamp(go * 0.25, -0.2, 0.3) * on;
    const want = this.move === 'stand' || this.move === 'threat' || this.move === 'alone' || this.healed ? 1 : 0.3; this.ease += (want - this.ease) * (1 - exp(-4 * dt)); const rest = this.ease * calm; O.pitch += 0.10 * sin(c * 1.7 + 0.8) * rest; O.belly -= 0.12 * sin(c * 1.7) * rest; O.neck += 0.12 * sin(c * 1.7 - 0.7) * rest; O.head -= 0.16 * sin(c * 1.7 - 1.2) * rest; O.nyaw += 0.12 * sin(c * 0.77) * rest; O.roll += 0.10 * sin(c * 0.91) * rest; O.tail += 0.16 * sin(c * 1.7 - 1.4) * rest; O.tail2 += 0.25 * sin(c * 1.7 - 2.1) * rest; O.curl += 0.5 * sin(c * 1.7 - 2.8) * rest; O.tyaw += 0.18 * sin(c * 1.1) * rest; O.tyaw2 += 0.3 * sin(c * 1.1 - 0.9) * rest;
    // side on to you, his face comes round to you, and stays on you while he goes about you
    { const at = !this.healed && this.met && (['stand', 'threat', 'wake', 'tear'].includes(this.move) || (this.move === 'sip' && t < this.when.w)) ? clamp(wrap(this.toward - this.yaw), -1.5, 1.5) : 0; this.glare += (at - this.glare) * (1 - exp(-7 * dt)); O.nyaw += this.glare * 0.42; O.hyaw += this.glare * 0.42; }
    if (!this.healed) O.ruff += 0.55 * this.rage;
    // hurt: his tail curls in first, round the eggs, and the rest of him after it
    const pop = e?.dead ? 0 : e?.hitPop || 0; if (pop > 0.5 && pop > this.popped && this.hurtAt < c - 0.3) { const was = this.hurtAt; this.hurtAt = c; if (this.criedAt < c - 0.7) { this.criedAt = c; this.sound('brood-hurt', 0.5); } const q = (e.state === 'windup' ? 0.45 : 1) * (c - was < 1 ? 0.6 : 1) * calm; this.shove('curl', 15 * q); this.shove('tail2', 8 * q); this.shove('tail', 5 * q); this.shove('belly', 3 * q); this.shove('neck', -6 * q); this.shove('head', -7 * q); this.shove('gape', 14 * q); this.shove('nyaw', (sin(c * 53) > 0 ? 4 : -4) * q); this.shove('roll', (sin(c * 91) > 0 ? 3 : -3) * q); this.shove('ruff', 9 * q); }
    this.popped = pop; if ((this.blink -= dt) < 0) { this.blink = 1.6 + 3.6 * abs(sin(c * 91.7)); this.lids = 0; } this.lids += dt; O.eye *= (1 - 0.95 * smooth(0, 0.07, this.lids) * smooth(0.2, 0.1, this.lids)) * (1 - pop * 0.6);
    this.settle(O, dt); O.x = this.x; O.z = this.z; O.yaw = this.yaw; O.y = max(this.jungle.land.at(this.home.x + this.x, this.home.z + this.z) - this.home.y, this.move === 'eight' ? -0.04 : -9) + this.h + 0.016 * sin(c * 1.7 + 1.6) * rest;
    if (this.hold > 0) { const A = this.arch, T = M.tailAt, w = this.hold * smooth(0, 1, this.hold); O.x += clamp(this.home.x + A.x - T.x, -0.35, 0.35) * w * 0.7; O.z += clamp(this.home.z + A.z - T.z, -0.35, 0.35) * w * 0.6; O.y += clamp(this.home.y + A.y + 0.03 - T.y, -0.2, 0.2) * w * 0.6; }      // (his tail is on the crown of the arch, and he hangs from it)
    for (const q in REST) M.pose[q] = O[q]; if (e?.bar && !e.dead) e.bar.visible = !this.hidden; M.sick = this.sick; M.line = this.line; M.hope = this.healed ? 1 : 0; M.rage = this.healed ? 0 : this.rage; M.lag += ((this.move === 'eight' ? 1.7 : 1) - M.lag) * (1 - exp(-14 * dt)); M.fat = 1 - 0.16 * this.rage * (this.healed ? 0 : 1); M.flash = pop * LOOK.num('broodkeeper-flash', 0.14); this.weed(dt);
    if (this.owner?.unseen(e)) return; this.owed += dt; if (this.far > 3 && e?.state !== 'windup' && ++this.skip % 4) return;
    const you = _a.copy(this.P || this.home); you.y += 0.06; const look = 1 - exp(-10 * this.owed); for (const i of [0, 1]) M.look(i, this.eyes[i] === 2 ? this.life.watching : this.eyes[i] ? M.eggsAt : you, look); M.update(this.owed); this.owed = 0;
  }
  // what he is told, through his springs (FLOW), in small steps so it is the same at any frame rate
  settle(O, dt) {
    const n = max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (const q of FLOWS) { const s = this.flow[q], [hz, damp, lead] = FLOW[q], x = O[q]; if (!Number.isFinite(s.y) || !(dt > 0)) { s.y = s.x = x; s.v = 0; continue; } const w = TAU * hz, go = (x - s.x) / dt; for (let k = 1; k <= n; k++) { s.v += (w * w * (s.x + go * h * k - s.y) + damp * w * (lead * go - 2 * s.v)) * h; s.y += s.v * h; } s.x = x; O[q] = s.y; }
  }
}
