// The rise: how the Paleshore's night ends, and how the Stillclaw comes to be its Boss (shore.js).
//
// In the last minute the hill in the middle breathes shorter and shorter (`breath`), harder each time, so that the grains hop at the jelly's feet; salt trickles off it, and the Rosewades go,
// one after another, out over the edge of the world. At the night's end (`BEATS` has the seconds):
//
//   draws    it breathes in, once. The salt closes over what rivers run, from the middle outward, and their light goes with it; the eye sinks down behind the jelly
//   still    it does not breathe out. Nothing moves at all
//   tips     the plates tip up, one after another, and it is dragged in from wherever it is, fast (stillclaw-ride.js)
//   bursts   one claw comes up through the hill, and up; the hill comes apart along its seams and off its back
//   slams    it comes down right in front of the jelly, and holds
//   hauls    all the rest of it is dragged out of the ground by that claw, in two heaves; between them the small one comes down (`second`); the brine and weed of an age pour off it
//   stands   it stands over the eye, black. Nothing moves
//   opens    one eye; then the other (`other`); they look about, and find the jelly (`finds`)
//   leans    it leans in: and the fight begins with what it does next (stillclaw.js `first`)
//
// What was round it sinks away or falls outward, and what is left is the pan (stillclaw-pan.js). No cut and no fade. The next night all of it is back (`reset`).
// All of it goes by how many seconds in it is (`at`), so it is the same at any frame rate. How it ends: stillclaw-end.js.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { smooth } from './jungle-land.js';
import { IS_TOUCH } from './touch.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { PAN, Pan } from './stillclaw-pan.js';
import { DOWN, Ride } from './stillclaw-ride.js';
import { SIZE, StillclawModel } from './stillclaw-model.js';
import { BROW, EYEBALL } from './stillclaw-skin.js';
import { Stillclaw } from './stillclaw.js';
import { End } from './stillclaw-end.js';

const { sin, cos, hypot, atan2, max, min, floor, abs, PI } = Math, TAU = PI * 2, clamp = (x) => max(0, min(1, x)), mix = (a, b, k) => a + (b - a) * k, wrap = (a) => atan2(sin(a), cos(a));
const BREATH = 12;                          // s from one breath of the sleeper to the next, all night (shore-salts.js)
export const BEATS = { still: 0.8, tips: 1.1, bursts: 1.5, blow: 2.16, slams: 2.42, hauls: 2.52, second: 2.93, stands: 3.24, opens: 3.42, other: 3.64, finds: 3.8, leans: 3.86 };      // (s in; the fight begins at --stillclaw-rise)
const LATE = 0.8;                           // s: the ground's own seconds (stillclaw-pan.js) begin this much later: after the breath
const APART = BEATS.bursts, GONE = 3.3;     // s in: the hill begins to come apart; and there is nothing left of it
const LIES = 2.95;                          // s in: the ground lies still
const DEEP = 0.62 * SIZE, BACK = 0.26;      // m: how far under the ground it comes from, and how far behind where it will stand
const CLEAR = 1.44, LID = 6.4;              // m: how far out the pan clears what stood there; how far out the salt closes over the rivers
const FELL = 1.75;                          // m: a dead tree with its foot nearer than this goes over, outward
// where the eye goes: s in, how steep (rad), how far off and how far ahead of the jelly it looks (both to the fight's own: --stillclaw-camera-*), how much higher and wider with the land close behind it (camera.js `rise`, `wide`)
const EYE = [[0, 0.42, 0.95, 1, 0, 6], [0.8, 0.30, 0.80, 1.5, 0, 8], [1.4, 0.34, 0.30, 1.8, 0, 10], [1.95, 0.12, 0.28, 1.9, 0.2, 14], [2.8, 0.05, 0.28, 1.9, 0.6, 24], [3.2, 0.01, 0.5, 1.9, 0.75, 24], [4.2, 0.01, 0.5, 1.5, 0.65, 22]], OF = ['pitch', 'distance', 'ahead', 'rise', 'wide'];
const NEAR = 0.30;                          // m: from `hauls` on the eye is held this close, whatever is behind it (it stays on the pan)
const TURNS = 5, SETTLES = 1.1;             // 1/s: how much faster than usual the eye comes round behind the jelly as it is dragged; s into the fight that it takes to go to the fight's own place
const _p = new THREE.Vector3(), _q = new THREE.Vector3();

export class Rise {
  constructor(shore) {
    this.shore = shore; this.pan = new Pan(shore); this.crab = new StillclawModel(shore); this.on = this.there = false; this.t = this.was = 0; this.long = LOOK.num('stillclaw-rise', 4.2); this.last = LOOK.num('stillclaw-rise-last', 60);
    const part = (key) => shore.parts.find((p) => p[key]); this.salts = part('sleeper'); this.wood = part('trees'); this.air = part('puff'); this.birds = part('birds');
    this.end = new End(this); this.ride = new Ride(shore, [BEATS.tips, 2.62]); this.own = this.near = 0; this.falls = []; this.wet = LOOK.list('stillclaw-rise-brine', ['#a9ccd4', '#6f97a2', '#46574a', '#dfe9ee']); this.bits = LOOK.list('stillclaw-bits', ['#d5dee8', '#9fb0c2', '#f2f6fa']);
    this.u = { value: new THREE.Vector4(0, 0, 0, 0) };                      // for the hill: x its breath (s), y drawn in beyond any breath of the night's (0..1), z s since it began to come apart
    const { list } = this.salts.sleeper; this.salts.sleeper.body.updateMatrixWorld(true); this.limbs = { value: Array.from({ length: 24 }, (_, i) => { list[i]?.getWorldPosition(_p) ?? _p.set(0, 0, 0); return new THREE.Vector2(_p.x || 0.01, _p.z); }) };      // (where each of its limbs turns)
    this.hill = shore.root.children.filter((m) => m.name === 'the Stillclaw' || m.name === 'the Stillclaw in the brine'); for (const m of this.hill) this.loosen(m.material);
  }

  block() {
    const { shore } = this, y = this.pan.y, ph = IS_TOUCH ? '-phone' : '', look = (n, d) => LOOK.num('stillclaw-camera-' + n, d);
    this.nominal = { distance: look('distance' + ph, 1.25), pitch: look('tilt', 0.55), ahead: look('ahead', 0.35), wide: look('wide', 6), rise: 0, blur: look('blur', 0.25) };
    return this.boss = {
      name: 'The Stillclaw', kind: 'stillclaw', brain: Stillclaw, line: 'What it puts down, stays.', lineLost: 'It is wearing you.', lineWon: 'It has shut its shell again.', falls: 'The Stillclaw goes to the sea.', track: 'music-stillclaw', shore, rise: this,
      arenaMin: [-PAN, y, -PAN], arenaMax: [PAN, y + 2, PAN], walls: [], playerStart: [0, y + 0.01, DOWN],
      view: { ...this.nominal },
      silent: true, sleeps: (x, z) => 0.9 + 0.35 * hypot(x, z),
      pullSecs: this.long + 0.1, pull: (P, t, dt, player) => this.carry(P, t, dt, player), carried: () => this.there,
      enter: () => { const M = this.crab; if (!this.on) this.begin(_p.set(0, 0, DOWN)); this.at(this.long + 1); if (this.there) { M.awake = () => { delete M.awake; }; this.lowered = { ...this.boss.view }; } this.there = false; },      // (seen up: the fight takes it over as it stands, and does not set it down anew)
    };
  }

  // the hill comes apart: along its three rings of plates, and each of those here and there; a limb by itself. What has come loose is thrown up, tips over outward, and falls
  loosen(m) {
    const put = (key, a, b) => { if (!m[key].includes(a)) throw new Error(`stillclaw-rise: the hill has no ${a}`); m[key] = m[key].replace(a, () => b); }, first = /void main\(\)\s*\{/; m.uniforms.uRise = this.u; m.uniforms.uLimb = this.limbs;
    m.vertexShader = m.vertexShader.replace(first, 'uniform vec4 uRise; uniform vec2 uLimb[BODY]; varying float vPiece;\nfloat own_(float n) { return fract(sin(n * 12.9898) * 43758.5453); }\n$&');
    put('vertexShader', '(uT - aPart.z * 0.5)', '(uRise.x - aPart.z * 0.5)');
    put('vertexShader', 'p.y += aPart.y * breath;', `p.y += aPart.y * (breath + uRise.y * 3.5) + 0.022 * uRise.y * smoothstep(0.95, 0.2, length(position.xz));
  float r = length(position.xz), side = atan(position.z, position.x) / 6.28319 + 0.5, many = r < 0.26 ? 3.0 : r < 0.52 ? 8.0 : 13.0; vPiece = aPart.x > 0.5 ? 60.0 + aPart.x : (r < 0.26 ? 0.0 : r < 0.52 ? 10.0 : 30.0) + min(many - 1.0, floor(side * many + 0.35 * sin(r * 17.0 + side * 25.0)));
  if (uRise.z > 0.0) { p.y = max(p.y, -0.3);      // (what it stands on goes a long way down)
    float n = own_(vPiece + 3.0), at_ = aPart.x > 0.5 ? length(uLimb[int(aPart.x + 0.5)]) : (r < 0.26 ? 0.13 : r < 0.52 ? 0.4 : 0.72), dir = aPart.x > 0.5 ? atan(uLimb[int(aPart.x + 0.5)].y, uLimb[int(aPart.x + 0.5)].x) : (mod(vPiece, 10.0) + (vPiece > 39.5 ? 10.0 : 0.0) + 0.5) / many * 6.28319 - 3.14159, go = max(0.0, uRise.z - 0.38 * n - 0.32 * smoothstep(0.0, 0.8, at_)), k = min(go, 0.3) / 0.3;
    vec3 out_ = vec3(cos(dir), 0.0, sin(dir)), mid = out_ * at_ + vec3(0.0, 0.1, 0.0), q = p - mid; float a = -(1.0 + 1.8 * n) * go * go * 2.2 - 0.25 * k, c = cos(a), s = sin(a), w = dot(q, out_);
    q += out_ * (w * c + q.y * s - w) + vec3(0.0, q.y * c - w * s - q.y, 0.0);
    p = mid + q + out_ * (0.55 + 0.5 * n) * go + vec3(0.0, (1.15 - 0.8 * smoothstep(0.1, 0.8, at_)) * go - 2.4 * go * go, 0.0); vN += out_ * (dot(vN, out_) * (c - 1.0) + vN.y * s) + vec3(0.0, vN.y * (c - 1.0) - dot(vN, out_) * s, 0.0);
  }`);
    m.fragmentShader = m.fragmentShader.replace(first, 'uniform vec4 uRise; varying float vPiece;\n$&\n  if (uRise.z > 0.0 && fwidth(vPiece) > 0.002) discard;      // (where it has torn)\n');
  }

  // --- the night's last minute (stage.tick: once a step, whatever the run is doing)
  tick(run) {
    this.run = run; const { shore } = this; if (run.phase === 'boss' && this.lowered) {      // (the fight begins with the eye where the rise left it, and it goes from there; stillclaw.js `lookOver` has how steep and how far)
      const { boss: { t, camera: C, view } } = run, k = smooth(0, SETTLES, t), from = this.lowered; Object.assign(view, this.nominal); for (const q of ['ahead', 'rise', 'wide']) C[q] = mix(from[q], this.nominal[q], k); if (k >= 1) { this.lowered = null; Object.assign(this.boss.view, this.nominal); }
    }
    if (run.phase !== 'explore') return; if (this.on) this.reset();
    const k = smooth(run.duration - this.last, run.duration - 6, run.t); if (k > 0 && !this.near) { this.ride.ways(); this.leave(); } this.near = k;
    if (this.birds && run.t > run.duration - this.last) for (const g of this.going) if (!g.gone && run.t > run.duration - this.last + g.t) { g.gone = true; this.fly(g.a); }
  }
  // the tall birds have been listening: one after another they are up and away, outward, and nobody sees them come back this night
  leave() { this.going = this.birds ? this.birds.birds.map((a, i) => ({ a, t: 3 + (this.last - 16) * (i + 0.5 * a.own) / this.birds.birds.length, gone: false })) : []; }
  fly(a) {
    const B = this.birds, home = B.flocks[0].stands[0], up = a.mode === 'fly' ? 0 : B.off(a, a.flock?.stands[0] || home, 0.3 + 0.4 * a.own, true) ? (a.path[4] > a.path[1] + 0.02 ? 4 : 5) : 1, P = a.path; let n = up;
    if (!up) { n = 1; P[0] = a.x; P[1] = a.y; P[2] = a.z; } else if (up === 1) { P[0] = a.x; P[1] = max(B.land.at(a.x, a.z), B.land.level(a.x, a.z)); P[2] = a.z; }
    let x = P[n * 3 - 3], y = P[n * 3 - 2], z = P[n * 3 - 1], b = n > 1 ? atan2(z - P[n * 3 - 4], x - P[n * 3 - 6]) : atan2(z, x); const out = atan2(z, x) + 0.35 * (a.own - 0.5);
    for (let i = 0; n < 40; i++) { const l = i < 8 ? 0.55 : 14; b += clamp(abs(wrap(out - b)) / 0.5) * min(abs(wrap(out - b)), 0.5) * Math.sign(wrap(out - b)); x += cos(b) * l; z += sin(b) * l; y = max(y + (i < 8 ? 0.22 : 3), B.land.at(clamp(x / 8 + 0.5) * 8 - 4, clamp(z / 8 + 0.5) * 8 - 4) + 0.5); P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = z; n++; }
    a.points = n; a.u = 0; a.gone = up ? 0 : a.gone; a.end = 1e3; if (up === 1) Object.assign(a, { wait: 0.3 + 0.4 * a.own, step: 0, phase: 0, speed: 0 }); a.mode = 'fly'; a.goal = { x, y, z };
  }

  // where it is in its breath (s, of BREATH): the whole shore's clock, till the last minute, when it is its own
  get breath() { return this.near || this.on ? this.own : this.shore.t; }
  // once a frame, after everything else of the shore's has moved (shore.js)
  update(dt) {
    const { shore, u } = this, was = this.own; if (!this.near && !this.on) this.own = shore.t; else if (!this.on) {
      this.own += dt * (1 + 5 * this.near);
      const n = floor(this.own / BREATH + 0.25); if (dt > 0 && n !== floor(was / BREATH + 0.25)) this.stir(this.near);      // (it begins to draw in)
    }
    u.value.x = this.breath; for (const m of this.hill) if (this.on && this.t > GONE) m.visible = false;      // (its own part puts it back in the picture whenever the camera comes nearer: shore-salts.js `look`)
    if (this.end.t) this.end.paint();
  }
  // what salt lies loose on it trickles off; and the nearer it is to waking the further its breath goes through the floor: grains hop at the jelly's feet, and what water it stands in shivers
  stir(k) {
    sfx.stillStir?.(k); if (k > 0.45) sfx.stillHeart?.(k); const { air, run } = this, { land, weave, ripples } = this.shore; if (!run?.fx) return; juice.shake(0.05 * k + 0.12 * k * k);
    for (let i = 0; i < 3 + 9 * k; i++) { const a = i * 2.4 + this.breath, r = 0.55 + 0.35 * sin(i * 5.1) ** 2, x = cos(a) * r, z = sin(a) * r, y = land.at(x, z) + 0.05; air?.puff(0, x, y, z, cos(a) * 0.12, 0.05, sin(a) * 0.12, 0.012, 0.05 + 0.05 * k, 0.9, 0.35 + 0.3 * k); if (i % 3 === 0) run.fx.burst(_p.set(x, y + 0.03, z), this.bits, 2, 0.004, 0.16, y - 0.04); }
    const P = run.player.position; weave.pulse(0, 0, 0.5 + k); if (k < 0.25) return; ripples?.push(P.x, P.z, 0.12, 0.5 * k); for (let i = 0; i < 5 * k; i++) { const a = i * 2.4 + this.breath * 3, x = P.x + cos(a) * 0.13, z = P.z + sin(a) * 0.13, y = land.at(x, z); if (P.y - y < 0.1) run.fx.burst(_p.set(x, y + 0.004, z), this.bits, 1, 0.0035, 0.12 + 0.16 * k, y); }
  }

  // --- the night's end
  // the jelly is at P: what will fall, and which way, is settled now
  begin(P, player) {
    this.on = true; this.t = this.was = 0; this.fled = false; const { wood, pan } = this, tips = player ? this.ride.start(P, player) : [], way = player && this.ride.way; pan.with(tips.map((T) => ({ ...T, t: T.t - LATE }))); this.done = 0; this.falls.length = 0;
    this.face = atan2(this.salts.sleeper.way.x, this.salts.sleeper.way.z); this.to = way ? atan2(way.x.at(-1), way.z.at(-1)) : 0; this.face = this.to + max(-0.9, min(0.9, wrap(this.face - this.to)));
    // the dead trees that stand on it, or lie across it, go over (or round) till they lie outward, and off the way in
    for (const t of wood?.trees || []) {
      const lies = t.state === 'lies' || t.state === 'falls', far = hypot(t.x, t.z), d = lies ? wood.off(t, t.dx, t.dz, 0, 0) : far; if (far > FELL && d > PAN + 0.25) continue;
      const a = atan2(t.z, t.x), push = max(0, 1.62 - far), X = t.x * (1 + push / far), Z = t.z * (1 + push / far); let best = -1, to = a;
      for (const o of [0, 0.35, -0.35, 0.7, -0.7, 1, -1]) { let clear = 9; if (way) for (let i = 0; i < way.x.length; i += 4) { const c = cos(a + o), s = sin(a + o), u = max(0, min(t.tall, (way.x[i] - X) * c + (way.z[i] - Z) * s)); clear = min(clear, hypot(X + c * u - way.x[i], Z + s * u - way.z[i])); } if (min(clear, 0.35) > best + 0.02) { best = min(clear, 0.35); to = a + o; } }
      const F = { t, from: lies ? atan2(t.dz, t.dx) : to, over: t.over, to, at: LATE + 0.45 + 0.3 * far + 0.15 * sin(t.i * 7), rest: 0, down: false }; F.from = to + wrap(F.from - to); t.dx = cos(to); t.dz = sin(to); F.rest = lies ? t.over : wood.rest(t); t.dx = cos(F.from); t.dz = sin(F.from); t.lay = lies; t.state = 'lies'; t.since = -1e9; t.down = true; t.speed = 0; this.falls.push(F);
      for (const L of wood.life) L.spots = L.spots.filter((s) => hypot(s.x - t.x, s.z - t.z) > t.reach);      // (what grew on it)
    }
    if (wood) wood.wait = Infinity;      // (and no other comes down while it fights)
  }

  // everything but the jelly, t seconds in
  at(t) {
    const { pan, crab, wood, long, u } = this, U = pan.u.value; this.was = this.t; this.t = t;
    pan.at(t - LATE); U.x = CLEAR * smooth(LATE + 0.6, LATE + 1.7, t); U.y = smooth(LATE + 0.6, LATE + 1.5, t); U.z = LID * clamp((t - 0.05) / 1.1) ** 1.3; u.value.y = smooth(0, BEATS.still - 0.04, t); u.value.z = max(0, t - APART);
    for (const F of this.falls) {
      const k = clamp((t - F.at) / 0.85), { t: T } = F, a = mix(F.from, F.to, smooth(0, 1, k)); T.dx = cos(a); T.dz = sin(a); T.over = mix(F.over, F.rest, k * k * k); T.post.position.y = -60; T.post.updateMatrixWorld(true); if (k > 0 && !F.stirred) { F.stirred = true; if (!T.lay && t < long) wood.say('tree-creak', T, 1); } wood.stale = true;
      if (k >= 1 && !F.down) { F.down = true; T.swung += 1.2; if (t < long) { wood.landing = true; wood.say('tree-fall', T, 0.6); for (let i = 1; i < 7; i++) this.air?.puff(0, T.x * (1 + (1.62 / hypot(T.x, T.z) - 1) * (hypot(T.x, T.z) < 1.62)) + T.dx * T.tall * i / 7, this.shore.land.at(T.x, T.z) + 0.03, T.z + T.dz * T.tall * i / 7, -T.dz * 0.2 * (i % 2 ? 1 : -1), 0.1, T.dx * 0.2 * (i % 2 ? 1 : -1), 0.02, 0.12, 0.9, 0.5); wood.landing = false; } }
    }
    if (t > BEATS.bursts - 0.1 && !pan.bare) { pan.empty(true); this.clearLogs(); }
    if (t > LATE + 1.2) this.end.settle();
    if (t >= LIES && !this.settled) { this.settled = true; pan.settle(); }
    this.stand(t);
  }
  // nothing walks on a tree that has gone
  clearLogs() { const C = this.shore.crawl, bare = this.wood?.bare; if (!C || !bare) return; const s = 2 * C.half / (C.n - 1); for (const { t, from } of this.falls) if (t.lay) for (let j = 0; j < C.n; j++) for (let i = 0; i < C.n; i++) { const x = i * s - C.half, z = j * s - C.half; if (this.wood.off(t, cos(from), sin(from), x, z) < 0.2 && hypot(x, z) > PAN + 0.12) C.over[j * C.n + i] = bare[j * C.n + i]; } }

  // it gets up: t s in, from under the hill to where the fight begins
  stand(t) {
    const { crab: M, pan, long } = this, W = M.want, B = BEATS, [big, small] = M.claws, y = pan.y; if (t < B.bursts - 0.05) { M.holder.visible = false; return; } if (!M.holder.visible) { M.at.set(0, y - DEEP, 0); M.face = this.face; M.awake(); this.done = 0; }
    M.reset(); M.face = this.face + wrap(this.to - this.face) * smooth(B.blow, B.stands - 0.1, t);
    // it comes up as it hauls: a shove as the claw goes through, then two heaves, each faster and faster till it stops short; and back from where it will stand, by as much
    const pull = (from, to) => clamp((t - from) / (to - from)) ** 2.4, sag = (from) => (t > from ? 0.05 * Math.exp(-7 * (t - from)) * sin(22 * (t - from)) : 0), up = 0.24 * (1 - (1 - clamp((t - B.bursts) / 0.3)) ** 3) + 0.32 * pull(B.hauls, B.hauls + 0.26) + 0.44 * pull(B.second, B.stands), lean = smooth(B.leans, long, t), out = -BACK * (1 - pull(B.hauls, B.stands)) + 0.10 * lean;
    const f = this.to; M.at.set(sin(f) * out, y - DEEP * (1 - up + sag(B.hauls + 0.26) + sag(B.stands)), cos(f) * out); if (t >= long) { M.at.y = y; return; }
    const at = (o, side, away, high) => o.set(sin(f) * away + cos(f) * side, y + high, cos(f) * away - sin(f) * side), hold = (c, side, away, high, tilt, back, w) => { c.guard = false; c.w = w; at(c.to, side, away, high); c.way.set(cos(f) * tilt - sin(f) * back, 1, -sin(f) * tilt - cos(f) * back).normalize(); };
    // a claw goes up, waits, opens; and comes down (each blow is begun once, for just as long as is left of it), and is held there while it hauls on it
    const strike = (c, n, from, to, side, away, lift) => { if (this.done < n && t < to) { this.done = n; at(_p, side, away, 0.02); c.blow(_p, _q.set(sin(f), -0.75, cos(f)).normalize(), max(0.03, to - t), { lift, past: 0.05 }); } c.guard = false; c.w = 45; c.open = t < to ? 0.7 : 0.25; };
    if (t < B.blow) { const k = smooth(B.bursts + 0.3, B.blow - 0.08, t); hold(big, 0.10, 0.26 - 0.30 * k, 1.02 + 0.06 * k + 0.008 * sin(t * 60) * k, -0.25, 0.1 + 0.45 * k, 26); big.open = 0.1 + 0.9 * k; } else if (t < B.stands + 0.08) strike(big, 1, B.blow, B.slams, 0.05, DOWN - 0.29, 0.1); else big.free();
    if (t >= B.bursts + 0.5) { if (t < B.second - 0.22) hold(small, -0.34, 0.2, 0.52 * smooth(B.slams, B.second - 0.3, t) - 0.12, 0.15, 0, 24); else if (t < B.stands + 0.03) strike(small, 2, B.second - 0.22, B.second, -0.46, DOWN - 0.34, 0.08); else small.free(); } else hold(small, -0.3, 0.1, -0.3, 0.15, 0, 24);
    // then over the eye, and nothing moves; its eyes; and down to the jelly
    const over = smooth(B.stands - 0.2, B.stands, t) * (1 - lean); W.rate = 11; W.high = 0.24 + 0.16 * over + 0.03 * lean; W.pitch = -0.30 * sin(PI * clamp((t - B.hauls) / 0.8)) - 0.16 * over + 0.20 * lean; W.roll = 0.10 * pull(B.hauls, B.hauls + 0.26) * smooth(B.stands, B.second, t) - 0.10 * pull(B.second, B.stands) * smooth(B.opens, B.stands, t);
    W.dim = 1 - smooth(B.opens - 0.06, B.opens + 0.14, t); W.still = smooth(B.stands, B.stands + 0.1, t) * smooth(B.finds, B.finds - 0.1, t); W.lids = t < B.opens ? 0 : 1.25; W.brows = smooth(B.finds, B.leans, t); W.cracks = 0.6 * lean; W.mouth = 0.45 * lean;
    // (it looks past the jelly, to one side, then the other; then at it)
    const past = t < B.other ? 2.2 : t < B.finds ? -1.6 : 0; if (past) W.look = (this.sees ||= new THREE.Vector3()).set(sin(f) * 2 + cos(f) * past, y + 0.4, cos(f) * 2 - sin(f) * past);
  }
  // only one of its eyes is open: the lid of eye i is shut over it (once it is laid out: stillclaw-model.js `head`, whose lids go together)
  shut(i) { const { skin: { bones: m } } = this.crab, from = (EYEBALL + i) * 16, to = (BROW + i) * 16, c = cos(1.32), s = sin(1.32); for (let r = 0; r < 12; r += 4) { const y = m[from + r + 1], z = m[from + r + 2]; m[to + r] = m[from + r]; m[to + r + 1] = y * c + z * s; m[to + r + 2] = z * c - y * s; m[to + r + 3] = m[from + r + 3]; } }
  // where the eye is, t s in: down behind the jelly, close; closer as it is dragged; and low on the ground, looking up over it, at the end (camera.js `fight` eases to it, from the player's own)
  eye(t) {
    const V = this.boss.view, N = this.nominal; let i = 0; while (i < EYE.length - 2 && t > EYE[i + 1][0]) i++; const a = EYE[i], b = EYE[i + 1], k = smooth(a[0], b[0], t); OF.forEach((q, n) => { V[q] = mix(a[n + 1], b[n + 1], k) * (q === 'distance' || q === 'ahead' ? N[q] : 1); });
    const C = this.run?.tpc; if (C && t > BEATS.hauls && V.distance > NEAR) { C.pull = max(C.pull, V.distance - NEAR); C._hold = 0.1; }      // (as if the land stood right behind it)
    // (a plate that rears up between it and the jelly: it comes in before that, fast, or it would look out from under the ground)
    if (C?.hills && t > BEATS.tips) { const { focus: f, _dir: d, currentDistance: far } = C, { at } = this.shore.land; let l = max(0.2, far - C.pull); for (let q = 0.12; q < l; q += 0.03) if (f.y + d.y * q < at(f.x + d.x * q, f.z + d.z * q) + 0.02) { l = max(0.12, q - 0.03); break; } if (far - l > C.pull) { C.pull = min(far - l, C.pull + 5 * (t - this.was)); C._hold = 0.1; } }
  }

  // the ride: P (player.position) is moved along; what it returns is how the jelly holds itself (character.js update)
  carry(P, t, dt, player) {
    if (!this.on || t < this.t) this.begin(P, player); const { run } = this, B = BEATS, now = (s) => this.t >= s && this.was < s; this.at(t); this.eye(t); if (run?.tpc && t > B.tips) run.tpc.yaw += wrap(atan2(P.x, P.z) - run.tpc.yaw) * (1 - Math.exp(-TURNS * dt)); this.crab.update(dt); if (t < B.other && this.crab.holder.visible) this.shut(1);
    const swims = this.ride.at(P, t, dt, player, (i, T) => this.tipped(i, T)); if (this.t <= dt * 1.5) sfx.stillIn?.(B.still); this.there = this.ride.there;
    // (thrown off its feet as the claw comes down in front of it, and again, less, as it stands)
    for (const [at, high, s] of [[B.slams, 0.075, 0.34], [B.stands, 0.03, 0.2]]) { const k = (t - at) / s; if (k > 0 && k < 1) { P.y += high * 4 * k * (1 - k); swims.vy = 1 - 2 * k; } }
    if (!run?.fx) return swims;
    const { land, weave, ripples } = this.shore, { air } = this, f = this.to, dust = (n, r, v, up, big, thick = 0.55) => { for (let i = 0; i < n; i++) { const a = (i + 0.5 * sin(i * 9 + t)) / n * TAU, q = r * (0.85 + 0.3 * sin(i * 5.3) ** 2), x = cos(a) * q, z = sin(a) * q; air?.puff(0, x, max(land.at(x, z), this.pan.y) + 0.03, z, cos(a) * v, up, sin(a) * v, 0.03, big, 0.8 + 0.5 * sin(i * 3) ** 2, thick); } }, bits = (r, n, up = 0.1, v = 0.75, size = 0.009) => { const a = t * 37; run.fx.burst(_p.set(cos(a) * r, this.pan.y + up, sin(a) * r), this.bits, n, size, v, this.pan.y); };
    if (now(B.still)) sfx.stillHush?.();
    if (now(B.bursts)) { sfx.stillRise?.(this.long - B.bursts); sfx.stillSlam?.(0.8); juice.feel('impact-big'); juice.punch(_q.set(sin(f), 0.6, cos(f)), 1.4); juice.fovKick(3); weave.pulse(0, 0, 1.6); dust(14, 0.4, 0.8, 0.5, 0.2, 0.7); for (let i = 0; i < 3; i++) bits(0.1, 14, 0.35, 1.5, 0.008); }
    if (now(B.bursts + 0.22)) { juice.shake(0.35); dust(12, 0.8, 0.6, 0.15, 0.17); bits(0.25, 12, 0.3, 1); }
    if (now(B.slams)) this.land(0, 1.4);
    if (now(B.hauls)) sfx.stillDrag?.(B.stands - B.hauls);
    if (now(B.hauls + 0.26)) { juice.shake(0.35); dust(12, 0.6, 0.6, 0.25, 0.17); bits(0.35, 12, 0.2, 1); sfx.stillShed?.(); }
    if (now(B.second)) this.land(1, 0.8);
    if (now(B.stands)) { sfx.stillUp?.(); juice.shake(0.45); dust(16, 0.6, 0.8, 0.12, 0.17, 0.6); ripples?.push(0, 0, 0.1, 1.2); weave.pulse(0, 0, 1.6); }
    if (now(B.finds)) { sfx.stillHeart?.(1); weave.pulse(0, 0, 1); }
    // the brine and weed of an age come down off its rim in sheets as it is hauled up, and run on a while in strings
    const rate = t < B.hauls || t > this.long ? 0 : t < B.stands + 0.15 ? 0.04 : 0.09, M = this.crab;
    if (rate && floor(t / rate) !== floor(this.was / rate)) for (let i = 0; i < (rate < 0.05 ? 3 : 1); i++) {
      const a = M.face + (floor(t / rate) + i * 0.37) * 2.4, x = M.at.x + sin(a) * 0.36 * SIZE, z = M.at.z + cos(a) * 0.29 * SIZE, up = M.at.y + (M.now.high - 0.03) * SIZE; if (up < this.pan.y + 0.05) continue; run.fx.burst(_p.set(x, up, z), this.wet, 3, 0.0075, 0.22, this.pan.y); air?.puff(0, x, up - 0.03, z, sin(a) * 0.05, -0.55, cos(a) * 0.05, 0.02, 0.09, 0.5, 0.35);
    }
    return swims;
  }
  // a claw comes down: the floor jumps, and salt goes up all round it
  land(i, big) {
    const { run, air } = this, f = this.to, y = this.pan.y, { weave, ripples } = this.shore, side = i ? -0.46 : 0.05, away = DOWN - (i ? 0.34 : 0.29), x = sin(f) * away + cos(f) * side, z = cos(f) * away - sin(f) * side; sfx.stillSlam?.(big); if (i) juice.shake(0.4); else { juice.feel('impact-big'); juice.shake(0.4); juice.fovKick(4); } juice.punch(_q.set(sin(f), -1.2, cos(f)), 1.6 * big);
    for (let k = 0; k < 3; k++) run.fx.burst(_q.set(x + 0.05 * (k - 1), y + 0.02, z), this.bits, 12, 0.005 + 0.002 * k, 0.55 + 0.45 * k * big, y); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, v = 0.7 * big * (0.7 + 0.5 * sin(k * 5) ** 2); air?.puff(0, x + cos(a) * 0.08, y + 0.03, z + sin(a) * 0.08, cos(a) * v, 0.16 + 0.3 * (k % 3 === 0), sin(a) * v, 0.025, 0.13 * big, 0.9, 0.65); } weave.pulse(x, z, 1.4 * big); ripples?.push(x, z, 0.08, big);
  }
  // plate i on the jelly's way has begun to tip
  tipped(i, T) {
    sfx.stillPlates?.(i); juice.shake(0.12); const { land, weave } = this.shore, y = land.at(T.x, T.z); weave.pulse(T.x, T.z, 0.9); this.run?.fx.burst(_p.set(T.x - T.dx * 0.15, y + 0.03, T.z - T.dz * 0.15), this.bits, 5, 0.006, 0.4, y);
    for (let k = -1; k < 2; k++) this.air?.puff(0, T.x - T.dx * 0.17 - T.dz * 0.12 * k, y + 0.03, T.z - T.dz * 0.17 + T.dx * 0.12 * k, -T.dx * 0.18, 0.16, -T.dz * 0.18, 0.015, 0.09, 0.8, 0.5);
  }

  // a new night: all of it as it was
  reset() {
    this.near = 0; this.going = []; if (!this.on) return; this.on = this.there = this.settled = false; this.t = this.was = 0; this.pan.shut(); this.u.value.set(this.shore.t, 0, 0, 0); this.crab.sleep(); this.falls.length = 0; for (const t of this.wood?.trees || []) t.lay = false;
    for (const m of this.hill) m.visible = true;      // (and its trees stand up again by themselves: shore-trees.js `sleep`)
    Object.assign(this.boss.view, this.nominal); this.lowered = null; this.end.reset();
  }
}
