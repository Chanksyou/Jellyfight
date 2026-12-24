// The Tanglecrown: the test jungle's Boss (?jungle=1), fought in its Hollow under the Elderbell (jungle-hollow.js).
// Its body is tanglecrown-model.js, and how that lies tanglecrown-body.js; its numbers content/bosses.kdl; its sounds the boss-tanglecrown pack (sfx.js tangle*).
//
// The ruler of the jungle: a crowned constrictor grown out of strangler fig, 4 m of it. It starts coiled round the
// Elderbell's taproot, pours off it, and hunts the jelly round the Hollow like a real snake: the body flows
// through the path its front took (a trail it lays on the floor; every point of the body follows it) and over itself
// where that crosses, while the first metre of it stands up off the ground (`neck`), swaying, its head held level and
// turned on the jelly. However it rears, draws back or lunges, that metre is bent, never stretched (`raise`). No part of
// it ever goes through another (the story never-goes-through-itself). It is solid to the jelly; jump over it.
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
import { Trail, over, hug } from './tanglecrown-body.js';
import { RAD, ROOT_R } from './jungle-hollow.js';
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { TeleMaterial, hostile, laneHits, floorShapeHits, blastHits } from './vfx.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { IS_TOUCH } from './touch.js';

const TAU = Math.PI * 2, { sin, cos, atan2, asin, hypot, max, min, abs, exp, PI, sqrt } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const turn = (a) => atan2(sin(a), cos(a));                 // an angle brought to -PI..PI
const NECK = 1.15;                                         // m of it that stands up to rear and strike, at the most
export const TAIL = 0.8;                                   // m of tail that rattles and lashes
const STUCK_PITCH = -0.62;                                 // how steeply its face is down when its fangs are in the soil
const TAP = 0.16;                                          // m, the taproot's radius
const WRAP = 0.29, RISE = 0.25;                            // coiled round the taproot: m from its middle the front goes round it, and m it climbs in a turn (thicker than its body, so the loops lie clear of each other)
const BEND = 0.30;                                         // m, the tightest it steers
const G_ = (i) => girth(i / (NB - 1));                     // its radius at body point i
const V = () => new THREE.Vector3();
const _a = V(), _b = V(), _c = V(), _d = V(), _e = V(), _m = V(), _push = V(), _dir = V(), _base = V(), _way = V();
// the jelly at P, `R` thick, pushed (_push) out of something `g` thick at (x, y, z)
function shove(P, R, x, y, z, g) {
  if (P.y > y + g * 0.85 || P.y + 0.09 < y - g) return;     // (over it, or under the part of it that is raised)
  const dx = P.x - x, dz = P.z - z, d2 = dx * dx + dz * dz, rr = g + R; if (d2 >= rr * rr) return;
  const d = sqrt(d2) || 1e-4, k = (rr - d) * 22; _push.x += dx / d * k; _push.z += dz / d * k;
}
const PIECES = 12, BENDS = ['tilt', 'turn', 'side', 'rise', 'arch'], WIND = 2.1;   // its raised neck: how many pieces its bends are worked out in, what they are, and how far round (rad) it turns at the most
const TIP = [0, 0, 0, 0];                                  // where a neck bent so brings the skull to, from its foot (x, y, z), and how much floor it goes over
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
    this.trail = new Trail(LONG + 0.1, LONG + 6);                     // the path its body follows (tanglecrown-body.js), laid by the lead (the back of its head, on the floor) as it goes
    this.r_ = new Float32Array(NB); this.lift = new Float32Array(NB); this.soft = new Float32Array(NB); this.shown = new Float32Array(NB); this.stand = new Float32Array(NB * 3); this.own = new Float32Array(NB);   // how thick each point of it is, how far it is lifted over what it crosses (and that eased: for how much floor it covers, and to be seen), where its raised neck stands, and how high it lies on its path
    this.lead = V(); this.G = V();                          // the lead, and the steady point it weaves about
    this.yaw = 0; this.look = 0; this.phase = 0;            // which way it goes, which way its head looks, the weave's phase
    this.pos = V(); this.r = 0.05; this.near = 0;           // its nearest point to the jelly (what the jelly's attacks aim at)
    this.inn = 0.27; this.wound = true;                     // how near the taproot's middle it goes, and whether some of it is still wound up round it
    this.neck = 0.4; this.hd = V(); this.pitch = 0; this.jaw = 0; this.tongue = 0; this.flare = 0; this.ruffle = 0;   // how much of it stands up, where the back of its skull is, and its face; how far its crown is open and its scales are on end
    this.poised = null; this.under = new Float32Array(PIECES); this.faces = 0; this.bend = { tilt: 0, turn: 0, side: 0, rise: 0, arch: 0 }; this.bent = { ...this.bend };   // how its raised neck is held (null: it reaches for `hd`), which way the path under it goes, which way that brings its skull to face, and how it is bent: how steeply it leaves the ground, how far round it turns, how far it swings out to the side, how steeply it goes up, and how far over
    this.tail = { k: 0, up: 0, dir: 0, sweep: 0, lag: 0, shake: 0 };   // how much of the raised pose it has, how high it stands, which way, how far swung, how far its tip trails the swing
    this.t = 0; this.state = 'rise'; this.st = 0; this.attacks = 0; this.swarms = 0; this.hurtT = 0;
    this.warn = []; this.pods = []; this.husk = null; this.shedDone = false; this.dyingT = -1;
    this.ring = null; this.waves = [];
    // wound round the taproot, tail up, its front coming off the bottom loop by where the jelly will stand
    const end = H.turn + PI - 0.55, long = LONG + 1.6;
    for (let k = long, a = end - (long - 0.6) / WRAP; k >= 0; k -= 0.01) {
      const out = smooth(0.7, 0, k), d = WRAP + 0.24 * out; a += 0.01 / d * (1 - 0.3 * out);
      this.trail.push(this.C.x + sin(a) * d, this.floor + max(0, k - 0.75) / (TAU * WRAP) * RISE, this.C.z + cos(a) * d);
      this.yaw = a + PI / 2 - 0.5 * out;
    }
    this.lead.fromArray(this.trail.p, this.trail.head * 3); this.G.copy(this.lead); this.trail.lay(this.lead);
    this.look = H.turn + PI;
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
  along(s, out) { return this.trail.along(s, out); }        // the place `s` m back along its path from the lead

  // Lay the body from the trail, stand its neck up to the head, then the tail
  pose(dt) {
    const M = this.model, P = M.points, Hd = M.head, t = this.t, T = this.tail, pivot = LONG - TAIL, N = this.neck;
    // which way its face is: along its steady `look`, pitched
    const neck = this.faces, look = neck + clamp(turn(this.look - neck), -0.9, 0.9), lx = sin(look), lz = cos(look), cp = cos(this.pitch), sp = sin(this.pitch);
    Hd.F.set(lx * cp, sp, lz * cp); Hd.U.set(-lx * sp, cp, -lz * sp);
    this.quick = (this.state === 'strike' || this.state === 'flood') && this.sub === 1;
    this.raise(N, Hd, dt); const up = this.stood, X = this.stand;
    let tx = 0, ty = 0, tz = 0, hx = 0, hz = 1, s = 0, lx_ = 0, ly_ = 0, lz_ = 0;
    const idle = this.sliding ?? 1, foot = this.tailFoot(pivot), R = this.r_, C = this.C, soft = this.soft, up_ = 1 - exp(-6 * dt);
    if (dt > 0) this.trail.ease(3);
    for (let i = 0; i < NB; i++) soft[i] += (this.lift[i] - soft[i]) * up_;
    for (let i = 0; i < NB; i++) {
      const u = i * SEG, g = R[i] = G_(i) * M.fat[i];
      let x, y, z;
      if (i < up) { x = X[i * 3]; y = X[i * 3 + 1]; z = X[i * 3 + 2]; }
      else {                                               // (where it rises over something it covers less of the floor)
        if (i > up) s += SEG * sqrt(1 - min(0.6, ((soft[i] - soft[i - 1]) / SEG) ** 2)); else s = u;
        this.along(s, _a); x = _a.x; y = max(_a.y, this.floor) + g * 0.92; z = _a.z;
      }
      if (i === foot) { hx = x - P[i * 3 - 3]; hz = z - P[i * 3 - 1]; tx = x; ty = y; tz = z; }
      if (i > foot && T.k > 0) {                           // the tail raised: each bit of it turned up and round from the way it lay, and trailing the swing
        const j = (i - foot) / (NB - foot), whole = min(1, (NB - foot) * SEG / TAIL), most = 2.6 * whole, own = atan2(hx, hz), lies = atan2(x - lx_, z - lz_);
        const up = T.up * 1.5 * smooth(0, 0.55, j) + T.shake * 0.05 * sin(t * 74 + j * 4) * j, sway = 0.10 * sin(t * 2.3 + j * 3) * j * T.up;
        const way = own + clamp(turn(T.dir - own) + T.sweep - T.lag * whole * j * j, -most, most) * smooth(0, 0.6, j) + sway, yaw = lies + turn(way - lies) * T.k, tilt = mix(asin(clamp((y - ly_) / SEG, -1, 1)), up, T.k);
        lx_ = x; ly_ = y; lz_ = z;
        tx += sin(yaw) * cos(tilt) * SEG; ty += sin(tilt) * SEG; tz += cos(yaw) * cos(tilt) * SEG; ty = max(ty, this.floor + g * 0.92); x = tx; y = ty; z = tz;
      } else if (i > foot) {                               // at rest its tip curls and uncurls
        const j = (u - pivot) / TAIL, curl = 0.05 * sin(t * 1.3 + j * 4) * j * j; x += hz * curl; z -= hx * curl; y += 0.015 * j * j * (1 + sin(t * 1.7));
      }
      if (i <= foot) { lx_ = x; ly_ = y; lz_ = z; }
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
      if (i > 2) hug(P, i, g, C, this.floor);
      // muscle bunching along it as it goes, and its scales on end in a wave from the tail when it is roused
      M.fat[i] = (this.swell?.[i] ?? 1) * (1 + 0.035 * idle * sin(this.phase * 1.7 + u * 11));
      M.lift[i] = this.ruffle * (0.55 + 0.45 * sin(u * 7 + t * 11));
    }
    over(P, R, NB, SEG, 0, T.k > 0 ? foot : NB, this.lift, this.own, this.husk, this.inSkin());
    const E = this.shown, most = dt > 0 ? 3 * dt : 9; for (let i = 0; i < NB; i++) { E[i] += clamp(this.lift[i] - E[i], -most, most); P[i * 3 + 1] += E[i] - this.lift[i]; }   // (it goes up and down over things, never all at once)
    this.wound = false; for (let i = up + 6; i < NB && !this.wound; i += 3) this.wound = (T.k === 0 || i < foot) && this.own[i] - this.floor > 0.18 && hypot(P[i * 3] - C.x, P[i * 3 + 2] - C.z) < 0.42;
    Hd.at.fromArray(P, 0);
    Hd.jaw = this.jaw; Hd.tongue = this.tongue; Hd.flick = this.tongue > 0.5 ? 1 : 0; M.flare = this.flare;
    M.uniforms.uShake.value = T.shake;
    M.update(dt);
  }
  // from which point on its tail is raised: from as far forward as nothing lies on it when it begins to rise (NB: it doesn't; a tail that is lain on doesn't thrash)
  tailFoot(pivot) {
    const T = this.tail, P = this.model.points, R = this.r_, from = Math.floor(pivot / SEG);
    if (T.k <= 0) T.foot = 0;
    else if (!T.foot && this.state === 'strike' && this.inSkin() < NB) T.foot = NB;   // (nor does one still in its old skin)
    else if (!T.foot) { T.foot = from; for (let i = NB - 1; i > T.foot; i--) for (let j = 0; j < i - 12; j++) if (hypot(P[i * 3] - P[j * 3], P[i * 3 + 2] - P[j * 3 + 2]) < R[i] + R[j] + 0.06) { T.foot = this.state === 'strike' || i + 3 > NB - 8 ? NB : i + 3; break; } }
    return T.foot || from;
  }
  // from which point of it on it still lies in its old skin
  inSkin() { return this.husk ? (this.trail.gone - this.shedAt) / SEG : NB; }
  // how high the middle of something `g` thick lies at (x, z), on whatever of it is there from point `from` on back
  restAt(x, z, g, from) {
    const P = this.model.points, R = this.r_, end = this.tail.k > 0 ? Math.floor((LONG - TAIL) / SEG) : NB; let y = this.floor + g * 0.92;   // (its raised tail goes over its neck, not under)
    for (let j = from; j < end; j++) { const dx = P[j * 3] - x, dz = P[j * 3 + 2] - z, q = (g + R[j]) ** 2 - dx * dx - dz * dz; if (q > 0 && this.own[j] - this.floor < 0.2) y = max(y, P[j * 3 + 1] + sqrt(q)); }
    return y;
  }
  // The neck: the first `N` m of it, off the ground. It is bent, never placed: over the path its front has taken (which keeps clear of the taproot
  // and the walls), up over an arch, and round toward where it looks, each bit of it turned a little from the last, so it is always its own length
  // and can't fold. `poise` says how it is held; while it strikes, the bends are found that bring the back of its skull to `hd`.
  raise(N, Hd, dt) {
    const X = this.stand, H = this.hd, C = this.C, y0 = this.floor, B = this.bend, K = this.poised, f = N / SEG, n = Math.ceil(f), g = G_(f), supple = min(1, N / 0.95), wind = WIND * supple;
    // its foot on the path, how steeply it leaves it, and which way the path goes on under it
    this.along(N, _base); this.along(N + 0.1, _a); _way.subVectors(_base, _a); B.tilt = asin(clamp(_way.y / (_way.length() || 1), -1, 1)); _base.y = max(_base.y, y0) + g * 0.92;
    this.along(N, _a); let was = this.under[0];
    for (let i = 0; i < PIECES; i++) { this.along(N * (1 - (i + 1) / PIECES), _b); const w = _b.x === _a.x && _b.z === _a.z ? was : atan2(_b.x - _a.x, _b.z - _a.z); this.under[i] = was = i ? was + turn(w - was) : w; _a.copy(_b); }
    let round = turn(this.look - was); if (abs(round) > wind && round * B.turn < 0) round = -round;   // (something right behind it is looked at over the shoulder it is already looking over)
    B.turn += clamp(this.clearTurn(N, clamp(round, -wind, wind), wind) - B.turn, -7 * dt, 7 * dt);
    let high = H.y; if (K) { high = y0 + K.high; for (let k = 0; k < 4; k++) { const f = k * HEAD / 3; high = max(high, this.restAt(H.x + Hd.F.x * f, H.z + Hd.F.z * f, 0.06, n + 6) - Hd.F.y * f); } }
    const dx = H.x - _base.x, dz = H.z - _base.z, h = high - _base.y, far = K ? K.share * N : min(hypot(dx, dz), sqrt(max(0.01, (N * 0.985) ** 2 - h * h)));
    let lo = 0, hi = 0.8 * supple;
    for (let k = 0; k < 9; k++) {
      B.arch = (lo + hi) / 2; for (let q = 0; q < 2; q++) { this.reach(N, PIECES); B.rise = clamp(B.rise + (h - TIP[1]) / N * 1.5, -0.7 * supple, 1.25 * supple); }
      if ((K ? TIP[3] : hypot(TIP[0], TIP[2])) > far) lo = B.arch; else hi = B.arch;
    }
    if (K) B.side = K.side; else { const to = atan2(dx, dz); for (let q = 0; q < 3; q++) { this.reach(N, PIECES); B.side = clamp(B.side + turn(to - atan2(TIP[0], TIP[2])) * 1.4, -1.3 * supple, 1.3 * supple); } }
    const A = this.bent, k = this.quick ? 1 : 1 - exp(-22 * dt); for (const w of BENDS) A[w] = mix(A[w], B[w], k);   // (it never snaps from one bend to another but when it strikes)
    this.reach(N, n, X, f, A); H.fromArray(X, 0); this.faces = was + A.turn;
    for (let i = n - 1; i >= 0; i--) { const r = this.r_[i] || g; X[i * 3 + 1] = max(X[i * 3 + 1], y0 + r * 0.92); hug(X, i, this.wound ? mix(r, 0.25, smooth(0.08, 0.2, X[i * 3 + 1] - y0)) : r, C, y0); }   // (and clear of the loops it is still wound in)
    this.stood = n;
  }
  // how far toward `want` a neck can turn before the taproot or a wall is in its way (it never swings through either)
  clearTurn(N, want, most) {
    let now = this.bend.turn;
    if (!this.clear(N, now)) { for (let by = 0.15; by < most * 2; by += 0.15) for (let way = -1; way < 2; way += 2) if (abs(now + by * way) <= most && this.clear(N, now + by * way)) return now + by * way; return 0; }
    const go = want < now ? -0.15 : 0.15; while (abs(want - now) > 0.15 && this.clear(N, now + go)) now += go;
    return abs(want - now) <= 0.15 && this.clear(N, want) ? want : now;
  }
  // whether a neck turned by `a` runs into neither
  clear(N, a) {
    let x = _base.x - this.C.x, z = _base.z - this.C.z; const go = N * 0.8 / PIECES;
    for (let i = 0; i < PIECES; i++) { const u = (i + 0.5) / PIECES, w = this.under[i] + a * u * u * (3 - 2 * u) + this.bend.side * sin(PI * u); x += sin(w) * go; z += cos(w) * go; const d = hypot(x, z); if (d < this.inn - 0.02 || d > RAD - 0.06) return false; }
    return true;
  }
  // where a neck `N` m long, bent as `B` says, brings the skull to from its foot (TIP, and how much floor it goes over), gone along in `n` steps; X: put its points here (the last whole one nearest the foot, `f` of them long)
  reach(N, n, X, f, B = this.bend) {
    const W = this.under; let x = 0, y = 0, z = 0, was = 0, over = 0;
    for (let i = n - 1; i >= 0; i--) {
      const at = X ? (f - i) / f : (n - i) / n, u = (at + was) / 2, go = (at - was) * N, p = clamp(u * PIECES - 0.5, 0, PIECES - 1), q = min(PIECES - 2, Math.floor(p)); was = at;
      const yaw = mix(W[q], W[q + 1], p - q) + B.turn * u * u * (3 - 2 * u) + B.side * sin(PI * u), tilt = B.tilt * (1 - u) ** 2 + B.rise * sin(PI * u) + B.arch * sin(TAU * u), c = cos(tilt) * go;
      x += sin(yaw) * c; y += sin(tilt) * go; z += cos(yaw) * c; over += c;
      if (X) { X[i * 3] = _base.x + x; X[i * 3 + 1] = _base.y + y; X[i * 3 + 2] = _base.z + z; }
    }
    TIP[0] = x; TIP[1] = y; TIP[2] = z; TIP[3] = over;
  }
  // held up `high` m, over `share` of its length of floor (the less, the further back it is drawn in an S), swaying slowly from side to side (`side`: how far it is swung out that way)
  poise(dt, high, share = 0.8, rate = 5, sway = 0.12, side = 0) {
    const K = this.poised ||= { high: this.hd.y - this.floor, share: clamp(TIP[3] / this.neck, 0.5, 1), side: this.bent.side }, k = 1 - exp(-rate * dt);
    K.high = mix(K.high, high + 0.1 * sway * sin(this.t * 2.3 + 1), k); K.share = mix(K.share, share, k); K.side = mix(K.side, side + sway * sin(this.t * 1.15), k);
  }
  // the stretch of its path under the raised neck, which no one sees, laid anew: from the foot of the neck round toward `a` in as tight a curve as it can take, then on
  aimPath(a) {
    const T = this.trail, G = this.G, N = this.neck, long = N - 0.02; this.along(N + 0.05, _a); this.along(long, _b); let yaw = atan2(_b.x - _a.x, _b.z - _a.z);
    T.cut(long); G.copy(_b); const n = Math.ceil(long / 0.01), go = long / n;
    for (let i = 0; i < n; i++) { yaw += clamp(turn(a - yaw), -go / 0.24, go / 0.24); G.x += sin(yaw) * go; G.z += cos(yaw) * go; this.yaw = yaw; this.keepIn(G); yaw = this.yaw; T.push(G.x, G.y, G.z); }
    this.yaw = yaw; this.phase = 0; this.lead.copy(G); T.lay(this.lead);
  }
  // the camera for this moment, eased to: how much further off, steeper and further ahead than its usual fight view
  look_(dt, distance = 1, pitch = 0, ahead = 0) { const C = this.camera, V = this.view, k = 1 - exp(-2.2 * dt); C.distance = mix(C.distance, V.distance * distance, k); C.pitch = mix(C.pitch, V.pitch + pitch, k); C.ahead = mix(C.ahead, V.ahead + ahead, k); }

  // ---------------------------------------------------------------- moving
  // the steady point goes toward (x, z) at `speed`, turning at most `turnRate` and never tighter than its body can; the lead weaves about it (amp m, waveLength m)
  slither(dt, x, z, speed, amp = 0.05, wave = 0.85, turnRate = 2.6, stop = 0) {
    const G = this.G, dx = x - G.x, dz = z - G.z, d = hypot(dx, dz);
    if (d > stop + 1e-3) this.steer(dt, this.round(atan2(dx, dz), d), min(speed * dt, d - stop), amp, wave, turnRate); else this.advance(dt, 0, amp, wave);
  }
  // `go` m on, its way brought toward `want`
  steer(dt, want, go, amp, wave, turnRate = 9) {
    const G = this.G, most = min(turnRate * dt, go / BEND); this.yaw += clamp(turn(want - this.yaw), -most, most);
    G.x += sin(this.yaw) * go; G.z += cos(this.yaw) * go; this.advance(dt, go, amp, wave);
  }
  // round (c.x, c.z), `R` m from it (`side`: 1 or -1, which way round), coming onto that ring in one smooth curve
  orbit(dt, c, R, side, speed, amp = 0.012) {
    const G = this.G, dx = G.x - c.x, dz = G.z - c.z, off = hypot(dx, dz) - R; this.steer(dt, atan2(dx, dz) + side * (PI / 2 + Math.atan(off / 0.16)), speed * dt, amp, 0.8); return off;
  }
  // which way round (c.x, c.z) it is already going
  sideOf(c) { const G = this.G; return sin(this.yaw - atan2(G.x - c.x, G.z - c.z)) < 0 ? -1 : 1; }
  // a heading (to something `d` m off) brought round the taproot, and along the walls instead of into them
  round(want, d) {
    const G = this.G, dx = this.C.x - G.x, dz = this.C.z - G.z, c = hypot(dx, dz) || 1e-6, to = atan2(dx, dz), clear = max(0.40, this.inn + 0.04);
    let off = turn(want - to); const wide = c > clear ? Math.asin(clear / c) : PI / 2 + (clear - c) * 4;
    if (d > c - 0.2 && abs(off) < wide) { off = (abs(off) < 0.25 ? turn(this.yaw - to) : off) < 0 ? -wide : wide; want = to + off; }
    const free = asin(clamp((RAD - 0.2 - c) / 0.5)), out = turn(want - to - PI);
    if (c > 0.6 && abs(out) < PI / 2 - free) want = to + PI + ((abs(out) < 0.25 ? turn(this.yaw - to - PI) : out) < 0 ? -1 : 1) * (PI / 2 - free);
    return want;
  }
  // the steady point has gone `go` m: the lead weaves about it, and the trail is laid up to the lead
  advance(dt, go, amp, wave) {
    const G = this.G;
    this.inn = mix(this.inn, this.wound && !this.dead ? 0.47 : 0.27, 1 - exp(-dt * 4));   // (outside its own loops for as long as it is still wound in them)
    this.keepIn(G);
    if (!this.climbing) G.y = mix(G.y, this.floor, 1 - exp(-dt * 2.6));   // (off the taproot, down to the floor)
    this.phase += TAU * go / wave; this.sliding = mix(this.sliding ?? 0, min(1, go / max(dt, 1e-4) / 0.3), 1 - exp(-dt * 5));
    this.amp = mix(this.amp ?? amp, amp, 1 - exp(-dt * 4));
    const w = this.amp * sin(this.phase);
    this.lead.set(G.x + cos(this.yaw) * w, G.y, G.z - sin(this.yaw) * w);
    this.trail.lay(this.lead);
  }
  // in the Hollow, clear of the walls and the taproot
  keepIn(p) {
    const dx = p.x - this.C.x, dz = p.z - this.C.z, d = hypot(dx, dz) || 1e-6, out = RAD - 0.16, inn = this.inn;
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
    this.swell = null;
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
    if (!this.dead) for (let i = 2; i < NB - 4; i += 2) shove(P, R, pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], G_(i) * this.model.fat[i]);
    if (this.husk) for (let i = 0; i < this.husk.length; i += 4) shove(P, R, this.husk[i], this.husk[i + 1], this.husk[i + 2], this.husk[i + 3]);
    const l = _push.length(); if (l > 1.6) _push.multiplyScalar(1.6 / l);
    return _push;
  }

  rise(dt, P) {   // still coiled round the taproot, its head comes out toward the jelly, crown opening; then it pours down off it
    const U = this.model.uniforms, a = atan2(P.x - this.C.x, P.z - this.C.z);
    if (this.st < dt * 1.5) { sfx.tangleRise(); U.uSlit.value = 0.1; this.neck = 0.8; }
    U.uSlit.value = mix(U.uSlit.value, 0.7, 1 - exp(-dt * 1.5));
    this.look_(dt, 1, -0.12, 0.35);
    this.face(dt, P.x, P.z, 2.2);
    if (this.st < 1.7) {
      const k = smooth(0.1, 1.2, this.st);
      this.poise(dt, 0.26 + 0.24 * k, 0.85, 3.2);
      this.flare = smooth(0.7, 1.0, this.st); this.ease('jaw', this.st > 0.75 ? 0.75 : 0.05, 9, dt); this.ease('pitch', this.st > 0.75 ? 0.12 : -0.2, 6, dt); this.ease('ruffle', 0.8 * this.flare, 6, dt);
      if (this.st > 0.75 && this.st < 0.75 + dt * 1.5) { sfx.tangleHiss(1); juice.shake(0.08); }
      return;
    }
    this.flare = max(0.1, this.flare - dt * 2); this.ease('jaw', 0, 6, dt); this.ease('pitch', -0.12, 4, dt);
    this.slither(dt, P.x, P.z, 0.85, 0.045, 0.9, 3, 0.7);
    this.poise(dt, 0.24, 0.8, 3.5);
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
    this.poise(dt, far ? 0.16 : 0.27 + 0.03 * sin(this.t * 0.8), far ? 0.88 : 0.8, 5);
    if (far && this.st < dt * 1.5) sfx.tangleSlither(1.2);
    this.face(dt, P.x, P.z, 3.4);
    if (this.st < long) return;
    // what next
    this.attacks++;
    const R = this.skill('rattle');
    if (this.attacks % this.skill('flood').every === 0) this.go('flood');
    else if (behind && this.tailDist(P) < R.reach + 0.15) this.go('rattle');
    else if (this.attacks % 3 === 0 || behind || d > this.skill('strike').reach || this.openWay(h, this.bearingTo(P), min(d, 0.6)) !== this.bearingTo(P)) this.go('coil');
    else this.go('strike');
  }
  behind(P) { const h = this.pos0(); return abs(turn(atan2(P.x - h.x, P.z - h.z) - this.yaw)) > 2.1; }
  tailDist(P) { const p = this.model.points, i = Math.round((LONG - TAIL) / SEG); return hypot(p[i * 3] - P.x, p[i * 3 + 2] - P.z); }

  // Strike: rears back into an S with its crown wide, the lane fills; it holds still, shoots, and sticks its fangs in the soil
  strike(dt, P) {
    const S = this.skill('strike'), wind = this.angry ? S.angryWindup : S.windup, stuck = this.angry ? S.angryStuck : S.stuck;
    const H = this.hd, lunge = 0.13, still = min(S.lock, 0.2), U = this.model.uniforms;
    if (this.sub === 0) {                                   // winding up
      const k = this.st / wind;
      if (this.st < dt * 1.5) { sfx.tangleHiss(0.8); this.foot0 = H.clone(); this.aim = null; }
      this.look_(dt, 1, -0.04, 0.1);
      U.uHeat.value = min(1, U.uHeat.value + dt * 2.5);
      this.ease('neck', NECK, 7, dt); this.ease('pitch', -0.30, 6, dt); this.ease('jaw', 0.25 + 0.65 * smooth(0.45, 0.8, k), 9, dt); this.flare = smooth(0.18, 0.42, k);
      if (this.st < wind - S.lock) { this.face(dt, P.x, P.z, 6); const w = atan2(P.x - this.foot0.x, P.z - this.foot0.z); this.aim = this.aim == null || this.st < dt * 1.5 ? w : this.aim + clamp(turn(w - this.aim), -6 * dt, 6 * dt); }
      const a = this.aim ?? this.look, r = smooth(0, 0.7, k), hold = this.st > wind - still ? 0 : 1, shiver = (1 - hold) * 0.004 * sin(this.t * 90);
      // up and back over its own body, then dead still but for a shiver
      this.poise(dt, 0.27 + 0.21 * r + 2 * shiver, 0.8 - 0.16 * r, 7, 0, 3 * shiver);
      const start = this.laneStart(this.foot0), len = this.laneLen(start, S.reach);
      if (!this.lane) this.lane = this.mark('strip', start, _a.set(S.width, 1, len), a, 'lane', _b.set(S.width, S.height, len));
      this.lane.floor.position.set(start.x, this.floor + 0.003, start.z); this.lane.vol.position.set(start.x, this.floor, start.z);
      this.lane.floor.rotation.y = this.lane.vol.rotation.y = a;
      this.lane.floor.scale.z = this.lane.vol.scale.z = len;
      this.lane.set(k);
      if (this.st >= wind) {
        this.sub = 1; this.st = 0; this.hitDone = false; this.poised = null; this.from = start.clone(); this.len = len; sfx.tangleStrike(lunge);
        this.aimPath(a);
        // from here to there: the snout ends in the soil at the lane's end; the body is thrown forward by what the neck can't reach
        const back = len - HEAD * cos(STUCK_PITCH) * 0.93; this.h0 = H.clone(); this.h1 = V().set(start.x + sin(a) * back, this.floor - sin(STUCK_PITCH) * HEAD * 0.93 + 0.01, start.z + cos(a) * back);
        let go = 0; while (go < this.neck - 0.1 && this.along(this.neck - go, _e).setY(this.floor + 0.07).distanceTo(this.h1) > this.neck * 0.9) go += 0.03; this.shove = go;
      }
      return;
    }
    if (this.sub === 1) {                                   // the lunge: the S goes straight, down the lane
      const u = min(1, this.st / lunge), k = u * u * (1.6 - 0.6 * u), a = this.aim;
      this.flare = max(0, 1 - u * 2.5); this.jaw = 1; this.pitch = mix(-0.30, STUCK_PITCH, smooth(0.45, 1, u)); this.look = a;
      H.lerpVectors(this.h0, this.h1, k); H.y += 0.05 * sin(PI * k);
      const go = this.shove * (k - this.lunged); this.lunged = k;
      this.G.x += sin(a) * go; this.G.z += cos(a) * go; this.yaw += turn(a - this.yaw) * 0.4; this.advance(dt, go, 0, 0.9);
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
      T.k = this.wound ? 0 : min(1, T.k + dt * 4); T.dir = T.dir0 ??= this.tailWay(); T.up = 0.45 + 0.2 * sin(this.t * 7); T.sweep = 0.9 * sin(this.t * 9); T.lag = 1.4 * cos(this.t * 9); T.shake = 0.7;
      U.uHeat.value = max(0.25, U.uHeat.value - dt * 1.5); this.look_(dt, 0.92, 0, 0.1);
      if (tug > 0.9 && !this.tugged) { this.tugged = true; this.model.snout(_a); this.hollow.dust(_a.setY(this.floor + 0.01), 0.08, 3, 0.3); } else if (tug < 0.1) this.tugged = false;
      if (this.st >= long) { this.sub = 3; this.st = 0; sfx.tangleStuck(); this.model.snout(_a); this.slam(_a, 0.7); }
      return;
    }
    // wrenched free: thrown up and back in a shower of soil, and shaken
    this.ease('jaw', this.st < 0.25 ? 0.8 : 0.05, 8, dt); this.ease('pitch', this.st < 0.25 ? 0.35 : -0.2, 10, dt); this.ease('neck', 0.95, 4, dt); this.ease('flare', this.st < 0.3 ? 0.7 : 0.1, 10, dt);
    this.poise(dt, 0.40 - 0.12 * smooth(0.2, 0.6, this.st), 0.74, 9); this.look += 0.05 * sin(this.st * 34) * exp(-this.st * 5);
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
    const x = this.C.x - start.x, z = this.C.z - start.z, along = x * dx + z * dz; if (along > 0 && abs(x * dz - z * dx) < TAP + 0.08) len = min(len, along - TAP - 0.08);   // (or by the taproot)
    return max(0.12, len);
  }

  // the way nearest to `a` in which nothing stands for `far` m from p: neither the taproot nor a wall
  openWay(p, a, far) {
    const x = this.C.x - p.x, z = this.C.z - p.z;
    for (let k = 0; k < 60; k++) {
      const w = a + (k & 1 ? -0.1 : 0.1) * ((k + 1) >> 1), dx = sin(w), dz = cos(w), along = x * dx + z * dz, ex = dx * far - x, ez = dz * far - z;
      if ((along < 0 || along > far + 0.3 || abs(x * dz - z * dx) > 0.30) && hypot(ex, ez) < RAD - 0.1) return w;
    }
    return a;
  }

  // Coil: it races round the jelly and squeezes the ring shut
  coil(dt, P) {
    const S = this.skill('coil'), R = S.radius, lap = TAU * R * 0.97;
    if (this.sub === 0) {                                   // onto the ring, in one curve
      if (this.st < dt * 1.5) { const c = this.ringAt = _a.set(P.x, this.floor, P.z).clone(); this.inside(c, RAD - R - 0.14, 0.2 + R + 0.14); this.side = this.sideOf(c); sfx.tangleSlither(S.windup + 0.6); sfx.tangleHiss(0.6); }
      const c = this.ringAt, off = this.orbit(dt, c, R + 0.04, this.side, 1.5, 0.03);
      this.face(dt, P.x, P.z, 5); this.ease('neck', 0.5, 5, dt); this.poise(dt, 0.17, 0.85, 8, 0); this.ease('flare', 0.5, 5, dt); this.ease('pitch', -0.2, 5, dt);
      if (abs(off) < 0.05 || this.st > 1.4) { this.sub = 1; this.st = 0; this.from = this.trail.gone; this.ring = this.mark('circle', c, _b.set(R, R, R), 0, 'disc', _d.set(R, S.height, R)); }
      return;
    }
    const c = this.ringAt;
    this.look_(dt, 1.12, 0.24, -0.25);                      // (seen from higher, so the gap shows)
    if (this.sub === 1) {                                   // round it, the ring closing: it ends a body's width inside where it began
      this.orbit(dt, c, R + 0.04 - 0.15 * smooth(0.35, 1, this.st / S.windup), this.side, lap / S.windup);
      this.look += clamp(turn(this.bearingTo(P) - this.look), -5 * dt, 5 * dt);   // (its head on the jelly all the way round)
      this.ease('neck', 0.5, 5, dt); this.poise(dt, 0.22 + 0.10 * smooth(0.6, 1, this.st / S.windup), 0.85, 9, 0);   // (up over the ring as it closes, so its jaw and crown clear it)
      this.ease('jaw', 0.45, 5, dt); this.ease('flare', 0.85, 5, dt); this.ease('pitch', -0.32, 5, dt);
      if ((this.puffT = (this.puffT || 0) - dt) <= 0) { this.puffT = 0.06; this.hollow.dust(_a.copy(this.lead).setY(this.floor + 0.015), 0.10, 1, 0.12); }
      this.ring.set(this.st / S.windup);
      if (this.st >= S.windup) { this.sub = 2; this.st = 0; this.drawn = 1; this.from = this.trail.gone - this.from; sfx.tangleSqueeze(); }
      return;
    }
    if (this.sub === 2) {                                   // squeeze
      const k = smooth(0, 1, this.st / 0.2);
      this.squeeze(c, k); this.poise(dt, 0.36, 0.8, 9, 0); this.look += clamp(turn(this.bearingTo(c) - this.look), -8 * dt, 8 * dt); this.ease('jaw', 1, 12, dt); this.flare = 1;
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
    // let go: its muscles slacken and it slithers off out of the ring
    this.bunch(1 - smooth(0, 1, this.st / 0.5));
    this.slither(dt, this.G.x + sin(this.yaw), this.G.z + cos(this.yaw), 0.55, 0.045, 0.9, 1.5); this.poise(dt, 0.26, 0.8, 5); this.ease('jaw', 0.05, 6, dt); this.ease('flare', 0.15, 6, dt); this.ease('neck', 0.8, 3, dt);
    if (this.st > 0.5) this.go('stalk');
  }
  // (x, z) of p brought between `low` m and `r` m from the middle of the Hollow
  inside(p, r, low = TAP + 0.1) { const dx = p.x - this.C.x, dz = p.z - this.C.z, d = hypot(dx, dz) || 1e-4, k = d > r ? r / d : d < low ? low / d : 1; p.x = this.C.x + dx * k; p.z = this.C.z + dz * k; }
  // the ring it has just laid drawn tight round its middle; the rest of it is pulled along after
  squeeze(c, k) {
    const f = 1 - 0.26 * k, by = f / this.drawn, G = this.G; this.drawn = f; this.bunch(k);
    if (by < 1) { this.trail.tighten(c, by, this.from); G.x = c.x + (G.x - c.x) * by; G.z = c.z + (G.z - c.z) * by; this.advance(1 / 60, 0, 0, 0.8); }
  }
  // its muscles standing out
  bunch(k) { const W = this.swell ||= this.bulge ||= new Float32Array(NB); for (let i = 0; i < NB; i++) W[i] = 1 + 0.16 * k * (1 + 0.5 * sin(i * 0.55 + this.t * 14)); }

  // Rattle: the jelly is behind it. The tail rises and rattles, then lashes across the half circle; pods fly
  rattle(dt, P) {
    const S = this.skill('rattle'), T = this.tail, pts = this.model.points, b = Math.round((LONG - TAIL) / SEG) + 1;
    const base = _a.set(pts[b * 3], this.floor, pts[b * 3 + 2]);
    this.poise(dt, 0.34, 0.76, 5); this.ease('neck', 1, 4, dt); this.face(dt, P.x, P.z, 3.2);   // (it looks back over its body)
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
      const k = this.st / S.windup, a = this.openWay(this.along(this.neck, _e), this.look, NECK), up = smooth(0, 0.6, k), top = smooth(0.82, 1, k);
      this.look_(dt, 1.18, -0.16, 0.1);                     // (back and low: it towers)
      this.ease('neck', NECK, 6, dt); this.poise(dt, 0.30 + 0.42 * up + 0.05 * top, 0.78, 6, 0);
      this.ease('pitch', 0.10 + 0.35 * top, 6, dt); this.ease('jaw', 0.4 + 0.6 * up, 5, dt); this.flare = smooth(0.15, 0.4, k); this.model.uniforms.uHeat.value = k;
      this.face(dt, P.x, P.z, 2);
      for (const L of this.lanes) L.w.set(k);
      for (let i = 0; i < NB; i++) this.model.sap[i] = smooth(1 - k, 1.05 - k, i / NB) * 1.2;   // the sap runs up it from the tail
      if (this.st >= S.windup) { this.sub = 1; this.st = 0; this.hitDone = false; this.poised = null; this.h0 = this.hd.clone(); this.aimPath(a); this.along(this.neck, _e); this.h1 = V().set(_e.x + sin(a) * NECK * 0.84, this.floor - sin(STUCK_PITCH) * HEAD * 0.9, _e.z + cos(a) * NECK * 0.84); }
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
    if (this.st > 0.35) { this.ease('jaw', 0.05, 5, dt); this.ease('pitch', -0.2, 5, dt); this.ease('flare', 0.1, 5, dt); this.poise(dt, 0.26, 0.8, 4); }   // (it lies there a moment, face in the soil)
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
    // it writhes, head thrown from side to side; lays its neck down, and so its skin lies flat; then out of the old skin in one long pull, and rears up raw over the jelly
    const w = 1 - smooth(0.5, 0.62, k), down = smooth(0.4, 0.55, k) * smooth(0.72, 0.62, k);
    this.look_(dt, 0.95, -0.1, 0.2); this.ease('neck', 1, 4, dt); this.ease('jaw', k > 0.75 ? 1 : 0.6 + 0.3 * sin(this.t * 7), 8, dt); this.ease('pitch', k > 0.75 ? 0.15 : 0.25 * sin(this.t * 5) * w, 8, dt); this.ease('flare', k > 0.72 ? 1 : 0.35 + 0.3 * sin(this.t * 11), 9, dt);
    this.ruffle = k > 0.6 ? this.ruffle * exp(-dt * 3) : 1; this.face(dt, P.x, P.z, 3);
    this.poise(dt, mix(0.30 + 0.10 * sin(this.t * 8) * w + 0.16 * smooth(0.7, 0.85, k), 0.07, down), 0.78 + 0.2 * down, 9, 0, 0.7 * sin(this.t * 6.5) * w);
    if (k >= 0.6 && !this.husk) {                           // out of it: the husk keeps its shape
      this.swell.fill(1); this.pose(0);
      this.model.shed();
      const p = this.model.points; this.husk = [];
      for (let i = 3; i < NB - 3; i++) this.husk.push(p[i * 3], p[i * 3 + 1], p[i * 3 + 2], G_(i) * 1.05);
      this.shedAt = this.trail.gone;
      U.uSplit.value = 1; this.shedDone = true; juice.shake(LOOK.num('tanglecrown-shed-shake', 0.15));
      for (let i = 6; i < NB; i += 12) this.fx.burst(_a.fromArray(p, i * 3), LOOK.list('tanglecrown-husk-bits', ['#b7a684', '#6b5a44']), 5, 0.009, 0.5, this.floor);   // (skin flying all along it)
    }
    if (this.husk) {                                        // and it pulls forward out of it, raw
      U.uShed.value = min(1, U.uShed.value + dt * 2.5); U.uRage.value = U.uShed.value;
      this.slither(dt, this.G.x + sin(this.yaw), this.G.z + cos(this.yaw), k < 0.85 ? 1.3 : 0.5, 0.05, 1.0, 1.8);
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
    const U = this.model.uniforms, G = this.G, rh = WRAP;
    U.uHeal.value = smooth(0.7, 3.2, this.st); U.uSoulK.value = 1 - smooth(1.6, 3, this.st); U.uRage.value = max(0, U.uRage.value - dt); U.uHeat.value = max(0, U.uHeat.value - dt * 2); this.tail.k = max(0, this.tail.k - dt * 2);
    this.ease('ruffle', this.st < 0.6 ? 1 : 0, 6, dt); this.look_(dt, 1.1, -0.1, 0.2);
    if (this.st < 0.95) {                                   // thrown back, crown wide, then down it comes
      const up = smooth(0, 0.3, this.st), down = smooth(0.55, 0.8, this.st); this.ease('neck', NECK, 8, dt);
      this.poise(dt, mix(0.25 + 0.45 * up, 0.075, down), 0.74 + 0.16 * down, 14, 0, 0.4 * sin(this.st * 16) * (1 - down));
      this.pitch = mix(0.7 * up, -0.1, down); this.jaw = up * (1 - 0.8 * down); this.flare = up * (1 - down);
      if (down >= 1 && !this.fell) { this.fell = true; this.slam(_e.copy(this.hd), 1.6); juice.shake(LOOK.num('tanglecrown-flood-shake', 0.22)); }
      return;
    }
    this.ease('jaw', 0, 3, dt); this.ease('pitch', 0.15, 2, dt); this.ease('flare', this.climbing ? 0.6 : 0, 3, dt); this.ease('neck', 0.35, 2.5, dt);   // then, quieted, up round the taproot, its crown opening to the light
    if (!this.climbing) {
      this.side ||= 1; if (!this.homing) { this.homing = true; this.side = this.sideOf(this.C); }
      const off = this.orbit(dt, this.C, rh, this.side, 1.0, 0.03); this.face(dt, this.C.x, this.C.z, 3);
      if (abs(off) < 0.03) this.climbing = { a: atan2(G.x - this.C.x, G.z - this.C.z), h: 0 };
    } else {
      const go = 0.8 * dt, W = this.climbing; W.a += this.side * go / rh; W.h += go / (TAU * rh) * RISE * smooth(0, 0.3, W.h + 0.06);
      G.set(this.C.x + sin(W.a) * rh, this.floor + W.h, this.C.z + cos(W.a) * rh);
      this.yaw = W.a + this.side * PI / 2; this.look += turn(this.yaw - this.look) * 0.1; this.advance(dt, go, 0, 0.7);
    }
    this.poise(dt, 0.12, 0.9, 6, 0.03);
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
