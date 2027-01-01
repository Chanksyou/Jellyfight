// The Tanglecrown's Stranglehold: what it does on a Bad Night only (the Deep End), mixed into its class (src/tanglecrown.js).
// A strangler fig grows round a tree and squeezes until nothing stands but itself. So it does it to the Elderbell, with the jelly inside:
//
//   0  it breaks off, winds itself up the taproot, every loop of it, and rears out from the top loop. The Elderbell's light turns to its sap.
//   1  it squeezes, and the whole cage comes in with it, again and again, to half the floor there was (jungle-hollow.js `close`); nothing jumps that. Between squeezes
//      it lashes down at the jelly, its coils sliding round so its neck always leaves them straight at it. A blow on every beat.
//   2  it draws its neck in and winds back,
//   3  and spins round the root, its tail out to the walls, low: jump it, every time round.
//   4  it lets go: a shock runs out from the root, the walls spring back, and it hangs there spent, its longest opening.
//
// It has the attack only if its numbers do (`attack "strangle"` in its bad-night block, content/bosses.kdl), and comes to it by the clock, not by `choose`.
import * as THREE from 'three';
import { NB, LONG, HEAD, smooth } from './tanglecrown-model.js';
import { RAD } from './jungle-hollow.js';
import { LOOK } from './look.js';
import { caughtUp, onBeat } from './on-beat.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { NECK, WRAP } from './tanglecrown-attacks.js';

const TAU = Math.PI * 2, { sin, cos, atan2, hypot, max, min, abs, PI } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k, turn = (a) => atan2(sin(a), cos(a));
const LUNGE = 0.13, DOWN = -0.62;                          // s a lash takes, and how steeply its face is down at the end of it
const SCYTHE = 0.9;                                        // m of tail it spins with
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _f = V(), _s = V(), _l = V(), ONE = new THREE.Vector3(1, 1, 1);
// the floor the cage is about to take: a flat ring from `inn` m out to `out` m, filling from the wall in, its outline where the wall will stand (a 'plate', vfx.js)
const BANDS = {};
function band(inn, out) {
  return BANDS[inn.toFixed(3)] ||= (() => {
    const g = new THREE.RingGeometry(inn, out, 96, 4).rotateX(-PI / 2), p = g.attributes.position, uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) { const d = hypot(p.getX(i), p.getZ(i)); uv.setXY(i, (out - d) / (out - inn), max(0, d - inn)); } return g;
  })();
}

export const STRANGLE = {
  // each frame, whatever it is doing: the clock it comes by, and a cage it has let go of (or been beaten in) springing back
  tickStrangle(dt) {
    const S = this.skill('strangle'); if (S && !this.dead && this.state !== 'rise') this.nextHold = (this.nextHold ?? S.first) - dt;
    if (this.state !== 'strangle' || this.sub === 4 && this.let_go) { const H = this.hollow; if (H.shut > 0 || this.sore > 0) { this.sore = max(0, (this.sore || 0) - dt * 1.2); H.close(H.shut > 0.004 ? H.shut * Math.exp(-dt * 9) : 0, this.sore); } }
  },
  // whether it goes into it now: all of it on the floor and free
  strangles() { return !!this.skill('strangle') && this.nextHold <= 0 && this.whole() && !this.wound; },
  // the jelly kept inside the walls where they stand now (its colliders stay where they were)
  wallsPush(P, R, push) {
    const H = this.hollow; if (!(H.shut > 0)) return; const x = P.x - this.C.x, z = P.z - this.C.z, d = hypot(x, z) || 1e-4, over = d - (H.edge - R - 0.02);
    if (over > 0) { push.x -= x / d * over * 22; push.z -= z / d * over * 22; }
  },
  // all of it turned round the taproot by `by`: its loops slide along themselves
  swivel(by) {
    const C = this.C, s = sin(by), k = cos(by); this.trail.turn(C, by);
    for (const p of [this.G, this.lead, this.hd]) { const x = p.x - C.x, z = p.z - C.z; p.x = C.x + x * k + z * s; p.z = C.z + z * k - x * s; }
    this.yaw += by; this.look += by; this.trail.lay(this.lead);
  },
  // its neck `to` m long, paid out of its top loop or drawn back into it: it leaves that loop in the same place
  payOut(dt, to) {
    const go = to - this.neck; this.neck = to;
    if (go >= 0) { this.G.x += sin(this.yaw) * go; this.G.z += cos(this.yaw) * go; this.advance(dt, go, 0, 0.9); return; }
    this.along(-go, this.G); this.trail.cut(-go); this.lead.copy(this.G); this.trail.lay(this.lead); this.advance(dt, 0, 0, 0.9);
  },
  // its coils slid round, `rate` rad/s at the most, until its neck leaves them straight at p
  turnTo(p, by) {
    this.along(this.neck, _f); const C = this.C, x = _f.x - C.x, z = _f.z - C.z, ux = sin(this.yaw), uz = cos(this.yaw), d = max(WRAP + 0.05, hypot(p.x - C.x, p.z - C.z)), on = x * ux + z * uz;
    const t = Math.sqrt(max(0, on * on - x * x - z * z + d * d)) - on, off = turn(atan2(p.x - C.x, p.z - C.z) - atan2(x + ux * t, z + uz * t));   // (where the way it points comes as far out as p is, and how far round from p that lies)
    this.swivel(clamp(off, -by, by)); return abs(off) - by;
  },

  strangle(dt, P) {
    const S = this.skill('strangle'), C = this.C, H = this.hollow, T = this.tail;
    if (this.sub === 0) {                                   // off the floor, every loop of it, and out from the top one
      if (this.st < dt * 1.5) { this.side = this.sideOf(C); this.gone0 = null; this.wind0 = 0; sfx.tangleSlither(2.4); sfx.tangleHiss(1); }
      this.look_(dt, 1.2, 0.1, -0.2); this.ease('jaw', 0.1, 6, dt); this.ease('pitch', -0.1, 5, dt); this.ease('flare', 0.2, 5, dt); T.k = max(0, T.k - dt * 3);
      if (!this.climbing) {
        const off = this.orbit(dt, C, WRAP, this.side, S.speed, 0.01); this.ease('neck', 0.7, 5, dt); this.poise(dt, 0.15, 0.9, 6);
        if (abs(off) < 0.03 || this.st > 2) { this.climbing = { a: atan2(this.G.x - C.x, this.G.z - C.z), h: 0 }; this.gone0 = this.trail.gone; }
        return;
      }
      const up = this.trail.gone - this.gone0, all = LONG - NECK - 0.1, k = clamp(up / (all + NECK)); this.sore = smooth(0.15, 1, k); H.close(0, this.sore);
      if (up < all) { this.climb(dt, S.speed, up < SCYTHE ? 0 : 0.8);   // (the tail it will spin with stays down on the floor)
        this.ease('neck', 0.7, 5, dt); this.poise(dt, 0.14 + this.climbing.h, 0.9, 7); return; }
      // the last of it straight out from there: what stands up off it
      this.neck = min(NECK, this.neck + dt * 2); this.G.x += sin(this.yaw) * S.speed * dt; this.G.z += cos(this.yaw) * S.speed * dt; this.advance(dt, S.speed * dt, 0, 0.9);
      this.poise(dt, 0.8, 0.78, 7); this.ease('flare', 0.9, 7, dt);
      if (up < all + NECK) return;
      this.sub = 1; this.st = 0; this.neck = NECK; this.nth = 0; this.shut0 = 0; this.filled = 0;
      const { Q, first } = onBeat(this.enemies); this.beat0 = first(S.windup); this.Q = Q; this.timed = { beat: this.enemies.beat, t: 0 }; sfx.tangleRise(); juice.shake(0.1); if (this.husk) this.crush();
      return;
    }
    if (this.sub === 1) return this.wringing(dt, P, S);
    this.look_(dt, 1.42, 0.22, -0.3); this.poise(dt, 0.8, 0.8, 6, 0.04);
    if (this.sub === 2 || this.sub === 3) { this.payOut(dt, max(0.95, this.neck - dt * 2)); T.k = min(1, T.k + dt * 3); T.long = SCYTHE; T.foot ||= Math.floor((LONG - SCYTHE) / LONG * (NB - 1)); T.bends = 0.5; T.sweep = 0; T.dir = atan2(T.at.x - C.x, T.at.z - C.z) - this.side * 0.3; }
    if (this.sub === 2) {                                   // wound back like a spring, its tail feeling out to the walls
      if (this.st < dt * 1.5) { this.wind_ = onBeat(this.enemies).first(S.spinWindup); this.spun = 0; this.hitDone = -9; sfx.tangleRattle(this.wind_); sfx.tangleHiss(1); this.ring = this.sign('annulus', C, _b.setScalar(H.edge), 0, 'annulus', _s.set(H.edge, 0.13, H.edge)); }
      const k = this.st / this.wind_, was = this.wind0 || 0; this.wind0 = -0.7 * smooth(0, 0.85, k); this.swivel(this.side * (this.wind0 - was));
      T.up = mix(T.up, -0.10, 1 - Math.exp(-dt * 6)); T.shake = 1; T.lag = 0; this.ring.set(k); this.heat(k); this.bunch(0.8 * k); this.ease('jaw', 0.3, 6, dt); this.ease('flare', 0.8, 6, dt); this.ease('pitch', -0.35, 6, dt);
      if (this.st >= this.wind_) { this.sub = 3; this.st -= this.wind_; this.wind0 = 0; this.spin = 0; this.unsign(this.ring); this.ring = null; sfx.tangleWhip(); juice.shake(0.12); }
      return;
    }
    if (this.sub === 3) {                                   // round, and round: only its tail hurts, and each time round once
      const turns = this.angry ? S.rawTurns : S.turns, full = TAU / (S.turn * this.Q); this.spin = min(full, this.spin + full * dt / 0.12);
      const by = min(this.spin * dt, turns * TAU - this.spun); this.spun += by; this.swivel(this.side * by); T.up = -0.10; T.shake = 0.4; T.lag = this.side * 0.5;
      this.jaw = 1; this.ease('pitch', -0.3, 6, dt);
      if (this.spun - this.hitDone > PI && this.touches(P, T.foot + 4, NB)) { this.hitDone = this.spun; this.struck(S.spinDmg, C, S.spinKnock, 'strangle', { position: P }); }
      _b.fromArray(this.model.points, (NB - 5) * 3).setY(this.floor + 0.02); if ((this.streak = !this.streak)) this.hollow.dust(_b, 0.13, 1, 0.3);
      if ((this.whirl = (this.whirl || 0) - by) <= 0) { this.whirl = PI; sfx.tangleWhip(); this.bits(_b, 6, 0.007, 0.8); juice.shake(0.06); }
      if (this.spun < turns * TAU - 1e-6) return;
      this.sub = 4; this.st = 0; this.hitDone = true; this.let_go = false; this.go0 = onBeat(this.enemies).first(0.35);
      return;
    }
    // it lets go, on a beat: until then the cage holds
    T.shake = 0; T.lag = 0; T.k = max(0, T.k - dt * 2); this.cool(dt, 1.2);
    if (this.st >= this.go0 && !this.let_go) {
      this.let_go = true; this.swell = null; this.nextHold = S.every; this.quake(C, 0); sfx.tangleStuck(); sfx.tangleSqueeze(); juice.shake(LOOK.num('tanglecrown-slam-shake', 0.22)); juice.feel('impact-big');
      for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; this.hollow.dust(_a.set(C.x + sin(a) * 1.0, this.floor + 0.02, C.z + cos(a) * 1.0), 0.14, 1, 0.5); }
    }
    const k = smooth(0.3, 0.9, this.st); this.poise(dt, mix(0.8, 0.2, k), mix(0.8, 0.85, k), 6, 0.05); this.ease('jaw', 0.4, 4, dt); this.ease('pitch', -0.5 * k, 4, dt); this.ease('flare', 0.05, 4, dt); this.look_(dt, 1.05);
    if (this.st > S.rest + 0.5) this.go('stalk');
  },

  // on every beat a blow: `lashes` from its head, then the squeeze, over and over
  wringing(dt, P, S) {
    if (dt) this.st += caughtUp(this.timed, this.enemies, dt) - dt;      // (a stun holds it up but not the song: it hurries, and `onward` has the next blow on a beat again)
    const H = this.hollow, C = this.C, N = S.lashes + 1, hit = this.nth, all = S.squeezes * N, at = (k) => this.beat0 + k * this.Q, left = at(hit) - this.st, squeeze = hit % N === S.lashes;
    this.look_(dt, 1.42, 0.22, -0.3);
    // the cage: what it takes next is marked from the squeeze before on, and it creaks in ahead of it
    const done = Math.floor(hit / N), due = at(done * N + S.lashes), since = done ? at(done * N - 1) : 0, near = this.filled = max(this.filled, clamp((this.st - since) / (due - since))), open = S.step * done;
    if (!this.ring) this.ring = this.sign('plate', C, ONE, 0, 'ring', _b.set(RAD - open - S.step, 0.5, RAD - open - S.step), undefined, band(RAD - open - S.step, RAD - open));
    this.ring.set(near); const snap = smooth(0.07, 0, due - this.st);
    this.shut0 += (open - this.shut0) * (1 - Math.exp(-dt * 30)); H.close(this.shut0 + (0.018 * near * near + 0.006 * sin(this.t * 47) * smooth(0.5, 1, near)) * (1 - snap) + S.step * snap, 0.75 + 0.25 * near);
    this.bunch(near * near); this.heat(0.5 * near);
    if (squeeze) {
      // it draws up high over the root for it, and looks where the jelly is
      this.recoil(dt, P, 0.9, 0.76); this.ease('jaw', 0.9 * smooth(0.25, 0.05, left), 12, dt); this.ease('flare', 1, 8, dt); this.ease('pitch', 0.1, 8, dt);
      if (left > 0) return;
      const edge = RAD - open - S.step, x = P.x - C.x, z = P.z - C.z, d = hypot(x, z) || 1e-4;
      this.unsign(this.ring); this.ring = null; this.shut0 = open + S.step; this.nth++; this.filled = 0;
      if (d > edge) this.struck(S.dmg, _l.set(C.x + x / d * (RAD + 0.3), P.y, C.z + z / d * (RAD + 0.3)), S.knock, 'strangle', { position: P });
      sfx.tangleSqueeze(); sfx.tangleStuck(); juice.shake(LOOK.num('tanglecrown-strangle-shake', 0.16) * (1 + 0.15 * done)); juice.feel('impact-big');
      for (let i = 0; i < 18; i++) { const a = (i + done * 0.37) / 18 * TAU; this.hollow.dust(_a.set(C.x + sin(a) * edge, this.floor + 0.02, C.z + cos(a) * edge), 0.12, 1, 0.25); if (i % 3 === 0) this.bits(_a, 3, 0.006, 0.5); }
      if (this.nth >= all) { this.sub = 2; this.st = 0; this.wind0 = 0; }
      else this.onward();
      return;
    }
    // a lash: back over the root, its lane out from under its neck to the jelly or where it will be, and down it
    if (left > LUNGE) {
      const to = this.ahead(P, left), far = hit ? this.Q : this.beat0, k = clamp(1 - (left - LUNGE) / (far - LUNGE)), follows = left > LUNGE + S.lock || !this.lane;
      this.hitDone = false; this.ease('jaw', 0.25 + 0.7 * smooth(0.4, 0.9, k), 10, dt); this.ease('pitch', -0.35, 9, dt); this.flare = max(this.flare * (1 - 5 * dt), smooth(0.15, 0.5, k));
      const off = this.recoil(dt, follows ? to : null, 0.74 + 0.10 * k, 0.78);
      if (follows && (off < 0.3 || left < LUNGE + S.lock + dt)) {
        this.along(this.neck, _f); const a = this.yaw, x = _f.x + sin(a) * 0.1, z = _f.z + cos(a) * 0.1, len = clamp((to.x - x) * sin(a) + (to.z - z) * cos(a) + 0.22, 0.34, S.reach); this.lay(x, z, a, S.width, max(0.3, min(len, this.toWall(_a.set(x, 0, z), a) - 0.08)), S.height);
      }
      this.lane?.set(k); this.lunged = 0; return;
    }
    const L = this.lane; if (!L) { this.nth++; return; }
    if (!this.lunged) {
      this.lunged = 1; this.poised = null; sfx.tangleStrike(LUNGE); const back = max(0.05, L.len - HEAD * cos(DOWN) * 0.93); this.h0.copy(this.hd); this.h1.set(L.from.x + L.dir.x * back, this.floor - sin(DOWN) * HEAD * 0.93 + 0.01, L.from.z + L.dir.z * back);
      this.along(this.neck, _f); this.n0 = this.neck; this.n1 = clamp(_f.distanceTo(this.h1) / 0.95, 0.5, 1.55);
    }
    const u = clamp(1 - left / LUNGE), k = u * u * (1.6 - 0.6 * u); this.flare = max(0, 1 - u * 2.5); this.jaw = 1; this.pitch = mix(-0.35, DOWN, smooth(0.3, 0.9, u)); this.look = L.a;
    this.payOut(dt, mix(this.n0, this.n1, k)); this.hd.lerpVectors(this.h0, this.h1, k); this.hd.y = mix(this.h0.y, this.h1.y, k);
    if (u < 1) return; this.bite(L, L.len, { dmg: S.lashDmg, knock: S.lashKnock }, 'strangle', P);
    this.unsign(L); this.lane = null; this.nth++; this.onward(); this.pose(0); this.model.snout(_a); this.slam(_a, 0.9); sfx.tangleStuck(); juice.shake(LOOK.num('tanglecrown-strike-shake', 0.18) * 0.7);
  },
  // the blow after the one that has just landed: on the next beat
  onward() { this.beat0 = this.st + onBeat(this.enemies).first(0.75 * this.Q) - this.nth * this.Q; this.timed.beat = this.enemies.beat; this.timed.t = 0; },
  // its neck back up over the root, turning to p; how far (rad) it still has to turn
  recoil(dt, p, high, share) {
    this.payOut(dt, this.neck + clamp(0.95 - this.neck, -4 * dt, 4 * dt)); this.poise(dt, high, share, 11, 0.03);
    const off = p ? this.turnTo(p, 11 * dt) : 0; this.look += clamp(turn(this.yaw - this.look), -12 * dt, 12 * dt); return off;
  },
  // what is left of its old skin goes at the first of it: nothing to hide behind in here now
  crush() {
    const h = this.husk; for (let i = 0; i < h.length; i += 32) { _a.set(h[i], h[i + 1], h[i + 2]); this.fx.burst(_a, LOOK.list('tanglecrown-husk-bits', ['#b7a684', '#6b5a44']), 8, 0.009, 0.5, this.floor); this.hollow.dust(_a, 0.13, 1, 0.3); }
    this.husk = null; this.model.husk.visible = false; sfx.tangleShed();
  },
};
