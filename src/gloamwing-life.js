// The healed Gloamwing's days (src/gloamwing.js hands over here once it's well). It flies about its high ground in loose
// loops, and wherever it comes down it does something else: sits on one of its sheaves of reeds opening and shutting its
// wings, combs its feathers, lies on the moss with its wings out in the moon, hangs before a reed as if to drink, or
// climbs in a spiral and lets itself fall like a leaf. Come up to it and it goes once round you, gently: you're a lamp,
// and it can look at one now without wanting to put it out. Nothing runs on a loop: what comes next, where, how long and
// how often is rolled anew each time, never one of the last two things, never where it just was.
//
// A new thing for it to do is one entry in ACTS: `odds`, where it is done (`on`: a sheaf of reeds, 'ground' or 'air'),
// and a `make` that rolls its `secs`, its `keys` (as in gloamwing.js) and what happens when (`cues`: [time, do]).
import { STANDING } from './gloamwing-model.js';
import { smooth } from './barrowback-model.js';
import { sfx } from './sfx.js';

const { sin, cos, hypot, atan2, PI, abs, exp } = Math, random = () => Math.random();   // (a story swaps Math.random for a seeded one)
const roll = (a, b) => a + (b - a) * random(), side = () => (random() < 0.5 ? -1 : 1), some = (n) => Math.floor(random() * n);
const PACE = 0.42, ROOM = 0.3, ROAM = 0.8;                              // m/s it flies at; how much room it leaves you; how far from its spot it goes (m)
const SAT = { amp: [[0, 0]], legs: [[0, 1]], grip: [[0, 1]], pitch: [[0, 0.5]], look: [[0, 0]], ant: [[0, 0.5]], curl: [[0, 0.35]] };   // sitting on a reed
const DOWN = { amp: [[0, 0]], legs: [[0, 1]], y: [[0, STANDING]], pitch: [[0, 0.08]], look: [[0, 0]], ant: [[0, 0.45]], curl: [[0, 0.15]] };   // standing on the moss
// its wings opening and shutting, each time a different length: `mid` keys from t to about `secs`
function fan(secs, shut = 1.28, open = 0.35) { const K = [[0, shut]]; let t = roll(0.3, 0.8); while (t < secs - 1.4) { const o = roll(open - 0.2, open + 0.35), a = roll(0.7, 1.3), h = roll(0.1, 0.9), b = roll(0.7, 1.2); K.push([t, shut], [t + a, o], [t + a + h, o + 0.05], [t + a + h + b, shut]); t += a + h + b + roll(0.1, 0.9); } return K; }

export const ACTS = {
  // on its reeds, wings opening and shutting as slow as breath
  fan: { odds: 3, on: 'reed', make() { const secs = roll(6, 12); return { secs, keys: { ...SAT, mid: fan(secs), htilt: [[0, 0], [secs * 0.4, 0.15 * side()], [secs * 0.8, 0]] } }; } },
  // drawing its feathers down between its front legs, one and then the other
  preen: { odds: 2, on: 'reed', make() {
    const n = 2 + some(3), K = { ...SAT, mid: [[0, 1.28], [0.6, 1.05]], nod: [[0, 0]], htilt: [[0, 0]], ant: [[0, 0.5]] }, cues = []; let t = 0.6, s = side();
    for (let i = 0; i < n; i++) { const w = roll(0.7, 1.3); K.nod.push([t + 0.25, -0.75], [t + w * 0.7, -0.6], [t + w, -0.1]); K.htilt.push([t + 0.25, 0.4 * s], [t + w * 0.8, 0.45 * s], [t + w, 0]); K.ant.push([t + 0.3, 0.05], [t + w * 0.75, 0.0], [t + w, 0.7]); cues.push([t + 0.3, (b) => { if (b.near) sfx.gloamTwitch(0.4); }]); s = random() < 0.7 ? -s : s; t += w; }
    K.mid.push([t, 1.05], [t + 0.6, 1.28]); return { secs: t + 1, keys: K, cues };
  } },
  // looking about from up there
  watch: { odds: 2, on: 'reed', make() {
    const K = { ...SAT, mid: [[0, 1.28]], hyaw: [[0, 0]], look: [[0, 0]], ant: [[0, 0.5]] }; let t = 0.4;
    for (let i = 0, n = 2 + some(3); i < n; i++) { const you = random() < 0.4 ? 1 : 0, a = you ? 0 : roll(0.3, 0.9) * side(), w = roll(0.7, 1.9); K.hyaw.push([t, K.hyaw.at(-1)[1]], [t + 0.25, a], [t + 0.25 + w, a]); K.look.push([t + 0.25, you], [t + 0.25 + w, you]); K.ant.push([t + 0.2, roll(0.3, 1)]); t += 0.3 + w; }
    K.hyaw.push([t + 0.4, 0]); K.look.push([t + 0.4, 0]); return { secs: t + 0.6, keys: K };
  } },
  // flat on the moss with its wings right out in the moon
  bask: { odds: 2.5, on: 'ground', make() {
    const w = roll(5, 10), secs = w + 2; return { secs, keys: { ...DOWN, mid: [[0, 1.2], [1.2, 0.06], [w, 0.1], [w + 1, 1.2]], y: [[0, STANDING], [1.4, 0.026], [w, 0.026], [w + 0.8, STANDING]], ant: [[0, 0.5], [1.4, 0.2], [w, 0.25], [w + 0.6, 0.7]], sweep: [[0, 0], [1.3, 0.12], [w, 0.12], [w + 0.8, 0]] } };
  } },
  // it walks a little way over the moss, wings up, feathers down to it
  forage: { odds: 1.8, on: 'ground', make() {
    const w = roll(2.5, 5), s = side(); return { secs: w + 1, walk: roll(0.02, 0.035), turn: 0.35 * s, keys: { ...DOWN, mid: [[0, 1.2], [w * 0.5, 1.05], [w + 1, 1.25]], nod: [[0, 0], [0.6, -0.4], [w, -0.35], [w + 0.6, 0]], ant: [[0, 0.5], [0.6, 0.15], [w * 0.5, 0.35], [w, 0.1], [w + 0.6, 0.6]], hyaw: [[0.5, 0], [w * 0.35, 0.4 * s], [w * 0.7, -0.35 * s], [w, 0]] } };
  } },
  // hanging in the air before a sheaf, in and out, as if to drink
  sip: { odds: 2, on: 'air', make() {
    const n = 2 + some(3), K = { y: [[0, 0.17]], pitch: [[0, 0.4]], ahead: [[0, 0]], rate: [[0, 5.6]], amp: [[0, 0.62]], nod: [[0, -0.2]], look: [[0, 0]], ant: [[0, 0.8]] }; let t = 0.3;
    for (let i = 0; i < n; i++) { const w = roll(0.5, 1.4), y = roll(0.14, 0.24); K.ahead.push([t + 0.35, 0.05], [t + 0.35 + w, 0.055], [t + 0.7 + w, 0]); K.y.push([t + 0.35, y], [t + 0.35 + w, y - 0.01], [t + 0.7 + w, roll(0.15, 0.2)]); t += 0.8 + w; }
    return { secs: t + 0.3, sheaf: true, keys: K };
  } },
  // up in a spiral, then it folds its wings half shut and comes down turning, like a leaf
  leaf: { odds: 1.6, on: 'air', make() {
    const up = roll(1.6, 2.6), high = roll(0.4, 0.6), fall = roll(1.8, 2.6), s = side(), e = up + 0.3 + fall;
    return { secs: e + 0.6, spin: 2.4 * s, keys: { look: [[0, 0]], y: [[0, 0.15], [up, high], [up + 0.3, high + 0.01], [e, 0.1], [e + 0.6, 0.15]], rate: [[0, 5.6], [up, 5.2], [up + 0.3, 3], [e, 5]], amp: [[0, 0.95], [up, 0.9], [up + 0.3, 0.06], [e - 0.25, 0.05], [e, 0.9]], mid: [[0, 0.2], [up, 0.2], [up + 0.35, 0.62], [e - 0.3, 0.55], [e, 0.2]],
      roll: [[up, 0], [up + 0.5, 0.35], [up + fall * 0.45, -0.35], [up + fall * 0.75, 0.3], [e, 0]], pitch: [[0, 0.5], [up, 0.6], [up + 0.5, 0], [e - 0.2, 0.05], [e, 0.5], [e + 0.5, 0.2]] }, cues: [[e, (b) => { if (b.near) sfx.gloamFlap(0.6); }]] };
  } },
  // you came up to it: once round you, looking at you all the way, and a soft word
  greet: { odds: 0, on: 'air', make() { const secs = roll(3.4, 4.2); return { secs, round: side(), keys: { look: [[0, 1]], y: [[0, 0.14], [secs * 0.5, 0.17], [secs, 0.15]], ant: [[0, 0.5], [0.4, 1]], amp: [[0, 0.66]], rate: [[0, 4]] }, cues: [[0.9, (b) => b.say('well')]] }; } },
};

export class Life {
  constructor(moth) { this.b = moth; this.reset(); }
  reset() { this.last = []; this.act = null; this.to = null; this.next = null; this.shy = 4; this.apart = true; this.sheaf = 0; this.loops = 0; }
  start() { this.wander(); }
  // ground it may come down on: near its spot, level enough, out of the bog's bad places, not on top of you
  level(x, z) { const b = this.b, M = b.model, g = M.ground(x, z), Hz = b.jungle.hazards; return hypot(x, z) < ROAM && abs(M.ground(x + 0.08, z) - g) < 0.022 && abs(M.ground(x, z + 0.08) - g) < 0.022 && !Hz?.near?.(b.home.x + x, b.home.z + z, 0.16) && hypot(x - b.px, z - b.pz) > ROOM && M.perches.every((p) => hypot(p.x - x, p.z - z) > 0.16); }
  // can it get there? (its high ground lies close to the bog's wall, and it is kept off that)
  open(x, z) { const P = this.b.inside(x, z, {}); return hypot(P.x - x, P.z - z) < 0.01; }
  // what next: any act but the last two, the likelier ones more often, and somewhere it isn't
  wander() {
    const b = this.b, can = Object.keys(ACTS).filter((k) => ACTS[k].odds && !this.last.includes(k)); let sum = 0; for (const k of can) sum += ACTS[k].odds;
    let r = random() * sum; this.next = can.find((k) => (r -= ACTS[k].odds) <= 0) || can[0]; this.act = null; const on = ACTS[this.next].on, M = b.model;
    this.to = null;
    if (on === 'reed' || this.next === 'sip') { let i = some(M.perches.length); if (i === this.sheaf && M.perches.length > 1) i = (i + 1 + some(M.perches.length - 1)) % M.perches.length; this.sheaf = i; const P = M.perches[i]; if (hypot(P.x - b.px, P.z - b.pz) < 0.14) { if ((this.tries = (this.tries || 0) + 1) < 6) return this.wander(); } this.to = { x: P.x, z: P.z }; if (this.next === 'sip') { const a = roll(-PI, PI); this.to.x += sin(a) * 0.13; this.to.z += cos(a) * 0.13; b.inside(this.to.x, this.to.z, this.to); } }
    else for (let i = 0; i < 60 && !this.to; i++) { const a = roll(-PI, PI), d = ROAM * Math.sqrt(random()), x = sin(a) * d, z = cos(a) * d; if (hypot(x - b.x, z - b.z) > 0.25 && (on === 'air' || this.level(x, z)) && this.open(x, z)) this.to = { x, z }; }
    this.tries = 0;
    if (!this.to) { this.next = 'leaf'; this.to = { x: b.x * 0.5, z: b.z * 0.5 }; }
    // loose loops on the way there: a point or two off to the side first
    this.via = Array.from({ length: some(3) }, () => { const a = roll(-PI, PI), d = roll(0.3, ROAM); return b.inside(sin(a) * d, cos(a) * d, {}); }); this.pace = roll(0.8, 1.2) * PACE; this.away = this.cruise(); this.held = 0;
  }
  cruise() { const b = this.b; b.play('wander', 9e9, { y: [[0, b.base.y], [0.8, roll(0.15, 0.22)], [2.4, roll(0.14, 0.26)], [4, 0.17]], look: [[0, 0]], ant: [[0, 0.55]], amp: [[0, 0.95], [0.6, 0.72]], rate: [[0, 5.2], [0.8, 4.2]], curl: [[0, 0.1]] }, 0.35); if (b.near) sfx.gloamFlap(0.5); return true; }
  begin(name) { const b = this.b, A = ACTS[name].make(); this.act = A; A.name = name; if (ACTS[name].odds) this.last = [name, this.last[0]]; const K = { ...A.keys }; if (ACTS[name].on === 'reed') K.y = [[0, b.model.perches[this.sheaf].y + 0.03]]; b.play(name, A.secs, K, 0.45); if (A.round) this.round = atan2(b.x - b.px, b.z - b.pz); }
  // every frame once it's well
  update(dt, you) {
    const b = this.b; this.shy -= dt;
    if (this.meets()) return;
    if (b.move === 'home') { if (b.settle(this.sheaf, dt, this.pace)) this.begin(this.next); return; }
    if (b.move === 'alight') { b.vx *= exp(-6 * dt); b.vz *= exp(-6 * dt); b.x += b.vx * dt; b.z += b.vz * dt; if (b.t >= b.secs) this.begin(this.next); return; }
    if (b.move === 'wander') {
      const goal = this.via[0] || this.to, dx = goal.x - b.x, dz = goal.z - b.z, d = hypot(dx, dz), on = ACTS[this.next].on;
      // it goes round you, not through you
      let tx = goal.x, tz = goal.z; if (b.far < ROOM && cos(you - atan2(dx, dz)) > 0.2) { const a = you + PI / 2 * (this.dodge ||= side()); tx = b.x + sin(a) * 0.3; tz = b.z + cos(a) * 0.3; this.held += dt; } else this.dodge = 0;
      b.steer(tx, tz, this.pace, dt, 2.2); if (hypot(b.vx, b.vz) > 0.05) b.turnTo(atan2(b.vx, b.vz), 4, dt);
      if (this.via.length) { if (d < 0.14 || b.t > 6) this.via.shift(); return; }
      if (this.held > 2) return this.wander();
      if (on === 'reed' && d < 0.3) { b.settle(this.sheaf, dt, this.pace); return; }
      if (d < 0.05) { if (on === 'ground') b.play('alight', 0.7, { y: [[0, b.base.y], [0.6, STANDING]], legs: [[0, 0], [0.45, 1]], amp: [[0, 0.8], [0.6, 0.25]], pitch: [[0, 0.25], [0.4, 0.5], [0.7, 0.1]], look: [[0, 0]] }, 0.2); else this.begin(this.next); }
      return;
    }
    const A = this.act; if (!A) return this.wander();
    if (A.round) {
      // (where the way round you would leave its high ground it turns back: held at the rim, it would slide through you.
      // It keeps to a turn for a moment, and with no way open it hangs there, facing you, for a second and then flies on)
      const r = 0.27 + 0.05 * sin(b.t * 1.3), free = (way) => this.open(b.px + sin(this.round + way * 0.35) * r, b.pz + cos(this.round + way * 0.35) * r); let go = A.round;
      if (!free(go)) { if (free(-go) && b.t > (A.turned ?? -1) + 0.4) { A.round = go = -go; A.turned = b.t; } else go = 0; }
      A.stuck = go ? 0 : (A.stuck || 0) + dt; if (A.stuck > 1) return this.wander();
      this.round += go * 1.55 * dt; b.steer(b.px + sin(this.round) * r, b.pz + cos(this.round) * r, 0.75, dt, 6); if (!go) b.turnTo(you, 7, dt); else if (hypot(b.vx, b.vz) > 0.05) b.turnTo(atan2(b.vx, b.vz), 7, dt); }
    else if (A.spin) { b.yaw += A.spin * dt * smooth(0, 0.6, b.t); b.steer(this.to.x + sin(b.yaw) * 0.09, this.to.z + cos(b.yaw) * 0.09, 0.3, dt, 3); }
    else if (A.sheaf) { const P = b.model.perches[this.sheaf]; b.steer(this.to.x, this.to.z, 0.2, dt); b.turnTo(atan2(P.x - b.x, P.z - b.z), 5, dt); }
    else if (A.walk && b.t > 0.6 && b.t < A.secs - 0.8) { b.yaw += A.turn * dt; const x = b.x + sin(b.yaw) * A.walk * dt, z = b.z + cos(b.yaw) * A.walk * dt; if (this.level(x, z)) { b.x = x; b.z = z; } }
    if (A.cues) for (const [at, go] of A.cues) if (b.now(at)) go(b);
    if (b.t >= b.secs) this.wander();
  }
  // you've come up to it, and it hasn't greeted you for a while
  meets() { const b = this.b; if (b.far > 0.75) this.apart = true; if (!this.apart || this.shy > 0 || b.far > 0.42 || b.move === 'greet') return false; this.apart = false; this.shy = roll(16, 30); this.begin('greet'); return true; }
}
