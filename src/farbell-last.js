// The Farbell's last part (farbell.js): the sea it held back goes down the Well and climbs out again as a bell of standing water (farbell-sea.js), and the small one is its heart.
// Then how it ends. What the bell does with itself is `to3` (where each of its poses is going, set anew every frame) and `S3` (where it is: on a spring, so that it sinks and rises like something heavy).
import * as THREE from 'three';
import { SHARED } from './jungle-shader.js';
import { blastHits } from './vfx.js';
import { ARENA } from './farbell-tide.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { bus } from './events.js';

const { sin, cos, hypot, max, min, exp, atan2, abs, ceil, PI } = Math, clamp = (x) => max(0, min(1, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const V = () => new THREE.Vector3(), _a = V(), _b = V(), turn = (a) => atan2(sin(a), cos(a));
// x: how far it stands up; low: its heart hangs under the hem; torn; wide, hem: over the whole flat, and down on it; burn: its eye; hot: its arms, the Tell of what it does; lean: over toward the jelly
export const REST3 = { x: 1, low: 0, torn: 0, wide: 0, hem: 0, burn: 0.6, hot: 0, lean: 0.1 };
// what the Swallow can come to: the one place that knows (one that sinks without a strike, or one that stays beside the heart without one, would go in here)
const OUTCOMES = { struck: 'ends', missed: 'spit' };

export const LAST = {
  // ---------------------------------------------------------------- its body
  bell(dt) {
    const B = this.S3, G = this.to3, U = this.sea.uniforms, M = this.model, P = this.P, ease = (n, rate) => { B[n] += (G[n] - B[n]) * (1 - exp(-rate * dt)); }; this.sea.update(dt);
    for (let n = ceil(dt / 0.012), h = dt / n; n > 0; n--) { B.v += ((G.x - B.x) * 40 - B.v * 6.5) * h; B.x = max(0, B.x + B.v * h); } ease('low', 3.5); ease('torn', 6); ease('wide', 5); ease('hem', 5); ease('burn', 7); ease('hot', 9);
    const d = hypot(P.x, P.z) || 1; B.lx += (P.x / d * G.lean - B.lx) * (1 - exp(-1.5 * dt)); B.lz += (P.z / d * G.lean - B.lz) * (1 - exp(-1.5 * dt)); B.face = (B.face ?? 0) + turn(atan2(P.z, P.x) - (B.face ?? 0)) * (1 - exp(-2.2 * dt));
    U.uBell.value.x = B.x; U.uBell.value.z = B.v * 2; U.uBell.value.w = B.torn; U.uDrop.value.set(B.hem, B.wide, B.low); U.uLean.value.set(B.lx, B.lz); U.uFace.value = B.face; U.uEyes.value.set(0.75, B.burn);
    // its arms never all stand still: one after another they draw in a little and are put down again
    this.steps ||= this.sea.feet.map((f) => ({ x: f.x, z: f.z })); this.sea.feet.forEach((f, i) => { const q = this.steps[i], w = 1 + 0.09 * sin(this.t * 0.7 + i * 2.1) + 1.6 * B.wide; f.x = q.x * w + 0.05 * sin(this.t * 0.9 + i * 1.7); f.z = q.z * w + 0.05 * cos(this.t * 0.8 + i * 2.9); f.w = B.hot * (0.8 + 0.2 * sin(this.t * 9 + i)); });
    if (this.part > 2 && this.state !== 'ends') { const h = this.heart(_a); M.at.set(h.x, h.y - 0.06, h.z); M.air = true; M.likeness.show = 0; M.want.spread = 0.3 + 0.2 * sin(this.t * 1.3); M.face += turn(atan2(P.x - h.x, P.z - h.z) - M.face) * (1 - exp(-3 * dt)); }
    if (this.fallen) this.raining(dt);
  },
  heart(out) { return this.inside_ ? out.copy(this.core) : this.sea.heart(out); },
  // Between attacks: only its arms move, and its eyes
  hover() { this.to3.burn = 0.6 + 0.15 * sin(this.t * 2.1); },

  // It gives way, and lets everything in: the pale ones run to the Well and down it, it goes after them, and the sea climbs out
  stands(dt, P) {
    const S = this.skill('stands'), T = S.time, t = this.st, M = this.model, W = M.want, G = this.to3; G.x = 0;
    if (this.was === 0) { this.kept = this.mine.slice(); this.shots.forEach((s) => this.fx.free(s.m)); this.shots.length = 0; this.say('change'); this.fallen = []; this.S3.x = this.S3.v = 0; this.selves.list.forEach((s) => { if (!s.out) s.go = { x: 0, z: 0, v: 0.9 + 0.5 * Math.random() }; }); }
    for (const s of this.selves.list) if (s.go && !s.out) { const d = hypot(s.at.x, s.at.z); if (d < 0.3) { s.at.y = this.y0 - 0.3 * smooth(0.3, 0.08, d); s.show = min(s.show, smooth(0.04, 0.26, d)); if (d < 0.1) s.go = null; } }
    const down = T * 0.32; this.tide.mirror.uDraw.value = 1.2 * smooth(0, 0.6, t) * smooth(T, T * 0.7, t);
    if (t < down) { this.grounded(dt); this.reach(dt, 0, 0, 1.1); W.stun = 0.5 * smooth(0, 0.3, t) * smooth(down, down * 0.6, t); M.ribs = smooth(down * 0.4, down, t); W.low = 0.6 * M.ribs; this.square(dt, P, 5); }
    else { const k = clamp((t - down) / 0.55); this.at.set(0, this.y0 + 0.16 * sin(PI * min(1, k * 1.25)) - 0.5 * k * k, 0); M.air = true; W.gather = 1; W.dim = k; M.likeness.show = 1 - k; if (this.now(down + 0.45)) this.thud(0, 0, 1.6); }
    if (this.now(T * 0.45)) { this.sea.show(true); this.say('stands'); juice.shake(LOOK.num('farbell-stands-shake', 0.5)); } if (t > T * 0.45) { G.x = smooth(T * 0.42, T * 0.86, t); G.burn = smooth(T * 0.82, T * 0.95, t); if (Math.random() < dt * 30) { const a = Math.random() * 6.3; this.coast.ripples?.push(cos(a) * 0.45, sin(a) * 0.45, 0.06, 1); } }
    else G.burn = 0; this.tide.mirror.uGather.value = smooth(T * 0.3, T * 0.7, t); if (t > T) { this.part = 3; for (const s of this.selves.list) { s.show = 0; s.go = null; } this.next(); }
  },

  // ---------------------------------------------------------------- what falls out of it
  // one more circle: `S.windup` s till something lands on (x, z). `self`: one of the drowned, which lies there a while
  fall(x, z, S, what, self) { const l = hypot(x, z) || 1e-3, far = min(ARENA - 0.1, max(0.34, l)); x *= far / l; z *= far / l; const w = this.mark('disc', x, z, { r: S.radius, height: S.radius }); this.fallen.push({ x, z, S, what, self, w, t: 0 }); if (self) { self.out = false; self.to = 0; self.side = 0; self.down = 0; self.low = 0; self.hot = 0.6; self.at.set(x, this.y0 + S.from, z); } },
  raining(dt) {
    for (const q of this.fallen) {
      const T = q.S.windup, was = q.t; q.t += dt; const k = q.t / T, s = q.self; if (s) { s.show = q.t < T ? smooth(0, 0.25, q.t) : smooth(T + q.S.lies, T + q.S.lies - 0.5, q.t); const f = clamp((q.t - T + 0.42) / 0.42); s.at.y = this.y0 + q.S.from * (1 - f * f); s.hot = q.t < T ? 0.6 : max(0, s.hot - 2 * dt); }
      if (q.w) q.w.set(k); if (was < T && q.t >= T) {
        q.w = this.unmark(q.w); this.thud(q.x, q.z, q.self ? 1 : 0.8); this.say(q.self ? 'lands' : 'light', q); if (blastHits(_b.set(q.x, this.y0, q.z), q.S.radius, this.P, this.body)) this.struck(q.S.dmg, _b, q.S.knock, q.what, 0.06, 0.35);
      } else if (!q.self && q.t > T - 0.3 && q.t < T) this.fx.burst(_a.set(q.x, this.y0 + 1.1 * (1 - ((q.t - T + 0.3) / 0.3) ** 2) + 0.05, q.z), this.spray ||= ['#b9cfd8', '#7e98a8', '#dfeaee'], 2, 0.007, 0.1, this.y0);
    }
    this.fallen = this.fallen.filter((q) => q.t < q.S.windup + (q.self ? q.S.lies : 0));
  },
  spare() { return this.selves.list.find((s) => !this.fallen.some((q) => q.self === s) && s.show < 0.02); },

  // The whole bell draws itself up, everything goes quiet, and it sinks and rises once. One ring over the whole flat, and water comes down in circles
  toll(dt, P) {
    const S = this.skill('toll'), A = this.A, G = this.to3, T = this.wind(S), t = this.st; if (this.was === 0) { this.say('toll-up', this.at, T); A.w = this.sign('ring', 0, 0, { r: S.edge, inner: S.edge * 0.62, height: S.ringHeight }); }
    if (t < T) { const k = t / T; A.w.set(k); G.x = 1 + 0.16 * smooth(0, 0.85, k); G.burn = 0.6 + 0.7 * k; G.hot = k; G.lean = 0; return; }
    if (this.now(T)) { this.unsign(A.w); this.tolls++; this.say('toll', this.at); this.shake('toll', 0.6); juice.feel('launched'); this.S3.v = -2.4; this.wave(0, 0, S.edge * 0.6, ARENA + 0.25, S, 'toll'); this.thud(0, 0, 1.8); if (blastHits(_a.set(0, this.y0, 0), S.edge, P, this.body)) this.struck(S.dmg, _a, S.knock, 'toll'); }
    for (let i = 0; i < S.falls; i++) if (this.now(T + S.then + i * S.apart)) { const V_ = this.player.velocity, a = Math.random() * 6.3, r = 0.5 + 1.2 * Math.random(); if (i % 2) this.fall(cos(a) * r, sin(a) * r, S, 'toll'); else this.fall(P.x + (V_?.x || 0) * 0.3 + (Math.random() - 0.5) * 0.2, P.z + (V_?.z || 0) * 0.3 + (Math.random() - 0.5) * 0.2, S, 'toll'); }
    if (t > T + S.then + S.falls * S.apart + S.rest) this.next();
  },

  // It lets go of the lights it carries, one after another over the jelly. Those that stood with the jelly fall on it instead
  drowned(dt, P) {
    const S = this.skill('drowned'), A = this.A, G = this.to3, t = this.st; if (this.was === 0) this.say('ribs', this.at, S.first); G.hot = 0.6 * smooth(0, S.first, t); G.x = 1.05; G.burn = 0.9; if (this.was === 0) A.kept = (this.kept || []).splice(0, 2);
    for (let i = 0; i < S.count; i++) if (this.now(S.first + i * S.apart)) { const V_ = this.player.velocity, self = this.spare(); this.fall(P.x + (V_?.x || 0) * S.lead + (Math.random() - 0.5) * 0.14, P.z + (V_?.z || 0) * S.lead + (Math.random() - 0.5) * 0.14, S, 'drowned', self); }
    A.kept.forEach((s, i) => { if (!this.now(S.first + 1.1 + i * 0.9)) return; this.heart(_a); this.fx.impact(_a, LOOK.color('farbell-teal', '#7fe9d8'), 0.12, 30); this.say('guard', _a); this.hp = max(1, this.hp - this.maxHp * S.kept); this.S3.v -= 1; this.fx.number(_a, this.maxHp * S.kept, LOOK.color('farbell-teal', '#7fe9d8'), 19); });
    if (t > S.first + S.count * S.apart + S.rest) this.next();
  },

  // Everything runs back to it and takes the jelly along; its heart hangs low while it draws. Round it, never away
  undertow(dt, P) {
    const S = this.skill('undertow'), A = this.A, G = this.to3, T = this.wind(S), t = this.st, on = t - T; if (this.was === 0) { this.say('undertow', this.at, T + S.secs); A.w = this.sign('disc', 0, 0, { r: S.radius, height: 0.3 }); A.next = T; }
    const k = clamp(t / T), pull = smooth(0, 0.5, on) * smooth(S.secs, S.secs - 0.4, on); A.w?.set(k); this.pull = S.pull * pull; this.tide.mirror.uDraw.value = 1.4 * smooth(0, T, t) * smooth(T + S.secs, T + S.secs - 0.4, t); G.low = t > T * 0.3 && on < S.secs + S.rest ? 1 : 0; G.hot = 0.35 * k; G.x = 1 - 0.1 * k; G.burn = 1; G.lean = 0;
    if (pull > 0.05 && Math.random() < dt * 26) { const a = Math.random() * 6.3, r = 0.5 + 1.3 * Math.random(); _b.set(-cos(a), 0, -sin(a)); this.fx.glow.emit(_a.set(cos(a) * r, this.y0 + 0.01, sin(a) * r), this.pale ||= new THREE.Color(LOOK.color('farbell-sea-foam', '#c9d6dc')), 0.012, 0.03, 0.6, 0.35, _b.multiplyScalar(0.9)); }
    if (on > 0 && on < S.secs && t > A.next) { A.next = t + S.beat; if (blastHits(_a.set(0, this.y0, 0), S.radius, P, this.body)) this.struck(S.dmg, _a, S.knock, 'undertow', 0.05, 0.3); this.thud(cos(t * 9) * 0.25, sin(t * 9) * 0.25, 0.6); } if (this.now(T + S.secs)) A.w = this.unsign(A.w); if (on > S.secs + S.rest) this.next();
  },

  // The walls it has held back all this while are let go, from every side but one. Behind that one it is dry; then hop the wash
  longwave(dt, P) {
    const S = this.skill('longwave'), A = this.A, G = this.to3, T = this.wind(S), t = this.st, on = t - T, land = this.tide.landSide, yaws = [PI / 2, -PI / 2, 0, PI];
    if (this.was === 0) { const sides = [0, 1, 2, 3].filter((i) => i !== land); A.dark = sides.sort((a, b) => abs(turn(yaws[a] - atan2(P.x, P.z))) - abs(turn(yaws[b] - atan2(P.x, P.z))))[1 + (Math.random() < 0.5)] ?? sides[0]; A.yaw = yaws[A.dark]; A.falls = sides.filter((i) => i !== A.dark); A.w = this.sign('wedge', 0, 0, { r: ARENA, half: PI - S.safe, height: 1, yaw: A.yaw + PI, wash: S.wash }); this.say('wave-up', this.at, T); }
    const k = clamp(t / T), over = clamp((on - S.falls) / 1.5), run = smooth(0, S.falls, on); A.w?.set(k); G.hot = 0.5 * k * (on < 0); G.burn = 0.6 + 0.6 * k; G.x = 1 + 0.08 * k * (on < 0); G.lean = 0;
    // (it falls in to the middle, washes on over the land's side as it thins, and stands up again from where it stood)
    if (over < 1) for (const i of [0, 1, 2, 3]) if (i !== land) this.side(i, i === A.dark ? 0 : max(0.12 * smooth(0, 1, k), run) + 0.8 * over, i === A.dark ? 1 : over < 0.98 ? (1 + 0.4 * smooth(0, 0.9, k)) * (1 - 0.8 * run) * (1 - over) : 0, i === A.dark ? smooth(0, 0.35, k) * smooth(S.falls + 2.3, S.falls + 1.2, on) : 0);
    if (this.now(T)) { this.say('wave', this.at); this.shake('wave', 0.7); }
    if (on > S.falls * 0.55 && !A.hit) { const a = abs(turn(atan2(P.x, P.z) - A.yaw)), safe = hypot(P.x, P.z) > 0.2 && a < S.safe + this.body.radius / max(0.2, hypot(P.x, P.z)); A.hit = true; this.unsign(A.w); A.w = null; if (!safe) this.struck(S.dmg, _a.copy(P).addScaledVector(_b.set(sin(A.yaw), 0, cos(A.yaw)), -0.5), S.knock, 'longwave', 0.2); }
    if (this.now(T + S.falls + 0.15)) for (const w of [-0.75, 0, 0.75]) { const n = this.waves.all.length; this.waves.send(0, 0, A.yaw + w, 0.42, 0.3, ARENA + 0.2, S.ringSpeed, S.ringHeight); if (this.waves.all.length > n) Object.assign(this.waves.all[n], { dmg: S.ringDmg, knock: S.ringKnock, what: 'longwave-ring' }); }
    if (on > S.falls + 2.4 + S.rest) this.next();
  },

  // ---------------------------------------------------------------- the last opening
  // The bell comes down over everything. In there it is clear green water: jump, and go on jumping, up to its heart, before the light goes
  swallow(dt, P) {
    const S = this.skill('swallow'), A = this.A, G = this.to3, T = S.windup, t = this.st, on = t - T, J = this.player;
    if (this.was === 0) { this.say('swallow', this.at, T); A.w = this.sign('ring', 0, 0, { r: ARENA + 0.06, inner: (ARENA + 0.06) * 0.9, height: 0.4 }); for (const q of this.fallen) this.unmark(q.w); this.fallen.length = 0; }
    if (on < 0) { const k = t / T; A.w.set(k); G.x = 1.12; G.wide = 2.5 * smooth(0.12, 0.6, k); G.hem = smooth(0.4, 1, k); G.lean = 0; G.burn = 1.2; G.hot = k; if (k > 0.75) this.inner.go(this, smooth(0.75, 1, k), 0); return; }
    if (this.now(T) || !this.inside_) {
      this.inside_ = true; this.unsign(A.w); this.shake('swallow', 0.4); this.coast.hush?.(true); bus.emit('coast_swallowed', { on: true }); this.sea.show(false); this.tide.mirror.uWell.value = 0; this.selves.list.forEach((s, i) => { Object.assign(s, { out: false, down: 1, hot: 0, low: 0, go: null, lean: 0.3, side: (this.kept || []).includes(s) ? 1 : 0 }); s.round = i / 14 * PI * 2; s.up = 0.25 + 1.0 * ((i * 0.618) % 1); s.off = 0.7 + 0.7 * ((i * 0.382) % 1); });
    }
    G.x = 1.12; G.wide = 2.5; G.hem = 1; G.low = 0; G.burn = 0; const left = clamp(1 - on / S.secs); this.inner.go(this, 1, 1 - left); this.model.likeness.show = 0; this.model.ribs = 0.4 + 0.4 * abs(sin(this.t * (2 + 3 * (1 - left))));
    this.core.set(0.4 * sin(this.t * 0.35), this.y0 + S.high + 0.05 * sin(this.t * 0.8), 0.4 * cos(this.t * 0.35)); if (J.velocity) { J.velocity.y = max(J.velocity.y, -S.sinks); J.airJumps = max(J.airJumps, 1); }
    for (const s of this.selves.list) { s.round += dt * 0.09; s.show = min(1, s.show + dt); s.at.set(sin(s.round) * s.off, this.y0 + s.up + 0.05 * sin(this.t * 0.7 + s.i), cos(s.round) * s.off); s.face = s.round + PI / 2 + 0.5 * sin(this.t * 0.4 + s.i); }
    if ((A.hum = (A.hum ?? 0) - dt) <= 0) { A.hum = 5; this.say('inside'); } if ((A.beat = (A.beat ?? 0) - dt) <= 0) { A.beat = 0.5 + 0.7 * left; this.say('heart', this.core, 1 - left); } if (on > S.secs) this.outcome('missed');
  },
  // how the Swallow came out (OUTCOMES): everything after it asks here
  outcome(how) { if (this.state !== 'swallow') return; this.ended = how; this.go(OUTCOMES[how]); },
  // out of the water again, for good or not
  let_out() { this.inside_ = false; this.tide.mirror.uWell.value = 1; this.coast.hush?.(false); bus.emit('coast_swallowed', { on: false }); },
  spit(dt, P) {
    const S = this.skill('swallow'), G = this.to3, t = this.st; if (this.was === 0) { this.let_out(); this.say('spit'); this.sea.show(true); this.last.swallow = -9; this.struck(S.dmg, _a.set(0, this.y0, 0), S.knock, 'swallow', 0.25); this.shake('swallow', 0.5); this.S3.v = -1; }
    this.inner.go(this, 1 - smooth(0, 0.6, t), 0); for (const s of this.selves.list) s.show = max(0, 1 - t * 2); G.wide = 0; G.hem = 0; if (t > S.rest) { this.inner.go(this, 0, 0); this.next(); }
  },

  // It ends small. The water lets go of what it held, and they go out over the flat as lights, back to the sea; it stands and looks at the jelly, and goes after them, the last of them
  ends(dt, P) {
    const S = this.skill('ends'), M = this.model, W = M.want, G = this.to3, t = this.st, J = this.player; if (this.was === 0) {
      this.hp = 0; this.dead = true; this.clearWarnings(); this.waves.clear(); for (const s of this.shots) this.fx.free(s.m); this.shots.length = 0; this.bites.length = 0; M.at.copy(this.core).y -= 0.06; this.fx.impact(this.core, LOOK.color('farbell-ivory', '#fff1d6'), 0.2, 40); juice.feel('launched'); this.say('end'); this.let_out();
      this.selves.list.forEach((s) => { s.to = 1; s.out = false; s.go = null; }); this.S3.torn = 1;
    }
    Object.assign(G, { x: 0, torn: 1, burn: 0, hot: 0, lean: 0 }); this.inner.go(this, 1 - smooth(0.2, 1.8, t), 0); if (J.velocity && t < 2.5) J.velocity.y = max(J.velocity.y, -0.35);
    const down = smooth(0.2, 2.2, t), y = this.y0 + (this.core.y - 0.06 - this.y0) * (1 - down); M.at.y = y; M.air = down < 0.98; M.ribs = 0; W.stun = 0.5 * smooth(1.6, 2.2, t) * smooth(3.4, 2.8, t); W.lids = smooth(1, 2.8, t); M.likeness.show = down; M.likeness.size = max(1, 1 + 8 * (1 - smooth(1.8, 3.4, t))); if (this.now(2.1)) { this.say('step', M.at); this.coast.ripples?.push(M.at.x, M.at.z, 0.05, 0.6); }
    const { toDawn } = this.tide, sea = atan2(toDawn.x, toDawn.z), going = smooth(S.looks, S.looks + 0.8, t); W.look = going < 0.5 ? P : null; M.face += turn((going > 0.3 ? sea : atan2(P.x - M.at.x, P.z - M.at.z)) - M.face) * (1 - exp(-3 * dt)); if (going > 0.3) { W.lean = 0.2; M.at.x += sin(M.face) * S.walks * going * dt; M.at.z += cos(M.face) * S.walks * going * dt; }
    for (const s of this.selves.list) { const at = 1.0 + 0.12 * s.i, go = max(0, t - at); s.side += (1 - s.side) * (1 - exp(-1.5 * dt)); s.show = min(1, s.show + dt) * smooth(S.time, S.time - 1.5, t); s.at.y += (this.y0 - s.at.y) * (1 - exp(-1.1 * dt)); s.lean = 0.2 * clamp(go); s.face += turn(sea - s.face) * (1 - exp(-1.5 * dt)); s.at.x += sin(sea) * S.walks * clamp(go * 0.5) * dt; s.at.z += cos(sea) * S.walks * clamp(go * 0.5) * dt; }
    if (t > 2.2) this.sea.show(false); if (t > 1.9) this.inner.go(this, 0, 0); this.tide.back(smooth(S.back, S.time, t));
  },
};

// The green water in the bell, seen from in it: one closed skin round the flat, drawn on its inner side, that hides everything past it. It comes and goes in wisps, never as a fade. k: how much of it there is; dim: how far its light has gone
export class Inner {
  constructor(coast) {
    const g = new THREE.SphereGeometry(1, 40, 20), c = (n, d) => ({ value: new THREE.Color(LOOK.color(n, d)).convertSRGBToLinear() }); 
    this.uniforms = { ...coast.uniforms, uMid: { value: new THREE.Vector3() }, uHow: { value: new THREE.Vector2() }, uDeep: c('farbell-inside-deep', '#072a30'), uClear: c('farbell-inside-light', '#63bfa6') };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'in the Farbell', uniforms: this.uniforms, side: THREE.BackSide, vertexShader: INNER_V, fragmentShader: INNER_F })); this.mesh.name = 'in the Farbell'; this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false; this.mesh.userData.noCollide = this.mesh.userData.noCameraFade = true; coast.root.add(this.mesh);
  }
  go(fight, k, dim) { this.mesh.visible = k > 0.001; this.uniforms.uMid.value.set(0, fight.y0, 0); this.uniforms.uHow.value.set(k, dim); }
}
const INNER_V = /* glsl */`#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uMid; varying vec3 vW;
void main() { vec3 p = position * vec3(2.75, 2.9, 2.75); p.y = max(p.y, 0.012); vW = uMid + p; vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;
#include <logdepthbuf_vertex>
}`;
const INNER_F = /* glsl */`#include <common>
#include <logdepthbuf_pars_fragment>
${SHARED}
uniform vec3 uMid, uDeep, uClear; uniform vec2 uHow; varying vec3 vW;
void main() {
  #include <logdepthbuf_fragment>
  vec3 p = vW - uMid; float up = clamp(p.y / 2.9, 0.0, 1.0), a = atan(p.z, p.x); vec4 n = texture2D(uNoise, p.xz * 0.23 + vec2(uT * 0.02, p.y * 0.31 - uT * 0.03)); if (uHow.x * 1.35 < 0.15 + n.r * 0.6 + n.b * 0.45) discard;
  vec3 v = normalize(vW - cameraPosition); float shafts = texture2D(uNoise, vec2(a * 0.9549 + uT * 0.011, 0.31 + uT * 0.004)).g * texture2D(uNoise, vec2(a * 2.2282 - uT * 0.019, 0.77)).b, lit = pow(clamp(0.5 + 0.55 * v.y, 0.0, 1.0), 1.7);
  vec3 col = mix(uDeep, uClear, lit * (0.7 + 0.5 * n.g)) * (0.35 + 0.9 * lit) + uClear * shafts * shafts * smoothstep(0.02, 0.5, up) * 1.1;
  if (p.y < 0.02) { vec2 q = p.xz; float w1 = texture2D(uNoise, q * 1.9 + uT * 0.05).r + 0.4 * texture2D(uNoise, q * 5.3 - uT * 0.07).g, w2 = texture2D(uNoise, q * 2.23 - uT * vec2(0.04, 0.055)).r + 0.4 * texture2D(uNoise, q * 4.7 + uT * 0.05).b, net = pow(1.0 - min(1.0, abs(w1 - w2) * 3.2), 3.0); col = mix(uDeep * 0.8, uClear * 0.22, 0.5 * n.g) + uClear * net * 0.13 * smoothstep(2.4, 0.2, length(q)); }      // the sand under it, with the light broken up on it
  float near = exp(-dot(vW - uJ, vW - uJ) * 1.6); col = mix(col, col * 0.05 + uJellyColor * near * 0.12, pow(uHow.y, 1.4) * 0.97);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;
