// In the Farbell: the last part of its fight, once the bell has come down over everything (`swallow`, farbell-last.js). A throat of water that shuts, and its heart in the middle of it.
// The jelly goes up to the heart and hits it; that throws it back to the wall, and from there it has to come again. Its last bar counts those hits, not how hard they were (`hits`).
// All the while the rest of it strikes, on the beat of the song (`ROUNDS`):
//
//   pulse    a ring out of the heart over the floor. pounds, again: great arms (farbell-arms.js) come down all round it, on wedges; again, half a step round. hand: out of the wall. drip: off the roof
//
// What it looks like:
//
//   walls    one closed skin round the flat, its floor too, that always has the camera in it: pleats that run up it and close over the top, rings that go down through them, veins that fill
//            with each heartbeat. It comes in from WIDE to `shut` m while the light in it goes: green and clear, then bruised, then only the heart's red and the jelly's own light
//   hands    HANDS of torn water, one draw. Each swells out of the wall, feels for the jelly and stretches a hot thread to where it will grab (`seen` s; it stops following `lock` s before),
//            goes through that lane in `strikes` s, shuts, and is dragged back in. What it can catch is what its strip marks, `tall` m above and below the thread
//   heart    the first soldier, low in the middle, and always looking at the jelly: curled up and dark while nothing can hurt it, spread out and glowing while a hit counts, with a line on the floor for how near that is
//
// `INSIDE` is part of the fight (LAST), `Inner` is what is drawn. Numbers: `inside`, `pulse`, `pounds` and `drip` in content/bosses.kdl; look values --farbell-inside-…
import * as THREE from 'three';
import { SHARED, lit } from './jungle-shader.js';
import { hostile, laneHits } from './vfx.js';
import { ARENA } from './farbell-tide.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';

const { sin, cos, hypot, max, min, exp, atan2, abs, sqrt, PI } = Math, TAU = PI * 2, clamp = (x) => max(0, min(1, x)), smooth = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); }, mix = (a, b, k) => a + (b - a) * k, turn = (a) => atan2(sin(a), cos(a)), f = (x) => x.toFixed(4);
const V = () => new THREE.Vector3(), _a = V(), _b = V();
// What it does in a round of eight beats, once so many of its hits are gone (`after`): what, and the beat it lands on. A new thing is by itself the first time
const ROUNDS = [
  { after: 0, of: [['pulse', 0], ['hand', 4]] },
  { after: 1, of: [['pulse', 0], ['hand', 3], ['hand', 6]] },
  { after: 4, of: [['pounds', 4]], once: true },
  { after: 4, of: [['pulse', 0], ['pounds', 3], ['hand', 5], ['drip', 7]] },
  { after: 7, of: [['pulse', 0], ['pounds', 2], ['drip', 3], ['pulse', 4], ['again', 5], ['hand', 7]] },
  { after: 10, of: [['pulse', 0], ['pounds', 2], ['hand', 3], ['pulse', 4], ['again', 5], ['drip', 6], ['hand', 7]] },
];
const TELL = { pulse: 2, hand: 2.5, pounds: 3, again: 3, drip: 2 };      // beats: how long each shows before
const HANDS = 4, WIDE = 2.75, HIGH = 2.9, LOW = 1.95;      // how many hands there are at most; m: how far off its walls stand at first, how high it is then, and shut
const REST = 0.5, COIL = 0.68;                             // of the way to the jelly: how far a hand is out of the wall as it feels about; and how much of that is left when it has drawn back to strike

export const INSIDE = {
  // one frame of it. `gone`: how much of its last bar is, 0..1
  inside(dt, P) {
    const S = this.skill('inside'), A = this.A, I = this.inner, M = this.model, W = M.want, core = this.core, G = this.to3; Object.assign(G, { x: 1.12, wide: 2.5, hem: 1, low: 0, burn: 0 }); if (this.was === 0) { A.gone = 0; this.open_ = false; }
    const gone = A.gone += (1 - this.bar - A.gone) * (1 - exp(-3 * dt));
    // its heart beats with the song, every other beat and then every one, and each goes through all of it: twice, the second softer
    A.since = (A.since ?? 9) + dt; const beat = Math.floor(this.enemies.beat / (gone > 0.6 ? 1 : 2)); if (beat !== A.beat) { A.beat = beat; A.since = 0; this.say('heart', core, gone); } if ((A.hum = (A.hum ?? 0) - dt) <= 0) { A.hum = 5; this.say('inside'); }
    const thump = (t) => (t < 0 ? 0 : smooth(0, 0.07, t) * exp(-max(0, t - 0.07) * 7)); I.pulse = min(1, thump(A.since) + 0.6 * thump(A.since - 0.2)); I.go(this, 1, gone);
    core.set(0, this.y0 + S.high + 0.02 * sin(this.t * 1.6), 0);

    // it throws the jelly back as far as the wall, first as it takes its place in the middle and then at every hit; and from there it is open again
    const d = hypot(P.x, P.z), edge = min(ARENA, I.near - I.deep) - 0.1; if (this.was === 0) this.throwsBack(P);
    if (this.thrown) { const T = this.thrown, k = clamp((T.t += dt) / S.throws), r = mix(T.from, edge, 1 - (1 - k) ** 2); if (!this.open_) { P.x = T.x * r; P.z = T.z * r; } if (k >= 1) this.open_ = true; if (T.t > S.throws + S.grace) this.thrown = null; }
    else if (d > edge) { const to = max(edge, d - 1.2 * dt); P.x *= to / d; P.z *= to / d; }      // (and the walls push it in before them)
    A.near = P.distanceTo(core) < S.touch + (A.near ? S.slack : 0);

    // the first soldier: curled up and dark while nothing can hurt it, spread out and glowing while something can
    const shut = this.open_ ? 0 : 1, c = A.curl = (A.curl ?? 1) + (shut - (A.curl ?? 1)) * (1 - exp(-9 * dt)); M.at.set(core.x, core.y - 0.06, core.z); M.air = true; M.face += turn(atan2(P.x - core.x, P.z - core.z) - M.face) * (1 - exp(-6 * dt)); M.likeness.show = 0; W.big = S.big;
    W.gather = c; W.low = 0.9 * c; W.lids = 1 - 0.8 * c; W.spread = (1 - c) * (0.45 + 0.25 * I.pulse); W.look = P; M.ribs = (1 - c) * (0.5 + 0.5 * I.pulse); M.shines = 1 + 1.2 * (1 - c) * (0.6 + 0.4 * I.pulse);

    // the drowned hang along the walls and look on
    for (const s of this.selves.list) {
      s.round += dt * 0.05; const aside = abs(turn(s.round - atan2(P.x - core.x, P.z - core.z))), out = min(s.off, 1) * (I.near - I.deep - 0.02); s.show += ((aside > 1.05 ? 1 : 0) - s.show) * (1 - exp(-3 * dt));      // (none between the jelly and the lens)
      s.at.set(sin(s.round) * out, this.y0 + s.up * I.high / HIGH + 0.05 * sin(this.t * 0.7 + s.i), cos(s.round) * out); s.face += turn(atan2(P.x - s.at.x, P.z - s.at.z) - s.face) * (1 - exp(-2.2 * dt)); s.lean = 0.15;
    }
    this.rounds(P, S); this.reaching(dt, P, S);
  },
  // is it open, and the jelly near enough for a hit to count?
  reached() { return !!this.open_ && !!this.A.near; },
  // one hit, however hard: a piece of its last bar is gone, and the jelly is thrown back. The last one is the end of it
  hits() {
    const n = this.def.skills.bars.hits, more = Math.round(this.bar * n) - 1; this.hp = this.left(3) * this.maxHp * more / n; this.model.flash = 1; this.fx.impact(_a.copy(this.core), LOOK.color('farbell-ivory', '#fff1d6'), 0.12, 30); juice.feel('impact-big'); if (more <= 0) { this.go('ends'); return; }
    this.say('hurt', this.core); this.throwsBack(this.P);
  },
  throwsBack(P) { const d = hypot(P.x, P.z), a = d > 0.02 ? atan2(P.x, P.z) : this.model.face, S = this.skill('inside'), J = this.player; this.open_ = false; this.thrown = { x: sin(a), z: cos(a), from: d, t: 0 }; J.flight = null; if (J.velocity) { J.velocity.set(0, S.lifts, 0); J.grounded = false; } this.say('spit', this.core); this.shake('swallow', 0.4); this.coast.ripples?.push(0, 0, 0.09, 1.4); },
  // What it does in there never stops, and all of it is in the song's time: rounds of eight beats, one after another, the harder ones as it loses (`ROUNDS`). Each thing comes down on its beat, and shows before
  rounds(P, S) {
    const A = this.A, t = this.st, n = this.def.skills.bars.hits; if (this.was === 0) { const { Q, first } = this.onBeat(); Object.assign(A, { Q, from: t + first(1.6), todo: [], fan: 0, side: 1 }); } const Q = A.Q;
    if (t >= A.from - 3 * Q) {
      const lost = n - Math.round(this.bar * n), R = (!A.shown && ROUNDS.find((r) => r.once && lost >= r.after)) || ROUNDS.findLast((r) => lost >= r.after && !r.once); for (const [what, beat] of R.of) A.todo.push({ what, land: A.from + beat * Q, at: A.from + beat * Q - TELL[what] * Q }); A.from += 8 * Q; A.shown ||= R.once;
    }
    for (const q of A.todo) if (t >= q.at) { q.on = true; this['in_' + q.what](P, q.land - t, S); } if (A.todo.some((q) => q.on)) A.todo = A.todo.filter((q) => !q.on);
    for (const q of A.rings || []) { const k = 1 - (q.land - t) / q.T; q.w.set(k); if (k < 1) continue; q.w = this.unsign(q.w); const R = this.skill('pulse'); this.wave(0, 0, R.radius * 0.6, ARENA + 0.2, R, 'pulse'); this.say('toll', this.core); this.shake('pulse', 0.22); this.coast.ripples?.push(0, 0, 0.09, 1.4); } if (A.rings) A.rings = A.rings.filter((q) => q.w);
  },
  // a beat of its heart goes out over the floor: hop it
  in_pulse(P, T) { const R = this.skill('pulse'); (this.A.rings ||= []).push({ T, land: this.st + T, w: this.sign('ring', 0, 0, { r: R.radius, inner: R.radius * 0.7, height: R.ringHeight }) }); },
  // its great arms break out of the floor round it and come down outward, all at once, one of them on the jelly. Step between them
  in_pounds(P, T) { this.A.fan = atan2(P.x, P.z); this.pounds(T); },
  // and again, half a step round: where it was safe it is not now
  in_again(P, T) { this.A.fan += PI / this.skill('pounds').count; this.pounds(T); },
  pounds(T) {
    const S = this.skill('pounds'), I = this.inner, far = min(ARENA, I.near - I.deep), n = S.count, yaw = this.A.fan; this.spokes(n, yaw, { ...S, windup: T, reach: far }, 'pounds', () => { this.shake('pounds', 0.4); juice.feel('impact-big'); });
    for (let i = 0; i < n; i++) { const a = yaw + i / n * TAU; this.strike('pound', sin(a) * S.from, cos(a) * S.from, { T, S, yaw: a, reach: far - S.from - 0.05, long: far - S.from }); }
  },
  // one of them (its arm is taken only a little into it: those of the blow before may still be down): up, back, held; and down along the middle of its mark (which is `spokes`', and does the hitting)
  pound(q) {
    const { T } = q, t = q.t, up = T * 0.4, a = q.arm ||= t > T * 0.3 ? this.arm(q.x, q.z, q.long) : null; if (!a) return; if (t < up) { a.swell = a.heat = smooth(0, up, t); return; } a.heat = t < T ? smooth(up, T, t) : max(0, 1 - 3 * (t - T)); if (this.passes(q, up)) this.through(a, 0.6);
    if (t < T - 0.15) { a.quick = 22; a.stir = 0.12; a.pose(q.yaw, PI / 2 - 0.15, PI / 2 + 0.5, PI / 2 - 0.5, 0.3); return; } a.quick = 44; a.stir = 0.01; a.hook = 0.3; a.pose(q.yaw, 0.32, -0.12, -0.14); if (this.passes(q, T - 0.15)) this.say('fall', q, 0.15);
    if (this.passes(q, T)) { const x = q.x + sin(q.yaw) * q.reach * 0.7, z = q.z + cos(q.yaw) * q.reach * 0.7; this.say('slam', { x, z }, 0.8); this.arms.pool(x, z, 0.08, null, 1); this.coast.ripples?.push(x, z, 0.08, 1.2); this.arms.splash(_b.set(x, this.y0 + 0.02, z), juice.calm ? 3 : 9, 0.006, 0.7); } if (t > T + 0.3) { this.letGo(a); q.over = true; }
  },
  // the roof lets go of a drop, over where the jelly is going
  in_drip(P, T) { const v = this.player.velocity, S = this.skill('drip'); this.fall(P.x + (v?.x || 0) * S.lead, P.z + (v?.z || 0) * S.lead, { ...S, windup: T }, 'drip'); },
  // a hand out of the wall, on the far side of the heart, to one side of it and then to the other
  in_hand(P, T, S) {
    const A = this.A, h = this.inner.hands.find((q) => !q.on); if (!h) return; A.side = -A.side;
    Object.assign(h, { on: true, t: 0, hit: false, a: atan2(this.core.x - P.x, this.core.z - P.z) + A.side * mix(0.45, 1.25, Math.random()), up: P.y - this.y0 + 0.1 * (Math.random() - 0.5), own: Math.random(), seen: T }); h.to.copy(P); h.to.y += 0.045; h.w = this.sign('strip', 0, 0, { width: S.width, len: 1, height: S.tall }); this.say('break', this.inner.root(this, h, h.from));
  },
  // what each hand does with its time
  reaching(dt, P, S) {
    const I = this.inner;
    for (const h of I.hands) {
      if (!h.on) continue; const was = h.t, T = h.seen; h.t += dt; const t = h.t, end = T + S.strikes + S.holds, out = end + 0.8;
      if (t < T - S.lock) { h.to.x += (P.x - h.to.x) * (1 - exp(-9 * dt)); h.to.y += (P.y + 0.045 - h.to.y) * (1 - exp(-9 * dt)); h.to.z += (P.z - h.to.z) * (1 - exp(-9 * dt)); h.up += (h.to.y - this.y0 - h.up) * (1 - exp(-3 * dt)); }
      I.root(this, h, h.from); const dx = h.to.x - h.from.x, dz = h.to.z - h.from.z, flat = hypot(dx, dz) || 1e-3, far = flat + S.past; if (t < T) h.far = far; h.way.set(dx, h.to.y - h.from.y, dz).normalize();
      if (h.w) { const y = atan2(dx, dz); h.w.move(h.from.x, h.from.z); h.w.turn(y); h.w.size(S.width, h.far); h.w.set(t / T); }
      const feel = max(0.35, REST * flat) * smooth(0, 0.6 * T, t) + 0.05 * sin(t * 7 + h.own * 9) * smooth(0.2, 0.6, t), coil = smooth(T - 0.22, T - 0.04, t), k = clamp((t - T) / S.strikes), go = 1 - (1 - k) ** 2, back = smooth(end, out, t); h.reach = mix(mix(feel * mix(1, COIL, coil), h.far - 0.1, go), -0.1, back);
      h.grip = t < T ? mix(0.35 + 0.2 * sin(t * 9 + h.own * 20) * smooth(0.1, 0.4, t), 0.04, coil) : mix(0.1, 1, smooth(T + S.strikes * 0.7, T + S.strikes + 0.09, t)) - 0.25 * back; h.swell = smooth(0, 0.35 * T, t) * (1 - smooth(out - 0.3, out, t)); h.hot = t < T ? 0.25 + 0.75 * (t / T) ** 2 : 1 - smooth(end, end + 0.4, t); h.thread = t < T ? smooth(0.15 * T, T - S.lock, t) * (1 + 0.5 * coil) : 0; h.shiver = coil * (1 - go) + (t > T ? 0.35 * (1 - back) : 0);
      if (was < T && t >= T) { h.w = this.unsign(h.w); this.say('swing', h.from); this.shake('hand', 0.2); }
      // it has them the moment its fingers come by
      if (t >= T && was < T + S.strikes && !h.hit) { const c = min(flat + 1, h.reach + 0.1), v = _a.set(dx / flat, 0, dz / flat), y = h.from.y + (h.to.y - h.from.y) * clamp(((P.x - h.from.x) * v.x + (P.z - h.from.z) * v.z) / flat); if (abs(P.y + 0.045 - y) < S.tall && laneHits(_b.copy(h.from).setY(P.y), v, c, S.width, 1, P, this.body)) { h.hit = true; if (this.struck(S.dmg, _b.copy(P).addScaledVector(v, 0.2), S.knock, 'hand', 0, 0.3)) this.say('slam', P); } }
      if (t > out) { h.on = false; h.swell = 0; }
    }
    I.pose();
  },
};

// ------------------------------------------------------------------ what is drawn
export class Inner {
  constructor(coast) {
    const c = (n, d) => ({ value: lit(n, d) }), four = () => ({ value: Array.from({ length: HANDS }, () => new THREE.Vector4(0, 0, 0, 0)) }); this.dim = this.pulse = 0; this.near = WIDE; this.high = HIGH; this.deep = 0.1;
    this.hands = Array.from({ length: HANDS }, () => ({ on: false, t: 0, a: 0, up: 0, own: 0, reach: 0, grip: 0, swell: 0, hot: 0, thread: 0, shiver: 0, from: V(), to: V(), way: V(), w: null }));
    this.uniforms = { ...coast.uniforms, uMid: { value: V() }, uCore: { value: V() }, uHow: { value: new THREE.Vector4() }, uRoom: { value: new THREE.Vector3(WIDE, HIGH, 0.1) }, uFrom: four(), uTo: four(), uHand: four(), uHand2: four(), uDeep: c('farbell-inside-deep', '#072a30'), uClear: c('farbell-inside-light', '#63bfa6'), uFlesh: c('farbell-inside-flesh', '#4a2f55'), uFoam: c('farbell-sea-foam', '#c9d6dc'), uHot: { value: new THREE.Color(hostile('farbell')).convertSRGBToLinear() } };
    const put = (name, g, vertexShader, fragmentShader, side, order) => { const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name, uniforms: this.uniforms, side, vertexShader, fragmentShader })); m.name = name; m.frustumCulled = false; m.renderOrder = order; m.visible = false; m.userData.noCollide = m.userData.noCameraFade = true; coast.root.add(m); return m; };
    this.mesh = put('in the Farbell', wallShape(), WALL_V, WALL_F, THREE.DoubleSide, 1); this.reach = put('the hands in the Farbell', handShape(), HAND_V, HAND_F, THREE.DoubleSide, 0);
    // how near is near enough: a thin line on the floor round the heart, in the jelly's own light, while a hit counts
    this.line = new THREE.Mesh(new THREE.RingGeometry(0.975, 1, 72).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: LOOK.color('farbell-teal', '#7fe9d8'), transparent: true, opacity: 0, depthWrite: false, fog: false })); this.line.name = 'near enough'; this.line.frustumCulled = false; this.line.renderOrder = 3; this.line.userData.noCollide = this.line.userData.noCameraFade = true; this.line.visible = false; coast.root.add(this.line);
  }
  // k: how much of it there is; dim: how far its light has gone, and it with it (what it was, once the jelly is out: it goes as it was)
  go(fight, k, dim) {
    if (fight.inside_ || k >= 1) this.dim = dim; const S = fight.skill('inside'), U = this.uniforms, d = this.dim; this.near = mix(WIDE, S.shut, d) - 0.07 * this.pulse * (0.3 + d); this.high = mix(HIGH, LOW, d); this.deep = mix(0.12, 0.2, d);
    this.mesh.visible = k > 0.001; this.reach.visible = k > 0.001 && (!fight.inside_ || this.hands.some(on)); this.line.visible = k > 0.001 && (!fight.inside_ || !!fight.open_); this.line.position.set(0, fight.y0 + 0.01, 0); this.line.scale.setScalar(sqrt(S.touch ** 2 - S.high ** 2)); this.line.material.opacity = fight.inside_ ? (fight.A.near ? 0.9 : 0.45) + 0.1 * this.pulse : 0; U.uMid.value.set(0, fight.y0, 0); U.uCore.value.copy(fight.core); U.uHow.value.set(k, d, this.pulse, 0); U.uRoom.value.set(this.near, this.high, this.deep); if (k <= 0) { this.dim = this.pulse = 0; this.still(); }
  }
  // where a hand comes out of the wall
  root(fight, h, out) { const y = max(0.14, min(this.high * 0.72, h.up)), r = this.near * (1 - (y / this.high) ** 2.6) ** 0.4; return out.set(sin(h.a) * r, fight.y0 + y, cos(h.a) * r); }
  pose() { const U = this.uniforms; this.hands.forEach((h, i) => { U.uFrom.value[i].set(h.from.x, h.from.y, h.from.z, h.on ? h.swell : 0); U.uTo.value[i].set(h.to.x, h.to.y, h.to.z, h.far || 1); U.uHand.value[i].set(h.reach, h.grip, h.hot, h.thread); U.uHand2.value[i].set(h.own, h.shiver, 0, 0); }); }
  still() { for (const h of this.hands) { h.on = false; h.swell = 0; h.w = null; } this.pose(); }
}
const on = (h) => h.on;

const HEAD = `#include <common>\n#include <logdepthbuf_pars_vertex>\n${SHARED}`, PIXEL = `#include <common>\n#include <logdepthbuf_pars_fragment>\n${SHARED}`, OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n', PUT = 'vec4 mvPosition = viewMatrix * vec4(vW, 1.0); gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n';
const ROOM = /* glsl */`
uniform vec3 uMid, uCore, uRoom, uDeep, uClear, uFlesh, uFoam, uHot; uniform vec4 uHow; uniform vec4 uFrom[${HANDS}];      // uHow: how much there is of it, how far its light has gone, the heartbeat; uRoom: how far off its walls are, how high it is, how deep its folds (m); uFrom: where a hand comes out, and how much of it there is
// how far a fold stands in, 0..1: a, round it (rad); s, up it (0 at the floor, 1 at the top). Round-backed pleats with a sharp crease between them, that wander, and rings that are swallowed down through them
float foldAt(float a, float s) {
  vec2 c = vec2(cos(a), sin(a)); vec4 n = textureLod(uNoise, c * 0.11 + vec2(s * 0.16, s * 0.23 + 0.4), 1.0), m = textureLod(uNoise, c * 0.34 + vec2(-s * 0.31, s * 0.22), 0.0);
  float w = (n.r - 0.5) * 2.6 + 0.15 * sin(uT * 0.5 + s * 4.0), big = pow(abs(sin(a * 5.5 + w * 1.6)), 0.7), small = pow(abs(sin(a * 13.5 + w * 3.4 + 1.3 * (m.g - 0.5))), 0.8), ring = pow(abs(sin(s * 8.5 + uT * 0.55 + w + 1.6 * (m.r - 0.5))), 0.6);
  return (0.62 * big + 0.13 * small) * (0.55 + 0.45 * ring) + 0.25 * ring;
}
`;
// aSkin: a, round it; v: 0..0.25 its floor from the middle out, then up its wall to the top
const WALL_V = /* glsl */`${HEAD}${ROOM}
attribute vec2 aSkin; varying vec3 vW, vN; varying vec2 vSkin; varying float vFold;
void main() {
  float a = aSkin.x, v = aSkin.y; vec2 c = vec2(cos(a), sin(a)); float s = max(0.0, (v - 0.25) / 0.75), fl = min(1.0, v * 4.0), R = uRoom.x;
  // it never lets the lens out: it bulges round wherever that is
  vec2 eye = cameraPosition.xz - uMid.xz; float le = length(eye), by = smoothstep(0.1, 0.8, dot(c, eye / max(le, 1e-3))), room = max(R, le + 0.6); by *= step(R, room); R = mix(R, room, by);
  float th = s * 1.5708, up = sin(th), r = R * pow(max(cos(th), 0.0), 0.8) * mix(1.0, 0.94, smoothstep(0.12, 0.0, s) * step(0.25, v)), y = 0.12 * R * 0.5 + (uRoom.y - 0.06 * R) * up; float amp = uRoom.z * (1.0 + 0.5 * uHow.z) * (1.0 - 0.75 * by);
  vec3 p, in_; if (v < 0.25) { p = vec3(c.x * R * fl * 0.94, 0.005 + 0.06 * R * pow(fl, 26.0), c.y * R * fl * 0.94); in_ = normalize(vec3(-c.x * pow(fl, 6.0), 1.0, -c.y * pow(fl, 6.0))); } else { p = vec3(c.x * r, y, c.y * r); in_ = normalize(vec3(-c.x * cos(th), -0.9 * up * up + 0.45 * smoothstep(0.12, 0.0, s), -c.y * cos(th))); }
  float fold = foldAt(a, s) * (v < 0.25 ? pow(fl, 26.0) : 1.0); p += in_ * fold * amp; vFold = fold;
  for (int i = 0; i < ${HANDS}; i++) { vec3 q = p + uMid - uFrom[i].xyz; p += in_ * 0.2 * uFrom[i].w * exp(-dot(q, q) * 16.0) * step(0.1, y); }      // (a hand coming through it)
  vW = uMid + p; vN = in_; vSkin = vec2(a, v < 0.25 ? fl - 1.0 : s); ${PUT}
}`;
const WALL_F = /* glsl */`${PIXEL}${ROOM}
varying vec3 vW, vN; varying vec2 vSkin; varying float vFold; uniform vec4 uTo[${HANDS}];
void main() {
  #include <logdepthbuf_fragment>
  vec3 p = vW - uMid; float a = vSkin.x, s = max(0.0, vSkin.y), fl = min(0.0, vSkin.y) + 1.0, dim = uHow.y, beat = uHow.z; vec2 c = vec2(cos(a), sin(a));
  vec4 wisp = texture2D(uNoise, p.xz * 0.23 + vec2(uT * 0.02, p.y * 0.31 - uT * 0.03)); if (uHow.x < 1.0 && uHow.x * 1.35 < 0.15 + wisp.r * 0.6 + wisp.b * 0.45) discard;
  vec3 eye = cameraPosition - vW; float far = length(eye); vec3 v = eye / far, in_ = normalize(vN), side = vec3(-c.y, 0.0, c.x), up = normalize(cross(side, in_)); if (up.y < 0.0) up = -up;
  // how it lies: the folds again, finer than its corners can say, and the veins that stand out on it
  float r = max(0.25, length(p.xz)), wall = smoothstep(0.80, 0.97, fl), h0 = foldAt(a, s), e = 0.02, ha = foldAt(a + e / r, s), hs = foldAt(a, s + e / uRoom.y);
  vec2 g = vec2(ha - h0, hs - h0) / e * uRoom.z * (1.0 + 0.5 * beat), q = vec2(a * 0.6366, s * 0.9); vec4 n1 = texture2D(uNoise, q * vec2(1.0, 0.45) + 0.13), n2 = texture2D(uNoise, q * vec2(3.0, 1.1) + 0.12 * n1.rg);
  float net = n1.r + 0.10 * (n2.r - 0.5) - 0.5, vein = smoothstep(0.034, 0.008, abs(net)) * smoothstep(0.35, 0.6, n1.b * 0.4 + n2.a * 0.6) * wall, bank = clamp(net / 0.034, -1.0, 1.0) * smoothstep(0.05, 0.02, abs(net)) * wall;
  vec3 n = normalize(in_ - (side * g.x + up * g.y) * wall + (side * (n2.b - 0.5 + 1.6 * bank) + up * (n2.a - 0.5)) * 0.28 * wall); float nv = max(0.0, dot(n, v)), crease = smoothstep(0.0, 0.55, h0);
  // the light that still comes in from over it: through the thin of it, and down on what faces up
  float day = pow(1.0 - dim, 1.6), high = smoothstep(0.0, 1.0, p.y / uRoom.y); vec3 flesh = mix(uClear, uFlesh, smoothstep(0.1, 0.75, dim));
  vec3 col = mix(uDeep, uFlesh * 0.12, dim) * (0.5 + 0.5 * crease) * (0.35 + 0.65 * day) + uClear * day * (0.10 + 0.95 * high * high) * (0.35 + 0.65 * clamp(0.55 + 0.8 * n.y, 0.0, 1.0)) * mix(0.35, 1.0, crease);
  // the heart's, red, on every beat; and the jelly's own
  vec3 L = uCore - vW; float d2 = dot(L, L); L /= sqrt(d2); float lh = (0.10 + 0.34 * dim + 0.62 * beat * (0.35 + dim)); col += flesh * uHot * lh * (0.06 + 0.94 * pow2(clamp(0.2 + 0.8 * dot(n, L), 0.0, 1.0))) * crease * 1.7 / (d2 * (1.0 + 0.6 * d2) + 0.35) + uFlesh * uFlesh * dim * 0.16 * (0.3 + 0.7 * clamp(0.5 - n.y, 0.0, 1.0)) * crease;
  vec3 J = uJ + vec3(0.0, 0.05, 0.0) - vW; float j2 = dot(J, J); J /= sqrt(j2); col += flesh * uJellyColor * uJellyLight * 3.2 * (0.2 + 0.8 * max(0.0, dot(n, J))) * crease / (j2 + 0.12);
  // veins: dark while it is light in here, and full of the heart when it is not
  col = mix(col, col * 0.4, vein * 0.7); col += uHot * vein * (0.05 + 0.4 * dim) * (0.10 + beat) * 0.6 / (0.6 + d2);
  // wet: it throws back what light there is, sharp
  vec3 o = reflect(-v, n); float glance = 0.05 + 0.95 * pow(1.0 - nv, 4.0); col += (uClear * day * smoothstep(0.1, 0.95, o.y) * 0.9 + uHot * lh * 1.6 * pow(max(0.0, dot(o, L)), 14.0) + uJellyColor * 0.35 * pow(max(0.0, dot(o, J)), 22.0) / (1.0 + j2) + flesh * 0.03) * (0.12 + glance) * (0.5 + 0.5 * wall);
  // the sand under it, while there is any to see: the light broken up on it
  if (wall < 1.0) { vec2 w = p.xz; float w1 = texture2D(uNoise, w * 1.9 + uT * 0.05).r + 0.4 * texture2D(uNoise, w * 5.3 - uT * 0.07).g, w2 = texture2D(uNoise, w * 2.23 - uT * vec2(0.04, 0.055)).r + 0.4 * texture2D(uNoise, w * 4.7 + uT * 0.05).b, lace = pow(1.0 - min(1.0, abs(w1 - w2) * 3.2), 3.0);
    vec3 sand = (mix(uDeep * 0.8, uClear * 0.22, 0.5 * n1.g) + uClear * lace * 0.16) * day + uFlesh * 0.012 + uHot * lh * 0.10 / (d2 + 0.3) * (0.5 + lace) + uJellyColor * uJellyLight * 1.4 / (j2 + 0.05); col = mix(sand, col, wall); }
  // where a hand comes through it: torn open, black inside, the edge of it hot
  float hand = 0.0, torn = 0.0, lip = 0.0; for (int i = 0; i < ${HANDS}; i++) { vec3 w = vW - uFrom[i].xyz - vec3(0.0, 0.04, 0.0); float o = length(cross(w, normalize(uTo[i].xyz - uFrom[i].xyz))) * (0.8 + 0.6 * n2.r) + 9.0 * step(0.9, length(w)) + 0.4 * (1.0 - wall); hand += uFrom[i].w * exp(-dot(w, w) * 14.0); torn = max(torn, uFrom[i].w * smoothstep(0.24, 0.12, o)); lip = max(lip, uFrom[i].w * smoothstep(0.12, 0.0, abs(o - 0.23))); } col = mix(col + uHot * (hand * (0.12 + 0.35 * vein) + lip * 0.32 * (0.4 + 0.6 * n2.g)), uDeep * 0.08, torn * 0.92);
  gl_FragColor = vec4(col, 1.0);${OUT}}`;
function wallShape() {
  const across = 84, down = 30, at = [], ix = [], rows = [0, 0.1, 0.17, 0.215, 0.24]; for (let j = 0; j <= down; j++) rows.push(0.25 + 0.75 * j / down);
  rows.forEach((v, j) => { for (let i = 0; i <= across; i++) { at.push(i / across * TAU - PI, v, 0); if (i && j) { const k = j * (across + 1) + i, o = k - across - 1; if (v < 1) ix.push(o - 1, k - 1, k); if (j > 1) ix.push(o - 1, k, o); else if (v >= 1) ix.push(o - 1, k - 1, o); } } });
  const g = new THREE.BufferGeometry(), a = new Float32Array(at.length / 3 * 2); for (let i = 0; i < a.length / 2; i++) { a[i * 2] = at[i * 3]; a[i * 2 + 1] = at[i * 3 + 1]; } g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('aSkin', new THREE.BufferAttribute(a, 2)); g.setIndex(ix); return g;
}

// a hand. aHand: what of it (0 its arm, 1..5 a finger, 6 the thread), round it (rad), along it (0..1); aOwn: which hand
const HAND_V = /* glsl */`${HEAD}${ROOM}
attribute vec3 aHand; attribute float aOwn; uniform vec4 uTo[${HANDS}], uHand[${HANDS}], uHand2[${HANDS}]; varying vec3 vW, vN, vHand; varying float vHot, vOut;      // uTo: what it is after, how far it goes (m); uHand: how far out its wrist is (m), how shut it is, how hot, its thread; uHand2: its own number, how it shivers
void main() {
  int i = int(aOwn + 0.5); vec4 A = uFrom[i], B = uTo[i], H = uHand[i], O = uHand2[i]; vHand = aHand; float kind = aHand.x, u = aHand.y, t = aHand.z, own = O.x * 6.28318;
  if (A.w < 0.01 || (kind > 5.5 && H.w < 0.01)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vec3 w = normalize(B.xyz - A.xyz), x = normalize(cross(w, vec3(0.0, 1.0, 0.0))), y = cross(x, w); float roll = (O.x - 0.5) * 1.5; { vec3 q = x * cos(roll) + y * sin(roll); y = y * cos(roll) - x * sin(roll); x = q; }
  float shake = O.y * 0.006; vec3 wrist = A.xyz + w * H.x + x * (0.02 * sin(uT * 2.3 + own) + shake * sin(uT * 71.0)) + y * (0.02 * cos(uT * 1.9 + own) + shake * cos(uT * 83.0)), root = A.xyz - w * 0.45 + normalize(vec3(A.x - uMid.x, 0.0, A.z - uMid.z)) * (0.45 + max(0.0, distance(cameraPosition.xz, uMid.xz) + 0.6 - uRoom.x)), at, along, across; float thick, flat_ = 0.0, lean = 0.0; vHot = 0.0;
  if (kind < 0.5) {
    float L = length(wrist - root), p = min(0.5, 0.13 / L); t = t < 0.667 ? t * 1.5 * (1.0 - p) : mix(1.0 - p, 1.0, (t - 0.667) * 3.0); vHand.z = t; float bow = sin(t * 3.14159) * 0.13 * min(1.0, L) * smoothstep(0.1, 0.6, t); at = mix(root, wrist + w * 0.05, t) + x * bow * sin(t * 5.0 + uT * 1.7 + own) + y * bow * cos(t * 4.0 - uT * 1.3 + own); along = w; thick = mix(0.17, 0.017, pow(smoothstep(-0.1, 0.72, t), 0.55)); flat_ = smoothstep(1.0 - p, 1.0 - 0.45 * p, t); thick = mix(thick, 0.040, flat_) * sqrt(max(0.0, 1.0 - pow(smoothstep(1.0 - p, 1.0, t), 5.0)));
    // (it is wrung: ropes of water twisted on each other)
    float rope = u * 3.0 + t * 11.0 * L + own - uT * 1.5; thick *= 1.0 + 0.26 * sin(rope) * (1.0 - 0.7 * flat_) + 0.10 * sin(t * 40.0 * L - uT * 7.0); lean = -0.9 * cos(rope) * (1.0 - flat_); vHot = 0.7 * smoothstep(0.35, 1.0, t);
  } else if (kind < 5.5) {
    // five of them, too long; the last is the thumb. Three joints each, and a point
    float k = kind - 3.0, thumb = step(4.5, kind), fan = mix(k * 0.27 + 0.05, 1.15, thumb) * mix(1.35, 0.5, H.y), len = mix(0.33 - 0.024 * k * k, 0.21, thumb), curl = mix(0.35, 3.0, H.y) + 0.12 * sin(uT * 5.0 + kind * 2.1 + own) + O.y * 0.10 * sin(uT * 60.0 + kind * 9.0); vec3 out_ = normalize(w * cos(fan) + x * sin(fan)), lift = normalize(y + out_ * 0.05);
    float b = mix(0.55, 0.1, H.y), kk = max(0.05, curl), th = kk * t; at = wrist + mix(w * 0.034 + x * 0.019 * k, -w * 0.02 + x * 0.045, thumb) + len * (out_ * (sin(th - b) + sin(b)) / kk + lift * (cos(th - b) - cos(b)) / kk); along = normalize(out_ * cos(th - b) - lift * sin(th - b));
    thick = mix(0.0125, 0.0070, t) * (1.0 + 0.55 * exp(-pow2((t - 0.36) * 12.0)) + 0.5 * exp(-pow2((t - 0.66) * 14.0))) * (1.0 - 0.8 * smoothstep(0.72, 1.0, t)) * step(t, 0.99); vHot = 0.6 + 0.4 * smoothstep(0.5, 0.9, t);
  } else { float L = max(0.05, B.w - H.x - 0.05); at = wrist + w * L * t * min(1.0, H.w * 1.4); at += (x * sin(t * 9.0 + uT * 5.0) + y * cos(t * 7.0 - uT * 4.0)) * 0.012 * sin(t * 3.14159) * max(0.0, 1.0 - H.w); along = w; thick = 0.0042 * min(1.4, H.w); vHot = 1.0; }
  vOut = dot(at - A.xyz, w) + 0.1;      // (how far out of the wall it is)
  at.y = max(at.y, uMid.y + 0.012 + 0.7 * thick);      // (never under the floor)
  across = kind < 0.5 ? x : normalize(cross(along, abs(along.y) > 0.9 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))); vec3 z = cross(along, across); vN = across * cos(u) + z * sin(u); if (kind > 5.5) thick = max(thick, distance(cameraPosition, at) * 0.0028); else thick *= A.w; vW = at + (across * cos(u) * (1.0 + 0.45 * flat_) + z * sin(u) * (1.0 - 0.5 * flat_)) * thick; vN = normalize(vN + (z * cos(u) - across * sin(u)) * lean); vHot *= H.z; ${PUT}
}`;
const HAND_F = /* glsl */`${PIXEL}${ROOM}
varying vec3 vW, vN, vHand; varying float vHot, vOut;
void main() {
  #include <logdepthbuf_fragment>
  if (vHand.x > 5.5) { gl_FragColor = vec4(uHot * (1.1 + 0.5 * sin(vHand.z * 60.0 - uT * 30.0)) + vec3(0.25, 0.08, 0.02), 1.0);${OUT} return; }
  float arm = step(vHand.x, 0.5), t = vHand.z; vec3 v = normalize(cameraPosition - vW), n = normalize(vN); vec2 q = vec2(vHand.y * 0.15915 + vHand.x * 0.37, t * mix(2.0, 3.2, arm)); vec4 a = texture2D(uNoise, q * vec2(1.0, 0.6) - vec2(0.0, uT * 0.22)), b = texture2D(uNoise, q * vec2(2.0, 1.1) + vec2(0.2 * a.r, -uT * 0.5)); if (dot(n, v) < 0.0) n = -n;
  if (arm > 0.5 && t < 0.88 && a.b * 0.55 + b.g * 0.45 < 0.40) discard;      // (torn: there are holes in it)
  // streams run down it, white along their edges; and in the cracks between them the light it strikes with
  float stream = a.g * 0.45 + b.r * 0.55, crack = smoothstep(0.05, 0.0, abs(stream - 0.5)), claw = (1.0 - arm) * smoothstep(0.55, 0.95, t);
  n = normalize(n + (vec3(a.r, b.r, a.g) - 0.5) * 1.3); float nv = max(0.0, dot(n, v)), rim = pow(1.0 - nv, 2.5), day = 1.0 - uHow.y; vec3 L = uCore - vW, J = uJ + vec3(0.0, 0.05, 0.0) - vW; float d2 = dot(L, L), j2 = dot(J, J); L /= sqrt(d2); J /= sqrt(j2);
  vec3 body = mix(uDeep, uClear, 0.12 + 0.5 * smoothstep(0.45, 0.75, stream)) * (0.12 + 0.5 * day * (0.6 + 0.4 * n.y)) + uFlesh * 0.05 + uFoam * smoothstep(0.6, 0.8, b.b * 0.5 + stream * 0.5) * (0.04 + 0.16 * day);
  body = mix((uDeep + uClear * 0.25) * day + uFlesh * 0.06, body, max(1.0 - arm, smoothstep(0.05, 0.4, t))); float born = max(1.0 - arm, smoothstep(0.35, 1.05, vOut)); body += mix(uFoam, uClear, 0.5) * rim * (0.08 + 0.30 * day) + uHot * (0.15 + 0.5 * uHow.y) * (0.5 + uHow.z) * (0.1 + 0.9 * max(0.0, dot(n, L))) * 0.7 / (d2 + 0.35) + uJellyColor * uJellyLight * 2.4 * (0.15 + 0.85 * max(0.0, dot(n, J))) / (j2 + 0.05);
  vec3 o = reflect(-v, n); body += uFoam * (0.5 * day * pow(max(0.0, o.y), 4.0) + 0.7 * pow(max(0.0, dot(o, J)), 14.0)) + uHot * pow(max(0.0, dot(o, L)), 9.0) * 1.2;
  body = body * (1.0 - 0.5 * vHot) + vHot * uHot * (crack * 1.3 + 0.5 * rim + 0.03); body = mix(body, uHot * (0.75 + 0.8 * rim) + vec3(0.10, 0.05, 0.0) * vHot, claw * clamp(vHot * 1.1, 0.0, 1.0));
  gl_FragColor = vec4(mix(uDeep * 0.12 * day + uHot * 0.05 * crack, body, born), 1.0);${OUT}}`;      // (dark where it leaves the dark)
function handShape() {
  const at = [], own = [], ix = []; const tube = (kind, sides, down, i) => { const o = at.length / 3; for (let j = 0; j <= down; j++) for (let k = 0; k <= sides; k++) { at.push(kind, k / sides * TAU, j / down); own.push(i); if (j && k) { const q = o + j * (sides + 1) + k, p = q - sides - 1; ix.push(p - 1, q - 1, q, p - 1, q, p); } } };
  for (let i = 0; i < HANDS; i++) { tube(0, 8, 12, i); for (let k = 1; k <= 5; k++) tube(k, 5, 7, i); tube(6, 3, 6, i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('aHand', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('position', g.getAttribute('aHand')); g.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 1)); g.setIndex(ix); return g;
}
