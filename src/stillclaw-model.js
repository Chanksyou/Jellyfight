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
import { ARM, BACK, BROW, DOOR, EYEBALL, FANG, HORN, LEG, LID, PALP, STALK, Shade, UNDER, stillclawMesh } from './stillclaw-skin.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { sin, cos, exp, min, max, sqrt, abs, hypot, PI } = Math, clamp = (x, a = 0, b = 1) => max(a, min(b, x)), mix = (a, b, k) => a + (b - a) * k;
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _x = V(), _y = V(), _z = V(), _t = V(), _u = V(), UP = V(0, 1, 0), _q = new THREE.Quaternion(), _r = new THREE.Euler();
export const SIZE = 1.4;       // how big it is awake, to the size it was made at
// how the whole of it answers a claw, at its most: drawn back for a blow (`coil`), and gone after it (`lean`): nose down, its own side forward, that side down (rad); up, ahead (of its size)
const COIL = [-0.20, -0.26, -0.13, 0.035, -0.055], LEAN = [0.19, 0.25, 0.13, -0.050, 0.075];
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
// the same of a point: p (its speed: v) to g
function springTo(p, v, g, w, z, dt) { const wd = w * sqrt(1 - z * z), e = exp(-z * w * dt), c = cos(wd * dt), s = sin(wd * dt) / wd; for (const q of XYZ) { const y = p[q] - g[q], u = v[q]; p[q] = g[q] + e * (y * c + (u + z * w * y) * s); v[q] = e * (u * c - (z * w * u + w * w * y) * s); } }
const XYZ = ['x', 'y', 'z'], bump = (a, b, c, x) => smooth(a, b, x) * (1 - smooth(b, c, x));
const noise1 = (t, k) => (sin(t * 1.0 + k) + sin(t * 1.73 + k * 2.1) + sin(t * 2.91 + k * 3.7)) / 3;      // a slow restlessness, -1..1

class Crab {
  constructor(shore, size, name) {
    this.shore = shore; this.size = size; const H = this.holder = new THREE.Group(); H.name = name; H.visible = false; shore.scene.add(H);
    this.skin = stillclawMesh(shore, name); H.add(this.skin.mesh); this.shade = new Shade(shore, 2.4 * size); H.add(this.shade.mesh);
    this.at = V(); this.face = 0; this.flash = 0; this.t = 0; this.big = 1; this.onStep = null; this.jelly = shore.uniforms.uJ.value;
    this.want = {}; this.now = { high: 0.26, pitch: 0, roll: 0, lids: 1, brows: 0, mouth: 0, growl: 0, cracks: 0, tipped: 0, split: 0, lift: 0, dim: 0, still: 0 };
    const S = () => new Spring(); this.sway = { x: S(), y: S(), z: S() }; this.tilt = { pitch: S(), roll: S(), yaw: S() }; this.lidUp = S(); this.wince = S(); this.splay = S(); this.pose = { high: S(), pitch: S(), roll: S(), threat: S(), crouch: S(), roar: S() }; this.brace = [0, 0, 0, 0, 0, 0]; this.blink = 0; this.dart = V(); this.dartT = 0; this.jerk = [S(), S()]; this.jerkT = 2; this.quiet = 0; this.rush = 0; this.scowl = 0.45;
    this.stalks = [0, 1].map(() => ({ x: S(), z: S() })); this.horns = [0, 1].map(() => ({ x: S(), z: S() })); this.jaw = [S(), S()]; this.old = V(); this.go = V(); this.was = V(); this.wasFace = 0; this.shellQ = new THREE.Quaternion(); this.lidQ = new THREE.Quaternion(); this.mid = V(); this.lidAt = V(); this.right = V(1, 0, 0); this.up = V(0, 1, 0); this.ahead = V(0, 0, 1);
    this.claws = HAND.map((long, i) => {
      const c = { side: i ? -1 : 1, i, long: long * size, to: V(), way: V(0, 0, 1), open: 0.3, w: 7, hot: 0, guard: true, stuck: false, mode: '', tip: V(), wrist: V(), elbow: V(), dir: V(0, 0, 1), spin: V(), v: V(), go: V(), was: V(), hold: V(), flat: V(), S: V(), thumb: new Spring(0.35), snip: 0, lit: 0,
        from: V(), fromWay: V(), goal: V(), goalWay: V(), end: V(), e: 0, secs: 1, lift: 0, past: 0, since: 0, heave: 9, coil: S(), lean: S(), lunge: S(), lean0: 0, lunge0: 0, reach: V(), held: false, fresh: false };
      c.blow = (to, way, secs, o) => this.blow(c, to, way, secs, o); c.free = () => { if (!c.mode) return; if (c.stuck) { c.heave = 0; c.v.set(0, 0, 0); c.spin.set(0, 0, 0); } c.mode = ''; c.stuck = c.held = false; }; return c;
    });
    this.legs = [0, 1, 2, 3].map((i) => ({ side: i < 2 ? 1 : -1, fore: i % 2 ? -1 : 1, foot: V(), from: V(), goal: V(), at: V(), k: 1, long: 0.16, down: true, hot: 0, lit: 0, to: null, load: S(), air: false, n: i }));
    this.settle();
  }
  settle() { Object.assign(this.want, { high: 0.26, pitch: 0, roll: 0, lids: 1, brows: 0.25, mouth: 0, growl: 0, look: null, cracks: 0, split: 0, lift: 0, tipped: 0, dim: 0, rate: 6, threat: 0, crouch: 0, roar: 0, still: 0 }); for (const c of this.claws) Object.assign(c, { guard: c.mode ? null : true, open: 0.3, w: 7, hot: 0 }); for (const l of this.legs) { l.hot = 0; } }
  // set down where it is, at rest at once
  stand() { this.was.copy(this.at); this.wasFace = this.face; this.go.set(0, 0, 0); for (const s of [...Object.values(this.sway), ...Object.values(this.tilt), this.lidUp, this.wince, this.splay]) s.set(0); for (const q in this.pose) this.pose[q].set(this.want[q]); this.spinning = this.rush = this.quiet = this.runs = 0; this.aloft = false; this.vy = 0; for (const q in this.now) this.now[q] = this.want[q]; for (const c of this.claws) { c.mode = ''; c.stuck = c.held = false; c.heave = 9; for (const s of [c.coil, c.lean, c.lunge]) s.set(0); } this.bracing(0); this.frame(0); for (const l of this.legs) { this.home(l, l.foot); l.k = 1; l.down = true; l.air = false; l.load.set(0); l.at.copy(l.foot); } for (const c of this.claws) { this.guard(c); c.tip.copy(c.to); c.was.copy(c.to); c.dir.copy(c.way); c.v.set(0, 0, 0); c.go.set(0, 0, 0); c.spin.set(0, 0, 0); c.hold.set(0, 0, 0); c.primed = false; } }

  // a point of its own (x its left, y up, z ahead, m) out in the world; `shell`: of the shell on its back, which can come off
  out(x, y, z, o, shell = false) { const s = this.size * this.big; o.set(x * s, y * s, z * s); return shell ? o.applyQuaternion(this.lidQ).add(this.lidAt) : o.applyQuaternion(this.shellQ).add(this.mid); }
  turnOut(x, y, z, o, shell = false) { return o.set(x, y, z).applyQuaternion(shell ? this.lidQ : this.shellQ); }
  // where a foot stands when it is not going anywhere: nearer in the higher it stands
  home(l, o) {
    const P = this.pose, h = this.now.high + 0.09 * P.threat.x - 0.2, reach = clamp(0.30 + 0.92 * sqrt(max(0.01, 0.25 - h * h)) - 0.06 * P.crouch.x + this.splay.x, 0.34, 0.72), x = l.side * reach * this.size, z = l.fore * (0.255 + 0.02 * l.side) * this.size, s = sin(this.face), c = cos(this.face); o.set(this.at.x + c * x + s * z, 0, this.at.z - s * x + c * z); o.y = this.shore.land.at(o.x, o.z); return o;
  }
  // a push on its body, as a claw thrown the other way gives it: dv (m/s) at p
  shove(dv, p, k) {
    _t.copy(dv).applyQuaternion(_q.copy(this.shellQ).invert()); _u.copy(p).sub(this.mid).applyQuaternion(_q); const { sway, tilt } = this;
    sway.x.v -= _t.x * k * 0.05; sway.y.v -= _t.y * k * 0.055; sway.z.v -= _t.z * k * 0.06; tilt.pitch.v -= (_u.y * _t.z - _u.z * _t.y) * k * -0.42; tilt.roll.v += (_u.x * _t.y - _u.y * _t.x) * k * 0.42; tilt.yaw.v -= (_u.z * _t.x - _u.x * _t.z) * k * 0.30;
  }
  // it comes down out of the air, `power` 0..1: it drives down into its legs, they splay, its claws whip after it; and it is thrown `dir`'s way (unit Vector3)
  land(power) { this.sway.y.v -= 2.3 * power; this.splay.v += 1.6 * power; this.tilt.pitch.v += 1.3 * power; this.lidUp.v += 0.5 * power; this.rush = 0.3; for (const c of this.claws) if (!c.mode) { c.v.y -= 4.5 * power * this.size; c.v.addScaledVector(this.right, c.side * 1.6 * power * this.size); c.thumb.v -= 9 * power; } for (const l of this.legs) l.load.v += 1.2 * power; }
  jolt(dir, power) { this.shove(_e.copy(dir).multiplyScalar(-power * 20), _d.copy(this.mid).addScaledVector(this.up, 0.10), 1); this.lidUp.v += 0.35 * power; this.wince.v += 5 * power; this.rush = 0.35; for (const c of this.claws) if (!c.mode) c.v.addScaledVector(dir, 3.2 * power * this.size); }
  // a claw's blow, from where its tip is now: see the top
  blow(c, to, way, secs, { lift = 0, past = 0 } = {}) {
    c.goal.copy(to); c.goalWay.copy(way).normalize(); c.to.copy(to); c.way.copy(c.goalWay); c.from.copy(c.tip); c.fromWay.copy(c.dir); c.go.copy(c.v); c.secs = max(1e-3, secs); c.lift = lift; c.past = past; c.e = 0; c.lean0 = c.lean.x; c.lunge0 = c.lunge.x;
    c.end.subVectors(c.goal, c.from).addScaledVector(UP, -4 * lift).normalize(); c.mode = 'blow'; c.stuck = false; c.guard = false; c.held = false; c.fresh = true;      // (`end`: the way it is going as it lands)
  }
  // how the rest of it answers its claws: where each is in its blow, and how far that has the whole of it drawn back, gone after it, or hauling
  bracing(dt) {
    const B = this.brace.fill(0), { size } = this; this.lungeX = this.lungeZ = 0;
    for (const c of this.claws) {
      const k = (c.i ? 0.6 : 1) * (1 - abs(this.now.tipped)), s = c.side;
      // (who set `guard`: the attack, true, lets go; null: nobody this frame, which lets go only if the attack had been holding it)
      if (c.mode) { if (c.guard === true || (c.guard === null && c.held) || (c.stuck && c.guard === false && c.to.distanceToSquared(c.goal) > 1e-3 * size) || (c.stuck && c.S.distanceTo(c.tip) > (ARMS[0] + ARMS[1]) * size * 1.12 + c.long)) c.free(); else if (c.guard === false && !c.fresh) c.held = true; c.fresh = false; }
      if (c.mode === 'blow') {
        c.e += dt; const u = min(1, c.e / c.secs + 1e-6); c.lean.x = mix(c.lean0, 1, u * u); c.lean.v = 0; c.lunge.x = mix(c.lunge0, 1, u * u); c.lunge.v = 0; c.coil.to(0, 1.6 / c.secs, 0.9, dt); if (u >= 1) { c.mode = 'stuck'; c.stuck = true; c.since = max(0, c.e - c.secs); c.v.set(0, 0, 0); c.spin.set(0, 0, 0); c.thumb.v -= 16; this.hits(c, k); }
      } else if (c.stuck) { c.since += dt; c.lean.to(0.75, 17, 0.22, dt); c.lunge.to(1, 20, 0.9, dt); c.coil.to(0, 9, 0.9, dt); }
      else {
        // (it draws back as far as the claw is up, or out to its side; pulling free it hauls, and comes loose all at once)
        c.heave += dt; const f = this.face, x = ((c.tip.x - this.at.x) * cos(f) - (c.tip.z - this.at.z) * sin(f)) / size * s, up = c.guard ? 0 : clamp(max(((c.tip.y - this.at.y) / size - 0.30) / 0.30, (x - 0.50) / 0.25)); c.coil.to(up, c.i ? 12 : 8, 0.6, dt); c.lean.to(c.heave < 0.24 ? -0.55 : 0, c.heave < 0.24 ? 10 : 8, 0.42, dt); c.lunge.to(0, 8, 0.8, dt);
      }
      const a = c.coil.x * k, b = c.lean.x * k; B[0] += COIL[0] * a + LEAN[0] * b; B[1] -= s * (COIL[1] * a + LEAN[1] * b); B[2] += s * (COIL[2] * a + LEAN[2] * b); B[3] += COIL[3] * a + LEAN[3] * b; B[4] += COIL[4] * a + LEAN[4] * b;
      if (c.mode || c.lunge.x > 0.01) {      // (further than its arm is long: it throws its body after it)
        const f = this.face, X = s * 0.205 * size, Z = 0.20 * size; _a.set(this.at.x + cos(f) * X + sin(f) * Z, this.at.y + 0.18 * size, this.at.z - sin(f) * X + cos(f) * Z); if (c.mode) c.reach.copy(c.goal).addScaledVector(c.goalWay, -c.long).sub(_a); const l = hypot(c.reach.x, c.reach.y, c.reach.z), far = clamp(l - (ARMS[0] + ARMS[1]) * size * 0.96, 0, 0.30) * c.lunge.x / (l || 1); this.lungeX += c.reach.x * far; this.lungeZ += c.reach.z * far;
      }
    }
  }
  // the instant of a blow: all its weight goes down into the claw, and comes back up its arm
  hits(c, k) { this.sway.y.v -= 0.55 * k; this.tilt.pitch.v += 1.5 * k; this.tilt.roll.v += c.side * 0.8 * k; this.lidUp.v += 0.45 * k; const o = this.claws[1 - c.i]; if (!o.mode) { o.v.y += 1.6 * k * this.size; o.thumb.v += 6 * k; } }
  guard(c) {
    const s = c.side, t = this.t, n = this.now, a = 1 - n.still, tip = abs(n.tipped), i = c.i, slow = i ? 1.9 : 0.85, J = this.looks, size = this.size, near = J ? clamp(1.4 - hypot(J.x - this.at.x, J.z - this.at.z) / size) * a : 0, P = this.pose;
    // held before it, never quite still: the big one low and heavy, the small one higher, quick, feeling the air; both a little toward what it is watching
    const turn = J ? clamp(this.bearing, -0.7, 0.7) * 0.10 * a : 0, pick = i ? 0.035 * a * bump(0.55, 0.8, 1, sin(t * 1.3)) * sin(t * 11) : 0, x = s * (i ? 0.33 : 0.36) + turn + 0.022 * a * noise1(t * slow, i * 4) - s * 0.05 * near, y = (i ? -0.02 : -0.085) + 0.030 * a * noise1(t * slow + 2, i * 5 + 1) + (i ? 0.03 : 0.015) * near + pick, z = (i ? 0.62 : 0.70) + 0.028 * a * noise1(t * slow * 0.8, i * 3 + 2) - 0.05 * near;
    if (tip < 0.01) {
      this.out(x, y, z, c.to); c.way.set(-s * (0.52 - 0.1 * near) + turn * 1.5 + 0.10 * a * noise1(t * slow, 9 + i), -0.10 + 0.10 * a * noise1(t * slow, 5 + i), 1).normalize().applyQuaternion(this.shellQ);
      // crouched: drawn in under its face. A threat: flung wide and high, one a little after the other. A roar: thrown right back
      const { crouch, threat, roar } = P, T = clamp(threat.x, 0, 1.15), b = t * 2.3 + i * 2.2, f = this.face, lay = (k, X, Y, Z, u, v, w) => { if (k < 0.002) return; X *= s * size; Y *= size; Z *= size; c.to.lerp(_d.set(this.mid.x + cos(f) * X + sin(f) * Z, this.mid.y + Y, this.mid.z - sin(f) * X + cos(f) * Z), k); u *= s; c.way.lerp(_d.set(cos(f) * u + sin(f) * w, v, -sin(f) * u + cos(f) * w).normalize(), k).normalize(); };
      lay(clamp(crouch.x), 0.30, -0.07 + 0.004 * sin(t * 31 + i), 0.50, -0.55, 0.05, 1); lay(T, 0.78 + 0.05 * a * sin(b), (i ? 0.19 : 0.23) + 0.08 * a * cos(b), 0.34, 0.58 + 0.20 * a * sin(b + 0.6), 0.85, 0.36); lay(clamp(roar.x), 0.80 + 0.05 * a * sin(t * 6.1 + i * 2), 0.23 + 0.05 * a * sin(t * 7.3 + i) + 0.02 * sin(t * 43 + i), 0.24, 0.62, 0.80, 0.25);
      c.to.y = max(c.to.y, this.shore.land.at(c.to.x, c.to.z) + 0.05 * size);
    } else { const f = t * 7 + i * 2; _d.set(mix(x, s * (0.62 + 0.05 * sin(f)), tip), mix(y, -0.24 + 0.10 * sin(f * 0.9 + 1), tip), mix(z, 0.42 + 0.10 * cos(f), tip)); this.out(_d.x, _d.y, _d.z, c.to); c.way.set(-s * (0.52 - 0.1 * near), -0.10 - 0.5 * tip, 1).normalize().applyQuaternion(this.shellQ); }
    if (c.guard) { c.snip -= (this.dt || 0) * (P.threat.x > 0.5 ? 3 : 1) * (a > 0.5 ? 1 : 0); if (c.snip < -(i ? 1.1 : 2.6)) { c.snip = 0.42; } }
  }
  // its shell and the way it all lies
  frame(dt) {
    const { now: n, sway, tilt, size, brace: B, pose: { threat, crouch, roar } } = this, tip = abs(n.tipped), up = 1 - tip, g = this.t, k = this.rattle = max(n.growl, 0.85 * clamp(roar.x)) * (1 - n.dim), T = threat.x * up, C = crouch.x * up, R = roar.x * up, a = (1 - n.dim) * (1 - n.still), breath = 0.5 + 0.5 * sin(g * 1.55 - 0.6 * sin(g * 1.55)), run = this.runs * up;
    const high = max(0.150, mix(n.high, 0.185, smooth(0.35, 1, tip)) + 0.16 * sin(PI * tip) * (tip < 1 ? 1 : 0) + 0.016 * breath * a + 0.09 * T - 0.085 * C + 0.035 * R - 0.040 * run + B[3] + sway.y.x), j = this.shake = k * 0.0045 + 0.0012 * clamp(C);
    _r.set(n.pitch + tilt.pitch.x + B[0] - 0.38 * T + 0.07 * C - 0.16 * R + 0.012 * a * sin(g * 1.55 + 0.8) + k * 0.012 * sin(g * 113), this.face + tilt.yaw.x + B[1] + 0.10 * T * a * sin(g * 1.15 + 1) + 0.07 * R * a * sin(g * 5.3) + k * 0.008 * sin(g * 97), -(n.roll + tilt.roll.x + B[2] + 0.10 * T * a * sin(g * 2.3) + 0.05 * R * a * sin(g * 6.7)) - n.tipped * 2.86 + k * 0.013 * sin(g * 131 + 1), 'YXZ'); this.shellQ.setFromEuler(_r);
    this.mid.set(sway.x.x + j * sin(g * 127), 0, sway.z.x + B[4] + 0.11 * R - 0.05 * C + 0.05 * T).multiplyScalar(size).applyAxisAngle(UP, this.face); this.mid.x += this.at.x + this.lungeX; this.mid.z += this.at.z + this.lungeZ; this.mid.y = this.at.y + (high + j * sin(g * 149 + 2)) * size * mix(0.4, 1, this.big);
    this.right.set(1, 0, 0).applyQuaternion(this.shellQ); this.up.set(0, 1, 0).applyQuaternion(this.shellQ); this.ahead.set(0, 0, 1).applyQuaternion(this.shellQ);
    // the shell on its back: it rides up a little with every breath, lifts and rattles when it growls or roars, and at the end swings up from behind
    const l = n.lift, open = 0.005 * breath * a + 0.011 * n.split + clamp(this.lidUp.x, -0.004, 0.04) + 0.012 * max(0, R) + k * 0.006 * (0.5 + 0.5 * sin(g * 118)); this.lidQ.copy(this.shellQ).multiply(_q.setFromAxisAngle(_x.set(1, 0, 0), 0.02 * n.split + 0.95 * l + 0.07 * max(0, R) + k * 0.014 * sin(g * 104)));
    this.lidAt.set(0, open, 0); _d.set(0, -0.02, 0.20); this.lidAt.add(_d); _d.multiplyScalar(-1).applyQuaternion(_q); this.lidAt.add(_d).multiplyScalar(size * this.big).applyQuaternion(this.shellQ).add(this.mid);
  }

  // a piece at p, lying out along z with y toward `up`, `big` times the size it was made at
  put(row, p, z, up, hot = 0, big = 1) { _z.copy(z).normalize(); _x.crossVectors(up, _z); if (_x.lengthSq() < 1e-8) _x.set(1, 0, 0); _x.normalize(); _y.crossVectors(_z, _x); this.lay(row, p, _x, _y, _z, hot, big); }
  lay(row, p, x, y, z, hot = 0, big = 1) { const m = this.skin.bones, o = row * 16, s = this.size * this.big * big; m[o] = x.x * s; m[o + 1] = y.x * s; m[o + 2] = z.x * s; m[o + 3] = p.x; m[o + 4] = x.y * s; m[o + 5] = y.y * s; m[o + 6] = z.y * s; m[o + 7] = p.y; m[o + 8] = x.z * s; m[o + 9] = y.z * s; m[o + 10] = z.z * s; m[o + 11] = p.z; m[o + 12] = hot; }
  // two bones of a and b from S to W, bent toward `hint`: where the joint between them is (`give`: how much of their length it may be drawn out to)
  bend(S, W, a, b, hint, o, give = 0.998) { _d.subVectors(W, S); let d = _d.length() || 1e-5; const most = (a + b) * give; if (d > most) { _d.multiplyScalar(most / d); W.copy(S).add(_d); d = most; } const u = d > a + b ? d * a / (a + b) : (a * a - b * b + d * d) / (2 * d), h = sqrt(max(0, a * a - u * u)) * (d > a + b ? 0 : 1); _d.multiplyScalar(1 / d); _e.copy(hint).addScaledVector(_d, -hint.dot(_d)); if (_e.lengthSq() < 1e-6) _e.copy(UP); return o.copy(S).addScaledVector(_d, u).addScaledVector(_e.normalize(), h); }

  update(dt) {
    if (!this.holder.visible) return; this.dt = dt; this.t += dt; const W = this.want, n = this.now, { size, sway, tilt, skin, pose } = this, U = skin.uniforms, live = 1 - n.dim, k = 1 - exp(-W.rate * dt), quick = 1 - exp(-14 * dt);
    for (const q of ['high', 'pitch', 'roll']) n[q] = pose[q].to(W[q], W.rate * 1.45, 0.62, dt); pose.threat.to(W.threat, 9.5, 0.52, dt); pose.crouch.to(W.crouch, 10, 0.75, dt); pose.roar.to(W.roar, 17, 0.55, dt);
    for (const q of ['mouth', 'dim']) n[q] += (W[q] - n[q]) * k; for (const q of ['lids', 'brows', 'growl', 'cracks', 'still']) n[q] += (W[q] - n[q]) * quick; n.tipped = W.tipped; n.split = W.split; n.lift = W.lift;      // (the last three are timed by whoever sets them)
    const J = this.looks = W.look || this.jelly; _a.subVectors(J, this.at); this.bearing = Math.atan2(_a.x * cos(this.face) - _a.z * sin(this.face), _a.x * sin(this.face) + _a.z * cos(this.face));

    // its legs shove it: its body is left behind as they start and thrown on as they stop, and leans; a turn takes its shell round late, and past
    const spun = Math.atan2(sin(this.face - this.wasFace), cos(this.face - this.wasFace)), moved = (this.step ||= V()).subVectors(this.at, this.was);
    if (dt > 0) {
      const f30 = 1 - exp(-30 * dt); _b.copy(moved).multiplyScalar(1 / dt); this.vy += (_b.y - this.vy) * f30; _b.y = 0; if (_b.length() > 4 * size) _b.setLength(4 * size); this.old.copy(this.go); this.go.lerp(_b, f30); _c.subVectors(this.go, this.old).multiplyScalar(1 / size); _c.applyAxisAngle(UP, -this.face); sway.x.v -= _c.x * 0.75; sway.z.v -= _c.z * 0.75; tilt.roll.v -= _c.x * 2.3; tilt.pitch.v -= _c.z * 2.0;
      const spin = clamp(spun / dt, -9, 9), more = (spin - this.spinning) * f30; this.spinning += more; tilt.yaw.v -= more * 0.62; tilt.roll.v -= more * 0.16;
    }
    const v = _b.copy(this.go).applyAxisAngle(UP, -this.face).multiplyScalar(1 / size), speed = this.speed = hypot(v.x, v.z), run = this.runs = smooth(0.55, 1.6, speed); this.rush = max(0, this.rush - dt);
    if (this.flash > 0.95 && !this.hurt) { this.hurt = true; this.wince.v += 9; sway.y.v -= 0.30; this.lidUp.v += 0.16; tilt.pitch.v -= 1.1; tilt.yaw.v += 0.7 * sin(this.t * 77); } if (this.flash < 0.5) this.hurt = false; this.flash = max(0, this.flash - dt * 5); this.wince.to(0, 11, 0.7, dt);
    // left quiet for a while it jerks at the jelly, a few centimetres, and is still again
    this.quiet = speed < 0.12 && abs(this.spinning) < 0.5 && this.claws.every((c) => c.guard === true) && W.still < 0.3 && !W.threat && !W.roar && !W.crouch && !abs(n.tipped) && live > 0.9 ? this.quiet + dt : 0;
    if (this.quiet > 1.5 + 1.3 * abs(sin(this.t * 5.3))) { this.quiet = 0; sway.z.v += 1.15; sway.y.v -= 0.35; tilt.pitch.v += 0.8; for (const c of this.claws) { c.v.addScaledVector(this.ahead, 1.8 * size); c.thumb.v += 9; c.snip = 0.21; } }
    // its weight goes over the feet that are down
    let fx = 0, fz = 0, down = 0; for (const l of this.legs) if (l.down) { fx += l.foot.x - this.at.x; fz += l.foot.z - this.at.z; down++; } if (down) { fx /= down; fz /= down; } const s = sin(this.face), c = cos(this.face), tip = abs(n.tipped), a = (1 - n.still) * live, px = clamp((fx * c - fz * s) / size, -0.3, 0.3) * 0.24, pz = clamp((fx * s + fz * c) / size, -0.3, 0.3) * 0.24, idle = a * (1 - tip) * (1 - run);
    sway.x.to(px * (1 - tip) + 0.020 * idle * noise1(this.t * 0.75, 1), 13, 0.45, dt); sway.y.to(0, 15, 0.36, dt); sway.z.to(pz * (1 - tip) + 0.014 * idle * noise1(this.t * 0.65, 6), 13, 0.45, dt); this.lidUp.to(0, 30, 0.22, dt); this.splay.to(0, 11, 0.5, dt);
    tilt.pitch.to(0.030 * idle * noise1(this.t * 0.8, 3) + 0.10 * run * v.z / (speed + 0.1), 12, 0.38, dt); tilt.roll.to(px * -0.5 + 0.030 * idle * noise1(this.t * 0.7, 5) + 0.12 * run * v.x / (speed + 0.1) + 0.02 * sin(this.t * 6.5) * tip, 12, 0.36, dt); tilt.yaw.to(0.035 * idle * noise1(this.t * 0.5, 8) + idle * 0.13 * clamp(this.bearing, -0.8, 0.8), 10, 0.42, dt);      // (its shell comes round to the jelly before its legs do)
    for (const q of [sway.x, sway.y, sway.z]) q.x = clamp(q.x, -0.11, 0.11); for (const q of [tilt.pitch, tilt.roll, tilt.yaw]) q.x = clamp(q.x, -0.34, 0.34);
    this.bracing(dt); this.frame(dt);

    // --- its claws
    for (const q of this.claws) this.arm(q, dt, moved, spun); this.wasFace = this.face;
    // --- its legs: off the ground with it when it leaps
    const up = this.lifted = (this.at.y - this.shore.land.at(this.at.x, this.at.z)) / size; this.aloft = up > (this.aloft ? 0.015 : 0.05); for (let i = 0; i < 4; i++) this.leg(this.legs[i], i, dt, moved); this.was.copy(this.at);
    this.back(dt); this.head(dt, live);
    // --- and out to be drawn
    this.lay(LID, this.lidAt, _a.set(1, 0, 0).applyQuaternion(this.lidQ), _b.set(0, 1, 0).applyQuaternion(this.lidQ), _c.set(0, 0, 1).applyQuaternion(this.lidQ)); this.lay(UNDER, this.mid, this.right, this.up, this.ahead);
    U.uShell.value.set(this.mid.x, this.mid.y, this.mid.z, 0.72 * (1 - tip) * (1 - n.lift)); U.uShellX.value.copy(this.right).multiplyScalar(1 / (size * this.big + 1e-4)); U.uShellZ.value.copy(this.ahead).multiplyScalar(1 / (size * this.big + 1e-4)); U.uFlare.value = this.flash; U.uDim.value = n.dim; U.uCracks.value = n.cracks; U.uSplit.value = n.split * (1 - 0.8 * n.lift); skin.moved();
    const near = (y) => clamp(1 - (y - this.at.y + max(0, this.lifted) * size) / (0.42 * size)), S = this.shade; S.mesh.position.set(this.at.x, 0, this.at.z); S.x.value.copy(this.right); S.spots[0].set(this.mid.x, this.mid.z, 0.50 * size * this.big, 0.92 * (0.35 + 0.65 * near(this.mid.y))); S.spots[1].set(this.mid.x + this.right.x * 0.2 * size, this.mid.z + this.right.z * 0.2 * size, 0.30 * size * this.big, 0.4 * near(this.mid.y)); S.spots[2].set(this.mid.x - this.right.x * 0.2 * size, this.mid.z - this.right.z * 0.2 * size, 0.30 * size * this.big, 0.4 * near(this.mid.y));
    this.claws.forEach((q, i) => { const r = (i ? 0.075 : 0.095) * size * this.big, B = S.bars, o = i * 4, d = (p) => 0.85 * near(p.y) ** 2; B[o].set(q.elbow.x, q.elbow.z, r * 1.1, 0.5 * d(q.elbow)); B[o + 1].set(q.wrist.x, q.wrist.z, r, d(q.wrist)); B[o + 2].set(q.wrist.x, q.wrist.z, r, d(q.wrist)); B[o + 3].set(q.tip.x, q.tip.z, r * 0.8, d(q.tip)); });
    this.legs.forEach((l, i) => { const B = S.bars, o = 8 + i * 2, h = near(l.foot.y); B[o].set(l.foot.x, l.foot.z, 0.035 * size * this.big, 0.85 * h * h); B[o + 1].set(l.knee.x, l.knee.z, 0.075 * size * this.big, 0.30); });
  }

  arm(c, dt, moved, spun) {
    const s = c.side, z = this.size * this.big, from = this.out(s * 0.205, -0.042, 0.130, c.S), { hold: hint, flat } = c, T = clamp(this.pose.threat.x + this.pose.roar.x);
    if (c.mode) {
      // a blow: slow to start, faster all the way, and there. Its hand trails, and comes round over its wrist only at the last
      const u = min(1, c.e / c.secs + 1e-6), g = u ** 2.6, h = u ** 4; c.tip.lerpVectors(c.from, c.goal, g).addScaledVector(UP, 4 * c.lift * g * (1 - g)).addScaledVector(c.go, c.secs * u * (1 - u) ** 3); c.dir.copy(c.fromWay).lerp(c.goalWay, h); if (c.dir.lengthSq() < 0.05) c.dir.lerp(this.ahead, 0.5); c.dir.normalize();
      // then it sticks in what it hit; that runs back up the arm as a shudder
      if (c.stuck) { const q = c.since, e = exp(-7 * q) * (c.i ? 0.7 : 1); c.tip.addScaledVector(c.end, c.past * (1 - exp(-45 * q))); c.dir.addScaledVector(this.right, 0.13 * e * sin(61 * q)).addScaledVector(UP, 0.10 * e * sin(47 * q)).normalize(); }
    } else {
      // held or swung: on a spring, that can go past. (It goes with the body, a little late, whatever it is on its way to; only a blow does not.) Just pulled out of the ground it drags first
      const w = c.guard ? 7 + 5 * T : c.w, ride = w < 18 ? 0.85 : 0; if (ride) { c.tip.addScaledVector(moved, ride); if (spun) { c.tip.sub(this.at).applyAxisAngle(UP, spun * ride).add(this.at); c.dir.applyAxisAngle(UP, spun * ride); c.v.applyAxisAngle(UP, spun * ride); hint.applyAxisAngle(UP, spun * ride); } }
      if (c.guard) this.guard(c); if (dt > 0) { const k = mix(0.10, 1, smooth(0.10, 0.30, c.heave)) * (c.i ? 1.5 : 1.2) * w; springTo(c.tip, c.v, c.to, k, c.i ? 0.58 : 0.64, dt); springTo(c.dir, c.spin, _b.copy(c.way).addScaledVector(c.v, w < 18 ? -0.07 / this.size : 0).normalize(), k * 0.85, 0.7, dt); if (c.dir.lengthSq() < 0.05) c.dir.copy(c.way); c.dir.normalize(); }
    }
    // (its wrist never goes into the ground: its hand hinges up over it)
    const long = c.long * this.big, low = this.shore.land.at(c.tip.x, c.tip.z) + 0.045 * z, most = mix((c.tip.y - low) / (long + 1e-6), 1, smooth(0, 0.4, abs(this.now.tipped))); if (c.dir.y > most && most > -0.2 && this.at.y > low - 0.12 * z) { const f = hypot(c.dir.x, c.dir.z), y = min(1, max(most, -0.95)), r = sqrt(1 - y * y); if (f > 1e-3) c.dir.set(c.dir.x / f * r, y, c.dir.z / f * r); else c.dir.set(sin(this.face) * r, y, cos(this.face) * r); }
    c.wrist.copy(c.tip).addScaledVector(c.dir, -long);
    // (its shoulder only turns so far: its wrist stays before its shell, and never goes by its own shoulder)
    const far = _t.subVectors(c.wrist, from).dot(this.ahead) / z, least = 0.08 - 0.10 * T; if (!c.mode || far < 0.02) c.wrist.addScaledVector(this.ahead, (least + 0.03 * Math.log(1 + exp(min(60, (far - least) / 0.03))) - far) * z * (far - least > 1.8 ? 0 : 1));
    // its elbow is held up and out; and where the arm itself lies that way it stays on the side it was on, so it never snaps over
    const line = _c.subVectors(c.wrist, from).normalize(); _t.copy(this.up).addScaledVector(this.right, s * 0.75).addScaledVector(this.ahead, -0.25); _t.addScaledVector(line, -_t.dot(line));
    hint.lerp(_t, dt > 0 && hint.lengthSq() > 0 ? 1 - exp(-11 * dt) : 1).addScaledVector(line, -hint.dot(line)); if (hint.lengthSq() < 0.01) hint.copy(_t); if (hint.lengthSq() > 1) hint.normalize(); _t.copy(hint); if (c.stuck) _t.addScaledVector(this.right, 0.35 * exp(-6 * c.since) * sin(38 * c.since));
    this.bend(from, c.wrist, ARMS[0] * z, ARMS[1] * z, _t, c.elbow, c.mode ? 1.07 : 0.998); flat.subVectors(c.wrist, from).cross(hint).negate();      // (which way is across its arm: the arm bends about this)
    c.tip.copy(c.wrist).addScaledVector(c.dir, long);
    // what it is doing throws the rest of it the other way: the big one the more (a blow does that by itself: `bracing`)
    if (dt > 0) { _b.subVectors(c.tip, c.was).multiplyScalar(1 / dt); if (_b.length() > 7) _b.setLength(7); if (c.mode) c.v.copy(_b); else { _c.subVectors(_b, c.go); c.go.copy(_b); if (c.primed) this.shove(_c, c.tip, (c.i ? 0.4 : 0.8) / this.size * this.big); c.primed = true; } if (c.stuck) c.v.set(0, 0, 0); if (c.mode) c.go.copy(c.mode === 'blow' ? c.go : c.v); } c.was.copy(c.tip);
    // its fingers: they work, snap, gape at a threat with a clack now and then, and shut on what a blow lands on
    c.snip = max(-9, c.snip); const a = 1 - this.now.still, live = (1 - this.now.dim) * a, snap = c.guard === true && c.snip > 0 ? sin(PI * 2 * min(1, (0.42 - c.snip) / 0.21)) : 0, open = c.mode === 'blow' ? max(0.05 + 0.85 * c.open, 0.75 * (1 - (c.e / c.secs) ** 4)) : c.stuck ? 0.02 : c.guard ? mix(0.30, 0.88, T) + (0.16 * noise1(this.t * (c.i ? 2.1 : 1.1), c.i * 7) + mix(0.24, 0.9, T) * min(snap, 0.3) * 1.4) * live : 0.05 + 0.85 * c.open, op = max(0, c.thumb.to(open, c.i ? 34 : 26, 0.40, dt));
    c.lit += (c.hot - c.lit) * (1 - exp(-20 * dt)); const hot = c.lit, row = ARM + c.i * 4;
    this.put(row, from, _b.subVectors(c.elbow, from), _c.crossVectors(_b, flat), hot * 0.25); this.put(row + 1, c.elbow, _b.subVectors(c.wrist, c.elbow), _c.crossVectors(_b, flat), hot * 0.5);
    // the hand, its thumb up and inward
    const top = _c.copy(this.up).addScaledVector(this.right, -s * 0.72); this.put(row + 2, c.wrist, c.dir, top, hot); const bulk = c.i ? 0.92 : 1.15; _t.copy(c.wrist).addScaledVector(_z, 0.43 * long).addScaledVector(_y, 0.120 * bulk * long); _u.copy(_x); _e.copy(_z).multiplyScalar(cos(op)).addScaledVector(_y, sin(op)); _d.copy(_y).multiplyScalar(cos(op)).addScaledVector(_z, -sin(op)); this.lay(row + 3, _t, _u, _d, _e, hot);
  }

  leg(l, i, dt, moved) {
    const { size, go } = this, z = size * this.big, tip = smooth(0.12, 0.7, abs(this.now.tipped)), land = this.shore.land, others = this.legs, was = l.down, toe = l.toe ||= V(); let trail = 0;
    if (l.to) { l.k = 1; l.air = false; l.foot.copy(l.to); l.down = l.foot.y < land.at(l.foot.x, l.foot.z) + 0.012; if (l.down && !was) this.landed(l, i, 1.4); }
    else if (this.aloft && (l.air || this.lifted > 0.05 + 0.025 * (i * 2 % 3))) {
      // off the ground: its legs draw in under it, and reach for the floor again as it falls
      const reach = smooth(0.2, -1.4, this.vy / size); l.air = true; l.k = 1; l.down = false; this.out(l.side * mix(0.36, 0.47, reach), mix(-0.13, -0.30, reach) + 0.02 * sin(this.t * 13 + i * 2), l.fore * mix(0.15, 0.27, reach), _b); l.foot.add(moved).lerp(_b, 1 - exp(-15 * dt)); l.foot.y = max(l.foot.y, land.at(l.foot.x, l.foot.z));
    } else {
      // where its place on the floor is going, and how fast (of its size a second): slow, it sets each foot down with care; fast, they blur
      const g = this.home(l, _a), X = go.x + this.spinning * (g.z - this.at.z), Z = go.z - this.spinning * (g.x - this.at.x), pace = hypot(X, Z) / size, ux = X / (pace * size + 1e-6), uz = Z / (pace * size + 1e-6), slow = 1 - smooth(0.2, 0.75, pace); if (l.air) { l.air = false; l.k = 0; l.from.copy(l.foot); l.long = 0.05; l.slow = 0; }
      if (l.k >= 1) {
        // a foot is lifted when it is left behind, and only with the one across from it, unless it is left so far behind that it must
        const ex = (g.x - l.foot.x) / size, ez = (g.z - l.foot.z) / size, on = ex * ux + ez * uz, off = pace > 0.1 ? hypot(ex - on * ux, ez - on * uz, on > 0 ? on : max(0, -on - 0.12)) : hypot(ex, ez), free = others.every((o, j) => j === i || o.k >= 1 && !o.air || (j % 2 !== i % 2 && o.side !== l.side)), still = this.now.still > 0.5 && pace < 0.1;
        if (tip < 0.05 && !still && ((off > (this.rush > 0 ? 0.03 : mix(0.045, 0.07, smooth(0.3, 1.5, pace)) + 0.012 * (i % 3)) && free) || off > 0.28)) { l.from.copy(l.foot); l.k = 0; l.down = false; l.slow = this.rush > 0 ? 0 : slow; l.long = this.rush > 0 ? 0.09 : clamp(0.32 - 0.24 * pace, 0.055, 0.30); l.n++; }
      }
      if (l.k < 1) {
        l.k = min(1, l.k + dt / l.long); const q = min(0.12, pace * (0.5 * l.long + 0.035)) * size; l.goal.set(g.x + ux * q, 0, g.z + uz * q); l.goal.y = land.at(l.goal.x, l.goal.z);
        // slow, it is there early, hangs over the spot, and stabs down; every third time it feels the ground first
        const { k, slow: S } = l, e = smooth(0, mix(1, 0.70, S), k), feel = S * (l.n % 3 ? 0 : 0.75) * bump(0.52, 0.66, 0.8, k), h = mix(sin(PI * k ** 0.8), smooth(0, 0.3, k) * (1 - smooth(0.70, 1, k)) * (1 - feel), S); l.foot.lerpVectors(l.from, l.goal, e); l.foot.y += mix(0.075, 0.090, S) * size * h; toe.subVectors(l.goal, l.from).setY(0); if (toe.lengthSq() > 1e-6) toe.normalize(); trail = cos(PI * min(1, k * 1.15)) * sin(PI * min(1, k + 0.15)) * 0.09; if (k >= 1) { l.foot.copy(l.goal); l.down = true; this.landed(l, i, 0.6 + 0.4 * S); }
      }
    }
    // over on its back they run in the air
    const f = l.at.copy(l.foot); if (tip > 0) { const w = this.t * (9 + i) + i * 1.9; this.out(l.side * (0.52 + 0.07 * sin(w)), -0.34 + 0.09 * cos(w * 1.1), l.fore * 0.24 + 0.09 * cos(w), _b); f.lerp(_b, tip); }
    // (a foot just put down takes the weight: its ankle gives, its knee goes out)
    const load = clamp(l.load.to(0, 24, 0.32, dt), -0.03, 0.06), H = this.out(l.side * 0.265, -0.044, l.fore * 0.055, _a), hip = (l.hip ||= V()).copy(H), A = (l.ankle ||= V()), up = _c.copy(this.up).lerp(UP, 1 - tip).normalize(); _b.subVectors(hip, f); _b.addScaledVector(up, -_b.dot(up)); const flat = _b.length() || 1e-4;
    A.copy(f).addScaledVector(_b, (0.045 - load) * z / flat).addScaledVector(up, (0.155 - load) * z).addScaledVector(toe, trail * z); this.bend(hip, A, LEGS[0] * z, LEGS[1] * z, _t.copy(up).addScaledVector(_b, -0.22 / flat), l.knee ||= V());
    l.lit += (l.hot - l.lit) * (1 - exp(-20 * dt)); const row = LEG + i * 3, top = _u.copy(up).addScaledVector(_b, -0.3 / flat), h = l.lit; this.put(row, hip, _d.subVectors(l.knee, hip), top, h * 0.3); this.put(row + 1, l.knee, _d.subVectors(A, l.knee), top, h * 0.6); this.put(row + 2, A, _d.subVectors(f, A).addScaledVector(up, -0.006 * z), _e.copy(_b).multiplyScalar(-1 / flat).addScaledVector(up, 0.2), h);
  }
  landed(l, i, hard) { this.sway.y.v -= 0.10 * hard; this.tilt.roll.v += l.side * 0.20 * hard; this.tilt.pitch.v += l.fore * 0.13 * hard; l.load.v += 0.9 * hard; this.onStep?.(i, l.foot); }

  // the four legs folded over its back, that hold what it wears: they shift their grip, clench when it is hurt, pick at its shell, and let go at the end
  back(dt) {
    const n = this.now, go = smooth(0, 0.45, n.lift), t = this.t, w = clamp(this.wince.x, -0.5, 1), tip = abs(n.tipped), a = 1 - n.still, R = clamp(this.pose.roar.x) + 0.5 * clamp(this.pose.threat.x);
    for (let i = 0; i < 4; i++) {
      const s = i < 2 ? 1 : -1, F = FOLD[i % 2], G = SPREAD[i % 2], J = (this.folds ||= Array.from({ length: 4 }, () => [V(), V(), V(), V()]))[i], pick = a * smooth(0.80, 0.90, sin(t * 0.7 + i * 1.7)) * max(0, sin(t * 13)) ** 3;
      this.out(s * F[0][0], F[0][1], F[0][2], J[0]);
      for (let q = 0; q < 3; q++) {
        // each length of it as it lies, or as it has let go: over the top from one to the other, and restless
        const free = (q + 1) / 3, d = (k) => mix(F[q + 1][k] - F[q][k], G[q + 1][k] - G[q][k], go), over = sin(PI * go) * 0.10;
        this.turnOut(s * (d(0) + over * 0.5) + s * free * (0.012 * a * noise1(t * 1.1, i * 3 + q) - 0.03 * w + 0.05 * tip * sin(t * 8 + i) + 0.035 * R), d(1) + over + free * (0.012 * a * noise1(t * 1.3, i * 5 + q) - 0.025 * w + 0.10 * pick * (q === 2 ? 1 : 0.35) + 0.05 * R - 0.05 * clamp(this.sway.y.v, -1.5, 1.5)), d(2) + free * 0.009 * a * noise1(t, i + q * 2), _b).setLength(GRIP[q] * this.size * this.big);
        J[q + 1].copy(J[q]).add(_b); this.put(BACK + i * 3 + q, J[q], _b, _c.copy(this.right).multiplyScalar(s).addScaledVector(this.ahead, -0.8));
      }
    }
  }

  // its face
  head(dt, live) {
    const n = this.now, t = this.t, w = clamp(this.wince.x, 0, 1), J = this.looks, a = (1 - n.still) * live, T = clamp(this.pose.threat.x), R = clamp(this.pose.roar.x), k = this.rattle, brows = max(n.brows, T, R, this.scowl * smooth(0.6, 0.9, n.lids) * live * (1 - abs(n.tipped)));      // (awake it always scowls a little)
    this.blink -= dt; if (this.blink < -2.6 - 2 * sin(t * 3.1) && a > 0.5 && T + R + this.pose.crouch.x + this.claws[0].hot + this.claws[1].hot < 0.3) this.blink = 0.16; const shut = max(this.blink > 0 ? sin(PI * this.blink / 0.16) : 0, w * 1.2), lids = clamp(max(n.lids, n.lids > 0.9 ? 1 + 0.3 * T + 0.3 * R : 0) * (1 - shut) * (0.3 + 0.7 * live), 0, 1.6), burn = live * (0.35 + 0.75 * brows + 0.9 * max(this.claws[0].lit, this.claws[1].lit, R) + 0.35 * n.still);
    // (its gaze is never quite still: every so often it jumps to a spot beside the one before; and now and then one eye, by itself, jerks off to the side)
    this.dartT -= dt; if (this.dartT < 0) { this.dartT = 0.35 + 0.9 * abs(sin(t * 7.7)); this.dart.set(sin(t * 91), sin(t * 57) * 0.6, sin(t * 73)).multiplyScalar(0.035 * this.size * a); } this.jerkT -= dt; if (this.jerkT < 0) { this.jerkT = 1.6 + 2.6 * abs(sin(t * 3.7)); this.jerk[sin(t * 41) > 0 ? 0 : 1].v += (sin(t * 23) > 0 ? 62 : -62) * a; }
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, base = this.out(s * 0.102, -0.004, 0.185, _a, true), st = this.stalks[i], jerk = clamp(this.jerk[i].to(0, 20, 0.9, dt), -1, 1);
      // the way to what it watches, from here, in its shell's own frame: the stalk leans toward it, behind time
      _b.subVectors(J, base).add(this.dart); const far = _b.length() || 1; _b.multiplyScalar(1 / far); (this.sees ||= [V(), V()])[i].copy(_b); _c.copy(_b).applyQuaternion(_q.copy(this.lidQ).invert());
      const up = 0.25 + 0.75 * clamp(n.lids * 1.3) * live, x = st.x.to(clamp(_c.x, -0.8, 0.8) * 0.36 * (1 - n.still) + s * (0.06 + 0.16 * T + 0.10 * R) + 0.11 * a * noise1(t * 1.3, i * 9) + 0.35 * jerk, 15 - i * 2, 0.34, dt) - clamp((this.sway.x.v + this.tilt.roll.v * -0.1) * 0.35, -0.35, 0.35), z = st.z.to(mix(1.5, 0.42 + 0.16 * mix(clamp(_c.z, -1, 1), 1, n.still) - 0.12 * n.brows + 0.45 * T + 0.35 * R, up) + 0.10 * a * noise1(t, i * 5 + 3) + 1.3 * w, 16 - i * 2, 0.38, dt) - clamp(this.sway.z.v * 0.35, -0.35, 0.35);
      const dir = this.turnOut(x + k * 0.03 * sin(t * 109 + i), mix(0.32, 1, up) - 0.35 * w, z, _t, true).normalize(), z0 = this.size * this.big; this.put(STALK + i, base, dir, this.turnOut(0, 0.3, -1, _u, true));
      const e = (this.eyes ||= [V(), V()])[i].copy(base).addScaledVector(dir, 0.092 * z0), g = _d.copy(this.sees[i]), out = this.turnOut(s * 0.25, 0.1, 1, _u, true).normalize(); if (g.dot(out) < 0.6) g.addScaledVector(out, 0.6 - g.dot(out)); g.normalize(); g.lerp(out, 0.15 + 0.6 * n.dim).addScaledVector(this.right, jerk).normalize();
      this.put(EYEBALL + i, e, g, dir, burn, 1.14);
      // its lid: over the top of the eye, from behind; angry, both slant down to the middle
      const X = _u.crossVectors(dir, g).normalize(), Y = _a.crossVectors(g, X).normalize(), down = mix(1.32, -0.34, lids) + 0.16 * brows, slant = s * (0.58 * brows - 0.18 * n.dim); _b.copy(Y).multiplyScalar(cos(down)).addScaledVector(g, sin(down)).addScaledVector(X, slant * -1).normalize(); this.put(BROW + i, e, _c.copy(g).multiplyScalar(cos(down)).addScaledVector(Y, -sin(down)), _b, 0, 1.14);
    }
    // its mouth, always at work: the two doors turn out one after the other, and the palps feel between them. Wide, there are fangs in it that work too, and it is hot down there (`uMaw`)
    const chew = (0.5 + 0.5 * sin(t * 2.3)) * (0.35 + 0.65 * smooth(-0.2, 0.6, noise1(t * 0.5, 2))) * a, mouth = max(n.mouth, 0.75 * T * live, 1.15 * R); let wide = 0;
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, m = this.jaw[i].to(mouth + (0.16 * chew + 0.14 * T * a) * max(0, sin(t * 7.4 + i * PI)) + 0.5 * w + 0.12 * k * sin(t * 90 + i * 2), 24, 0.42, dt), yaw = s * (0.08 + 1.05 * m), at = this.out(s * (0.040 + 0.038 * m), -0.020 + 0.012 * m, 0.207, _a); wide += 0.5 * clamp(m, 0, 1.2);
      this.put(DOOR + i, at, this.turnOut(sin(yaw), -0.10 + 0.30 * m, cos(yaw), _b), this.turnOut(s * 0.55 * m, 1, 0, _c));
      const feel = 0.22 * sin(t * 6.1 + i * 2.4) * chew + 0.3 * m + 0.35 * T * a * sin(t * 15 + i * 2); this.put(PALP + i, this.out(s * (0.040 + 0.030 * m), 0.004, 0.218, _a), this.turnOut(sin(s * (0.10 + 0.9 * m)), -0.15 - feel, 1, _b), this.turnOut(0, 1, -feel, _c));
      const bite = clamp(m) * (0.72 + 0.28 * sin(t * (R > 0.3 ? 31 : 8.5) + 1.3) * (1 - n.still)), out = 0.150 + 0.058 * smooth(0.1, 0.5, m); this.put(FANG + i, this.out(s * (0.024 + 0.026 * m), -0.028, out, _a), this.turnOut(s * (0.55 * bite - 0.25), -0.35, 1, _b), this.turnOut(-s * 0.35, -1, 0, _c), 0, 0.62); this.put(FANG + 2 + i, this.out(s * (0.016 + 0.024 * m), -0.098, out - 0.006, _a), this.turnOut(s * (0.45 * bite - 0.2), 0.15, 1, _b), this.turnOut(-s * 0.3, 1, 0, _c), 0, 0.46);
      const h = this.horns[i], hx = h.x.to(s * (0.35 + 0.35 * T) + 0.55 * a * noise1(t * 2.6, i * 6) - 0.2 * s * w, 19, 0.18, dt) - clamp(this.tilt.yaw.v * 0.18 + this.sway.x.v * 0.7, -0.7, 0.7), hz = h.z.to(0.40 * a * noise1(t * 3.1, i * 4 + 1) - 0.9 * w - 0.4 * k - 0.7 * R, 17, 0.18, dt) - clamp(this.tilt.pitch.v * 0.18 + this.sway.z.v * 0.8, -0.7, 0.7);
      this.put(HORN + i, this.out(s * 0.040, 0.004, 0.232, _a, true), this.turnOut(hx, -hz, 1, _b, true), this.turnOut(0, 1, hz, _c, true));
    }
    this.skin.uniforms.uMaw.value = wide * live;
  }
}

const SMALL = 0.34;            // the crab inside it, to its own size (what it was before the shell grew: the smaller it is in there, the better)
export class StillclawModel extends Crab {
  constructor(shore) {
    super(shore, SIZE, 'the Stillclaw, awake'); this.small = new Crab(shore, SMALL, 'the crab inside it'); this.small.show = 0; this.small.walk = 0; this.small.scowl = 0; this.small.skin.uniforms.uSoft.value = 1; this.small.skin.uniforms.uSick.value = 0; Object.assign(this.small.want, { tall: 0.5, lids: 1.45 });
    this.seats = [0, 1, 2].map(() => ({ at: V(), up: V(0, 1, 0) }));
    this.points = [...Array.from({ length: 5 }, () => ({ p: V(), r: 0.13 * SIZE })), ...this.claws.flatMap((c) => [{ p: V(), r: (c.i ? 0.062 : 0.085) * SIZE }, { p: V(), r: (c.i ? 0.042 : 0.058) * SIZE }, { p: V(), r: 0.055 * SIZE }]), ...this.legs.map(() => ({ p: V(), r: 0.030 * SIZE })), ...this.legs.map(() => ({ p: V(), r: 0.022 * SIZE }))]; this.points[1].r = this.points[2].r = 0.115 * SIZE; this.points[3].r = this.points[4].r = 0.10 * SIZE;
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
