// The healed Loomwalker's days (src/loomwalker.js hands over here once it's well): it strolls about its high ground in
// a harvestman's fits and starts, and wherever it stops it does something else: draws a leg through its fangs to clean
// it, stands tall tapping the ground all round with its feelers, walks one of its threads end to end spinning it new,
// hooks a thread with a front leg and lets it ring, then rests a feeler on it to feel the ring die away, or sinks low
// on its splayed legs and rests. When you come up to it, it reaches out a feeler and touches you. Nothing runs on a
// loop: what comes next, where and for how long is rolled anew each time, never the same thing twice running, and it
// always walks somewhere else first.
//
// A new thing for it to do is one entry in ACTS: `odds`, an optional `can(life)` (whether it can here), and a
// `make(life)` that rolls its `secs` and `keys` (as in loomwalker.js), with an optional `tick(life, t, dt)` for what its
// legs do (it returns how fast the act walks it, if at all) and `pose(life, t, base)` for channels that change faster
// than keys say.
import { REST, THREADS } from './loomwalker-model.js';
import { sfx } from './sfx.js';

const { sin, hypot, atan2, cos, PI, abs, min, max, floor } = Math, random = () => Math.random();   // (a story swaps Math.random for a seeded one)
const roll = (a, b) => a + (b - a) * random(), side = () => (random() < 0.5 ? -1 : 1), wrap = (a) => atan2(sin(a), cos(a)), mix = (a, b, k) => a + (b - a) * k;
const HIGH = REST.y, PACE = 0.12, ROOM = 0.22, RANGE = 0.6, SPIN = 0.1;   // its height; m/s it strolls at; room it leaves you (m); how far from its spot it goes; m/s it walks a thread at

// where on its threads (thread, point along it, how far off) is nearest to (x, z)
function nearest(c, x, z) { let best = null; for (let i = 0; i < THREADS; i++) { const q = c.across(i, x, z); if (!best || q.d < best.d) best = { i, s: q.s, d: q.d }; } return best; }
// where its foot or mouth is, as the ground under it sees it
const local = (c, w) => [w.x - c.home.x, w.z - c.home.z, max(0.012, w.y - c.jungle.land.at(w.x, w.z))];

export const ACTS = {
  // two or three legs in turn, drawn up through its fangs: a front leg, or the long feelers it relies on most
  groom: { odds: 4, make() {
    const legs = [[0, 1], [2, 3], [2, 0], [3, 1], [3, 2]][floor(random() * 5)].concat(random() < 0.4 ? [random() < 0.5 ? 2 : 3] : []), each = [];
    let t = 0.5; for (const i of legs) { const w = roll(1.2, 2.3); each.push([t, t + w, i]); t += w + roll(0.2, 0.6); }
    const e = t;
    return { secs: e + 0.7, each, keys: { y: [[0, HIGH], [0.5, 0.13], [e, 0.13], [e + 0.6, HIGH]], pitch: [[0, 0], [0.5, -0.12], [e, -0.12], [e + 0.6, 0]], hp: [[0, 0], [0.5, -0.3], [e, -0.3], [e + 0.6, 0]], palp: [[0, 0], [0.5, 0.7], [e, 0.7], [e + 0.5, 0]], look: [[0, 1], [0.3, 0], [e, 0], [e + 0.6, 1]], feel: [[0, 0], [0.5, 0.1]] },
      tick(L, t) {
        const c = L.c;
        for (const [a, b, i] of this.each) {
          if (t >= a && t < b) { const [x, z, y] = local(c, c.model.mouth), u = (t - a) / (b - a); c.hold(i, x, z, y - 0.01 + 0.008 * sin(u * PI * 5), 9, 0.9); }
          else if (t >= b && c.feet[i].held) c.let(i);
        }
      },
      // its fangs work at it the whole time a leg is in them
      pose(L, t, B) { for (const [a, b] of this.each) if (t >= a + 0.2 && t < b) B.chel = 0.55 + 0.45 * sin(t * 22); } };
  } },
  // up on its legs, feelers high, tapping the ground all round as it turns this way and that
  tap: { odds: 3, make(L) {
    const secs = roll(3, 6), lift = roll(0.5, 0.9), y0 = L.c.yaw, s = side(), wide = roll(0.4, 0.9), turn = roll(0.5, 0.9);
    return { secs, keys: { y: [[0, HIGH], [0.5, HIGH + 0.018], [secs - 0.5, HIGH + 0.015], [secs, HIGH]], feel: [[0, 0], [0.5, lift, 'back'], [secs - 0.5, lift * 0.8], [secs, 0]], eye: [[0, 1], [0.4, 1.3], [secs, 1]], look: [[0, 1], [0.4, 0.2], [secs, 1]], palp: [[0, 0], [0.6, 0.4], [secs, 0]] },
      tick(L, t, dt) { const c = L.c; c.turnTo(y0 + s * wide * sin(t * turn), 3, dt); c.tapT -= dt * 1.2; } };   // (it taps faster than when it walks)
  } },
  // to one end of a thread, then along it to the other, spinning, the light running into it behind
  mend: { odds: 3, make(L) {
    const c = L.c, sick = [...Array(THREADS).keys()].filter((i) => c.model.threads[i].well < 1), i = sick.length ? sick[floor(random() * sick.length)] : floor(random() * THREADS), T = c.model.threads[i];
    return { secs: 9e9, i, leg: 0, keys: { feel: [[0, 0], [0.6, 0.2]], look: [[0, 1], [0.5, 0]] },   // (always from its first end: the light runs in from there)
      tick(L, t, dt) {
        const c = L.c, s = this.leg ? 0.92 : 0.08, gx = mix(T.ax, T.bx, s), gz = mix(T.az, T.bz, s), dx = gx - c.x, dz = gz - c.z, d = hypot(dx, dz), a = atan2(dx, dz);
        c.turnTo(a, 4, dt);
        if (d > 0.02) {
          if (abs(wrap(a - c.yaw)) > 0.7) return 0;
          const go = this.leg ? SPIN : PACE; c.heading = a; c.x += dx / d * go * dt; c.z += dz / d * go * dt;
          if (this.leg) { T.well = max(T.well, c.across(this.i, c.x, c.z).s); if ((this.spinT = (this.spinT || 0) - dt) <= 0) { this.spinT = 1.1; if (c.near) sfx.loomSpin(); } }
          return go;
        }
        if (!this.leg) { this.leg = 1; return 0; }
        T.well = 1; L.done = true; return 0;
      },
      pose(L, t, B) { if (this.leg) B.spin = this.spun = min(1, (this.spun || 0) + 0.04); } };
  } },
  // a thread within reach: it hooks it with a front leg, draws it up and lets go, then lays a feeler on it to feel it ring
  pluck: { odds: 2, can(L) { const n = nearest(L.c, L.c.x, L.c.z); return n.d < 0.26 && n.s > 0.15 && n.s < 0.85; }, make(L) {
    const c = L.c, n = nearest(c, c.x, c.z), T = c.model.threads[n.i], hx = mix(T.ax, T.bx, n.s), hz = mix(T.az, T.bz, n.s);
    const s2 = min(0.9, max(0.1, n.s + 0.12 * side())), fx = mix(T.ax, T.bx, s2), fz = mix(T.az, T.bz, s2), up = roll(0.035, 0.055), go = roll(1.5, 2), secs = go + roll(2.2, 3.2);
    const leg = sin(c.yaw) * (hz - c.z) - cos(c.yaw) * (hx - c.x) > 0 ? 0 : 1, feeler = leg + 2;
    return { secs, keys: { y: [[0, HIGH], [0.6, 0.135], [go, 0.13], [go + 0.15, 0.145, 'back'], [secs - 0.4, 0.13], [secs, HIGH]], feel: [[0, 0], [0.5, 0.3], [go, 0.3], [go + 0.3, 0]], look: [[0, 1], [0.4, 0]], eye: [[0, 1], [go, 1.2], [go + 0.2, 1.6, 'out'], [secs, 1]], palp: [[0, 0], [go, 0.3], [go + 0.2, 0.8], [secs, 0.2]], hp: [[0, 0], [go + 0.2, -0.2], [secs, 0]] },
      tick(L, t, dt) {
        const c = L.c; c.turnTo(atan2(hx - c.x, hz - c.z), 3, dt);
        if (t > 0.5 && t < go) { const k = Math.min(1, Math.max(0, (t - 0.9) / (go - 0.9))); c.hold(leg, hx, hz, 0.006 + up * k, 10, 0.9); T.hookS = n.s; T.lift = t > 0.9 ? up * k * 0.9 : 0; }
        if (c.now(go)) { c.let(leg); T.lift = 0; T.ring = 0.014; T.ringT = 0; if (c.near) { sfx.loomTap(); sfx.loomSpin(); } }
        if (t > go + 0.15 && t < secs - 0.5) c.hold(feeler, fx, fz, 0.004, 7, 0.3);   // (its feeler lies on the thread, feeling the ring die away)
        else if (t >= secs - 0.5 && c.feet[feeler].held) c.let(feeler);
      } };
  } },
  // it sinks low on its legs, splayed wide, and rests, breathing
  rest: { odds: 2, make() {
    const secs = roll(5, 9), lo = roll(0.07, 0.085);
    return { secs, keys: { y: [[0, HIGH], [1, lo, 'out'], [secs - 0.8, lo], [secs, HIGH, 'back']], splay: [[0, 1], [1, 1.22], [secs - 0.7, 1.22], [secs, 1]], eye: [[0, 1], [1.2, 0.45], [secs - 0.8, 0.45], [secs - 0.3, 1.2]], feel: [[0, 0], [0.8, -0.1], [secs - 0.6, -0.1], [secs, 0]], look: [[0, 1], [0.6, 0], [secs, 0.6]], palp: [[0, 0], [1, -0.2], [secs, 0]] },
      pose(L, t, B) { B.abd += 0.12 * sin(t * 1.4) * min(1, t); B.puff += 0.08 * (0.5 + 0.5 * sin(t * 1.4)); } };
  } },
  // (only when you come up to it) it turns to you, feelers raised, and reaches one out to touch you, twice
  greet: { odds: 0, make() {
    const secs = roll(3, 3.8), taps = [roll(1.1, 1.3), roll(1.7, 2.0)];
    return { secs, faces: true, keys: { y: [[0, HIGH], [0.4, HIGH + 0.02, 'back'], [secs - 0.4, HIGH + 0.01], [secs, HIGH]], feel: [[0, 0], [0.4, 0.9, 'back'], [secs - 0.6, 0.6], [secs, 0]], eye: [[0, 1], [0.3, 1.6, 'out'], [secs, 1.2]], palp: [[0, 0], [0.4, 0.8], [secs, 0.2]], look: [[0, 1]] },
      tick(L, t) {
        const c = L.c, s = sin(c.yaw) * (c.pz - c.z) - cos(c.yaw) * (c.px - c.x) > 0 ? 2 : 3, d = hypot(c.px - c.x, c.pz - c.z), k = min(d - 0.03, 0.34) / max(d, 1e-3);
        if (t > 0.6 && t < secs - 0.6) {
          const tap = taps.some((a) => t > a && t < a + 0.18) ? 1 : 0, high = min(0.06, (c.jelly?.height || 0.05) * 0.6);
          c.hold(s, c.x + (c.px - c.x) * k, c.z + (c.pz - c.z) * k, high * (1 - 0.5 * tap), 8, 0.4);
          if (c.near && taps.some((a) => c.now(a + 0.08))) sfx.loomTap();
        } else if (t >= secs - 0.6 && c.feet[s].held) c.let(s);
      } };
  } },
};

export class Life {
  constructor(brain) { this.c = brain; this.last = []; this.act = null; this.shy = 3; this.apart = true; this.halt = 0; this.wary = 0; this.done = false; this.begin('mend'); }   // (the first thing it does, well again, is mend)
  // ground it can stand on: level, near its spot
  level(x, z) {
    const c = this.c, at = (a, b) => c.jungle.land.at(c.home.x + a, c.home.z + b), y = at(x, z);
    return hypot(x, z) < RANGE && abs(y - c.home.y) < 0.04 && abs(at(x + 0.05, z) - y) < 0.012 && abs(at(x, z + 0.05) - y) < 0.012;
  }
  // is the way there all level, and are you out of it?
  clear(x, z) {
    const c = this.c, dx = x - c.x, dz = z - c.z, d = hypot(dx, dz), n = Math.ceil(d / 0.06), from = hypot(c.x, c.z);
    if (!this.level(x, z)) return false;
    for (let i = 1; i < n; i++) { const px = c.x + dx * i / n, pz = c.z + dz * i / n; if (!this.level(px, pz) && hypot(px, pz) > from) return false; }   // (off its level ground, as at a thread's far end, any way back in will do)
    const u = max(0, min(1, ((c.px - c.x) * dx + (c.pz - c.z) * dz) / (d * d || 1)));
    return hypot(c.x + dx * u - c.px, c.z + dz * u - c.pz) > ROOM;
  }
  // somewhere else to be, rather ahead of it than behind; with nowhere to go it does something else where it is
  stroll() {
    const c = this.c; let best = null, most = -1;
    for (let i = 0; i < 24; i++) {
      const a = roll(-PI, PI), d = roll(0.18, 0.55), x = c.x + sin(a) * d, z = c.z + cos(a) * d; if (!this.clear(x, z)) continue;
      const v = random() + 0.35 * cos(wrap(a - c.yaw)); if (v > most) { most = v; best = { x, z }; }
    }
    if (!best) { this.some(); return; }
    this.to = best; this.act = null; this.held = 0; this.halt = 0; c.play('stroll', 9e9, {}); c.fade = 0.5;
  }
  begin(name) {
    const c = this.c, A = ACTS[name].make(this); A.name = name; this.act = A; this.done = false; if (name !== 'greet') this.last = [name, this.last[0]];
    c.play(name, A.secs, A.keys); c.fade = 0.45;
  }
  // what now? Only ever asked when it has just finished something
  next() { const was = this.c.move; this.c.letAll(); if (was === 'stroll') this.some(); else this.stroll(); }
  // any of its acts but the last two that it can do here, the likelier ones more often
  some() {
    let sum = 0; const can = Object.keys(ACTS).filter((k) => ACTS[k].odds && !this.last.includes(k) && (!ACTS[k].can || ACTS[k].can(this))); for (const k of can) sum += ACTS[k].odds;
    let r = random() * sum; this.begin(can.find((k) => (r -= ACTS[k].odds) <= 0) || can[0]);
  }
  // every frame, `you`: which way the jelly is. Returns how fast it walks
  tick(dt, you) {
    const c = this.c; this.shy -= dt;
    if (c.move === 'stroll') {
      const dx = this.to.x - c.x, dz = this.to.z - c.z, d = hypot(dx, dz), a = atan2(dx, dz), ahead = c.far < ROOM && cos(you - a) > 0.3;
      if (this.meets()) return 0;
      if (d < 0.02) { this.next(); return 0; }
      if (ahead && (this.held += dt) > 0.8) { this.stroll(); return 0; }   // (you're in its way: it goes somewhere else)
      // a harvestman walks in fits and starts: now and then it stops dead a moment, feelers up, then goes on
      if (this.halt > 0) this.halt -= dt; else if (d > 0.1 && random() < 0.35 * dt) this.halt = roll(0.3, 1);
      c.turnTo(a, 2.6, dt); this.wary += ((this.halt > 0 ? 0.45 : 0) - this.wary) * (1 - Math.exp(-8 * dt));
      const go = ahead || this.halt > 0 || abs(wrap(a - c.yaw)) > 0.8 ? 0 : PACE * min(1, 0.3 + d / 0.1);
      c.heading = a; const k = min(d, go * dt) / (d || 1); c.x += dx * k; c.z += dz * k; return go;
    }
    const A = this.act; let go = 0;
    if (A.faces) c.turnTo(you, 3, dt);
    if (A.tick) go = A.tick(this, c.t, dt) || 0;
    if (A.name !== 'greet' && A.name !== 'mend' && this.meets()) return go;
    if (this.done || c.t >= c.secs) this.next();
    return go;
  }
  // you've come up to it, and it hasn't greeted you for a while
  meets() {
    const c = this.c; if (c.far > 0.6) this.apart = true;
    if (!this.apart || this.shy > 0 || c.far > 0.34) return false;
    this.apart = false; this.shy = roll(14, 26); c.letAll(); this.begin('greet'); return true;
  }
  // channels its act moves faster than keys (loomwalker.js draw asks, after the keys)
  pose(B) { if (this.c.move === 'stroll') B.feel = max(B.feel, this.wary); else this.act?.pose?.(this, this.c.t, B); }
}
