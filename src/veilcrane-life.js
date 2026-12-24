// The healed Veilcrane's days (src/veilcrane.js hands over here once it's well): it strolls about its high ground, and
// wherever it stops it does something else: pokes at the moss for a sip of nectar, looks about, preens, stretches a
// leg and half its veil, dozes on one leg, greets you when you come up to it, and every few stops, on the Elderbell's
// beat, it dances. Nothing runs on a loop: what comes next, where, how long and how often is rolled anew each time,
// never the same thing twice in a row, and it always walks somewhere else first.
//
// A new thing for it to do is one entry in ACTS: `odds`, and a `make` that rolls its `secs`, its `keys` (as in
// veilcrane.js) and what happens when (`cues`: [time, do]).
import { smooth } from './veilcrane-model.js';
import { sfx } from './sfx.js';
import { BEAT } from './jungle-elder.js';

const TAU = Math.PI * 2, { sin, cos, hypot, atan2, PI, abs, min, max } = Math, random = () => Math.random();   // (a story swaps Math.random for a seeded one)
const roll = (a, b) => a + (b - a) * random(), side = () => (random() < 0.5 ? -1 : 1), wrap = (a) => atan2(sin(a), cos(a));
const PACE = 0.15, ROOM = 0.24;                                         // m/s it strolls at; how much room it leaves you (m)
export const GAIT = { long: 0.55, high: 0.055, lead: 0.85, hold: 1.12 };   // long, high, unhurried steps (s, m; lead, hold: s of walking a foot lands ahead and stays behind)
// how it carries itself when nothing says otherwise
const WELL = { look: [[0, 0]], hope: [[0, 0.85]], crest: [[0, 0.5]], hf: [[0, 0.1]], hy: [[0, 0.44]], hp: [[0, -0.14]], y: [[0, 0.23]], pitch: [[0, 0.12]], open: [[0, 0.08]], lift: [[0, -0.32]], droop: [[0, 0.5]], ruffle: [[0, 0.06]] };

export const ACTS = {
  // two to five pokes at the moss, its head going from place to place just over it, then up, and the sip runs down its neck
  poke: { odds: 5, make() {
    const n = 2 + Math.floor(random() * 3.6), cues = [], K = { dip: [[0, 0]], y: [[0, 0.23], [0.7, 0.186]], pitch: [[0, 0.12], [0.7, -0.35]], hf: [[0, 0.1], [0.75, 0.215]], hy: [[0, 0.44], [0.75, 0.17]], hp: [[0, -0.14], [0.75, -1]], arch: [[0, 0], [0.65, 1]], hr: [[0, 0]], hyaw: [[0, 0]], tilt: [[0, 0]], crest: [[0, 0.5], [0.7, 0.15]], jaw: [[0, 0]], lift: [[0, -0.32], [0.7, -0.05]], open: [[0, 0.08], [0.7, 0.2]] };
    let t = 0.8;
    for (let i = 0; i < n; i++) {
      const x = roll(-0.055, 0.055), rest = roll(0.12, 0.5), stay = roll(0.05, 0.2);
      K.hr.push([t, x]); K.hyaw.push([t, -x * 5]); K.hf.push([t, roll(0.2, 0.235)]);
      if (random() < 0.45) { K.tilt.push([t, 0], [t + 0.16, 0.5 * side()], [t + 0.16 + rest, 0]); t += 0.16; }   // (it looks at it with one eye first)
      t += rest; K.dip.push([t, 0], [t + 0.09, 1, 'in'], [t + 0.09 + stay, 1], [t + 0.3 + stay, 0]); K.jaw.push([t, 0], [t + 0.07, 0.3], [t + 0.12 + stay, 0]);
      cues.push([t + 0.09, (c) => c.pecks()]); t += 0.32 + stay;
    }
    for (const [k, v] of Object.entries({ y: 0.186, pitch: -0.35, hf: 0.215, hy: 0.17, hp: -1, arch: 1, hr: 0, hyaw: 0, crest: 0.15, lift: -0.05 })) K[k].push([t, v]);
    for (const [k, v] of Object.entries({ y: 0.234, pitch: 0.2, hf: 0.085, hy: 0.465, hp: 0.3, arch: 0, crest: 0.6, lift: -0.32 })) K[k].push([t + 0.65, v, 'out']);
    K.throat = [[0, 0], [t + 0.42, 0], [t + 0.52, 1], [t + 1.25, 0]]; K.hp.push([t + 1.1, 0.25], [t + 1.6, -0.14]); K.eye = [[t + 0.6, 1], [t + 0.8, 0.25], [t + 1.2, 0.3], [t + 1.5, 1]];
    return { secs: t + 1.8, keys: K, cues };
  } },
  // up on its toes, looking about: quick turns of the head, each held a different while, some of them to you
  gaze: { odds: 3, make() {
    const K = { hyaw: [[0, 0]], tilt: [[0, 0]], look: [[0, 0]], hy: [[0, 0.44], [0.5, 0.475]], hf: [[0, 0.1], [0.5, 0.085]], hp: [[0, -0.14], [0.5, 0]], y: [[0, 0.23], [0.5, 0.24]], crest: [[0, 0.5], [0.4, 0.95, 'back']] };
    let t = 0.4;
    for (let i = 0, n = 3 + Math.floor(random() * 3); i < n; i++) {
      const you = random() < 0.35 ? 1 : 0, a = you ? 0 : roll(0.3, 1.25) * side(), q = random() < 0.4 ? 0.45 * side() : 0, stay = roll(0.35, 1.5);
      K.hyaw.push([t + 0.13, a], [t + 0.13 + stay, a]); K.look.push([t + 0.13, you], [t + 0.13 + stay, you]); K.tilt.push([t + 0.2, q], [t + 0.1 + stay, q]); t += 0.13 + stay;
    }
    for (const k of ['hyaw', 'look', 'tilt']) K[k].push([t + 0.4, 0]);
    return { secs: t + 0.4, keys: K };
  } },
  // its head round to its back, drawing plumes through its beak, then it shakes itself out
  preen: { odds: 3, make() {
    const s = side(), n = 3 + Math.floor(random() * 3), cues = [], at = (v) => [[0, 0], [0.8, v * s]], K = { hyaw: at(2.0), hr: at(0.062), hf: [[0, 0.1], [0.8, 0.005]], hy: [[0, 0.44], [0.8, 0.3]], hp: [[0, -0.14], [0.8, -0.62]], arch: [[0, 0], [0.8, 0.35]], roll: at(-0.10), eye: [[0.5, 1], [0.9, 0.45]], crest: [[0, 0.5], [0.8, 0.2]], lift: [[0, -0.32], [0.9, 0.12]], open: [[0, 0.08], [0.9, 0.4]], ruffle: [[0, 0.06], [1, 0.5]], jaw: [[0.8, 0]] };
    let t = 0.95;
    for (let i = 0; i < n; i++) { const w = roll(0.35, 0.8), d = roll(0.02, 0.06); K.hf.push([t, 0.0], [t + w, -d]); K.hy.push([t, roll(0.265, 0.3)], [t + w * 0.8, 0.315]); K.hp.push([t, -0.8], [t + w, -0.4]); K.jaw.push([t, 0.25], [t + w, 0.05]); t += w + 0.14; }
    for (const [k, v] of Object.entries({ hyaw: 0, hr: 0, hf: 0.1, hy: 0.45, hp: 0, arch: 0, roll: 0, eye: 1, crest: 0.7, lift: -0.3, open: 0.1, jaw: 0 })) K[k].push([t, K[k].at(-1)[1]], [t + 0.7, v]);
    K.ruffle.push([t + 0.5, 0.4], [t + 0.66, 1.2, 'out'], [t + 1.3, 0.1]); cues.push([t + 0.6, (c) => c.shakes()]);
    return { secs: t + 1.6, keys: K, cues };
  } },
  // the left leg and the left half of its veil, out and back, as long as they go
  stretch: { odds: 2, make() {
    const w = roll(1.5, 2.6), e = 0.9 + w;
    return { secs: e + 1.5, cues: [[e + 0.75, (c) => c.shakes()]], keys: {
      roll: [[0, 0], [0.8, -0.16], [e, -0.18], [e + 0.7, 0]], pitch: [[0, 0.12], [0.9, -0.12], [e, -0.14], [e + 0.6, 0.12]], y: [[0, 0.23], [0.9, 0.236]], hf: [[0, 0.1], [0.9, 0.17], [e, 0.18], [e + 0.7, 0.1]], hy: [[0, 0.44], [0.9, 0.38], [e, 0.375], [e + 0.7, 0.45]], hp: [[0, -0.14], [0.9, 0.15], [e, 0.2], [e + 0.7, -0.14]],
      openL: [[0.1, 0], [0.9, 0.85], [e, 0.92], [e + 0.6, 0]], liftL: [[0.1, 0], [0.9, 0.3], [e, 0.38], [e + 0.6, 0]], sweepL: [[0.1, 0], [0.9, 0.35], [e, 0.4], [e + 0.6, 0]], droopL: [[0.1, 0], [0.9, -0.35], [e, -0.4], [e + 0.6, 0]],
      airL: [[0.15, 0], [0.8, 0.7], [e, 0.75], [e + 0.45, 0]], eye: [[0.4, 1], [0.9, 0.3], [e, 0.25], [e + 0.5, 1]], ruffle: [[e + 0.6, 0.06], [e + 0.78, 1.1, 'out'], [e + 1.4, 0.06]] } };
  } },
  // on one leg, its head laid along its back among the plumes, eyes nearly shut; once it peeps
  doze: { odds: 1.5, make() {
    const s = side(), w = roll(5, 9), e = 1.4 + w, peep = 1.4 + w * roll(0.35, 0.65);
    return { secs: e + 1.2, keys: { airL: [[0.2, 0], [0.9, 1], [e + 0.3, 1], [e + 0.9, 0]], tuck: [[0.2, 0], [0.9, 0.9], [e + 0.3, 0.9], [e + 0.9, 0]], roll: [[0, 0], [0.9, 0.05], [e, 0.05], [e + 0.9, 0]], y: [[0, 0.23], [1.4, 0.217], [e, 0.215], [e + 1, 0.23]],
      hyaw: [[0, 0], [1.4, 2.3 * s], [e, 2.35 * s], [e + 0.8, 0]], hr: [[0, 0], [1.4, 0.055 * s], [e, 0.055 * s], [e + 0.8, 0]], hf: [[0, 0.1], [1.4, -0.015], [e, -0.02], [e + 0.8, 0.1]], hy: [[0, 0.44], [1.4, 0.285], [peep, 0.28], [peep + 0.2, 0.325], [peep + 0.7, 0.32], [peep + 1.1, 0.28], [e, 0.275], [e + 0.8, 0.45]], hp: [[0, -0.14], [1.4, -0.5], [e, -0.55], [e + 0.8, -0.1]], arch: [[0, 0], [1.4, 0.35], [e, 0.35], [e + 0.8, 0]], crest: [[0, 0.5], [1.4, 0.05], [e, 0.03], [e + 0.7, 0.6]],
      eye: [[0.3, 1], [1.5, 0.08], [peep, 0.06], [peep + 0.15, 0.7], [peep + 0.6, 0.6], [peep + 0.9, 0.06], [e, 0.06], [e + 0.3, 1]], ruffle: [[0, 0.06], [1.2, 0.35], [e, 0.35], [e + 0.7, 0.06]], droop: [[0, 0.5], [1.4, 0.7], [e, 0.7], [e + 0.8, 0.5]] } };
  } },
  // you came up to it: it looks, cocks its head, and bobs to you, with a word
  greet: { odds: 0, make() {
    const s = side(), e = 1.9 + roll(0, 0.5);
    return { secs: e + 0.9, faces: true, cues: [[0.75, (c) => c.say('well')]], keys: { look: [[0, 0], [0.3, 1], [e, 1], [e + 0.8, 0.3]], tilt: [[0.35, 0], [0.55, 0.5 * s], [0.95, 0.45 * s], [1.2, 0]], crest: [[0, 0.5], [0.4, 1, 'back'], [e, 0.8]], hy: [[0, 0.44], [0.4, 0.43], [1.1, 0.42], [1.45, 0.27], [e, 0.33], [e + 0.6, 0.43]], hf: [[0, 0.1], [1.1, 0.13], [1.45, 0.225], [e, 0.18], [e + 0.6, 0.1]], hp: [[0, -0.14], [0.5, -0.4], [1.45, -0.7], [e, -0.5], [e + 0.6, -0.2]],
      pitch: [[0, 0.12], [1.1, 0.1], [1.45, -0.2], [e, 0], [e + 0.5, 0.12]], open: [[0, 0.08], [0.6, 0.35, 'back'], [1.45, 0.6], [e + 0.5, 0.1]], lift: [[0, -0.32], [0.6, 0], [1.45, 0.25], [e + 0.5, -0.32]], hope: [[0, 0.85], [0.6, 1]] } };
  } },
};
// the dance, one Elderbell beat long: on the beat it opens and turns once on one leg, then bows and gathers for the next
export const DANCE = { secs: BEAT, keys: {
  look: [[0, 0], [2.3, 0], [2.8, 1], [5.2, 1], [6, 0]], y: [[0, 0.243], [1.2, 0.25], [2.4, 0.226], [3.5, 0.18], [4.3, 0.18], [5.3, 0.2], [6, 0.243, 'back']], pitch: [[0, 0.3], [2, 0.32], [3.5, -0.34], [4.3, -0.34], [5.4, 0], [6, 0.3, 'back']], roll: [[0, 0], [0.6, 0.12], [1.4, -0.08], [2.2, 0]],
  hf: [[0, 0.085], [2.2, 0.09], [3.5, 0.215], [4.3, 0.215], [5.4, 0.13], [6, 0.085]], hy: [[0, 0.46], [2.2, 0.455], [3.5, 0.13], [4.3, 0.125], [5.4, 0.34], [6, 0.46, 'back']], hp: [[0, 0.1], [2.2, -0.15], [3.5, -1], [4.3, -1], [5.4, -0.2], [6, 0.1]], arch: [[0, 0], [2.4, 0], [3.4, 1], [4.4, 1], [5.5, 0.1], [6, 0]],
  eye: [[2.6, 1.05], [3.5, 0.1], [4.3, 0.1], [4.8, 1.05]], crest: [[0, 1], [3.5, 0.8], [5.4, 0.55], [6, 1, 'back']], hope: [[0, 1]], ruffle: [[0, 0.55], [1.2, 0.1], [5.6, 0.05], [6, 0.55, 'out']], open: [[0, 1], [2.4, 1], [3.5, 0.8], [5.3, 0.35], [6, 1, 'back']], lift: [[0, 0.6], [0.8, 0.15], [1.8, 0.4], [3.5, 0.45], [5.3, -0.3], [6, 0.6, 'back']], wheel: [[0, 0.55], [0.5, 0], [2.3, 0], [3.5, 1], [4.4, 1], [5.4, 0.1], [6, 0.55]], droop: [[0, 0.1], [2.4, 0.3], [3.5, 0.1], [4.4, 0.1], [5.4, 0.5], [6, 0.1]],
  airL: [[0, 0.2], [0.2, 1], [1.9, 1], [2.2, 0], [5.8, 0], [6, 0.2]], tuck: [[0, 1]] } };
// the dance's other phrase, a beat long too: two springs into the air under the open veil, the second coming round, and a toss of the head
export const PRANCE = { secs: BEAT, air: [[0.42, 0.98], [1.75, 2.45]], keys: { hope: [[0, 1]], look: [[0, 0.4], [2.6, 0], [3.4, 1], [6, 0.4]],
  y: [[0, 0.2], [0.34, 0.165], [0.42, 0.2, 'in'], [0.7, 0.30, 'out'], [0.98, 0.19, 'in'], [1.1, 0.165], [1.6, 0.16], [1.75, 0.2, 'in'], [2.1, 0.345, 'out'], [2.45, 0.19, 'in'], [2.6, 0.158], [3.2, 0.225], [4.2, 0.19], [4.7, 0.245, 'back'], [6, 0.243]], pitch: [[0, 0.1], [0.34, -0.1], [0.6, 0.4], [1, 0], [1.6, -0.18], [1.95, 0.5], [2.5, -0.05], [3.2, 0.12], [4.2, -0.28], [4.7, 0.34, 'back'], [6, 0.3]],
  open: [[0, 0.9], [0.34, 0.6], [0.6, 1], [1.6, 0.6], [2, 1], [3.2, 0.5], [4.7, 0.9], [6, 1]], lift: [[0, 0.5], [0.34, 0.9], [0.58, -0.35, 'in'], [0.95, 0.6], [1.6, 0.95], [1.95, -0.4, 'in'], [2.4, 0.7], [3.2, 0], [4.2, -0.2], [4.8, 0.6, 'back'], [6, 0.6]], droop: [[0, 0.2], [0.6, 0.45], [1.6, 0.15], [2, 0.45], [3.2, 0.4], [6, 0.1]], wheel: [[3.8, 0], [4.9, 0.55], [6, 0.55]],
  hy: [[0, 0.42], [0.34, 0.36], [0.65, 0.48], [1.05, 0.38], [1.6, 0.34], [2.05, 0.49], [2.6, 0.37], [3.2, 0.42], [4.2, 0.19], [4.7, 0.475, 'back'], [6, 0.46]], hf: [[0, 0.09], [3.2, 0.1], [4.2, 0.2], [4.7, 0.06, 'back'], [6, 0.085]], hp: [[0, 0], [0.6, 0.35], [1.1, -0.3], [2, 0.45], [2.6, -0.35], [4.2, -1], [4.75, 0.6, 'back'], [5.4, 0.1], [6, 0.1]], arch: [[3.4, 0], [4.2, 0.7], [4.6, 0]],
  airL: [[0.42, 0], [0.52, 1], [0.9, 1], [0.98, 0], [1.75, 0], [1.85, 1], [2.36, 1], [2.45, 0]], airR: [[0.42, 0], [0.52, 1], [0.9, 1], [0.98, 0], [1.75, 0], [1.85, 1], [2.36, 1], [2.45, 0]], tuck: [[0.42, 0], [0.7, 0.4], [0.95, 0], [1.75, 0], [2.1, 0.5], [2.4, 0]], crest: [[0, 0.8], [0.6, 1], [4.2, 0.4], [4.7, 1, 'back']], ruffle: [[0, 0.1], [0.98, 0.1], [1.05, 0.7, 'out'], [1.5, 0.1], [2.45, 0.1], [2.52, 0.9, 'out'], [3.2, 0.1]] } };

export class Life {
  constructor(crane) { this.c = crane; this.last = []; this.act = null; this.due = 2; this.left = 0; this.shy = 4; this.turn = 1; }
  // ground it can stand on: level, on its own high ground
  level(x, z) {
    const c = this.c, W = c.e.spec.wake, X = c.home.x + x, Z = c.home.z + z;
    return X > W.min[0] + 0.12 && X < W.max[0] - 0.2 && Z > W.min[2] + 0.12 && Z < W.max[2] - 0.2 && abs(c.model.ground(x, z)) < 0.06;
  }
  // is the way from here to there all level, and are you out of it?
  clear(x, z) {
    const c = this.c, dx = x - c.x, dz = z - c.z, d = hypot(dx, dz), n = Math.ceil(d / 0.06);
    for (let i = 1; i <= n; i++) if (!this.level(c.x + dx * i / n, c.z + dz * i / n)) return false;
    const u = max(0, min(1, ((c.px - c.x) * dx + (c.pz - c.z) * dz) / (d * d || 1)));
    return hypot(c.x + dx * u - c.px, c.z + dz * u - c.pz) > ROOM || hypot(c.px - c.x, c.pz - c.z) < ROOM && (c.px - c.x) * dx + (c.pz - c.z) * dz < 0;
  }
  // somewhere else to be, rather ahead of it than behind; with nowhere to go it does something else where it is
  stroll() {
    const c = this.c; let best = null, most = -1;
    for (let i = 0; i < 24; i++) {
      const a = roll(-PI, PI), d = roll(0.32, 0.95), x = c.x + sin(a) * d, z = c.z + cos(a) * d; if (!this.clear(x, z)) continue;
      const v = random() + 0.35 * cos(wrap(a - c.yaw)); if (v > most) { most = v; best = { x, z }; }
    }
    if (!best) { this.some(); return; }
    this.to = best; this.held = 0; this.act = null; c.play('stroll', 9e9, { ...WELL }); c.fade = 0.6;
  }
  begin(name) {
    const c = this.c, A = ACTS[name].make(); this.act = A; if (!A.faces) this.last = [name, this.last[0]];
    c.play(name, A.secs, { ...WELL, ...A.keys }); c.fade = 0.45;
  }
  // on the beat: `dance`, or its other phrase, `prance`
  dance(phrase) {
    const c = this.c, D = phrase === 'prance' ? PRANCE : DANCE, x = c.home.x + c.x, z = c.home.z + c.z, a = random() * TAU;
    c.spin = c.yaw; this.turn = side(); this.act = null; this.wait = false; this.danced = { x: c.x, z: c.z }; c.play(phrase, D.secs, D.keys); c.fade = 0.3;
    c.quake(c.x, c.z, 1.4); c.jungle.feed(x + cos(a) * 0.3, z + sin(a) * 0.3);
    if (c.near) { sfx.craneRuffle(); if (random() < 0.4) c.say('well'); }
  }
  // what now? Only ever asked when it has just finished something. It never dances where it last danced
  next() {
    if (this.c.move !== 'stroll') { this.stroll(); return; }
    if (this.due-- <= 0 && this.last[0] !== 'gaze' && hypot(this.c.x - this.danced.x, this.c.z - this.danced.z) > 0.25) { this.due = 2 + Math.floor(random() * 3); this.left = random() < 0.4 ? 2 : 1; this.waits(); return; }
    this.some();
  }
  // it looks about till the beat comes (that doesn't count as one of its acts)
  waits() { const l = this.last; this.begin('gaze'); this.last = l; this.wait = true; }
  // any of its acts but the last two, the likelier ones more often
  some() {
    let sum = 0; const can = Object.keys(ACTS).filter((k) => ACTS[k].odds && !this.last.includes(k)); for (const k of can) sum += ACTS[k].odds;
    let r = random() * sum; this.begin(can.find((k) => (r -= ACTS[k].odds) <= 0) || can[0]);
  }
  // `beat`: the Elderbell has just beaten
  tick(dt, you, beat) {
    const c = this.c; this.shy -= dt;
    if (c.move === 'dance' || c.move === 'prance') {
      if (beat) { if (--this.left <= 0) { this.next(); return; } this.dance(c.move === 'dance' ? 'prance' : 'dance'); }
      this.dancing(dt, you); return;
    }
    if (beat && this.wait) { this.dance(random() < 0.6 ? 'dance' : 'prance'); this.dancing(dt, you); return; }
    if (c.move === 'stroll') {
      const dx = this.to.x - c.x, dz = this.to.z - c.z, d = hypot(dx, dz), a = atan2(dx, dz), off = abs(wrap(a - c.yaw)), ahead = c.far < ROOM && cos(you - a) > 0.3;
      if (this.meets()) return;
      if (d < 0.02) { this.next(); return; }
      if (ahead && (this.held += dt) > 0.8) { this.stroll(); return; }   // (you're in its way: it goes somewhere else)
      c.turnTo(a, 2.4, dt);
      c.pace += ((ahead ? 0 : PACE * smooth(1.1, 0.35, off) * min(1, 0.25 + d / 0.12)) - c.pace) * (1 - Math.exp(-5 * dt)); c.speed = c.pace;
      const k = min(d, c.pace * dt) / (d || 1); c.x += dx * k; c.z += dz * k; return;
    }
    c.pace = 0;
    if (this.act?.faces) c.turnTo(you, 3, dt);
    const cues = this.act?.cues; if (cues) for (let i = 0; i < cues.length; i++) if (c.now(cues[i][0])) cues[i][1](c);
    if (!this.wait && c.move !== 'greet' && c.move !== 'poke' && this.meets()) return;
    if (c.t >= c.secs) { if (this.wait) this.waits(); else this.next(); }
  }
  // you've come up to it, and it hasn't greeted you for a while
  meets() {
    const c = this.c; if (c.far > 0.6) this.apart = true;
    if (!this.apart || this.shy > 0 || c.far > 0.36) return false;
    this.apart = false; this.shy = roll(14, 26); this.begin('greet'); return true;
  }
  dancing(dt, you) {
    const c = this.c, J = c.jungle, t = c.t = J.elder.beat, back = c.far < 1.4 ? you : c.yaw;   // (it keeps the Elderbell's time)
    if (c.move === 'dance') { if (t < 2.2) c.yaw = c.spin + this.turn * TAU * smooth(0, 2.2, t); else c.turnTo(back, 2.2, dt); }
    else {
      if (t > 1.65 && t < 2.55) c.yaw = c.spin + this.turn * TAU * smooth(1.65, 2.5, t); else if (t > 2.55) c.turnTo(back, 2.2, dt);
      for (const [up, down] of PRANCE.air) { if (c.now(up) && c.near) sfx.craneRuffle(); if (c.now(down)) c.lands(); }
    }
    if (t < 1.6 && random() < 9 * dt && c.near) J.spark(c.home.x + c.x + (random() - 0.5) * 0.4, c.home.y + 0.3, c.home.z + c.z + (random() - 0.5) * 0.4, 0.05);   // its fan lifts the nectar again
  }
  // which feet does it carry along with it now? (the rest stay where they were put)
  get carries() { const c = this.c, t = c.t; return c.move === 'prance' && PRANCE.air.some(([a, b]) => t >= a && t < b); }
  get spins() { return this.c.move === 'dance' && this.c.t < 2.2; }
}
