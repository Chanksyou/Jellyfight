// The jelly's own way out: the last few seconds of the Farbell's end (farbell-last.js `ends`), and of the game. The sea is home and the sun is up; what is left is to go.
//
// One way, from wherever the jelly stands, through the open bay on the dawn's side (farbell-tide.js `from`), over the edge of the land and out toward the sun. All the player does is push on: any push but
// back takes it along, a push to the side only sways it, and the sea takes it by itself if nobody does (`idle`). The others wait along both sides of the way and fall in as it goes by. The Elderbell's beat
// is called twice more from behind, each fainter, and then it is not heard again. At the end it leaps, once, against the sun, and goes under; then it is up again and swims on, smaller and smaller, and the eye lets it go (`beyond`, for as long as victory.js shows it).
//
// One line of the Elderbell's is shown on the way, another at each win, and none once all are told (`farewell` in the same place).
//
// It is played as a `cut` (main.js stepBossCut): the run holds still, so nothing can open over it, and the camera is this file's own. Numbers: `home` in `boss "farbell"`, content/bosses.kdl.
import * as THREE from 'three';
import { bus } from './events.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { HALF, PLAY } from './jungle-land.js';
import { even } from './mire-hush.js';
import { before } from './coast-homes.js';

const { sin, cos, hypot, max, min, exp, atan2, abs, PI } = Math, clamp = (x) => max(0, min(1, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k, turn = (a) => atan2(sin(a), cos(a));
const V = () => new THREE.Vector3(), _a = V(), _b = V(), SLOW = 0.3;      // (SLOW: how fast it sets off, against how fast it would go all the way at one speed)
// how far along it is (0..1) once `u` of the time is gone: it sets off as it always swims, and the sea carries it faster and faster
const gone = (u) => u * (SLOW + (1 - SLOW) * u);

// the way: { x, z, y: a point every `step` m, long }
export function wayHome(coast, tide, P, out) {
  const { land, swell } = coast, { toDawn: D, from } = tide, l = hypot(from.x, from.z), g = { x: from.x / l, z: from.z / l }, past = P.x * g.x + P.z * g.z, X = [P.x], Z = [P.z], to = (x, z) => { const u = X[X.length - 1], v = Z[Z.length - 1], n = Math.ceil(hypot(x - u, z - v) / 0.1); for (let i = 1; i <= n; i++) { X.push(mix(u, x, i / n)); Z.push(mix(v, z, i / n)); } };
  if (past < 1.2) to(g.x * 1.4, g.z * 1.4);
  // out through the widest gap near there in the rocks that stand in the surf, and over the lowest ground
  const edge = l + 0.95, rocks = land.teeth.map((t) => ({ x: t.x, z: t.z, r: t.r + 0.09 })); let gap = g, most = -99;
  for (let i = -14; i <= 14; i++) { const a = atan2(g.x, g.z) + i * 0.025, e = { x: sin(a), z: cos(a) }; let wide = 0.3; for (const t of rocks) { const on = t.x * e.x + t.z * e.z; if (on > l - 0.5) wide = min(wide, abs(t.x * e.z - t.z * e.x) - t.r); } for (let r = 1.6; r < HALF; r += 0.1) if (max(abs(e.x), abs(e.z)) * r < HALF - 0.1) wide -= 0.12 * max(0, land.at(e.x * r, e.z * r) - 0.05); wide -= abs(i) * 0.004; if (wide > most) { most = wide; gap = e; } }
  to(gap.x * (l - 0.5), gap.z * (l - 0.5)); to(gap.x * edge, gap.z * edge); to(gap.x * edge + D.x * out, gap.z * edge + D.z * out);
  // what stands in or by it pushes it aside (the squares the ride in found hard, and those rocks), and its corners wear off
  const { x, z } = even(X, Z, X.length), n = x.length, hard = [...tide.stands(), ...rocks];
  for (let go = 0; go < 160; go++) { for (let i = 1; i < n - 1; i++) { x[i] += ((x[i - 1] + x[i + 1]) / 2 - x[i]) * 0.8; z[i] += ((z[i - 1] + z[i + 1]) / 2 - z[i]) * 0.8; } if (go % 8 === 7) for (let i = 3; i < n - 1; i++) for (const h of hard) { const u = x[i] - h.x, v = z[i] - h.z, d = hypot(u, v); if (d < h.r) { x[i] += u / (d || 1) * (h.r - d) * 0.6; z[i] += v / (d || 1) * (h.r - d) * 0.6; } } }
  const w = even(x, z, n); w.hard = hard; const y = w.y = new Float32Array(n), step = w.step = w.long / (n - 1);
  for (let i = 0; i < n; i++) { const u = w.x[i], v = w.z[i], off = max(abs(u), abs(v)), sea = 0.045; y[i] = off > HALF - 0.1 ? sea : max(land.at(u, v) + 0.012, mix(swell.level(u, v) + 0.006, sea, smooth(PLAY - 0.4, HALF - 0.1, off))); }
  for (let i = 1; i < n; i++) y[i] = max(y[i], y[i - 1] - 0.5 * step); for (let i = n - 2; i >= 0; i--) y[i] = max(y[i], y[i + 1] - 0.7 * step); return w;
}
// a point `s` m along it (before its start and past its end it goes straight on)
function along(w, s, out) { const n = w.x.length, q = max(0, min(n - 1.001, s / w.step)), i = q | 0, k = q - i, dx = w.x[i + 1] - w.x[i], dz = w.z[i + 1] - w.z[i], l = hypot(dx, dz) || 1, on = s - q * w.step; out.dx = dx / l; out.dz = dz / l; out.x = mix(w.x[i], w.x[i + 1], k) + out.dx * on; out.z = mix(w.z[i], w.z[i + 1], k) + out.dz * on; out.y = mix(w.y[i], w.y[i + 1], k); return out; }

export const HOME = {
  sails(dt, P) {
    if (this.over_ && this.home) { this.beyond(dt, P); return; }
    const S = this.skill('home'), run = this.tide.run, J = this.player; let H = this.home;
    if (!H) {
      if (this.over_ || run.pendingLevels > 0) return; const eye = run.tpc.camera;      // (a level still owed is picked first: nothing opens once it is on its way)
      H = this.home = { way: wayHome(this.coast, this.tide, P, S.out), t: 0, u: 0, push: 0, side: 0, aside: 0, y: P.y, leap: -1, at: {}, to: {}, ahead: {}, face: J.facing, stroke: 0, from: eye.position.clone(), turned: eye.quaternion.clone(), eye: V(), look: V(), swims: { speed: 0, walkSpeed: J.cfg.walkSpeed, grounded: false, vy: 0, swim: 0, vel: V(), push: 1 } };
      this.cut = { t: 1, length: 1, from: H.eye, to: H.eye, look: H.look }; J.velocity.set(0, 0, 0); J.flight = null; J.spin = 0; this.say('out'); H.said = run.hud.tells(this.def.farewell[before(run.dev)]);
      H.slots = this.selves.list.map((s, i) => ({ s: H.way.long * (0.34 + 0.05 * i), side: (i % 2 ? 1 : -1) * (0.34 + 0.2 * ((i * 0.618) % 1)), up: 0.1 + 0.26 * ((i * 0.382 + 0.3) % 1) }));
    }
    this.selves.afloat = H.u > 0.3; H.t += dt; const { way: W, at: A, swims } = H, axes = run.input.moveAxes(), was = H.u;
    // the push: on, or a little to the side; and more and more of the sea's own, so that it always gets there
    const wish = clamp(max(0, axes.y) + 0.6 * abs(axes.x) * (axes.y < -0.3 ? 0 : 1)); H.push += (wish - H.push) * (1 - exp(-7 * dt));
    const left = (1 - H.u) * S.take / max(0.2, S.idle - H.t), pace = max(H.push, min(1.8, max(0.8, left)) * smooth(1.4, 3, H.t)); if (H.leap < 0) H.u = min(1, H.u + pace * dt / S.take); H.side += (clamp(abs(axes.x)) * Math.sign(axes.x) * 0.22 - H.side) * (1 - exp(-2.2 * dt));
    if (H.u >= 1 && H.leap < 0) { H.leap = 0; this.say('free'); bus.emit('got_home', { dev: run.dev }); J.avatar?.pulse?.(); J.avatar?.takeoff?.(); this.coast.ripples?.push(P.x, P.z, 0.06, 1); }
    if (H.leap >= 0) H.leap += dt; const q = max(0, H.leap) / S.leap, swum = W.long * gone(H.u), s = swum + S.far * min(1.1, q); along(W, s, A);
    // (it sways only as far as there is open water on that side: never up a dune, or into a rock)
    const to = Math.sign(H.side); let room = 0.24; for (let r = 0.04; r < 0.24; r += 0.04) if ([0, 0.2].some((on) => this.shut(W, A.x - A.dz * to * (r + 0.06) + A.dx * on, A.z + A.dx * to * (r + 0.06) + A.dz * on, A.y))) { room = r - 0.04; break; }
    H.room = H.room === undefined ? room : H.room + (room - H.room) * (1 - exp(-(room < H.room ? 9 : 2) * dt)); const sway = to * min(abs(H.side), H.room) * smooth(0, 0.15, H.u) * (1 - smooth(0.8, 1, H.u)), y0 = P.y, speed = dt > 0 ? (s - (H.s ?? 0)) / dt : 0; H.s = s;
    P.x = A.x - A.dz * sway; P.z = A.z + A.dx * sway; H.y += (A.y + 0.008 * sin(H.t * 5) * smooth(0.2, 0.5, H.u) - H.y) * (1 - exp(-14 * dt)); P.y = H.y + S.high * 4 * q * (1 - q) - (q > 1 ? 0.3 * (q - 1) : 0);
    const go = atan2(A.dx, A.dz) - 0.9 * (H.side - H.aside) / max(dt, 1e-3) * 0.4; H.aside = H.side; H.face += turn(go - H.face) * (1 - exp(-6 * dt)); J.facing = H.face;
    const vy = dt > 0 ? (P.y - y0) / dt : 0; H.stroke = (H.stroke + dt * (0.5 + 0.9 * min(1, speed))) % 1; swims.speed = min(speed, 0.7); swims.swim = H.stroke; swims.vy = vy; swims.vel.set(A.dx * min(speed, 0.7), vy, A.dz * min(speed, 0.7)); J.syncMesh(); J.avatar?.update(dt, swims);
    if (q < 0.05 && speed > 0.1) { this.coast.ripples?.push(P.x, P.z, 0.045, min(10, speed * 8) * dt); this.wake(dt, P, A, speed); }
    this.others(dt, P, H, A); this.sees(dt, P, H, q, swum + 0.3 * S.far * min(1, q));
    // the Elderbell, from behind: twice more, and then no more
    if (was < 0.12 && H.u >= 0.12) this.say('calls', _a.set(-A.dx * 4, 0, -A.dz * 4), 0.55); if (was < 0.42 && H.u >= 0.42) this.say('calls', _a.set(-A.dx * 4, 0, -A.dz * 4), 0.22);
    if (q >= 0.94 && !H.under) { H.under = true; _a.copy(P); this.fx.burst(_a, this.spray ||= LOOK.list('farbell-spray', ['#b9cfd8', '#7e98a8', '#dfeaee']), 22, 0.006, 0.9, _a.y - 0.05); }
    H.said?.classList.toggle('on', H.t > 0.5 && q < 0.9);
    if (q >= 1 + 0.45 / S.leap) { H.said?.remove(); this.over_ = true; this.cut = null; }
  },
  // the run is won: it comes up again and swims on toward the sun, slower and slower to the eye, which stays where it is and only rises a little
  beyond(dt, P) {
    const H = this.home, { at: A, swims } = H, J = this.player; H.on = (H.on || 0) + dt; H.end ??= H.s; const was = H.s; H.s = H.end + 7 * (1 - exp(-H.on / 16)); along(H.way, H.s, A);
    H.y += (0.05 + 0.008 * sin(H.t * 3) - H.y) * (1 - exp(-1.6 * dt)); H.t += dt; const y = P.y; P.set(A.x, P.y + (H.y - P.y) * (1 - exp(-2.5 * dt)), A.z); J.facing = H.face += turn(atan2(A.dx, A.dz) - H.face) * (1 - exp(-3 * dt));
    const speed = dt > 0 ? (H.s - was) / dt : 0; H.stroke = (H.stroke + dt * 0.6) % 1; swims.speed = speed; swims.swim = H.stroke; swims.vy = dt > 0 ? (P.y - y) / dt : 0; swims.vel.set(A.dx * speed, swims.vy, A.dz * speed); J.syncMesh(); J.avatar?.update(dt, swims);
    this.wake(dt, P, A, speed); this.others(dt, P, H, A); if (!juice.calm) H.eye.y += 0.012 * dt * exp(-H.on / 16);
  },
  shut(W, x, z, y) { return (max(abs(x), abs(z)) < HALF && this.coast.land.at(x, z) > y + 0.01) || W.hard.some((h) => hypot(x - h.x, z - h.z) < h.r - 0.04); },
  // the light it leaves on the water, and the drops it throws
  wake(dt, P, A, speed) {
    const H = this.home, G = this.fx.glow, gold = H.gold ||= new THREE.Color(LOOK.color('farbell-day-gold', '#ffcf90')), teal = H.teal ||= new THREE.Color(LOOK.color('farbell-teal', '#7fe9d8')); H.owe = min(4, (H.owe || 0) + dt * (juice.calm ? 14 : 60) * min(1, speed));
    for (; H.owe >= 1; H.owe--) { const side = Math.random() < 0.5 ? -1 : 1, r = Math.random(); G.emit(_a.set(P.x - A.dx * 0.03 - A.dz * side * 0.02, P.y + 0.008, P.z - A.dz * 0.03 + A.dx * side * 0.02), r < 0.5 ? teal : gold, 0.008, 0.002, 0.5 + 0.5 * r, 0.7, _b.set(-A.dz * side * (0.12 + 0.2 * r) + A.dx * 0.3 * speed, 0.14 + 0.2 * r, A.dx * side * (0.12 + 0.2 * r) + A.dz * 0.3 * speed), 0.9); }
  },
  // the others come down to both sides of the way, turned to the jelly; once it is by they swim along with it. The first soldier goes before it all the way
  others(dt, P, H, A) {
    const { way: W, to: T } = H, k = 1 - exp(-2.4 * dt), open = 1 - exp(-(H.on || 0) / 5); this.selves.list.forEach((s, i) => { const Q = H.slots[i], by = H.s > Q.s - 0.35; if (by) Q.s += (H.s + 0.1 + (0.055 + 0.3 * open) * i - Q.s) * (1 - exp(-1.7 * dt)); along(W, Q.s, T); const wide = Q.side * (1 + 0.5 * H.u + 1.6 * open); _a.set(T.x - T.dz * wide, T.y + Q.up + 0.02 * sin(H.t * 1.7 + i), T.z + T.dx * wide); const d = _a.distanceTo(s.at), go = min(1, 3.2 * dt / max(d, 1e-3), k * (by ? 3 : 1)); s.at.lerp(_a, go); s.show = min(1, s.show + dt); s.lean += ((by ? 0.35 : 0) - s.lean) * k; s.face += turn((by ? atan2(T.dx, T.dz) : atan2(P.x - s.at.x, P.z - s.at.z)) - s.face) * k; });
    const M = this.model, want = M.want; along(W, max(H.s + 1.15, W.long * 0.42), T); _a.set(T.x + T.dz * 0.2, T.y + 0.2 + 0.015 * sin(H.t * 1.3), T.z - T.dx * 0.2); M.at.lerp(_a, min(1, 3.2 * dt / max(1e-3, _a.distanceTo(M.at)), k * 1.6)); M.air = true; want.spread = 0.35; want.lids = 1; want.lean = 0.25; want.look = H.u < 0.3 ? P : null; M.likeness.show = 0; M.face += turn(atan2(T.dx, T.dz) - M.face) * k;
  },
  // the eye: from where it was, down behind the jelly, low over the water; back and up a little as the sea opens; and still, as the jelly leaps
  sees(dt, P, H, q, s) {
    const E = this.eyes ||= LOOK.nums('farbell-home-eye', [0.62, 0.2, 0.86, 0.27]), calm = juice.calm, far = calm ? 0.5 : smooth(0.35, 1, H.u), back = mix(E[0], E[2], far), up = mix(E[1], E[3], far), T = H.ahead; along(H.way, max(-back, s - back), T);
    // (it goes behind along the same way the jelly came, so nothing it swam round is ever between them)
    const land = this.coast.land, ground = max(abs(T.x), abs(T.z)) < HALF ? land.at(T.x, T.z) : 0; H.lift = H.lift === undefined ? P.y : H.lift + ((q > 0 ? H.y : P.y) - H.lift) * (1 - exp(-5 * dt)); _a.set(T.x, max(H.lift + up, ground + 0.12), T.z);
    along(H.way, s + 0.5, T); _b.set(T.x, H.lift + 0.1 + 0.05 * far + (q > 0 ? 0.1 * sin(PI * min(1, q)) : 0), T.z); const come = smooth(0, 1.3, H.t);
    if (come < 1) { const was = H.first ||= _b.clone().sub(H.from).length(); H.eye.lerpVectors(H.from, _a, come); H.look.set(0, 0, -was).applyQuaternion(H.turned).add(H.from).lerp(_b, come); } else { H.eye.copy(_a); H.look.copy(_b); }
    this.camera.wide = mix(this.camera.wide || 0, calm ? 8 : 8 + 10 * far, 1 - exp(-2 * dt));
  },
};
