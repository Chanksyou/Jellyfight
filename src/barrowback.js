// The Barrowback's fight: the Sourmere's first Elite of its own (its body: src/barrowback-model.js; its numbers:
// content/elites.kdl; once it is well: src/barrowback-life.js).
//
// An alligator snapping turtle that has lain still so long the bog grew over it: on its high ground it is the top of
// the mound. It lies with its mouth open and a worm of a lure wriggling on its tongue, and the bog's little lights drift
// in and are eaten. That is how the mire takes light, and the Underbell's sour light is in it. The jelly is the
// brightest thing that has ever come near its mouth: it isn't angry, it's hungry, and patient.
// What it does depends on where you are (`pick`), and every third time it lures:
//   snap   close in front: the lure flares, the head draws back, and the neck shoots out much further than you'd think.
//          A narrow wedge, the fastest strike of any Elite, and a second straight after at where you went
//   heave  on it or beside it: it rises out of the mound on all four legs, the bog on its back sliding, and crashes down.
//          A low ring round it: jump it as it lands, or be off it. Then again, wider. Its shell stays pressed in the mud (`PRINT`)
//   spit   further off: it gulps bog water and spits gobs in quick arcs, one dome each: one at you, one where you're going
//          (change course), and so on
//   lure   every third: it goes still, mouth wide, the lure wriggling, a lane before it filling. Then it lunges the whole
//          body down the lane, to the brink of its ground at most, and can't stop: its jaws bury in the mud and stay stuck for stuck= s. Your moment to hit it
// Under angry= of its Health it shakes the bog off its back, and its shell's ridges glow from inside: every row
// gets one longer or more, and its lure hardly waits and lunges twice, whipping round between; only the last one sticks.
// Beaten, it heals, and for the rest of the run lives on its high ground (barrowback-life.js).
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over STAND, blended in from
// whatever it was doing; the legs step by themselves (`walk`), and the shell rides on them (`draw`).
import * as THREE from 'three';
import { BarrowbackModel, REST, STANCE, MOUND, STANDING, SHELL, smooth } from './barrowback-model.js';
import { TeleMaterial, hostile, laneHits, ringHits, blastHits, coneHits } from './vfx.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { IS_TOUCH } from './touch.js';
import { Life } from './barrowback-life.js';
import { CLOD, PUFF } from './spray.js';
import { ground, groundMaterial } from './ground-look.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, PI, max, min, sign } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a));
export const STAND = { ...REST, ahead: 0, aside: 0, look: 1 }, CH = Object.keys(STAND);   // ahead, aside: the shell off its feet; look: how much its head follows you
const ROAM = 0.32, LUNGEROAM = 0.75, STROLL = 0.11, TURN = 1.6, STEP = 0.07, FRONT = SHELL.L * 0.8;   // how far from its spot it walks, and lunges; how fast it walks (m/s) and turns (rad/s); its neck's root ahead of its middle; STEP: the most the ground may rise or fall under it (m)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3(), _dir = new THREE.Vector3(), _hot = new THREE.Color(), _w = new THREE.Vector3();

const EASE = { in: (u) => u * u * u, out: (u) => 1 - (1 - u) ** 3, lin: (u) => u, back: (u) => 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2 };
export function read(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const [a, x] = keys[i - 1], [b, y, ease] = keys[i], u = (t - a) / (b - a);
    return x + (y - x) * (ease ? EASE[ease](u) : u * u * (3 - 2 * u));
  }
  return keys[keys.length - 1][1];
}

// ------------------------------------------------------------------ what it does between attacks
// alone: the top of a mound. Its mouth hangs open, the lure wriggles, a little light drifts in, and the jaws close on it
export const ALONE = { secs: 9, gulp: 6.6, keys: {
  look: [[0, 0]], y: [[0, MOUND]], splay: [[0, 1]], neck: [[0, 0.08]], hp: [[0, -0.12], [6.6, -0.12], [6.8, -0.05], [7.6, -0.12]], eye: [[0, 0.35], [5.5, 0.35], [5.8, 0.8], [6.9, 0.8], [7.4, 0.3]],
  jaw: [[0, 0.05], [1.2, 0.05], [3.2, 0.42], [6.58, 0.45], [6.64, 0, 'in'], [7.2, 0], [9, 0.05]], lure: [[0, 0], [2.8, 0], [3.6, 1], [6.5, 1], [6.6, 0]], squash: [[6.62, 0], [6.7, 0.25], [6.9, 0]],
  hyaw: [[0, 0], [4.8, 0], [6.0, 0.06], [6.6, 0.1], [8, 0]], ty: [[0, 0], [4.5, 0.1], [8, 0]] } };
// waking: the mound shudders, the bog on it slides, legs come out under it, the head pushes out and it hisses
const WAKE = { secs: 2.6, hiss: 1.5, keys: {
  look: [[0, 0], [1.2, 0], [1.8, 1]], y: [[0, MOUND], [0.5, MOUND - 0.004], [1.2, STANDING + 0.01, 'out'], [1.6, STANDING]], splay: [[0, 1], [0.5, 1], [1.2, 0]], shake: [[0, 0], [0.15, 1], [0.6, 0.6], [0.9, 0]],
  shed: [[0, 0], [0.5, 0.35, 'out'], [1.3, 0.1], [2.2, 0]], squash: [[0, 0], [0.45, 0.35], [0.8, -0.15], [1.2, 0.1], [1.5, 0]], pitch: [[0.6, 0], [1.0, 0.12], [1.6, 0]],
  neck: [[0, 0.08], [1.0, 0.08], [1.5, 0.7, 'back'], [2.6, 0.45]], hp: [[0, -0.12], [1.1, -0.1], [1.5, 0.3, 'out'], [2.6, 0.05]], jaw: [[0, 0.05], [1.3, 0], [1.5, 0.9, 'out'], [2.2, 0.75], [2.6, 0.12]],
  eye: [[0, 0.35], [0.4, 1.3, 'out'], [2.6, 1.1]], lure: [[0, 0], [1.6, 0.8], [2.6, 0.2]], ty: [[0.6, 0], [1, 0.4], [1.6, -0.3], [2.2, 0]] } };
// the frenzy: it shakes the bog off its back, rears and slams its front down, its ridges lit
const RIP = { secs: 2.8, tears: [0.35, 0.8, 1.2, 1.65], slam: 2.05, cry: 1.4, keys: {
  look: [[0, 1], [0.3, 0.3], [2.2, 0.3], [2.6, 1]], shake: [[0, 0], [0.2, 1.2], [1.8, 1], [2.0, 0]], roll: [[0.3, 0], [0.55, 0.22], [0.8, -0.22], [1.05, 0.2], [1.3, -0.18], [1.6, 0.1], [1.8, 0]],
  pitch: [[1.5, 0], [1.85, 0.35, 'out'], [2.05, -0.06, 'in'], [2.3, 0.02], [2.6, 0]], y: [[0, STANDING], [1.85, STANDING + 0.03], [2.05, STANDING - 0.012, 'in'], [2.4, STANDING]], squash: [[2.0, 0], [2.08, 0.45], [2.25, -0.15], [2.5, 0]],
  neck: [[0, 0.4], [1.3, 0.25], [1.45, 0.85, 'back'], [2.0, 0.7], [2.8, 0.45]], hp: [[0, 0], [1.3, -0.2], [1.45, 0.5, 'back'], [2.2, 0.1]], jaw: [[0, 0.1], [1.35, 0.05], [1.45, 1, 'out'], [2.2, 0.85], [2.8, 0.15]],
  eye: [[0, 1.1], [1.4, 1.6, 'out'], [2.8, 1.4]], shed: [[0, 0], [0.4, 0.6], [1.7, 0.9], [2.1, 0]], ty: [[0.3, 0.5], [0.6, -0.5], [0.9, 0.5], [1.2, -0.4], [1.6, 0]], tl: [[0.2, 0.3], [1.6, 0]] } };
// stuck: its jaws buried in the mud, it heaves at them, legs scrabbling, then tears free
const stuckKeys = (s) => ({ look: [[0, 0], [s - 0.3, 0], [s, 1]],
  neck: [[0, 1], [s - 0.25, 0.95], [s - 0.1, 0.5, 'out'], [s, 0.45]], hp: [[0, -0.5], [s - 0.25, -0.48], [s - 0.1, 0.15, 'back'], [s, 0]], nlift: [[0, -0.15], [s - 0.25, -0.15], [s - 0.1, 0.05], [s, 0]], jaw: [[0, 0], [s - 0.2, 0], [s - 0.12, 0.55, 'out'], [s, 0.15]],
  pitch: [[0, -0.06], [0.4, -0.02], [0.55, -0.1], [s * 0.5, -0.03], [s * 0.5 + 0.15, -0.11], [s - 0.25, -0.04], [s - 0.1, 0.05], [s, 0]], ahead: [[0, 0.01], [0.4, -0.012], [0.55, 0.008], [s * 0.5, -0.014], [s * 0.5 + 0.15, 0.008], [s - 0.25, -0.016], [s - 0.1, -0.03, 'out'], [s, 0]],
  squash: [[0, 0.3], [0.2, 0], [s - 0.15, 0.2], [s - 0.05, -0.1], [s, 0]], eye: [[0, 0.6], [s - 0.3, 0.7], [s - 0.15, 1.3, 'out']], ty: [[0, 0], [0.5, 0.5], [1, -0.5], [s - 0.3, 0.3], [s, 0]], lure: [[0, 0]] });
// healed: it sinks down, the sour light drains out of it from its tail to its nose, and it rises and looks at you
const HEAL = { secs: 7, rise: [1.2, 3.6], up: 4.3, call: 5.2, keys: {
  look: [[0, 0], [4.6, 0], [5.2, 1]], y: [[0, STANDING], [0.6, MOUND, 'in'], [4.2, MOUND], [4.9, STANDING, 'out']], splay: [[0, 0], [0.6, 1], [4.2, 1], [4.8, 0]], squash: [[0.55, 0], [0.65, 0.3], [0.85, 0]],
  neck: [[0, 0.45], [0.7, 0.95], [4.2, 0.95], [4.9, 0.5]], hp: [[0, 0], [0.7, -0.35], [4.2, -0.35], [4.9, 0.35, 'out'], [6.2, 0.1]], nlift: [[0, 0], [0.7, -0.1], [4.2, -0.1], [4.9, 0.1], [7, 0]],
  jaw: [[0, 0.1], [0.7, 0], [3.8, 0], [4.4, 0.25], [5.2, 0.05]], eye: [[0, 1], [0.6, 0.03], [3.6, 0.03], [3.9, 1.1, 'out'], [4.1, 0.3], [4.3, 1.1]], lure: [[0, 0], [4.4, 0], [5.2, 0.5]], rage: [[0, 1], [1.2, 1], [3.6, 0]],
  shake: [[4.3, 0], [4.45, 0.7], [4.9, 0]], ty: [[4.5, 0], [4.9, 0.5], [5.3, -0.4], [5.8, 0]] } };

// ------------------------------------------------------------------ where its whole weight came down: its shell and its feet, pressed into the mud
// Drawn PRINT.r across its middle: each plate of the shell a wet hollow, a ridge of mud between, and a lip squeezed up all round. It hurts nobody and never glows
export const PRINT = { r: 0.25, secs: LOOK.num('barrowback-print-secs', 9), fade: LOOK.num('barrowback-print-fade', 3) };
const f3 = (x) => x.toFixed(3), vec = (x, z) => `vec2(${f3(x / PRINT.r)}, ${f3(z / PRINT.r)})`;
const printLook = () => Object.assign(groundMaterial({
  ragged: 0.03, level: 0.05,
  uniforms: { uDeep: { value: new THREE.Color(LOOK.color('barrowback-print', '#15110a')) }, uLip: { value: new THREE.Color(LOOK.color('barrowback-print-lip', '#5a4e38')) }, uSheen: { value: new THREE.Color(LOOK.color('barrowback-print-sheen', '#8fa3a8')) } },
  pars: /* glsl */`
    uniform vec3 uDeep, uLip, uSheen;
    float shell(vec2 p) { return length(p / ${vec(SHELL.W, SHELL.L)}); }                                    // 1 at the shell's edge
    float foot(vec2 p) { p.x = abs(p.x); return length(p - (p.y > 0.0 ? ${vec(...STANCE[0])} : ${vec(...STANCE[2])})) / ${f3(0.034 / PRINT.r)}; }   // 1 at a foot's`,
  reach: 'max((1.24 - shell(p)) * 0.6, (1.35 - foot(p)) * 0.14)',
  look: /* glsl */`
    // how deep the mud is pressed (under 0), or squeezed up (over it), at p
    float mudAt(vec2 p, vec2 q) {
      float e = shell(p), f = foot(p) + 0.22 * abs(sin(atan(abs(p.x) - 0.6, abs(p.y) - 0.52) * 2.5)), n = noise(q * 9.0), a = 9.0, b = 9.0; vec2 m = vec2(abs(p.x), p.y);
      for (int i = 0; i < 9; i++) {   // five plates down the middle, four each side: how near the two nearest are
        float k = float(i); vec2 c = i < 5 ? vec2(0.0, 0.3 * (k - 2.0)) : vec2(0.36, 0.3 * (k - 6.5)); float d = length((m - c) * vec2(0.9, 1.0)); if (d < a) { b = a; a = d; } else b = min(b, d);
      }
      float ridge = 1.0 - smoothstep(0.0, 0.11, b - a), bowl = -0.65 - 0.3 * (1.0 - e * e) + ridge * (0.2 + 0.4 * n) + 0.12 * n + 0.9 * a * a;
      float lip = (0.1 + 0.9 * noise(q * 13.0)) * (0.35 + 0.65 * n) * smoothstep(1.24, 1.06, e);
      float h = mix(bowl, lip, smoothstep(0.96, 1.06, e));
      return mix(-0.75 + 0.1 * n, mix(h, max(h, 0.3), smoothstep(1.35, 1.1, f)), smoothstep(0.85, 1.05, f));
    }
    vec4 look(vec2 p, vec2 q, float into, float wet, float t) {
      const float D = 0.012; q = p + mod(floor(vSeed), 7.0); p += 0.11 * (vec2(noise(q * 4.0), noise(q * 4.0 + 5.0)) - 0.5) + 0.05 * (vec2(noise(q * 11.0), noise(q * 11.0 + 3.0)) - 0.5);   // it slumps: nothing in mud stays straight
      float h = mudAt(p, q), x = mudAt(p + vec2(D, 0.0), q + vec2(D, 0.0)) - h, z = mudAt(p + vec2(0.0, D), q + vec2(0.0, D)) - h;
      vec3 n = normalize(vec3(-x, D * 5.0, -z)); float lit = max(0.0, dot(n, normalize(vec3(-0.6, 0.7, 0.4)))), up = smoothstep(-0.7, 0.5, h);
      float shine = pow(max(0.0, dot(n, normalize(vec3(-0.35, 0.85, 0.4)))), 40.0) * (0.25 + 0.75 * wet) * (1.0 - 0.6 * up);
      vec3 col = mix(uDeep, uLip, up) * (0.3 + 0.95 * lit) * (0.8 + 0.4 * noise(q * 23.0));
      return vec4(col + uSheen * shine * 0.3, mix(0.95, 0.75, up) * smoothstep(0.0, 0.09, into + 0.06 * (noise(q * 13.0) - 0.7)));
    }`,
}), { name: 'barrowback print' });

export class Barrowback {
  // spec.jungle: the world it lives in (mire.js makeStage)
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new BarrowbackModel(this.jungle, this.home);
    this.pose = { ...STAND }; this.base = { ...STAND }; this.from = { ...STAND };
    this.feet = this.model.feet.map((f, i) => Object.assign(f, { i, t: 1, long: 1, x0: 0, z0: 0, x1: 0, z1: 0, high: 0, lands: null }));
    const ph = IS_TOUCH ? '-phone' : '', cam = (n, d) => LOOK.num(`barrowback-camera-${n}${ph}`, d);
    this.camera = { distance: cam('distance', 0.7), pitch: cam('tilt', 0.72), ahead: cam('ahead', 0.2) };   // its fight view (elites.js `view`): flat enough to see its shell rock, and all of it while it spits
    this.shots = []; this.below = 0.03;                                        // (hit under the front of its shell)
    this.life = new Life(this);
    this.prints = [];
    this.reset();
    this.print(0, 0, PRINT.secs);                                              // (one all but gone, so its shader is built with the rest)
  }
  reset() {
    Object.assign(this.base, STAND); this.x = this.z = 0; this.yaw = this.face; this.speed = 0; this.turning = 0;
    this.met = this.healed = false; this.gaze = 0; this.voice = 9; this.sick = 0.85; this.line = -1; this.clock = 0; this.hurtAt = -9; this.count = 0; this.force = null; this.due = false; this.vx = this.vz = 0;
    this.jig = this.jigV = 0; this.pawT = 0.2; this.pawed = 0; this.owed = this.skip = 0; this.rage = 0; this.moss = 1; this.lastPair = 0;
    this.lane = this.cone = this.ring = this.aim = null; this.marks = []; this.mote = null;
    this.clearPrints(); this.smoothMud(); this.life.reset(); this.play('alone', ALONE.secs, ALONE.keys); this.t = 1.6;
    for (const f of this.feet) { this.wants(f.i, _a); f.x = _a.x; f.z = _a.z; f.t = f.long = 1; f.up = 0; f.lands = null; }
    Object.assign(this.model.pose, this.base, { yaw: this.yaw }); this.model.moss = 1; this.model.rage = 0; this.model.t = 0; this.model.reset();
  }
  clearPrints() { for (const s of this.shots) this.owner?.fx.free(s.m); this.shots.length = 0; }
  smoothMud() { for (const p of this.prints) this.pressed.lift(p.m); this.prints.length = 0; }
  // the shape of it, left where it crashed down: one at a time in one place
  print(x, z, t = 0) {
    this.pressed ||= ground(this.jungle.scene, 'barrowback print', printLook);
    this.prints = this.prints.filter((p) => hypot(p.x - x, p.z - z) > PRINT.r || this.pressed.lift(p.m));
    this.prints.push({ m: this.pressed.lay(this.spot(x, z), PRINT.r, this.yaw), x, z, t }); this.dry(0);
  }
  dry(dt) {
    for (const p of this.prints) { p.t += dt; const u = p.m.userData; u.opacity = smooth(PRINT.secs, PRINT.secs - PRINT.fade, p.t); u.extra = 1 - p.t / PRINT.secs; }
    while (this.prints.length && this.prints[0].t > PRINT.secs) this.pressed.lift(this.prints.shift().m);
  }
  dispose() { this.clearPrints(); this.smoothMud(); this.model.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys) { Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.16; }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  // is there ground under all of it at (x, z)? Its high ground ends in drops, and it never goes over one
  firm(x, z, r = FRONT) { const L = this.jungle.land, X = this.home.x + x, Z = this.home.z + z, y = L.at(X, Z); for (let i = 0; i < 8; i++) if (abs(L.at(X + sin(i * PI / 4) * r, Z + cos(i * PI / 4) * r) - y) > STEP) return false; return true; }
  // how far it can lunge that way from where it stands, `most` at the furthest, with ground under its body and its jaws
  runway(dx, dz, most) { let d = 0; for (; d < most; d += 0.02) { const x = this.x + dx * (d + 0.02), z = this.z + dz * (d + 0.02); if (hypot(x, z) > LUNGEROAM || !this.firm(x, z) || !this.firm(x + dx * FRONT * 1.7, z + dz * FRONT * 1.7, 0.04)) break; } return min(d, most); }
  // it walks to (x, z), no further out than `roam`, or than where a lunge left it: it is never set back in one go
  keepIn(x, z, roam = ROAM) { const d = hypot(x, z), most = max(roam, hypot(this.x, this.z)), k = d > most ? most / d : 1; if (!this.firm(x * k, z * k) && this.firm(this.x, this.z)) return; this.x = x * k; this.z = z * k; }
  // a lunge took it further out than it walks: it backs home, still facing you, between attacks and while it spits
  back(dt) {
    const x = this.x, z = this.z, out = hypot(x, z), v = STROLL * 2.2; if (out <= ROAM + 0.005) return false;
    this.keepIn(x - x / out * v * dt, z - z / out * v * dt);
    this.speed = this.x === x && this.z === z ? 0 : -v * (x * sin(this.yaw) + z * cos(this.yaw)) / out;
    return true;
  }
  turnTo(yaw, rate, dt, most = TURN * (this.e?.angry ? 1.4 : 1)) { const d = wrap(yaw - this.yaw), step = clamp(d * (1 - Math.exp(-rate * dt)), -most * dt, most * dt); this.yaw += step; }
  say(mood) { this.voice = 0; if (this.near) sfx.barrowCall(mood); }
  // where its neck leaves the shell, from its spot
  front(k = 1, to = _s) { return to.set(this.x + sin(this.yaw) * FRONT * k, 0, this.z + cos(this.yaw) * FRONT * k); }

  // ---- its four feet: each stays where it was put until it steps, two at a time across from each other, slowly
  wants(i, to) { const [a, f] = STANCE[i], lead = this.speed * 0.5, y = this.yaw; return to.set(this.x + cos(y) * a + sin(y) * (f + lead), 0, this.z - sin(y) * a + cos(y) * (f + lead)); }
  step(i, x, z, long, high = 0.018, lands = null) { const f = this.feet[i]; Object.assign(f, { x0: f.x, z0: f.z, x1: x, z1: z, t: 0, long, high, lands }); }
  walk(dt, free) {
    for (const f of this.feet) {
      if (f.t >= 1) continue;
      f.t = min(1, f.t + dt / f.long); const k = smooth(0, 1, f.t);
      f.x = mix(f.x0, f.x1, k); f.z = mix(f.z0, f.z1, k); f.up = f.high * sin(PI * f.t ** 0.8);
      if (f.t >= 1) { f.up = 0; const done = f.lands; f.lands = null; if (done) done(); else if (this.near) this.tread(f); }
    }
    if (!free) return;
    const down = (i) => this.feet[i].t >= 1, need = (i) => this.wants(i, _a).distanceTo(_b.set(this.feet[i].x, 0, this.feet[i].z));
    for (const [p, q] of this.lastPair ? [[0, 3], [1, 2]] : [[1, 2], [0, 3]]) {   // the pair that waited goes first
      const other = p ? [0, 3] : [1, 2];
      if (!down(p) || !down(q) || !down(other[0]) || !down(other[1])) continue;
      const far = max(need(p), need(q));
      if (far > 0.02 + this.speed * 0.15) {
        const long = (this.healed ? 0.42 : 0.32) / (this.e?.angry ? 1.3 : 1);
        for (const i of [p, q]) { this.wants(i, _a); this.step(i, _a.x, _a.z, long, 0.014 + min(0.016, far * 0.3)); } this.lastPair = p;
        break;
      }
    }
  }
  // one front foot reaches out and rakes back through the mud, the other the next time
  paw() {
    this.pawT = 0.5; const f = this.feet[this.pawed ^= 1], x = sin(this.yaw), z = cos(this.yaw);
    this.wants(f.i, _a); this.step(f.i, _a.x + x * 0.045, _a.z + z * 0.045, 0.2, 0.032, () => { this.tread(f); this.wants(f.i, _a); this.step(f.i, _a.x - x * 0.015, _a.z - z * 0.015, 0.24, 0.002); this.dust(f.x, f.z, 4, 0.004, 0.35); });
  }
  tread(f) { sfx.barrowStep(this.healed ? 0.2 : 0.35); const W = this.jungle.weave; W.spot(W.press, this.home.x + f.x, this.home.z + f.z, 0.04, 0.8); }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: it knows you're there
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills;
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.jelly = body; this.hit = hit; this.knock = knock; this.quiet = quiet;
    const ox = this.px ?? 0, oz = this.pz ?? 0; this.px = P.x - this.home.x; this.pz = P.z - this.home.z;
    if (dt > 0) { const k = 1 - Math.exp(-8 * dt), v = hypot(this.px - ox, this.pz - oz) / dt, c = v > 1.5 ? 0 : 1 / dt; this.vx += ((this.px - ox) * c - this.vx) * k; this.vz += ((this.pz - oz) * c - this.vz) * k; }   // which way you're going (a gob leads you); a teleport isn't going anywhere
    const dx = this.px - this.x, dz = this.pz - this.z, toward = atan2(dx, dz), yaw0 = this.yaw;
    this.far = hypot(dx, dz); this.near = this.far < 2;
    let free = true;
    this.speed = 0;
    if (e.state === 'windup') { free = this.feetFree(S[this.move]); if (this.move === 'spit') this.back(dt); if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) { if (this.owner?.asleep) this.doze(); else this.alone(dt); }
    else {
      if (!this.met) { this.met = true; this.play('wake', WAKE.secs, WAKE.keys); e.cool = max(e.cool, WAKE.secs - 0.3); free = false; this.mote = null; }
      else if (this.move === 'alone') this.play('stand', 9e9, {});
      if (!e.angry && e.hp < e.maxHp * e.def.angry && this.move !== 'wake' && this.move !== 'stuck') { e.angry = true; e.cool = max(e.cool, RIP.secs); this.play('rip', RIP.secs, RIP.keys); }
      if (this.move === 'wake') { free = this.t > 1.2; if (this.now(WAKE.hiss)) { this.say('wake'); this.mossBits(10); } if (this.now(0.2)) { sfx.barrowHeave(); this.quake(this.x, this.z, 1.0); } }
      if (this.move === 'rip') { free = false; this.frenzy(); }
      if (this.move === 'stuck') { free = false; this.stuck(dt); }
      if (this.t > this.secs) this.play('stand', 9e9, {});
      if (this.move === 'stand' || this.move === 'rip') this.turnTo(toward, 2.5, dt);
      // between attacks it shuffles to keep you before it, never far from its spot
      if (this.move === 'stand' && !this.back(dt) && (this.far > 0.5 || this.far < 0.2)) {
        const go = this.far > 0.5 ? 1 : -0.5, x = this.x, z = this.z; this.speed = STROLL * abs(go);
        if (abs(wrap(toward - this.yaw)) < 0.6) this.keepIn(x + sin(toward) * this.speed * dt * sign(go), z + cos(toward) * this.speed * dt * sign(go)); else this.speed = 0;
        if (hypot(this.x - x, this.z - z) < 1e-5) this.speed = 0;
      }
    }
    this.turning += (wrap(this.yaw - yaw0) / max(dt, 1e-4) - this.turning) * (1 - Math.exp(-10 * dt));
    this.sick += ((e.angry ? 0.95 : this.met ? 0.75 : 0.85) - this.sick) * (1 - Math.exp(-3 * dt));
    this.fly(dt);
    this.walk(dt, free); this.draw(dt, toward);
  }
  // which attack, by where you are (elites.js asks, then calls begin): every third the lure; on it or beside it a heave;
  // close in front a snap; else a spit
  pick() {
    if (this.force) { const f = this.force; this.force = null; this.count++; return f; }
    const S = this.e.def.skills, n = this.count++, a = abs(wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw));
    if (n % 3 === 2) this.due = true;                                  // (at the brink with you beyond it, it waits for a better moment)
    if (this.due) { const to = atan2(this.px - this.x, this.pz - this.z); if (this.runway(sin(to), cos(to), 0.2) >= 0.2) { this.due = false; return 'lure'; } }
    if (this.far < S.heave.radius && (a > 0.8 || this.far < SHELL.L)) return 'heave';
    return this.far < S.snap.reach + FRONT + 0.03 && a < 0.8 ? 'snap' : 'spit';
  }
  begin(name) { this.round = 0; this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e;
    e.clearTele(); e.state = 'idle'; e.locked = false;
    if (this.move !== 'lure') { e.cool = S[this.move].rest; this.play('stand', 9e9, {}); return; }
    e.cool = e.angry ? S.lure.angryStuck : S.lure.stuck;               // the opening: its jaws buried in the mud
    this.play('stuck', e.cool, stuckKeys(e.cool)); this.tugs = 0;
  }
  cancel() { this.clearPrints(); this.lane = this.cone = this.ring = this.aim = null; this.marks = []; for (const f of this.feet) f.lands = null; this.play('stand', 9e9, {}); }   // you left its ground (its Warnings are gone with e.tele)
  feetFree(S) { const m = this.move; return (m === 'snap' && this.t < this.when.w * S.lock) || m === 'spit' || (m === 'lure' && this.t < this.when.still * 0.8); }

  // everything falls asleep (elites.js lull): it lies down where it is, its lure dark
  doze() { if (this.move !== 'alone') this.play('alone', ALONE.secs, ALONE.keys); this.mote = null; for (const m of this.model.motes) m.on = false; }
  // a mound: it goes back to its spot and lies down; a little light drifts in to its lure now and then and is eaten
  alone(dt) {
    const d = hypot(this.x, this.z);
    if (d > 0.01) { if (this.move !== 'stand') this.play('stand', 9e9, {}); this.speed = STROLL; this.turnTo(atan2(-this.x, -this.z), 3, dt); if (abs(wrap(atan2(-this.x, -this.z) - this.yaw)) < 0.6) { const k = max(0, d - STROLL * dt) / d; this.x *= k; this.z *= k; } return; }
    this.x = this.z = 0; this.turnTo(this.face, 1.5, dt);
    if (this.move !== 'alone') { this.play('alone', ALONE.secs, ALONE.keys); this.t = 0; }
    if (this.t >= this.secs) this.t -= this.secs;
    const M = this.model, m = M.motes[0];
    if (this.t < 3 && this.mote) { this.mote = null; m.on = false; }
    if (this.t > 3 && this.t < ALONE.gulp && !this.mote) { const a = this.clock * 1.7; this.mote = { x: this.home.x + this.x + sin(a) * 0.5, y: M.lureAt.y + 0.12, z: this.home.z + this.z + cos(a) * 0.5 }; }
    if (this.mote) {
      const u = smooth(3, ALONE.gulp, this.t), w = this.t * 2.3;
      m.on = this.t < ALONE.gulp + 0.02; m.k = 1; m.well = false;
      m.x = mix(this.mote.x, M.lureAt.x, u) + 0.02 * sin(w) * (1 - u); m.y = mix(this.mote.y, M.lureAt.y + 0.004, u) + 0.015 * sin(w * 1.3) * (1 - u); m.z = mix(this.mote.z, M.lureAt.z, u) + 0.02 * cos(w * 0.8) * (1 - u);
      if (this.now(ALONE.gulp) && this.far < 2.5) sfx.barrowSnap(0);
    }
  }
  // the frenzy: patch after patch of the bog on its back tears off and flies
  frenzy() {
    const M = this.model;
    RIP.tears.forEach((at, i) => { if (this.now(at)) { this.moss = 1 - (i + 1) * 0.2; sfx.barrowRip(); this.mossBits(14, 0.6); this.quake(this.x, this.z, 0.8); } });
    this.rage = smooth(0.3, 2.0, this.t);
    if (this.now(RIP.cry)) { this.say('angry'); juice.feel('impact'); }
    if (this.now(RIP.slam)) { sfx.barrowLand(); juice.feel('impact-big'); this.quake(this.x, this.z, 1.8); this.dust(this.x, this.z, 12, 0.005, 0.5); this.bounce(4); }
    M.moss = this.moss;
  }
  // pieces of the bog off its back: moss, sedge, mud
  mossBits(n, speed = 0.35) { const p = _b.copy(this.model.backAt); this.owner?.fx.burst(p, LOOK.list('barrowback-bits', ['#3d5a22', '#6a6a30', '#4a3a24']), n, 0.005, speed, p.y - 0.08); }
  // its jaws buried in the mud: it heaves at them, three times, and comes free at the end
  stuck(dt) {
    const s = this.secs;
    for (const at of [0.45, s * 0.5 + 0.1, s - 0.22]) if (this.now(at)) { sfx.barrowTug(); this.dust(this.front(1.6).x, _s.z, 3, 0.004, 0.3); for (const i of [0, 1]) { this.wants(i, _a); this.step(i, _a.x - sin(this.yaw) * 0.015, _a.z - cos(this.yaw) * 0.015, 0.16, 0.012); } }
    if (this.now(s - 0.12)) { this.dust(this.front(1.7).x, _s.z, 8, 0.005, 0.5); this.quake(_s.x, _s.z, 0.8); this.owner.fx.splat(this.spot(_s.x, _s.z), LOOK.color('barrowback-scar', '#1e1810'), 0.03, 'dust'); }
  }
  // gobs in flight
  fly(dt) {
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i]; s.t += dt;
      if (s.t < 0) { s.m.position.copy(this.model.mouth); s.m.scale.setScalar(0.003 + 0.008 * smooth(-0.3, 0, s.t)); this.owner.fx.orbTick(s.m, dt, 0.6); continue; }   // in its mouth, still being gulped
      if (!s.away) { s.away = true; s.from.copy(this.model.mouth); }
      const u = min(1, s.t / s.flight), d = s.from.distanceTo(s.to);
      s.m.position.lerpVectors(s.from, s.to, u); s.m.position.y += (0.12 + d * 0.32) * 4 * u * (1 - u);
      s.m.scale.setScalar(0.013); this.owner.fx.orbTick(s.m, dt);
      if (u >= 1) { this.splat(s); this.owner.fx.free(s.m); this.shots.splice(i, 1); }
    }
  }

  // ---- the attacks' pieces
  get color() { return this.hue ||= hostile('barrowback'); }
  tele(shape, half = 0.45) { const k = shape + half; return (this.teles ||= {})[k] ||= new TeleMaterial(this.color, shape, half); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) {
    const O = this.owner, at = this.spot(x, z, _w, 0.003), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume);
    v.rotation.y = yaw; this.e.tele.push(v);
    return [f, v];
  }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { if (w) this.owner.dropTele(this.e, w); }
  place(w, x, z, yaw) { const at = this.spot(x, z, _w, 0.003); for (const m of w) { m.position.copy(at); m.rotation.y = yaw; } }
  quake(x, z, k) { const W = this.jungle.weave; W.pulse?.(this.home.x + x, this.home.z + z, k); W.spot(W.press, this.home.x + x, this.home.z + z, 0.1 + 0.05 * k, 1); }
  foul(x, z, r) { const W = this.jungle.weave; W.spot(W.fear, this.home.x + x, this.home.z + z, r, 0.8); }
  dust(x, z, n, size = 0.004, speed = 0.4) { const p = this.spot(x, z, _b, 0.01); this.owner.fx.burst(p, LOOK.list('barrowback-mud', ['#2a2418', '#3d3a22', '#4a3a24']), n, size, speed, p.y - 0.01); this.owner.fx.puff(p, LOOK.color('barrowback-dust', '#4a4a3a'), 0.02 + n * 0.0015, 0.4, 0.16); }
  // the bog its whole weight throws out from under it: as far as the hit goes and no further, thickest at that edge, with fine wet spray over it
  mud(x, z, R) {
    const { spray, land } = this.jungle, X = this.home.x + x, Z = this.home.z + z, colors = LOOK.list('barrowback-mud', ['#2a2418', '#3d3a22', '#4a3a24']), hot = this.color, n = LOOK.num('barrowback-heave-mud', 110) * (R / 0.36), rim = min(R * 0.5, SHELL.W);
    spray.burst(CLOD, land, X, Z, n * 0.6, rim, R * 0.84, R, { secs: 0.36, high: 0.1, size: 0.015, life: 1.9, colors, hot });
    spray.burst(CLOD, land, X, Z, n * 0.4, rim, R * 0.45, R * 0.9, { secs: 0.3, high: 0.13, size: 0.008, life: 1.3, colors, hot });
    spray.burst(PUFF, land, X, Z, this.owner.fx.low() ? 5 : 10, rim, R * 0.6, R, { secs: 0.5, high: 0.02, size: 0.075, life: 0.75, colors: LOOK.list('barrowback-dust', ['#4a4a3a']), hot });
  }
  streak(p, vx, vz, size = 0.012) { this.owner.fx.glow.emit(p, _hot.copy(this.color), size, size * 0.3, 0.22, 0.9, _c.set(vx, 0.15, vz), 0.5); }
  struck(dmg, from, push) {
    const O = this.owner, P = this.P, c = _b.copy(P).setY(P.y + this.jelly.height * 0.5);
    this.hit(dmg, 'barrowback', from); this.knock(from, push);
    O.fx.impact(c, this.color, 0.034, 14); O.fx.burst(c, LOOK.list('barrowback-bits', ['#3d5a22', '#6a6a30', '#4a3a24']), 5, 0.0035, 0.3, P.y);
    this.jigV += 3;
  }
  bounce(k) { this.jigV += k; }

  // Snap: the lure flares, the head draws back and up with the jaws wide, and the neck shoots out its whole length
  snapStart(S) {
    const more = this.round + 1 < (this.e.angry ? S.angrySnaps : S.snaps), w = (this.e.angry ? S.angryWindup : S.windup) * (this.round ? S.again : 1), h = w + S.strike, end = h + S.settle * (more ? 0.5 : 1);
    this.when = { w, h }; this.aim = null; this.caught = false;
    this.play('snap', end, { look: [[0, 1], [w * S.lock, 1], [w, 0.3]],
      neck: [[0, 0.4], [w * 0.7, 0.12, 'out'], [w, 0.1], [h, 1, 'out'], [h + 0.12, 0.95], [end, 0.45]], hp: [[0, 0], [w * 0.7, 0.32], [w, 0.34], [h, -0.12, 'in'], [h + 0.15, -0.05], [end, 0]],
      jaw: [[0, 0.1], [w * 0.6, 0.95, 'out'], [h - 0.01, 1], [h + 0.03, 0, 'in'], [h + 0.25, 0], [end, 0.1]], lure: [[0, 0.3], [w * 0.5, 1], [h, 0.6], [h + 0.05, 0]],
      // its whole weight goes back on its hind legs, front up; they shove, and the shell rocks forward over its front feet, dips, and settles back
      ahead: [[0, 0], [w * 0.7, -0.05, 'out'], [w, -0.055], [h, 0.06, 'out'], [h + 0.1, 0.05], [h + 0.27, -0.01], [end, 0]], squash: [[0, 0], [w * 0.7, 0.3], [h, -0.3, 'out'], [h + 0.1, 0.3], [h + 0.24, -0.08], [end, 0]],
      y: [[0, STANDING], [w * 0.7, STANDING - 0.008], [h, STANDING + 0.014, 'out'], [h + 0.1, STANDING - 0.012], [h + 0.25, STANDING + 0.004], [end, STANDING]], tl: [[0, 0], [w, -0.1], [h, 0.6, 'out'], [h + 0.25, -0.1], [end, 0]],
      eye: [[0, 1.1], [w * 0.5, 1.5], [h, 0.6], [h + 0.2, 1.2]], pitch: [[0, 0], [w * 0.7, 0.2, 'out'], [w, 0.22], [h, -0.1, 'out'], [h + 0.1, -0.13], [h + 0.26, 0.05], [end, 0]], ty: [[w * 0.5, 0], [h, 0.4], [h + 0.3, -0.2], [end, 0]] });
  }
  snap(S) {
    const { w, h } = this.when, t = this.t, R = S.reach, dir = _dir.set(sin(this.yaw), 0, cos(this.yaw));
    if (t < w * S.lock) this.turnTo(atan2(this.px - this.x, this.pz - this.z), 10, this.dt, TURN * 2.2);
    const f = this.front(), ax = f.x, az = f.z;
    if (t < h) {
      this.cone ||= this.warn('cone', ax, az, this.wedgeGeo(S.half), this.tele('wedge', S.half), _a.set(R, 1, R), _c.set(R * Math.tan(S.half), R * Math.tan(S.half), R), this.yaw);
      this.place(this.cone, ax, az, this.yaw); this.fill(this.cone, t / h);
    }
    if (this.now(h - 0.09)) sfx.barrowSnap(0.09);
    if (this.now(w)) this.shove(S.strike);
    if (this.now(h)) {
      this.drop(this.cone); this.cone = null;
      const apex = this.spot(ax, az), O = this.owner;
      juice.feel('impact-big'); this.bounce(3);
      if (coneHits(apex, dir, R, S.half, this.P, this.jelly)) this.struck(S.dmg, apex, S.knock);
      const tip = this.spot(ax + dir.x * R * 0.85, az + dir.z * R * 0.85); O.fx.impact(tip.setY(tip.y + 0.03), this.color, 0.04, 16);
      for (let i = 0; i < 5; i++) { const k = 0.3 + i * 0.15; this.streak(this.spot(ax + dir.x * R * k, az + dir.z * R * k, _c, 0.035), dir.x * 1.2, dir.z * 1.2, 0.016); }
      this.quake(ax + dir.x * R * 0.6, az + dir.z * R * 0.6, 1.2);
    }
    if (t < this.secs) return false;
    if (++this.round < (this.e.angry ? S.angrySnaps : S.snaps)) { this.snapStart(S); return false; }   // and again straight after, at where you went
    return true;
  }
  // its hind feet skid back in the mud as they push, and its front ones are thrown forward to catch it, `secs` later
  shove(secs) {
    const x = sin(this.yaw), z = cos(this.yaw);
    for (const f of this.feet) {
      this.wants(f.i, _a); const front = f.i < 2, d = front ? 0.05 : -0.035; this.step(f.i, _a.x + x * d, _a.z + z * d, front ? secs + 0.02 : 0.12, front ? 0.022 : 0.003, front ? () => { this.dust(f.x, f.z, 4, 0.004, 0.4); this.tread(f); } : null);
      if (!front) this.dust(f.x, f.z, 5, 0.005, 0.55);
    }
  }
  wedgeGeo(half) { return (this.geos ||= {})[half] ||= new THREE.RingGeometry(0, 1, 20, 9, -half, 2 * half).rotateX(-PI / 2).rotateY(-PI / 2); }   // (ringed, so it lies on the bumps)

  // Heave: it braces, shudders, and rises right up out of the mound on straight legs, the bog on its back sliding;
  // hangs, and crashes down. The ring round it is low: jump it as it lands
  heaveStart(S) {
    const more = this.round + 1 < (this.e.angry ? S.angrySlams : S.slams), w = S.windup * (this.round ? S.again : 1), r = w + S.rise, h = r + S.hang + S.drop, end = h + S.settle * (more ? 0.35 : 1);
    this.when = { w, r, h }; this.ring = null;
    this.play('heave', end, { look: [[0, 1], [w, 0.5], [h, 0.2], [end, 1]],
      y: [[0, STANDING], [w * 0.8, STANDING - 0.018, 'in'], [w, STANDING - 0.02], [r, STANDING + 0.07, 'out'], [r + S.hang, STANDING + 0.075], [h, MOUND, 'in'], [h + 0.12, MOUND + 0.006], [end, STANDING]],
      squash: [[0, 0], [w, 0.3], [r, -0.25, 'out'], [r + S.hang, -0.2], [h, 0.5, 'in'], [h + 0.1, -0.15], [h + 0.25, 0.08], [end, 0]], shake: [[0, 0], [w * 0.5, 0.6], [w, 0.4], [r, 0], [h, 0], [h + 0.05, 0.8], [h + 0.35, 0]],
      shed: [[0, 0], [r, 0.55, 'out'], [r + S.hang, 0.7], [h, 0.85], [h + 0.15, 0.35], [end, 0]], splay: [[h - 0.02, 0], [h + 0.04, 0.6], [end, 0]],
      neck: [[0, 0.4], [w, 0.15], [r, 0.55, 'out'], [h, 0.3], [end, 0.4]], hp: [[0, 0], [w, -0.15], [r, 0.35], [h, -0.2], [end, 0]], jaw: [[0, 0.1], [r - 0.1, 0.2], [r, 0.8, 'out'], [h, 0.3], [h + 0.1, 0.05]],
      pitch: [[0, 0], [w, -0.04], [r, 0.08], [h, -0.03], [end, 0]], eye: [[0, 1.1], [r, 1.5], [h, 0.5], [h + 0.2, 1.2]], ty: [[0, 0], [r, 0.4], [h, -0.3], [end, 0]], tl: [[w, 0], [r, 0.4], [h, -0.1], [end, 0]] });
    sfx.barrowHeave();
  }
  heave(S) {
    const { w, r, h } = this.when, t = this.t, R = S.radius * S.grow ** this.round;
    if (t < h) {
      this.ring ||= this.warn('disc', this.x, this.z, this.owner.flat, this.tele('circle'), _a.set(R, R, R), _c.set(R, S.height, R));
      this.place(this.ring, this.x, this.z, 0); this.fill(this.ring, t / h);
    }
    // the legs straighten under it as it rises (they stay where they are, the shell goes up)
    if (this.now(r * 0.5)) { this.mossBits(8, 0.3); }
    if (this.now(h)) {
      this.drop(this.ring); this.ring = null;
      const c = this.spot(this.x, this.z), O = this.owner;
      sfx.barrowLand(); juice.feel('impact-big'); this.bounce(5);
      if (ringHits(c, 0, R, S.height, this.P, this.jelly)) this.struck(S.dmg, c, S.knock);
      for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, x = this.x + sin(a) * R * 0.8, z = this.z + cos(a) * R * 0.8; this.streak(this.spot(x, z, _c, 0.015), sin(a) * 0.9, cos(a) * 0.9, 0.014); }
      this.mud(this.x, this.z, R); this.print(this.x, this.z);
      O.fx.impact(c.setY(c.y + 0.02), this.color, 0.045, 18); this.mossBits(12, 0.5);
      this.quake(this.x, this.z, 2.0); this.foul(this.x, this.z, R * 0.7);
    }
    if (t < this.secs) return false;
    if (++this.round < (this.e.angry ? S.angrySlams : S.slams)) { this.heaveStart(S); return false; }   // and again, wider
    return true;
  }

  // Spit: it lifts its head, gulps bog water (its throat swells), and spits a gob in an arc where you are going
  spitStart(S) {
    const n = this.spits = this.e.angry ? S.angrySpits : S.spits, K = { look: [[0, 1]], neck: [[0, 0.4]], nlift: [[0, 0]], hp: [[0, 0]], jaw: [[0, 0.1]], squash: [[0, 0]], eye: [[0, 1.15]], ahead: [[0, 0]], lure: [[0, 0.2]], gob: [[0, 0]], pitch: [[0, 0]], y: [[0, STANDING]], tl: [[0, 0]], shed: [[0, 0]] };
    for (let i = 0; i < n; i++) {
      const h = S.windup + i * S.every, q = min(1, S.every / 0.86);          // (q: a quick spitter gulps quicker, so one gob's keys end before the next one's start)
      K.neck.push([h - 0.5 * q, 0.55], [h - 0.12 * q, 0.3], [h, 0.85, 'out'], [h + 0.3 * q, 0.5]); K.nlift.push([h - 0.5 * q, 0.45], [h - 0.15 * q, 0.5], [h, 0.15, 'out'], [h + 0.3 * q, 0.2]);
      K.hp.push([h - 0.5 * q, 0.25], [h - 0.2 * q, 0.35], [h, -0.1, 'out'], [h + 0.3 * q, 0]); K.jaw.push([h - 0.55 * q, 0.1], [h - 0.4 * q, 0.5], [h - 0.3 * q, 0], [h - 0.05 * q, 0], [h, 0.7, 'out'], [h + 0.25 * q, 0.1]);
      // it heaves: the gob comes up from its tail, under the shell and out along its neck, the shell humping over it; its front rears with it, then all of it is thrown down behind the spit
      K.gob.push([h - 0.52 * q, 0], [h - 0.02 * q, 1, 'lin'], [h, 0]); K.squash.push([h - 0.45 * q, 0.3], [h - 0.15 * q, -0.1], [h, -0.2, 'out'], [h + 0.12 * q, 0.25], [h + 0.28 * q, 0]);
      K.pitch.push([h - 0.48 * q, -0.07], [h - 0.12 * q, 0.2], [h, -0.09, 'out'], [h + 0.12 * q, -0.11], [h + 0.32 * q, 0]); K.ahead.push([h - 0.45 * q, 0.012], [h - 0.12 * q, -0.045], [h, 0.05, 'out'], [h + 0.32 * q, 0]);
      K.y.push([h - 0.45 * q, STANDING - 0.012], [h - 0.12 * q, STANDING + 0.012], [h, STANDING + 0.006, 'out'], [h + 0.12 * q, STANDING - 0.012], [h + 0.32 * q, STANDING]); K.tl.push([h - 0.12 * q, -0.1], [h, 0.5, 'out'], [h + 0.32 * q, 0]); K.shed.push([h - 0.45 * q, 0], [h - 0.15 * q, 0.3], [h + 0.3 * q, 0]);
    }
    this.play('spit', S.windup + (n - 1) * S.every + S.flight + S.settle, K); this.marks = [];
  }
  spit(S) {
    const M = this.marks;
    if (M.length < this.spits && this.t >= M.length * S.every) {   // the next one's dome comes up as it starts to gulp
      const at = S.windup + M.length * S.every;
      M.push({ at, born: this.t, w: null, x: 0, z: 0, lock: at - S.windup * (1 - S.lock), lead: M.length % 2 });   // (every other one goes where you're going, not where you are)
    }
    for (const m of M) {
      if (m.done) continue;
      if (this.t < m.lock || !m.w) {
        const lead = m.lead * S.lead, dx = this.px + this.vx * lead - this.x, dz = this.pz + this.vz * lead - this.z, d = max(1e-4, hypot(dx, dz)), k = min(d, S.reach) / d; m.x = this.x + dx * k; m.z = this.z + dz * k;
        m.w ||= this.warn('dome', m.x, m.z, this.owner.flat, this.tele('circle'), _a.set(S.radius, S.radius, S.radius), _c.set(S.radius, S.radius, S.radius));
        this.place(m.w, m.x, m.z, 0);
      }
      this.fill(m.w, (this.t - m.born) / (m.at + S.flight - m.born));
      if (this.now(m.at - 0.5)) { sfx.barrowGulp(); this.shots.push({ m: this.owner.fx.orb(this.color, 0.004), t: -0.5, flight: S.flight, from: new THREE.Vector3(), to: this.spot(m.x, m.z, new THREE.Vector3(), 0.01), mark: m, S }); }
      if (this.now(m.at - 0.06)) this.shove(0.06);
      if (this.now(m.at)) { sfx.barrowSpit(); this.bounce(1.5); const s = this.shots.find((q) => q.mark === m); if (s) s.to.copy(this.spot(m.x, m.z, _a, 0.01)); }
    }
    this.turnTo(atan2(this.px - this.x, this.pz - this.z), 4, this.dt);
    return this.t >= this.secs && !this.shots.length;
  }
  splat(s) {
    const m = s.mark, S = s.S, at = this.spot(m.x, m.z), O = this.owner;
    m.done = true; this.drop(m.w); m.w = null;
    sfx.barrowSplat(); juice.feel('impact'); this.quake(m.x, m.z, 1); this.foul(m.x, m.z, S.radius * 1.2); this.dust(m.x, m.z, 5);
    O.fx.impact(_c.copy(at).setY(at.y + 0.012), this.color, 0.028, 12); O.fx.splat(at, LOOK.color('mire-corrupt-stain', '#6c7c14'), S.radius * 0.75, 'splash');
    if (blastHits(at, S.radius, this.P, this.jelly)) this.struck(S.dmg, at, S.knock);
  }

  // The lure: it goes still, settles low, mouth wide, the lure wriggling, while a lane before it fills; then it
  // bunches up and lunges its whole body down the lane. It can't stop: its jaws bury in the mud (rest: stuck)
  lureStart(S) {
    const still = this.round ? S.again : this.e.angry ? S.angryStill : S.still, w = still + S.tell;
    this.when = { still, w }; this.lane = null; this.aim = null; this.caught = false; this.dist = 0; this.swept = 0;
    this.play('lure', 9e9, { look: [[0, 1], [still * 0.3, 0.2]],
      y: [[0, STANDING], [min(0.5, still * 0.5), STANDING - 0.02], [still, STANDING - 0.02], [w, STANDING - 0.006, 'out'], [w + 0.15, STANDING + 0.008]], squash: [[still, 0], [w - 0.05, 0.35], [w + 0.05, -0.3, 'out'], [w + 0.25, -0.1]],
      neck: [[0, 0.4], [min(0.5, still * 0.5), 0.3], [still, 0.32], [w - 0.03, 0.12, 'in'], [w + 0.12, 1, 'out']], nlift: [[0, 0], [min(0.5, still * 0.5), -0.06], [w, -0.04], [w + 0.15, -0.1]],
      hp: [[0, 0], [min(0.5, still * 0.5), -0.12], [still, -0.12], [w, 0.1], [w + 0.15, -0.15]], jaw: [[0, 0.1], [min(0.6, still * 0.6), 0.85, 'out'], [w, 0.95], [w + 0.2, 1]],
      lure: [[0, 0.3], [min(0.5, still * 0.5), 1], [still, 1], [w, 0.4], [w + 0.1, 0]], eye: [[0, 1.1], [still * 0.4, 0.3], [still, 0.3], [w, 1.6, 'out']], splay: [[0, 0], [still * 0.5, 0.25], [still, 0.25], [w, 0]],
      ty: [[0, 0], [w, 0.3], [w + 0.3, -0.3]] });
    if (still > 0.3) sfx.barrowGulp();
  }
  lure(S) {
    const t = this.t, { still, w } = this.when;
    if (!this.aim && t >= still + S.tell * S.lock) {                   // where it goes, and how far before the ground ends
      const a = this.yaw, dx = sin(a), dz = cos(a), f = this.front(), len = max(0.02, this.runway(dx, dz, S.length));
      this.aim = { dx, dz, len, x: this.x, z: this.z, fx: f.x, fz: f.z, yaw: a };
    } else if (!this.aim) this.turnTo(atan2(this.px - this.x, this.pz - this.z), this.round ? 9 : 3, this.dt, TURN * (this.round ? 3 : 0.9));
    const A = this.aim, f = this.front();
    if (!this.lane && t < w - 1e-7 && t > min(0.25, still * 0.3)) this.lane = this.warn('lane', f.x, f.z, this.owner.stripGeo, this.tele('strip'), _a.set(S.width, 1, S.length), _c.set(S.width, S.height, S.length), this.yaw);
    if (t < w - 1e-7) {                                               // (the same slack as now(): the lunge starts on the frame now(w) fires)
      if (this.lane) { const L = A ? A.len : S.length; this.place(this.lane, A ? A.fx : f.x, A ? A.fz : f.z, A ? A.yaw : this.yaw); for (const m of this.lane) m.scale.z = L + 0.1; this.fill(this.lane, t / w); }
      // the motes of the bog drift to its lure while it waits
      return false;
    }
    if (this.now(w)) { this.drop(this.lane); this.lane = null; sfx.barrowLunge(A.len / S.speed); juice.feel('impact'); this.dust(this.x - A.dx * 0.12, this.z - A.dz * 0.12, 8, 0.005, 0.5); for (const i of [2, 3]) { const F = this.feet[i]; F.t = 1; } }
    // the lunge: the whole body thrown forward, legs pushing, mud thrown up behind it
    const dt = this.dt, v = S.speed * smooth(w, w + 0.08, t);
    this.dist = min(A.len, this.dist + v * dt);
    this.x = A.x + A.dx * this.dist; this.z = A.z + A.dz * this.dist;
    { const k = min(1, 25 * dt); for (const F of this.feet) { this.wants(F.i, _a); F.x += (_a.x - F.x) * k; F.z += (_a.z - F.z) * k; F.t = 1; F.up = 0.01 * abs(sin(this.dist * 30 + F.i)); } }
    if (Math.random() < 40 * dt) { const b = this.spot(this.x - A.dx * 0.15, this.z - A.dz * 0.15, _b, 0.01); this.owner.fx.burst(b, LOOK.list('barrowback-mud', ['#2a2418', '#3d3a22', '#4a3a24']), 1, 0.004, 0.45, b.y - 0.01); }
    if (this.near) { const W = this.jungle.weave; W.spot(W.press, this.home.x + this.x, this.home.z + this.z, 0.1, 5 * dt); }
    const head = this.model.mouth;
    // what it sweeps: its body, and the lane behind its mouth, never past the end of the Warning (A.len + 0.1 from where it stood)
    const reach = min(A.len + 0.1, (head.x - this.home.x - A.fx) * A.dx + (head.z - this.home.z - A.fz) * A.dz + 0.06);
    _dir.set(A.dx, 0, A.dz); this.swept = max(this.swept || 0, reach, this.dist + 0.1);   // (how far past where it stood it has reached: stories check it stays inside the Warning)
    if (!this.caught && ((reach > 0 && laneHits(this.spot(A.fx, A.fz, _b), _dir, reach, S.width, S.height, this.P, this.jelly)) || laneHits(this.spot(this.x, this.z, _c), _dir, FRONT + 0.1, S.width, S.height, this.P, this.jelly))) { this.caught = true; this.struck(S.dmg, _c.copy(head), S.knock); juice.feel('impact-big'); }
    if (this.dist < A.len) return false;
    // the end: its jaws slam into the mud and bury there
    const m = this.front(1.7), O = this.owner;
    sfx.barrowBite(); juice.feel('impact-big'); this.bounce(4); this.quake(m.x, m.z, 1.6); this.dust(m.x, m.z, 10, 0.005, 0.55); this.foul(m.x, m.z, 0.1);
    O.fx.impact(this.spot(m.x, m.z, _c, 0.015), this.color, 0.04, 14); O.fx.splat(this.spot(m.x, m.z), LOOK.color('barrowback-scar', '#1e1810'), 0.05, 'dust');
    if (++this.round < (this.e.angry ? S.angryLunges : S.lunges)) { this.lureStart(S); return false; }   // angry: it tears straight out, whips round and comes again; the last one sticks
    return true;
  }

  // ---- beaten: it isn't broken, it's well
  beaten() {
    this.clearPrints(); this.healed = true; this.lane = this.cone = this.ring = null; this.mote = null;
    this.play('heal', HEAL.secs, HEAL.keys); this.moss = this.model.moss;
  }
  // for the rest of the run (elites.js decor): it lives on its high ground (barrowback-life.js)
  after(dt, P, quiet) {
    this.dt = dt; this.t += dt; this.clock += dt; this.speed = 0; this.quiet = quiet; this.P = P; this.jelly ||= { height: 0.1 };
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z; this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2;
    const you = atan2(this.px - this.x, this.pz - this.z);
    let free = true;
    if (this.owner?.asleep) { free = false; this.doze(); }
    else if (this.move === 'heal') {
      free = this.t > HEAL.up + 0.3;
      this.line = this.t < HEAL.rise[0] ? -1 : mix(-0.02, 1.15, clamp((this.t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]), 0, 1));
      if (this.now(HEAL.rise[0] + 0.1)) sfx.barrowHeal();
      if (this.now(HEAL.rise[1])) { this.sick = 0; this.line = -1; this.quake(this.x, this.z, 1.6); }
      if (this.now(HEAL.up)) { this.bounce(2); this.dust(this.x, this.z, 6); sfx.barrowHeave(); }
      if (this.now(HEAL.call)) this.say('well');
      if (this.t > HEAL.up) this.turnTo(you, 2, dt);
      if (this.t >= HEAL.secs) this.life.start();
    } else free = this.life.update(dt, you);
    this.moss = min(1, this.moss + dt / 90);                          // the bog grows back over it, slowly
    this.walk(dt, free); this.draw(dt, you);
  }

  // ---- what it's doing now, onto the model
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0 : 1, F = this.feet;
    this.dry(dt);
    for (let i = 0; i < CH.length; i++) { const q = CH[i], v = K[q] ? read(K[q], t) : STAND[q]; B[q] = this.from[q] + (v - this.from[q]) * k; }
    for (let i = 0; i < CH.length; i++) O[CH[i]] = B[CH[i]];
    if (K.rage) this.rage = read(K.rage, t);
    const still = this.move === 'stand';
    // the shell rides on its legs: up as a pair swings through, rolling off the side that's up, leaning into a turn
    const upL = F[0].up + F[2].up, upR = F[1].up + F[3].up, upF = F[0].up + F[1].up, upB = F[2].up + F[3].up;
    O.y += 0.4 * (upL + upR) * 0.5 * (1 - O.splay); O.roll += 2.2 * (upR - upL) * calm; O.pitch += 0.8 * (upB - upF) * calm;
    O.roll -= clamp(this.turning, -3, 3) * 0.02 * calm;
    // breath, and the small life of a head that never quite stops looking
    if (still) {
      // it is never still: it rocks from foot to foot, pants, weaves its head at you, and rakes the mud with a front foot
      O.roll += 0.05 * sin(c * 2.1) * calm; O.aside += 0.011 * sin(c * 2.1 - 0.4) * calm; O.ahead += 0.012 * sin(c * 1.37) * calm; O.squash += 0.09 * sin(c * 4.3); O.hyaw += 0.16 * sin(c * 1.37 + 1) * calm; O.neck += 0.14 * sin(c * 1.05) * calm;
      if (!this.healed && this.speed === 0 && (this.pawT -= dt) < 0 && F.every((f) => f.t >= 1)) this.paw();
      O.hp += 0.03 * sin(c * 0.7) * calm; O.jaw += 0.04 * smooth(0.6, 1, sin(c * 0.37)); O.lure += 0.2 * smooth(0.5, 1, sin(c * 0.5)); O.ty += 0.15 * sin(c * 0.6); }
    this.jigV += (-150 * this.jig - 10 * this.jigV) * min(dt, 0.04); this.jig += this.jigV * min(dt, 0.04); O.squash += clamp(this.jig * 0.05, -0.3, 0.3) * calm;
    const pop = e?.dead ? 0 : e?.hitPop || 0; O.roll += (e?.flinch || 0) * 0.4 * (e?.dead ? 0 : 1); O.pitch += (e?.tilt || 0) * 0.3 * (e?.dead ? 0 : 1); O.squash += pop * 0.2; O.neck -= pop * 0.15; O.eye *= 1 - pop * 0.5;
    if (pop > 0.5 && this.hurtAt < c - 0.55 && this.near) { this.hurtAt = c; sfx.barrowHurt(); }   // (0.55 s apart: every hit at the Fire rate you start with, and never a drone at a fast one)
    this.voice += dt; if (this.voice < 1) O.jaw = max(O.jaw, smooth(0.02, 0.12, this.voice) * smooth(1, 0.5, this.voice) * 0.8);
    // its head keeps you in sight
    const want = clamp(wrap(toward - this.yaw), -1.2, 1.2) * O.look; this.gaze += (want - this.gaze) * (1 - Math.exp(-5 * dt));
    O.hyaw += this.gaze;
    O.yaw = this.yaw;
    O.x = this.x + sin(this.yaw) * O.ahead + cos(this.yaw) * O.aside; O.z = this.z + cos(this.yaw) * O.ahead - sin(this.yaw) * O.aside;
    // a shell sits on the ground: never below it, whatever its legs are doing
    O.y = max(O.y, MOUND * 0.5);
    Object.assign(M.pose, O);
    M.jelly.copy(this.P || this.home); M.sick = this.sick; M.line = this.line; M.hope = this.healed ? 1 : this.met ? 0.2 : 0.1; M.rage = this.healed ? 0 : this.rage; M.moss = this.moss; M.buried = this.move === 'stuck';
    M.uniforms.uFlash.value = pop * LOOK.num('barrowback-flash', 0.14); M.uniforms.uGround.value = this.home.y;
    if (this.owner?.unseen(e)) return; this.owed += dt; if (this.far > 2.6 && e?.state !== 'windup' && ++this.skip % 4) return;
    M.update(this.owed); this.owed = 0;
  }
}
