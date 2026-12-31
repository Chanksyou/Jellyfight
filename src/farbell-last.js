// The Farbell's third part, and its end (farbell.js): the sea it held back goes down the Well and climbs out again as a bell of standing water (farbell-sea.js), and the small one is its heart.
// Then how it ends. What the bell does with itself is `to3` (where each of its poses is going, set anew every frame) and `S3` (where it is: on a spring, so that it sinks and rises like something heavy).
import * as THREE from 'three';
import { blastHits } from './vfx.js';
import { ARENA } from './farbell-tide.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { INSIDE, Inner } from './farbell-inside.js';
import { HOME } from './farbell-home.js';

const { floor, sin, cos, hypot, max, min, exp, atan2, acos, abs, ceil, sqrt, PI } = Math, clamp = (x) => max(0, min(1, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _h = V(), turn = (a) => atan2(sin(a), cos(a));
// x: how far it stands up; low: its heart hangs under the hem; torn; wide, hem: over the whole flat, and down on it; burn: its eye; hot: its arms, the Tell of what it does; lean: m out over the jelly;
// bow: rad its head is bent down (null: till its face is on the jelly); roll: tipped to a side; gape: its mouth; rear: its two front arms off the ground; stance: how wide it stands; w: how fast it goes to all that (a wind-up is slow, a blow is not)
export const REST3 = { x: 1, low: 0, torn: 0, wide: 0, hem: 0, burn: 0.6, hot: 0, lean: 0.3, bow: null, roll: 0, gape: 0.3, rear: 0, stance: 1, w: 5.5 };
// what the day makes of the coast's light (look.css)
const DAY = { uAirLow: ['farbell-day-low', '#93c2dc'], uAirHigh: ['farbell-day-high', '#2c70b4'], uAirShade: ['farbell-day-far', '#7fb2d2'], uRose: ['farbell-day-rose', '#f2ab92'], uApricot: ['farbell-day-gold', '#ffcf90'], uBelt: ['farbell-day-belt', '#9dc0da'], uSky: ['farbell-day-sky', '#9dbfda'], uUnder: ['farbell-day-under', '#6f6e6a'], uMoon: ['farbell-day-light', '#ffdcae'] };
const HOPS = [0, 2, 5, 7];      // the beats its rings go out on, from the first: hop, hop, and a breath. (A jump takes 1.08 s and two beats are 0.94 s, so three in a row that close could not all be hopped)
const POSES = ['bow', 'roll', 'gape', 'rear', 'lx', 'lz'], LONG = 1.5;      // LONG: m, one of its arms from the hip to the foot

export { Inner };
export const LAST = {
  ...INSIDE, ...HOME,
  // ---------------------------------------------------------------- its body
  // part `n` is over, whatever is left of its bar
  begins(n) { this.combo = null; this.hp = min(this.hp, this.left(n) * this.maxHp); },
  // its fury, 0..1: how much of the bar is gone since it stood up. All it does is that much quicker and wilder, and it comes apart
  fury() { return this.part < 3 ? 0 : this.part > 3 ? 1 : 1 - this.bar; },
  haste() { const S = this.skill('wild'); return this.part < 3 ? 1 : 1 - S.from - (S.quicker - S.from) * this.fury(); },
  // how hard it is pressed: 0, then 1, then 2 as its bar goes down, and does more in the same bar of the song. Nothing it does leaves the beat
  pressed() { const f = this.fury(); return (f > 0.35) + (f > 0.72); },
  // it howls each time, between two attacks: is one of them due?
  owed() { const n = this.pressed(); return this.part > 2 && n > (this.howls || 0) && n; },
  bell(dt) {
    const B = this.S3, G = this.to3, U = this.sea.uniforms, M = this.model, P = this.P, ease = (n, rate) => { B[n] += (G[n] - B[n]) * (1 - exp(-rate * dt)); }, fury = this.fury(), calm = juice.calm, t = this.t; this.sea.update(dt); if (!this.legs) this.sets();
    // hit hard: it is knocked back, squints, and pales
    if (this.hp < (this.wasHp ?? this.hp) - 7 && !this.dead) { B.vbow -= 0.7; B.vroll += 1.2 * (sin(t * 37) > 0 ? 1 : -1); B.hurt = 1; } this.wasHp = this.hp; B.hurt *= exp(-6 * dt);
    // it is never still: its weight goes from one side to the other, and its head with it
    const d = hypot(P.x, P.z) || 1, fx = P.x / d, fz = P.z / d, sway = calm ? 0 : (0.085 + 0.06 * fury) * sin(t * (0.95 + 0.7 * fury)) + 0.03 * sin(t * 2.3 + 1), shudder = calm ? 0 : 0.035 * fury * sin(t * 31) * max(0, sin(t * 1.7)), upright = 1 - min(1, B.wide), into = (this.enemies.beat || 0) % 1, nod = calm || this.dead ? 0 : exp(-5 * into) * (0.05 + 0.05 * fury);      // (and it nods on every beat)
    this.tick = !(into >= (this.into ?? 1)); this.into = into;
    const lean = G.lean * min(1.25, max(0.2, d - 0.25)) * upright, down = atan2(1.05 * B.x - 0.05, max(0.3, d - hypot(B.lx, B.lz))) * 0.82; const W = this.want_ ||= {}; W.bow = ((G.bow ?? min(0.86, max(0.2, down))) + nod) * upright; W.roll = (G.roll + sway * 1.3 + shudder) * upright; W.gape = G.gape; W.rear = G.rear; W.lx = fx * lean - fz * sway * upright; W.lz = fz * lean + fx * sway * upright;
    for (let n = ceil(dt / 0.012), h = dt / n; n > 0; n--) {
      B.v += ((G.x - nod * 0.5 - B.x) * 40 - B.v * 6.5) * h; B.x = max(0, B.x + B.v * h);
      for (const k of POSES) { const w = k === 'lx' || k === 'lz' ? G.w * 0.6 : k === 'gape' ? G.w * 1.5 : G.w; B['v' + k] += ((W[k] - B[k]) * w * w - B['v' + k] * w * 1.05) * h; B[k] += B['v' + k] * h; }
    }
    ease('low', 3.5); ease('torn', 6); ease('wide', 5); ease('hem', 5); ease('burn', 7); ease('hot', 9); B.gape = min(1.1, max(-0.05, B.gape));
    B.face = (B.face ?? atan2(P.z, P.x)) + turn(atan2(P.z, P.x) - (B.face ?? atan2(P.z, P.x))) * (1 - exp(-(2.4 + 1.5 * fury) * dt));
    // its hem comes after the rest of it, and past it
    for (let n = ceil(dt / 0.012), h = dt / n; n > 0; n--) for (const [k, f] of [['gx', -B.vlx * 0.3 - cos(B.face) * B.vbow * 0.07], ['gz', -B.vlz * 0.3 - sin(B.face) * B.vbow * 0.07]]) { B['v' + k] += ((f - B[k]) * 60 - B['v' + k] * 6) * h; B[k] += B['v' + k] * h; }
    const l = hypot(B.gx, B.gz), k = l > 0.3 ? 0.3 / l : 1; U.uLag.value.set(B.gx * k, B.gz * k);
    U.uBell.value.x = B.x; U.uBell.value.z = B.v * 2; U.uBell.value.w = B.torn; U.uDrop.value.set(B.hem, B.wide, B.low); U.uLean.value.set(B.lx, B.lz); U.uFace.value = B.face; U.uPose.value.set(B.bow, B.roll, max(0, B.gape), fury); U.uEyes.value.set(0.75, B.burn);
    // the living eye never leaves the jelly, but it is not steady: it darts, and comes back. A blink, now and then, of one and then of the other
    if ((B.darts -= dt) <= 0) { B.darts = 0.25 + Math.random() * (1.3 - 0.7 * fury); const off = Math.random() < 0.6 ? 0 : 0.35; B.dx = (Math.random() - 0.5) * off; B.dy = (Math.random() - 0.4) * off; B.dz = (Math.random() - 0.5) * off; } this.gaze ||= P.clone(); this.gaze.lerp(_h.set(P.x + B.dx, P.y + 0.05 + B.dy, P.z + B.dz), 1 - exp(-28 * dt)); U.uGaze.value.copy(this.gaze);
    if ((B.blinks -= dt) <= -0.26) B.blinks = 2.2 + 3 * Math.random(); const blink = (at) => 1 - max(0, 1 - abs(B.blinks + at) / 0.07), wide = clamp((B.burn - 0.5) * 0.9); U.uLids.value.set((0.46 + 0.12 * sin(t * 0.7) - 0.4 * B.hurt) * (0.2 + 0.8 * blink(0.19)), min(1.05, (0.62 + 0.4 * wide - 0.5 * B.hurt) * (0.05 + 0.95 * blink(0.08))), clamp(0.25 * wide + 0.6 * fury + 0.12 * sin(t * 3.1)), B.hurt);
    this.walks(dt, P, fury);
    if (this.part > 2 && !this.inside_ && this.state !== 'ends') { const h = this.heart(_a); M.at.set(h.x, h.y - 0.06, h.z); M.air = true; M.likeness.show = 0; M.want.spread = 0.3 + 0.2 * sin(this.t * 1.3); M.face += turn(atan2(P.x - h.x, P.z - h.z) - M.face) * (1 - exp(-3 * dt)); }
    if (this.fallen) this.raining(dt);
  },
  // its nine arms, as they stand at first; and its body, at rest
  sets() { this.legs = this.sea.steps.map((q, i) => ({ i, x: q.x, z: q.z, y: 0, k: 1, sx: q.x, sz: q.z, tx: q.x, tz: q.z, long: 0.4, mode: 'stands', q: null, hot: 0, a: atan2(q.z, q.x) })); const B = this.S3; for (const k of POSES) B['v' + k] = B[k] = 0; Object.assign(B, { gx: 0, gz: 0, vgx: 0, vgz: 0, hurt: 0, darts: 1, blinks: 2, dx: 0, dy: 0, dz: 0 }); this.sea.knees.forEach((n, i) => { const q = this.sea.steps[i]; n.set(q.x, 0.5, q.z); }); },
  // each arm stands where it was put till the body has gone too far from it; then, on the next beat, it is picked up, carried over, and stamped down on the one after. One that has a circle to strike stands over that first, high up, and comes down on it
  walks(dt, P, fury) {
    const B = this.S3, G = this.to3, Y = this.y0, open = 1 + 1.6 * B.wide; let up = 0; for (const L of this.legs) if (L.mode !== 'stands') up++;
    for (const L of this.legs) {
      // (none stands before its face: those in front go to the sides of it)
      const q = this.sea.steps[L.i], far0 = hypot(q.x, q.z) * open * G.stance, rel = turn(atan2(q.z, q.x) - B.face), aside = abs(rel) < 1 ? (rel < 0 ? -1 : 1) * (0.62 + 0.38 * abs(rel)) : rel, a0 = B.face + aside, hx = cos(a0) * far0 + B.lx * 0.55, hz = sin(a0) * far0 + B.lz * 0.55, off = hypot(hx - L.x, hz - L.z), before = this.legs[(L.i + 8) % 9], after = this.legs[(L.i + 1) % 9]; let lift = 0; L.hot = max(0, L.hot - 3 * dt);
      if (B.wide > 0.15 || B.x < 0.5) { const k = 1 - exp(-7 * dt); L.mode = 'stands'; L.q = null; L.x += (hx - L.x) * k; L.z += (hz - L.z) * k; L.y *= 1 - k; }
      else if (L.mode === 'strikes') {
        const c = L.q, T = c.S.windup; if (!this.fallen?.includes(c)) c.t += dt; const t = c.t + dt, over = smooth(0, 0.45 * T, t), out = hypot(c.x, c.z) || 1, back = 0.16 * smooth(T * 0.55, T * 0.85, t) * (1 - smooth(T - 0.1, T, t)), fall = clamp((t - T + 0.1) / 0.1); L.hot = max(L.hot, 0.35 + 0.9 * clamp(t / T));
        L.x = L.sx + (c.x + c.x / out * back - L.sx) * over; L.z = L.sz + (c.z + c.z / out * back - L.sz) * over; L.y = (0.62 * over + 0.2 * smooth(T * 0.5, T * 0.88, t) + 0.012 * sin(t * 40 + L.i) * over) * (1 - fall * fall); if (t > T + 0.32) { L.mode = 'stands'; L.q = null; L.y = 0; }
      } else if (L.mode === 'steps') {
        L.k = min(1, L.k + dt / L.long); const over = smooth(0, 0.82, L.k), u = clamp((L.k - 0.58) / 0.42); L.x = L.sx + (L.tx - L.sx) * over; L.z = L.sz + (L.tz - L.sz) * over; L.y = (0.17 + 0.13 * fury) * smooth(0, 0.5, L.k) * (1 - u * u); if (L.k >= 1) { L.mode = 'stands'; L.y = 0; this.puts(L, 0.45 + 0.4 * fury); }
      } else if (G.drag) { const l = hypot(L.x, L.z), go = min(max(0, l - 0.62), G.drag * dt); L.x -= L.x / l * go; L.z -= L.z / l * go; if (go > 0 && Math.random() < 5 * dt) this.coast.ripples?.push(L.x, L.z, 0.03, 0.4); }
      else if (this.tick && !this.dead && !G.rear && (off > 0.17 - 0.05 * fury || (off > 0.05 && Math.random() < 0.65 + 0.3 * fury)) && up < 2 + 2 * fury && before.mode === 'stands' && after.mode === 'stands') { up++; const far = 1.18; Object.assign(L, { mode: 'steps', k: 0, long: 60 / (this.enemies.bpm || 120), sx: L.x, sz: L.z, tx: L.x + (hx - L.x) * far + 0.06 * (Math.random() - 0.5), tz: L.z + (hz - L.z) * far + 0.06 * (Math.random() - 0.5) }); }
      // the two or three in front leave the ground when it rears, drawn up and out, and come down together
      if (B.rear > 0.01 && L.mode === 'stands') { const front = smooth(1.25, 0.5, abs(turn(atan2(L.z, L.x) - B.face))); lift = front * B.rear; L.hot = max(L.hot, 0.8 * lift); }
      const f = this.sea.feet[L.i], l = hypot(L.x, L.z) || 1; f.x = L.x * (1 + 0.12 * lift); f.z = L.z * (1 + 0.12 * lift); f.y = max(0, L.y + 0.62 * lift); f.w = max(L.hot, B.hot * (0.8 + 0.2 * sin(this.t * 9 + L.i)));
      // its knee stands up and out by however much of the arm there is to spare, and gets there a little late
      const h = this.sea.hip(L.i, _h), y = h.y - Y, gap = hypot(h.x - f.x, y - f.y, h.z - f.z), spare = 0.5 * sqrt(max(0.03, (LONG * B.x) ** 2 - gap * gap)) * (1 - min(1, B.wide)), n = this.sea.knees[L.i], k = 1 - exp(-15 * dt); n.x += ((h.x + f.x) / 2 + f.x / l * spare * 0.62 - n.x) * k; n.z += ((h.z + f.z) / 2 + f.z / l * spare * 0.62 - n.z) * k; n.y += (max(0.05, (y + f.y) / 2 + spare * 0.7) - n.y) * k;
    }
  },
  // an arm comes down: the floor answers
  puts(L, big) { this.coast.ripples?.push(L.x, L.z, 0.05, big); this.fx.burst(_h.set(L.x, this.y0 + 0.012, L.z), this.spray ||= LOOK.list('farbell-spray', ['#b9cfd8', '#7e98a8', '#dfeaee']), 5, 0.004, 0.35, this.y0); this.say('foot', L, big); },
  // one kick through the whole of it: its head (down is +), its mouth (open is +), its height
  heave(bow, gape = 0, up = 0) { const B = this.S3; B.vbow += bow; B.vgape += gape; B.v += up; },
  heart(out) { return this.inside_ ? out.copy(this.core) : this.sea.heart(out); },
  // Between combos it hangs over the jelly, breathing. Twice as it loses it throws its head back and howls
  hover() {
    const f = this.fury(), G = this.to3; G.burn = 0.6 + 0.15 * sin(this.t * 2.1) + 0.3 * f; G.gape = 0.34 + 0.14 * sin(this.t * 1.6) + 0.25 * f;
  },
  howl(dt, P) {
    const S = this.skill('wild'), G = this.to3, A = this.A, t = this.st; if (this.was === 0) { const { Q, first } = this.onBeat(); A.T = first(S.howls); A.down = A.T - Q; this.say('roar', this.at, A.T); } const k = t < A.down ? 0.82 * t / A.down : 0.82 + 0.18 * (t - A.down) / (A.T - A.down);
    G.burn = 1.1; Object.assign(G, k < 0.22 ? { x: 1.08, bow: -0.1, gape: 0, lean: 0, rear: 0.8, w: 8 } : k < 0.8 ? { x: 1.0, bow: 0.95, gape: 1.1, lean: 0.45, rear: 0.7, w: 13, roll: 0.09 * sin(t * 21) } : { x: 0.95, lean: 0.42, gape: 0.7, w: 14 }); G.hot = k > 0.22 ? 0.5 : 0;
    if (this.now(A.down * 0.29)) { this.shake('howl', 0.55); juice.feel('impact-big'); } if (k > 0.24 && k < 0.8 && Math.random() < dt * 40) { const a = Math.random() * 6.3; this.sea.placed(cos(a) * 0.72, 0.68, sin(a) * 0.72, _a); this.fx.burst(_a, this.spray ||= LOOK.list('farbell-spray', ['#b9cfd8', '#7e98a8', '#dfeaee']), 4, 0.008, 1.1, this.y0); this.coast.ripples?.push(cos(a) * (0.6 + Math.random()), sin(a) * (0.6 + Math.random()), 0.05, 0.8); }
    if (this.now(A.down)) { this.thud(0, 0, 1.4); this.stamp(); } if (k >= 1) this.next();
  },
  // both front arms are down again
  stamp() { for (const L of this.legs) if (abs(turn(atan2(L.z, L.x) - this.S3.face)) < 0.9) this.puts(L, 1); this.shake('stamp', 0.3); },

  // It gives way, and lets everything in: the pale ones run to the Well and down it, it goes after them, and the sea climbs out
  stands(dt, P) {
    const S = this.skill('stands'), T = S.time, t = this.st, M = this.model, W = M.want, G = this.to3; G.x = 0;
    if (this.was === 0) { this.callBack(); this.begins(2); this.legs = null; this.howls = 0; this.kept = this.mine.slice(); this.shots.forEach((s) => this.fx.free(s.m)); this.shots.length = 0; this.say('change'); this.fallen = []; this.S3.x = this.S3.v = 0; this.selves.list.forEach((s) => { if (!s.out) s.go = { x: 0, z: 0, v: 0.9 + 0.5 * Math.random() }; }); }
    for (const s of this.selves.list) if (s.go && !s.out) { const d = hypot(s.at.x, s.at.z); if (d < 0.3) { s.at.y = this.y0 - 0.3 * smooth(0.3, 0.08, d); s.show = min(s.show, smooth(0.04, 0.26, d)); if (d < 0.1) s.go = null; } }
    const down = T * 0.32; this.tide.mirror.uDraw.value = 1.2 * smooth(0, 0.6, t) * smooth(T, T * 0.7, t);
    if (t < down) { this.grounded(dt); this.reach(dt, 0, 0, 1.1); W.stun = 0.5 * smooth(0, 0.3, t) * smooth(down, down * 0.6, t); M.ribs = smooth(down * 0.4, down, t); W.low = 0.6 * M.ribs; this.square(dt, P, 5); }
    else { const k = clamp((t - down) / 0.55); this.at.set(0, this.y0 + 0.16 * sin(PI * min(1, k * 1.25)) - 0.5 * k * k, 0); M.air = true; W.gather = 1; W.dim = k; W.big = 1; M.likeness.show = 1 - k; if (this.now(down + 0.45)) this.thud(0, 0, 1.6); }
    if (this.now(T * 0.45)) { this.sea.show(true); this.say('stands'); juice.shake(LOOK.num('farbell-stands-shake', 0.5)); } if (t > T * 0.45) { G.x = smooth(T * 0.42, T * 0.86, t); G.burn = 1.3 * smooth(T * 0.72, T * 0.8, t); const up = smooth(T * 0.68, T * 0.8, t); Object.assign(G, { lean: 0.05, bow: 1.0 - 0.75 * up, gape: 0.05 + 0.95 * smooth(T * 0.78, T * 0.84, t) * smooth(T, T * 0.95, t), w: 7 }); if (this.now(T * 0.8)) { this.say('roar', this.at, T * 0.2); this.shake('howl', 0.55); } if (Math.random() < dt * 30) { const a = Math.random() * 6.3; this.coast.ripples?.push(cos(a) * 0.45, sin(a) * 0.45, 0.06, 1); } }
    else G.burn = 0; this.tide.mirror.uGather.value = smooth(T * 0.3, T * 0.7, t); if (t > T) { this.part = 3; for (const s of this.selves.list) { s.show = 0; s.go = null; } this.next(); }
  },

  // ---------------------------------------------------------------- what falls out of it
  // one more circle: `S.windup` s till something lands on (x, z). `self`: one of the drowned, which lies there a while; `arm`: it strikes there itself, if it has one free
  fall(x, z, S, what, self, arm) { const l = hypot(x, z) || 1e-3, far = min(ARENA - 0.1, max(0.34, l)); x *= far / l; z *= far / l; const w = this.mark('disc', x, z, { r: S.radius, height: S.radius }); this.fallen.push({ x, z, S, what, self, w, t: 0 }); if (self) { self.out = false; self.to = 0; self.side = 0; self.down = 0; self.low = 0; self.hot = 0.6; self.at.set(x, this.y0 + S.from, z); } if (arm && this.legs) { const a = atan2(z, x); let best = null, least = 1.3; for (const L of this.legs) { const by = abs(turn(atan2(L.z, L.x) - a)); if (L.mode !== 'strikes' && by < least) { least = by; best = L; } } if (best) { const q = this.fallen.at(-1); q.arm = best; Object.assign(best, { mode: 'strikes', q, sx: best.x, sz: best.z }); this.say('swing', q, 0.4); } } },
  raining(dt) {
    for (const q of this.fallen) {
      const T = q.S.windup, was = q.t; q.t += dt; const k = q.t / T, s = q.self; if (s) { s.show = q.t < T ? smooth(0, 0.25, q.t) : smooth(T + q.S.lies, T + q.S.lies - 0.5, q.t); const f = clamp((q.t - T + 0.42) / 0.42); s.at.y = this.y0 + q.S.from * (1 - f * f); s.hot = q.t < T ? 0.6 : max(0, s.hot - 2 * dt); }
      if (q.w) q.w.set(k); if (was < T && q.t >= T) {
        q.w = this.unmark(q.w); this.thud(q.x, q.z, q.self ? 1 : 0.8); this.say(q.self ? 'lands' : q.arm ? 'slam' : 'light', q); if (q.arm) { this.shake('stab', 0.16); this.S3.v -= 0.5; } if (blastHits(_b.set(q.x, this.y0, q.z), q.S.radius, this.P, this.body)) this.struck(q.S.dmg, _b, q.S.knock, q.what, 0.06, 0.35);
      } else if (!q.self && !q.arm && q.t > T - 0.3 && q.t < T) this.fx.burst(_a.set(q.x, this.y0 + 1.1 * (1 - ((q.t - T + 0.3) / 0.3) ** 2) + 0.05, q.z), this.spray ||= ['#b9cfd8', '#7e98a8', '#dfeaee'], 2, 0.007, 0.1, this.y0);
    }
    this.fallen = this.fallen.filter((q) => q.t < q.S.windup + (q.self ? q.S.lies : 0));
  },
  // the same at the jelly: blow `n` of a row, by turns where it is and where it will be (`ahead`)
  falls(P, n, S, what, self, arm) { const at = this.ahead(P, n, S.windup); this.fall(at.x + (Math.random() - 0.5) * 0.1, at.z + (Math.random() - 0.5) * 0.1, S, what, self, arm); },
  spare() { return this.selves.list.find((s) => !this.fallen.some((q) => q.self === s) && s.show < 0.02); },

  // It rears: its head goes back, its mouth opens, its front arms leave the ground, and for a beat it hangs there. Then all of it comes down, on the beat, and again on beats of its own (HOPS): a ring over the whole flat each time, so hop, hop, a breath, hop.
  // Then it goes on striking at the jelly with its arms, one every half beat
  toll(dt, P) {
    const S = this.skill('toll'), A = this.A, G = this.to3, t = this.st, more = this.pressed(); if (this.was === 0) { const { Q, first } = this.onBeat(); A.Q = Q; A.T = first(this.wind(S) * this.haste()); A.n = S.rings + (more > 1); A.at = HOPS.slice(0, A.n).map((b) => A.T + b * Q); A.last = A.at.at(-1); A.falls = S.falls + (more ? S.more : 0); A.S = { ...S, windup: S.shown * Q }; this.say('toll-up', this.at, A.T); A.w = this.sign('ring', 0, 0, { r: S.edge, inner: S.edge * 0.62, height: S.ringHeight }); }
    const { Q, T } = A;
    for (let i = 0; i < A.n; i++) if (this.now(A.at[i])) { this.tolls++; this.say('toll', this.at); this.shake('toll', i ? 0.4 : 0.6); if (!i) juice.feel('launched'); this.S3.v = -3; this.heave(1.5, -9); this.stamp(); this.wave(0, 0, S.edge * 0.6, ARENA + 0.25, S, 'toll'); this.thud(0, 0, 1.8); if (blastHits(_a.set(0, this.y0, 0), S.edge, P, this.body)) this.struck(S.dmg, _a, S.knock, 'toll'); if (i === A.n - 1) A.w = this.unsign(A.w); }
    if (t < A.last) {
      const i = A.at.findIndex((x) => x > t), at = A.at[i], k = clamp(1 - (at - t) / (i ? 2 * Q : T)), falls = at - t < 0.13; A.w.set(k); G.burn = 0.6 + 0.8 * k; G.hot = 0.6 * k; if (i && t - A.at[i - 1] < 0.2) { Object.assign(G, { x: 0.86, bow: 0.95, gape: 0, lean: 0.38, w: 12 }); return; }
      G.x = 1 + 0.2 * smooth(0, 0.7, k); Object.assign(G, falls ? { bow: 1.0, lean: 0.4, rear: 0, gape: 1, w: 20 } : { bow: 0.55 - 0.25 * smooth(0, 0.55, k), lean: 0.24 - 0.3 * smooth(0, 0.5, k), rear: smooth(0.1, 0.6, k), gape: smooth(0.2, 0.7, k), roll: k > 0.7 ? 0.03 * sin(t * 45) : 0, w: i ? 11 : 7 }); return;
    }
    const on = t - A.last; if (on < 0.4) Object.assign(G, { x: 0.86, bow: 0.95, gape: 0, lean: 0.38, w: 12 }); else { G.gape = 0.45; G.burn = 0.95; G.x = 1.04; }
    for (let i = 0; i < A.falls; i++) if (this.now(A.last + Q * (1 + i / 2))) this.falls(P, i, A.S, 'toll', null, true);
    if (on > Q * (1 + A.falls / 2) + this.pause(S)) this.next();
  },

  // It stamps round itself in time: its nine arms up, and down on nine wedges, and then into the nine between them, over and over, in a rhythm of its own (`gaps`). Where they came down last is where to stand next: side, and side, and side.
  // The next wedges show, faint, half a beat before these are full. Pressed, it goes on for longer, water comes down somewhere between two of them, and it ends in one ring, to hop; but never the first time
  march(dt, P) {
    const S = this.skill('march'), A = this.A, G = this.to3, t = this.st;
    if (this.was === 0) { const { Q, first } = this.onBeat(), more = this.marched ? this.pressed() : 0; this.marched = (this.marched || 0) + 1; A.Q = Q; A.T = first(S.windup); A.n = S.stamps + more * S.more; A.gaps = Array.from({ length: A.n }, (_, i) => (i ? S.gaps[(i - 1) % S.gaps.length] * Q : A.T)); let at = 0; A.at = A.gaps.map((g) => (at += g)); A.last = at; A.ends = A.last + (more ? 2 * Q : 0); A.falls = more > 0; A.S = { ...S, windup: S.shown * Q }; A.yaw = atan2(P.x, P.z); this.say('ribs', this.at, A.T); }
    const { Q } = A, at = (i) => A.at[min(i, A.n - 1)];
    for (let i = 0; i < A.n; i++) {
      const from = i ? at(i - 1) - 0.5 * Q : 0; if (i && this.now(at(i - 1))) A.fan?.w[0].fade(1); if (i ? this.now(from) : this.was === 0) A.fan = this.spokes(9, A.yaw + (i % 2) * PI / 9, { ...S, windup: at(i) - from }, 'march', () => this.stamps()); if (i && this.now(from)) A.fan.w[0].fade(S.faint);
      if (A.falls && i < A.n - 1 && this.now(at(i) + (A.gaps[i + 1] < 2 * Q ? 0.5 : 1) * Q - A.S.windup)) { const a = A.yaw + (floor(Math.random() * 9) * 2 + i % 2) * PI / 9, r = 0.7 + Math.random();      // (on a wedge that has just landed, so that of the two ways to step after it one is always free)
        this.fall(sin(a) * r, cos(a) * r, A.S, 'march'); }
      if (i ? this.now(at(i - 1)) : this.was === 0) this.raises(A.yaw + (i % 2) * PI / 9, S.out, A.gaps[i]);
    }
    if (A.ends > A.last && this.now(A.ends)) { this.say('toll', this.at); this.stamp(); this.heave(1.2, -6); this.wave(0, 0, 0.25, ARENA + 0.25, S, 'march'); this.thud(0, 0, 1.4); }
    const next = A.at.findIndex((x) => x >= t), i = next < 0 ? A.n : next, by = (i < A.n ? A.at[i] : A.last + 2 * Q) - t, k = clamp(1 - by / (A.gaps[i] ?? 2 * Q)); if (t < A.ends) Object.assign(G, { x: by < 0.12 ? 0.9 : 0.96 + 0.2 * smooth(0.1, 0.7, k), burn: 0.7 + 0.6 * k, hot: 0.5 * k, lean: 0.25, bow: by < 0.12 ? 0.95 : 0.5, gape: 0.3 + 0.5 * k, roll: (i % 2 ? 1 : -1) * 0.2 * smooth(0, 0.6, k), rear: i === A.n ? smooth(0.1, 0.7, k) : 0, w: by < 0.12 ? 20 : 10 });
    if (t > A.ends + this.pause(S)) this.next();
  },
  // each of its arms is lifted, and will be on one of nine places round it, the first at `yaw`, in `T` s
  raises(yaw, out, T) { if (!this.legs) return; const by = this.legs.map((L) => ({ L, a: atan2(L.x, L.z) })).sort((p, q) => p.a - q.a), one = 2 * PI / 9, k = Math.round((by.reduce((n, q, i) => n + turn(q.a - i * one - by[0].a), 0) / 9 + by[0].a - yaw) / one); by.forEach(({ L }, i) => { const a = yaw + (k + i) * one; Object.assign(L, { mode: 'strikes', sx: L.x, sz: L.z, q: { x: sin(a) * out, z: cos(a) * out, S: { windup: T }, t: 0 } }); }); },
  // all of them are down at once
  stamps() { this.say('slam', this.at); this.shake('march', 0.34); this.S3.v -= 1.6; this.heave(0.7, -4); for (const L of this.legs || []) { const q = L.q; if (!q) continue; this.coast.ripples?.push(q.x, q.z, 0.07, 1.2); this.fx.burst(_h.set(q.x, this.y0 + 0.012, q.z), this.spray ||= LOOK.list('farbell-spray', ['#b9cfd8', '#7e98a8', '#dfeaee']), 5, 0.005, 0.5, this.y0); } this.coast.weave?.pulse(0, 0, 0.8); },

  // It lets go of the lights it carries over the jelly, three to a breath, half a beat apart, and a half beat's rest; pressed, without the rest. Those that stood with the jelly fall on it instead
  drowned(dt, P) {
    const S = this.skill('drowned'), A = this.A, G = this.to3, t = this.st; if (this.was === 0) { const { Q, first } = this.onBeat(); A.Q = Q; A.T = first(S.first); A.S = { ...S, windup: S.shown * Q }; A.at = Array.from({ length: S.count }, (_, i) => A.T + Q * (this.pressed() ? i / 2 : 2 * Math.floor(i / 3) + i % 3 / 2)); A.kept = (this.kept || []).splice(0, 2); this.say('ribs', this.at, A.T); }
    const { Q, T } = A, last = A.at.at(-1), n = A.at.filter((x) => t >= x).length, side = Math.ceil(n / 3) % 2 ? 1 : -1; G.hot = 0.4 * smooth(0, T, t); G.x = 1.05; G.burn = 1; Object.assign(G, n && t < last + Q ? { roll: side * 0.42, gape: 0.75, bow: 0.35, lean: 0.34, w: 11 } : !n ? { bow: 0.15, gape: 0.7, lean: 0.05, roll: 0.3 * smooth(0, T, t), w: 9 } : { gape: 0.3 });
    A.at.forEach((x, i) => { if (!this.now(x)) return; this.heave(3.2, 3); this.say('swing', this.at, 0.6); this.falls(P, i, A.S, 'drowned', this.spare()); });
    A.kept.forEach((s, i) => { if (!this.now(T + (2 + 2 * i) * Q)) return; this.heart(_a); this.fx.impact(_a, LOOK.color('farbell-teal', '#7fe9d8'), 0.12, 30); this.say('guard', _a); this.S3.v -= 1; this.damage(this.maxHp * S.kept, LOOK.color('farbell-teal', '#7fe9d8')); }); if (this.state !== 'drowned') return;      // (that was the last of its bar)
    if (t > last + Q / 2 + this.pause(S)) this.next();
  },

  // Everything runs back to it and takes the jelly along; its heart hangs low while it draws, and its mouth shuts on every beat. Round it, never away: and an arm comes down at the jelly on every beat; pressed, one more comes down between, to one side of it and then the other
  undertow(dt, P) {
    const S = this.skill('undertow'), A = this.A, G = this.to3, t = this.st, rest = this.pause(S); if (this.was === 0) { const { Q, first } = this.onBeat(); A.Q = Q; A.T = first(this.wind(S) * this.haste()); A.beats = Math.round(S.secs / Q); A.S = { windup: S.shown * Q, radius: S.armRadius, dmg: S.armDmg, knock: S.knock }; this.say('undertow', this.at, A.T + S.secs); A.w = this.sign('disc', 0, 0, { r: S.radius, height: 0.3 }); }
    const { Q, T } = A, secs = A.beats * Q, on = t - T, k = clamp(t / T), pull = smooth(0, 0.5, on) * smooth(secs, secs - 0.4, on); A.w?.set(k); this.pull = S.pull * pull; this.tide.mirror.uDraw.value = 1.4 * smooth(0, T, t) * smooth(T + secs, T + secs - 0.4, t); G.low = t > T * 0.3 && on < secs + rest ? 1 : 0; G.hot = 0.35 * k; G.x = 1 - 0.2 * k; G.burn = 1.1; const drinks = on > -0.1 && on < secs; Object.assign(G, { lean: drinks ? 0.16 : 0.3 - 0.3 * k, bow: drinks ? 0.62 : 0.4 - 0.3 * smooth(0, 0.75, k), gape: on < secs ? 1 : 0.2, stance: drinks ? 1 : 1.18, drag: drinks ? 0.14 : 0, w: drinks ? 9 : 6.5 });
    if (pull > 0.05 && Math.random() < dt * 26) { const a = Math.random() * 6.3, r = 0.5 + 1.3 * Math.random(); _b.set(-cos(a), 0, -sin(a)); this.fx.glow.emit(_a.set(cos(a) * r, this.y0 + 0.01, sin(a) * r), this.pale ||= new THREE.Color(LOOK.color('farbell-sea-foam', '#c9d6dc')), 0.012, 0.03, 0.6, 0.35, _b.multiplyScalar(0.9)); }
    for (let i = 0; i < A.beats; i++) if (this.now(T + i * Q)) {
      if (blastHits(_a.set(0, this.y0, 0), S.radius, P, this.body)) this.struck(S.dmg, _a, S.knock, 'undertow', 0.05, 0.3); this.thud(cos(t * 9) * 0.25, sin(t * 9) * 0.25, 0.6); this.heave(2.6, -13, -1.1); this.say('jaws', this.at);
      if (i < A.beats - 1) this.falls(P, i, A.S, 'undertow', null, true);
    }
    if (this.pressed()) for (let i = 0; i < A.beats - 2; i++) if (this.now(T + (i + 0.5) * Q)) { const a = atan2(P.x, P.z) + (i % 2 ? -S.aside : S.aside), r = hypot(P.x, P.z); this.fall(sin(a) * r, cos(a) * r, A.S, 'undertow', null, true); }
    if (this.now(T + secs)) A.w = this.unsign(A.w); if (on > secs + rest) this.next();
  },

  // how far the jelly has to go, m, to stand in the dry before the wall at `yaw`: straight there, or round what stands in the middle
  toDry(P, yaw) { const c = 0.25, r = max(c, hypot(P.x, P.z)), off = max(0, abs(turn(atan2(P.x, P.z) - yaw)) - this.skill('longwave').safe * 0.75), bend = acos(c / r); return off < bend ? r * sin(off) : sqrt(r * r - c * c) + c * (off - bend); },
  // The walls it has held back all this while are let go, from every side but one. Behind that one it is dry: never where the jelly stands now, and however wild it is, it winds up for as long as a quick jelly needs to get there. Then the wash comes, low rings in the Toll's own time: hop each
  longwave(dt, P) {
    const S = this.skill('longwave'), A = this.A, G = this.to3, land = this.tide.landSide, yaws = [PI / 2, -PI / 2, 0, PI], h = this.haste();
    if (this.was === 0) {
      const far = [0, 1, 2, 3].filter((i) => i !== land).map((i) => [i, this.toDry(P, yaws[i])]).filter((q) => q[1] > 0.2).sort((a, b) => a[1] - b[1]), [dark, walk] = far[+(far[1]?.[1] < far[0][1] + 0.2 && Math.random() < 0.5)];
      A.dark = dark; A.yaw = yaws[dark]; const { Q, first } = this.onBeat(); A.Q = Q; A.T = first(max(this.wind(S) * h, walk / S.pace + S.sees * h - Q)); A.at = HOPS.slice(0, S.rings + (this.pressed() > 0)).map((b) => A.T + (2 + b) * Q); A.ends = max(A.T + Q + S.ebbs, A.at.at(-1) + Q); A.w = this.sign('wedge', 0, 0, { r: ARENA, half: PI - S.safe, height: 1, yaw: A.yaw + PI, wash: S.wash }); this.say('wave-up', this.at, A.T);
    }
    const { T, Q } = A, t = this.st, on = t - T;
    const k = clamp(t / T), over = clamp((on - Q) / 1.5), run = smooth(0, Q, on); A.w?.set(k); G.hot = 0.5 * k * (on < 0); G.burn = 0.6 + 0.6 * k; G.x = 1 + 0.2 * smooth(0, 0.6, k) * (on < 0); Object.assign(G, on < -0.1 ? { lean: 0.02, bow: 0.5 - 0.22 * smooth(0, 0.6, k), rear: smooth(0.15, 0.7, k), gape: smooth(0.1, 0.6, k), roll: 0.05 * sin(t * (3 + 9 * k)), w: 6 } : on < 0.7 ? { x: 0.88, lean: 0.4, bow: 1.0, gape: 0, w: 15 } : {});
    // (it falls in to the middle, washes on over the land's side as it thins, and stands up again from where it stood)
    if (over < 1) for (const i of [0, 1, 2, 3]) if (i !== land) this.side(i, i === A.dark ? 0 : max(0.12 * smooth(0, 1, k), run) + 0.8 * over, i === A.dark ? 1 : over < 0.98 ? (1 + 0.4 * smooth(0, 0.9, k)) * (1 - 0.8 * run) * (1 - over) : 0, i === A.dark ? smooth(0, 0.35, k) * smooth(Q + S.ebbs, Q + S.ebbs * 0.5, on) : 0);
    if (this.now(T)) { this.say('wave', this.at); this.shake('wave', 0.7); this.stamp(); this.heave(1.5, -6, -2); }
    if (on >= Q && !A.hit) { const a = abs(turn(atan2(P.x, P.z) - A.yaw)), safe = hypot(P.x, P.z) > 0.2 && a < S.safe + this.body.radius / max(0.2, hypot(P.x, P.z)); A.hit = true; this.unsign(A.w); A.w = null; if (!safe) this.struck(S.dmg, _a.copy(P).addScaledVector(_b.set(sin(A.yaw), 0, cos(A.yaw)), -0.5), S.knock, 'longwave', 0.2); }
    for (const x of A.at) if (this.now(x)) { this.stamp(); this.heave(1, -4, -1.2); for (const w of [-0.75, 0, 0.75]) { const n = this.waves.all.length; this.waves.send(0, 0, A.yaw + w, 0.42, 0.25, ARENA + 0.2, S.ringSpeed, S.ringHeight); if (this.waves.all.length > n) Object.assign(this.waves.all[n], { dmg: S.ringDmg, knock: S.ringKnock, what: 'longwave-ring' }); } }
    { const next = A.at.find((x) => x > t), k = next ? 1 - (next - t) / Q : 0; if (k > 0) Object.assign(G, k < 0.8 ? { rear: smooth(0, 0.7, k), x: 1.08, gape: 0.6, w: 11 } : { rear: 0, x: 0.9, bow: 0.9, w: 18 }); }      // (its front arms go up before each of them)
    if (t > A.ends + this.pause(S)) this.next();
  },

  // ---------------------------------------------------------------- the third part
  // The third bar is empty. It lets go of everything, rears, and comes down over the whole flat with the jelly under it: from then on the fight is in there (farbell-inside.js)
  swallow(dt, P) {
    const S = this.skill('swallow'), A = this.A, G = this.to3, T = S.windup, t = this.st, k = t / T;
    if (this.was === 0) { this.begins(3); this.callOff(); this.calms(); this.say('swallow', this.at, T); A.w = this.sign('ring', 0, 0, { r: ARENA + 0.06, inner: (ARENA + 0.06) * 0.9, height: 0.4 }); }
    if (t < T) { A.w.set(k); G.x = 1.12 + 0.1 * smooth(0, 0.3, k); G.wide = 2.5 * smooth(0.5, 0.86, k); G.hem = smooth(0.56, 1, k); G.burn = 1.35; G.hot = k; Object.assign(G, k < 0.36 ? { lean: 0.02, bow: 0.3 - 0.25 * smooth(0, 0.22, k), rear: smooth(0, 0.25, k), gape: smooth(0.04, 0.24, k), w: 8 } : { x: 1.0, lean: 0.55, bow: 1.0, gape: 1.05, w: 11 }); if (this.now(T * 0.42)) { this.stamp(); this.say('jaws', this.at); } if (k > 0.75) this.inner.go(this, smooth(0.75, 1, k), 0); return; }
    this.shake('swallow', 0.4); this.sea.show(false); this.tide.mirror.uWell.value = 0; this.selves.list.forEach((s, i) => { Object.assign(s, { out: false, down: 1, hot: 0, low: 0, go: null, lean: 0.3, side: (this.kept || []).includes(s) ? 1 : 0 }); s.round = i / 14 * PI * 2; s.up = 0.25 + 1.0 * ((i * 0.618) % 1); s.off = 0.7 + 0.7 * ((i * 0.382) % 1); });
    this.inside_ = true; this.part = 4; this.land(false); this.go('inside');
  },
  // the sand and the rocks outside it: not drawn while the walls are round the lens, which may stand back over them (their materials, so what the jelly walks on is as it was)
  land(shows) { this.coast.root.traverse((m) => { if (m.material?.name === 'coast sand' || m.material?.name === 'coast rock') m.material.visible = shows; }); },
  // out of the water again
  let_out() { this.land(true); this.inside_ = this.open_ = false; this.thrown = null; this.model.want.big = 1; this.inner.still(); this.tide.mirror.uWell.value = 1; this.sea.show(true); },

  // It ends small, and quiet. The water lets go of what it held: they come up out of the Well and go out over the sea, away from the land. From the land the Elderbell calls, slow;
  // the first soldier looks back once, and goes after them, the last of all. And the sun, which it had kept down all this while, comes up
  // Then it is the jelly's turn (farbell-home.js `sails`), from `S.time` s on: the sea is home, the day is whole and the flat is open to the dawn side
  ends(dt, P) {
    const S = this.skill('ends'), M = this.model, W = M.want, G = this.to3, t = this.st, J = this.player, A = this.A, { toDawn } = this.tide, sea = atan2(toDawn.x, toDawn.z); if (this.was === 0) {
      this.hp = 0; this.dead = true; this.calms(); M.shines = 1; A.inside = this.inside_; if (A.inside) this.let_out(); this.fx.impact(_a.copy(M.at).setY(M.at.y + 0.06), LOOK.color('farbell-ivory', '#fff1d6'), 0.2, 40); juice.feel('launched'); this.say('end'); this.S3.torn = 1;
      // (where it goes: between the jelly and the dawn, beside the Well)
      const f = A.falls = new THREE.Vector3(P.x + toDawn.x * 0.5, 0, P.z + toDawn.z * 0.5), l = hypot(f.x, f.z) || 1, r = min(ARENA - 0.5, max(0.42, l)); f.x *= r / l; f.z *= r / l; A.from = M.at.clone();
      this.selves.list.forEach((s, i) => { Object.assign(s, { to: 1, out: false, down: 1, hot: 0, low: 0, go: null, fly: 0 }); s.turnsAt = S.loose + 0.35 * i; });
    }
    Object.assign(G, { x: 0, torn: 1, burn: 0, hot: 0, lean: 0 }); if (A.inside) this.inner.go(this, 1 - smooth(0.1, 1.2, t), 0);      // (its walls go first, and the day is behind them)
    if (t >= S.time) { this.sea.frees(t - S.loose + 0.01); this.tide.back(1); this.daybreak(1); this.sails(dt, P); return; }
    // it drifts up and over, its own size again; looks at the jelly; hears the land, looks back at it; and is gone after the others
    const down = smooth(0.2, 2.2, t), going = smooth(S.leaves, S.leaves + 0.9, t), up = max(0, t - S.leaves - 0.5), back = t > S.hears && t < S.hears + 1.7;
    if (!up) M.at.lerpVectors(A.from, A.falls, down).y = A.from.y + (this.y0 - A.from.y) * down + 0.12 * sin(PI * down); else { M.at.y += (0.10 + 0.16 * smooth(0, 1.5, up)) * dt; const v = S.drift * smooth(0, 4, up); M.at.x += toDawn.x * v * dt; M.at.z += toDawn.z * v * dt; }
    M.air = down < 0.98 || up > 0; M.ribs = 0; W.stun = 0.5 * smooth(1.6, 2.2, t) * smooth(3.4, 2.8, t); W.lids = smooth(1, 2.8, t); W.low = 0.7 * smooth(S.leaves - 0.5, S.leaves + 0.2, t) * (up ? 0 : 1); W.lean = 0.2 * going; W.dim = 0.6 * smooth(S.leaves - 2.5, S.leaves + 1, t); W.spread = up ? 0.35 : 0; M.likeness.show = down * (1 - smooth(0, 1, up)); M.likeness.size = max(1, 1 + 8 * (1 - smooth(1.8, 3.4, t)));
    if (this.now(2.1)) { this.say('step', M.at); this.coast.ripples?.push(M.at.x, M.at.z, 0.05, 0.6); } if (this.now(S.leaves + 0.5)) this.coast.ripples?.push(M.at.x, M.at.z, 0.04, 0.5);
    W.look = back ? (A.land ||= V()).set(M.at.x - toDawn.x * 6, this.y0 + 0.5, M.at.z - toDawn.z * 6) : going < 0.5 ? P : null; const face = back ? sea + 2.2 : t > S.leaves - 0.8 ? sea : atan2(P.x - M.at.x, P.z - M.at.z); M.face += turn(face - M.face) * (1 - exp(-3 * dt));
    // the pale ones settle round the Well, and lift off it one by one; the lights come up after them
    for (const s of this.selves.list) { const go = max(0, t - s.turnsAt); s.side += (1 - s.side) * (1 - exp(-1.5 * dt)); s.freed = min(1, s.freed + 0.5 * dt); if (go > 0) { const v = S.drift * smooth(0, 5, go); s.at.y += (0.07 + 0.13 * smooth(0, 1.5, go)) * smooth(9, 3, go) * dt; s.at.x += toDawn.x * v * dt; s.at.z += toDawn.z * v * dt; const aside = s.at.z * toDawn.x - s.at.x * toDawn.z, by = (aside < 0 ? -1 : 1) * max(0, 0.75 - abs(aside)) * 0.5 * smooth(1.2, 0, (s.at.x - P.x) * toDawn.x + (s.at.z - P.z) * toDawn.z) * dt; s.at.x -= toDawn.z * by; s.at.z += toDawn.x * by; } else s.at.y += (this.y0 - s.at.y) * (1 - exp(-1.6 * dt)); s.show = min(1, s.show + dt, max(t < 2 ? 1 : 0, smooth(0.35, 0.8, s.at.distanceTo(this.selves.eye)))); s.lean = 0.2 * clamp(go); s.face += turn((go > 0 ? sea : atan2(P.x - s.at.x, P.z - s.at.z)) - s.face) * (1 - exp(-1.5 * dt)); }
    if (t > 2.2) { if (t < S.loose) this.sea.show(false); else this.sea.frees(t - S.loose + 0.01); } this.tide.back(smooth(S.back, S.home, t)); this.daybreak(smooth(S.sun, S.time - 1, t));
    // the Elderbell, from the land: each slow beat runs teal over the wet flat and out to sea
    for (let i = 0; i < 4; i++) if (this.now(S.hears + i * S.beat)) { A.called = 0; this.say('calls', _a.set(-toDawn.x * 4, 0, -toDawn.z * 4)); for (let q = -3; q < 4; q++) this.coast.ripples?.push(-toDawn.x * 1.5 - toDawn.z * q * 0.35, -toDawn.z * 1.5 + toDawn.x * q * 0.35, 0.09, 0.7); }
    A.called = (A.called ?? 9) + dt; const beat = A.called * exp(1 - A.called / 0.35) / 0.35; if (beat > 0.02 && Math.random() < 50 * dt) { const q = (Math.random() - 0.5) * 3.4, r = -2.4 + A.called * 1.6; this.fx.glow.emit(_a.set(toDawn.x * r - toDawn.z * q, this.y0 + 0.03 + 0.25 * Math.random(), toDawn.z * r + toDawn.x * q), A.teal ||= new THREE.Color(LOOK.color('farbell-teal', '#7fe9d8')), 0.02, 0.05, 1.6, 0.5, _b.set(toDawn.x * 0.8, 0.05, toDawn.z * 0.8)); }
    this.coast.uniforms.uUnder.value.lerp(A.under ||= new THREE.Color(LOOK.color('farbell-teal', '#7fe9d8')).convertSRGBToLinear(), 0.45 * min(1, beat));
  },
  // The sun, 0 (as this fight is fought) .. 1 (up): every colour the coast's light is made of goes over to the day's. Only numbers change, no light is added
  daybreak(k) {
    const U = this.coast.uniforms, N = this.night; if (!k && !N) return; const n = this.night ||= { at: Object.fromEntries(Object.keys(DAY).map((name) => [name, U[name].value.clone()])), high: U.uNight.value, star: U.uMorning.value.clone(), sun: this.coast.root.children.filter((o) => o.isLight).map((o) => [o, o.intensity]), pale: this.selves.uniforms.uPale.value.clone(), pearl: this.selves.uniforms.uPearl.value.clone(), white: new THREE.Color(LOOK.color('farbell-day-pale', '#eafcf6')).convertSRGBToLinear().multiplyScalar(1.6), day: Object.fromEntries(Object.entries(DAY).map(([name, [look, hex]]) => [name, new THREE.Color(LOOK.color(look, hex)).convertSRGBToLinear()])) };
    for (const name in DAY) U[name].value.lerpColors(n.at[name], n.day[name], k); this.selves.uniforms.uPale.value.lerpColors(n.pale, n.white, k); this.selves.uniforms.uPearl.value.lerpColors(n.pearl, n.white, k); U.uNight.value = n.high + (LOOK.num('farbell-day', 1.3) - n.high) * k; for (const [o, i] of n.sun) o.intensity = i * (1 + 0.5 * k);
    const up = -0.05 + (LOOK.num('farbell-day-sun', 0.11) + 0.05) * smooth(0.15, 1, k), s = U.uSunWay.value; if (k < 0.12) U.uMorning.value.copy(n.star).w *= 1 - k / 0.12; else U.uMorning.value.set(s.x * cos(up), sin(up), s.y * cos(up), LOOK.num('farbell-day-glare', 22) * smooth(0.12, 0.5, k)); if (!k) this.night = null;
  },
};
