// How the jelly leaves the jungle, once the Tanglecrown is beaten and has climbed home: the screen has gone dark, and it comes up again on the jungle's river. The jelly rides
// it down to where it goes over its edge, and goes over with it; the camera stays behind at the lip, looking down after it, till the water has it and it is dark again.
// The bog begins under that fall. No words, and the picks wait in the dark after it (run.js `leavesLand`).
//
// It is played as the beaten Boss's `cut` (main.js stepBossCut), with a `step` of its own: the run holds still meanwhile. A key or a touch hurries it.
// Reduce effects: it starts a little above the lip and the camera stands still there. Its times and distances are `--jungle-leaving-*` in look.css.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { smooth } from './jungle-land.js';
import { fallsOf } from './jungle-falls.js';
import { hurried } from './act-opening.js';

const { sin, cos, max, min, atan2, exp, PI } = Math, mix = (a, b, k) => a + (b - a) * k, turn = (a) => atan2(sin(a), cos(a));
const [RIDE, OVER] = LOOK.nums('jungle-leaving-secs', [3.6, 1.5]);         // s down the river to the lip, and from there till it is over
const FAR = LOOK.num('jungle-leaving-far', 1.7);                           // m of river it rides
const [BACK, UP] = LOOK.nums('jungle-leaving-eye', [0.46, 0.27]);          // how far behind the jelly the camera is, and how high over it
const DARK = 0.5;                                                          // s the dark takes to come (run.js `fade`)

export class Leaving {
  constructor(jungle) {
    this.jungle = jungle; const R = jungle.land.river, falls = fallsOf(R).filter((f) => R[f.i].s > FAR + BACK);
    this.river = R; this.fall = falls[falls.length - 1] || null;           // (the last edge it goes over; a river without one is only ridden out of sight)
    this.lip = this.fall ? R[this.fall.i].s : R[R.length - 1].s - 0.6;
    this.on = this.moves = false; this.ran = 0; this.hurried = false; this.pace = hurried(this);
    this.at = { x: 0, y: 0, z: 0, dx: 0, dz: 0 }; this.eye = new THREE.Vector3(); this.look = new THREE.Vector3(); this.stand = new THREE.Vector3(); this.was = new THREE.Vector3();
    this.swims = { speed: 0, walkSpeed: 1, grounded: false, vy: 0, swim: 0, vel: new THREE.Vector3() };
  }

  // the top of the water `s` m down the river, and which way it runs
  along(s, out) {
    const R = this.river, n = R.length, q = max(0, min(n - 1.001, s / R[n - 1].s * (n - 1))), i = q | 0, k = q - i, a = R[max(0, i - 4)], b = R[min(n - 1, i + 5)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    out.x = mix(R[i].x, R[i + 1].x, k); out.y = mix(R[i].y, R[i + 1].y, k); out.z = mix(R[i].z, R[i + 1].z, k); out.dx = (b.x - a.x) / l; out.dz = (b.z - a.z) / l; return out;
  }
  // where the jelly is `t` s into it: slowly at first, then with the water, and over
  place(t, out) {
    const u = min(1, t / this.ride), down = u * (0.45 + 0.55 * u), f = this.fall;
    if (t <= this.ride || !f) { this.along(this.lip - this.far * (1 - down) + max(0, t - this.ride) * this.far * 1.55 / this.ride, out); return out; }
    const q = min(1, (t - this.ride) / OVER), p = f.path, i = min(p.length - 1.001, q * (0.35 + 0.65 * q) * (p.length - 1)), a = p[i | 0], b = p[(i | 0) + 1], k = i % 1, off = 0.03 * smooth(0, 0.3, q);
    out.x = mix(a.x, b.x, k) + f.dir[0] * off; out.y = mix(a.y, b.y, k); out.z = mix(a.z, b.z, k) + f.dir[1] * off; out.dx = f.dir[0]; out.dz = f.dir[1]; return out;
  }

  // what a beaten Boss's `cut` is meanwhile. goesDark(): the screen is to go dark again
  begin(player, goesDark) {
    this.on = true; this.ran = this.t = 0; this.hurried = this.dark = false; this.player = player; this.goesDark = goesDark; this.calm = juice.calm; this.far = this.calm ? 0.2 : FAR; this.ride = this.calm ? 1.6 : RIDE; this.face = undefined;
    const L = this.along(this.lip - 0.3, this.at); this.stand.set(L.x, L.y + UP * 1.1, L.z);
    this.jungle.hollow.leave(); this.put(0); this.jungle.last.copy(player.position); this.jungle.reset(player.position); this.sees(1);
    return this.cut = { t: 1, length: 1, from: this.eye, to: this.eye, look: this.look, step: (dt) => this.step(dt) };
  }

  put(dt) {
    const J = this.player, P = J.position, A = this.place(this.t, this.at), swims = this.swims, sway = 0.035 * sin(this.t * 1.9) * (1 - smooth(this.ride - 0.7, this.ride, this.t)), over = this.t > this.ride;
    this.was.copy(P); P.set(A.x - A.dz * sway, A.y + (over ? 0 : 0.004 * sin(this.t * 5) * smooth(0, 0.4, this.ride - this.t)) - 0.012 * (1 - smooth(0, 0.5, this.t - this.ride)), A.z + A.dx * sway);
    const go = atan2(A.dx, A.dz) + 0.5 * sin(this.t * 1.9 + 0.8); this.face = this.face === undefined ? go : this.face + turn(go - this.face) * (1 - exp(-4 * dt)); J.facing = this.face;
    if (dt > 0) swims.vel.copy(P).sub(this.was).divideScalar(dt).clampLength(0, 0.9); swims.vy = swims.vel.y; swims.speed = min(0.5, Math.hypot(swims.vel.x, swims.vel.z)); swims.swim = (swims.swim + dt * 0.7) % 1;
    J.velocity.set(0, 0, 0); J.syncMesh(); J.avatar?.update(dt, swims);
  }

  sees(dt) {
    const P = this.player.position, A = this.place(max(0, min(this.t, this.ride)), this.at), to = this.calm ? 1 : smooth(RIDE - 1.5, RIDE - 0.1, this.t), k = 1 - exp(-6 * dt);
    const x = P.x - A.dx * BACK, z = P.z - A.dz * BACK, y = max(P.y + UP, this.jungle.ground(x, z) + 0.12);
    this.eye.set(mix(x, this.stand.x, to), mix(y, this.stand.y, to), mix(z, this.stand.z, to));
    const ahead = this.t > this.ride ? 0 : 0.18 * (1 - 0.6 * to); this.now ||= new THREE.Vector3(); this.now.set(P.x + A.dx * ahead, P.y + 0.03, P.z + A.dz * ahead); if (dt >= 1) this.look.copy(this.now); else this.look.lerp(this.now, k * 1.4 > 1 ? 1 : k * 1.4);
  }

  step(dt) {
    this.moves = dt > 0; if (!dt) return this.on; if (!this.dark) dt = this.pace(dt);      // (the dark comes at its own pace: hurried, play would show through it)
    this.t += dt; this.put(dt); this.sees(dt);
    if (this.jungle.land.water(this.player.position.x, this.player.position.z) > 0.002 && (this.wet = (this.wet || 0) - dt) <= 0) { this.wet = 0.12; this.jungle.ripples.push(this.player.position.x, this.player.position.z, 0.03, 0.6); }
    const long = this.ride + OVER; if (!this.dark && this.t >= long - DARK) { this.dark = true; this.goesDark(); }
    if (this.t >= long + 0.1) this.on = this.moves = false;
    return this.on;
  }
}
