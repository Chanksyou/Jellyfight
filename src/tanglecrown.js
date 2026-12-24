// The Tanglecrown: the test jungle's Boss (?jungle=1), fought in its Hollow under the Elderbell (jungle-hollow.js).
// Its body is tanglecrown-model.js; its numbers content/bosses.kdl; its sounds the boss-tanglecrown pack (sfx.js tangle*).
//
// The ruler of the jungle: a crowned constrictor grown out of strangler fig, 4 m of it. It starts coiled round the
// Elderbell's taproot, pours off it, and hunts the jelly round the Hollow like a real snake: the body flows
// through the path its front took (a trail it lays on the floor; every point of the body follows it), while the first
// metre of it stands up off the ground (`neck`), swaying, its head held level and turned on the jelly. However it
// rears, draws back or lunges, that metre stays a metre long (`raise`). Its body is solid to the jelly; jump over it.
//
//   Strike   it rears back into an S and its crown snaps open while a lane lights from its head to the jelly; it holds
//            dead still, and the head shoots down the lane. Its fangs stick in the soil for `stuck` s: the opening.
//   Coil     it races round the jelly in a ring, a circle on the floor filling as the ring closes, and squeezes.
//            Get out through the gap before it closes, or jump the body.
//   Rattle   the jelly behind it: the tail rises and rattles (a half circle at the tail fills), then lashes across
//            it, and dried fig pods fly from the rattle to burst where the jelly is (small domes).
//   Root flood  every `every`th attack: it rears up high and slams its head down; sap floods out along the three
//            roots across the floor (strips) toward the walls.
//   At half Health it sheds: its skin tears off and stays where it lay, a hollow husk that stops a strike and that
//            the jelly can hide behind; under it the body is raw and red, faster, and strikes twice.
//   At 75, 50 and 25% Health the walls split and 8 roaches pour out of the gaps at the jelly.
//   Beaten, it climbs the taproot and coils round it, and the Elderbell's light runs up it from the tail: the
//   soldiers' lights caught in it fly home.
import * as THREE from 'three';
import { TanglecrownModel, NB, SEG, LONG, HEAD, girth, smooth } from './tanglecrown-model.js';
import { RAD, ROOT_R } from './jungle-hollow.js';
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { TeleMaterial, hostile, laneHits, floorShapeHits, blastHits } from './vfx.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { IS_TOUCH } from './touch.js';

const TAU = Math.PI * 2, { sin, cos, atan2, hypot, max, min, abs, exp, PI, sqrt } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const turn = (a) => atan2(sin(a), cos(a));                 // an angle brought to -PI..PI
const STEP = 0.01;                                         // m between the points of the trail its body follows
const KEEP = Math.ceil((LONG + 0.6) / STEP) + 4;           // trail points kept
const NECK = 1.15;                                         // m of it that stands up to rear and strike, at the most
export const TAIL = 0.8;                                   // m of tail that rattles and lashes
const STUCK_PITCH = -0.62;                                 // how steeply its face is down when its fangs are in the soil
const CN = 24;                                             // points the raised neck's curve is measured at
const TAP = 0.16;                                          // m, the taproot's radius
const WRAP = TAP + 0.085;                                  // m from the taproot's middle its body lies when it is coiled round it
const G_ = (i) => girth(i / (NB - 1));                     // its radius at body point i
const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _m = V(), _push = V(), _dir = V(), _base = V(), _way = V(), _in = V(), _to = V();
const CURVE = new Float32Array((CN + 1) * 4);              // the raised neck: x, y, z and m along it from its foot
let FLAT = null, HALF = null, STRIP = null, ARCH = null;                             // the Warnings' floor shapes (unit, shared)

export class Tanglecrown {
  static bugs = ['roach'];                                 // what comes out of the walls (run.js stageBugs warms them)
  constructor(scene, enemies, fx, B) {
    this.scene = scene; this.enemies = enemies; this.fx = fx; this.B = B;
    this.kind = 'tanglecrown'; this.def = CONTENT.bosses.tanglecrown;
    this.hp = this.maxHp = this.def.hp;
    const H = this.hollow = B.hollow;
    this.C = H.center; this.floor = H.y;
    this.color = hostile('tanglecrown');
    this.model = new TanglecrownModel(B.jungle.uniforms, H);   // (`model`, not `look`: nothing else reads it; its shadow is its own, in the Hollow's light)
    scene.add(this.model.holder);
    FLAT ||= new THREE.CircleGeometry(1, 48).rotateX(-PI / 2); HALF ||= new THREE.CircleGeometry(1, 32, -PI / 2, PI).rotateX(-PI / 2);
    STRIP ||= new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0, 0.5);
    if (!ARCH) { ARCH = new THREE.PlaneGeometry(1, 1, 8, 1).rotateX(-PI / 2).translate(0, 0, 0.5); const p = ARCH.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, sqrt(max(0, 1 - (p.getX(i) * 2) ** 2))); }   // (a strip laid over a round root)
    // the trail: a ring of points STEP apart, newest at `head`; the lead (the back of its head, on the floor) runs ahead of it
    this.trail = new Float32Array(KEEP * 3); this.n = 0; this.head = 0;
    this.lead = V(); this.G = V();                          // the lead, and the steady point it weaves about
    this.yaw = 0; this.look = 0; this.phase = 0;            // which way it goes, which way its head looks, the weave's phase
    this.pos = V(); this.r = 0.05; this.near = 0;           // its nearest point to the jelly (what the jelly's attacks aim at)
    this.neck = 0.4; this.hd = V(); this.pitch = 0; this.jaw = 0; this.tongue = 0; this.flare = 0; this.ruffle = 0;   // how much of it stands up, where the back of its skull is, and its face; how far its crown is open and its scales are on end
    this.tail = { k: 0, up: 0, dir: 0, sweep: 0, lag: 0, shake: 0 };   // how much of the raised pose it has, how high it stands, which way, how far swung, how far its tip trails the swing
    this.t = 0; this.state = 'rise'; this.st = 0; this.attacks = 0; this.swarms = 0; this.hurtT = 0;
    this.warn = []; this.pods = []; this.husk = null; this.shedDone = false; this.dyingT = -1;
    this.ring = null; this.waves = [];
    // coiled round the taproot, its head at the top
    const rh = WRAP, perTurn = TAU * rh, rise = 0.19, a0 = H.turn + PI;
    const total = LONG + 0.05, steps = Math.ceil(total / STEP);
    for (let k = 0; k <= steps; k++) {
      const s = k * STEP, a = a0 + (s / perTurn) * TAU, y = this.floor + (s / perTurn) * rise;
      this.push(this.C.x + sin(a) * rh, y, this.C.z + cos(a) * rh);
    }
    this.lead.fromArray(this.trail, this.head * 3); this.G.copy(this.lead);
    const a = a0 + (total / perTurn) * TAU; this.yaw = this.look = a + PI / 2;   // (round the taproot, the way it was climbing)
    this.hd.copy(this.lead);
    const ph = IS_TOUCH ? '-phone' : '';
    this.outro = LOOK.num('tanglecrown-outro', 5200);   // ms: the run waits, and keeps this view, while it falls and climbs home
    this.camera = { distance: LOOK.num('tanglecrown-camera-distance' + ph, IS_TOUCH ? 1.35 : 1.6), pitch: LOOK.num('tanglecrown-camera-tilt' + ph, 0.6), ahead: LOOK.num('tanglecrown-camera-ahead', 0.35), wide: LOOK.num('tanglecrown-camera-wide', 8), rise: LOOK.num('tanglecrown-camera-rise', 0.06), blur: LOOK.num('tanglecrown-camera-blur', 0.25) };
    this.view = { ...this.camera };                         // (the camera's own, eased from per attack: `look`)
    this.pose(0);
  }

  get position() { return this.pos; }
  center(out = new THREE.Vector3()) { return out.copy(this.pos); }
  get stompTop() { return this.pos.y + this.r; }
  get immune() { return this.dead || this.state === 'rise' || this.state === 'shed'; }
  get angry() { return this.shedDone; }
  skill(name) { return this.def.skills[name]; }

  damage(amount, color = '#fff', feedback = {}) {
    if (this.immune) return;
    this.hp -= amount;
    this.model.uniforms.uFlash.value = 1; this.model.struck(this.pos, 0.35 + min(0.65, amount / 14));   // (its scales jump up where it was hit)
    this.fx.number(_a.copy(this.pos).setY(this.pos.y + 0.07), amount, color, 16, feedback);
    if (this.hurtT <= 0 && amount >= 8) { this.hurtT = 0.7; sfx.tangleHurt(); }
    if (this.hp <= 0) { this.hp = 0; this.die(); }
  }

  // ---------------------------------------------------------------- the trail and the body
  push(x, y, z) {
    this.head = (this.head + 1) % KEEP; this.n = min(KEEP, this.n + 1);
    this.trail[this.head * 3] = x; this.trail[this.head * 3 + 1] = y; this.trail[this.head * 3 + 2] = z;
  }
  // the lead has moved: lay trail points STEP apart up to it
  lay() {
    const T = this.trail, L = this.lead;
    for (let guard = 0; guard < 400; guard++) {
      const k = this.head * 3, dx = L.x - T[k], dy = L.y - T[k + 1], dz = L.z - T[k + 2], d = sqrt(dx * dx + dy * dy + dz * dz);
      if (d < STEP) break;
      this.push(T[k] + dx / d * STEP, T[k + 1] + dy / d * STEP, T[k + 2] + dz / d * STEP);
    }
  }
  // the point `s` m back along the trail from the lead
  along(s, out) {
    const T = this.trail, k0 = this.head * 3, d0 = hypot(this.lead.x - T[k0], this.lead.y - T[k0 + 1], this.lead.z - T[k0 + 2]);
    if (s <= d0) return out.set(this.lead.x, this.lead.y, this.lead.z).lerp(_e.set(T[k0], T[k0 + 1], T[k0 + 2]), d0 > 1e-6 ? s / d0 : 0);
    const f = (s - d0) / STEP, i = min(this.n - 2, f | 0), w = min(1, f - i);
    const a = ((this.head - i) % KEEP + KEEP) % KEEP * 3, b = ((this.head - i - 1) % KEEP + KEEP) % KEEP * 3;
    return out.set(mix(T[a], T[b], w), mix(T[a + 1], T[b + 1], w), mix(T[a + 2], T[b + 2], w));
  }

  // Lay the body from the trail, stand its neck up to the head, then the tail
  pose(dt) {
    const M = this.model, P = M.points, Hd = M.head, t = this.t, T = this.tail, pivot = LONG - TAIL, N = this.neck;
    // which way its face is: along its steady `look`, pitched
    const lx = sin(this.look), lz = cos(this.look), cp = cos(this.pitch), sp = sin(this.pitch);
    Hd.F.set(lx * cp, sp, lz * cp); Hd.U.set(-lx * sp, cp, -lz * sp);
    this.raise(N, Hd);
    let tx = 0, ty = 0, tz = 0, hx = 0, hz = 1;
    const idle = this.sliding ?? 1, foot = Math.floor(pivot / SEG);
    for (let i = 0; i < NB; i++) {
      const s = i * SEG, g = G_(i) * M.fat[i];
      let x, y, z;
      if (s < N) { this.onNeck(N - s, _a); x = _a.x; y = max(_a.y, this.floor + g * 0.92); z = _a.z; }
      else { this.along(s, _a); x = _a.x; y = max(_a.y, this.floor) + g * 0.92; z = _a.z; }
      if (i === foot) { hx = x - P[i * 3 - 3]; hz = z - P[i * 3 - 1]; const l = hypot(hx, hz) || 1; hx /= l; hz /= l; tx = x; ty = y; tz = z; }
      if (i > foot && T.k > 0) {                           // the tail raised: each bit of it turned up from the last, and trailing the swing
        const j = (s - pivot) / TAIL, up = T.up * 1.5 * smooth(0, 0.55, j) + T.shake * 0.05 * sin(t * 74 + j * 4) * j, away = T.dir + T.sweep - T.lag * j * j, own = atan2(hx, hz), way = own + turn(away - own) * smooth(0, 0.3, j);
        const sway = 0.10 * sin(t * 2.3 + j * 3) * j * T.up;
        tx += sin(way + sway) * cos(up) * SEG; ty += sin(up) * SEG; tz += cos(way + sway) * cos(up) * SEG; ty = max(ty, this.floor + g * 0.92);
        x = mix(x, tx, T.k); y = mix(y, ty, T.k); z = mix(z, tz, T.k);
      } else if (i > foot) {                               // at rest its tip curls and uncurls
        const j = (s - pivot) / TAIL, curl = 0.05 * sin(t * 1.3 + j * 4) * j * j; x += hz * curl; z -= hx * curl; y += 0.015 * j * j * (1 + sin(t * 1.7));
      }
      if (this.squeezeK > 0) {                              // the coil pulled in round its middle
        const c = this.squeezeAt, dx = x - c.x, dz = z - c.z, d = hypot(dx, dz), R = this.squeezeR;
        if (d > R * 0.4 && d < R * 1.6) { const f = 1 - 0.42 * this.squeezeK * smooth(R * 1.6, R * 1.1, d); x = c.x + dx * f; z = c.z + dz * f; }
      }
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
      // muscle bunching along it as it goes, and its scales on end in a wave from the tail when it is roused
      M.fat[i] = (this.swell?.[i] ?? 1) * (1 + 0.035 * idle * sin(this.phase * 1.7 + s * 11));
      M.lift[i] = this.ruffle * (0.55 + 0.45 * sin(s * 7 + t * 11));
    }
    Hd.at.fromArray(P, 0);
    Hd.jaw = this.jaw; Hd.tongue = this.tongue; Hd.flick = this.tongue > 0.5 ? 1 : 0; M.flare = this.flare;
    M.uniforms.uShake.value = T.shake;
    M.update(dt);
  }
  // The neck: a curve `N` m long from where it leaves the ground to the back of the skull (`hd`), coming in behind the face. The nearer the
  // head is brought to its foot, the more of it is left over, and that is thrown into an S, as a viper's is
  raise(N, Hd) {
    const B = this.along(N, _base); B.y = max(B.y, this.floor) + G_(Math.round(N / SEG)) * 0.92;
    this.along(max(0, N - 0.05), _way); this.along(N + 0.05, _a); _way.sub(_a); if (_way.lengthSq() < 1e-8) _way.set(sin(this.yaw), 0, cos(this.yaw)); _way.normalize();
    const far = _to.subVectors(this.hd, B).length(), most = N * 0.985; if (far > most) this.hd.copy(B).addScaledVector(_to, most / far);
    const up = clamp((this.hd.y - this.floor) / 0.5); _in.copy(Hd.F).multiplyScalar(1 - 0.45 * up); _in.y += 0.75 * up; _in.normalize();   // (reared, it comes up into the skull from below)
    // how hard the two ends pull: found so that the curve comes out N long
    let lo = 0.02, hi = N * 5;
    for (let k = 0; k < 11; k++) { const m = (lo + hi) / 2; if (this.curve(B, _way, _in, m) < N) lo = m; else hi = m; }
    this.neckLong = this.curve(B, _way, _in, (lo + hi) / 2);
  }
  curve(B, d0, d1, m) {
    const H = this.hd, C = CURVE; let long = 0;
    for (let i = 0; i <= CN; i++) {
      const u = i / CN, u2 = u * u, u3 = u2 * u, a = 2 * u3 - 3 * u2 + 1, b = (u3 - 2 * u2 + u) * m, c = 3 * u2 - 2 * u3, d = (u3 - u2) * m, k = i * 4;
      C[k] = a * B.x + b * d0.x + c * H.x + d * d1.x; C[k + 1] = a * B.y + b * d0.y + c * H.y + d * d1.y; C[k + 2] = a * B.z + b * d0.z + c * H.z + d * d1.z;
      if (i) long += hypot(C[k] - C[k - 4], C[k + 1] - C[k - 3], C[k + 2] - C[k - 2]); C[k + 3] = long;
    }
    return long;
  }
  // the point `s` m up the neck from its foot
  onNeck(s, out) {
    const C = CURVE, want = s / this.neck * this.neckLong; let i = this.hint = want < C[(this.hint || 1) * 4 - 1] ? 1 : this.hint || 1;
    while (i < CN && C[i * 4 + 3] < want) i++; this.hint = i;
    const k = i * 4, w = clamp((want - C[k - 1]) / max(1e-6, C[k + 3] - C[k - 1]));
    return out.set(mix(C[k - 4], C[k], w), mix(C[k - 3], C[k + 1], w), mix(C[k - 2], C[k + 2], w));
  }
  // the back of its skull eased to (x, y above the floor, z)
  carry(dt, x, y, z, rate) { const k = 1 - exp(-rate * dt), H = this.hd; H.x = mix(H.x, x, k); H.y = mix(H.y, this.floor + y, k); H.z = mix(H.z, z, k); }
  // held up over its front, `high` m, `back` m behind it, swaying slowly from side to side
  poise(dt, high, back = 0.12, rate = 5, sway = 0.05) {
    const L = this.lead, fx = sin(this.look), fz = cos(this.look), w = sway * sin(this.t * 1.15), q = 0.25 * sway * sin(this.t * 2.3 + 1);
    this.carry(dt, L.x - fx * back + fz * w, max(0, L.y - this.floor) + high + q, L.z - fz * back - fx * w, rate);
  }
  // the camera for this moment, eased to: how much further off, steeper and further ahead than its usual fight view
  look_(dt, distance = 1, pitch = 0, ahead = 0) { const C = this.camera, V = this.view, k = 1 - exp(-2.2 * dt); C.distance = mix(C.distance, V.distance * distance, k); C.pitch = mix(C.pitch, V.pitch + pitch, k); C.ahead = mix(C.ahead, V.ahead + ahead, k); }

  // ---------------------------------------------------------------- moving
  // the steady point goes toward (x, z) at `speed`, turning at most `turnRate`; the lead weaves about it (amp m, waveLength m)
  slither(dt, x, z, speed, amp = 0.05, wave = 0.7, turnRate = 2.6, stop = 0) {
    const G = this.G, dx = x - G.x, dz = z - G.z, d = hypot(dx, dz);
    if (d > stop + 1e-3) {
      const want = atan2(dx, dz); this.yaw += clamp(turn(want - this.yaw), -turnRate * dt, turnRate * dt);
      const go = min(speed * dt, d - stop);
      G.x += sin(this.yaw) * go; G.z += cos(this.yaw) * go;
      this.advance(dt, go, amp, wave);
    } else this.advance(dt, 0, amp, wave);
  }
  // the steady point has gone `go` m: the lead weaves about it, and the trail is laid up to the lead
  advance(dt, go, amp, wave) {
    const G = this.G;
    this.keepIn(G);
    if (!this.climbing) G.y = mix(G.y, this.floor, 1 - exp(-dt * 2.6));   // (off the taproot, down to the floor)
    this.phase += TAU * go / wave; this.sliding = mix(this.sliding ?? 0, min(1, go / max(dt, 1e-4) / 0.3), 1 - exp(-dt * 5));
    this.amp = mix(this.amp ?? amp, amp, 1 - exp(-dt * 4));
    const w = this.amp * sin(this.phase);
    this.lead.set(G.x + cos(this.yaw) * w, G.y, G.z - sin(this.yaw) * w);
    this.lay();
  }
  // in the Hollow, clear of the walls and the taproot
  keepIn(p) {
    const dx = p.x - this.C.x, dz = p.z - this.C.z, d = hypot(dx, dz) || 1e-6, out = RAD - 0.16, inn = TAP + 0.10;
    if (d > out) { p.x = this.C.x + dx / d * out; p.z = this.C.z + dz / d * out; this.yaw += clamp(turn(atan2(-dx, -dz) - this.yaw), -0.06, 0.06); }
    if (d < inn) { p.x = this.C.x + dx / d * inn; p.z = this.C.z + dz / d * inn; }
  }
  // turn the head toward the jelly (or anything), steady, at most `rate`
  face(dt, x, z, rate = 4) {
    const want = atan2(x - this.pos0().x, z - this.pos0().z);
    this.look += clamp(turn(want - this.look), -rate * dt, rate * dt);
  }
  pos0() { return _c.fromArray(this.model.points, 0); }
  bearingTo(p) { const h = this.pos0(); return atan2(p.x - h.x, p.z - h.z); }
  ease(name, to, rate, dt) { this[name] = mix(this[name], to, 1 - exp(-rate * dt)); }

  // ---------------------------------------------------------------- Warnings
  // a floor shape and the volume over it, in its colour, filling together (vfx.js), removed together
  mark(shape, at, size, yaw, kind, vsize, half) {
    const m = new THREE.Mesh(kind === 'lane' && size.y !== 1 ? ARCH : shape === 'strip' ? STRIP : shape === 'wedge' ? HALF : FLAT, new TeleMaterial(this.color, shape, half));
    m.position.copy(at).setY(this.floor + 0.003); m.scale.copy(size); m.rotation.y = yaw; m.renderOrder = 3; m.name = 'tanglecrown warning'; m.userData.noCollide = true;
    this.scene.add(m);
    const v = this.fx.volume(this.color, kind, _m.copy(at).setY(this.floor), vsize); v.rotation.y = shape === 'wedge' ? yaw + PI / 2 : yaw;
    const w = { floor: m, vol: v, set: (k) => { m.material.progress = v.material.progress = clamp(k); }, done: () => { m.removeFromParent(); m.material.dispose(); v.removeFromParent(); v.material.dispose(); } };
    this.warn.push(w); return w;
  }
  unmark(w) { if (!w) return; w.done(); const i = this.warn.indexOf(w); if (i >= 0) this.warn.splice(i, 1); }
  clearWarnings() { for (const w of this.warn) w.done(); this.warn.length = 0; }

  // it caught the jelly
  struck(amount, from, knock, what, P) {
    bus.emit('damage_taken', { targetId: PLAYER, amount, source: 'boss', from: 'tanglecrown-' + what, at: from.clone() });
    _dir.subVectors(P.position, from).setY(0); if (_dir.lengthSq() < 1e-8) _dir.set(sin(this.look), 0, cos(this.look)); _dir.normalize();
    bus.emit('knockback', { targetId: PLAYER, dir: _dir.clone(), force: knock, launch: 0.06 });
    const c = _b.copy(P.position).setY(P.position.y + 0.04);
    this.fx.impact(c, this.color, 0.07, 22);
    this.fx.burst(c, LOOK.list('tanglecrown-bits', ['#4a3826', '#2a1e14', '#ff3a12']), 7, 0.005, 0.45, this.floor);
    juice.feel('impact-big');
  }
  // dirt and bark thrown up where it hits the floor
  slam(at, big = 1) {
    _a.copy(at).setY(this.floor + 0.01);
    this.fx.impact(_a, this.color, 0.06 * big, 20);
    this.hollow.dust(_a, 0.17 * big, 10, 0.45 * big); this.hollow.dust(_a, 0.11 * big, 14, 1.1 * big);   // (a column of it, and a low wave running out)
    this.fx.burst(_a, LOOK.list('tanglecrown-bits', ['#4a3826', '#2a1e14', '#ff3a12']), 26, 0.012, 0.8 * big, this.floor);
    this.fx.splat(_a, LOOK.color('tanglecrown-scar', '#1a120c'), 0.08 * big, 'dust');
  }

  // ---------------------------------------------------------------- the fight
  update(dt, player) {
    const P = player.position, S = this.def.skills, U = this.model.uniforms;
    this.t += dt; this.st += dt; this.hurtT -= dt;
    this.body = this.body || { radius: player.cfg.radius, height: player.cfg.height };
    U.uFlash.value = max(0, U.uFlash.value - dt * 5);
    // the swarms: at each mark of its Health, once
    const marks = this.marks ||= [S.swarm.first, S.swarm.second, S.swarm.third];
    if (!this.dead && this.swarms < marks.length && this.hp <= this.maxHp * marks[this.swarms]) { this.swarms++; this.swarm(S.swarm.roaches); }
    if (!this.dead && !this.shedDone && this.state !== 'shed' && this.hp <= this.maxHp * S.shed.at && this.state === 'stalk') this.go('shed');
    this.spawnSwarm(dt);
    this.tickPods(dt, P);
    this.tickWaves(dt, P);
    const st = this.state;
    if (st === 'rise') this.rise(dt, P);
    else if (st === 'stalk') this.stalk(dt, P);
    else if (st === 'strike') this.strike(dt, P);
    else if (st === 'coil') this.coil(dt, P);
    else if (st === 'rattle') this.rattle(dt, P);
    else if (st === 'flood') this.flood(dt, P);
    else if (st === 'shed') this.shed(dt, P);
    else if (st === 'death') this.passing(dt);
    if (!this.dead) { const calm = st === 'stalk' || st === 'rise'; this.ease('ruffle', calm ? 0 : 0.35, 4, dt); if (calm) this.look_(dt); }
    this.tongueFlick(dt);
    this.pose(dt);
    this.nearest(P);
    if (!this.dead || this.st < 0.5) bus.emit('boss_health', { name: this.B.name, hp: max(0, this.hp), maxHp: this.maxHp, shielded: this.state === 'shed', shieldText: 'SHEDDING' });
    return { push: this.solid(player) };
  }
  go(state) {
    this.unmark(this.lane); this.unmark(this.ring); this.unmark(this.half); for (const L of this.lanes || []) this.unmark(L.w);   // (an attack cut short takes its Warning with it)
    this.lane = this.ring = this.half = this.lanes = null;
    this.squeezeK = 0; this.swell = null;
    this.state = state; this.st = 0; this.sub = 0; this.hitDone = false; this.lunged = 0;
    this.tail.shake = 0;
  }

  // its nearest point to the jelly: what the jelly aims at, and how thick it is there
  nearest(P) {
    const pts = this.model.points; let best = 1e9, bi = 0;
    for (let i = 0; i < NB; i += 2) { const dx = pts[i * 3] - P.x, dy = pts[i * 3 + 1] - P.y - 0.03, dz = pts[i * 3 + 2] - P.z, d = dx * dx + dy * dy * 0.5 + dz * dz; if (d < best) { best = d; bi = i; } }
    this.pos.fromArray(pts, bi * 3); this.r = G_(bi) * this.model.fat[bi] + 0.01; this.near = sqrt(best);
  }
  // its body (and its husk) is solid: the jelly is pushed out of it unless it is above it
  solid(player) {
    const P = player.position, R = player.cfg.radius, pts = this.model.points; _push.set(0, 0, 0);
    const out = (x, y, z, g) => {
      if (P.y > y + g * 0.85 || P.y + 0.09 < y - g) return;   // (over it, or under the part of it that is raised)
      const dx = P.x - x, dz = P.z - z, d2 = dx * dx + dz * dz, rr = g + R;
      if (d2 >= rr * rr) return;
      const d = sqrt(d2) || 1e-4, k = (rr - d) * 22;
      _push.x += dx / d * k; _push.z += dz / d * k;
    };
    if (!this.dead) for (let i = 2; i < NB - 4; i += 2) out(pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], G_(i) * this.model.fat[i]);
    if (this.husk) for (let i = 0; i < this.husk.length; i += 4) out(this.husk[i], this.husk[i + 1], this.husk[i + 2], this.husk[i + 3]);
    const l = _push.length(); if (l > 1.6) _push.multiplyScalar(1.6 / l);
    return _push;
  }

  rise(dt, P) {   // still coiled round the taproot, its head comes out toward the jelly, crown opening; then it pours down off it
    const U = this.model.uniforms, a = atan2(P.x - this.C.x, P.z - this.C.z);
    if (this.st < dt * 1.5) { sfx.tangleRise(); U.uSlit.value = 0.1; this.neck = 0.95; }
    U.uSlit.value = mix(U.uSlit.value, 0.7, 1 - exp(-dt * 1.5));
    this.look_(dt, 1, -0.12, 0.35);
    this.face(dt, P.x, P.z, 2.2);
    if (this.st < 1.7) {
      const k = smooth(0.1, 1.2, this.st);
      this.carry(dt, this.C.x + sin(a) * (0.30 + 0.30 * k), 0.34 + 0.16 * k, this.C.z + cos(a) * (0.30 + 0.30 * k), 3.2);
      this.flare = smooth(0.7, 1.0, this.st); this.ease('jaw', this.st > 0.75 ? 0.75 : 0.05, 9, dt); this.ease('pitch', this.st > 0.75 ? 0.12 : -0.2, 6, dt); this.ease('ruffle', 0.8 * this.flare, 6, dt);
      if (this.st > 0.75 && this.st < 0.75 + dt * 1.5) { sfx.tangleHiss(1); juice.shake(0.08); }
      return;
    }
    this.flare = max(0.1, this.flare - dt * 2); this.ease('jaw', 0, 6, dt); this.ease('pitch', -0.12, 4, dt);
    const w = this.bearingTo(P); this.yaw += clamp(turn(w - this.yaw), -2.5 * dt, 2.5 * dt);
    this.slither(dt, P.x, P.z, 0.85, 0.05, 0.9, 2.6, 0.7);
    this.poise(dt, 0.24, 0.0, 3.5);
    if (this.st > 3.2) this.go('stalk');
  }

  // between attacks: it keeps its distance and watches, flowing round the jelly, then picks what to do
  stalk(dt, P) {
    const S = this.skill('stalk'), long = this.angry ? S.angryTime : S.time;
    const h = this.pos0(), d = hypot(P.x - h.x, P.z - h.z), behind = this.behind(P), far = d > S.near + 0.5;
    this.ease('neck', far ? 0.7 : 0.95, 3, dt); this.ease('jaw', 0.04, 6, dt); this.ease('pitch', -0.22, 4, dt);
    this.ease('flare', (this.angry ? 0.3 : 0.1) + 0.12 * max(0, sin(this.t * 0.9)), 4, dt);
    const T = this.tail; T.k = max(0, T.k - dt * 3); T.shake = 0;
    // circle in toward a spot `near` m from the jelly, round to one side of it
    const side = (this.attacks % 2 ? 1 : -1), a = atan2(h.x - P.x, h.z - P.z) + side * 0.5;
    const gx = P.x + sin(a) * S.near, gz = P.z + cos(a) * S.near;
    this.slither(dt, gx, gz, far ? S.dash : S.speed * (this.angry ? 1.4 : 1), far ? 0.10 : 0.06, far ? 1.0 : 0.85, far ? 2.4 : 1.8, 0.04);
    this.poise(dt, far ? 0.16 : 0.27 + 0.03 * sin(this.t * 0.8), far ? 0.02 : 0.10, 5);
    if (far && this.st < dt * 1.5) sfx.tangleSlither(1.2);
    this.face(dt, P.x, P.z, 3.4);
    if (this.st < long) return;
    // what next
    this.attacks++;
    const R = this.skill('rattle');
    if (this.attacks % this.skill('flood').every === 0) this.go('flood');
    else if (behind && this.tailDist(P) < R.reach + 0.15) this.go('rattle');
    else if (this.attacks % 3 === 0 || d > this.skill('strike').reach) this.go('coil');
    else this.go('strike');
  }
  behind(P) { const h = this.pos0(); return abs(turn(atan2(P.x - h.x, P.z - h.z) - this.yaw)) > 2.1; }
  tailDist(P) { const p = this.model.points, i = Math.round((LONG - TAIL) / SEG); return hypot(p[i * 3] - P.x, p[i * 3 + 2] - P.z); }

  // Strike: rears back into an S with its crown wide, the lane fills; it holds still, shoots, and sticks its fangs in the soil
  strike(dt, P) {
    const S = this.skill('strike'), wind = this.angry ? S.angryWindup : S.windup, stuck = this.angry ? S.angryStuck : S.stuck;
    const H = this.hd, lunge = 0.13, still = min(S.lock, 0.2), U = this.model.uniforms;
    if (this.sub === 0) {                                   // winding up
      const k = this.st / wind, L = this.lead;
      if (this.st < dt * 1.5) { sfx.tangleHiss(0.8); this.foot0 = H.clone(); this.aim = null; }
      this.look_(dt, 1, -0.04, 0.1);
      U.uHeat.value = min(1, U.uHeat.value + dt * 2.5);
      this.ease('neck', NECK, 7, dt); this.ease('pitch', -0.30, 6, dt); this.ease('jaw', 0.25 + 0.65 * smooth(0.45, 0.8, k), 9, dt); this.flare = smooth(0.18, 0.42, k);
      if (this.st < wind - S.lock) { this.face(dt, P.x, P.z, 6); const w = atan2(P.x - this.foot0.x, P.z - this.foot0.z); this.aim = this.aim == null || this.st < dt * 1.5 ? w : this.aim + clamp(turn(w - this.aim), -6 * dt, 6 * dt); }
      const a = this.aim ?? this.look, r = smooth(0, 0.7, k), hold = this.st > wind - still ? 0 : 1, shiver = (1 - hold) * 0.004 * sin(this.t * 90);
      // up and back over its own body, then dead still but for a shiver
      if (hold) this.carry(dt, L.x - sin(a) * (0.12 + 0.34 * r), 0.27 + 0.21 * r, L.z - cos(a) * (0.12 + 0.34 * r), 7); else { H.x += shiver; H.y += shiver; }
      const start = this.laneStart(this.foot0), len = this.laneLen(start, S.reach);
      if (!this.lane) this.lane = this.mark('strip', start, _a.set(S.width, 1, len), a, 'lane', _b.set(S.width, S.height, len));
      this.lane.floor.position.set(start.x, this.floor + 0.003, start.z); this.lane.vol.position.set(start.x, this.floor, start.z);
      this.lane.floor.rotation.y = this.lane.vol.rotation.y = a;
      this.lane.floor.scale.z = this.lane.vol.scale.z = len;
      this.lane.set(k);
      if (this.st >= wind) {
        this.sub = 1; this.st = 0; this.hitDone = false; this.from = start.clone(); this.len = len; sfx.tangleStrike(lunge);
        // from here to there: the snout ends in the soil at the lane's end; the body is thrown forward by what the neck can't reach
        const back = len - HEAD * cos(STUCK_PITCH) * 0.93; this.h0 = H.clone(); this.h1 = V().set(start.x + sin(a) * back, this.floor - sin(STUCK_PITCH) * HEAD * 0.93 + 0.01, start.z + cos(a) * back);
        this.along(NECK, _e); this.shove = clamp(_e.distanceTo(this.h1) - NECK * 0.93, 0.10, 0.6);
      }
      return;
    }
    if (this.sub === 1) {                                   // the lunge: the S goes straight, down the lane
      const u = min(1, this.st / lunge), k = u * u * (1.6 - 0.6 * u), a = this.aim;
      this.flare = max(0, 1 - u * 2.5); this.jaw = 1; this.pitch = mix(-0.30, STUCK_PITCH, smooth(0.45, 1, u)); this.look = a;
      H.lerpVectors(this.h0, this.h1, k); H.y += 0.05 * sin(PI * k);
      const go = this.shove * (k - this.lunged); this.lunged = k;
      this.G.x += sin(a) * go; this.G.z += cos(a) * go; this.yaw += turn(a - this.yaw) * 0.4; this.advance(dt, go, 0.02, 0.9);
      if ((this.streak = !this.streak)) this.hollow.dust(_a.copy(H).setY(this.floor + 0.02), 0.09, 1, 0.15);   // (dust dragged up along the lane)
      if (!this.hitDone && this.st >= lunge) {
        this.hitDone = true; H.copy(this.h1);
        const dir = _d.set(sin(a), 0, cos(a)), start = this.from.setY(this.floor);
        if (laneHits(start, dir, this.len, S.width, S.height, P, this.body)) this.struck(S.dmg, start, S.knock, 'strike', { position: P });
        this.unmark(this.lane); this.lane = null;
        this.pose(0); this.model.snout(_a); this.slam(_a, 1.2); sfx.tangleStuck(); juice.shake(LOOK.num('tanglecrown-strike-shake', 0.18));
        this.sub = 2; this.st = 0; this.lunged = 0; this.strikes = (this.strikes || 0) + 1;
      }
      return;
    }
    const T = this.tail;
    if (this.sub === 2) {                                   // stuck: fangs in the soil, heaving to get them out, its tail thrashing: the opening
      const long = stuck * (this.angry && this.strikes % 2 ? 0.25 : 1), tug = max(0, sin(this.st * 8.5)) ** 3, a = this.aim;
      this.pitch = STUCK_PITCH + 0.05 * tug; this.look = a + 0.10 * sin(this.st * 13) * tug; this.jaw = mix(0.52 + 0.2 * tug, 1, exp(-this.st * 9)); this.flare = 0.25 * tug;
      H.copy(this.h1); H.y += 0.022 * tug; H.x -= sin(a) * 0.03 * tug; H.z -= cos(a) * 0.03 * tug;
      this.ease('neck', 0.8, 3, dt);                        // (its body slides up behind it, bunching to pull)
      this.advance(dt, this.st < long * 0.7 ? dt * 0.10 : 0, 0.05, 0.6);
      T.k = min(1, T.k + dt * 4); T.dir = T.dir0 ??= this.tailWay(); T.up = 0.45 + 0.2 * sin(this.t * 7); T.sweep = 0.9 * sin(this.t * 9); T.lag = 1.4 * cos(this.t * 9); T.shake = 0.7;
      U.uHeat.value = max(0.25, U.uHeat.value - dt * 1.5); this.look_(dt, 0.92, 0, 0.1);
      if (tug > 0.9 && !this.tugged) { this.tugged = true; this.model.snout(_a); this.hollow.dust(_a.setY(this.floor + 0.01), 0.08, 3, 0.3); } else if (tug < 0.1) this.tugged = false;
      if (this.st >= long) { this.sub = 3; this.st = 0; sfx.tangleStuck(); this.model.snout(_a); this.slam(_a, 0.7); }
      return;
    }
    // wrenched free: thrown up and back in a shower of soil, and shaken
    this.ease('jaw', this.st < 0.25 ? 0.8 : 0.05, 8, dt); this.ease('pitch', this.st < 0.25 ? 0.35 : -0.2, 10, dt); this.ease('neck', 0.95, 4, dt); this.ease('flare', this.st < 0.3 ? 0.7 : 0.1, 10, dt);
    this.poise(dt, 0.40 - 0.12 * smooth(0.2, 0.6, this.st), 0.14, 9); this.look += 0.05 * sin(this.st * 34) * exp(-this.st * 5);
    T.shake = 0; T.k = max(0, T.k - dt * 2.5); U.uHeat.value = max(0, U.uHeat.value - dt * 2);
    if (this.st > 0.6) {
      T.dir0 = null;
      if (this.angry && this.strikes % 2) { this.go('strike'); return; }   // (raw, it strikes twice)
      this.go('stalk');
    }
  }
  // which way its tail lies, from where it is raised
  tailWay() { const p = this.model.points, a = Math.floor((LONG - TAIL) / SEG), b = a - 3; return atan2(p[a * 3] - p[b * 3], p[a * 3 + 2] - p[b * 3 + 2]); }
  laneStart(h) { return _c.set(h.x, this.floor, h.z); }
  // how far a strike from `start` reaches: cut short by its husk
  laneLen(start, reach) {
    let len = reach; const a = this.aim ?? this.look, dx = sin(a), dz = cos(a);
    if (this.husk) for (let i = 0; i < this.husk.length; i += 4) {
      const x = this.husk[i] - start.x, z = this.husk[i + 2] - start.z, along = x * dx + z * dz, across = abs(x * dz - z * dx);
      if (along > 0.08 && along < len && across < this.husk[i + 3] + 0.02) len = along - this.husk[i + 3];
    }
    return max(0.12, len);
  }

  // Coil: it races round the jelly and squeezes the ring shut
  coil(dt, P) {
    const S = this.skill('coil'), R = S.radius, lap = TAU * R * 0.97;
    if (this.sub === 0) {                                   // to the ring
      if (this.st < dt * 1.5) { const c = this.ringAt = _a.set(P.x, this.floor, P.z).clone(); this.inside(c, RAD - R - 0.12, TAP + R + 0.08); sfx.tangleSlither(S.windup + 0.6); sfx.tangleHiss(0.6); }
      const c = this.ringAt, h = this.pos0(), a0 = atan2(h.x - c.x, h.z - c.z), gx = c.x + sin(a0) * R, gz = c.z + cos(a0) * R;
      this.slither(dt, gx, gz, 1.5, 0.05, 0.9, 4, 0.01);
      this.face(dt, P.x, P.z, 5); this.ease('neck', 0.5, 5, dt); this.poise(dt, 0.17, 0, 8, 0); this.ease('flare', 0.5, 5, dt); this.ease('pitch', -0.2, 5, dt);
      if (hypot(this.G.x - gx, this.G.z - gz) < 0.04 || this.st > 1.2) { this.sub = 1; this.st = 0; this.ang = atan2(this.G.x - c.x, this.G.z - c.z); this.ring = this.mark('circle', c, _b.set(R, R, R), 0, 'disc', _d.set(R, S.height, R)); }
      return;
    }
    const c = this.ringAt, speed = lap / S.windup, inward = (k) => { const L = this.lead; this.carry(dt, L.x + (c.x - L.x) * k, 0.24, L.z + (c.z - L.z) * k, 9); };   // (its head leaning in over the ring)
    this.look_(dt, 1.12, 0.24, -0.25);                      // (seen from higher, so the gap shows)
    if (this.sub === 1) {                                   // round it, the ring closing
      const go = speed * dt; this.ang += go / R;
      this.G.set(c.x + sin(this.ang) * R, this.floor, c.z + cos(this.ang) * R); this.yaw = this.ang + PI / 2;
      this.advance(dt, go, 0.012, 0.6);
      this.look += clamp(turn(this.bearingTo(P) - this.look), -5 * dt, 5 * dt);   // (its head on the jelly all the way round)
      this.ease('neck', 0.5, 5, dt); inward(0.22); this.ease('jaw', 0.45, 5, dt); this.ease('flare', 0.85, 5, dt); this.ease('pitch', -0.32, 5, dt);
      if ((this.puffT = (this.puffT || 0) - dt) <= 0) { this.puffT = 0.06; this.hollow.dust(_a.copy(this.lead).setY(this.floor + 0.015), 0.10, 1, 0.12); }
      this.ring.set(this.st / S.windup);
      if (this.st >= S.windup) { this.sub = 2; this.st = 0; sfx.tangleSqueeze(); }
      return;
    }
    if (this.sub === 2) {                                   // squeeze
      const k = smooth(0, 1, this.st / 0.16);
      this.squeeze(c, R, k); inward(0.42); this.look += clamp(turn(this.bearingTo(c) - this.look), -8 * dt, 8 * dt); this.ease('jaw', 1, 12, dt); this.flare = 1;
      if (!this.hitDone && k >= 1) {
        this.hitDone = true; this.unmark(this.ring); this.ring = null;
        if (floorShapeHits('circle', c, R * 0.92, S.height, P, this.body)) this.struck(S.dmg, c, S.knock * 0.3, 'coil', { position: P });
        juice.shake(LOOK.num('tanglecrown-coil-shake', 0.12));
        for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; this.hollow.dust(_a.set(c.x + sin(a) * R * 0.75, this.floor + 0.015, c.z + cos(a) * R * 0.75), 0.12, 1, 0.3); if (i % 2) this.fx.burst(_a, LOOK.list('tanglecrown-bits', ['#4a3826', '#2a1e14', '#ff3a12']), 3, 0.006, 0.5, this.floor); }
        juice.feel('impact-big');
      }
      if (this.st > S.squeeze) { this.sub = 3; this.st = 0; }
      return;
    }
    // let go: the ring opens again and it slithers off it
    this.squeeze(c, R, 1 - smooth(0, 1, this.st / 0.4));
    this.slither(dt, this.G.x + sin(this.yaw), this.G.z + cos(this.yaw), 0.55, 0.05, 0.9, 1.5); this.poise(dt, 0.26, 0.05, 5); this.ease('jaw', 0.05, 6, dt); this.ease('flare', 0.15, 6, dt); this.ease('neck', 0.8, 3, dt);
    if (this.st > 0.5) this.go('stalk');
  }
  // (x, z) of p brought between `low` m and `r` m from the middle of the Hollow
  inside(p, r, low = TAP + 0.1) { const dx = p.x - this.C.x, dz = p.z - this.C.z, d = hypot(dx, dz) || 1e-4, k = d > r ? r / d : d < low ? low / d : 1; p.x = this.C.x + dx * k; p.z = this.C.z + dz * k; }
  // the ring's points pulled in toward its middle, and thicker
  squeeze(c, R, k) {
    this.squeezeK = k; const W = this.swell ||= this.bulge ||= new Float32Array(NB);
    for (let i = 0; i < NB; i++) W[i] = 1 + 0.16 * k * (1 + 0.5 * sin(i * 0.55 + this.t * 14));   // (its muscles standing out)
    this.squeezeAt = c; this.squeezeR = R;
  }

  // Rattle: the jelly is behind it. The tail rises and rattles, then lashes across the half circle; pods fly
  rattle(dt, P) {
    const S = this.skill('rattle'), T = this.tail, pts = this.model.points, b = Math.round((LONG - TAIL) / SEG) + 1;
    const base = _a.set(pts[b * 3], this.floor, pts[b * 3 + 2]);
    this.poise(dt, 0.34, 0.12, 5); this.ease('neck', 1, 4, dt); this.face(dt, P.x, P.z, 3.2);   // (it looks back over its body)
    if (this.sub === 0) {
      if (this.st < dt * 1.5) {
        sfx.tangleRattle(S.windup + 0.2); T.dir = atan2(P.x - base.x, P.z - base.z); T.sweep = 0; T.lag = 0; T.up = 0;
        this.rattleAt = base.clone();
        this.half = this.mark('wedge', base, _b.set(S.reach, S.reach, S.reach), T.dir - PI / 2, 'half', _d.set(S.reach, S.height, S.reach), PI / 2);
        this.half.vol.rotation.y = T.dir;
      }
      const k = this.st / S.windup, back = smooth(0.6, 1, k);
      T.k = min(1, T.k + dt * 5); T.up = mix(T.up, 1, 1 - exp(-dt * 7)); T.shake = 1; T.sweep = -1.5 * back; T.lag = -0.8 * back;   // it stands up, blazing, then cocks to one side
      this.ease('flare', 0.55, 6, dt); this.ease('jaw', 0.3, 6, dt); this.look_(dt, 1.08, 0.1, 0);
      this.half.set(k);
      if (this.st >= S.windup) {
        this.sub = 1; this.st = 0; sfx.tangleWhip();
        for (let i = 0; i < S.pods; i++) this.throwPod(P, i);
      }
      return;
    }
    if (this.sub === 1) {                                   // the lash: down and across from one side to the other in 0.28 s, its tip whipping after
      const k = smooth(0, 1, this.st / 0.28); T.up = mix(1, 0.06, smooth(0, 0.35, k)); T.sweep = mix(-1.5, 1.6, k); T.lag = 1.7 * sin(PI * min(1, this.st / 0.34)); T.shake = 0.5;
      if ((this.streak = !this.streak)) this.hollow.dust(_b.fromArray(pts, (NB - 6) * 3).setY(this.floor + 0.02), 0.10, 1, 0.3);
      if (!this.hitDone && this.st > 0.12) {
        this.hitDone = true; this.unmark(this.half); this.half = null;
        const c = this.rattleAt, dx = P.x - c.x, dz = P.z - c.z, d = hypot(dx, dz);
        if (d < S.reach + this.body.radius && dx * sin(T.dir) + dz * cos(T.dir) > -this.body.radius && P.y < this.floor + S.height) this.struck(S.dmg, c, S.knock, 'rattle', { position: P });
        juice.shake(LOOK.num('tanglecrown-whip-shake', 0.1));
        for (let i = 0; i < 5; i++) { const a = T.dir - 1.2 + i * 0.6; this.fx.burst(_b.set(c.x + sin(a) * S.reach * 0.75, this.floor + 0.02, c.z + cos(a) * S.reach * 0.75), LOOK.list('tanglecrown-pod-bits', ['#a48c66', '#6b5a44']), 4, 0.006, 0.6, this.floor); }
      }
      if (this.st > 0.45) { this.sub = 2; this.st = 0; }
      return;
    }
    T.shake = 0; T.up = 0; T.k = max(0, T.k - dt * 3); this.ease('flare', 0.1, 6, dt); this.ease('jaw', 0.04, 6, dt);
    if (this.st > 0.35) this.go('stalk');
  }
  // a dried pod flung from the rattle to burst by the jelly: a small dome
  throwPod(P, i) {
    const S = this.skill('rattle'), a = i * 2.39996 + this.t, d = i ? 0.06 + 0.12 * ((i * 0.618) % 1) : 0;
    const to = _a.set(P.x + sin(a) * d, this.floor, P.z + cos(a) * d); this.inside(to, RAD - 0.08);
    const w = this.mark('circle', to, _b.set(S.podR, S.podR, S.podR), 0, 'dome', S.podR);
    this.pods.push({ at: to.clone(), w, t: -i * 0.09, from: this.rattleAt.clone().setY(this.floor + 0.1), m: this.podMesh() });
  }
  podMesh() {
    const m = new THREE.Mesh(this.podGeo ||= new THREE.IcosahedronGeometry(0.012, 1).scale(1, 1.3, 1), this.podMat ||= new THREE.MeshStandardMaterial({ color: LOOK.color('tanglecrown-pod', '#a48c66'), roughness: 0.85 }));
    m.name = 'fig pod'; m.userData.noCollide = true; this.scene.add(m); return m;
  }
  tickPods(dt, P) {
    const S = this.skill('rattle');
    for (let i = this.pods.length - 1; i >= 0; i--) {
      const p = this.pods[i]; p.t += dt;
      const k = clamp(p.t / S.podDelay); p.w.set(k);
      p.m.visible = p.t > 0; p.m.position.lerpVectors(p.from, p.at, k).y += sin(PI * k) * 0.22; p.m.rotation.x += dt * 12;
      if (k < 1) continue;
      this.unmark(p.w); p.m.removeFromParent(); this.pods.splice(i, 1);
      sfx.tanglePod(); this.fx.impact(_a.copy(p.at).setY(this.floor + 0.01), this.color, 0.02, 6);
      this.fx.burst(_a, LOOK.list('tanglecrown-pod-bits', ['#a48c66', '#6b5a44']), 6, 0.003, 0.35, this.floor);
      if (blastHits(p.at, S.podR, P, this.body)) this.struck(S.podDmg, p.at, 0.6, 'pod', { position: P });
    }
  }

  // Root flood: rears up high, slams its head down, sap floods out along the three roots
  flood(dt, P) {
    const S = this.skill('flood'), H = this.hollow;
    if (this.sub === 0) {
      if (this.st < dt * 1.5) {
        sfx.tangleHiss(1); sfx.tangleFlood(S.windup + S.time);
        this.lanes = H.roots.map((a) => { const at = _a.set(this.C.x + sin(a) * (TAP + 0.04), this.floor, this.C.z + cos(a) * (TAP + 0.04)); const len = RAD - TAP - 0.06; return { a, at: at.clone(), len, w: this.mark('strip', at, _b.set(S.width, ROOT_R * 1.8, len), a, 'lane', _d.set(S.width, S.height, len)) }; });
      }
      const k = this.st / S.windup, L = this.lead, a = this.look, up = smooth(0, 0.6, k), top = smooth(0.82, 1, k);
      this.look_(dt, 1.18, -0.16, 0.1);                     // (back and low: it towers)
      this.ease('neck', NECK, 6, dt); this.carry(dt, L.x - sin(a) * (0.42 + 0.10 * top), 0.30 + 0.42 * up + 0.05 * top, L.z - cos(a) * (0.42 + 0.10 * top), 6);
      this.ease('pitch', 0.10 + 0.35 * top, 6, dt); this.ease('jaw', 0.4 + 0.6 * up, 5, dt); this.flare = smooth(0.15, 0.4, k); this.model.uniforms.uHeat.value = k;
      this.face(dt, P.x, P.z, 2);
      for (const L of this.lanes) L.w.set(k);
      for (let i = 0; i < NB; i++) this.model.sap[i] = smooth(1 - k, 1.05 - k, i / NB) * 1.2;   // the sap runs up it from the tail
      if (this.st >= S.windup) { this.sub = 1; this.st = 0; this.hitDone = false; this.h0 = this.hd.clone(); this.h1 = V().set(L.x + sin(a) * 0.28, this.floor - sin(STUCK_PITCH) * HEAD * 0.9, L.z + cos(a) * 0.28); }
      return;
    }
    if (this.sub === 1) {                                   // the slam
      const u = min(1, this.st / 0.16), k = u * u;
      this.hd.lerpVectors(this.h0, this.h1, k); this.hd.y += 0.10 * sin(PI * k); this.pitch = mix(0.45, STUCK_PITCH, k); this.flare = 1 - 0.6 * k;
      if (!this.hitDone && u >= 1) {
        this.hitDone = true; this.pose(0); this.model.snout(_a); this.slam(_a, 1.9); juice.shake(LOOK.num('tanglecrown-flood-shake', 0.22)); juice.feel('impact-big');
        for (const L of this.lanes) { this.unmark(L.w); this.waves.push({ ...L, t: 0, hit: false }); }
        this.lanes = null; this.model.sap.fill(0);
        this.sub = 2; this.st = 0;
      }
      return;
    }
    this.model.uniforms.uHeat.value = max(0, this.model.uniforms.uHeat.value - dt * 2);
    if (this.st > 0.35) { this.ease('jaw', 0.05, 5, dt); this.ease('pitch', -0.2, 5, dt); this.ease('flare', 0.1, 5, dt); this.poise(dt, 0.26, 0.1, 4); }   // (it lies there a moment, face in the soil)
    if (this.st > S.time + 0.2) this.go('stalk');
  }
  // the sap racing out along a root: it hurts while it passes
  tickWaves(dt, P) {
    const S = this.skill('flood');
    let bright = 0, reach = 0;
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i]; w.t += dt;
      const k = w.t / S.time; reach = max(reach, min(1, k * 1.4)); bright = max(bright, 1 - smooth(0.7, 1.4, k));
      const front = w.len * min(1, k * 1.4), dir = _d.set(sin(w.a), 0, cos(w.a));
      if (!w.hit && laneHits(w.at, dir, front, S.width, S.height, P, this.body)) { w.hit = true; this.struck(S.dmg, _a.copy(w.at).addScaledVector(dir, front), 0.5, 'flood', { position: P }); }
      if ((w.puff = (w.puff || 0) - dt) <= 0 && k < 0.75) { w.puff = 0.05; this.fx.puff(_a.copy(w.at).addScaledVector(dir, front).setY(this.floor + 0.01), LOOK.color('tanglecrown-sap', '#ff3a12'), 0.02, 0.4, 0.6); }
      if (k > 1.4) this.waves.splice(i, 1);
    }
    this.hollow.flood(this.waves.length ? reach : 0, this.waves.length ? bright : 0);
  }

  // At half Health: it stops, writhes, and tears out of its skin, which stays where it lay
  shed(dt, P) {
    const S = this.skill('shed'), U = this.model.uniforms, k = this.st / S.time;
    if (this.st < dt * 1.5) { this.clearWarnings(); this.lane = this.ring = this.half = null; sfx.tangleShed(); this.swell = this.bulge ||= new Float32Array(NB); }
    for (let i = 0; i < NB; i++) { this.swell[i] = 1 + 0.12 * sin(this.t * 9 - i * 0.35) * (1 - smooth(0.55, 0.65, k)); this.model.sap[i] = 0.5 + 0.5 * sin(this.t * 6 - i * 0.2); }
    // it writhes, head thrown from side to side; then out of the old skin in one long pull, and rears up raw over the jelly
    const w = 1 - smooth(0.5, 0.62, k), L = this.lead, q = this.look;
    this.look_(dt, 0.95, -0.1, 0.2); this.ease('neck', 1, 4, dt); this.ease('jaw', k > 0.75 ? 1 : 0.6 + 0.3 * sin(this.t * 7), 8, dt); this.ease('pitch', k > 0.75 ? 0.15 : 0.25 * sin(this.t * 5) * w, 8, dt); this.ease('flare', k > 0.72 ? 1 : 0.35 + 0.3 * sin(this.t * 11), 9, dt);
    this.ruffle = k > 0.6 ? this.ruffle * exp(-dt * 3) : 1; this.face(dt, P.x, P.z, 3);
    this.carry(dt, L.x - sin(q) * 0.15 + cos(q) * 0.24 * sin(this.t * 6.5) * w, 0.30 + 0.10 * sin(this.t * 8) * w + 0.16 * smooth(0.7, 0.85, k), L.z - cos(q) * 0.15 - sin(q) * 0.24 * sin(this.t * 6.5) * w, 9);
    if (k >= 0.6 && !this.husk) {                           // out of it: the husk keeps its shape
      this.swell.fill(1); this.pose(0);
      this.model.shed();
      const p = this.model.points; this.husk = [];
      for (let i = 3; i < NB - 3; i++) this.husk.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], G_(i) * 1.05);
      U.uSplit.value = 1; this.shedDone = true; juice.shake(LOOK.num('tanglecrown-shed-shake', 0.15));
      for (let i = 6; i < NB; i += 12) this.fx.burst(_a.fromArray(p, i * 3), LOOK.list('tanglecrown-husk-bits', ['#b7a684', '#6b5a44']), 5, 0.009, 0.5, this.floor);   // (skin flying all along it)
    }
    if (this.husk) {                                        // and it pulls forward out of it, raw
      U.uShed.value = min(1, U.uShed.value + dt * 2.5); U.uRage.value = U.uShed.value;
      const h = this.pos0(); this.slither(dt, h.x + sin(this.yaw) * 0.6, h.z + cos(this.yaw) * 0.6, k < 0.85 ? 1.3 : 0.5, 0.08, 1.0, 1.8);
    }
    if (k >= 1) { this.model.sap.fill(0); this.go('stalk'); }
  }

  // At 75, 50 and 25%: the walls split at their gaps and roaches pour out
  swarm(n) {
    sfx.tangleSwarm(); sfx.tangleHiss(1); juice.shake(0.1);
    const gaps = this.hollow.gaps;
    (this.queue ||= []).push(...Array.from({ length: n }, (_, i) => ({ a: gaps[i % gaps.length] + (i >= gaps.length ? 0.08 : 0), t: 0.25 + i * 0.07 })));   // (added to: two marks in one hit are two swarms)
  }
  spawnSwarm(dt) {
    if (!this.queue?.length) return;
    for (let i = this.queue.length - 1; i >= 0; i--) {
      const q = this.queue[i]; q.t -= dt; if (q.t > 0) continue;
      const at = _a.set(this.C.x + sin(q.a) * (RAD - 0.06), this.floor + 0.002, this.C.z + cos(q.a) * (RAD - 0.06));
      this.enemies.spawn('roach', at.clone(), 1.3);
      this.hollow.dust(at, 0.11, 4, 0.35);
      this.fx.burst(_b.copy(at).setY(this.floor + 0.04), LOOK.list('tanglecrown-bits', ['#4a3826', '#2a1e14', '#ff3a12']), 4, 0.004, 0.4, this.floor);
      this.queue.splice(i, 1);
    }
  }

  // the tongue: flicked out in twos and threes while it watches
  tongueFlick(dt) {
    if (this.state === 'death' || this.jaw > 0.3) { this.tongue = max(0, this.tongue - dt * 8); return; }
    this.flickT = (this.flickT ?? 1) - dt;
    if (this.flickT <= 0) { this.flickT = 1.2 + ((this.t * 7.13) % 1.6); this.flicks = 2 + ((this.t * 3.7) | 0) % 2; this.flickOn = 0; }
    if (this.flicks > 0) { this.flickOn += dt; this.tongue = sin(min(PI, this.flickOn / 0.18 * PI)); if (this.flickOn > 0.18) { this.flickOn = 0; this.flicks--; } }
    else this.tongue = max(0, this.tongue - dt * 8);
  }

  // Beaten: the fight ends now; it climbs the taproot and coils round it, the Elderbell's light running up from its tail
  die() {
    if (this.dead) return;
    this.dead = true; this.clearWarnings(); this.lane = this.ring = this.half = this.lanes = null; this.queue = null;
    for (const p of this.pods) p.m.removeFromParent(); this.pods.length = 0; this.waves.length = 0;
    this.tail.shake = 0; this.swell = null;
    sfx.tangleDeath(); this.go('death');
  }
  passing(dt) {   // (not `dying`: main.js starts the cat's finish on a Boss's `dying`)
    const U = this.model.uniforms, G = this.G, L = this.lead, q = this.look, rh = WRAP;
    U.uHeal.value = smooth(0.7, 3.2, this.st); U.uSoulK.value = 1 - smooth(1.6, 3, this.st); U.uRage.value = max(0, U.uRage.value - dt); U.uHeat.value = max(0, U.uHeat.value - dt * 2); this.tail.k = max(0, this.tail.k - dt * 2);
    this.ease('ruffle', this.st < 0.6 ? 1 : 0, 6, dt); this.look_(dt, 1.1, -0.1, 0.2);
    if (this.st < 0.95) {                                   // thrown back, crown wide, then down it comes
      const up = smooth(0, 0.3, this.st), down = smooth(0.55, 0.8, this.st); this.ease('neck', NECK, 8, dt);
      this.carry(dt, L.x - sin(q) * (0.4 - 0.55 * down) + cos(q) * 0.12 * sin(this.st * 16) * (1 - down), mix(0.25 + 0.45 * up, 0.075, down), L.z - cos(q) * (0.4 - 0.55 * down) - sin(q) * 0.12 * sin(this.st * 16) * (1 - down), 14);
      this.pitch = mix(0.7 * up, -0.1, down); this.jaw = up * (1 - 0.8 * down); this.flare = up * (1 - down);
      if (down >= 1 && !this.fell) { this.fell = true; this.slam(_e.copy(this.hd), 1.6); juice.shake(LOOK.num('tanglecrown-flood-shake', 0.22)); }
      return;
    }
    this.ease('jaw', 0, 3, dt); this.ease('pitch', 0.15, 2, dt); this.ease('flare', this.climbing ? 0.6 : 0, 3, dt); this.ease('neck', 0.35, 2.5, dt);   // then, quieted, up round the taproot, its crown opening to the light
    const dx = G.x - this.C.x, dz = G.z - this.C.z, d = hypot(dx, dz);
    if (d > rh + 0.02 && !this.climbing) { this.slither(dt, this.C.x, this.C.z, 0.9, 0.06, 0.9, 3, rh); this.face(dt, this.C.x, this.C.z, 3); }
    else {
      this.climbing ||= { a: atan2(dx, dz), h: 0 };
      const go = 0.8 * dt; this.climbing.a += go / rh; this.climbing.h += go / (TAU * rh) * 0.19;
      G.set(this.C.x + sin(this.climbing.a) * rh, this.floor + this.climbing.h, this.C.z + cos(this.climbing.a) * rh);
      this.yaw = this.climbing.a + PI / 2; this.look += turn(this.yaw - this.look) * 0.1; this.advance(dt, go, 0, 0.7);
    }
    this.poise(dt, 0.12, 0, 6, 0.01);
    // the soldiers' lights let go and fly home, up through the hole
    if (this.st > 1.4 && this.st < 3 && (this.soulT = (this.soulT || 0) - dt) <= 0) {
      this.soulT = 0.12; const i = ((this.st * 13) | 0) % NB;
      this.fx.puff(_a.fromArray(this.model.points, i * 3), LOOK.color('tanglecrown-soul', '#9fe8ff'), 0.015, 1.2, 0.8);
    }
  }

  warm() {}
  dispose() {
    this.clearWarnings();
    for (const p of this.pods) p.m.removeFromParent();
    this.podGeo?.dispose(); this.podMat?.dispose();
    this.model.dispose();
  }
}
