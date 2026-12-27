// How the jelly leaves the jungle, once the Tanglecrown is beaten and has climbed home (leaving.js): it rides the river down to where that goes over its edge, and goes over with it; the
// camera stays behind at the lip, looking down after it, till the water has it. The bog begins under that fall.
import { LOOK } from './look.js';
import { smooth } from './jungle-land.js';
import { fallsOf } from './jungle-falls.js';
import { WayOut } from './leaving.js';

const { sin, min } = Math, mix = (a, b, k) => a + (b - a) * k;
const SECS = LOOK.nums('jungle-leaving-secs', [3.6, 1.5]), FAR = LOOK.num('jungle-leaving-far', 1.7), EYE = LOOK.nums('jungle-leaving-eye', [0.46, 0.27]);

export class Leaving extends WayOut {
  constructor(jungle) {
    const R = jungle.land.river, falls = fallsOf(R).filter((f) => R[f.i].s > FAR + EYE[0]), fall = falls[falls.length - 1] || null;      // (the last edge it goes over; a river without one is only ridden out of sight)
    super(jungle, { line: R, lip: fall ? R[fall.i].s : R[R.length - 1].s - 0.6, secs: SECS, far: FAR, eye: EYE, stays: 0.3 }); this.fall = fall;
  }
  enters() { this.world.hollow.leave(); }
  // over: with the water, and down
  place(t, out) {
    const f = this.fall; if (t <= this.ride || !f) return super.place(t, out);
    const q = min(1, (t - this.ride) / SECS[1]), p = f.path, i = min(p.length - 1.001, q * (0.35 + 0.65 * q) * (p.length - 1)), a = p[i | 0], b = p[(i | 0) + 1], k = i % 1, off = 0.03 * smooth(0, 0.3, q);
    out.x = mix(a.x, b.x, k) + f.dir[0] * off; out.y = mix(a.y, b.y, k); out.z = mix(a.z, b.z, k) + f.dir[1] * off; out.dx = f.dir[0]; out.dz = f.dir[1]; return out;
  }
  // (low in the water, and bobbing till it goes over)
  carried() { return (this.t > this.ride ? 0 : 0.004 * sin(this.t * 5) * smooth(0, 0.4, this.ride - this.t)) - 0.012 * (1 - smooth(0, 0.5, this.t - this.ride)); }
}
