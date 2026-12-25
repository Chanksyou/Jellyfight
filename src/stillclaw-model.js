// The Stillclaw's body, awake. SKELETON: plain shapes on the rig the fight asks for; the real body is to come (same rig, same names).
//
// What the fight sets, and the body follows (eased in `update`):
//   at (Vector3: the ground under its middle), face (rad, as rotation.y goes: it looks along (sin, cos)); set them straight, they are not eased
//   want { high (m its middle stands over the ground), pitch (nose down +), roll (its left side down +), lids 0..1 open, mouth 0..1 open, growl 0..1 shaking, look (Vector3 or null), cracks 0..1 (its own cracks showing), split 0..1 (the seam across its back opening), rate (1/s) }
//   claws [big (its left), small]: { to (Vector3: where the tip of it is to be), way (unit Vector3: the way it points), open 0..1, w (how hard it is driven, 1/s: 7 easy .. 60 a blow), hot 0..1 (lit before it hits), guard (true: it holds itself in front, `to` and `way` are its own business) }
//   legs[i].to (Vector3 or null): the fight carries that foot itself (Walk Over), and it is exactly there; null, and it steps by itself
//   flash 0..1 (hurt; it fades by itself)
// What it gives back: claws[i].tip, .wrist, .elbow (where they are, Vector3); legs [4] { foot (Vector3), down (true: planted), hot }, and onStep(i, foot) as one is put down;
//   seats [3] { at (Vector3), up (Vector3) } on its back, where the jellies it wears sit; points: [{ p (Vector3), r }] the round lumps its body is made of, for what hits it and what it stops
import * as THREE from 'three';
import { smooth } from './jungle-land.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { sin, cos, exp, min, max, sqrt } = Math, _a = V(), _b = V(), _c = V(), UP = V(0, 1, 0);
const UPPER = 0.30, FORE = 0.20, HAND = [0.43, 0.36];
export class StillclawModel {
  constructor(shore) {
    this.shore = shore; this.holder = new THREE.Group(); this.holder.name = 'the Stillclaw, awake'; this.holder.visible = false; shore.scene.add(this.holder);
    const mat = this.mat = new THREE.MeshStandardMaterial({ color: '#5d83a0', roughness: 0.8 }), ball = (rx, ry, rz, name) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mat); m.scale.set(rx, ry, rz); m.name = name; m.userData.noCollide = m.userData.noCameraFade = true; this.holder.add(m); return m; };
    this.at = V(); this.face = 0; this.want = {}; this.now = { high: 0.26, pitch: 0, roll: 0 }; this.flash = 0; this.t = 0; this.onStep = null;
    this.shell = ball(0.37, 0.12, 0.23, 'shell'); this.shellQ = new THREE.Quaternion();
    this.claws = HAND.map((long, i) => ({ side: i ? -1 : 1, long, to: V(), way: V(0, 0, 1), open: 0.3, w: 7, hot: 0, guard: true, tip: V(), wrist: V(), elbow: V(), dir: V(0, 0, 1), arm: [ball(0.05, 0.05, 0.05, 'arm'), ball(0.05, 0.05, 0.05, 'arm'), ball(0.08, 0.06, long / 2, 'claw')] }));
    this.legs = [0, 1, 2, 3].map((i) => ({ side: i < 2 ? 1 : -1, fore: i % 2 ? -1 : 1, foot: V(), from: V(), goal: V(), k: 1, down: true, hot: 0, mesh: ball(0.03, 0.03, 0.2, 'leg') }));
    this.seats = [0, 1, 2].map(() => ({ at: V(), up: V(0, 1, 0) })); this.points = [...Array.from({ length: 5 }, () => ({ p: V(), r: 0.13 })), ...this.claws.flatMap(() => [{ p: V(), r: 0.09 }, { p: V(), r: 0.07 }, { p: V(), r: 0.05 }]), ...this.legs.map(() => ({ p: V(), r: 0.03 }))];
    this.reset();
  }
  reset() { Object.assign(this.want, { high: 0.26, pitch: 0, roll: 0, lids: 1, mouth: 0, growl: 0, look: null, cracks: 0, split: 0, rate: 6 }); for (const c of this.claws) Object.assign(c, { guard: true, open: 0.3, w: 7, hot: 0 }); }
  awake() { this.holder.visible = true; this.reset(); this.place(1); for (const l of this.legs) { this.home(l, l.foot); l.k = 1; } }
  sleep() { this.holder.visible = false; }
  // a point of its own (x its left, y up, z ahead, m) out in the world
  out(x, y, z, o) { return o.set(x, y, z).applyQuaternion(this.shellQ).add(_c.set(this.at.x, this.at.y + this.now.high, this.at.z)); }
  home(l, o) { const x = l.side * 0.70, z = l.fore * 0.26, s = sin(this.face), c = cos(this.face); o.set(this.at.x + c * x + s * z, 0, this.at.z - s * x + c * z); o.y = this.shore.land.at(o.x, o.z); return o; }
  place(k) {
    const W = this.want, n = this.now; for (const q of ['high', 'pitch', 'roll']) n[q] += (W[q] - n[q]) * k;
    this.shellQ.setFromEuler(new THREE.Euler(n.pitch, this.face, -n.roll, 'YXZ')); this.shell.quaternion.copy(this.shellQ); this.out(0, 0, 0, this.shell.position);
  }
  update(dt) {
    this.t += dt; this.flash = max(0, this.flash - dt * 5); const W = this.want; this.place(1 - exp(-W.rate * dt)); this.mat.emissive.setScalar(this.flash * 0.5);
    for (const c of this.claws) {
      const s = c.side, S = this.out(s * 0.22, -0.04, 0.14, _a).clone();
      if (c.guard) { this.out(s * 0.34, -0.06, 0.62, c.to); c.to.y = max(c.to.y, this.at.y + 0.05); c.way.set(-s * 0.4, 0, 1).applyAxisAngle(UP, this.face).normalize(); }
      const k = 1 - exp(-c.w * dt); c.tip.lerp(c.to, k); c.dir.lerp(c.way, k).normalize(); c.wrist.copy(c.tip).addScaledVector(c.dir, -c.long);
      _b.subVectors(c.wrist, S); let d = _b.length(); if (d > UPPER + FORE - 0.002) { _b.multiplyScalar((UPPER + FORE - 0.002) / d); c.wrist.copy(S).add(_b); c.tip.copy(c.wrist).addScaledVector(c.dir, c.long); d = UPPER + FORE - 0.002; }
      const a = (UPPER ** 2 - FORE ** 2 + d * d) / (2 * d || 1), h = sqrt(max(0, UPPER ** 2 - a * a)); c.elbow.copy(S).addScaledVector(_b.normalize(), a); _c.copy(UP).addScaledVector(_b, -_b.y).normalize(); c.elbow.addScaledVector(_c, h);
      const bone = (m, p, q, r) => { m.position.lerpVectors(p, q, 0.5); m.scale.set(r, r, p.distanceTo(q) / 2 + r * 0.3); m.lookAt(q); }; bone(c.arm[0], S, c.elbow, 0.05); bone(c.arm[1], c.elbow, c.wrist, 0.045); bone(c.arm[2], c.wrist, c.tip, c.long * 0.17);
    }
    this.legs.forEach((l, i) => {
      if (l.to) { l.foot.copy(l.to); l.k = 1; l.down = true; }
      if (l.k >= 1 && !l.to) { const g = this.home(l, _a); if (g.distanceTo(l.foot) > 0.10 && this.legs.every((o, j) => j === i || o.k >= 1 || (j % 2 === i % 2) !== ((j < 2) === (i < 2)))) { l.from.copy(l.foot); l.k = 0; l.down = false; } }
      if (l.k < 1) { l.k = min(1, l.k + dt / 0.16); this.home(l, l.goal); l.foot.lerpVectors(l.from, l.goal, smooth(0, 1, l.k)); l.foot.y += 0.08 * sin(Math.PI * l.k); if (l.k >= 1) { l.foot.copy(l.goal); l.down = true; this.onStep?.(i, l.foot); } }
      const h = this.out(l.side * 0.28, -0.04, l.fore * 0.06, _a); l.mesh.position.lerpVectors(h, l.foot, 0.5); l.mesh.scale.z = h.distanceTo(l.foot) / 2; l.mesh.lookAt(l.foot); this.points[11 + i].p.copy(l.foot).lerp(h, 0.35);
    });
    [[0, 0], [0.2, 0], [-0.2, 0], [0, 0.12], [0, -0.12]].forEach(([x, z], i) => this.out(x, 0, z, this.points[i].p));
    this.claws.forEach((c, i) => { const o = 5 + i * 3; this.points[o].p.lerpVectors(c.wrist, c.tip, 0.3); this.points[o + 1].p.lerpVectors(c.wrist, c.tip, 0.8); this.points[o + 2].p.copy(c.elbow); });
    [[0.13, 0.12, 0.0], [-0.13, 0.12, 0.0], [0, 0.12, -0.10]].forEach(([x, y, z], i) => { this.out(x, y, z, this.seats[i].at); this.seats[i].up.set(x, 0.4, z).normalize().applyQuaternion(this.shellQ); });
  }
}
