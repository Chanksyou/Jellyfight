// How the Stillclaw ends (stillclaw.js: its last two states). It is not a death. It never dared to shed; now it does.
//
//   it rears up over the jelly, and all of it gives way: the floor jumps as it comes down, and its claws after it · everything stops · it drags its back round to the jelly, for the first time · a line runs across it · the shell lifts, from behind · out of it climbs a small, soft, pale crab, looks at the jelly, looks round, and goes
//   off to the tide · the rivers it held down break through and run · the soldiers' blocks crack, and their lights go down the root to the Elderbell, all but a few,
//   that go after the small crab · the empty shell stays where it is, and the Shellkin come to it: there is one that will fit them all
//
// All of it goes by the seconds since the last blow (`t`), and is over before `--stillclaw-outro`. The lights are the Sourmere's own (fx.glow, sfx.underSoul), because they are the same thing.
// `settle` (as the hill comes apart) puts a few Shellkin round the rim, where they sit the fight out; `reset` puts the night back.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { HALF, N, CELL, smooth } from './jungle-land.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { SIZE } from './stillclaw-model.js';
import { coloursOf } from './underbell-kept.js';

const { sin, cos, hypot, atan2, max, min, exp, PI } = Math, V = () => new THREE.Vector3(), clamp = (x) => max(0, min(1, x)), mix = (a, b, k) => a + (b - a) * k, wrap = (a) => atan2(sin(a), cos(a));
const _a = V(), _b = V(), _c = V(), UP = new THREE.Vector3(0, 1, 0);
const REARS = 0.42, FALLS = 0.80, DROPS = [0.98, 1.12];                    // s: how long it hangs over the jelly; it is down; and its claws, the big one first
const TURNS = 1.75, TURNED = 3.1, SPLIT = 2.6, LIFT = 3.3, SHOWS = 3.8, OUT = 5.6, WALKS = 6.7;      // s: it turns, and has turned; the line, the shell, the small crab in it, over the edge of it, and off
const BREAKS = 5, COMES = 3;                                             // s: the rivers break through; and how long they take to come in
const GOES = 5.4, MANY = 17, STAY = [2, 8, 13];                          // s: the first light; how many come up out of the salt; and which of those do not go home
const SHELL = 0.6 * SIZE;                                                // m: how far from its middle the empty shell is out of the small crab's way
const KIN = 5;

export class End {
  constructor(rise) { this.rise = rise; this.t = 0; this.kin = []; this.lights = Array.from({ length: 24 }, () => ({ p: V(), v: V(), on: false })); this.tip = [V(), V()]; this.way = [V(), V()]; this.color = new THREE.Color(LOOK.color('stillclaw-soul', '#c9d6f2')); this.bits = LOOK.list('stillclaw-bits', ['#d5dee8', '#9fb0c2', '#f2f6fa']); }
  get shells() { return this.rise.shore.parts.find((p) => p.kin)?.kin; }

  // the Shellkin that lived on the hill, or nearest it, find themselves on its rim
  settle() {
    const S = this.shells; if (!S || this.map) return; const far = (c) => hypot(c.x, c.z); this.map = S.map.slice();
    this.kin = [...S.kin].filter((c) => !c.line && !c.swap).sort((a, b) => far(a) - far(b)).filter((c, i) => i < KIN || far(c) < 1.5);
    this.kin.forEach((c, i) => { const a = this.rise.to + 2.1 + i * 2.39996, r = 1.5 + 0.05 * (i % 3); c.x = sin(a) * r; c.z = cos(a) * r; c.yaw = a + PI; Object.assign(c, { mode: 'rest', wait: 2 + i, after: null, call: 0, stuck: 0, home: { ...c.home, edge: [], kin: [c] } }); S.map[square(c.x, c.z)] = 2; S.body(c, 0); });
    for (const s of S.shells) if (!s.owner && far(s) < 1.5) s.sunk = 1;
  }

  begin(F) {
    const { rise } = this, { salts, wood, shore } = rise, M = F.model; this.F = F; this.t = 0; this.out = 0; this.over = M.now?.tipped || 0; this.up = M.at.y; this.high = M.now?.high || 0.26; M.claws.forEach((c, i) => { this.tip[i].copy(c.tip); this.way[i].copy(c.way); }); this.crumbs = this.said = this.steps = 0;
    // which way the tide is: away from the Elderbell's corner
    const { home } = shore.land; this.tide = atan2(-home.sx, -home.sz); this.line = wood?.deep?.line || [{ x: 1, z: 1 }, { x: home.sx * 3.4, z: home.sz * 3.4 }].reverse();
    // (its back is where it will open: that comes round to the jelly, and a little to the side the tide is on)
    const P = F.P || rise.run.player.position, to = atan2(P.x - M.at.x, P.z - M.at.z); this.from = M.face; this.turn = wrap(to + 0.6 * (Math.sign(wrap(this.tide - to)) || 1) + PI - M.face);
    // the lights: those in the blocks, those it wore, and all the others that lie in the salt
    const L = this.lights, set = (i, at, x, y, z, stay = false) => { const l = L[i]; if (l) Object.assign(l, { on: true, at, stay, own: (i * 0.618) % 1, j: null, gone: false, color: this.color }).p.set(x, y, z); }; for (const l of L) l.on = false;
    let n = 0; for (const b of salts?.stopped || []) set(n, GOES + 0.45 * n++, b.x, b.y, b.z);
    for (let i = 0; i < MANY; i++) { const a = i * 2.39996 + 1, r = 0.75 + 1.5 * ((i * 0.618) % 1), x = sin(a) * r, z = cos(a) * r; set(n++, GOES + 0.5 + 0.12 * i, x, shore.land.at(x, z), z, STAY.includes(i)); }
    this.first = n;
    const T = rise.run?.tpc; this.yaw = T?.yaw; this.own = false; this.view = { distance: F.camera.distance, ahead: F.camera.ahead, pitch: F.camera.pitch };
  }

  // (stillclaw.js calls this once a step, `t` s after the last blow)
  at(t, was, dt, P) {
    const { rise, F } = this, { shore, pan } = rise, now = (s) => t >= s && was < s, U = pan.u.value, y = pan.y; this.t = t; this.body(t);
    if (now(0.02)) sfx.stillStop?.();
    // it is a hill that falls: once, and then its arms
    if (now(FALLS)) { F.dread.dark(0, 5); F.dread.quake(F.at.x, F.at.z, 1.5); F.dread.scar(F.at.x, F.at.z, 0.42); F.dread.spray(_a.set(F.at.x, y, F.at.z), UP, 1.2); F.model.land(1); sfx.stillLand?.(1); juice.shake(0.7); shore.weave.pulse(F.at.x, F.at.z, 1.8); this.dust(F.at.x, F.at.z, 0.5, 18, 2.6); this.dust(F.at.x, F.at.z, 0.3, 9, 1.2); }
    DROPS.forEach((at, i) => { if (!now(at)) return; const c = F.model.claws[i].tip; F.dread.quake(c.x, c.z, i ? 0.5 : 0.9); F.dread.spray(_a.set(c.x, y, c.z), UP, i ? 0.4 : 0.8); sfx.stillSlam?.(i ? 0.4 : 0.7); juice.shake(i ? 0.15 : 0.3); this.dust(c.x, c.z, 0.08, 7, 1.4); });
    if (t > TURNS && t < TURNED && t > TURNS + 0.27 * this.steps) { sfx.stillStep?.(0.5 - 0.05 * this.steps++); if (this.steps % 2) sfx.stillDrag?.(0.4); }
    if (now(SPLIT)) { sfx.stillSplit?.(); juice.shake(0.15); }
    if (now(LIFT)) { sfx.stillLift?.(1.5); juice.shake(0.2); this.dust(F.at.x, F.at.z, 0.42 * SIZE, 10); }
    // its own salt goes as the water comes
    const left = F.salt.standing || F.salt.list; if (left.length && t > BREAKS + 0.5 + 0.3 * this.crumbs) { this.crumbs++; F.salt.crumble(left[0]); }
    if (now(BREAKS)) { juice.shake(0.3); shore.weave.pulse(0, 0, 1.6); this.dust(0, 0, 1.4, 12); for (let i = 0; i < 3; i++) shore.wake(i); }
    if (t > BREAKS) {
      const k = clamp((t - BREAKS) / COMES); U.z = min(U.z, 6.4 * (1 - smooth(0, 0.7, k))); U.w = smooth(0.25, 1.6, (t - BREAKS) / COMES);
      for (let i = 0; i < 3; i++) shore.awake.setComponent(i, max(shore.awake.getComponent(i), k));
    }
    for (const { p, r } of F.model.points) { const dx = P.x - p.x, dz = P.z - p.z, l = hypot(dx, dz) || 1e-4, by = r + 0.03 - l; if (by > 0 && P.y < p.y + r && P.y + 0.08 > p.y - r) { const k = min(by, 0.6 * dt) / l; P.x += dx * k; P.z += dz * k; } }      // (the empty shell is as solid as ever)
    this.small(t, now, dt, P); this.souls(t, was, dt); this.come(t, now, dt); this.look(t, dt, P);
  }
  dust(x, z, r, n, hard = 1) { const { air, shore } = this.rise; for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + 0.4 * sin(i * 9), X = x + cos(a) * r, Z = z + sin(a) * r; air?.puff(0, X, shore.land.at(X, Z) + 0.03, Z, cos(a) * 0.25 * hard, 0.08 * hard, sin(a) * 0.25 * hard, 0.02, 0.12 * hard ** 0.4, 0.9, 0.45); } }

  // it rears as the last blow finds it, and hangs there; its legs go; and when it has dragged itself round, all of it goes slack, and its claws are laid on the ground
  body(t) {
    const { F } = this, M = F.model, W = M.want, y = this.rise.pan.y, down = (a, b) => clamp((t - a) / (b - a)) ** 2.6, haul = clamp((t - TURNS) / (TURNED - TURNS)), k3 = haul * 3 - Math.floor(haul * 3), round_ = haul >= 1 ? 1 : (Math.floor(haul * 3) + smooth(0, 0.75, k3)) / 3, f = M.face = this.from + this.turn * round_, slack = smooth(SPLIT, LIFT + 0.6, t), rears = smooth(0, 0.22, t) * (1 - min(1, this.over * 1.5)), fell = down(REARS, FALLS), up = smooth(TURNS, TURNS + 0.3, t); M.at.y = mix(this.up, y, down(0, FALLS));
    // (its belly on the ground; then just off it, a leg's length at a time)
    W.rate = t < FALLS ? 30 : 8; W.high = mix(mix(this.high, 0.42, rears), 0.13, fell) + 0.045 * up * (1 - slack) + 0.03 * sin(PI * k3) * (haul > 0 && haul < 1); W.pitch = -0.42 * rears * (1 - fell) + 0.10 * fell * (1 - up) + 0.1 * slack; W.roll = 0.12 * fell * (1 - up) + 0.07 * sin(haul * PI * 3) * (1 - slack); W.tipped = this.over * (1 - smooth(0.1, FALLS, t));
    W.growl = 0; W.brows = 0; W.mouth = max(0.35 * (1 - slack), rears * (1 - fell)); W.lids = mix(1.4, 0.25, smooth(FALLS, FALLS + 1, t)) * smooth(SHOWS + 0.4, SHOWS - 0.4, t); W.cracks = rears * (1 - fell) + (1 - smooth(FALLS, FALLS + 1.2, t)) * (0.4 + 0.6 * sin(t * 31) ** 2);
    W.look = _c.set(M.at.x + sin(f), y, M.at.z + cos(f)); W.dim = smooth(FALLS + 0.4, LIFT, t); W.split = smooth(SPLIT, LIFT, t); W.lift = smooth(LIFT, LIFT + 1.5, t);
    // (its claws: flung up; dropped, each by itself; hauled along; laid down)
    M.claws.forEach((c, i) => {
      const side = (i ? -0.40 : 0.40) * SIZE, k = smooth(SPLIT, LIFT + 0.7, t), at = (o, away, wide, high) => o.set(M.at.x + sin(f) * away + cos(f) * side * wide, y + high, M.at.z + cos(f) * away - sin(f) * side * wide); c.guard = false; c.hot = 0; c.w = 14; c.open = mix(t < FALLS ? 0.9 : 0.4, 0.15, k);
      const [from, way] = [this.tip[i], this.way[i]]; at(_a, 0.42 * SIZE, 1.25, 0.72 * SIZE); at(_b, 0.52 * SIZE, 1.05, 0.03); c.to.lerpVectors(from, _a, rears).lerp(_b, down(REARS + 0.12, DROPS[i])); c.way.copy(way).lerp(_a.set(cos(f) * side, 1.6, -sin(f) * side), rears).lerp(_b.set(sin(f), -0.12, cos(f)), max(down(REARS + 0.12, DROPS[i]), k)).normalize(); if (t > REARS && t < DROPS[i] + 0.1) c.w = 40;
    });
  }

  // the small crab: it was in there all the time
  small(t, now, dt, P) {
    const { F, rise } = this, M = F.model, s = M.small, y = rise.pan.y, { land } = rise.shore; if (!s) return; const f = M.face + PI, floor_ = 0.16 * SIZE;      // (f: out over the back, where the shell stands open)
    if (t < SHOWS) { s.show = 0; return; } s.show = smooth(SHOWS, SHOWS + 0.7, t); const W = s.want; W.lids = 1.45;
    if (now(SHOWS + 0.5)) sfx.stillSmall?.();
    if (t < WALKS) {
      const u = clamp((t - OUT) / (WALKS - OUT)), d = 0.02 + (SHELL + 0.02) * u, x = M.at.x + sin(f) * d, z = M.at.z + cos(f) * d, low = max(y, land.at(x, z)); s.face = f; s.at.set(x, mix(y, low, u) + floor_ * (1 - smooth(0.5, 0.95, u)) + 0.05 * sin(PI * clamp(u / 0.7)), z); this.head = f; this.pace = 0;
      W.tall = mix(0.2, 1, smooth(SHOWS + 0.5, SHOWS + 1.1, t)) * (1 - 0.6 * smooth(0, 0.3, u)); W.look = t < 4.95 ? _b.set(P.x, P.y + 0.05, P.z) : _b.set(sin(this.tide) * 6, 0.8, cos(this.tide) * 6); return;
    }
    // to the tide, round whatever is in its way; once it stops, and looks back
    const stops = smooth(8.3, 8.5, t) * smooth(9.7, 9.5, t), at = s.at; let x = sin(this.tide), z = cos(this.tide); const round = (X, Z, r) => { const dx = at.x - X, dz = at.z - Z, l = hypot(dx, dz) || 1, k = smooth(r + 0.16, r, l) * 1.6, side = dx * z - dz * x > 0 ? -1 : 1; x += (dx / l + dz / l * side * 0.8) * k; z += (dz / l - dx / l * side * 0.8) * k; };
    round(M.at.x, M.at.z, SHELL + 0.02); round(P.x, P.z, 0.16); this.pace += ((0.28 * (1 - stops)) - this.pace) * (1 - exp(-5 * dt)); this.head += max(-2.6 * dt, min(2.6 * dt, wrap(atan2(x, z) - this.head)));
    at.x += sin(this.head) * this.pace * dt; at.z += cos(this.head) * this.pace * dt; const d = hypot(at.x - M.at.x, at.z - M.at.z); if (d < SHELL) { at.x += (at.x - M.at.x) / d * (SHELL - d); at.z += (at.z - M.at.z) / d * (SHELL - d); } at.y += (land.at(at.x, at.z) - at.y) * (1 - exp(-14 * dt)); s.face = this.head; W.tall = 0.45 + 0.4 * stops; W.look = stops > 0.3 ? _b.set(P.x, P.y + 0.05, P.z) : _b.set(at.x + sin(this.head), at.y + 0.1, at.z + cos(this.head));
    if ((this.out += dt) > 0.22) { this.out = 0; rise.shore.ripples?.push(at.x, at.z, 0.03, 0.5); }
  }

  // the soldiers: a crack, a light that comes up out of the salt, and along the deep root to its end, and down. A few stand a while, and go the other way
  souls(t, was, dt) {
    const { F, rise } = this, { fx } = F, { land } = rise.shore, { line } = this, s = F.model.small, worn = F.worn;
    for (let i = 0; i < 3; i++) if (was < LIFT + 0.7 + 0.35 * i && t >= LIFT + 0.7 + 0.35 * i && worn.jellies && !worn.jellies[i].dead) { const p = worn.free(i), l = this.lights[this.first + i]; if (p && l) Object.assign(l, { on: true, at: t, stay: false, own: i * 0.3, j: null, gone: false, color: worn.dead?.[i] ? coloursOf(worn.dead[i]).skin : this.color }).p.copy(p); }
    let k = 0; for (const l of this.lights) {
      if (!l.on || t < l.at) continue; const s_ = t - l.at, p = l.p; if (l.j === null) { l.y = p.y; let best = 9; line.forEach((q, i) => { const d = hypot(q.x - p.x, q.z - p.z); if (hypot(q.x, q.z) > 1.05 && d < best) { best = d; l.j = i; } }); l.v.set(0, 0, 0); if (l.y < 0.2) { fx.burst(_a.copy(p).setY(p.y + 0.01), this.bits, 3, 0.005, 0.35, p.y); } else if (l.at >= GOES) { fx.burst(p, this.bits, 9, 0.007, 0.4, land.at(p.x, p.z)); juice.shake(0.06); } }
      if (s_ < 0.9) _a.set(p.x, l.y + 0.34 * smooth(0, 0.9, s_), p.z);
      else if (l.stay) { if (s && s_ > 1.5) { const h = s.face, b = 0.2 + 0.13 * k; _a.set(s.at.x - sin(h) * b + cos(h) * 0.09 * (k - 1) + 0.03 * sin(t * 2 + k * 2), s.at.y + 0.26 + 0.05 * k + 0.02 * sin(t * 3 + k), s.at.z - cos(h) * b - sin(h) * 0.09 * (k - 1)); } else _a.copy(p); }
      else { if (!l.gone) { l.gone = true; sfx.stillGo?.(this.said++ % 5); } l.j = max(0, l.j - dt * 1.15 * (line.length - 1) / (line.at(-1).s || 2.6)); const q = l.j | 0, g = l.j - q, a = line[q], b = line[min(line.length - 1, q + 1)], x = mix(a.x, b.x, g), z = mix(a.z, b.z, g), end = smooth(6, 0, l.j); _a.set(x + 0.07 * sin(s_ * 2 + l.own * 9), land.at(clampTo(x), clampTo(z)) + mix(0.2 + 0.1 * l.own, -0.02, end) + 0.02 * sin(s_ * 3 + l.own * 20), z + 0.07 * cos(s_ * 1.7 + l.own * 7)); if (l.j <= 0 && p.distanceTo(_a) < 0.12) l.on = false; }
      if (l.stay) k++;
      // (it goes no faster than 2 m/s, however far off it has to come from)
      _b.subVectors(_a, p).multiplyScalar(1 - exp(-3 * dt)); const d = _b.length(), most = 2 * dt; if (d > most) _b.multiplyScalar(most / d); if (s_ < 0.9) p.copy(_a); else p.add(_b);
      const show = smooth(0, 0.35, s_) * (l.stay ? 1 : smooth(0, 5, l.j)); fx.glow.hold(p, l.color, 0.055, 0.9 * show); if (Math.random() < dt * 9 * show) fx.glow.emit(p, l.color, 0.014, 0.003, 0.9, 0.7, _b.set(0, -0.03, 0));
    }
  }
  // (once a frame, after shore-salts.js has set them) what is in the blocks blazes up, and goes out
  paint() { const { salts } = this.rise; if (this.t < GOES - 1 || !salts) return; salts.stopped.forEach((b, i) => { const s = this.t - this.lights[i].at; salts.answer[i] = s < 0 ? 0.4 * smooth(-1, -0.2, s) + 1.2 * smooth(-0.25, 0, s) : 1.6 * smooth(0.7, 0, s); }); }

  // the Shellkin come down off the rim to the empty shell
  come(t, now, dt) {
    const S = this.shells, { at } = this.F; if (!S || !this.kin.length || t < 6.1) return;
    if (now(6.1)) { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) if (hypot((i + 0.5) * CELL - HALF, (j + 0.5) * CELL - HALF) < 1.75) S.map[j * N + i] = 2; this.kin.forEach((c, i) => { const a = atan2(c.x - at.x, c.z - at.z) + 0.1 * sin(i * 5); c.tx = at.x + sin(a) * 0.44 * SIZE; c.tz = at.z + cos(a) * 0.44 * SIZE; c.there = false; c.late = 0.25 * i; }); }
    for (const c of this.kin) { c.scare = 0; c.line = c.after = null; if (c.there) { c.mode = 'feed'; c.wait = 9; continue; } if ((c.late -= dt) > 0) continue; c.mode = 'home'; c.stuck = 0; if (S.to(c, c.tx, c.tz, 0.17, dt, 1) < 0.02) c.there = true; }
  }

  // the camera goes out a little as it falls; then in, close and quiet, and comes round to the small crab, unless the player is turning it
  look(t, dt, P) {
    const { F, rise } = this, T = rise.run?.tpc, C = F.camera, s = F.model.small, k = smooth(1.2, 4, t), near = smooth(OUT, WALKS + 1, t); C.distance = this.view.distance * mix(mix(1, 1.2, smooth(0, 0.8, t)), 0.82, near); C.pitch = mix(this.view.pitch, 0.44, k); C.ahead = mix(this.view.ahead, 0.25, k); if (!T) return;
    if (this.own ||= Math.abs(wrap(T.yaw - this.yaw)) > 0.004) return; const to = t > OUT && s ? s.at : F.at, l = hypot(to.x - P.x, to.z - P.z); if (t > 0.6 && l > 0.25) { const by = wrap(atan2(P.x - to.x, P.z - to.z) - T.yaw) * (1 - exp(-1.3 * smooth(0.6, 2, t) * dt)); T.yaw += max(-1.3 * dt, min(1.3 * dt, by)); } this.yaw = T.yaw;
  }

  reset() { if (this.map) this.shells.map.set(this.map); this.map = null; this.kin = []; this.t = 0; this.F = null; }
}
const square = (x, z) => Math.floor((z + HALF) / CELL) * N + Math.floor((x + HALF) / CELL), clampTo = (v) => max(-HALF + 0.05, min(HALF - 0.05, v));

export const ENDING = {
  die() { if (this.dead) return; this.dead = true; this.clearAll(); this.go('beaten'); this.rise.end.begin(this); },
  beaten(dt, P) { this.rise.end.at(this.st, this.was, dt, P); },
};
