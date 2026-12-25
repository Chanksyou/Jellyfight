// The Stillclaw's own attacks (src/stillclaw.js: how it picks among these). Mixed into its class. Each is a state: `name(dt, P)`, this.st s in; it ends with this.next().
//
//   set      the big claw comes down along a lane, and a wall of salt stands where it lay
import * as THREE from 'three';
import { laneHits } from './vfx.js';
import { juice } from './juice.js';
import { LOOK } from './look.js';

const { sin, cos, max, min } = Math, V = () => new THREE.Vector3(), _a = V(), _b = V();
const smooth = (a, b, x) => { x = max(0, min(1, (x - a) / (b - a))); return x * x * (3 - 2 * x); };

export const ATTACKS = {
  // ---------------------------------------------------------------- Set Down
  set(dt, P) {
    const S = this.skill('set'), c = this.model.claws[0], t = this.st, left = S.windup - t; c.guard = false;
    if (left > S.lock) { this.square(dt, P, 2.4); this.lane = this.model.face; this.lane_ ||= this.sign('strip', 0, 0, { width: S.width, len: S.reach, height: S.height }); this.lane_.move(this.at.x, this.at.z); this.lane_.turn(this.lane); }
    const s = sin(this.lane), k = cos(this.lane); this.lane_?.set(t / S.windup);
    if (left > 0.16) { c.to.set(this.at.x + s * 0.25, this.y0 + 0.75, this.at.z + k * 0.25); c.way.set(s * 0.2, 1, k * 0.2).normalize(); c.w = 7; c.hot = smooth(0.7, 0.2, left); return; }
    c.to.set(this.at.x + s * S.reach * 0.95, this.y0 + 0.05, this.at.z + k * S.reach * 0.95); c.way.set(s, -0.05, k).normalize(); c.w = 40; c.hot = max(0, 1 - max(0, -left) * 2);
    if (this.now(S.windup)) {
      this.lane_ = this.unsign(this.lane_); _b.set(s, 0, k); juice.shake(LOOK.num('stillclaw-set-shake', 0.2)); for (const r of [0.5, 0.75, 1]) this.thud(_a.copy(this.at).addScaledVector(_b, S.reach * r), 1);
      if (laneHits(_a.copy(this.at).setY(this.y0), _b, S.reach, S.width, S.height, P, this.body)) this.struck(S.dmg, _a.copy(P).addScaledVector(_b, -0.1), S.knock, 'set', P);
      this.salt.put([S.from, (S.from + S.reach) / 2, S.reach].map((d) => ({ x: this.at.x + s * d, z: this.at.z + k * d })));
    }
    if (t > S.windup + S.stay) this.next();
  },
};
