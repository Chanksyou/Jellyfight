// Salt that has grown on something living, in the Stillclaw's fight (stillclaw.js) and nowhere else:
//   on its swarm   each bug climbs in with a shell of it. The first hit breaks the shell and does nothing else (enemies.js `guards`)
//   on the jelly   it grows while the jelly stands still between the claws (the Offer): up from the feet, whole after `whole` s. It slows the jelly, and the next hit of the
//                  Stillclaw's does `more` (up to `most`), and breaks it. A jump or a dash shakes it off
// One draw for all of it: the slabs its walls are made of (stillclaw-salt.js), small.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { slabs } from './stillclaw-salt.js';

const { sin, cos, max, min, sqrt, hypot, PI } = Math, clamp = (x) => max(0, min(1, x)), _p = new THREE.Vector3(), _n = new THREE.Vector3();
const EACH = 9, BUGS = 24, ON = 34;            // lumps on a bug, bugs with a shell at once, lumps on the jelly
const DRIFT = 0.03, LEAP = 0.25, MELTS = 5;    // m the jelly may drift and still be standing still; m/s upward that is a jump; how many times faster than it grew it goes again
// points all round a ball, evenly: the way out at each, which of them comes first, and a number of its own
const round = (n, low) => Array.from({ length: n }, (_, i) => { const y = 1 - (i + 0.5) / n * (1 - low), r = sqrt(max(0, 1 - y * y)), a = i * 2.39996; return { x: cos(a) * r, y, z: sin(a) * r, own: i * 7.31 % 50, size: 0.8 + 0.5 * ((i * 0.618) % 1) }; });

export class Crust {
  constructor(scene, shore, fight) {
    this.fight = fight; this.bugs = []; this.slow = { targetId: PLAYER, status: 'slow', duration: 0, strength: 0 }; this.spot = new THREE.Vector3(); this.reset();
    this.mesh = slabs(shore, EACH * BUGS + ON, 'salt grown on the living'); scene.add(this.mesh); this.ball = round(EACH, -0.35); this.bell = round(ON, -0.25).filter((b) => !(b.z > 0.45 && b.y < 0.8));   // (its face stays clear)
  }
  reset() { this.t = 0; this.whole = false; this.told = false; }
  // a bug in a shell of it
  shell(e) { this.fight.enemies.guard(e, 1, true); this.bugs.push(e); }
  // the jelly between the claws (`on`) this frame, or not
  grow(dt, P, on, S) {
    const L = this.fight.player; this.S = S;
    if (this.fight.rise.run?.dashing || (!L.grounded && L.velocity.y > LEAP)) { this.off(false); this.spot.copy(P); return; }
    if (hypot(P.x - this.spot.x, P.z - this.spot.z) > DRIFT) { this.spot.copy(P); this.still = 0; } else this.still = (this.still || 0) + dt;
    if (this.whole) { this.slow.duration = 0.1; this.slow.strength = S.slower; bus.emit('status_applied', this.slow); return; }
    if (on && this.still > 0.15) this.t += dt; else this.t = max(0, this.t - dt * MELTS);
    if (this.t > 0.15 && !this.creaked) { this.creaked = true; sfx.stillCrust(0.4); } else if (!this.t) this.creaked = false;
    if (this.t >= S.whole) { this.whole = true; this.t = S.whole; sfx.stillCrust(1); L.avatar?.pulse?.(0.25); if (!this.told) { this.told = true; this.fight.rise.run?.hud?.toast?.('Salt has grown on you: slower, and the next hit hurts more. Jump to shake it off.', 3000); } }
  }
  // off it comes: broken by a hit, or shaken off
  off(hit) {
    if (!this.t) return; const { fx, dust } = this.fight.salt ? { fx: this.fight.fx, dust: this.fight.salt.dust } : {}, P = this.fight.P; _p.set(P.x, P.y + 0.055, P.z);
    fx.burst(_p, dust, this.whole ? 14 : 4, 0.004, hit ? 0.6 : 0.35, P.y); if (this.whole) { sfx.stillCrustOff(); if (hit) juice.feel('impact'); } this.t = 0; this.whole = this.creaked = false;
  }
  // a hit of the Stillclaw's lands on the jelly: what it does with the salt on it, never over `most`, and that is the end of the salt
  worse(dmg) { if (!this.whole) return dmg; this.off(true); return max(dmg, min(this.S.most, dmg * (1 + this.S.more))); }
  update(dt, P) {
    const m = this.mesh; let n = 0; const face = this.fight.player.facing || 0, s = sin(face), c = cos(face);
    for (let i = this.bugs.length - 1; i >= 0; i--) {
      const e = this.bugs[i], at = this.fight.enemies.center(e, _n), r = e.r;
      if (e.dead || !(e.guards > 0)) { this.fight.fx.burst(at, this.fight.salt.dust, 9, r * 0.17, 0.55, at.y - r); sfx.stillShell(); this.bugs.splice(i, 1); continue; }
      if (n + EACH > EACH * BUGS) continue; const a = e.root.rotation.y, u = sin(a), v = cos(a);
      for (const b of this.ball) { const x = b.x * v + b.z * u, z = b.z * v - b.x * u; m.lay(n++, _p.set(at.x + x * r * 0.72, at.y - r * 0.15 + b.y * r * 0.6, at.z + z * r * 0.72), z * 0.9, a, -x * 0.9, r * 0.62 * b.size, r * 0.75 * b.size, r * 0.55 * b.size, b.own + e.id % 9, 0, 0, 0.25); }
    }
    const k = this.S ? clamp(this.t / this.S.whole) : 0; if (k > 0.1) for (const b of this.bell) {      // up from the rim, plate by plate, then it is whole
      const up = clamp((k * 1.35 - 0.1 - (b.y + 0.25) * 0.75) / 0.25) * (this.whole ? 1.12 : 1); if (up <= 0) continue; const x = b.x * c + b.z * s, z = b.z * c - b.x * s;
      m.lay(n++, _p.set(P.x + x * 0.033, P.y + 0.066 + b.y * 0.029, P.z + z * 0.033), z * 1.1, face, -x * 1.1, 0.019 * b.size * up, 0.023 * b.size * up, 0.017 * b.size * up, b.own, 0, 0, 0.35);
    }
    m.send(n);
  }
  clear() { this.bugs.length = 0; this.reset(); this.mesh.count = 0; }
  dispose() { this.clear(); this.mesh.removeFromParent(); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh.dispose(); }
}
