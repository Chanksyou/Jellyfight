// The Stillclaw's own attacks (src/stillclaw.js: how it picks among these). Mixed into its class. Each is a state: `name(dt, P)`, this.st s in; it ends with this.next().
// `this.A` is what one of them has to remember, new each time.
//
//   set      Set Down: the big claw comes down along a lane, and a wall of salt stands where it lay. Then (now and then at first, later always) the small one follows from the other side, where you have gone, and in the end both at once, wide, and a wave
//   flick    the small claw turns a standing piece to point at you, and shoots it down a lane; it stays where it stops
//   sidle    it turns side-on and runs across the pan, through every wall on its way; it may turn at the edge and come back, later the oftener. If it broke one, it trips: on its back for `tripped` s
//   growl    its shell rattles, and every standing piece bursts, along its own length
//   gate     both claws swing shut before it, and a bent wall stands where they met. Later a Set Down or a Growl may come straight after
//   over     it stands tall and walks over you, a foot at a time; every other foot leaves a stump. Under its middle nothing lands, and its belly is soft
//   leap     Drop In: it sinks, dead still, and is gone, straight up; its shadow comes after you, stops, and all of it lands there. A wave runs out from under it through the floor: hop it. It may go straight up once more; then its legs are stuck
//   offer    the whole floor will bristle, but for a circle between its claws. Its face is right there. Then the claws shut
//   throwing once, near the end: it tears up everything that stands and throws it at you, and is spent
//
// Every blow: the whole of it coils away from where it will go (crouch, pitch, roll; the other claw braces), it holds its breath for `HOLD` s, nothing moving; then the blow, there on the very
// frame its Warning is full (claws[i].blow), where `slam` has everything answer; and it is stuck there, tugs, and drags itself free.
import * as THREE from 'three';
import { arcHits, blastHits, laneHits, ringHits } from './vfx.js';
import { juice } from './juice.js';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { sfx } from './sfx.js';
import { PAN } from './stillclaw-pan.js';

const { sin, cos, max, min, hypot, atan2, abs, PI, exp } = Math, V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), UP = new THREE.Vector3(0, 1, 0);
const smooth = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, turn = (a) => atan2(sin(a), cos(a)), shake = (n, d) => juice.shake(LOOK.num('stillclaw-' + n + '-shake', d));
const FAR = 0.88, WIDE = 0.58;               // how far from the middle its own middle can run; half as wide as it is, claws held in (m)
const HOLD = 0.2, TUG = 0.45;                // s it holds its breath before a blow; s from one tug at a stuck limb to the next
const braced = (left, falls) => (left < falls + HOLD && left > falls ? 1 : 0), tug = (t) => max(0, sin(PI * min(1, (t % TUG) / 0.2)));
// how far (x, z) can go along (ux, uz) before it is `r` from the middle of the pan
const upTo = (x, z, ux, uz, r) => { const b = x * ux + z * uz, c = x * x + z * z - r * r; return c > 0 && b > 0 ? 0 : max(0, -b + Math.sqrt(max(0, b * b - c))); };
const LEGS = [0, 3, 1, 2];                   // the order its feet come down in, Walk Over

export const ATTACKS = {
  // ---------------------------------------------------------------- Set Down
  set(dt, P) {
    const S = this.skill('set'), A = this.A, M = this.model, W = M.want, t = this.st;
    if (this.was === 0) { A.blows = this.part > 1 ? this.part : 1 + (Math.random() < S.twice); A.i = 0; A.from = 0; A.hit = this.wind(S); A.f = M.face; }
    const both = A.i === 2, lock = both ? S.wideLock : S.lock, wind = A.hit - A.from, left = A.hit - t, done = A.i >= A.blows;
    if (A.lies && t > A.from + 0.3 && !done) { for (const c of A.lies) c.free(); A.lies = null; sfx.stillDrag?.(0.3); } if (A.lies && !done) for (const c of A.lies) c.guard = false;          // (in a run of blows the last one is torn free as the next goes up)
    if (!done) {
      const C = both ? M.claws : [M.claws[A.i]], side = both ? 0 : C[0].side, up = smooth(0, 0.45, t - A.from);
      if (!A.lane) { sfx.stillRaise(wind); A.lane = this.sign('strip', this.at.x, this.at.z, { width: both ? S.wide : S.width, len: 1, height: S.height }); }
      if (left > lock) { this.square(dt, P, 9); this.stalk(dt, P, S.reach * 0.72, S.comes); A.x = this.at.x; A.z = this.at.z; A.f = M.face; A.len = max(0.7, min(S.reach, upTo(A.x, A.z, sin(A.f), cos(A.f), PAN + 0.02))); A.lane.move(A.x, A.z); A.lane.turn(A.f); A.lane.size(both ? S.wide : S.width, A.len); }
      else { this.turnTo(dt, A.f, 12); this.drive(dt, 0, 0, 16); }
      A.lane.set((t - A.from) / wind); const s = sin(A.f), k = cos(A.f); W.brows = 1; W.lids = 1.3; W.rate = 9;
      W.still = braced(left, S.falls); W.pitch = -0.24 * up; W.roll = 0.17 * side * up; W.crouch = 0.75 * up; W.high = 0.27; W.mouth = 0.4 * up; if (this.now(A.hit - S.falls - HOLD) && (both || A.blows === 1)) sfx.stillHush?.();
      if (left > S.falls) for (const c of M.claws) {
        if (C.includes(c)) { c.guard = false; c.to.set(this.at.x + s * 0.16 + k * c.side * 0.34, this.y0 + 0.46 + 0.66 * up, this.at.z + k * 0.16 - s * c.side * 0.34); c.way.set(-s * 0.35, 1, -k * 0.35).normalize(); c.w = 8; c.open = 0.7 * up; c.hot = smooth(0.8, 0.2, left); }
        else if (!A.lies) { c.guard = false; c.w = 9; c.open = 0.2; c.to.set(this.at.x + s * 0.62 + k * c.side * 0.56, this.y0 + 0.05, this.at.z + k * 0.62 - s * c.side * 0.56); c.way.set(s * 0.8 + k * c.side * 0.3, -0.5, k * 0.8 - s * c.side * 0.3).normalize(); }          // (the other one plants itself)
      } else {
        W.crouch = 0; W.pitch = 0.22; W.high = 0.22; W.rate = 18; W.mouth = 1; C.forEach((c) => { const out = both ? c.side * S.wide * 0.3 : 0; if (!A.fell) c.blow(_a.set(A.x + s * A.len * 0.96 + k * out, this.y0 + 0.03, A.z + k * A.len * 0.96 - s * out), _b.set(s, -0.12, k).normalize(), left + dt, { lift: 0.22, past: 0.04 }); c.open = 0; c.hot = 1; }); A.fell = true;
      }
      if (!this.now(A.hit)) return;
      A.lane = this.unsign(A.lane); _d.set(s, 0, k); if (both) sfx.stillGate(); else sfx.stillSet(); shake('set', 0.22); for (const r of [0.55, 0.78]) this.thud(_a.set(A.x + s * A.len * r, 0, A.z + k * A.len * r), 0.9); this.slam(A.x + s * A.len * 0.9, A.z + k * A.len * 0.9, s, k, both ? 1.4 : A.i ? 0.9 : 1.1, 0.16, A.f, A.len * 0.5);
      const w = both ? S.wide : S.width; if (laneHits(_a.set(A.x, this.y0, A.z), _d, A.len, w, S.height, P, this.body)) this.struck(S.dmg, _a.copy(P).addScaledVector(_d, -0.1), S.knock, 'set');
      const at = (d) => ({ x: A.x + s * d, z: A.z + k * d }); if (A.i === 1 || A.len < S.from + 0.2) this.salt.put([at(A.len * 0.85)], { r: 0.055, h: 0.22 }); else this.salt.put([at(S.from), at((S.from + A.len) / 2), at(A.len * 0.97)]);      // (the small one only leaves a stump)
      A.lies = C; A.i++; A.from = A.hit; A.fell = false; if (A.i < A.blows) A.hit += A.i === 2 ? S.wideNext : S.next; else { A.free = A.hit + [S.stay, S.stay2, S.stay3][A.blows - 1]; } return;
    }
    // stuck: it tugs, and tugs, and drags it out
    const on = t - A.hit, out = A.free - t, after = S.after; if (A.blows > 2 && !A.waved && on >= after) { A.waved = true; this.wave(A.x + sin(A.f) * A.len * 0.9, A.z + cos(A.f) * A.len * 0.9, on - after); } W.rate = 14; W.brows = on < 0.4 ? 1 : 0; W.high = 0.22; W.pitch = 0.2 - 0.16 * tug(on) * (out > 0 ? 1 : 0); W.mouth = 0.4 + 0.5 * tug(on); W.crouch = 0.4 * tug(on); this.open = A.blows > 2; if (this.open) W.lids = 0.5; this.drive(dt, 0, 0, 16); for (const c of A.lies) { c.hot = exp(-on * 4); if (out > 0) c.guard = false; }
    if (this.now(A.free)) { for (const c of A.lies) c.free(); sfx.stillDrag?.(0.35); this.grit(A.lies[0].tip, 1, 6); } if (out < -0.15) { this.idle = on; this.next(); }
  },

  // ---------------------------------------------------------------- Flick
  // the piece it can shoot at the jelly from here, or null: one its small claw can get behind, with none of itself in the way
  flickable(P) {
    const S = this.skill('flick'); let best = null, most = 9; for (const q of this.salt.list) { if (!q.on) continue; const dx = P.x - q.mid.x, dz = P.z - q.mid.z, d = hypot(dx, dz); if (d < S.least) continue; const u = ((this.at.x - q.mid.x) * dx + (this.at.z - q.mid.z) * dz) / (d * d);
      if (u > 0 && u < 1.2 && hypot(q.mid.x + dx * u - this.at.x, q.mid.z + dz * u - this.at.z) < 0.48) continue; const w = hypot(q.mid.x - this.at.x, q.mid.z - this.at.z) + 0.3 * d; if (w < most) { most = w; best = q; } } return best;
  },
  flick(dt, P) {
    const S = this.skill('flick'), A = this.A, M = this.model, c = M.claws[1], W = M.want, wind = this.wind(S), t = this.st, left = wind - t; c.guard = false; W.brows = 0.8;
    if (this.was === 0) { A.q = this.flickable(P); if (!A.q) return this.next(); sfx.stillCock(wind); }
    const q = A.q; if (t < wind && !q.on) return this.next();                            // (something else broke it: nothing to shoot)
    if (left > S.lock) A.way = atan2(P.x - q.mid.x, P.z - q.mid.z);
    const s = sin(A.way), k = cos(A.way);
    if (t < wind) {                                                                       // it grinds round to point at you
      const to = turn(A.way - this.salt.way(q)), by = abs(to) > PI / 2 ? to - Math.sign(to) * PI : to; if (q.pts.length > 1) this.salt.turn(q, max(-5 * dt, min(5 * dt, by))); if (abs(by) > 0.06 && left > S.lock) { q.jolt = max(q.jolt, 0.35); this.grit(q.mid, dt, 14); }
      const o = this.salt.reach(q, s, k); A.along = o.along; A.len = max(0.15, upTo(q.mid.x, q.mid.z, s, k, PAN - 0.03) - o.along); A.wide = max(S.width, 2 * q.r + 0.06);
      if (left > S.lock) { A.lane ||= this.sign('strip', q.mid.x, q.mid.z, { width: A.wide, len: 1, height: S.height }); A.lane.move(q.mid.x, q.mid.z); A.lane.turn(A.way); A.lane.size(A.wide, A.len + o.along); } A.lane?.set(t / wind);
      const bx = q.mid.x - s * (o.along + 0.05 + 0.10 * smooth(0.5, 0.05, left)), bz = q.mid.z - k * (o.along + 0.05 + 0.10 * smooth(0.5, 0.05, left)); this.reachFor(dt, bx, bz, 0.98, 0.8, left > S.lock ? 0.7 : 0); this.turnTo(dt, atan2(q.mid.x - this.at.x, q.mid.z - this.at.z), 7);
      c.to.set(bx, this.y0 + 0.10, bz); c.way.set(q.mid.x - this.at.x, -0.12, q.mid.z - this.at.z).normalize(); c.w = 10; c.open = 0.15; c.hot = smooth(0.8, 0.2, left); const coil = smooth(0, 0.6, t); W.roll = 0.20 * coil; W.crouch = 0.6 * coil; W.pitch = -0.08 * coil; W.still = braced(left, S.falls); W.lids = 1.3;
      if (left < S.falls) { W.roll = -0.16; W.crouch = 0; W.rate = 20; if (!A.fell) { A.fell = true; c.blow(_a.set(q.mid.x - s * o.along * 0.8, this.y0 + 0.09, q.mid.z - k * o.along * 0.8), _b.copy(c.way), left + dt); } } return;
    }
    if (this.now(wind)) { A.lane.set(1); A.lane.fade(0.45); q.fast = true; q.crack = 0; A.gone = 0; sfx.stillFlick(); sfx.stillSlide(A.len / S.speed); this.slam(q.mid.x - s * A.along, q.mid.z - k * A.along, s, k, 0.7, 0.1); shake('flick', 0.1); }
    c.hot = exp((wind - t) * 6); if (t > wind + 0.16) { c.free(); c.guard = true; } W.rate = 14; W.roll = -0.18 * exp((wind - t) * 4); this.drive(dt, 0, 0, 14); this.square(dt, P, 4);
    if (q.fast && q.on) {                                                                 // and there it goes
      const v = S.speed * (A.gone > A.len * 0.7 ? 1 - 0.75 * (A.gone - A.len * 0.7) / (A.len * 0.3) : 1); let go = min(v * dt, A.len - A.gone), stop = A.len - A.gone - go < 0.004;
      for (const o of this.salt.list) if (o.on && o !== q && this.salt.from(o, q.mid.x + s * (A.along + go), q.mid.z + k * (A.along + go)).d < o.r + 0.03) { stop = true; go = 0; o.jolt = 1; sfx.stillCrumble(0.3); this.thud(_a.set(q.mid.x + s * A.along, 0, q.mid.z + k * A.along), 0.6); break; }
      this.salt.shift(q, q.mid.x + s * go, q.mid.z + k * go); A.gone += go; this.grit(_a.set(q.mid.x - s * A.along, this.y0, q.mid.z - k * A.along), dt, 40); if ((A.mark = (A.mark || 0) + go) > 0.12) { A.mark = 0; this.fx.splat(_a.setY(this.y0), this.salt.dust[1], 0.05, 'dust'); }
      if (P.y < this.y0 + q.h && this.salt.from(q, P.x, P.z).d < q.r + this.body.radius + 0.02) this.struck(S.dmg, _a.set(P.x - s * 0.1, P.y, P.z - k * 0.1), S.knock, 'flick');
      if (stop) { A.lane = this.unsign(A.lane); q.fast = false; q.jolt = 1; A.end = t; }
    }
    if ((A.end && t > A.end + S.rest) || t > wind + 3) { q.fast = false; this.next(); }
  },

  // ---------------------------------------------------------------- Sidle
  // how far it can run toward the jelly from here (m)
  runway(P) { const a = atan2(P.x - this.at.x, P.z - this.at.z); return upTo(this.at.x, this.at.z, sin(a), cos(a), FAR); },
  sidle(dt, P) {
    const S = this.skill('sidle'), A = this.A, M = this.model, W = M.want, t = this.st; W.brows = 1;
    if (this.was === 0) { A.broke = A.n = 0; A.more = (this.part > 2) + (Math.random() < S.more * min(2, this.part)); A.from = 0; A.go = this.wind(S); }
    if (A.end) {
      // on its back, or only out of breath
      const on = t - A.end, lies = A.broke ? S.tripped : S.bare + S.tired * A.n; this.open = true; W.rate = 9; this.drive(dt, 0, 0, 12, FAR);
      if (A.broke) { W.tipped = smooth(0, 0.3, on) * smooth(lies, lies - 0.35, on); W.roll = 0; W.brows = 0; W.mouth = 0.5; if (this.now(A.end + 0.3)) { this.slam(this.at.x, this.at.z, 0, 0, 1.4, 0.35); shake('sidle', 0.14); } } else { W.pitch = 0.14 - 0.05 * sin(on * 7); W.high = 0.18; W.lids = 0.5; W.brows = 0; W.mouth = 0.5 + 0.3 * sin(on * 7); }
      if (on > lies) { this.idle = lies; this.next(); } return;
    }
    const wind = A.go - A.from, left = A.go - t;
    if (!A.lane) { sfx.stillTurn(); A.way = atan2(P.x - this.at.x, P.z - this.at.z); A.side = turn(A.way - M.face) >= 0 ? -1 : 1; A.gone = 0; A.aimed = false; A.lane = this.sign('strip', this.at.x, this.at.z, { width: S.width, len: 1, yaw: A.way, height: S.height }); }
    if (left > S.lock) A.way += max(-2.4 * dt, min(2.4 * dt, turn(atan2(P.x - this.at.x, P.z - this.at.z) - A.way)));
    const s = sin(A.way), k = cos(A.way), f = M.face, claws = (up, w) => { for (const c of M.claws) { c.guard = false; c.w = w; c.open = 0.8; c.to.set(this.at.x + sin(f) * 0.42 + cos(f) * c.side * (0.5 - 0.1 * up), this.y0 + 0.35 + 0.4 * up, this.at.z + cos(f) * 0.42 - sin(f) * c.side * (0.5 - 0.1 * up)); c.way.set(cos(f) * c.side * 0.4 + sin(f) * 0.3, 1, -sin(f) * c.side * 0.4 + cos(f) * 0.3).normalize(); } };      // (its claws up out of the way, and wide)
    if (t < A.go) {
      if (left > S.lock || !A.aimed) { A.aimed = true; A.run = max(0.05, upTo(this.at.x, this.at.z, s, k, FAR)); A.x = this.at.x; A.z = this.at.z; A.back = min(S.back, upTo(A.x, A.z, -s, -k, 0.97)); A.lane.size(S.width, A.run + WIDE); A.lane.turn(A.way); A.lane.move(A.x, A.z); }
      A.lane.set((t - A.from) / wind); this.turnTo(dt, A.way + A.side * PI / 2, 9); const up = smooth(0, 0.4, t - A.from), back = A.back * smooth(0.62, 0.24, left); this.at.x = A.x - s * back; this.at.z = A.z - k * back;
      W.roll = A.side * -0.24 * smooth(0.6, 0.2, left); W.crouch = 0.9 * up; W.high = 0.22; W.still = braced(left, 0.02); W.growl = 0.7 * smooth(0.9, 0.4, left) * (left > HOLD + 0.02 ? 1 : 0); W.mouth = 0.6 * up; claws(up, 9); for (const c of M.claws) c.hot = smooth(0.7, 0.15, left); if (this.now(A.go - HOLD)) sfx.stillHush?.(); return;
    }
    const far = A.run + A.back, T = 0.05, full = (u) => S.speed * (u - T * (1 - exp(-u / T)));      // (from a stand to all it has in a tenth of a second)
    if (this.now(A.go)) { A.lane.set(1); A.lane.fade(0.45); sfx.stillRun(far / S.speed); sfx.stillScuttle?.(far / S.speed); shake('sidle', 0.14); this.slam(this.at.x - s * 0.3, this.at.z - k * 0.3, -s, -k, 0.8, 0.2); }
    const go = min(full(t - A.go), far); this.at.x = A.x + s * (go - A.back); this.at.z = A.z + k * (go - A.back); A.gone = go; W.rate = 16; W.roll = A.side * 0.24; W.high = 0.23; W.mouth = 1; W.roar = 0.6; claws(1, 16); this.turnTo(dt, A.way + A.side * PI / 2, 14); this.grit(_a.copy(this.at).setY(this.y0), dt, 60);
    if (laneHits(_a.set(this.at.x - s * 0.25, this.y0, this.at.z - k * 0.25), _b.set(s, 0, k), 0.25 + WIDE, S.width, S.height, P, this.body)) this.struck(S.dmg, _c.copy(P).addScaledVector(_b, -0.1), S.knock, 'sidle');
    for (const q of this.salt.standing) if (this.salt.from(q, this.at.x + s * 0.25, this.at.z + k * 0.25).d < 0.36 + q.r) { A.broke++; this.salt.crumble(q, 'burst'); sfx.stillSmash(); shake('smash', 0.16); _a.set(q.mid.x, this.y0 + 0.1, q.mid.z); this.fx.impact(_a, this.color, 0.09, 22); this.dread.spray(_a, _d.set(s, 0.7, k).normalize(), 1); M.jolt(_d.set(-s, 0.1, -k).normalize(), 0.5); }
    this.trample(this.at.x + s * 0.2, this.at.z + k * 0.2, 0.42, s, k, S.bugDmg);
    if (go < far - 1e-4) return;
    A.lane = this.unsign(A.lane); shake('sidle', 0.14); this.slam(this.at.x + s * 0.4, this.at.z + k * 0.4, s, k, 0.8, 0.2);                 // its feet dig in at the edge
    if (A.more && !A.broke && this.runway(P) > 0.5) { A.more--; A.n++; A.from = t; A.go = t + S.again; } else { A.end = t; if (A.broke) sfx.stillTip(); }
  },
  // what its feet do to the bugs of its own swarm
  trample(x, z, r, s, k, dmg) { for (const e of this.enemies.list) if (!e.proxy && !e.dead && !e.T.fly && hypot(e.pos.x - x, e.pos.z - z) < r + e.r && !(e.trodT > this.t)) { e.trodT = this.t + 0.5; e.guards = 0; bus.emit('damage_taken', { targetId: e.id, amount: dmg, color: '#f2f6fa', source: 'stillclaw' }); bus.emit('knockback', { targetId: e.id, dir: new THREE.Vector3(s, 0, k), force: 0.8 }); } },

  // ---------------------------------------------------------------- Growl
  growl(dt, P) {
    const S = this.skill('growl'), A = this.A, M = this.model, W = M.want, wind = this.wind(S), t = this.st;
    if (this.was === 0) {
      sfx.stillGrowl(wind); const near = (q) => hypot(q.mid.x - this.at.x, q.mid.z - this.at.z), R = {};
      // along its own length, `past` m beyond it all round: a long piece a lane, a stump a disc
      A.each = this.salt.standing.sort((a, b) => near(a) - near(b)).map((q, i) => {
        const a = this.salt.way(q), s = sin(a), k = cos(a), at = wind + i * S.apart; if (q.pts.length < 2) { const r = q.r + S.least + S.past; return { q, r, at, m: this.sign('disc', q.mid.x, q.mid.z, { r, height: S.height }) }; }
        let lo = 0, hi = 0, l = 0, g = 0; for (const p of q.pts) { const x = p.x - q.mid.x, z = p.z - q.mid.z, u = x * s + z * k, v = x * k - z * s; lo = min(lo, u); hi = max(hi, u); l = min(l, v); g = max(g, v); }
        const by = q.r + S.past, c = (l + g) / 2; R.x = q.mid.x + s * (lo - by) + k * c; R.z = q.mid.z + k * (lo - by) - s * c; return { q, s, k, at, m: this.sign('strip', R.x, R.z, { width: g - l + 2 * by, len: hi - lo + 2 * by, yaw: a, height: S.height }) };
      });
    }
    const k = t / wind, up = smooth(wind, wind + 0.12, t) * smooth(wind + 0.7, wind + 0.4, t), hold = braced(wind - t, 0.02); this.square(dt, P, 3); this.drive(dt, 0, 0, 12);
    W.growl = hold ? 0 : smooth(0, 0.9, k) * (t < wind + 0.3 ? 1 : 0); W.still = hold; W.crouch = smooth(0, 0.7, k) * (t < wind ? 1 : 0); W.high = 0.21 + 0.03 * up; W.threat = 0.8 * up; W.roar = up; W.rate = t < wind ? 6 : 18; W.lids = 1 - 0.5 * smooth(0, 0.8, k) * (1 - up); W.brows = 1; W.mouth = t < wind ? 0.3 + 0.4 * k : max(0.3, up); for (const c of M.claws) c.hot = t < wind ? 0.5 * k : up;
    if (this.now(wind)) { sfx.stillRoar?.(0.7); this.dread.quake(this.at.x, this.at.z, 0.9); juice.feel('impact'); }
    for (const o of A.each) {
      if (!o.m) continue; o.m.set(t / o.at); o.q.crack = smooth(0.1, 0.95, t / o.at); if (t < o.at) { if (!o.q.on) o.m = this.unsign(o.m); continue; }
      const { x, z, width, len, r } = o.m, hit = o.q.on && (o.s === undefined ? blastHits(_a.set(x, this.y0, z), r, P, this.body) : laneHits(_a.set(x, this.y0, z), _b.set(o.s, 0, o.k), len, width, S.height, P, this.body)); o.m = this.unsign(o.m); if (!o.q.on) continue;
      _a.set(o.q.mid.x, this.y0, o.q.mid.z); this.salt.crumble(o.q, 'burst'); sfx.stillBurst(A.n = (A.n || 0) + 1); shake('burst', 0.12); this.fx.impact(_c.copy(_a).setY(this.y0 + 0.08), this.color, 0.11, 26); this.fx.burst(_c, this.salt.dust, 14, 0.008, 1.2, this.y0); this.dread.spray(_c, UP, 0.9); this.dread.scar(o.q.mid.x, o.q.mid.z, 0.14);
      if (hit) this.struck(S.dmg, _b.set(o.q.mid.x, this.y0, o.q.mid.z), S.knock, 'growl');
    }
    if (t > wind + A.each.length * S.apart + S.rest) this.next();
  },

  // ---------------------------------------------------------------- Gate
  gate(dt, P) {
    const S = this.skill('gate'), A = this.A, M = this.model, W = M.want, wind = this.wind(S), t = this.st, left = wind - t, L = max(0, -left); W.brows = 1;
    if (this.was === 0) { sfx.stillCreak(wind); A.w = this.sign('wedge', this.at.x, this.at.z, { r: S.reach, half: S.half, height: S.height }); A.from = S.half; }
    if (left > S.lock) { this.square(dt, P, 8); { const far = hypot(this.at.x, this.at.z) || 1, go = min(1.6, far * 8); this.drive(dt, -this.at.x / far * go, -this.at.z / far * go, 10); }      // (it backs off to the middle: from there a jelly before it can always step back out of reach)
      A.w.move(this.at.x, this.at.z); A.w.turn(M.face); A.f = M.face; A.x = this.at.x; A.z = this.at.z; } else { this.turnTo(dt, A.f, 12); this.drive(dt, 0, 0, 16); } A.w?.set(t / wind);
    // wide open, reared back; then both of them in, faster and faster
    const f = A.f, u = max(0, min(1, 1 - left / S.shuts)), up = smooth(0, 0.45, t);
    if (left > S.shuts) { for (const c of M.claws) { const b = f + c.side * (S.half + 0.2) * (0.6 + 0.4 * up); c.guard = false; c.to.set(this.at.x + sin(b) * S.reach * 0.82, this.y0 + 0.10 + 0.30 * up, this.at.z + cos(b) * S.reach * 0.82); c.way.set(sin(b), 0.35 * up, cos(b)).normalize(); c.w = 9; c.open = 0.9 * up; c.hot = smooth(0.8, 0.25, left); } W.high = 0.27; W.pitch = -0.2 * up; W.crouch = 0.6 * up; W.threat = 0.5 * up; W.mouth = 0.8 * up; W.still = braced(left, S.shuts); if (this.now(wind - S.shuts - HOLD)) sfx.stillHush?.(); return; }
    if (!A.fell) { A.fell = true; for (const c of M.claws) { const b = f + c.side * 0.07; c.blow(_a.set(A.x + sin(b) * S.reach * 0.92, this.y0 + 0.06, A.z + cos(b) * S.reach * 0.92), _b.set(sin(f - c.side * 0.35), -0.05, cos(f - c.side * 0.35)), left + dt, { past: 0.02 }); } }
    W.rate = 18; W.high = 0.22; W.pitch = 0.18 * exp(-L * 3) - 0.1 * tug(L) * (L > 0.2 ? 1 : 0); W.mouth = 0.8 * exp(-L * 3); for (const c of M.claws) { c.open = 0; c.hot = exp(-L * 5); if (t < wind + S.stay) c.guard = false; }
    // shut: each side sweeps in to the middle
    if (!A.gone && t < wind + dt) { const to = S.half * (1 - u * u); _a.set(A.x, this.y0, A.z); for (const s of [1, -1]) if (arcHits(_a, 0.2, S.reach, f + s * A.from, f + s * to, S.height, P, this.body)) this.struck(S.dmg, _b.set(P.x + sin(f + s * PI / 2) * 0.1, P.y, P.z + cos(f + s * PI / 2) * 0.1), S.knock, 'gate'); A.from = to; }
    if (this.now(wind)) {
      A.gone = true; A.w = this.unsign(A.w); sfx.stillGate(); shake('set', 0.22); for (const b of [-0.35, 0.35]) this.thud(_a.set(A.x + sin(f + b) * S.reach * 0.9, 0, A.z + cos(f + b) * S.reach * 0.9), 0.9); this.slam(A.x + sin(f) * S.reach * 0.92, A.z + cos(f) * S.reach * 0.92, sin(f), cos(f), 1.1, 0.22);
      // (never so near the rim that a jelly behind it is held fast)
      this.salt.put([-1, -0.5, 0, 0.5, 1].map((n) => { const x = A.x + sin(f + n * S.bent) * S.reach * 0.93, z = A.z + cos(f + n * S.bent) * S.reach * 0.93, by = min(1, (PAN - 0.14) / hypot(x, z)); return { x: x * by, z: z * by }; }));
      const q = Math.random(); this.then = this.part === 1 || q > [0, 0.7, 0.85][this.part - 1] ? null : q < 0.2 || this.part > 2 && q < 0.35 ? 'growl' : 'set';
    }
    if (this.now(wind + S.stay)) { for (const c of M.claws) c.free(); sfx.stillDrag?.(0.3); } if (t > wind + S.stay + (this.then ? 0.05 : 0.2)) this.next();
  },

  // ---------------------------------------------------------------- Walk Over
  over(dt, P) {
    const S = this.skill('over'), A = this.A, M = this.model, W = M.want, t = this.st, rise = S.rise, end = rise + S.steps * S.beat + 0.25;
    if (this.was === 0) { sfx.stillCreak(rise); const a = atan2(P.x - this.at.x, P.z - this.at.z); A.a = a; A.x = this.at.x; A.z = this.at.z; A.run = min(S.far, upTo(this.at.x, this.at.z, sin(a), cos(a), 0.7)); A.feet = []; for (const l of M.legs) (l.to ||= V()).copy(l.foot); A.v = V(); A.was = P.clone(); }
    A.v.lerp(_a.subVectors(P, A.was).divideScalar(max(dt, 1e-3)), 1 - exp(-dt * 6)); A.was.copy(P); const s = sin(A.a), k = cos(A.a), along = (u) => A.run * smooth(rise * 0.8, end - 0.2, u);
    this.turnTo(dt, A.a, 5); this.at.x = A.x + s * along(t); this.at.z = A.z + k * along(t); W.high = 0.26 + (S.high - 0.26) * smooth(0, rise, t) * smooth(end + 0.35, end - 0.05, t); W.rate = 9; W.brows = 0.6; W.look = P; W.roll = 0.09 * sin(t * PI / S.beat); W.pitch = 0.16 * smooth(0, rise, t); W.mouth = 0.5; W.crouch = 0.9 * smooth(0, 0.2, t) * smooth(rise * 0.55, rise * 0.35, t); if (this.now(rise * 0.4)) sfx.stillRoar?.(0.5);
    this.belly = hypot(P.x - this.at.x, P.z - this.at.z) < 0.4;                             // (right under it: soft)
    for (const l of M.legs) l.hot = 0;
    for (let i = 0; i < S.steps; i++) {
      const down = rise + (i + 1) * S.beat, from = down - S.shown, l = M.legs[LEGS[i % 4]]; if (t < from) break; let F = A.feet[i];
      if (!F) F = A.feet[i] = { to: V(), from: l.to.clone(), m: this.sign('disc', 0, 0, { r: S.radius, height: S.height }) };
      if (F.down) continue; const left = down - t;
      if (left > S.lock || !F.set) {                                                          // where the jelly is going, as far as this leg can get to it
        F.set = true; const u = along(down), cx = A.x + s * u, cz = A.z + k * u, dx = P.x + A.v.x * S.lead - cx, dz = P.z + A.v.z * S.lead - cz, sx = cos(M.face), sz = -sin(M.face), fx = sin(M.face), fz = cos(M.face);
        const z = max(l.fore > 0 ? -0.07 : -0.6, min(l.fore > 0 ? 0.6 : 0.07, dx * fx + dz * fz)), x = l.side * max(abs(z) < S.inner ? S.inner : 0.02, min(0.95, (dx * sx + dz * sz) * l.side)); F.to.set(cx + sx * x + fx * z, 0, cz + sz * x + fz * z); const d = hypot(F.to.x, F.to.z); if (d > PAN - 0.08) F.to.multiplyScalar((PAN - 0.08) / d); F.to.y = this.y0; F.m.move(F.to.x, F.to.z);
      }
      F.m.set(1 - left / S.shown); l.hot = smooth(0.4, 0.1, left);
      if (left > 0) { const go = smooth(S.beat * 1.1, 0.14, left), fall = max(0, 1 - left / 0.12); l.to.lerpVectors(F.from, F.to, go); l.to.y += 0.26 * sin(go * 0.62 * PI) * (1 - fall * fall); }
      else {
        F.down = true; l.to.copy(F.to); F.m = this.unsign(F.m); sfx.stillStomp(); shake('step', 0.08); this.slam(F.to.x, F.to.z, 0, 0, 0.6, 0.12); M.jolt(_d.set(l.side * -cos(M.face), 0.6, l.side * sin(M.face)).normalize(), 0.15);
        if (blastHits(F.to, S.radius, P, this.body)) this.struck(S.dmg, F.to, S.knock, 'over');
        for (const q of this.salt.standing) if (this.salt.from(q, F.to.x, F.to.z).d < q.r + 0.04) this.salt.crumble(q);
        if (i % 2) this.salt.put([F.to], { r: 0.055, h: 0.22 }); this.trample(F.to.x, F.to.z, S.radius, s, k, 30);
      }
    }
    if (t > end + 0.25) this.next();
  },

  // ---------------------------------------------------------------- Drop In
  leap(dt, P) {
    const S = this.skill('leap'), A = this.A, M = this.model, W = M.want, at = this.at; if (this.was === 0) { A.from = 0; A.more = Math.random() < S.hops * (this.part - 1); }
    const t = this.st - A.from, now = (x) => this.now(A.from + x), up = A.from ? S.again : this.wind(S), hunts = this.part > 2 ? S.hunts3 : S.hunts, hit = up + S.rises + hunts + S.lock, left = hit - t; W.brows = 1; W.lids = 1.4;
    if (t < up) {                                                                         // it sinks, and nothing of it moves
      const k = smooth(0, up * 0.5, t); if (t < up * 0.5) this.square(dt, P, 6); this.drive(dt, 0, 0, 14); W.crouch = k; W.high = 0.26 - 0.08 * k; W.pitch = -0.1 * k; W.still = t > up * 0.5 ? 1 : 0; for (const c of M.claws) c.hot = smooth(up * 0.5, up, t); if (now(up * 0.5)) sfx.stillHush?.(); return;
    }
    if (now(up)) { A.x = at.x; A.z = at.z; A.r = S.radius * S.loose; sfx.stillLeap?.(); shake('leap', 0.2); this.slam(at.x, at.z, 0, 0, 1, 0.35); A.m = this.sign('disc', at.x, at.z, { r: A.r, height: 0.4 }); }
    if (!now(hit) && t < hit) {
      // up out of the picture; its shadow, and the Warning with it, come after you, slower the nearer they are to shutting, stop, and down it comes
      const rise = min(1, (t - up) / S.rises), down = max(0, 1 - left / S.falls), tight = smooth(up + S.rises, hit - S.lock, t); at.y = this.y0 + S.high * (rise < 1 ? 1 - (1 - rise) ** 2 : 1 - down * down); if (t < up + 0.9) this.grit(_a.set(A.x + 0.6 * (Math.random() - 0.5), 0, A.z + 0.6 * (Math.random() - 0.5)), dt, 40);
      if (rise >= 1 && left > S.lock) {
        const far = 0.95, d = hypot(P.x, P.z), by = d > far ? far / d : 1, dx = P.x * by - at.x, dz = P.z * by - at.z, l = hypot(dx, dz), go = min(l, (left > S.lock + 0.4 ? S.fast : S.follow) * dt); if (l > 1e-4) { at.x += dx / l * go; at.z += dz / l * go; }
      }
      A.r = S.radius * (S.loose + (1 - S.loose) * tight); A.m.size(A.r, A.r); A.m.r = A.r; A.m.move(at.x, at.z); A.m.set((t - up) / (hit - up)); this.square(dt, P, 6); W.crouch = left > S.falls ? 0.8 : 0; W.threat = left > S.falls ? 0 : 1; W.mouth = 1; W.rate = 16; for (const c of M.claws) c.hot = 1; if (now(hit - S.falls)) sfx.stillHush?.(); return;
    }
    const on = t - hit; at.y = this.y0;
    if (now(hit)) {
      A.m = this.unsign(A.m); M.land(1.3); sfx.stillLand?.(1); shake('leap-land', 0.6); juice.feel('launched'); this.slam(at.x, at.z, 0, 0, 1.5, 0.45); for (let i = 0; i < 5; i++) this.thud(_a.set(at.x + sin(i * 1.26) * S.radius, 0, at.z + cos(i * 1.26) * S.radius), 0.7);
      if (blastHits(_a.set(at.x, this.y0, at.z), S.radius, P, this.body)) this.struck(S.dmg, _a, S.knock, 'leap', P, 0.1);
      for (const q of this.salt.standing) if (this.salt.from(q, at.x, at.z).d < S.radius + q.r) { this.salt.crumble(q, 'burst'); sfx.stillSmash(); } this.trample(at.x, at.z, S.radius, 0, 1, 60);
    }
    if (!A.waved && on >= S.after) { A.waved = true; this.wave(at.x, at.z, on - S.after); }
    if (this.due) A.more = false; if (A.more && on >= S.again) { this.A = { from: this.st }; return; }                   // (its legs hold: it goes straight up again, and only then are they stuck)
    // its legs are in the floor: it heaves, and heaves, and is out
    const stuck = S.stuck - on; this.open = stuck > 0 && !A.more; this.drive(dt, 0, 0, 16); W.rate = 14; W.high = 0.17 + 0.03 * tug(on) + 0.08 * smooth(0, -0.25, stuck); W.pitch = 0.1 - 0.14 * tug(on); W.roll = 0.10 * tug(on) * (on % (2 * TUG) < TUG ? 1 : -1); W.brows = on < 0.5 ? 1 : 0; W.lids = 0.8; W.mouth = 0.4 + 0.5 * tug(on);
    if (now(hit + S.stuck)) { sfx.stillDrag?.(0.3); this.dread.spray(_a.set(at.x, this.y0 + 0.02, at.z), UP, 0.7); this.dread.quake(at.x, at.z, 0.4); } if (on > S.stuck + 0.15) { this.idle = on; this.next(); }
  },

  // ---------------------------------------------------------------- the Offer
  offer(dt, P) {
    const S = this.skill('offer'), A = this.A, M = this.model, W = M.want, wind = S.windup, t = this.st, shut = wind + S.open, safe = hypot(P.x, P.z) < S.safe + 0.02;
    if (this.was === 0) { sfx.stillOffer(wind); const d = hypot(this.at.x, this.at.z), f = d > 0.12 ? atan2(this.at.x, this.at.z) : M.face + PI; A.x = this.at.x; A.z = this.at.z; A.tx = sin(f) * S.back; A.tz = cos(f) * S.back; A.floor = this.sign('ring', 0, 0, { r: PAN, inner: S.safe, height: 0.24 }); A.floor.fade(0.62); this.crust.spot.copy(P); }
    const go = smooth(0, 1.1, t); this.at.x = A.x + (A.tx - A.x) * go; this.at.z = A.z + (A.tz - A.z) * go; this.turnTo(dt, atan2(-this.at.x, -this.at.z), 8);
    if (this.now(0.3)) for (const q of this.salt.standing) if (this.salt.from(q, 0, 0).d < S.safe + 0.12) { this.salt.crumble(q); sfx.stillCrumble(0.4); }
    // its claws lie open round the circle, its face low between them
    const f = M.face, hold = smooth(0.4, 1.2, t);
    for (const c of M.claws) { const o = (S.safe + 0.14) * c.side, on = 0.08; if (t > shut - S.shuts) { if (!A.fell) c.blow(_a.set(sin(f) * 0.05 + cos(f) * 0.07 * c.side, this.y0 + 0.05, cos(f) * 0.05 - sin(f) * 0.07 * c.side), _b.set(sin(f - c.side * 0.5), -0.05, cos(f - c.side * 0.5)), shut - t + dt); c.hot = min(1, exp((shut - t) * 5)); c.open = 0; if (t < shut + S.stay - 0.2) c.guard = false; continue; } c.guard = hold < 0.02; c.to.set(sin(f) * on + cos(f) * o, this.y0 + 0.06, cos(f) * on - sin(f) * o); c.way.set(sin(f - c.side * 0.35), -0.05, cos(f - c.side * 0.35)).normalize(); c.open = 0.9; c.w = 8; c.hot = smooth(0.9, 0.2, shut - t); } if (t > shut - S.shuts) A.fell = true;
    W.high = 0.26 - 0.05 * hold; W.pitch = 0.16 * hold; W.still = max(braced(shut - t, S.shuts), braced(wind - t, 0.02)); W.crouch = 0.8 * hold * (t < shut ? 1 : 0); if (t > shut) { W.pitch = 0.2 - 0.14 * tug(t - shut); W.rate = 16; } W.lids = 1; W.mouth = 0.25 + 0.6 * smooth(wind, wind + 0.3, t); W.look = P; W.brows = t < shut - 0.6 ? 0 : 1;
    A.floor?.set(t / wind); this.salt.spikes(t < wind ? smooth(wind - 0.12, wind, t) : 1 - smooth(wind + 0.35, wind + 0.9, t));
    if (this.now(wind)) {
      A.floor = this.unsign(A.floor); sfx.stillBurst(3); shake('offer', 0.34); this.dread.quake(0, 0, 1.5); this.dread.kick(UP, 1); sfx.stillRoar?.(0.8); for (let i = 0; i < 9; i++) this.thud(_a.set(sin(i * 0.7) * (0.45 + 0.09 * i), 0, cos(i * 0.7) * (0.45 + 0.09 * i)), 0.8);
      if (!safe && ringHits(_a.set(0, this.y0, 0), S.safe + this.body.radius, PAN + 0.1, 0.24, P, this.body)) this.struck(S.dmg, _b.set(P.x * 1.2, P.y, P.z * 1.2), S.knock, 'offer');
    }
    // safe in there, for as long as you like: the salt likes it too
    this.crust.grow(dt, P, t > wind * 0.4 && t < shut && safe, this.skill('crust')); this.face_ = t > wind - 0.3 && t < shut && safe;
    const warn = shut - S.shown; if (t > warn && t < shut) { A.mid ||= this.sign('disc', 0, 0, { r: S.safe, height: 0.24 }); A.mid.set((t - warn) / S.shown); }
    if (this.now(shut)) { A.mid = this.unsign(A.mid); sfx.stillShut(); shake('set', 0.22); this.slam(0, 0, 0, 0, 1.3, S.safe); if (blastHits(_a.set(0, this.y0, 0), S.safe - 0.01, P, this.body)) this.struck(S.shutDmg, _a, S.knock, 'offer', P, 0.06, 0); this.salt.put([-0.12, 0.12].map((u) => ({ x: cos(f) * u, z: -sin(f) * u }))); }
    if (t > shut + S.stay) this.next();
  },

  // ---------------------------------------------------------------- Throw Everything
  throwing(dt, P) {
    const S = this.skill('throwing'), A = this.A, M = this.model, W = M.want, t = this.st; W.brows = 1; this.square(dt, P, 4); this.drive(dt, 0, 0, 12);
    if (this.was === 0) {
      sfx.stillThrow(S.windup); const n = S.count - this.salt.standing.length;     // what is missing comes up out of the floor
      for (let i = 0, tries = 0; i < n && tries < 60; tries++) { const a = Math.random() * PI * 2, d = 0.55 + 0.6 * Math.random(), x = sin(a) * d, z = cos(a) * d; if (hypot(x - P.x, z - P.z) < 0.28 || this.salt.near(x, z)[1] < 0.2 || hypot(x - this.at.x, z - this.at.z) < 0.4) continue; this.salt.put([{ x: x - 0.05, z }, { x: x + 0.05, z }]); this.thud(_a.set(x, 0, z), 0.5); i++; }
      A.each = this.salt.standing.slice(0, S.count).map((q, i) => ({ q, at: S.windup + i * S.apart }));
    }
    const heave = smooth(0, 0.3, t) * smooth(S.windup, S.windup - 0.1, t); W.growl = heave; W.crouch = heave; W.high = 0.22 + 0.02 * (1 - heave); W.mouth = 0.6 + 0.4 * (1 - heave); W.roar = 1 - heave; W.threat = 0.6 * (1 - heave); W.lids = 1.4; if (this.now(S.windup)) { this.dread.quake(this.at.x, this.at.z, 1.2); juice.feel('impact-big'); sfx.stillRoar?.(1); } let all = true;
    A.each.forEach((o, i) => {
      if (o.done) return; all = false; const left = o.at + S.flies - t, { q } = o; if (t < o.at) { q.crack = 0.5 * smooth(o.at - 0.7, o.at, t); return; } if (!o.m && !o.at_) { if (!q.on) { o.done = true; return; } o.at_ = { x: q.mid.x, z: q.mid.z }; q.on = false; o.m = this.sign('disc', P.x, P.z, { r: S.radius, height: 0.3 }); o.to = V(); this.slam(q.mid.x, q.mid.z, 0, 0, 0.7, 0.14); sfx.stillFlick(); M.jolt(_d.set(sin(M.face), 0.3, cos(M.face)).normalize(), 0.4); }
      if (left > S.lock) { o.to.set(P.x, 0, P.z); const d = hypot(P.x, P.z); if (d > PAN - 0.05) o.to.multiplyScalar((PAN - 0.05) / d); o.m.move(o.to.x, o.to.z); } o.m.set(1 - left / S.flies);
      const u = 1 - left / S.flies, k = smooth(0.35, 1, u); this.salt.shift(q, o.at_.x + (o.to.x - o.at_.x) * k, o.at_.z + (o.to.z - o.at_.z) * k); q.air = max(0, 0.62 * (u < 0.5 ? smooth(0, 0.5, u) : 1 - ((u - 0.5) / 0.5) ** 2)); this.salt.turn(q, dt * 5); q.crack = 0.6;
      const c = M.claws[i % 2]; c.guard = false; c.w = 14; c.hot = 1 - u; c.open = 0.6; c.to.set(this.at.x + sin(M.face + c.side * 0.5) * 0.6, this.y0 + (u < 0.45 ? 1.1 : 0.4), this.at.z + cos(M.face + c.side * 0.5) * 0.6); c.way.set(sin(M.face), u < 0.45 ? 1.2 : -0.1, cos(M.face)).normalize();
      if (left <= 0) { o.done = true; o.m = this.unsign(o.m); _a.set(o.to.x, this.y0, o.to.z); q.air = 0; this.salt.crumble(q, 'burst'); sfx.stillBurst(i); shake('burst', 0.12); this.slam(o.to.x, o.to.z, 0, 0, 1.1, S.radius * 0.8); if (blastHits(_a, S.radius, P, this.body)) this.struck(S.dmg, _a, S.knock, 'throwing', P, 0.06, 0.2); }
    });
    if (!all) return; if (!A.end) { A.end = t; M.land(0.7); this.slam(this.at.x, this.at.z, 0, 0, 0.8, 0.3); } const on = t - A.end; W.roar = W.threat = W.crouch = 0; this.open = true; W.growl = 0; W.high = 0.19; W.pitch = 0.16; W.lids = 0.35; W.brows = 0; W.mouth = 0.3 + 0.2 * sin(on * 5); for (const c of M.claws) c.guard = true;
    if (on > S.spent) { this.idle = on; this.next(); }
  },
};
