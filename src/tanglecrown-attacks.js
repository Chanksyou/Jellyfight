// The Tanglecrown's attacks (src/tanglecrown.js: its body, its fight, and how it picks among these). Mixed into its class.
//
// Two rules hold for all of them (story tanglecrown/hits-where-it-marks):
//   What is marked is where it goes: each Warning is worked out from the pose or the path its body is about to take.
//   It hits as it gets there: down a lane, no further than its snout has come; in a sweep, only what its tail passes through.
//
// It fights in combos (`combos` in content/bosses.kdl): an attack that isn't the last of one runs straight on into the next (`flow`), without the opening it would leave.
// Each blow in a row lands on a beat or half beat of the fight's song, and goes by turns for where the jelly is and for where it is going (`ahead`).
//
//   strike   rears into an S and shoots down a lane, `times` in a row, aiming anew each time; the last one's fangs stick: the opening.
//   coil     races round the jelly and squeezes the ring shut, `times`, tighter with every breath: out over its body while it breathes in.
//   noose    circles the jelly, body for a wall, and bites in across the ring from a new side every time, to a rhythm.
//   fell     1.3 m of tail stands up like a tree, rattling, and comes down along a lane, `times` in a row, after the jelly; pods burst from it.
//   sweep    the tail, low, right across the half circle behind it: jump it. Raw, it comes back.
//   charge   jaws open, the whole length of it down a lane across the Hollow into the wall, `times` in a row.
//   slam     towers up and falls full length along a lane; the shock rolls out as a low ring: jump it. Raw, two rings.
//   spit     rears high and spits fans of burning sap (Shots).
//   burrow   raw only: dives into the soil; a circle follows the jelly and it bursts up through it, over in a hoop, and down again.
import * as THREE from 'three';
import { NB, SEG, LONG, HEAD, girth, smooth } from './tanglecrown-model.js';
import { RAD } from './jungle-hollow.js';
import { LOOK } from './look.js';
import { laneHits, floorShapeHits, blastHits, ringHits, shotTarget } from './vfx.js';
import { halfBeat } from './on-beat.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';

const TAU = Math.PI * 2, { sin, cos, atan2, hypot, max, min, abs, exp, PI, sqrt, floor } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const turn = (a) => atan2(sin(a), cos(a));                 // an angle brought to -PI..PI
export const NECK = 1.15;                                  // m of it that stands up to rear and strike, at the most
export const TAIL = 0.8, TREE = 1.3, REAP = 1.1;           // m of tail that thrashes; that it fells; and that it sweeps with
export const WRAP = 0.29;                                  // coiled round the taproot: m from its middle its front goes round it
export const TAP = 0.16;                                   // m, the taproot's radius
const FOLD = 2.2;                                          // how far round (rad) its raised neck may bend from the rest of it
const STUCK_PITCH = -0.62;                                 // how steeply its face is down when its fangs are in the soil
const LINK = 1.6;                                          // s at the most it looks for a way into the next of its combo
const DEEP = 0.5, STEEP = 1.36;                            // m under the floor it tunnels, and how steeply (rad) it comes up and goes down
const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _d = V(), _e = V(), _s = V(), _l = V();
const BITS = ['#4a3826', '#2a1e14', '#ff3a12'], PODS = ['#a48c66', '#6b5a44'];

export const ATTACKS = {
  // ---------------------------------------------------------------- shared
  times(S) { return (this.angry ? S.rawTimes : S.times) + (this.fury && S.fury ? 1 : 0); },
  // how long blow `nth` is wound up for: as long as its numbers say, and on until it lands (`after` s from there) on a beat or half beat of the fight's song
  windup(S, after = 0.13) {
    const key = this.state + this.nth; if (this.sub || this.woundFor === key) return this.wind_; this.woundFor = key; this.gate = this.gated = null;
    return this.wind_ = halfBeat(this.enemies, (this.nth ? S.next * (this.angry ? 0.85 : 1) : this.angry ? S.rawWindup ?? S.windup : S.windup) + after - 0.04).at - after;
  },
  // it has had to wait for its aim: it goes on following the jelly till what is left of it is on the beat again
  onTheBeat(dt, wind, lock, after) {
    if (this.st < wind - lock || this.gated) return;
    if (this.gate == null) { this.gate = halfBeat(this.enemies, wind - this.st + after - 0.04).at - (wind - this.st) - after; if (this.gate < 0) this.st -= this.gate; }   // (a hair late: it hurries)
    if (this.gate > dt / 2) { this.gate -= dt; this.st -= dt; } else this.gated = true;
  },
  // where blow `nth` of a row aims, `left` s before it lands: at the jelly, or (every other one) where it will be by then
  ahead(P, left) { const v = this.ran, s = this.nth % 2 && v ? max(0, left) : 0; return _l.set(P.x + (s && v.x * s), P.y, P.z + (s && v.z * s)); },
  // done: straight on into the next of its combo, or back to watching
  flow() { this.go('stalk'); if (this.combo.length) this.linking = LINK; },
  // a Warning that goes when the attack does
  sign(...a) { const w = this.mark(...a); this.signs.push(w); return w; },
  unsign(w) { this.unmark(w); const i = this.signs.indexOf(w); if (i >= 0) this.signs.splice(i, 1); },
  // a lane from (x, z) along `a`, laid or moved there
  lay(x, z, a, width, len, height) {
    const L = this.lane ||= this.sign('strip', _s.set(x, 0, z), V().set(width, 1, len), a, 'lane', V().set(width, height, len));
    L.floor.position.set(x, this.floor + 0.003, z); L.vol.position.set(x, this.floor, z); L.floor.rotation.y = L.vol.rotation.y = a; L.floor.scale.z = L.vol.scale.z = len;
    L.from ||= V(); L.dir ||= V(); L.from.set(x, this.floor, z); L.dir.set(sin(a), 0, cos(a)); L.len = len; L.width = width; L.height = height; L.a = a; return L;
  },
  // how far down lane L its snout has come
  snoutAlong(L) { this.model.snout(_s); return clamp((_s.x - L.from.x) * L.dir.x + (_s.z - L.from.z) * L.dir.z, 0, L.len); },
  // down lane L it hits what its snout has passed, once (no further than `back` m behind it: its body pushes aside whoever stands there, and that isn't its jaws)
  bite(L, front, S, what, P, back = 9) { const from = max(0, front - back); if (!this.hitDone && laneHits(_l.copy(L.from).addScaledVector(L.dir, from), L.dir, front - from, L.width, L.height, P, this.body)) { this.hitDone = true; this.struck(S.dmg, _e.copy(L.from).addScaledVector(L.dir, max(0, front - 0.2)), S.knock, what, { position: P }); } },
  // whether its body from point `a` to `b` goes through the jelly: where it is, and all it has passed since the frame before
  touches(P, a, b) {
    const p = this.model.points, o = this.before, B = this.body, lo = P.y + B.radius, hi = P.y + B.height - B.radius;
    for (let i = a; i < b; i++) {
      const k = i * 3, ax = o[k], az = o[k + 2], bx = p[k] - ax, bz = p[k + 2] - az, u = clamp(((P.x - ax) * bx + (P.z - az) * bz) / (bx * bx + bz * bz + 1e-9)), y = o[k + 1] + (p[k + 1] - o[k + 1]) * u, dy = y - clamp(y, lo, hi);
      if ((P.x - ax - bx * u) ** 2 + (P.z - az - bz * u) ** 2 + dy * dy < (this.r_[i] + B.radius) ** 2) return true;
    }
    return false;
  },
  bits(at, n, size, speed) { this.fx.burst(at, LOOK.list('tanglecrown-bits', BITS), n, size, speed, this.floor); },
  // fangs in the soil at `h1`, heaving to get them out, its tail thrashing: an opening, `long` s of it. True while it lasts.
  stuckIn(dt, long, a) {
    const H = this.hd, T = this.tail, tug = max(0, sin(this.st * 8.5)) ** 3;
    this.pitch = STUCK_PITCH + 0.05 * tug; this.look = a + 0.10 * sin(this.st * 13) * tug; this.jaw = mix(0.52 + 0.2 * tug, 1, exp(-this.st * 9)); this.flare = 0.25 * tug;
    H.copy(this.h1); H.y += 0.022 * tug; H.x -= sin(a) * 0.03 * tug; H.z -= cos(a) * 0.03 * tug;
    this.ease('neck', 0.8, 3, dt);                         // (its body slides up behind it, bunching to pull)
    this.advance(dt, this.st < long * 0.7 ? dt * 0.10 : 0, 0.05, 0.6);
    if (this.whole()) { T.k = this.wound ? 0 : min(1, T.k + dt * 4); T.dir = T.dir0 ??= this.tailWay(); T.up = 0.45 + 0.2 * sin(this.t * 7); T.sweep = 0.9 * sin(this.t * 9); T.lag = 1.4 * cos(this.t * 9); T.shake = 0.7; }
    this.cool(dt, 1.5, 0.25); this.look_(dt, 0.92, 0, 0.1);
    if (tug > 0.9 && !this.tugged) { this.tugged = true; this.model.snout(_a); this.hollow.dust(_a.setY(this.floor + 0.01), 0.08, 3, 0.3); } else if (tug < 0.1) this.tugged = false;
    if (this.st < long) return true;
    this.st = 0; sfx.tangleStuck(); this.model.snout(_a); this.slam(_a, 0.7); return false;
  },
  // wrenched free: thrown up and back in a shower of soil, and shaken; then back to watching
  wrench(dt) {
    const T = this.tail;
    this.ease('jaw', this.st < 0.25 ? 0.8 : 0.05, 8, dt); this.ease('pitch', this.st < 0.25 ? 0.35 : -0.2, 10, dt); this.ease('neck', 0.95, 4, dt); this.ease('flare', this.st < 0.3 ? 0.7 : 0.1, 10, dt);
    this.poise(dt, 0.40 - 0.12 * smooth(0.2, 0.6, this.st), 0.74, 9); this.look += 0.05 * sin(this.st * 34) * exp(-this.st * 5);
    T.shake = 0; T.k = max(0, T.k - dt * 2.5); this.cool(dt, 2);
    if (this.st > 0.45) this.go('stalk');
  },
  cool(dt, rate, least = 0) { const h = this.model.uniforms.uHeat; h.value = max(least, h.value - dt * rate); },
  heat(k) { const h = this.model.uniforms.uHeat; h.value = max(h.value, k); },
  // its aim brought round to the jelly, from the way it already goes (its neck and the path under it come round with it, so it is never wrenched about as it lets go)
  // `h`: what will go down the lane, from where it is now. It draws back along its own path from a jelly nearer to that than `room` m (or past it), and only
  // then turns to it; what it winds up waits meanwhile at the point where it stops following (`lockAt`)
  aimAt(P, dt, rate, lockAt, h = this.hd, room = 0.4) {
    this.aim ??= this.yaw; const x = P.x - h.x, z = P.z - h.z, by = turn(atan2(x, z) - this.aim), near = x * sin(this.aim) + z * cos(this.aim), close = near < room && abs(x * cos(this.aim) - z * sin(this.aim)) < room * 1.2 && near > -1 && this.drawnBack < 1.25 && !this.wound;
    if (close) { const go = 2.6 * dt; this.drawnBack += go; this.along(go, this.G); this.trail.cut(go); this.lead.copy(this.G); this.trail.lay(this.lead); }
    if (close || abs(by) > 0.2) this.wait(dt, lockAt);
    if (!close || abs(by) < 1.2) this.aim += clamp(by * 0.6, -rate * dt, rate * dt);
    if (h === this.hd) { const base = this.neckYaw(), off = turn(this.aim - base); if (abs(off) > FOLD) this.aim = base + clamp(off, -FOLD, FOLD); }   // (never so far round that its neck folds onto itself)
    this.settled = abs(by) < 0.8;                         // (its lane isn't shown while it is still turning right round)
  },
  // lane L shows once it has turned that far, or at the latest where it stops following; and never for less than 0.42 s (and as it strikes)
  reveal(L, wind, lock) { if (!L.seen && (this.settled || this.st >= wind - lock)) { L.seen = true; this.st = min(this.st, wind - 0.42); this.gate = this.gated = null; } L.floor.visible = L.vol.visible = !!L.seen; },
  wait(dt, lockAt) { if (this.st > lockAt - 2 * dt && (this.held += dt) < 0.6) this.st -= dt; },
  // m back from its lead along the way it will go: a point on that line
  behindLead(m) { return _d.set(this.lead.x - sin(this.way) * m, 0, this.lead.z - cos(this.way) * m); },
  // the way it will go brought round to `to`; till it is, what it winds up waits at the point where it stops following (`lock` s before it goes)
  veer(to, dt, lockAt) { const by = turn(to - this.way); this.way += clamp(by, -10 * dt, 10 * dt); if (abs(by) > 0.2) this.wait(dt, lockAt); },

  // ---------------------------------------------------------------- Strike
  strike(dt, P) {
    const S = this.skill('strike'), wind = this.windup(S), H = this.hd, lunge = 0.13, still = 0.2;
    if (this.sub === 0) {                                   // back into an S with its crown wide, the lane from its snout filling; then dead still but for a shiver
      const k = this.st / wind;
      if (this.st < dt * 1.5) { sfx.tangleHiss(this.nth ? 0.6 : 0.8); this.aim = null; this.drawnBack = this.held = 0; this.hitDone = false; }
      this.look_(dt, 1, -0.04, 0.1); this.heat(k);
      this.ease('neck', NECK, 7, dt); this.ease('pitch', -0.30, 6, dt); this.ease('jaw', 0.25 + 0.65 * smooth(0.45, 0.8, k), 9, dt); this.flare = max(this.flare * (1 - 6 * dt), smooth(0.18, 0.42, k));
      const follows = this.st < wind - S.lock || !this.lane; const to = this.ahead(P, wind + 0.1 - this.st); if (follows) this.aimAt(to, dt, this.nth ? 13 : 9, wind - S.lock);
      this.aimPath(this.aim); this.look += clamp(turn(this.aim - this.look), -14 * dt, 14 * dt);
      const r = smooth(0, 0.7, k), shiver = this.st > wind - still ? 0.004 * sin(this.t * 90) : 0;
      this.poise(dt, 0.27 + 0.21 * r + 2 * shiver, 0.8 - 0.16 * r, this.nth ? 10 : 7, 0, 3 * shiver);
      const a = this.aim; if (follows) { const x = H.x + sin(a) * 0.18, z = H.z + cos(a) * 0.18; this.lay(x, z, a, S.width, this.laneLen(_e.set(x, 0, z), clamp((to.x - x) * sin(a) + (to.z - z) * cos(a) + 0.35, 0.5, S.reach)), S.height); }   // (to a little past the jelly, so that it can draw back for the next)
      const L = this.lane; L.set(k); this.reveal(L, wind, S.lock); this.onTheBeat(dt, wind, S.lock, lunge); if (this.st < wind) return;
      this.sub = 1; this.st -= wind; this.lunged = 0; this.poised = null; sfx.tangleStrike(lunge);
      // from here to there: the snout ends in the soil at the lane's end; the body is thrown forward by what the neck can't reach
      const back = L.len - HEAD * cos(STUCK_PITCH) * 0.93; this.h0.copy(H); this.h1.set(L.from.x + sin(a) * back, this.floor - sin(STUCK_PITCH) * HEAD * 0.93 + 0.01, L.from.z + cos(a) * back);
      let go = 0; while (go < this.neck - 0.1 && this.along(this.neck - go, _e).setY(this.floor + 0.07).distanceTo(this.h1) > this.neck * 0.9) go += 0.03; this.shove = go;
      return;
    }
    const L = this.lane, a = this.aim;
    if (this.sub === 1) {                                   // the S goes straight: down to the ground at once, and along the lane
      const u = min(1, this.st / lunge), k = u * u * (1.6 - 0.6 * u);
      this.flare = max(0, 1 - u * 2.5); this.jaw = 1; this.pitch = mix(-0.30, STUCK_PITCH, smooth(0.3, 0.9, u)); this.look = a;
      H.lerpVectors(this.h0, this.h1, k); H.y = mix(this.h0.y, this.h1.y, 1 - (1 - k) ** 4);
      const go = this.shove * (k - this.lunged); this.lunged = k;
      this.G.x += sin(a) * go; this.G.z += cos(a) * go; this.yaw += turn(a - this.yaw) * 0.4; this.advance(dt, go, 0, 0.9);
      if ((this.streak = !this.streak)) this.hollow.dust(_a.copy(H).setY(this.floor + 0.02), 0.09, 1, 0.15);   // (dust dragged up along the lane)
      this.bite(L, u >= 1 ? L.len : this.snoutAlong(L), S, 'strike', P);
      if (u < 1) return;
      H.copy(this.h1); this.unsign(L); this.lane = null;
      this.pose(0); this.model.snout(_a); this.slam(_a, 1.2); sfx.tangleStuck(); juice.shake(LOOK.num('tanglecrown-strike-shake', 0.18));
      this.nth++; this.st = 0; this.sub = this.nth < this.times(S) || this.combo.length ? 4 : 2;
      return;
    }
    if (this.sub === 4) { if (this.st > 0.12) { this.slam(_a.copy(this.h1), 0.5); if (this.nth >= this.times(S)) return this.flow(); this.sub = 0; this.st = 0; } return; }   // (barely in the soil: straight up and at it again)
    if (this.sub === 2) { if (!this.stuckIn(dt, this.angry ? S.angryStuck : S.stuck, a)) this.sub = 3; return; }
    this.wrench(dt);
  },
  // how far a strike from `start` reaches: cut short by its husk, the taproot or the wall
  laneLen(start, reach) {
    let len = reach; const a = this.aim ?? this.look, dx = sin(a), dz = cos(a);
    if (this.husk) for (let i = 0; i < this.husk.length; i += 4) {
      const x = this.husk[i] - start.x, z = this.husk[i + 2] - start.z, along = x * dx + z * dz, across = abs(x * dz - z * dx);
      if (along > 0.08 && along < len && across < this.husk[i + 3] + 0.02) len = along - this.husk[i + 3];
    }
    const x = this.C.x - start.x, z = this.C.z - start.z, along = x * dx + z * dz; if (along > 0 && abs(x * dz - z * dx) < TAP + 0.08) len = min(len, along - TAP - 0.08);
    return max(0.3, min(len, this.toWall(start, a) - 0.08));
  },
  // m from p along `a` to the wall
  toWall(p, a) { const x = p.x - this.C.x, z = p.z - this.C.z, b = x * sin(a) + z * cos(a); return sqrt(max(0, b * b - x * x - z * z + this.hollow.edge ** 2)) - b; },
  // the way nearest to `a` in which nothing stands for `far` m from p: neither the taproot nor a wall
  openWay(p, a, far) {
    const x = this.C.x - p.x, z = this.C.z - p.z;
    for (let k = 0; k < 60; k++) {
      const w = a + (k & 1 ? -0.1 : 0.1) * ((k + 1) >> 1), dx = sin(w), dz = cos(w), along = x * dx + z * dz, ex = dx * far - x, ez = dz * far - z;
      if ((along < 0 || along > far + 0.3 || abs(x * dz - z * dx) > 0.30) && hypot(ex, ez) < RAD - 0.1) return w;
    }
    return a;
  },

  // which way its path runs where the raised neck begins
  neckYaw() { this.along(this.neck + 0.05, _s); this.along(this.neck - 0.02, _a); return atan2(_a.x - _s.x, _a.z - _s.z); },
  // whether it can strike, charge or slam at the jelly from here: it is ahead of it and there is floor enough that way (else it would go off another way)
  roomFor(name, P) {
    const slam = name === 'slam'; if (abs(turn(atan2(P.x - this.lead.x, P.z - this.lead.z) - this.yaw)) > 1.1) return false; if (name === 'strike' && abs(turn(atan2(P.x - this.lead.x, P.z - this.lead.z) - this.neckYaw())) > FOLD) return false; this.along(slam ? NECK : 0, _e); const d = hypot(P.x - _e.x, P.z - _e.z), to = atan2(P.x - _e.x, P.z - _e.z);
    if (name === 'charge' && this.toWall(_e, to) < 0.9) return false;   // (too short a run)
    return abs(turn(this.openWay(_e, to, slam ? NECK + 0.1 : clamp(d + 0.1, 0.45, 1.1)) - to)) < 0.25;
  },

  // ---------------------------------------------------------------- Coil
  coil(dt, P) {
    const S = this.skill('coil'), R = S.radius, lap = TAU * R * 0.97, wind = this.wind_;
    if (this.sub === 0) {                                   // onto the ring, in one curve
      if (this.st < dt * 1.5) { const c = this.ringAt = _a.set(P.x, this.floor, P.z).clone(); this.inside(c, ...this.coilIn()); this.side = this.sideOf(c); sfx.tangleSlither(wind + 0.6); sfx.tangleHiss(0.6); }
      const c = this.ringAt, off = this.orbit(dt, c, R + 0.04, this.side, S.speed, 0.03);
      this.face(dt, P.x, P.z, 5); this.ease('neck', 0.5, 5, dt); this.poise(dt, 0.17, 0.85, 8, 0); this.ease('flare', 0.5, 5, dt); this.ease('pitch', -0.2, 5, dt);
      if (abs(off) < 0.05 || this.st > 1.4) { this.woundFor = null; this.sub = 0; this.windup(S, 0.2); this.sub = 1; this.st = 0; this.from = this.trail.gone; this.ring = this.sign('circle', c, _b.set(R, R, R), 0, 'disc', _d.set(R, S.height, R)); }
      return;
    }
    const c = this.ringAt;
    this.look_(dt, 1.12, 0.24, -0.25);                      // (seen from higher, so the gap shows)
    if (this.sub === 1) {                                   // round it, the ring closing, and what is marked with it: always what its body has round it
      const k = this.st / wind, r = R + 0.04 - 0.15 * smooth(0.35, 1, k);
      this.orbit(dt, c, r, this.side, lap / wind);
      this.look += clamp(turn(this.bearingTo(P) - this.look), -5 * dt, 5 * dt);   // (its head on the jelly all the way round)
      this.ease('neck', 0.5, 5, dt); this.poise(dt, 0.22 + 0.10 * smooth(0.6, 1, k), 0.85, 9, 0);   // (up over the ring as it closes, so its jaw and crown clear it)
      this.ease('jaw', 0.45, 5, dt); this.ease('flare', 0.85, 5, dt); this.ease('pitch', -0.32, 5, dt);
      if ((this.puffT = (this.puffT || 0) - dt) <= 0) { this.puffT = 0.06; this.hollow.dust(_a.copy(this.lead).setY(this.floor + 0.015), 0.10, 1, 0.12); }
      this.widen(this.ring, r, S.height); this.ring.set(k);
      if (this.st >= wind) { this.sub = 2; this.st = 0; this.drawn = 1; this.from = this.trail.gone - this.from; this.wide = r; sfx.tangleSqueeze(); }
      return;
    }
    if (this.sub === 2) {                                   // squeeze: tighter with every breath
      const k = smooth(0, 1, this.st / 0.2), loose = this.nth ? 0.95 : 1;
      this.squeeze(c, mix(loose, S.shut - 0.05 * this.nth, k), k); this.poise(dt, 0.40, 0.8, 9, 0); this.look += clamp(turn(this.bearingTo(c) - this.look), -8 * dt, 8 * dt); this.ease('jaw', 1, 12, dt); this.flare = 1;
      if (!this.hitDone && k >= 1) {
        this.hitDone = true; this.unsign(this.ring); this.ring = null; this.nth++;
        if (floorShapeHits('circle', c, this.wide, S.height, P, this.body)) this.struck(S.dmg, c, S.knock, 'coil', { position: P });
        juice.shake(LOOK.num('tanglecrown-coil-shake', 0.12) * (1 + 0.4 * this.nth));
        for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; this.hollow.dust(_a.set(c.x + sin(a) * R * 0.75, this.floor + 0.015, c.z + cos(a) * R * 0.75), 0.12, 1, 0.3); if (i % 2) this.bits(_a, 3, 0.006, 0.5); }
        juice.feel('impact-big');
      }
      if (this.st > S.squeeze) { this.st = 0; this.sub = 0; this.windup(S, 0.2); this.sub = this.nth < this.times(S) ? 3 : 4; }
      return;
    }
    if (this.sub === 3) {                                   // it breathes in: the ring slackens (over it now, or be in it for the next)
      const next = this.wind_, k = smooth(0, 0.6, this.st / next), r = this.wide; if (!this.ring) { this.ring = this.sign('circle', c, _b.setScalar(r), 0, 'disc', _d.set(r, S.height, r)); sfx.tangleHiss(0.8); }
      this.squeeze(c, mix(S.shut - 0.05 * (this.nth - 1), 0.95, k), 1 - k); this.ring.set(this.st / next); this.heat(this.st / next);
      this.poise(dt, 0.36, 0.8, 7, 0); this.look += clamp(turn(this.bearingTo(c) - this.look), -8 * dt, 8 * dt); this.ease('jaw', 0.5, 8, dt); this.ease('flare', 0.6, 6, dt);
      if (this.st >= next) { this.sub = 2; this.st = 0; this.hitDone = false; sfx.tangleSqueeze(); }
      return;
    }
    // let go: its muscles slacken, the ring goes slack (left as tight as that it would fold up as it straightens) and it slithers off out of it
    { const k = smooth(0, 1, this.st / 0.5); if (this.drawn < 0.95) this.squeeze(c, mix(S.shut - 0.05 * (this.nth - 1), 0.95, k), 1 - k); else this.bunch(1 - k); }
    this.cool(dt, 2);
    this.slither(dt, this.G.x + sin(this.yaw), this.G.z + cos(this.yaw), 0.55, 0.045, 0.9, 1.5); this.poise(dt, 0.26, 0.8, 5); this.ease('jaw', 0.05, 6, dt); this.ease('pitch', -0.2, 6, dt); this.ease('flare', 0.15, 6, dt); this.ease('neck', 0.8, 3, dt);
    if (this.st > (this.combo.length ? 0.3 : 0.5)) this.flow();
  },
  widen(w, r, height) { w.floor.scale.setScalar(r); w.vol.scale.set(r, height, r); },
  // (x, z) of p brought between `low` m and `r` m from the middle of the Hollow
  inside(p, r, low = TAP + 0.1) { const dx = p.x - this.C.x, dz = p.z - this.C.z, d = hypot(dx, dz) || 1e-4, k = d > r ? r / d : d < low ? low / d : 1; p.x = this.C.x + dx * k; p.z = this.C.z + dz * k; },
  // the ring it has just laid drawn to `f` of its width; the rest of it is pulled along after. `k`: how hard its muscles stand out
  squeeze(c, f, k) {
    const by = f / this.drawn, G = this.G; this.drawn = f; this.bunch(k);
    if (by !== 1) { this.trail.tighten(c, by, this.from); G.x = c.x + (G.x - c.x) * by; G.z = c.z + (G.z - c.z) * by; this.advance(1 / 60, 0, 0, 0.8); }
  },
  // its muscles standing out
  bunch(k) { const W = this.swell ||= this.bulge ||= new Float32Array(NB); for (let i = 0; i < NB; i++) W[i] = 1 + 0.16 * k * (1 + 0.5 * sin(i * 0.55 + this.t * 14)); },

  // ---------------------------------------------------------------- Noose
  // how far from the taproot the middle of its rings may lie (at the most, at the least), and how far from the jelly at that
  coilIn() { const R = this.skill('coil').radius; return [RAD - R - 0.14, 0.2 + R + 0.14, R * 0.7]; },
  nooseIn() { const R = this.skill('noose').radius; return [RAD - R - 0.17, 0.27 + R + 0.12, R * 0.6]; },
  ringsRound(P, most, least, off) { this.inside(_s.copy(P), most, least); return hypot(_s.x - P.x, _s.z - P.z) < off; },
  noose(dt, P) {
    const S = this.skill('noose'), R = S.radius, H = this.hd, lunge = 0.13; let c = this.ringAt;
    if (this.sub === 0) {                                   // onto a ring round the jelly
      if (this.st < dt * 1.5) { c = this.ringAt = V().set(P.x, this.floor, P.z); this.inside(c, ...this.nooseIn()); this.side = this.sideOf(c); sfx.tangleSlither(1.4); sfx.tangleHiss(0.8); }
      const off = this.orbit(dt, c, R, this.side, S.speed, 0.02); this.look_(dt, 1.15, 0.2, -0.2);
      this.face(dt, P.x, P.z, 6); this.ease('neck', 0.9, 5, dt); this.poise(dt, 0.24, 0.84, 7, 0.1); this.ease('flare', 0.5, 5, dt); this.ease('pitch', -0.2, 5, dt); this.ease('jaw', 0.2, 6, dt);
      if (abs(off) > 0.06 && this.st < 1.3) return;
      this.sub = 1; this.st = 0; const { Q, at } = halfBeat(this.enemies, this.angry ? S.rawWindup : S.windup); let t = at; this.bites = [at, ...(this.angry ? S.rawGaps : S.gaps).map((g) => t += g * Q)];
    }
    c = this.ringAt; const hit = this.bites[this.nth], left = hit - this.st, since = this.nth ? this.st - this.bites[this.nth - 1] : 9; this.look_(dt, 1.15, 0.2, -0.2);
    // it never stops going round (on in a rush, slower as it takes aim), and the ring comes after the jelly
    { const x = P.x - c.x, z = P.z - c.z, d = hypot(x, z); if (d > 0.12) { const k = min(1, 0.22 * dt / d); c.x += x * k; c.z += z * k; this.inside(c, ...this.nooseIn()); } }
    this.orbit(dt, c, R, this.side, mix(S.slow, S.speed, hit === undefined ? 1 : smooth(S.lock + lunge, S.lock + lunge + 0.14, left) * smooth(0.02, 0.12, since)), 0.02); if (this.st % 0.12 < dt) this.hollow.dust(_a.copy(this.lead).setY(this.floor + 0.015), 0.10, 1, 0.15);
    if (hit === undefined) { this.face(dt, P.x, P.z, 6); this.poise(dt, 0.3, 0.78, 8, 0.1); this.ease('jaw', 0.05, 6, dt); this.cool(dt, 2); if (since > 0.3) this.flow(); return; }
    if (left > lunge) {                                     // drawn back over the ring, its jaws on where the jelly is, or will be
      const to = this.ahead(P, left), k = clamp(1 - (left - lunge) / (this.nth ? this.bites[this.nth] - this.bites[this.nth - 1] - lunge : hit - lunge)), base = this.neckYaw(), follows = left > lunge + S.lock || !this.lane;
      this.ease('neck', NECK, 9, dt); this.ease('jaw', 0.25 + 0.7 * smooth(0.4, 0.9, k), 10, dt); this.ease('pitch', -0.3, 9, dt); this.flare = max(this.flare * (1 - 5 * dt), smooth(0.15, 0.5, k)); this.heat(k); this.bunch(0.7 * k);
      // (held over the ring, a turn on from where its neck rises, and there it stays while the lane does)
      this.along(this.neck, _e); const on = atan2(_e.x - c.x, _e.z - c.z) + this.side * 0.95, e = 1 - exp(-(this.nth ? 15 : 8) * dt); this.poised = null; _d.set(c.x + sin(on) * R * 0.98, this.floor + 0.26 + 0.14 * smooth(0, 0.6, k) + 0.012 * sin(this.t * 5), c.z + cos(on) * R * 0.98); if (follows) H.lerp(_d, e);
      if (follows && since > 0.03) { this.aim = base + clamp(turn(atan2(to.x - H.x, to.z - H.z) - base), -2.7, 2.7); const x = H.x + sin(this.aim) * 0.16, z = H.z + cos(this.aim) * 0.16; this.along(this.neck, _e); let len = clamp(hypot(to.x - x, to.z - z) + 0.28, 0.4, S.reach); while (len > 0.4 && hypot(x + sin(this.aim) * (len - 0.12) - _e.x, z + cos(this.aim) * (len - 0.12) - _e.z) > this.neck * 0.9) len -= 0.03; this.lay(x, z, this.aim, S.width, min(len, this.laneLen(_e.set(x, 0, z), len)), S.height); this.hitDone = false; }
      this.look += clamp(turn((this.lane ? this.aim : atan2(P.x - H.x, P.z - H.z)) - this.look), -13 * dt, 13 * dt); this.lane?.set(k); this.lunged = 0; return;
    }
    const L = this.lane, a = this.aim; if (!L) { this.nth++; return; }
    if (!this.lunged) { this.lunged = 1; this.poised = null; sfx.tangleStrike(lunge); const back = L.len - HEAD * cos(STUCK_PITCH) * 0.93; this.h0.copy(H); this.h1.set(L.from.x + sin(a) * back, this.floor - sin(STUCK_PITCH) * HEAD * 0.93 + 0.01, L.from.z + cos(a) * back); }
    const u = clamp(1 - left / lunge), k = u * u * (1.6 - 0.6 * u); this.flare = max(0, 1 - u * 2.5); this.jaw = 1; this.pitch = mix(-0.30, STUCK_PITCH, smooth(0.3, 0.9, u)); this.look = a; H.lerpVectors(this.h0, this.h1, k); H.y = mix(this.h0.y, this.h1.y, 1 - (1 - k) ** 4);
    if (u < 1) return; this.bite(L, L.len, S, 'noose', P);   // (all at once, on the beat: its snout starts out over the ring already)
    this.unsign(L); this.lane = null; this.nth++; this.pose(0); this.model.snout(_a); this.slam(_a, 0.8); sfx.tangleStuck(); juice.shake(LOOK.num('tanglecrown-strike-shake', 0.18) * 0.7);
  },

  // ---------------------------------------------------------------- the tail
  // whether all of it is up on the floor (not still coming out of its hole)
  whole() { return this.along(LONG, _s).y > this.floor - 0.03 && !this.deep; },
  // whether it has a tail free to raise (nothing of it lies on it) with the jelly in reach of it and nothing in its way: to fell on it, or (`across`) to sweep at it
  tailFree(P, across) {
    const T = this.tail, was = [T.k, T.foot, T.long], tall = across ? REAP : TREE; if (this.wound) return false;
    T.k = 1; T.foot = 0; T.long = tall; const foot = this.tailFoot(LONG - tall); [T.k, T.foot, T.long] = was;
    const p = this.model.points, long = (NB - foot) * SEG; if (long < tall * 0.8) return false;
    const x = P.x - p[foot * 3], z = P.z - p[foot * 3 + 2], d = hypot(x, z), to = atan2(x, z), off = abs(turn(to - this.tailWay(foot))); if (d < (across ? 0.3 : 0.55) || d > long * 0.95 || off > (across ? 1.9 : 1.7)) return false;
    // nothing of the rest of it where the tail will go
    for (let i = 4; i < foot - 14; i += 3) { const u = p[i * 3] - p[foot * 3], v = p[i * 3 + 2] - p[foot * 3 + 2], e = hypot(u, v); if (e < long && p[i * 3 + 1] < this.floor + 0.35 && abs(turn(atan2(u, v) - to)) < (across ? this.skill('sweep').half : 0) + Math.asin(min(1, 0.13 / max(e, 0.13)))) return false; }
    _s.set(p[foot * 3], 0, p[foot * 3 + 2]); if (!across) return this.fallWay(_s, to, long) === to;
    const cx = this.C.x - _s.x, cz = this.C.z - _s.z, c = hypot(cx, cz); return c > long + TAP || abs(turn(atan2(cx, cz) - to)) > this.skill('sweep').half + Math.asin(min(1, 0.3 / c));
  },
  // the way nearest to `a` a tail `long` m of it can fall from p, all of it clear of the taproot (what met it would fold up there)
  fallWay(p, a, long) { return this.openWay(p, a, long); },
  // the way nearest to `a` its tail can come down, of those it can turn to from where it lies: clear of the taproot and the walls and, if it can be, of its own raised neck
  treeWay(a) {
    const T = this.tail; let best = null;
    for (let k = 0; k < 62; k++) { const w = a + (k & 1 ? -0.1 : 0.1) * ((k + 1) >> 1); if (abs(turn(w - T.own)) > 2.4 || this.fallWay(T.at, w, T.long) !== w) continue; if (this.neckClear(w)) return w; best ??= w; }
    return best ?? T.own;
  },
  neckClear(a) {
    const p = this.model.points, T = this.tail, sx = sin(a), sz = cos(a);
    for (let i = 0; i < this.stood; i += 2) { const x = p[i * 3] - T.at.x, z = p[i * 3 + 2] - T.at.z, on = x * sx + z * sz; if (on > -0.1 && on < T.long && abs(x * sz - z * sx) < 0.17) return false; }
    return true;
  },
  // which way its tail lies, from where it is raised
  tailWay(a = Math.floor((LONG - this.tail.long) / SEG)) { const p = this.model.points, b = a - 3; return atan2(p[a * 3] - p[b * 3], p[a * 3 + 2] - p[b * 3 + 2]); },
  // where its raised tail will lie once it is down, swung `sweep` round from `T.dir`: its place `j` of the way to its tip
  tailLies(j, sweep, out) {
    const T = this.tail, n = NB - T.foot, whole = min(1, n * SEG / T.long), most = 2.6 * whole, end = round(j * n); out.copy(T.at);
    for (let i = 1; i <= end; i++) { const w = T.own + clamp(turn(T.dir - T.own) + sweep, -most, most) * smooth(0, T.bends, i / n); out.x += sin(w) * SEG; out.z += cos(w) * SEG; }
    return out;
  },
  tailUp(dt, dir) { const T = this.tail; if (!this.sub && this.st < dt * 1.5 && !this.nth) { T.long = this.state === 'sweep' ? REAP : TREE; T.bends = 0.28; T.sweep = T.lag = T.up = 0; T.dir = dir; T.foot = 0; } },
  // from its foot to the jelly
  tailTo(P, from = this.tail.at) { return atan2(P.x - from.x, P.z - from.z); },
  // its path under its raised tail is laid where that comes down: it settles there, and never swings back through what stands between
  layTail() {
    const T = this.tail, n = NB - T.foot, q = []; if (T.k < 1 || T.long <= TAIL || !T.foot || n < 2) return;
    for (let i = 1; i <= n; i++) { this.tailLies(i / n, T.sweep, _a); const x = _a.x - this.C.x, z = _a.z - this.C.z, f = min(1, (RAD - 0.08) / hypot(x, z)); q.push(this.C.x + x * f, this.floor, this.C.z + z * f); }
    // and on behind its tip, round the Hollow: easing uses that up
    const k = q.length, x = q[k - 3] - this.C.x, z = q[k - 1] - this.C.z, o = max(0.5, hypot(x, z)), way = (q[k - 3] - q[k - 6]) * z - (q[k - 1] - q[k - 4]) * x < 0 ? -1 : 1; let a = atan2(x, z);
    for (let g = 0; g < 1.6; g += 0.1) { a += way * 0.1 / o; q.push(this.C.x + sin(a) * o, this.floor, this.C.z + cos(a) * o); }
    this.trail.relay(T.s, q);
  },
  tailDown(dt) { const T = this.tail; this.layTail(); T.shake = 0; T.up = max(0, T.up - dt * 3); T.k = max(0, T.k - dt * (this.combo.length ? 5 : 3)); this.ease('flare', 0.1, 6, dt); this.ease('jaw', 0.04, 6, dt); this.cool(dt, 2); if (T.k <= 0) this.flow(); },
  // its head up and on the jelly, but never in its own tail's way: it swings aside from where that comes down
  overShoulder(dt, P) {
    const T = this.tail, h = this.pos0(), sx = sin(T.dir), sz = cos(T.dir), x = h.x - T.at.x, z = h.z - T.at.z, on = x * sx + z * sz, off = x * sz - z * sx, aside = T.k > 0 && on > -0.2 && on < T.long && abs(off) < 0.26 ? (off < 0 ? -1 : 1) : 0;
    this.poise(dt, 0.34, 0.76, 5); this.ease('neck', 1, 4, dt); if (aside) this.face(dt, h.x + sz * aside, h.z - sx * aside, 5); else this.face(dt, P.x, P.z, 3.2); this.ease('pitch', -0.2, 5, dt);
  },

  // its whole length races past the jelly until its tail is there to raise; if it never is, it does something else
  pass(dt, P) {
    const S = this.skill('stalk'), C = this.C, e = hypot(P.x - C.x, P.z - C.z); if (this.st < dt * 1.5) { this.side = this.sideOf(C); sfx.tangleSlither(S.raceTime); }
    this.orbit(dt, C, e > 0.95 ? max(0.62, e - 0.6) : min(1.25, e + 0.6), this.side, S.race * smooth(0, 0.4, this.st), 0.03); this.poise(dt, 0.14, 0.9, 5); this.ease('neck', 0.6, 4, dt); this.ease('jaw', 0.2, 5, dt); this.look_(dt, 1.15, 0.06, 0);
    if ((this.puff = (this.puff || 0) - dt) <= 0) { this.puff = 0.08; this.hollow.dust(_a.copy(this.lead).setY(this.floor + 0.02), 0.12, 2, 0.3); }
    if (this.st > 0.4 && this.tailFree(P, this.state === 'sweep')) { this.sub = 0; this.st = 0; } else if (this.st > S.raceTime) { this.flow(); this.st = 9; }
  },

  // Treefall: the tail up like a tree, then down along a lane
  fell(dt, P) {
    if (this.sub < 0) return this.pass(dt, P);
    const S = this.skill('fell'), T = this.tail, wind = this.windup(S, 0.2);
    this.overShoulder(dt, P); this.tailUp(dt, this.tail.at ? this.tailTo(P) : 0);
    if (this.sub === 0) {
      if (this.st < dt * 1.5) { sfx.tangleRattle(wind); if (!this.nth) sfx.tangleRise(); this.hitDone = false; }
      const k = this.st / wind; T.k = this.nth || this.st > dt * 3.5 ? min(1, T.k + dt * 5) : max(T.k, 1e-3); T.up = mix(T.up, 1.06, 1 - exp(-dt * (this.nth ? 11 : 6))); T.shake = 1.4; this.heat(k);
      if (this.st < wind - S.lock || this.fallWay(T.at, T.dir, T.long) !== T.dir) { const w = this.treeWay(this.st < wind - S.lock ? this.tailTo(this.ahead(P, wind + 0.2 - this.st), this.lane ? this.lane.from : T.at) : T.dir), by = !this.nth && this.st < dt * 3 ? PI : S.turn * dt; T.dir += clamp(turn(w - T.own) - turn(T.dir - T.own), -by, by); }   // (still swinging round past the taproot when it sets: it goes on till it is clear of it)
      T.sweep = 0; T.lag = 0; this.ease('flare', 0.55, 6, dt); this.ease('jaw', 0.3, 6, dt); this.look_(dt, 1.15, 0.06, 0);
      if (T.k < 1) return;
      this.tailLies(T.bends, 0, _a); this.tailLies(1, 0, _b); this.lay(_a.x, _a.z, atan2(_b.x - _a.x, _b.z - _a.z), S.width, hypot(_b.x - _a.x, _b.z - _a.z), S.height).set(k); this.onTheBeat(dt, wind, S.lock, 0.2);
      if (this.st >= wind) { this.sub = 1; this.st = 0; sfx.tangleWhip(); }
      return;
    }
    const L = this.lane;
    if (this.sub === 1) {                                   // down it comes
      const u = min(1, this.st / 0.2); T.shake = 0; T.up = 1.06 * (1 - u * u * (0.35 + 0.65 * u));
      if (u < 1) return;
      this.bite(L, L.len, S, 'fell', P); this.unsign(L); this.lane = null; this.nth++; this.sub = 2; this.st = 0;
      for (let i = 0; i < 4; i++) { _a.copy(L.from).addScaledVector(L.dir, L.len * (0.15 + 0.27 * i)); this.slam(_a, i === 3 ? 1.5 : 0.95); }
      juice.shake(LOOK.num('tanglecrown-slam-shake', 0.22)); juice.feel('impact-big'); sfx.tangleSqueeze();
      for (let i = 0; i < S.pods; i++) this.throwPod(P, i, _e.copy(L.from).addScaledVector(L.dir, L.len));
      return;
    }
    T.up = 0.04 * exp(-this.st * 8) * abs(sin(this.st * 30));   // (it bounces, once down)
    const again = this.nth < this.times(S) && hypot(P.x - T.at.x, P.z - T.at.z) < T.long * 1.1;
    if (again ? this.st > 0.16 : this.st > (this.combo.length ? 0.2 : S.rest)) { if (again) { this.sub = 0; this.st = 0; } else this.sub = 3; }
    if (this.sub === 3) this.tailDown(dt);
  },

  // Sweep: the tail, low, across the half circle and, raw, back again
  sweep(dt, P) {
    if (this.sub < 0) return this.pass(dt, P);
    const S = this.skill('sweep'), T = this.tail, wind = this.windup(S, 0.16);
    this.overShoulder(dt, P); this.tailUp(dt, 0);
    if (this.sub === 0) {
      const k = this.st / wind;
      if (this.st < dt * 1.5) { sfx.tangleRattle(wind); this.hitDone = false; if (!this.nth) this.side = turn(this.look - this.yaw) < 0 ? 1 : -1; }
      T.k = min(1, T.k + dt * 5); if (!this.nth && this.st < 0.25) T.dir = T.own + clamp(turn(this.tailTo(P) - T.own), -1.4, 1.4);
      T.shake = 1; T.sweep = mix(T.sweep, -this.side * (S.half + 0.05), 1 - exp(-dt * 7)); T.up = mix(T.up, 0.3 * (1 - smooth(0.75, 1, k)), 1 - exp(-dt * 9)); T.lag = 0;
      this.ease('flare', 0.55, 6, dt); this.ease('jaw', 0.3, 6, dt); this.look_(dt, 1.12, 0.14, 0); this.heat(k);
      if (this.st < 0.25 && !this.nth) return;
      if (!this.half) { this.tailLies(1, 0, _b); const c = this.sweepAt = T.at.clone().setY(this.floor), r = this.sweepR = hypot(_b.x - c.x, _b.z - c.z) + 0.03; this.half = this.sign('wedge', c, _b.set(r, r, r), T.dir - PI / 2, 'half', _d.set(r, S.height, r), S.half); this.half.vol.rotation.y = T.dir; }
      this.half.set(k);
      if (this.st >= wind) { this.sub = 1; this.st -= wind; sfx.tangleWhip(); }
      return;
    }
    if (this.sub === 1) {                                   // across, its tip trailing and then whipping past
      const u = min(1, this.st / S.time), k = smooth(0, 1, u), c = this.sweepAt; T.up = 0; T.shake = 0.5; T.sweep = this.side * mix(-S.half - 0.05, S.half + 0.05, k); T.lag = this.side * 0.9 * sin(PI * u);
      if ((this.streak = !this.streak)) this.hollow.dust(_b.fromArray(this.model.points, (NB - 6) * 3).setY(this.floor + 0.02), 0.12, 2, 0.35);
      if (!this.hitDone && this.touches(P, T.foot + 3, NB) && this.swept(P, c, S.half)) { this.hitDone = true; this.struck(S.dmg, c, S.knock, 'sweep', { position: P }); }
      if (u < 1) return;
      this.unsign(this.half); this.half = null; juice.shake(LOOK.num('tanglecrown-whip-shake', 0.1)); this.nth++; this.side *= -1; this.st = 0; this.sub = this.nth < this.times(S) ? 0 : 2;
      _b.fromArray(this.model.points, (NB - 3) * 3); this.bits(_b, 8, 0.008, 0.8);
      return;
    }
    this.tailDown(dt);
  },
  // whether the jelly is in what the sweep marks
  swept(P, c, half) { const x = P.x - c.x, z = P.z - c.z, d = hypot(x, z), R = this.body.radius; return d < this.sweepR + R && abs(turn(atan2(x, z) - this.tail.dir)) < half + Math.asin(min(1, R / max(d, R))); },
  // a dried pod flung from `from` to burst by the jelly: a small dome
  throwPod(P, i, from) {
    const S = this.skill('fell'), a = i * 2.39996 + this.t, d = i ? 0.08 + 0.14 * ((i * 0.618) % 1) : 0;
    const to = _a.set(P.x + sin(a) * d, this.floor, P.z + cos(a) * d); this.inside(to, RAD - 0.08);
    const w = this.mark('circle', to, _b.setScalar(S.podR), 0, 'dome', S.podR);
    this.pods.push({ at: to.clone(), w, t: -i * 0.09, from: from.clone().setY(this.floor + 0.05), m: this.podMesh() });
  },
  podMesh() {
    const m = new THREE.Mesh(this.podGeo ||= new THREE.IcosahedronGeometry(0.012, 1).scale(1, 1.3, 1), this.podMat ||= new THREE.MeshStandardMaterial({ color: LOOK.color('tanglecrown-pod', '#a48c66'), roughness: 0.85 }));
    m.name = 'fig pod'; m.userData.noCollide = true; this.scene.add(m); return m;
  },
  tickPods(dt, P) {
    const S = this.skill('fell');
    for (let i = this.pods.length - 1; i >= 0; i--) {
      const p = this.pods[i]; p.t += dt;
      const k = clamp(p.t / S.podDelay); p.w.set(k);
      p.m.visible = p.t > 0; p.m.position.lerpVectors(p.from, p.at, k).y += sin(PI * k) * 0.22; p.m.rotation.x += dt * 12;
      if (k < 1) continue;
      this.unmark(p.w); p.m.removeFromParent(); this.pods.splice(i, 1);
      sfx.tanglePod(); this.fx.impact(_a.copy(p.at).setY(this.floor + 0.01), this.color, 0.02, 6);
      this.fx.burst(_a, LOOK.list('tanglecrown-pod-bits', PODS), 6, 0.003, 0.35, this.floor);
      if (blastHits(p.at, S.podR, P, this.body)) this.struck(S.podDmg, p.at, 0.6, 'pod', { position: P });
    }
  },

  // ---------------------------------------------------------------- Charge
  charge(dt, P) {
    const S = this.skill('charge'), wind = this.windup(S), H = this.hd, to = this.ahead(P, wind + 0.25 - this.st);
    if (this.sub === 0) {                                   // drawn up and back over the start of its lane, shaking its crown out
      const k = this.st / wind;
      if (this.st < dt * 1.5) { sfx.tangleHiss(1); this.aim = null; this.drawnBack = this.held = 0; this.way = this.yaw; this.hitDone = false; }
      if (this.st < wind - S.lock || this.aim == null) this.aimAt(to, dt, 10, wind - S.lock, this.behindLead(0.4), 0.5);
      this.ease('neck', 1.1, 8, dt); if (this.st < wind - S.lock) this.veer(this.openWay(this.lead, this.aim, clamp(hypot(to.x - this.lead.x, to.z - this.lead.z) + 0.1, 0.45, 1.1)), dt, wind - S.lock); this.aimPath(this.way); this.look += clamp(turn(this.way - this.look), -8 * dt, 8 * dt);
      const r = smooth(0.1, 0.7, k), shiver = this.st > wind - 0.25 ? 0.006 * sin(this.t * 80) : 0;
      this.poise(dt, 0.26 + 0.12 * r + shiver, 0.86 - 0.2 * r, 9, 0, 4 * shiver); this.ease('pitch', -0.1, 6, dt); this.ease('jaw', 0.3 + 0.7 * smooth(0.5, 0.9, k), 9, dt); this.flare = max(this.flare * (1 - 5 * dt), smooth(0.1, 0.4, k)); this.heat(k);
      this.look_(dt, 1.2, 0.1, 0.1);
      if (this.st > wind - 0.3 && (this.streak = !this.streak)) this.hollow.dust(_a.copy(this.lead).setY(this.floor + 0.015), 0.1, 1, 0.25);
      const G = this.lead, a = this.way, back = clamp((G.x - H.x) * sin(a) + (G.z - H.z) * cos(a) - 0.12, 0, 0.5), x = G.x - sin(a) * back, z = G.z - cos(a) * back;
      const L = this.lay(x, z, a, S.width, this.toWall(_e.set(x, 0, z), a) - 0.12, S.height); L.set(k); this.reveal(L, wind, S.lock); this.onTheBeat(dt, wind, S.lock, 0.13);
      if (this.st >= wind) { this.sub = 1; this.st -= wind; this.yaw = a; this.fast = 0.4; sfx.tangleStrike(0.2); sfx.tangleSlither(1); juice.shake(0.1); }
      return;
    }
    const L = this.lane;
    if (this.sub === 1) {                                   // jaws wide, all of it down the lane
      this.fast = min(S.speed, this.fast + dt * 12); this.ease('neck', 0.5, 12, dt); this.poise(dt, 0.08, 0.97, 28, 0); this.look = L.a; this.jaw = 1; this.ease('pitch', -0.05, 10, dt); this.ease('flare', 0.75, 9, dt);
      const G = this.G, left = L.len - ((G.x - L.from.x) * L.dir.x + (G.z - L.from.z) * L.dir.z) - HEAD * 0.95, go = min(this.fast * dt, max(0, left)); G.x += L.dir.x * go; G.z += L.dir.z * go; this.yaw = L.a; this.advance(dt, go, 0, 0.9);
      this.hollow.dust(_a.copy(this.lead).setY(this.floor + 0.02), 0.13, 1, 0.4); if ((this.streak = !this.streak)) this.bits(_a, 2, 0.007, 0.6);
      this.bite(L, this.snoutAlong(L), S, 'charge', P, 0.35); juice.shake(0.05);
      if (left > 0.002) return;
      this.bite(L, L.len, S, 'charge', P, 0.35); this.unsign(L); this.lane = null; this.nth++; this.st = 0; this.sub = this.nth < this.times(S) || this.combo.length ? 2 : 3;
      this.model.snout(_a); this.slam(_a, 1.8); this.slam(_a.setY(this.floor + 0.2), 1); juice.shake(LOOK.num('tanglecrown-slam-shake', 0.22)); juice.feel('impact-big'); sfx.tangleSqueeze(); sfx.tangleStuck();
      return;
    }
    if (this.sub === 2) { this.jaw = 0.6; this.poise(dt, 0.2, 0.8, 8, 0); if (this.st > 0.18) { if (this.nth >= this.times(S)) return this.flow(); this.sub = 0; this.st = 0; } return; }
    // dazed, its head down by the wall: the opening
    const d = exp(-this.st * 2); this.poise(dt, 0.085 + 0.05 * abs(sin(this.st * 5)) * d, 0.93, 9, 0.02); this.ease('neck', 0.55, 4, dt); this.look += 0.03 * sin(this.st * 9) * d; this.ease('jaw', 0.35, 5, dt); this.ease('flare', 0.05 + 0.2 * d * abs(sin(this.st * 12)), 9, dt); this.ease('pitch', -0.12, 5, dt); this.cool(dt, 1.5); this.look_(dt, 0.95);
    if (this.st > (this.angry ? S.angryStuck : S.stuck)) this.go('stalk');
  },

  // ---------------------------------------------------------------- Slam
  slam_(dt, P) {
    const S = this.skill('slam'), wind = this.windup(S, 0.17), G = this.lead;
    if (this.sub === 0) {                                   // it towers over the jelly, the sap running up it from the tail
      const k = this.st / wind, up = smooth(0, 0.6, k), top = smooth(0.8, 1, k);
      if (this.st < dt * 1.5) { sfx.tangleHiss(1); sfx.tangleFlood(wind); sfx.tangleRise(); this.aim = null; this.drawnBack = this.held = 0; this.way = this.yaw; this.hitDone = false; }
      if (this.st < wind - S.lock || this.aim == null) this.aimAt(P, dt, 5, wind - S.lock, this.behindLead(0.6), 0.6);
      this.ease('neck', NECK, 8, dt); this.along(this.neck, _e); if (this.st < wind - S.lock) this.veer(this.openWay(_e, this.aim, NECK + 0.1), dt, wind - S.lock); this.aimPath(this.way); this.look += clamp(turn(this.way - this.look), -6 * dt, 6 * dt);
      this.look_(dt, 1.18, -0.16, 0.1);                     // (back and low: it towers)
      this.poise(dt, 0.30 + 0.44 * up + 0.05 * top, 0.70, 7, 0); this.ease('pitch', 0.10 + 0.35 * top, 6, dt); this.ease('jaw', 0.4 + 0.6 * up, 5, dt); this.flare = max(this.flare * (1 - 5 * dt), smooth(0.15, 0.4, k)); this.heat(k);
      for (let i = 0; i < NB; i++) this.model.sap[i] = smooth(1 - k, 1.05 - k, i / NB) * 1.2;
      const a = this.way, far = (P.x - G.x) * sin(a) + (P.z - G.z) * cos(a); if (this.st < wind - S.lock) this.shove = clamp(min(far - 0.15, this.toWall(G, a) - HEAD - 0.12), 0, 0.4);
      let n = 0.4; for (; n < 0.68 * this.neck; n += 0.05) { this.along(n + 0.05, _e); if (abs((_e.x - G.x) * cos(a) - (_e.z - G.z) * sin(a)) > 0.03) break; }   // (as far back as its neck will lie straight)
      const x = G.x - sin(a) * n, z = G.z - cos(a) * n;
      this.lay(x, z, a, S.width, n + this.shove + HEAD * 0.95, S.height).set(k); this.reveal(this.lane, wind, S.lock); this.onTheBeat(dt, wind, S.lock, 0.17);
      if (this.st >= wind) { this.sub = 1; this.st = 0; this.lunged = 0; this.poised = null; this.h0.copy(this.hd); this.h1.copy(G).setY(this.floor + 0.07); this.yaw = a; }
      return;
    }
    const L = this.lane;
    if (this.sub === 1) {                                   // and falls
      const u = min(1, this.st / 0.17), k = u * u, go = this.shove * (k - this.lunged); this.lunged = k; this.G.x += L.dir.x * go; this.G.z += L.dir.z * go; this.advance(dt, go, 0, 0.9);
      this.h1.copy(this.lead).setY(this.floor + 0.07); this.hd.lerpVectors(this.h0, this.h1, k); this.hd.y = mix(this.h0.y, this.h1.y, k * k); this.pitch = mix(0.45, -0.18, k); this.flare = 1 - 0.6 * k; this.look = L.a;
      if (u < 1) return;
      this.pose(0); this.bite(L, L.len, S, 'slam', P); this.unsign(L); this.lane = null; this.model.snout(_a); this.slam(_a, 1.9); _b.copy(L.from).addScaledVector(L.dir, L.len * 0.45); this.slam(_b, 1.2); juice.shake(LOOK.num('tanglecrown-slam-shake', 0.22)); juice.feel('impact-big'); sfx.tangleStuck();
      this.model.sap.fill(0); this.sub = 2; this.st = 0; this.h1.copy(this.hd);
      for (let i = 0; i < (this.angry ? S.rawRings : S.rings); i++) this.quake(_a, i * S.apart * 60 / (this.enemies.bpm || 120));
      return;
    }
    this.cool(dt, 2);                                       // it lies there a moment, its jaw in the soil: an opening
    if (this.combo.length && this.st > 0.25) return this.flow();
    if (this.st < S.rest) { this.hd.copy(this.h1); this.jaw = 0.6; } else { this.ease('jaw', 0.05, 5, dt); this.ease('pitch', -0.2, 5, dt); this.ease('flare', 0.1, 5, dt); this.poise(dt, 0.26, 0.8, 5); if (this.st > S.rest + 0.35) this.go('stalk'); }
  },
  // the ring a shock is drawn with: a hot broken edge, the ground glowing out behind it (made with the Boss, so its shader is warmed up)
  shock() {
    if (!RING) {
      const bands = [[0.70, 0], [0.86, 0.22], [0.955, 0.55], [0.975, 1], [0.995, 1], [1, 0]], N = 120; RING = new THREE.RingGeometry(0.7, 1, N, bands.length - 1).rotateX(-PI / 2);
      const p = RING.attributes.position, c = new Float32Array(p.count * 4), hot = this.color.clone().lerp(new THREE.Color('#ffd9a0'), 0.35).multiplyScalar(1.6);
      for (let i = 0; i < p.count; i++) {
        const [q, k] = bands[floor(i / (N + 1))], a = i % (N + 1) / N * TAU, rough = 0.72 + 0.16 * sin(a * 7 + 1) + 0.12 * sin(a * 23 + 4 * sin(a * 3)), col = k === 1 ? hot : this.color;
        p.setXYZ(i, cos(a) * q, 0, sin(a) * q); c.set([col.r, col.g, col.b, k * (k === 1 ? 0.55 + 0.45 * rough : rough)], i * 4);
      }
      RING.setAttribute('color', new THREE.BufferAttribute(c, 4));
    }
    const m = new THREE.Mesh(RING, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    m.renderOrder = 3; m.name = 'tanglecrown shock'; m.userData.noCollide = true; m.visible = false; this.scene.add(m);
    const w = { m, v: this.fx.volume(this.color, 'ring', this.pos, V().set(1, 1, 1)), at: V(), on: false }; w.v.material.progress = 1; w.v.visible = false; this.quakes.push(w); return w;
  },
  // a shock rolling out from `at`, `wait` s from now: a low glowing ring, to jump
  quake(at, wait) {
    const w = this.quakes.find((q) => !q.on) || this.shock();
    w.on = true; w.wait = wait; w.r = 0; w.hit = false; w.at.copy(at).setY(this.floor); w.m.visible = w.v.visible = false;
  },
  tickQuakes(dt, P) {
    const S = this.skill('slam'); let r = 0, bright = 0;
    for (const w of this.quakes) if (w.on && (w.wait -= dt) <= 0) {
      const was = w.r, k = (w.r += dt * S.ringSpeed) / S.ring; w.m.visible = w.v.visible = k < 1; if (k >= 1) { w.on = false; continue; }
      if (!was) { sfx.tangleSqueeze(); juice.shake(0.08); }
      w.m.position.copy(w.at).setY(this.floor + 0.012); w.m.scale.setScalar(w.r); w.m.material.opacity = 1 - k * k * k; w.v.position.copy(w.at); w.v.scale.set(w.r, S.ringHeight, w.r); w.v.material.opacity = 1 - k;
      r = max(r, w.r / RAD); bright = max(bright, 1 - k);
      if ((w.puff = (w.puff || 0) - dt) <= 0) { w.puff = 0.05; for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + w.r * 9; if (hypot(w.at.x + sin(a) * w.r - this.C.x, w.at.z + cos(a) * w.r - this.C.z) < RAD) this.hollow.dust(_a.set(w.at.x + sin(a) * w.r, this.floor + 0.01, w.at.z + cos(a) * w.r), 0.07, 1, 0.25); } }
      if (!w.hit && ringHits(w.at, max(0, was - 0.03), w.r, S.ringHeight, P, this.body)) { w.hit = true; this.struck(S.ringDmg, w.at, 0.6, 'quake', { position: P }); }
    }
    if (bright || this.lit) this.hollow.flood(r, bright); this.lit = bright > 0;   // (the sap in the floor's roots lights as it passes)
  },

  // ---------------------------------------------------------------- Sap spit
  spit(dt, P) {
    const S = this.skill('spit'), n = this.times(S), M = this.model;
    this.look_(dt, 1.12, -0.05, 0.15); this.face(dt, P.x, P.z, 4); this.ease('neck', 1.05, 6, dt);
    if (this.sub === 0) {                                   // up, crown wide, the sap climbing its throat
      const k = this.st / S.windup; if (this.st < dt * 1.5) { sfx.tangleHiss(1); sfx.tangleFlood(S.windup); }
      this.poise(dt, 0.30 + 0.20 * smooth(0, 0.6, k), 0.74, 7, 0.03); this.ease('pitch', 0.2 * smooth(0.6, 0.9, k), 8, dt); this.ease('jaw', k > 0.55 ? 1 : 0.1, 9, dt); this.flare = max(this.flare * (1 - 5 * dt), smooth(0.2, 0.5, k)); this.heat(k);
      for (let i = 0; i < 46; i++) M.sap[i] = 1.4 * smooth(46 * (1 - k), 46 * (1 - k) + 5, i) * smooth(46, 34, i);
      M.snout(_a); this.fx.glow?.hold(_a, this.color, 0.10 * k, 0.8 * k);
      if (this.st >= S.windup) { this.sub = 1; this.st = S.gap; }
      return;
    }
    this.poise(dt, 0.46, 0.74, 8, 0.03); this.ease('pitch', -0.22, 7, dt); this.jaw = 1; this.flare = 1;
    for (let i = 0; i < 46; i++) M.sap[i] = 1.2 * max(0, sin(this.t * 22 + i * 0.4)) * (this.nth < n ? 1 : 0);
    if (this.nth < n && this.st >= S.gap) {
      this.st = 0; const count = (this.angry ? S.rawFan : S.fan) - (this.nth & 1); this.nth++;   // (every other fan one short: its gap is where the last one's middle was)
      M.snout(_a); shotTarget(P, this.body, null, 0, _b); const dx = _b.x - _a.x, dz = _b.z - _a.z;
      for (let i = 0; i < count; i++) { const o = (i - (count - 1) / 2) * S.spread, c = cos(o), s = sin(o); this.shots.push(this.fx.shot(this.color, _a, _d.set(_a.x + dx * c + dz * s, _b.y, _a.z + dz * c - dx * s), { speed: S.speed, size: S.size, life: 3 })); }
      this.fx.impact(_a, this.color, 0.05, 12); this.pitch = 0.3; sfx.tangleStrike(0.02); sfx.tanglePod(); juice.shake(0.05);
    }
    if (this.nth >= n && this.st > 0.35) { M.sap.fill(0); this.ease('jaw', 0.05, 8, dt); if (this.st > (this.combo.length ? 0.4 : 0.5)) this.flow(); }
  },
  tickShots(dt, P) {
    const S = this.skill('spit');
    for (let i = this.shots.length - 1; i >= 0; i--) { const s = this.shots[i]; if (this.fx.shotStep(s, dt, this.enemies.world, P, this.body)) this.struck(S.dmg, s.m.position, 0.7, 'spit', { position: P }); if (s.done) this.shots.splice(i, 1); }
  },
  dropShots() { for (const s of this.shots) { this.fx.free(s.m); s.done = true; } this.shots.length = 0; },

  // ---------------------------------------------------------------- Burrow
  // a path to follow head first, from p along `yaw`: runs of [how steep it ends, m], each bending evenly from the last
  route(p, yaw, tilt, runs) {
    const R = this.way_ = { p: [], s: 0, yaw }; let { x, y, z } = p;
    for (const [to, long] of runs) { const n = max(1, Math.round(long / 0.02)), go = long / n; for (let i = 0; i < n; i++) { const t = tilt + (to - tilt) * (i + 0.5) / n, c = cos(t) * go; x += sin(yaw) * c; z += cos(yaw) * c; y += sin(t) * go; R.p.push(x, y, z); } tilt = to; }
    R.end = R.p.length / 3 * 0.02; return R;
  },
  // `go` m on along it
  follow(dt, go) {
    const R = this.way_, L = this.lead; R.s = min(R.end - 0.021, R.s + go); const f = R.s / 0.02, i = Math.floor(f), w = f - i, p = R.p, k = i * 3;
    L.set(mix(p[k], p[k + 3], w), mix(p[k + 1], p[k + 4], w), mix(p[k + 2], p[k + 5], w)); this.G.copy(L); this.yaw = R.yaw; this.look = R.yaw; this.trail.lay(L); this.sliding = 1;
  },
  // whether some of its own body lies on the floor just ahead of its head, up to `to` m
  liesAhead(to) { const L = this.lead, g = 0.09, y = this.floor + g * 0.92 + 1e-4; for (let d = 0.05; d < to + 0.12; d += 0.08) if (this.restAt(L.x + sin(this.yaw) * d, L.z + cos(this.yaw) * d, g, 16) > y) return true; return false; },
  hole(at, big) { _a.copy(at).setY(this.floor + 0.01); this.slam(_a, big); this.fx.splat(_a, LOOK.color('tanglecrown-scar', '#1a120c'), 0.17, 'dust'); },
  burrow(dt, P) {
    const S = this.skill('burrow'), v = S.speed;
    if (this.sub === 0) {                                   // its head down along the floor, then under
      if (this.st < dt * 1.5) { sfx.tangleHiss(0.8); this.aim = this.look; }
      this.look_(dt, 1.15, 0.05, 0); this.ease('neck', 0.35, 9, dt); this.poise(dt, 0.085, 0.97, 10, 0); this.look += clamp(turn(this.yaw - this.look), -9 * dt, 9 * dt); this.ease('pitch', -0.05, 9, dt); this.ease('jaw', 0.05, 9, dt); this.ease('flare', 0, 9, dt);
      this.slither(dt, this.G.x + sin(this.yaw), this.G.z + cos(this.yaw), 0.7, 0.02, 0.9, 2);
      if (this.st < 0.45 || this.st < 1.3 && this.liesAhead(0.2)) return;   // (not down through its own body)
      this.sub = 1; this.st = 0; this.route(this.lead, this.yaw, 0, [[-1.2, 0.36], [-1.2, 0.17], [0, 0.36], [0, 6]]); this.holeAt = V().set(this.lead.x + sin(this.yaw) * 0.22, this.floor, this.lead.z + cos(this.yaw) * 0.22); this.hole(this.holeAt, 1.5); sfx.tangleSlither(1.6); sfx.tangleStuck(); juice.shake(0.1);
      return;
    }
    this.deep = min(1, (this.deep || 0) + dt * 8);
    if (this.sub === 1) {                                   // all of it down the hole after its head; then the ground shakes under the jelly
      this.follow(dt, v * dt); this.ease('jaw', 0, 9, dt); this.ease('flare', 0, 9, dt); this.look_(dt, 1.2, 0.12, 0);
      const under = (LONG + 0.75) / v, begin = max(0.25, under - S.hunt);
      if (this.st < under && (this.puffT = (this.puffT || 0) - dt) <= 0) { this.puffT = 0.05; this.hollow.dust(_a.copy(this.holeAt).setY(this.floor + 0.02), 0.12, 1, 0.5); this.bits(_a, 2, 0.008, 0.7); }
      if (this.st < begin) return;
      if (!this.ring) { this.ringAt = _b.set(P.x, this.floor, P.z).clone(); this.inside(this.ringAt, RAD - 0.3, 0.55); this.ring = this.sign('circle', this.ringAt, _b.setScalar(S.radius), 0, 'dome', S.radius); sfx.tangleFlood(S.hunt + S.lock); }
      const c = this.ringAt, t = this.st - begin, dx = P.x - c.x, dz = P.z - c.z, d = hypot(dx, dz) || 1, go = min(d, S.chase * dt); c.x += dx / d * go; c.z += dz / d * go; this.inside(c, RAD - 0.3, 0.55);
      this.ring.floor.position.set(c.x, this.floor + 0.003, c.z); this.ring.vol.position.copy(c); this.ring.set(t / (S.hunt + S.lock));
      this.rumble(c, t / S.hunt); if (t < S.hunt) return;
      // there: it comes up through that spot, over in a hoop, toward open floor
      this.sub = 2; this.st = 0; this.hitDone = false; this.last = this.nth + 1 >= this.times(S);
      const yaw = this.hoopWay(c, P), up = 0.5, rise = DEEP - up / STEEP * (1 - cos(STEEP)), first = 7, start = _e.set(c.x, this.floor - DEEP, c.z), back = up / STEEP * sin(STEEP) + rise / Math.tan(STEEP) + first; start.x -= sin(yaw) * back; start.z -= cos(yaw) * back;
      const s = rise / sin(STEEP), land = 0.344, R = this.route(start, yaw, 0, [[0, first], [STEEP, up], [STEEP, s + 0.2], [-STEEP, 1.05], ...(this.last ? [[0, land], [0, 0.45]] : [[-STEEP, 0.2 + s], [0, up], [0, 7]])]);
      R.out = first + up + s; R.in = R.out + 1.45 + (this.last ? land * 0.8 : 0); R.s = R.out - v * S.lock; this.trail.restart(); { const p = R.p; this.trail.push(p[0], p[1], p[2]); const to = Math.floor(R.s / 0.02); for (let i = 1; i <= to; i += 1) this.trail.lay(this.lead.set(p[i * 3], p[i * 3 + 1], p[i * 3 + 2])); }
      const k = Math.floor((R.in + (this.last ? 0.2 : 0)) / 0.02) * 3; this.landAt = V().set(R.p[k], this.floor, R.p[k + 2]); this.ring2 = this.sign('circle', this.landAt, _b.setScalar(S.landR), 0, 'dome', S.landR);
      return;
    }
    if (this.sub === 2) {
      const R = this.way_, was = R.s; this.follow(dt, v * dt); this.ring?.set((S.hunt + this.st) / (S.hunt + S.lock)); this.ring2?.set(this.st / (S.lock + (R.in - R.out) / v));
      if (R.s < R.out) { this.rumble(this.ringAt, 1); return; }
      this.jaw = R.s < R.in ? 1 : 0.2; this.flare = clamp((R.s - R.out) * 5) * clamp((R.in - R.s) * 4); this.look_(dt, 1.22, -0.05, 0);
      if (this.ring) { this.unsign(this.ring); this.ring = null; this.hole(this.ringAt, 2.2); sfx.tangleRise(); sfx.tangleStrike(0.01); juice.shake(LOOK.num('tanglecrown-slam-shake', 0.22)); juice.feel('impact-big'); if (blastHits(this.ringAt, S.radius, P, this.body)) this.struck(S.dmg, this.ringAt, S.knock, 'burrow', { position: P }, 0.16); }
      if (this.ring2 && R.s >= R.in) { this.unsign(this.ring2); this.ring2 = null; this.hole(this.landAt, 1.7); juice.shake(0.16); sfx.tangleStuck(); if (blastHits(this.landAt, S.landR, P, this.body)) this.struck(S.landDmg, this.landAt, S.knock, 'burrow', { position: P }); }
      if ((this.puffT = (this.puffT || 0) - dt) <= 0) { this.puffT = 0.06; this.hollow.dust(_a.copy(this.ringAt).setY(this.floor + 0.02), 0.12, 1, 0.5); this.bits(_a, 2, 0.008, 0.7); }
      if (this.last) { if (R.s >= R.end - 0.03) { this.sub = 3; this.st = 0; } return; }
      if (R.s > R.in + 0.4) { this.nth++; this.sub = 1; this.holeAt = this.landAt; this.st = (R.s - R.in + 0.4) / v; }   // (down again: the rest of it follows, and the next hunt begins)
      return;
    }
    // sprawled where it came down, the rest of it still a hoop out of its hole: the opening
    if (this.st < S.stuck) { this.deep = 1; this.jaw = 0.3 + 0.1 * sin(this.st * 6); this.cool(dt, 1.5); this.look_(dt, 0.95); this.neck = 0.35; this.poise(dt, 0.085, 0.97, 20, 0); this.pitch = 0; this.look = this.yaw; return; }
    this.deep = max(0, 1 - (this.st - S.stuck) * 3); this.G.y = this.floor; this.ease('neck', 0.7, 3, dt); this.poise(dt, 0.2, 0.85, 4); this.slither(dt, this.G.x + sin(this.yaw), this.G.z + cos(this.yaw), 0.5, 0.03, 0.9, 1.5);
    if (this.deep <= 0) this.flow();
  },
  rumble(c, k) { if ((this.puffT = (this.puffT || 0) - this.dt) > 0) return; this.puffT = 0.05; const a = this.t * 37; _a.set(c.x + sin(a) * 0.12, this.floor + 0.01, c.z + cos(a) * 0.12); this.hollow.dust(_a, 0.06 + 0.05 * k, 1, 0.15 + 0.2 * k); this.bits(_a, 2, 0.006, 0.25 + 0.4 * k); juice.shake(0.02 + 0.03 * k); },
  // which way a hoop from c goes: the way the jelly runs if there is room, clear of the taproot and the walls
  hoopWay(c, P) {
    const far = this.last ? 1.6 : 0.9, v = this.ran, want = v && hypot(v.x, v.z) > 0.1 ? atan2(v.x, v.z) : this.t * 7; let best = null, score = 1e9;
    for (let i = 0; i < 24; i++) {
      const a = i / 24 * TAU, dx = sin(a), dz = cos(a), x = this.C.x - c.x, z = this.C.z - c.z, on = clamp(x * dx + z * dz, 0, far), near = hypot(x - dx * on, z - dz * on), end = hypot(dx * far - x, dz * far - z);
      const s = abs(turn(a - want)) + max(0, 0.45 - near) * 40 + max(0, end - (RAD - 0.28)) * 40; if (s < score) { score = s; best = a; }
    }
    return best;
  },
};
const round = Math.round; let RING = null;
