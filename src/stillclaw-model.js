// The Stillclaw's body, awake: how it stands, walks, strikes and feels. It is drawn by stillclaw-skin.js; its fight is stillclaw.js.
//
// What the fight sets, and the body follows (eased in `update`):
//   at (Vector3: the ground under its middle), face (rad, as rotation.y goes: it looks along (sin, cos)); set them straight, they are not eased
//   want { high (m its middle stands over the ground), pitch (nose down +), roll (its left side down +), lids 0..1 open (to 1.5: wide), brows 0..1 angry, mouth 0..1 open, growl 0..1 shaking, look (Vector3; null: the jelly), cracks 0..1 (the light in its seams), rate (1/s),
//     tipped -1..1 (over on its back, its legs in the air: over its left side +), split 0..1 (the seam round its shell opening), lift 0..1 (the shell swung up off it, from the back), dim 0..1 (its light and its will gone) }
//   claws [big (its left), small]: { to (Vector3: where the tip of it is to be), way (unit Vector3: the way it points), open 0..1, w (how hard it is driven, 1/s: 7 easy .. 60 a blow), hot 0..1 (lit before it hits), guard (true: it holds itself in front, `to` and `way` are its own business) }
//   legs[i].to (Vector3 or null: the fight carries that foot itself, and it is exactly there; null again and it walks on from there), legs[i].hot 0..1
//   flash 0..1 (hurt; it fades by itself, and the whole of it winces)
// What it gives back: claws[i].tip, .wrist, .elbow (where they are, Vector3); legs [4] { foot (Vector3), down (true: planted) }, and onStep(i, foot) as one is put down;
//   seats [3] { at (Vector3), up (Vector3) } on its back, where the jellies it wears sit; points: [{ p (Vector3), r }] the round lumps its body is made of, for what hits it and what it stops
//   small: the soft pale crab inside it: { at, face, show 0..1 (how big it has got: 0 is not there), want { look, tall 0..1 (how high it stands), lids } }. It walks by being moved, like the big one
//
// Nothing here is played back: every part hangs on a spring or a joint, and what one part does the others feel. A claw's swing throws the shell the other way (`shove`), a foot put down jolts it, its eyes and feelers lag behind
// it. Springs are solved exactly for any step, so it moves alike at 24, 30 and 60 frames a second.
import * as THREE from 'three';
import { smooth } from './jungle-land.js';
import { ARM, BACK, BROW, DOOR, EYEBALL, HORN, LEG, LID, PALP, STALK, Shade, UNDER, stillclawMesh } from './stillclaw-skin.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { sin, cos, exp, min, max, sqrt, abs, hypot, PI } = Math, clamp = (x, a = 0, b = 1) => max(a, min(b, x)), mix = (a, b, k) => a + (b - a) * k;
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _x = V(), _y = V(), _z = V(), _t = V(), _u = V(), UP = V(0, 1, 0), _q = new THREE.Quaternion(), _r = new THREE.Euler();
export const SIZE = 1.4;       // how big it is awake, to the size it was made at
const ARMS = [0.30, 0.20], HAND = [0.43, 0.36], LEGS = [0.27, 0.245, 0.165], GRIP = [0.22, 0.13, 0.125];
// the legs folded up over its back: hip, knee, ankle, end, from its middle (its left ones; mirrored for the right); and where they go to be out of the way of its shell
const FOLD = [[[0.22, -0.025, -0.13], [0.335, 0.145, -0.235], [0.275, 0.228, -0.145], [0.21, 0.185, -0.045]], [[0.135, -0.02, -0.185], [0.175, 0.17, -0.315], [0.115, 0.25, -0.245], [0.072, 0.21, -0.155]]];
const SPREAD = [[[0.22, -0.025, -0.13], [0.42, 0.05, -0.24], [0.52, -0.04, -0.28], [0.60, -0.14, -0.30]], [[0.135, -0.02, -0.185], [0.28, 0.03, -0.36], [0.35, -0.06, -0.44], [0.40, -0.16, -0.50]]];
// a value on a spring: `w` how stiff (rad/s), `z` how damped (1: no overshoot). Solved exactly, whatever dt is
class Spring {
  constructor(x = 0) { this.x = x; this.v = 0; }
  to(g, w, z, dt) {
    const y = this.x - g; z = min(z, 0.999); const wd = w * sqrt(1 - z * z), e = exp(-z * w * dt), c = cos(wd * dt), s = sin(wd * dt) / wd;
    this.x = g + e * (y * c + (this.v + z * w * y) * s); this.v = e * (this.v * c - (z * w * this.v + w * w * y) * s); return this.x;
  }
  set(x) { this.x = x; this.v = 0; }
}
const noise1 = (t, k) => (sin(t * 1.0 + k) + sin(t * 1.73 + k * 2.1) + sin(t * 2.91 + k * 3.7)) / 3;      // a slow restlessness, -1..1

class Crab {
  constructor(shore, size, name) {
    this.shore = shore; this.size = size; const H = this.holder = new THREE.Group(); H.name = name; H.visible = false; shore.scene.add(H);
    this.skin = stillclawMesh(shore, name); H.add(this.skin.mesh); this.shade = new Shade(shore, 2.4 * size); H.add(this.shade.mesh);
    this.at = V(); this.face = 0; this.flash = 0; this.t = 0; this.big = 1; this.onStep = null; this.jelly = shore.uniforms.uJ.value;
    this.want = {}; this.now = { high: 0.26, pitch: 0, roll: 0, lids: 1, brows: 0, mouth: 0, growl: 0, cracks: 0, tipped: 0, split: 0, lift: 0, dim: 0 };
    const S = () => new Spring(); this.sway = { x: S(), y: S(), z: S() }; this.tilt = { pitch: S(), roll: S(), yaw: S() }; this.lidUp = S(); this.wince = S(); this.blink = 0; this.dart = V(); this.dartT = 0;
    this.stalks = [0, 1].map(() => ({ x: S(), z: S() })); this.horns = [0, 1].map(() => ({ x: S(), z: S() })); this.jaw = [S(), S()]; this.old = V(); this.go = V(); this.was = V(); this.wasFace = 0; this.shellQ = new THREE.Quaternion(); this.lidQ = new THREE.Quaternion(); this.mid = V(); this.lidAt = V(); this.right = V(1, 0, 0); this.up = V(0, 1, 0); this.ahead = V(0, 0, 1);
    this.claws = HAND.map((long, i) => ({ side: i ? -1 : 1, i, long: long * size, to: V(), way: V(0, 0, 1), open: 0.3, w: 7, hot: 0, guard: true, stuck: false, blow(to, way, secs) { this.guard = false; this.to.copy(to); this.way.copy(way); this.w = 45; this.stuck = true; }, free() { this.stuck = false; }, tip: V(), wrist: V(), elbow: V(), dir: V(0, 0, 1), was: V(), v: V(), thumb: new Spring(0.35), snip: 0, lit: 0 }));
    this.legs = [0, 1, 2, 3].map((i) => ({ side: i < 2 ? 1 : -1, fore: i % 2 ? -1 : 1, foot: V(), from: V(), goal: V(), at: V(), k: 1, long: 0.16, down: true, hot: 0, lit: 0, to: null }));
    this.settle();
  }
  settle() { Object.assign(this.want, { high: 0.26, pitch: 0, roll: 0, lids: 1, brows: 0.25, mouth: 0, growl: 0, look: null, cracks: 0, split: 0, lift: 0, tipped: 0, dim: 0, rate: 6, threat: 0, crouch: 0, roar: 0, still: 0 }); for (const c of this.claws) Object.assign(c, { guard: true, open: 0.3, w: 7, hot: 0 }); for (const l of this.legs) { l.hot = 0; } }
  // set down where it is, at rest at once
  stand() { this.was.copy(this.at); this.wasFace = this.face; this.go.set(0, 0, 0); for (const s of [...Object.values(this.sway), ...Object.values(this.tilt), this.lidUp, this.wince]) s.set(0); for (const q in this.now) this.now[q] = this.want[q]; this.frame(0); for (const l of this.legs) { this.home(l, l.foot); l.k = 1; l.down = true; l.at.copy(l.foot); } for (const c of this.claws) { this.guard(c); c.tip.copy(c.to); c.was.copy(c.to); c.dir.copy(c.way); c.v.set(0, 0, 0); c.hold?.set(0, 0, 0); c.primed = false; } }

  // a point of its own (x its left, y up, z ahead, m) out in the world; `shell`: of the shell on its back, which can come off
  out(x, y, z, o, shell = false) { const s = this.size * this.big; o.set(x * s, y * s, z * s); return shell ? o.applyQuaternion(this.lidQ).add(this.lidAt) : o.applyQuaternion(this.shellQ).add(this.mid); }
  turnOut(x, y, z, o, shell = false) { return o.set(x, y, z).applyQuaternion(shell ? this.lidQ : this.shellQ); }
  // where a foot stands when it is not going anywhere: nearer in the higher it stands
  home(l, o) {
    const n = this.now, h = n.high - 0.2, reach = min(0.70, 0.30 + 0.92 * sqrt(max(0.01, 0.25 - h * h))), x = l.side * reach * this.size, z = l.fore * (0.255 + 0.02 * l.side) * this.size, s = sin(this.face), c = cos(this.face); o.set(this.at.x + c * x + s * z, 0, this.at.z - s * x + c * z); o.y = this.shore.land.at(o.x, o.z); return o;
  }
  // a push on its body, as a claw thrown the other way gives it: dv (m/s) at p
  shove(dv, p, k) {
    _t.copy(dv).applyQuaternion(_q.copy(this.shellQ).invert()); _u.copy(p).sub(this.mid).applyQuaternion(_q); const { sway, tilt } = this;
    sway.x.v -= _t.x * k * 0.05; sway.y.v -= _t.y * k * 0.055; sway.z.v -= _t.z * k * 0.06; tilt.pitch.v -= (_u.y * _t.z - _u.z * _t.y) * k * -0.42; tilt.roll.v += (_u.x * _t.y - _u.y * _t.x) * k * 0.42; tilt.yaw.v -= (_u.z * _t.x - _u.x * _t.z) * k * 0.30;
  }
  // it comes down out of the air, `power` 0..1; and it is thrown `dir`'s way (unit Vector3)
  land(power) { this.sway.y.v -= 0.4 * power; }
  jolt(dir, power) { this.shove(_e.copy(dir).multiplyScalar(-power * 4), this.mid, 1); }
  guard(c) {
    const s = c.side, t = this.t, n = this.now, tip = abs(n.tipped), i = c.i, slow = i ? 1.5 : 0.95, J = this.looks, near = J ? clamp(1.4 - hypot(J.x - this.at.x, J.z - this.at.z)) : 0;
    // held before it, never quite still: the big one low and heavy, the small one higher, feeling the air; both a little toward what it is watching
    const turn = J ? clamp(this.bearing, -0.7, 0.7) * 0.10 : 0, x = s * (i ? 0.33 : 0.36) + turn + 0.012 * noise1(t * slow, i * 4) - s * 0.05 * near, y = (i ? -0.02 : -0.085) + 0.014 * noise1(t * slow + 2, i * 5 + 1) + (i ? 0.03 : 0.015) * near, z = (i ? 0.62 : 0.70) + 0.016 * noise1(t * slow * 0.8, i * 3 + 2) - 0.05 * near;
    if (tip < 0.01) { this.out(x, y, z, c.to); c.to.y = max(c.to.y, this.shore.land.at(c.to.x, c.to.z) + 0.05 * this.size); }
    else { const f = t * 7 + i * 2; _d.set(mix(x, s * (0.62 + 0.05 * sin(f)), tip), mix(y, -0.24 + 0.10 * sin(f * 0.9 + 1), tip), mix(z, 0.42 + 0.10 * cos(f), tip)); this.out(_d.x, _d.y, _d.z, c.to); }
    c.way.set(-s * (0.52 - 0.1 * near) + turn * 1.5 + 0.05 * noise1(t * slow, 9 + i), -0.10 + 0.05 * noise1(t * slow, 5 + i) - 0.5 * tip, 1).normalize().applyQuaternion(this.shellQ);
    if (c.guard) { c.snip -= this.dt || 0; if (c.snip < -(i ? 1.4 : 3.2)) { c.snip = 0.42; } }
  }
  // its shell and the way it all lies
  frame(dt) {
    const { now: n, sway, tilt, size } = this, tip = abs(n.tipped), g = this.t, k = n.growl * (1 - n.dim), breath = 0.5 + 0.5 * sin(g * 1.55 - 0.6 * sin(g * 1.55));
    const high = mix(n.high, 0.185, smooth(0.35, 1, tip)) + 0.16 * sin(PI * tip) * (tip < 1 ? 1 : 0) + 0.005 * breath * (1 - n.dim), j = this.shake = k * 0.0035;
    _r.set(n.pitch + tilt.pitch.x + k * 0.010 * sin(g * 113), this.face + tilt.yaw.x + k * 0.006 * sin(g * 97), -(n.roll + tilt.roll.x) - n.tipped * 2.86 + k * 0.010 * sin(g * 131 + 1), 'YXZ'); this.shellQ.setFromEuler(_r);
    this.mid.set(sway.x.x + j * sin(g * 127), 0, sway.z.x).applyAxisAngle(UP, this.face); this.mid.x += this.at.x; this.mid.z += this.at.z; this.mid.y = this.at.y + (high + sway.y.x + j * sin(g * 149 + 2)) * size * mix(0.4, 1, this.big);
    this.right.set(1, 0, 0).applyQuaternion(this.shellQ); this.up.set(0, 1, 0).applyQuaternion(this.shellQ); this.ahead.set(0, 0, 1).applyQuaternion(this.shellQ);
    // the shell on its back: it rides up a little with every breath, rattles when it growls, and at the end swings up from behind
    const l = n.lift, open = 0.0025 * breath + 0.011 * n.split + this.lidUp.x + k * 0.0045 * (0.5 + 0.5 * sin(g * 118)); this.lidQ.copy(this.shellQ).multiply(_q.setFromAxisAngle(_x.set(1, 0, 0), 0.02 * n.split + 0.95 * l + k * 0.012 * sin(g * 104)));
    this.lidAt.set(0, open, 0); _d.set(0, -0.02, 0.20); this.lidAt.add(_d); _d.multiplyScalar(-1).applyQuaternion(_q); this.lidAt.add(_d).multiplyScalar(size * this.big).applyQuaternion(this.shellQ).add(this.mid);
  }

  // a piece at p, lying out along z with y toward `up`
  put(row, p, z, up, hot = 0) { _z.copy(z).normalize(); _x.crossVectors(up, _z); if (_x.lengthSq() < 1e-8) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x); this.lay(row, p, _x, _y, _z, hot); }
  lay(row, p, x, y, z, hot = 0) { const m = this.skin.bones, o = row * 16, s = this.size * this.big; m[o] = x.x * s; m[o + 1] = y.x * s; m[o + 2] = z.x * s; m[o + 3] = p.x; m[o + 4] = x.y * s; m[o + 5] = y.y * s; m[o + 6] = z.y * s; m[o + 7] = p.y; m[o + 8] = x.z * s; m[o + 9] = y.z * s; m[o + 10] = z.z * s; m[o + 11] = p.z; m[o + 12] = hot; }
  // two bones of a and b from S to W, bent toward `hint`: where the joint between them is
  bend(S, W, a, b, hint, o) { _d.subVectors(W, S); let d = _d.length() || 1e-5; const most = (a + b) * 0.998; if (d > most) { _d.multiplyScalar(most / d); W.copy(S).add(_d); d = most; } const u = (a * a - b * b + d * d) / (2 * d), h = sqrt(max(0, a * a - u * u)); _d.multiplyScalar(1 / d); _e.copy(hint).addScaledVector(_d, -hint.dot(_d)); if (_e.lengthSq() < 1e-6) _e.copy(UP); return o.copy(S).addScaledVector(_d, u).addScaledVector(_e.normalize(), h); }

  update(dt) {
    if (!this.holder.visible) return; this.dt = dt; this.t += dt; const W = this.want, n = this.now, { size, sway, tilt, skin } = this, U = skin.uniforms, live = 1 - n.dim, k = 1 - exp(-W.rate * dt), quick = 1 - exp(-14 * dt);
    for (const q of ['high', 'pitch', 'roll', 'mouth', 'cracks', 'dim']) n[q] += (W[q] - n[q]) * k; for (const q of ['lids', 'brows', 'growl']) n[q] += (W[q] - n[q]) * quick; n.tipped = W.tipped; n.split = W.split; n.lift = W.lift;      // (the last three are timed by whoever sets them)
    const J = this.looks = W.look || this.jelly; _a.subVectors(J, this.at); this.bearing = Math.atan2(_a.x * cos(this.face) - _a.z * sin(this.face), _a.x * sin(this.face) + _a.z * cos(this.face));

    // it is thrown back by its own starts and stops, a little, and leans into them
    if (dt > 0) {
      _b.subVectors(this.at, this.was).multiplyScalar(1 / dt); if (_b.length() > 4 * size) _b.setLength(4 * size); this.old.copy(this.go); this.go.lerp(_b, 1 - exp(-30 * dt)); _c.subVectors(this.go, this.old).multiplyScalar(1 / size); _c.applyAxisAngle(UP, -this.face); sway.x.v -= _c.x * 0.20; sway.z.v -= _c.z * 0.20; tilt.roll.v -= _c.x * 1.1; tilt.pitch.v += _c.z * 1.1 * -1;
    }
    const spun = Math.atan2(sin(this.face - this.wasFace), cos(this.face - this.wasFace)), moved = (this.step ||= V()).subVectors(this.at, this.was);
    if (this.flash > 0.95 && !this.hurt) { this.hurt = true; this.wince.v += 9; this.sway.y.v -= 0.22; this.lidUp.v += 0.12; this.tilt.pitch.v -= 0.5; } if (this.flash < 0.5) this.hurt = false; this.flash = max(0, this.flash - dt * 5); this.wince.to(0, 11, 0.7, dt);
    // its weight goes over the feet that are down
    let fx = 0, fz = 0, down = 0; for (const l of this.legs) if (l.down) { fx += l.foot.x - this.at.x; fz += l.foot.z - this.at.z; down++; } if (down) { fx /= down; fz /= down; } const s = sin(this.face), c = cos(this.face), tip = abs(n.tipped), px = clamp((fx * c - fz * s) / size, -0.3, 0.3) * 0.16, pz = clamp((fx * s + fz * c) / size, -0.3, 0.3) * 0.16;
    sway.x.to(px * (1 - tip) + 0.004 * noise1(this.t * 0.8, 1), 13, 0.55, dt); sway.y.to(0, 15, 0.42, dt); sway.z.to(pz * (1 - tip) + 0.004 * noise1(this.t * 0.7, 6), 13, 0.55, dt); this.lidUp.to(0, 30, 0.3, dt);
    tilt.pitch.to(0.012 * noise1(this.t * 0.9, 3), 12, 0.42, dt); tilt.roll.to(px * -0.5 + 0.02 * sin(this.t * 6.5) * tip, 12, 0.40, dt); tilt.yaw.to(0.02 * noise1(this.t * 0.6, 8), 12, 0.5, dt);
    for (const q of [sway.x, sway.y, sway.z]) q.x = clamp(q.x, -0.09, 0.09); for (const q of [tilt.pitch, tilt.roll, tilt.yaw]) q.x = clamp(q.x, -0.30, 0.30);
    this.frame(dt);

    // --- its claws
    for (const q of this.claws) this.arm(q, dt, moved, spun); this.was.copy(this.at); this.wasFace = this.face;
    for (let i = 0; i < 4; i++) this.leg(this.legs[i], i, dt);
    this.back(dt); this.head(dt, live);
    // --- and out to be drawn
    this.lay(LID, this.lidAt, _a.set(1, 0, 0).applyQuaternion(this.lidQ), _b.set(0, 1, 0).applyQuaternion(this.lidQ), _c.set(0, 0, 1).applyQuaternion(this.lidQ)); this.lay(UNDER, this.mid, this.right, this.up, this.ahead);
    U.uShell.value.set(this.mid.x, this.mid.y, this.mid.z, 0.72 * (1 - tip) * (1 - n.lift)); U.uShellX.value.copy(this.right).multiplyScalar(1 / (size * this.big + 1e-4)); U.uShellZ.value.copy(this.ahead).multiplyScalar(1 / (size * this.big + 1e-4)); U.uFlare.value = this.flash; U.uDim.value = n.dim; U.uCracks.value = n.cracks; U.uSplit.value = n.split * (1 - 0.8 * n.lift); skin.moved();
    const near = (y) => clamp(1 - (y - this.at.y) / (0.42 * size)), S = this.shade; S.mesh.position.set(this.at.x, 0, this.at.z); S.x.value.copy(this.right); S.spots[0].set(this.mid.x, this.mid.z, 0.50 * size * this.big, 0.92 * (0.35 + 0.65 * near(this.mid.y))); S.spots[1].set(this.mid.x + this.right.x * 0.2 * size, this.mid.z + this.right.z * 0.2 * size, 0.30 * size * this.big, 0.4 * near(this.mid.y)); S.spots[2].set(this.mid.x - this.right.x * 0.2 * size, this.mid.z - this.right.z * 0.2 * size, 0.30 * size * this.big, 0.4 * near(this.mid.y));
    this.claws.forEach((q, i) => { const r = (i ? 0.075 : 0.095) * size * this.big, B = S.bars, o = i * 4, d = (p) => 0.85 * near(p.y) ** 2; B[o].set(q.elbow.x, q.elbow.z, r * 1.1, 0.5 * d(q.elbow)); B[o + 1].set(q.wrist.x, q.wrist.z, r, d(q.wrist)); B[o + 2].set(q.wrist.x, q.wrist.z, r, d(q.wrist)); B[o + 3].set(q.tip.x, q.tip.z, r * 0.8, d(q.tip)); });
    this.legs.forEach((l, i) => { const B = S.bars, o = 8 + i * 2, h = near(l.foot.y); B[o].set(l.foot.x, l.foot.z, 0.035 * size * this.big, 0.85 * h * h); B[o + 1].set(l.knee.x, l.knee.z, 0.075 * size * this.big, 0.30); });
  }

  arm(c, dt, moved, spun) {
    const s = c.side, z = this.size * this.big, S = this.out(s * 0.205, -0.042, 0.130, _a); this.S ||= [V(), V()]; const from = this.S[c.i].copy(S);
    // (it goes with the body, whatever it is on its way to; only a blow does not)
    const ride = c.w < 18 ? 1 : 0; if (ride) for (const p of [c.tip, c.wrist]) { p.add(moved); if (spun) p.sub(this.at).applyAxisAngle(UP, spun).add(this.at); } if (ride && spun) c.dir.applyAxisAngle(UP, spun);
    if (c.guard) this.guard(c); const k = 1 - exp(-c.w * dt), kd = 1 - exp(-c.w * 0.8 * dt); _t.subVectors(c.to, c.tip); c.tip.addScaledVector(_t, k);
    // (its hand comes round behind its wrist: it points a little back along the way it is going)
    c.dir.lerp(_b.copy(c.way).addScaledVector(c.v, c.w < 18 ? -0.10 / this.size : 0).normalize(), kd); if (c.dir.lengthSq() < 1e-4) c.dir.copy(c.way); c.dir.normalize();
    c.wrist.copy(c.tip).addScaledVector(c.dir, -c.long * this.big); 
    // (its shoulder only turns so far: its wrist stays before its shell, and never goes by its own shoulder)
    const far = _t.subVectors(c.wrist, from).dot(this.ahead) / z; c.wrist.addScaledVector(this.ahead, (0.08 + 0.03 * Math.log(1 + exp((far - 0.08) / 0.03)) - far) * z);
    // its elbow is held up and out; and where the arm itself lies that way it stays on the side it was on, so it never snaps over
    const hint = c.hold ||= V(), line = _c.subVectors(c.wrist, from).normalize(); _t.copy(this.up).addScaledVector(this.right, s * 0.75).addScaledVector(this.ahead, -0.25); _t.addScaledVector(line, -_t.dot(line)); if (ride && spun) hint.applyAxisAngle(UP, spun);
    hint.lerp(_t, dt > 0 && hint.lengthSq() > 0 ? 1 - exp(-11 * dt) : 1).addScaledVector(line, -hint.dot(line)); if (hint.lengthSq() < 0.01) hint.copy(_t); if (hint.lengthSq() > 1) hint.normalize(); _t.copy(hint);
    this.bend(from, c.wrist, ARMS[0] * z, ARMS[1] * z, _t, c.elbow); const flat = (c.flat ||= V()).subVectors(c.wrist, from).cross(hint).negate();      // (which way is across its arm: the arm bends about this)
    c.tip.copy(c.wrist).addScaledVector(c.dir, c.long * this.big);
    // what it is doing throws the rest of it the other way: the big one the more
    if (dt > 0) { _b.subVectors(c.tip, c.was).multiplyScalar(1 / dt); if (_b.length() > 7) _b.setLength(7); _c.subVectors(_b, c.v); c.v.copy(_b); if (c.primed) this.shove(_c, c.tip, (c.i ? 0.55 : 1) / this.size * this.big); c.primed = true; if (_c.length() > 2.5 && _b.length() < 1.2) c.thumb.v -= 9; } c.was.copy(c.tip);
    c.snip = max(-9, c.snip); const snap = c.guard && c.snip > 0 ? sin(PI * 2 * min(1, (0.42 - c.snip) / 0.21)) : 0, live = 1 - this.now.dim, open = c.guard ? 0.34 + 0.10 * noise1(this.t * 1.2, c.i * 7) + 0.22 * snap * live : 0.05 + 0.85 * c.open; const a = c.thumb.to(open, 26, 0.42, dt), op = max(0.0, a);
    c.lit += (c.hot - c.lit) * (1 - exp(-20 * dt)); const hot = c.lit, row = ARM + c.i * 4;
    this.put(row, from, _b.subVectors(c.elbow, from), _c.crossVectors(_b, flat), hot * 0.25); this.put(row + 1, c.elbow, _b.subVectors(c.wrist, c.elbow), _c.crossVectors(_b, flat), hot * 0.5);
    // the hand, its thumb up and inward
    const top = _c.copy(this.up).addScaledVector(this.right, -s * 0.72); this.put(row + 2, c.wrist, c.dir, top, hot); const long = c.long * this.big, bulk = c.i ? 0.92 : 1.15; _t.copy(c.wrist).addScaledVector(_z, 0.43 * long).addScaledVector(_y, 0.120 * bulk * long); _u.copy(_x); _e.copy(_z).multiplyScalar(cos(op)).addScaledVector(_y, sin(op)); _d.copy(_y).multiplyScalar(cos(op)).addScaledVector(_z, -sin(op)); this.lay(row + 3, _t, _u, _d, _e, hot);
  }

  leg(l, i, dt) {
    const { size } = this, z = size * this.big, tip = smooth(0.12, 0.7, abs(this.now.tipped)), land = this.shore.land, others = this.legs, was = l.down;
    const v = this.go, speed = hypot(v.x, v.z) / size;
    if (l.to) { l.k = 1; l.foot.copy(l.to); l.down = l.foot.y < land.at(l.foot.x, l.foot.z) + 0.012; if (l.down && !was) this.landed(l, i); }
    else {
      if (l.k >= 1) {
        // a foot is lifted when it is left behind, and only with the one across from it, unless it is left so far behind that it must
        const g = this.home(l, _a), off = hypot(g.x - l.foot.x, g.z - l.foot.z) / size, free = others.every((o, j) => j === i || o.k >= 1 || (j % 2 !== i % 2 && o.side !== l.side));
        if (tip < 0.05 && ((off > 0.055 + 0.015 * (i % 3) && free) || off > 0.28)) { l.from.copy(l.foot); l.k = 0; l.down = false; l.long = clamp(0.19 - 0.055 * speed, 0.085, 0.19); }
      }
      if (l.k < 1) {
        l.k = min(1, l.k + dt / l.long); this.home(l, l.goal); const ahead = min(0.13 * size, 0.5 * l.long * speed * size + 0.02 * size * min(1, speed * 4)), q = speed > 0.02 ? ahead / (speed * size) : 0; l.goal.x += v.x * q; l.goal.z += v.z * q; l.goal.y = land.at(l.goal.x, l.goal.z);
        const e = smooth(0, 1, l.k), h = sin(PI * l.k ** 0.8); l.foot.lerpVectors(l.from, l.goal, e); l.foot.y += (0.055 + 0.03 * min(1, speed)) * size * h; if (l.k >= 1) { l.foot.copy(l.goal); l.down = true; this.landed(l, i); }
      }
    }
    // over on its back they run in the air
    const f = l.at.copy(l.foot); if (tip > 0) { const w = this.t * (9 + i) + i * 1.9; this.out(l.side * (0.52 + 0.07 * sin(w)), -0.34 + 0.09 * cos(w * 1.1), l.fore * 0.24 + 0.09 * cos(w), _b); f.lerp(_b, tip); }
    const H = this.out(l.side * 0.265, -0.044, l.fore * 0.055, _a), hip = (l.hip ||= V()).copy(H), A = (l.ankle ||= V()), up = _c.copy(this.up).lerp(UP, 1 - tip).normalize(); _b.subVectors(hip, f); _b.addScaledVector(up, -_b.dot(up)); const flat = _b.length() || 1e-4;
    A.copy(f).addScaledVector(_b, 0.045 * z / flat).addScaledVector(up, 0.155 * z); this.bend(hip, A, LEGS[0] * z, LEGS[1] * z, _t.copy(up).addScaledVector(_b, -0.22 / flat), l.knee ||= V());
    l.lit += (l.hot - l.lit) * (1 - exp(-20 * dt)); const row = LEG + i * 3, top = _u.copy(up).addScaledVector(_b, -0.3 / flat), h = l.lit; this.put(row, hip, _d.subVectors(l.knee, hip), top, h * 0.3); this.put(row + 1, l.knee, _d.subVectors(A, l.knee), top, h * 0.6); this.put(row + 2, A, _d.subVectors(f, A).addScaledVector(up, -0.006 * z), _e.copy(_b).multiplyScalar(-1 / flat).addScaledVector(up, 0.2), h);
  }
  landed(l, i) { const x = l.side; this.sway.y.v -= 0.035; this.tilt.roll.v += x * 0.10; this.tilt.pitch.v += l.fore * 0.07; this.onStep?.(i, l.foot); }

  // the four legs folded over its back, that hold what it wears: they shift their grip, clench when it is hurt, and let go at the end
  back(dt) {
    const n = this.now, go = smooth(0, 0.45, n.lift), t = this.t, w = clamp(this.wince.x, -0.5, 1), tip = abs(n.tipped);
    for (let i = 0; i < 4; i++) {
      const s = i < 2 ? 1 : -1, F = FOLD[i % 2], G = SPREAD[i % 2], J = (this.folds ||= Array.from({ length: 4 }, () => [V(), V(), V(), V()]))[i], tap = max(0, sin(t * 0.7 + i * 1.7) - 0.93) * 9 * sin(t * 13);
      this.out(s * F[0][0], F[0][1], F[0][2], J[0]);
      for (let q = 0; q < 3; q++) {
        // each length of it as it lies, or as it has let go: over the top from one to the other, and restless
        const free = (q + 1) / 3, d = (k) => mix(F[q + 1][k] - F[q][k], G[q + 1][k] - G[q][k], go), over = sin(PI * go) * 0.10;
        this.turnOut(s * (d(0) + over * 0.5) + s * free * (0.008 * noise1(t * 1.1, i * 3 + q) - 0.03 * w + 0.05 * tip * sin(t * 8 + i)), d(1) + over + free * (0.007 * noise1(t * 1.3, i * 5 + q) - 0.025 * w + 0.012 * tap * (q === 2 ? 1 : 0) - 0.03 * this.sway.y.v), d(2) + free * 0.006 * noise1(t, i + q * 2), _b).setLength(GRIP[q] * this.size * this.big);
        J[q + 1].copy(J[q]).add(_b); this.put(BACK + i * 3 + q, J[q], _b, _c.copy(this.right).multiplyScalar(s).addScaledVector(this.ahead, -0.8));
      }
    }
  }

  // its face
  head(dt, live) {
    const n = this.now, t = this.t, w = clamp(this.wince.x, 0, 1), J = this.looks, tip = abs(n.tipped);
    this.blink -= dt; if (this.blink < -2.6 - 2 * sin(t * 3.1)) this.blink = 0.16; const shut = max(this.blink > 0 ? sin(PI * this.blink / 0.16) : 0, w * 1.2), lids = clamp(n.lids * (1 - shut) * (0.3 + 0.7 * live), 0, 1.6);
    // (its gaze is never quite still: every so often it jumps to a spot beside the one before)
    this.dartT -= dt; if (this.dartT < 0) { this.dartT = 0.35 + 0.9 * abs(sin(t * 7.7)); this.dart.set(sin(t * 91), sin(t * 57) * 0.6, sin(t * 73)).multiplyScalar(0.035 * this.size); }
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, base = this.out(s * 0.102, -0.004, 0.185, _a, true), st = this.stalks[i];
      // the way to what it watches, from here, in its shell's own frame: the stalk leans toward it, behind time
      _b.subVectors(J, base).add(this.dart); const far = _b.length() || 1; _b.multiplyScalar(1 / far); (this.sees ||= [V(), V()])[i].copy(_b); _c.copy(_b).applyQuaternion(_q.copy(this.lidQ).invert());
      const up = 0.25 + 0.75 * clamp(n.lids * 1.3) * live, x = st.x.to(clamp(_c.x, -0.8, 0.8) * 0.30 + s * 0.06 + 0.05 * noise1(t * 1.3, i * 9), 15 - i * 2, 0.38, dt) - clamp((this.sway.x.v + this.tilt.roll.v * -0.1) * 0.25, -0.25, 0.25), z = st.z.to(mix(1.5, 0.42 + 0.16 * clamp(_c.z, -1, 1) - 0.12 * n.brows, up) + 0.05 * noise1(t, i * 5 + 3) + 1.3 * w, 16 - i * 2, 0.42, dt) - clamp(this.sway.z.v * 0.25, -0.25, 0.25);
      const dir = this.turnOut(x, mix(0.32, 1, up) - 0.35 * w, z, _t, true).normalize(), z0 = this.size * this.big; this.put(STALK + i, base, dir, this.turnOut(0, 0.3, -1, _u, true));
      const e = (this.eyes ||= [V(), V()])[i].copy(base).addScaledVector(dir, 0.090 * z0), g = _d.copy(this.sees[i]), out = this.turnOut(s * 0.25, 0.1, 1, _u, true).normalize(); if (g.dot(out) < 0.15) g.addScaledVector(out, 0.15 - g.dot(out)); g.normalize(); g.lerp(out, 0.15 + 0.6 * n.dim).normalize();
      this.put(EYEBALL + i, e, g, dir);
      // its lid: over the top of the eye, from behind; angry, both slant down to the middle
      const X = _u.crossVectors(dir, g).normalize(), Y = _a.crossVectors(g, X).normalize(), down = mix(1.32, -0.28, lids) + 0.22 * n.brows, slant = s * (0.50 * n.brows - 0.18 * n.dim); _b.copy(Y).multiplyScalar(cos(down)).addScaledVector(g, sin(down)).addScaledVector(X, slant * -1).normalize(); this.put(BROW + i, e, _c.copy(g).multiplyScalar(cos(down)).addScaledVector(Y, -sin(down)), _b);
    }
    // its mouth, always at work: the two doors turn out one after the other, and the palps feel between them
    const chew = (0.5 + 0.5 * sin(t * 2.3)) * (0.35 + 0.65 * smooth(-0.2, 0.6, noise1(t * 0.5, 2))) * live;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, m = this.jaw[i].to(n.mouth + 0.16 * chew * max(0, sin(t * 7.4 + i * PI)) + 0.5 * w + 0.12 * n.growl * sin(t * 90 + i * 2), 24, 0.5, dt), yaw = s * (0.08 + 0.75 * m), at = this.out(s * (0.040 + 0.030 * m), -0.020 - 0.006 * m, 0.207, _a);
      this.put(DOOR + i, at, this.turnOut(sin(yaw), -0.10, cos(yaw), _b), this.up);
      const feel = 0.22 * sin(t * 6.1 + i * 2.4) * chew + 0.3 * m; this.put(PALP + i, this.out(s * (0.040 + 0.012 * m), 0.0, 0.218, _a), this.turnOut(sin(s * (0.10 + 0.8 * m)), -0.15 - feel, 1, _b), this.turnOut(0, 1, -feel, _c));
      const h = this.horns[i], hx = h.x.to(s * 0.35 + 0.35 * noise1(t * 2.6, i * 6) - 0.2 * s * w, 19, 0.22, dt) - clamp(this.tilt.yaw.v * 0.12 + this.sway.x.v * 0.5, -0.5, 0.5), hz = h.z.to(0.25 * noise1(t * 3.1, i * 4 + 1) - 0.9 * w - 0.4 * n.growl, 17, 0.22, dt) - clamp(this.tilt.pitch.v * 0.12 + this.sway.z.v * 0.6, -0.5, 0.5);
      this.put(HORN + i, this.out(s * 0.040, 0.004, 0.232, _a, true), this.turnOut(hx, -hz, 1, _b, true), this.turnOut(0, 1, hz, _c, true));
    }
  }
}

const SMALL = 0.34;            // the crab inside it, to its own size
export class StillclawModel extends Crab {
  constructor(shore) {
    super(shore, SIZE, 'the Stillclaw, awake'); this.small = new Crab(shore, SMALL, 'the crab inside it'); this.small.show = 0; this.small.walk = 0; this.small.skin.uniforms.uSoft.value = 1; this.small.skin.uniforms.uSick.value = 0; Object.assign(this.small.want, { tall: 0.5, lids: 1.45 });
    this.seats = [0, 1, 2].map(() => ({ at: V(), up: V(0, 1, 0) }));
    this.points = [...Array.from({ length: 5 }, () => ({ p: V(), r: 0.13 })), ...this.claws.flatMap((c) => [{ p: V(), r: c.i ? 0.062 : 0.085 }, { p: V(), r: c.i ? 0.042 : 0.058 }, { p: V(), r: 0.055 }]), ...this.legs.map(() => ({ p: V(), r: 0.030 })), ...this.legs.map(() => ({ p: V(), r: 0.022 }))]; this.points[1].r = this.points[2].r = 0.115; this.points[3].r = this.points[4].r = 0.10;
    this.spots();
  }
  reset() { this.settle(); }
  awake() { this.holder.visible = true; this.reset(); this.stand(); this.update(0); }
  sleep() { this.holder.visible = this.small.holder.visible = false; this.small.show = 0; this.flash = 0; }
  update(dt) { super.update(dt); this.spots(); const m = this.small; m.holder.visible = this.holder.visible && m.show > 0.001; if (!m.holder.visible) return void (m.stood = false); m.big = m.show; if (!m.stood) { m.stood = true; const { look, tall = 0.5, lids = 1.45 } = m.want; m.stand(); Object.assign(m.want, { look, tall, lids }); } m.want.high = 0.17 + 0.12 * (m.want.tall ?? 0.5); m.want.brows = 0; m.update(dt); }
  spots() {
    [[0, 0.02, 0.02], [0.215, -0.01, 0.01], [-0.215, -0.01, 0.01], [0, -0.01, 0.12], [0, 0.0, -0.13]].forEach(([x, y, z], i) => this.out(x, y, z, this.points[i].p));
    this.claws.forEach((c, i) => { const o = 5 + i * 3; this.points[o].p.lerpVectors(c.wrist, c.tip, 0.28); this.points[o + 1].p.lerpVectors(c.wrist, c.tip, 0.80); this.points[o + 2].p.copy(c.elbow); });
    this.legs.forEach((l, i) => { if (!l.knee) return; this.points[11 + i].p.lerpVectors(l.knee, l.ankle, 0.55); this.points[15 + i].p.lerpVectors(l.at, l.ankle, 0.35); });
    [[0.150, 0.125, 0.005], [-0.150, 0.125, 0.005], [0, 0.140, -0.125]].forEach(([x, y, z], i) => { this.out(x, y, z, this.seats[i].at, true); this.turnOut(x * 1.4, 0.5, (z - 0.02) * 1.4, this.seats[i].up, true).normalize(); });
  }
}
