// The Underbell's Taken Back: what she does on a Bad Night only (the Deep End), mixed into her class (src/underbell.js).
// Everything she lets out, she takes back. So at the end of a combo, in place of what would have ended it, she goes still and takes back every blow of it:
//
//   the hush   nothing moves, her lamps go down, and one after another, each on a note, the places she struck light up again: the last of them first. It is the order they will come in
//   the rest   every one of those blows once more in that order, one on every half beat, twice as fast as she threw them (waves in pairs, with room to come down from a hop before the next). Once she hangs, she draws the water in with them: wave after wave from the edge, and between two of them an arm for the jelly itself. Then she lies open
//
// A blow is kept as it lands (`threw`), as little as it takes to strike there again: `lane` (Fall), `mid` and `rim` (Drum), `cross` (Turn: where her four arms stopped), `disc` (Reach; and the way
// the Kept swam), `wave` (Toll, Pulse: this time in from the edge). She has the attack only if her numbers do (`attack "takeback"` in her bad-night block, content/bosses.kdl).
import * as THREE from 'three';
import { ARMS, clamp, mix, smooth } from './underbell-body.js';
import { laneHits } from './vfx.js';
import { halfBeat } from './on-beat.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';

const TAU = Math.PI * 2, { sin, cos, atan2, hypot, max, min, abs, PI } = Math;
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _d = V();
const turn = (a) => atan2(sin(a), cos(a)), wide = (b) => b.kind === 'mid' || b.kind === 'rim' || b.kind === 'cross';      // (wide: takes so much of the floor that two at once would leave none)
const QUARTER = PI / 2, DROP = 0.14, UP = 0.14, SET = 0.25;      // s an arm takes to come down, and stays there; and how near landing nothing puts a blow off

export const BACK = {
  threw(kind, at) { if (this.skill('takeback')) this.thrown.push({ kind, ...at }); },
  // whether she takes this combo back now, before the last of it
  gives() { const S = this.skill('takeback'); return !!S && this.combo?.length === 1 && this.round.n % S.every === 0 && this.thrown.length >= S.least; },

  takeback(dt, P) {
    const S = this.skill('takeback'), W = this.want, t = this.st;
    if (this.was === 0) {
      const all = this.thrown.splice(0).slice(-S.most).reverse(), on = this.on = this.beat(S.hush + all.length * S.each); let at = 0, wave = -9, two = false;      // (beats; `wave`: when her last wave was, `two`: it was the second of a pair)
      this.home_ = all.map((b, i) => { const was = all[i - 1], from = at; if (i) at += S.next; if (b.kind === 'wave') { const pair = at - wave <= S.next && !two; if (!pair) at = max(at, wave + S.apart); two = pair; wave = at; } const gap = at - from; return { ...b, at: on + at * this.Q, shown: i && wide(b) && wide(was) ? min(S.shown, gap * this.Q * (b.kind === 'cross' && was.kind === 'cross' ? 1.5 : 1)) : S.shown }; });
      const end = this.home_.at(-1).at; this.rolls = []; if (this.part > 1) for (let u = on, n = 0; u < end; u += S.rolls * this.Q, n++) { if (!this.home_.some((b) => b.kind === 'wave' && abs(b.at - u) < this.Q * (S.apart - 0.1))) this.rolls.push({ kind: 'wave', roll: true, at: u, shown: S.shown }); this.rolls.push({ kind: 'disc', roll: true, seeks: 1 + n % 2, at: u + S.rolls * this.Q / 2, shown: S.seeks }); }
      this.lit = 0; sfx.underHold(on);
    }
    const all = this.home_; if (!all?.length) return this.next(); if (!this.song && dt && this.enemies.timeScale(this) >= 1) this.onward(t); const last = all.at(-1).at;
    if (this.part === 3) W.arms = 'short';
    if (t < this.on) {                                       // all still; where each will come, in the order they will
      this.air = 0; W.clench = this.part > 1 ? 0.35 : 0; W.lamps = mix(0.7, 0.06, smooth(0, 0.4, t));
      for (; this.lit < min(all.length, Math.floor((t - S.hush * 0.5) / S.each) + 1); this.lit++) { sfx.underLampOn(this.lit); this.scar(all[this.lit]); }
    } else { this.air = -0.5; W.lamps = 1.3; if (this.now(this.on)) sfx.underIn(last - this.on); }
    for (const b of all) { const left = b.at - t; if (left < max(b.shown, 0.5) && !b.gone) this.again(b, left, P, S); }
    for (const b of this.rolls) if (b.at - t < b.shown && !b.gone) { if (b.seeks && b.x === undefined) this.seek(b, P); this.again(b, b.at - t, P, S); }
    if (t > last + 0.3 && this.rolls.every((b) => b.gone) && !this.waves.some((w) => w.on)) { this.home_ = null; if (this.part < 3) this.combo = [['limp']]; this.next(); }
  },
  // where the one among them comes down that she never threw: by turns on the jelly, and where it will be
  seek(b, P) { const k = b.seeks > 1 ? b.shown * 0.85 : 0, out = this.def.skills.current[this.part === 2 ? 'bank' : 'inside'], x = P.x + this.ran.x * k, z = P.z + this.ran.z * k, far = min(1, out / (hypot(x, z) || 1)); b.x = x * far; b.z = z * far; },
  // a stun has put her off the song: what is not about to land goes on from the half beat nearest (a mark that is up waits; the hush is never cut short)
  onward(t) {
    this.song = { beat: this.enemies.beat, t: 0 }; const rest = [...this.home_, ...this.rolls].filter((b) => b.at - t > SET); if (!rest.length) return;
    const left = min(...rest.map((b) => b.at)) - t, by = halfBeat(this.enemies, max(SET, t < this.on ? left : left - this.Q / 4)).at - left; if (rest.includes(this.home_[0])) this.on += by; for (const b of rest) b.at += by;
  },
  // the light where blow b came down
  scar(b) {
    const c = this.scarred ||= new THREE.Color(this.color), put = (a, r) => { const x = sin(a) * r, z = cos(a) * r; this.glint(x, z, c); };
    if (b.kind === 'lane') for (let r = 0.16; r < 0.92; r += 0.075) put(b.a, r);
    else if (b.kind === 'cross') for (let k = 0; k < 4; k++) for (let r = 0.4; r < 1.1; r += 0.13) put(b.a + k * QUARTER, r);
    else if (b.kind === 'disc') for (let k = 0; k < 6; k++) this.glint(b.x + 0.04 * sin(k), b.z + 0.04 * cos(k), c);
    else { const r = b.kind === 'mid' ? 0.28 : b.kind === 'rim' ? 0.74 : this.edgeOut(); for (let k = 0; k < 24; k++) put(k / 24 * TAU, r); }
  },
  glint(x, z, c) { this.fx.glow.emit(_a.set(x, this.floorAt(x, z) + 0.012, z), c, 0.075, 0.02, 1.0, 1, _b.set(0, 0.04, 0)); },
  edgeOut() { const T = this.skill('toll'); return this.part === 1 ? T.reach : this.part === 2 ? this.def.skills.current.bank + 0.1 : this.skill('pulse').far; },

  // an arm for bearing `a`: the nearest that has nothing to do; null: none yet
  spare(a) { return this.hand.every(Boolean) ? null : this.armFor(a); },
  // blow b, `left` s before it lands (less than 0: since)
  again(b, left, P, S) {
    const F = this.skill('fall'), D = this.skill('drum'), R = this.skill('spokes'), down = smooth(DROP, 0, left), k = b.k = max(b.k || 0, clamp(1 - left / b.shown)), hot = smooth(0.5, 0.05, left);
    if (left <= 0 && !b.down) { b.down = true; this.kick = 1; b.m = this.unsign(b.m); if (b.more) for (const m of b.more) this.unsign(m); juice.shake(0.09); this.lands(b, P, S); }
    if (left < -UP || b.kind === 'wave' && b.down) { b.gone = true; for (let i = 0; i < ARMS; i++) if (this.hand[i]?.of === b) this.hand[i] = null; return; }
    if (b.kind === 'lane') {
      if (!b.h) { const i = this.spare(b.a); if (i !== null) b.h = this.hand[i] = { of: b, at: 'tree', a: b.a, tilt: -0.2, len: F.reach, w: 16, lag: 0.4, run: 2, light: 1 }; }
      if (b.h) { b.h.tilt = left > DROP ? -0.26 : left > 0 ? -0.26 + (PI / 2 + 0.24) * (1 - left / DROP) ** 2 : PI / 2; b.h.w = left < DROP ? 60 : 16; b.h.lag = left < DROP ? 0.2 : 0.4; b.h.hot = max(hot, 0.3); }
      if (left > 0 && left < b.shown) { b.m ||= this.sign('strip', 0, 0, { width: F.width, len: F.reach, yaw: b.a, height: F.height }); b.m.set(k); }
    } else if (b.kind === 'disc') {
      const y = this.floorAt(b.x, b.z); if (!b.h) { const i = this.spare(atan2(b.x, b.z)); if (i !== null) b.h = this.hand[i] = { of: b, at: 'stab', p: V().set(b.x, y + 0.4, b.z), w: 14, lag: 0.4, run: 2, light: 1 }; }
      if (b.h) { b.h.p.y = y + mix(0.45, -0.012, down); b.h.w = left < DROP ? 60 : 14; b.h.lag = left < DROP ? 0.1 : 0.4; b.h.hot = max(hot, 0.3); }
      if (left > 0 && left < b.shown) { b.m ||= this.sign('disc', b.x, b.z, { r: S.radius, height: S.high, kind: 'disc' }); b.m.set(k); }
    } else if (b.kind === 'cross') {                         // the four of the cross before go on to this one, up and over, by the short way
      const gap = S.next * this.Q; if (left < gap && !b.four) {
        const was = this.home_.findLast((q) => q.four && q.at < b.at && q.at > b.at - gap * 1.5); b.from = was ? b.a - ((turn(b.a - was.a) % QUARTER + QUARTER * 1.5) % QUARTER - QUARTER / 2) : b.a;
        b.four = Array.from({ length: 4 }, (_, i) => { const i_ = was ? was.four[i] : this.spare(b.a + i * QUARTER) ?? i * 2; this.hand[i_] = { of: b, at: 'lie', a: b.from + i * QUARTER, from: R.from, to: R.reach, up: was ? 0 : 0.3, w: 30, lag: 0.3, run: 2, light: 1 }; return i_; }); b.up = was ? 0.16 : 0.34;
      }
      if (b.four) { const u = clamp(1 - left / gap), a = mix(b.from, b.a, smooth(0, 0.75, u)); b.four.forEach((i, n) => { const h = this.hand[i]; if (h?.of !== b) return; h.a = a + n * QUARTER; h.up = left > 0 ? b.up * (b.from === b.a ? 1 - down : sin(PI * u)) + 0.01 : 0; h.w = left < DROP ? 50 : 30; h.hot = max(hot, 0.4); }); }
      if (left > 0 && left < b.shown) { b.more ||= Array.from({ length: 4 }, (_, n) => { const a = b.a + n * QUARTER, r = R.from * 0.8; return this.sign('strip', sin(a) * r, cos(a) * r, { width: R.width, len: R.reach - r, yaw: a, height: R.height }); }); for (const m of b.more) m.set(k); }
    } else if (b.kind === 'wave') { const r = this.edgeOut(); if (left > 0 && left < b.shown) { b.m ||= this.sign('ring', 0, 0, { r, inner: r - 0.1, height: this.skill('toll').height }); b.m.set(k); } }
    else {
      const rim = b.kind === 'rim' ? 1 : 0; if (left < S.next * this.Q && !b.h) { b.h = true; for (let i = rim; i < ARMS; i += 2) { const a = this.model.way(i), r = rim ? 0.74 : 0.27, x = cos(a) * r, z = sin(a) * r, y = this.floorAt(x, z); this.hand[i] = { of: b, at: 'stab', p: V().set(x, y + D.up, z), low: y, w: 20, lag: 0.4, run: 2, light: 1 }; } }
      if (b.h) for (let i = rim; i < ARMS; i += 2) { const h = this.hand[i]; if (h?.of !== b) continue; h.p.y = h.low + D.up * 1.3 * (1 - down) - 0.01; h.w = left < DROP ? 60 : 20; h.lag = left < DROP ? 0.1 : 0.4; h.hot = max(hot, 0.3); }
      if (left > 0 && left < b.shown) { b.m ||= rim ? this.sign('ring', 0, 0, { r: D.reach, inner: D.split, height: D.height }) : this.sign('disc', 0, 0, { r: D.split, height: D.height, kind: 'disc' }); b.m.set(k); }
    }
  },
  lands(b, P, S) {
    const F = this.skill('fall'), D = this.skill('drum'), R = this.skill('spokes'), y = this.floorAt(P.x, P.z); let hit = false; _c.set(0, y - 0.01, 0);
    if (b.kind === 'wave') { const T = this.skill('toll'); this.wave(this.edgeOut(), 0, T.speed * S.faster, -1, false); sfx.underTollBack(); return; }
    if (b.kind === 'lane') { _d.set(sin(b.a), 0, cos(b.a)); sfx.underStab(1); for (const r of [0.35, 0.8]) this.thud(_b.copy(_d).multiplyScalar(r), 0.8); hit = laneHits(_c, _d, F.reach, F.width, F.height, P, this.body); _a.copy(_d).multiplyScalar(max(0.1, hypot(P.x, P.z) - 0.1)); }
    else if (b.kind === 'disc') { sfx.underStab(0.9); this.tilt?.(b.x, b.z, 0.1); this.thud(_b.set(b.x, 0, b.z), 0.9); _a.set(b.x, this.floorAt(b.x, b.z), b.z); hit = hypot(P.x - b.x, P.z - b.z) < S.radius + this.body.radius && P.y - y < S.high; }      // (the whole arm comes down: over it is no way out)
    else if (b.kind === 'cross') { sfx.underStab(0.9); for (let k = 0; k < 4 && !hit; k++) { const a = b.a + k * QUARTER, r = R.from * 0.8; _d.set(sin(a), 0, cos(a)); hit = laneHits(_c.copy(_d).multiplyScalar(r).setY(y - 0.01), _d, R.reach - r, R.width, R.height, P, this.body); } for (let k = 0; k < 4; k++) this.thud(_b.set(sin(b.a + k * QUARTER) * 0.8, 0, cos(b.a + k * QUARTER) * 0.8), 0.7); _a.copy(P).addScaledVector(_d.set(cos(b.a), 0, -sin(b.a)), 0.1); }
    else {      // (as Drum's: its middle decides)
      const rim = b.kind === 'rim', d = hypot(P.x, P.z); sfx.underStab(1); this.ripple = { r: rim ? 0.9 : 0.05, way: rim ? -1 : 1, t: 0 }; for (const h of this.hand) if (h?.of === b) this.thud(_b.copy(h.p), 0.8);
      hit = (rim ? d > D.split - 0.004 : d < D.split + 0.004) && P.y - y < D.height; _a.copy(P).multiplyScalar(rim ? 1.4 : 0.6);
    }
    if (hit) this.struck(S.dmg, _a.setY(P.y), S.knock, 'takeback', P, 0.05, 0.2);
  },
};
