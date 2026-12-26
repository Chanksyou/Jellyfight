// The bombardier beetle's boiling shot (the charge-shot word, boil=#true): it turns its back on you, a line on the ground runs from its tail to
// the circle where the shot will come down, and both fill while it heats. Then a gout of scalding liquid goes flat and fast down that line and
// bursts as a Blast on that circle, or on you if you are in its way. What flies is what the body itself carries (userData.throws, shore-bugs.js),
// round an fx.shot, so it is lit, trailed and stopped like every Shot.
import * as THREE from 'three';
import { bus, PLAYER } from './events.js';
import { batcher } from './batch.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { hostile, TeleMaterial, blastHits } from './vfx.js';

const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
const steam = () => LOOK.color('boil-steam', '#c8b4a8');
let DROPS = null;   // (Colors, made once: glow.emit keeps the one it is given)
const drops = () => (DROPS ||= LOOK.list('boil-drops', ['#ffd070', '#ff8a28', '#b8400c']).map((c) => new THREE.Color(c)));

export class BoilShots {
  constructor(scene, fx, pool, world) {
    Object.assign(this, { scene, fx, pool, world });
    this.shots = [];   // in flight: { s (fx.shot), body, mark, r, dmg, knock, size, id, source, steamT, spin }
    this.marks = [];   // pooled Warnings: { floor, vol, line, lane, busy }
    this.circle = new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2);
    this.strip = new THREE.PlaneGeometry(1, 1, 1, 16).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    this.steamT = 0;
  }
  mark(owner = null) {
    let M = this.marks.find((x) => !x.busy);
    if (!M) {
      const color = hostile('boil'), flat = (geo, shape) => { const m = new THREE.Mesh(geo, new TeleMaterial(color, shape)); m.renderOrder = 3; return m; };
      this.marks.push(M = { floor: flat(this.circle, 'circle'), vol: this.fx.volume(color, 'dome', _v.set(0, 0, 0), 1), line: flat(this.strip, 'strip'), lane: this.fx.volume(color, 'lane', _v.set(0, 0, 0), 1) });
    }
    M.busy = true; M.owner = owner; this.scene.add(M.floor, M.vol, M.line, M.lane);
    return M;
  }
  release(e) { this.unmark(e.boilMark); e.boilMark = null; }
  unmark(M) { if (!M) return; M.busy = false; M.owner = null; this.scene.remove(M.floor, M.vol, M.line, M.lane); }
  place(M, from, to, r, wide, k, opacity, y = to.y) {   // y: the ground there
    M.floor.position.set(to.x, y + 0.003, to.z); M.vol.position.set(to.x, y, to.z); M.floor.scale.setScalar(r); M.vol.scale.setScalar(r);
    for (const m of [M.line, M.lane]) { m.position.set(to.x, y + 0.002, to.z); m.rotation.y = Math.atan2(from.x - to.x, from.z - to.z); m.scale.set(wide, wide, Math.max(1e-3, Math.hypot(from.x - to.x, from.z - to.z))); }
    M.floor.material.progress = M.vol.material.progress = M.line.material.progress = M.lane.material.progress = k;
    M.floor.material.opacity = opacity; M.line.material.opacity = opacity * 0.8;
  }

  // the release, from its tail at `from` to where it will burst, `to` (over the ground at `floor`). p: the word's props; mark: the Warning it held
  fire(from, to, p, throws, mark, id, source, floor = to.y) {
    if (mark) mark.owner = null;   // (the shot's now, not the beetle's)
    const color = hostile('boil'), dist = from.distanceTo(to), s = this.fx.shot(color, from, to, { speed: p.speed, size: p.size, life: dist / p.speed + 0.06 });
    s.m.scale.setScalar(p.size * 0.2);   // (the plain white core is inside the liquid)
    const body = this.pool.take(`boil:${throws.key}`, () => ({ root: throws.make() }));
    batcher.track(body.root); this.scene.add(body.root);
    body.root.position.copy(from); body.root.quaternion.setFromUnitVectors(Z, _v.copy(s.v).normalize()); body.root.scale.setScalar(p.size * 0.6);
    this.shots.push({ s, body, mark, from: from.clone(), to: to.clone(), floor, r: p.blast, dmg: p.dmg, knock: p.knock, size: p.size, id, source, steamT: 0, spin: Math.random() * 6, t: 0 });
    this.fx.glow.emit(from, color, p.size * 2, p.size * 4.5, 0.14, 1.5);
    this.fx.impact(from, color, p.size * 0.35, 14);
    for (let i = 0; i < 4; i++) this.fx.puff(_p.copy(from).addScaledVector(_v, 0.02 * i), steam(), p.size * (0.5 + 0.15 * i), 0.5 + 0.1 * i, 0.6);
    for (let i = 0; i < 8; i++) this.fx.glow.emit(from, drops()[i % 3], p.size * 0.28, p.size * 0.06, 0.4, 1, _p.copy(s.v).multiplyScalar(0.3 + 0.08 * i).add(_s.set(Math.sin(i * 2.4) * 0.22, 0.25, Math.cos(i * 2.4) * 0.22)), 2);
    sfx.boilFire();
  }

  // list: the bugs, for the Warnings of those still heating (e.boilAt: where it aims) and the steam off their tails (tail(e, out))
  update(dt, player, t, list, tail) {
    const puff = (this.steamT -= dt) <= 0; if (puff) this.steamT = 0.07;
    for (const M of this.marks) if (M.owner && (M.owner.dead || M.owner.state !== 'charge')) this.release(M.owner);   // (killed, frozen or stunned while it heated)
    for (const e of list) {
      if (!e.boilAt) continue;
      if (e.dead || e.state !== 'charge') {
        if (!e.dead && puff && e.firedT > 0) this.fx.puff(tail(e, _p), steam(), e.r * 0.55, 0.5, 0.55);   // still venting after the shot
        continue;
      }
      const k = e.ballK, at = tail(e, _p);
      this.place(e.boilMark ||= this.mark(e), at, e.boilAt, e.boilR, e.boilWide, k, LOOK.num('boil-warning-opacity', 0.38) * (0.85 + 0.15 * Math.abs(Math.sin(t * (e.aimLocked ? 24 : 11)))), e.boilFloor);
      this.fx.glow.hold(at, hostile('boil'), e.r * (0.6 + 1.5 * k), 0.25 + 0.5 * k);
      if (puff) { this.fx.puff(at, steam(), e.r * (0.25 + 0.45 * k), 0.45, 0.3 + 0.4 * k); if (k > 0.35) this.fx.glow.emit(at, hostile('boil'), 0.012, 0.003, 0.35, 1, _v.set(Math.sin(t * 37) * 0.18, 0.25, Math.cos(t * 29) * 0.18), 1.4); }
      sfx.boilBubble(k);
    }
    for (const B of this.shots) {
      const { s } = B, hit = this.fx.shotStep(s, dt, this.world, player.position, player), R = B.body.root, at = s.m.position;
      B.t += dt;
      if (s.done) { this.burst(B, _p.copy(hit ? at : B.to), hit, player); continue; }
      const grow = Math.min(1, 0.6 + B.t * 5), w = 0.1 * Math.sin(t * 41 + B.spin);
      R.position.copy(at); R.quaternion.setFromUnitVectors(Z, _v.copy(s.v).normalize()); R.rotateZ(B.spin + t * 5);
      R.scale.set(B.size * grow * (1 + w), B.size * grow * (1 - w), B.size * grow * 1.15);
      B.mark && this.place(B.mark, B.from, B.to, B.r, B.size * 1.4, 1, LOOK.num('boil-warning-opacity', 0.38), B.floor);
      if ((B.steamT -= dt) <= 0) { B.steamT = 0.035; this.fx.puff(at, steam(), B.size * 0.75, 0.55, 0.5); this.fx.glow.emit(at, drops()[1], B.size * 0.35, B.size * 0.1, 0.35, 1, _v.set(Math.sin(t * 53) * 0.2, 0.1, Math.cos(t * 47) * 0.2), 2); }
    }
    if (this.shots.some((B) => B.done)) this.shots = this.shots.filter((B) => !B.done);
  }
  drop(B) { B.done = true; if (!B.s.done) this.fx.free(B.s.m); this.scene.remove(B.body.root); this.pool.release(B.body); this.unmark(B.mark); }

  // it lands: a Blast; liquid thrown out in a crown to its edge, steam rolling over it, and a scalded patch still bubbling
  burst(B, at, direct, player) {
    this.drop(B);
    const color = hostile('boil'), R = B.r, hurt = direct || blastHits(at, R, player.position, player), y = Math.min(at.y, B.floor), D = drops();
    this.fx.glow.emit(at, color, R * 0.9, R * 2.4, 0.2, 1.3);
    this.fx.impact(at, color, R * 0.35, 18);
    this.fx.ring(_v.set(at.x, y + 0.003, at.z), color, R, 0.38);   // the Blast's real reach
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2 + B.spin, q = R * (i % 2 ? 0.75 : 0.4);
      this.fx.glow.emit(at, D[i % D.length], R * 0.11, R * 0.03, 0.55, 1, _v.set(Math.cos(a) * R * 2.2, 0.75 + 0.2 * (i % 3), Math.sin(a) * R * 2.2), 2.6);
      if (i % 2) this.fx.puff(_v.set(at.x + Math.cos(a) * q, y + 0.02, at.z + Math.sin(a) * q), steam(), R * (0.36 + 0.03 * (i % 5)), 0.75 + 0.05 * i, 0.55);
    }
    this.fx.puff(_v.set(at.x, y + R * 0.3, at.z), steam(), R * 0.7, 0.8, 0.65);
    this.fx.splat(_v.set(at.x, y, at.z), D[2], R * 0.55, 'slime');
    sfx.boilBurst(hurt);
    if (!hurt) { if (player.position.distanceTo(at) < 0.4) juice.feel('impact'); return; }
    bus.emit('damage_taken', { targetId: PLAYER, amount: B.dmg, source: B.source, from: B.id, at: at.clone() });
    bus.emit('knockback', { targetId: PLAYER, dir: player.position.clone().sub(at).setY(0).normalize(), force: B.knock, launch: 0.15 });
  }

  // its Warning, shown once while the game builds its shaders (main.js warmUp); the liquid itself is on the body that fires it
  warm(on, at) {
    if (!on) { for (const M of this.marks) if (M.busy) this.unmark(M); return; }
    this.place(this.mark(), _p.copy(at).setX(at.x + 0.05), at, 0.05, 0.05, 0.5, 1);
  }
  clear() { for (const B of this.shots) this.drop(B); this.shots = []; for (const M of this.marks) if (M.owner) this.release(M.owner); }
}
