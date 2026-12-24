// The Tanglecrown: the test jungle's Boss (?jungle=1), fought in its Hollow under the Elderbell (jungle-hollow.js).
// Its body is tanglecrown-model.js; its numbers content/bosses.kdl; its sounds the boss-tanglecrown pack (sfx.js tangle*).
//
// The ruler of the jungle: a constrictor grown out of strangler fig. It starts coiled round the Elderbell's taproot,
// pours off it, and hunts the jelly round the Hollow like a real snake: the head held steady while the body flows
// through the path the head took (a trail it lays on the floor; every point of the body follows it), straight and
// slow when it stalks, thrown into wide curves when it rushes. Its body is solid to the jelly; jump over it.
//
//   Strike   it rears and draws its neck back into an S, a lane lights from its head to the jelly; it locks, and the
//            head shoots down the lane. Its fangs stick in the soil for `stuck` s: the opening.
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
import { TanglecrownModel, NB, SEG, LONG, HEAD, girth } from './tanglecrown-model.js';
import { RAD } from './jungle-hollow.js';
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { TeleMaterial, hostile, laneHits, floorShapeHits, blastHits } from './vfx.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { IS_TOUCH } from './touch.js';

const TAU = Math.PI * 2, { sin, cos, atan2, hypot, max, min, abs, exp, PI, sqrt } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const turn = (a) => atan2(sin(a), cos(a));                 // an angle brought to -PI..PI
const STEP = 0.01;                                         // m between the points of the trail its body follows
const KEEP = Math.ceil((LONG + 0.6) / STEP) + 4;           // trail points kept
const NECK = 0.85;                                         // m of it that rears and strikes
const TAIL = 0.6;                                          // m of tail that rattles and lashes
const TAP = 0.16;                                          // m, the taproot's radius
const G_ = (i) => girth(i / (NB - 1));                     // its radius at body point i
const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _m = V(), _push = V(), _dir = V();
let FLAT = null, STRIP = null;                             // the Warnings' floor shapes (unit, shared)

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
    FLAT ||= new THREE.CircleGeometry(1, 48).rotateX(-PI / 2);
    STRIP ||= new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0, 0.5);
    // the trail: a ring of points STEP apart, newest at `head`; the lead (the back of its head, on the floor) runs ahead of it
    this.trail = new Float32Array(KEEP * 3); this.n = 0; this.head = 0;
    this.lead = V(); this.G = V();                          // the lead, and the steady point it weaves about
    this.yaw = 0; this.look = 0; this.phase = 0;            // which way it goes, which way its head looks, the weave's phase
    this.pos = V(); this.r = 0.05; this.near = 0;           // its nearest point to the jelly (what the jelly's attacks aim at)
    this.rear = 0; this.drawBack = 0; this.ext = V(); this.pitch = 0; this.jaw = 0; this.tongue = 0;   // the neck's pose
    this.tail = { lift: 0, shake: 0, sweep: 0, speed: 0, dir: 0, k: 0 };
    this.t = 0; this.state = 'rise'; this.st = 0; this.attacks = 0; this.swarms = 0; this.hurtT = 0;
    this.warn = []; this.pods = []; this.husk = null; this.shedDone = false; this.dyingT = -1;
    this.ring = null; this.waves = [];
    // coiled round the taproot, its head at the top
    const rh = TAP + 0.055, perTurn = TAU * rh, rise = 0.12, a0 = H.turn + PI;
    const total = LONG + 0.05, steps = Math.ceil(total / STEP);
    for (let k = 0; k <= steps; k++) {
      const s = k * STEP, a = a0 + (s / perTurn) * TAU, y = this.floor + (s / perTurn) * rise;
      this.push(this.C.x + sin(a) * rh, y, this.C.z + cos(a) * rh);
    }
    this.lead.fromArray(this.trail, this.head * 3); this.G.copy(this.lead);
    const a = a0 + (total / perTurn) * TAU; this.yaw = this.look = a + PI / 2;   // (round the taproot, the way it was climbing)
    this.coilTop = this.lead.y;
    const ph = IS_TOUCH ? '-phone' : '';
    this.camera = { distance: LOOK.num('tanglecrown-camera-distance' + ph, IS_TOUCH ? 1.05 : 1.25), pitch: LOOK.num('tanglecrown-camera-tilt' + ph, 0.78), ahead: LOOK.num('tanglecrown-camera-ahead', 0.18), wide: LOOK.num('tanglecrown-camera-wide', 8), rise: LOOK.num('tanglecrown-camera-rise', 0.06) };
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
    this.model.uniforms.uFlash.value = 1;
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

  // Lay the body from the trail, then the neck's pose (rearing, drawn back, striking) and the tail's
  pose(dt) {
    const M = this.model, P = M.points, Hd = M.head, t = this.t;
    const fx = sin(this.yaw), fz = cos(this.yaw), sx = cos(this.yaw), sz = -sin(this.yaw);
    const T = this.tail, pivot = LONG - TAIL;
    let px = 0, pz = 0;
    for (let i = 0; i < NB; i++) {
      const s = i * SEG, g = G_(i) * M.fat[i];
      this.along(s, _a);
      let x = _a.x, y = max(_a.y, this.floor) + g * 0.92, z = _a.z;
      if (s < NECK) {                                       // the neck: up, drawn back into an S, or shot out
        const k = 1 - s / NECK, up = smooth(0, 1, k);
        y += this.rear * up * up + 0.012 * sin(t * 1.7 + k * 3) * this.rear;
        const back = this.drawBack * sin(PI * k);
        x += -fx * back * 0.42 * k + sx * this.drawBack * 0.16 * sin(TAU * k);
        z += -fz * back * 0.42 * k + sz * this.drawBack * 0.16 * sin(TAU * k);
        const e = k ** 1.25; x += this.ext.x * e; y += this.ext.y * e; z += this.ext.z * e;
      }
      if (s > pivot) {                                      // the tail: idle curl, rattle, lash
        const j = (s - pivot) / TAIL, w = j * j;
        if (i === Math.round(pivot / SEG) + 1) { px = x; pz = z; }
        const curl = 0.035 * sin(t * 1.3 + j * 4) * w * (1 - T.k);
        x += sx * curl; z += sz * curl;
        y += T.lift * w * 0.16 + T.shake * 0.006 * sin(t * 70 + j * 3) * w;
        if (T.k > 0) {                                     // laid out from its base across the half circle, each point a beat behind
          const sweep = T.dir + T.sweep - 0.5 * (j - 0.5) * T.speed, d = (s - pivot);
          x = mix(x, px + sin(sweep) * d, T.k); z = mix(z, pz + cos(sweep) * d, T.k);
          y = mix(y, this.floor + g * 0.92 + 0.02 * w, T.k * 0.7);
        }
      }
      if (this.squeezeK > 0) {                              // the coil pulled in round its middle
        const c = this.squeezeAt, dx = x - c.x, dz = z - c.z, d = hypot(dx, dz), R = this.squeezeR;
        if (d > R * 0.5 && d < R * 1.6) { const f = 1 - 0.32 * this.squeezeK * smooth(R * 1.6, R * 1.1, d); x = c.x + dx * f; z = c.z + dz * f; }
      }
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    }
    // the head: from the back of the skull (body point 0), looking along its steady `look`, pitched
    Hd.at.fromArray(P, 0);
    const lx = sin(this.look), lz = cos(this.look), cp = cos(this.pitch);
    Hd.F.set(lx * cp, sin(this.pitch), lz * cp).normalize();
    Hd.R.set(cos(this.look), 0, -sin(this.look)).normalize();
    Hd.U.crossVectors(Hd.F, Hd.R).negate();
    if (Hd.U.y < 0) Hd.U.negate();
    Hd.R.crossVectors(Hd.U, Hd.F).negate();
    Hd.jaw = this.jaw; Hd.tongue = this.tongue; Hd.flick = this.tongue > 0.5 ? 1 : 0;
    M.update(dt);
  }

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
    if (!this.climbing) G.y = mix(G.y, this.floor, 1 - exp(-dt * 5));   // (off the taproot, down to the floor)
    this.phase += TAU * go / wave;
    this.amp = mix(this.amp ?? amp, amp, 1 - exp(-dt * 4));
    const w = this.amp * sin(this.phase);
    this.lead.set(G.x + cos(this.yaw) * w, G.y, G.z - sin(this.yaw) * w);
    this.lay();
  }
  // in the Hollow, clear of the walls and the taproot
  keepIn(p) {
    const dx = p.x - this.C.x, dz = p.z - this.C.z, d = hypot(dx, dz) || 1e-6, out = RAD - 0.14, inn = TAP + 0.05;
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
    const m = new THREE.Mesh(shape === 'strip' ? STRIP : FLAT, new TeleMaterial(this.color, shape, half));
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
    this.fx.impact(c, this.color, 0.04, 14);
    this.fx.burst(c, LOOK.list('tanglecrown-bits', ['#6b5a44', '#2b241c', '#ff3a12']), 7, 0.005, 0.45, this.floor);
    juice.feel('impact-big');
  }
  // dirt and bark thrown up where it hits the floor
  slam(at, big = 1) {
    _a.copy(at).setY(this.floor + 0.01);
    this.fx.impact(_a, this.color, 0.03 * big, 10);
    this.fx.puff(_a, LOOK.color('tanglecrown-dust', '#4a3a2a'), 0.05 * big, 0.7, 0.5);
    this.fx.burst(_a, LOOK.list('tanglecrown-bits', ['#6b5a44', '#2b241c', '#ff3a12']), 8, 0.005, 0.5 * big, this.floor);
    this.fx.splat(_a, LOOK.color('tanglecrown-scar', '#1a120c'), 0.03 * big, 'dust');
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
    this.tongueFlick(dt);
    this.pose(dt);
    this.nearest(P);
    if (!this.dead) bus.emit('boss_health', { name: this.B.name, hp: this.hp, maxHp: this.maxHp, shielded: this.state === 'shed', shieldText: 'SHEDDING' });
    return { push: this.solid(player) };
  }
  go(state) {
    this.unmark(this.lane); this.unmark(this.ring); this.unmark(this.half); for (const L of this.lanes || []) this.unmark(L.w);   // (an attack cut short takes its Warning with it)
    this.lane = this.ring = this.half = this.lanes = null;
    if (this.squeezeK) { this.squeezeK = 0; this.model.fat.fill(1); this.model.uniforms.uSqueeze.value = 0; }
    this.state = state; this.st = 0; this.sub = 0; this.hitDone = false; this.lunged = 0;
    if (state !== 'strike') { this.drawBack = 0; this.ext.set(0, 0, 0); }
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
      if (P.y > y + g * 0.85) return;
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

  rise(dt, P) {   // still coiled round the taproot, then it pours off it toward the jelly
    if (this.st < dt * 1.5) { sfx.tangleRise(); this.model.uniforms.uSlit.value = 0.2; }
    this.model.uniforms.uSlit.value = mix(this.model.uniforms.uSlit.value, 0.7, 1 - exp(-dt * 1.5));
    this.ease('rear', this.st < 1.0 ? 0.12 : 0.06, 3, dt);
    this.face(dt, P.x, P.z, 1.5);
    if (this.st > 0.9) {
      const a = this.bearingTo(P); this.yaw += clamp(turn(a - this.yaw), -2 * dt, 2 * dt);
      this.slither(dt, P.x, P.z, 0.55, 0.06, 0.75, 2.2, 0.6);
    }
    if (this.st > 2.4) this.go('stalk');
  }

  // between attacks: it keeps its distance and watches, flowing round the jelly, then picks what to do
  stalk(dt, P) {
    const S = this.skill('stalk'), long = this.angry ? S.angryTime : S.time;
    const h = this.pos0(), d = hypot(P.x - h.x, P.z - h.z), behind = this.behind(P);
    this.ease('rear', 0.09, 3, dt); this.ease('jaw', 0, 6, dt); this.ease('pitch', -0.1, 4, dt);
    const T = this.tail; T.k = max(0, T.k - dt * 3); T.lift = max(0, T.lift - dt * 2); T.shake = 0;
    // circle in toward a spot `near` m from the jelly, round to one side of it
    const side = (this.attacks % 2 ? 1 : -1), a = atan2(h.x - P.x, h.z - P.z) + side * 0.5;
    const gx = P.x + sin(a) * S.near, gz = P.z + cos(a) * S.near;
    const far = d > S.near + 0.5;
    this.slither(dt, gx, gz, far ? S.dash : S.speed * (this.angry ? 1.4 : 1), far ? 0.09 : 0.045, far ? 0.85 : 0.65, far ? 2.4 : 1.8, 0.04);
    if (far && this.st < dt * 1.5) sfx.tangleSlither(1.2);
    this.face(dt, P.x, P.z, 3);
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

  // Strike: rears, draws back into an S, the lane fills; it locks, shoots, and sticks its fangs in the soil
  strike(dt, P) {
    const S = this.skill('strike'), wind = this.angry ? S.angryWindup : S.windup, stuck = this.angry ? S.angryStuck : S.stuck;
    const h = this.pos0(), lunge = 0.13;
    if (this.sub === 0) {                                   // winding up
      const k = this.st / wind;
      if (this.st < dt * 1.5) { sfx.tangleHiss(0.8); this.model.uniforms.uHeat.value = 1; }
      this.ease('rear', 0.24, 5, dt); this.ease('drawBack', 0.35, 4, dt); this.ease('jaw', 0.35 + 0.25 * k, 6, dt); this.ease('pitch', -0.18, 5, dt);
      if (this.st < wind - S.lock) { this.face(dt, P.x, P.z, 6); this.aim = this.look; }
      this.slither(dt, h.x + sin(this.yaw) * 0.01, h.z + cos(this.yaw) * 0.01, 0.02, 0.012, 0.5, 0.5);   // (it holds still, its body bunching)
      const start = this.laneStart(h), len = this.laneLen(start, S.reach);
      if (!this.lane) this.lane = this.mark('strip', start, _a.set(S.width, 1, len), this.aim ?? this.look, 'lane', _b.set(S.width, S.height, len));
      this.lane.floor.position.set(start.x, this.floor + 0.003, start.z); this.lane.vol.position.set(start.x, this.floor, start.z);
      this.lane.floor.rotation.y = this.lane.vol.rotation.y = this.aim ?? this.look;
      this.lane.floor.scale.z = this.lane.vol.scale.z = len;
      this.lane.set(k);
      if (this.st >= wind) { this.sub = 1; this.st = 0; this.hitDone = false; this.from = start.clone(); this.len = len; sfx.tangleStrike(lunge); }
      return;
    }
    if (this.sub === 1) {                                   // the lunge: the neck straightens down the lane
      const k = smooth(0, 1, this.st / lunge), a = this.aim, reach = max(0.05, this.len - HEAD * 0.6);
      this.drawBack = mix(0.35, -0.05, k); this.rear = mix(0.24, 0.02, k); this.jaw = 1; this.pitch = mix(-0.18, -0.55, k);
      this.ext.set(sin(a) * reach * 0.6 * k, -0.01 * k, cos(a) * reach * 0.6 * k);   // the neck straightens, and the body lunges after it
      const go = reach * 0.4 * (k - (this.lunged || 0)); this.lunged = k;
      this.G.x += sin(a) * go; this.G.z += cos(a) * go; this.yaw = mix(this.yaw, this.yaw + turn(a - this.yaw), 0.5); this.advance(dt, go, 0.01, 0.6);
      if (!this.hitDone && this.st >= lunge) {
        this.hitDone = true;
        const dir = _d.set(sin(a), 0, cos(a)), start = this.from.setY(this.floor);
        if (laneHits(start, dir, this.len, S.width, S.height, P, this.body)) this.struck(S.dmg, start, S.knock, 'strike', { position: P });
        this.unmark(this.lane); this.lane = null;
        this.model.snout(_a); this.slam(_a, 1.2); sfx.tangleStuck(); juice.shake(LOOK.num('tanglecrown-strike-shake', 0.18));
        this.sub = 2; this.st = 0; this.lunged = 0; this.strikes = (this.strikes || 0) + 1;
      }
      return;
    }
    if (this.sub === 2) {                                   // stuck: fangs in the soil, its tail thrashing, the opening
      this.jaw = 0.75 + 0.08 * sin(this.t * 30); this.pitch = -0.55;
      this.tail.shake = 1; this.tail.lift = 0.3;
      this.model.uniforms.uHeat.value = max(0, this.model.uniforms.uHeat.value - dt);
      if (this.st >= stuck * (this.angry && this.strikes % 2 ? 0.25 : 1)) { this.sub = 3; this.st = 0; sfx.tangleStuck(); this.model.snout(_a); this.slam(_a, 0.6); }
      return;
    }
    // wrenched free: the neck comes back in
    this.ext.multiplyScalar(exp(-dt * 7)); this.ease('jaw', 0, 8, dt); this.ease('pitch', -0.1, 6, dt); this.ease('rear', 0.1, 6, dt); this.ease('drawBack', 0, 6, dt);
    this.tail.shake = 0;
    if (this.st > 0.5) {
      this.ext.set(0, 0, 0);
      if (this.angry && this.strikes % 2) { this.go('strike'); return; }   // (raw, it strikes twice)
      this.go('stalk');
    }
  }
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
      this.slither(dt, gx, gz, 1.3, 0.04, 0.7, 4, 0.01);
      this.face(dt, P.x, P.z, 5); this.ease('rear', 0.05, 5, dt);
      if (hypot(this.G.x - gx, this.G.z - gz) < 0.04 || this.st > 1.2) { this.sub = 1; this.st = 0; this.ang = atan2(this.G.x - c.x, this.G.z - c.z); this.ring = this.mark('circle', c, _b.set(R, R, R), 0, 'disc', _d.set(R, S.height, R)); }
      return;
    }
    const c = this.ringAt, speed = lap / S.windup;
    if (this.sub === 1) {                                   // round it, the ring closing
      const go = speed * dt; this.ang += go / R;
      this.G.set(c.x + sin(this.ang) * R, this.floor, c.z + cos(this.ang) * R); this.yaw = this.ang + PI / 2;
      this.advance(dt, go, 0.012, 0.6);
      this.look += clamp(turn(this.bearingTo(P) - this.look), -5 * dt, 5 * dt);   // (its head on the jelly all the way round)
      this.ring.set(this.st / S.windup);
      if (this.st >= S.windup) { this.sub = 2; this.st = 0; sfx.tangleSqueeze(); }
      return;
    }
    if (this.sub === 2) {                                   // squeeze
      const k = smooth(0, 1, this.st / 0.18);
      this.squeeze(c, R, k);
      if (!this.hitDone && k >= 1) {
        this.hitDone = true; this.unmark(this.ring); this.ring = null;
        if (floorShapeHits('circle', c, R * 0.92, S.height, P, this.body)) this.struck(S.dmg, c, S.knock * 0.3, 'coil', { position: P });
        juice.shake(LOOK.num('tanglecrown-coil-shake', 0.12));
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; this.fx.puff(_a.set(c.x + sin(a) * R * 0.7, this.floor + 0.01, c.z + cos(a) * R * 0.7), LOOK.color('tanglecrown-dust', '#4a3a2a'), 0.03, 0.6, 0.45); }
      }
      if (this.st > S.squeeze) { this.sub = 3; this.st = 0; }
      return;
    }
    // let go: the ring opens again and it slithers off it
    this.squeeze(c, R, 1 - smooth(0, 1, this.st / 0.4));
    this.slither(dt, this.G.x + sin(this.yaw), this.G.z + cos(this.yaw), 0.45, 0.05, 0.7, 1.5);
    if (this.st > 0.5) { this.hitDone = false; this.squeezeK = 0; this.model.fat.fill(1); this.model.uniforms.uSqueeze.value = 0; this.go('stalk'); }
  }
  // (x, z) of p brought between `low` m and `r` m from the middle of the Hollow
  inside(p, r, low = TAP + 0.1) { const dx = p.x - this.C.x, dz = p.z - this.C.z, d = hypot(dx, dz) || 1e-4, k = d > r ? r / d : d < low ? low / d : 1; p.x = this.C.x + dx * k; p.z = this.C.z + dz * k; }
  // the ring's points pulled in toward its middle, and thicker
  squeeze(c, R, k) {
    this.squeezeK = k;
    for (let i = 0; i < NB; i++) this.model.fat[i] = 1 + 0.18 * k;
    this.model.uniforms.uSqueeze.value = k;
    this.squeezeAt = c; this.squeezeR = R;
  }

  // Rattle: the jelly is behind it. The tail rises and rattles, then lashes across the half circle; pods fly
  rattle(dt, P) {
    const S = this.skill('rattle'), T = this.tail, pts = this.model.points, b = Math.round((LONG - TAIL) / SEG) + 1;
    const base = _a.set(pts[b * 3], this.floor, pts[b * 3 + 2]);
    if (this.sub === 0) {
      if (this.st < dt * 1.5) {
        sfx.tangleRattle(S.windup + 0.2); T.dir = atan2(P.x - base.x, P.z - base.z);
        this.rattleAt = base.clone();
        this.half = this.mark('wedge', base, _b.set(S.reach, S.reach, S.reach), T.dir - PI / 2, 'half', _d.set(S.reach, S.height, S.reach), PI / 2);
        this.half.vol.rotation.y = T.dir;
      }
      T.lift = min(1, T.lift + dt * 4); T.shake = 1;
      this.ease('rear', 0.12, 4, dt);
      this.face(dt, P.x, P.z, 2.5);                         // (it looks back over its body)
      this.half.set(this.st / S.windup);
      if (this.st >= S.windup) {
        this.sub = 1; this.st = 0; T.shake = 0; T.sweep = -1.5; T.speed = 0; sfx.tangleWhip();
        for (let i = 0; i < S.pods; i++) this.throwPod(P, i);
      }
      return;
    }
    if (this.sub === 1) {                                   // the lash: across from one side to the other in 0.28 s
      const k = smooth(0, 1, this.st / 0.28); T.k = min(1, this.st / 0.06); T.sweep = mix(-1.5, 1.5, k); T.speed = 3.2 * (1 - abs(2 * k - 1)); T.lift = 0.4;
      if (!this.hitDone && this.st > 0.12) {
        this.hitDone = true; this.unmark(this.half); this.half = null;
        const c = this.rattleAt, dx = P.x - c.x, dz = P.z - c.z, d = hypot(dx, dz);
        if (d < S.reach + this.body.radius && dx * sin(T.dir) + dz * cos(T.dir) > -this.body.radius && P.y < this.floor + S.height) this.struck(S.dmg, c, S.knock, 'rattle', { position: P });
        juice.shake(LOOK.num('tanglecrown-whip-shake', 0.1));
        this.fx.burst(_b.copy(c).setY(this.floor + 0.02), LOOK.list('tanglecrown-pod-bits', ['#a48c66', '#6b5a44']), 6, 0.004, 0.6, this.floor);
      }
      if (this.st > 0.45) { this.sub = 2; this.st = 0; }
      return;
    }
    T.k = max(0, T.k - dt * 3); T.lift = max(0, T.lift - dt * 2);
    if (this.st > 0.35) { this.hitDone = false; this.go('stalk'); }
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
        this.lanes = H.roots.map((a) => { const at = _a.set(this.C.x + sin(a) * (TAP + 0.04), this.floor, this.C.z + cos(a) * (TAP + 0.04)); const len = RAD - TAP - 0.06; return { a, at: at.clone(), len, w: this.mark('strip', at, _b.set(S.width, 1, len), a, 'lane', _d.set(S.width, S.height, len)) }; });
      }
      const k = this.st / S.windup;
      this.ease('rear', 0.42, 3, dt); this.ease('pitch', 0.25, 3, dt); this.ease('jaw', 0.8, 4, dt);
      this.face(dt, P.x, P.z, 2);
      for (const L of this.lanes) L.w.set(k);
      for (let i = 0; i < NB; i++) this.model.sap[i] = smooth(1 - k, 1.05 - k, i / NB) * 1.2;   // the sap runs up it from the tail
      if (this.st >= S.windup) { this.sub = 1; this.st = 0; this.hitDone = false; }
      return;
    }
    if (this.sub === 1) {                                   // the slam
      const k = smooth(0, 1, this.st / 0.12);
      this.rear = mix(0.42, 0.03, k); this.pitch = mix(0.25, -0.6, k);
      if (!this.hitDone && k >= 1) {
        this.hitDone = true; this.model.snout(_a); this.slam(_a, 1.6); juice.shake(LOOK.num('tanglecrown-flood-shake', 0.22)); juice.feel('impact-big');
        for (const L of this.lanes) { this.unmark(L.w); this.waves.push({ ...L, t: 0, hit: false }); }
        this.lanes = null; this.model.sap.fill(0);
        this.sub = 2; this.st = 0;
      }
      return;
    }
    this.ease('jaw', 0.1, 4, dt); this.ease('pitch', -0.1, 4, dt); this.ease('rear', 0.08, 4, dt);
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
    if (this.st < dt * 1.5) { this.clearWarnings(); this.lane = this.ring = this.half = null; this.ext.set(0, 0, 0); this.drawBack = 0; sfx.tangleShed(); this.model.fat.fill(1); }
    for (let i = 0; i < NB; i++) { this.model.fat[i] = 1 + 0.08 * sin(this.t * 9 - i * 0.35) * (1 - smooth(0.55, 0.65, k)); this.model.sap[i] = 0.5 + 0.5 * sin(this.t * 6 - i * 0.2); }
    this.ease('rear', 0.15, 3, dt); this.ease('jaw', 0.6 + 0.3 * sin(this.t * 7), 8, dt);
    if (k >= 0.6 && !this.husk) {                           // out of it: the husk keeps its shape
      this.model.fat.fill(1); this.pose(0);
      this.model.shed();
      const p = this.model.points; this.husk = [];
      for (let i = 3; i < NB - 3; i++) this.husk.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], G_(i) * 1.05);
      U.uSplit.value = 1; this.shedDone = true; juice.shake(0.15);
      this.fx.burst(_a.fromArray(p, 30).setY(this.floor + 0.03), LOOK.list('tanglecrown-husk-bits', ['#b7a684', '#6b5a44']), 10, 0.005, 0.5, this.floor);
    }
    if (this.husk) {                                        // and it pulls forward out of it, raw
      U.uShed.value = min(1, U.uShed.value + dt * 2.5); U.uRage.value = U.uShed.value;
      const h = this.pos0(); this.slither(dt, h.x + sin(this.yaw) * 0.3, h.z + cos(this.yaw) * 0.3, 0.9, 0.08, 0.8, 1.5);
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
      this.fx.puff(at, LOOK.color('tanglecrown-dust', '#4a3a2a'), 0.04, 0.6, 0.55);
      this.fx.burst(_b.copy(at).setY(this.floor + 0.04), LOOK.list('tanglecrown-bits', ['#6b5a44', '#2b241c', '#ff3a12']), 4, 0.004, 0.4, this.floor);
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
    this.ext.set(0, 0, 0); this.drawBack = 0; this.tail.k = 0; this.model.fat.fill(1);
    sfx.tangleDeath(); this.go('death');
  }
  passing(dt) {   // (not `dying`: main.js starts the cat's finish on a Boss's `dying`)
    const U = this.model.uniforms, rh = TAP + 0.055;
    U.uHeal.value = smooth(0.3, 3.2, this.st); U.uSoulK.value = 1 - smooth(1.6, 3, this.st); U.uRage.value = max(0, U.uRage.value - dt);
    this.ease('jaw', 0, 3, dt); this.ease('rear', 0, 2, dt); this.ease('pitch', 0.3, 2, dt);
    const G = this.G, dx = G.x - this.C.x, dz = G.z - this.C.z, d = hypot(dx, dz);
    if (d > rh + 0.02 && !this.climbing) { this.slither(dt, this.C.x, this.C.z, 0.7, 0.06, 0.8, 3, rh); this.face(dt, this.C.x, this.C.z, 3); }
    else {                                                   // up round the taproot
      this.climbing ||= { a: atan2(dx, dz), h: 0 };
      const go = 0.5 * dt; this.climbing.a += go / rh; this.climbing.h += 0.046 * dt;
      G.set(this.C.x + sin(this.climbing.a) * rh, this.floor + this.climbing.h, this.C.z + cos(this.climbing.a) * rh);
      this.yaw = this.climbing.a + PI / 2; this.look = mix(this.look, this.yaw, 0.1); this.advance(dt, go, 0, 0.7);
    }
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
