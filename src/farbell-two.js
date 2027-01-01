// The Farbell's Two of You: what it does on a Bad Night only (the Deep End), mixed into its class (src/farbell.js).
// All fight long it has been your reflection. Now it takes yours and stands it up across the Well:
//
//   the taking   it goes to the side, kneels, and puts its arms in the floor; and over there you climb out of the water
//   the blows    the other you does whatever you do, turned round the point between you: swim left and it swims right. What lands on it lands on you. So every blow is two, one here and one there,
//                and the ground that is free is free for both of you: the first few come only over there, then a pair of circles that overlap, or two strips that make a cross, quicker at the end
//   the letting go   the other you goes under, and it kneels there spent
//
// It has the attack only if its numbers do (`attack "two"` in its bad-night block, content/bosses.kdl), and comes to it by the clock, in the first two parts.
import * as THREE from 'three';
import { buildCharacter, drawnBigger } from './character.js';
import { tintWithBake } from './baked-light.js';
import { tintSkin } from './bell-flex.js';
import { ARENA } from './farbell-tide.js';
import { juice } from './juice.js';
import { LOOK } from './look.js';
import { halfBeat } from './on-beat.js';

const { abs, sin, cos, max, min, exp, hypot, random, PI } = Math, V = () => new THREE.Vector3(), _a = V(), smooth = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const INTERVAL = PI * 2 * 0.381966;           // from one blow's way to the next: never the same one twice running

const BEADS = 14;                             // drops of light in the thread between you

// the other you: the jelly's own body once more, `up` (0..1) how far it has climbed out of the floor
export class Double {
  constructor(boss, player) {
    this.boss = boss; this.pos = V(); this.mid = V(); this.own = new THREE.Color(player.avatar?.look?.color || LOOK.color('friendly', '#5ff0e0')); this.vel = V(); this.up = 0; this.group = new THREE.Group(); this.group.name = 'the other you'; this.group.visible = false; boss.scene.add(this.group);
    const own = player.avatar; if (!own?.look) return; this.avatar = drawnBigger(buildCharacter(own.look, player.cfg.height)); tintWithBake(this.avatar.root); this.group.add(this.avatar.root);      // (as player.js does: the same shaders, built long ago)
    this.lit = LOOK.nums('farbell-double-glow', [0.34, 0.5, 0.035, 0.7]); const tint = new THREE.Color(LOOK.color('farbell-double', '#ff7a4a')), k = LOOK.num('farbell-double-tint', 0.3), seen = new Set();
    this.avatar.root.traverse((o) => { if (!o.isMesh && !o.isSprite) return; o.castShadow = false; o.userData.noCollide = o.userData.noCameraFade = true; for (const m of [].concat(o.material)) if (!seen.has(m)) { seen.add(m); tintSkin(m, tint, k); } }); this.avatar.update(0, { speed: 0, vy: 0 });
  }
  // where the jelly is, turned round `mid`; with a glow of its own, and a thread of light over the floor from one of you to the other
  update(dt, player, on) {
    const B = this.boss, P = player.position, was = this.up, O = this.mid; this.pos.set(2 * O.x - P.x, P.y, 2 * O.z - P.z); this.up = max(0, min(1, this.up + (on ? 1.6 : -2.5) * dt)); this.group.visible = this.up > 0; if (!this.up) return;
    if (!was || (was === 1 && this.up < 1)) { B.say('break', this.pos, 0.5); B.arms.pool(this.pos.x, this.pos.z, 0.07, null, 1); B.arms.splash(_a.copy(this.pos).setY(B.y0 + 0.02), 16, 0.006, 0.6); B.coast.ripples?.push(this.pos.x, this.pos.z, 0.09, 1.2); }
    const g = B.fx.glow, [size, bright, bead, shine] = this.lit; g.hold(_a.copy(this.pos).setY(P.y + 0.04), this.own, size * this.up, bright); for (let i = 1; i < BEADS; i++) { const u = (i + (B.t * 1.5) % 1) / BEADS - 1 / BEADS; g.hold(_a.lerpVectors(this.pos, P, u).setY(B.y0 + 0.012), this.own, bead, this.up * shine * min(1, 6 * u, 6 - 6 * u)); }
    this.group.position.copy(this.pos); this.group.position.y -= (1 - smooth(0, 1, this.up)) * player.cfg.height * 1.5; this.group.rotation.y = player.facing + PI; this.vel.set(-player.velocity.x, player.velocity.y, -player.velocity.z);
    this.avatar?.update(dt, { speed: player.speed, walkSpeed: player.cfg.walkSpeed, grounded: player.grounded, vy: player.grounded ? 0 : player.velocity.y, swim: player.swim, vel: this.vel });
  }
  dispose() { this.group.removeFromParent(); this.avatar?.dispose(); this.avatar = null; }
}

export const TWO = {
  // the clock it comes by; and whether it is time
  tickTwo(dt, player) { const S = this.skill('two'); if (!S) return; this.bends(dt); this.double ||= new Double(this, player); if (this.part < 3 && !this.changing && this.state !== 'comes' && this.state !== 'two') this.nextTwo = (this.nextTwo ?? S.first) - dt; this.double.update(dt, player, this.state === 'two' && this.A.on); },
  // how fast the jelly's way turns (`bend`, rad/s, evened out); so where one that goes round and round will be in `secs`, as well as one that runs straight on
  bends(dt) { const { x, z } = this.ran, w = this.ranWas ||= V(), l = hypot(x, z) * hypot(w.x, w.z); if (dt > 0) this.bend = (this.bend || 0) + ((l > 0.03 ? max(-6, min(6, (w.z * x - w.x * z) / l / dt)) : 0) - (this.bend || 0)) * (1 - exp(-7 * dt)); w.copy(this.ran); },
  goes(P, secs) { const { x, z } = this.ran, b = this.bend || 0, u = abs(b) > 0.05 ? sin(b * secs) / b : secs, v = abs(b) > 0.05 ? (1 - cos(b * secs)) / b : 0, out = this.going2 ||= V(); out.set(P.x + x * u + z * v, this.y0, P.z + z * u - x * v); const l = hypot(out.x, out.z), far = ARENA - 0.06; return l > far ? out.multiplyScalar(far / l).setY(this.y0) : out; },
  twos() { return this.part < 3 && !!this.skill('two') && this.nextTwo <= 0; },
  // the two of you cannot touch, and neither can leave the flat
  apart(P, R, push) { const O = this.A.mid, x = P.x - O.x, z = P.z - O.z, d = hypot(x, z) || 1e-4, by = 2 * R - d, X = O.x - x, Z = O.z - z, far = hypot(X, Z), out = far - (ARENA - R); if (out > 0) { P.x += X / far * out; P.z += Z / far * out; } if (by > 0) { push.x += x / d * by * 20; push.z += z / d * by * 20; } },
  // a blow on the other you: you are both seen to be hit
  shared(at) { this.fx.impact(_a.copy(at).setY(at.y + 0.04), this.color, 0.07, 18); juice.feel('launched'); },

  two(dt, P) {
    const S = this.skill('two'), A = this.A, M = this.model, W = M.want, t = this.st;
    if (this.was === 0) {
      const { Q, first } = this.onBeat(), r = hypot(P.x, P.z), d = hypot(this.at.x, this.at.z) || 1, x = r > 0.02 ? P.x / r : this.at.x / d, z = r > 0.02 ? P.z / r : this.at.z / d, side = x * this.at.z - z * this.at.x > 0 ? 1 : -1; A.mid = this.double.mid.set(x, 0, z).multiplyScalar(min(r - S.apart / 2, S.middle)).setY(this.y0); A.x = A.mid.x - z * side * S.aside - x * S.back; A.z = A.mid.z + x * side * S.aside - z * S.back; A.Q = Q; A.next = first(S.windup); A.n = 0; A.w = random() * PI * 2; A.end = 0; this.nextTwo = S.every; this.say('ribs', this.at, S.windup); for (const a of this.arms.all) if (a.solid > 0) { a.solid = 0; this.letGo(a); } this.say('rage', this.at, 1);
    }
    const kneels = smooth(0.3, 0.7, t), on = A.end ? t - A.end : -1; this.grounded(dt); this.reach(dt, A.x, A.z, 2.4); this.square(dt, P, 6); if (!A.on && !A.end && t > S.takes) { A.on = true; this.say('selves', this.double.pos); }
    W.low = 0.85 * kneels; W.lean = 0.5 * kneels; W.spread = 0.7 * kneels; M.ribs = on < 0 ? 0.6 + 0.4 * sin(t / A.Q * PI) : 0;
    // one blow after another, each shown `shown` beats before it lands, on the song's half beat nearest (so a stun puts only one of them off)
    while (A.n < S.times && t >= A.next - S.shown * A.Q) { const n = A.n++, T = halfBeat(this.enemies, A.next - t - 0.12).at; this.blow2(P, n, T, S); A.last = t + T; A.next = A.last + (n < S.slow ? S.each : S.quick) * A.Q; }
    if (!A.end && A.n >= S.times && t > A.last + 0.35) { A.end = t; A.on = false; this.say('skid'); }
    if (on >= 0) { const k = smooth(0, 0.3, on) * smooth(S.spent, S.spent - 0.35, on); this.brakes = true; W.lids = 1 - 0.65 * k; W.stun = 0.3 * k; if (on > S.spent) this.next(); }
  },
  // Blow `n`, `T` s from now: a circle where the jelly is and one where its way is taking it, or a cross on that; and the same over there, turned round the middle. Whichever of you stands in any of them is hit
  blow2(P, n, T, S) {
    const A = this.A, O = A.mid, to = this.goes(P, T), w = A.w += INTERVAL, more = { T, S, what: 'two', long: S.long, twin: this.double.pos }, across = (v, c) => 2 * c - v;
    if (n >= S.easy && n % 2) { for (const there of [false, true]) { const x = there ? across(to.x, O.x) : to.x, z = there ? across(to.z, O.z) : to.z, k = there ? 1 : -1; let yaw = there ? w + PI / 2 : w; if ((sin(yaw) * (O.x - P.x) + cos(yaw) * (O.z - P.z)) * k > 0) yaw += PI; const dx = sin(yaw), dz = cos(yaw); this.strike('slap', x - dx * S.reach / 2, z - dz * S.reach / 2, { ...more, yaw, reach: S.reach, long: S.reach }); } return; }      // (each arm falls toward your side, so that neither of you is behind one)
    let x = to.x, z = to.z; if (hypot(x - P.x, z - P.z) < S.off * 0.5) { x = P.x + sin(w) * S.off; z = P.z + cos(w) * S.off; }      // (one that stands still has it beside it)
    if (n >= S.easy) this.strike('grab', P.x, P.z, { ...more, yaw: w }); else { x = P.x; z = P.z; } this.strike('grab', across(x, O.x), across(z, O.z), { ...more, yaw: w + PI });
  },
};
