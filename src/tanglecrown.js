// The Tanglecrown: the test jungle's Boss (?jungle=1), fought in its Hollow under the Elderbell (jungle-hollow.js).
// Its body is tanglecrown-model.js, how that lies tanglecrown-body.js, and the lights caught in it tanglecrown-lights.js; its numbers content/bosses.kdl; its sounds the boss-tanglecrown pack (sfx.js tangle*).
//
// The ruler of the jungle: a crowned constrictor grown out of strangler fig, 4 m of it. It starts coiled round the
// Elderbell's taproot, pours off it, and hunts the jelly round the Hollow like a real snake: the body flows
// through the path its front took (a trail it lays on the floor; every point of the body follows it) and over itself
// where that crosses, while the first metre of it stands up off the ground (`neck`), swaying, its head held level and
// turned on the jelly. However it rears, draws back or lunges, that metre is bent, never stretched (`raise`). No part of
// it ever goes through another (the story never-goes-through-itself). It is solid to the jelly; jump over it.
//
//   Its attacks (tanglecrown-attacks.js) come in no set order: `choose` weighs what suits where the jelly is and what it has not done lately.
//   At half Health it sheds: its skin tears off and stays where it lay, a hollow husk that stops a strike and that
//            the jelly can hide behind; under it the body is raw and red, faster, burrows, and does more of everything in a row.
//   Under a quarter of its Health (`fury`) it hardly waits between attacks.
//   On a Bad Night (the Deep End) it also strangles the Elderbell, and the Hollow closes in (tanglecrown-strangle.js).
//   At 75, 50 and 25% Health the walls split and 8 roaches pour out of the gaps at the jelly.
//   Beaten, it climbs the taproot and coils round it, and the Elderbell's light runs up it from the tail: the
//   soldiers' lights caught in it fly home.
import * as THREE from 'three';
import { TanglecrownModel, NB, SEG, LONG, HEAD, girth, smooth } from './tanglecrown-model.js';
import { Lights } from './tanglecrown-lights.js';
import { Trail, over, hug } from './tanglecrown-body.js';
import { ATTACKS, NECK, TAIL, WRAP } from './tanglecrown-attacks.js';
import { STRANGLE } from './tanglecrown-strangle.js';
import { ranBy } from './on-beat.js';
import { RAD } from './jungle-hollow.js';
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { TeleMaterial, hostile } from './vfx.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { IS_TOUCH } from './touch.js';

const TAU = Math.PI * 2, { sin, cos, atan2, asin, hypot, max, min, abs, exp, PI, sqrt } = Math;
const clamp = (v, a = 0, b = 1) => max(a, min(b, v)), mix = (a, b, k) => a + (b - a) * k;
const turn = (a) => atan2(sin(a), cos(a));                 // an angle brought to -PI..PI
const RISE = 0.25;                                         // m it climbs in a turn round the taproot (thicker than its body, so the loops lie clear of each other)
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
const WEDGE = {}; let FLAT = null, STRIP = null;                            // the Warnings' floor shapes (unit, shared)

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
    scene.add(this.model.holder); this.lights = new Lights(this);
    FLAT ||= new THREE.CircleGeometry(1, 48).rotateX(-PI / 2);
    STRIP ||= new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2).translate(0, 0, 0.5);
    this.trail = new Trail(LONG + 0.1, LONG + 6);                     // the path its body follows (tanglecrown-body.js), laid by the lead (the back of its head, on the floor) as it goes
    this.r_ = new Float32Array(NB); this.lift = new Float32Array(NB); this.soft = new Float32Array(NB); this.shown = new Float32Array(NB); this.stand = new Float32Array(NB * 3); this.own = new Float32Array(NB); this.before = new Float32Array(NB * 3); this.air = new Uint8Array(NB);   // how thick each point of it is, how far it is lifted over what it crosses (and that eased: for how much floor it covers, and to be seen), where its raised neck stands, how high it lies on its path, where each was a frame ago, and which go in or out of the ground
    this.lead = V(); this.G = V();                          // the lead, and the steady point it weaves about
    this.yaw = 0; this.look = 0; this.phase = 0;            // which way it goes, which way its head looks, the weave's phase
    this.pos = V(); this.r = 0.05; this.near = 0;           // its nearest point to the jelly (what the jelly's attacks aim at)
    this.inn = 0.27; this.wound = true;                     // how near the taproot's middle it goes, and whether some of it is still wound up round it
    this.neck = 0.4; this.hd = V(); this.pitch = 0; this.jaw = 0; this.tongue = 0; this.flare = 0; this.ruffle = 0;   // how much of it stands up, where the back of its skull is, and its face; how far its crown is open and its scales are on end
    this.poised = null; this.under = new Float32Array(PIECES); this.faces = 0; this.bend = { tilt: 0, turn: 0, side: 0, rise: 0, arch: 0 }; this.bent = { ...this.bend };   // how its raised neck is held (null: it reaches for `hd`), which way the path under it goes, which way that brings its skull to face, and how it is bent: how steeply it leaves the ground, how far round it turns, how far it swings out to the side, how steeply it goes up, and how far over
    this.tail = { k: 0, up: 0, dir: 0, sweep: 0, lag: 0, shake: 0, long: TAIL, bends: 0.6, foot: 0, at: V(), own: 0 };   // how much of the raised pose it has, how high it stands, which way, how far swung, how far its tip trails the swing; how much of it is raised, over what share of that it turns; and from which point, where that is and which way it goes there
    this.t = 0; this.state = 'rise'; this.st = 0; this.attacks = 0; this.swarms = 0; this.hurtT = 0;
    this.warn = []; this.signs = []; this.pods = []; this.shots = []; this.quakes = []; this.husk = null; this.shedDone = false; this.dyingT = -1;
    this.lane = this.ring = this.ring2 = this.half = null; this.h0 = V(); this.h1 = V(); this.nth = 0; this.deep = 0; this.lately = []; this.waited = {}; this.combo = []; this.linking = 0;   // its attack's Warnings; where its skull goes from and to; how many of a row it has done; how far it goes head first along its path (burrowing: 0 to 1); its last few attacks, and how many it has done since each; what is left of its combo, and how long it still looks for a way into that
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
    this.pose(0); this.shock(); this.shock();
  }

  get position() { return this.pos; }
  center(out = new THREE.Vector3()) { return out.copy(this.pos); }
  get stompTop() { return this.pos.y + this.r; }
  get immune() { return this.dead || this.buried || this.state === 'rise' || this.state === 'shed'; }
  get angry() { return this.shedDone; }
  get fury() { return this.shedDone && this.hp < this.maxHp * this.def.skills.stalk.fury; }
  skill(name) { return this.def.skills[name]; }
  get wrapped() { return this.state === 'strangle' || !!this.hung; }   // (wound up the taproot, its neck standing out from its top loop)
  // its fangs stuck, dazed, or lying where it came down: it can be got at
  get opening() { const s = this.state, n = this.sub; return s === 'strike' ? n === 2 : s === 'charge' ? n === 3 : s === 'slam' ? n === 2 && this.st < this.skill('slam').rest : s === 'burrow' ? n === 3 && this.st < this.skill('burrow').stuck : s === 'strangle' && n === 4; }
  leaves() { return this.lights.leaves(); }                // (run.js, as it is beaten: how each light was left)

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
    const M = this.model, P = M.points, Hd = M.head, t = this.t, T = this.tail, pivot = LONG - T.long, N = this.neck, D = this.deep;
    this.before.set(P);
    // which way its face is: along its steady `look`, pitched
    const neck = this.faces, look = neck + clamp(turn(this.look - neck), -0.9, 0.9), lx = sin(look), lz = cos(look), cp = cos(this.pitch), sp = sin(this.pitch);
    Hd.F.set(lx * cp, sp, lz * cp); Hd.U.set(-lx * sp, cp, -lz * sp);
    if (D > 0) { this.along(0, _a); this.along(0.1, _b); _way.subVectors(_a, _b).normalize(); Hd.F.lerp(_way, D).normalize(); const flat = max(1e-3, hypot(Hd.F.x, Hd.F.z)); Hd.U.set(-Hd.F.x / flat * Hd.F.y, flat, -Hd.F.z / flat * Hd.F.y); }   // (head first along its path)
    this.quick = this.poised === null;
    this.raise(N, Hd, dt); const held = this.wrapped, up = this.stood, X = this.stand;
    let tx = 0, ty = 0, tz = 0, hx = 0, hz = 1, by = 0, s = 0, py = NaN, lx_ = 0, ly_ = 0, lz_ = 0;
    if (T.k === 0) T.wall = 0;
    const club = T.long > TAIL ? 0.9 * T.k : 0;           // (the tail it strikes with swells into a club)
    const idle = this.sliding ?? 1, foot = this.tailFoot(pivot), R = this.r_, C = this.C, soft = this.soft, up_ = 1 - exp(-6 * dt);
    if (dt > 0 && !(T.k > 0 && T.long > TAIL)) this.trail.ease(3, this.C, this.floor);   // (while its tail strikes the rest of it lies still: what it swings from stays put)
    for (let i = 0; i < NB; i++) soft[i] += (this.lift[i] - soft[i]) * up_;
    for (let i = 0; i < NB; i++) {
      const u = i * SEG, g = R[i] = G_(i) * M.fat[i];
      let x, y, z, air = D > 0.5 && i < up ? 1 : 0;
      if (i < up) { x = X[i * 3]; y = X[i * 3 + 1]; z = X[i * 3 + 2]; if (D > 0) { this.along(u, _a); x = mix(x, _a.x, D); y = mix(y, _a.y + g * 0.92, D); z = mix(z, _a.z, D); } }
      else {                                               // (where it rises over something it covers less of the floor)
        if (i > up) s += SEG * sqrt(1 - min(0.6, ((soft[i] - soft[i - 1]) / SEG) ** 2)); else s = u;
        this.along(s, _a); x = _a.x; y = _a.y + g * 0.92; z = _a.z; air = _a.y < this.floor - 0.02 || abs(_a.y - py) > SEG * 0.5 ? 1 : 0; py = _a.y;
      }
      if (i === foot) { hx = x - P[i * 3 - 3]; hz = z - P[i * 3 - 1]; tx = x; ty = y; tz = z; T.at.set(x, y, z); T.s = s; T.own = atan2(hx, hz); }
      if (i > foot && T.k > 0) {                           // the tail raised: each bit of it turned up and round from the way it lay (all the same way round: `by`), and trailing the swing
        const j = (i - foot) / (NB - foot), whole = min(1, (NB - foot) * SEG / T.long), most = 2.6 * whole, own = atan2(hx, hz), lies = atan2(x - lx_, z - lz_);
        const up = T.up * 1.5 * smooth(0, 0.55, j) + T.shake * 0.05 * sin(t * 74 + j * 4) * j, sway = 0.10 * sin(t * 2.3 + j * 3) * j * T.up;
        const way = own + clamp(turn(T.dir - own) + T.sweep - T.lag * whole * j * j, -most, most) * smooth(0, T.bends, j) + sway, yaw = lies + (by += turn(way - lies - by)) * T.k, tilt = mix(asin(clamp((y - ly_) / SEG, -1, 1)), up, T.k);
        lx_ = x; ly_ = y; lz_ = z;
        const go = cos(tilt) * SEG, ox = tx - C.x, oz = tz - C.z, out = this.hollow.edge - g; tx += sin(yaw) * go; tz += cos(yaw) * go; ty = max(ty + sin(tilt) * SEG, this.floor + g * 0.92);
        if (hypot(tx - C.x, tz - C.z) > out) {              // at the wall it bends along it, round to the side it already goes
          const o = hypot(ox, oz) || 1, along = (cos(yaw) * ox - sin(yaw) * oz) / o; if (!T.wall || along * T.wall < -0.5) T.wall = along < 0 ? -1 : 1;
          const a = atan2(ox, oz) - T.wall * go / out; tx = C.x + sin(a) * min(o, out); tz = C.z + cos(a) * min(o, out);
        }
        x = tx; y = ty; z = tz; if (T.k > 0.5) air = 0;
      } else if (i > foot) {                               // at rest its tip curls and uncurls
        const j = (u - pivot) / T.long, curl = 0.05 * sin(t * 1.3 + j * 4) * j * j; x += hz * curl; z -= hx * curl; y += 0.015 * j * j * (1 + sin(t * 1.7));
      }
      if (i <= foot) { lx_ = x; ly_ = y; lz_ = z; }
      P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z; this.air[i] = air;
      if (i > 2) hug(P, i, g, C, this.floor, held ? smooth(up, up + 9, i) : 1);   // (what stands up off the taproot, and the first of what it stands up from, doesn't cling to it)
      // muscle bunching along it as it goes, and its scales on end in a wave from the tail when it is roused
      M.fat[i] = (this.swell?.[i] ?? 1) * (1 + club * smooth(0.70, 0.88, u / LONG)) * (1 + 0.035 * idle * sin(this.phase * 1.7 + u * 11));
      M.lift[i] = this.ruffle * (0.55 + 0.45 * sin(u * 7 + t * 11));
    }
    over(P, R, NB, SEG, 0, T.k > 0 ? foot : NB, this.lift, this.own, this.husk, this.inSkin(), this.air);
    const E = this.shown, most = dt > 0 ? 3 * dt : 9; for (let i = 0; i < NB; i++) { E[i] += clamp(this.lift[i] - E[i], -most, most); P[i * 3 + 1] += E[i] - this.lift[i]; }   // (it goes up and down over things, never all at once)
    this.wound = false; for (let i = up + 6; i < NB && !this.wound; i += 3) this.wound = (T.k === 0 || i < foot) && this.own[i] - this.floor > 0.14 && hypot(P[i * 3] - C.x, P[i * 3 + 2] - C.z) < 0.42;
    Hd.at.fromArray(P, 0); if (D > 0) this.hd.copy(Hd.at);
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
    const P = this.model.points, R = this.r_, end = this.tail.k > 0 ? Math.floor((LONG - this.tail.long) / SEG) : NB; let y = this.floor + g * 0.92;   // (its raised tail goes over its neck, not under)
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
    const held = this.wrapped; for (let i = n - 1; i >= 0; i--) { const r = this.r_[i] || g; X[i * 3 + 1] = max(X[i * 3 + 1], y0 + r * 0.92); hug(X, i, this.wound && !held ? mix(r, 0.25, smooth(0.08, 0.2, X[i * 3 + 1] - y0)) : r, C, y0, held ? 0 : 1); }   // (and clear of the loops it is still wound in, but for the top one it stands up from)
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
    let round = turn(a - yaw); if (this.state === this.turning && abs(round - this.rounds) > PI && abs(round) > 2) round -= Math.sign(round) * TAU;   // (on round the way it was already turning, never flipped to the other)
    this.turning = this.state; this.rounds = round;
    T.cut(long); G.copy(_b); const n = Math.ceil(long / 0.01), go = long / n;
    for (let i = 0; i < n; i++) { const by = clamp(round, -go / 0.24, go / 0.24); yaw += by; round -= by; G.x += sin(yaw) * go; G.z += cos(yaw) * go; this.yaw = yaw; this.keepIn(G); round -= this.yaw - yaw; yaw = this.yaw; T.push(G.x, G.y, G.z); }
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
    this.inn = mix(this.inn, this.wound && !this.dead && !this.deep && this.state !== 'strangle' ? 0.47 : 0.27, 1 - exp(-dt * 4));   // (outside its own loops for as long as it is still wound in them)
    this.keepIn(G);
    if (!this.climbing && !this.aloft) G.y = mix(G.y, this.floor, 1 - exp(-dt * mix(2.6, 14, smooth(0.36, 0.55, hypot(G.x - this.C.x, G.z - this.C.z)))));   // (off the taproot, down to the floor)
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
  mark(shape, at, size, yaw, kind, vsize, half, geo) {
    const m = new THREE.Mesh(geo || (shape === 'strip' ? STRIP : shape === 'wedge' ? WEDGE[half] ||= new THREE.CircleGeometry(1, 32, -half, half * 2).rotateX(-PI / 2) : FLAT), new TeleMaterial(this.color, shape, half));
    m.position.copy(at).setY(this.floor + 0.003); m.scale.copy(size); m.rotation.y = yaw; m.renderOrder = 3; m.name = 'tanglecrown warning'; m.userData.noCollide = true;
    this.scene.add(m);
    const v = this.fx.volume(this.color, kind, _m.copy(at).setY(this.floor), vsize); v.rotation.y = shape === 'wedge' ? yaw + PI / 2 : yaw;
    const w = { floor: m, vol: v, set: (k) => { m.material.progress = v.material.progress = clamp(k); }, done: () => { m.removeFromParent(); m.material.dispose(); v.removeFromParent(); v.material.dispose(); } };
    this.warn.push(w); return w;
  }
  unmark(w) { if (!w) return; w.done(); const i = this.warn.indexOf(w); if (i >= 0) this.warn.splice(i, 1); }
  clearWarnings() { for (const w of this.warn) w.done(); this.warn.length = 0; }

  // it caught the jelly
  struck(amount, from, knock, what, P, launch = 0.06) {
    const mate = this.lights.mate;
    bus.emit('damage_taken', { targetId: PLAYER, amount, source: 'boss', from: 'tanglecrown-' + what, at: from.clone() }); if (mate && !this.lights.mate) return;   // (a light swimming with the jelly took it, shove and all)
    _dir.subVectors(P.position, from).setY(0); if (_dir.lengthSq() < 1e-8) _dir.set(sin(this.look), 0, cos(this.look)); _dir.normalize();
    bus.emit('knockback', { targetId: PLAYER, dir: _dir.clone(), force: knock, launch });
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
    this.t += dt; this.st += dt; this.hurtT -= dt; this.dt = dt; ranBy(this, dt, player.position);
    this.body = this.body || { radius: player.cfg.radius, height: player.cfg.height };
    U.uFlash.value = max(0, U.uFlash.value - dt * 5);
    // the swarms: at each mark of its Health, once
    const marks = this.marks ||= [S.swarm.first, S.swarm.second, S.swarm.third];
    if (!this.dead && this.swarms < marks.length && this.hp <= this.maxHp * marks[this.swarms]) { this.swarms++; this.swarm(S.swarm.roaches); }
    if (!this.dead && !this.shedDone && this.state !== 'shed' && this.hp <= this.maxHp * S.shed.at && this.state === 'stalk') this.go('shed');
    this.spawnSwarm(dt);
    this.tickPods(dt, P);
    this.tickShots(dt, P);
    this.tickQuakes(dt, P);
    this.tickStrangle(dt);
    const st = this.state;
    if (!dt && !this.st);      // (Stunned just as an attack begins: it begins once its clock runs again, or what it sets up first is never set)
    else if (st === 'rise') this.rise(dt, P);
    else if (st === 'stalk') this.stalk(dt, P);
    else if (st === 'shed') this.shed(dt, P);
    else if (st === 'death') this.passing(dt);
    else this[st === 'slam' ? 'slam_' : st](dt, P);
    if (!this.dead) { const calm = st === 'stalk' || st === 'rise'; this.ease('ruffle', calm ? 0 : 0.35, 4, dt); if (calm) this.look_(dt); }
    this.tongueFlick(dt);
    this.pose(dt); this.lights.tick(dt, player);
    this.nearest(P);
    if (!this.dead || this.st < 0.5) bus.emit('boss_health', { name: this.B.name, hp: max(0, this.hp), maxHp: this.maxHp, shielded: this.state === 'shed', shieldText: 'SHEDDING' });
    return { push: this.solid(player) };
  }
  go(state) {
    this.layTail();
    for (const w of this.signs) this.unmark(w); this.signs.length = 0;   // (an attack cut short takes its Warnings with it)
    this.lane = this.ring = this.ring2 = this.half = null; this.nth = 0; this.deep = 0;
    this.swell = null; this.climbing = null;
    this.state = state; this.turning = null; this.woundFor = null; this.linking = 0; this.st = 0; this.sub = 0; this.hitDone = false; this.lunged = 0;
    const T = this.tail; T.shake = 0; T.dir0 = null; if (T.k <= 0) { T.long = TAIL; T.bends = 0.6; }
  }

  // its nearest point to the jelly: what the jelly aims at, and how thick it is there
  nearest(P) {
    const pts = this.model.points; let best = 1e9, bi = -1;
    for (let i = 0; i < NB; i += 2) { if (pts[i * 3 + 1] < this.floor) continue; const dx = pts[i * 3] - P.x, dy = pts[i * 3 + 1] - P.y - 0.03, dz = pts[i * 3 + 2] - P.z, d = dx * dx + dy * dy * 0.5 + dz * dz; if (d < best) { best = d; bi = i; } }
    this.buried = bi < 0; if (this.buried) { this.pos.copy(this.ringAt || this.holeAt).setY(this.floor); this.near = 9; return; }   // (nothing of it is above the ground)
    this.pos.fromArray(pts, bi * 3); this.r = G_(bi) * this.model.fat[bi] + 0.01; this.near = sqrt(best);
  }
  // its body (and its husk) is solid: the jelly is pushed out of it unless it is above it
  solid(player) {
    const P = player.position, R = player.cfg.radius, pts = this.model.points; _push.set(0, 0, 0);
    if (!this.dead) for (let i = 2; i < NB - 4; i += 2) shove(P, R, pts[i * 3], pts[i * 3 + 1], pts[i * 3 + 2], G_(i) * this.model.fat[i]);
    if (this.husk) for (let i = 0; i < this.husk.length; i += 4) shove(P, R, this.husk[i], this.husk[i + 1], this.husk[i + 2], this.husk[i + 3]);
    this.wallsPush(P, R, _push);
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
    // then the whole length of it off the taproot in one rush, once round the Hollow (what it can do still wound up is little)
    const on = this.st - 1.7; if (on < dt * 1.5) { this.side = this.sideOf(this.C); sfx.tangleSlither(2.6); }
    this.flare = max(0.35, this.flare - dt * 1.5); this.ease('jaw', 0.35, 5, dt); this.ease('pitch', -0.12, 4, dt); this.ease('neck', 0.7, 3, dt);
    this.orbit(dt, this.C, 1.2, this.side, 0.8 + 1.2 * smooth(0, 0.8, on), 0.03); this.poise(dt, 0.15, 0.9, 4);
    if ((this.puff = (this.puff || 0) - dt) <= 0) { this.puff = 0.07; this.hollow.dust(_a.copy(this.lead).setY(this.floor + 0.02), 0.13, 2, 0.35); }
    if (on > 1.5 && !this.wound || on > 4.5) this.go('stalk');
  }

  // between attacks: it keeps its distance and watches, flowing round the jelly, then picks what to do
  stalk(dt, P) {
    const S = this.skill('stalk'), long = this.fury ? S.furyTime : this.angry ? S.angryTime : S.time;
    const h = this.pos0(), d = hypot(P.x - h.x, P.z - h.z), behind = this.behind(P), far = d > S.near + 0.5;
    this.ease('neck', far ? 0.7 : 0.95, 3, dt); this.ease('jaw', 0.04, 6, dt); this.ease('pitch', -0.22, 4, dt);
    this.ease('flare', (this.angry ? 0.3 : 0.1) + 0.12 * max(0, sin(this.t * 0.9)), 4, dt);
    const T = this.tail; T.k = max(0, T.k - dt * 3); T.shake = 0;
    // circle in toward a spot `near` m from the jelly, round to one side of it
    const side = (this.attacks % 2 ? 1 : -1), a = atan2(h.x - P.x, h.z - P.z) + side * 0.5;
    const gx = P.x + sin(a) * S.near, gz = P.z + cos(a) * S.near;
    // some of it still in a hole or round the taproot: off round the Hollow till it is all out (most of what it does needs its whole length)
    const pull = !this.whole() || this.wound; if (this.st < dt * 1.5) { this.side = this.sideOf(this.C); if (pull) sfx.tangleSlither(2); }
    if (pull) this.orbit(dt, this.C, 1.15, this.side, S.race * smooth(0, 0.4, this.st), 0.03);
    else if (this.linking > 0) this.slither(dt, P.x, P.z, S.link, 0.04, 0.85, 7, 0.3);   // (round onto the jelly for the next of its combo)
    else this.slither(dt, gx, gz, far ? S.dash : S.speed * (this.angry ? 1.4 : 1), far ? 0.10 : 0.06, far ? 1.0 : 0.85, far ? 2.4 : 1.8, 0.04);
    this.poise(dt, far ? 0.16 : 0.27 + 0.03 * sin(this.t * 0.8), far ? 0.88 : 0.8, 5);
    if (far && this.st < dt * 1.5) sfx.tangleSlither(1.2);
    this.face(dt, P.x, P.z, this.linking > 0 ? 9 : 3.4);
    // (straight on into the next of its combo, as soon as there is a way into it: the first it might be, or after half a second any)
    if (this.linking > 0) { this.linking -= dt; const can = this.can(P), next = this.combo[0].split('/').find((n, i) => can[n] >= 1 && (!i || this.st > 0.5)); if (next) { this.combo.shift(); this.picked(next); this.begin(next, P); } else if (this.linking <= 0) this.combo.length = 0; else if (this.st > 0.4 && this.combo.length > 1) { this.combo.shift(); this.st = 0; } return; }
    if (this.st < long || pull && this.st < 3) return;
    if (this.strangles()) return this.go('strangle');
    this.begin(this.choose(P), P);
  }
  begin(name, P) {
    this.go(name); if (this.state === 'fell' && !this.tailFree(P) || this.state === 'sweep' && !this.tailFree(P, true)) this.sub = -1;   // (it brings its tail round first: `pass`)
  }
  // What next: how well each of its attacks suits where the jelly is (0: it can't from here)
  can(P) {
    const S = this.def.skills, h = this.pos0(), d = hypot(P.x - h.x, P.z - h.z), behind = this.behind(P), to = this.bearingTo(P), free = this.whole(), open = !behind && this.openWay(h, to, min(d, 0.6)) === to, can = {
      strike: open && d < S.strike.reach + 0.2 ? this.roomFor('strike', P) ? 3 : 0.4 : 0, spit: open && d > 0.4 ? 1.4 : 0.15, slam: !this.roomFor('slam', P) ? 0 : d < 1.4 ? 1.8 : 0.6, coil: free && !this.wound && this.ringsRound(P, ...this.coilIn()) ? 1.6 : 0, noose: free && !this.wound && this.ringsRound(P, ...this.nooseIn()) ? 1.6 : 0,
      charge: !this.roomFor('charge', P) ? 0 : d > 0.5 ? 2 : 1, fell: !free || this.wound ? 0 : !this.tailFree(P) ? 1.6 : behind ? 6 : 2.5, sweep: !free || this.wound ? 0 : !this.tailFree(P, true) ? 1.2 : behind ? 6 : 3, burrow: this.angry && free && !this.wound && this.ringsRound(P, RAD - 0.3, 0.55, S.burrow.radius) ? 2.2 : 0,
    };
    if (this.wound || !free) can.charge = can.slam = 0; return can;
  }
  // Of what it can do from here, one at random, each as likely as it suits where the jelly is and the longer it hasn't done it, and hardly ever what it has just done
  choose(P) {
    const late = this.lately, can = this.can(P);
    let sum = 0; for (const n in can) { const ago = late.indexOf(n); if (ago >= 0) can[n] *= [0, 0.35, 0.6][ago]; can[n] *= 1 + (this.waited[n] || 0) / 3; sum += can[n]; }
    let r = Math.random() * sum, pick = late[0] === 'spit' ? 'strike' : 'spit'; for (const n in can) if (can[n] && (r -= can[n]) <= 0) { pick = n; break; }
    const all = this.def.combos[this.angry ? 'raw' : 'whole'].filter((c) => c[0][0] === pick); this.combo = all.length ? all[Math.floor(Math.random() * all.length)].slice(1).map(([n]) => n) : [];   // (and what follows it)
    this.picked(pick); return pick;
  }
  picked(pick) { const late = this.lately; late.unshift(pick); late.length = min(late.length, 3); for (const n in this.def.skills) this.waited[n] = n === pick ? 0 : (this.waited[n] || 0) + 1; this.attacks++; }
  behind(P) { const h = this.pos0(); return abs(turn(atan2(P.x - h.x, P.z - h.z) - this.yaw)) > 2.1; }

  // At half Health: it stops, writhes, and tears out of its skin, which stays where it lay
  shed(dt, P) {
    const S = this.skill('shed'), U = this.model.uniforms, k = this.st / S.time;
    if (this.st < dt * 1.5) { this.clearWarnings(); sfx.tangleShed(); this.swell = this.bulge ||= new Float32Array(NB); }
    for (let i = 0; i < NB; i++) { this.swell[i] = 1 + 0.12 * sin(this.t * 9 - i * 0.35) * (1 - smooth(0.55, 0.65, k)); this.model.sap[i] = 0.5 + 0.5 * sin(this.t * 6 - i * 0.2); }
    this.tail.k = max(0, this.tail.k - dt * 3);             // (a tail it had raised comes down)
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
      const at = _a.set(this.C.x + sin(q.a) * (this.hollow.edge - 0.06), this.floor + 0.002, this.C.z + cos(q.a) * (this.hollow.edge - 0.06));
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
    this.dead = true; this.clearWarnings(); this.queue = null; this.dropShots(); for (const q of this.quakes) q.on = q.m.visible = q.v.visible = false; this.hollow.flood(0, 0);
    for (const p of this.pods) p.m.removeFromParent(); this.pods.length = 0;
    this.tail.shake = 0; this.swell = null;
    sfx.tangleDeath(); this.hung = this.aloft = this.state === 'strangle' && !!this.climbing; this.go('death');   // (`aloft`: up the taproot already, till its neck is drawn in; `hung`: beaten up there, for good)
  }
  // on round the taproot and up it, head first, at `speed` m/s (`rise` m in a turn)
  climb(dt, speed, rise = RISE) {
    const go = speed * dt, W = this.climbing, G = this.G, rh = WRAP; W.a += this.side * go / rh; W.h += go / (TAU * rh) * rise * smooth(0, 0.3, W.h + 0.06);
    G.set(this.C.x + sin(W.a) * rh, this.floor + W.h, this.C.z + cos(W.a) * rh);
    this.yaw = W.a + this.side * PI / 2; this.look += turn(this.yaw - this.look) * 0.1; this.advance(dt, go, 0, 0.7);
  }
  passing(dt) {   // (not `dying`: main.js starts the cat's finish on a Boss's `dying`)
    const U = this.model.uniforms, G = this.G;
    U.uHeal.value = smooth(0.7, 3.2, this.st); U.uRage.value = max(0, U.uRage.value - dt); U.uHeat.value = max(0, U.uHeat.value - dt * 2); this.tail.k = max(0, this.tail.k - dt * 2);
    this.ease('ruffle', this.st < 0.6 ? 1 : 0, 6, dt); this.look_(dt, 1.1, -0.1, 0.2);
    if (this.st < 0.95) {                                   // thrown back, crown wide, then down it comes
      const up = smooth(0, 0.3, this.st), down = smooth(0.55, 0.8, this.st); this.ease('neck', NECK, 8, dt);
      this.poise(dt, mix(0.25 + 0.45 * up, this.aloft ? 0.5 : 0.075, down), 0.74 + 0.16 * down, 14, 0, 0.4 * sin(this.st * 16) * (1 - down));
      this.pitch = mix(0.7 * up, -0.1, down); this.jaw = up * (1 - 0.8 * down); this.flare = up * (1 - down);
      if (down >= 1 && !this.fell && !this.aloft) { this.fell = true; this.slam(_e.copy(this.hd), 1.6); juice.shake(LOOK.num('tanglecrown-slam-shake', 0.22)); }
      return;
    }
    this.ease('jaw', 0, 3, dt); this.ease('pitch', 0.15, 2, dt); this.ease('flare', this.climbing ? 0.6 : 0, 3, dt); if (!this.aloft) this.ease('neck', 0.35, 2.5, dt);   // then, quieted, up round the taproot, its crown opening to the light
    if (this.aloft) {                                       // (its neck drawn back in to its top loop, and on up from there)
      this.payOut(dt, max(0.15, this.neck - 1.6 * dt)); if (this.neck <= 0.15) { this.aloft = false; this.homing = true; this.climbing = { a: atan2(G.x - this.C.x, G.z - this.C.z), h: G.y - this.floor }; }
    } else if (!this.climbing) {
      this.side ||= 1; if (!this.homing) { this.homing = true; this.side = this.sideOf(this.C); }
      const off = this.orbit(dt, this.C, WRAP, this.side, 1.0, 0.03); this.face(dt, this.C.x, this.C.z, 3);
      if (abs(off) < 0.03) this.climbing = { a: atan2(G.x - this.C.x, G.z - this.C.z), h: 0 };
    } else this.climb(dt, 0.8);
    this.poise(dt, 0.12, 0.9, 6, 0.03);
    // the soldiers' lights it still has let go and fly home, up through the hole (tanglecrown-lights.js)
    this.lights.letGo(this.st);
  }

  warm() {}
  dispose() {
    this.clearWarnings();
    for (const p of this.pods) p.m.removeFromParent();
    this.dropShots(); for (const q of this.quakes) { q.m.removeFromParent(); q.m.material.dispose(); q.v.removeFromParent(); q.v.material.dispose(); }
    this.podGeo?.dispose(); this.podMat?.dispose();
    this.model.dispose();
  }
}
Object.assign(Tanglecrown.prototype, ATTACKS, STRANGLE);
