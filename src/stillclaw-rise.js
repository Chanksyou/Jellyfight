// The rise: how the Paleshore's night ends, and how the Stillclaw comes to be its Boss (shore.js).
//
// In the last minute the hill in the middle breathes shorter and shorter (`breath`), salt trickles off it, and the Rosewades go, one after another, out over
// the edge of the world. At 5:00 it breathes in, once, and does not breathe out. Salt closes over what rivers run (they run on, under it); the plates tip up
// one after another and slide the jelly in from wherever it is (stillclaw-ride.js); the hill comes apart along its seams and off its back; a claw comes up through it, then the other,
// and it heaves itself out by them, the brine and weed of an age pouring off, and opens its eyes. What was round it sinks away or falls outward, and what is left is
// the pan (stillclaw-pan.js). No cut and no fade. The next night all of it is back (`reset`).
//
// All of it goes by how many seconds in it is (`at`), so it is the same at any frame rate. How it ends: stillclaw-end.js.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { smooth } from './jungle-land.js';
import { IS_TOUCH } from './touch.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { PAN, Pan } from './stillclaw-pan.js';
import { DOWN, Ride } from './stillclaw-ride.js';
import { StillclawModel } from './stillclaw-model.js';
import { Stillclaw } from './stillclaw.js';
import { End } from './stillclaw-end.js';

const { sin, cos, hypot, atan2, max, min, floor, abs, PI } = Math, TAU = PI * 2, clamp = (x) => max(0, min(1, x)), mix = (a, b, k) => a + (b - a) * k, wrap = (a) => atan2(sin(a), cos(a));
const BREATH = 12;                          // s from one breath of the sleeper to the next, all night (shore-salts.js)
const APART = 0.55, GONE = 2.3;             // s in: the hill begins to come apart; and there is nothing left of it
const CLEAR = 1.44, LID = 6.4;              // m: how far out the pan clears what stood there; how far out the salt closes over the rivers
const FELL = 1.75;                          // m: a dead tree with its foot nearer than this goes over, outward
const _p = new THREE.Vector3(), _q = new THREE.Vector3();

export class Rise {
  constructor(shore) {
    this.shore = shore; this.pan = new Pan(shore); this.crab = new StillclawModel(shore); this.on = this.there = false; this.t = this.was = 0; this.long = LOOK.num('stillclaw-rise', 3.4); this.last = LOOK.num('stillclaw-rise-last', 60);
    const part = (key) => shore.parts.find((p) => p[key]); this.salts = part('sleeper'); this.wood = part('trees'); this.air = part('puff'); this.birds = part('birds');
    this.end = new End(this); this.ride = new Ride(shore, [0.4, this.long - 0.12]); this.own = this.near = 0; this.falls = []; this.wet = LOOK.list('stillclaw-rise-brine', ['#a9ccd4', '#6f97a2', '#46574a', '#dfe9ee']); this.bits = LOOK.list('stillclaw-bits', ['#d5dee8', '#9fb0c2', '#f2f6fa']);
    this.u = { value: new THREE.Vector4(0, 0, 0, 0) };                      // for the hill: x its breath (s), y drawn in beyond any breath of the night's (0..1), z s since it began to come apart
    const { list } = this.salts.sleeper; this.salts.sleeper.body.updateMatrixWorld(true); this.limbs = { value: Array.from({ length: 24 }, (_, i) => { list[i]?.getWorldPosition(_p) ?? _p.set(0, 0, 0); return new THREE.Vector2(_p.x || 0.01, _p.z); }) };      // (where each of its limbs turns)
    this.hill = shore.root.children.filter((m) => m.name === 'the Stillclaw' || m.name === 'the Stillclaw in the brine'); for (const m of this.hill) this.loosen(m.material);
  }

  block() {
    const { shore } = this, y = this.pan.y, ph = IS_TOUCH ? '-phone' : '', look = (n, d) => LOOK.num('stillclaw-camera-' + n, d);
    return {
      name: 'The Stillclaw', kind: 'stillclaw', brain: Stillclaw, line: 'What it puts down, stays.', shore, rise: this,
      arenaMin: [-PAN, y, -PAN], arenaMax: [PAN, y + 2, PAN], walls: [], playerStart: [0, y + 0.01, DOWN],
      view: { distance: look('distance' + ph, 1.25), pitch: look('tilt', 0.55), ahead: look('ahead', 0.35), wide: look('wide', 6), rise: 0, blur: look('blur', 0.25) },
      silent: true, sleeps: (x, z) => 0.9 + 0.35 * hypot(x, z),
      pullSecs: this.long + 0.1, pull: (P, t, dt, player) => this.carry(P, t, dt, player), carried: () => this.there,
      enter: () => { if (!this.on) this.begin(_p.set(0, 0, DOWN)); this.at(this.long + 1); this.there = false; },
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
    this.run = run; const { shore } = this; if (run.phase !== 'explore') return; if (this.on) this.reset();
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
  // what salt lies loose on it trickles off
  stir(k) {
    sfx.stillStir?.(k); const { air, run } = this, { land } = this.shore; if (!run?.fx) return; juice.shake(0.05 * k);
    for (let i = 0; i < 3 + 9 * k; i++) { const a = i * 2.4 + this.breath, r = 0.55 + 0.35 * sin(i * 5.1) ** 2, x = cos(a) * r, z = sin(a) * r, y = land.at(x, z) + 0.05; air?.puff(0, x, y, z, cos(a) * 0.12, 0.05, sin(a) * 0.12, 0.012, 0.05 + 0.05 * k, 0.9, 0.35 + 0.3 * k); if (i % 3 === 0) run.fx.burst(_p.set(x, y + 0.03, z), this.bits, 2, 0.004, 0.16, y - 0.04); }
  }

  // --- 5:00
  // the jelly is at P: what will fall, and which way, is settled now
  begin(P, player) {
    this.on = true; this.t = this.was = 0; this.fled = false; const { wood, pan } = this, tips = player ? this.ride.start(P, player) : [], way = player && this.ride.way; pan.with(tips); this.falls.length = 0;
    this.face = atan2(this.salts.sleeper.way.x, this.salts.sleeper.way.z); this.to = way ? atan2(way.x.at(-1), way.z.at(-1)) : 0; this.face = this.to + max(-0.9, min(0.9, wrap(this.face - this.to)));
    // the dead trees that stand on it, or lie across it, go over (or round) till they lie outward, and off the way in
    for (const t of wood?.trees || []) {
      const lies = t.state === 'lies' || t.state === 'falls', far = hypot(t.x, t.z), d = lies ? wood.off(t, t.dx, t.dz, 0, 0) : far; if (far > FELL && d > PAN + 0.25) continue;
      const a = atan2(t.z, t.x), push = max(0, 1.62 - far), X = t.x * (1 + push / far), Z = t.z * (1 + push / far); let best = -1, to = a;
      for (const o of [0, 0.35, -0.35, 0.7, -0.7, 1, -1]) { let clear = 9; if (way) for (let i = 0; i < way.x.length; i += 4) { const c = cos(a + o), s = sin(a + o), u = max(0, min(t.tall, (way.x[i] - X) * c + (way.z[i] - Z) * s)); clear = min(clear, hypot(X + c * u - way.x[i], Z + s * u - way.z[i])); } if (min(clear, 0.35) > best + 0.02) { best = min(clear, 0.35); to = a + o; } }
      const F = { t, from: lies ? atan2(t.dz, t.dx) : to, over: t.over, to, at: 0.55 + 0.3 * far + 0.15 * sin(t.i * 7), rest: 0, down: false }; F.from = to + wrap(F.from - to); t.dx = cos(to); t.dz = sin(to); F.rest = lies ? t.over : wood.rest(t); t.dx = cos(F.from); t.dz = sin(F.from); t.lay = lies; t.state = 'lies'; t.since = -1e9; t.down = true; t.speed = 0; this.falls.push(F);
      for (const L of wood.life) L.spots = L.spots.filter((s) => hypot(s.x - t.x, s.z - t.z) > t.reach);      // (what grew on it)
    }
    if (wood) wood.wait = Infinity;      // (and no other comes down while it fights)
  }

  // everything but the jelly, t seconds in
  at(t) {
    const { pan, crab, wood, long, u } = this, U = pan.u.value; this.was = this.t; this.t = t;
    pan.at(t); U.x = CLEAR * smooth(0.6, 1.7, t); U.y = smooth(0.6, 1.5, t); U.z = LID * clamp((t - 0.15) / 1.9) ** 1.3; u.value.y = smooth(0, 0.85, t); u.value.z = max(0, t - APART);
    for (const F of this.falls) {
      const k = clamp((t - F.at) / 0.85), { t: T } = F, a = mix(F.from, F.to, smooth(0, 1, k)); T.dx = cos(a); T.dz = sin(a); T.over = mix(F.over, F.rest, k * k * k); T.post.position.y = -60; T.post.updateMatrixWorld(true); if (k > 0 && !F.stirred) { F.stirred = true; if (!T.lay && t < long) wood.say('tree-creak', T, 1); } wood.stale = true;
      if (k >= 1 && !F.down) { F.down = true; T.swung += 1.2; if (t < long) { wood.landing = true; wood.say('tree-fall', T, 0.6); for (let i = 1; i < 7; i++) this.air?.puff(0, T.x * (1 + (1.62 / hypot(T.x, T.z) - 1) * (hypot(T.x, T.z) < 1.62)) + T.dx * T.tall * i / 7, this.shore.land.at(T.x, T.z) + 0.03, T.z + T.dz * T.tall * i / 7, -T.dz * 0.2 * (i % 2 ? 1 : -1), 0.1, T.dx * 0.2 * (i % 2 ? 1 : -1), 0.02, 0.12, 0.9, 0.5); wood.landing = false; } }
    }
    if (t > 0.5 && !pan.bare) { pan.empty(true); this.clearLogs(); }
    if (t > 1.2) this.end.settle();
    if (t >= long && !this.settled) { this.settled = true; pan.settle(); }
    this.stand(t);
  }
  // nothing walks on a tree that has gone
  clearLogs() { const C = this.shore.crawl, bare = this.wood?.bare; if (!C || !bare) return; const s = 2 * C.half / (C.n - 1); for (const { t, from } of this.falls) if (t.lay) for (let j = 0; j < C.n; j++) for (let i = 0; i < C.n; i++) { const x = i * s - C.half, z = j * s - C.half; if (this.wood.off(t, cos(from), sin(from), x, z) < 0.2 && hypot(x, z) > PAN + 0.12) C.over[j * C.n + i] = bare[j * C.n + i]; } }

  // it gets up: t s in, from under the hill to where the fight begins
  stand(t) {
    const { crab: M, pan, long } = this, W = M.want, [big, small] = M.claws, y = pan.y; if (t < 0.45) { M.holder.visible = false; return; } if (!M.holder.visible) { M.at.set(0, y - 0.55, 0); M.face = this.face; M.awake(); }
    M.reset(); M.face = this.face + wrap(this.to - this.face) * smooth(1.5, long - 0.25, t); const f = M.face, heave = smooth(0.7, 1.35, t) * 0.35 + smooth(1.55, 2.6, t) * 0.65; M.at.set(0, y - 0.55 * (1 - heave), 0); if (t >= long) return;
    const put = (c, side, out, up, way, w, f = M.face) => { c.guard = false; c.w = w; const g = (this.shoves ||= [_p.clone(), _p.clone()])[c === big ? 0 : 1]; c.to.set(sin(f) * out + cos(f) * side, y + up, cos(f) * out - sin(f) * side); c.way.copy(way(g)).normalize(); c.open = 0.15; };
    // the big claw comes up through the crest, and comes down in front of it; then the small one; it hauls itself out by them
    if (t < 2.55) { if (t < 1.42) put(big, 0.16, 0.10, 0.05 + 0.75 * smooth(0.75, 1.15, t), (g) => g.set(cos(f) * 0.15, 1, -sin(f) * 0.15), 26); else put(big, 0.34, 0.66, 0.02, (g) => g.set(sin(this.to), -0.25, cos(this.to)), 20, this.to); }
    if (t < 2.7) { if (t < 1.75) put(small, -0.24, 0.12, 0.62 * smooth(1.1, 1.45, t) - 0.05, (g) => g.set(-cos(f) * 0.3, 1, sin(f) * 0.3), 24); else put(small, -0.42, 0.6, 0.02, (g) => g.set(sin(this.to), -0.25, cos(this.to)), 20, this.to); }
    W.rate = 9; W.lids = t < 2.65 ? 0 : 1; W.brows = smooth(2.9, 3.2, t) * smooth(long + 0.6, long, t); W.high = 0.26 - 0.10 * smooth(2.5, 1.7, t) + 0.05 * sin(PI * clamp((t - 2.45) / 0.6)); W.pitch = -0.34 * sin(PI * clamp((t - 1.45) / 1.2)); W.roll = 0.13 * sin((t - 1.5) * 5.2) * smooth(1.4, 1.8, t) * smooth(3, 2.4, t);
    const shake = smooth(2.85, 2.95, t) * smooth(3.3, 3.1, t); W.growl = shake; W.roll += 0.05 * shake * sin(t * 46); W.mouth = 0.5 * shake;
  }

  // the ride: P (player.position) is moved along; what it returns is how the jelly holds itself (character.js update)
  carry(P, t, dt, player) {
    if (!this.on || t < this.t) this.begin(P, player); const { run } = this, now = (s) => this.t >= s && this.was < s; this.at(t); this.crab.update(dt);
    const swims = this.ride.at(P, t, dt, player, (i, T) => this.tipped(i, T)); if (this.t <= dt * 1.5) sfx.stillIn?.(0.9); this.there = this.ride.there; if (!run?.fx) return swims;
    const { land } = this.shore, { air } = this, dust = (n, r, v, up, big, thick = 0.55) => { for (let i = 0; i < n; i++) { const a = (i + 0.5 * sin(i * 9 + t)) / n * TAU, q = r * (0.85 + 0.3 * sin(i * 5.3) ** 2), x = cos(a) * q, z = sin(a) * q; air?.puff(0, x, max(land.at(x, z), this.pan.y) + 0.03, z, cos(a) * v, up, sin(a) * v, 0.03, big, 0.8 + 0.5 * sin(i * 3) ** 2, thick); } }, bits = (r, n, up = 0.1) => { const a = t * 37; run.fx.burst(_p.set(cos(a) * r, this.pan.y + up, sin(a) * r), this.bits, n, 0.009, 0.75, this.pan.y); };
    if (now(APART)) { sfx.stillRise?.(long_(this)); juice.shake(0.35); dust(12, 0.5, 0.3, 0.2, 0.12); this.shore.weave.pulse(0, 0, 1.6); }
    if (now(0.95)) { juice.shake(0.4); bits(0.12, 14, 0.4); bits(0.25, 10, 0.3); dust(12, 0.8, 0.5, 0.12, 0.16); }
    if (now(1.3)) { bits(0.3, 10, 0.3); dust(10, 1.1, 0.35, 0.08, 0.14, 0.4); }
    if (now(1.58)) { juice.feel('impact-big'); this.land(0); sfx.stillShed?.(); }
    if (now(1.9)) { juice.shake(0.3); this.land(1); }
    if (now(3)) { bits(0.3, 8, 0.3); bits(0.35, 8, 0.35); }
    if (now(this.long - 0.1)) { sfx.stillUp?.(); juice.shake(0.25); dust(10, 0.55, 0.3, 0.05, 0.12, 0.4); this.shore.ripples?.push(0, 0, 0.1, 1.2); this.shore.weave.pulse(0, 0, 1.4); }
    // the brine and weed of an age pour off its rim as it comes up
    if (t > 1.35 && t < 3.05 && floor(t / 0.07) !== floor(this.was / 0.07)) for (let i = 0; i < 2; i++) { const a = this.crab.face + (floor(t / 0.07) + i * 0.5) * 2.4, up = this.crab.at.y + this.crab.now.high; run.fx.burst(_p.set(sin(a) * 0.36, max(this.pan.y + 0.03, up - 0.02), cos(a) * 0.3), this.wet, 3, 0.006, 0.2, this.pan.y); }
    return swims;
  }
  // a claw comes down on the pan's edge
  land(i) { const c = this.crab.claws[i], { run } = this; _q.copy(c.to).setY(this.pan.y + 0.01); run.fx.burst(_q, this.bits, 16, 0.007, 0.7, this.pan.y); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; this.air?.puff(0, _q.x, _q.y + 0.02, _q.z, cos(a) * 0.45, 0.1, sin(a) * 0.45, 0.02, 0.11, 0.8, 0.6); } this.shore.weave.pulse(_q.x, _q.z, 1); this.shore.ripples?.push(_q.x, _q.z, 0.06, 1); }
  // plate i on the jelly's way has begun to tip
  tipped(i, T) {
    sfx.stillPlates?.(i); juice.shake(0.12); const { land, weave } = this.shore, y = land.at(T.x, T.z); weave.pulse(T.x, T.z, 0.9); this.run?.fx.burst(_p.set(T.x - T.dx * 0.15, y + 0.03, T.z - T.dz * 0.15), this.bits, 5, 0.006, 0.4, y);
    for (let k = -1; k < 2; k++) this.air?.puff(0, T.x - T.dx * 0.17 - T.dz * 0.12 * k, y + 0.03, T.z - T.dz * 0.17 + T.dx * 0.12 * k, -T.dx * 0.18, 0.16, -T.dz * 0.18, 0.015, 0.09, 0.8, 0.5);
  }

  // a new night: all of it as it was
  reset() {
    this.near = 0; this.going = []; if (!this.on) return; this.on = this.there = this.settled = false; this.t = this.was = 0; this.pan.shut(); this.u.value.set(this.shore.t, 0, 0, 0); this.crab.sleep(); this.falls.length = 0; for (const t of this.wood?.trees || []) t.lay = false;
    for (const m of this.hill) m.visible = true;      // (and its trees stand up again by themselves: shore-trees.js `sleep`)
    this.end.reset();
  }
}
const long_ = (R) => R.long - APART;
