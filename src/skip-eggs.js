// The bee fly's egg (the skip word): one lump of salt and roe flicked at the ground, that skips on across it like a stone on water. It comes
// down in three places in a line, each with its own Warning (floor circle, and its half sphere) from the moment it is thrown, filling one after
// another; where it touches, a small Blast. It can hurt you once. What flies is what the body itself carries (userData.throws, shore-bugs.js),
// round an fx.orb, so it is lit and trailed like every Shot.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { batcher } from './batch.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { hostile, TeleMaterial, blastHits } from './vfx.js';

const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _d = new THREE.Vector3(), DOWN = new THREE.Vector3(0, -1, 0);
export const SKIPS = 3;

export class SkipEggs {
  constructor(scene, fx, pool, world) {
    Object.assign(this, { scene, fx, pool, world });
    this.eggs = [];    // in flight: { m (fx.orb), body, at: [from, ...where it comes down], ends: [s], leg, t, r, dmg, size, mark, hurt, id, source, spin }
    this.marks = [];   // pooled Warnings: { spots: [{ floor, vol }], line, lane, busy }
    this.circle = new THREE.CircleGeometry(1, 32).rotateX(-Math.PI / 2);
    this.strip = new THREE.PlaneGeometry(1, 1, 1, 12).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
  }
  mark() {
    let M = this.marks.find((x) => !x.busy);
    if (!M) {
      const color = hostile('egg'), flat = (geo, shape) => { const m = new THREE.Mesh(geo, new TeleMaterial(color, shape)); m.renderOrder = 3; return m; };
      M = { spots: Array.from({ length: SKIPS }, () => ({ floor: flat(this.circle, 'circle'), vol: this.fx.volume(color, 'dome', _v.set(0, 0, 0), 1) })), line: flat(this.strip, 'strip'), lane: this.fx.volume(color, 'lane', _v.set(0, 0, 0), 1) };
      this.marks.push(M);
    }
    M.busy = true;
    for (const s of M.spots) this.scene.add(s.floor, s.vol);
    this.scene.add(M.line, M.lane);
    return M;
  }
  unmark(M) { M.busy = false; for (const s of M.spots) this.scene.remove(s.floor, s.vol); this.scene.remove(M.line, M.lane); }

  // from `from`, down on each of `spots` in turn (on the floor). p: the skip word's props; throws: what the body throws; size: its radius (m)
  throw(from, spots, p, throws, size, id, source) {
    const color = hostile('egg'), mark = this.mark(), at = [from.clone(), ...spots.map((s) => s.clone())], ends = [];
    for (let i = 0; i < at.length - 1; i++) if (this.stopped(at[i], at[i + 1], i, size)) { at.length = i + 2; break; }   // (something in its way: it ends there, and so do its Warnings)
    const last = at.length - 1;
    for (let i = 1, t = 0; i < at.length; i++) ends.push(t += Math.max(0.12, Math.hypot(at[i].x - at[i - 1].x, at[i].z - at[i - 1].z) / p.speed));
    mark.spots.forEach((s, i) => {
      if (!(s.floor.visible = s.vol.visible = i < last)) return;
      s.floor.position.copy(at[i + 1]).setY(at[i + 1].y + 0.003); s.vol.position.copy(at[i + 1]);
      s.floor.scale.setScalar(p.radius); s.vol.scale.setScalar(p.radius);
      s.floor.material.progress = s.vol.material.progress = 0;
    });
    const a = at[1], b = at[last], len = Math.hypot(b.x - a.x, b.z - a.z);
    for (const m of [mark.line, mark.lane]) { m.position.copy(a).setY(a.y + 0.002); m.rotation.y = Math.atan2(b.x - a.x, b.z - a.z); m.scale.set(size * 1.4, 0.02, Math.max(1e-3, len)); }
    const m = this.fx.orb(color, size * LOOK.num('egg-heart', 0.3)), body = this.pool.take(`skip:${throws.key}`, () => ({ root: throws.make() }));
    batcher.track(body.root); this.scene.add(body.root);
    m.position.copy(from); body.root.position.copy(from); body.root.scale.setScalar(size);
    const E = { m, body, at, ends, leg: 0, t: 0, hop: p.hop, r: p.radius, dmg: p.dmg, size, mark, hurt: false, id, source, spin: Math.random() * 6 };
    this.eggs.push(E);
    this.fx.impact(from, color, 0.01, 6);
    this.fx.burst(from, LOOK.list('egg-salt', ['#fbf6f2', '#e4d4dc', '#b8a0ac']), 4, 0.003, 0.25);
    sfx.eggThrow();
  }
  // is there something in the way of leg i, from a to b? then b moves to the ground at its foot
  stopped(a, b, i, size) {
    _p.copy(a); if (i) _p.y += size + 0.02;
    _v.copy(b).setY(b.y + size + 0.02).sub(_p); const len = _v.length(), hit = len > 1e-4 && this.world.cast(_p, _v.divideScalar(len), len);
    if (!hit) return false;
    b.copy(hit.point).addScaledVector(_v, -Math.min(0.01, hit.distance * 0.5)); const floor = this.world.cast(_p.copy(b), DOWN, 0.6); if (floor) b.y = floor.point.y;
    return true;
  }

  update(dt, player, t) {
    if (!this.eggs.length) return;
    let done = false;
    for (const E of this.eggs) {
      E.t += dt;
      const i = E.leg, n = E.ends.length, start = i ? E.ends[i - 1] : 0, f = Math.min(1, (E.t - start) / (E.ends[i] - start)), R = E.body.root;
      E.m.position.lerpVectors(E.at[i], E.at[i + 1], f);
      E.m.position.y += E.size * (i ? 1 : f) + (i ? 4 * E.hop * f * (1 - f) : 0);   // (the first leg is straight down off the tail, then low hops)
      // tumbling end over end the way it goes, squashed flat for an instant off each bounce
      const sq = i ? 1 - 0.38 * Math.max(0, 1 - f * 7) : 1, wide = 1 / Math.sqrt(sq);
      R.position.copy(E.m.position); R.rotation.set(0, Math.atan2(E.at[n].x - E.at[0].x, E.at[n].z - E.at[0].z), 0); R.rotateX(E.spin + E.t * 17);
      R.scale.set(E.size * wide, E.size * (sq < 1 ? sq : 1), E.size * wide);
      this.fx.orbTick(E.m, dt, LOOK.num('egg-glow', 0.6));
      const k = LOOK.num('egg-warning-opacity', 0.6) * (0.85 + 0.15 * Math.abs(Math.sin(t * 16)));
      for (let j = 0; j < n; j++) { const s = E.mark.spots[j], p = Math.min(1, E.t / E.ends[j]); s.floor.material.progress = s.vol.material.progress = p; s.floor.material.opacity = j === i ? k * 1.25 : k; }
      const along = Math.min(1, E.t / E.ends[n - 1]); E.mark.line.material.progress = E.mark.lane.material.progress = along; E.mark.line.material.opacity = k * 0.55;
      if (f >= 1) {
        const last = i === n - 1;
        this.touch(E, _p.copy(E.at[i + 1]), player, last);
        if (last) { this.drop(E); done = true; } else { const s = E.mark.spots[i]; s.floor.visible = s.vol.visible = false; E.leg++; }
      }
    }
    if (done) this.eggs = this.eggs.filter((E) => !E.done);
  }

  drop(E) { E.done = true; this.fx.free(E.m); this.scene.remove(E.body.root); this.pool.release(E.body); this.unmark(E.mark); }

  // it touches: a small Blast and a spray of salt; the last time it breaks, roe and all
  touch(E, at, player, last) {
    const color = hostile('egg'), salt = LOOK.list('egg-salt', ['#fbf6f2', '#e4d4dc', '#b8a0ac']), hurt = !E.hurt && blastHits(at, E.r, player.position, player), y = at.y;
    this.fx.ring(_v.set(at.x, y + 0.003, at.z), color, E.r, 0.28);   // the Blast's real reach
    this.fx.impact(_v.set(at.x, y + 0.012, at.z), color, E.r * (last ? 0.32 : 0.22), last ? 14 : 8);
    for (let i = 0; i < (last ? 4 : 2); i++) this.fx.puff(_d.set(at.x + Math.cos(i * 1.7 + E.spin) * E.r * 0.4, y + 0.01, at.z + Math.sin(i * 1.7 + E.spin) * E.r * 0.4), LOOK.color('egg-dust', '#b8a8b4'), E.r * (last ? 0.6 : 0.45), 0.5 + 0.06 * i, 0.5);   // salt dust, rolling out low
    this.fx.burst(_v, salt, last ? 10 : 5, last ? 0.0045 : 0.0035, last ? 0.5 : 0.38, y);
    if (last) { this.fx.burst(_v, LOOK.list('egg-roe', ['#3a0c22', '#7a1a48', '#e0288c']), 6, 0.0035, 0.35, y); this.fx.splat(_v.set(at.x, y, at.z), LOOK.list('egg-roe', ['#3a0c22'])[0], E.r * 0.45, 'slime'); }
    sfx.eggTouch(E.leg, last, hurt);
    juice.feel(hurt ? 'impact' : 'hit');
    if (!hurt) return;
    E.hurt = true;
    bus.emit('damage_taken', { targetId: PLAYER, amount: E.dmg, source: E.source, from: E.id, at: at.clone() });
  }

  // its Warnings, shown once while the game builds their shaders (main.js warmUp); the egg itself is on the body that throws it
  warm(on, at) {
    if (!on) { for (const M of this.marks) if (M.busy) this.unmark(M); return; }
    const M = this.mark();
    for (const m of [...M.spots.flatMap((s) => [s.floor, s.vol]), M.line, M.lane]) { m.position.copy(at); m.scale.setScalar(0.05); m.visible = true; }
  }
  clear() { for (const E of this.eggs) this.drop(E); this.eggs = []; }
}
