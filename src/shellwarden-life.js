// The healed Shellwarden's days (src/shellwarden.js hands over here once she's well): her skin is smooth, and she starts giving her heap away. She strolls to a
// new spot of her high ground and does something else there: hands the three crabs a shell, so each climbs into the one the bigger left; turns the
// colour of the stones; tries a shell on; cleans one; squirts, stretches, naps while the crabs climb about on her arms; and when you come up and stay a moment she
// lays one arm on you, very lightly. Nothing runs on a loop: what comes next, where and for how long is rolled anew each time, never the last two again.
//
// A new thing for her to do is one entry in ACTS: `odds`, an optional `can(L)`, `heap` (she does it standing by her heap) and `soft` (you may break in on it,
// so it holds no shell), and `play`, a generator that runs a frame at a time: `yield` is "wait for the next frame", and `L.over(secs, fn)` calls fn(0..1) as time goes.
// Nothing in it sets her pose: it says where each channel should come to (`L.to`), and they all get there by themselves, so she is never seen to snap.
//
// Every shell is the heap's or a crab's own, all the time: while an arm has one it is `held`, a small one the crabs have done with ends beside the heap,
// and `tidy` puts the lot back at once (a new night, or you have gone).
import * as THREE from 'three';
import { REST } from './shellwarden-model.js';
import { ARMS, NODES, azimuth, thick } from './shellwarden-arms.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';

const { sin, cos, hypot, atan2, PI, abs, min, max, floor, exp, sqrt } = Math, random = () => Math.random();   // (a story swaps Math.random for a seeded one)
const roll = (a, b) => a + (b - a) * random(), side = () => (random() < 0.5 ? -1 : 1), wrap = (a) => atan2(sin(a), cos(a)), clamp = (v, a, b) => max(a, min(b, v));
const ease = (u) => u * u * u * (u * (6 * u - 15) + 10), V = () => new THREE.Vector3(), Qt = () => new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const ROAM = 0.56, PACE = 0.062, ROOM = 0.3;                          // how far from her spot she goes (m); m/s she strolls at; how much room she leaves you (m)
const BY = 0.56, CLEAR = 0.45, SHOW = 0.36;                           // from the middle of her heap: where she stands to use it, and how near she may come; how far in front of her she holds a shell out
const FITS = 2.45, ONES = 3, LINE = [0.105, 0.205, 0.275];                                          // a crab won't take a shell more than this many times its own size; how many crabs there are, and how far from the shell each waits
const WELL = { ...REST, y: 0.086, wart: 0.12, eye: 0.92, slit: 0.8 }; for (const k of ['x', 'z', 'yaw']) delete WELL[k];
const CH = Object.keys(WELL);
const _a = V(), _b = V(), _q = Qt(), _q1 = Qt(), _q2 = Qt(), _m = new THREE.Matrix4(), _s = V();

export const ACTS = {
  // a shell off the heap, held out low; the crabs line up, biggest first, and each moves into the one before it left. The little one nobody wants goes back
  give: { odds: 3, heap: true, can: (L) => L.gift() >= 0, *play(L, S) {
    const { c } = L, { kin, shells } = c, h = L.gift(), s = shells.lying[h], O = L.at; let E = null;
    const face = S.yaw, out = face + 0.5 * S.side;                      // (it will lie with its mouth to the side the line comes from, and away from her)
    if (!(yield* L.take(h))) return;
    L.lay(s.kind, s.size, S.ox, S.oz, out, _a, _q); O.copy(_a).y += 0.075; L.to({ pitch: -0.06, eye: 1.05 });
    yield* L.carry(O, _q, 2.6, 0.05);
    // it waits there, dipping a little, till they have come
    for (let t = 0; t < 22 && !(t > 1 && L.lined()); t += L.dt) { L.hand.copy(O); L.hand.y += 0.006 * sin(t * 1.9); L.holdOn(1); L.look = kin.crabs[0].on ? L.crab(0) : L.hand; yield; }
    L.lay(s.kind, s.size, S.ox, S.oz, out, _a, _q); O.copy(_a); yield* L.carry(O, _q, 1.5, 0); L.sound('shellClack');
    const e = kin.offer(s.kind, s.size, S.ox, S.oz, out, h + 1); yield; shells.give(L.held); L.held = -1;
    yield* L.release(1.3);
    // down the line
    for (let i = 0; i < ONES; i++) {
      const k = kin.crabs[i]; E = kin.empties.find((q) => q.on && !q.claimed); if (!E || !k.on || E.size > FITS * k.size || E.size < k.shell - 0.001) break;
      L.beside(E, k, _a); kin.walk(i, _a.x, _a.z); L.look = L.crab(i); L.watch = i;
      for (let t = 0; t < 6 && !kin.there(i); t += L.dt) yield;
      kin.swap(i, E.kind, E.size); L.leave_[i] = 1;
      for (let t = 0; t < 5 && !(k.act >= 3 || !k.act); t += L.dt) yield;
      for (let t = 0; t < 0.4; t += L.dt) yield;
    }
    for (let t = 0; t < 9 && kin.crabs.some((k) => k.act); t += L.dt) yield;
    L.watch = -1; L.to({ eye: 0.7 }); L.sound('shellCall', 'well'); yield* L.over(0.9);
    E = kin.empties.find((q) => q.on && !q.claimed); if (e < 0 || !E) return;
    if (yield* L.lift(E)) yield* L.shelve();
  } },

  // she sinks down and takes the colour of the stones, and one gold eye stays open and goes with you. Come right up to her and she gives a start
  hide: { odds: 3, *play(L) {
    const { c } = L, s = wrap(L.you - c.yaw) > 0 ? 1 : -1; L.face = L.you - s * 0.9; yield* L.over(1.6); L.face = null;
    L.gaze = true; L.eyed = s; L.to({ y: 0.05, squash: 0.45, wart: 1.15, hide: 1, eye: 0.4, slit: 0.5, puff: -0.35, bagz: -0.22 }, 1.5);
    yield* L.over(2.6, (k) => c.arms.tuck(0.75 * k)); L.hid = true;
    const long = roll(8, 15); let near = false;
    for (let t = 0; t < long || L.far < 0.7 && t < 40; t += L.dt) { if (L.far < 0.27) { near = true; break; } L.look = L.jelly; yield; }
    L.hid = false; L.eyed = 0; if (!near) { L.to(WELL, 1.4); yield* L.over(3, (k) => c.arms.tuck(0.75 * (1 - k))); c.arms.loose(); return; }
    L.sound('shellHurt'); for (let i = 0; i < ONES; i++) c.kin.flinch(i);
    if (L.quiet) L.to({ ...WELL, eye: 1.3 }, 3); else { L.to({ ...WELL, y: 0.112, squash: -0.4, puff: 1, eye: 1.4, slit: 1, blanch: 0.85, wart: 0.7 }, 8); L.spray(0.25); }
    yield* L.over(0.5, (k) => c.arms.tuck(0.75 * (1 - k))); c.arms.loose(); L.look = L.jelly; yield* L.over(0.7);
    L.to(WELL, 1.8); L.shy = min(L.shy, 1); yield* L.over(1.8);          // (now she knows you, she may well come over)
  } },

  // a shell for herself: set on her head it is a hat that slides off; or an arm goes into it as far as it will
  wear: { odds: 2.5, heap: true, can: (L) => L.free(0.08) >= 0, *play(L) {
    const { c } = L, h = L.free(0.08, true), s = c.shells.lying[h]; if (!(yield* L.take(h))) return;
    const hat = random() < 0.6, M = c.model;
    // held up before her and looked at, one way and the other
    L.lay(s.kind, s.size, 0, 0, c.yaw + PI, _a, _q); L.front(0.26, 0.16, _a); L.to({ looky: 0.1, eye: 1.15 }); yield* L.carry(_a, _q, 2.2, 0.06);
    yield* L.turnOver(1.6, 0.7 * side());
    if (hat) {
      const slide = side() * 0.5, top = (tip, to, q) => { M.spot(0.02 * tip, 0.142 - 0.02 * abs(tip) + s.size * 0.3, 0.052, to); q.setFromEuler(_e.set(0.25, c.yaw, -tip)).multiply(_q2.copy(L.low[s.kind].turn)); };
      L.to({ y: 0.075, eye: 0.9, looky: 0.45, squash: 0.15 }); const A = _p0.copy(L.hand), Q = _q0.copy(L.turn);
      yield* L.over(2.1, (k) => { top(0, _a, _q); L.hand.lerpVectors(A, _a, k); L.hand.y += 0.07 * sin(PI * k); L.turn.slerpQuaternions(Q, _q, k); L.holdOn(1); });
      L.sound('shellClack'); L.to({ y: 0.1, eye: 1.2, squash: -0.15 }, 2); L.look = null;
      const stay = roll(1.6, 2.8); yield* L.over(stay, (k, t) => { top(0.05 * sin(t * 2.4), L.hand, L.turn); L.holdOn(1 - 0.55 * sin(PI * k)); });   // (the arm lets it go, nearly)
      L.to({ roll: -0.12 * slide, eye: 1.35 }, 5); yield* L.over(0.8, (k) => { top(slide * k, L.hand, L.turn); L.holdOn(0.45 + 0.55 * min(1, k * 1.6)); });   // it slides, and she has it
      L.sound('shellGrab'); L.to({ roll: 0, eye: 0.8 }); yield* L.over(0.5, () => { top(slide, L.hand, L.turn); L.holdOn(1); });
    } else {
      const b = 7 - L.arm, m = _p0; let k0 = 0; L.to({ pitch: -0.05, bagz: 0.12 });
      const into = (k) => { m.set(0.42 * s.size, -0.06 * s.size, 0).applyQuaternion(L.turn).add(L.hand); c.arms.grab(b, m, k, THIN); };
      yield* L.over(1.5, (k) => { L.holdOn(1); into(k0 = k); }); L.sound('shellGrab');
      const tries = 2 + floor(random() * 2); for (let i = 0; i < tries; i++) { const x = L.hand.y; yield* L.over(roll(0.7, 1), (k, t) => { L.hand.y = x + 0.012 * sin(PI * k) * (L.quiet ? 0 : 1); L.tip(0.05 * sin(t * 9) * sin(PI * k)); L.holdOn(1); into(k0); }); }   // (it won't go on)
      yield* L.over(1.1, (k) => { L.holdOn(1); into(1 - k); }); c.arms.loose(b); L.sound('shellFree');
    }
    // looks at it again, and gives it back
    L.lay(s.kind, s.size, 0, 0, c.yaw + 0.6, _a, _q); L.front(0.28, 0.13, _a); L.to({ ...WELL, looky: -0.1, eye: 0.75 }); yield* L.carry(_a, _q, 1.4, 0.02); yield* L.over(0.8, () => L.holdOn(1));
    yield* L.putBack(h);
  } },

  // she turns a shell over in front of her and goes round it with the suckers of another arm
  clean: { odds: 2, heap: true, can: (L) => L.free(0.08) >= 0, *play(L) {
    const { c } = L, h = L.free(0.08), s = c.shells.lying[h]; if (!(yield* L.take(h))) return;
    L.lay(s.kind, s.size, 0, 0, c.yaw + 1.2, _a, _q); L.front(0.26, 0.12, _a); L.to({ eye: 0.62, pitch: -0.08, bagz: 0.08 }); yield* L.carry(_a, _q, 2.2, 0.05);
    const b = 7 - L.arm, m = _p0, long = roll(5, 8), rub = (k, t) => { const w = t * 1.7; _b.set(cos(c.yaw), 0, -sin(c.yaw)); m.copy(L.hand).addScaledVector(_b, (b < 4 ? 1 : -1) * s.size * 0.32 + 0.016 * cos(w)); m.y += s.size * 0.18 + 0.02 * sin(w); c.arms.grab(b, m, k, THIN); };
    let t0 = 0; yield* L.over(1.3, (k, t) => { L.holdOn(1); rub(k, t0 = t); });
    yield* L.over(long, (_, t) => { L.spin(0.45 * sin(t * 0.8) * L.dt); L.holdOn(1); rub(1, t0 + t); if (L.every(1.85)) L.sound('shellStep', 0.4); });
    t0 += long; yield* L.over(1, (k, t) => { L.holdOn(1); rub(1 - k, t0 + t); }); c.arms.loose(b);
    L.front(0.27, 0.16, _a); L.to({ eye: 1, pitch: 0 }); yield* L.carry(_a, L.turn, 1, 0); yield* L.over(0.6, () => L.holdOn(1));   // (held up: that'll do)
    yield* L.putBack(h);
  } },

  // she fills up, and lets a jet of water go, up and off to one side
  squirt: { odds: 1.5, soft: true, *play(L) {
    yield* L.toYou(); for (let i = 0, n = random() < 0.4 ? 2 : 1; i < n; i++) {
      L.to({ puff: 1.25, squash: -0.15, eye: 1.05, y: 0.095 }, 2.4); yield* L.over(roll(1.1, 1.6));
      L.to({ puff: -0.9, squash: 0.25, eye: 0.35, bagz: 0.14 }, 9); L.sound('shellGrab'); const long = roll(0.45, 0.75); L.spray(long); yield* L.over(long);
      L.to(WELL, 1.8); yield* L.over(roll(0.8, 1.4));
    }
  } },

  // up tall, one arm after another reaching as far as it goes, then all of her settles
  stretch: { odds: 1.5, soft: true, *play(L) {
    const { c } = L, n = 3 + floor(random() * 3), s = side(), a0 = floor(random() * ARMS), gap = roll(0.7, 1), up = 2.8, all = gap * (n - 1) + up;
    yield* L.toYou(); L.to({ y: 0.115, squash: -0.4, eye: 0.3, bagz: -0.16, puff: 0.4 }, 1.6);
    yield* L.over(all, (_, t) => { for (let j = 0; j < n; j++) { const u = (t - j * gap) / up, a = (a0 + s * j * 3 + 80) % ARMS; if (u > 0 && u < 1) c.arms.raise(a, 0.8 * sin(PI * u) ** 2); else if (u >= 1 && u - L.dt / up < 1) c.arms.loose(a); } });
    c.arms.loose(); L.to({ ...WELL, shake: L.quiet ? 0 : 0.5, eye: 0.6 }, 5); yield* L.over(0.5); L.to(WELL, 2); yield* L.over(0.9);
  } },

  // her arms drawn in round her, eyes shut, her mantle filling and emptying, and the crabs climb about on her. One eye opens now and then
  nap: { odds: 2, soft: true, *play(L) {
    const { c } = L, long = roll(14, 21), peep = roll(4, long - 3); L.to({ y: 0.05, squash: 0.35, eye: 0, wart: 0.05, bagz: -0.24, slit: 0.3 }, 1.2);
    yield* L.over(2.8, (k) => c.arms.tuck(k)); L.climb = true; L.wait.fill(0);
    yield* L.over(long, (_, t) => { L.want.puff = 0.45 * sin(t * 1.15); L.want.eye = t > peep && t < peep + 1.3 ? 0.4 : 0; });
    L.climb = false; L.to(WELL, 1.3); yield* L.over(2.4, (k) => c.arms.tuck(1 - k)); c.arms.loose();
  } },

  // (only when you have come up to her and stayed) one arm comes over, very slowly, and lies on you a moment
  touch: { odds: 0, *play(L) {
    const { c } = L; L.gaze = true; L.look = L.jelly; L.face = L.you; L.to({ eye: 0.8, looky: 0, pitch: -0.04, puff: 0.15 }, 2); yield* L.over(0.7);
    const a = L.near(L.you), p = L.on; let k0 = 0, gone = false; p.copy(L.jelly);
    const lay = (k) => { if (L.far < 0.5) p.lerp(L.jelly, 1 - exp(-6 * L.dt)); else gone = true; c.arms.touch(a, p, k0 = k); };
    for (let t = 0; t < 2.2 && !gone; t += L.dt) { lay(ease(min(1, t / 2.2))); yield; }
    if (!gone) { L.touched++; L.sound('shellStep', 0.3); L.to({ eye: 0.55 }); }
    for (let t = 0, long = roll(1.6, 2.8); t < long && !gone; t += L.dt) { lay(k0); L.face = L.you; yield; }
    if (!gone) L.sound('shellCall', 'well');
    const k1 = k0; L.face = null; yield* L.over(1.6, (k) => c.arms.touch(a, p, k1 * (1 - k))); c.arms.loose(a); L.to(WELL); yield* L.over(0.6);
  } },
};
const THIN = { r: 0.006, high: 0.03 }, _p0 = V(), _q0 = Qt(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

export class ShellLife {
  // brain: what shellwarden.js keeps of her: model, arms, shells, kin, home, x, z, yaw, base (her pose as last drawn), play(name, secs, keys), owner
  constructor(brain) {
    this.c = brain; this.keys = Object.fromEntries(CH.map((k) => [k, [[0, WELL[k]]]])); this.keys.look = [[0, 0]];   // (played like any move's keys, but rewritten every frame)
    this.want = { ...WELL }; this.vel = {}; this.rate = {};
    this.hand = V(); this.turn = Qt(); this.at = V(); this.jelly = V(); this.on = V(); this.spotAt = [V(), V(), V()]; this.hold = { r: 0.03, high: 0.1 };
    this.homes = []; this.kept = []; this.leave_ = [0, 0, 0]; this.place = [0, 1, 2].map(() => ({ x: 0, z: 0, bx: 0, bz: 0, k: 0 })); this.wait = [0, 0, 0]; this.touched = 0; this.low = null;
    this.reset();
  }
  // a new night: all as it was before she was well
  reset() { this.tidy(); this.last = []; this.spots = []; this.shy = 6; this.stay = 0; this.v = 0; this.av = 0; this.dir = 0; this.given = 0; this.touched = 0; }
  // you've gone, or this has to stop now: nothing in the air, no crab out of its shell
  leave() { this.tidy(); }
  tidy() {
    const { shells, kin, arms } = this.c; this.run = null; this.held = -1; this.herd = this.climb = this.hid = this.gaze = false; this.look = null; this.face = null; this.eyed = 0; this.to_ = null; this.watch = -1; this.jet = this.tick = this.buried = 0; this.first = null; this.leave_.fill(0);
    if (!this.low) return;                                              // (nothing has been touched yet)
    for (let i = 0; i < shells.loose.length; i++) shells.give(i);
    for (const { s, at, turn, up } of this.homes) { s.at.copy(at); s.turn.copy(turn); s.up = up; if (s.here) shells.show(s); }
    for (const s of shells.lying) if (!s.here) { s.here = true; shells.show(s); }
    this.homes.length = this.kept.length = 0; kin.hideAll(); arms.loose();
  }
  start(P) {
    const { c } = this, { kin, shells, model } = c; c.vx = c.vz = 0; if (!this.low) this.learn();
    this.hx = shells.middle.x - c.home.x; this.hz = shells.middle.z - c.home.z;
    for (const k of CH) { this.keys[k][0][1] = (c.base || model.pose)[k]; this.vel[k] = 0; this.rate[k] = 1.8; } this.to(WELL);
    // the crabs were dug into the salt by the heap all along, on the side of it where they will be wanted first: they come up shut in their shells, and then look out
    this.meet(P, 0); this.buried = 1; const S = this.first = ACTS.give.can(this) && this.stand(true), a = S ? atan2(S.ox + S.dx * 0.2 - this.hx, S.oz + S.dz * 0.2 - this.hz) : atan2(c.x - this.hx, c.z - this.hz);
    for (let i = 0; i < ONES; i++) { let b = a + [0, 0.45, -0.4][i]; for (let q = 0; q < 12 && !this.firm(this.hx + sin(b) * 0.27, this.hz + cos(b) * 0.27, 0.02); q++) b += 0.5; const x = this.hx + sin(b) * 0.27, z = this.hz + cos(b) * 0.27; kin.show(i, x, z, b); kin.crabs[i].out = 0; kin.crabs[i].scare = 2.2 + 0.5 * i; this.wait[i] = 3 + i; }
    this.run = this.days();
  }
  // how each kind of shell lies on the ground, as the crabs' are laid (shellwarden-shells.js), so one put down by an arm doesn't jump when it is theirs
  learn() {
    const { kin, shells } = this.c, { land } = this.c.model, plain = kin.look, under = kin.land; this.low = [];
    for (let k = 0; k < 3; k++) { const e = kin.offer(k, 1, 0, 0), E = kin.empties[e]; kin.update(0); kin.bed.mesh.getMatrixAt(ONES + e, _m); const L = { turn: Qt(), up: 0, x: -E.x, z: -E.z }; _m.decompose(_a, L.turn, _s); L.up = _a.y - land.at(_a.x, _a.z); this.low.push(L); kin.lift(e); }
    kin.hideAll();
    kin.look = (kind, own) => (own >= 1 ? shells.lying[floor(own) - 1] : plain(kind, own));       // (a shell out of the heap keeps its own colours on a crab: `own` is 1 and up, its place in the heap)
    const { dark } = kin, put = dark.put; dark.put = (i, x, y, z, r, up, k = 0.75) => put.call(dark, i, x, y, z, r, up, k * (1 - ease(this.buried)));   // (nothing to throw a shadow till it is out of the salt)
    kin.land = { at: (x, z) => under.at(x, z) + this.over_(x, z) - 0.075 * ease(this.buried) };       // (an arm lying in their way is ground to them: they climb over it)
  }
  // how far up an arm of hers lying on the ground is here
  over_(x, z) {
    const C = this.c.model.chain, c = this.c; if (!this.run || this.buried || hypot(x - c.home.x - c.x, z - c.home.z - c.z) > 0.75) return 0; let up = 0; const y = this.c.model.land.at(x, z);
    for (let a = 0; a < ARMS; a++) for (let n = 5; n < NODES - 1; n++) { const k = (a * NODES + n) * 4, dx = C[k] - x, dz = C[k + 2] - z, r = thick(n / (NODES - 1)) + 0.008, d = dx * dx + dz * dz; if (d < r * r && C[k + 1] - y < r + 0.02) up = max(up, (C[k + 1] - y) + sqrt(r * r - d) - 0.008); }
    return max(0, up);
  }

  // ---- her days
  *days() {
    this.shift('give'); if (ACTS.give.can(this)) yield* this.do('give');
    for (;;) { const name = this.next(); if (!ACTS[name].heap) yield* this.stroll(); yield* this.do(name); }
  }
  shift(name) { const c = this.c; c.play(name, 9e9, this.keys); c.fade = 0.01; }
  // any of them but the last two, the likelier ones more often
  next() {
    let sum = 0; const can = Object.keys(ACTS).filter((k) => ACTS[k].odds && !this.last.includes(k) && (!ACTS[k].can || ACTS[k].can(this))); for (const k of can) sum += ACTS[k].odds;
    let r = random() * sum; return can.find((k) => (r -= ACTS[k].odds) <= 0) || can[0];
  }
  *do(name) {
    const A = ACTS[name]; let S = null;
    if (A.heap) { S = this.first || this.stand(name === 'give'); this.first = null; this.shift('stroll'); if (!S) return; if (name === 'give') this.line(S); if (!(yield* this.walk(S.x, S.z))) return; this.face = S.yaw; for (let t = 0; t < 4 && abs(wrap(S.yaw - this.c.yaw)) > 0.06; t += this.dt) yield; }
    this.act = A; this.shift(name); if (name !== 'touch') this.last = [name, this.last[0]];
    yield* A.play(this, S); this.settle(); yield* this.over(roll(0.3, 1.1));
  }
  settle() { this.act = null; this.herd = this.climb = this.hid = this.gaze = false; this.look = null; this.face = null; this.eyed = 0; this.watch = -1; this.to(WELL, 1.8); this.c.arms.loose(); }
  *over(secs, fn) { for (let t = 0; t < secs;) { t = min(secs, t + this.dt); fn?.(ease(t / secs), t); yield; } }
  // more or less toward you, if you are about
  *toYou() { if (this.far < 1.3) { this.face = this.you + roll(-0.9, 0.9); yield* this.over(roll(1, 1.8)); } }
  every(secs) { const was = this.tick; this.tick += this.dt; return floor(was / secs) !== floor(this.tick / secs); }
  // where her pose should come to, and how quickly (about 3 / rate s)
  to(pose, rate = 1.8) { for (const k in pose) if (k in WELL) { this.want[k] = pose[k]; this.rate[k] = rate; } }
  sound(cue, arg) { if (this.far < 2) sfx[cue](arg); }

  // ---- where she can go: level, dry, on her own high ground, and not through her heap
  firm(x, z, r = 0.09) {
    const M = this.c.model, L = M.land, X = this.c.home.x + x, Z = this.c.home.z + z, y = M.ground(x, z); if (abs(y) > 0.05 || L.water?.(X, Z) > 0.002) return false;
    for (let i = 0; i < 6; i++) { const a = i * PI / 3, u = sin(a) * r, w = cos(a) * r; if (abs(M.ground(x + u, z + w) - y) > 0.022 || L.water?.(X + u, Z + w) > 0.002) return false; } return true;
  }
  ok(x, z) { return hypot(x, z) < ROAM && hypot(x - this.hx, z - this.hz) > CLEAR && this.firm(x, z); }
  clear(x, z) { const c = this.c, dx = x - c.x, dz = z - c.z, n = max(1, Math.ceil(hypot(dx, dz) / 0.06)); for (let i = 1; i <= n; i++) if (!this.ok(c.x + dx * i / n, c.z + dz * i / n)) return false; return true; }
  fresh(x, z) { return this.spots.every((s) => hypot(s.x - x, s.z - z) > 0.15); }
  *stroll() {
    const c = this.c; let best = null, most = -1; this.shift('stroll');
    for (let i = 0; i < 30; i++) {
      const a = roll(-PI, PI), d = roll(0.17, 0.55), x = c.x + sin(a) * d, z = c.z + cos(a) * d; if (!this.fresh(x, z) || hypot(x - this.px, z - this.pz) < ROOM || !this.clear(x, z)) continue;
      const v = random() + 0.4 * cos(wrap(a - c.yaw)); if (v > most) { most = v; best = { x, z }; }
    }
    if (best) yield* this.walk(best.x, best.z);
  }
  // goes there; false if she can't (you're standing in her way)
  *walk(x, z) {
    const c = this.c; this.to_ = _to.set(x, 0, z); let stuck = 0;
    for (let t = 0; t < 22; t += this.dt) {
      if (hypot(x - c.x, z - c.z) < 0.03) { this.to_ = null; this.spots = [{ x: c.x, z: c.z }, ...this.spots.slice(0, 1)]; return true; }
      stuck = this.v < 0.012 ? stuck + this.dt : 0; if (stuck > 3) break; yield;
    }
    this.to_ = null; return false;
  }
  // somewhere to stand by her heap: far enough round from where she was lately. `line`: with room before her for the shell and three crabs in a row
  stand(line) {
    const c = this.c; let best = null, most = -9;
    for (let i = 0; i < 32; i++) for (const s of [1, -1]) {
      const b = i / 32 * 2 * PI, x = this.hx + sin(b) * BY, z = this.hz + cos(b) * BY; if (!this.ok(x, z)) continue;
      const yaw = b + PI + s * 0.8, ox = x + sin(yaw) * SHOW, oz = z + cos(yaw) * SHOW, dx = sin(yaw + s * 1.35), dz = cos(yaw + s * 1.35);   // (her heap on one side of her, the line coming in from the other)
      if (line && ![0, 0.12, 0.22, 0.3].every((d) => this.firm(ox + dx * d, oz + dz * d, 0.03))) continue;
      const v = (this.fresh(x, z) ? 1 : 0) - hypot(x - c.x, z - c.z) - 0.5 * max(0, 0.45 - hypot(ox - this.px, oz - this.pz)) - 2 * max(0, ROOM - hypot(x - this.px, z - this.pz)) + 0.25 * random() + 0.3 * cos(yaw - atan2(this.px - x, this.pz - z));
      if (v > most) { most = v; best = { x, z, yaw, side: s, ox, oz, dx, dz }; }
    }
    return best;
  }

  // ---- shells. Which of the heap's she can have: nothing lies on it (they lie in the order they fell). more: longer than this; big: the biggest of those
  free(more = 0, big = false) {
    const H = this.c.shells.lying; let best = -1;
    for (let h = 0; h < 14; h++) if (H[h].size >= more && this.isFree(h) && (best < 0 || (big ? H[h].size > H[best].size : random() < 0.4))) best = h;
    return best;
  }
  // the smallest that would be a bigger shell for the biggest crab
  gift() {
    const H = this.c.shells.lying, now = this.c.kin.crabs[0].shell + 0.004; let best = -1;
    for (let h = 0; h < 14; h++) if (H[h].size > now && (best < 0 || H[h].size < H[best].size) && this.isFree(h)) best = h;
    return best;
  }
  isFree(h) { const H = this.c.shells.lying, s = H[h]; if (!s.here || s.torn || this.homes.some((q) => q.s === s)) return false; for (let j = h + 1; j < H.length; j++) if (H[j].here && H[j].at.y > s.at.y && hypot(H[j].at.x - s.at.x, H[j].at.z - s.at.z) < 0.36 * (H[j].size + s.size)) return false; return true; }
  // where and how a shell of this kind lies at (x, z) with its wearer's front to `yaw`
  lay(kind, size, x, z, yaw, at, turn) { const L = this.low[kind], h = this.c.home, X = h.x + x, Z = h.z + z; at.set(X, this.c.model.land.at(X, Z) + L.up * size, Z); turn.setFromAxisAngle(UP, yaw).multiply(L.turn); return at; }
  near(way) { let best = 0; for (let a = 1; a < ARMS; a++) if (abs(wrap(this.c.yaw + azimuth(a) - way)) < abs(wrap(this.c.yaw + azimuth(best) - way))) best = a; return best; }
  armFor(p) { return this.near(atan2(p.x - this.c.home.x - this.c.x, p.z - this.c.home.z - this.c.z)); }
  // a point in front of her face, `out` from her middle and `up` off the ground
  front(out, up, to) { const c = this.c, X = c.home.x + c.x + sin(c.yaw) * out, Z = c.home.z + c.z + cos(c.yaw) * out; return to.set(X, c.model.land.at(X, Z) + up, Z); }
  holdOn(k) { const { arms, shells } = this.c; arms.grab(this.arm, this.hand, k, this.hold); if (this.held >= 0) shells.set(this.held, this.hand, this.turn, 0); }
  *reach(size) { this.hold.r = size * 0.27; this.hold.high = 0.12; this.look = this.hand; yield* this.over(1.8, (k) => this.holdOn(k)); this.sound('shellGrab'); }
  // picks shell h off the heap: an arm goes over and coils round it. A side arm: a front one would arch up before her face
  *take(h) {
    const { shells } = this.c, s = shells.lying[h]; this.hand.copy(s.at); this.turn.copy(s.turn); const a = this.armFor(s.at), rel = wrap(azimuth(a)); this.arm = abs(rel) > 1.3 ? a : rel > 0 ? 1 : 6;
    yield* this.reach(s.size); this.held = shells.take(s.kind, s.size, h); if (this.held < 0) { yield* this.release(0.8); return false; }
    s.here = false; shells.show(s); yield* this.over(0.4, (k) => { this.hold.high = 0.12 - 0.08 * k; this.holdOn(1); }); return true;
  }
  // picks up one the crabs have left on the ground
  *lift(E) {
    const { kin, shells, home } = this.c, L = this.low[E.kind], C = cos(E.yaw), S = sin(E.yaw), x = E.x + (L.x * C + L.z * S) * E.size, z = E.z + (L.z * C - L.x * S) * E.size;
    this.lay(E.kind, E.size, x, z, E.yaw, this.hand, this.turn); this.arm = this.armFor(this.hand); this.small = { kind: E.kind, size: E.size, own: E.own };
    yield* this.reach(E.size); const like = E.own >= 1 ? floor(E.own) - 1 : -1; this.held = shells.take(E.kind, E.size, like); if (this.held < 0) { yield* this.release(0.8); return false; }
    if (like < 0) shells.beds[E.kind].dress(shells.first[E.kind] + this.held, kin.look(E.kind, E.own));
    this.holdOn(1); yield; kin.lift(kin.empties.indexOf(E)); yield* this.over(0.35, () => this.holdOn(1)); return true;
  }
  // lets go of what it had, and the arm goes back to lying round her
  *release(secs) { this.held = -1; yield* this.over(secs, (k) => this.holdOn(1 - k)); this.c.arms.loose(this.arm); }
  // brings what it holds to `at`, turned so
  *carry(at, turn, secs, high) {
    const A = _p1.copy(this.hand), B = _p2.copy(at), Q = _q3.copy(this.turn), R = _q4.copy(turn), up = high + 0.35 * hypot(B.x - A.x, B.z - A.z) * (high ? 1 : 0); this.look = this.hand;
    yield* this.over(secs, (k) => { this.hand.lerpVectors(A, B, k); this.hand.y += up * 4 * k * (1 - k) * 0.6; this.turn.slerpQuaternions(Q, R, k); this.holdOn(1); });
  }
  spin(a) { this.turn.premultiply(_q1.setFromAxisAngle(UP, a)); }
  tip(a) { this.turn.multiply(_q1.setFromAxisAngle(_a.set(1, 0, 0), a * this.dt * 8)); }
  *turnOver(secs, a) { let was = 0; yield* this.over(secs, (k) => { const b = a * sin(PI * k); this.spin(b - was); was = b; this.holdOn(1); }); }
  *putBack(h) {
    const { shells } = this.c, s = shells.lying[h]; yield* this.carry(s.at, s.turn, 2.2, 0.06); this.sound('shellClack');
    s.here = true; shells.show(s); shells.give(this.held); yield* this.release(1.2);
  }
  // the one they had no more use for: down beside her heap, where there is room
  *shelve() {
    const { shells, home } = this.c, q = this.small, c = this.c; let best = 0, most = -9, X = 0, Z = 0;
    for (let i = 0; i < 24; i++) { const b = i / 24 * 2 * PI, x = this.hx + sin(b) * 0.2, z = this.hz + cos(b) * 0.2; let room = 0.12; for (const s of shells.lying) if (s.here) room = min(room, hypot(s.at.x - home.x - x, s.at.z - home.z - z) - 0.5 * s.size); for (const k of this.kept) room = min(room, hypot(k.x - x, k.z - z) - 0.06); const v = min(room, q.size * 0.8) * 3 - 0.35 * hypot(x - c.x, z - c.z); if (v > most) { most = v; best = b; X = x; Z = z; } }
    this.lay(q.kind, q.size, X, Z, best + roll(-0.6, 0.6), _a, _q); yield* this.carry(_a, _q, 2.4, 0.07); this.sound('shellClack');
    if (q.own >= 1) { const s = shells.lying[floor(q.own) - 1]; this.homes.push({ s, at: s.at.clone(), turn: s.turn.clone(), up: s.up }); s.at.copy(this.hand); s.turn.copy(this.turn); s.up = 0; s.here = true; shells.show(s); shells.give(this.held); } else this.kept.push({ i: this.held, x: X, z: Z });
    this.given++; yield* this.release(1.2);
  }

  // ---- the crabs
  crab(i) { const k = this.c.kin.crabs[i], h = this.c.home; return this.spotAt[i].set(h.x + k.x, k.y + k.size * 0.4, h.z + k.z); }
  // they come to the line while she is still on her way, each to its place from behind, so it ends up looking at the shell
  line(S) { this.herd = true; for (let i = 0; i < ONES; i++) { const p = this.place[i], d = LINE[i], n = 0.012 * i; p.x = S.ox + S.dx * d + sin(S.yaw) * n; p.z = S.oz + S.dz * d + cos(S.yaw) * n; p.bx = p.x + S.dx * 0.09; p.bz = p.z + S.dz * 0.09; p.k = 0; this.send(i, p.bx, p.bz); } }
  // to (x, z), or first some of the way round her heap if that is in between
  send(i, x, z) {
    const k = this.c.kin.crabs[i], dx = x - k.x, dz = z - k.z, u = clamp(((this.hx - k.x) * dx + (this.hz - k.z) * dz) / (dx * dx + dz * dz || 1), 0, 1);
    if (hypot(k.x + dx * u - this.hx, k.z + dz * u - this.hz) < 0.2) { const a = atan2(k.x - this.hx, k.z - this.hz), b = a + clamp(wrap(atan2(x - this.hx, z - this.hz) - a), -0.75, 0.75); x = this.hx + sin(b) * 0.27; z = this.hz + cos(b) * 0.27; }
    this.c.kin.walk(i, x, z);
  }
  lined() { return this.place.every((p, i) => p.k === 2 || !this.c.kin.crabs[i].on); }
  // beside an empty shell, on the side it is on already, where it isn't in its own way when it climbs out
  beside(E, k, to) { const X = cos(E.yaw), Z = -sin(E.yaw), s = (k.x - E.x) * X + (k.z - E.z) * Z > 0 ? 1 : -1, d = 0.45 * E.size + 0.5 * k.shell + 0.012; return to.set(E.x + X * s * d, 0, E.z + Z * s * d); }
  crabs(dt) {
    const { kin } = this.c;
    for (let i = 0; i < ONES; i++) {
      const k = kin.crabs[i]; if (!k.on) continue; if (this.landed && hypot(k.x - this.px, k.z - this.pz) < 0.36) kin.flinch(i);
      if (this.watch === i) this.crab(i);
      if (this.leave_[i]) { if (!k.act && kin.there(i)) { this.leave_[i] = 0; this.place[i].k = 3; this.wait[i] = roll(1.5, 3); } continue; }   // (in its new shell it goes off, whatever the others are doing)
      const p = this.place[i];                                         // (p.k: 0 on its way to behind its place, 1 to its place, 2 in it, 3 done with it)
      if (this.herd && p.k < 3) { if (p.k < 2 && kin.there(i)) { if (p.k) p.k = 2; else if (hypot(p.bx - k.x, p.bz - k.z) < 0.01) { p.k = 1; kin.walk(i, p.x, p.z); } else this.send(i, p.bx, p.bz); } continue; }
      if (k.act) continue;
      if ((this.wait[i] -= dt) > 0 || !kin.there(i)) continue;
      this.wait[i] = roll(1.5, 7); const q = this.amble(k, i); if (q) kin.walk(i, q.x, q.z);
    }
  }
  // somewhere for a crab to go: near the heap, or, while she naps, onto one of her arms. Straight there, not through the heap or another crab
  amble(k, i) {
    const { model, home, kin } = this.c, C = model.chain;
    for (let n = 0; n < 14; n++) {
      let x, z; if (this.climb && random() < 0.8) { const q = (floor(random() * ARMS) * NODES + 5 + floor(random() * 6)) * 4; x = C[q] - home.x; z = C[q + 2] - home.z; if (hypot(x - this.c.x, z - this.c.z) < 0.12) continue; }
      else { const a = roll(-PI, PI), r = roll(0.25, 0.45); x = this.hx + sin(a) * r; z = this.hz + cos(a) * r; if (hypot(x - k.x, z - k.z) > max(0.32, hypot(k.x - this.hx, k.z - this.hz)) || !this.firm(x, z, 0.03)) continue; }
      const dx = x - k.x, dz = z - k.z, u = clamp(((this.hx - k.x) * dx + (this.hz - k.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); if (hypot(k.x + dx * u - this.hx, k.z + dz * u - this.hz) < 0.2) continue;
      if (kin.crabs.some((o) => o !== k && o.on && hypot(o.tx - x, o.tz - z) < 0.09) || hypot(x - this.px, z - this.pz) < 0.12 || this.kept.some((o) => hypot(o.x - x, o.z - z) < 0.06)) continue;
      _w.x = x; _w.z = z; return _w;
    }
    return null;
  }

  // ---- every frame once she's well. P: the jelly's feet; quiet: less motion
  meet(P, dt) {
    const c = this.c, high = c.jelly?.height || 0.08; this.px = P.x - c.home.x; this.pz = P.z - c.home.z; const dx = this.px - c.x, dz = this.pz - c.z; this.far = hypot(dx, dz); this.you = atan2(dx, dz); this.jelly.copy(P).y += high * 0.75;
    const up = P.y - c.model.land.at(P.x, P.z), v = dt ? (P.y - this.py) / dt : 0; this.landed = this.fall && up < 0.05 && v > -0.2; if (up > 0.05 && v < -0.4) this.fall = true; else if (up < 0.05) this.fall = false; this.py = P.y;
  }
  update(dt, P, quiet) {
    if (!(dt > 0)) return; this.dt = dt; this.quiet = quiet; if (!this.run) this.start(P); const c = this.c; this.meet(P, dt); this.shy -= dt; this.buried = max(0, this.buried - dt / 2.8);
    // you have come up to her, and stayed a moment (the shell for the crabs comes first)
    this.stay = this.far < 0.36 ? this.stay + dt : 0; if (this.stay > 0.8 && this.shy <= 0 && this.last.length && (c.move === 'stroll' || this.act?.soft)) { this.shy = roll(28, 48); this.stay = 0; this.to_ = null; this.settle(); this.run = this.after(); }
    this.run.next(); this.crabs(dt); this.move(dt); this.water(dt);
    // each channel on its way to where it should be, as a heavy thing goes: slow to start and slow to stop, whatever the frame rate
    const w = this.want; w.lookx = this.eyes(dt); const calm = quiet ? 0.5 : 1;
    for (const k of CH) { const q = this.keys[k][0], r = this.rate[k] * (k === 'lookx' || k === 'looky' ? 2 : 1), x = q[1] - w[k] * (k === 'roll' ? calm : 1), e = exp(-r * dt), n = (this.vel[k] + r * x) * dt; q[1] = q[1] - x + (x + n) * e; this.vel[k] = (this.vel[k] - r * n) * e; }
  }
  *after() { yield* this.do('touch'); for (;;) { const name = this.next(); if (!ACTS[name].heap) yield* this.stroll(); yield* this.do(name); } }
  // where her eyes go: to what she is busy with, to you when you are about, or here and there
  eyes(dt) {
    const c = this.c, E = c.model.eyeAt, p = this.look || (this.gaze || this.far < 0.8 ? this.jelly : null); if ((this.glance = (this.glance || 0) - dt) <= 0) { this.glance = roll(1.2, 4); this.aside = roll(-0.6, 0.6); this.down = roll(-0.15, 0.12); }
    if (!p) { this.want.looky = this.down; return this.aside; }
    const dx = p.x - E.x, dz = p.z - E.z; this.want.looky = clamp(atan2(p.y - E.y, hypot(dx, dz)), -0.45, 0.45); return clamp(wrap(atan2(dx, dz) - c.yaw) - 0.93 * this.eyed, -0.7, 0.7);   // (eyed: only the eye on that side looks at it, and that one looks sideways by itself)
  }
  // she crawls to where she is going (`to_`), and turns to what she faces, both easing in and out
  move(dt) {
    const c = this.c, T = this.to_; let want = 0, way = this.face, most = 0.9;
    if (T) {
      let a = atan2(T.x - c.x, T.z - c.z); const d = hypot(T.x - c.x, T.z - c.z), on = (b) => this.ok(c.x + sin(b) * 0.09, c.z + cos(b) * 0.09);
      if (d > 0.1 && !on(a)) for (let i = 1; i < 9; i++) { const s = wrap(this.dir - a) > 0 ? 1 : -1; if (on(a + s * i * 0.3)) { a += s * i * 0.3; break; } if (on(a - s * i * 0.3)) { a -= s * i * 0.3; break; } }
      this.dir += wrap(a - this.dir) * (1 - exp(-4 * dt)); const ahead = this.far < ROOM && cos(this.you - this.dir) > 0.3; want = ahead ? 0 : PACE * min(1, 0.25 + d / 0.12) * (0.35 + 0.65 * max(0, cos(wrap(this.dir - c.yaw)))); if (d > 0.08) way = this.dir;
    } else this.dir = c.yaw;
    this.v += (want - this.v) * (1 - exp(-3 * dt)); c.vx = sin(this.dir) * this.v; c.vz = cos(this.dir) * this.v; c.speed = this.v; c.x += c.vx * dt; c.z += c.vz * dt;
    const turn = way === null || way === undefined ? 0 : clamp(wrap(way - c.yaw) * 1.7, -most, most); this.av += (turn - this.av) * (1 - exp(-4 * dt)); c.yaw += this.av * dt;
  }
  // a jet from her siphon, `secs` long: drops that fall in an arc
  spray(secs) { this.jet = secs; }
  water(dt) {
    if (!(this.jet > 0)) return; this.jet -= dt; const c = this.c, G = c.owner?.fx?.glow; if (!G || this.far > 2) return; const a = c.yaw + 1.1;
    this.drops = (this.drops || 0) + dt * 70; for (; this.drops > 1; this.drops--) G.emit(c.model.siphon, this.tint ||= new THREE.Color(LOOK.color('shellwarden-jet', '#7f8a9c')), roll(0.007, 0.013), 0.003, roll(0.35, 0.6), 0.55, _s.set(sin(a) * roll(0.55, 0.7) + roll(-0.05, 0.05), roll(0.75, 0.95), cos(a) * roll(0.55, 0.7) + roll(-0.05, 0.05)), 2.2);
  }
}
const _to = V(), _w = { x: 0, z: 0 }, _p1 = V(), _p2 = V(), _q3 = Qt(), _q4 = Qt();
