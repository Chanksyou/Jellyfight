// The Veilcrane's fight: the jungle's own Elite (its body: src/veilcrane-model.js; its numbers: content/elites.kdl).
//
// It used to dance to the Elderbell, and its veil fanned nectar off the high ground. The sickness stopped the bell's
// beat in its root, so it stamps on the root to bring it back, and takes your light for the beat come home.
// So it fights as one dance, always in the same order (ATTACKS in elites.js):
//   steps  a waltz, strides= bars of three beats: ONE, one foot stamps beside you and a low ring runs out of it (jump it);
//          THREE, both feet come down either side of you (stand still between them). Then the next bar, from your other side
//   reach  the neck coils and strikes down a lane; the beak sticks fast for a moment
//   turn   a waltz on one leg, the veil sweeping a wide band round it: stay in close, or well away
//   leap   up under the open veil, following you, and down hard in one big circle
//   then it bows, for bow= s: nothing comes, your moment to hit it
// Under angry= of its Health it understands you aren't the beat: it stamps on ONE and on TWO (one long jump clears both rings),
// a bar more, it reaches twice, the turn comes back round on itself, and it only stumbles where it bowed. Beaten, it heals, and lives on up there
// for the rest of the run (src/veilcrane-life.js).
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over REST, blended in from
// whatever it was doing; what trails takes care of itself in the model.
import * as THREE from 'three';
import { VeilcraneModel, REST, smooth } from './veilcrane-model.js';
import { TeleMaterial, hostile, floorShapeHits, laneHits, arcHits, blastHits, ARC_IN } from './vfx.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { BEAT } from './jungle-elder.js';
import { onBeat } from './on-beat.js';
import { SlapRipples } from './shellwarden-ripples.js';
import { DANCE, GAIT, Life } from './veilcrane-life.js';
import { IS_TOUCH } from './touch.js';
import { ground, groundMaterial } from './ground-look.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, PI, max, min } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a));
const STAND = { ...REST, ahead: 0, aside: 0, look: 1, dip: 0 }, CH = Object.keys(STAND);   // ahead, aside: the body off its feet; look: how much its head follows you; dip: its beak put down to the ground
const ROAM = 0.45, STROLL = 0.17, HIP = 0.021, QUICK = { long: 0.19, high: 0.022, lead: 0.16, hold: 0.1 };        // how far from its spot it goes (m), how fast it walks between attacks (m/s), its feet's spread, and its steps
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3(), _hot = new THREE.Color();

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
// alone: it stamps on the sick root, listens for the beat, and stamps again (7 s, over and over)
const ALONE = { secs: 7, stamps: [0.87, 1.47, 2.25], keys: {
  look: [[0, 0]], hf: [[0, 0.15], [2.6, 0.15], [3.9, 0.085], [5.4, 0.085], [7, 0.15]], hy: [[0, 0.135], [0.7, 0.15], [1.2, 0.135], [1.7, 0.15], [2.6, 0.12], [3.9, 0.455], [5.3, 0.45], [7, 0.135]],
  hp: [[0, -1.0], [2.7, -1.0], [3.9, 0.12], [5.2, 0.05], [6.6, -1.0]], arch: [[0, 1], [2.7, 1], [3.9, 0.1], [5.4, 0.1], [7, 1]], tilt: [[3.9, 0], [4.6, 0.3], [5.4, 0.05]], hyaw: [[3.6, 0], [4.2, -0.5], [4.7, -0.5], [5.0, 0.55], [5.5, 0.5], [6.3, 0]],
  crest: [[0, 0.02], [2.9, 0.02], [4, 0.55], [4.8, 0.5], [6.2, 0.02]], eye: [[0, 0.4], [2.8, 0.35], [3.8, 1.1], [5, 0.9], [6.4, 0.35]], pitch: [[0, -0.02], [2.7, -0.02], [3.9, 0.2], [5.4, 0.18], [7, -0.02]],
  y: [[0, 0.21], [0.6, 0.216], [0.87, 0.203, 'in'], [1.2, 0.216], [1.47, 0.203, 'in'], [1.95, 0.222], [2.25, 0.198, 'in'], [3.9, 0.23], [5.4, 0.228], [7, 0.21]], open: [[0, 0.05], [4, 0.12], [7, 0.05]], lift: [[0, -0.55], [4, -0.4], [7, -0.55]], ruffle: [[0, 0.02], [2.2, 0.02], [2.4, 0.3], [3.2, 0.05]] } };
// hope: it sees you, and thinks the beat has come home
const HOPE = { secs: 2.1, keys: {
  hf: [[0, 0.13], [0.3, 0.07, 'back'], [1.0, 0.12], [1.5, 0.20], [2.1, 0.14]], hy: [[0, 0.16], [0.3, 0.475, 'back'], [1.0, 0.43], [1.5, 0.20], [2.1, 0.36]], hp: [[0, -0.9], [0.3, 0.05, 'back'], [1.0, -0.3], [1.5, -0.8], [2.1, -0.3]], arch: [[0, 1], [0.3, 0], [1.0, 0.1], [1.5, 0.9], [2.1, 0.2]],
  tilt: [[0.35, 0], [0.55, 0.5, 'back'], [0.78, 0.45], [0.98, -0.5, 'back'], [1.2, -0.4], [1.4, 0]], crest: [[0.1, 0.02], [0.45, 1, 'back'], [2.1, 0.8]], eye: [[0, 0.35], [0.18, 1.35, 'out'], [1.2, 1.1], [1.5, 0.35], [1.9, 1]], hope: [[0.2, 0], [1, 0.9], [2.1, 0.7]], ruffle: [[0, 0], [0.25, 0.9, 'out'], [0.7, 0.2]],
  pitch: [[0, 0], [0.3, 0.34, 'back'], [1.0, 0.15], [1.5, -0.32], [2.1, 0.05]], y: [[0, 0.205], [0.3, 0.238, 'back'], [1.0, 0.228], [1.5, 0.178], [2.1, 0.22]], open: [[0.1, 0.05], [0.5, 0.45, 'back'], [1.1, 0.4], [1.5, 1], [2.1, 0.3]], lift: [[0.1, -0.5], [0.5, 0.2, 'back'], [1.1, 0.1], [1.5, 0.8], [2.1, -0.1]], droop: [[1, 0.5], [1.5, 0.25], [2.1, 0.5]] } };
// heartbreak: it leans in to look at you, understands, and cries out
const BREAK = { secs: 2.9, cry: 1.55, keys: {
  hf: [[0, 0.15], [0.6, 0.21], [1.0, 0.2], [1.25, 0.03, 'back'], [1.42, 0.0], [1.6, 0.13], [2.9, 0.12]], hy: [[0, 0.32], [0.6, 0.19], [1.0, 0.195], [1.25, 0.42, 'back'], [1.42, 0.41], [1.6, 0.478, 'out'], [2.5, 0.46], [2.9, 0.42]], hp: [[0, -0.5], [0.6, -0.45], [1.0, -0.4], [1.42, -0.35], [1.6, 0.42, 'back'], [2.4, 0.3], [2.9, -0.2]], arch: [[0, 0.4], [1.0, 0.6], [1.3, 0]],
  tilt: [[0.1, 0], [0.45, 0.5], [0.85, 0.45], [1.05, 0]], pitch: [[0, 0], [0.6, -0.18], [1.0, -0.16], [1.25, 0.3, 'back'], [1.42, 0.15], [1.65, 0.46, 'back'], [2.9, 0.15]], y: [[0, 0.215], [0.6, 0.195], [1.0, 0.195], [1.25, 0.212], [1.42, 0.186], [1.6, 0.243, 'out'], [2.9, 0.225]],
  crest: [[0, 0.9], [0.6, 0.8], [0.95, 0, 'out'], [1.45, 0], [1.6, 1, 'back'], [2.9, 0.75]], eye: [[0, 1.1], [0.6, 1.25], [0.95, 0.5], [1.45, 0.3], [1.6, 1.3, 'out']], hope: [[0.3, 0.8], [1.0, 0]], ruffle: [[0, 0.05], [1.0, 0], [1.42, 0.1], [1.6, 1.25, 'out'], [2.4, 0.7], [2.9, 0.35]], look: [[0, 1], [1.4, 1], [1.7, 0.2], [2.6, 0.4], [2.9, 1]],
  open: [[0, 0.25], [1.0, 0.05], [1.42, 0.1], [1.65, 1, 'back'], [2.9, 0.5]], lift: [[0, -0.1], [1.0, -0.55], [1.42, -0.5], [1.65, 0.95, 'back'], [2.4, 0.8], [2.9, 0]], droop: [[1.4, 0.6], [1.65, 0.12], [2.9, 0.4]], wheel: [[1.42, 0], [1.7, 0.6, 'back'], [2.3, 0.5], [2.9, 0]] } };
// the bow, scaled to however long it lasts (elites.kdl): for that moment it is almost well
const bowKeys = (s) => ({ look: [[0, 1], [0.2 * s, 0], [0.85 * s, 0], [s, 1]],
  pitch: [[0, 0.12], [0.22 * s, -0.42], [0.78 * s, -0.44], [s, 0.1]], y: [[0, 0.225], [0.22 * s, 0.166], [0.78 * s, 0.163], [s, 0.223]], hf: [[0, 0.11], [0.22 * s, 0.215], [0.78 * s, 0.22], [s, 0.12]], hy: [[0, 0.43], [0.22 * s, 0.12], [0.78 * s, 0.11], [s, 0.42]], hp: [[0, -0.2], [0.24 * s, -1.05], [0.78 * s, -1.05], [s, -0.25]], arch: [[0, 0], [0.18 * s, 1], [0.82 * s, 1], [s, 0.1]],
  wheel: [[0.05 * s, 0], [0.34 * s, 1, 'back'], [0.76 * s, 1], [0.95 * s, 0]], open: [[0, 0.3], [0.25 * s, 1], [0.8 * s, 1], [s, 0.2]], lift: [[0, -0.1], [0.25 * s, 0.6], [0.8 * s, 0.6], [s, -0.2]], droop: [[0, 0.5], [0.28 * s, 0.10], [0.76 * s, 0.10], [s, 0.5]], crest: [[0, 0.7], [0.3 * s, 0.95], [0.8 * s, 0.9], [s, 0.6]], eye: [[0.08 * s, 1], [0.24 * s, 0.1], [0.74 * s, 0.1], [0.86 * s, 1]], hope: [[0, 0.5], [0.35 * s, 1], [0.75 * s, 1], [s, 0.4]], ruffle: [[0.2 * s, 0], [0.4 * s, 0.35], [0.8 * s, 0.15]] });
// the stumble where the bow was: its legs give, it catches itself on the open veil
const stumbleKeys = (s) => ({ y: [[0, 0.2], [0.3 * s, 0.135, 'in'], [0.5 * s, 0.15], [s, 0.222]], pitch: [[0, 0.1], [0.3 * s, -0.3], [s, 0.12]], roll: [[0, 0], [0.22 * s, 0.38], [0.5 * s, -0.22], [0.8 * s, 0.08], [s, 0]], hf: [[0, 0.11], [0.3 * s, 0.19], [s, 0.115]], hy: [[0, 0.42], [0.32 * s, 0.24], [0.6 * s, 0.3], [s, 0.42]], hp: [[0, -0.2], [0.35 * s, -0.8], [s, -0.2]], tilt: [[0.1 * s, 0], [0.4 * s, 0.5], [0.8 * s, 0]], open: [[0, 0.4], [0.25 * s, 0.95, 'back'], [s, 0.2]], lift: [[0, 0], [0.25 * s, 0.1], [0.5 * s, -0.35], [s, -0.25]], openL: [[0, 0], [0.3 * s, -0.4], [s, 0]], crest: [[0, 0.4], [0.3 * s, 0.05], [s, 0.6]], eye: [[0, 1], [0.3 * s, 0.35], [0.8 * s, 1]], ruffle: [[0, 0.2], [0.3 * s, 0.9, 'out'], [0.7 * s, 0.2], [0.85 * s, 0.6], [s, 0.15]] });
// healed: it lies down, the light comes up it from the feet, and it stands and finds the beat (then DANCE, and its Life)
const HEAL = { secs: 6.2, rise: [1.1, 3.0], call: 3.7, keys: {
  look: [[0, 0], [3.2, 0], [4.2, 1]], y: [[0, 0.2], [0.45, 0.075, 'in'], [0.6, 0.085], [0.8, 0.05], [2.7, 0.055], [4.2, 0.235, 'back']], pitch: [[0, 0.1], [0.5, -0.12], [2.7, -0.05], [3.8, 0.24], [4.6, 0.12]], roll: [[0, 0], [0.4, 0.3], [0.8, 0.06], [2.9, 0.04], [3.6, 0]],
  hf: [[0, 0.13], [0.7, 0.255], [2.6, 0.25], [3.8, 0.10], [6.2, 0.11]], hr: [[0, 0], [0.8, -0.06], [2.6, -0.06], [3.5, 0]], hy: [[0, 0.4], [0.75, 0.205, 'in'], [2.5, 0.198], [3.8, 0.452, 'back'], [6.2, 0.43]], hp: [[0, 0.1], [0.8, -0.05], [2.6, -0.05], [3.6, 0.35], [4.4, -0.2]], arch: [[0, 0.1], [0.8, 0.85], [2.7, 0.85], [3.8, 0]], tilt: [[0, 0], [0.8, 0.35], [2.6, 0.35], [3.4, 0], [4.8, 0], [5.2, 0.4], [5.8, 0]],
  eye: [[0, 1], [0.7, 0.03], [2.5, 0.03], [2.9, 1.2]], crest: [[0, 0.4], [0.8, 0], [2.6, 0], [3.7, 1, 'back']], hope: [[1.4, 0], [3.2, 0.8]], ruffle: [[0, 0.5], [0.8, 0], [2.8, 0], [3.3, 1.2, 'out'], [4.2, 0.2]], open: [[0, 0.6], [0.8, 0.4], [2.8, 0.38], [3.8, 0.9, 'back'], [5, 0.3]], lift: [[0, 0], [0.8, -0.25], [2.8, -0.25], [3.8, 0.8, 'back'], [5, -0.1]], droop: [[0, 0.5], [0.8, 0.8], [2.8, 0.8], [3.8, 0.25], [5, 0.5]] } };
// its print, as it lies there: three long toes and the short one behind, pressed deep, with mud pushed up round them, on ground gone wet and dark. What is sour in it has run into the toes and
// glows there; its torn edge is where it stops stinging. extra: how sour it is. +y of p: the way the foot points
const print = () => groundMaterial({
  ragged: 0.12, uniforms: { uMud: { value: new THREE.Color(LOOK.color('veilcrane-print-mud', '#271c12')) }, uWet: { value: new THREE.Color(LOOK.color('veilcrane-print-wet', '#070504')) }, uSour: { value: LOOK.num('veilcrane-print-glow', 1) } },
  look: /* glsl */`
    uniform vec3 uMud, uWet; uniform float uSour;
    float toe(vec2 p, vec2 a, vec2 b, float r0, float r1) { vec2 d = b - a; float h = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0); return length(p - a - d * h) - mix(r0, r1, h) * (1.0 + 0.2 * sin(h * 15.0)); }      // (knuckled)
    float foot(vec2 p) { vec2 a = vec2(0.0, -0.2); return min(min(toe(p, a, vec2(0.0, 0.84), 0.125, 0.045), toe(p, a, vec2(0.02, -0.68), 0.09, 0.035)), min(toe(p, a, vec2(0.6, 0.5), 0.115, 0.04), toe(p, a, vec2(-0.6, 0.5), 0.115, 0.04))); }
    vec4 look(vec2 p, vec2 q, float into, float sour, float t) {
      float lump = noise(q * 7.0), fine = noise(q * 19.0); vec2 at = p + 0.05 * (vec2(lump, noise(q * 7.0 + 21.0)) - 0.5); float d = foot(at), e = 0.03;
      vec2 up = vec2(foot(at + vec2(e, 0.0)) - d, foot(at + vec2(0.0, e)) - d) / e;                       // (away from the toes)
      float in_ = smoothstep(0.02, -0.04, d), ridge = smoothstep(0.0, 0.05, d) * smoothstep(0.2, 0.07, d) * (0.55 + 0.9 * lump), side = dot(up, vec2(0.55, -0.83));
      vec3 col = mix(uWet * 1.6, uMud, 0.15 + 0.45 * lump * fine + 0.5 * ridge) * (0.8 + 1.5 * ridge * (0.45 - side) + 0.5 * (fine - 0.5)); col = mix(col, uWet, in_);
      float shine = pow(noise(q * 5.0 + vec2(t * 0.12, 0.0)), 5.0) * (1.0 - ridge);                    // (wet)
      // the sour: it lies in the toes, deepest along their middles, turns over slowly, and seeps out a little
      float swim = noise(q * 6.0 + vec2(t * 0.35, -t * 0.27)), deep = smoothstep(-0.005, -0.06, d), seep = smoothstep(0.16, 0.0, d) * (1.0 - in_);
      float rim = 1.0 - smoothstep(0.01, 0.045, into), beat = 0.82 + 0.18 * sin(t * 3.2 + q.x - p.x);
      float hot = sour * beat * (deep * (0.75 + 0.7 * swim) + 0.2 * seep + 0.9 * rim * smoothstep(0.3, 0.6, noise(q * 8.0 + t * 0.2)) + 0.22 * in_);
      col += vec3(0.10, 0.09, 0.08) * shine + vTint * hot * uSour + vec3(1.0, 0.9, 0.6) * 0.5 * smoothstep(0.8, 1.25, deep * swim * 1.6 * sour);
      return vec4(col, clamp((0.35 + 0.5 * smoothstep(0.75, 0.2, length(p) + 0.35 * (lump - 0.5))) + 0.6 * max(in_, ridge) + hot, 0.0, 1.0) * smoothstep(0.0, 0.12, into + 0.06 * rim));
    }`,
});

export class Veilcrane {
  // spec.jungle: the world it lives in (jungle.js makeStage)
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new VeilcraneModel(this.jungle, this.home);
    this.pose = { ...STAND }; this.base = { ...STAND }; this.from = { ...STAND };
    this.feet = this.model.feet.map((f, i) => Object.assign(f, { i, t: 1, long: 1, x0: 0, z0: 0, x1: 0, z1: 0, high: 0, lands: null }));
    this.rings = new SlapRipples(this.jungle.land, this.model.holder, this.color); this.rings.mesh.name = 'veilcrane rings'; this.rings.material.uniforms.uSalt.value.set(LOOK.color('veilcrane-ring', '#6b5a48'));   // the low rings its stamps send out
    this.prints = []; this.life = new Life(this);
    const ph = IS_TOUCH ? '-phone' : '';
    this.camera = { distance: LOOK.num('veilcrane-camera-distance' + ph, 1), pitch: LOOK.num('veilcrane-camera-tilt' + ph, 0.6), ahead: LOOK.num('veilcrane-camera-ahead' + ph, 0.25), wide: LOOK.num('veilcrane-camera-wide', 16), rise: LOOK.num('veilcrane-camera-rise', 0.12) };   // its fight view (elites.js `view`)
    this.reset();
  }
  reset() {
    Object.assign(this.base, STAND); this.x = this.z = 0; this.yaw = this.face; this.speed = 0;
    this.met = this.hurt = this.healed = false; this.gaze = 0; this.nod = this.nodV = 0; this.voice = 9; this.sick = 1; this.line = -1; this.clock = 0; this.beats = -1;
    this.skirt = this.lane = this.fall = this.stick = null; this.owed = this.skip = this.pace = this.pump = this.low = this.sway = 0; this.gait = QUICK;
    this.clearPrints(); this.play('alone', ALONE.secs, ALONE.keys); this.t = 1.6;
    for (const f of this.feet) { const w = this.wants(f, _a); f.x = w.x; f.z = w.z; f.t = f.long = 1; f.yaw = this.yaw; f.up = 0; f.y = this.model.ground(f.x, f.z); f.lands = null; }
    Object.assign(this.model.pose, this.base, { yaw: this.yaw }); this.model.t = 0; this.model.reset();
  }
  clearPrints() { for (const p of this.prints) this.lifts(p); this.prints.length = 0; this.rings.clear(); }
  // what fights it (elites.js) once, before it does anything
  meet(owner, e) { this.owner = owner; this.e = e; }
  get mud() { return this.mud_ ||= ground(this.owner.scene, 'veilcrane print', print); }
  lifts(p) { if (p.mud) this.mud.lift(p.mud); p.mud = null; }
  warm(at) { if (this.warmed) { this.mud.lift(this.warmed); this.warmed = null; } if (at) this.warmed = this.mud.lay(at, 0.01); }

  play(move, secs, keys) { Object.assign(this.from, this.base); this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.22; }
  // has this moment of the move come, this frame?
  now(at) { return this.t >= at && this.t - this.dt < at; }
  // a point on the ground, (x, z) from its spot, h up
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  // as near (x, z) as its ground lets it go
  keepIn(x, z) { const d = hypot(x, z), k = d > ROAM ? ROAM / d : 1; this.x = x * k; this.z = z * k; }

  // ---- its feet: each stays where it was put until it steps
  wants(f, to) { const s = f.i ? 1 : -1, a = 0.011 * s, lead = this.speed * this.gait.lead; return to.set(this.x + cos(this.yaw) * s * HIP + sin(this.yaw) * (a + lead), 0, this.z - sin(this.yaw) * s * HIP + cos(this.yaw) * (a + lead)); }
  step(i, x, z, long, high = 0.03, lands = null) { const f = this.feet[i]; Object.assign(f, { x0: f.x, z0: f.z, x1: x, z1: z, t: 0, long, high, lands, yaw0: f.yaw }); }
  walk(dt, free) {
    const G = this.gait;
    for (const f of this.feet) {
      if (f.t < 1) {
        f.t = min(1, f.t + dt / f.long); const k = smooth(0, 1, f.t);
        f.x = mix(f.x0, f.x1, k); f.z = mix(f.z0, f.z1, k); f.up = f.high * sin(PI * f.t ** 0.8); f.yaw = f.yaw0 + wrap(this.yaw - f.yaw0) * k;
        if (f.t >= 1) { f.up = 0; const done = f.lands; f.lands = null; if (done) done(); else if (this.near) this.tread(f); }
      } else if (free) {
        const w = this.wants(f, _a), off = hypot(w.x - f.x, w.z - f.z), turned = Math.abs(wrap(this.yaw - f.yaw)), other = this.feet[1 - f.i];
        if (other.t >= 1 && (off > 0.032 + this.speed * G.hold || turned > 0.45)) { this.step(f.i, w.x, w.z, G.long, G.high + min(0.03, off * 0.4)); if (!this.healed) this.nodV += 0.35; }
      }
      f.y = this.model.ground(f.x, f.z) + f.up;
    }
  }
  tread(f) { if (!this.healed || this.far < 1.5) sfx.craneStep(this.healed ? 0.2 * smooth(1.6, 0.3, this.far) : 0.25); this.jungle.weave.spot(this.jungle.weave.press, this.home.x + f.x, this.home.z + f.z, 0.05, 0.8); }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: it knows you're there
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills;
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.jelly = body; this.hit = hit; this.knock = knock; this.quiet = quiet;
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z;
    const dx = this.px - this.x, dz = this.pz - this.z, far = this.far = hypot(dx, dz), toward = atan2(dx, dz);
    this.near = far < 2;
    let free = true;                                                  // its feet follow it by themselves
    this.speed = 0;
    if (e.state === 'windup') { free = false; if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) this.alone(dt);
    else {
      if (!this.met) { this.met = true; this.play('hope', HOPE.secs, HOPE.keys); this.say('hope'); e.cool = max(e.cool, HOPE.secs); }
      else if (this.move === 'alone') { this.play('stand', 9e9, {}); e.cool = max(e.cool, 0.6); }
      if (!e.angry && e.hp < e.maxHp * e.def.angry && this.move !== 'hope') { e.angry = true; e.next = 0; e.cool = max(e.cool, BREAK.secs); this.play('break', BREAK.secs, BREAK.keys); }
      if (this.move === 'break' && this.now(1.42)) this.step(0, this.feet[0].x - sin(this.yaw) * 0.04, this.feet[0].z - cos(this.yaw) * 0.04, 0.18, 0.05);
      if (this.move === 'break' && this.now(BREAK.cry)) { this.say('heartbreak'); sfx.craneRuffle(); this.quake(this.x, this.z, 1.5); juice.feel('impact'); this.dust(this.x, this.z, 8); }
      if (this.t > this.secs) this.play('stand', 9e9, {});
      this.turnTo(toward, this.move === 'bow' ? (this.t < 0.6 ? 6 : 0.5) : 5, dt);
      // between attacks it walks up to you, never far from its spot
      if (this.move === 'stand' && far > 0.34) { this.speed = STROLL * smooth(0.34, 0.45, far); const x = this.x, z = this.z; this.keepIn(x + sin(toward) * this.speed * dt, z + cos(toward) * this.speed * dt); if (hypot(this.x - x, this.z - z) < 1e-5) this.speed = 0; }
    }
    this.sick += (((this.move === 'bow' ? 0.35 : e.angry || !this.met ? 1 : 0.82)) - this.sick) * (1 - Math.exp(-4 * dt));
    this.sour(dt, S.steps, body); this.ringing(dt, S.steps);
    this.walk(dt, free); this.draw(dt, toward);
  }
  // what e.attack says is next
  begin(name) {
    this.stage = 0; this.round = 0;
    this[name + 'Start'](this.e.def.skills[name]);
  }
  rest(S) {
    const e = this.e, last = this.move === 'leap';
    e.clearTele(); e.state = 'idle'; e.locked = false;
    if (!last) { e.cool = S[this.move].rest; this.play('stand', 9e9, {}); return; }
    e.cool = e.angry ? S.leap.stumble : S.leap.bow;
    if (e.angry) { this.play('stumble', e.cool, stumbleKeys(e.cool)); sfx.craneRuffle(); this.step(0, this.x - cos(this.yaw) * 0.05, this.z + sin(this.yaw) * 0.05, 0.2, 0.03); }
    else { this.play('bow', e.cool, bowKeys(e.cool)); sfx.craneBow(); }
  }
  cancel() { this.clearPrints(); this.skirt = this.lane = this.fall = this.stick = null; for (const f of this.feet) f.lands = null; this.play('stand', 9e9, {}); }   // you left its ground (its Warnings are gone with e.tele)
  turnTo(yaw, rate, dt) { this.yaw += wrap(yaw - this.yaw) * (1 - Math.exp(-rate * dt)); }
  say(mood) { this.voice = 0; if (this.near) sfx.craneCall(mood); }

  alone(dt) {
    if (this.move !== 'alone') this.play('alone', ALONE.secs, ALONE.keys);
    const d = hypot(this.x, this.z);
    if (d > 0.01) { this.speed = STROLL; const k = max(0, d - STROLL * dt) / d; this.turnTo(atan2(-this.x, -this.z), 4, dt); this.x *= k; this.z *= k; this.t = min(this.t, 0.3); }
    else { this.x = this.z = 0; this.turnTo(this.face, 2, dt); }
    for (const s of ALONE.stamps) {
      if (this.now(s - 0.32)) { const f = this.wants(this.feet[1], _a); this.step(1, f.x, f.z, 0.32, s > 2 ? 0.075 : 0.05, () => { if (this.near) sfx.craneStep(s > 2 ? 0.9 : 0.6); this.quake(this.feet[1].x, this.feet[1].z, s > 2 ? 0.9 : 0.5); this.foul(this.feet[1].x, this.feet[1].z, 0.12); }); }
    }
    if (this.t >= this.secs) { this.t -= this.secs; }
  }

  // ---- the attacks. Each has a Start, and a tick that says when it's over
  warn(kind, x, z, floor, volume, yaw = 0) {
    const O = this.owner, at = this.spot(x, z, _a, 0.003), c = this.color;
    const f = O.mark(this.e, floor.geo, this.tele(floor.shape), at, floor.size, yaw), v = O.volume(c, kind, at, volume);
    v.rotation.y = yaw; this.e.tele.push(v);
    if (floor.wash) { f.material.uniforms.uWash.value = LOOK.num('veilcrane-turn-wash', 0.05); f.material.uniforms.uRing.value = 0.015; }   // a big one: mostly outline
    return [f, v];
  }
  get color() { return this.hue ||= hostile('veilcrane'); }
  tele(shape) { return (this.teles ||= {})[shape] ||= new TeleMaterial(this.color, shape); }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { this.owner.dropTele(this.e, w); }
  quake(x, z, k) { const W = this.jungle.weave; W.pulse(this.home.x + x, this.home.z + z, k); W.spot(W.press, this.home.x + x, this.home.z + z, 0.12 + 0.06 * k, 1); }
  foul(x, z, r) { const W = this.jungle.weave; W.spot(W.fear, this.home.x + x, this.home.z + z, r, 0.8); }
  dust(x, z, n, size = 0.004, speed = 0.4) { const p = this.spot(x, z, _b, 0.012); this.owner.fx.burst(p, LOOK.list('veilcrane-moss', ['#2c4a3a', '#4a3a2c', '#6d5a86']), n, size, speed, p.y - 0.01); this.owner.fx.puff(p, LOOK.color('veilcrane-dust', '#54625c'), 0.02 + n * 0.0015, 0.4, 0.16); }
  struck(dmg, from, push) {                                            // it caught the jelly
    const O = this.owner, P = this.P, c = _b.copy(P).setY(P.y + this.jelly.height * 0.5);
    this.hit(dmg, 'veilcrane', from); this.knock(from, push);
    O.fx.impact(c, this.color, 0.03, 12); O.fx.burst(c, LOOK.list('veilcrane-down-bits', ['#cfd8d0', '#ff7a4a']), 5, 0.003, 0.25, P.y);
    sfx.craneHurt();
  }

  // Waltz steps: on ONE a foot stamps beside you and a low ring runs out of it, reaching you on TWO; on THREE it hops, and both
  // feet land either side of where you were on ONE. Angry, the foot stamps again on TWO. All of it on the song's beat
  stepsStart(S) {
    const n = this.e.angry ? S.angryStrides : S.strides, B = onBeat(this.owner), Q = B.Q, one = B.first(S.warn * Q); this.twice = null;
    const K = { ruffle: [[0, 0.15]], crest: [[0, 0.75]], hp: [[0, -0.35]], look: [[0, 0.8]], droop: [[0, 0.42]], y: [[0, 0.225]], hy: [[0, 0.43]], hf: [[0, 0.11]], roll: [[0, 0]], aside: [[0, 0]], pitch: [[0, 0.12]], open: [[0, 0.15], [0.4, 0.45]], lift: [[0, -0.2]] };
    const stamp = (h, s, k) => {                                       // (k: how high it goes for it; s: the foot's side, which the body leans off)
      K.y.push([h - 0.2, 0.225 + 0.025 * k], [h, 0.198, 'in']); K.hy.push([h - 0.2, 0.43 + 0.04 * k], [h + 0.03, 0.385]); K.hf.push([h - 0.2, 0.11 - 0.045 * k], [h + 0.02, 0.145]); K.roll.push([h - 0.2, -0.17 * s], [h, -0.03 * s]); K.aside.push([h - 0.2, -0.014 * s], [h, 0]); K.pitch.push([h - 0.2, 0.12 + 0.14 * k], [h, 0.02, 'in']);
      K.lift.push([h - 0.12, 0.75 * k], [h + 0.05, 0.1, 'in']); K.open.push([h - 0.12, 0.3 + 0.7 * k], [h + 0.05, 0.4]); K.ruffle.push([h - 0.02, 0.1], [h + 0.05, 0.5, 'out'], [h + 0.16, 0.1]);
    };
    this.marks = [];
    for (let i = 0; i < n; i++) {
      const at = one + i * 3 * Q, foot = i % 2, s = foot ? 1 : -1; stamp(at, s, 1); if (this.e.angry) stamp(at + Q, s, 0.4); stamp(at + 2 * Q, 0, 1.4);
      this.marks.push({ at, foot, side: s, show: at - S.warn * Q, again: this.e.angry ? at + Q : 0 }, { at: at + 2 * Q, pair: true, side: s, show: at });
    }
    const end = one + (n * 3 - 1) * Q;
    for (const [k, v] of Object.entries({ y: 0.226, hy: 0.45, hf: 0.09, roll: 0, pitch: 0.12, lift: -0.2, open: 0.2 })) K[k].push([end + 0.4, v]);
    this.play('steps', end + 0.4, K); this.Q = Q; this.to = null;
  }
  // as near (x, z) as it can put a foot: on its own level ground
  footing(x, z) { for (let i = 0; i < 12 && (hypot(x, z) > ROAM + 0.28 || Math.abs(this.jungle.land.at(this.home.x + x, this.home.z + z) - this.home.y) > 0.05); i++) { x *= 0.9; z *= 0.9; } return [x, z]; }
  steps(S) {
    const t = this.t, disc = (x, z) => this.warn('disc', x, z, { geo: this.owner.flat, shape: 'circle', size: _s.set(S.radius, S.radius, S.radius) }, new THREE.Vector3(S.radius, S.height, S.radius));
    for (const m of this.marks) {
      if (m.done || t < m.show) continue;
      if (!m.w) {                                                      // where it will come down, from where you are now
        const you = atan2(this.px - this.x, this.pz - this.z), at = this.far > S.reach ? [this.x + sin(you) * S.reach, this.z + cos(you) * S.reach] : [this.px, this.pz]; m.from = t;
        if (m.pair) { const c = cos(you) * S.apart, k = -sin(you) * S.apart; m.feet = [[at[0] - c, at[1] - k], [at[0] + c, at[1] + k]]; m.body = [at[0] - sin(you) * S.stand, at[1] - cos(you) * S.stand]; }
        else { const a = you + Math.PI + m.side * S.round; m.feet = [this.footing(at[0] + sin(a) * S.beside, at[1] + cos(a) * S.beside)]; m.body = m.feet[0]; m.run = max(0.12, hypot(m.feet[0][0] - at[0], m.feet[0][1] - at[1]) - 0.09) / this.Q;   // (its front is at the jelly's edge on the beat)
        }
        m.w = m.feet.flatMap(([x, z]) => disc(x, z));
      }
      this.fill(m.w, (t - m.from) / (m.at - m.from));
      const swing = m.pair ? S.hop : S.swing;
      if (!m.up && t >= m.at - swing - 1e-7) { m.up = true; m.x0 = this.x; m.z0 = this.z; m.feet.forEach(([x, z], i) => this.step(m.pair ? i : m.foot, x, z, m.at - t, m.pair ? 0.1 : 0.13)); if (m.pair) sfx.craneRuffle(); }
      if (m.up) { const u = smooth(m.at - swing, m.at, t); this.keepIn(mix(m.x0, m.body[0], u), mix(m.z0, m.body[1], u)); }
      if (t < m.at - 1e-7) continue;
      m.done = true; this.drop(m.w); let caught = false; if (m.again) this.twice = m;
      m.feet.forEach(([x, z], i) => { caught = this.stamp(x, z, m.pair ? i : m.foot, S, caught); }); if (!m.pair) this.ring(m, S);
    }
    // its other foot comes along under it after the stamp; angry, the same one goes up and down again on TWO, and rings again
    const m = this.marks.find((q) => q.done && !q.pair && !q.along); if (m) { m.along = true; const y = this.yaw, s = m.foot ? -1 : 1; this.step(1 - m.foot, this.x + cos(y) * s * HIP * 2, this.z - sin(y) * s * HIP * 2, 0.24, 0.03); }
    const w = this.twice; if (w && t >= w.again - 0.26 && !w.lifted) { w.lifted = true; this.step(w.foot, ...w.feet[0], w.again - t, 0.05); }
    if (w && t >= w.again - 1e-7) { this.twice = null; this.stamp(...w.feet[0], w.foot, S, false); this.ring(w, S); }
    this.turnTo(atan2(this.px - this.x, this.pz - this.z), 6, this.dt);
    return t >= this.secs;
  }
  stamp(x, z, foot, S, caught) {
    const at = this.spot(x, z), O = this.owner;
    sfx.craneStep(1, true); juice.feel('impact'); this.quake(x, z, 1); this.foul(x, z, S.radius * 1.3); this.dust(x, z, 3);   // (each crumb is a draw, and these come every beat)
    O.fx.impact(at.clone().setY(at.y + 0.01), this.color, 0.018, 5);
    if (!caught && floorShapeHits('circle', at, S.radius, S.height, this.P, this.jelly)) { caught = true; this.struck(S.dmg, at, S.knock); }
    // its print stays, sour, and dries out as it dies
    const p = { x, z, t: 0, bite: 0.35, mud: this.mud.lay(at, S.radius * 0.8, this.feet[foot].yaw) }; p.mud.userData.color.copy(this.color); this.prints.push(p);
    return caught;
  }
  // a low ring out of a stamp, all the way round, as fast as brings it to you a beat later
  ring(m, S) { const [x, z] = m.feet[0]; for (let i = 0; i < 4; i++) this.rings.send(this.home.x + x, this.home.z + z, i * PI / 2, PI / 4, 0.03, S.ring, m.run, S.ringHeight); }
  ringing(dt, S) {
    this.rung = max(0, (this.rung || 0) - dt);
    this.rings.update(dt, this.P, this.jelly, (w) => { if (this.rung > 0) return; this.rung = 0.3; this.struck(S.ringDmg, _s.set(w.x, this.P.y, w.z), S.knock); }, (w, x, z) => { if (Math.random() < 0.15) this.dust(x - this.home.x, z - this.home.z, 1, 0.003, 0.25); });
  }
  // the footprints: stand in one and it stings
  sour(dt, S, body) {
    this.mud.tick(dt);
    for (let i = this.prints.length - 1; i >= 0; i--) {
      const p = this.prints[i], at = this.spot(p.x, p.z, _a), u = p.mud.userData; p.t += dt; const k = p.t / S.stay;
      u.opacity = smooth(0, 0.06, p.t) * smooth(1, 0.85, k); u.extra = 0.8 * smooth(1, 0.8, k);
      if ((p.bite -= dt) <= 0) {
        p.bite = 0.12; this.foul(p.x, p.z, S.radius * 0.9);
        if (k < 0.85 && floorShapeHits('circle', at, S.radius * 0.8, 0.02, this.P, body)) { p.bite = S.sting; this.hit(S.sour, 'veilcrane', at); sfx.craneHurt(); }
      }
      if (k >= 1) { this.lifts(p); this.prints.splice(i, 1); }
    }
  }

  // Reach: rocks back, coils, and the whole neck goes down the lane; twice once it's heartbroken
  reachStart(S) {
    const w = this.e.angry ? S.angryWindup : S.windup, h = w + S.strike, out = h + S.stuck;
    this.aim = this.stick = null; this.when = { w, h, out };
    this.play('reach', out + S.settle, { look: [[0, 1], [w * 0.7, 0.6], [w, 0], [out, 0], [out + 0.3, 1]],
      ahead: [[0, 0], [w * 0.75, -0.055], [w - 0.03, -0.065], [h, 1, 'in'], [out, 1], [out + 0.22, 0]],   // (1: as far as the strike needs, set as it locks)
      y: [[0, 0.225], [w * 0.8, 0.188], [w - 0.03, 0.182], [h, 0.176, 'in'], [h + 0.08, 0.168], [out, 0.18], [out + 0.12, 0.238, 'out'], [out + 0.35, 0.225]], pitch: [[0, 0.12], [w * 0.85, 0.52], [w - 0.03, 0.56], [h, -0.44, 'in'], [out - 0.05, -0.36], [out + 0.12, 0.36, 'back'], [out + 0.4, 0.12]],
      hf: [[0, 0.11], [w * 0.7, -0.01], [w - 0.03, -0.035], [h, 0.272, 'in'], [out, 0.262], [out + 0.14, 0.05, 'out'], [out + 0.35, 0.11]], hy: [[0, 0.43], [w * 0.7, 0.385], [w - 0.03, 0.375], [h, 0.128, 'in'], [out, 0.13], [out + 0.14, 0.475, 'out'], [out + 0.4, 0.43]], hp: [[0, -0.15], [w * 0.9, -0.5], [h, -0.74, 'in'], [out, -0.76], [out + 0.14, 0.45, 'out'], [out + 0.4, -0.12]], arch: [[0, 0], [w * 0.8, 0.25], [w - 0.03, 0.3], [h, 0.12, 'in'], [h + 0.1, 0.3], [out, 0.25], [out + 0.12, 0]],
      crest: [[0, 0.6], [w * 0.8, 0.02], [h, 0, 'in'], [h + 0.12, 1, 'back'], [out, 0.7], [out + 0.3, 0.6]], eye: [[0, 1], [w * 0.8, 0.4], [h, 1.3], [h + 0.15, 0.25], [out, 0.25], [out + 0.12, 1.3], [out + 0.5, 1]], ruffle: [[0, 0.1], [w * 0.9, 0.75], [h, 0, 'in'], [h + 0.07, 1.1, 'out'], [h + 0.3, 0.2], [out, 0.3], [out + 0.1, 1, 'out'], [out + 0.45, 0.1]], jaw: [[w * 0.4, 0], [w * 0.9, 0.35], [h - 0.01, 0.1], [h, 0]],
      open: [[0, 0.15], [w * 0.85, 0.8], [h, 0.02, 'in'], [h + 0.14, 0.75, 'back'], [out, 0.5], [out + 0.14, 0.9, 'out'], [out + 0.45, 0.15]], lift: [[0, -0.2], [w * 0.85, 0.5], [h, -0.1, 'in'], [h + 0.14, 0.95, 'back'], [out, 0.6], [out + 0.12, -0.3], [out + 0.4, -0.2]], sweep: [[0, 0], [w, 0], [h, 0.25, 'in'], [h + 0.2, 0]] });
    sfx.craneCoil(w);
  }
  reach(S) {
    const { w, h, out } = this.when, t = this.t, len = S.reach;
    if (t < w * S.lock) this.turnTo(atan2(this.px - this.x, this.pz - this.z), 16, this.dt);
    else if (!this.aim) this.aim = { yaw: this.yaw, ahead: clamp(this.far - 0.335, -0.02, 0.12) };
    if (t < h) {
      if (!this.lane) this.lane = this.warn('lane', 0, 0, { geo: this.owner.stripGeo, shape: 'strip', size: _s.set(S.width, 1, len) }, new THREE.Vector3(S.width, S.height, len));
      const at = this.spot(this.x, this.z, _a, 0.003).addScaledVector(_b.set(sin(this.yaw), 0, cos(this.yaw)), S.from);
      for (const m of this.lane) { m.position.copy(at); m.rotation.y = this.yaw; }
      this.fill(this.lane, t / h);
    }
    if (this.now(w - 0.02)) { this.step(0, this.x + sin(this.yaw) * 0.10 - cos(this.yaw) * 0.026, this.z + cos(this.yaw) * 0.10 + sin(this.yaw) * 0.026, S.strike + 0.03, 0.02); sfx.craneStrike(h - t); }
    if (this.now(h)) {
      this.drop(this.lane); this.lane = null;
      const dir = new THREE.Vector3(sin(this.yaw), 0, cos(this.yaw)), from = this.spot(this.x, this.z).addScaledVector(dir, S.from), tip = this.spot(this.x + dir.x * (this.aim.ahead + 0.335), this.z + dir.z * (this.aim.ahead + 0.335));
      if (laneHits(from, dir, len, S.width, S.height, this.P, this.jelly)) this.struck(S.dmg, from, S.knock);
      const x = tip.x - this.home.x, z = tip.z - this.home.z;
      this.dust(x, z, 12, 0.005, 0.55); this.owner.fx.impact(tip.setY(tip.y + 0.012), this.color, 0.032, 12); this.owner.fx.splat(tip, LOOK.color('veilcrane-scar', '#231a16'), 0.02, 'dust');
      this.quake(x, z, 1.2); this.foul(x, z, 0.07); juice.feel('impact-big'); this.nodV += 1;
    }
    // stuck: it braces, tugs twice, and comes free with a shake of its head
    for (const k of [0.4, 0.74]) if (this.now(h + S.stuck * k)) { sfx.craneTug(); this.tug = 1; this.nodV -= 1.2; const m = this.beak(); this.dust(m.x, m.z, 3, 0.003, 0.25); }
    // (its tip stays where it went in, however the body heaves: the head is eased back onto that spot)
    const b = this.model.beak, k = this.stick;
    if (this.now(h + 0.03)) this.stick = { x: b.x, z: b.z, f: 0, y: 0 };
    else if (k && t < out) { k.f += ((k.x - b.x) * sin(this.yaw) + (k.z - b.z) * cos(this.yaw)) * 0.5; k.y += (this.jungle.land.at(b.x, b.z) - 0.003 - b.y) * 0.5; }
    if (this.now(out)) { this.stick = null; sfx.craneFree(); this.shake = 1; const m = this.beak(); this.dust(m.x, m.z, 8, 0.004, 0.5); this.step(0, this.x - cos(this.yaw) * HIP, this.z + sin(this.yaw) * HIP, 0.2, 0.03); }
    if (t < this.secs) return false;
    if (this.e.angry && !this.round) { this.round = 1; this.reachStart(S); return false; }
    return true;
  }
  beak() { const b = this.model.beak; return { x: b.x - this.home.x, z: b.z - this.home.z }; }

  // Turn: a waltz on one leg. It winds up the other way, rises, and goes round, leaning into it, its veil a wide
  // skirt that dips and lifts; the middle of it drifts after you. Heartbroken, it stops, and comes back round
  turnStart(S) {
    const w = S.windup, T = S.time, end = w + T;
    this.dir = wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw) < 0 ? -1 : 1; this.yaw0 = this.yaw; this.last = this.yaw; this.free = 0; this.skirt = null;
    const wave = (lo, hi, n) => { const k = []; for (let i = 0; i <= n * 2; i++) k.push([w + 0.1 + (T - 0.2) * i / (n * 2), i % 2 ? hi : lo]); return k; };
    this.play('turn', end + S.settle, { look: [[0, 1], [end + 0.2, 1]],
      y: [[0, 0.225], [w * 0.55, 0.182], [w * 0.8, 0.178], [w + 0.18, 0.25, 'back'], ...wave(0.246, 0.256, 4).slice(1), [end + 0.16, 0.19], [end + S.settle, 0.226]], pitch: [[0, 0.12], [w * 0.7, -0.05], [w + 0.2, 0.42, 'back'], [end - 0.1, 0.40], [end + 0.2, -0.08], [end + S.settle, 0.12]],
      hf: [[0, 0.11], [w * 0.7, 0.13], [w + 0.2, 0.06], [end, 0.065], [end + 0.2, 0.14], [end + S.settle, 0.11]], hy: [[0, 0.43], [w * 0.7, 0.355], [w + 0.2, 0.478, 'back'], [end, 0.47], [end + 0.2, 0.36], [end + S.settle, 0.43]], hp: [[0, -0.2], [w, -0.35], [end, -0.38], [end + S.settle, -0.15]], hr: [[0, 0], [w + 0.2, -0.03 * this.dir], [end, -0.03 * this.dir], [end + 0.3, 0]],
      crest: [[0, 0.6], [w * 0.7, 0.25], [w + 0.2, 1, 'back'], [end + 0.3, 0.8]], ruffle: [[0, 0.1], [w * 0.6, 0.5], [w + 0.2, 0.2], [end, 0.35], [end + 0.2, 0.9, 'out'], [end + S.settle, 0.1]], hope: [[0, 0.4], [w + 0.4, this.e.angry ? 0 : 0.8], [end + S.settle, 0.4]],
      open: [[0, 0.2], [w * 0.7, 0.3], [w + 0.12, 1, 'out'], [end, 1], [end + 0.35, 0.5], [end + S.settle, 0.2]], lift: [[0, -0.2], [w * 0.7, -0.45], ...wave(-0.34, 0.08, 4), [end + 0.3, -0.35], [end + S.settle, -0.2]], openL: [[w * 0.7, 0], [w + 0.2, -0.12], [end, -0.12], [end + 0.3, 0]], liftL: [[w * 0.7, 0], [w + 0.15, 0.55, 'out'], ...wave(0.55, 0.95, 3).slice(1), [end + 0.35, 0]], droop: [[0, 0.55], [w + 0.1, 0.22], [end, 0.22], [end + S.settle, 0.55]], sweep: [[0, 0], [w * 0.7, 0.3], [w + 0.2, 0]],
      airL: [[w * 0.6, 0], [w + 0.05, 1], [end - 0.1, 1], [end + 0.12, 0, 'in']], tuck: [[w * 0.6, 0.2], [w + 0.2, 1], [end - 0.15, 1], [end + 0.05, 0]] });
    sfx.craneRuffle();
  }
  turn(S) {
    const w = S.windup, T = S.time, t = this.t, r = S.reach, turns = this.e.angry ? S.angryTurns : S.turns;
    if (!this.skirt && t < w + T) this.skirt = this.warn('annulus', this.x, this.z, { geo: this.skirtGeo ||= new THREE.RingGeometry(ARC_IN, 1, 64, 6).rotateX(-PI / 2), shape: 'annulus', wash: true, size: _s.set(r, r, r) }, new THREE.Vector3(r, S.height, r));
    if (this.now(w)) sfx.craneSpin(T);
    // how far round: a wind-up the other way, then quick, eased at both ends (and turned back halfway, once heartbroken)
    const u = clamp((t - w) / T, 0, 1), whirl = (q) => { const a = 0.16; return q < a ? q * q / (2 * a) / (1 - a) : q > 1 - a ? 1 - (1 - q) ** 2 / (2 * a) / (1 - a) : (q - a / 2) / (1 - a); };
    const back = this.e.angry ? (u < 0.48 ? whirl(u / 0.48) : u < 0.55 ? 1 : 1 - whirl((u - 0.55) / 0.45)) : whirl(u);
    const wound = -0.75 * smooth(0, w * 0.8, t) * smooth(w + 0.3, w, t);
    this.yaw = this.yaw0 + this.dir * (wound + back * TAU * turns);
    if (this.e.angry && u >= 0.48 && this.stage === 0) { this.stage = 1; this.say('hope'); this.free = 0.25; }
    if (t > w * 0.5 && t < w + T) {                                    // the middle of the dance goes after you, in little loops
      const d = max(0.001, this.far), k = min(S.drift, d * 2) * smooth(w * 0.5, w + 0.3, t) * smooth(w + T, w + T - 0.4, t) * this.dt;
      this.keepIn(this.x + (this.px - this.x) / d * k + cos(t * 4.2) * 0.05 * this.dt * this.dir, this.z + (this.pz - this.z) / d * k + sin(t * 4.2) * 0.05 * this.dt);
    }
    // it turns on the ball of one foot, right under it
    const f = this.feet[1]; if (t > w * 0.6 && t < w + T) { const k = 1 - Math.exp(-18 * this.dt); f.t = 1; f.up = 0; f.x += (this.x - f.x) * k; f.z += (this.z - f.z) * k; f.yaw = this.yaw; }
    if (this.now(w + T - 0.06)) { this.feet[0].x = this.x - cos(this.yaw) * HIP; this.feet[0].z = this.z + sin(this.yaw) * HIP; this.feet[0].yaw = this.yaw; }
    if (this.now(w + T + 0.12)) { sfx.craneStep(0.7); this.quake(this.x, this.z, 0.7); this.dust(this.x, this.z, 5); }
    if (this.skirt) {
      const at = this.spot(this.x, this.z, _a, 0.003);
      for (const m of this.skirt) { m.position.copy(at); m.material.opacity = (t < w ? 1 : LOOK.num('veilcrane-turn-warning', 0.7)) * (m === this.skirt[1] ? LOOK.num('veilcrane-turn-wall', 0.45) : 1); }
      this.fill(this.skirt, t / w);
      if (t >= w) {
        // the veil's edge goes by twice a turn: a wall too tall to jump, with nothing under its middle
        this.free -= this.dt;
        const go = this.yaw - this.last;
        if (this.free <= 0 && Math.abs(go) > 1e-4) for (const side of [1.9, -1.9]) {
          if (!arcHits(at, r * ARC_IN, r, this.last + side, this.yaw + side, S.height, this.P, this.jelly)) continue;
          this.struck(S.dmg, at, S.knock); juice.feel('impact'); this.free = S.gap; break;
        }
        if (this.near) for (const q of [0.5, 0.85]) { const a = this.yaw + 1.9, W = this.jungle.weave; W.spot(W.press, this.home.x + this.x + sin(a) * r * q, this.home.z + this.z + cos(a) * r * q, 0.09, 6 * this.dt); }
        if (Math.random() < 14 * this.dt) { const a = this.yaw + (Math.random() < 0.5 ? 1.9 : -1.9), p = this.spot(this.x + sin(a) * r * 0.9, this.z + cos(a) * r * 0.9, _b, 0.02); this.owner.fx.glow.emit(p, _hot.copy(this.color), 0.02, 0.004, 0.4, 0.7, _s.set(cos(a) * 0.3 * this.dir, 0.25, -sin(a) * 0.3 * this.dir), 0.6); }
      }
      if (t >= w + T) { this.drop(this.skirt); this.skirt = null; }
    }
    this.last = this.yaw;
    return t >= this.secs;
  }

  // Leap: one circle. It goes up on two beats of the veil, hangs under it, follows you, and drops
  leapStart(S) {
    const w = S.windup, a = S.air, h = w + a, d = h - S.drop;
    this.sink = null; this.up = { x: this.x, z: this.z };
    const drift = S.settle;
    this.play('leap', h + drift, { look: [[0, 1], [h, 0.7], [h + 0.3, 1]],
      y: [[0, 0.225], [w * 0.8, 0.118], [w - 0.04, 0.112], [w + 0.08, 0.22, 'in'], [w + 0.34, 0.60, 'out'], [mix(w, h, 0.45), 0.585], [d, 0.50], [h, 0.125, 'in'], [h + 0.08, 0.118], [h + drift, 0.225]], pitch: [[0, 0.12], [w * 0.8, -0.16], [w + 0.12, 0.85, 'out'], [w + 0.4, 0.30], [d - 0.08, 0.22], [d + 0.08, 0.5], [h, -0.18, 'in'], [h + drift, 0.12]],
      hf: [[0, 0.11], [w * 0.8, 0.12], [w + 0.12, 0.08], [w + 0.45, 0.10], [d, 0.09], [h, 0.17, 'in'], [h + drift, 0.11]], hy: [[0, 0.43], [w * 0.8, 0.30], [w + 0.1, 0.50, 'out'], [w + 0.45, 0.42], [d, 0.40], [d + 0.08, 0.46], [h, 0.37, 'in'], [h + 0.1, 0.33], [h + drift, 0.44]], hp: [[0, -0.2], [w * 0.8, 0.1], [w + 0.12, 0.75, 'out'], [w + 0.45, -0.5], [d, -0.75], [h + 0.1, -0.7], [h + drift, -0.15]], arch: [[0, 0], [w * 0.8, 0.4], [w + 0.1, 0]],
      crest: [[0, 0.6], [w * 0.8, 0.1], [w + 0.5, 1], [d, 1], [h, 0.9], [h + 0.12, 0.2, 'out'], [h + drift, 0.7]], eye: [[0, 1], [w * 0.8, 0.5], [w + 0.1, 1.2]], ruffle: [[0, 0.1], [w * 0.8, 0.6], [w + 0.1, 0, 'in'], [d, 0.2], [h, 0.1], [h + 0.07, 1.3, 'out'], [h + drift, 0.1]], hope: [[0, 0.4], [w + 0.4, this.e.angry ? 0.1 : 0.8], [h, 0.3]],
      open: [[0, 0.2], [w * 0.8, 0.9], [w + 0.06, 0.75, 'in'], [w + 0.4, 1], [d, 1], [h, 0.55, 'in'], [h + 0.09, 1, 'out'], [h + drift, 0.2]], lift: [[0, -0.2], [w * 0.78, 1.0], [w + 0.10, -0.7, 'in'], [w + 0.24, 0.7], [w + 0.36, -0.35, 'in'], [w + 0.6, 0.40, 'out'], [mix(w, h, 0.7), 0.56], [d, 0.5], [h, 1.25, 'in'], [h + 0.10, -0.1, 'out'], [h + drift, -0.25]], droop: [[0, 0.5], [w * 0.9, 0.2], [w + 0.5, 0.5], [d, 0.45], [h, 0.1], [h + drift, 0.55]],
      airL: [[w + 0.03, 0], [w + 0.12, 1], [h - 0.12, 1], [h - 0.02, 0]], airR: [[w + 0.05, 0], [w + 0.14, 1], [h - 0.12, 1], [h - 0.02, 0]], tuck: [[w, 0], [w + 0.45, 0.35], [d - 0.05, 0.4], [d + 0.06, 0]] });
    sfx.craneCoil(w * 0.9);
  }
  leap(S) {
    const w = S.windup, h = w + S.air, t = this.t, r = S.radius, lock = w + S.air * S.lock;
    if (t < w) this.turnTo(atan2(this.px - this.x, this.pz - this.z), 7, this.dt);
    if (this.now(w)) { sfx.craneLeap(); juice.feel('impact'); this.quake(this.x, this.z, 1); this.dust(this.x, this.z, 9); }
    if (this.now(w + 0.42)) sfx.craneFloat(S.air - S.drop - 0.42);
    if (t >= w && t < h) {
      const goal = this.goal ||= { x: 0, z: 0 };
      if (t < lock) { const x = this.x, z = this.z; this.keepIn(this.px, this.pz); goal.x = this.x; goal.z = this.z; this.x = x; this.z = z; }
      else if (!this.sink) this.sink = { ...goal };
      const k = smooth(w, h - S.drop * 0.6, t); this.x = mix(this.up.x, goal.x, k); this.z = mix(this.up.z, goal.z, k);
      if (!this.fall) this.fall = this.warn('dome', goal.x, goal.z, { geo: this.owner.flat, shape: 'circle', size: _s.set(r, r, r) }, new THREE.Vector3(r, r, r));
      this.spot(goal.x, goal.z, _a, 0.003); for (const m of this.fall) m.position.copy(_a);
      this.fill(this.fall, (t - w) / S.air);
      this.turnTo(atan2(this.px - this.x, this.pz - this.z), 3, this.dt);
      for (const f of this.feet) { this.wants(f, _b); f.x = _b.x; f.z = _b.z; f.yaw = this.yaw; f.t = 1; f.up = 0; }
    }
    if (this.now(h)) {
      this.drop(this.fall); this.fall = null; const at = this.spot(this.x, this.z), O = this.owner;
      sfx.craneLand(); juice.feel('impact-big'); this.quake(this.x, this.z, 1.8); this.foul(this.x, this.z, r);
      if (blastHits(at, r, this.P, this.jelly)) this.struck(S.dmg, at, S.knock);
      O.fx.impact(_b.copy(at).setY(at.y + 0.015), this.color, 0.05, 16); O.fx.splat(at, LOOK.color('veilcrane-scar', '#231a16'), r * 0.3, 'dust');
      for (let i = 0; i < 7; i++) this.dust(this.x + cos(i * 0.9) * r * 0.75, this.z + sin(i * 0.9) * r * 0.75, 3, 0.004, 0.5);
    }
    return t >= this.secs;
  }

  // ---- beaten: it isn't broken, it's well
  beaten() {
    this.clearPrints(); this.healed = true; this.gait = GAIT; this.skirt = this.lane = this.fall = null;
    this.play('heal', HEAL.secs, HEAL.keys); this.show = HEAL.secs;   // (s its fight view stays, to see it get well)
  }
  // for the rest of the run (elites.js decor)
  after(dt, P, quiet) {
    const W = this.e.spec.wake; this.show = max(this.show - dt, P.y > W.min[1] && P.x > W.min[0] && P.x < W.max[0] && P.z > W.min[2] && P.z < W.max[2] ? 1 : 0);   // on its ground with it, you still see it head to feet; off it, a second later, the view is your own
    const el = this.jungle.elder; this.dt = dt; this.t += dt; this.clock += dt; this.speed = 0; this.quiet = quiet;
    this.px = P.x - this.home.x; this.pz = P.z - this.home.z; this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2;
    const you = atan2(this.px - this.x, this.pz - this.z);
    if (this.move === 'heal') {
      this.line = this.t < HEAL.rise[0] ? -1 : mix(-0.02, 1.2, clamp((this.t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]), 0, 1));
      if (this.now(0.45)) { this.dust(this.x, this.z, 6); this.quake(this.x, this.z, 0.7); }
      if (this.now(HEAL.rise[1])) { this.sick = 0; this.line = -1; this.quake(this.x, this.z, 1.9); sfx.craneRuffle(); }
      if (this.now(HEAL.call)) this.say('well');
      if (this.t > 3) this.turnTo(you, 3, dt);
      for (const f of this.feet) if (this.t < 3) { f.t = 1; f.up = 0; }
      if (this.t >= HEAL.secs && el.beats !== this.beats && this.beats >= 0) { this.life = new Life(this); this.life.dance('dance'); }
    } else this.life.tick(dt, you, el.beats !== this.beats);
    const L = this.life, held = this.move === 'heal' ? this.t < 3 : L.spins;
    if (L.carries) for (const f of this.feet) { this.wants(f, _b); f.x = _b.x; f.z = _b.z; f.yaw = this.yaw; f.t = 1; f.up = 0; }
    else if (L.spins) { const f = this.feet[1]; f.t = 1; f.up = 0; f.yaw = this.yaw; }
    this.beats = el.beats;
    this.walk(dt, !held && !L.carries); this.draw(dt, you);
  }
  // its beak in the moss, for a sip
  pecks() { const b = this.beak(); this.jungle.weave.spot(this.jungle.weave.press, this.home.x + b.x, this.home.z + b.z, 0.04, 0.7); if (!this.near) return; sfx.cranePeck(); this.dust(b.x, b.z, 2, 0.0025, 0.18); }
  // it shakes itself out
  shakes() { this.shake = 0.7; if (this.near) sfx.craneRuffle(); }
  lands() { this.quake(this.x, this.z, 0.8); if (this.near) { sfx.craneStep(0.5); this.dust(this.x, this.z, 3, 0.003, 0.25); } }

  // walking as a crane does: its weight goes over the foot that stays, and its head waits in the air for the body to
  // catch up, then goes on ahead with the next step
  sways(dt, O) {
    const f = this.feet[0].t < 1 ? this.feet[0] : this.feet[1].t < 1 ? this.feet[1] : null, go = f && this.speed > 0.02 ? 1 : 0, s = f ? (f.i ? -1 : 1) * sin(PI * f.t) * this.sway : 0;
    this.sway += ((this.speed > 0.02 ? 1 : 0) - this.sway) * (1 - Math.exp(-7 * dt));
    O.y += 0.006 * Math.abs(s); O.roll += 0.055 * s; O.aside -= 0.007 * s;
    const far = this.speed * GAIT.long / 2;
    if (go && f.t < 0.4) this.pump += (far - this.pump) * (1 - Math.exp(-16 * dt)); else this.pump += go ? -this.speed * dt : -this.pump * (1 - Math.exp(-5 * dt));
    O.hf += clamp(this.pump, -0.05, 0.05);
    // its beak down to the very ground, however that lies: how far that is, is measured between pokes, with its head held still
    const b = this.model.beak; if (O.dip < 0.01) this.low = clamp(b.y - this.jungle.land.at(b.x, b.z) - 0.004, 0, 0.12); else O.hy -= this.low * O.dip;
  }

  // ---- what it's doing now, onto the model
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, k = smooth(0, this.fade, t), e = this.e, c = this.clock, U = this.model.uniforms;
    for (let i = 0; i < CH.length; i++) { const q = CH[i]; let v = K[q] ? read(K[q], t) : STAND[q]; if (q === 'ahead' && this.move === 'reach' && v > 0) v *= this.aim?.ahead ?? 0; B[q] = this.from[q] + (v - this.from[q]) * k; }
    for (let i = 0; i < CH.length; i++) O[CH[i]] = B[CH[i]];
    const calm = this.quiet ? 0 : 1, still = this.move === 'stand' || this.move === 'hope';
    // on top of it all: breath, weight going from foot to foot, small starts of the head, a flinch when hit, a tug, a shaken head
    O.y += 0.0022 * sin(c * 2.1); if (still) { O.roll += 0.035 * sin(c * 1.3); O.aside += 0.006 * sin(c * 1.3); O.hr += 0.012 * sin(c * 0.9 + 1); O.tilt += 0.16 * smooth(0.55, 0.95, sin(c * 0.77)) - 0.16 * smooth(0.6, 0.95, sin(c * 0.61 + 2)); O.crest = max(O.crest, 0.45); }
    if (this.move === 'turn') { const a = this.yaw * 0.5; O.roll += 0.13 * sin(a) * smooth(0.6, 1.1, t); O.pitch += 0.10 * cos(a) * smooth(0.6, 1.1, t); }   // (it leans like a top, the lean going round slower than it does)
    this.nodV += (-160 * this.nod - 13 * this.nodV) * min(dt, 0.04); this.nod += this.nodV * min(dt, 0.04); O.hf += clamp(this.nod, -0.03, 0.03) * calm; O.hy -= clamp(this.nod, -0.03, 0.03) * 0.5 * calm;
    this.tug = max(0, (this.tug || 0) - dt * 3.6); if (this.tug) { const k = sin(PI * this.tug) * calm; O.pitch += 0.20 * k; O.ahead -= 0.022 * k; O.lift += 0.7 * sin(TAU * this.tug) * calm; O.ruffle += 0.4 * this.tug * calm; }
    if (this.healed) this.sways(dt, O);
    this.shake = max(0, (this.shake || 0) - dt * 1.7); if (this.shake) { O.tilt += 0.55 * sin(c * 34) * this.shake * calm; O.hyaw += 0.18 * sin(c * 34 + 1) * this.shake * calm; }
    if (this.move === 'break' && t > BREAK.cry && t < 2.4) { O.hr += 0.005 * sin(c * 40) * calm; O.aside += 0.0025 * sin(c * 44) * calm; }
    const pop = e?.dead ? 0 : e?.hitPop || 0; O.roll += (e?.flinch || 0) * 0.7 * (e?.dead ? 0 : 1); O.pitch += (e?.tilt || 0) * 0.5 * (e?.dead ? 0 : 1); O.ruffle += pop * 0.6; O.hf -= pop * 0.012;
    if (this.move === 'reach' && this.stick) { O.hf += clamp(this.stick.f, -0.05, 0.05); O.hy += clamp(this.stick.y, -0.08, 0.08); }
    // its voice: the beak opens and a light runs up its throat
    this.voice += dt; if (this.voice < 1) { O.jaw = max(O.jaw, smooth(0.02, 0.1, this.voice) * smooth(0.8, 0.5, this.voice)); O.throat = smooth(0, 0.55, this.voice) * smooth(1, 0.7, this.voice); }
    // its head keeps looking at you, and in the turn whips round to find you again
    const want = clamp(wrap(toward - this.yaw), -1.75, 1.75) * O.look; this.gaze += (want - this.gaze) * (1 - Math.exp(-(this.move === 'turn' ? 17 : 8) * dt));
    O.hyaw += this.gaze; if (still) O.hp -= 0.22 * smooth(0.5, 0.15, this.far);
    O.yaw = this.yaw; O.x = this.x + sin(this.yaw) * O.ahead + cos(this.yaw) * O.aside; O.z = this.z + cos(this.yaw) * O.ahead - sin(this.yaw) * O.aside; O.y += this.model.ground(this.x, this.z);
    Object.assign(this.model.pose, O);
    U.uSick.value = this.sick; U.uLine.value = this.line; U.uFlash.value = pop * LOOK.num('veilcrane-flash', 0.16); U.uGround.value = this.home.y;
    // far off and only pottering about, it is worked out anew one frame in four
    if (this.owner?.unseen(e)) return; this.owed += dt; if (this.far > 2.6 && e?.state !== 'windup' && ++this.skip % 4) return;
    this.model.update(this.owed); this.owed = 0;
  }
}
