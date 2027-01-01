// The Underbell: the Boss of the Sourmere (?mire=1), a jelly as old as the Elderbell, fought on her own body and then under it.
// Her body is underbell-model.js and how it lies and moves underbell-body.js; what she does is underbell-attacks.js, the jellies she keeps underbell-kept.js;
// her numbers content/bosses.kdl; how the jelly gets to her mire-hush.js.
//
// One rule: everything she lets out, she takes back. Each attack goes out from her on a breath out and comes home on the breath in, and the water she
// breathes goes with it: `air` (1 out .. -1 in) carries the jelly at about a third of its own speed. A living root holds it still (`hold`), but keeps nothing off it.
//
//   part 1   on her back, a dish the jelly stands on, held down by four roots: Fall, Toll, Sting, Drum, then Close
//   part 2   from `turn.at` of her Health: the roots tear, she tips it off, rolls over in the air and hangs the right way up: Turn, Reach, then Drop, with Toll and Sting laid over them
//   part 3   from `settle.at`: her bell comes down over it, and the ones she keeps swim its own way after it: the Kept, Pulse; at `held.at`, the Held breath
//   She fights in combos (`combos` in content/bosses.kdl): attacks that run straight on into each other, each blow on a beat of the fight's song, the last leaving her open.
//   On a Bad Night (the Deep End) she also takes a whole combo back, blow for blow (underbell-back.js).
//   At the start of parts 2 and 3 bugs walk in to her asleep; each that gets there heals her.
//   Beaten, she stops in the middle of a breath, and the Elderbell's beat comes down the great root and takes her over.
//
// (Not `dying` for any method here: main.js starts the cat's finish on a Boss's `dying`)
import * as THREE from 'three';
import { UnderbellModel } from './underbell-model.js';
import { ARMS, HANGS, LIES, NODES, Skin, clamp, girth, mix, smooth } from './underbell-body.js';
import { ATTACKS } from './underbell-attacks.js';
import { BACK } from './underbell-back.js';
import { caughtUp, ranBy } from './on-beat.js';
import { Kept, MOST } from './underbell-kept.js';
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { TeleMaterial, hostile } from './vfx.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { IS_TOUCH } from './touch.js';

const TAU = Math.PI * 2, { sin, cos, hypot, max, min, abs, exp, PI } = Math;
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V(), _b2 = V(), _dir = V(), _push = V(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const EDGE = 0.92;                                  // how far out on her the jelly can stand
const LOUD = new Set(['close', 'tear', 'drop', 'settle', 'hold', 'home']);   // what breathes out loud by itself
const AWAY = -60;                                          // where what the jelly stands on is put when it isn't there
const bits = () => LOOK.list('underbell-bits', ['#b9a3c9', '#5d3d6b', '#7fe0d0']);

export class Underbell {
  static bugs = ['roach'];                                 // what walks to her asleep (run.js stageBugs warms them)
  constructor(scene, enemies, fx, B, world) {
    this.scene = scene; this.enemies = enemies; this.fx = fx; this.B = B; this.world = world;
    this.kind = 'underbell'; this.def = CONTENT.bosses.underbell; this.hp = this.maxHp = this.def.hp; this.color = hostile('underbell');
    const mire = this.mire = B.mire, M = this.model = mire.her ||= new UnderbellModel(mire); if (!M.holder.parent) scene.add(M.holder); M.holder.visible = true;
    this.y0 = M.y0; this.C = V().set(0, this.y0, 0);
    this.pos = V(); this.r = 0.07; this.t = 0; this.st = 0; this.state = 'first'; this.part = 1; this.breaths = 0; this.combo = null; this.hurtT = 0; this.dt = 0;
    this.air = 0; this.flow = 0; this.gust = 1; this.held = 0;             // her breath as the jelly feels it: where it is going, how it blows now, how much harder than usual; how firmly a root holds the jelly
    this.hand = new Array(ARMS).fill(null);                                 // what each arm is doing (underbell-attacks.js `place`); null: nothing of its own
    this.warn = []; this.signs = []; this.waves = []; this.seeds = []; this.holes = []; this.queue = []; this.walkers = []; this.thrown = [];
    this.want = {}; this.lamps = 0.7; this.told = 0; this.healed = mire.freed || 0;
    this.kept = new Kept(scene, mire, this);
    this.shapes(mire);
    M.awake(); this.rest = { y: this.y0 + LIES }; M.at.set(0, this.rest.y, 0); M.q.identity();
    const ph = IS_TOUCH ? '-phone' : '', view = (n, d, p, a) => ({ distance: LOOK.num(`underbell-camera-distance-${n}${ph}`, d), pitch: LOOK.num(`underbell-camera-tilt-${n}`, p), ahead: LOOK.num(`underbell-camera-ahead-${n}`, a) });
    this.views = [view(1, 0.95, 0.75, 0.25), view(2, 1.3, 0.42, 0.42), view(3, 0.98, 0.62, 0.12)];
    this.camera = { ...this.views[0], wide: LOOK.num('underbell-camera-wide', 4), rise: 0, blur: LOOK.num('underbell-camera-blur', 0.25) };
    this.outro = LOOK.num('underbell-outro', 9500);          // ms: the run waits, and keeps this view, while she comes back
    this.nearest(_a.set(0, this.y0, 0.6));
  }
  // what the jelly stands on while she is on her back, and how high it is, as a picture for the Warnings laid on it
  shapes(mire) {
    const S = new Skin(); for (let i = 0; i < 240; i++) S.step(1 / 60); this.lies = S;
    const line = []; for (let i = 0; i <= 40; i++) { const q = i / 40 * 1.0; line.push(new THREE.Vector2(max(1e-4, q), S.high(q))); } line.push(new THREE.Vector2(1.03, 0.02), new THREE.Vector2(1.0, -0.12), new THREE.Vector2(1e-4, -0.12));
    let m = mire.herSolid; if (!m) { m = mire.herSolid = new THREE.Mesh(new THREE.LatheGeometry(line, 72), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide })); m.name = 'what she is to stand on'; m.userData.noCameraFade = true; this.scene.add(m); this.world?.addCollider(m); }      // (one, for every fight of this bog)
    this.solid_ = m; m.position.set(0, this.y0 + LIES, 0); m.updateMatrixWorld(true);
    const n = 128, w = this.floorWide = 1.4, d = new Uint16Array(n * n);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = ((i + 0.5) / n * 2 - 1) * w, z = ((j + 0.5) / n * 2 - 1) * w, q = hypot(x, z); d[j * n + i] = THREE.DataUtils.toHalfFloat(q < 1.02 ? this.y0 + LIES + S.high(min(q, 0.99)) : mire.land.at(x, z)); }
    this.flat = d.slice(); const t = this.floorMap = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  }

  // and the same as she curls, for the ring that lies on her then: its outer edge comes in with her rim
  refloor(w_) {
    const p = (w_.floor.userData.own ? w_.floor.geometry : (w_.floor.geometry = w_.floor.geometry.clone(), w_.floor.userData.own = true, w_.floor.geometry)).attributes.position, uv = w_.floor.geometry.attributes.uv, far = min(1, (this.model.skin.wide - 0.03) / w_.r), inner = w_.inner / w_.r;
    for (let i = 0; i < p.count; i++) { const x = uv.getX(i) - 0.5, y = uv.getY(i) - 0.5, k = hypot(x, y) * 2, r = inner + (far - inner) * (k - 0.4) / 0.6; p.setX(i, x * 2 / k * r); p.setZ(i, -y * 2 / k * r); } p.needsUpdate = true;
    const n = 128, w = this.floorWide, d = this.floorMap.image.data, K = this.model.skin, top = this.model.at.y, H = this.heights ||= new Uint16Array(182); if (!this.outs) { this.outs = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) this.outs[j * n + i] = Math.round(hypot(i - 63.5, j - 63.5) * 2); }
    for (let i = 0; i < 182; i++) { const q = i / n * w; H[i] = THREE.DataUtils.toHalfFloat(top + K.high(min(q, K.wide - 0.01))); } for (let i = 0; i < n * n; i++) d[i] = H[this.outs[i]]; this.floorMap.needsUpdate = true;
  }

  get position() { return this.pos; }
  center(out = new THREE.Vector3()) { return out.copy(this.pos); }
  get stompTop() { return this.pos.y + this.r; }
  get shots() { return this.seeds; }                       // (what flies: the stories count these)
  get changing() { return this.state === 'tear' || this.state === 'settle'; }
  get immune() { return this.dead || this.changing || this.state === 'hold' && !this.open; }
  get angry() { return this.part > 1; }
  skill(name) { return this.def.skills[name]; }
  leaves() { return Array(MOST).fill('whole'); }          // how she leaves the ones she kept (run.js `selves`): she lets them go, and they are soldiers again
  get breath() { const S = this.skill('breath'); return [S.first, S.second, S.third][this.part - 1]; }

  damage(amount, color = '#fff', feedback = {}) {
    if (this.immune) return;
    this.hp -= amount; this.model.uniforms.uState.value.z = 1;
    this.fx.number(_a.copy(this.pos).setY(this.pos.y + 0.07), amount, color, 16, feedback);
    if (this.hurtT <= 0 && amount >= 8) { this.hurtT = 0.7; sfx.underHurt(); }
    const S = this.def.skills, H = this.maxHp;
    // (each part begins as soon as it is due, whatever she is in the middle of; and nothing carries her past one in a single blow)
    if (this.part === 1 && this.hp <= H * S.turnover.at) { this.hp = max(this.hp, H * S.turnover.at * 0.96); this.go('tear'); }
    else if (this.part === 2 && this.hp <= H * S.settle.at) { this.hp = max(this.hp, H * S.settle.at * 0.92); this.go('settle'); }
    else if (this.part === 3 && !this.heldOnce && this.hp <= H * S.held.at) { this.hp = max(this.hp, H * S.held.at * 0.7); this.heldOnce = true; this.combo = null; this.go('hold'); }
    if (this.hp <= 0) { this.hp = 0; this.die(); }
  }
  heal(share) { if (this.dead) return; this.hp = min(this.maxHp, this.hp + this.maxHp * share); sfx.underHeal(); }

  // ---------------------------------------------------------------- Warnings
  // the floor under (x, z): hers in part 1, else the bog's
  floorAt(x, z) { return this.part === 1 && !this.off ? this.y0 + LIES + this.lies.high(min(hypot(x, z), 0.99)) : this.mire.land.at(x, z); }
  // a floor shape in her colour, laid on what is under it, with the volume over it (vfx.js); `set` fills both, and they go together.
  // disc: r. ring: r, inner. wedge: r, half, yaw. strip: width, len, yaw
  mark(shape, x, z, { r = 1, inner = 0, half = 0.5, width = 0.1, len = 1, yaw = 0, height = 0.1, kind }) {
    const key = shape === 'ring' ? 'ring' + (inner / r).toFixed(2) : shape === 'wedge' ? 'wedge' + half.toFixed(2) : shape, G = (Underbell.geo ||= {}), m = new THREE.Mesh(G[key] ||= flatShape(shape, inner / r, half), new TeleMaterial(this.color, shape === 'ring' ? 'annulus' : shape === 'disc' ? 'circle' : shape, half)), y = this.floorAt(x, z);
    m.position.set(x, y + 0.003, z); m.scale.set(shape === 'strip' ? width : r, 1, shape === 'strip' ? len : r); m.rotation.y = yaw; m.renderOrder = 3; m.name = 'underbell warning'; m.userData.noCollide = m.userData.noCameraFade = true; m.frustumCulled = false;
    if (this.part === 1 && !this.off && m.material.uniforms.uHills) { m.material.uniforms.uHills = { value: this.floorMap }; m.material.uniforms.uHillsMap = { value: new THREE.Vector2(0.5 / this.floorWide, 0.5) }; }
    this.scene.add(m);
    const v = this.fx.volume(this.color, kind || { disc: 'dome', ring: 'annulus', wedge: 'cone', strip: 'lane' }[shape], _c.set(x, y, z), shape === 'strip' ? _d.set(width, height, len) : shape === 'wedge' ? _d.set(r * Math.tan(min(1.3, half)), height, r) : shape === 'disc' && !kind ? r : _d.set(r, height, r)); v.rotation.y = yaw;
    const w = { floor: m, vol: v, inner, x, z, yaw, len, width, height, r, set: (k) => { m.material.progress = v.material.progress = clamp(k); }, turn: (a) => { w.yaw = m.rotation.y = v.rotation.y = a; }, fade: (k) => { m.material.opacity = k; }, move: (X, Z) => { w.x = X; w.z = Z; const y = this.floorAt(X, Z); m.position.set(X, y + 0.003, Z); v.position.set(X, y, Z); }, done: () => { m.removeFromParent(); m.material.dispose(); if (m.userData.own) m.geometry.dispose(); v.removeFromParent(); v.material.dispose(); } };
    this.warn.push(w); return w;
  }
  unmark(w) { if (!w) return null; w.done(); const i = this.warn.indexOf(w); if (i >= 0) this.warn.splice(i, 1); return null; }
  clearWarnings() { for (const w of this.warn) w.done(); this.warn.length = 0; }

  // she caught the jelly. No more than once in `gap` s from the same thing
  struck(amount, from, knock, what, P, launch = 0.06, gap = 0.7) {
    const last = (this.last ||= {}); if (this.t - (last[what] ?? -9) < gap) return false; last[what] = this.t;
    bus.emit('damage_taken', { targetId: PLAYER, amount, source: 'boss', from: 'underbell-' + what, at: from.clone() });
    _dir.subVectors(P, from).setY(0); if (_dir.lengthSq() < 1e-8) _dir.set(0, 0, 1); _dir.normalize(); bus.emit('knockback', { targetId: PLAYER, dir: _dir.clone(), force: knock, launch });
    const c = _b.copy(P).setY(P.y + 0.04); this.fx.impact(c, this.color, 0.07, 22); this.fx.burst(c, bits(), 7, 0.005, 0.45, P.y); juice.feel('impact-big'); return true;
  }
  // where something of hers lands: glass and wet thrown up, a flash in her colour, a ripple through the bog
  thud(at, big = 1) { _a.copy(at); _a.y = this.floorAt(at.x, at.z) + 0.012; this.fx.impact(_a, this.color, 0.05 * big, 16); this.fx.burst(_a, bits(), Math.round(12 * big), 0.0055, 0.6 * min(1.4, big), _a.y); for (let i = 0; i < 3; i++) this.fx.puff(_b2.set(_a.x + (Math.random() - 0.5) * 0.10 * big, _a.y, _a.z + (Math.random() - 0.5) * 0.10 * big), LOOK.color('underbell-mist', '#8d7a9c'), 0.022 * big, 0.5, 0.22); this.mire.ripples?.push(at.x, at.z, 0.06, big); this.mire.weave?.pulse(at.x, at.z, min(1, 0.7 * big)); }

  // ---------------------------------------------------------------- the fight
  update(dt, player) {
    const P = player.position, U = this.model.uniforms, S = this.def.skills; ranBy(this, dt, P); if (this.enemies.timeScale(this) < 1) this.song = null; if (this.song) dt = caughtUp(this.song, this.enemies, dt); this.dt = dt; this.t += dt; this.was = this.st; this.st += dt; this.hurtT -= dt; this.P = P; this.player = player; this.body ||= { radius: player.cfg.radius, height: player.cfg.height };
    U.uState.value.z = max(0, U.uState.value.z - dt * 5);
    // how she holds herself when nothing else is asked: her breath runs through her
    const W = this.want, out = max(0, this.flow), in_ = max(0, -this.flow), one = this.part === 1; W.y = this.rest.y + (one ? 0 : 0.035 * out - 0.03 * in_); W.curl = one ? 0.22 - 0.12 * out + 0.32 * in_ : 0.25; W.shut = 0; W.clench = one ? 0 : 0.55 * out - 0.12 * in_; W.dome = one ? 0 : 1; W.spread = this.part === 3 ? S.settle.spread : 1; W.rate = 3; W.arms = null; W.lamps = 0.7; W.drop = false; W.level = false; W.twist = 0; this.air = 0; this.gust = 1; this.swell = null;
    if (one && !this.off && !this.dead) { const y = this.floorAt(P.x, P.z); if (P.y < y - 0.03) { P.y = y + 0.003; player.velocity.y = max(0, player.velocity.y); } }   // (never under what it stands on)
    this.kept.remember(dt, P, player.facing);
    if (dt || this.st) this[this.state](dt, P);      // (Stunned just as an attack begins, she begins it once)
    // she can be heard to breathe (what empties her or fills her at a stroke says so itself)
    const way = this.air > 0.25 ? 1 : this.air < -0.25 ? -1 : 0; if (way && way !== this.heard && !this.dead) { this.heard = way; if (!LOUD.has(this.state)) way > 0 ? sfx.underOut(this.breath * 0.42) : sfx.underIn(this.breath * 0.42); }
    this.tick(dt, P); this.sleepers(dt, P);
    if (this.dead) this.lamps = W.lamps; else this.lamps += (W.lamps - this.lamps) * (1 - exp(-3 * dt));
    this.flow += (this.air - this.flow) * (1 - exp(-4 * dt)); this.blow(dt);
    this.stance(dt); this.nearest(P);
    const V_ = this.views[this.part - 1], C = this.camera, k = 1 - exp(-1.6 * dt); for (const n of ['distance', 'pitch', 'ahead']) C[n] += ((W['view_' + n] ?? V_[n]) - C[n]) * k; const over = this.lookOver(P, C.distance); if (over > C.pitch) C.pitch += (over - C.pitch) * (1 - exp(-9 * dt)); W.view_distance = W.view_pitch = W.view_ahead = undefined;
    if (!this.dead || this.st < 1.6) bus.emit('boss_health', { name: this.dead && this.st > 1.2 ? null : this.B.name, hp: max(0, this.hp), maxHp: this.maxHp, shielded: this.immune && !this.dead, shieldText: this.state === 'hold' ? 'HOLDING HER BREATH' : 'CHANGING' });
    return { push: this.carry(player) };
  }
  // how far up the eye has to go for the ground behind the jelly not to stand in its way (rad)
  lookOver(P, far) {
    const eye = this.mire.ctx?.camera?.position; if (!eye || this.part === 1 && !this.off) return 0; const dx = eye.x - P.x, dz = eye.z - P.z, l = hypot(dx, dz) || 1, x = dx / l, z = dz / l; let up = 0;
    for (let s = 0.08; s < far; s *= 1.35) for (let w = -1; w <= 1; w++) up = max(up, Math.atan2(this.mire.land.at(P.x + x * s - z * w * 0.08, P.z + z * s + x * w * 0.08) - P.y + 0.03, s)); return min(1.15, up);
  }
  now(t) { return this.st >= t && this.was < t; }      // (`was` is 0 on a state's first frame, and only there: frames are never all as long as each other)
  go(state) { for (const w of this.signs) this.unmark(w); this.signs.length = 0; this.hand.fill(null); this.state = state; this.st = 0; this.song = null; this.open = false; this.over = null; }
  sign(...a) { const w = this.mark(...a); this.signs.push(w); return w; }
  unsign(w) { const i = this.signs.indexOf(w); if (i >= 0) this.signs.splice(i, 1); this.unmark(w); return null; }

  first(dt, P) { this.want.lamps = 1; this.air = 0.6 * sin(min(1, this.st / 1.2) * PI); if (this.st > 1.2) this.next(); }
  // What next: the next attack of her combo, with what is laid over it (`over`, from `late` s in, so that it too is on the beat); out of them, the next combo of this part, and after the last any but the one before.
  // Close, Drop and the Held breath leave her open by themselves
  next() {
    this.breaths++;
    if (this.gives()) return this.go('takeback');
    if (!this.combo?.length) { this.thrown.length = 0; const all = Object.values(this.def.combos)[this.part - 1], n = this.round?.part === this.part ? this.round.n + 1 : 0, can = all.filter((c) => c !== this.lastCombo); this.round = { part: this.part, n }; this.lastCombo = n < all.length ? all[n] : can[Math.floor(Math.random() * can.length)]; this.combo = this.lastCombo.slice(); }
    const [what, over] = this.combo.shift(); this.go(what === 'kept' ? 'keep' : what === 'limp' && this.heldOnce ? 'hold' : what); this.over = over || null; if (over) { const w = this.skill(over).windup; this.late = this.beat(0.3 + w) - w; }
  }
  // spent: she lies open, her lamps low
  limp(dt) {
    this.open = true; const S = this.skill('open'), long = [S.first, S.second, S.third][this.part - 1], k = smooth(0, 0.35, this.st) * smooth(long, long - 0.4, this.st), W = this.want; W.lamps = mix(0.7, 0.1, k); W.arms = 'limp'; W.limp = k; W.curl = mix(W.curl, -0.05, k); W.y -= this.part > 1 ? 0.10 * k : 0; W.clench = mix(W.clench, -0.25, k);
    if (this.st >= long) this.next();
  }

  // ---------------------------------------------------------------- the water she breathes
  // which way it carries the jelly, and whether something living holds it there; and her body, solid to it
  carry(player) {
    const P = player.position, S = this.skill('current'), d = hypot(P.x, P.z) || 1e-4, x = P.x / d, z = P.z / d, one = this.part === 1, R = player.cfg.radius; _push.set(0, 0, 0);
    // whatever moved it, it is never left inside the ground (or under her while she is what it stands on), to fall out of the world
    const least = one && !this.off && d < 0.8 ? this.floorAt(P.x, P.z) - 0.06 : this.mire.land.at(P.x, P.z) - 0.02; if (P.y < least) { P.y = least + 0.022 + (one && !this.off && d < 0.8 ? 0.04 : 0); player.velocity.y = 0; }
    if (this.taken) { this.bound = 9; return _push; }
    const hold = this.dead ? 0 : this.holding(P); if (hold > 0.5 && this.held <= 0.5 && abs(this.flow) > 0.3) sfx.underLampOn(2); this.held += (hold - this.held) * (1 - exp(-14 * this.dt));
    const v = this.dead ? 0 : this.flow * S.speed * this.gust * (1 - this.held); _push.set(x * v, 0, z * v); if (one && v > 0) _push.multiplyScalar(smooth(EDGE, EDGE - 0.1, d)); if (v < 0) _push.multiplyScalar(smooth(0.2, 0.32, d));
    // the edge of where they fight: her rim, or (hanging) the bog's own bank, or the skirt that hangs round it; coming down over the jelly she draws it in from the one to the other, so nobody is left outside
    // (it closes in on a jelly outside it at 0.5 m/s, never all at once: that would put it inside a hill)
    const to = this.dead ? 9 : one ? this.off ? 9 : min(EDGE, this.model.skin.wide - 0.09) : this.part === 2 ? mix(S.bank, S.inside, this.state === 'settle' ? smooth(0.1, 0.9, this.st / this.skill('settle').time) : 0) : S.inside, edge = this.bound = max(to, min(this.bound ?? 9, d) - 0.5 * this.dt), by = d - edge; if (by > 0) { const k = min(1.6, by * 22); _push.x -= x * k; _push.z -= z * k; if (by > 0.07) { P.x = x * (edge + 0.07); P.z = z * (edge + 0.07); } }
    // her arms
    if (!this.dead && !this.changing) for (const A of this.model.arms) for (let n = 1; n < NODES; n++) {
      const o = n * 3, y = A.x[o + 1], g = girth(n / (NODES - 1)) * A.thin * 0.85 + R; if (P.y > y + g * 0.8 || P.y + 0.09 < y - g) continue; const dx = P.x - A.x[o], dz = P.z - A.x[o + 2], q = dx * dx + dz * dz; if (q >= g * g) continue;
      const l = Math.sqrt(q) || 1e-4, k = (g - l) * 20; _push.x += dx / l * k; _push.z += dz / l * k;
    }
    const l = _push.length(); if (l > 1.6) _push.multiplyScalar(1.6 / l); return _push;
  }
  // 0..1: a living root under it
  holding(P) {
    let best = 9; for (const A of this.model.roots) { A.held = 0; if (!A.lives || A.loose > 0.3) continue; let near = 9; for (let n = 3; n < NODES; n++) { const o = n * 3, dy = P.y - A.x[o + 1]; if (dy > 0.10 || dy < -0.06) continue; near = min(near, this.off2(P, A.x, o)); } if (near < 0.0049) A.held = 1; best = min(best, near); }
    return best < 0.0049 ? 1 : 0;      // (within 7 cm of its middle)
  }
  off2(P, X, o) { const ax = X[o - 3], az = X[o - 1], bx = X[o] - ax, bz = X[o + 2] - az, u = clamp(((P.x - ax) * bx + (P.z - az) * bz) / (bx * bx + bz * bz + 1e-9)), dx = P.x - ax - bx * u, dz = P.z - az - bz * u; return dx * dx + dz * dz; }
  // motes and mist on the water she breathes, so it can be seen which way it goes
  blow(dt) {
    const f = this.flow, low = juice.calm || this.fx.low?.(); if (abs(f) < 0.15 || this.dead) return; this.told += dt * abs(f) * (low ? 14 : 40) * this.gust;
    while (this.told > 1) { this.told--; const a = Math.random() * TAU, r = f > 0 ? 0.15 + 0.6 * Math.random() : 0.45 + 0.55 * Math.random(), y = this.floorAt(cos(a) * r, sin(a) * r) + 0.02 + 0.10 * Math.random() ** 2, v = f * (0.35 + 0.25 * Math.random()) * this.gust; this.fx.glow.emit(_a.set(cos(a) * r, y, sin(a) * r), this.mote ||= new THREE.Color(LOOK.color('underbell-mote', '#a9e4dc')), 0.0055, 0.002, 0.7, 0.45, _b.set(cos(a) * v, 0.02, sin(a) * v)); }
  }

  // ---------------------------------------------------------------- how she holds herself
  stance(dt) {
    const M = this.model, K = M.skin, W = this.want, U = M.uniforms, k = 1 - exp(-W.rate * dt), quick = 1 - exp(-7 * dt), t = this.t;
    // every blow of hers goes through all of her (`kick`), and hanging she sways, and leans the way she strikes
    const kick = this.kick = (this.kick || 0) * exp(-6 * dt); if (!this.changing && !this.dead) { if (this.part === 1) W.curl += 0.3 * kick; else { W.clench += 0.45 * kick; if (!W.level) W.y -= 0.05 * kick; } }
    if (this.q0) this.leaning(dt, W);
    K.curl += (W.curl - K.curl) * quick; K.shut += (W.shut - K.shut) * (1 - exp(-(W.shutRate || 5) * dt)); K.clench += (W.clench - K.clench) * quick; K.dome += (W.dome - K.dome) * k; K.wide_ += (W.spread - K.wide_) * k;
    if (!this.taken) { const L = this.lean; M.at.x = L ? L.x * 0.35 : 0; M.at.z = L ? L.z * 0.35 : 0; M.at.y += (W.y - M.at.y) * (W.drop ? 1 : k); }
    if (W.arms === 'limp') M.droop(W.limp); else if (this.part === 1) M.stand(1 + 0.25 * this.flow + 0.35 * kick); else M.hangDown(W.arms === 'short' ? 0.62 : 1);
    M.grip();
    for (const A of M.arms) {
      const h = this.hand[A.k]; A.w += ((h?.w ?? 7) - A.w) * (1 - exp(-(h?.w > 12 ? 40 : 8) * dt)); A.lag += ((h?.lag ?? 0.62) - A.lag) * quick; if (h) this.place(A, h);
      const hot = h?.hot ?? 0; A.hot += (hot - A.hot) * (1 - exp(-10 * dt)); A.run = h?.run ?? (this.flow < -0.2 ? 0.2 + ((t * 0.9 + A.k * 0.37) % 1.6) : 2); const lit = h?.light ?? this.lamps * (0.8 + 0.2 * sin(t * 1.9 + A.k)); A.light += (lit - A.light) * quick;
      const fold = h?.fold ?? 0; A.fold += (fold - A.fold) * quick;
    }
    for (const A of M.roots) { A.lives = A.k - ARMS === 3 || A.k - ARMS < this.healed; A.light += ((A.lives ? 1 : 0) - A.light) * quick; A.hot += ((A.held || 0) - A.hot) * quick; A.run = 2; }
    const Q = U.uWave.value, w = this.swell; if (w) { Q.x = w.r / K.long; Q.y = w.high; } else Q.y *= exp(-9 * dt);
    M.update(dt);
  }
  // toward (x, z) she leans, by up to `by` rad, for a moment
  tilt(x, z, by) { const l = hypot(x, z) || 1, L = this.lean; if (L) { L.vx += x / l * by * 7; L.vz += z / l * by * 7; } }
  leaning(dt, W) {
    const L = this.lean ||= { x: 0, z: 0, vx: 0, vz: 0 }, t = this.t, by = W.level ? 0 : 0.045, x = by * sin(t * 0.83 + W.twist), z = by * cos(t * 0.61 + W.twist), n = max(1, Math.ceil(dt * 120)), h = dt / n;
    for (let i = 0; i < n; i++) { L.vx += ((x - L.x) * 46 - L.vx * 8.5) * h; L.vz += ((z - L.z) * 46 - L.vz * 8.5) * h; L.x += L.vx * h; L.z += L.vz * h; }
    const a = hypot(L.x, L.z); this.model.q.copy(this.q0); if (a > 1e-5) this.model.q.premultiply(_q.setFromAxisAngle(_dir.set(-L.z / a, 0, L.x / a), min(a, 0.2)));
  }
  // the nearest of her to the jelly that it can reach: what its attacks aim at
  nearest(P) {
    let best = 1e9; const top = P.y + 0.42;
    for (const A of this.model.arms) for (let n = 1; n < NODES; n++) { const o = n * 3, y = A.x[o + 1]; const dx = A.x[o] - P.x, dy = y - P.y - 0.04, dz = A.x[o + 2] - P.z, d = dx * dx + dz * dz + dy * dy * (y > top ? 4 : 0.6); if (d < best) { best = d; this.pos.set(A.x[o], max(y, P.y + 0.03), A.x[o + 2]); this.r = girth(n / (NODES - 1)) * A.thin + 0.03; } }
    this.near = Math.sqrt(best);
  }

  // ---------------------------------------------------------------- the ones who walk to her asleep
  wake8() { const S = this.skill('sleepers'); sfx.underSleepers(); for (let i = 0; i < S.count; i++) this.queue.push({ a: (i + 0.3 * Math.random()) / S.count * TAU, t: 0.2 + i * 0.12 }); }
  sleepers(dt, P) {
    const S = this.skill('sleepers'), D = this.lure ||= { position: V(), center: V(), range: 9 };
    for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; if ((q.t -= dt) > 0) continue; this.queue.splice(i, 1); const x = cos(q.a) * S.from, z = sin(q.a) * S.from, e = this.enemies.spawn('roach', V().set(x, this.mire.land.at(x, z) + 0.004, z), S.tough); if (e) this.walkers.push(e); }
    if (!this.walkers.length) return; D.position.set(0, this.y0, 0); D.center.set(0, this.y0 + 0.03, 0);
    for (let i = this.walkers.length - 1; i >= 0; i--) {
      const e = this.walkers[i]; if (e.dead || this.dead) { this.walkers.splice(i, 1); continue; } e.drawn = D; e.wadeT = 0.2; e.wadeK = 1 - S.pace;
      if (hypot(e.pos.x, e.pos.z) < S.near) { this.walkers.splice(i, 1); _a.copy(e.pos).setY(e.pos.y + 0.03); this.enemies.kill(e, true); this.heal(S.heal); for (let n = 0; n < 5; n++) this.fx.glow.emit(_a, this.lampLight ||= new THREE.Color(LOOK.color('mire-bell-lamp', '#7fe0d0')), 0.02, 0.004, 0.8, 0.9, _b.set((Math.random() - 0.5) * 0.12, 0.3 + 0.2 * Math.random(), (Math.random() - 0.5) * 0.12)); this.fx.number?.(_a, `+${Math.round(S.heal * this.maxHp)}`, LOOK.color('mire-bell-lamp', '#7fe0d0'), 15, {}); }
    }
  }

  warm() { this.warmed = [this.mark('disc', 0, 0.4, { r: 0.1 }), this.mark('strip', 0, 0.4, { width: 0.1, len: 0.3 })]; this.wave(0.4, 1, 0, 1); this.kept.warm(); this.model.awake(); this.model.holder.visible = true; }
  dispose() {
    this.clearWarnings(); this.dropSeeds(); for (const w of this.waves) { w.m.removeFromParent(); w.m.material.dispose(); } this.waves.length = 0; this.kept.dispose(); this.floorMap.dispose(); this.solid_.position.y = AWAY; this.solid_.updateMatrixWorld(true); this.dim?.(0);
    this.model.sleep();
  }
}
// a flat shape 1 m across its middle, in rings fine enough to lie over uneven ground; a ring's own middle is `inner` of the way out
function flatShape(shape, inner, half) {
  if (shape === 'strip') return new THREE.PlaneGeometry(1, 1, 3, 28).rotateX(-PI / 2).translate(0, 0, 0.5);
  if (shape === 'wedge') { const g = new THREE.RingGeometry(1e-4, 1, 40, 20, -half, half * 2).rotateX(-PI / 2).rotateY(-PI / 2); return g; }
  const g = new THREE.RingGeometry(shape === 'ring' ? inner : 1e-4, 1, 96, shape === 'ring' ? 8 : 16);
  if (shape === 'ring') { const p = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), r = hypot(x, y), k = (0.4 + 0.6 * (r - inner) / (1 - inner)) / r * 0.5; uv.setXY(i, x * k + 0.5, y * k + 0.5); } }
  return g.rotateX(-PI / 2);
}
Object.assign(Underbell.prototype, ATTACKS, BACK);
