// The diving bell spider's gas bells (the bell word): a silk bell of dark gas thrown in a high arc. While it flies a Warning
// (floor circle, and its half sphere) fills where it will come down; there it bursts as a Blast and slows you. What flies is what
// the body itself carries (userData.throws, mire-bugs.js), round an fx.orb, so it is lit and trailed like every Shot. Nothing allocates per frame.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { batcher } from './batch.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { hostile, TeleMaterial, blastHits } from './vfx.js';

const _v = new THREE.Vector3(), _p = new THREE.Vector3();

export class GasBells {
  constructor(scene, fx, pool) {
    Object.assign(this, { scene, fx, pool });
    this.bells = [];   // in flight: { m (fx.orb), body, from, to, t, T, peak, r, dmg, slow, size, mark, id, source, puffT, spin }
    this.marks = [];   // pooled Warnings: { floor, vol, busy }
    this.geo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  }
  mark() {
    let M = this.marks.find((x) => !x.busy);
    if (!M) {
      const floor = new THREE.Mesh(this.geo, new TeleMaterial(hostile('bell'), 'circle'));
      floor.renderOrder = 3;
      this.marks.push(M = { floor, vol: this.fx.volume(hostile('bell'), 'dome', _v.set(0, 0, 0), 1) });
    }
    M.busy = true; this.scene.add(M.floor, M.vol);
    return M;
  }
  unmark(M) { M.busy = false; this.scene.remove(M.floor, M.vol); }

  // from `from` to the floor at `to`. p: the bell word's props; throws: what the body throws; size: its radius (m)
  throw(from, to, p, throws, size, id, source) {
    const mark = this.mark(), color = hostile('bell');
    mark.floor.position.copy(to).setY(to.y + 0.003); mark.vol.position.copy(to);
    mark.floor.scale.setScalar(p.radius); mark.vol.scale.setScalar(p.radius);
    mark.floor.material.progress = mark.vol.material.progress = 0;
    const m = this.fx.orb(color, size * LOOK.num('bell-heart', 0.2)), body = this.pool.take(`bell:${throws.key}`, () => ({ root: throws.make() }));
    batcher.track(body.root); this.scene.add(body.root);
    m.position.copy(from); body.root.position.copy(from); body.root.scale.setScalar(size);
    this.bells.push({ m, body, from: from.clone(), to: to.clone(), t: 0, T: p.flight, peak: p.peak, r: p.radius, dmg: p.dmg, slow: p.slow, size, mark, id, source, puffT: 0, spin: Math.random() * 6 });
    this.fx.impact(from, color, 0.012, 6);
    this.fx.puff(from, LOOK.color('bell-gas', '#2a1c38'), size * 1.3, 0.4, 0.6);
    sfx.bellThrow(p.flight);
  }

  update(dt, player, t) {
    if (!this.bells.length) return;
    let done = false;
    for (const B of this.bells) {
      B.t += dt;
      const f = Math.min(1, B.t / B.T), R = B.body.root;
      B.m.position.lerpVectors(B.from, B.to, f); B.m.position.y += 4 * B.peak * f * (1 - f) + B.size * f;
      // it rocks like a bell on a rope and sloshes: long as it leaves, round at the top, long again coming down
      const w = 0.09 * Math.sin(t * 19 + B.spin), long = 1 + 0.28 * (2 * f - 1) ** 2;
      R.position.copy(B.m.position);
      R.rotation.set(0.45 * Math.sin(t * 7 + B.spin), B.spin + t * 2.4, 0.4 * Math.cos(t * 6 + B.spin));
      R.scale.set(B.size * (1 + w) / Math.sqrt(long), B.size * long, B.size * (1 - w) / Math.sqrt(long));
      this.fx.orbTick(B.m, dt, LOOK.num('bell-glow', 0.8));
      if ((B.puffT -= dt) <= 0) { B.puffT = 0.06; this.fx.puff(B.m.position, LOOK.color('bell-gas', '#2a1c38'), B.size * 0.7, 0.5, 0.45); }   // gas leaking out of it as it goes
      const k = 0.85 + 0.15 * Math.abs(Math.sin(t * (f > 0.7 ? 22 : 12)));
      B.mark.floor.material.progress = B.mark.vol.material.progress = f;
      B.mark.floor.material.opacity = k * LOOK.num('bell-warning-opacity', 0.55);
      if (f >= 1) { this.burst(B, player); done = true; }
    }
    if (done) this.bells = this.bells.filter((B) => !B.done);
  }

  drop(B) { B.done = true; this.fx.free(B.m); this.scene.remove(B.body.root); this.pool.release(B.body); this.unmark(B.mark); }

  // it comes down: a Blast, the gas rolling out to its edge, the silk in rags, and a dark stain
  burst(B, player) {
    this.drop(B);
    const at = B.to, color = hostile('bell'), gas = LOOK.color('bell-gas', '#2a1c38'), hurt = blastHits(at, B.r, player.position, player);
    this.fx.impact(_p.copy(at).setY(at.y + 0.015), color, B.r * 0.3, 14);
    this.fx.ring(_p.copy(at).setY(at.y + 0.003), color, B.r, 0.35);   // the Blast's real reach
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + B.spin, d = i ? B.r * 0.62 : 0;
      this.fx.puff(_p.set(at.x + Math.cos(a) * d, at.y + 0.012, at.z + Math.sin(a) * d), gas, B.r * (i ? 0.42 : 0.6), 0.7 + 0.05 * i, 0.6);
      this.fx.glow.emit(_p, color, 0.012, 0.003, 0.5, 0.9, _v.set(Math.cos(a) * 0.2, 0.28, Math.sin(a) * 0.2), 1.6);
    }
    this.fx.burst(_p.copy(at).setY(at.y + 0.02), LOOK.list('bell-rags', ['#d8d0c4', '#8a8090', '#4a3a58']), 8, 0.004, 0.4, at.y);
    this.fx.splat(at, gas, B.r * 0.6, 'ink');
    sfx.bellBurst(hurt);
    juice.feel(hurt ? 'impact' : 'hit');
    if (!hurt) return;
    bus.emit('damage_taken', { targetId: PLAYER, amount: B.dmg, source: B.source, from: B.id, at: at.clone() });
    if (B.slow) bus.emit('status_applied', { targetId: PLAYER, status: 'slow', duration: B.slow });
  }

  // its Warning, shown once while the game builds its shaders (main.js warmUp); the bell itself is on the body that throws it
  warm(on, at) {
    if (!on) { for (const M of this.marks) if (M.busy) this.unmark(M); return; }
    const M = this.mark(); M.floor.position.copy(at); M.vol.position.copy(at); M.floor.scale.setScalar(0.05); M.vol.scale.setScalar(0.05);
  }
  clear() { for (const B of this.bells) this.drop(B); this.bells = []; }
}
