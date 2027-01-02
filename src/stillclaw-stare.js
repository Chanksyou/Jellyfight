// The Stillclaw's Dead Still: what it does on a Bad Night only (the Deep End), mixed into its class (src/stillclaw.js).
// It lay so still that it was taken for a hill. Now it is your turn:
//
//   the hush     everything that stands crumbles, so there is nothing to hide behind; its eyes shut, and nothing moves
//   it looks     its eyes snap open and the night goes black round them. A claw hangs over you, and the place where you stand fills under you. Whatever swims or hops now is struck that instant, however fast it is
//   it blinks    the night comes back: one beat, a little more at first, to be out from under the claw (a hop gets you going faster than a swim), which comes down on the beat; and half a beat later its eyes are open again, so you have stopped by then
//
// So it goes round, each look as long as it likes. Then it has stared itself dull, and stands there open. It reads what the jelly is told to do (`player.wish`), not how it moves, so a knock or a slide is never a fault.
// It has the attack only if its numbers do (`attack "stare"` in its bad-night block, content/bosses.kdl), and comes to it by the clock, not by weight.
import * as THREE from 'three';
import { blastHits } from './vfx.js';
import { halfBeat } from './on-beat.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';

const { sin, cos, max, min, atan2, exp, hypot } = Math, V = () => new THREE.Vector3(), _a = V(), _b = V();
const smooth = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const LASH = 0.07;                           // s the small claw takes to whoever moved

export const STARE = {
  // the clock it comes by; and whether it is time
  tickStare(dt) { const S = this.skill('stare'); if (S && !this.dead && this.state !== 'first' && this.state !== 'stare') this.nextStare = (this.nextStare ?? S.first) - dt; },
  stares() { return !!this.skill('stare') && this.nextStare <= 0 && !this.queue.length; },

  stare(dt, P) {
    const S = this.skill('stare'), A = this.A, M = this.model, W = M.want, t = this.st, [big, small] = M.claws;
    if (this.was === 0) { A.n = A.gone = 0; A.look = halfBeat(this.enemies, S.hush).at; A.shut = A.hit = 0; this.nextStare = S.every; sfx.stillHush(); this.dread.dark(0.15, 0.5); this.dread.gust(0, 0.6); this.worn.stop(); for (const l of this.worn.left) l.life = min(l.life, l.t + 0.6); }      // (it comes alone: nothing of theirs is left to run from)
    if (t < A.look && !A.n) if (t > 0.25 + 0.1 * A.gone && this.salt.standing.length) { A.gone++; this.salt.crumble(this.salt.standing[0]); sfx.stillCrumble(0.4); }
    if (A.end) return this.dull(dt, t - A.end, S);

    const times = this.due ? A.n : S.times;                                                                // (down to its last throw it looks no more: its Health waits on that)
    if (t >= A.look && t >= A.hit && A.n < times) {                                                        // its eyes open
      const { Q } = halfBeat(this.enemies, 0), more = Math.floor(Math.random() * (S.most - S.least + 1)); A.n++; A.from = t; A.seen = false;
      A.shut = t + halfBeat(this.enemies, (S.least + more) * Q / 2 - 0.05).at; A.hit = A.shut + (A.n <= S.easy ? 1.5 : 1) * Q; A.look = A.hit + Q / 2; A.fell = false;
      A.mark = this.sign('disc', P.x, P.z, { r: S.radius }); this.dread.dark(1, 0.1); this.dread.beat(1, 0.1); sfx.stillHeart(1); sfx.stillFace(); juice.shake(0.05);
    }
    const looking = A.from !== undefined && t < A.shut, on = t - A.from, left = A.hit - t, c = big, x = A.mark?.x ?? P.x, z = A.mark?.z ?? P.z;
    W.brows = 1; W.still = looking || !A.n ? 1 : 0; W.lids = looking ? 1.45 : 0; W.cracks = looking ? 1 : 0.1; W.rate = 12; W.high = 0.25; W.mouth = 0;
    if (looking) {
      this.drive(dt, 0, 0, 30); this.turnTo(dt, atan2(x - this.at.x, z - this.at.z), 14);
      if (on < S.grace) A.mark.move(P.x, P.z);
      else if (!A.seen && (this.player.wish || 0) > 0.2) { A.seen = true; A.lash = t + LASH; small.guard = false; small.blow(_a.copy(P).setY(P.y + 0.04), _b.subVectors(P, this.at).setY(-0.1).normalize(), LASH + dt); sfx.stillFlick(); this.snarl = 0.3; }
    } else if (A.n) { if (this.now(A.shut)) { this.dread.dark(0.15, 0.12); this.dread.beat(0, 0.2); sfx.stillRaise(max(0.2, left)); } if (left > S.falls) this.reachFor(dt, x, z, S.off, 0.72, S.comes); else this.drive(dt, 0, 0, 30); this.turnTo(dt, atan2(x - this.at.x, z - this.at.z), 12); }
    if (A.lash && t >= A.lash) { A.lash = 0; A.back = t + 0.3; this.slam(P.x, P.z, P.x - this.at.x, P.z - this.at.z, 0.6, 0.08); this.struck(S.seen, _a.copy(this.at).setY(P.y), S.knock, 'stare', P, 0.06, 0); }
    if (A.lash || A.back > t) { small.guard = false; small.hot = 1; small.open = 0; } else { if (A.back) { small.free(); A.back = 0; } small.guard = true; }
    if (!A.mark) { big.guard = true; if (A.n >= times && t > A.hit + 0.2) { A.end = t; this.mood(this.part, 1.2); } return; }

    // the big claw: over the place from the moment it looks, and down on it in the dark of its eyes
    A.mark.set((t - A.from) / (A.hit - A.from)); const dx = x - this.at.x, dz = z - this.at.z, l = hypot(dx, dz) || 1e-3; c.guard = false; c.hot = smooth(0.9, 0.1, left);
    if (left > S.falls) { c.open = 0.8; c.w = 14; c.to.set(x - dx / l * 0.12, this.y0 + 0.62, z - dz / l * 0.12); c.way.set(dx / l * 0.5, -0.8, dz / l * 0.5).normalize(); W.pitch = -0.12; W.crouch = looking ? 0.2 : 0.7; }
    else if (!A.fell) { A.fell = true; c.blow(_a.set(x, this.y0 + 0.03, z), _b.set(dx / l * 0.35, -1, dz / l * 0.35).normalize(), left + dt, { past: 0.03 }); }
    if (t < A.hit) return;
    A.mark = this.unsign(A.mark); sfx.stillSet(); juice.shake(0.16); this.slam(x, z, dx / l, dz / l, 1, 0.12); if (blastHits(_a.set(x, this.y0, z), S.radius, P, this.body)) this.struck(S.dmg, _a, S.knock, 'stare', P, 0.06, 0); if (this.salt.standing.length > 2) this.salt.crumble(this.salt.standing[0]); this.salt.put([{ x, z }], { r: 0.045, h: 0.06 });      // (low, and three at most: it must never wall the jelly in, or hide it)
  },
  // it has stared itself dull: its lids hang, both claws lie there
  dull(dt, on, S) {
    const W = this.model.want; this.open = true; this.drive(dt, 0, 0, 16); W.lids = 0.3 + 0.12 * sin(on * 5); W.brows = 0; W.cracks = 0.1 + 0.3 * exp(-on * 3); W.high = 0.19; W.pitch = 0.16 - 0.04 * sin(on * 6); W.mouth = 0.4 + 0.2 * sin(on * 6); W.rate = 6; for (const c of this.model.claws) c.guard = true;
    if (on > S.spent) { this.idle = on; this.next(); }
  },
};
