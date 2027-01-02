// What the Farbell does in the first two parts of its fight (farbell.js): the duel, and the others choosing. Numbers: content/bosses.kdl.
// Each is a state of its own, stepped with (dt, P): `st` is how long it has gone on, `A` its own scratch, `now(t)` true on the one frame that passes `t`. Every one of them fills its ribs first.
// What it calls up out of the floor are its great arms (farbell-arms.js). Each blow of one is a `strike`, with a Warning of its own, and goes on by itself whatever the soldier does meanwhile:
//   sweep   low over the floor, across a wedge. slap   straight down along a strip. grab   up in the middle of a circle, and shut. hand   five of them round the Drop's circle. fling   a Shot, thrown from its end
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { laneHits, blastHits } from './vfx.js';
import { ARENA } from './farbell-tide.js';
import { onBeat } from './on-beat.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';

const { sin, cos, hypot, max, min, exp, atan2, floor, abs, sqrt, PI } = Math, TAU = PI * 2, clamp = (x) => max(0, min(1, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), turn = (a) => atan2(sin(a), cos(a));
const few = (n) => (juice.calm ? Math.ceil(n / 3) : n);      // (Reduce effects: a third of the drops)
const UP = PI / 2, FOLLOWS = { skip: 'lash', lash: 'grasp', grasp: 'skip', volley: 'skip', drop: 'lash', };      // (in the first part: which attack comes right after which, with no rest between)
const FANS = {};                                                   // the floor shapes of `spokes`, by how many and how wide
export const PLACES = 14;                                          // places in the Rank, one of them empty

export const ATTACKS = {
  // how far it is from (x, z) along `yaw` to the flat's edge
  chord(x, z, yaw) { const dx = sin(yaw), dz = cos(yaw), b = x * dx + z * dz, r = ARENA - 0.08; return max(0.2, -b + sqrt(max(0, b * b - x * x - z * z + r * r))); },

  // ---------------------------------------------------------------- the arms
  armsAwake() {
    this.strikes = []; this.runs = []; this.hots = []; this.chain = 0; this.growls = 5; this.angered = -9; this.watchers = [0, 0, 0]; this.arms.clear(); this.arms.floor = this.y0;
    this.arms.slapped = (a, x, z, v, j) => { if (this.t - (a.slapT ?? -9) < 0.03) return; a.slapT = this.t; this.coast.ripples?.push(x, z, 0.05, min(1.2, v * 0.05)); this.arms.splash(_c.set(x, this.y0 + 0.01, z), few(4), 0.005, 0.35); };
  },
  // an arm for (x, z): one that is not out, or whichever can best be spared
  arm(x, z, long) { return this.arms.take(x, z, long) || (this.arms.all.reduce((b, a) => { const w = (q) => (q.going ? q.out : q.idle ? 1 + q.out : 9); return w(a) < w(b) ? a : b; }).hide(), this.arms.take(x, z, long)); },
  // one blow of a great arm at (x, z): `T` s of Warning, then it lands. more: S (its numbers: dmg, knock…), what, yaw, long, and what its kind asks for
  strike(kind, x, z, more) { const q = { kind, x, z, t: 0, was: 0, yaw: 0, w: null, arm: null, hits: false, ...more }; if (kind !== 'hand' && kind !== 'pound') q.arm = this.arm(x, z, q.long); this.strikes.push(q); return q; },
  busy() { const by = this.stringing ? 0.35 : 0; return this.strikes.some((q) => q.t < q.T + (q.swing || 0) - by); },      // (one more of a string begins as the last blow of this one is about to land)
  // `n` wedges round the middle with as much room between two of them, the first at `yaw`: `S.windup` s to see them, then all of them at once, and `lands(q)`. A step to the side, not a hop (`S.height`). All of them are one draw: the first is a Warning whose floor shape is all `n`, the rest say where they lie
  spokes(n, yaw, S, what, lands) {
    const half = PI / n * S.fills, r = S.reach ?? ARENA, one = this.mark('wedge', 0, 0, { r, half, height: S.height, yaw, wash: S.wash }), key = n + ':' + half.toFixed(3), all = FANS[key] ||= mergeGeometries(Array.from({ length: n }, (_, i) => one.floor.geometry.clone().rotateY(i / n * TAU))); one.floor.geometry = all;
    const w = [one, ...Array.from({ length: n - 1 }, (_, i) => ({ ...one, yaw: yaw + (i + 1) / n * TAU, set() {}, done() {} }))]; this.warn.push(...w.slice(1)); this.fans.push({ t: 0, S, what, lands, yaw, w }); return this.fans.at(-1);
  },
  fansOn(dt, P) {
    for (const q of this.fans) {
      q.t += dt; for (const w of q.w) w.set(q.t / q.S.windup); if (q.t < q.S.windup) continue; const r = hypot(P.x, P.z), w = P.y - this.y0 < q.S.height && q.w.find((o) => within(o, P.x, P.z, this.body.radius * 0.4));
      if (w) this.struck(q.S.dmg, _a.set(sin(w.yaw) * r, this.y0, cos(w.yaw) * r), q.S.knock, q.what); q.lands?.(q); q.w = q.w.map((o) => this.unmark(o)); q.over = true;
    }
    if (this.fans.some((q) => q.over)) this.fans = this.fans.filter((q) => !q.over);
  },
  passes(q, t) { return q.t >= t && q.was < t; },
  callOff() { this.callBack(); for (const q of this.fans) for (const w of q.w) this.unmark(w); this.fans.length = 0; for (const q of this.strikes) { q.w = this.unmark(q.w); q.arm?.sink(); for (const a of q.arms || []) a?.sink(); } this.strikes.length = 0; for (const p of this.arms.pools) if (p.bow) p.on = false; for (const a of this.arms.all) if (a.on && !a.going) a.sink(); },
  // it comes through the floor: the water it stood under flies up
  through(a, big = 1) { a.breaks(); this.say('break', a.at, min(1, 0.7 * big)); this.shake('break', 0.12 * big); this.coast.ripples?.push(a.at.x, a.at.z, 0.09, 1.3 * big); this.coast.weave?.pulse(a.at.x, a.at.z, 0.5 * big); this.arms.splash(_c.copy(a.at).setY(this.y0 + 0.03), few(Math.round(26 * big)), 0.006, 0.75); },
  letGo(a) { if (!a?.on || a.going) return; a.sink(); this.say('sinks', a.at, 0.5); this.coast.ripples?.push(a.at.x, a.at.z, 0.06, 0.8); },
  // one of them has the jelly: thrown the way it was going, and the water it brought goes over everything
  lands(q, x, z, launch = 0.08) {
    if (!this.struck(q.dmg ?? q.S.dmg, _b.set(x, this.y0, z), q.S.knock, q.what, launch, 0.35)) return; const P = this.P; this.arms.pool(P.x, P.z, 0.055, null, 1); juice.feel('launched');
    const dx = P.x - x, dz = P.z - z, l = hypot(dx, dz) || 1; for (let i = 1; i < 4; i++) this.arms.splash(_c.set(P.x + dx / l * 0.07 * i, P.y + 0.05 * i, P.z + dz / l * 0.07 * i), few(14), 0.007 - 0.001 * i, 0.55);
  },
  strikesOn(dt, P) {
    const A = this.arms; if (this.part > 2 && !A.holder.visible && !this.strikes.length) return; const off = this.dead || this.changing || this.state === 'meet' || this.state === 'found'; if (off && (this.strikes.length || this.runs.length || this.hots.length || A.all.some((a) => a.on && !a.going))) this.callOff();
    for (const q of this.strikes) { q.was = q.t; q.t += dt; q.hits = false; this.P = q.twin && q.w && within(q.w, q.twin.x, q.twin.z, this.body.radius) ? q.twin : P; this[q.kind](q, dt, this.P); } this.P = P;      // (`twin`: where the other one of you is, farbell-two.js: hit if it is the one that stands in it)
    this.watches(dt, P, off); this.arms.update(dt, juice.calm ? 0.33 : 1);
    // (what is hit: what the arm touches, now that it has moved, inside what was marked)
    for (const q of this.strikes) if (q.hits && within(q.w, P.x, P.z, this.body.radius) && q.arm.touches(P, this.body, _a)) { const go = q.dir || 0; this.lands(q, P.x - (cos(q.at) * go + 0.35 * sin(q.at)) * 0.2, P.z - (-sin(q.at) * go + 0.35 * cos(q.at)) * 0.2); }
    for (let i = this.strikes.length - 1; i >= 0; i--) if (this.strikes[i].over) this.strikes.splice(i, 1);
  },
  // Out of a blister of water, up and back over its shoulder; then down on one side of the wedge, and all the way across it, its end last
  sweep(q, dt, P) {
    const { arm: a, T, S, dir } = q, t = q.t, up = T * 0.34, k = clamp((t - T) / q.swing), first = q.yaw - dir * (q.half + 0.1); const m = q.mate, off = q.off || 0; if (m) q.w = m.w; else q.w ||= this.mark('wedge', q.mx ?? q.x, q.mz ?? q.z, { r: q.reach, half: q.half + abs(off), height: 0.12, yaw: q.yaw - off, wash: S.wash });
    if (t < T * 0.45 && m) q.yaw = m.yaw - m.off + off; else if (t < T * 0.45) { q.yaw += max(-2 * dt, min(2 * dt, turn(atan2(P.x - q.x, P.z - q.z) + off - q.yaw))); q.w.turn(q.yaw - off); } q.w?.set(t / T);
    if (t < up) { a.swell = smooth(0, up, t); a.heat = a.swell; return; } a.heat = t < T ? smooth(up, T, t) : 1 - 0.6 * k; if (this.passes(q, up)) this.through(a);
    if (t < T - 0.11) { a.quick = 24; a.stir = 0.15; a.pose(first - dir * 0.3, UP - 0.42, UP + 0.62, UP - 0.75, -dir * 0.7); return; }
    a.quick = 46; a.stir = 0.02; a.hook = 0.25; a.roll = dir * 0.8; const go = k * k * (3 - 2 * k); q.at = first + dir * (2 * q.half + 0.45) * go; a.pose(q.at, 0.34, -0.1, -0.12); if (t < T) return;
    if (this.passes(q, T)) { this.say('swing', a.at, min(1, q.reach)); this.shake('swing', 0.14); } q.hits = t < T + q.swing + 0.14; q.w?.fade(1 - smooth(0.3, 1, k)); const r = q.reach * 0.85, u = q.at - dir * 0.35; if (k < 1 && Math.random() < dt * 60) { this.coast.ripples?.push(q.x + sin(u) * r, q.z + cos(u) * r, 0.05, 0.9); this.arms.splash(_c.set(q.x + sin(u) * r, this.y0 + 0.02, q.z + cos(u) * r), few(6), 0.005, 0.5); }
    if (!q.hits) { q.w = this.unmark(q.w); a.roll = 0; this.letGo(a); q.over = true; }
  },
  // Straight up, held, trembling; then all of it down along the strip at once
  slap(q) {
    const { arm: a, T, S } = q, t = q.t, up = T * 0.36; if (!q.w && t < T) q.w = this.mark('strip', q.x, q.z, { width: S.width, len: q.reach, height: 0.12, yaw: q.yaw, wash: S.wash }); q.w?.set(t / T);
    if (t < up) { a.swell = a.heat = smooth(0, up, t); return; } a.heat = t < T ? smooth(up, T, t) : max(0, 1 - 3 * (t - T)); if (this.passes(q, up)) this.through(a);
    if (t < T - 0.15) { a.quick = 22; a.stir = 0.12; a.pose(q.yaw, UP - 0.35, UP + 0.6, UP - 0.7, 0.35); return; } a.quick = 44; a.stir = 0.01; a.hook = 0.3; a.pose(q.yaw, 0.32, -0.12, -0.14); if (this.passes(q, T - 0.15)) this.say('fall', a.at, 0.15);
    if (this.passes(q, T)) {
      const dx = sin(q.yaw), dz = cos(q.yaw); q.w = this.unmark(q.w); this.say('slam', { x: q.x + dx * q.reach * 0.6, z: q.z + dz * q.reach * 0.6 }, 1); this.shake('slam', 0.36); for (const k of [0.4, 0.9]) { const x = q.x + dx * q.reach * k, z = q.z + dz * q.reach * k; this.arms.pool(x, z, 0.09, null, 1.1); this.coast.ripples?.push(x, z, 0.09, 1.4); this.arms.splash(_c.set(x, this.y0 + 0.02, z), few(18), 0.006, 0.8); } this.coast.weave?.pulse(q.x + dx * 0.5, q.z + dz * 0.5, 0.8);
      if (laneHits(_a.set(q.x, this.y0, q.z), _b.set(dx, 0, dz), q.reach, S.width, 0.12, this.P, this.body)) { const P = this.P, on = (P.x - q.x) * dz - (P.z - q.z) * dx > 0 ? 1 : -1; this.lands(q, P.x - (dz * on + dx * 0.4) * 0.2, P.z - (-dx * on + dz * 0.4) * 0.2, 0.12); }
    }
    if (t > T + 0.4) { this.letGo(a); q.over = true; }
  },
  // Up through the middle of the circle, spread open; and it shuts. `stays`: it is left standing there so many seconds, and has to be gone round
  grab(q) {
    const { arm: a, T, S } = q, t = q.t, up = T * 0.6; if (!q.w && t < T) { q.w = this.mark('disc', q.x, q.z, { r: S.radius, height: S.radius, wash: S.wash }); this.say('grasp', q, T); } q.w?.set(t / T);
    if (t < up) { a.swell = a.heat = smooth(0, up, t); return; } a.heat = t < T ? 1 : max(0.1, 1 - 2 * (t - T)); if (this.passes(q, up)) { q.lean = Math.random() < 0.5 ? -1 : 1; a.pose(q.yaw + 1.2 * q.lean, UP - 0.55, UP + 0.6, UP - 0.45, -1.3 * q.lean); this.through(a, 0.8); } if (t < T - 0.05) { a.quick = 30; a.stir = 0.2; return; }
    if (t < T + 0.45) { a.quick = 48; a.stir = 0.02; a.pose(q.yaw, UP - 0.25, 0.0, -3.4, 0.8); } if (this.passes(q, T)) { q.w = this.unmark(q.w); this.thud(q.x, q.z, 1.1); this.shake('grasp', 0.22); if (blastHits(_a.set(q.x, this.y0, q.z), S.radius, this.P, this.body)) this.lands(q, q.x, q.z, 0.14); }
    if (t < T + 0.45) return; if (q.stays) { a.solid = q.stays; a.quick = 9; a.stir = 0.4; feels(a, this.P, 0.9); } else this.letGo(a); q.over = true;
  },
  // Five of them round the circle: up, over whoever stands in it, and shut like a hand as it comes down
  hand(q) {
    const { T, S } = q, t = q.t, n = 5; if (!q.arms) { q.arms = []; q.turn = Math.random() * TAU; for (let i = 0; i < n; i++) { const w = q.turn + i / n * TAU, r = S.radius + 0.08; q.arms.push(this.arm(q.x + sin(w) * r, q.z + cos(w) * r, 0.6)); } this.say('grasp', q, T); }
    q.arms.forEach((a, i) => { if (!a) return; const at = T * 0.22 + i * 0.035, yaw = q.turn + i / n * TAU + PI; if (t < at) { a.swell = a.heat = smooth(0, at, t); return; } if (this.passes(q, at)) { a.pose(yaw, UP - 0.25, UP + 0.45, UP - 0.1); this.through(a, 0.55); } a.heat = t < T ? smooth(at, T, t) : max(0, 1 - 2 * (t - T));
      if (t < T - 0.13) { const k = smooth(at, T - 0.13, t); a.quick = 24; a.stir = 0.18; a.pose(yaw, UP + 0.12, UP + 0.1 - 0.3 * k, 0.5 - 0.8 * k); } else if (t < T + 0.18) { a.quick = 44; a.stir = 0.02; a.pose(yaw, UP - 0.35, 0.1, -1.9, 0.5); } else { a.quick = 16; a.pose(yaw, UP, UP + 0.2, UP - 0.3); if (t > T + 0.18 + i * 0.04) { this.letGo(a); q.arms[i] = null; } } });      // (let go once: from then on it may be another blow's)
    q.over = t > T + 0.8;
  },
  // Bent far back, its end alight; and over: a Shot leaves the end of it
  fling(q, dt, P) {
    const { arm: a, T, S } = q, t = q.t, up = T * 0.34; if (t < up) { a.swell = a.heat = smooth(0, up, t); return; } a.heat = t < T ? smooth(up, T, t) : max(0, 1 - 4 * (t - T)); if (this.passes(q, up)) { a.pose(q.yaw, UP - 0.35, UP + 0.6, UP); this.through(a, 0.8); }
    if (t < T) q.yaw = atan2(P.x - q.x, P.z - q.z); if (t < T - 0.07) { a.quick = 24; a.stir = 0.1; a.hook = 1.5; a.pose(q.yaw, UP - 0.25, UP + 0.95, UP + 1.5); } else { a.quick = 42; a.stir = 0.03; a.hook = 0.6; a.pose(q.yaw, UP - 0.15, 0.75, -0.3); }
    if (this.passes(q, T)) { this.say('swing', a.at, 0.7); this.shoot(a.tip(_c).clone(), S, q.what); this.shake('shot', 0.08); } if (t > T + 0.4) { this.letGo(a); q.over = true; }
  },
  // Between strikes: out at the edge, behind it, one or two stand and feel about, close on nothing, tremble; and the one a grasp left standing does. And now and then something under the floor is heard
  watches(dt, P, off) {
    const S = this.skill('arms'), A = this.arms, many = off || this.part > 2 || this.state === 'comes' || this.state === 'drop' || this.state === 'rank' || this.state === 'two' ? 0 : this.state === 'grasp' ? 1 : this.part > 1 ? S.crowd : S.watch; let n = 0;
    for (const a of A.all) {
      if (!a.on || a.going) continue; if (a.solid > 0) { const d = hypot(P.x - a.at.x, P.z - a.at.z) || 1e-3, by = a.r[0] + this.body.radius + 0.01 - d; if (by > 0 && P.y < this.y0 + a.long * 0.6) { P.x += (P.x - a.at.x) / d * by; P.z += (P.z - a.at.z) / d * by; } a.heat = 0.25 + 0.2 * sin(a.t * 1.7); feels(a, P, 0.9); if ((a.solid -= dt) <= 0) this.letGo(a); continue; }
      if (!a.idle) continue; n++; const I = a.idle; I.t += dt; if (n > many || I.t > I.long) { this.letGo(a); continue; } if (I.t < I.up) { a.swell = smooth(0, I.up, I.t); continue; } if (I.t - dt < I.up) { a.breaks(); this.coast.ripples?.push(a.at.x, a.at.z, 0.08, 1); } a.heat = this.strikes.length ? 0.55 : 0.18; feels(a, P, 1);
    }
    if (n < many) for (let i = 0; i < many; i++) if ((this.watchers[i] -= dt) <= 0) { this.watchers[i] = 1.2 + 2.5 * Math.random(); const w = atan2(this.at.x - P.x, this.at.z - P.z) + (n % 2 ? 1 : -1) * (0.3 + 0.55 * Math.random()), r = ARENA + 0.16 + 0.2 * Math.random(), a = A.take(sin(w) * r, cos(w) * r, S.tall * (0.8 + 0.3 * Math.random())); if (a) { a.quick = 7; a.stir = 0.22; a.idle = { t: 0, up: 0.7, long: 5 + 5 * Math.random() }; { const to = atan2(P.x - a.at.x, P.z - a.at.z), on = atan2(this.at.x - P.x, this.at.z - P.z); a.by = abs(sin(to + 1.15 - on)) > abs(sin(to - 1.15 - on)) ? 1 : -1; } feels(a, P, 1); } break; }      // (`by`: to the side it is seen from, so its S shows)
    if (this.state !== 'rest' || this.part > 2 || this.strikes.length) this.growls = max(this.growls, 0.4); else if ((this.growls -= dt) <= 0) { this.growls = S.growl * (1 + 0.7 * Math.random()); this.say('growl', this.at, 0.6 + 0.4 * Math.random()); }
  },
  // In the first part a string of attacks is made up as the first of it is picked, and a breath under the floor says so. (In the second and the third its strings are written: `combos`)
  plan(what) {
    const S = this.skill('pairs'); this.chain = 0; if (FOLLOWS[what]) while (this.chain < 2 && Math.random() < (this.chain ? S.again : S.one)) this.chain++;
    if (this.chain) this.say('rage', this.at, 1);
  },
  follow() { const n = this.chain > 0 && FOLLOWS[this.state]; if (!n) return null; this.chain--; return this.note(n); },
  // how long it stands open after an attack: hardly, while there is more of the string to come
  pause(S) { return S.rest * this.haste() * (this.stringing ? this.skill('pairs').link : 1); },

  // ---------------------------------------------------------------- what is laid over an attack
  // `what` goes on over the attack that has just begun, on beats of its own, till that is over
  lays(what) { if (this.laid?.w) this.unmark(this.laid.w); this.laid = what ? { what, at: null, n: 0 } : null; },
  overlay(P) {
    const L = this.laid; if (!L) return; const S = this.skill('laid'), { Q, first } = onBeat(this.enemies), sees = L.what === 'among' ? this.skill('among').windup : S.shows * Q; if (L.at === null) L.at = this.t + first(sees + Q);
    if (L.what === 'toll') {      // (a ring: seen round the Well before it goes)
      const T = this.skill('toll'); if (this.t < L.at - sees) return; if (!L.w) { L.w = this.mark('ring', 0, 0, { r: T.edge, inner: T.edge * 0.62, height: T.ringHeight }); this.say('toll-up', this.at, sees); } L.w.set(1 - (L.at - this.t) / sees); if (this.t < L.at) return;
      L.w = this.unmark(L.w); this.say('toll', this.at); this.shake('toll', 0.3); this.heave(1.2, -6, -1.4); this.stamp(); this.thud(0, 0, 1.4); this.wave(0, 0, T.edge * 0.6, ARENA + 0.25, T, 'toll'); L.at += S.toll * Q; return;
    }
    if (this.t < L.at - sees) return; const n = L.n++, at = L.at; L.at += S[L.what] * Q;
    if (L.what === 'rush') { this.hurlsAt({ at, sees, from: 0 }, P); this.say('ribs', this.at, sees); } else if (L.what === 'drowned') this.falls(P, n, { ...this.skill('drowned'), windup: at - this.t }, 'drowned', this.spare());
    else { const can = this.ready().filter((s) => hypot(s.at.x - P.x, s.at.z - P.z) > 0.6), s = can[floor(Math.random() * can.length)]; if (s) { s.shoots = 1; this.hots.push({ s, t: 0, once: true }); this.say('ribs', s.at, sees); } }
  },
  // where the jelly will be in `secs` s if it goes on as it does; for every other blow. The rest go for where it is
  ahead(P, n, secs, out = (this.aimed ||= V())) { const k = n % 2 ? secs : 0; out.set(P.x + this.ran.x * k, this.y0, P.z + this.ran.z * k); const l = hypot(out.x, out.z), far = ARENA - 0.06; return l > far ? out.multiplyScalar(far / l).setY(this.y0) : out; },
  // the pale ones that are on their way across the flat, and those about to throw, whatever it does itself meanwhile
  crowdOn(dt, P) { if (this.runs.length) { for (const r of this.runs) this.hurled(r, this.t - r.q.from, dt, P); this.runs = this.runs.filter((r) => !r.over); } if (this.hots.length) this.hots = this.heats(this.hots, dt); },
  // each of `list` lights up rib by rib, and throws as the last one is lit
  heats(list, dt) {
    const S = this.skill('among'); for (const h of list) { h.t += dt; h.s.hot = clamp(h.t / S.windup); if (h.s.out) h.done = true; else if (h.t >= S.windup) { h.done = true; this.shoot(_a.copy(h.s.at).setY(h.s.at.y + 0.15), S, 'among'); if (h.once) h.s.shoots = 0; } } return list.filter((h) => !h.done);
  },
  // they stop, wherever they are
  callBack() { for (const r of this.runs) { this.unmark(r.w); r.s.go = null; r.s.shoots = 0; r.s.at.y = this.y0; } for (const h of this.hots) h.s.shoots = 0; this.runs.length = this.hots.length = 0; },

  // An arm on one side of the jelly throws, an arm on the other (in the second part both again), and then it does itself: a fan of Shots. Each is at where the jelly is as it leaves
  volley(dt, P) {
    const S = this.skill('volley'), A = this.A, M = this.model, two = this.part > 1, arms = two ? S.moreArms : S.arms, fan = two ? S.more : S.fan, fans = two ? S.fans : 1, Q = this.beatLong, T = A.T ??= this.landing(this.wind(S)), gap = two ? S.moreGap * Q : S.gap, own = this.st - T - arms * gap;
    if (this.was === 0) { this.say('ribs', this.at, T); const f = atan2(P.x - this.at.x, P.z - this.at.z), side = Math.random() < 0.5 ? 1 : -1; for (let i = 0; i < arms; i++) { const s = i % 2 ? -side : side, by = i > 1 ? -0.45 : 0.25; let x = P.x + cos(f) * s * S.wide - sin(f) * by, z = P.z - sin(f) * s * S.wide - cos(f) * by; const l = hypot(x, z), far = ARENA + 0.1; if (l > far) { x *= far / l; z *= far / l; } this.strike('fling', x, z, { T: T + i * gap, S, what: 'volley', long: 0.75 }); } A.thrown = 0; }
    this.grounded(dt); this.square(dt, P, 7); const k = clamp(this.st / (T + arms * gap)); if (own < 0) { this.stalk(dt, P); M.ribs = k; M.want.gather = 0.8 * smooth(0.25, 1, k); M.want.lean = -0.35 * smooth(0.3, 0.9, k); return; }
    const on = own - max(0, A.thrown - 1) * Q; M.ribs = clamp(1 - on * 3); if (on < 0.35) M.throwing(clamp(on / 0.35)); M.want.lean = 0.6 * exp(-5 * on);
    if (A.thrown < fans && own >= A.thrown * Q) { const n = fan - A.thrown % 2; A.thrown++; _a.copy(M.points[0].p); _a.x += sin(M.face) * this.r; _a.z += cos(M.face) * this.r; const c = _c.copy(_a).clone(); for (let i = 0; i < n; i++) { const s = this.shoot(c, S, 'volley'), w = (i - (n - 1) / 2) * S.apart, x = s.v.x, z = s.v.z; s.v.x = x * cos(w) + z * sin(w); s.v.z = z * cos(w) - x * sin(w); } this.shake('shot', 0.1); }
    if (A.thrown === fans && on > this.pause(S) && !this.strikes.length) this.next();
  },

  // One skip over the wet sand, right through where the jelly is, and what is under it runs with it like a shark: a wave heaped up before it, two backs breaking the floor beside it. Where it stops an arm comes down. It brakes hard, and turns before it has stopped: the time to hit it. In the second part it goes `more` times (`A.n`: how often it has gone before)
  skip(dt, P) {
    const S = this.skill('skip'), A = this.A, M = this.model, n = A.n ||= 0, last = this.part < 2 || n >= S.more - 1, T = A.T ??= this.landing(n ? S.next : this.wind(S)), lock = this.part > 1 ? S.moreLock : S.lock, t = this.st, W = M.want, rest = last ? this.pause(S) : 0;
    if (this.was === 0) this.say('ribs', this.at, T);
    if (!A.gone) {
      this.grounded(dt); if (t < T - lock || !A.w) this.square(dt, this.ahead(P, n, T - t + hypot(P.x - this.at.x, P.z - this.at.z) / S.speed), A.w ? 9 : 99); A.len = min(S.reach, this.chord(this.at.x, this.at.z, M.face)); A.w ||= this.sign('strip', this.at.x, this.at.z, { width: S.width, height: S.height, wash: S.wash }); this.wakes(A, clamp(t / T) * 0.45);
      A.w.turn(M.face); A.w.move(this.at.x, this.at.z); A.w.size(S.width, A.len); A.w.set(t / T); M.ribs = clamp(t / T); W.lean = -0.9 * smooth(0, 0.75 * T, t); W.low = 0.55 * smooth(0.1 * T, T, t); W.gather = 0.6 * smooth(0.4 * T, T, t); if (t < T) return;
      A.gone = true; A.v = S.speed; A.d = 0; A.yaw = M.face; A.x = this.at.x; A.z = this.at.z; this.say('leap'); this.say('surge', this.at, max(0.4, min(0.8, A.len / S.speed + 0.15))); this.shake('surge', 0.2); this.thud(A.x, A.z, 0.8);
    }
    const slow = A.len - A.d < S.slide || A.v < S.speed; if (slow && !A.skid) { A.skid = true; this.say('skid'); this.shake('skid', 0.12); this.unsign(A.w); if (last) { const B_ = this.skill('slap'), way = atan2(P.x - this.at.x, P.z - this.at.z), x = this.at.x + sin(A.yaw) * 0.2 + cos(way) * 0.14, z = this.at.z + cos(A.yaw) * 0.2 - sin(way) * 0.14; this.strike('slap', x, z, { T: this.wind(B_), S: B_, what: 'skip', reach: B_.reach, long: B_.reach * 1.06, yaw: atan2(P.x - x, P.z - z) }); } }
    if (slow) A.v = max(0, A.v - S.speed * S.speed / (2 * S.slide) * dt); const go = min(A.len - A.d, A.v * dt); _b.set(sin(A.yaw), 0, cos(A.yaw)); _a.set(A.x, this.y0, A.z).addScaledVector(_b, A.d); A.d += go;
    if (A.v > S.speed * 0.35 && laneHits(_a, _b, go + 0.04, S.width, S.height, P, this.body)) this.struck(S.dmg, _a, S.knock, 'skip', 0.08);
    this.at.x = A.x + _b.x * A.d; this.at.z = A.z + _b.z * A.d; this.at.y = this.y0 + (slow ? 0 : 0.022 * abs(sin(A.d * 9))); M.air = !slow; M.ribs = slow ? 0 : 0.6;
    if ((A.puff = (A.puff ?? 0) - go) <= 0) { A.puff = 0.11; this.coast.ripples?.push(this.at.x, this.at.z, 0.05, 0.9); this.arms.splash(_c.copy(this.at).setY(this.y0 + 0.01), few(slow ? 12 : 7), 0.0045, slow ? 0.6 : 0.4); }
    if (!slow) { W.lean = 1; W.spread = 0.3; this.wakes(A, 1); return; } this.wakes(A, clamp(A.v / S.speed)); A.on = (A.on || 0) + dt; this.brakes = true; W.lean = -0.8 * smooth(rest + 0.3, 0, A.on); W.low = 0.7 * smooth(rest + 0.3, 0.1, A.on); W.spread = 0.8 * smooth(rest + 0.05, 0, A.on); this.square(dt, P, 8);
    if (A.v <= 0 && A.on > rest && !this.busy()) { if (!last) { this.go('skip'); this.A.n = n + 1; } else this.next(); }
  },

  // what runs along under it: the wave it heaps up (0..1), and its backs
  wakes(A, k) {
    const M = this.model, x = this.at.x, z = this.at.z, dx = sin(M.face), dz = cos(M.face), by = this.skill('skip').width / 2; if (!A.bow) { A.bow = this.arms.pool(x, z, this.skill('skip').width * 0.55); A.backs = [-1, 1].map((s) => { const a = this.arm(x, z, 1.05); a.side_ = s; return a; }); }
    const yaw = A.gone ? A.yaw : M.face; Object.assign(A.bow, { x: x + dx * 0.05, z: z + dz * 0.05, dx, dz, bow: A.v === 0 ? 0 : max(1e-3, k), on: A.v !== 0 }); for (const a of A.backs) { if (!a.on) continue; a.heat = 0.6 * k; if (k > 0.02) a.swims(x + dx * (0.02 - 0.05 * a.side_) + dz * a.side_ * by, z + dz * (0.02 - 0.05 * a.side_) - dx * a.side_ * by, yaw, k); else if (a.back) a.sink(); }
  },

  // Straight up out of sight, and down where the jelly stands: what is under its feet in the wet sand is it, coming. Then a ring runs out; in the second part over the whole flat, and it goes up again at once
  drop(dt, P) {
    const S = this.skill('drop'), A = this.A, M = this.model, t = this.st, W = M.want, again = this.part === 2 && !A.again, rest = again ? S.between : this.pause(S), up = S.crouch, falls = up + S.rises + S.hunts, hit = A.hit ??= this.landing(falls + (this.part > 1 ? S.moreWindup : S.windup));
    if (this.was === 0) { this.say('ribs', this.at, up); A.x = this.at.x; A.z = this.at.z; }
    if (t < up) { this.grounded(dt); this.square(dt, P, 6); M.ribs = t / up; W.low = smooth(0, up * 0.8, t); W.gather = 0.7 * W.low; W.look = null; return; }
    if (this.now(up)) { this.say('drop', this.at, 0); this.thud(this.at.x, this.at.z, 0.9); }
    if (t < falls) {
      const k = (t - up) / S.rises; M.air = true; M.ribs = 1; W.spread = 0; W.lean = 0; this.at.y = this.y0 + S.high * (1 - (1 - clamp(k)) ** 2); if (k < 0.9) return;
      const e = 1 - exp(-14 * dt); A.x += (P.x - A.x) * e; A.z += (P.z - A.z) * e; const l = hypot(A.x, A.z), R = ARENA - 0.1; if (l > R) { A.x *= R / l; A.z *= R / l; } this.at.x = A.x; this.at.z = A.z; return;
    }
    if (t < hit) {
      if (!A.w) { A.w = this.sign('disc', A.x, A.z, { r: S.radius, height: S.radius, wash: S.wash }); this.strike('hand', A.x, A.z, { T: hit - t, S, what: 'drop' }); } const k = (t - falls) / (hit - falls); A.w.set(k); M.air = true; M.ribs = 1; W.low = 0.4; W.look = _c.set(A.x, this.y0, A.z);
      this.at.set(A.x, this.y0 + S.high * (1 - k ** 3), A.z); M.likeness.size = 2 + (max(this.def.skills.look.from, this.under) - 2) * k * k; return;
    }
    if (this.now(hit)) {
      this.unsign(A.w); this.at.y = this.y0; this.thud(A.x, A.z, 1.6); this.say('drop', this.at, 1); this.shake('drop', 0.4); juice.feel('impact-big'); if (blastHits(_a.set(A.x, this.y0, A.z), S.radius, P, this.body)) this.lands({ S, what: 'drop' }, A.x, A.z, 0.12); else this.wave(A.x, A.z, S.radius * 0.6, this.part === 2 ? S.wide : S.ring, S, 'drop');
    }
    M.air = false; const on = t - hit; this.brakes = on < rest; W.low = smooth(rest, 0.05, on); W.spread = 0.7 * W.low; if (on > rest * 0.4) this.square(dt, P, 5); if (on > rest && again) { this.go('drop'); this.A.again = true; } else if (on > rest) this.next();
  },

  // It strokes, and what is under it does the same: a great arm comes out of the floor at its side and goes over the ground in front of it. From the left, from the right, in the second part from the left again, and then one from each side at once. Out, or over the top
  lash(dt, P) {
    const S = this.skill('lash'), A = this.A, M = this.model, W = M.want, d = hypot(P.x - this.at.x, P.z - this.at.z); if (this.was === 0) { this.say('ribs', this.at, this.wind(S)); A.n = 0; A.next = 0; } this.grounded(dt); const all = this.part > 1 ? S.more : S.count;
    if (A.n < all && this.st >= A.next) {
      const both = A.n === all - 1, f = atan2(P.x - this.at.x, P.z - this.at.z); A.beat = both ? 2 : A.n % 2; A.from = this.st; A.wind = this.landing(!A.n ? this.wind(S) : this.part > 1 ? S.moreNext : S.next); let mate = null;      // (two at once share one wedge, from the middle: two that cross are hard to read)
      for (const dir of both ? [1, -1] : [A.beat ? -1 : 1]) mate = this.strike('sweep', this.at.x - dir * cos(f) * 0.16, this.at.z + dir * sin(f) * 0.16, { T: A.wind, S, what: 'lash', dmg: both ? S.lastDmg : S.dmg, dir, yaw: f - (both ? dir * 0.5 : 0), off: both ? -dir * 0.5 : 0, mate, mx: both ? this.at.x : undefined, mz: both ? this.at.z : undefined, half: both ? S.half * 0.6 : S.half, reach: S.reach, swing: S.swings, long: S.reach * 1.1 }); A.n++; A.next = this.st + A.wind + S.swings;
    }
    const on = this.st - A.from - A.wind, k = clamp(on / S.swings), w = clamp((this.st - A.from) / A.wind); M.lash(A.beat, k);
    if (on < 0) { if (w < 0.6) { this.square(dt, P, 6); if (d > S.reach * 0.6) this.reach(dt, P.x, P.z, S.steps); } M.ribs = w; W.spread = smooth(0, 0.7, w); W.low = 0.5 * w; W.lean = -0.5 * w; return; }
    if (!A.said || A.said < A.n) { A.said = A.n; this.say('lash', this.at, A.beat / 2); } M.ribs = 1 - k; W.lean = 0.7 * (1 - k); W.low = 0.5; this.brakes = A.n >= all && k >= 1; if (this.brakes && on > S.swings + this.pause(S) && !this.busy()) this.next();
  },

  // It drives its arms into the floor, and they come up where the jelly is going: one after another, each in a circle of its own, and shut. The last one stays
  grasp(dt, P) {
    const S = this.skill('grasp'), A = this.A, M = this.model, W = M.want, two = this.part > 1, n = two ? S.more : S.count, t = this.st, T = A.T ??= this.landing(this.wind(S)), apart = two ? S.moreApart * this.beatLong : S.apart, rest = this.pause(S); if (this.was === 0) { A.n = 0; this.say('ribs', this.at, T); } this.grounded(dt); this.square(dt, P, 6);
    if (A.n < n && t >= A.n * apart) { const v = this.player.velocity, on = two && this.ahead(P, A.n, T); let x = two ? on.x : P.x + (v?.x || 0) * S.lead, z = two ? on.z : P.z + (v?.z || 0) * S.lead; const l = hypot(x, z), far = ARENA - 0.06; if (l > far) { x *= far / l; z *= far / l; } A.n++; this.strike('grab', x, z, { T, S, what: 'grasp', yaw: atan2(this.at.x - x, this.at.z - z), long: S.long, stays: A.n === n ? S.stays : 0 }); }
    const last = (n - 1) * apart + T, on = t - last; if (on < 0) this.stalk(dt, P); M.ribs = on < 0 ? 0.6 + 0.4 * sin(t / apart * TAU) : 0; W.low = on < 0 ? 0.8 * smooth(0, 0.25, t) : 0.8 * smooth(rest, 0, on); W.lean = 0.5 * W.low; W.spread = 0.6 * W.low; this.brakes = on > 0; if (on > rest && !this.busy()) this.next();
  },

  // ---------------------------------------------------------------- the others choose
  // The pale ones on the sea floor stand up, one after another all the way round. Those it used up or broke before stand with it, those the jelly left whole with the jelly; without any record none has chosen yet
  call(dt, P) {
    const S = this.skill('call'), M = this.model, t = this.st, W = M.want; if (this.was === 0) { this.begins(1); this.say('change'); this.shots.forEach((s) => this.fx.free(s.m)); this.shots.length = 0; } this.grounded(dt); this.reach(dt, -P.x * 0.6, -P.z * 0.6, 0.5); this.square(dt, P, 4);
    W.low = smooth(0, 0.3, t) * smooth(S.time * 0.55, S.time * 0.4, t); W.stun = 0.4 * W.low; W.lids = 1 - 0.8 * W.low; W.look = t < S.time * 0.45 ? null : P; M.ribs = 0.35 * smooth(S.time * 0.5, S.time, t); if (this.now(0.5)) this.say('selves');
    this.selves.list.forEach((s, i) => { const at = 0.5 + 0.09 * i; if (t < at || s.out) return; s.show = clamp((t - at) * 3); s.down = smooth(at + 0.1, at + 1.0, t); if (this.now(at)) this.coast.ripples?.push(s.at.x, s.at.z, 0.05, 0.7); if (this.now(S.time * 0.7 + 0.05 * i) && s.was) this.sideWith(s, s.was === 'whole' ? 1 : -1); });
    if (this.now(S.time * 0.45)) { this.shake('call', 0.3); this.say('stands'); } if (t > S.time) { this.part = 2; this.say('roar', this.at, 1); this.next(); }
  },

  // Its side walks across the flat shoulder to shoulder, and it with them; one place is empty. At the far edge they turn round and come back, and it is another place that is empty then, two or three along (`A.back`: they are walking back; `A.pass`: how often they have come across before). One of the jelly's own holds another open. They go off the ground when the jelly does, so there is no way over
  rank(dt, P) {
    const S = this.skill('rank'), A = this.A, M = this.model, W = M.want, wide = 2 * (ARENA + 0.12), gap = wide / PLACES;
    if (this.was === 0) {
      const l = hypot(this.at.x, this.at.z); A.yaw = l > 0.2 ? atan2(-this.at.x, -this.at.z) : atan2(P.x, P.z); if (hypot(P.x, P.z) > 0.3 && P.x * sin(A.yaw) + P.z * cos(A.yaw) < -0.2) A.yaw += PI; const s = { x: cos(A.yaw), z: -sin(A.yaw) }, side = (q) => q.x * s.x + q.z * s.z, slot = (x) => max(0, min(PLACES - 1, Math.round(x / gap + (PLACES - 1) / 2)));
      A.side = s; const mine = side(P), way = Math.random() < 0.5 ? -1 : 1, off = 0.3 + 0.4 * Math.random(); let g = slot(mine + way * off); if (g < 1 || g > PLACES - 2 || abs((g - (PLACES - 1) / 2) * gap - mine) < 0.2) g = slot(mine - way * off); A.gap = max(1, min(PLACES - 2, g)); A.pass = 0; A.last = S.passes + (this.bar < S.late); A.from = 0; A.places = new Array(PLACES).fill(null);
      const free = () => A.places.map((q, i) => (q || i === A.gap ? -1 : i)).filter((i) => i >= 0), near = (x, from = free()) => from.reduce((b, i) => (abs(i - x) < abs(b - x) ? i : b), 99);
      const own = this.mine[0]; if (own) { const i = near(slot(mine - way * off)); A.places[i] = { s: own, holds: true }; } A.places[near((PLACES - 1) / 2 + side(this.at) / gap, free().filter((i) => abs(i - A.gap) > 1 && !A.places[i - 1] && !A.places[i + 1]))] = { boss: true };      // (`holds`: it stands in the line and does nothing. The Farbell is wider than a place, so never next to one that is safe)
      const line = this.up.filter((q) => (q.to || 0) <= 0).sort((a, b) => side(a.at) - side(b.at)); for (const q of line) { const i = near(slot(side(q.at))); if (i === 99) break; A.places[i] = { s: q }; }
      A.u = -(ARENA + 0.2); A.far = ARENA + 0.12; this.say('stands'); A.pulls = []; this.lanes(A);
    }
    const yaw = A.yaw + (A.back ? PI : 0), f = { x: sin(yaw), z: cos(yaw) }, forms = A.pass ? S.turns : S.forms, T = forms + (A.pass ? S.again : this.wind(S)), t = this.st - A.from, k = clamp((t - forms) / (T - forms)), x = (i) => (i - (PLACES - 1) / 2) * gap; if (this.now(A.from + forms)) this.say('ribs', this.at, T - forms); const speed = S.speed * (A.pass ? S.faster : 1);
    if (t > T) { if (this.now(A.from + T)) this.say('march', this.at, (A.far - A.u) / speed); A.u += speed * dt; } const swell = t > T ? 0 : -0.05 * smooth(0.6, 1, k), off = A.u - P.x * f.x - P.z * f.z, look = off > 0 ? max(0.5, off) : min(-0.5, off); (A.eye ||= V()).set(P.x + f.x * look, this.y0, P.z + f.z * look);      // (the eye keeps to the line, and comes round after it once it has gone by)
    // what drags them on: an arm behind every second one of them, bent over their heads
    if (this.now(A.from + forms * 0.8)) { const all = A.places.map((q, i) => (q && !q.holds ? i : -1)).filter((i) => i >= 0); for (let i = 0; i < 6; i++) { const at = all[Math.round(i / 5 * (all.length - 1))]; if (!A.pulls.some((p) => p.i === at)) A.pulls.push({ i: at, a: this.arm(f.x * (A.u - S.behind) + A.side.x * x(at), f.z * (A.u - S.behind) + A.side.z * x(at), 0.85) }); } }
    for (const p of A.pulls) { const a = p.a, u = A.u + swell - S.behind; if (!a.on) continue; a.at.x = f.x * u + A.side.x * x(p.i); a.at.z = f.z * u + A.side.z * x(p.i); const at = 0.12 + 0.04 * p.i; if (t < T - 0.6 + at) { a.swell = smooth(0, at + 0.2, t - T + 0.8); a.quick = 26; a.stir = 0.2; a.pose(yaw, UP - 0.35, UP + 0.45, 0.4); } else if (!a.up && !a.going) this.through(a, 0.6); a.heat = k; if (t > T) { a.quick = 20; a.pose(yaw, 1.0 + 0.1 * sin(t * 6 + p.i), 1.5 + 0.15 * sin(t * 5 + p.i * 2), -0.5); if (Math.random() < dt * 9) { this.coast.ripples?.push(a.at.x, a.at.z, 0.06, 0.9); this.arms.splash(_c.copy(a.at).setY(this.y0 + 0.02), few(4), 0.005, 0.4); } } }
    A.places.forEach((q, i) => {
      if (!q) return; const X = f.x * (A.u + swell) + A.side.x * x(i), Z = f.z * (A.u + swell) + A.side.z * x(i);
      if (q.boss) { this.reach(dt, X, Z, t > T ? speed * 1.4 : 1.6); if (t > T) W.lean = 0.25; M.face += turn(yaw - M.face) * (1 - exp(-8 * dt)); M.ribs = k; this.leaps(this.at, P, dt); M.air = this.at.y > this.y0 + 0.01; }
      else { q.s.go = { x: X, z: Z, v: t > T ? speed * 1.4 : 1.7, face: yaw }; q.s.shoots = q.holds ? 0 : 1; q.s.hot = q.holds ? 0 : 0.85 * k; this.leaps(q.s.at, P, dt); }
      const at = q.boss ? this.at : q.s.at, dx = P.x - at.x, dz = P.z - at.z, along = dx * f.x + dz * f.z, over = dx * A.side.x + dz * A.side.z; if (t > T && !q.holds && abs(over) < gap / 2 + this.body.radius * 0.5 && along < S.deep + this.body.radius && along > -S.behind - 0.05 - this.body.radius && P.y - at.y < S.height) { this.lands({ S, what: 'rank' }, P.x - f.x * 0.2, P.z - f.z * 0.2); A.hit = true; }
    });
    for (const w of A.w) { w.w ||= t > forms * (A.pass ? 0 : 0.8) ? this.sign('strip', 0, 0, { height: S.height, wash: S.wash }) : null; if (w.w) w.w.floor.material.uniforms.uLanes.value = w.n; if (!w.w) continue; const mid = x(w.from + (w.n - 1) / 2), u = min(A.far - 0.02, max(A.u, -ARENA)); w.w.move(f.x * u + A.side.x * mid, f.z * u + A.side.z * mid); w.w.turn(yaw); w.w.size(w.n * gap, max(0.02, A.far - u)); w.w.set(k); }
    if (A.u < A.far) return; for (const p of A.pulls) this.letGo(p.a); for (const w of A.w) w.w = this.unsign(w.w);
    if (++A.pass < A.last) { A.back = !A.back; A.from = this.st; A.u = -(ARENA + 0.2); A.pulls = []; this.movesGap(A); this.lanes(A); this.say('stands'); return; }
    // who saw the jelly come through goes over to it; if it did not, one more goes over to the other
    const sides = [A.gap - 1, A.gap + 1].map((i) => A.places[i]).filter((q) => q?.s && !q.s.to).map((q) => q.s); if (A.hit) this.sideWith(sides[0], -1); else for (const s of sides) this.sideWith(s, 1); this.scatter(); this.next();
  },
  // the stretches of the line with nobody missing: a Warning each
  lanes(A) { A.w = []; let run = null; A.places.forEach((q) => { if (q && !q.holds) { if (!run) A.w.push(run = { from: A.places.indexOf(q), n: 0 }); run.n++; } else run = null; }); },
  // the empty place is filled, by the one that stood where it is now. Never next to the Farbell: where there is no such place, it changes places itself first
  movesGap(A) {
    const p = A.places, swap = (i, j) => { [p[i], p[j]] = [p[j], p[i]]; }, fits = () => [-3, -2, 2, 3].map((d) => A.gap + d).filter((i) => i > 0 && i < PLACES - 1 && p[i]?.s && !p[i].holds && !p[i - 1]?.boss && !p[i + 1]?.boss); let can = fits();
    if (!can.length) { const own = p.findIndex((q) => q?.boss), to = p.map((q, i) => i).filter((i) => p[i]?.s && !p[i].holds && !p[i - 1]?.holds && !p[i + 1]?.holds).sort((a, b) => abs(b - A.gap) - abs(a - A.gap))[0]; if (to >= 0) { swap(own, to); can = fits(); } }
    if (can.length) { const to = can[floor(Math.random() * can.length)]; swap(A.gap, to); A.gap = to; }
  },
  // the ones near the jelly go off the ground as it does
  leaps(at, P, dt) { const near = hypot(P.x - at.x, P.z - at.z) < 0.55 ? max(0, this.floats) : 0; at.y += (this.y0 + (near > 0.012 ? near : 0) - at.y) * (1 - exp(-20 * dt)); },

  // It steps back among them, and they do the fighting. They are all one size and all look at the jelly; only what the wet sand holds of one of them does not fit. They throw on the song's beat, a few one right after the other
  among(dt, P) {
    const S = this.skill('among'), A = this.A, M = this.model, W = M.want, t = this.st; if (this.was === 0) { const some = this.up.filter((s) => (s.to || 0) <= 0); A.all = some.slice(0, S.most); A.at = floor(Math.random() * (A.all.length + 1)); A.turn = Math.random() * 6.3; const { Q, first } = this.onBeat(); A.Q = Q; A.next = first(S.first + S.windup) - S.windup; A.hot = []; this.say('selves'); A.all.forEach((s) => { s.hp = this.maxHp * S.hp; s.shoots = 1; });      // (all in its color, as it is: only its reflection tells)
    }
    this.grounded(dt); const n = A.all.length + 1; A.turn += S.round * dt; const place = (i) => { const a = A.turn + i / n * PI * 2 + 0.12 * sin(i * 5.1); return { x: sin(a) * S.ring * (1 + 0.1 * sin(i * 3.7)), z: cos(a) * S.ring * (1 + 0.1 * sin(i * 3.7)) }; };
    let i = 0; A.all.forEach((s) => { if (i === A.at) i++; if (!s.out) s.go = { ...place(i), v: 1.3 }; i++; }); const own = place(A.at); this.reach(dt, own.x, own.z, 1.3); M.face += turn(atan2(P.x - this.at.x, P.z - this.at.z) - M.face) * (1 - exp(-6 * dt)); W.pale = smooth(0.1, 0.9, t); W.big = 1; W.lean = 0;
    A.mixed = t > S.first * 0.75; if (A.mixed && !this.marks?.length) { this.sheds(); this.offer(A.all); }
    if (t >= A.next) { A.next += S.every * A.Q; const can = A.all.filter((s) => !s.out && !A.hot.some((h) => h.s === s) && hypot(s.at.x - P.x, s.at.z - P.z) < S.reach).sort(() => Math.random() - 0.5).slice(0, S.count + (this.its.length > 3 ? 1 : 0)); can.forEach((s, i) => A.hot.push({ s, t: -i * S.apart * A.Q })); if (can.length) this.say('ribs', can[0].at, S.windup); }
    A.hot = this.heats(A.hot, dt);
    if (t > S.time && !this.busy()) { this.scatter(); this.next(); }
  },

  // They stop waiting. One of them hurls itself across the flat at the jelly, down a lane that shows first; then one more with every beat of the song, and two at a time for the last of them. A breath; and then a whole star of them at once, all through the middle. Then the same star turned half a step, and back
  rush(dt, P) {
    const S = this.skill('rush'), A = this.A, M = this.model, W = M.want, t = this.st;
    if (this.was === 0) {
      const { Q, first } = this.onBeat(), one = first(S.first * Q); A.Q = Q; A.from = this.t - t; A.yaw = Math.random() * TAU; A.due = [{ at: one, sees: S.first * Q }]; for (let i = 0; i < S.count; i++) for (let j = i < S.count - S.pairs ? 1 : 2; j > 0; j--) A.due.push({ at: one + (S.alone + i) * Q, sees: S.sees * Q });
      A.star = A.due.at(-1).at + (S.breath + S.shows) * Q; for (let i = 0; i < S.stars; i++) A.due.push({ at: A.star + i * S.turns * Q, sees: (i ? S.turns : S.shows) * Q, star: i }); A.end = A.due.at(-1).at + 2 * ARENA / S.speed; this.say('selves');
    }
    for (const q of A.due) {
      if (q.shown || t < q.at - q.sees) continue; q.shown = true; q.from = A.from; this.say('ribs', this.at, q.at - t); if (q.star === undefined) this.hurlsAt(q, P); else for (let i = 0; i < S.lanes; i++) { const a = A.yaw + (i + (q.star % 2) / 2) * PI / S.lanes + ((i + q.star) % 2 ? PI : 0); this.hurls(q, sin(a) * ARENA, cos(a) * ARENA, a + PI); }
    }
    // (it stays out of the way of it, and every beat goes through its ribs)
    const beat = clamp(1 - (((A.star - t) / A.Q % 1 + 1) % 1)), on = t - A.end; this.grounded(dt); this.square(dt, P, 6); if (on < 0) this.stalk(dt, P); M.ribs = on < 0 ? 0.3 + 0.7 * beat : 0; W.spread = on < 0 ? 0.6 * beat : 0.4; W.low = on < 0 ? 0.3 : 0.7 * smooth(this.pause(S), 0, on); this.brakes = on > 0;
    if (on > this.pause(S) && !this.busy()) { this.scatter(); this.settle(); this.next(); }
  },
  // which of them can: whoever is up, not the jelly's own, and not on its way already
  ready() { return this.up.filter((s) => s.to <= 0 && !this.runs.some((r) => r.s === s) && !this.hots.some((h) => h.s === s)); },
  // one of them, from where it stands, through where the jelly is going: not from right beside it, and not along the lane before this one
  hurlsAt(q, P) {
    const S = this.skill('rush'), v = this.player.velocity, x = P.x + (v?.x || 0) * S.lead, z = P.z + (v?.z || 0) * S.lead, from = this.ready().map((s) => { const l = ARENA / max(ARENA, hypot(s.at.x, s.at.z)), X = s.at.x * l, Z = s.at.z * l; return { s, X, Z, d: hypot(X - x, Z - z), yaw: atan2(x - X, z - Z) }; });
    const good = from.filter((f) => f.d > 1 && abs(sin(f.yaw - (this.way ?? f.yaw + 1))) > 0.6), f = good[floor(Math.random() * good.length)] || from.sort((a, b) => b.d - a.d)[0]; if (f) { this.way = f.yaw; this.hurls(q, f.X, f.Z, f.yaw, f.s); }
  },
  // `s` (or whoever stands nearest) goes to (x, z) at the edge, and at `q.at` (s of the fight since `q.from`) across the flat along `yaw`
  hurls(q, x, z, yaw, s) {
    const S = this.skill('rush'), off = (o) => hypot(o.at.x - x, o.at.z - z); s ||= this.ready().sort((a, b) => off(a) - off(b))[0]; if (!s) return; const dx = sin(yaw), dz = cos(yaw), len = this.chord(x, z, yaw) + 0.08;
    s.shoots = 1; s.go = { x: x - dx * 0.1, z: z - dz * 0.1, v: max(1.3, off(s) / (0.6 * q.sees)), face: yaw }; this.runs.push({ q, s, x, z, dx, dz, yaw, len, d: -0.1, w: this.mark('strip', x, z, { width: S.width, len, height: S.height, yaw, wash: S.wash }) });
  },
  hurled(r, t, dt, P) {
    const S = this.skill('rush'), s = r.s, k = 1 - (r.q.at - t) / r.q.sees; if (t < r.q.at) { r.w.set(k); s.hot = 0.9 * clamp(k); s.low = 0.7 * smooth(0.3, 1, k); return; }
    if (!r.gone) { r.gone = true; r.w.set(1); s.low = 0; s.hot = 1; if (!r.q.said) { r.q.said = true; this.say('leap', s.at); this.say('surge', s.at, r.len / S.speed); this.shake(r.q.star === undefined ? 'surge' : 'break', r.q.star === undefined ? 0.1 : 0.25); } }
    const was = r.d, go = min(r.len, was + S.speed * dt) - was; if (laneHits(_a.set(r.x + r.dx * was, this.y0, r.z + r.dz * was), _b.set(r.dx, 0, r.dz), go + 0.05, S.width, S.height, P, this.body)) this.struck(S.dmg, _a, S.knock, 'rush', 0.08); r.d += go;
    s.at.set(r.x + r.dx * r.d, this.y0 + 0.03 * sin(PI * clamp(r.d / r.len)), r.z + r.dz * r.d); s.go = { x: s.at.x + r.dx, z: s.at.z + r.dz, v: 1e-4, face: r.yaw }; r.w.move(s.at.x, s.at.z); r.w.size(S.width, max(0.02, r.len - r.d));
    if ((r.puff = (r.puff ?? 0) - go) <= 0) { r.puff = 0.3; this.coast.ripples?.push(s.at.x, s.at.z, 0.05, 0.9); this.arms.splash(_c.copy(s.at).setY(this.y0 + 0.01), few(5), 0.0045, 0.45); }
    if (r.d >= r.len) { r.over = true; this.unmark(r.w); s.at.y = this.y0; s.go = null; s.shoots = 0; s.home = atan2(s.at.x, s.at.z); }
  },
  // all of them round the flat again, as far apart as they can be
  settle() { const all = this.up.filter((s) => s.to <= 0).sort((a, b) => turn(a.home) - turn(b.home)), from = all[0]?.home; all.forEach((s, i) => { s.home = from + i / all.length * TAU; }); },
  // the wrong one was struck: an arm comes up beside it and takes a swipe at the jelly
  angers(s) { const S = this.skill('swipe'), P = this.P; if (this.state !== 'among' || this.t - this.angered < S.again) return; this.angered = this.t; const yaw = atan2(P.x - s.at.x, P.z - s.at.z), d = hypot(P.x - s.at.x, P.z - s.at.z), from = max(0, d - S.reach * 0.6), dir = Math.random() < 0.5 ? 1 : -1; this.strike('sweep', s.at.x + sin(yaw) * from, s.at.z + cos(yaw) * from, { T: this.wind(S), S, what: 'among', dir, yaw, half: S.half, reach: S.reach, swing: S.swings, long: S.reach * 1.1 }); },
  // the right one: the crowd steps back, and it stands alone
  found(dt) { const S = this.skill('among'); if (this.was === 0) { this.scatter(); this.say('found'); this.say('stun'); this.fx.impact(_a.copy(this.at).setY(this.at.y + 0.06), LOOK.color('farbell-ivory', '#fff1d6'), 0.09, 26); juice.feel('impact-big'); this.shake('meet', 0.3); } this.lie(dt, this.st, S.stun); },
  // what the jelly's attacks can find in the crowd besides the right one
  // it goes in among them as something new to aim at: what burned on it goes out, and nothing on its way there still knows it
  sheds() { const was = this.entry; was.dead = true; this.enemies.byId.delete(was.id); this.enemies.addProxy(this).boss = was.boss; },
  offer(all) { this.marks = all.map((s) => { const m = new Mark(this, s); this.enemies.addProxy(m); return m; }); },
  withdraw() { for (const m of this.marks || []) { m.entry.dead = true; this.enemies.byId.delete(m.entry.id); } this.marks = null; },
};

// is (x, z) inside Warning `w`, or `by` m from it?
function within(w, x, z, by) {
  if (!w) return false; const dx = x - w.x, dz = z - w.z, c = cos(w.yaw), s = sin(w.yaw); if (w.shape === 'strip') { const u = dx * s + dz * c; return u > -by && u < w.len + by && abs(dx * c - dz * s) < w.width / 2 + by; }
  const r = hypot(dx, dz); return r < w.r + by && (w.shape !== 'wedge' || max(0, abs(turn(atan2(dx, dz) - w.yaw)) - w.half) * r < by);
}
// an arm with nothing to do. It stands in an S, its root leaning to the jelly, its hook over it and pointing there; sways, each in its own time; and now and then it bends down for a closer look
function feels(a, P, k) {
  const T = a.t, o = a.own * 20, by = a.by || (a.own < 0.5 ? -1 : 1), sway = sin(T * 0.62 + o), slow = sin(T * 0.41 + o * 1.7), down = smooth(0.62, 0.97, sin(T * 0.47 + o * 2.3)); a.hook = 1.8 - 0.8 * down + 0.25 * sin(T * 1.1 + o);
  a.pose(atan2(P.x - a.at.x, P.z - a.at.z) + by * 1.15 * (1 - 0.45 * down) + 0.28 * sway * (1 - 0.7 * down), UP - 0.72 + 0.10 * slow - 0.1 * down, UP + 0.80 * k + 0.18 * sway - 1.75 * down, 0.65 + 0.25 * slow - 1.5 * down, (-by * 1.15 + 0.4 * sin(T * 0.53 + o * 1.3)) * (1 - 0.45 * down));
}

// one of the crowd, as the jelly's attacks know it (enemies.js addProxy). It has little to lose, and once it is broken it is gone, and one more has seen who did it
class Mark {
  constructor(fight, s) { this.fight = fight; this.s = s; this.r = 0.05; this.position = V(); }
  center(out = V()) { return out.copy(this.position.copy(this.s.at).setY(this.s.at.y + 0.06)); }
  get immune() { return this.s.out || this.s.to > 0; }
  damage(amount, color = '#fff', feedback = {}) {
    const s = this.s, F = this.fight; if (this.immune) return; s.hp -= amount; s.low = 0.5; F.angers(s); F.fx.number(_c.copy(s.at).setY(s.at.y + 0.13), amount, color, 14, feedback); if (s.hp > 0) return;
    s.out = true; s.guard = 0.6; F.say('hurt', s.at, 0.5); F.fx.burst(_c.copy(s.at).setY(s.at.y + 0.05), ['#cfd6e4', '#8f9ab0'], 10, 0.005, 0.4, F.y0); F.sideWith(F.up.find((q) => !q.to), -1);
  }
}
