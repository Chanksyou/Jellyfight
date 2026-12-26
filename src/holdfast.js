// The Holdfast's fight: the marine iguana of the Morrowstrand's Black Stair (its body: src/holdfast-model.js; its numbers: content/elites.kdl; the rock it breaks: src/holdfast-stone.js;
// once it is well: src/holdfast-life.js).
//
// A wave took it once, and it has let go of nothing since. It never leaves you be: it prowls round you with its body low and swinging, stops, and then is very fast: its head goes, then its
// shoulders, its hips last, and its claws stop it. It looks at you with one eye, then with the other. What it does depends on where you are (`pick`), never the same thing twice running, and
// it doesn't stop at one: most go on for times= rounds, each after the first quicker (`goesOn`), and it bites whoever is still under its nose when it has come down:
//   bite     you are close ahead of it: its head goes back, its mouth opens, and it is on you
//   leap     onto you, from column to column. It crouches and its back legs shake; the column it comes down on stays broken a while
//   butt     three quick nods, then down a lane at you. A column that stands taller than the rest stops it, and it is Stunned
//   sneeze   its head tips back and its throat fills; a wedge of hot brine, and the salt lies there and burns
//   tail     you are behind it. The tail is dragged round to one side first, then low through a half circle: jump it
//   hold     every hit you land it keeps, and each lights a spine (`keep`), from its tail to its neck. When its crest is full it digs in and gives every one of them back, out of the
//            rock you stood on to deal it, the oldest first; those from one spot come up as one, wide. That reaches as far as you do. Then it has nothing left: your moment, and hits
//            aren't kept
// Under angry= of its Health its old skin tears off it. From then on it pays back at half a crest, does more rounds of each, and
//   climb    goes over the edge of the rock, along the columns' sides where you can't see it, and comes up over any edge claws first, and leaps from there. If the long wave has the foot
//            of the rock just then, it is knocked off its feet
// Beaten, it isn't broken, it's well: it lets go (holdfast-life.js).
//
// Every move is a set of `keys` over STAND, as the Saltwright's are (saltwright.js), taken over at the speed the last one left it with (`draw`). Its hips, tail and feet follow by
// themselves (holdfast-model.js).
import * as THREE from 'three';
import { HoldfastModel, REST, SIZE, smooth, wrap } from './holdfast-model.js';
import { CHEST, HIPS, SEG, SPINES } from './holdfast-sculpt.js';
import { Stone } from './holdfast-stone.js';
import { Life } from './holdfast-life.js';
import { flow } from './saltwright.js';
import { swing } from './saltwright-model.js';
import { TeleMaterial, arcHits, blastHits, coneHits, hostile, laneHits } from './vfx.js';
import { bus, PLAYER } from './events.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { IS_TOUCH } from './touch.js';
import { ground, groundMaterial } from './ground-look.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, PI, max, min, exp, floor, sqrt, random, round } = Math, clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp;
export const STAND = { ...REST, ahead: 0, aside: 0, look: 1, eye: 1, breath: 0 }, CH = Object.keys(STAND).filter((q) => !['x', 'z', 'yaw', 'over', 's'].includes(q));      // ahead, aside: its body off its feet; look: how much its head follows you; eye: 1 one side of its head to you, 0 its face; breath: how hard it breathes
const TRUNK = SEG * (HIPS - CHEST) * SIZE, NOSE = 0.158 * SIZE, DROP = 0.15, STEP = 0.05, LEVEL = 0.055, CLEAR = 0.13, HEX = 0.085, INLAND = 0.40, SPRINGS = ['tip', 'lean', 'wave', 'toss'];     // from its shoulders to its hips, and its chest to its nose; how far off its own ground what it throws along the rock still reaches; the most the ground may rise or fall under it, and how far round it that is asked; how far off its spot's own height it ever stands (m); a column's middle to its corner; how far in from an edge all of it is on the rock, its back to the drop
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _w = new THREE.Vector3(), _dir = new THREE.Vector3(), _hot = new THREE.Color(), NONE = {}, BACKS = new Set(['stand', 'wake', 'show', 'hold', 'spent', 'dazed', 'leap', 'bite']);      // when it is free to shift its feet

// ------------------------------------------------------------------ what it does between attacks
// lying on its spot, nobody about: a rock with an eye. It breathes; one eye opens, and shuts; it blows salt out of its nose
export const ALONE = { secs: 9, blow: 6.4, keys: { look: [[0, 0]], crouch: [[0, 0.95]], crest: [[0, 0.25]], lids: [[0, 0.1], [2, 0.1], [2.6, 0.75], [4.4, 0.7], [5, 0.1], [9, 0.1]], wink: [[0, 0], [2, 0.9], [4.8, 0.9], [5.4, 0]], hp: [[0, 0.12], [6, 0.12], [6.35, 0.32], [6.45, -0.04, 'in'], [7, 0.12]], puff: [[5.9, 0], [6.35, 0.5], [6.45, 0, 'in']], tail: [[0, 0.5], [3, 0.65], [6, 0.4], [9, 0.5]], stiff: [[0, 0.5]], hyaw: [[0, 0.1], [2.3, 0.1], [2.8, 0.45], [4.6, 0.45], [5.4, 0.1]] } };
// it knows you're there: the eye that is on your side opens, first; it blows; then all of it is up, its crest a moment after, and it holds onto the rock
const WAKE = { secs: 1.5, up: 0.55, blow: 0.4, keys: { eye: [[0, 1]], look: [[0, 0], [0.12, 0], [0.24, 1, 'out']], lids: [[0, 0.1], [0.14, 1, 'out']], crouch: [[0, 0.95], [0.45, 1], [0.62, -0.18, 'out'], [0.95, 0.12], [1.5, 0]], crest: [[0, 0.25], [0.5, 0.1], [0.74, 1.1, 'out'], [1.1, 0.8], [1.5, 0.75]], hp: [[0, 0.12], [0.3, 0.34], [0.42, -0.1, 'in'], [0.62, 0.34, 'out'], [1.1, 0.1], [1.5, 0.06]], puff: [[0, 0], [0.3, 0.5], [0.42, 0, 'in'], [0.75, 0.5], [1.3, 0]], arch: [[0, 0], [0.42, 0.6], [0.62, -0.5, 'out'], [1, 0.12], [1.4, 0]], tail: [[0, 0.5], [0.5, 0.2], [0.72, -0.6, 'out'], [1.2, 0.2], [1.5, 0]], stiff: [[0, 0.5], [1.4, 0]], grip: [[0, 0], [0.62, 0], [0.7, 1, 'out'], [1.4, 0.2]], brace: [[0.55, 0], [0.7, 0.5, 'out'], [1.4, 0]], shake: [[0.6, 0], [0.7, 0.5], [0.95, 0]] } };
// the change: it folds over itself and something in it won't be held any more. It drags itself along the rock, one side and then the other, and its skin goes in strips; what is under it is bright
const SHOW = { secs: 2.3, tears: [0.55, 0.9, 1.3], up: 1.75, keys: { eye: [[0, 0]], look: [[0, 0.2], [1.6, 0.2], [1.8, 1]], lids: [[0, 1], [0.2, 0.1], [1.55, 0.1], [1.72, 1, 'out']], crouch: [[0, 0], [0.3, 1], [1.5, 0.95], [1.75, -0.35, 'out'], [2, 0.1], [2.3, 0]], arch: [[0, 0], [0.4, 1.1], [0.7, 0.2], [1, 1], [1.45, 1.2], [1.75, -1, 'out'], [2.1, 0.1]], long: [[0, 0], [0.4, -0.9], [0.68, 0.5], [1, -0.7], [1.5, -1], [1.75, 0.8, 'out'], [2.2, 0]], crest: [[0, 0.75], [0.3, 0.1], [1.55, 0.2], [1.78, 1.25, 'out'], [2.3, 0.85]],
  roll: [[0.3, 0], [0.55, 0.42], [0.9, -0.42], [1.3, 0.4], [1.6, 0]], bend: [[0.3, 0], [0.55, 0.45], [0.9, -0.45], [1.3, 0.4], [1.65, 0]], ahead: [[0.3, 0], [0.55, 0.02], [0.9, 0.035], [1.3, 0.05], [1.8, 0]], shake: [[0.3, 0], [0.45, 0.5], [1.5, 0.9], [1.7, 0.2], [2, 0]], tail: [[0.3, 0], [0.6, 0.9], [0.95, -0.9], [1.35, 0.9], [1.8, -0.4], [2.3, 0]], stiff: [[0.3, 0], [0.5, 0.6], [1.9, 0.3], [2.3, 0]], hp: [[0, 0], [0.3, -0.5], [1.5, -0.6], [1.75, 0.55, 'out'], [2.1, 0.2], [2.3, 0.05]], jaw: [[1.55, 0], [1.75, 1, 'out'], [2, 0.7], [2.25, 0]], puff: [[1.4, 0], [1.72, 1], [2.05, 0]], grip: [[0, 0], [0.3, 1], [1.8, 1], [2.3, 0.1]], neck: [[1.5, 0], [1.75, 0.4, 'out'], [2.2, 0]] } };
// it ran into something that didn't move: thrown back off it, and its head goes round
const DAZED = (s) => ({ eye: [[0, 0]], look: [[0, 0], [s - 0.25, 0], [s, 1]], lids: [[0, 0.05], [0.2, 0.7], [0.4, 0.3], [0.6, 0.7], [s - 0.15, 0.4], [s, 1]], ahead: [[0, 0.03], [0.1, -0.07, 'out'], [0.3, -0.05], [s, 0]], pitch: [[0, -0.2], [0.09, 0.5, 'out'], [0.3, 0, 'in'], [0.4, 0.06], [0.5, 0]], crouch: [[0, 0.1], [0.3, 0.8], [s - 0.2, 0.75], [s, 0]], arch: [[0, 1], [0.12, -0.6, 'out'], [0.35, 0.2], [s, 0]], hyaw: [[0.15, 0], [0.35, 0.55], [0.55, -0.5], [0.75, 0.38], [s - 0.05, 0]], hp: [[0, -0.5], [0.1, 0.8, 'out'], [0.35, -0.2], [0.5, 0.15], [0.7, -0.15], [s, 0]], htilt: [[0.15, 0], [0.4, 0.4], [0.62, -0.35], [s - 0.1, 0]], crest: [[0, 0.8], [0.12, 0.2, 'out'], [s, 0.7]], tail: [[0, 0], [0.12, 0.9, 'out'], [0.5, -0.5], [s, 0]], grip: [[0, 1], [0.2, 0]], shake: [[0, 1], [0.25, 0], [s - 0.25, 0], [s - 0.15, 0.7], [s, 0]] });
// paid out: its crest falls dark along its back, its elbows go, and it lies there and heaves for breath with its eyes half shut
const SPENT = (s) => ({ eye: [[0, 0]], look: [[0, 0.15], [s - 0.35, 0.15], [s, 1]], lids: [[0, 0.8], [0.25, 0.35], [s - 0.35, 0.42], [s - 0.15, 1, 'out']], crest: [[0, 0.9], [0.4, 0.05], [s - 0.35, 0.05], [s, 0.75]], crouch: [[0, 0.8], [0.35, 1], [s - 0.35, 0.95], [s - 0.1, -0.05, 'out'], [s, 0]], jaw: [[0, 0], [0.3, 0.55], [s - 0.4, 0.3], [s - 0.2, 0]], hp: [[0, 0.1], [0.35, -0.42], [s - 0.4, -0.35], [s, 0.05]], htilt: [[0.1, 0], [0.5, 0.18], [s - 0.4, 0.14], [s, 0]], tail: [[0, 0], [0.6, 0.35], [s, 0]], roll: [[0.1, 0], [0.5, 0.1], [s - 0.4, 0.08], [s - 0.1, 0]], breath: [[0, 0], [0.3, 1], [s - 0.5, 0.8], [s, 0]], grip: [[0, 1], [0.3, 0]], shake: [[0, 0.5], [0.3, 0], [s - 0.3, 0], [s - 0.18, 0.5], [s, 0]] });
// beaten: all it still held goes up out of its crest at once. Its claws come out of the rock one after another, and it lies there; the light goes down it from its nose; and it gets up lightly
export const HEAL = { secs: 6.6, lets: [0.5, 0.75, 0.95, 1.1], rise: [1.4, 4], up: 4.4, call: 5.2, keys: { eye: [[0, 0], [4.8, 0], [5.4, 1]], look: [[0, 0], [4.6, 0], [5.2, 1]], lids: [[0, 1], [0.3, 0.3], [1.2, 0.05], [3.6, 0.05], [4.5, 0.9], [5.4, 1]], crouch: [[0, 0], [0.18, -0.3, 'out'], [0.55, 0.5], [1.1, 1], [2, 0.94], [2.8, 1], [3.6, 0.94], [4.3, 1], [4.75, -0.15], [5.3, 0]], arch: [[0, 0], [0.18, -0.9, 'out'], [0.7, 0.3], [1.3, 0], [4.3, 0.4], [4.75, -0.8], [5.4, 0]], crest: [[0, 0.8], [0.18, 1.3, 'out'], [0.9, 0.1], [4.2, 0.05], [4.85, 1], [6.6, 0.6]], hp: [[0, 0], [0.18, 0.7, 'out'], [1.1, -0.3], [3.8, -0.25], [4.75, 0.6], [5.6, 0.35], [6.6, 0.1]], jaw: [[0, 0], [0.18, 0.8, 'out'], [0.8, 0.1], [4.5, 0], [4.8, 0.8], [5.2, 0]], roll: [[0, 0], [0.55, 0.12], [0.8, -0.1], [1.2, 0.08], [4, 0.08], [4.6, 0]], grip: [[0, 1], [0.5, 1], [1.1, 0]], long: [[0, 0], [1.2, 0.3], [4.2, 0.2], [4.75, 1], [5.5, 0]], tail: [[0, 0], [1.1, 0.4], [4.2, 0.4], [4.9, -0.6], [5.7, 0.4], [6.6, 0]], shake: [[0, 0.9], [0.35, 0], [4.75, 0], [4.95, 0.9], [5.3, 0]], breath: [[0, 0], [1.2, 1], [3, 0.4], [4.2, 0]], htilt: [[0.6, 0], [1.2, 0.2], [4, 0.2], [4.6, 0]] } };

// `now(at)` allows for this much rounding, so what is asked of the time beside it must too: or a frame that lands just under a moment misses it
const TICK = 1e-7;
// how long it is in the air, to come down d m off: fly= s, and longer from further than a jelly's stride or two
const flight = (S, d) => S.fly * clamp(d / 0.8, 1, 1.6);

// what it has sneezed, as it lies there: a crust of salt, thick by its nose and in scattered plates at the far end, with fine salt between them. It is cracked in places, and
// what is still hot in it glows out of the deepest cracks, along its edge and crackles; as that cools they dim. extra: how hot it still is. (Its wedge is coneHits': `half` rad to each side of +z)
const crust = (half) => () => groundMaterial({
  level: DROP, ragged: 0.03, reach: 'min(1.0 - length(p), p.y * WAY.x - abs(p.x) * WAY.y)',
  pars: `const vec2 WAY = vec2(${sin(half).toFixed(4)}, ${cos(half).toFixed(4)});`,
  uniforms: { uSalt: { value: new THREE.Color(LOOK.color('holdfast-crust', '#aca6ad')) }, uUnder: { value: new THREE.Color(LOOK.color('holdfast-crust-under', '#241a24')) }, uCrust: { value: new THREE.Vector2(...LOOK.nums('holdfast-crust-look', [0.9, 1.0])) } },
  look: /* glsl */`
    uniform vec3 uSalt, uUnder; uniform vec2 uCrust;
    // plates: how far to the nearest crack, and which plate this is
    vec3 plate(vec2 x) {
      vec2 n = floor(x), f = fract(x), g, to = vec2(0.0), at = vec2(0.0); float near = 8.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = vec2(float(i), float(j)), o = c + 0.12 + 0.76 * vec2(hash(n + c), hash(n + c + 17.0)) - f; float d = dot(o, o); if (d < near) { near = d; to = o; at = n + c; } }
      float edge = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 c = vec2(float(i), float(j)), o = c + 0.12 + 0.76 * vec2(hash(n + c), hash(n + c + 17.0)) - f, d = o - to; if (dot(d, d) > 1e-4) edge = min(edge, dot(0.5 * (to + o), normalize(d))); }
      return vec3(edge, at);
    }
    const mat2 TURN = mat2(0.8, 0.6, -0.6, 0.8);      // (each finer layer turned, or its squares show)
    float grain(vec2 q) { q = TURN * q; float g = 0.4 * noise(q * 55.0); q = TURN * q; g += 0.35 * noise(q * 130.0); return g + 0.25 * noise(TURN * q * 290.0); }
    float heap(vec2 q) { return 0.65 * noise(q * 16.0) + 0.35 * noise(TURN * q * 37.0); }
    vec4 look(vec2 p, vec2 q, float into, float heat, float t) {
      q = p + mod(floor(vSeed), 7.0);   // (its grain is so fine that a phone's floats run out with the shell's own, bigger seed)
      float out_ = length(p), wide = noise(q * 4.3) * 0.65 + noise(q * 11.0) * 0.35;
      vec2 bent = q * 17.0 + 1.5 * vec2(noise(q * 7.0), noise(q * 7.0 + 31.0)) + 0.25 * vec2(noise(q * 27.0), noise(q * 27.0 + 31.0));
      vec3 c = plate(bent); float own = hash(c.yz), thick = 1.05 - 0.95 * out_ + 0.9 * (wide - 0.5) + 0.3 * (own - 0.5) - 0.45 * (1.0 - smoothstep(0.0, 0.09, into));      // (thinner and thinner the further out, and to its sides)
      float g = grain(q), crusted = smoothstep(0.34, 0.5, thick + 0.35 * (g - 0.5) + 0.3 * (noise(TURN * q * 34.0) - 0.5)), split = smoothstep(0.3, 0.6, noise(q * 5.0 + 9.0));      // (some of its cracks run right through, some never opened)
      float gap = (0.025 + 0.11 * noise(q * 13.0)) * split, crack = split * (1.0 - smoothstep(gap * 0.6, gap + 0.03, c.x + 0.05 * (g - 0.5)));
      // light from one side over its lumps, its grains and its lifted rims
      vec2 to = vec2(0.012, 0.008); float lump = heap(q) - heap(q + to);
      float lit = 0.56 + 2.6 * lump + 1.3 * (g - grain(q + vec2(0.0028, 0.0019))) + 0.35 * (g - 0.5) + 0.22 * (own - 0.5) + 0.25 * (1.0 - smoothstep(0.04, 0.16, c.x)) * (1.0 - crack) * split;
      vec3 salt = uSalt * clamp(lit, 0.1, 1.25); float dust = smoothstep(0.5, 0.74, g * 0.75 + wide * 0.45 + 0.2 * (1.0 - out_));
      vec3 col = mix(mix(uUnder, uSalt * (0.35 + 0.8 * g), dust), mix(salt, uUnder, crack * 0.9), crusted); float al = mix(0.35 + 0.55 * dust, 0.97, crusted);
      // what is hot: deep in some of its cracks and up through the salt round them, each part with a flicker of its own; single grains; and grains along the torn edge, which is where it stops burning
      float beat = 0.6 + 0.4 * noise(q * 7.0 + vec2(t * 1.9, -t * 1.3)), pop = step(0.95, hash(floor(q * 34.0) + floor(t * 7.0 + 5.0 * own))), deep = smoothstep(0.32, 0.72, noise(q * 3.1 + 4.0) + 0.25 * (1.0 - out_));
      float seam = crusted * split * (1.0 - smoothstep(gap * 0.15, gap * 0.75 + 0.01, c.x)) * deep * beat, halo = crusted * exp(-c.x * 7.0) * deep * split * 0.34 * beat * (0.5 + g), rim = (1.0 - smoothstep(0.0, 0.03, into)) * mix(0.5, 1.0, smoothstep(0.42, 0.62, g)), ember = (1.0 - crusted) * smoothstep(0.76, 0.86, noise(q * 105.0)) * beat;
      float hot = heat * uCrust.x * (seam + halo + 0.8 * ember + rim * (0.6 + 0.4 * beat)) + pop * heat * 0.8 * (seam + ember);
      col = mix(col, vTint * uCrust.y, min(1.0, hot * 1.2)) + vec3(0.9, 0.5, 0.2) * smoothstep(0.55, 1.1, seam * heat + pop * seam) * 0.8;
      return vec4(col, min(1.0, al + hot) * smoothstep(0.0, 0.006, into));
    }`,
});

export class Holdfast {
  // spec.jungle: the coast (coast.js elites())
  constructor(spec) {
    this.jungle = spec.jungle; const { land, rocks } = this.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0; this.stair = land.tops[spec.top] ?? land.tops.find((t) => t.make === 'columns'); this.tall = rocks?.tall ?? [];
    this.ground = (x, z) => { let y = land.at(x, z); for (const q of this.tall) { const a = abs(x - q.x), b = abs(z - q.z); if (a < HEX * 0.866 && b + a * 0.577 < HEX && q.y > y) y = q.y; } return y; };
    this.model = new HoldfastModel(this.jungle, this.home, this.ground); this.stone = new Stone(this.jungle, this.model.holder); this.edges = this.findEdges();
    this.pose = { ...STAND }; this.base = { ...STAND }; this.off = { ...STAND }; this.offV = { ...STAND }; this.rate = { ...STAND };
    this.kept = Array.from({ length: 40 }, () => ({ x: 0, z: 0, n: 0 })); this.salts = [{ t: 9 }, { t: 9 }, { t: 9 }]; this.run = { on: false };
    this.below = 0.03;                                                     // (it is low: hit where its chest is)
    const ph = IS_TOUCH ? '-phone' : ''; this.camera = { distance: LOOK.num('holdfast-camera-distance' + ph, 0.72), pitch: LOOK.num('holdfast-camera-tilt' + ph, 0.6), ahead: LOOK.num('holdfast-camera-ahead' + ph, 0.2), rises: true };      // rises: a column behind you is looked over, before the view comes any closer for it
    this.life = new Life(this); this.reset();
  }
  reset() {
    Object.assign(this.base, STAND); for (const q of CH) this.rate[q] = this.off[q] = this.offV[q] = 0; for (const q of SPRINGS) Object.assign(this[q] ||= {}, { x: 0, v: 0 }); this.x = this.z = this.ox = this.oz = this.vx = this.vz = 0; this.yaw = this.face; this.spin = this.turning = this.gx = this.gz = this.gaining = 0;
    this.met = this.healed = false; this.sick = 1; this.wet = 0.5; this.line = -1; this.rage = this.heat = this.hope = 0; this.old = 1; this.peel = -1; this.clock = 0; this.force = null; this.did = null; this.last = {}; this.turnAt = 0; this.round_ = 1; this.pace = this.flipAt = this.gone = 0; this.side = 1; this.sideAt = 0; this.blinkAt = 2; this.gaze = 0; this.smoke = 1; this.ouch = this.hurtAt = this.keptAt = -9;
    this.full = 0; this.keeping = true; this.paid = 0; this.hopY = this.hopTilt = this.over = this.s = 0; this.away = false; this.owed = this.skip = this.pop = 0; this.steps = 0; this.marks = []; this.aim = null; this.run.on = false; for (const s of this.salts) { s.t = 9; this.sweep(s); }
    this.px = this.pz = undefined; this.stone.clear(); this.model.lit.fill(0); this.show = 0; this.life.reset(); this.play('alone', ALONE.secs, ALONE.keys); this.t = 1; this.cut = false; for (const q of CH) this.base[q] = ALONE.keys[q] ? flow(ALONE.keys[q], this.t) : STAND[q];
    this.model.stands({ ...REST, ...this.base, x: 0, z: 0, yaw: this.yaw, over: 0, s: 0 }); this.tell(); this.model.reset();
  }
  clearPrints() { for (const s of this.salts) { s.t = 9; this.sweep(s); } this.stone.clear(); }
  dispose() { for (const s of this.salts) this.sweep(s); this.stone.dispose(); this.model.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }
  get crusts() { const half = this.e.def.skills.sneeze.half, G = this.crusts_ ||= ground(this.owner.scene, 'holdfast salt', crust(half)); G.geo = this.wedge(half); return G; }      // (laid only as wide as it is)
  sweep(s) { if (s.w) this.crusts.lift(s.w); s.w = null; }
  warm(at) { if (this.warmed) { this.crusts.lift(this.warmed); this.warmed = null; } if (at) this.warmed = this.crusts.lay(at, 0.01); }

  play(move, secs, keys = NONE) { this.cut = true; this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.14; this.tailing = null; }
  stand() { this.play('stand', 9e9); this.turnAt = min(this.turnAt, this.clock + 0.15); }
  get hidden() { return this.away; }      // over the edge: nothing reaches it (elites.js `immune`)
  now(at) { at -= TICK; return this.t >= at && this.t - this.dt < at; }
  // the same place, up on the taller column if one stands there
  top(x, z, to, h = 0) { return to.set(this.home.x + x, this.ground(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  // is what lies under you no further off `y` than what goes along the rock reaches? (past an edge its Warnings end too: `uCut`)
  level(y, P = this.P) { return abs(this.jungle.land.at(P.x, P.z) - y) < DROP; }
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }

  // ---- the rock under it
  // is there level ground under all of it at (x, z), and nothing standing there?
  open(x, z, r = CLEAR) {
    const J = this.jungle, L = J.land, X = this.home.x + x, Z = this.home.z + z, y = L.at(X, Z); if (abs(y - this.home.y) > LEVEL) return false;
    for (let i = 0; i < 8; i++) if (abs(L.at(X + sin(i * PI / 4) * r, Z + cos(i * PI / 4) * r) - y) > STEP) return false;
    const R = J.rooted || []; for (let i = 0; i < R.length; i++) { const p = R[i], a = p.x - X, b = p.z - Z, c = p.r + 0.075; if (a * a + b * b < c * c) return false; } return true;
  }
  // and room for the rest of it to swing round there, whichever way it turns?
  roomy(x, z) { const G = this.ground, X = this.home.x + x, Z = this.home.z + z, y = G(X, Z); for (let i = 0; i < 8; i++) if (abs(G(X + sin(i * PI / 4) * TRUNK, Z + cos(i * PI / 4) * TRUNK) - y) > 0.07) return false; return true; }
  // the nearest such place to (x, z), into `to` (x, z); false if there is none about
  nearest(x, z, to) { for (let d = 0; d < 0.7; d += 0.045) for (let i = 0, n = d ? 14 : 1; i < n; i++) { const a = atan2(this.x - x, this.z - z) + (i % 2 ? -1 : 1) * ((i + 1) >> 1) / n * TAU, X = x + sin(a) * d, Z = z + cos(a) * d; if (this.open(X, Z)) { to.x = X; to.z = Z; return true; } } to.x = this.x; to.z = this.z; return false; }
  // how far it can run that way before the rock ends or something stands there; `stop`: a column taller than the rest does
  runway(dx, dz, most) {
    let far = most, stop = null; for (const q of this.tall) { const a = q.x - this.home.x - this.x, b = q.z - this.home.z - this.z, along = a * dx + b * dz, across = abs(a * dz - b * dx); if (along > 0 && across < HEX + 0.045 && along - HEX * 0.9 - NOSE < far) { far = max(0, along - HEX * 0.9 - NOSE); stop = q; } }
    let d = 0; for (; d < far; d += 0.03) if (!this.clear(this.x + dx * (d + 0.03), this.z + dz * (d + 0.03), stop)) break;
    if (d < far - 0.03) return { d, stop: null }; return { d: far, stop };
  }
  clear(x, z, but) { const L = this.jungle.land, X = this.home.x + x, Z = this.home.z + z, y = L.at(X, Z); if (abs(y - this.home.y) > LEVEL) return false; for (let i = 0; i < 6; i++) if (abs(L.at(X + sin(i * PI / 3) * 0.07, Z + cos(i * PI / 3) * 0.07) - y) > STEP) return false; return !this.jungle.rooted?.some((p) => (!but || hypot(p.x - but.x, p.z - but.z) > 0.2) && hypot(p.x - X, p.z - Z) < p.r + 0.05); }
  // the edges it can go over: all along the two sides where the rock falls to the sea, from its spot as it is walked. { x, z (from its spot), nx, nz, y }
  findEdges() {
    const T = this.stair, L = this.jungle.land, H = this.home, out = []; for (const [nx, nz] of [[T.sx, 0], [0, T.sz]]) for (let k = -0.7; k <= 0.71; k += 0.1) { const x0 = abs(nz) * k, z0 = abs(nx) * k; let d = 0; while (d < 1.6 && L.at(H.x + x0 + nx * (d + 0.02), H.z + z0 + nz * (d + 0.02)) > H.y - 0.14) d += 0.02;
      if (d > 1.55 || d < 0.3) continue; const x = x0 + nx * d, z = z0 + nz * d; if (L.at(H.x + x + nx * 0.14, H.z + z + nz * 0.14) < H.y - 0.17 && this.open(x - nx * 0.17, z - nz * 0.17, 0.09) && this.open(x - nx * 0.36, z - nz * 0.36, 0.09)) out.push({ x, z, nx, nz, y: L.at(H.x + x - nx * 0.05, H.z + z - nz * 0.05) }); } return out;
  }
  // of those the best by score(edge)
  edgeBy(score) { let best = null, good = -1e9; for (const E of this.edges) { const v = score(E); if (v > good) { good = v; best = E; } } return best; }

  // ---- how it goes: in a burst, and stopped by its claws
  // to (x, z) at `fast` m/s
  dash(x, z, fast) { const R = this.run, d = hypot(x - this.x, z - this.z); if (d < 0.02) return; Object.assign(R, { on: true, x0: this.x, z0: this.z, x1: x, z1: z, t: 0, secs: max(0.14, d / fast * 1.35), d, dug: false }); this.sound('holdfast-scurry', min(1, 0.3 + d)); }
  runs(dt) {
    const R = this.run; this.braking = 0; if (!R.on) return; R.t += dt; const u = min(1, R.t / R.secs), e = 1 - (1 - u) ** 2.2 * (1 + 0.6 * u);
    this.x = mix(R.x0, R.x1, e); this.z = mix(R.z0, R.z1, e); if (u > 0.45 && R.d > 0.12) { this.braking = sin(PI * min(1, (u - 0.45) / 0.55)); if (!R.dug) { R.dug = true; this.dug(min(1, R.d * 2)); } } if (u >= 1) R.on = false;
  }
  // its claws, dragged over the rock: a few sparks from each forefoot
  dug(k) { this.sound('holdfast-claws', k); for (const i of [0, 1]) { const f = this.model.feet[i], p = this.spot(f.x * SIZE, f.z * SIZE, _b, 0.008); this.owner.fx.burst(p, LOOK.list('holdfast-chips', ['#4a4148', '#8b7d78', '#241d22']), 2 + (3 * k | 0), 0.0035, 0.35, p.y - 0.008); for (let n = 0; n < 3; n++) this.owner.fx.glow.emit(p, _hot.set('#ffb37a'), 0.007, 0.002, 0.22, 0.8, _c.set((random() - 0.5) * 0.5 + this.gx * 0.3, 0.16 + 0.2 * random(), (random() - 0.5) * 0.5 + this.gz * 0.3), 1.6); } }
  turnTo(yaw, rate, dt, most = 9) { if (dt <= 0) return; const v = clamp(wrap(yaw - this.yaw) * (1 - exp(-rate * dt)) / dt, -most, most); this.spin += (v - this.spin) * (1 - exp(-26 * dt)); this.yaw = wrap(this.yaw + this.spin * dt); }
  sound(kind, size = 0.6, pos = this.model.chest) { if (this.near) bus.emit('coast_sound', { kind, pos: { x: pos.x, y: pos.y, z: pos.z }, size }); }

  // ---- every frame: `P` the jelly's feet
  sense(dt, P, quiet) {
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.quiet = quiet; const ox = this.px ?? P.x - this.home.x, oz = this.pz ?? P.z - this.home.z; this.px = P.x - this.home.x; this.pz = P.z - this.home.z;
    if (dt > 0) { const k = 1 - exp(-8 * dt), v = hypot(this.px - ox, this.pz - oz) / dt, c = v > 2 ? 0 : 1 / dt; this.vx += ((this.px - ox) * c - this.vx) * k; this.vz += ((this.pz - oz) * c - this.vz) * k; }
    this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 3.2; return this.far < 0.02 ? this.yaw : atan2(this.px - this.x, this.pz - this.z);
  }
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills; let you = this.sense(dt, P, quiet); this.jelly = body; this.hit = hit; this.knock = knock; const yaw0 = this.yaw;
    if (e.state === 'windup') { if (this[this.move](S[this.move], you)) this.rest(S); }
    else if (!awake) this.alone(dt);
    else {
      if (!this.met) { this.met = true; this.round_ = this.side = wrap(you - this.yaw) > 0 ? 1 : -1; this.play('wake', WAKE.secs, WAKE.keys); e.cool = max(e.cool, WAKE.secs - 0.1); }
      else if (this.move === 'alone' || this.move === 'home') this.stand();
      if (!e.angry && e.hp < e.maxHp * e.def.angry && ['stand', 'spent', 'dazed'].includes(this.move)) { e.angry = true; e.cool = max(e.cool, SHOW.secs); this.run.on = false; this.keeping = false; this.play('show', SHOW.secs, SHOW.keys); this.sound('holdfast-tears', 0.8); }
      if (this.move === 'wake') { if (this.now(WAKE.blow)) this.blows(8); if (this.now(WAKE.up)) { this.sound('holdfast-wakes', 1); this.quake(0.6); } if (this.t > WAKE.up) this.turnTo(you, 9, dt); }
      if (this.move === 'show') this.tears(you);
      if (this.t > this.secs) { this.keeping = true; this.stand(); }
      if (this.move === 'stand') this.stalk(dt, you);
    }
    if (!this.hopY) this.hopTilt *= exp(-22 * dt); this.runs(dt); this.backs(dt); this.burns(dt, S.sneeze); this.idles(dt); this.going(dt, yaw0); this.stone.update(); this.draw(dt, you);
  }
  // turned round at the rim, its back would hang out over the drop (or lie up on the step behind it): it walks forward till all of it is on the rock
  backs(dt) {
    if (this.run.on || this.over || this.away || this.hopY || !(BACKS.has(this.move) || (this.move === 'butt' || this.move === 'sneeze') && this.t < this.w * this.e.def.skills[this.move].lock)) return; const s = sin(this.yaw), c = cos(this.yaw), y = this.home.y, off = (d) => abs(this.ground(this.home.x + this.x - s * d, this.home.z + this.z - c * d) - y) > 0.07;
    if (off(TRUNK + 0.03) || off(TRUNK * 0.6)) { const v = 0.7 * dt; if (this.clear(this.x + s * v * 2, this.z + c * v * 2)) { this.x += s * v; this.z += c * v; } }
  }
  // how fast it goes, and gathers way
  going(dt, yaw0) { if (dt <= 0) return; const k = 1 - exp(-18 * dt), s = sin(this.yaw), c = cos(this.yaw), was = this.gx * s + this.gz * c, vx = (this.x - this.ox) / dt, vz = (this.z - this.oz) / dt, jump = hypot(vx, vz) > 8; this.gx += ((jump ? 0 : vx) - this.gx) * k; this.gz += ((jump ? 0 : vz) - this.gz) * k; this.ox = this.x; this.oz = this.z; this.gaining += ((this.gx * s + this.gz * c - was) / dt - this.gaining) * k; this.turning += (wrap(this.yaw - yaw0) / dt - this.turning) * (1 - exp(-12 * dt)); }

  // between attacks: still as a rock, one eye on you; then it has moved. It keeps its own length from you
  stalk(dt, you) {
    const e = this.e, off = wrap(you - this.yaw); if (this.turning_) { this.turnTo(this.want, 20, dt); if (abs(wrap(this.want - this.yaw)) < 0.05) this.turning_ = false; } else this.spin *= exp(-14 * dt);
    if (this.run.on) return; if (this.clock < this.turnAt) { this.prowl(dt, you); return; } const S = e.angry ? 0.7 : 1;
    if (this.far > 0.85 || this.far < 0.3) {      // nearer, or out from under you: at a slant, so it comes at you as it does everything, from the side
      const a = you + (this.side * 0.45) + (this.far < 0.3 ? PI * 0.75 : 0), d = this.far < 0.3 ? 0.34 : min(0.6, this.far - 0.55); if (this.nearest(this.x + sin(a) * d, this.z + cos(a) * d, _a) && hypot(_a.x - this.x, _a.z - this.z) > 0.1) { this.dash(_a.x, _a.z, 1.15); this.want = this.far < 0.3 ? you : atan2(_a.x - this.x, _a.z - this.z); this.turning_ = true; this.turnAt = this.clock + (0.75 + 0.5 * random()) * S; return; }
    }
    if (abs(off) > 1.5) { this.want = you + 0.5 * this.round_; this.turning_ = true; this.sound('holdfast-claws', 0.2); } else if (random() < 0.3) this.round_ = -this.round_; this.turnAt = this.clock + (0.7 + 0.6 * random()) * S;
  }
  // round you, low, at a slant that brings it no nearer than its bite; the other way when the rock ends
  prowl(dt, you) {
    if (dt <= 0 || this.turning_) return; const d = this.far, slant = this.round_ * clamp(1.35 - (d - 0.5) * 1.4, 0.5, 1.7), tight = !this.roomy(this.x, this.z), h = tight && hypot(this.x, this.z) > 0.2 ? atan2(-this.x, -this.z) : you + slant, s = sin(this.yaw), c = cos(this.yaw), free = this.open(this.x + s * 0.09, this.z + c * 0.09) && (tight || this.roomy(this.x + s * 0.09, this.z + c * 0.09)); this.turnTo(h, 5, dt, 3.2);
    const v = (this.e.angry ? 0.30 : 0.21) * (free ? 1 : 0) * smooth(1.2, 0.4, abs(wrap(h - this.yaw))) * (0.75 + 0.25 * sin(this.clock * 3.1)); this.pace += (v - this.pace) * (1 - exp(-7 * dt)); if (!free && this.clock > this.flipAt) { this.round_ = -this.round_; this.flipAt = this.clock + 0.7; }
    const x = this.x + s * this.pace * dt, z = this.z + c * this.pace * dt; if (this.open(x, z)) { this.x = x; this.z = z; } else this.pace = 0;
  }
  // nobody about: back to its spot, down, and still
  alone(dt) {
    const d = hypot(this.x, this.z); this.keeping = false; this.heat = 0; if (this.full && this.clock > this.keptAt + 3) this.forget();
    if (d > 0.02) { if (this.move !== 'home') this.play('home', 9e9, { look: [[0, 0]], eye: [[0, 0]], crest: [[0, 0.5]] }); if (!this.run.on && this.t > 0.4) { const k = min(1, 0.45 / d); if (!this.nearest(this.x * (1 - k), this.z * (1 - k), _a) || hypot(_a.x - this.x, _a.z - this.z) < 0.02) { _a.x = 0; _a.z = 0; } this.want = atan2(_a.x - this.x, _a.z - this.z); this.dash(_a.x, _a.z, 0.7); this.t = 0; } if (this.run.on) this.turnTo(this.want, 9, dt); return; }
    this.turnTo(this.face, 3, dt); if (this.move !== 'alone') this.play('alone', ALONE.secs, ALONE.keys); if (this.t >= this.secs) this.t -= this.secs; if (this.now(ALONE.blow)) this.blows(5);
  }
  tears(you) {
    this.rage = smooth(0.4, 1.8, this.t); SHOW.tears.forEach((at, i) => { if (this.now(at)) { this.sound('holdfast-tears', 0.6 + 0.2 * i); this.quake(0.5); if (!i) this.peel = 0; } }); if (this.now(SHOW.up)) { this.sound('holdfast-angry', 1); juice.feel('impact-big'); this.quake(1.5); this.blows(16); this.old = 0; } if (this.t > SHOW.up - 0.1) this.turnTo(you, 8, this.dt);
  }

  // ---- what it keeps
  // a hit (elites.js `damage`): it remembers where you stood, and a spine lights
  keep() {
    const S = this.e?.def.skills.hold; if (!S || !this.keeping || !this.met || this.move === 'spent' || this.move === 'hold' || this.clock < this.keptAt + S.gap) return; this.keptAt = this.clock; const most = this.need(S);
    if (this.full >= this.kept.length || this.full >= most) return; const k = this.kept[this.full++]; k.x = this.px; k.z = this.pz; const lit = this.model.lit, on = floor(this.full / most * SPINES + 1e-6); for (let i = SPINES - on; i < SPINES; i++) lit[i] = 1;
    this.sound('holdfast-spine', this.full / most); const p = this.crestAt(SPINES - on, _b); this.owner.fx.glow.emit(p, this.color, 0.03, 0.008, 0.3, 0.8, _c.set(0, 0.1, 0), 0.2); if (this.full === most) { this.sound('holdfast-full', 1); juice.feel('hit'); }
  }
  need(S) { return this.e.angry ? S.angryCrest : S.crest; }
  forget() { this.full = 0; this.model.lit.fill(0); }
  // where spine i stands
  crestAt(i, to) { const u = 1 + i / (SPINES - 1) * 11, a = floor(u); this.model.boneAt(a, min(14, a + 1), u - a, to).y += 0.05 * SIZE; return to; }

  // ---- which attack, by where you are (elites.js asks, then calls begin): never the one it has just done, and of the rest that reach you the one it has not done for longest
  pick() {
    const f = this.force, S = this.e.def.skills; this.force = null; let name = f; const off = abs(wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw)), behind = off > 1.75 && this.far < S.tail.radius + 0.05;
    if (!name) {
      const full = this.full >= this.need(S.hold), beyond = !this.reaches(S.leap); if ((full || beyond && this.full >= 3) && this.did !== 'hold') name = 'hold';
      else { const can = this.can ||= []; can.length = 0; if (behind) can.push('tail'); if (this.under(S.bite)) can.push('bite'); if (this.far < S.sneeze.length * 0.68 && !behind) can.push('sneeze'); if (this.far > 0.3) can.push('butt'); if (this.far > 0.3 || behind) can.push('leap'); if (this.e.angry && this.edges.length > 1) can.push('climb'); let old = 1e9; for (const c of can) { const at = (this.last[c] ?? -5) - (c === 'tail' || c === 'bite' ? 6 : 0); if (c !== this.did && at < old) { old = at; name = c; } } name ||= this.did === 'leap' ? 'butt' : 'leap'; }
    }
    this.last[name] = this.clock; return this.did = name;
  }
  // are you close ahead of it?
  under(S, off = abs(wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw))) { return this.far < S.length * 0.95 && off < 1.1 && abs(this.P.y - this.home.y) < 0.3; }
  // how many rounds it does of one thing (times=, angry: angryTimes=); how long this one takes to come (the first, windup=; the others, again=), and to settle after; and is there another?
  first(S) { return this.round ? S.again : S.windup; }
  locks(S, w) { return w - min(w, S.windup * (1 - S.lock)); }      // when it stops following you: as long before the blow in a quick round as in the first, so that you can walk out of every one
  settles(S) { return this.more(S) ? S.link : S.settle; }
  more(S) { return this.round + 1 < this.roundsOf(S); }
  roundsOf(S) { return (this.e.angry ? S.angryTimes : S.times) || 1; }
  // the next round's Warning shows as this one's blow lands, so that you have all of again= to leave it; its body still finishes the blow for link= s of that (`tailing`)
  goesOn(S, name) { if (!this.more(S)) return false; const K = this.keys, t = this.t; this.round++; this.marks = []; this[name + 'Start'](S); if (name !== 'tail') this.tailing = { K, t, secs: S.link }; return true; }
  // is this round over, `t` s in, its blow at `w`? (and no other follows)
  over_(S, name, t, w) { return t >= w + (this.more(S) ? 0 : S.settle) && !this.goesOn(S, name); }
  // can a leap come down on you?
  reaches(L) { return this.onTall() || this.nearest(this.px, this.pz, _a) && hypot(_a.x - this.px, _a.z - this.pz) < L.radius && abs(this.P.y - this.home.y) < 0.35; }
  // the tall column you're up on, if you are
  onTall() { for (const q of this.tall) if (hypot(q.x - this.P.x, q.z - this.P.z) < HEX + 0.02 && this.P.y > q.y - 0.03) return q; return null; }
  begin(name) { this.round = 0; this.marks = []; this.aim = null; this.run.on = false; this.turning_ = false; this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e; e.clearTele(); e.state = 'idle'; e.locked = false; this.marks = []; this.hopY = this.over = 0; this.away = false; const was = this.move;
    if (was === 'hold') { this.forget(); this.keeping = false; this.heat = 0; e.cool = S.hold.open; this.play('spent', S.hold.open, SPENT(S.hold.open)); this.sound('holdfast-spent', 1); return; }
    if (this.daze) { const s = this.daze; this.daze = 0; e.cool = s + 0.1; this.play('dazed', s, DAZED(s)); return; }
    e.cool = S[was].rest * (e.angry ? 0.7 : 1); this.stand(); this.turnAt = this.clock + 0.1;
    if ((was === 'leap' || was === 'climb' || was === 'butt') && this.did !== 'bite' && this.under(S.bite) && !this.force) { this.force = 'bite'; e.cool = 0.05; }      // (still under its nose)
  }
  // you left its ground (its Warnings are gone with e.tele)
  cancel() { this.marks = []; this.aim = null; this.daze = 0; this.heat = 0; for (const s of this.salts) { s.t = 9; this.sweep(s); } if (this.over || this.away) { this.over = 0; this.away = false; if (this.nearest(this.x, this.z, _a)) { this.x = _a.x; this.z = _a.z; } this.putDown(); } this.hopY = this.hopTilt = 0; this.stand(); }

  // ---- the attacks' pieces
  get color() { return this.hue ||= hostile('holdfast'); }
  tele(name, half, shape = name) { const T = this.teles ||= {}; if (!T[name]) { T[name] = new TeleMaterial(this.color, shape, half); T[name].uniforms.uGlow.value = LOOK.num('holdfast-warning-glow', 0.5); if (half) T[name].uniforms.uCut.value = DROP; } return T[name]; }      // (under the others' glow: bright red goes pink)
  // a wedge, `half` rad to each side of +z, with points all over it, so that it lies on the columns' tops
  wedge(half) { return (this.wedges ||= {})[half] ||= new THREE.RingGeometry(0, 1, half > 1 ? 40 : 14, 9, -half, 2 * half).rotateX(-PI / 2).rotateY(-PI / 2); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) { const O = this.owner, at = this.top(x, z, _w, 0.003), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume); v.rotation.y = yaw; this.e.tele.push(v); return [f, v]; }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { if (w) this.owner.dropTele(this.e, w); }
  place(w, x, z, yaw) { const at = this.top(x, z, _w, 0.003); for (const m of w) { m.position.copy(at); m.rotation.y = yaw; } }
  circle(x, z, r) { return this.warn('dome', x, z, this.owner.flat, this.tele('circle'), _a.setScalar(r), _c.setScalar(r)); }
  quake(k, x = this.x, z = this.z) { const W = this.jungle.weave; W.pulse(this.home.x + x, this.home.z + z, k); }
  chips(x, z, n, speed = 0.5) { const p = this.spot(x, z, _b, 0.01); this.owner.fx.burst(p, LOOK.list('holdfast-chips', ['#4a4148', '#8b7d78', '#241d22']), n, 0.005, speed, p.y - 0.01); }
  // salt, out of its nose
  blows(n, hard = 0.3) { const M = this.model, N = M.noseWay; this.sound('holdfast-blow', min(1, n / 14)); _hot.set(LOOK.color('holdfast-salt', '#e6e2da')).multiplyScalar(0.35); for (let i = 0; i < n; i++) this.owner.fx.glow.emit(M.nose, _hot, 0.008, 0.03 + 0.02 * random(), 0.45 + 0.4 * random(), 0.16, _c.set(N.x * hard + (random() - 0.5) * 0.14, 0.05 + 0.09 * random(), N.z * hard + (random() - 0.5) * 0.14), -0.05); }
  struck(dmg, from, push, launch = 0.25) { const O = this.owner, P = this.P, c = _b.copy(P).setY(P.y + this.jelly.height * 0.5); this.hit(dmg, 'holdfast', from); _dir.copy(P).sub(from).setY(0); if (_dir.lengthSq() < 1e-6) _dir.set(sin(this.yaw), 0, cos(this.yaw)); if (push) bus.emit('knockback', { targetId: PLAYER, dir: _dir.clone().normalize(), force: push, launch }); O.fx.impact(c, this.color, 0.034, 14); }

  // Leap: a circle on you till it locks; it goes up off its back legs and comes down on it, forefeet first. Angry: again, from there
  leapStart(S) {
    const w = this.first(S), fly = flight(S, this.far), up = max(0.12, w - fly), T = w + this.settles(S);
    this.play('leap', T, { eye: [[0, 0]], crouch: [[0, 0], [up * 0.45, 0.85], [up - 0.05, 1], [up + 0.03, -0.3, 'out'], [w, 0], [w + 0.06, 1, 'out'], [T - 0.08, 0.3], [T, 0.1]], long: [[0, 0], [up * 0.5, -0.8], [up - 0.04, -1], [up + 0.08, 1.2, 'out'], [w, 0.4], [w + 0.07, -0.9, 'out'], [T, 0]], arch: [[0, 0], [up * 0.5, 0.7], [up - 0.03, 0.9], [up + 0.08, -0.7, 'out'], [w - 0.03, 0.3], [w + 0.08, 0.7], [T, 0]], shake: [[0, 0], [up * 0.35, 0.1], [up - 0.02, 0.85], [up + 0.02, 0], [w, 0], [w + 0.03, 0.4], [w + 0.2, 0]], crest: [[0, 0.75], [up * 0.5, 0.3], [up, 0.2], [up + 0.12, 1.1], [w + 0.1, 0.5], [T, 0.75]], hp: [[0, 0], [up * 0.5, 0.25], [up, 0.35], [w - 0.05, -0.3], [w + 0.08, 0.3], [T, 0]], reach: [[up, 0], [up + fly * 0.6, 1], [w + 0.1, 0.8], [w + 0.2, 0]], grip: [[0, 0], [up * 0.4, 0.9], [up, 1], [up + 0.05, 0], [w, 0.6], [w + 0.05, 1], [T, 0]], jaw: [[up, 0], [up + 0.15, 0.6], [w + 0.05, 0]], tail: [[0, 0], [up * 0.6, 0.35], [up, -0.3], [w, 0.2], [T, 0]], lift: [[0, 0], [up, 0.05], [w, 0.09], [w + 0.15, 0]], ahead: [[0, 0], [up * 0.5, -0.025], [up - 0.03, -0.035], [up, 0.02]], neck: [[up, 0], [up + 0.1, 0.25], [w, 0], [w + 0.08, -0.2], [T, 0]] });
    this.sound('holdfast-crouch', 0.7); this.when = { w, up }; this.aim = null; this.marks = [];
  }
  leap(S, you) {
    const t = this.t + TICK, { w, up } = this.when, lock = this.locks(S, w), A = this.aim ||= { x: 0, z: 0, tx: 0, tz: 0 };
    if (t < lock || !A.on) { A.on = true; this.takeAim(S); this.turnTo(you, 12, this.dt); if (!this.marks[0]) this.marks[0] = this.circle(A.cx, A.cz, S.radius); this.place(this.marks[0], A.cx, A.cz, 0); }
    return this.fly(S, up, w, this.more(S) ? 0 : S.settle);
  }
  // where a leap would come down (x, z), and the middle of its circle (cx, cz, how high)
  takeAim(S) {
    const A = this.aim, q = this.onTall(); if (q) { A.cx = q.x - this.home.x; A.cz = q.z - this.home.z; A.cy = q.y; const a = atan2(this.x - A.cx, this.z - A.cz); A.x = A.cx + sin(a) * 0.21; A.z = A.cz + cos(a) * 0.21; if (!this.clear(A.x, A.z, q)) this.nearest(A.x, A.z, A); return; }
    const d = min(this.far, S.reach), k = d / max(1e-6, this.far); this.nearest(this.x + (this.px - this.x) * k, this.z + (this.pz - this.z) * k, A); A.cx = A.x; A.cz = A.z; A.cy = this.spot(A.x, A.z, _a).y;
  }
  // off at `up`, down at `w`
  fly(S, up, w, settle) {
    const t = this.t + TICK, A = this.aim, W = this.marks[0], f = clamp((t - up) / (w - up), 0, 1); if (W) this.fill(W, t / w);
    if (this.now(up)) { A.x0 = this.x; A.z0 = this.z; A.y0 = this.ground(this.home.x + this.x, this.home.z + this.z); A.y1 = this.ground(this.home.x + A.x, this.home.z + A.z); A.d = hypot(A.x - this.x, A.z - this.z); A.yaw = A.d < 0.06 ? this.yaw : atan2(A.x - this.x, A.z - this.z); this.over = 0; this.sound('holdfast-leaps', 0.8); this.chips(this.x, this.z, 5); this.quake(0.5); this.smokes(6); }
    if (t >= up && A.d !== undefined && f < 1) { this.turnTo(A.yaw, 22, this.dt, 14); const h = 0.14 + 0.12 * A.d; this.x = mix(A.x0, A.x, f); this.z = mix(A.z0, A.z, f); this.hopY = max(0.01, (this.up = mix(A.y0, A.y1, f) + 4 * h * f * (1 - f)) - this.ground(this.home.x + this.x, this.home.z + this.z)); this.hopTilt = mix(0.6, -0.36, smooth(0, 1, f)) * smooth(0, 0.3, f); }
    else if (f >= 1) { this.hopY *= exp(-60 * this.dt); if (this.hopY < 0.002) this.hopY = 0; }
    if (this.now(w)) {
      this.x = A.x; this.z = A.z; this.hopY = 0; this.drop(W); this.marks[0] = null; const c = this.spot(A.cx, A.cz, new THREE.Vector3()); c.y = A.cy; this.sound('holdfast-lands', 1); juice.feel('impact-big'); if (blastHits(c, S.radius, this.P, this.jelly)) this.struck(S.dmg, c, S.knock);
      const C = this.stair.columnAt?.(c.x, c.z), O = this.owner; if (C) this.stone.crack(C.x, max(C.y, this.jungle.land.at(C.x, C.z)), C.z, HEX, S.crack); O.fx.impact(_w.copy(c).setY(c.y + 0.015), this.color, 0.045, 16); this.chips(A.cx, A.cz, 12, 0.7); this.ring(c, S.radius, 12); this.quake(1.6, A.cx, A.cz); this.wave.v += 9;
    }
    if (t < w + settle) return false; this.aim = null; this.hopY = 0; return this.move !== 'leap' || !this.goesOn(S, 'leap');
  }
  // what a blow throws out along the rock, as wide as it reached
  ring(c, r, n) { for (let i = 0, a0 = random() * TAU; i < n; i++) { const a = a0 + i / n * TAU; _w.set(c.x + sin(a) * r * 0.35, c.y + 0.012, c.z + cos(a) * r * 0.35); this.owner.fx.glow.emit(_w, _hot.copy(this.color), 0.016, 0.005, 0.22, 0.9, _c.set(sin(a) * r * 4.5, 0.12, cos(a) * r * 4.5), 0.6); } }
  smokes(n) { _hot.set(LOOK.color('holdfast-salt', '#e6e2da')).multiplyScalar(0.25); for (let i = 0; i < n; i++) this.owner.fx.glow.emit(this.spot(this.x, this.z, _b, 0.015), _hot, 0.02, 0.06, 0.5, 0.12, _c.set((random() - 0.5) * 0.3, 0.05, (random() - 0.5) * 0.3), 0); }

  // Butt: a lane at you till it locks, three nods, and down it. What stands taller than the rest stops it, and stuns it
  buttStart(S) {
    const w = this.w = this.first(S), K = { eye: [[0, 0]], hp: [[0, 0]], neck: [[0, 0]], crest: [[0, 0.75]], arch: [[0, 0]], crouch: [[0, 0]], puff: [[0, 0]], ahead: [[0, 0]], long: [[0, 0]], tail: [[0, 0]], grip: [[0, 0.2]] }; this.nods = (this.round ? [0.4] : [0.12, 0.36, 0.6]).map((k) => k * w);
    for (const [i, n] of this.nods.entries()) { K.hp.push([n - 0.05, 0.42], [n + 0.05, -0.5, 'in'], [n + 0.13, 0.05]); K.neck.push([n - 0.05, 0.4], [n + 0.05, -0.35, 'in'], [n + 0.13, 0.05]); K.arch.push([n - 0.04, -0.25], [n + 0.06, 0.3], [n + 0.14, 0]); K.crest.push([n, 0.7], [n + 0.05, 1.1, 'out'], [n + 0.13, 0.8]); K.tail.push([n + 0.05, i % 2 ? -0.35 : 0.35]); }
    K.hp.push([w - 0.05, -0.75], [9, -0.75]); K.neck.push([w - 0.05, -0.3]); K.crouch.push([w * 0.7, 0.1], [w - 0.04, 0.7]); K.ahead.push([w * 0.75, 0], [w - 0.03, -0.05], [w + 0.06, 0.01, 'out']); K.long.push([w * 0.75, 0], [w - 0.03, -1], [w + 0.08, 1.1, 'out'], [9, 1]); K.arch.push([w - 0.03, 0.8], [w + 0.08, -0.35, 'out'], [9, 0]); K.crouch.push([w + 0.08, 0.35]); K.grip.push([w - 0.05, 1], [w + 0.05, 0]); K.crest.push([w - 0.04, 0.35], [w + 0.1, 0.25]); K.tail.push([w, 0]);
    this.play('butt', 9, K); this.aim = null; this.ends = 0;
  }
  butt(S, you) {
    const t = this.t + TICK, w = this.w, A = this.aim ||= {}; for (const n of this.nods) if (this.now(n + 0.05)) { this.sound('holdfast-nods', 0.6); this.blows(2, 0.2); }
    if (t < this.locks(S, w) || !A.d) { const s = sin(you), c = cos(you), R = this.runway(s, c, S.length); A.yaw = you; A.d = R.d; A.stop = R.stop; A.x = this.x; A.z = this.z; this.turnTo(you, 14, this.dt); const L = max(0.2, R.d + NOSE); this.marks[0] ||= this.warn('lane', this.x, this.z, this.owner.stripGeo, this.tele('strip'), _a.set(S.width, 1, L), _c.set(S.width, S.height, L), you); this.place(this.marks[0], this.x, this.z, you); for (const m of this.marks[0]) m.scale.z = L; A.L = L; }
    else if (t < w) this.turnTo(A.yaw, 16, this.dt);
    if (t < w) { this.fill(this.marks[0], t / w); return false; }
    if (this.now(w)) { this.fill(this.marks[0], 1); this.yaw = A.yaw; this.sound('holdfast-charges', 1); this.chips(this.x, this.z, 6); this.quake(0.7); A.caught = false; A.gone = 0; juice.feel('hit'); }
    const dx = sin(A.yaw), dz = cos(A.yaw), was = A.gone ?? 0; if (!this.ends) {
      const v = S.speed * smooth(-0.05, 0.12, t - w), left = A.d - was, slow = A.stop ? 1 : clamp(left / 0.22, 0.2, 1); A.gone = min(A.d, was + v * slow * this.dt); this.x = A.x + dx * A.gone; this.z = A.z + dz * A.gone; if (!A.stop && left < 0.25 && !A.dug) { A.dug = true; this.dug(1); } if (!A.stop) this.braking = smooth(0.25, 0.05, left);
      if (!A.caught && laneHits(this.spot(this.x - dx * 0.05, this.z - dz * 0.05, _w), _dir.set(dx, 0, dz), NOSE + 0.05 + (A.gone - was), S.width, S.height, this.P, this.jelly)) { A.caught = true; this.struck(S.dmg, this.spot(this.x - dx * 0.1, this.z - dz * 0.1, new THREE.Vector3()), S.knock); }
      if (((A.gone / 0.09) | 0) !== ((was / 0.09) | 0)) { this.smokes(2); const p = this.model.nose; this.owner.fx.glow.emit(p, _hot.copy(this.color), 0.02, 0.005, 0.2, 0.7, _c.set(-dx * 0.3, 0.05, -dz * 0.3), 0.3); }
      if (A.gone >= A.d - 0.004) {
        this.ends = t; this.drop(this.marks[0]); this.marks[0] = null; if (A.stop) { this.daze = S.stun; this.sound('holdfast-stopped', 1); juice.feel('impact-big'); const q = A.stop, c = _w.set(q.x - dx * HEX, this.spot(this.x, this.z, _b).y + 0.05, q.z - dz * HEX); this.owner.fx.impact(c, this.color, 0.045, 18); this.chips(q.x - this.home.x - dx * HEX, q.z - this.home.z - dz * HEX, 14, 0.8); this.stone.crack(q.x, q.y, q.z, HEX, 3); this.quake(1.8); for (let i = 0; i < 5; i++) this.owner.fx.glow.emit(this.crestAt(2, _b), _hot.set('#ffe9b0'), 0.014, 0.004, 0.7, 0.9, _c.set((random() - 0.5) * 0.5, 0.25, (random() - 0.5) * 0.5), 0.6); return true; }
        // stopped by its claws, it settles
        const K = this.keys; for (const [q, v] of [['hp', 0], ['long', 0], ['neck', 0], ['crouch', 0.1], ['crest', 0.75]]) { const k = K[q]; while (k.length && k[k.length - 1][0] > t) k.pop(); k.push([t, this.base[q] - this.off[q]], [t + S.settle * 0.8, v]); }
      }
      return false;
    }
    this.braking = max(0, 1 - (t - this.ends) / 0.2); return this.over_(S, 'butt', t, this.ends);
  }

  // Sneeze: its head tips back and back, its throat fills; and out. Then what came down lies there, and burns
  sneezeStart(S) {
    const w = this.w = this.first(S), T = w + this.settles(S); this.play('sneeze', T, { eye: [[0, 0]], look: [[0, 1], [w * 0.6, 0.6]], hp: [[0, 0], [w * 0.5, 0.65], [w * 0.62, 0.55], [w - 0.07, 1], [w + 0.03, -0.42, 'in'], [w + 0.2, -0.3], [T, 0]], neck: [[0, 0], [w * 0.5, 0.45], [w - 0.07, 0.75], [w + 0.03, -0.45, 'in'], [T, 0]], puff: [[0, 0], [w * 0.5, 0.5], [w * 0.62, 0.42], [w - 0.05, 1.1], [w + 0.04, 0, 'in']], lids: [[0, 1], [w * 0.4, 0.6], [w - 0.1, 0.05], [w + 0.15, 0.05], [w + 0.3, 1]], jaw: [[0, 0], [w * 0.5, 0.12], [w - 0.05, 0.35], [w + 0.02, 1, 'in'], [w + 0.2, 0.7], [T, 0]], crouch: [[0, 0], [w * 0.6, 0.2], [w - 0.05, -0.2], [w + 0.04, 0.75, 'in'], [T, 0]], ahead: [[0, 0], [w - 0.06, -0.04], [w + 0.03, 0.045, 'in'], [T, 0]], arch: [[0, 0], [w * 0.5, 0.3], [w - 0.05, -0.8], [w + 0.05, 0.9, 'in'], [T, 0]], crest: [[0, 0.75], [w - 0.05, 1.15], [w + 0.06, 0.3, 'in'], [T, 0.75]], tail: [[0, 0], [w, 0.4], [w + 0.08, -0.5, 'out'], [T, 0]], lift: [[0, 0], [w, 0.03], [w + 0.05, 0.08, 'out'], [T, 0]], shake: [[w * 0.55, 0], [w - 0.05, 0.4], [w + 0.05, 0]], grip: [[0, 0.2], [w - 0.1, 1], [T, 0]] }); this.sound('holdfast-gathers', 0.8); this.aim = null;
  }
  sneeze(S, you) {
    const t = this.t + TICK, w = this.w, A = this.aim ||= {}; if (t < this.locks(S, w) || A.yaw === undefined) { A.yaw = you; this.turnTo(you, 14, this.dt); A.x = this.x + sin(you) * NOSE * 0.7; A.z = this.z + cos(you) * NOSE * 0.7; const n = S.length * Math.tan(S.half); this.marks[0] ||= this.warn('cone', A.x, A.z, this.wedge(S.half), this.tele('wedge', S.half), _a.set(S.length, 1, S.length), _c.set(n, n, S.length), you); this.place(this.marks[0], A.x, A.z, you); } else this.turnTo(A.yaw, 14, this.dt);
    if (this.marks[0] && t < w) { this.fill(this.marks[0], t / w); const M = this.model; if (random() < this.dt * 30) this.owner.fx.glow.emit(_b.copy(M.nose).addScaledVector(M.noseWay, 0.03), _hot.copy(this.color), 0.012, 0.003, 0.2, 0.6 * t / w, _c.copy(M.noseWay).multiplyScalar(-0.15), 0); }
    if (this.now(w)) {
      this.drop(this.marks[0]); this.marks[0] = null; const c = this.spot(A.x, A.z, new THREE.Vector3()), dx = sin(A.yaw), dz = cos(A.yaw), O = this.owner; this.sound('holdfast-sneezes', 1); juice.feel('impact'); this.tip.v -= 5; this.quake(1, A.x + dx * 0.5, A.z + dz * 0.5);
      if (this.level(c.y) && coneHits(c, _dir.set(dx, 0, dz), S.length, S.half, this.P, this.jelly)) this.struck(S.dmg, c, S.knock);
      const n = this.model.nose, pale = LOOK.color('holdfast-salt', '#e6e2da'); for (let i = 0; i < 60; i++) { const a = A.yaw + (random() * 2 - 1) * S.half * 0.9, v = S.length * (0.9 + 3.6 * random()), hot = i % 3 === 0; _hot.set(hot ? this.color : pale); if (!hot) _hot.multiplyScalar(0.55); O.fx.glow.emit(n, _hot, 0.016 + 0.014 * random(), hot ? 0.02 : 0.10 + 0.05 * random(), 0.26 + 0.22 * random(), hot ? 0.9 : 0.34, _c.set(sin(a) * v, 0.02 + 0.10 * random(), cos(a) * v), 0.5); } O.fx.burst(n, LOOK.list('holdfast-brine', ['#e6e2da', '#ffb39a']), 18, 0.005, 1.2, c.y);
      const s = this.salts.reduce((a, b) => (b.t > a.t ? b : a)); this.sweep(s); Object.assign(s, { t: 0, x: c.x, y: c.y, z: c.z, dx, dz, yaw: A.yaw, next: S.every, L: S.length, w: null });
    }
    return this.over_(S, 'sneeze', t, w);
  }
  // the salt it has sneezed: hot, on the rock, for salt= s. It burns whatever of you is down in it
  burns(dt, S) {
    const O = this.owner; this.crusts.tick(dt); for (const s of this.salts) {
      if (s.t > S.salt) { this.sweep(s); continue; } const was = s.t; s.t += dt; const left = clamp((S.salt - s.t) / 0.35, 0, 1);
      const w = s.w ||= this.crusts.lay(_w.set(s.x, s.y, s.z), s.L, s.yaw), cool = s.t / S.salt; w.userData.color.copy(this.color); w.userData.extra = 1 - 0.55 * cool * cool; w.userData.opacity = left * min(1, s.t * 10);
      for (let n = floor(s.t * 60) - floor(was * 60); n > 0; n--) { const d = s.L * sqrt(random()) * 0.98, a = s.yaw + (random() * 2 - 1) * S.half * 0.94, x = s.x + sin(a) * d, z = s.z + cos(a) * d; if (abs(this.jungle.land.at(x, z) - s.y) < DROP) O.fx.glow.emit(_b.set(x, this.jungle.land.at(x, z) + 0.006, z), n % 2 ? _hot.copy(this.color) : _hot.set('#ffd9c4'), 0.010, 0.003, 0.35, 0.55 * left, _c.set(0, 0.05 + 0.06 * random(), 0), -0.05); }
      if (s.t < s.next || s.t > S.salt) continue; s.next += S.every; const P = this.P, r = this.jelly.radius, low = P.y - this.jungle.land.at(P.x, P.z) < 0.03; if (low && this.level(s.y) && coneHits(_w.set(s.x, s.y, s.z), _dir.set(s.dx, 0, s.dz), s.L - r, S.half, P, this.jelly)) { this.hit(S.burn, 'holdfast', _w.clone()); this.sound('holdfast-burns', 0.6, P); O.fx.impact(_b.copy(P).setY(P.y + 0.03), this.color, 0.02, 6); }
    }
  }

  // Tail: dragged round to one side, held there, and through a half circle behind it, low. Its whole back goes with it
  tailStart(S) {
    const w = this.w = this.first(S), T = w + S.whip + this.settles(S), s = this.whip = this.round ? -this.whip : wrap(atan2(this.px - this.x, this.pz - this.z) - this.yaw - PI) > 0 ? -1 : 1, b = w + S.whip;
    this.play('tail', T, { look: [[0, 1], [w, 0.5]], eye: [[0, 1]], tail: [[0, 0], [w * 0.55, 0.9 * s], [w - 0.03, 1.5 * s], [w + S.whip * 0.8, -1.8 * s, 'in'], [b + 0.14, -0.7 * s, 'out'], [T, 0]], stiff: [[0, 0], [w * 0.4, 0.8], [w, 1], [b + 0.05, 1], [T, 0]], lift: [[0, 0], [w * 0.5, 0.004], [w - 0.03, 0.02], [w + S.whip * 0.5, 0.012], [T, 0]], sway: [[0, 0], [w - 0.03, 0.9 * s], [b, -1 * s, 'in'], [T, 0]], bend: [[0, 0], [w - 0.03, 0.6 * s], [w + S.whip * 0.8, -0.65 * s, 'in'], [b + 0.12, -0.4 * s, 'out'], [T, 0]], crouch: [[0, 0], [w * 0.6, 0.5], [w - 0.02, 0.7], [b, 0.2, 'out'], [T, 0]], roll: [[0, 0], [w - 0.03, 0.16 * s], [b, -0.2 * s, 'in'], [T, 0]], arch: [[0, 0], [w - 0.03, 0.4], [b, -0.4, 'in'], [T, 0]], crest: [[0, 0.75], [w, 0.4], [b, 1.1], [T, 0.75]], grip: [[0, 0.2], [w * 0.5, 1], [b, 1], [T, 0]], brace: [[0, 0], [w * 0.5, 0.6], [T, 0]], hp: [[0, 0], [w, -0.15], [b, 0.2], [T, 0]] });
    this.sound('holdfast-drags', 0.7); this.marks = [this.warn('half', this.x, this.z, this.wedge(PI / 2), this.tele('half', PI / 2, 'wedge'), _a.set(S.radius, 1, S.radius), _c.set(S.radius, S.height, S.radius), this.yaw + PI)]; this.aim = { x: this.x, z: this.z, yaw: this.yaw, was: null, got: -PI / 2, caught: false };
  }
  tail(S) {
    const t = this.t + TICK, w = this.w, A = this.aim, s = this.whip; this.yaw = A.yaw + s * (t < w ? -0.55 * smooth(w * 0.35, w - 0.04, t) : -0.55 + 1.35 * smooth(w, w + S.whip, t) - 0.8 * smooth(w + S.whip + 0.05, this.secs, t));      // (all of it goes: wound up one way, thrown round the other)
    if (this.marks[0]) this.fill(this.marks[0], t / w); if (this.now(w)) { this.sound('holdfast-whips', 1); this.quake(0.8); juice.feel('impact'); }
    if (t >= w && t < w + S.whip + 2 * this.dt) {      // the bearing the tip of its tail has got to: it starts out on side `s` (its left if +) and goes round behind it, and it hits only where it is
      const T = this.model.tip, tip = s * wrap(atan2(T.x - this.home.x - A.x, T.z - this.home.z - A.z) - A.yaw - PI); A.got = clamp(max(A.got, tip), -PI / 2, PI / 2); const at = A.yaw + PI + s * A.got, was = A.was ?? at, c = this.spot(A.x, A.z, _w); A.was = at; 
      if (!A.caught && this.level(c.y) && arcHits(c, 0.05, S.radius, was, at, S.height, this.P, this.jelly)) { A.caught = true; this.struck(S.dmg, c.clone(), S.knock, 0.5); }
      for (let i = 0; i < 5; i++) { const r = S.radius * (0.55 + 0.42 * random()), a = mix(was, at, random()); this.owner.fx.glow.emit(this.spot(A.x + sin(a) * r, A.z + cos(a) * r, _b, 0.02), _hot.copy(this.color), 0.022, 0.006, 0.2, 0.8, _c.set(0, 0.04, 0), 0.2); } this.chips(A.x + sin(at) * S.radius * 0.8, A.z + cos(at) * S.radius * 0.8, 2, 0.4);
    }
    if (this.now(w + S.whip)) { this.drop(this.marks[0]); this.marks[0] = null; }
    return t >= this.secs && !this.goesOn(S, 'tail');
  }

  // Bite: back on its haunches, its mouth open wide; and all of it goes into the snap. A wedge ahead of it, short
  biteStart(S) {
    const w = this.w = this.first(S), T = w + this.settles(S), s = this.side; this.play('bite', T, { eye: [[0, 0]], look: [[0, 1], [w * 0.7, 0.5]], ahead: [[0, 0], [w * 0.6, -0.040], [w - 0.07, -0.052], [w, 0.085, 'in'], [w + 0.10, 0.060, 'out'], [T, 0]], neck: [[0, 0], [w * 0.6, 0.55], [w - 0.07, 0.70], [w, -0.25, 'in'], [w + 0.12, 0.05], [T, 0]], hp: [[0, 0], [w * 0.6, -0.10], [w - 0.07, 0.10], [w - 0.01, -0.12, 'in'], [w + 0.10, -0.30], [T, 0]], jaw: [[0, 0.1], [w * 0.55, 0.75], [w - 0.05, 1.25], [w + 0.015, 0, 'in'], [w + 0.18, 0.05], [T, 0.15]], htilt: [[0, 0], [w * 0.7, 0.30 * s], [w, -0.15 * s, 'in'], [w + 0.09, -0.45 * s, 'out'], [w + 0.18, 0.35 * s], [T, 0]], hyaw: [[w, 0], [w + 0.08, -0.35 * s, 'out'], [w + 0.17, 0.30 * s], [T, 0]], crouch: [[0, 0], [w * 0.7, 0.55], [w - 0.06, 0.65], [w, -0.10, 'in'], [w + 0.1, 0.5, 'out'], [T, 0]], arch: [[0, 0], [w * 0.7, 0.75], [w, -0.75, 'in'], [w + 0.12, 0.35, 'out'], [T, 0]], long: [[0, 0], [w * 0.7, -0.9], [w, 1.1, 'in'], [T, 0]], crest: [[0, 0.75], [w * 0.6, 1.25], [w, 0.35, 'in'], [w + 0.15, 1], [T, 0.75]], shake: [[w * 0.5, 0], [w - 0.07, 0.45], [w - 0.02, 0], [w + 0.02, 0.5], [w + 0.2, 0]], grip: [[0, 0.2], [w * 0.7, 1], [w + 0.1, 1], [T, 0]], brace: [[0, 0], [w * 0.7, 0.3], [w, 1, 'in'], [T, 0]], tail: [[0, 0], [w * 0.7, 0.7 * s], [w + 0.03, -0.8 * s, 'out'], [T, 0]], lift: [[0, 0], [w - 0.06, 0.05], [w + 0.1, 0.02], [T, 0]], puff: [[0, 0], [w - 0.08, 0.6], [w, 0, 'in']] }); this.sound('holdfast-snarls', 1); this.aim = null;
  }
  bite(S, you) {
    const t = this.t + TICK, w = this.w, A = this.aim ||= {}; if (t < this.locks(S, w) || A.yaw === undefined) { A.yaw = you; this.turnTo(you, 16, this.dt, 12); A.x = this.x; A.z = this.z; const n = S.length * sin(S.half); this.marks[0] ||= this.warn('cone', A.x, A.z, this.wedge(S.half), this.tele('bite', S.half, 'wedge'), _a.set(S.length, 1, S.length), _c.set(n, n, S.length), you); this.place(this.marks[0], A.x, A.z, you); } else this.turnTo(A.yaw, 16, this.dt);
    if (this.marks[0] && t < w) this.fill(this.marks[0], t / w);
    if (this.now(w)) {
      this.drop(this.marks[0]); this.marks[0] = null; const c = this.spot(A.x, A.z, new THREE.Vector3()), dx = sin(A.yaw), dz = cos(A.yaw), O = this.owner; this.sound('holdfast-bites', 1); juice.feel('impact'); this.quake(0.8, A.x + dx * 0.25, A.z + dz * 0.25);
      if (this.level(c.y) && coneHits(c, _dir.set(dx, 0, dz), S.length, S.half, this.P, this.jelly)) this.struck(S.dmg, c, S.knock);
      const n = this.model.nose; O.fx.impact(_w.copy(n), this.color, 0.03, 10); for (let i = 0; i < 14; i++) { const a = A.yaw + (random() * 2 - 1) * S.half, v = 0.5 + 1.1 * random(); O.fx.glow.emit(n, i % 3 ? _hot.set(LOOK.color('holdfast-salt', '#e6e2da')).multiplyScalar(0.6) : _hot.copy(this.color), 0.010, 0.003, 0.25, 0.8, _c.set(sin(a) * v, 0.1 + 0.3 * random(), cos(a) * v), 1.2); }
    }
    return this.over_(S, 'bite', t, w);
  }

  // The Hold: it digs in, and what it has kept comes back up out of the rock it was dealt from, in the order it was dealt
  holdStart(S) {
    const P = this.pays = []; for (let i = 0; i < this.full; i++) { const k = this.kept[i], p = P.find((q) => hypot(q.x - k.x, q.z - k.z) < S.same); if (p) { p.n++; p.x += (k.x - p.x) / p.n; p.z += (k.z - p.z) / p.n; } else P.push({ x: k.x, z: k.z, n: 1 }); }
    while (P.length > S.circles) { let a = 0, near = 9; for (let i = 1; i < P.length; i++) { const d = hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z); if (d < near) { near = d; a = i; } } const q = P[a - 1], b = P[a], n = q.n + b.n; q.x = (q.x * q.n + b.x * b.n) / n; q.z = (q.z * q.n + b.z * b.n) / n; q.n = n; P.splice(a, 1); }      // (more places than it has circles for: the two nearest in a row are one)
    P.forEach((p, i) => { p.from = i * S.every; p.at = p.from + S.windup; p.r = min(S.widest, S.radius * sqrt(p.n)); p.dmg = min(S.most, S.dmg + S.more * (p.n - 1)); p.w = null; }); this.had = max(1, this.full); this.gave = 0; const end = (P.length ? P[P.length - 1].at : S.windup) + 0.3;
    const K = { eye: [[0, 0]], look: [[0, 1], [0.4, 0.5]], crouch: [[0, 0], [0.12, -0.25, 'out'], [0.32, 1, 'in'], [end, 0.85]], grip: [[0, 0], [0.2, 0], [0.32, 1, 'in'], [end, 1]], brace: [[0, 0], [0.32, 1, 'in'], [end, 1]], crest: [[0, 0.75], [0.15, 0.4], [0.36, 1.25, 'out'], [end, 1.1]], hp: [[0, 0], [0.15, 0.45], [0.34, -0.3, 'in'], [S.windup - 0.1, -0.4]], lids: [[0, 1], [0.35, 0.6]], jaw: [[0, 0], [0.4, 0.2]], arch: [[0, 0], [0.14, -0.4], [0.36, 0.7, 'in']], shake: [[0.3, 0], [0.36, 0.7], [0.55, 0.15], [S.windup - 0.1, 0.6]], stiff: [[0, 0], [0.4, 0.7]], tail: [[0, 0], [0.4, 0.3]], ahead: [[0, 0]] };
    for (const [i, p] of P.entries()) { const h = p.at, l = i === P.length - 1 ? 1.4 : 1; K.arch.push([h - 0.07, 0.75], [h, -0.35 * l, 'out'], [h + 0.12, 0.6]); K.hp.push([h - 0.07, -0.45], [h, 0.1, 'out'], [h + 0.12, -0.35]); K.ahead.push([h - 0.06, -0.01], [h, 0.016, 'out'], [h + 0.12, -0.005]); }
    this.play('hold', end, K); this.sound('holdfast-full', 0.5);
  }
  hold(S) {
    const t = this.t, lit = this.model.lit; this.heat = smooth(0.1, S.windup, t); if (this.now(0.32)) { this.sound('holdfast-digs', 1); juice.feel('impact'); this.dug(1); this.chips(this.x, this.z, 8); this.quake(1.2); }
    this.pays.forEach((p, i) => {
      if (this.now(p.from) || !i && t === this.dt && !p.w) p.w = this.circle(p.x, p.z, p.r); if (p.w) this.fill(p.w, (t - p.from) / S.windup); if (!p.w || t < p.at - 1e-7) return;
      this.drop(p.w); p.w = null; const c = this.top(p.x, p.z, new THREE.Vector3()), O = this.owner; this.gave += p.n; for (let k = SPINES - 1, on = round((1 - this.gave / this.had) * SPINES); k >= 0; k--) lit[k] = k < on ? 1 : 0; this.paid++;
      if (blastHits(c, p.r, this.P, this.jelly)) this.struck(p.dmg, c, S.knock, S.launch); this.stone.spike(c.x, c.y, c.z, p.r); this.sound('holdfast-pays', min(1, 0.45 + p.n * 0.08), c); juice.feel(p.n > 3 ? 'impact-big' : 'impact'); O.fx.impact(_w.copy(c).setY(c.y + 0.02), this.color, 0.03 + p.r * 0.06, 12); this.chips(p.x, p.z, min(16, 4 + p.n), 0.6); this.ring(c, p.r, 8 + min(8, p.n)); this.quake(0.7 + 0.1 * p.n, p.x, p.z); this.owner.fx.glow.emit(this.crestAt(clamp(round((1 - this.gave / this.had) * SPINES), 0, SPINES - 1), _b), this.color, 0.05, 0.01, 0.3, 0.9, _c.set(0, 0.15, 0), 0);
    });
    return t >= this.secs;
  }

  // Climb: over the nearest edge and gone; its claws on the columns, along to the edge nearest you; and up over that, claws first, and at you from there
  climbStart(S) {
    const near = (x, z) => (E) => -hypot(E.x - x, E.z - z), A = this.edgeBy(near(this.x, this.z)), B = this.edgeBy((E) => near(this.px, this.pz)(E) - (hypot(E.x - A.x, E.z - A.z) < 0.35 ? 0.6 : 0)); const sx = A.x - A.nx * 0.16, sz = A.z - A.nz * 0.16, d = hypot(sx - this.x, sz - this.z), run = max(0.2, d / S.run), over = run + 0.42;
    this.when = { run, over, up: over + S.under, w: over + S.under + S.windup }; this.A = A; this.B = B; this.aim = { x0: this.x, z0: this.z, sx, sz, d }; const { up, w } = this.when, T = w + S.settle, fly = flight(S, hypot(B.x - this.px, B.z - this.pz)), off = w - fly; this.when.off = off;
    this.play('climb', T, { eye: [[0, 0]], look: [[0, 0], [up, 0], [up + 0.3, 1]], hp: [[0, 0.1], [run, -0.2], [up, 0], [off, 0], [w - 0.05, -0.3], [w + 0.08, 0.3], [T, 0]], crest: [[0, 0.3], [up, 0.2], [up + 0.35, 0.9], [off, 0.3], [off + 0.1, 1.1], [T, 0.75]], long: [[0, 0.8], [run, 0.5], [up, 0], [off - 0.04, -0.6], [off + 0.08, 1.2, 'out'], [w, 0.4], [w + 0.07, -0.9, 'out'], [T, 0]], arch: [[up, 0], [off + 0.08, -0.7], [w + 0.08, 0.7], [T, 0]], reach: [[off, 0], [off + fly * 0.6, 1], [w + 0.1, 0.8], [w + 0.2, 0]], crouch: [[0, 0.2], [off, 0.1], [w, 0], [w + 0.06, 1, 'out'], [T, 0.1]], shake: [[up + 0.4, 0], [off - 0.02, 0.6], [off + 0.02, 0]], jaw: [[off, 0], [off + 0.15, 0.6], [w + 0.05, 0]], grip: [[0, 0]], lift: [[off, 0], [w, 0.09], [w + 0.15, 0]] }); this.sound('holdfast-scurry', 1);
  }
  climb(S, you) {
    const t = this.t + TICK, { run, over, up, w, off } = this.when, A = this.aim, M = this.model;
    if (t < run) { const k = smooth(0, 1, t / run) * 0.35 + 0.65 * (t / run); this.x = mix(A.x0, A.sx, k); this.z = mix(A.z0, A.sz, k); this.turnTo(A.d > 0.1 ? atan2(A.sx - A.x0, A.sz - A.z0) : atan2(this.A.nx, this.A.nz), 16, this.dt, 14); if (t > run - 0.12) this.turnTo(atan2(this.A.nx, this.A.nz), 22, this.dt, 16); return false; }
    if (t < up) {      // over, head first, and down out of sight
      if (this.now(run)) { this.hang(this.A, 1); this.sound('holdfast-climbs', 0.8); this.chips(this.x, this.z, 5); } const u = clamp((t - run) / (over - run), 0, 1); this.over = smooth(0, 0.25, u); this.s = mix(-0.16, 0.62 * SIZE, u * u * (1.6 - 0.6 * u)); this.yaw = atan2(this.A.nx, this.A.nz); const k = min(0.05, max(0, this.s)); this.x = this.A.x + this.A.nx * (min(0, this.s) + k); this.z = this.A.z + this.A.nz * (min(0, this.s) + k); this.away = t > over;
      if (t > over) { const v = (t - over) / S.under; this.x = mix(this.A.x, this.B.x, v); this.z = mix(this.A.z, this.B.z, v); if (floor(v * 5) !== floor((v - this.dt / S.under) * 5)) this.sound('holdfast-climbs', 0.5, this.spot(this.x, this.z, _w)); } return false;
    }
    if (this.over && t < off) {      // up over the edge by its claws, its eyes, its shoulders; and there it hangs, gathering itself
      if (this.now(up)) { this.hang(this.B, -1); this.away = false; this.yaw = atan2(-this.B.nx, -this.B.nz); this.over = 1; this.s = 0.4 * SIZE; this.x = this.B.x; this.z = this.B.z; this.putDown(); this.sound('holdfast-climbs', 1); this.aim = { x: 0, z: 0 }; }
      const u = (t - up) / (off - up); this.s = mix(0.36 * SIZE, -0.04, smooth(0, 0.55, u)) - 0.02 * smooth(0.8, 1, u); this.x = this.B.x + this.B.nx * clamp(this.s, -0.1, 0.05); this.z = this.B.z + this.B.nz * clamp(this.s, -0.1, 0.05); if (this.now(up + 0.22)) { this.chips(this.B.x, this.B.z, 7); this.sound('holdfast-claws', 1); }
      if (this.washed()) { this.wash(S); return true; }
      if (t < up + S.windup * S.lock || !this.aim.on) { this.aim.on = true; this.takeAim(S); this.marks[0] ||= this.circle(this.aim.cx, this.aim.cz, S.radius); this.place(this.marks[0], this.aim.cx, this.aim.cz, 0); }
      this.fill(this.marks[0], (t - up) / S.windup); return false;
    }
    if (this.now(off)) { this.x = this.B.x - this.B.nx * 0.06; this.z = this.B.z - this.B.nz * 0.06; }
    const W = this.marks[0], done = this.fly(S, off, w, S.settle); if (!done && t < off + 0.12) { const E = this.B; this.over = 1 - (t - off) / 0.12; M.rim({ x: this.home.x + E.x + this.x - A.x0, z: this.home.z + E.z + this.z - A.z0, y: E.y + (this.up ?? A.y0) - A.y0 }); } else this.over = 0;      // (what it hung in goes with it as it lets go)
    if (W && this.marks[0]) this.fill(W, (t - up) / S.windup); return done;
  }
  // onto an edge: way 1 going down it, -1 coming up
  hang(E, way) { this.model.rim({ x: this.home.x + E.x, z: this.home.z + E.z, nx: E.nx, nz: E.nz, y: E.y, way }); }
  // put its body down where it is now, all at once: no one saw it get there
  putDown() { this.model.stands({ ...this.pose, x: this.x, z: this.z, y: this.hopY, yaw: this.yaw, over: this.over, s: this.s }); this.model.reset(); this.ox = this.x; this.oz = this.z; }
  // the long wave has the foot of the rock it hangs from
  washed() { const E = this.B, W = this.jungle.swell; return W && W.uniforms.uLong.value.y > 0 && [0.3, 0.6, 0.9].some((d) => W.longAt(this.home.x + E.x + E.nx * d, this.home.z + E.z + E.nz * d) > 0.035); }
  wash(S) { const E = this.B; this.drop(this.marks[0]); this.marks = []; this.daze = S.stun; this.over = 0; this.x = E.x - E.nx * INLAND; this.z = E.z - E.nz * INLAND; this.yaw = atan2(-E.nx, -E.nz); this.putDown(); this.tip.v += 12; this.lean.v += 10 * this.side; this.sound('holdfast-stopped', 0.8); juice.feel('impact-big'); const p = this.spot(E.x + E.nx * 0.03, E.z + E.nz * 0.03, _b, 0.03); p.y = E.y + 0.02; this.owner.fx.burst(p, LOOK.list('holdfast-spray', ['#dff1f4', '#a9d5de', '#ffffff']), 26, 0.007, 1, E.y); }

  // ---- beaten: it isn't broken, it's well
  beaten() { this.marks = []; this.aim = null; this.daze = 0; for (const s of this.salts) { s.t = 9; this.sweep(s); } this.keeping = false; this.healed = true; this.show = 1; this.heat = 0; this.run.on = false; if (this.over || this.away) { this.over = 0; this.away = false; const E = this.B; this.x = E.x - E.nx * INLAND; this.z = E.z - E.nz * INLAND; this.putDown(); } this.hopTilt = 0; this.rage0 = this.rage; this.fell = this.hopY; this.play('heal', HEAL.secs, HEAL.keys); this.sound('holdfast-lets-go', 1);
    for (let i = 0; i < SPINES; i += 2) { this.model.lit[i] = this.model.lit[i + 1] = 0; this.owner?.fx.glow.emit(this.crestAt(i, _b), _hot.set(LOOK.color('holdfast-rose', '#c44a4e')), 0.02, 0.006, 1.2 + random(), 0.7, _c.set((random() - 0.5) * 0.1, 0.18 + 0.15 * random(), (random() - 0.5) * 0.1), -0.05); } }
  // for the rest of the run (elites.js decor): it lives here (holdfast-life.js)
  after(dt, P, quiet) {
    const you = this.sense(dt, P, quiet), yaw0 = this.yaw; this.jelly ||= { height: 0.1, radius: 0.04 };
    if (this.move === 'heal') {
      this.hopY = max(0, (this.fell -= dt * 0.9)); const u = clamp((this.t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]), 0, 1); this.line = u > 0 ? mix(-0.02, 1.15, u) : -1; this.rage = max(0, this.rage - dt); this.old = max(0, this.old - dt); if (this.now(0.05) && this.peel < 0) this.peel = 0; HEAL.lets.forEach((at, i) => { if (this.now(at)) { this.sound('holdfast-claws', 0.35); this.chips(this.model.feet[i].x * SIZE, this.model.feet[i].z * SIZE, 2, 0.2); } });
      if (this.now(HEAL.rise[1])) this.quake(1.6); if (this.t >= HEAL.rise[1]) { this.sick = 0; this.line = -1; this.rage = 0; this.hope = 1; } if (this.now(HEAL.call)) { this.sound('holdfast-well', 1); this.blows(6); } if (this.t > HEAL.up) this.turnTo(you, 3, dt, 2); if (this.t >= HEAL.secs) { this.show = 0; this.life.start(); }
    } else this.life.update(dt, you);
    this.runs(dt); this.idles(dt); this.going(dt, yaw0); this.stone.update(); this.draw(dt, you);
  }

  // ---- what it does whatever it is doing: it blinks, slowly; changes the eye it looks with; and smokes a little salt
  idles(dt) {
    const c = this.clock, M = this.model; if (c > this.blinkAt) { this.blink = 0; this.blinkAt = c + 2.2 + 3 * random(); } if (this.blink < 1) this.blink += dt / 0.42;
    if (c > this.sideAt && this.move === 'stand' && !this.turning_) { this.side = -this.side; this.sideAt = c + 1.1 + 1.1 * random(); } if (this.peel >= 0 && this.peel < 2.5) { this.peel += dt * 0.9; if (this.peel > 2.2) this.old = 0; }
    if (this.near && !this.healed && !this.quiet && (this.smoke -= dt) < 0) { this.smoke = 0.35 + 0.5 * random(); _hot.set(LOOK.color('holdfast-salt', '#e6e2da')).multiplyScalar(0.3); this.owner.fx.glow.emit(M.nose, _hot, 0.006, 0.024, 0.9, 0.1, _c.set(M.noseWay.x * 0.05, 0.05, M.noseWay.z * 0.05), -0.04); }
    if (M.steps !== this.steps) { this.steps = M.steps; if (this.near && hypot(this.gx, this.gz) > 0.05) this.sound('holdfast-step', min(1, 0.2 + hypot(this.gx, this.gz) * 0.5), M.stepAt); }
  }
  // what its shaders are told
  tell() { const M = this.model; M.sick = this.sick; M.line = this.line; M.hope = this.hope; M.rage = this.rage; M.heat = this.heat; M.old = this.old; M.peel = this.peel; }
  // ---- what it's doing now, onto the model
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, e = this.e, M = this.model, calm = this.quiet ? 0 : 1, w = 3 / this.fade, ease = exp(-w * dt), c = this.clock; if (this.tailing && t >= this.tailing.secs) { this.tailing = null; this.cut = true; } const L = this.tailing;
    for (const q of CH) { const k = L ? L.K[q] : K[q], v = k ? flow(k, L ? L.t + t : t) : STAND[q], was = B[q]; if (this.cut) { this.off[q] = was - v; this.offV[q] = clamp(this.rate[q], -6, 6); } const d = this.off[q], u = this.offV[q] + w * d; this.off[q] = (d + u * dt) * ease; this.offV[q] = (this.offV[q] - w * u * dt) * ease; O[q] = B[q] = v + this.off[q]; if (dt > 0) this.rate[q] = (B[q] - was) / dt; } this.cut = false;
    const h = min(dt, 0.1), pop = e?.dead ? 0 : e?.hitPop || 0, struck = pop > this.pop + 0.05; if (struck) { const k = min(1, (c - this.ouch) / 0.45) * (e.state === 'windup' ? 0.4 : 1), s = e.flinchSide || 1; this.ouch = c; this.tip.v += 3.2 * k; this.lean.v += 3.4 * s * k; this.wave.v += 9 * k; this.toss.v += 6 * s * k; if (this.hurtAt < c - 0.3) { this.hurtAt = c; this.sound('holdfast-hurt', 0.6); this.blink = min(this.blink ?? 1, 0.2); } } this.pop = pop;
    // its weight: its nose comes up as it sets off and goes down as it stops, it leans into a turn, and a hit goes through it
    O.pitch += (swing(this.tip, clamp(this.gaining * 0.018, -0.2, 0.2), 14, 0.36, h) + this.hopTilt) * calm + this.hopTilt * (1 - calm); O.roll += swing(this.lean, clamp(this.turning * -0.035, -0.18, 0.18), 13, 0.4, h) * calm; O.arch += swing(this.wave, 0, 14, 0.28, h) * calm * 0.9; O.htilt += swing(this.toss, 0, 13, 0.3, h) * calm * 0.6; O.y += this.hopY;
    const fast = clamp(hypot(this.gx, this.gz) / 0.9, 0, 1), br = (this.braking || 0) * calm; if (!this.hopY && !this.over) { O.long += 0.6 * fast * (1 - br); O.crouch += 0.18 * fast + 0.35 * br; O.brace = max(O.brace, br); O.grip = max(O.grip, br); O.sway += 0.5 * fast * sin(c * 24) * calm; O.crest -= 0.3 * fast; O.arch += 0.35 * br;
      // it goes as a lizard goes, its whole back swinging from side to side over its steps, its head low and held against that
      this.gone += hypot(this.gx, this.gz) * dt; const w = smooth(0.03, 0.16, hypot(this.gx, this.gz)) * (1 - 0.6 * fast) * calm, q = this.gone / 0.036; O.bend += 0.30 * w * sin(q); O.sway += 0.55 * w * sin(q + 1.1); O.roll += 0.07 * w * sin(q + 0.5); O.nyaw -= 0.20 * w * sin(q + 0.35); O.aside += 0.006 * w * sin(q + 0.8); O.crouch += 0.22 * w; O.hp -= 0.10 * w; O.y += 0; }
    O.crouch += O.breath * 0.10 * sin(c * 9) * calm; O.puff += O.breath * (0.25 + 0.25 * sin(c * 9 + 0.6)) * calm; if (this.move === 'stand') {      // never quite still: its weight goes from side to side, it breathes through its teeth, its crest shivers up and its tail lashes
      const a = sin(c * 1.27), b = sin(c * 0.83 + 1.3), g = max(0, sin(c * 2.3)), snarl = smooth(0.55, 0.95, sin(c * 0.9 + 0.4 * b)), mad = this.rage; O.puff += 0.18 * g * calm; O.crouch += (0.10 + 0.10 * a + 0.05 * g) * calm; O.roll += 0.045 * b * calm; O.aside += 0.007 * b * calm; O.ahead += 0.010 * a * calm; O.neck += 0.10 * sin(c * 1.27 - 0.7) * calm; O.hp += (-0.08 + 0.09 * sin(c * 1.27 - 1.2)) * calm; O.htilt += 0.10 * sin(c * 0.61) * calm;
      O.jaw += (0.10 + 0.05 * g + 0.45 * snarl + 0.12 * mad) * calm; O.crest += (0.12 * snarl + 0.05 * sin(c * 2.3 - 0.8) + 0.12 * mad) * calm; O.shake += (0.10 * snarl + 0.05 * mad) * calm; O.tail += (0.75 * sin(c * 1.5) * (0.6 + 0.4 * b) + 0.25 * sin(c * 3.7) * mad) * calm; O.stiff += 0.18 * calm; O.lift += 0.018 * (0.5 + 0.5 * sin(c * 1.5 + 0.9)) * calm; if (snarl > 0.5 && !this.snarled) { this.sound('holdfast-snarls', 0.5 + 0.5 * mad); this.snarled = true; } if (snarl < 0.1) this.snarled = false;
    }
    if (this.blink < 1) O.lids *= 1 - sin(PI * this.blink);
    // it looks at you with the side of its head; its face to you when it means it. The rest of the way its neck turns too
    const want = clamp(wrap(toward - this.yaw - this.side * 1.05 * clamp(O.eye, 0, 1)), -1.5, 1.5) * O.look; this.gaze += (want - this.gaze) * (1 - exp(-15 * dt)); O.nyaw += this.gaze * 0.45; O.hyaw += this.gaze * 0.55; O.htilt += 0.10 * this.side * O.eye * O.look;
    O.x = this.x + (sin(this.yaw) * O.ahead + cos(this.yaw) * O.aside) * SIZE; O.z = this.z + (cos(this.yaw) * O.ahead - sin(this.yaw) * O.aside) * SIZE; O.yaw = this.yaw; O.over = this.over; O.s = this.s; if (this.hopY > 0.01 && this.up !== null) { O.y += max(0.01, this.up - this.ground(this.home.x + O.x, this.home.z + O.z)) - this.hopY; O.air = 1; } this.up = null; M.stands(O);
    this.tell(); M.uniforms.uFlash.value = pop * LOOK.num('holdfast-flash', 0.14); M.wet = this.wet; M.skin.visible = !this.away; if (e?.bar && !e.dead) e.bar.visible = !this.away;
    this.owed += dt; if (this.far > 2.8 && e?.state !== 'windup' && ++this.skip % 4) return; M.update(this.owed); this.owed = 0; if (this.away) M.shade.visible = false;
  }
}
