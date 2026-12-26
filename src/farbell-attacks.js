// What the Farbell does in the first two parts of its fight (farbell.js): the duel, and the others choosing. Numbers: content/bosses.kdl.
// Each is a state of its own, stepped with (dt, P): `st` is how long it has gone on, `A` its own scratch, `now(t)` true on the one frame that passes `t`. Every one of them fills its ribs first.
import * as THREE from 'three';
import { laneHits, arcHits, blastHits } from './vfx.js';
import { ARENA } from './farbell-tide.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';

const { sin, cos, hypot, max, min, exp, atan2, floor, abs, sqrt, PI } = Math, clamp = (x) => max(0, min(1, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), turn = (a) => atan2(sin(a), cos(a));
export const PLACES = 14;                                          // places in the Rank, one of them empty

export const ATTACKS = {
  // how far it is from (x, z) along `yaw` to the flat's edge
  chord(x, z, yaw) { const dx = sin(yaw), dz = cos(yaw), b = x * dx + z * dz, r = ARENA - 0.08; return max(0.2, -b + sqrt(max(0, b * b - x * x - z * z + r * r))); },

  // Three Shots, each at where the jelly is as it leaves. In the second part two of its own throw one more each
  volley(dt, P) {
    const S = this.skill('volley'), M = this.model, T = this.wind(S), t = this.st - T; if (this.was === 0) { this.say('ribs', this.at, T); this.A.own = this.its.filter((s) => hypot(s.at.x - P.x, s.at.z - P.z) < 4).slice(0, 2); }
    this.grounded(dt); this.square(dt, P, 7); const k = clamp(this.st / T); for (const s of this.A.own) { s.shoots = 1; s.hot = t < S.gap * S.shots ? k : max(0, s.hot - 4 * dt); }
    if (t < 0) { M.ribs = k; M.want.gather = 0.8 * smooth(0.25, 1, k); M.want.lean = -0.35 * smooth(0.3, 0.9, k); return; }
    M.ribs = clamp(1 - t / (S.gap * S.shots)); const u = t / S.gap; if (u < S.shots) { M.throwing(clamp((u - floor(u)) * 2)); M.want.lean = 0.5 * exp(-5 * (u - floor(u))); }
    for (let i = 0; i < S.shots; i++) if (this.now(T + i * S.gap)) { _a.set(this.at.x + sin(M.face) * 0.05, this.at.y + 0.08, this.at.z + cos(M.face) * 0.05); this.shoot(_a, S, 'volley'); juice.shake(LOOK.num('farbell-shot-shake', 0.05)); }
    this.A.own.forEach((s, i) => { if (this.now(T + (i + 0.5) * S.gap)) this.shoot(_a.copy(s.at).setY(s.at.y + 0.08), S, 'volley'); });
    if (t > S.gap * S.shots + S.rest) { for (const s of this.A.own) s.shoots = 0; this.next(); }
  },

  // One skip over the wet sand, right through where the jelly is. It brakes hard, and turns before it has stopped: the time to hit it. In the second part it goes twice
  skip(dt, P) {
    const S = this.skill('skip'), A = this.A, M = this.model, T = this.wind(S) * (A.again ? S.again : 1), t = this.st, W = M.want;
    if (this.was === 0) this.say('ribs', this.at, T);
    if (!A.gone) {
      this.grounded(dt); if (t < T - S.lock || !A.w) this.square(dt, P, A.w ? 9 : 99); A.len = min(S.reach, this.chord(this.at.x, this.at.z, M.face)); A.w ||= this.sign('strip', this.at.x, this.at.z, { width: S.width, height: S.height });
      A.w.turn(M.face); A.w.move(this.at.x, this.at.z); A.w.size(S.width, A.len); A.w.set(t / T); M.ribs = clamp(t / T); W.lean = -0.9 * smooth(0, 0.75 * T, t); W.low = 0.55 * smooth(0.1 * T, T, t); W.gather = 0.6 * smooth(0.4 * T, T, t); if (t < T) return;
      A.gone = true; A.v = S.speed; A.d = 0; A.yaw = M.face; A.x = this.at.x; A.z = this.at.z; this.say('leap'); this.thud(A.x, A.z, 0.6);
    }
    const slow = A.len - A.d < S.slide || A.v < S.speed; if (slow && !A.skid) { A.skid = true; this.say('skid'); this.shake('skid', 0.12); this.unsign(A.w); }
    if (slow) A.v = max(0, A.v - S.speed * S.speed / (2 * S.slide) * dt); const go = min(A.len - A.d, A.v * dt); _b.set(sin(A.yaw), 0, cos(A.yaw)); _a.set(A.x, this.y0, A.z).addScaledVector(_b, A.d); A.d += go;
    if (A.v > S.speed * 0.35 && laneHits(_a, _b, go + 0.04, S.width, S.height, P, this.body)) this.struck(S.dmg, _a, S.knock, 'skip', 0.08);
    this.at.x = A.x + _b.x * A.d; this.at.z = A.z + _b.z * A.d; this.at.y = this.y0 + (slow ? 0 : 0.022 * abs(sin(A.d * 9))); M.air = !slow; M.ribs = slow ? 0 : 0.6;
    if ((A.puff = (A.puff ?? 0) - go) <= 0) { A.puff = 0.11; this.coast.ripples?.push(this.at.x, this.at.z, 0.05, 0.9); this.fx.burst(_c.copy(this.at).setY(this.y0 + 0.01), this.spray ||= ['#b9cfd8', '#7e98a8', '#dfeaee'], slow ? 7 : 4, 0.004, slow ? 0.5 : 0.3, this.y0); }
    if (!slow) { W.lean = 1; W.spread = 0.3; return; } A.on = (A.on || 0) + dt; this.brakes = true; W.lean = -0.8 * smooth(S.rest + 0.3, 0, A.on); W.low = 0.7 * smooth(S.rest + 0.3, 0.1, A.on); W.spread = 0.8 * smooth(S.rest, 0, A.on); this.square(dt, P, 8);
    if (A.v <= 0 && A.on > S.rest) { if (this.part === 2 && !A.again) { this.go('skip'); this.A.again = true; } else this.next(); }
  },

  // Straight up out of sight, and down where the jelly stands: what is under its feet in the wet sand is it, coming. Then a ring runs out
  drop(dt, P) {
    const S = this.skill('drop'), A = this.A, M = this.model, t = this.st, W = M.want, up = S.crouch, falls = up + S.rises + S.hunts, hit = falls + this.wind(S);
    if (this.was === 0) { this.say('ribs', this.at, up); A.x = this.at.x; A.z = this.at.z; }
    if (t < up) { this.grounded(dt); this.square(dt, P, 6); M.ribs = t / up; W.low = smooth(0, up * 0.8, t); W.gather = 0.7 * W.low; W.look = null; return; }
    if (this.now(up)) { this.say('drop', this.at, 0); this.thud(this.at.x, this.at.z, 0.9); }
    if (t < falls) {
      const k = (t - up) / S.rises; M.air = true; M.ribs = 1; W.spread = 0; W.lean = 0; this.at.y = this.y0 + S.high * (1 - (1 - clamp(k)) ** 2); if (k < 0.9) return;
      const e = 1 - exp(-9 * dt); A.x += (P.x - A.x) * e; A.z += (P.z - A.z) * e; const l = hypot(A.x, A.z), R = ARENA - 0.1; if (l > R) { A.x *= R / l; A.z *= R / l; } this.at.x = A.x; this.at.z = A.z; return;
    }
    if (t < hit) {
      A.w ||= this.sign('disc', A.x, A.z, { r: S.radius, height: S.radius }); const k = (t - falls) / (hit - falls); A.w.set(k); M.air = true; M.ribs = 1; W.low = 0.4; W.look = _c.set(A.x, this.y0, A.z);
      this.at.set(A.x, this.y0 + S.high * (1 - k ** 3), A.z); M.likeness.size = 2 + (this.def.skills.look.size - 2) * k * k; return;
    }
    if (this.now(hit)) {
      this.unsign(A.w); this.at.y = this.y0; this.thud(A.x, A.z, 1.6); this.say('drop', this.at, 1); this.shake('drop', 0.4); juice.feel('impact-big'); if (blastHits(_a.set(A.x, this.y0, A.z), S.radius, P, this.body)) this.struck(S.dmg, _a, S.knock, 'drop', 0.12); else this.wave(A.x, A.z, S.radius * 0.6, S.ring, S, 'drop');
    }
    M.air = false; const on = t - hit; this.brakes = on < S.rest; W.low = smooth(S.rest, 0.05, on); W.spread = 0.7 * W.low; if (on > S.rest * 0.4) this.square(dt, P, 5); if (on > S.rest) this.next();
  },

  // All its arms at once, low and very wide: left, right, and then both together. Out, or over the top
  lash(dt, P) {
    const S = this.skill('lash'), A = this.A, M = this.model, T = this.wind(S), W = M.want; A.beat ??= 0; A.t = (A.t ?? 0) + dt; if (this.was === 0) this.say('ribs', this.at, T);
    this.grounded(dt); const wait = A.beat ? S.next : T, on = A.t - wait;
    if (on < 0) {
      const k = clamp(A.t / wait); if (k < 0.6) { this.square(dt, P, A.beat ? 4 : 8); const d = hypot(P.x - this.at.x, P.z - this.at.z); if (d > S.reach * 0.7) this.reach(dt, P.x, P.z, S.steps); }
      A.w ||= this.sign('wedge', this.at.x, this.at.z, { r: S.reach, half: S.half, height: S.height }); A.w.move(this.at.x, this.at.z); A.w.turn(M.face); A.w.set(k); M.ribs = A.beat ? 0.5 + 0.5 * k : k; W.spread = smooth(0, 0.7, k); W.low = 0.5 * k; W.lean = -0.4 * k; M.lash(A.beat, 0); return;
    }
    const k = clamp(on / S.swings), was = clamp((on - dt) / S.swings), both = A.beat === 2; if (!A.said) { A.said = true; this.say('lash', this.at, A.beat / 2); this.shake('lash', both ? 0.26 : 0.14); this.unsign(A.w); A.w = null; }
    M.lash(A.beat, k); M.ribs = 1 - k; W.lean = 0.6 * (1 - k); W.low = 0.5; const f = M.face, h = S.half, arm = (from, to) => arcHits(_a.copy(this.at).setY(this.y0), 0, S.reach, f + from + (to - from) * was, f + from + (to - from) * k, S.height, P, this.body);
    if (k < 1 || was < 1) { const hit = both ? arm(h, 0) || arm(-h, 0) : A.beat ? arm(-h, h) : arm(h, -h); if (hit) this.struck(both ? S.lastDmg : S.dmg, _a.copy(this.at), S.knock, 'lash', 0.05, 0.3); if (Math.random() < dt * 50) { const a = f + (A.beat ? -h + 2 * h * k : h - 2 * h * k); this.coast.ripples?.push(this.at.x + sin(a) * S.reach * 0.8, this.at.z + cos(a) * S.reach * 0.8, 0.04, 0.8); } }
    if (on < S.swings + (both ? S.rest : 0.06)) { this.brakes = both && k >= 1; return; } if (both) this.next(); else { A.beat++; A.t = 0; A.said = false; }
  },

  // ---------------------------------------------------------------- the others choose
  // The pale ones on the sea floor stand up, one after another all the way round. Those it used up or broke before stand with it, those the jelly left whole with the jelly; without any record none has chosen yet
  call(dt, P) {
    const S = this.skill('call'), M = this.model, t = this.st, W = M.want; if (this.was === 0) { this.say('change'); this.shots.forEach((s) => this.fx.free(s.m)); this.shots.length = 0; } this.grounded(dt); this.reach(dt, -P.x * 0.6, -P.z * 0.6, 0.5); this.square(dt, P, 4);
    W.low = smooth(0, 0.3, t) * smooth(S.time * 0.55, S.time * 0.4, t); W.stun = 0.4 * W.low; W.lids = 1 - 0.8 * W.low; W.look = t < S.time * 0.45 ? null : P; M.ribs = 0.35 * smooth(S.time * 0.5, S.time, t); if (this.now(0.5)) this.say('selves');
    this.selves.list.forEach((s, i) => { const at = 0.5 + 0.09 * i; if (t < at || s.out) return; s.show = clamp((t - at) * 3); s.down = smooth(at + 0.1, at + 1.0, t); if (this.now(at)) this.coast.ripples?.push(s.at.x, s.at.z, 0.05, 0.7); if (this.now(S.time * 0.7 + 0.05 * i) && s.was) this.sideWith(s, s.was === 'whole' ? 1 : -1); });
    if (this.now(S.time * 0.45)) { this.shake('call', 0.3); this.say('stands'); } if (t > S.time) { this.part = 2; this.next(); }
  },

  // Its side walks across the flat shoulder to shoulder, and it with them; one place is empty. One of the jelly's own holds another open. They go off the ground when the jelly does, so there is no way over
  rank(dt, P) {
    const S = this.skill('rank'), A = this.A, M = this.model, W = M.want, wide = 2 * (ARENA + 0.12), gap = wide / PLACES;
    if (this.was === 0) {
      const l = hypot(this.at.x, this.at.z); A.yaw = l > 0.2 ? atan2(-this.at.x, -this.at.z) : atan2(P.x, P.z); if (hypot(P.x, P.z) > 0.3 && P.x * sin(A.yaw) + P.z * cos(A.yaw) < -0.2) A.yaw += PI; const s = { x: cos(A.yaw), z: -sin(A.yaw) }, side = (q) => q.x * s.x + q.z * s.z, slot = (x) => max(0, min(PLACES - 1, Math.round(x / gap + (PLACES - 1) / 2)));
      A.side = s; const mine = side(P), way = Math.random() < 0.5 ? -1 : 1, off = 0.3 + 0.4 * Math.random(); let g = slot(mine + way * off); if (g < 1 || g > PLACES - 2 || abs((g - (PLACES - 1) / 2) * gap - mine) < 0.2) g = slot(mine - way * off); A.gap = max(1, min(PLACES - 2, g)); A.places = new Array(PLACES).fill(null);
      const free = () => A.places.map((q, i) => (q || i === A.gap ? -1 : i)).filter((i) => i >= 0), near = (x) => free().reduce((b, i) => (abs(i - x) < abs(b - x) ? i : b), 99);
      const own = this.mine[0]; if (own) { const i = near(slot(mine - way * off)); A.places[i] = { s: own, holds: true }; } A.places[near((PLACES - 1) / 2 + side(this.at) / gap)] = { boss: true };      // (`holds`: it stands in the line and does nothing)
      const line = this.up.filter((q) => (q.to || 0) <= 0).sort((a, b) => side(a.at) - side(b.at)); for (const q of line) { const i = near(slot(side(q.at))); if (i === 99) break; A.places[i] = { s: q }; }
      A.u = -(ARENA + 0.2); A.far = ARENA + 0.12; this.say('stands'); A.w = []; let run = null; A.places.forEach((q, i) => { const bad = q && !q.holds; if (bad) { if (!run) A.w.push(run = { from: i, n: 0 }); run.n++; } else run = null; });
    }
    const f = { x: sin(A.yaw), z: cos(A.yaw) }, T = S.forms + this.wind(S), t = this.st, k = clamp((t - S.forms) / (T - S.forms)), x = (i) => (i - (PLACES - 1) / 2) * gap; if (this.now(S.forms)) this.say('ribs', this.at, T - S.forms);
    if (t > T) { if (this.now(T)) this.say('march', this.at, (A.far - A.u) / S.speed); A.u += S.speed * dt; } const swell = t > T ? 0 : -0.05 * smooth(0.6, 1, k);
    A.places.forEach((q, i) => {
      if (!q) return; const X = f.x * (A.u + swell) + A.side.x * x(i), Z = f.z * (A.u + swell) + A.side.z * x(i);
      if (q.boss) { this.reach(dt, X, Z, t > T ? S.speed * 1.4 : 1.6); if (t > T) W.lean = 0.25; M.face += turn(A.yaw - M.face) * (1 - exp(-8 * dt)); M.ribs = k; this.leaps(this.at, P, dt); M.air = this.at.y > this.y0 + 0.01; }
      else { q.s.go = { x: X, z: Z, v: t > T ? S.speed * 1.4 : 1.7, face: A.yaw }; q.s.shoots = q.holds ? 0 : 1; q.s.hot = q.holds ? 0 : 0.85 * k; this.leaps(q.s.at, P, dt); }
      const at = q.boss ? this.at : q.s.at, dx = P.x - at.x, dz = P.z - at.z, along = dx * f.x + dz * f.z, over = dx * A.side.x + dz * A.side.z; if (t > T && !q.holds && abs(over) < gap / 2 + this.body.radius * 0.5 && abs(along) < S.deep + this.body.radius && P.y - at.y < S.height && this.struck(S.dmg, _a.copy(at), S.knock, 'rank', 0.08)) A.hit = true;
    });
    for (const w of A.w) { w.w ||= t > S.forms * 0.8 ? this.sign('strip', 0, 0, { height: S.height, wash: S.wash }) : null; if (!w.w) continue; const mid = x(w.from + (w.n - 1) / 2), u = min(A.far - 0.02, max(A.u, -ARENA)); w.w.move(f.x * u + A.side.x * mid, f.z * u + A.side.z * mid); w.w.turn(A.yaw); w.w.size(w.n * gap, max(0.02, A.far - u)); w.w.set(k); }
    if (A.u < A.far) return;
    // who saw the jelly come through goes over to it; if it did not, one more goes over to the other
    for (const w of A.w) w.w = this.unsign(w.w); const sides = [A.gap - 1, A.gap + 1].map((i) => A.places[i]).filter((q) => q?.s && !q.s.to).map((q) => q.s); if (A.hit) this.sideWith(sides[0], -1); else for (const s of sides) this.sideWith(s, 1); this.scatter(); this.next();
  },
  // the ones near the jelly go off the ground as it does
  leaps(at, P, dt) { const near = hypot(P.x - at.x, P.z - at.z) < 0.55 ? max(0, this.floats) : 0; at.y += (this.y0 + (near > 0.012 ? near : 0) - at.y) * (1 - exp(-20 * dt)); },

  // It steps back among them, and they do the fighting. They are all one size and all look at the jelly; only what the wet sand holds of one of them does not fit
  among(dt, P) {
    const S = this.skill('among'), A = this.A, M = this.model, W = M.want, t = this.st; if (this.was === 0) { const some = this.up.filter((s) => (s.to || 0) <= 0); A.all = some.slice(0, S.most); A.at = floor(Math.random() * (A.all.length + 1)); A.turn = Math.random() * 6.3; A.wait = S.first; A.hot = []; this.say('selves'); A.all.forEach((s) => { s.hp = this.maxHp * S.hp; s.shoots = 1; });      // (all in its color, as it is: only its reflection tells)
    }
    this.grounded(dt); const n = A.all.length + 1; A.turn += S.round * dt; const place = (i) => { const a = A.turn + i / n * PI * 2 + 0.12 * sin(i * 5.1); return { x: sin(a) * S.ring * (1 + 0.1 * sin(i * 3.7)), z: cos(a) * S.ring * (1 + 0.1 * sin(i * 3.7)) }; };
    let i = 0; A.all.forEach((s) => { if (i === A.at) i++; if (!s.out) s.go = { ...place(i), v: 1.3 }; i++; }); const own = place(A.at); this.reach(dt, own.x, own.z, 1.3); M.face += turn(atan2(P.x - this.at.x, P.z - this.at.z) - M.face) * (1 - exp(-6 * dt)); W.pale = smooth(0.1, 0.9, t); W.lean = 0;
    A.mixed = t > S.first * 0.75; if (A.mixed && !this.marks?.length) { this.sheds(); this.offer(A.all); }
    if ((A.wait -= dt) <= 0) { A.wait = S.every; const can = A.all.filter((s) => !s.out && !A.hot.some((h) => h.s === s) && hypot(s.at.x - P.x, s.at.z - P.z) < S.reach).sort(() => Math.random() - 0.5).slice(0, S.count + (this.its.length > 3 ? 1 : 0)); for (const s of can) A.hot.push({ s, t: 0 }); if (can.length) this.say('ribs', can[0].at, S.windup); }
    for (const h of A.hot) { h.t += dt; h.s.hot = clamp(h.t / S.windup); if (h.t >= S.windup && !h.s.out) { h.done = true; this.shoot(_a.copy(h.s.at).setY(h.s.at.y + 0.08), S, 'among'); } else if (h.s.out) h.done = true; } A.hot = A.hot.filter((h) => !h.done);
    if (t > S.time) { this.scatter(); this.next(); }
  },
  // the right one: the crowd steps back, and it stands alone
  found(dt) { const S = this.skill('among'); if (this.was === 0) { this.scatter(); this.say('found'); this.say('stun'); this.fx.impact(_a.copy(this.at).setY(this.at.y + 0.06), LOOK.color('farbell-ivory', '#fff1d6'), 0.09, 26); juice.feel('impact-big'); this.shake('meet', 0.3); } this.lie(dt, this.st, S.stun); },
  // what the jelly's attacks can find in the crowd besides the right one
  // it goes in among them as something new to aim at: what burned on it goes out, and nothing on its way there still knows it
  sheds() { const was = this.entry; was.dead = true; this.enemies.byId.delete(was.id); this.enemies.addProxy(this).boss = was.boss; },
  offer(all) { this.marks = all.map((s) => { const m = new Mark(this, s); this.enemies.addProxy(m); return m; }); },
  withdraw() { for (const m of this.marks || []) { m.entry.dead = true; this.enemies.byId.delete(m.entry.id); } this.marks = null; },
};

// one of the crowd, as the jelly's attacks know it (enemies.js addProxy). It has little to lose, and once it is broken it is gone, and one more has seen who did it
class Mark {
  constructor(fight, s) { this.fight = fight; this.s = s; this.r = 0.05; this.position = V(); }
  center(out = V()) { return out.copy(this.position.copy(this.s.at).setY(this.s.at.y + 0.06)); }
  get immune() { return this.s.out || this.s.to > 0; }
  damage(amount, color = '#fff', feedback = {}) {
    const s = this.s, F = this.fight; if (this.immune) return; s.hp -= amount; s.low = 0.5; F.fx.number(_c.copy(s.at).setY(s.at.y + 0.13), amount, color, 14, feedback); if (s.hp > 0) return;
    s.out = true; s.guard = 0.6; F.say('hurt', s.at, 0.5); F.fx.burst(_c.copy(s.at).setY(s.at.y + 0.05), ['#cfd6e4', '#8f9ab0'], 10, 0.005, 0.4, F.y0); F.sideWith(F.up.find((q) => !q.to), -1);
  }
}
