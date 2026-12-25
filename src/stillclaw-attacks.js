// The Stillclaw's own attacks (src/stillclaw.js: how it picks among these). Mixed into its class. Each is a state: `name(dt, P)`, this.st s in; it ends with this.next().
// `this.A` is what one of them has to remember, new each time.
//
//   set      the big claw comes down along a lane, and a wall of salt stands where it lay
//   flick    the small claw turns a standing piece to point at you, and shoots it down a lane; it stays where it stops
//   sidle    it turns side-on and runs across the pan, through every wall on its way. If it broke one, it trips: on its back for `tripped` s
//   growl    its shell rattles, and every standing piece bursts
//   gate     both claws swing shut before it, and a bent wall stands where they met
//   over     it stands tall and walks over you, a foot at a time; every other foot leaves a stump. Under its middle nothing lands, and its belly is soft
//   offer    the whole floor will bristle, but for a circle between its claws. Its face is right there. Then the claws shut
//   throwing once, near the end: it tears up everything that stands and throws it at you, and is spent
import * as THREE from 'three';
import { arcHits, blastHits, laneHits, ringHits } from './vfx.js';
import { juice } from './juice.js';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { sfx } from './sfx.js';
import { PAN } from './stillclaw-pan.js';

const { sin, cos, max, min, hypot, atan2, abs, PI, exp } = Math, V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), UP = new THREE.Vector3(0, 1, 0);
const smooth = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, turn = (a) => atan2(sin(a), cos(a)), shake = (n, d) => juice.shake(LOOK.num('stillclaw-' + n + '-shake', d));
const FAR = 0.88, WIDE = 0.42;               // how far from the middle its own middle can run; half as wide as it is, claws held in (m)
// how far (x, z) can go along (ux, uz) before it is `r` from the middle of the pan
const upTo = (x, z, ux, uz, r) => { const b = x * ux + z * uz, c = x * x + z * z - r * r; return c > 0 && b > 0 ? 0 : max(0, -b + Math.sqrt(max(0, b * b - c))); };
const LEGS = [0, 3, 1, 2];                   // the order its feet come down in, Walk Over

export const ATTACKS = {
  // ---------------------------------------------------------------- Set Down
  set(dt, P) {
    const S = this.skill('set'), A = this.A, c = this.model.claws[0], W = this.model.want, wind = this.wind(S), t = this.st, left = wind - t; c.guard = false;
    if (this.was === 0) { sfx.stillRaise(wind); A.lane = this.sign('strip', this.at.x, this.at.z, { width: S.width, len: S.reach, height: S.height }); }
    if (left > S.lock) { this.square(dt, P, 2.6); this.stalk(dt, P, S.reach * 0.74, 0.34); A.lane?.move(this.at.x, this.at.z); A.lane?.turn(this.model.face); }
    A.lane?.set(t / wind); const f = this.model.face, s = sin(f), k = cos(f);
    if (left > S.falls) { const up = smooth(0, 0.45, t); c.to.set(this.at.x + s * 0.22, this.y0 + 0.35 + 0.42 * up, this.at.z + k * 0.22); c.way.set(s * 0.25, 1, k * 0.25).normalize(); c.w = 7; c.open = 0.5 * up; c.hot = smooth(0.8, 0.2, left); W.pitch = -0.16 * up; W.high = 0.30; W.brows = 1; return; }
    c.to.set(this.at.x + s * S.reach * 0.96, this.y0 + 0.05, this.at.z + k * S.reach * 0.96); c.way.set(s, -0.06, k).normalize(); c.w = 42; c.open = 0; c.hot = exp(-max(0, -left) * 4); W.rate = 16; W.pitch = 0.2 * exp(-max(0, -left) * 3); W.high = 0.21; W.mouth = 0.6 * exp(-max(0, -left) * 5);
    if (this.now(wind)) {
      A.lane = this.unsign(A.lane); _b.set(s, 0, k); sfx.stillSet(); shake('set', 0.22); for (const r of [0.5, 0.75, 1]) this.thud(_a.copy(this.at).addScaledVector(_b, S.reach * r), 1);
      if (laneHits(_a.copy(this.at).setY(this.y0), _b, S.reach, S.width, S.height, P, this.body)) this.struck(S.dmg, _a.copy(P).addScaledVector(_b, -0.1), S.knock, 'set');
      this.salt.put([S.from, (S.from + S.reach) / 2, S.reach].map((d) => ({ x: this.at.x + s * d, z: this.at.z + k * d })));
    }
    if (t > wind + S.stay) this.next();
  },

  // ---------------------------------------------------------------- Flick
  // the piece it can shoot at the jelly from here, or null: one its small claw can get behind, with none of itself in the way
  flickable(P) {
    const S = this.skill('flick'); let best = null, most = 9; for (const q of this.salt.list) { if (!q.on) continue; const dx = P.x - q.mid.x, dz = P.z - q.mid.z, d = hypot(dx, dz); if (d < S.least) continue; const u = ((this.at.x - q.mid.x) * dx + (this.at.z - q.mid.z) * dz) / (d * d);
      if (u > 0 && u < 1.2 && hypot(q.mid.x + dx * u - this.at.x, q.mid.z + dz * u - this.at.z) < 0.34) continue; const w = hypot(q.mid.x - this.at.x, q.mid.z - this.at.z) + 0.3 * d; if (w < most) { most = w; best = q; } } return best;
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
      const bx = q.mid.x - s * (o.along + 0.05 + 0.10 * smooth(0.5, 0.05, left)), bz = q.mid.z - k * (o.along + 0.05 + 0.10 * smooth(0.5, 0.05, left)); this.reachFor(dt, bx, bz, 0.72, 0.62); M.face += max(-2.6 * dt, min(2.6 * dt, turn(atan2(q.mid.x - this.at.x, q.mid.z - this.at.z) - M.face)));
      c.to.set(bx, this.y0 + 0.10, bz); c.way.set(q.mid.x - this.at.x, -0.12, q.mid.z - this.at.z).normalize(); c.w = 9; c.open = 0.15; c.hot = smooth(0.8, 0.2, left); W.roll = 0.10 * smooth(0, 0.5, t); return;
    }
    if (this.now(wind)) { A.lane.set(1); A.lane.fade(0.45); q.fast = true; q.crack = 0; A.gone = 0; sfx.stillFlick(); sfx.stillSlide(A.len / S.speed); this.thud(_a.set(q.mid.x - s * A.along, 0, q.mid.z - k * A.along), 0.7); shake('flick', 0.1); }
    c.to.set(q.fast ? q.mid.x : c.tip.x, this.y0 + 0.09, q.fast ? q.mid.z : c.tip.z); c.w = 50; c.hot = exp((wind - t) * 6); if (t > wind + 0.12) c.guard = true; W.rate = 14; W.roll = -0.12 * exp((wind - t) * 4);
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
    const S = this.skill('sidle'), A = this.A, M = this.model, W = M.want, wind = this.wind(S), t = this.st, left = wind - t; W.brows = 1;
    if (this.was === 0) { sfx.stillTurn(); A.broke = 0; A.way = atan2(P.x - this.at.x, P.z - this.at.z); A.side = turn(A.way - M.face) >= 0 ? -1 : 1; A.lane = this.sign('strip', this.at.x, this.at.z, { width: S.width, len: 1, yaw: A.way, height: S.height }); }
    if (left > S.lock) A.way += max(-1.6 * dt, min(1.6 * dt, turn(atan2(P.x - this.at.x, P.z - this.at.z) - A.way)));
    const s = sin(A.way), k = cos(A.way);
    if (t < wind) {
      if (left > S.lock) { A.run = max(0.3, upTo(this.at.x, this.at.z, s, k, FAR)); A.x = this.at.x; A.z = this.at.z; A.lane.size(S.width, A.run + WIDE); A.lane.turn(A.way); }
      A.lane.set(t / wind); M.face += max(-4.5 * dt, min(4.5 * dt, turn(A.way + A.side * PI / 2 - M.face)));
      const back = 0.09 * smooth(0.42, 0.08, left); this.at.x = A.x - s * back; this.at.z = A.z - k * back; W.roll = A.side * -0.16 * smooth(0.5, 0.05, left); W.high = 0.22; W.growl = 0.5 * smooth(0.7, 0.1, left); for (const c of M.claws) c.hot = smooth(0.7, 0.15, left); return;
    }
    const time = (A.run + 0.09) / S.speed;
    if (this.now(wind)) { A.lane.set(1); A.lane.fade(0.45); sfx.stillRun(time); shake('sidle', 0.14); this.thud(_a.copy(this.at), 0.9); }
    if (!A.end) {
      const go = min(S.speed * dt, A.run + 0.09 - (A.gone || 0)); A.gone = (A.gone || 0) + go; this.at.x += s * go; this.at.z += k * go; W.rate = 14; W.roll = A.side * 0.2; W.high = 0.23; this.grit(_a.copy(this.at).setY(this.y0), dt, 40);
      if (laneHits(_a.set(this.at.x - s * 0.2, this.y0, this.at.z - k * 0.2), _b.set(s, 0, k), 0.2 + WIDE, S.width, S.height, P, this.body)) this.struck(S.dmg, _c.copy(P).addScaledVector(_b, -0.1), S.knock, 'sidle');
      for (const q of this.salt.standing) if (this.salt.from(q, this.at.x + s * 0.2, this.at.z + k * 0.2).d < 0.27 + q.r) { A.broke++; this.salt.crumble(q, 'burst'); sfx.stillSmash(); shake('smash', 0.16); this.fx.impact(_a.set(q.mid.x, this.y0 + 0.1, q.mid.z), this.color, 0.07, 18); }
      this.trample(this.at.x + s * 0.15, this.at.z + k * 0.15, 0.3, s, k, S.bugDmg);
      if (A.gone >= A.run + 0.089) { A.lane = this.unsign(A.lane); A.end = t; if (A.broke) sfx.stillTip(); shake('sidle', 0.14); }
      return;
    }
    // on its back, or only out of breath
    const on = t - A.end, lies = A.broke ? S.tripped : S.bare; this.open = true; W.rate = 9;
    if (A.broke) { W.tipped = smooth(0, 0.3, on) * smooth(lies, lies - 0.35, on); W.roll = 0; W.brows = 0; W.mouth = 0.5; if (this.now(A.end + 0.3)) { this.thud(_a.copy(this.at), 1.4); shake('sidle', 0.14); } } else { W.pitch = 0.14; W.high = 0.2; W.lids = 0.5; W.brows = 0; }
    if (on > lies) this.next();
  },
  // what its feet do to the bugs of its own swarm
  trample(x, z, r, s, k, dmg) { for (const e of this.enemies.list) if (!e.proxy && !e.dead && !e.T.fly && hypot(e.pos.x - x, e.pos.z - z) < r + e.r && !(e.trodT > this.t)) { e.trodT = this.t + 0.5; e.guards = 0; bus.emit('damage_taken', { targetId: e.id, amount: dmg, color: '#f2f6fa', source: 'stillclaw' }); bus.emit('knockback', { targetId: e.id, dir: new THREE.Vector3(s, 0, k), force: 0.8 }); } },

  // ---------------------------------------------------------------- Growl
  growl(dt, P) {
    const S = this.skill('growl'), A = this.A, W = this.model.want, wind = this.wind(S), t = this.st;
    if (this.was === 0) {
      sfx.stillGrowl(wind); const near = (q) => hypot(q.mid.x - this.at.x, q.mid.z - this.at.z);
      A.each = this.salt.standing.sort((a, b) => near(a) - near(b)).map((q, i) => { const r = max(S.least, this.salt.reach(q, 1, 0).along, this.salt.reach(q, 0, 1).along) + S.past; return { q, r, at: wind + i * S.apart, m: this.sign('disc', q.mid.x, q.mid.z, { r, height: S.height }) }; });
    }
    this.square(dt, P, 0.8); const k = t / wind; W.growl = smooth(0, 0.9, k) * (t < wind + 0.3 ? 1 : 0); W.high = 0.21 + 0.05 * smooth(wind, wind + 0.3, t); W.lids = 1 - 0.5 * smooth(0, 0.8, k); W.brows = 1; W.mouth = 0.3 + 0.5 * k; for (const c of this.model.claws) c.hot = 0.5 * k;
    for (const o of A.each) {
      if (!o.m) continue; o.m.set(t / o.at); o.q.crack = smooth(0.1, 0.95, t / o.at); if (t < o.at) { if (!o.q.on) o.m = this.unsign(o.m); continue; }
      o.m = this.unsign(o.m); if (!o.q.on) continue; _a.set(o.q.mid.x, this.y0, o.q.mid.z); this.salt.crumble(o.q, 'burst'); sfx.stillBurst(A.n = (A.n || 0) + 1); shake('burst', 0.12); this.fx.impact(_c.copy(_a).setY(this.y0 + 0.08), this.color, 0.09, 22); this.fx.burst(_c, this.salt.dust, 10, 0.007, 1.1, this.y0);
      if (blastHits(_a, o.r, P, this.body)) this.struck(S.dmg, _a, S.knock, 'growl');
    }
    if (t > wind + A.each.length * S.apart + S.rest) this.next();
  },

  // ---------------------------------------------------------------- Gate
  gate(dt, P) {
    const S = this.skill('gate'), A = this.A, M = this.model, W = M.want, wind = this.wind(S), t = this.st, left = wind - t; W.brows = 1;
    if (this.was === 0) { sfx.stillCreak(wind); A.w = this.sign('wedge', this.at.x, this.at.z, { r: S.reach, half: S.half, height: S.height }); A.from = S.half + 0.25; }
    if (left > S.lock) { this.square(dt, P, 2.2); this.stalk(dt, P, 0.6, 0.36); A.w.move(this.at.x, this.at.z); A.w.turn(M.face); } A.w?.set(t / wind);
    const f = M.face, shut = 1 - smooth(0, S.shuts, t - wind + S.shuts), a = 0.08 + (S.half + 0.17) * shut, r = S.reach * (0.80 + 0.12 * (1 - shut)), up = shut * smooth(0, 0.4, t);
    for (const c of M.claws) { const b = f + c.side * a; c.guard = false; c.to.set(this.at.x + sin(b) * r, this.y0 + 0.07 + 0.12 * up, this.at.z + cos(b) * r); c.way.set(sin(b - c.side * 0.35 * (1 - shut)), 0, cos(b - c.side * 0.35 * (1 - shut))).normalize(); c.w = t < wind - S.shuts ? 8 : 45; c.open = 0.7 * shut; c.hot = t < wind ? smooth(0.8, 0.25, left) : exp((wind - t) * 5); }
    W.high = 0.27 - 0.05 * (1 - shut); W.pitch = -0.1 * up + 0.12 * (1 - shut) * exp(-max(0, -left) * 4); W.rate = t < wind - S.shuts ? 6 : 16; if (t < wind - S.shuts) return;
    // shut: each side sweeps in to the middle
    if (!A.gone && t < wind + dt) { const to = max(0, a - 0.08); _a.copy(this.at).setY(this.y0); for (const s of [1, -1]) if (arcHits(_a, 0.2, S.reach, f + s * min(S.half, A.from), f + s * to, S.height, P, this.body)) this.struck(S.dmg, _b.set(P.x + sin(f + s * PI / 2) * 0.1, P.y, P.z + cos(f + s * PI / 2) * 0.1), S.knock, 'gate'); A.from = to; }
    if (this.now(wind)) {
      A.gone = true; A.w = this.unsign(A.w); sfx.stillGate(); shake('set', 0.22); for (const b of [-0.35, 0, 0.35]) this.thud(_a.set(this.at.x + sin(f + b) * S.reach * 0.9, 0, this.at.z + cos(f + b) * S.reach * 0.9), 0.9);
      this.salt.put([-1, -0.5, 0, 0.5, 1].map((u) => ({ x: this.at.x + sin(f + u * S.bent) * S.reach * 0.93, z: this.at.z + cos(f + u * S.bent) * S.reach * 0.93 })));
    }
    if (t > wind + S.stay) this.next();
  },

  // ---------------------------------------------------------------- Walk Over
  over(dt, P) {
    const S = this.skill('over'), A = this.A, M = this.model, W = M.want, t = this.st, rise = S.rise, end = rise + S.steps * S.beat + 0.25;
    if (this.was === 0) { sfx.stillCreak(rise); const a = atan2(P.x - this.at.x, P.z - this.at.z); A.a = a; A.x = this.at.x; A.z = this.at.z; A.run = min(S.far, upTo(this.at.x, this.at.z, sin(a), cos(a), 0.7)); A.feet = []; for (const l of M.legs) (l.to ||= V()).copy(l.foot); A.v = V(); A.was = P.clone(); }
    A.v.lerp(_a.subVectors(P, A.was).divideScalar(max(dt, 1e-3)), 1 - exp(-dt * 6)); A.was.copy(P); const s = sin(A.a), k = cos(A.a), along = (u) => A.run * smooth(rise * 0.8, end - 0.2, u);
    M.face += max(-2 * dt, min(2 * dt, turn(A.a - M.face))); this.at.x = A.x + s * along(t); this.at.z = A.z + k * along(t); W.high = 0.26 + (S.high - 0.26) * smooth(0, rise, t) * smooth(end + 0.35, end - 0.05, t); W.rate = 9; W.brows = 0.6; W.look = P; W.roll = 0.04 * sin(t * PI / S.beat); W.pitch = 0.12;
    this.belly = hypot(P.x - this.at.x, P.z - this.at.z) < 0.3;                             // (right under it: soft)
    for (const l of M.legs) l.hot = 0;
    for (let i = 0; i < S.steps; i++) {
      const down = rise + (i + 1) * S.beat, from = down - S.shown, l = M.legs[LEGS[i % 4]]; if (t < from) break; let F = A.feet[i];
      if (!F) F = A.feet[i] = { to: V(), from: l.to.clone(), m: this.sign('disc', 0, 0, { r: S.radius, height: S.height }) };
      if (F.down) continue; const left = down - t;
      if (left > S.lock || !F.set) {                                                          // where the jelly is going, as far as this leg can get to it
        F.set = true; const u = along(down), cx = A.x + s * u, cz = A.z + k * u, dx = P.x + A.v.x * S.lead - cx, dz = P.z + A.v.z * S.lead - cz, sx = cos(M.face), sz = -sin(M.face), fx = sin(M.face), fz = cos(M.face);
        const z = max(l.fore > 0 ? -0.05 : -0.45, min(l.fore > 0 ? 0.45 : 0.05, dx * fx + dz * fz)), x = l.side * max(abs(z) < S.inner ? S.inner : 0.02, min(0.72, (dx * sx + dz * sz) * l.side)); F.to.set(cx + sx * x + fx * z, 0, cz + sz * x + fz * z); const d = hypot(F.to.x, F.to.z); if (d > PAN - 0.08) F.to.multiplyScalar((PAN - 0.08) / d); F.to.y = this.y0; F.m.move(F.to.x, F.to.z);
      }
      F.m.set(1 - left / S.shown); l.hot = smooth(0.4, 0.1, left);
      if (left > 0) { const go = smooth(S.beat * 1.1, 0.14, left), fall = smooth(0.12, 0, left); l.to.lerpVectors(F.from, F.to, go); l.to.y += 0.17 * sin(go * 0.62 * PI) * (1 - fall); }
      else {
        F.down = true; l.to.copy(F.to); F.m = this.unsign(F.m); sfx.stillStomp(); shake('step', 0.08); this.thud(F.to, 0.8);
        if (blastHits(F.to, S.radius, P, this.body)) this.struck(S.dmg, F.to, S.knock, 'over');
        for (const q of this.salt.standing) if (this.salt.from(q, F.to.x, F.to.z).d < q.r + 0.04) this.salt.crumble(q);
        if (i % 2) this.salt.put([F.to], { r: 0.055, h: 0.22 }); this.trample(F.to.x, F.to.z, S.radius, s, k, 30);
      }
    }
    if (t > end + 0.4) this.next();
  },

  // ---------------------------------------------------------------- the Offer
  offer(dt, P) {
    const S = this.skill('offer'), A = this.A, M = this.model, W = M.want, wind = S.windup, t = this.st, shut = wind + S.open, safe = hypot(P.x, P.z) < S.safe + 0.02;
    if (this.was === 0) { sfx.stillOffer(wind); const d = hypot(this.at.x, this.at.z), f = d > 0.12 ? atan2(this.at.x, this.at.z) : M.face + PI; A.x = this.at.x; A.z = this.at.z; A.tx = sin(f) * S.back; A.tz = cos(f) * S.back; A.floor = this.sign('ring', 0, 0, { r: PAN, inner: S.safe, height: 0.24 }); A.floor.fade(0.62); this.crust.spot.copy(P); }
    const go = smooth(0, 1.1, t); this.at.x = A.x + (A.tx - A.x) * go; this.at.z = A.z + (A.tz - A.z) * go; M.face += max(-3 * dt, min(3 * dt, turn(atan2(-this.at.x, -this.at.z) - M.face)));
    if (this.now(0.3)) for (const q of this.salt.standing) if (this.salt.from(q, 0, 0).d < S.safe + 0.12) { this.salt.crumble(q); sfx.stillCrumble(0.4); }
    // its claws lie open round the circle, its face low between them
    const f = M.face, close = smooth(shut - 0.14, shut, t), hold = smooth(0.4, 1.2, t);
    for (const c of M.claws) { const o = (0.30 - 0.24 * close) * c.side, on = 0.06 - 0.02 * close; c.guard = hold < 0.02; c.to.set(sin(f) * on + cos(f) * o, this.y0 + 0.06, cos(f) * on - sin(f) * o); c.way.set(sin(f - c.side * 0.35), -0.05, cos(f - c.side * 0.35)).normalize(); c.open = 0.9 * (1 - close); c.w = t < shut - 0.2 ? 6 : 45; c.hot = t < shut ? smooth(0.9, 0.2, shut - t) : exp((shut - t) * 5); }
    W.high = 0.26 - 0.05 * hold; W.pitch = 0.16 * hold; W.lids = 1; W.mouth = 0.25 + 0.6 * smooth(wind, wind + 0.3, t); W.look = P; W.brows = t < shut - 0.6 ? 0 : 1;
    A.floor?.set(t / wind); this.salt.spikes(t < wind ? smooth(wind - 0.12, wind, t) : 1 - smooth(wind + 0.35, wind + 0.9, t));
    if (this.now(wind)) {
      A.floor = this.unsign(A.floor); sfx.stillBurst(3); shake('offer', 0.34); for (let i = 0; i < 9; i++) this.thud(_a.set(sin(i * 0.7) * (0.45 + 0.09 * i), 0, cos(i * 0.7) * (0.45 + 0.09 * i)), 0.8);
      if (!safe && ringHits(_a.set(0, this.y0, 0), S.safe + this.body.radius, PAN + 0.1, 0.24, P, this.body)) this.struck(S.dmg, _b.set(P.x * 1.2, P.y, P.z * 1.2), S.knock, 'offer');
    }
    // safe in there, for as long as you like: the salt likes it too
    this.crust.grow(dt, P, t > wind * 0.4 && t < shut && safe, this.skill('crust')); this.face_ = t > wind - 0.3 && t < shut && safe;
    const warn = shut - S.shown; if (t > warn && t < shut) { A.mid ||= this.sign('disc', 0, 0, { r: S.safe, height: 0.24 }); A.mid.set((t - warn) / S.shown); }
    if (this.now(shut)) { A.mid = this.unsign(A.mid); sfx.stillShut(); shake('set', 0.22); this.thud(_a.set(0, 0, 0), 1.3); if (blastHits(_a.set(0, this.y0, 0), S.safe - 0.01, P, this.body)) this.struck(S.shutDmg, _a, S.knock, 'offer', P, 0.06, 0); this.salt.put([-0.12, 0.12].map((u) => ({ x: cos(f) * u, z: -sin(f) * u }))); }
    if (t > shut + S.stay) this.next();
  },

  // ---------------------------------------------------------------- Throw Everything
  throwing(dt, P) {
    const S = this.skill('throwing'), A = this.A, M = this.model, W = M.want, t = this.st; W.brows = 1; this.square(dt, P, 1.2);
    if (this.was === 0) {
      sfx.stillThrow(S.windup); const n = S.count - this.salt.standing.length;     // what is missing comes up out of the floor
      for (let i = 0, tries = 0; i < n && tries < 60; tries++) { const a = Math.random() * PI * 2, d = 0.55 + 0.6 * Math.random(), x = sin(a) * d, z = cos(a) * d; if (hypot(x - P.x, z - P.z) < 0.28 || this.salt.near(x, z)[1] < 0.2 || hypot(x - this.at.x, z - this.at.z) < 0.4) continue; this.salt.put([{ x: x - 0.05, z }, { x: x + 0.05, z }]); this.thud(_a.set(x, 0, z), 0.5); i++; }
      A.each = this.salt.standing.slice(0, S.count).map((q, i) => ({ q, at: S.windup + i * S.apart }));
    }
    W.growl = smooth(0, 0.5, t) * smooth(S.windup, S.windup - 0.2, t); W.high = 0.32; W.mouth = 0.6; let all = true;
    A.each.forEach((o, i) => {
      if (o.done) return; all = false; const left = o.at + S.flies - t, { q } = o; if (t < o.at) { q.crack = 0.5 * smooth(o.at - 0.7, o.at, t); return; } if (!o.m && !o.at_) { if (!q.on) { o.done = true; return; } o.at_ = { x: q.mid.x, z: q.mid.z }; q.on = false; o.m = this.sign('disc', P.x, P.z, { r: S.radius, height: 0.3 }); o.to = V(); this.thud(_a.set(q.mid.x, 0, q.mid.z), 0.8); sfx.stillFlick(); }
      if (left > S.lock) { o.to.set(P.x, 0, P.z); const d = hypot(P.x, P.z); if (d > PAN - 0.05) o.to.multiplyScalar((PAN - 0.05) / d); o.m.move(o.to.x, o.to.z); } o.m.set(1 - left / S.flies);
      const u = 1 - left / S.flies, k = smooth(0.35, 1, u); this.salt.shift(q, o.at_.x + (o.to.x - o.at_.x) * k, o.at_.z + (o.to.z - o.at_.z) * k); q.air = max(0, 0.62 * (u < 0.5 ? smooth(0, 0.5, u) : 1 - ((u - 0.5) / 0.5) ** 2)); this.salt.turn(q, dt * 5); q.crack = 0.6;
      const c = M.claws[i % 2]; c.guard = false; c.w = 14; c.hot = 1 - u; c.open = 0.6; c.to.set(this.at.x + sin(M.face + c.side * 0.5) * 0.45, this.y0 + (u < 0.45 ? 0.8 : 0.25), this.at.z + cos(M.face + c.side * 0.5) * 0.45); c.way.set(sin(M.face), u < 0.45 ? 1.2 : -0.1, cos(M.face)).normalize();
      if (left <= 0) { o.done = true; o.m = this.unsign(o.m); _a.set(o.to.x, this.y0, o.to.z); q.air = 0; this.salt.crumble(q, 'burst'); sfx.stillBurst(i); shake('burst', 0.12); this.thud(o.to, 1.2); if (blastHits(_a, S.radius, P, this.body)) this.struck(S.dmg, _a, S.knock, 'throwing', P, 0.06, 0.2); }
    });
    if (!all) return; A.end ??= t; const on = t - A.end; this.open = true; W.growl = 0; W.high = 0.19; W.pitch = 0.16; W.lids = 0.35; W.brows = 0; W.mouth = 0.3 + 0.2 * sin(on * 5); for (const c of M.claws) c.guard = true;
    if (on > S.spent) this.next();
  },
};
