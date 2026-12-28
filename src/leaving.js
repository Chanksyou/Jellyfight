// How the jelly leaves a land of the new world, once its Boss is beaten: the screen has gone dark, and it comes up again on that land's own way out. The jelly goes along it,
// and the camera stays behind at its `lip` and looks after it, till it is gone and it is dark again. No words, and the picks wait in the dark after it (run.js `leavesLand`).
//
//   jungle-leaving.js   down the river, and over its fall into the bog
//   mire-leaving.js     out along the great roots, and over the bank toward the pale shore
//   shore-leaving.js    after the small crab, into the tide
//
// It is played as the beaten Boss's `cut` (main.js stepBossCut), with a `step` of its own: the run holds still meanwhile. A key or a touch hurries it.
// Reduce effects: it starts a little before the lip and the camera stands still there. Its times and distances are `--<land>-leaving-*` in look.css.
import * as THREE from 'three';
import { juice } from './juice.js';
import { smooth } from './jungle-land.js';
import { hurried } from './act-opening.js';

const { sin, cos, max, min, atan2, exp } = Math, mix = (a, b, k) => a + (b - a) * k, turn = (a) => atan2(sin(a), cos(a));
const DARK = 0.5;                                                          // s the dark takes to come (run.js `fade`)

export class WayOut {
  // world: the land's own (jungle.js, mire.js, shore.js). line: the way, points { x, y, z, s } evenly spaced; lip: how far along it the camera stays (m)
  // secs: s to the lip, and on from there till it is over. far: m of the way it goes before the lip. eye: how far behind the jelly the camera is, and how high over it
  // stays: m before the lip that the camera comes to rest. up: how high over its feet it looks (m)
  constructor(world, { line, lip, secs, far, eye, stays = eye[0], up = 0.03 }) {
    Object.assign(this, { world, line, lip, secs, stays, up, eyes: eye, long: far });
    this.on = this.moves = false; this.ran = 0; this.hurried = false; this.pace = hurried(this);
    this.at = { x: 0, y: 0, z: 0, dx: 0, dz: 0 }; this.eye = new THREE.Vector3(); this.look = new THREE.Vector3(); this.now = new THREE.Vector3(); this.stand = new THREE.Vector3(); this.was = new THREE.Vector3();
    this.swims = { speed: 0, walkSpeed: 1, grounded: false, vy: 0, swim: 0, vel: new THREE.Vector3() };
  }

  // the way `s` m along, and which way it runs (from what lies 4.5 points behind to as many ahead, both between points too: the camera hangs on it, and from point to point it would turn in jerks)
  along(s, out) {
    const R = this.line, n = R.length, q = max(0, min(n - 1.001, s / R[n - 1].s * (n - 1))), on = (q, k) => { q = max(0, min(n - 1.001, q)); const i = q | 0; return mix(R[i][k], R[i + 1][k], q - i); };
    const dx = on(q + 4.5, 'x') - on(q - 4.5, 'x'), dz = on(q + 4.5, 'z') - on(q - 4.5, 'z'), l = Math.hypot(dx, dz) || 1;
    out.x = on(q, 'x'); out.y = on(q, 'y'); out.z = on(q, 'z'); out.dx = dx / l; out.dz = dz / l; return out;
  }
  // how far along it is `t` s into it: slowly at first, then faster, and on past the lip as it was going
  gone(t) { const u = min(1, t / this.ride); return this.lip - this.far * (1 - u * (0.45 + 0.55 * u)) + max(0, t - this.ride) * this.far * 1.55 / this.ride; }
  place(t, out) { return this.along(this.gone(t), out); }

  // what a land adds: as it begins, each step, how the jelly is carried (m up), whether it stirs water, and as it ends
  enters() {}
  moved() {}
  carried() { return 0; }
  wet(P) { return this.world.land.water(P.x, P.z) > 0.002; }
  ends() {}

  // what a beaten Boss's `cut` is meanwhile. goesDark(): the screen is to go dark again
  begin(player, goesDark) {
    this.on = true; this.ran = this.t = this.drip = 0; this.hurried = this.dark = false; this.player = player; this.goesDark = goesDark; this.calm = juice.calm; this.far = this.calm ? 0.2 : this.long; this.ride = this.calm ? 1.6 : this.secs[0]; this.face = undefined;
    this.enters();
    const L = this.along(this.lip - this.stays, this.at); this.stand.set(L.x, L.y + this.eyes[1] * 1.1, L.z);
    this.put(0); this.world.last.copy(player.position); this.world.reset(player.position); this.moved(0); this.sees(1);
    return this.cut = { t: 1, length: 1, from: this.eye, to: this.eye, look: this.look, step: (dt) => this.step(dt) };
  }

  // over; or left in the middle of it (a new night)
  stop() { if (this.on) { this.on = this.moves = false; this.ends(); } }

  put(dt) {
    const J = this.player, P = J.position, A = this.place(this.t, this.at), swims = this.swims, sway = 0.035 * sin(this.t * 1.9) * (1 - smooth(this.ride - 0.7, this.ride, this.t));
    this.was.copy(P); P.set(A.x - A.dz * sway, A.y + this.carried(), A.z + A.dx * sway);
    const go = atan2(A.dx, A.dz) + 0.5 * sin(this.t * 1.9 + 0.8); this.face = this.face === undefined ? go : this.face + turn(go - this.face) * (1 - exp(-4 * dt)); J.facing = this.face;
    if (dt > 0) swims.vel.copy(P).sub(this.was).divideScalar(dt).clampLength(0, 0.9); swims.vy = swims.vel.y; swims.speed = min(0.5, Math.hypot(swims.vel.x, swims.vel.z)); swims.swim = (swims.swim + dt * 0.7) % 1;
    J.velocity.set(0, 0, 0); J.syncMesh(); J.avatar?.update(dt, swims);
  }

  sees(dt) {
    const [back, up] = this.eyes, P = this.player.position, A = this.place(max(0, min(this.t, this.ride)), this.at), to = this.calm ? 1 : smooth(this.ride - 1.5, this.ride - 0.1, this.t), k = 1 - exp(-6 * dt);
    const x = P.x - A.dx * back, z = P.z - A.dz * back, y = max(P.y + up, (this.world.ground?.(x, z) ?? this.world.land.at(x, z)) + 0.12);
    this.eye.set(mix(x, this.stand.x, to), mix(y, this.stand.y, to), mix(z, this.stand.z, to));
    const ahead = this.t > this.ride ? 0 : 0.18 * (1 - 0.6 * to); this.now.set(P.x + A.dx * ahead, P.y + this.up, P.z + A.dz * ahead); if (dt >= 1) this.look.copy(this.now); else this.look.lerp(this.now, min(1, k * 1.4));
  }

  step(dt) {
    this.moves = dt > 0; if (!dt) return this.on; if (!this.dark) dt = this.pace(dt);      // (the dark comes at its own pace: hurried, play would show through it)
    this.t += dt; this.put(dt); this.moved(dt); this.sees(dt); const P = this.player.position;
    if (this.wet(P) && (this.drip -= dt) <= 0) { this.drip = 0.12; this.world.ripples.push(P.x, P.z, 0.03, 0.6); }
    const long = this.ride + this.secs[1]; if (!this.dark && this.t >= long - DARK) { this.dark = true; this.goesDark(); }
    if (this.t >= long + 0.1) this.stop();
    return this.on;
  }
}
