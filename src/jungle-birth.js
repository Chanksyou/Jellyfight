// How a run in the jungle opens: the camera hovers in over the land (Flight, src/act-opening.js), and the Elderbell makes its soldier. The jelly hangs lit in one of the four lobes of its heart, the bell
// beats and lets it go, it drifts down, and play starts where it lands, under the bell in the widest gap between the three roots.
//
// main.js holds the run while it is `on` (no clock, no bugs, no attacks) and draws it from `frame`: the flight, then a low view up at the heart that
// flows into wherever the play camera already is, so there is no cut. The opening pick comes first, over the jelly waiting in the heart.
// A key or a touch hurries it. Reduce effects: the play camera from the start.
import * as THREE from 'three';
import { bus } from './events.js';
import { smooth } from './jungle-land.js';
import { BASE, BEAT } from './jungle-elder.js';
import { Flight, hurried } from './act-opening.js';

const FLY = 1.7, WAIT = 0.9, FALL = 3.6;       // s of flight before it is close to the heart, s more curled up in there (the flight's end), s to come down
export const LAND = 0.2;                       // m from the middle that it comes down
const LOBES = 4, FIRST = 0.4, OUT = 0.1;       // the heart's lobes: the first one's angle, and how far out they hang (jungle-elder.js `bell`)

export class Birth {
  constructor({ elder, land, weave, start, stage, root }) {
    Object.assign(this, { elder, land, weave, root });
    const a = Math.atan2(start.z, start.x), q = Math.round((a - FIRST) / (Math.PI * 2 / LOBES)), b = FIRST + q * Math.PI * 2 / LOBES;
    this.end = new THREE.Vector3(start.x, land.at(start.x, start.z), start.z);
    this.egg = new THREE.Vector3(Math.cos(b) * OUT, elder.y + BASE + 0.1, Math.sin(b) * OUT);   // its feet, curled up in the lobe
    // from outside the bell and below its rim, a little to one side, clear of the ground
    const at = (r, w) => [Math.cos(a) * r - Math.sin(a) * w, Math.sin(a) * r + Math.cos(a) * w], [x, z] = at(0.41, 0.13);
    this.eye = new THREE.Vector3(x, Math.max(elder.y + 0.2, land.at(x, z) + 0.07), z);
    this.on = false; this.t = 0; this.hurried = false; this.look = new THREE.Vector3(); this.was = new THREE.Vector3(); this.eyeNow = new THREE.Vector3();
    // the way there: in from the trees on that side, which no road and no high ground is on
    const put = (r, w, up) => { const [x, z] = at(r, w); return new THREE.Vector3(x, land.at(x, z) + up, z); };
    this.flight = new Flight(stage.hills, [0.9, -0.9, 0.4, -0.4, 1.5, -1.5].map((s) => ({ from: put(2.9, s, 0.42), by: put(1.5, -s * 0.5, 0.36), gaze: new THREE.Vector3(0, elder.y + 0.45, 0) })));
    this.pace = hurried(this);
  }

  begin(player, calm, world) {
    this.on = true; this.ran = 0; this.t = calm ? 0 : -FLY; this.world = world; this.flight.way = undefined; this.hurried = false; this.calm = calm; this.let = false;
    this.elder.cradle(this.egg, 1); this.elder.beat = BEAT / 2;   // (between two beats)
    this.place(player, 0);
  }

  place(player, dt) {
    const u = Math.max(0, Math.min(1, (this.t - WAIT) / FALL)), P = player.position, H = player.cfg.height, side = 0.014 * Math.sin(u * 7) * Math.sin(Math.PI * u);
    // out of the lobe slowly, a stroke at a time like any jelly going down, and softly on to the ground
    const down = Math.min(1, smooth(0, 1, u) * 0.6 + u * 0.4 + 0.018 * Math.sin(u * 18.85) * Math.sin(Math.PI * u)), over = smooth(0.12, 0.95, u), bob = 0.003 * Math.sin(this.t * 2.2) * (1 - smooth(0, 0.1, u));
    this.was.copy(P);
    P.set(this.egg.x + (this.end.x - this.egg.x) * over - this.end.z / LAND * side, this.egg.y + (this.end.y - this.egg.y) * down + bob, this.egg.z + (this.end.z - this.egg.z) * over + this.end.x / LAND * side);
    if (dt > 0) player.velocity.copy(P).sub(this.was).divideScalar(dt).clampLength(0, 0.6); else player.velocity.set(0, 0, 0);
    player.grounded = false; player.swim = (player.swim + dt * 0.9) % 1;
    player.syncMesh();
    player.avatar?.update(dt, { speed: 0.05, walkSpeed: player.cfg.walkSpeed, grounded: false, vy: player.velocity.y, swim: player.swim, vel: player.velocity });
    this.look.set(P.x, P.y + H, P.z);
    return u;
  }

  // one step of it. dt 0: it waits (a pick or the pause menu is open)
  step(dt, player) {
    this.moves = dt > 0;                       // (a press on Resume is not a press to hurry it)
    dt = this.pace(dt); this.t += dt;
    const u = this.place(player, dt);
    if (this.t >= WAIT && !this.let) {         // the bell beats, gives where the lobe is, and lets it go
      this.let = true; this.elder.let(this.egg);
      bus.emit('elder_touched', { pos: this.egg, much: 0.3 });
    }
    this.elder.cradle(this.egg, 1 - smooth(0.05, 0.5, u));
    if (u < 1) return;
    this.finish();
    player.position.copy(this.end); player.velocity.set(0, 0, 0);
    player.snapToGround(0.05); player.avatar?.land(0.5);
    this.weave.pulse(this.end.x, this.end.z, 1.2);         // the ground takes it in: a ring of light runs out from where it stands
  }

  finish() { this.on = false; this.elder.cradle(this.egg, 0); }

  // after the play camera has moved: this frame's view, which has flowed into the play camera's by the time the jelly is down
  frame(camera) {
    const e = this.calm ? 1 : smooth(WAIT + 0.35, WAIT + FALL, this.t);
    this.eyeNow.copy(this.eye).y += 0.004 * Math.sin(this.t * 0.9);
    camera.position.lerpVectors(this.eyeNow, camera.position, e);
    camera.lookAt(this.look);
    if (!this.calm && this.t < WAIT) {
      if (this.flight.way === undefined) this.flight.choose(this.world, this.root, camera.position.clone());
      this.flight.view(camera, (this.t + FLY) / (WAIT + FLY));
    }
    this.elder.uniforms.uShow.value = 1 - smooth(0.35, 0.85, e);
    return camera.position.distanceTo(this.look);
  }
}
