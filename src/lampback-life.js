// The healed Lampback's days (src/lampback.js hands over here once it's well): it potters about its high ground, and
// wherever it stops it does something else: digs a hole and plants a Lantern bough, snuffles along the moss, opens
// all its leaves to warm its buds, curls up for a nap, shakes its leaves out, chases its own tail leaf, and comes to
// greet you when you come up to it. Nothing runs on a loop: what comes next, where, how long and how often is rolled
// anew each time, never the same thing twice in a row, and it always walks somewhere else first.
//
// A new thing for it to do is one entry in ACTS: `odds`, and a `make` that rolls its `secs`, its `keys` (channels as
// in lampback.js, over STAND) and what happens when (`cues`: [time, do]). `still`: its feet stay put meanwhile.
import * as THREE from 'three';
import { REST, BALL } from './lampback-model.js';
import { spot } from './elite-roam.js';
import { sfx } from './sfx.js';

const { sin, cos, hypot, atan2, abs, min } = Math, random = () => Math.random();   // (a story swaps Math.random for a seeded one)
const roll = (a, b) => a + (b - a) * random(), side = () => (random() < 0.5 ? -1 : 1), wrap = (a) => atan2(sin(a), cos(a));
const LOW = REST.y, PACE = 0.11, ROOM = 0.2;                            // its height standing; m/s it potters at; how much room it leaves you (m)
const _w = new THREE.Vector3();
const CALM = { look: [[0, 0]], fe: [[0, 0.6]], raise: [[0, 0.5]], eye: [[0, 1]] };   // how it carries itself when nothing says otherwise

export const ACTS = {
  // it scratches a hole with its front claws, noses a bud in, and pats it down: a new Lantern bough comes up
  dig: { odds: 4, still: true, make() {
    const n = 3 + Math.floor(random() * 3), cues = [], at = [], gap = roll(0.24, 0.34); let t = 0.35;
    for (let i = 0; i < n; i++) { at.push(t); cues.push([t, (c, L) => L.scratch(c)]); t += gap; }
    const p = t + 0.25, e = p + roll(0.8, 1.3);
    cues.push([p, (c, L) => L.plant(c)]);
    return { secs: e + 0.6, cues, keys: {
      hp: [[0, -0.1], [0.3, -0.75], [t, -0.7], [p, -0.9], [p + 0.3, -0.5], [e, -0.15]], pitch: [[0, 0], [0.3, -0.16], [p, -0.2], [e, 0]], y: [[0, LOW], [0.3, 0.056], [p, 0.052], [e, LOW]],
      fe: [[0, 0.6], [0.3, 1], [e, 0.7]], hunch: [[0, 0], [0.3, 0.5], [p + 0.1, 0.5], [e, 0]], raise: [[p - 0.1, 0.3], [p + 0.1, 0.9, 'back'], [e + 0.3, 0.4]], jaw: [[p - 0.1, 0], [p, 0.4], [p + 0.2, 0]],
      ty: at.flatMap((s, i) => [[s, (i % 2 ? -0.4 : 0.45)]]).concat([[e, 0]]), tl: [[0, 0], [0.4, 0.45], [p, 0.4], [e, 0.1]] } };
  } },
  // nose down, it snuffles along the moss from one spot to the next, feelers busy; sometimes it finds something good
  sniff: { odds: 4, make() {
    const n = 2 + Math.floor(random() * 3), K = { hyaw: [[0, 0]], hp: [[0, -0.12], [0.4, -0.6]], fe: [[0, 0.6], [0.4, 1.05]], jaw: [[0, 0]], htilt: [[0, 0]], y: [[0, LOW], [0.4, 0.056]], pitch: [[0, 0], [0.4, -0.1]] }, cues = [];
    let t = 0.45;
    for (let i = 0; i < n; i++) {
      const a = roll(-0.7, 0.7), stay = roll(0.5, 1.2);
      K.hyaw.push([t + 0.25, a]); K.htilt.push([t + 0.25, roll(-0.25, 0.25)]);
      for (let s = 0; s < stay; s += 0.16) K.hp.push([t + 0.25 + s, -0.62 + (s / 0.16 % 2 ? 0.06 : -0.04)]);   // the quick bobs of its snout
      K.fe.push([t + 0.3, 1.1], [t + 0.25 + stay, 0.85]); cues.push([t + 0.3, (c) => c.near && sfx.lampStep(0.15)]);
      t += 0.25 + stay;
    }
    if (random() < 0.5) { K.jaw.push([t, 0], [t + 0.12, 0.5], [t + 0.3, 0], [t + 0.42, 0.4], [t + 0.6, 0]); K.hp.push([t, -0.66], [t + 0.6, -0.5]); t += 0.6; }   // (a mouthful)
    K.hyaw.push([t + 0.4, 0]); K.htilt.push([t + 0.4, 0]); K.hp.push([t + 0.5, -0.1]); K.fe.push([t + 0.5, 0.6]); K.y.push([t + 0.5, LOW]); K.pitch.push([t + 0.5, 0]);
    return { secs: t + 0.7, cues, keys: K };
  } },
  // it settles low and opens every leaf on its back as wide as they go, to warm its buds; eyes half shut
  sun: { odds: 2, make() {
    const w = roll(3.5, 7), e = 1.2 + w;
    return { secs: e + 1.6, cues: [[e + 0.6, (c, L) => L.shakes(c)]], keys: {
      y: [[0, LOW], [1.2, 0.05], [e, 0.05], [e + 0.6, LOW]], squash: [[0, 0], [1.2, 0.12], [e, 0.12], [e + 0.5, 0]], raise: [[0, 0.5], [1.2, 1.75, 'out'], [e, 1.8], [e + 0.5, 0.4], [e + 0.7, 1.3, 'back'], [e + 1.4, 0.5]],
      eye: [[0, 1], [1.3, 0.35], [e, 0.3], [e + 0.3, 1]], fe: [[0, 0.6], [1.2, 0.25], [e, 0.2], [e + 0.4, 0.7]], hp: [[0, -0.12], [1.2, -0.3], [e, -0.32], [e + 0.5, -0.1]], tl: [[0, 0], [1.2, -0.2], [e, -0.2], [e + 0.6, 0]],
      bud: [[0, 1], [1.4, 1.6], [e, 1.6], [e + 0.5, 1]], rattle: [[e + 0.6, 0], [e + 0.7, 1.2], [e + 1.3, 0]] } };
  } },
  // it curls up round its buds for a nap, breathing slow; once it peeks out, then sleeps on, then uncurls and shakes
  nap: { odds: 1.5, make() {
    const w = roll(5, 9), e = 1 + w, peek = 1 + w * roll(0.35, 0.65), K = {
      curl: [[0, 0], [1, 1], [peek, 1], [peek + 0.35, 0.72, 'out'], [peek + 1.4, 0.72], [peek + 1.8, 1, 'in'], [e, 1], [e + 0.5, -0.1, 'back'], [e + 0.8, 0]], y: [[0, LOW], [1, BALL], [e, BALL], [e + 0.6, LOW, 'out']],
      eye: [[0, 1], [0.8, 0.05], [peek + 0.2, 0.05], [peek + 0.45, 0.8], [peek + 1.3, 0.7], [peek + 1.5, 0.05], [e + 0.2, 0.05], [e + 0.5, 1]], hyaw: [[peek + 0.3, 0], [peek + 0.8, 0.5 * side()], [peek + 1.4, 0]],
      raise: [[0, 0.5], [1, 0.05], [e, 0.05], [e + 0.6, 1.3, 'back'], [e + 1.2, 0.5]], fe: [[0, 0.6], [1, 0.1], [e, 0.1], [e + 0.6, 0.7]], hunch: [[0, 0]] };
    for (let s = 1.6; s < e - 0.5; s += 2.2) K.hunch.push([s, 0.16], [s + 1.1, 0]);   // its breathing
    return { secs: e + 1.3, cues: [[e + 0.6, (c, L) => L.shakes(c)]], keys: K };
  } },
  // a good shake from snout to tail, every leaf rattling, like a dog out of water
  shake: { odds: 2, make() {
    const n = 3 + Math.floor(random() * 2), K = { roll: [[0, 0]], hyaw: [[0, 0]], raise: [[0, 0.5], [0.25, 1.6, 'back']], rattle: [[0, 0], [0.25, 1.4]], squash: [[0, 0], [0.2, 0.2], [0.3, -0.1]], ty: [[0, 0]], fe: [[0, 0.6], [0.3, 1]] };
    let t = 0.3, s = side();
    for (let i = 0; i < n; i++) { const a = 0.32 * (1 - i / (n + 1)); K.roll.push([t + 0.09, a * s]); K.hyaw.push([t + 0.09, -a * 1.6 * s]); K.ty.push([t + 0.09, a * 2.2 * s]); t += 0.09; s = -s; }
    for (const k of ['roll', 'hyaw', 'ty']) K[k].push([t + 0.2, 0]);
    K.raise.push([t, 1.5], [t + 0.5, 0.5]); K.rattle.push([t, 1.2], [t + 0.5, 0]); K.fe.push([t + 0.6, 0.7]);
    return { secs: t + 0.8, cues: [[0.28, (c, L) => L.shakes(c)]], keys: K };
  } },
  // it catches sight of the leaf at the end of its tail and goes after it: round once, maybe twice, then gives up
  chase: { odds: 1.5, spin: true, make() {
    const turns = random() < 0.35 ? 2 : 1, w = turns * roll(1.2, 1.5), s = side();
    return { secs: 0.8 + w + 1.1, turn: [0.8, 0.8 + w, turns * Math.PI * 2 * s], keys: {
      hyaw: [[0, 0], [0.5, 1.6 * s], [0.8 + w, 1.5 * s], [1.2 + w, 0]], htilt: [[0, 0], [0.5, 0.35 * s], [0.8 + w, 0.3 * s], [1.2 + w, 0]], eye: [[0, 1], [0.4, 1.4], [0.8 + w, 1.3], [1.4 + w, 1]], fe: [[0, 0.6], [0.4, 1.1], [1.4 + w, 0.7]],
      tc: [[0, 0], [0.5, 0.5], [0.8 + w, 0.5], [1.2 + w, 0]], ty: [[0, 0], [0.5, -0.9 * s], [0.8 + w, -0.9 * s], [1.3 + w, 0]], twist: [[0, 0], [0.5, 0.3 * s], [0.8 + w, 0.3 * s], [1.2 + w, 0]],
      jaw: [[0.5, 0], [0.6, 0.5], [0.75, 0], [0.8 + w - 0.2, 0], [0.8 + w, 0.5], [0.95 + w, 0]], hunch: [[0, 0], [0.5, 0.3], [0.8 + w, 0.3], [1.3 + w, 0]], raise: [[0.8 + w, 0.6], [1.0 + w, 1.2, 'back'], [1.6 + w, 0.5]] } };
  } },
  // you came up to it: it stops, its eyes go wide, a little hop, all its leaves up, and a happy chirp
  greet: { odds: 0, faces: true, make() {
    const s = side(), e = 1.6 + roll(0, 0.5);
    return { secs: e + 0.9, cues: [[0.6, (c) => c.say('well')], [0.55, (c) => c.bounce(1.5)]], keys: {
      look: [[0, 0], [0.3, 1], [e, 1], [e + 0.8, 0.4]], eye: [[0, 1], [0.3, 1.45, 'out'], [e, 1.3], [e + 0.6, 1]], fe: [[0, 0.6], [0.35, 1.15, 'back'], [e, 0.9]], htilt: [[0.4, 0], [0.6, 0.4 * s], [1.1, 0.35 * s], [1.4, 0]],
      y: [[0, LOW], [0.35, 0.05], [0.55, 0.085, 'out'], [0.75, LOW, 'in']], squash: [[0.3, 0], [0.35, 0.3], [0.55, -0.25], [0.75, 0.2], [0.95, 0]], raise: [[0, 0.5], [0.55, 1.5, 'back'], [e, 1.1], [e + 0.6, 0.5]],
      rattle: [[0.5, 0], [0.6, 0.8], [1.1, 0]], hp: [[0, -0.12], [0.4, 0.3], [e, 0.15], [e + 0.6, -0.1]], ty: [[0.6, 0], [0.85, 0.5], [1.1, -0.4], [1.35, 0.3], [1.6, 0]] } };
  } },
};

export class Life {
  constructor(lamp) { this.c = lamp; this.last = []; this.act = null; this.shy = 4; this.apart = false; this.dug = 0; }
  // somewhere else to be; with nowhere to go it does something else where it is
  stroll() {
    const c = this.c, best = spot(c, ROOM, 0.22, 0.7);
    if (!best) { this.some(); return; }
    this.to = best; this.held = 0; this.act = null; c.play('stroll', 9e9, { ...CALM }); c.fade = 0.5;
  }
  begin(name) {
    const c = this.c, A = ACTS[name].make(); this.act = { ...A, name, still: ACTS[name].still, faces: ACTS[name].faces }; if (!ACTS[name].faces) this.last = [name, this.last[0]];
    this.spun = c.yaw; c.play(name, A.secs, { ...CALM, ...A.keys }); c.fade = 0.4;
  }
  // what now? Only ever asked when it has just finished something: after an act it walks on, after a walk it does something
  next() { if (this.c.move !== 'stroll') this.stroll(); else this.some(); }
  // any of its acts but the last two, the likelier ones more often
  some() {
    let sum = 0; const can = Object.keys(ACTS).filter((k) => ACTS[k].odds && !this.last.includes(k)); for (const k of can) sum += ACTS[k].odds;
    let r = random() * sum; this.begin(can.find((k) => (r -= ACTS[k].odds) <= 0) || can[0]);
  }
  // one frame of its life; true while its feet may step by themselves
  tick(dt, you) {
    const c = this.c; this.shy -= dt;
    if (c.move === 'stroll') {
      const dx = this.to.x - c.x, dz = this.to.z - c.z, d = hypot(dx, dz), a = atan2(dx, dz), off = abs(wrap(a - c.yaw)), ahead = c.far < ROOM && cos(you - a) > 0.3;
      if (this.meets()) return true;
      if (d < 0.02) { this.next(); return true; }
      if (ahead && (this.held += dt) > 0.8) { this.stroll(); return true; }   // (you're in its way: it goes somewhere else)
      c.turnTo(a, 3, dt);
      c.speed = ahead || off > 0.7 ? 0 : PACE * min(1, 0.3 + d / 0.1); const k = min(d, c.speed * dt) / (d || 1); c.x += dx * k; c.z += dz * k;
      return true;
    }
    const A = this.act;
    if (A?.faces) c.turnTo(you, 3, dt);
    if (A?.turn) { const [a, b, by] = A.turn, u = Math.max(0, Math.min(1, (c.t - a) / (b - a))); c.yaw = this.spun + by * u * u * (3 - 2 * u); }
    if (A?.cues) for (const [at, fn] of A.cues) if (c.now(at)) fn(c, this);
    if (c.move !== 'greet' && c.move !== 'dig' && this.meets()) return true;
    if (c.t >= c.secs) this.next();
    return !A?.still;
  }
  // you've come up to it, and it hasn't greeted you for a while
  meets() {
    const c = this.c; if (c.far > 0.55) this.apart = true;
    if (!this.apart || this.shy > 0 || c.far > 0.32) return false;
    this.apart = false; this.shy = roll(14, 26); this.begin('greet'); return true;
  }
  // its front claws, one then the other, a short scrape forward
  scratch(c) {
    const i = this.dug++ % 2, f = c.wants(i, _w);
    c.step(i, f.x + sin(c.yaw) * 0.02, f.z + cos(c.yaw) * 0.02, 0.13, 0.016, () => { if (c.near) sfx.lampStep(0.4); c.dust(c.x + sin(c.yaw) * 0.09, c.z + cos(c.yaw) * 0.09, 2, 0.003, 0.3); });
  }
  // a bud goes in the hole and a bough comes up there; the ground there is fed
  plant(c) {
    const M = c.model, p = M.plants[c.planted++ % M.plants.length], x = c.x + sin(c.yaw) * 0.1, z = c.z + cos(c.yaw) * 0.1;
    Object.assign(p, { on: true, x: c.home.x + x, z: c.home.z + z, yaw: c.yaw + 1.3 * c.planted, k: 0.05 });
    if (c.near) sfx.lampPlant(); c.jungle.feed?.(c.home.x + x, c.home.z + z);
  }
  shakes(c) { if (c.near) sfx.lampRattle(); c.dust(c.x, c.z, 3, 0.003, 0.3); c.bounce(1); }
}
