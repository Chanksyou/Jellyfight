// The Saltwright's fight: the Paleshore's mason (its body: src/saltwright-model.js; its numbers: content/elites.kdl; the
// plates it kicks up: src/saltwright-plates.js; once it is well: src/saltwright-life.js).
//
// A smasher mantis shrimp that was meant to keep the cracks in the salt open, and was told to shut every one. It has knocked
// salt into them for an age, and salt has grown over it. You light the cracks wherever you step: you undo its work.
// Everything it hits, it hits again. What it does depends on where you are (`pick`), and every third time it means it:
//   answer close: it raps on the salt, one fist and then the other, in a rhythm: harmless, so listen. Then the salt answers: every crack in
//          its ground bursts, low, in that same rhythm, once for each knock. Hop it back. Two cracks are always further apart than any jump is long
//   lift   further off: it pounds with both fists, light runs through the cracks to the plate you stand on, and that plate is
//          kicked up into the air. The Warning is the plate. Then the next one you're on
//   twice  every third: one circle on you. It darts in and hits it, and hits the same spot again, harder and wider: don't step
//          back in. The second blow drives its hammer into the salt, where it stays stuck for stuck= s. Your moment to hit it
// Under angry= of its Health it rears up, throws its arms wide to show the eyes painted on them, and the salt breaks off its
// back. From then on there is more of everything: one knock more, as the salt is answering already; two plates go up; it goes for
// two places before a hammer sticks. Beaten, it heals, and lives on its high ground, opening cracks (saltwright-life.js).
//
// Every move is a set of `keys` (channel: [[time, value, ease], …], times in s) read over STAND (`flow`: it passes through a key on
// its way without stopping at it). A move takes over from the last one at the speed that one left it with, so nothing jerks between
// two (`draw`). Its six feet step by themselves, three at a time, back to front (`walk`), and its body rides on them; what its weight
// does by itself is springs in `draw`: it tips as it speeds up and brakes, a wave runs down its back when its front comes up or
// down, and a hit rocks it. An attack is one line through its whole body: gathered, drawn back, let go from its hips, thrown back.
import * as THREE from 'three';
import { SaltwrightModel, REST, STANCE, STANDING, FRONT, REACH, swing } from './saltwright-model.js';
import { Plates } from './saltwright-plates.js';
import { smooth } from './barrowback-model.js';
import { read } from './barrowback.js';
import { CHIP, PUFF } from './spray.js';
import { TeleMaterial, hostile, blastHits } from './vfx.js';
import { bus, PLAYER } from './events.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { IS_TOUCH } from './touch.js';
import { Life } from './saltwright-life.js';
import { onBeat } from './on-beat.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, abs, PI, max, min, exp, round } = Math;
const clamp = THREE.MathUtils.clamp, mix = THREE.MathUtils.lerp, wrap = (a) => atan2(sin(a), cos(a));
export const STAND = { ...REST, ahead: 0, aside: 0, look: 1 }, CH = Object.keys(STAND);   // ahead, aside: its body off its feet; look: how much its head follows you
const ROAM = 0.5, DART = 0.62, STROLL = 0.17, TURN = 2.4, STEP = 0.07;    // how far from its spot it walks, and darts (m); how fast it walks (m/s) and turns (rad/s); the most the ground may rise or fall under it (m)
const LAND = REACH * 0.93, ARMS = ['cl', 'cr'], SETS = [[0, 3, 4], [1, 2, 5]];   // how far ahead of its middle a hammer comes down; the feet that step together
const STAMP = 0.1;                                                      // how long before its fists its tail comes down (s)
const SPOKES = 64, RINGS = 16;                                          // `answer`: how finely the edge of its ground is followed, and the bumps inside it
const SPRINGS = ['jig', 'tip', 'lean', 'wave', 'reared', 'sway', 'turn', 'perk', 'bob'];   // its weight: squashed, nose up, leaning, its back humped, its front coming after, its back swung aside, its front turned, its eyes, its height
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _s = new THREE.Vector3(), _w = new THREE.Vector3(), _dir = new THREE.Vector3(), _hot = new THREE.Color();

// keys at t. One with a named ease is reached as barrowback's `read` does it; between the others it never stops at a key that lies on its way
export function flow(K, t) {
  let i = 1; while (i < K.length && t > K[i][0]) i++; if (t <= K[0][0] || i === K.length || K[i][2]) return read(K, t);
  const rate = (j) => (j > 0 && j < K.length && !K[j][2] && K[j][0] > K[j - 1][0] ? (K[j][1] - K[j - 1][1]) / (K[j][0] - K[j - 1][0]) : 0), a = rate(i - 1), m = rate(i), b = rate(i + 1), h = K[i][0] - K[i - 1][0], u = (t - K[i - 1][0]) / h;
  const s0 = a * m > 0 ? 2 * a * m / (a + m) : 0, s1 = b * m > 0 ? 2 * b * m / (b + m) : 0;
  return K[i - 1][1] + h * (u * (1 - u) ** 2 * s0 - u * u * (1 - u) * s1 + u * u * (3 - 2 * u) * m);
}
// ------------------------------------------------------------------ what it does between attacks
// alone: down on the salt, half grown over, its small arms at work, a hammer knocking salt into a crack; it stops, and knocks again
export const ALONE = { secs: 8, taps: [1.5, 1.9, 5.2], keys: { look: [[0, 0]], y: [[0, STANDING * 0.6]], rear: [[0, 0.08]], scan: [[0, 1]], feel: [[0, 0.1], [2.4, 0.1], [3, 0.6], [4.4, 0.6], [5, 0.1]], fan: [[0, 0.1]], hp: [[0, -0.3], [2.4, -0.3], [3, -0.1], [4.4, -0.12], [5, -0.3]],
  fuss: [[0, 0.7], [1.2, 0.2], [2.2, 0.9], [2.8, 0.1], [4.4, 0.1], [5.8, 0.8], [8, 0.7]], htilt: [[2.4, 0], [3, 0.3], [4.4, 0.3], [5, 0]], cr: [[0.8, 0], [1.4, 0.85], [1.5, 1, 'in'], [1.62, 0.86, 'out'], [1.8, 0.86], [1.9, 1, 'in'], [2.02, 0.87, 'out'], [2.6, 0]], cl: [[4.5, 0], [5.1, 0.85], [5.2, 1, 'in'], [5.35, 0.86, 'out'], [6.1, 0]],
  // (all of it leans into each knock, and its tail shifts about)
  twist: [[0.7, 0], [1.35, -0.2], [1.5, 0.1, 'in'], [1.75, -0.16], [1.9, 0.12, 'in'], [2.6, 0], [4.5, 0], [5.05, 0.24], [5.2, -0.1, 'in'], [6, 0]], ahead: [[0.8, 0], [1.38, -0.008], [1.5, 0.012, 'in'], [1.78, -0.004], [1.9, 0.014, 'in'], [2.7, 0], [4.5, 0], [5.08, -0.01], [5.2, 0.016, 'in'], [6, 0]], roll: [[0.7, 0], [1.4, 0.07], [2.4, 0], [4.5, 0], [5.1, -0.08], [6, 0]], bend: [[0, 0], [1.4, 0.3], [2.6, -0.1], [3.6, -0.35], [5.1, -0.2], [6.6, 0.25], [8, 0]], arch: [[0, 0], [1.4, 0.3], [2, -0.2], [3, 0.1], [5.1, 0.35], [5.5, -0.25], [6.8, 0.1], [8, 0]], squash: [[0, 0], [0.9, -0.08], [1.9, 0.1], [3, -0.1], [4.2, 0.06], [5.2, 0.1], [6.4, -0.1], [7.2, 0.05], [8, 0]] } };
// waking: it stops dead, both eyes swing onto you; it shakes the salt off from its head down to its tail, comes up over you and cracks its fists on the ground
const WAKE = { secs: 1.9, up: 0.55, knock: 1.3, keys: { look: [[0, 0], [0.3, 0.2], [0.6, 1]], scan: [[0, 1], [0.12, 0]], fuss: [[0, 0]], perk: [[0, 0], [0.15, 1, 'out'], [0.4, -0.5], [0.85, 0.9], [1.3, -0.7], [1.6, 0]], y: [[0, STANDING * 0.6], [0.4, STANDING * 0.45], [0.8, STANDING + 0.016], [1.22, STANDING + 0.012], [1.3, STANDING - 0.014, 'in'], [1.6, STANDING]],
  rear: [[0, 0.08], [0.4, -0.05], [0.8, 0.95], [1.24, 1.06], [1.3, 0.05, 'in'], [1.9, 0.35]], ahead: [[0, 0], [0.4, 0.012], [0.9, -0.03], [1.24, -0.036], [1.3, 0.04, 'in'], [1.8, 0]], arch: [[0, 0], [0.4, 0.9], [0.85, -0.7], [1.24, -0.7], [1.38, 0.9], [1.7, 0]], long: [[0, -0.3], [0.4, -1], [0.85, 0.7], [1.24, 0.3], [1.3, 0.9, 'in'], [1.8, 0]],
  roll: [[0.36, 0], [0.45, 0.2], [0.55, -0.22], [0.65, 0.18], [0.75, -0.1], [0.88, 0]], twist: [[0.36, 0], [0.45, 0.2], [0.55, -0.2], [0.65, 0.16], [0.8, 0]], bend: [[0.8, 0], [1.1, 0.25], [1.3, -0.2], [1.7, 0]], shake: [[0.4, 0], [0.5, 0.5], [0.8, 0], [1.1, 0], [1.24, 0.4], [1.3, 0]], feel: [[0, 0.1], [0.3, 1, 'out'], [1.24, 0], [1.35, 1, 'out'], [1.9, 0.4]], fan: [[0.5, 0.1], [0.85, 0.9], [1.24, 1], [1.9, 0.4]], curl: [[0, 0], [0.8, 0.2], [1.24, 0.25], [1.32, -0.7, 'out'], [1.8, 0]],
  hp: [[0, -0.3], [0.3, 0.1], [0.45, -0.1], [0.9, 0.3], [1.24, 0.34], [1.32, -0.4, 'in'], [1.8, 0]], cl: [[0.55, 0], [0.95, -0.9], [1.24, -1], [1.3, 1, 'in'], [1.4, 1], [1.55, 0.2, 'out'], [1.7, -0.1], [1.9, 0]], cr: [[0.65, 0], [1.05, -0.9], [1.24, -1], [1.3, 1, 'in'], [1.42, 1], [1.6, 0.2, 'out'], [1.75, -0.1], [1.9, 0]], squash: [[0.3, 0.1], [0.7, -0.15], [1.25, -0.1], [1.34, 0.3, 'out'], [1.6, 0]] } };
// the change: it folds up small, then rears right up, arms thrown wide, the painted eyes on you, and sways there like a snake; heave after heave the salt
// it has worn for an age comes off in slabs; and it comes down on both fists
const SHOW = { secs: 2.4, open: 0.55, sheds: [0.75, 1.05, 1.4], slam: 2.02, keys: { look: [[0, 1]], scan: [[0, 0]], fuss: [[0, 0.1], [0.6, 1], [1.8, 1], [2, 0]], perk: [[0, 0], [0.25, -1], [0.6, 1.2], [1.8, 1.2], [2.02, -0.6], [2.4, 0.2]],
  y: [[0, STANDING], [0.28, STANDING - 0.02], [0.62, STANDING + 0.018], [1.2, STANDING + 0.012], [1.9, STANDING + 0.022], [2.02, STANDING - 0.014, 'in'], [2.4, STANDING]], rear: [[0, 0.35], [0.28, -0.05], [0.62, 1.12], [0.9, 1], [1.4, 1.08], [1.94, 1.18], [2.02, 0.02, 'in'], [2.4, 0.38]], ahead: [[0, 0], [0.28, 0.014], [0.62, -0.03], [1.5, -0.024], [1.94, -0.04], [2.02, 0.05, 'in'], [2.4, 0]],
  arch: [[0, 0], [0.28, 1], [0.65, -0.9], [1.7, -0.7], [1.94, -1], [2.1, 1], [2.38, 0]], long: [[0, 0], [0.28, -1], [0.62, 0.9], [1.7, 0.4], [2.02, 1.1, 'in'], [2.4, 0]], wide: [[0.22, 0], [0.62, 1.05], [0.8, 0.86], [1, 1], [1.2, 0.88], [1.42, 1], [1.64, 0.96], [1.85, 0]], cl: [[1.62, 0], [1.85, -0.92], [1.96, -1], [2.02, 1, 'in'], [2.12, 1], [2.26, 0.2, 'out'], [2.4, -0.1]], cr: [[1.66, 0], [1.87, -0.92], [1.96, -1], [2.02, 1, 'in'], [2.14, 1], [2.28, 0.2, 'out'], [2.4, -0.1]],
  shake: [[0.6, 0], [0.75, 0.8], [0.9, 0.2], [1.05, 0.8], [1.2, 0.2], [1.4, 0.9], [1.6, 0]], roll: [[0.6, 0], [0.78, 0.2], [1.08, -0.22], [1.42, 0.2], [1.75, 0]], twist: [[0.6, 0], [0.84, 0.3], [1.14, -0.32], [1.48, 0.28], [1.8, 0]], bend: [[0.6, 0], [0.9, -0.4], [1.2, 0.44], [1.54, -0.4], [1.9, 0]], aside: [[0.6, 0], [0.8, 0.02], [1.1, -0.022], [1.44, 0.02], [1.8, 0]], htilt: [[0.6, 0], [0.86, -0.25], [1.16, 0.25], [1.5, -0.2], [1.8, 0]],
  hp: [[0, 0], [0.28, -0.4], [0.62, 0.36], [1.8, 0.26], [1.94, 0.34], [2.05, -0.4, 'in'], [2.4, 0]], fan: [[0.28, 0], [0.62, 1], [1.95, 0.8], [2.02, 1]], curl: [[0, 0], [0.28, 0.25], [0.65, -0.55], [1.7, -0.4], [1.94, 0.2], [2.05, -0.9, 'out'], [2.4, 0]], feel: [[0.2, 0], [0.62, 1], [1.94, 0], [2.06, 1, 'out']], squash: [[0, 0], [0.28, 0.25], [0.6, -0.2], [1.95, -0.1], [2.05, 0.4, 'out'], [2.3, 0]] } };
// beaten: its legs go from under it, one side and then the other, and it lies there, breathing hard, then less; the light runs up it from its tail and
// each part stirs as it passes; it gets up, shakes itself out from head to tail, and stands tall
const HEAL = { secs: 7.2, rise: [1.1, 3.9], up: 4.3, call: 5.3, keys: { look: [[0, 0], [4.6, 0], [5.1, 1]], y: [[0, STANDING], [0.18, STANDING + 0.008], [0.5, STANDING * 0.8, 'in'], [0.62, STANDING * 0.78], [0.85, STANDING * 0.36, 'in'], [1.3, STANDING * 0.42], [1.8, STANDING * 0.36], [2.5, STANDING * 0.42], [3.2, STANDING * 0.36], [4, STANDING * 0.4], [4.2, STANDING * 0.32], [4.75, STANDING + 0.01], [5.2, STANDING]],
  roll: [[0, 0], [0.18, -0.08], [0.5, 0.26, 'in'], [0.66, 0.2], [0.88, -0.1, 'in'], [1.2, 0.05], [4.2, 0.05], [4.75, 0], [4.82, 0.2], [4.93, -0.24], [5.04, 0.22], [5.15, -0.16], [5.27, 0.08], [5.6, -0.08], [6.1, 0.1], [6.7, 0]], twist: [[0, 0], [0.18, 0.12], [0.5, -0.2], [0.9, 0.16], [1.4, 0.1], [4.2, 0.1], [4.74, 0], [4.82, 0.26], [4.93, -0.3], [5.04, 0.26], [5.15, -0.18], [5.35, 0], [5.75, 0.2], [6.25, -0.22], [6.9, 0]], bend: [[0, 0], [0.5, 0.35], [1, -0.3], [1.5, -0.24], [4, -0.2], [4.6, 0.1], [5.6, 0.2], [6.6, -0.15], [7.2, 0]], arch: [[0, 0], [0.18, -0.5], [0.55, 0.5], [0.9, -0.4], [1.3, -0.1], [2.1, 0.25], [2.8, -0.1], [3.6, 0.3], [4.2, 0.7], [4.75, -0.7], [5.3, 0], [6, -0.3], [7, 0]], long: [[0, 0], [0.9, 0.5], [1.4, 0], [4.2, -0.8], [4.75, 1], [5.4, 0], [6, 0.4], [7, 0]],
  squash: [[0, 0], [0.18, -0.15], [0.8, 0], [0.88, 0.4, 'out'], [1.1, 0.15], [1.35, -0.42], [1.65, 0.3], [1.95, -0.38], [2.3, 0.26], [2.7, -0.32], [3.2, 0.2], [3.75, -0.24], [4.2, 0.2], [4.7, -0.1], [5, 0]], rear: [[0, 0.4], [0.18, 0.75, 'out'], [0.5, 0.3], [0.65, 0.34], [0.88, -0.04, 'in'], [1.5, 0.04], [2.2, 0], [3.4, 0.05], [4.2, -0.05], [4.8, 0.5], [5.7, 0.9], [6.5, 0.8], [7.2, 0.3]], ahead: [[0, 0], [0.18, -0.03, 'out'], [0.9, 0.02], [4.2, 0.02], [4.8, -0.01], [6, 0]],
  hp: [[0, 0.1], [0.18, 0.35, 'out'], [0.6, -0.1], [0.92, -0.5, 'in'], [1.4, -0.42], [2, -0.5], [2.8, -0.44], [4.1, -0.5], [4.9, 0.1], [5.8, 0.24], [7, 0]], hyaw: [[0, 0], [0.5, 0.15], [1, -0.3], [4.1, -0.3], [4.7, 0]], htilt: [[0.5, 0], [1, -0.3], [4.1, -0.3], [4.7, 0]], perk: [[0, 0], [0.18, -1, 'out'], [0.7, -0.6], [1, -1.1], [3.4, -1], [4.3, 0.4], [4.9, 1], [7, 0.2]], scan: [[0, 0], [0.8, 0.15], [4.3, 0.15], [4.5, 1], [5.1, 0], [6.8, 0.6]],
  feel: [[0, 0.5], [0.18, 0, 'out'], [0.9, 0.3], [1.3, 0.05], [4, 0], [4.7, 1], [7, 0.45]], fuss: [[0, 0], [4.4, 0], [4.8, 0.8], [5.8, 0.2]], fan: [[0, 0.4], [0.18, 1, 'out'], [0.9, 0.1], [1.4, 0], [1.9, 0.8], [2.4, 0.3], [4.2, 0.2], [4.8, 1], [5.6, 0.7], [7, 0.3]], curl: [[0, 0], [0.18, -0.4, 'out'], [0.9, 0.3], [1.3, 0.12], [1.9, -0.25], [2.5, 0], [4.2, 0.1], [4.8, -0.5], [5.6, 0], [7, 0]],
  wide: [[4.9, 0], [5.5, 0.75], [5.9, 0.62], [6.3, 0.72], [7.05, 0]], shake: [[4.7, 0], [4.85, 0.5], [5.2, 0.2], [5.4, 0]], cl: [[0, 0]], cr: [[0, 0]], hot: [[0, 0]] } };
// a hammer driven into the salt (`c`, the arm): it hangs from it a moment, stunned; heaves straight back; plants its other fist and
// heaves round to that side; gets under it, and tears it free at the last, falls back on its tail and shakes its hand
const TUGS = (s) => [0.5, s * 0.5 + 0.1, s - 0.3];
function stuckKeys(s, c) {
  const d = c === 'cl' ? 'cr' : 'cl', side = c === 'cl' ? 1 : -1, [a, b, e] = TUGS(s), low = STANDING - 0.014;
  const K = { look: [[0, 0.1], [a + 0.3, 0.1], [a + 0.4, 1], [b - 0.25, 1], [b - 0.15, 0.1], [e, 0.1], [s, 1]], scan: [[0, 1], [a - 0.2, 0.2], [s - 0.2, 0.6], [s, 0.2]], fuss: [[0, 0.1], [0.4, 1], [e, 1], [s, 0.2]],
    [c]: [[0, 1], [e, 1], [e + 0.1, -0.5, 'out'], [e + 0.2, -0.2], [s, 0]], [d]: [[0, 0], [a + 0.2, 0], [b - 0.2, 0.85], [b - 0.12, 1, 'in'], [b + 0.2, 1], [e - 0.2, 1], [e, 0.7], [e + 0.15, -0.2], [s, 0]],
    hyaw: [[0, 0], [a + 0.1, 0.1 * side], [a + 0.35, -0.3 * side], [b - 0.2, 0.1 * side], [s, 0]], shake: [[0, 0.5], [0.2, 0], [e - 0.16, 0], [e - 0.01, 0.7], [e + 0.06, 0.3], [s, 0]], feel: [[0, 0.9], [0.4, 0.3], [e, 0.1], [e + 0.15, 1]], fan: [[0, 1], [0.35, 0.2]],
    rear: [[0, 0.02]], ahead: [[0, 0.03]], pitch: [[0, -0.05]], y: [[0, low]], roll: [[0, 0]], twist: [[0, 0]], bend: [[0, 0]], hp: [[0, -0.4]], curl: [[0, -0.3]], squash: [[0, 0.3]], arch: [[0, 0.8], [0.2, -0.2]], long: [[0, 0.6]], perk: [[0, -0.8]] };
  // gathers over it, throws itself back, gives
  const heave = (at, k, turn) => { const go = (q, gather, back, give) => K[q].push([at - 0.16, gather], [at, back, 'out'], [at + 0.24, give]);
    go('ahead', 0.036, -0.03 * k, 0.012); go('y', low - 0.006, STANDING + 0.01, low); go('rear', 0, 0.32 * k, 0.05); go('hp', -0.45, 0.15, -0.3); go('long', -0.9, 1.1 * k, 0); go('arch', 0.9, -0.7 * k, 0.15); go('curl', 0.2, -0.45 * k, 0.05); go('squash', 0.2, -0.16, 0.1); go('perk', -1, 0.7, -0.4); go('twist', -0.05 * turn, 0.3 * turn, 0.05 * turn); go('roll', 0, 0.14 * turn, 0); go('bend', 0.1 * turn, -0.4 * turn, 0); K.fan.push([at - 0.1, 0.1], [at, 0.9, 'out'], [at + 0.24, 0.2]); };
  heave(a, 0.9, 0.3 * side); heave(b, 1, side); heave(e, 1.15, -0.8 * side);
  for (const [q, back, on] of [['ahead', -0.045, -0.02], ['rear', 0.95, 0.6], ['y', STANDING - 0.006, STANDING], ['long', -0.4, 0], ['arch', 0.5, -0.1], ['hp', 0.25, 0], ['perk', 1, 0.2], ['curl', 0.25, 0]]) { const k = K[q]; k.pop(); k.push([e + 0.12, back, 'out'], [s, on]); }
  K.pitch.push([e, -0.05], [e + 0.12, 0.08, 'out'], [s, 0]);
  return K;
}
// an arm's blow landing at `h`, `draw` s after it began to be drawn back; it stays there `stay` s, is thrown back off what it hit and swings to rest
const blow = (k, h, draw = 0.24, stay = 0.1, back = 0.2) => { const [t, v] = k[k.length - 1], from = max(t + 0.01, h - draw); k.push([from, v], [mix(from, h, 0.62), -0.92], [h - 0.045, -1], [h, 1, 'in'], [h + stay, 1], [h + stay + back * 0.5, 0.2, 'out'], [h + stay + back, -0.12]); };

// what its back does behind a blow at h, `d` s in the drawing, `l` as hard: its tail goes up over it with the fan flung open, stamps down as an anchor just before, and all its rings bunch up behind its fists, from its tail to its shoulders
const heave = (K, h, d, l = 1) => {
  const on = (c, ...v) => (K[c] ||= [[0, 0]]).push(...v);
  on('hoist', [h - d * 0.9, 0], [h - d * 0.55, 0.95 * l, 'out'], [h - 0.17, 1.05 * l], [h - STAMP, 0, 'in'], [h + 0.03, 0], [h + 0.11, 0.2 * l, 'out'], [h + 0.24, 0]); on('brace', [h - d * 0.9, 0], [h - d * 0.5, 1], [h + 0.16, 1], [h + 0.25, 0.2]);
  on('surge', [h - STAMP - 0.02, 0], [h - STAMP + 0.03, l], [h + 0.03, l], [h + 0.13, 0]); on('gather', [h - STAMP - 0.02, 0], [h, 1], [h + 0.13, 1], [h + 0.14, 0]);
};

export class Saltwright {
  // spec.jungle: the world it lives in (shore.js makeStage)
  constructor(spec) {
    this.jungle = spec.jungle; this.home = new THREE.Vector3(...spec.at); this.face = spec.face ?? 0;
    this.model = new SaltwrightModel(this.jungle, this.home); this.plates = new Plates(this.jungle, this.model.holder);
    this.pose = { ...STAND }; this.base = { ...STAND }; this.off = { ...STAND }; this.offV = { ...STAND }; this.rate = { ...STAND };
    this.feet = this.model.feet.map((f, i) => Object.assign(f, { i, t: 1, long: 1, x0: 0, z0: 0, x1: 0, z1: 0, high: 0 }));
    this.below = 0.03;                                                     // (low enough to fight in the player's own view; hit under its chest)
    const ph = IS_TOUCH ? '-phone' : ''; this.camera = { distance: LOOK.num('saltwright-camera-distance' + ph, 0.8), pitch: LOOK.num('saltwright-camera-tilt' + ph, 0.78), ahead: LOOK.num('saltwright-camera-ahead' + ph, 0.2) };   // its fight view (elites.js `view`): back a little, so its fists are in it when it lifts the salt under you
    this.life = new Life(this);
    this.reset();
  }
  reset() {
    Object.assign(this.base, STAND); for (const q of CH) this.rate[q] = 0; for (const q of SPRINGS) Object.assign(this[q] ||= {}, { x: 0, v: 0 }); this.reared.x = STAND.rear; this.x = this.z = 0; this.yaw = this.face; this.gx = this.gz = this.ox = this.oz = this.mx = this.mz = this.gaining = 0; this.spin = this.turning = this.beat = 0;
    this.met = this.healed = false; this.gaze = 0; this.voice = 9; this.sick = 0.85; this.line = -1; this.salt = this.saltTo = 1; this.rage = 0; this.clock = 0; this.count = 0; this.force = null; this.due = false; this.did = null; this.vx = this.vz = 0;
    this.owed = this.skip = this.pop = this.idle = 0; this.cut = false; this.ouch = this.hurtAt = -9; this.lastSet = 0; this.hammer = 0; this.marks = []; this.lights = []; this.aim = null;
    this.plates.reset(); this.life.reset(); this.play('alone', ALONE.secs, ALONE.keys); this.t = 2.6; this.kneel();
    for (const f of this.feet) { this.wants(f.i, _a); f.x = _a.x; f.z = _a.z; f.t = f.long = 1; f.up = 0; }
    Object.assign(this.model.pose, REST, { yaw: this.yaw }); Object.assign(this.model, { sick: this.sick, line: -1, rage: 0, hope: 0.1, salt: 1, t: 0 }); this.model.reset();
  }
  clearPrints() { this.lights.length = 0; this.plates.seams(); }
  dispose() { this.floor?.dispose(); this.plates.dispose(); this.model.dispose(); }
  meet(owner, e) { this.owner = owner; this.e = e; }

  play(move, secs, keys) { this.cut = true; this.spin = 0; this.move = move; this.t = 0; this.secs = secs; this.keys = keys; this.fade = 0.14; }
  now(at) { at -= 1e-7; return this.t >= at && this.t - this.dt < at; }   // (slack: an `at` on a frame boundary still fires once)
  spot(x, z, to = new THREE.Vector3(), h = 0) { return to.set(this.home.x + x, this.jungle.land.at(this.home.x + x, this.home.z + z) + h, this.home.z + z); }
  // is there ground under all of it at (x, z)? Its high ground ends in drops, and it never goes over one
  firm(x, z, r = FRONT) { const L = this.jungle.land, X = this.home.x + x, Z = this.home.z + z, y = L.at(X, Z); for (let i = 0; i < 8; i++) if (abs(L.at(X + sin(i * PI / 4) * r, Z + cos(i * PI / 4) * r) - y) > STEP) return false; return true; }
  // and nothing growing up out of the salt there
  open(x, z) { return this.firm(x, z) && !this.jungle.rooted?.some((p) => hypot(p.x - this.home.x - x, p.z - this.home.z - z) < p.r + 0.12); }
  // it goes to (x, z), if it can stand there (or is in a worse place already), no further from its spot than `most`
  goTo(x, z, most = ROAM) { const d = hypot(x, z), far = max(most, hypot(this.x, this.z)), k = d > far ? far / d : 1; if (!this.open(x * k, z * k) && this.open(this.x, this.z)) return false; this.x = x * k; this.z = z * k; return true; }
  // how far it can go that way from where it stands, `most` at the furthest
  runway(dx, dz, most) { let d = 0; for (; d < most; d += 0.02) { const x = this.x + dx * (d + 0.02), z = this.z + dz * (d + 0.02); if ((hypot(x, z) > DART && hypot(x, z) > hypot(this.x, this.z)) || !this.open(x, z)) break; } return min(d, most); }
  // (slow turns gather way; quick ones, an aim, are there at once)
  turnTo(yaw, rate, dt, most = TURN * (this.e?.angry ? 1.4 : 1)) { if (dt <= 0) return; const v = clamp(wrap(yaw - this.yaw) * (1 - exp(-rate * dt)) / dt, -most, most); this.spin += (v - this.spin) * (rate < 7 ? 1 - exp(-11 * dt) : 1); this.yaw += this.spin * dt; }
  // it goes at (vx, vz) m/s, and takes a moment to get there
  go(vx, vz, dt, quick = 9) { const k = 1 - exp(-quick * dt), x = this.x, z = this.z; this.mx += (vx - this.mx) * k; this.mz += (vz - this.mz) * k; if (!this.goTo(x + this.mx * dt, z + this.mz * dt)) this.mx = this.mz = 0; }
  say(mood) { this.voice = 0; if (this.near) sfx.saltCall(mood); }
  // a point `f` ahead of its middle and `a` to its left, from its spot
  front(f, a = 0, to = _s) { return to.set(this.x + sin(this.yaw) * f + cos(this.yaw) * a, 0, this.z + cos(this.yaw) * f - sin(this.yaw) * a); }
  // where hammer `i` comes down
  aimFist(i, x, z, y = 0) { const h = this.model.hits[i]; h.x = x; h.z = z; h.y = y; }
  // both fists on the ground before it
  kneel() { for (const i of [0, 1]) { this.front(FRONT + 0.06, i ? -0.055 : 0.055); this.aimFist(i, _s.x, _s.z); } }

  // ---- its six feet: each stays where it was put until it steps, three at a time
  wants(i, to) { const [a, f] = STANCE[i], v = hypot(this.gx, this.gz), lead = v > 1e-4 ? min(0.034, v * 0.16) / v : 0, y = this.yaw; return to.set(this.x + cos(y) * a + sin(y) * f + this.gx * lead, 0, this.z - sin(y) * a + cos(y) * f + this.gz * lead); }
  step(i, x, z, long, high = 0.018, wait = 0) { const f = this.feet[i]; Object.assign(f, { x0: f.x, z0: f.z, x1: x, z1: z, t: -wait, long, high, free: false }); }
  walk(dt, free) {
    let busy = false;
    for (const f of this.feet) {
      if (f.t >= 1) continue;
      f.t = min(1, f.t + dt / f.long); const u = max(0, f.t), k = smooth(0, 1, u);
      if (f.free && u < 0.6) { this.wants(f.i, _a); f.x1 = _a.x; f.z1 = _a.z; }   // (it comes down where it is needed by then)
      f.x = mix(f.x0, f.x1, k); f.z = mix(f.z0, f.z1, k); f.up = f.high * sin(PI * u ** 0.75); busy ||= f.t < 0.72;
      if (f.t >= 1) { f.up = 0; if (this.near && f.i % 2 === 0) sfx.saltStep(this.healed ? 0.25 : 0.45); }
    }
    if (!free || busy) return;                                         // (three are off before the other three are quite down: its walk never stops between two steps)
    const v = hypot(this.gx, this.gz), need = (set) => max(...set.map((i) => this.wants(i, _a).distanceTo(_b.set(this.feet[i].x, 0, this.feet[i].z))));
    for (const k of [1 - this.lastSet, this.lastSet]) {               // (the three that waited go first)
      const far = need(SETS[k]); if (far < 0.015 + v * 0.05 || SETS[k].some((i) => this.feet[i].t < 1)) continue;
      const long = clamp(0.25 - v * 0.25, 0.12, 0.25);
      for (const i of SETS[k]) { this.wants(i, _a); this.step(i, _a.x, _a.z, long, 0.014 + min(0.018, far * 0.35), (2 - (i >> 1)) * 0.17); this.feet[i].free = true; } this.lastSet = k; break;
    }
  }

  // ---- every frame: `P` the jelly's feet, `body` its size, awake: it knows you're there
  sense(dt, P, quiet) {
    this.dt = dt; this.t += dt; this.clock += dt; this.P = P; this.quiet = quiet;
    const ox = this.px ?? 0, oz = this.pz ?? 0; this.px = P.x - this.home.x; this.pz = P.z - this.home.z;
    if (dt > 0) { const k = 1 - exp(-8 * dt), v = hypot(this.px - ox, this.pz - oz) / dt, c = v > 1.5 ? 0 : 1 / dt; this.vx += ((this.px - ox) * c - this.vx) * k; this.vz += ((this.pz - oz) * c - this.vz) * k; }   // (which way you're going; put somewhere isn't going anywhere)
    this.far = hypot(this.px - this.x, this.pz - this.z); this.near = this.far < 2;
    return atan2(this.px - this.x, this.pz - this.z);
  }
  update(dt, P, body, awake, hit, knock, quiet) {
    const e = this.e, S = e.def.skills, you = this.sense(dt, P, quiet), yaw0 = this.yaw; this.jelly = body; this.hit = hit; this.knock = knock;
    let free = true;
    if (e.state === 'windup') { free = this.move !== 'twice'; if (this[this.move](S[this.move])) this.rest(S); }
    else if (!awake) this.alone(dt);
    else {
      if (!this.met) { this.met = true; this.kneel(); this.play('wake', WAKE.secs, WAKE.keys); e.cool = max(e.cool, WAKE.secs - 0.2); }
      else if (this.move === 'alone') this.play('stand', 9e9, {});
      if (!e.angry && e.hp < e.maxHp * e.def.angry && this.move !== 'wake' && this.move !== 'stuck') { e.angry = true; e.cool = max(e.cool, SHOW.secs); this.play('show', SHOW.secs, SHOW.keys); }
      if (this.move === 'wake') { this.plates.ready(this.home.x, this.home.z, 0.8); if (this.now(WAKE.secs - 0.3)) this.sew(); free = this.t > 0.9; if (this.now(0.35)) this.crumbs(8, 0.3); if (this.now(WAKE.up)) this.say('wake'); if (this.t < 1.2) { this.turnTo(you, 6, dt); this.kneel(); } if (this.now(WAKE.knock)) this.pound(1); }
      if (this.move === 'show') { free = false; this.show(you); }
      if (this.move === 'stuck') { free = false; this.stuck(); if (!e.angry && e.hp < e.maxHp * e.def.angry) e.cool = max(e.cool, 0.1); }   // (hurt enough to change: that comes before its next attack)
      if (this.t > this.secs) this.play('stand', 9e9, {});
      if (this.move !== 'stand') this.mx = this.mz = 0;
      if (this.move === 'stand') {
        this.turnTo(you, 5, dt);
        // between attacks it keeps you a hammer's length and a bit away: in little surges, side on when you're where it wants you
        const go = this.far > 0.46 ? 1 : this.far < 0.27 ? -0.8 : 0, v = abs(wrap(you - this.yaw)) < 0.7 ? STROLL * (e.angry ? 1.5 : 1) * (1 + 0.5 * sin(this.beat * 5.2)) : 0, side = go ? 0 : sin(this.clock * 0.9) > 0 ? 0.5 : -0.5;
        this.go((sin(you) * go + cos(you) * side) * v, (cos(you) * go - sin(you) * side) * v, dt);
      }
    }
    this.going(dt, yaw0);
    this.sick += ((e.angry ? 1 : this.met ? 0.8 : 0.85) - this.sick) * (1 - exp(-3 * dt));
    this.shine(dt); this.plates.update(dt); this.walk(dt, free); this.draw(dt, you);
  }
  // how fast it goes and turns, and gathers way
  going(dt, yaw0) {
    if (dt <= 0) return; const k = 1 - exp(-18 * dt), s = sin(this.yaw), c = cos(this.yaw), was = this.gx * s + this.gz * c;
    this.gx += ((this.x - this.ox) / dt - this.gx) * k; this.gz += ((this.z - this.oz) / dt - this.gz) * k; this.ox = this.x; this.oz = this.z;
    this.gaining += ((this.gx * s + this.gz * c - was) / dt - this.gaining) * k; this.turning += (wrap(this.yaw - yaw0) / dt - this.turning) * (1 - exp(-10 * dt));
  }
  // which attack, by where you are (elites.js asks, then calls begin): every third the double strike; close by it knocks,
  // but never twice running; else it lifts the salt under you
  pick() {
    const f = this.force, S = this.e.def.skills; this.force = null; if (f) { this.count++; return this.did = f; }
    if (this.count++ % 3 === 2) return this.did = 'twice';
    return this.did = this.far < S.answer.near && this.did !== 'answer' ? 'answer' : 'lift';
  }
  begin(name) { this.round = 0; this.marks = []; this.aim = null; this[name + 'Start'](this.e.def.skills[name]); }
  rest(S) {
    const e = this.e; e.clearTele(); e.state = 'idle'; e.locked = false; this.marks = [];
    if (this.move !== 'twice') { e.cool = S[this.move].rest; this.play('stand', 9e9, {}); return; }
    e.cool = e.angry ? S.twice.angryStuck : S.twice.stuck;             // the opening: a hammer deep in the salt
    this.front(FRONT + 0.05, this.hammer ? 0.075 : -0.075); this.aimFist(1 - this.hammer, _s.x, _s.z);   // (its other fist, planted beside it)
    this.play('stuck', e.cool, stuckKeys(e.cool, ARMS[this.hammer]));
  }
  cancel() { this.marks = []; this.clearPrints(); this.aim = null; this.play('stand', 9e9, {}); }   // you left its ground (its Warnings are gone with e.tele)

  // nobody about: it goes back to its spot, settles down on the salt and knocks at its cracks
  alone(dt) {
    const d = hypot(this.x, this.z);
    if (d > 0.012) {
      if (this.move !== 'stand') this.play('stand', 9e9, {}); const a = atan2(-this.x, -this.z); this.turnTo(a, 4, dt);
      if (abs(wrap(a - this.yaw)) < 0.7) { const v = min(STROLL, d * 5 + 0.03); this.mx += (-this.x / d * v - this.mx) * (1 - exp(-9 * dt)); this.mz += (-this.z / d * v - this.mz) * (1 - exp(-9 * dt)); const u = min(1, d / max(1e-6, hypot(this.mx, this.mz) * dt)); this.x += this.mx * dt * u; this.z += this.mz * dt * u; } return;
    }
    this.x = this.z = 0; this.turnTo(this.face, 2, dt);
    if (this.move !== 'alone') this.play('alone', ALONE.secs, ALONE.keys);
    if (this.t >= this.secs) this.t -= this.secs;
    if (this.t < 0.7 || (this.t > 3 && this.t < 4.4)) this.kneel();
    if (this.near) ALONE.taps.forEach((at, i) => { if (!this.now(at)) return; const H = this.model.hits[i < 2 ? 1 : 0]; sfx.saltTap(); this.dust(H.x, H.z, 1); });
  }
  // the change: arms wide, painted eyes out, and the salt off its back in three heaves
  show(you) {
    this.turnTo(you, 5, this.dt); this.rage = smooth(0.2, 1.4, this.t); if (this.t < 1.9) this.kneel();
    if (this.now(SHOW.open)) { this.say('angry'); juice.feel('impact'); this.quake(this.x, this.z, 1); }
    SHOW.sheds.forEach((at, i) => { if (this.now(at)) { sfx.saltShed(); this.crumbs(14, 0.6); this.saltTo = 1 - (i + 1) / 3; } });
    this.salt = max(this.saltTo, this.salt - this.dt * 1.6);
    if (this.now(SHOW.slam)) this.pound(1.8);
  }
  // a hammer in the salt: it heaves at it, three times, and it comes free at the end
  stuck() {
    const s = this.secs, H = this.model.hits[this.hammer];
    TUGS(s).forEach((at, i) => {
      if (!this.now(at)) return; const last = i === 2; if (last) sfx.saltFree(); else sfx.saltStuck();
      this.dust(H.x, H.z, last ? 9 : 4); this.bounce(1.5); if (last) this.quake(H.x, H.z, 0.8);
      for (const f of SETS[i % 2]) { this.wants(f, _a); this.step(f, _a.x - sin(this.yaw) * 0.012, _a.z - cos(this.yaw) * 0.012, 0.13, 0.01); }   // (its legs scrabble)
    });
  }

  // ---- the attacks' pieces
  get color() { return this.hue ||= hostile('saltwright'); }
  tele(shape) { return (this.teles ||= {})[shape] ||= new TeleMaterial(this.color, shape); }
  warn(kind, x, z, geo, mat, size, volume, yaw = 0) {
    const O = this.owner, at = this.spot(x, z, _w, 0.003), f = O.mark(this.e, geo, mat, at, size, yaw), v = O.volume(this.color, kind, at, volume);
    v.rotation.y = yaw; this.e.tele.push(v);
    return [f, v];
  }
  fill(w, k) { for (const m of w) m.material.progress = clamp(k, 0, 1); }
  drop(w) { if (w) this.owner.dropTele(this.e, w); }
  place(w, x, z, yaw) { const at = this.spot(x, z, _w, 0.003); for (const m of w) { m.position.copy(at); m.rotation.y = yaw; } }
  quake(x, z, k) { const W = this.jungle.weave; W.pulse(this.home.x + x, this.home.z + z, k); W.spot(W.press, this.home.x + x, this.home.z + z, 0.08 + 0.05 * k, 1); }
  dust(x, z, n, size = 0.004, speed = 0.45) { const p = this.spot(x, z, _b, 0.01); this.owner.fx.burst(p, LOOK.list('saltwright-chips', ['#d9e2ea', '#9fb0c0', '#5f6e80']), n, size, speed, p.y - 0.01); _hot.copy(this.powder ||= new THREE.Color(LOOK.color('saltwright-dust', '#5f6b78'))); for (let i = 0; i < 3; i++) this.owner.fx.glow.emit(p, _hot, 0.03 + n * 0.003, 0.07 + n * 0.006, 0.4, 0.14, _c.set((Math.random() - 0.5) * speed * 0.5, 0.05, (Math.random() - 0.5) * speed * 0.5), 2); }
  // pieces of the salt on its back
  crumbs(n, speed) { const p = _b.copy(this.model.backAt); this.owner.fx.burst(p, LOOK.list('saltwright-chips', ['#d9e2ea', '#9fb0c0', '#5f6e80']), n, 0.006, speed, this.home.y - 0.02); }
  streak(p, vx, vz, size = 0.012) { this.owner.fx.glow.emit(p, _hot.copy(this.color), size, size * 0.3, 0.2, 0.9, _c.set(vx, 0.12, vz), 0.5); }
  // what it hits shakes it
  bounce(k) { this.jig.v += k; this.wave.v += k * 1.6; }
  struck(dmg, from, push, launch) {
    const O = this.owner, P = this.P, c = _b.copy(P).setY(P.y + this.jelly.height * 0.5);
    this.hit(dmg, 'saltwright', from);
    if (launch) { _dir.copy(P).sub(from).setY(0); if (_dir.lengthSq() < 1e-6) _dir.set(sin(this.yaw), 0, cos(this.yaw)); bus.emit('knockback', { targetId: PLAYER, dir: _dir.clone().normalize(), force: push, launch }); } else this.knock(from, push);
    O.fx.impact(c, this.color, 0.034, 14); O.fx.burst(c, LOOK.list('saltwright-chips', ['#d9e2ea']), 5, 0.0035, 0.3, P.y);
  }
  // its tail stamps down behind it, and as the blow lands its feet skid back in the salt
  stamp() { this.front(-0.27); this.dust(_s.x, _s.z, 7, 0.004, 0.45); this.quake(_s.x, _s.z, 0.7); }
  skid() {
    const x = sin(this.yaw), z = cos(this.yaw);
    for (const f of this.feet) { const d = 0.05 - 0.008 * (f.i >> 1); this.wants(f.i, _a); this.step(f.i, _a.x - x * d, _a.z - z * d, 0.15, 0.002); this.dust(f.x, f.z, 2, 0.0035, 0.4); }
  }
  // both fists on the salt
  pound(k) { for (const H of this.model.hits) this.dust(H.x, H.z, 5); sfx.saltPound(); juice.feel(k > 1.5 ? 'impact-big' : 'impact'); this.bounce(2 * k); this.front(FRONT + 0.06); this.quake(_s.x, _s.z, k); }
  // a hammer comes down on (x, z): chips, a scar, cracks running out from it in its own colour
  crack(x, z, k) {
    const O = this.owner, c = this.spot(x, z, _a, 0.015); O.fx.impact(c, this.color, 0.036 * k, round(14 * k)); this.dust(x, z, round(9 * k), 0.005, 0.55 * k); O.fx.splat(this.spot(x, z), LOOK.color('saltwright-scar', '#141a24'), 0.035 * k, 'dust');
    for (let i = 0, n = round(7 * k), a0 = Math.random() * TAU; i < n; i++) { const a = a0 + i / n * TAU; this.streak(this.spot(x + sin(a) * 0.04, z + cos(a) * 0.04, _w, 0.012), sin(a) * 1.1 * k, cos(a) * 1.1 * k, 0.014); }
    this.quake(x, z, 1.1 * k); this.bounce(3 * k);
  }
  // the salt a blow of `k` breaks out of the ground, down again as far as it hurts (`r`): the harder, the more, the bigger and the higher
  shatter(x, z, r, k) {
    const { spray, land } = this.jungle, X = this.home.x + x, Z = this.home.z + z, colors = LOOK.list('saltwright-chips', ['#d9e2ea', '#9fb0c0', '#5f6e80']), hot = this.color, low = this.owner.fx.low();
    spray.burst(CHIP, land, X, Z, round(14 * k ** 2.6), r * 0.2, r * 0.6, r, { secs: 0.24 * k, high: 0.05 * k * k, size: 0.0065 * k, life: 0.8 * k, colors, hot });
    if (k > 1) spray.burst(CHIP, land, X, Z, 9, r * 0.2, r * 0.3, r * 0.85, { secs: 0.4, high: 0.17, size: 0.019, life: 1.8, colors, hot });       // (whole pieces of the crust)
    spray.burst(PUFF, land, X, Z, round((low ? 1.3 : 2.5) * k * k), r * 0.3, r * 0.55, r, { secs: 0.35 * k, high: 0.03 * k, size: 0.05 * k, life: 0.45 * k, colors: this.pales ||= colors.slice(1), hot });
  }
  // light running through the cracks from its fists to a plate: a crooked line of sparks, there when the plate begins to fill
  shine(dt) {
    for (let i = this.lights.length - 1; i >= 0; i--) {
      const L = this.lights[i], n = 5; const was = L.t; L.t += dt;
      for (let k = 0; k < n; k++) { const u = (was + dt * (k + Math.random()) / n) / L.secs; if (u > 1) break; const w = 0.035 * sin(u * 9 + L.w) * sin(u * PI), l = L.l; this.owner.fx.glow.emit(this.spot(mix(L.x, L.X, u) + L.nz * w, mix(L.z, L.Z, u) - L.nx * w, _w, 0.006), _hot.copy(this.color), 0.014, 0.004, 0.32, 0.9, _c.set(0, 0.03, 0), 0.4); if (l < 0.02) break; }
      if (L.t >= L.secs) this.lights.splice(i, 1);
    }
  }

  // Answer: it knocks a rhythm on the salt, and `after=` beats behind it the salt under all its ground cracks in that same rhythm, low enough to hop. All lengths in beats
  sew() { this.plates.sew(this.home.x, this.home.z, 1.3, this.home.y, 0.12); }
  answerStart(S) {
    const { Q, first } = onBeat(this.owner), n = this.e.angry ? S.angryKnocks : S.knocks, t0 = first(S.warn * Q), K = { cl: [[0, 0]], cr: [[0, 0]], hot: [[0, 0]], ahead: [[0, 0]], rear: [[0, 0.35]], y: [[0, STANDING]], squash: [[0, 0]], hp: [[0, 0]], scan: [[0, 0]], fan: [[0, 0.2]], curl: [[0, 0]], feel: [[0, 0.5]], arch: [[0, 0]], long: [[0, 0]], twist: [[0, 0]], bend: [[0, 0]], roll: [[0, 0]], perk: [[0, 0]], shake: [[0, 0]], htilt: [[0, 0]] };
    let at = t0; for (let i = 0; i < n; i++) { this.marks.push({ h: at, i }, { h: at + S.after * Q, i, crack: true }); at += (i % 2 ? S.long : S.short) * Q; }
    this.marks.sort((a, b) => a.h - b.h); this.when = { Q, tell: S.tell * Q }; this.sew(); let last = -0.4;
    // a knock is one arm and a shoulder, its head cocked to hear it; for a crack all of it goes up over its tail, hangs there as the light runs out, and comes down on both fists
    for (const { h, i, crack } of this.marks) {
      const s = i % 2 ? -1 : 1, d = min(crack ? S.tell * Q : 1.2 * Q, h - last - 0.42), b = h - d, on = (c, ...v) => K[c].push(...v); last = h;
      if (!crack) {
        blow(K[ARMS[i % 2]], h, d, 0.05, 0.22); const go = (c, up, hit, rest = 0) => on(c, [b + d * 0.6, up], [h - 0.03, up], [h + 0.03, hit, 'out'], [h + 0.3, rest]);
        go('rear', 0.6, 0.32, 0.4); go('y', STANDING + 0.004, STANDING - 0.01, STANDING); go('ahead', -0.012, 0.022); go('twist', 0.32 * s, -0.24 * s); go('roll', 0.1 * s, -0.08 * s); go('bend', 0.26 * s, -0.2 * s); go('hp', 0.12, -0.2); go('perk', 0.5, -0.4, 0.3); go('htilt', 0.05 * s, 0.28 * s, 0.2 * s); go('squash', -0.06, 0.12); go('arch', 0.1, -0.2); heave(K, h, d, 0.5); go('feel', 0.1, 0.9, 0.6); continue;
      }
      for (const [k, c] of ARMS.entries()) blow(K[c], h, d * (k ? 0.84 : 0.95), 0.1, 0.26);
      const go = (c, sink, top, hit, rest) => on(c, [b + d * 0.2, sink], [b + d * 0.6, top * 0.9], [h - 0.055, top], ...(c === 'arch' ? [[h + 0.08, hit]] : [[h, hit, 'in']]), [h + 0.26, rest]);
      go('rear', 0.22, 1.08, 0.02, 0.34); go('y', STANDING - 0.014, STANDING + 0.018, STANDING - 0.014, STANDING); go('ahead', 0.012, -0.036, 0.045, 0); go('long', -0.5, 0.4, 1, 0); go('arch', 0.7, -0.8, 0.9, 0); go('hp', -0.15, 0.34, -0.42, 0); go('squash', 0.2, -0.2, 0.2, 0); go('curl', 0.2, 0.24, -0.6, 0); go('fan', 0.05, 0.8, 1, 0.3); go('perk', -0.4, 0.9, -0.8, 0); go('feel', 0.1, 0, 0.9, 0.3); go('twist', 0.06 * s, 0.14 * s, -0.12 * s, 0); go('htilt', 0, 0, 0, 0);
      heave(K, h, d);
      on('shake', [h - 0.22, 0], [h - 0.06, 0.4], [h, 0]); on('hot', [b, 0], [h - 0.1, 0.9], [h, 1.2], [h + 0.2, 0]);
    }
    this.play('answer', last + S.settle * Q, K); sfx.saltCock();
  }
  // the shape of all the level ground round (x, z), `far` at the most: a floor shape whose rim is where that ground ends (`edge`: how far off, spoke by spoke), so a Warning runs out as a circle and fills to there
  ground(x, z, far) {
    const L = this.jungle.land, X = this.home.x + x, Z = this.home.z + z, E = this.edge ||= new Float32Array(SPOKES), G = this.floor ||= new THREE.RingGeometry(0, 1, SPOKES, RINGS).rotateX(-PI / 2), p = G.attributes.position, uv = G.attributes.uv;
    const D = this.rays ||= new Float32Array(SPOKES * 2);             // (looked at between the spokes too: each reaches no further than what is beside it)
    for (let k = 0; k < D.length; k++) { const s = sin(k / D.length * TAU), c = cos(k / D.length * TAU); let d = 0.1; for (; d < far; d += 0.03) { const y = L.at(X + s * d, Z + c * d) - this.home.y; if (y > 0.04 || y < -0.07) break; } D[k] = min(d - 0.03, far); }
    for (let k = 0; k < SPOKES; k++) { E[k] = far; for (let i = -2; i <= 2; i++) E[k] = min(E[k], D[(k * 2 + i + D.length) % D.length]); }
    const most = this.reachOf = max(...E);
    for (let j = 0, q = 0; j <= RINGS; j++) for (let i = 0; i <= SPOKES; i++, q++) { const a = i / SPOKES * TAU, k = j / RINGS, e = E[i % SPOKES], d = k * e / far, r = mix(k * e / most, 1, k ** 4); p.setXYZ(q, sin(a) * d, 0, cos(a) * d); uv.setXY(q, 0.5 + sin(a) * r / 2, 0.5 + cos(a) * r / 2); }
    p.needsUpdate = uv.needsUpdate = true; G.boundingSphere = null; G.computeBoundingSphere(); return G;
  }
  answer(S) {
    const t = this.t, { Q, tell } = this.when, W = this.marks, O = this.owner, R = S.radius; this.turnTo(atan2(this.px - this.x, this.pz - this.z), 6, this.dt); this.kneel(); let lit = false;
    // it stays by you while it knocks; as the salt answers it stands where it is
    const next = W.find((m) => t < m.h), calm = next && !next.crack && next.h - t > 0.25, a = this.yaw, v = calm ? clamp((this.far - 0.36) * 2, -1, 1) * S.press : 0; this.go(sin(a) * v, cos(a) * v, this.dt);
    for (const m of W) {
      if (!m.crack) {
        if (this.now(m.h - 0.1) && this.near) sfx.saltJab(0.1);
        if (this.now(m.h - STAMP)) this.stamp();
        if (this.now(m.h)) { const H = this.model.hits[m.i % 2]; sfx.saltTap(); this.skid(); this.dust(H.x, H.z, 9, 0.004, 0.4); this.quake(H.x, H.z, 0.7); this.bounce(0.8);
          const { spray, land } = this.jungle; spray.burst(PUFF, land, this.home.x + H.x, this.home.z + H.z, 4, 0.02, 0.06, 0.12, { secs: 0.3, high: 0.02, size: 0.05, life: 0.4, colors: this.whites ||= LOOK.list('saltwright-chips', ['#d9e2ea', '#9fb0c0', '#5f6e80']) }); O.fx.glow.emit(this.spot(H.x, H.z, _w, 0.02), this.pale ||= new THREE.Color(this.whites[0]), 0.05, 0.2, 0.22, 0.7, _c.set(0, 0, 0), 0); }   // (white dust: nothing of its hot colour in a knock)
        continue;
      }
      if (this.now(m.h - STAMP)) this.stamp();
      const from = m.h - tell; if (t < from || t > m.h + 0.4) continue; lit = true;
      if (t < m.h - 1e-7) {
        if (!m.w) { ({ x: m.x, z: m.z } = this.front(FRONT + 0.06)); m.w = this.warn('disc', m.x, m.z, this.ground(m.x, m.z, R), this.tele('circle'), _a.setScalar(R), _c.set(R, S.height, R));
          m.w[0].material.uniforms.uPlain.value = this.faint ||= new THREE.Vector4(LOOK.num('warning-line', 0.004), LOOK.num('saltwright-ground-fill', 0.02), LOOK.num('saltwright-ground-filled', 0.03), LOOK.num('saltwright-ground-front', 0.16));   // (its floor stays dark: the light is in the cracks)
          if (this.near) sfx.saltRun(tell); }
        const k = (t - from) / tell; this.fill(m.w, k); this.plates.seams(this.home.x + m.x, this.home.z + m.z, this.reachOf * k, LOOK.num('saltwright-seam', 0.45), 0.006); continue;   // (out from under its fists)
      }
      if (this.now(m.h)) {
        this.drop(m.w); m.w = null; this.pound(1); this.skid(); sfx.saltCrack(1); juice.feel('impact-big'); const P = this.P, dx = this.px - m.x, dz = this.pz - m.z, on = this.edge[round(atan2(dx, dz) / TAU * SPOKES + SPOKES) % SPOKES];
        if (hypot(dx, dz) < on + this.jelly.radius && P.y < this.jungle.land.at(P.x, P.z) + S.height) this.struck(S.dmg, _c.copy(this.spot(m.x, m.z)), S.knock);
        // grains thrown up out of the cracks all round, no higher than it hurts
        for (let k = 0; k < 14; k++) { const b = k * 2.4 + m.i, r = R * (0.12 + 0.7 * ((k * 0.618) % 1)), x = m.x + sin(b) * r, z = m.z + cos(b) * r; if (abs(this.jungle.land.at(this.home.x + x, this.home.z + z) - this.home.y) < 0.1) this.jungle.spray.burst(CHIP, this.jungle.land, this.home.x + x, this.home.z + z, 3, 0.01, 0.03, 0.08, { secs: 0.24, high: S.height * 0.8, size: 0.006, life: 0.7, colors: this.whites ||= LOOK.list('saltwright-chips', ['#d9e2ea', '#9fb0c0', '#5f6e80']), hot: this.color }); }
      }
      const u = (t - m.h) / 0.4; this.plates.seams(this.home.x + m.x, this.home.z + m.z, 9, LOOK.num('saltwright-burst', 1.1) * (1 - u) ** 1.5, S.height * 1.15 * (1 - u * u));
    }
    if (!lit) this.plates.seams();
    if (t < this.secs) return false; this.plates.seams(); return true;
  }

  // Lift: it rears and brings both fists down; light runs through the cracks to the plate under you, and up it goes. Then again
  liftStart(S) {
    const n = S.lifts, K = { cl: [[0, 0]], cr: [[0, 0]], hot: [[0, 0]], ahead: [[0, 0]], rear: [[0, 0.35]], y: [[0, STANDING]], squash: [[0, 0]], hp: [[0, 0]], scan: [[0, 0]], fan: [[0, 0.3]], curl: [[0, 0]], feel: [[0, 0.2]], arch: [[0, 0]], long: [[0, 0]], twist: [[0, 0]], bend: [[0, 0]], roll: [[0, 0]], perk: [[0, 0]], shake: [[0, 0]] };
    // it sinks, swings its whole front up over its tail and hangs there a moment, still rising; then all of it comes down, and its back follows its fists. No two alike: the second comes round from one side, the last is the highest
    for (let i = 0; i < n; i++) {
      const h = S.windup + i * S.every, d = i ? S.every * 0.56 : S.windup * 0.95, b = h - d, s = [0.15, 1, -0.35][i % 3], l = i === n - 1 ? 1.2 : 1; this.marks.push({ h, at: h + S.fuse, plates: [] });
      for (const [k, c] of ARMS.entries()) blow(K[c], h, d * (k ? 0.8 : 0.95), 0.1, min(0.26, S.every * 0.45));   // (one fist goes up after the other)
      heave(K, h, d, l);
      const at = (c, sink, top, hit, rest) => K[c].push([b + d * 0.22, sink], [b + d * 0.66, top * 0.9], [h - 0.055, top], ...(c === 'arch' ? [[h + 0.08, hit]] : [[h, hit, 'in']]), [h + 0.22, rest]);
      at('rear', 0.22, 1.02 * l, 0.02, 0.3); at('y', STANDING - 0.014, STANDING + 0.016, STANDING - 0.014, STANDING); at('ahead', 0.012, -0.036, 0.05, 0.004); at('long', -0.5, 0.35, 1, 0); at('arch', 0.7, -0.75, 0.9, 0); at('hp', -0.15, 0.32, -0.42, 0); at('squash', 0.2, -0.2, 0.1, 0); at('curl', 0.2, 0.24, -0.5, -0.05); at('fan', 0.05, 0.7, 1, 0.35); at('perk', -0.4, 0.8, -0.8, 0); at('feel', 0.1, 0, 0.9, 0.3);
      at('twist', 0.1 * s, 0.34 * s, -0.22 * s, 0); at('roll', 0, 0.12 * s, -0.07 * s, 0); at('bend', 0.1 * s, 0.4 * s, -0.35 * s, 0); K.shake.push([h - 0.2, 0], [h - 0.06, 0.35 * l], [h, 0]); K.squash.push([h + 0.21, 0]); K.hot.push([h - 0.15, 0.5], [h, 1], [h + 0.15, 0.2]);
    }
    this.play('lift', S.windup + (n - 1) * S.every + S.fuse + S.settle, K); sfx.saltCock();
  }
  lift(S) {
    const t = this.t; this.turnTo(atan2(this.px - this.x, this.pz - this.z), 5, this.dt); this.kneel();
    for (const m of this.marks) {
      if (this.now(m.h - STAMP)) this.stamp();
      if (this.now(m.h)) {
        this.pound(1); this.skid(); if (this.near) sfx.saltRun(S.fuse);
        const from = this.front(FRONT + 0.06), X = this.px, Z = this.pz, v = hypot(this.vx, this.vz), up = this.marks.flatMap((q) => q.plates.map((p) => p.o));
        const first = this.plateAt(X, Z, up); if (first !== null) m.plates.push({ o: first });
        // angry: the next one too, on the way you're going, or the side away from its fists
        if (this.e.angry && first !== null) { const a = v > 0.08 ? atan2(this.vx, this.vz) : atan2(X - from.x, Z - from.z) + (this.marks.indexOf(m) % 2 ? 1.6 : -1.6), C = this.plates.outline(first), o = this.plateAt(C.x - this.home.x + sin(a) * (C.r + 0.05), C.z - this.home.z + cos(a) * (C.r + 0.05), [...up, first]); if (o !== null) m.plates.push({ o }); }
        for (const p of m.plates) {
          const q = p.q = this.plates.outline(p.o), x = q.x - this.home.x, z = q.z - this.home.z, l = hypot(x - from.x, z - from.z) || 1;
          p.w = this.warn('disc', x, z, this.plates.cover(p.o), this.tele('plate'), _a.set(1, 1, 1), _c.set(q.r, S.height, q.r));
          this.lights.push({ x: from.x, z: from.z, X: x, Z: z, nx: (x - from.x) / l, nz: (z - from.z) / l, l, w: Math.random() * 6, t: 0, secs: S.run });
        }
      }
      if (t >= m.h && t < m.at - 1e-7) for (const p of m.plates) this.fill(p.w, (t - m.h) / S.fuse);
      if (!this.now(m.at)) continue;
      let caught = false;
      for (const p of m.plates) {
        const q = p.q, x = q.x - this.home.x, z = q.z - this.home.z, c = this.spot(x, z, new THREE.Vector3(), 0.01), O = this.owner; this.drop(p.w); p.w = null;
        const on = this.plates.hits(p.o, this.P, this.jelly, S.height); this.plates.kick(p.o, S.up, S.air);
        if (on && !caught) { caught = true; this.struck(S.dmg, c, S.knock, S.launch); }
        for (let i = 0; i < 10; i++) { const [a, b] = q.points[(i * 7) % q.points.length]; this.streak(_w.set(a, this.jungle.land.at(a, b) + 0.015, b), (a - q.x) * 3, (b - q.z) * 3, 0.014); }
        O.fx.impact(c, this.color, 0.035, 12); this.dust(x, z, 8); this.quake(x, z, 1.4);
        m.down = t + S.air; m.fell = m.fell || [x, z];
      }
      if (m.plates.length) { if (this.near) sfx.saltLift(); juice.feel('impact-big'); }
    }
    for (const m of this.marks) if (m.down && this.now(m.down)) { if (this.near) sfx.saltFall(); this.dust(m.fell[0], m.fell[1], 8); juice.feel('hit'); }
    return t >= this.secs;
  }
  // the plate at (x, z), or the nearest one to it that isn't in `not` (one it has just marked is on its way up, or down)
  plateAt(x, z, not) {
    for (let d = 0; d < 0.5; d += 0.06) for (let i = 0; i < (d ? 10 : 1); i++) { const a = i / 10 * TAU + d * 9, X = this.home.x + x + sin(a) * d, Z = this.home.z + z + cos(a) * d, o = this.plates.under(X, Z); if (!not.includes(o) && abs(this.jungle.land.at(X, Z) - this.home.y) < 0.2) return o; }
    return null;
  }

  // The double strike: a circle on you till it locks; it darts in, and one hammer lands in the middle of it; the same circle, wider,
  // fills again, and the other lands there, harder. After the last one that hammer is stuck. Angry: it does it all in a second place first
  twiceStart(S) {
    const angry = this.e.angry, w = (angry ? S.angryWindup : S.windup) * (this.round ? S.again : 1), h = w, g = w + S.second, last = this.round + 1 >= (angry ? S.angryDoubles : S.doubles), end = last ? g + 0.08 : g + S.settle;
    this.when = { w, h, g }; this.last = last; this.aim = null; this.hammer = this.round % 2; const c = ARMS[1 - this.hammer], d = ARMS[this.hammer], K = { cl: [[0, 0]], cr: [[0, 0]] };
    // the first arm is cocked all the way through its wind-up, for all to see; the second while the first is still down
    const m = h + S.second * 0.55, s = this.hammer ? 1 : -1, lock = h * S.lock, at = (c0, sink, still, reach, hit, up, last_, rest) => (K[c0] = [[0, STAND[c0]], [h * 0.3, sink], [lock, still], [h - 0.09, reach], [h, hit, 'in'], [h + 0.12, mix(hit, up, 0.2)], [m, up * 0.94 + STAND[c0] * 0.06], [g - 0.055, up], [g, last_, 'in'], [max(g + 0.07, end), rest]]);
    const hump = (t, v) => { const k = K.arch.find((q) => q[0] === t); k[0] += 0.06; k[1] = v; k.length = 2; };   // (its back comes a moment after its fists)
    K[c].push([w * 0.45, -0.94], [h - 0.05, -1], [h, 1, 'in'], [h + 0.1, 1], [h + 0.24, 0.25, 'out'], [h + 0.36, -0.1], [h + 0.5, 0]);
    K[d].push([h - 0.02, 0], [m - 0.04, -0.94], [g - 0.05, -1], [g, 1, 'in'], ...(last ? [] : [[g + 0.12, 1], [end, 0]]));
    // it stalks you, sunk between its legs and wound up with its tail swinging; goes low and long; and off the first blow it is thrown right up into the second, with all its weight and its tail over it
    at('rear', 0.5, 0.62, 0.8, 0.12, 1.12, 0, last ? 0 : 0.35); at('y', STANDING - 0.016, STANDING - 0.02, STANDING - 0.008, STANDING - 0.01, STANDING + 0.02, STANDING - 0.018, last ? STANDING - 0.01 : STANDING); at('ahead', -0.02, -0.036, 0.02, 0.045, -0.03, 0.055, last ? 0.02 : 0);
    at('long', -0.7, -1, 1.2, 0.8, 0.4, 1.2, 0.2); at('arch', 0.6, 0.85, -0.5, 0.6, -0.9, 1, last ? 0.5 : 0); hump(h, 0.6); hump(g, 0.9); at('squash', 0.2, 0.24, -0.15, 0.25, -0.25, 0.4, 0.2); at('hp', 0.12, 0.2, 0.15, -0.35, 0.34, -0.45, last ? -0.4 : 0); at('curl', 0.1, 0.18, -0.15, -0.35, 0.3, -1, last ? -0.3 : 0);
    at('twist', 0.12 * s, 0.36 * s, 0.4 * s, -0.4 * s, -0.42 * s, 0.4 * s, last ? 0.14 * s : 0); at('roll', 0.03 * s, 0.1 * s, 0.12 * s, -0.14 * s, -0.12 * s, 0.14 * s, 0); at('fan', 0.1, 0.1, 0, 0.9, 0.7, 1, last ? 1 : 0.3); at('perk', -0.4, -0.6, 0.6, -0.8, 1, -1, 0); at('feel', 0.5, 0, 0, 0.6, 0, 0.9, 0.3);
    heave(K, h, h * 0.6); heave(K, g, S.second * 0.55, 1.15);
    K.bend = [[0, 0], [h * 0.2, 0.3 * s], [h * 0.42, -0.34 * s], [h * 0.62, 0.4 * s], [h - 0.09, 0.1 * s], [h, -0.35 * s, 'out'], [m, -0.45 * s], [g - 0.05, -0.4 * s], [g + 0.02, 0.45 * s, 'out'], [max(g + 0.07, end), 0.1 * s]];
    this.play('twice', end, { ...K, look: [[0, 1], [g, 0.6]], scan: [[0, 0]], fuss: [[0, 0]], hot: [[0, 0.1], [h - 0.05, 0.9], [h + 0.06, 0.4], [g - 0.05, 1.2], [g + 0.1, 0]], shake: [[0, 0], [m, 0], [g - 0.06, 0.45], [g, 0]] });
    sfx.saltCock();
  }
  twice(S) {
    const t = this.t, { h, g } = this.when, lock = h * S.lock;
    if (!this.aim) {                                                   // the circle stays on you, as far as it could go
      const x = this.px, z = this.pz, a = this.far < 0.03 ? this.yaw : atan2(x - this.x, z - this.z), far = this.far, run = far > LAND ? this.runway(sin(a), cos(a), min(S.dart, far - LAND)) : 0, back = far < LAND ? this.runway(-sin(a), -cos(a), LAND - far) : 0;
      const d = far > LAND ? min(far, run + LAND) : far; this.turnTo(a, 7, this.dt, TURN * 2);
      const cx = this.x + sin(a) * d, cz = this.z + cos(a) * d, way = run - back;
      if (!this.marks[0]) this.marks[0] = { w: this.warn('dome', cx, cz, this.owner.flat, this.tele('circle'), _a.setScalar(S.radius), _c.setScalar(S.radius)) };
      this.place(this.marks[0].w, cx, cz, 0);
      if (t >= lock) { this.aim = { x: cx, z: cz, a, sx: this.x, sz: this.z, ex: this.x + sin(a) * way, ez: this.z + cos(a) * way, yaw: this.yaw }; for (const i of [0, 1]) this.aimFist(i, cx, cz); if (abs(way) > 0.1) this.dust(this.x - sin(a) * 0.1, this.z - cos(a) * 0.1, 5); }
    }
    const A = this.aim, M = this.marks;
    if (A) {                                                           // darting in: it is there just before its hammer is
      const k = smooth(lock, h - 0.07, t), x = mix(A.sx, A.ex, k), z = mix(A.sz, A.ez, k), l = 1 - exp(-28 * this.dt); this.x = x; this.z = z; this.yaw += wrap(A.a - this.yaw) * (1 - exp(-16 * this.dt));
      if (k < 1) for (const f of this.feet) { this.wants(f.i, _a); f.x += (_a.x - f.x) * l; f.z += (_a.z - f.z) * l; const u = t * 42 + (SETS[0].includes(f.i) ? 0 : PI) - (f.i >> 1), v = hypot(this.gx, this.gz), s = min(0.03, v * 0.03) * cos(u) / max(v, 1e-4); f.x += this.gx * s * l; f.z += this.gz * s * l; f.t = 1; f.up = min(0.018, v * 0.02) * max(0, -sin(u)); } else for (const f of this.feet) if (f.t >= 1) { if (f.up) f.up = 0; this.wants(f.i, _a); if (hypot(_a.x - f.x, _a.z - f.z) > 0.025) this.step(f.i, _a.x, _a.z, 0.12, 0.01); }
    }
    if (M[0].w) this.fill(M[0].w, t / h);
    const land = (r, dmg, push, k) => { const c = this.spot(A.x, A.z, new THREE.Vector3()); this.drop(M[M.length - 1].w); M[M.length - 1].w = null; sfx.saltCrack(k); juice.feel('impact-big'); if (blastHits(c, r, this.P, this.jelly)) this.struck(dmg, c, push); this.crack(A.x, A.z, k); this.shatter(A.x, A.z, r, k); };
    if (this.now(h - STAMP) || this.now(g - STAMP)) this.stamp();
    if (this.now(h)) {
      this.skid(); land(S.radius, S.dmg, S.knock, 1);
      const R = S.radius * S.grow; M.push({ w: this.warn('dome', A.x, A.z, this.owner.flat, this.tele('circle'), _a.setScalar(R), _c.setScalar(R)) });
    }
    if (M[1]?.w) this.fill(M[1].w, (t - h) / S.second);
    if (this.now(g)) this.skid();
    if (this.now(g)) land(S.radius * S.grow, S.dmg2, S.knock * 1.3, 1.6);
    if (t < this.secs) return false;
    if (this.last) return true;
    this.round++; this.marks = []; this.twiceStart(S); return false;
  }

  // ---- beaten: it isn't broken, it's well
  beaten() { this.marks = []; this.clearPrints(); this.healed = true; this.salt0 = this.salt; this.play('heal', HEAL.secs, HEAL.keys); }
  // for the rest of the run (elites.js decor): it lives on its high ground (saltwright-life.js)
  after(dt, P, quiet) {
    const you = this.sense(dt, P, quiet), yaw0 = this.yaw; this.jelly ||= { height: 0.1 };
    let free = true;
    if (this.move === 'heal') {
      free = this.t > HEAL.up + 0.3;
      const u = clamp((this.t - HEAL.rise[0]) / (HEAL.rise[1] - HEAL.rise[0]), 0, 1); this.line = u > 0 ? mix(-0.02, 1.15, u) : -1; this.salt = this.salt0 * (1 - u); this.rage = max(0, this.rage - dt);
      if (this.now(HEAL.rise[0])) sfx.saltHeal();
      if (this.now(HEAL.rise[1])) this.quake(this.x, this.z, 1.6);
      if (this.t >= HEAL.rise[1]) { this.sick = 0; this.line = -1; this.rage = 0; }
      if (this.now(HEAL.up)) { this.bounce(2); this.dust(this.x, this.z, 6); }
      if (this.now(HEAL.call)) this.say('well');
      if (this.t > HEAL.up) this.turnTo(you, 2, dt);
      if (this.t >= HEAL.secs) this.life.start();
    } else free = this.life.update(dt, you);
    this.going(dt, yaw0);
    this.plates.update(dt); this.walk(dt, free); this.draw(dt, you);
  }

  // ---- what it's doing now, onto the model
  draw(dt, toward) {
    const B = this.base, O = this.pose, K = this.keys, t = this.t, e = this.e, c = this.clock, M = this.model, calm = this.quiet ? 0 : 1, F = this.feet, w = 3 / this.fade, ease = exp(-w * dt);
    // a new move takes over what is left of the last one, and its speed, and lets both die away
    for (const q of CH) {
      const v = K[q] ? flow(K[q], t) : STAND[q], was = B[q]; if (this.cut) { this.off[q] = was - v; this.offV[q] = clamp(this.rate[q], -6, 6); }
      const d = this.off[q], u = this.offV[q] + w * d; this.off[q] = (d + u * dt) * ease; this.offV[q] = (this.offV[q] - w * u * dt) * ease;
      O[q] = B[q] = v + this.off[q]; if (dt > 0) this.rate[q] = (B[q] - was) / dt;
    }
    this.cut = false; this.beat += dt * (e?.angry && !this.healed ? 1.7 : 1);
    this.idle += ((this.move === 'stand' ? 1 : 0) - this.idle) * (1 - exp(-9 * dt));
    if (this.idle > 0.01) {                                            // never still: its weight goes from side to side, its fists with it, both eyes on you but for a glance
      const b = this.beat, on = this.idle * calm, s = on * sin(b * 2.6), u = on * sin(b * 5.2 + 0.6); O.scan = mix(O.scan, 0.1 + 0.6 * smooth(0.8, 1, sin(c * 0.9)), this.idle); O.fuss += this.idle * 0.5 * smooth(0.3, 0.9, sin(c * 1.7)); O.feel += this.idle * 0.25 * sin(b * 0.9);
      O.aside += 0.012 * s; O.roll -= 0.045 * s; O.twist += on * 0.10 * sin(b * 2.6 + 0.7); O.htilt += on * 0.12 * sin(b * 1.3); O.y += 0.0035 * u; O.rear += on * 0.07 * sin(b * 2.6 + 1.4); O.bend += on * 0.14 * sin(b * 1.3 - 0.8); O.arch += 0.12 * u; O.fan += on * 0.2 * sin(b * 1.3);
    }
    // a hit rocks it: its front thrown up and aside, its eyes pulled in, its tail flicked up. Hits that come fast rock it less each, and an attack goes on through them
    const pop = e?.dead ? 0 : e?.hitPop || 0, alive = e?.dead ? 0 : 1, struck = pop > this.pop + 0.05;
    if (struck) {
      const k = min(1, (c - this.ouch) / 0.45) * (e.state === 'windup' ? 0.45 : 1), s = e.flinchSide || 1; this.ouch = c;
      this.tip.v += 6 * k; this.turn.v += 6 * s * k; this.lean.v += 4 * s * k; this.wave.v -= 14 * k; this.sway.v -= 7 * s * k; this.perk.v -= 26 * k; this.jig.v += 2.5 * k; if (this.move === 'stand') { this.mx -= sin(toward) * 0.35 * k; this.mz -= cos(toward) * 0.35 * k; }
    }
    this.pop = pop; O.roll += (e?.flinch || 0) * 0.4 * alive; O.pitch += (e?.tilt || 0) * 0.3 * alive; O.squash += pop * 0.2; O.fan += pop * 0.4;
    // its body rides on its legs: up as three swing through, off the side that's up; and all of it has weight
    const upL = F[0].up + F[2].up + F[4].up, upR = F[1].up + F[3].up + F[5].up, h = min(dt, 0.1), front = swing(this.reared, O.rear, 13, 0.32, h) - O.rear;
    O.y += swing(this.bob, 0.26 * (upL + upR), 24, 0.5, h) * calm; O.pitch += (swing(this.tip, clamp(this.gaining * 0.035, -0.16, 0.16), 15, 0.36, h) * 0.7 + 1.6 * (F[0].up + F[1].up - F[4].up - F[5].up)) * calm;
    O.roll += (swing(this.lean, clamp(this.turning * -0.05, -0.16, 0.16) + 1.6 * (upR - upL), 15, 0.42, h)) * calm; O.twist += swing(this.turn, clamp(this.turning * 0.07, -0.2, 0.2), 13, 0.4, h) * calm;
    O.sway += swing(this.sway, 12 * (upR - upL) - this.turning * 0.14, 11, 0.4, h) * calm; O.arch = 1.2 * Math.tanh(O.arch + (front * 0.8 + swing(this.wave, 0, 15, 0.24, h)) * calm); O.hp += front * 0.35 * calm; O.rear += this.tip.x * 0.9 * calm; O.perk += swing(this.perk, 0, 12, 0.5, h) * calm; O.squash += clamp(swing(this.jig, 0, 12.2, 0.41, h) * 0.05, -0.3, 0.3) * calm;
    if (struck && this.hurtAt < c - 0.25 && this.near) { this.hurtAt = c; sfx.saltHurt(); }
    this.voice += dt; if (this.voice < 1) O.fuss = max(O.fuss, smooth(0.02, 0.12, this.voice) * smooth(1, 0.5, this.voice));
    const want = clamp(wrap(toward - this.yaw), -1.1, 1.1) * O.look; this.gaze += (want - this.gaze) * (1 - exp(-6 * dt)); O.hyaw += this.gaze;
    O.yaw = this.yaw; O.x = this.x + sin(this.yaw) * O.ahead + cos(this.yaw) * O.aside; O.z = this.z + cos(this.yaw) * O.ahead - sin(this.yaw) * O.aside;
    for (const q in M.pose) M.pose[q] = O[q];
    M.look.copy(this.P || this.home).y += 0.05; M.sick = this.sick; M.line = this.line; M.hope = this.healed ? 1 : this.met ? 0.2 : 0.1; M.rage = this.rage; M.salt = this.salt;
    M.uniforms.uFlash.value = pop * LOOK.num('saltwright-flash', 0.14); M.uniforms.uGround.value = this.home.y;
    if (this.owner?.unseen(e)) return; this.owed += dt; if (this.far > 2.6 && e?.state !== 'windup' && ++this.skip % 4) return;
    M.update(this.owed); this.owed = 0;
  }
}
