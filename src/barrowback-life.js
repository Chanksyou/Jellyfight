// The healed Barrowback's days (src/barrowback.js hands over here once it's well): it plods about its high ground, and
// wherever it stops it does something else: lies down as a mound again with its mouth open and the lure lit teal, the
// bog's little lights drifting round it (it doesn't eat them any more), stretches its neck up to bask with its eyes
// shut, roots in the mud for something, looks about, yawns, and comes round to you when you come up to it. Nothing runs
// on a loop: what comes next, where, how long and how often is rolled anew each time, never the same thing twice in a
// row, and it always walks somewhere else first.
//
// A new thing for it to do is one entry in ACTS: `odds`, and a `make` that rolls its `secs`, its `keys` (as in
// barrowback.js) and what happens when (`cues`: [time, do]); `motes` lights the drifting lights while it lasts.
import { smooth, STANDING, MOUND } from './barrowback-model.js';
import { sfx } from './sfx.js';

const { sin, cos, hypot, atan2, PI, abs, min, max } = Math, random = () => Math.random();   // (a story swaps Math.random for a seeded one)
const roll = (a, b) => a + (b - a) * random(), side = () => (random() < 0.5 ? -1 : 1), wrap = (a) => atan2(sin(a), cos(a));
const PACE = 0.05, ROOM = 0.26, ROAM = 0.34;                            // m/s it plods at; how much room it leaves you; how far from its spot it goes (m)
// how it carries itself when nothing says otherwise
const WELL = { look: [[0, 0]], y: [[0, STANDING]], neck: [[0, 0.45]], hp: [[0, 0.05]], jaw: [[0, 0.04]], lure: [[0, 0.15]], eye: [[0, 1]] };

export const ACTS = {
  // down into the moss as a mound again, mouth open, the lure lit; the bog's little lights come and turn about it
  mound: { odds: 3, motes: true, make() {
    const w = roll(6, 12), e = 1.2 + w;
    return { secs: e + 1.4, keys: { y: [[0, STANDING], [1.2, MOUND, 'in'], [e, MOUND], [e + 1, STANDING, 'out']], splay: [[0, 0], [1.1, 1], [e, 1], [e + 0.9, 0]], squash: [[1.1, 0], [1.2, 0.25], [1.4, 0]],
      neck: [[0, 0.45], [1.2, 0.1], [e, 0.1], [e + 1, 0.45]], hp: [[0, 0.05], [1.2, -0.1], [e, -0.1], [e + 1, 0.05]], jaw: [[0, 0.04], [2, 0.04], [3.2, 0.4], [e - 0.6, 0.42], [e, 0.04]],
      lure: [[0, 0.15], [2.6, 0.15], [3.4, 1], [e - 0.5, 1], [e, 0.15]], eye: [[0, 1], [1.5, 0.5], [e - 0.4, 0.5], [e, 1]], hyaw: [[0, 0], [w * 0.5, 0.12 * side()], [e, 0]] },
      cues: [[1.2, (b) => b.quake(b.x, b.z, 0.4)], [e + 0.3, (b) => { if (b.near) sfx.barrowStep(0.4); }]] };
  } },
  // its neck up and out, head tipped to the sky, eyes shut: still, for a long while
  bask: { odds: 2, make() {
    const w = roll(3.5, 7), e = 1 + w, s = side();
    return { secs: e + 1.2, keys: { neck: [[0, 0.45], [1, 0.9], [e, 0.95], [e + 1, 0.45]], nlift: [[0, 0], [1, 0.55], [e, 0.6], [e + 1, 0]], hp: [[0, 0.05], [1, 0.55], [e, 0.6], [e + 1, 0.05]], htilt: [[0, 0], [1.2, 0.15 * s], [e, 0.1 * s], [e + 1, 0]],
      eye: [[0, 1], [1.2, 0.05], [e, 0.05], [e + 0.3, 1]], pitch: [[0, 0], [1, 0.06], [e, 0.06], [e + 1, 0]], y: [[0, STANDING], [1, STANDING + 0.006], [e, STANDING + 0.006], [e + 1, STANDING]], ty: [[1, 0], [e * 0.5, 0.25 * s], [e, 0]] } };
  } },
  // its nose down in the mud, rooting about, a gulp now and then
  dig: { odds: 2.5, make() {
    const n = 2 + Math.floor(random() * 3), K = { neck: [[0, 0.45], [0.7, 0.75]], nlift: [[0, 0], [0.7, -0.35]], hp: [[0, 0.05], [0.7, -0.7]], hyaw: [[0, 0]], jaw: [[0, 0.04]], pitch: [[0, 0], [0.7, -0.08]] }, cues = [];
    let t = 0.8;
    for (let i = 0; i < n; i++) {
      const a = roll(-0.4, 0.4), w = roll(0.5, 1.2);
      K.hyaw.push([t, a]); K.hp.push([t, -0.65], [t + w * 0.4, -0.82], [t + w * 0.6, -0.65]); K.jaw.push([t + w * 0.35, 0.2], [t + w * 0.5, 0], [t + w * 0.6, 0.15], [t + w * 0.75, 0]);
      cues.push([t + w * 0.4, (b) => b.dust(b.front(1.8).x, b.front(1.8).z, 3, 0.003, 0.25)]); t += w;
    }
    K.hyaw.push([t, 0]); K.neck.push([t, 0.75], [t + 0.7, 0.45]); K.nlift.push([t, -0.35], [t + 0.7, 0]); K.hp.push([t + 0.7, 0.1], [t + 1.1, 0.05]); K.pitch.push([t, -0.08], [t + 0.7, 0]); K.jaw.push([t + 0.6, 0.3], [t + 0.75, 0], [t + 1.1, 0.04]);
    cues.push([t + 0.75, (b) => { if (b.near) sfx.barrowSnap(0); }]);
    return { secs: t + 1.4, keys: K, cues };
  } },
  // looking about, slowly, each look held a different while, now and then at you
  look: { odds: 3, make() {
    const K = { hyaw: [[0, 0]], htilt: [[0, 0]], look: [[0, 0]], neck: [[0, 0.45], [0.6, 0.6]], nlift: [[0, 0], [0.6, 0.2]] };
    let t = 0.5;
    for (let i = 0, n = 2 + Math.floor(random() * 3); i < n; i++) {
      const you = random() < 0.35 ? 1 : 0, a = you ? 0 : roll(0.3, 1.0) * side(), q = random() < 0.4 ? 0.3 * side() : 0, stay = roll(0.8, 2.2);
      K.hyaw.push([t + 0.4, a], [t + 0.4 + stay, a]); K.look.push([t + 0.4, you], [t + 0.4 + stay, you]); K.htilt.push([t + 0.5, q], [t + 0.3 + stay, q]); t += 0.4 + stay;
    }
    for (const k of ['hyaw', 'look', 'htilt']) K[k].push([t + 0.6, 0]); K.neck.push([t, 0.6], [t + 0.6, 0.45]); K.nlift.push([t, 0.2], [t + 0.6, 0]);
    return { secs: t + 0.7, keys: K };
  } },
  // a slow yawn, jaws as wide as they go, and a shake of the head after
  yawn: { odds: 1.2, make() {
    const w = roll(1, 1.8);
    return { secs: w + 2.4, keys: { neck: [[0, 0.45], [0.6, 0.7], [w + 0.9, 0.7], [w + 1.5, 0.45]], nlift: [[0, 0], [0.6, 0.3], [w + 0.9, 0.3], [w + 1.5, 0]], hp: [[0, 0.05], [0.6, 0.35], [w + 0.9, 0.4], [w + 1.3, 0]],
      jaw: [[0, 0.04], [0.5, 0.1], [w * 0.6 + 0.6, 1, 'out'], [w + 0.9, 1], [w + 1.2, 0, 'in']], eye: [[0, 1], [0.6, 0.15], [w + 1, 0.15], [w + 1.3, 1]],
      hyaw: [[w + 1.3, 0], [w + 1.45, 0.25], [w + 1.6, -0.25], [w + 1.75, 0.15], [w + 1.95, 0]], shake: [[w + 1.2, 0], [w + 1.4, 0.3], [w + 2, 0]] },
      cues: [[0.7, (b) => { if (b.near) b.say('well'); }]] };
  } },
  // you came up to it: its head comes round, it looks, and gives you a low word
  greet: { odds: 0, faces: true, make() {
    const e = 1.6 + roll(0, 0.6), s = side();
    return { secs: e + 0.8, keys: { look: [[0, 0], [0.4, 1], [e, 1], [e + 0.8, 0.3]], neck: [[0, 0.45], [0.6, 0.75], [e, 0.7], [e + 0.8, 0.45]], nlift: [[0, 0], [0.6, 0.2], [e, 0.15], [e + 0.8, 0]],
      htilt: [[0.4, 0], [0.7, 0.3 * s], [1.2, 0.25 * s], [1.5, 0]], hp: [[0, 0.05], [0.8, 0.2], [1.2, -0.15], [e, 0], [e + 0.8, 0.05]], eye: [[0, 1], [0.4, 1.2]], lure: [[0, 0.15], [0.8, 0.8], [e + 0.8, 0.15]] },
      cues: [[0.75, (b) => b.say('well')]] };
  } },
};

export class Life {
  constructor(barrow) { this.b = barrow; this.reset(); }
  reset() { this.last = []; this.act = null; this.to = null; this.shy = 4; this.apart = true; this.held = 0; this.pace = 0; }
  start() { this.stroll(); }
  // ground it can stand on: near its spot, not too steep, out of the bog's bad places
  level(x, z) {
    const b = this.b, X = b.home.x + x, Z = b.home.z + z, g = b.model.ground(x, z), Hz = b.jungle.hazards;
    return hypot(x, z) < ROAM && abs(g) < 0.05 && abs(b.model.ground(x + 0.04, z) - g) < 0.02 && abs(b.model.ground(x, z + 0.04) - g) < 0.02 && !Hz?.near?.(X, Z, 0.1);
  }
  // is the way from here to there all good ground, and are you out of it?
  clear(x, z) {
    const b = this.b, dx = x - b.x, dz = z - b.z, d = hypot(dx, dz), n = Math.ceil(d / 0.05);
    for (let i = 1; i <= n; i++) if (!this.level(b.x + dx * i / n, b.z + dz * i / n)) return false;
    const u = max(0, min(1, ((b.px - b.x) * dx + (b.pz - b.z) * dz) / (d * d || 1)));
    return hypot(b.x + dx * u - b.px, b.z + dz * u - b.pz) > ROOM;
  }
  // somewhere else to be, rather ahead of it than behind; with nowhere to go it does something where it is
  stroll() {
    const b = this.b; let best = null, most = -1;
    for (let i = 0; i < 24; i++) {
      const a = roll(-PI, PI), d = roll(0.12, 0.4), x = b.x + sin(a) * d, z = b.z + cos(a) * d; if (!this.clear(x, z)) continue;
      const v = random() + 0.4 * cos(wrap(a - b.yaw)); if (v > most) { most = v; best = { x, z }; }
    }
    this.motes(false);
    if (!best) { this.some(); return; }
    this.to = best; this.held = 0; this.act = null; b.play('stroll', 9e9, { ...WELL }); b.fade = 0.6;
  }
  begin(name) {
    const b = this.b, A = ACTS[name].make(); this.act = A; A.name = name; if (!ACTS[name].faces) this.last = [name, this.last[0]];
    b.play(name, A.secs, { ...WELL, ...A.keys }); b.fade = 0.45;
    if (ACTS[name].motes) this.motes(true);
  }
  // any of its acts but the last two, the likelier ones more often
  some() {
    let sum = 0; const can = Object.keys(ACTS).filter((k) => ACTS[k].odds && !this.last.includes(k)); for (const k of can) sum += ACTS[k].odds;
    let r = random() * sum; this.begin(can.find((k) => (r -= ACTS[k].odds) <= 0) || can[0]);
  }
  // what now? Only ever asked when it has just finished something: a walk first, then something to do there
  next() { if (this.b.move !== 'stroll') this.stroll(); else this.some(); }
  // the bog's little lights, round its lure while it lies as a mound (teal now: they're its own)
  motes(on) {
    const M = this.b.model; this.lit = on;
    for (let i = 0; i < M.motes.length; i++) { const m = M.motes[i]; m.on = on && i < 4; m.well = true; m.k = 0.8 + 0.1 * i; m.seed = random() * 9; }
  }
  drift() {
    const b = this.b, M = b.model, L = M.lureAt, u = smooth(2.6, 4.5, b.t) * smooth(b.secs, b.secs - 1.5, b.t);
    for (let i = 0; i < 4; i++) {
      const m = M.motes[i], a = b.clock * (0.5 + 0.13 * i) + m.seed, r = 0.03 + 0.04 * (1 - u) + 0.15 * (1 - u) * (i % 2), h = 0.02 + 0.01 * sin(b.clock * 1.3 + i) + 0.1 * (1 - u);
      m.x = L.x + cos(a) * r; m.y = L.y + h; m.z = L.z + sin(a) * r;
    }
  }
  // every frame once it's well; true while its feet may step by themselves
  update(dt, you) {
    const b = this.b; this.shy -= dt;
    if (b.move === 'stroll') {
      const dx = this.to.x - b.x, dz = this.to.z - b.z, d = hypot(dx, dz), a = atan2(dx, dz), off = abs(wrap(a - b.yaw)), ahead = b.far < ROOM && cos(you - a) > 0.3;
      if (this.meets()) return true;
      if (d < 0.015) { this.next(); return true; }
      if (ahead && (this.held += dt) > 1) { this.stroll(); return true; }   // (you're in its way: it goes somewhere else)
      b.turnTo(a, 2, dt, 0.9);
      this.pace += ((ahead ? 0 : PACE * smooth(1.0, 0.3, off) * min(1, 0.3 + d / 0.08)) - this.pace) * (1 - Math.exp(-4 * dt)); b.speed = this.pace;
      const k = min(d, this.pace * dt) / (d || 1); b.x += dx * k; b.z += dz * k; return true;
    }
    this.pace = 0;
    if (this.act?.faces || ACTS[b.move]?.faces) b.turnTo(you, 2, dt, 1);
    if (this.lit) this.drift();
    const cues = this.act?.cues; if (cues) for (let i = 0; i < cues.length; i++) if (b.now(cues[i][0])) cues[i][1](b);
    if (b.move !== 'greet' && b.move !== 'mound' && this.meets()) return true;
    if (b.t >= b.secs) this.next();
    return b.move !== 'mound';
  }
  // you've come up to it, and it hasn't greeted you for a while
  meets() {
    const b = this.b; if (b.far > 0.6) this.apart = true;
    if (!this.apart || this.shy > 0 || b.far > 0.38) return false;
    this.apart = false; this.shy = roll(14, 26); this.motes(false); this.begin('greet'); return true;
  }
}
