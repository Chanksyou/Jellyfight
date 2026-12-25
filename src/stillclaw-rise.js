// The rise: how the Paleshore's night ends, and how the Stillclaw comes to be its Boss (shore.js). SKELETON: the ride and the ending are to come.
import { LOOK } from './look.js';
import { smooth } from './jungle-land.js';
import { IS_TOUCH } from './touch.js';
import { PAN, Pan } from './stillclaw-pan.js';
import { StillclawModel } from './stillclaw-model.js';
import { Stillclaw } from './stillclaw.js';

export class Rise {
  constructor(shore) { this.shore = shore; this.pan = new Pan(shore); this.crab = new StillclawModel(shore); this.on = this.there = false; this.t = 0; this.long = 3.2; }
  block() {
    const { shore } = this, y = this.pan.y, ph = IS_TOUCH ? '-phone' : '', look = (n, d) => LOOK.num('stillclaw-camera-' + n, d);
    return {
      name: 'The Stillclaw', kind: 'stillclaw', brain: Stillclaw, line: 'What it puts down, stays.', shore, rise: this,
      arenaMin: [-PAN, y, -PAN], arenaMax: [PAN, y + 2, PAN], walls: [], playerStart: [0, y + 0.01, 0.85],
      view: { distance: look('distance' + ph, 1.25), pitch: look('tilt', 0.55), ahead: look('ahead', 0.35), wide: look('wide', 6), rise: 0, blur: look('blur', 0.25) },
      silent: true, sleeps: (x, z) => 0.9 + 0.35 * Math.hypot(x, z),
      pullSecs: this.long + 0.1, pull: (P, t, dt, player) => this.ride(P, t, dt, player), carried: () => this.there,
      enter: () => { this.at(this.long + 1); this.there = false; },
    };
  }
  tick(run) { this.run = run; if (run.phase === 'explore' && this.on) this.reset(); }
  update() {}
  at(t) { this.on = true; this.t = t; this.pan.open(smooth(0.6, 1.6, t)); const S = this.shore.parts.find((p) => p.sleeper); S.solids[0].position.y = t > 0.6 ? -60 : 0; S.solids[0].updateMatrixWorld(true); for (const m of this.shore.root.children) if (m.name.startsWith('the Stillclaw')) m.visible = t < 0.6; }
  ride(P, t, dt, player) {
    if (!this.on || t < this.t) this.from = { x: P.x, z: P.z }; this.at(t); const k = smooth(0.8, this.long, t), l = Math.hypot(this.from.x, this.from.z) || 1, r = 0.85, x = this.from.x / l * r, z = this.from.z / l * r;
    P.x = this.from.x + (x - this.from.x) * k; P.z = this.from.z + (z - this.from.z) * k; P.y = this.shore.land.at(P.x, P.z) + 0.004; player.velocity.set(0, 0, 0); player.facing = Math.atan2(-P.x, -P.z); this.there = t >= this.long; return null;
  }
  reset() { this.on = this.there = false; this.t = 0; this.at(0); this.on = false; this.crab.sleep(); }
}
