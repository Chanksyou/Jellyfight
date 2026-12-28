// The Morrowstrand's runners: a flock or two of tiny shore birds that live on the edge of the waves. They harm nobody and nothing harms them.
//
// Each bird looks a moment ahead, by the swell's own clock: where the sand will be wet it runs up out of the way on blurring legs, where the water has just left it runs down after it and
// probes. Each decides for itself a little later than the next, so the flock comes and goes like one thing. When nothing happens they go up to the high sand and sleep, one leg drawn up, the
// head turned back. What frightens one (the jelly NEAR it, a bug, a heavy landing) goes through them all, from the nearest to the furthest: they crouch, and lift; they fly low over the surf after one
// that leads (`air`: where it was a moment ago is where each now wants to be), turn together, so their pale undersides show, and come down on another beach. Before the long wave
// (`uLong`: coast-hazards.js) is there they are up, and stay up until it has drawn off.
import { bus } from './events.js';
import { juice } from './juice.js';
import { CELL, HALF, N, rng, smooth } from './jungle-land.js';
import { lit } from './jungle-shader.js';
import { FOOT, HEAD, LIGHT, Shape, TAU, clamp, ease, many, mix, springs, wrap } from './coast-walk.js';
import { laid } from './coast-crabs.js';

const TALL = 0.0298;                                 // m from its feet to its crown
const NEAR = 0.5, BUG = 0.6, WARY = 0.85;            // m: the jelly, or a bug, this close and they are off; and from here on they look up and edge away
const RUN = 0.58, CHASE = 0.32, WALK = 0.09, FLY = 1.15;      // m/s
const DOWN = 0.46;                                   // how much of the time a foot is down
const SPARE = 0.4;                                   // s it wants to have in hand when it runs from a wave
const ROOM = 0.024;                                  // m from the middle of one to the middle of the next, on foot
const HIGH = 0.12;                                   // m over the surf
const STEP = 0.02, KEPT = 64;                        // s: how finely the leader's way is kept, and how much of it
const STANDS = 0.55;                                 // its body's middle over its feet (of TALL)
const QUICK = [16, 7, 9, 13, 9, 12, 8, 9], [PROBE, SLEEP, TIP, OPEN, LEG, TUCK, UP, LOW] = [0, 1, 2, 3, 4, 5, 6, 7];      // its joints: bill to the sand, head turned back, body tipped, wings open, one leg drawn up, both tucked, neck up, crouched

function birdShape() {
  const s = new Shape();
  s.egg([0, 0.1, 0.32, 0.62, 0.88, 1], 7, [0.155, 0.165, 0.36], [0, 0, 0], (u) => Math.sin(Math.PI * u ** 0.86) ** 0.72 * (0.82 + 0.2 * u), (u) => 0.05 * u * u + 0.03 * (1 - u));
  s.pipe([0, 0.5, 1], 5, (u) => 0.132 - 0.044 * u, 1, 0, 0);
  s.egg([0, 0.3, 0.7, 1], 6, [0.096, 0.1, 0.118], [2, 0, 0], (u) => Math.sin(Math.PI * u) ** 0.6); s.sheet([0, 1], 3, (u, v) => { const a = v * TAU, r = 0.021 * (1 - 0.75 * u); return [[Math.cos(a) * r, Math.sin(a) * r - 0.012 - 0.012 * u, 0.09 + 0.25 * u], [Math.cos(a), Math.sin(a), 0], [3, 0, 0, u]]; });
  for (const side of [-1, 1]) {
    s.pipe([0, 0.5, 1], 3, (u) => (u < 0.4 ? 0.024 : 0.012), 4, side, 0);
    s.sheet([0, 0.36, 0.72, 1], 1, (u, v) => [[u, v, 0], [0, 1, 0], [5, side, 0, u]]);      // a wing: how far out, how far back
  }
  s.sheet([0, 1], 1, (u, v) => [[(v - 0.5) * (0.13 - 0.05 * u), 0.045 - 0.02 * u, -0.27 - 0.17 * u], [0, 1, 0], [6, 0, 0, u]]);
  return s.done();
}
const VERTEX = /* glsl */`
uniform vec3 uBack, uBelly, uInk;
attribute vec4 aPart, aAt, aRot;     // the middle of its body, how big it is · how it is turned
attribute vec4 aGo;                  // its steps: how far on, how long; both legs tucked, one drawn up
attribute vec4 aDo;                  // probing, asleep, tipped forward, its wings open
attribute vec4 aOwn;                 // a number of its own, the beat of its wings, how wide that is, how high it stands
attribute vec4 aMore;                // how high the ground is, and the sea; its neck up
flat varying float vPart; centroid varying vec3 vSkin;
${HEAD}
void main() {
  float part = aPart.x, side = aPart.y, u = aPart.w, own = aOwn.x, high = aOwn.w, open_ = smoothstep(0.0, 1.0, aDo.w), sleeps = smoothstep(0.0, 1.0, aDo.y); vPart = part; vTint = uBack; vSkin = vec3(position.xz * 3.0 + own * 9.0, 0.0);
  // its head: where it is, and which way it looks
  float nod = 0.045 * sin(aGo.x * 12.566) * min(1.0, aGo.y * 2.0) * (1.0 - aGo.z), drum = aDo.x * 0.07 * sin(uT * 31.0 + own * 40.0); vec3 neck = vec3(0.0, 0.05, 0.2), head = mix(vec3(0.0, 0.2 + 0.12 * aMore.z, 0.36 + nod), vec3(0.0, -0.13 + drum, 0.47), aDo.x); head = mix(head, vec3(0.03 * sin(own * 50.0), 0.19, 0.16), sleeps); head = mix(head, vec3(0.0, 0.07, 0.44), aGo.z);
  if (part < 0.5) { at_ = position * vec3(1.0 + 0.1 * sleeps, 1.0 + 0.12 * sleeps + 0.012 * sin(uT * 2.1 + own * 20.0), 1.0); no_ = normal; vSkin.z = normal.y; }
  else if (part < 1.5) { pipe(neck, mix(neck, head, 0.5) + vec3(0.0, 0.03 * aDo.x, 0.03), head, u, position.z * (1.0 + 0.25 * sleeps)); vSkin = vec3(position.xy * 2.0 + own, no_.y); }
  else if (part < 3.5) {
    vec3 p = position; no_ = normal; float down = aDo.x * 1.25 - 0.12 * aMore.z, back = 3.0 * sleeps; vSkin = vec3(position.z, position.y, no_.y);
    spin(p.zy, -down); spin(no_.zy, -down); spin(p.zy, -0.3 * sleeps); spin(p.zx, back); spin(no_.zx, back); at_ = head + p; if (part > 2.5) vTint = uInk;
  } else if (part < 4.5) {
    // a leg: down, its foot goes back as fast as the bird goes on; the joint bends backward
    float f = fract(aGo.x + (side > 0.0 ? 0.5 : 0.0)), back = f < ${DOWN} ? 0.5 - f / ${DOWN} : smoothstep(0.0, 1.0, (f - ${DOWN}) / ${(1 - DOWN).toFixed(2)}) - 0.5, up = f < ${DOWN} ? 0.0 : sin(3.1416 * (f - ${DOWN}) / ${(1 - DOWN).toFixed(2)}) * min(1.0, aGo.y * 2.0), lifted = side * (own - 0.5) > 0.0 ? aGo.w : 0.0;
    vec3 hip = vec3(side * 0.07, -0.11, -0.03), foot = vec3(side * mix(0.055, 0.012, aGo.w), 0.17 * up - high, 0.02 + back * aGo.y); foot = mix(foot, vec3(side * 0.05, -0.17, 0.06), lifted); foot = mix(foot, vec3(side * 0.035, -0.07, -0.46), aGo.z);
    vec3 knee = mix(hip, foot, 0.5) - vec3(0.0, 0.0, (0.06 + 0.12 * up) * (1.0 - aGo.z)); pipe(hip, knee, foot, u, position.z); vTint = uInk;
  } else if (part < 5.5) {
    // a wing: shut it lies along its flank, open it beats, its tip a little after its root
    float s = position.x, c = position.y, z = 0.2 - 0.66 * s - 0.05 * c, a = mix(0.06, 1.75 - 1.1 * s, c), fat = sqrt(max(0.03, 1.0 - z * z / 0.14)); vec3 shut = vec3(side * sin(a) * (0.165 * fat + 0.012), cos(a) * (0.17 * fat + 0.01) + 0.03, z), nShut = vec3(side * sin(a), cos(a), 0.0);
    float beat = aOwn.z * sin(aOwn.y - 1.0 * s) + 0.12 - 0.3 * s * s, wide = mix(0.31, 0.05, pow(s, 1.7)); vec3 spread = vec3(side * (0.07 + 0.82 * s * cos(beat)), 0.09 + 0.82 * s * sin(beat) - 0.1 * c * wide, 0.17 + 0.13 * sin(2.6 * s) - 0.34 * s * s - wide * c), nOpen = normalize(vec3(-side * sin(beat), cos(beat), 0.16));
    at_ = mix(shut, spread, open_); no_ = normalize(mix(nShut, nOpen, open_)); vSkin = vec3(s, c, open_);
  } else { at_ = position; no_ = normal; vSkin.z = 0.6; }
  if (part < 3.5 || part > 4.5) { spin(at_.yz, aDo.z); spin(no_.yz, aDo.z); }
  vTint *= 0.9 + 0.2 * fract(own * 5.7); vN = turned(aRot, normalize(no_)); vec3 at = aAt.xyz + turned(aRot, at_ * aAt.w); stand(at, aMore.x, aAt.w * 0.5, aMore.y);
}`;
const FRAGMENT = /* glsl */`
uniform vec3 uBelly, uInk; flat varying float vPart; centroid varying vec3 vSkin;
${LIGHT}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), eye = normalize(cameraPosition - vAt), col = vTint; float gloss = 0.12; bool away = dot(n, eye) < 0.0; if (away) n = -n; vec4 g = texture2D(uNoise, vSkin.xy * 1.3 + 0.1);
  if (vPart < 1.5) { col = mix(uBelly, vTint * (0.62 + 0.76 * g.g), smoothstep(-0.35, 0.3, vSkin.z + 0.3 * (g.r - 0.5))); }
  else if (vPart < 2.5) { col = mix(uBelly, vTint * (0.8 + 0.4 * g.g), smoothstep(-0.2, 0.35, vSkin.z)); vec2 e = vSkin.xy - vec2(0.042, 0.018); col = mix(col, uInk * 0.6, smoothstep(0.024, 0.017, length(e))); gloss = 0.3; }
  else if (vPart > 4.5 && vPart < 5.5) {      // a wing: dark at its tip and its edge, a pale bar along it, and all pale beneath
    float s = vSkin.x, c = vSkin.y, bar = smoothstep(0.42, 0.52, c) * smoothstep(0.86, 0.74, c) * smoothstep(0.95, 0.6, s) * smoothstep(0.05, 0.2, s) * vSkin.z; vec3 top = mix(vTint * (0.66 + 0.68 * g.b), uInk * 1.6, 0.75 * smoothstep(0.55, 0.95, s) + 0.35 * smoothstep(0.25, 0.0, c) * vSkin.z);
    col = away && vSkin.z > 0.4 ? uBelly * mix(1.0, 0.7, smoothstep(0.75, 1.0, s)) : mix(top, uBelly, bar * 0.85);
  }
  gl_FragColor = vec4(shown(col, n, gloss), vOn.w);
${FOOT}`;

const _v = { x: 0, z: 0 };
export class Runners {
  constructor(ctx, ground, marks, say) {
    Object.assign(this, { ground, marks, say, seed: ctx.seed, wind: Math.atan2(-ctx.land.wind.x, -ctx.land.wind.z) }); const G = ground, random = rng(ctx.seed * 83 + 29);
    // the beaches a flock can come down on: with room for all of them to stand above the waves
    this.beaches = G.spots.filter((s) => { const roost = s.roost = []; for (let t = 0; t < 500 && roost.length < 14; t++) { const a = random() * TAU, d = 0.24 * Math.sqrt(random()), x = s.dry.x + Math.cos(a) * d, z = s.dry.z + Math.sin(a) * d; if (this.dry(x, z) && G.clear(s.dry.x, s.dry.z, x, z, 2) && !roost.some((p) => Math.hypot(p.x - x, p.z - z) < 0.034)) roost.push({ x, z }); } return roost.length > 6 && s.wet.length > 15; });
    // (one flock, or two smaller ones where there are two good beaches far apart)
    const [one] = this.beaches, two = one && this.beaches.find((s) => s.wet.length > 27 && Math.hypot(s.x - one.x, s.z - one.z) > 2.4); this.homes = !one ? [] : two ? [[one, 7], [two, 7]] : [[one, Math.min(one.roost.length, 9 + (random() * 4 | 0))]];
    const own = { ...ctx.uniforms, uBack: { value: lit('coast-runner', '#7d7873') }, uBelly: { value: lit('coast-runner-under', '#a0a4ac') }, uInk: { value: lit('coast-runner-legs', '#1b1d24') } };
    this.of = many(ctx.root, 'runners', birdShape(), ['aAt', 'aRot', 'aGo', 'aDo', 'aOwn', 'aMore'], 14, own, VERTEX, FRAGMENT, -1, { side: 2, forceSinglePass: true });
    this.sleep(); bus.on('land', ({ pos, drop }) => { if (drop > 0.12) for (const f of this.flocks) if (f.mode !== 'air' && f.birds.some((b) => Math.hypot(b.x - pos.x, b.z - pos.z) < 0.6 + drop)) this.lift(f, pos); });
  }
  dry(x, z) { const G = this.ground; return G.may(x, z) === 2 && G.at(x, z) > G.swell.tall(x, z) * 0.97 + 0.0015; }

  // a new night: the first flock asleep on the high sand, the other at the waves
  sleep() {
    const r = this.random = rng(this.seed * 211 + 3); this.lifts = this.hops = this.t = 0; let id = 0;
    this.flocks = this.homes.map(([beach, n], i) => {
      const f = { beach, x: beach.x, z: beach.z, aim: beach, mode: i ? 'feed' : 'rest', t: 20 + 14 * r(), from: { x: 9, z: 9 }, air: { x: 0, y: 0, z: 0, yaw: 0, turn: 0, bank: 0, v: 0, way: [], t: 0, left: 0 }, was: new Float32Array(KEPT * 6), n: 0, birds: [] };
      for (let k = 0; k < n; k++) { const p = beach.roost[k], b = { id: id++, i: k, f, own: r(), S: TALL * (0.9 + 0.1 * r()), x: p.x, z: p.z, y: 0, up: 0, vx: 0, vz: 0, vy: 0, yaw: this.wind + (r() - 0.5) * 0.9, bank: 0, pitch: 0, go: r(), step: 0, gx: 0, gz: 0, tx: p.x, tz: p.z, fast: WALK, mode: i ? 'feed' : 'rest', t: r() * 3, think: r() * 0.2, lag: 0, beat: r() * TAU, wide: 0, off: [(k % 3 - 1) * 0.075 + 0.05 * (r() - 0.5), 0.035 * (r() - 0.5), 0.05 * (r() - 0.5)], x0: 0, y0: 0, z0: 0, place: p, v: new Float32Array(QUICK.length), s: new Float32Array(QUICK.length), to: new Float32Array(QUICK.length), sea: -9 }; if (!i) { b.v[SLEEP] = b.v[LEG] = 1; b.t = 9; } b.y = this.ground.at(b.x, b.z) + STANDS * b.S; f.birds.push(b); }
      return f;
    });
  }

  // --- off they go. From the nearest to what frightened them to the furthest
  lift(f, from, near = from) {
    if (f.mode === 'air') return; f.mode = 'air'; f.from.x = from.x; f.from.z = from.z; this.lifts++; let x = 0, z = 0; for (const b of f.birds) { x += b.x / f.birds.length; z += b.z / f.birds.length; }
    const G = this.ground, a = f.air, { sea } = f.beach, to = this.elsewhere(f, x, z); f.next = to; let far = 9; for (const b of f.birds) far = Math.min(far, Math.hypot(b.x - near.x, b.z - near.z));
    for (const b of f.birds) { b.lag = clamp((Math.hypot(b.x - near.x, b.z - near.z) - far) * 1.1, 0, 0.5) + 0.16 * b.own; b.mode = 'alert'; b.t = 0.16 + b.lag; }
    // out over the surf, along it, and in again from the sea
    const dx = to.dry.x - x, dz = to.dry.z - z, d = Math.hypot(dx, dz) + 1e-6, side = (dx * -sea.z + dz * sea.x) > 0 ? 1 : -1, flee = Math.hypot(x - from.x, z - from.z) + 1e-6, ax = sea.x * 0.8 + (x - from.x) / flee * 0.45, az = sea.z * 0.8 + (z - from.z) / flee * 0.45;
    a.way = [[x + ax, z + az], [x + ax + sea.x * 0.35 - sea.z * side * Math.min(0.8, d * 0.4), z + az + sea.z * 0.35 + sea.x * side * Math.min(0.8, d * 0.4)], [to.dry.x + to.sea.x * 1.05, to.dry.z + to.sea.z * 1.05], [to.dry.x, to.dry.z]];
    a.x = x; a.z = z; a.y = G.at(x, z) + 0.02; a.yaw = Math.atan2(ax, az); a.turn = a.bank = a.vy = 0; a.v = 0.25; a.t = -0.16; a.left = 0; a.swerve = 0.9 + 0.5 * this.random(); a.way0 = side; f.n = 0; f.down = false; this.say('runners-pipe', { x, y: a.y, z }, 0.8); f.pipe = 0.9;
  }
  // where to: another beach, away from what frightened them, and not where the other flock is
  elsewhere(f, x, z) { let best = f.beach, most = -1e9; for (const s of this.beaches) { if (s.roost.length < f.birds.length) continue; const d = Math.hypot(s.dry.x - x, s.dry.z - z), off = Math.hypot(s.dry.x - f.from.x, s.dry.z - f.from.z), v = Math.min(off, 1.6) * 2 - Math.max(0, d - 1.4) * 0.8 - (s === f.beach ? 1.5 : 0) - (this.flocks.some((o) => o !== f && (o.next || o.beach) === s) ? 3 : 0) + this.random() * 0.8; if (v > most) { most = v; best = s; } } return best; }
  // the one that leads: a fixed step of its way
  lead(f, J) {
    const G = this.ground, a = f.air, dt = STEP; a.t += dt; if (a.t < 0) { this.keep(f); return; } const last = a.way.length === 1, [X, Z] = a.way[0], dx = X - a.x, dz = Z - a.z, d = Math.hypot(dx, dz);
    if (f.down) { a.v += (0.35 - a.v) * ease(2.2, dt); }
    else {
      a.v += (FLY - a.v) * ease(3, dt); if (!last && d < 0.34) a.way.shift();
      if (last && d < 0.62) {      // is it fit to come down on? Else once more round
        const to = f.next, off = Math.hypot(to.dry.x - J.x, to.dry.z - J.z), sea = Math.max(G.deep(to.dry.x, to.dry.z, 1), G.deep(to.dry.x, to.dry.z, 2.5)), long = G.swell.uniforms.uLong.value, coming = long.y > 0 && this.until(to) > -6 && this.until(to) < 9;
        if (off < 0.8 || sea > -0.001 || coming) { if (off < 0.8) { f.from.x = J.x; f.from.z = J.z; f.next = this.elsewhere(f, a.x, a.z); } const n = f.next, s = a.way0; a.way = [[a.x + n.sea.x * 0.5 - n.sea.z * s * 0.7, a.z + n.sea.z * 0.5 + n.sea.x * s * 0.7], [n.dry.x + n.sea.x * 1.5, n.dry.z + n.sea.z * 1.5], [n.dry.x + n.sea.x * 0.95, n.dry.z + n.sea.z * 0.95], [n.dry.x, n.dry.z]]; }
        else { f.down = true; f.birds.forEach((b, i) => { b.place = to.roost[i]; }); }
      }
    }
    // (it leans to one side and to the other on its way, and all of them after it)
    const calm = juice.calm ? 0.45 : 1, lean = f.down || last ? 0 : 0.75 * calm * Math.sin((a.t - a.swerve) * 3.6) * smooth(a.swerve - 0.2, a.swerve + 0.2, a.t) * smooth(a.swerve + 2.4, a.swerve + 1.8, a.t), want = clamp(wrap(Math.atan2(dx, dz) + lean - a.yaw) * 4.5, -3.6, 3.6);
    if (!f.down || d > 0.1) a.turn += (want - a.turn) * ease(9, dt); else a.turn *= 0.9; a.yaw += a.turn * dt; a.bank += (clamp(-a.turn * 0.42, -1.25, 1.25) * mix(1, calm, 0.5) - a.bank) * ease(10, dt);
    const sx = Math.sin(a.yaw), cz = Math.cos(a.yaw); a.x += sx * a.v * dt; a.z += cz * a.v * dt;
    let over = 0; for (let k = 0; k < 6; k++) over = Math.max(over, G.at(a.x + sx * k * 0.14, a.z + cz * k * 0.14)); const y = over + HIGH + 0.03 * Math.sin(a.t * 1.7) + 0.22 * smooth(3, 6, a.t) * (last ? 0 : 1); a.vy += ((y - a.y) * 26 - a.vy * 9) * dt; a.y += a.vy * dt; this.keep(f);
  }
  keep(f) { const a = f.air, o = (f.n % KEPT) * 6; f.was[o] = a.x; f.was[o + 1] = a.y; f.was[o + 2] = a.z; f.was[o + 3] = a.yaw; f.was[o + 4] = a.bank; f.was[o + 5] = a.v; f.n++; }
  // s until the long wave gets to a beach
  until(s) { const { swell } = this.ground; return swell.longTime(s.dry.x, s.dry.z) - swell.uniforms.uLong.value.x; }

  // --- a frame
  update(dt, J, bugs, dawn) {
    this.t += dt; const G = this.ground, long = G.swell.uniforms.uLong.value;
    for (const f of this.flocks) {
      if (f.mode === 'air') { const a = f.air; a.left += dt; while (a.left >= STEP) { a.left -= STEP; this.lead(f, J); } if ((f.pipe -= dt) < 0) { f.pipe = 1.1 + 1.2 * this.random(); this.say('runners-pipe', a, 0.4); } if (f.birds.every((b) => b.mode === 'feed' || b.mode === 'rest')) { f.mode = 'feed'; f.beach = f.next; f.next = null; f.x = f.beach.dry.x; f.z = f.beach.dry.z; f.aim = f.beach; f.t = (30 + 25 * this.random()) * (1 + 0.6 * dawn); } }
      else {
        let near = 9, who = null; for (const b of f.birds) { const d = Math.abs(J.y - b.y) < 0.5 ? Math.hypot(b.x - J.x, b.z - J.z) : 9; if (d < near) { near = d; who = b; } } f.near = near; f.bug = null; let w = WARY;
        for (const e of bugs) if (!e.dead && !e.proxy && Math.abs(e.pos.y - f.birds[0].y) < 0.6) for (const b of f.birds) { const d = Math.hypot(b.x - e.pos.x, b.z - e.pos.z); if (d < w) { w = d; f.bug = e; } }
        if (near < NEAR) this.lift(f, J, who); else if (f.bug && w < BUG) this.lift(f, f.bug.pos); else if (long.y > 0 && this.until(f.beach) < 3.6 && this.until(f.beach) > -5) this.lift(f, { x: f.beach.x + f.beach.sea.x, z: f.beach.z + f.beach.sea.z });
        else { f.t -= dt; if (f.t < 0) { f.mode = f.mode === 'rest' ? 'feed' : 'rest'; f.t = f.mode === 'rest' ? (22 + 18 * this.random()) / (1 + dawn) : (34 + 26 * this.random()) * (1 + 0.6 * dawn); for (const b of f.birds) if (b.mode !== 'land') b.t = 0.3 + 2.6 * b.own; } if (f.mode === 'feed') this.drift(f, dt); }
      }
      for (const b of f.birds) { this.live(b, f, dt, J); this.settle(b, dt); }
    }
  }
  // the flock works its way along its beach
  drift(f, dt) { const dx = f.aim.x - f.x, dz = f.aim.z - f.z, d = Math.hypot(dx, dz); if (d < 0.03) { const { wet } = f.beach; f.aim = wet[(this.random() * wet.length) | 0]; return; } f.x += dx / d * 0.04 * dt; f.z += dz / d * 0.04 * dt; }

  // --- one bird
  live(b, f, dt, J) {
    const G = this.ground, r = this.random, { to } = b; to.fill(0); if (b.mode !== 'fly' && b.mode !== 'land') b.t -= dt; const wary = f.mode !== 'air' && (f.near < WARY || f.bug);
    if (b.mode === 'alert') { b.vx *= Math.exp(-14 * dt); b.vz *= Math.exp(-14 * dt); b.x += b.vx * dt; b.z += b.vz * dt; to[UP] = b.t > 0.13 ? 1 : 0.2; to[LOW] = b.t < 0.13 ? 1 : 0; to[OPEN] = b.t < 0.07 ? 1 : 0; if (b.t <= 0) { b.mode = 'fly'; b.t = 0; b.x0 = b.x; b.y0 = b.y; b.z0 = b.z; b.beat = 1.3; } return; }
    if (b.mode === 'fly' || b.mode === 'land') return this.fly(b, f, dt);
    if (b.t <= 0 && b.mode !== f.mode && f.mode !== 'air') { b.mode = f.mode; if (f.mode === 'rest') { b.place = f.beach.roost[b.i]; b.t = 0; } }
    if (b.mode === 'rest') {
      const p = b.place, d = Math.hypot(p.x - b.x, p.z - b.z); if (d > 0.012) { b.fast = WALK + 0.14 * smooth(0.1, 0.3, d); this.go(b, p.x, p.z, dt); b.t = -1 - 3 * b.own; return; }
      this.stop(b, dt); if (wary) { to[UP] = 1; b.t = Math.min(b.t, -0.6 - 2 * b.own); to[LEG] = f.near < 0.65 ? 0 : 1; b.yaw += clamp(wrap(Math.atan2(b.x - J.x, b.z - J.z) + 0.9 * (b.own - 0.5) - b.yaw) * 2, -2, 2) * dt * smooth(WARY, 0.6, f.near); return; }
      const since = b.t < 0 ? (b.t += 2 * dt) : 9; if (since < 0) { b.yaw += clamp(wrap(this.wind + (b.own - 0.5) * 0.9 - b.yaw) * 2.5, -2, 2) * dt; to[UP] = 0.3; } else { b.t = 9; to[LEG] = 1; to[SLEEP] = Math.sin(this.t * 0.13 + b.own * 40) > -0.86 ? 1 : 0; } return;
    }
    // at the waves
    b.think -= dt; if (b.think <= 0) { b.think = 0.07 + 0.09 * b.own; this.choose(b, f, J); }
    if (b.fast > 0) { if (this.go(b, b.tx, b.tz, dt) < 0.008) b.fast = 0; to[TIP] = -0.12 * smooth(0.1, 0.4, b.fast); }
    else { this.stop(b, dt); const beat = (this.t * (0.9 + 0.5 * b.own) + b.own * 9) % 1; to[PROBE] = !wary && beat < 0.66 ? 1 : 0; to[TIP] = to[PROBE] * -0.42; to[UP] = wary ? 0.8 : 0; }
    // (and not through one another)
    for (const o of f.birds) if (o !== b) { const dx = b.x - o.x, dz = b.z - o.z, d = Math.hypot(dx, dz); if (d < ROOM) { const a = d > 1e-4 ? 0 : b.own * 9, k = Math.min(1, (ROOM - d) * 14 * dt / (d + 1e-4)); b.x += dx * k + Math.sin(a) * a * 1e-5; b.z += dz * k + Math.cos(a) * a * 1e-5; } }
    if (G.deep(b.x, b.z) > 0.0035) this.hop(b);      // (caught by one after all)
  }
  // a flutter up out of the water by itself, to the nearest sand that is out of its reach
  hop(b) {
    const G = this.ground; let k = G.square(b.x, b.z); for (let i = 0; i < 16 && G.up[k] > 0; i++) { let best = k; for (const o of [1, -1, N, -N, N + 1, N - 1, 1 - N, -1 - N]) if (G.up[k + o] < G.up[best]) best = k + o; if (best === k) break; k = best; }
    const X = (k % N + 0.5) * CELL - HALF, Z = (((k / N) | 0) + 0.5) * CELL - HALF; let room = -1; for (let i = 0; i < 9; i++) { const a = b.own * 9 + i * 2.4, d = 0.006 + 0.007 * i, x = X + Math.cos(a) * d, z = Z + Math.sin(a) * d; if (!G.may(x, z)) continue; const q = Math.min(0.035, ...b.f.birds.map((o) => (o === b ? 9 : Math.hypot((o.mode === 'land' ? o.place.x : o.x) - x, (o.mode === 'land' ? o.place.z : o.z) - z)))) - d * 0.02; if (q > room) { room = q; b.place = { x, z }; } } if (room < 0) b.place = { x: X, z: Z }; this.touchDown(b, clamp(Math.hypot(b.place.x - b.x, b.place.z - b.z) * 2.2, 0.45, 0.9), 0.055); b.beat = 1.3; this.hops++;
  }
  // from here, going as it goes, to a standstill at its `place` in `s` seconds; `over`: how high it goes on the way
  touchDown(b, s, over = 0) { b.mode = 'land'; b.t = 0; b.for = s; b.over = over; b.wait = 0; b.x0 = b.x; b.y0 = b.y; b.z0 = b.z; b.vx0 = b.vx; b.vz0 = b.vz; b.vy0 = Math.min(0, b.vy); }
  // where next: near the edge of the water, never where that will be; by the others, but not too near; not toward what worries it
  choose(b, f, J) {
    const G = this.ground, hurry = G.soon(b.x, b.z, RUN * 0.9, 0, SPARE); let most = -1e9, X = b.x, Z = b.z, still = true; const turn = b.own * 0.8;
    for (let i = 0; i <= (hurry ? 24 : 16); i++) {
      const d = i === 0 ? 0 : i <= 8 ? 0.05 : i <= 16 ? 0.13 : 0.26, a = turn + i * TAU / 8, x = b.x + Math.cos(a) * d, z = b.z + Math.sin(a) * d, may = G.may(x, z); if (i && !may) continue; const s = d / RUN;
      const home = Math.hypot(x - f.x, z - f.z), out = G.land.shore(x, z), k = G.square(x, z); let v = (i ? 0 : 0.05) - (may < 2 ? 1 : 0) - Math.max(0, home - 0.17) * 4 - Math.abs(out) * 2.4; if (G.soon(x, z, RUN * 0.9, s, SPARE) || (i && G.deep((x + b.x) / 2, (z + b.z) / 2, s / 2) > 0)) v -= 3 + 9 * G.up[k] + 300 * Math.max(0, G.deep(x, z, s));
      for (const o of f.birds) if (o !== b) { const q = Math.hypot(o.x + o.vx * s - x, o.z + o.vz * s - z); if (q < 0.045) v -= (0.045 - q) * 16; } const w = Math.hypot(x - J.x, z - J.z); if (w < WARY) v -= (WARY - w) * 5; if (f.bug) { const q = Math.hypot(x - f.bug.pos.x, z - f.bug.pos.z); if (q < WARY) v -= (WARY - q) * 5; }
      if (v > most) { most = v; X = x; Z = z; still = i === 0; }
    }
    if (still) { if (b.fast > 0 && Math.hypot(b.tx - b.x, b.tz - b.z) < 0.02) return; b.fast = 0; } else { b.tx = X; b.tz = Z; b.fast = hurry ? RUN * (0.92 + 0.16 * b.own) : f.near < WARY ? 0.2 : CHASE * (0.75 + 0.5 * b.own); }
  }
  go(b, x, z, dt) { const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz) + 1e-6, v = Math.min(b.fast, d * 16), k = ease(13, dt); b.vx += (dx / d * v - b.vx) * k; b.vz += (dz / d * v - b.vz) * k; b.x += b.vx * dt; b.z += b.vz * dt; const s = Math.hypot(b.vx, b.vz); if (s > 0.02) b.yaw += clamp(wrap(Math.atan2(b.vx, b.vz) - b.yaw) * 15, -14, 14) * dt; return d; }
  stop(b, dt) { const k = Math.exp(-15 * dt); b.vx *= k; b.vz *= k; b.x += b.vx * dt; b.z += b.vz * dt; }

  // in the air: where the leader was `lag` ago, and beside that
  fly(b, f, dt) {
    const G = this.ground, { to, off } = b, { was } = f, n = Math.max(1, f.n), q = clamp(n - 1 + f.air.left / STEP - b.lag / STEP, Math.max(0, n - KEPT + 1), n - 1), i = Math.floor(q), k = q - i, o = (i % KEPT) * 6, p = (Math.min(i + 1, n - 1) % KEPT) * 6, W = (c) => was[o + c] + (was[p + c] - was[o + c]) * k, yaw = was[o + 3] + wrap(was[p + 3] - was[o + 3]) * k, bank = W(4), wob = this.t * 2.3 + b.own * 30; b.t += dt;
    let x = W(0) + Math.cos(yaw) * (off[0] + 0.018 * Math.sin(wob)), z = W(2) - Math.sin(yaw) * (off[0] + 0.018 * Math.sin(wob)), y = W(1) + off[1] + 0.012 * Math.sin(wob * 1.3) - off[0] * Math.sin(bank) * 0.5; const e = b.mode === 'fly' ? smooth(0, 0.85, b.t) : 1; let open_ = 1, wide = 0.8, tuck = smooth(0.12, 0.45, b.t), flare = 0;
    if (e < 1) { x = mix(b.x0, x, e); z = mix(b.z0, z, e); y = mix(b.y0 + 0.07 * smooth(0, 0.4, b.t), y, e); }
    if (b.mode === 'fly' && f.down && b.t > 0.9) { const d = Math.hypot(b.place.x - b.x, b.place.z - b.z); if (d < 0.5 || (b.wait = (b.wait || 0) + dt) > 0.9 + b.lag) this.touchDown(b, clamp(d * 1.9, 0.6, 1.2)); }
    if (b.mode === 'land') {      // in to its own place: from as fast as it flew to a standstill
      const T = b.for, u = Math.min(1, b.t / T), h1 = 2 * u ** 3 - 3 * u * u + 1, h2 = (u ** 3 - 2 * u * u + u) * T, h3 = 1 - h1, { place } = b, ground = G.at(place.x, place.z) + STANDS * b.S; x = h1 * b.x0 + h2 * b.vx0 + h3 * place.x; z = h1 * b.z0 + h2 * b.vz0 + h3 * place.z; y = h1 * b.y0 + h2 * b.vy0 + h3 * ground + b.over * 4 * u * (1 - u); flare = smooth(0.35, 0.8, u); tuck = 1 - smooth(0.4, 0.85, u); wide = 0.8 + 0.3 * flare;
      if (u >= 1) { b.mode = 'feed'; b.t = 0.35 + 0.4 * b.own; b.x = place.x; b.z = place.z; b.vx *= 0.3; b.vz *= 0.3; b.up = 0; b.fast = 0; b.think = 0.5 + b.own * 0.6; to[OPEN] = 1; return; }
    }
    const nx = (x - b.x) / dt, ny = (y - b.y) / dt, nz = (z - b.z) / dt, w = ease(16, dt); if (dt > 0) { b.vx += (nx - b.vx) * w; b.vy += (ny - b.vy) * w; b.vz += (nz - b.vz) * w; } b.x = x; b.z = z; b.y = Math.max(y, G.at(x, z) + 0.4 * b.S);
    const s = Math.hypot(b.vx, b.vz); if (s > 0.05) b.yaw += wrap(Math.atan2(b.vx, b.vz) - b.yaw) * ease(b.mode === 'fly' && b.t < 0.3 ? 9 : 14, dt); b.bank += (bank * e * (b.mode === 'land' ? 1 - flare : 1) - b.bank) * ease(12, dt); b.pitch += (clamp(b.vy * 0.5, -0.4, 0.7) + 0.55 * flare + 0.35 * smooth(0.4, 0, b.t) * (b.mode === 'fly' ? 1 : 0) - b.pitch) * ease(10, dt);
    to[OPEN] = open_; to[TUCK] = tuck; b.wide += (wide * (Math.abs(b.bank) > 0.75 ? 0.4 : 1) - b.wide) * ease(9, dt); b.beat += dt * TAU * (8.6 + 1.6 * b.own + 3 * smooth(0.5, 0, b.t));
  }
  settle(b, dt) {
    const G = this.ground, flying = b.mode === 'fly' || b.mode === 'land', v = flying ? 0 : Math.hypot(b.vx, b.vz), e = 0.014, k = ease(12, dt); if (dt > 0) springs(b, QUICK, dt, flying ? 1.6 : 1);
    b.step += ((v > 0.006 ? clamp(0.3 + v * 1.5, 0.3, 0.95) : 0) - b.step) * ease(v > 0.006 ? 22 : 12, dt); b.go += v * dt * DOWN / (Math.max(b.step, 0.25) * b.S);
    if (flying) { b.gx *= 1 - k; b.gz *= 1 - k; } else { b.gx += ((G.at(b.x + e, b.z) - G.at(b.x - e, b.z)) / (2 * e) - b.gx) * k; b.gz += ((G.at(b.x, b.z + e) - G.at(b.x, b.z - e)) / (2 * e) - b.gz) * k; b.bank *= 1 - ease(12, dt); b.pitch *= 1 - ease(12, dt); b.stand = STANDS - 0.16 * b.v[LOW] - 0.05 * b.v[SLEEP] + 0.012 * Math.sin(b.go * TAU * 2) * Math.min(1, b.step * 2); b.y = Math.max(G.at(b.x, b.z) + b.stand * b.S, b.y - 0.5 * dt); b.vy = 0; b.wide *= 1 - ease(6, dt); }
    b.sea = G.deep(b.x, b.z) + G.at(b.x, b.z); if (!flying && b.mode !== 'alert') b.sea = Math.min(b.sea, G.at(b.x, b.z) + 0.02);
  }
  draw(seen) {
    const E = this.of.rows, w = this.of.wide; let n = 0;
    for (const f of this.flocks) for (const b of f.birds) {
      if (!seen(b.x, b.y, b.z, 0.07)) continue; const o = n++ * w, { v } = b, foot = this.ground.at(b.x, b.z);
      E[o] = b.x; E[o + 1] = b.y; E[o + 2] = b.z; E[o + 3] = b.S; laid(b.gx, b.gz, b.yaw, b.bank, -b.pitch).toArray(E, o + 4); E[o + 8] = b.go % 64; E[o + 9] = b.step; E[o + 10] = clamp(v[TUCK], 0, 1); E[o + 11] = clamp(v[LEG], 0, 1);
      E[o + 12] = v[PROBE]; E[o + 13] = clamp(v[SLEEP], 0, 1); E[o + 14] = v[TIP]; E[o + 15] = clamp(v[OPEN], 0, 1); E[o + 16] = b.own; E[o + 17] = b.beat % TAU; E[o + 18] = b.wide; E[o + 19] = b.stand; E[o + 20] = Math.max(foot, b.y - 0.55 * b.S); E[o + 21] = b.sea; E[o + 22] = v[UP]; E[o + 23] = 0;
      this.marks.shade(b.x, b.z, Math.max(0, b.y - foot), 0.33 * b.S, (0.17 + 0.5 * v[OPEN]) * b.S, 0.9 * smooth(0.4, 0.1, b.y - foot));
    }
    this.of.send(n);
  }
}
