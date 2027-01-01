// The bombardier beetle's hose (the hose word): a string of gouts of scalding liquid out of its tail, one after another as the tail sweeps round.
// Each goes flat and fast and bursts on you, on what stands in its way, or where it gives out. Nothing is marked on the ground: the tail is the
// sign. One hose hurts you once. What flies is what the body itself carries (userData.throws, shore-bugs.js), round an fx.shot, so it is lit,
// trailed and stopped like every Shot.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { batcher } from './batch.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { hostile } from './vfx.js';

const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
const steam = () => LOOK.color('boil-steam', '#c8b4a8');
const LOB = 0.2, LOB_T = 0.6, SKY = { cast: () => null };   // m, s: a gout lobbed on to a rock; and nothing stands in its way as it goes up (its tail may be right against that rock)
let DROPS = null;   // (Colors, made once: glow.emit keeps the one it is given)
const drops = () => (DROPS ||= LOOK.list('boil-drops', ['#ffd070', '#ff8a28', '#b8400c']).map((c) => new THREE.Color(c)));

export class BoilShots {
  constructor(scene, fx, pool, world) {
    Object.assign(this, { scene, fx, pool, world });
    this.shots = [];   // in flight: { s (fx.shot), body, hose (shared by one hose's shots: { hurt }), dmg, knock, size, id, source, steamT, spin, t }
    this.steamT = 0;
  }
  // one gout, from its tail at `from` toward `to`. p: the hose word's props; hose: what its shots share; n: which of them this is;
  // lob: { y, d }: over and down on to a spot `d` m off at that height, instead of straight
  fire(from, to, p, throws, hose, id, source, n = 0, lob = null) {
    const color = hostile('boil'), s = this.fx.shot(color, from, to, { speed: p.speed, size: p.size, life: p.life });
    let fall = 0;
    if (lob) {   // up LOB over where it comes down, LOB_T in the air
      const up = Math.sqrt(Math.max(0, lob.y - from.y) + LOB), down = Math.sqrt(LOB); fall = 2 * ((up + down) / LOB_T) ** 2;
      s.v.setY(0).normalize().multiplyScalar(lob.d / LOB_T).setY(Math.sqrt(2 * fall) * up); s.t = LOB_T + 0.2;
    }
    s.m.scale.setScalar(p.size * 0.2);   // (the plain white core is inside the liquid)
    const body = this.pool.take(`boil:${throws.key}`, () => ({ root: throws.make() }));
    batcher.track(body.root); this.scene.add(body.root);
    body.root.position.copy(from); body.root.quaternion.setFromUnitVectors(Z, _v.copy(s.v).normalize()); body.root.scale.setScalar(p.size * 0.6);
    this.shots.push({ s, body, hose, dmg: p.dmg, knock: p.knock, size: p.size, id, source, steamT: 0, spin: n * 2.1, t: 0, fall });
    this.fx.glow.emit(from, color, p.size * 2, p.size * 4, 0.12, 1.2);
    for (let i = 0; i < 2; i++) this.fx.puff(_p.copy(from).addScaledVector(_v, 0.02 * i), steam(), p.size * (0.7 + 0.2 * i), 0.45 + 0.1 * i, 0.5);
    for (let i = 0; i < 3; i++) this.fx.glow.emit(from, drops()[i], p.size * 0.4, p.size * 0.08, 0.35, 1, _p.copy(s.v).multiplyScalar(0.3 + 0.12 * i).add(_s.set(Math.sin(i * 2.4 + n) * 0.2, 0.25, Math.cos(i * 2.4 + n) * 0.2)), 2);
    sfx.boilFire(n);
  }

  // list: the bugs, for the steam off the tails of those heating or spent (tail(e, out))
  update(dt, player, t, list, tail) {
    const puff = (this.steamT -= dt) <= 0; if (puff) this.steamT = 0.07;
    for (const e of list) {
      if (e.hoseMid === undefined || e.dead) continue;
      if (e.state !== 'charge') { if (puff && e.firedT > 0) this.fx.puff(tail(e, _p), steam(), e.r * 0.55, 0.5, 0.55); continue; }   // still venting after the last shot
      const k = e.ballK, at = tail(e, _p);
      this.fx.glow.hold(at, hostile('boil'), e.r * (0.6 + 1.5 * k), 0.25 + 0.5 * k);
      if (puff) { this.fx.puff(at, steam(), e.r * (0.25 + 0.45 * k), 0.45, 0.3 + 0.4 * k); if (k > 0.35) this.fx.glow.emit(at, hostile('boil'), 0.012, 0.003, 0.35, 1, _v.set(Math.sin(t * 37) * 0.18, 0.25, Math.cos(t * 29) * 0.18), 1.4); }
      sfx.boilBubble(k);
    }
    for (const B of this.shots) {
      const { s } = B; s.v.y -= B.fall * dt; const hit = this.fx.shotStep(s, dt, B.fall && s.v.y > 0 ? SKY : this.world, player.position, player), R = B.body.root, at = s.m.position;
      B.t += dt;
      if (s.done) { this.burst(B, _p.copy(at), hit, player); continue; }
      const grow = Math.min(1, 0.6 + B.t * 5), w = 0.1 * Math.sin(t * 41 + B.spin);
      R.position.copy(at); R.quaternion.setFromUnitVectors(Z, _v.copy(s.v).normalize()); R.rotateZ(B.spin + t * 5);
      R.scale.set(B.size * grow * (1 + w), B.size * grow * (1 - w), B.size * grow * 1.3);
      if ((B.steamT -= dt) <= 0) { B.steamT = 0.06; this.fx.puff(at, steam(), B.size * 0.8, 0.45, 0.4); }
    }
    if (this.shots.some((B) => B.done)) this.shots = this.shots.filter((B) => !B.done);
  }
  drop(B) { B.done = true; if (!B.s.done) this.fx.free(B.s.m); this.scene.remove(B.body.root); this.pool.release(B.body); }

  // it meets something, or gives out: a splash of scalding drops, a breath of steam, a stain
  burst(B, at, hit, player) {
    this.drop(B);
    const R = B.size, D = drops(), hurt = hit && !B.hose.hurt, y = at.y - 0.03;
    this.fx.impact(at, hostile('boil'), R * (hurt ? 0.7 : 0.45), hurt ? 14 : 6);
    for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2 + B.spin; this.fx.glow.emit(at, D[i % D.length], R * 0.4, R * 0.08, 0.4, 1, _v.set(Math.cos(a) * 0.22, 0.45 + 0.12 * (i % 3), Math.sin(a) * 0.22), 2.6); }
    for (let i = 0; i < 2; i++) this.fx.puff(at, steam(), R * (1.1 + 0.5 * i), 0.6 + 0.15 * i, 0.5);
    this.fx.splat(_v.set(at.x, y, at.z), D[2], R * 0.8, 'slime');
    sfx.boilBurst(hurt);
    if (!hurt) return;
    B.hose.hurt = true; juice.feel('impact');
    bus.emit('damage_taken', { targetId: PLAYER, amount: B.dmg, source: B.source, from: B.id, at: at.clone() });
    bus.emit('knockback', { targetId: PLAYER, dir: _v.copy(B.s.v).setY(0).normalize().clone(), force: B.knock, launch: 0.15 });
  }
  clear() { for (const B of this.shots) this.drop(B); this.shots = []; }
}
