// Game feel: screen shake, hit-stop and the kill combo. Small, global, and called from anywhere
// something should land with weight.
//   feel(step)  how hard a moment lands: a step on content/look.css's --feel-* ladder (shake + hit-stop)
//   shake(k)    k ~0.2 for a pop, 1 for a big hit; stacks up to a cap and decays fast
//   hitstop(s)  freeze the game (not the rendering) for s seconds: a kill "lands"
//   slow(s, k)  play the game at k speed for s real seconds (a boss's last blow); not when calm
//   calm        Reduce effects is on (the device asks for reduced motion): no shake; hit-stop stays, it isn't motion
//   combo       kills within 2.5 s of each other chain; more XP as it grows
import { LOOK } from './look.js';

export const juice = {
  calm: false,
  trauma: 0,
  stop: 0,
  slowT: 0,
  slowK: 1,
  scale: 1,         // this frame's game speed (systems.js Clock): hit-stop and slow motion make it less than 1
  grey: 0,          // 0..1: how much colour the screen has lost (Snooze Button's save; graphics.js output pass, the HUD veil on Low)
  bloom: 0,         // 0..1: transient bloom surge (level-up, boss break/kill, combo milestone)
  lowHp: 0,         // 0..1: low-Health state (< 30%) driving the breathing edge vignette
  pulseT: 0,
  kick: { x: 0, y: 0, z: 0 },
  kickV: { x: 0, y: 0, z: 0 },
  fov: 0,
  fovV: 0,
  combo: 0,
  comboT: 0,
  best: 0,

  feel(step) {
    const [s = 0, h = 0] = LOOK.list('feel-' + step, []).map(Number);
    this.shake(s);
    if (h) this.hitstop(h);
  },
  shake(k) { if (!this.calm) this.trauma = Math.min(1, this.trauma + k); },
  hitstop(s) { this.stop = Math.max(this.stop, s); },
  slow(s, k) { if (!this.calm) { this.slowT = s; this.slowK = k; } },
  // directional camera nudge along world dir (player hit knockback, recoil, heavy blast)
  punch(dir, strength = 1) {
    if (this.calm || !dir) return;
    const x = dir.x || 0, y = dir.y || 0, z = dir.z || 0, len = Math.hypot(x, y, z);
    if (len < 1e-6) return;
    const k = strength * LOOK.num('feel-kick', 0.045) / len;
    this.kickV.x += x * k * 14;
    this.kickV.y += y * k * 14;
    this.kickV.z += z * k * 14;
  },
  // micro-FOV kick in degrees (positive widens on vent/dash, negative tightens on boss break)
  fovKick(deg) {
    if (this.calm || !deg) return;
    this.fovV += deg * 14;
  },
  // transient bloom boost read by BloomOutputPass (no new particles or lights)
  bloomPulse(k = 0.4) {
    if (!this.calm) this.bloom = Math.min(1, Math.max(this.bloom, k));
  },
  lowVignette() {
    if (this.lowHp <= 0) return 0;
    const max = LOOK.num('low-vignette', 0.24), rate = LOOK.num('jelly-low-rate', 6.5);
    return this.lowHp * max * (this.calm ? 0.5 : 0.65 + 0.35 * Math.sin(this.pulseT * rate));
  },

  // a kill: returns the new combo count
  kill() {
    this.combo = this.comboT > 0 ? this.combo + 1 : 1;
    this.comboT = 2.5;
    this.best = Math.max(this.best, this.combo);
    return this.combo;
  },
  // XP bonus from the combo: +2% per kill in the chain, up to +60%
  get bonus() { return 1 + Math.min(0.6, Math.max(0, this.combo - 1) * 0.02); },

  update(dt) {
    this.trauma = Math.max(0, this.trauma - dt * 2.2);
    this.bloom = Math.max(0, this.bloom - dt * 2.5);
    this.pulseT += dt;
    this.comboT = Math.max(0, this.comboT - dt);
    if (this.comboT === 0) this.combo = 0;
    if (this.calm) {
      this.kick.x = this.kick.y = this.kick.z = this.kickV.x = this.kickV.y = this.kickV.z = 0;
      this.fov = this.fovV = this.bloom = 0;
      return;
    }
    const n = dt > 0.025 ? 2 : 1, h = Math.min(dt, 0.05) / n;
    for (let i = 0; i < n; i++) {
      this.kickV.x += (-256 * this.kick.x - 24 * this.kickV.x) * h;
      this.kickV.y += (-256 * this.kick.y - 24 * this.kickV.y) * h;
      this.kickV.z += (-256 * this.kick.z - 24 * this.kickV.z) * h;
      this.kick.x += this.kickV.x * h;
      this.kick.y += this.kickV.y * h;
      this.kick.z += this.kickV.z * h;
      this.fovV += (-196 * this.fov - 20 * this.fovV) * h;
      this.fov = Math.max(-4, Math.min(4, this.fov + this.fovV * h));
    }
    if (Math.abs(this.fov) < 1e-3 && Math.abs(this.fovV) < 1e-3) this.fov = this.fovV = 0;
  },
  reset() {
    this.trauma = this.stop = this.combo = this.comboT = this.slowT = this.grey = this.bloom = this.lowHp = this.pulseT = 0;
    this.scale = 1;   // a run started in a hit-stop would keep its slow pace until the next frame
    this.kick.x = this.kick.y = this.kick.z = this.kickV.x = this.kickV.y = this.kickV.z = 0;
    this.fov = this.fovV = this.best = 0;
    this.scale = 1;
  },

  // camera offset for this frame (meters): directional kick + shake (grows with the square of trauma)
  offset(out, scale = 0.012) {
    const s = this.trauma * this.trauma * scale;
    return out.set(
      (Math.random() - 0.5) * 2 * s + this.kick.x,
      (Math.random() - 0.5) * 2 * s + this.kick.y,
      (Math.random() - 0.5) * 2 * s + this.kick.z,
    );
  },
};
