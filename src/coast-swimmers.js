// The Morrowstrand's life in the water. All of it is background: it never helps, never harms, and is never brighter than the surf.
//
//   shoals      slim fish in the deep bay and the lagoon, and a few that go up the creeks and back. A turn starts with one fish and runs through the rest, and each shows its silver as
//               it leans over; where they turn fast the sea-fire is shaken loose. They part round the jelly and close behind it, bolt from a bug, and hang in the kelp's shade
//   rays        lie in the lagoon's sand with an outline and two eyes showing; they go up in a puff of it when the jelly comes near, and lie down again somewhere else
//   the Loosed  small pale jellies that fight nothing any more, out past the breakers. One or two drift in to the mouth of the deep bay, and out again before the jelly is near
//   far out     now and then a very large back comes up, breathes and goes down; at another time a line of seabirds goes by low over the swell
//
// `Life` is what they do, and knows nothing of drawing (the stories ask it alone, on other coasts); `Swimmers` draws it. The sea is drawn as one skin that hides what is under it by how deep
// the bed is, so all this is drawn just after it and works out for itself what the water over it leaves to be seen (`seen`), and wavers with that water's top (`bent`).
// Costs: five draws at most, and nothing allocated a frame.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { bus } from './events.js';
import { juice } from './juice.js';
import { HALF, PLAY, rng, smooth } from './jungle-land.js';
import { SHARED, lit } from './jungle-shader.js';
import { RIPPLE } from './jungle-water.js';
import { SPEED, SWELL, TALL } from './coast-swell.js';
import { SKY } from './coast-horizon.js';
import { upload } from './batch.js';

const TAU = Math.PI * 2, f = (x) => x.toFixed(5), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, k) => a + (b - a) * k, ease = (rate, dt) => 1 - Math.exp(-rate * dt), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const SHOALS = [['kelp', 26], ['kelp', 14], ['quills', 17], ['quills', 11], ['kelp', 6, true], ['quills', 6, true]];      // which water, how many, and whether they go up its creek
const FISH = SHOALS.reduce((n, s) => n + s[1], 0), RAYS = 3, LOOSED = 15, GRAINS = 72, BIRDS = 9;
const WAVE = 0.6;                          // m/s: how fast a turn runs through a shoal
const COVER = 0.015;                       // m: water a fish won't go without
const RAY_BED = 0.056;                     // m: and how deep a ray lies: the long wave draws the sea off by 5 cm first (coast-swell.js)
const BACK = { half: 3.3, over: 2.9, tall: 0.66, pace: 0.6 };      // the far back: half its length, half of how much sea it comes up over, how high, how fast (m, m/s)

// --- what they do ----------------------------------------------------------------------
export class Life {
  // seed: a number; tell(kind, x, y, z, size): something can be heard; shed(x, y, z, sand): a grain comes loose (sand, or a spark)
  constructor(land, swell, seed, tell = () => {}, shed = () => {}) {
    Object.assign(this, { land, swell, seed, tell, shed }); const { sun } = land;
    this.into = Math.atan2(sun.z, sun.x);      // (they hang with their heads to the swell)
    this.places = Object.fromEntries(['kelp', 'quills'].map((kind) => [kind, this.water(land.places.find((p) => p.kind === kind), kind === 'kelp' ? 0.07 : 0.044)]));
    // where the rays lie: apart from each other, in the deepest of the lagoon
    const R = rng(seed * 61 + 5), { spots } = this.places.quills, deep = spots.filter((s) => s.d > RAY_BED); this.beds = [];
    for (let t = 0; t < 900 && deep.length && this.beds.length < 9; t++) { const s = deep[(R() * deep.length) | 0]; if (this.beds.every((b) => Math.hypot(b.x - s.x, b.z - s.z) > (t < 400 ? 0.21 : 0.13))) this.beds.push(s); }
    this.posts = [];                            // [x, z, how wide]: what stands in the lagoon, for the rays to go round (`plants`)
    this.near = []; this.start();
  }
  // a piece of water, up to the bar at its mouth: where it is deep enough to be in (`spots`), its deepest place, and its creek as far up as that is still deep
  water(p, least) {
    const { land } = this, spots = [], c = 0.06; let most = 0;
    for (let x = -p.r * 1.2; x <= p.r * 1.2; x += c) for (let z = -p.r * 1.2; z <= p.r * 1.2; z += c) { const X = p.x + x, Z = p.z + z, d = land.water(X, Z); if (Math.hypot(x, z) < p.r * 1.2 && d > least && Math.max(Math.abs(X), Math.abs(Z)) < PLAY - 0.2) { spots.push({ x: X, z: Z, d }); most = Math.max(most, d); } }
    const low = spots.filter((s) => s.d > most - 0.003), mx = low.reduce((n, s) => n + s.x, 0) / low.length, mz = low.reduce((n, s) => n + s.z, 0) / low.length, hole = low.reduce((a, b) => (Math.hypot(b.x - mx, b.z - mz) < Math.hypot(a.x - mx, a.z - mz) ? b : a));
    const line = land.guts.find((g) => g.to === p.kind).line, dry = line.findIndex(([x, z]) => land.water(x, z) < 0.034), creek = line.slice(0, Math.min(32, dry < 0 ? 32 : dry)).filter((_, i) => i % 4 === 0).map(([x, z]) => ({ x, z }));
    return { kind: p.kind, x: p.x, z: p.z, r: p.r, spots, hole, creek, shade: [] };
  }
  // what the plants turned out to be (coast.js `spots`): kelp is shade, and whatever stands in the lagoon is in a ray's way
  plants(spots) {
    for (const [name, s] of Object.entries(spots)) for (let i = 0; i < s.length; i += 8) {
      const x = s[i], z = s[i + 2], { kelp, quills } = this.places;
      if (/kelp/.test(name) && Math.hypot(x - kelp.x, z - kelp.z) < kelp.r && this.land.water(x, z) > 0.07) kelp.shade.push({ x, z });
      if (Math.hypot(x - quills.x, z - quills.z) < quills.r && this.land.water(x, z) > 0.03) this.posts.push([x, z]);
    }
  }

  // a new night
  start() {
    const R = this.random = rng(this.seed * 97 + 13), B = this.B = (a, b) => a + (b - a) * R(), { land, places } = this;
    this.t = 0; this.slow = 0; this.flick = 5; this.last = null; this.speed = 0; this.shot = [];
    this.shoals = SHOALS.map(([kind, many, creek]) => {
      const place = places[kind], from = creek ? place.hole : place.spots[(R() * place.spots.length) | 0], yaw = B(0, TAU), s = { place, creek: !!creek, x: from.x, z: from.z, gx: from.x, gz: from.z, yaw, fx: from.x, fz: from.z, since: 9, t: B(0, 4), hang: true, home: false, up: false, pace: 0, quick: 0.1, wide: 0.03 * Math.sqrt(many), least: creek ? 0.03 : kind === 'kelp' ? 0.06 : 0.036, list: [] };
      for (let i = 0; i < many; i++) { let x = from.x, z = from.z; for (let q = 0; q < 12; q++) { const a = B(0, TAU), d = s.wide * Math.sqrt(R()), X = from.x + Math.cos(a) * d, Z = from.z + Math.sin(a) * d; if (land.water(X, Z) > s.least) { x = X; z = Z; break; } } s.list.push({ x, z, y: land.at(x, z) + 0.02, vx: 0, vz: 0, yaw: yaw + B(-0.3, 0.3), head: yaw, pitch: 0, roll: 0, bend: 0, beat: B(0, 9), long: (kind === 'kelp' ? 0.044 : 0.036) * B(0.82, 1.18), up: kind === 'kelp' && !creek ? B(0.66, 0.97) : B(0.3, 0.9), own: R(), bolt: 0, bx: 0, bz: 0, flick: 0 }); }
      return s;
    });
    this.fish = this.shoals.flatMap((s) => s.list);
    this.rays = this.beds.slice(0, RAYS).map((b, i) => ({ x: b.x, z: b.z, y: land.at(b.x, b.z), yaw: B(0, TAU), bed: i, lies: true, bury: 1, roll: 0, beat: B(0, 9), stir: 0, pace: 0, t: B(25, 70), wide: B(0.021, 0.025), own: R(), scare: false }));
    this.letGo(R, B); this.back = { wait: B(45, 80), t: -1, blown: false, x: 0, z: 0, yaw: 0 }; this.birds = { wait: B(90, 150), t: -1, x: 0, z: 0, yaw: 0, whole: 1 };
  }
  // the Loosed: all but two keep to the open sea, never on the old cliff's side of it, and apart from each other
  letGo(R, B) {
    const { land } = this, list = this.loosed = [];
    for (let t = 0; t < 900 && list.length < LOOSED - 2; t++) {
      const a = B(0, TAU), r = 4.9 + 8.4 * R() ** 1.5, x = Math.cos(a) * r, z = Math.sin(a) * r, u = x * land.m[0] + z * land.m[1]; if (u > -0.4 || Math.max(Math.abs(x), Math.abs(z)) < 4.9 || list.some((o) => Math.hypot(o.hx - x, o.hz - z) < (t < 500 ? 1.5 : 0.8))) continue;
      list.push({ hx: x, hz: z, x, z, up: 0, yaw: B(0, TAU), size: B(0.042, 0.062), own: R(), p: B(0, TAU), q: B(0, TAU), bay: null, in: 0, show: 1 });
    }
    // those two, small ones (nothing harmless is as big as the smallest bug where the jelly can go), go in and out by the bay's mouth, the way that keeps clearest of the rocks and has most water over the bar
    const { kelp } = this.places, v0 = kelp.x * land.b[0] + kelp.z * land.b[1] > 0 ? 1 : -1, along = kelp.x * land.m[0] + kelp.z * land.m[1], ways = [];
    for (let k = -0.8; k <= 0.8; k += 0.1) for (let h = -0.3; h <= 0.31; h += 0.2) {
      const from = land.put(along + k, 5.3 * v0), to = land.put(along + h, 3.05 * v0); let room = 0.25, bar = 0.06; for (let i = 0; i <= 14; i++) { const x = mix(from[0], to[0], i / 14), z = mix(from[1], to[1], i / 14); for (const q of land.teeth) room = Math.min(room, Math.hypot(x - q.x, z - q.z) - q.r); if (Math.max(Math.abs(x), Math.abs(z)) < HALF - 0.1) bar = Math.min(bar, land.water(x, z)); }
      ways.push({ from, to, room: room + 3 * bar + Math.min(0.1, land.water(...to)), k });
    }
    ways.sort((a, b) => b.room - a.room); const two = [ways[0], ways.find((w) => Math.abs(w.k - ways[0].k) > 0.35) || ways[0]];
    two.forEach((bay, i) => list.push({ hx: 0, hz: 0, x: bay.to[0], z: bay.to[1], up: -0.05, yaw: 0, size: B(0.019, 0.024), own: R(), p: B(0, TAU), q: B(0, TAU), bay, dive: 0, in: i ? 0 : 1, goes: i ? 0 : 1, wait: i ? B(60, 110) : B(30, 60), show: 1 }));
  }

  // w: { P: where the jelly is, bugs, fear(x, z), dawn: 0..1, look: which way the camera looks (an angle) }
  step(dt, w) {
    const { P } = w; this.t += dt; w.low = P.y - Math.max(0, this.land.at(P.x, P.z)) < 0.16;
    if (this.last) { const d = Math.hypot(P.x - this.last.x, P.z - this.last.z); this.speed += ((d > 0.3 ? 0 : d / dt) - this.speed) * ease(8, dt); this.last.x = P.x; this.last.z = P.z; } else this.last = { x: P.x, z: P.z };
    this.long = this.swell.uniforms.uLong.value.y > 0;
    if ((this.slow -= dt) <= 0) { this.slow = 0.1; this.fright(w); }
    for (const s of this.shoals) this.swim(s, dt, w);
    for (const r of this.rays) this.glide(r, dt, w);
    for (const l of this.loosed) this.drift(l, dt, w);
    this.far(dt, w);
  }

  // ten times a second: who has a bug near, or where one has just been
  fright({ bugs, fear }) {
    for (const s of this.shoals) {
      const { near } = this; near.length = 0; for (const e of bugs) if (!e.dead && !e.proxy && e.pos.y < 0.4 && Math.hypot(e.pos.x - s.x, e.pos.z - s.z) < s.wide + 0.7) near.push(e);
      let from = null; for (const g of s.list) {
        if (g.bolt > 0.2) continue; let best = 0.3, e = null; for (const q of near) { const d = Math.hypot(q.pos.x - g.x, q.pos.z - g.z) - q.r; if (d < best) { best = d; e = q; } }
        if (e) { this.bolt(g, g.x - e.pos.x, g.z - e.pos.z); from ||= e.pos; } else if (fear(g.x, g.z) > 0.25) { const d = 0.09, x = fear(g.x - d, g.z) - fear(g.x + d, g.z), z = fear(g.x, g.z - d) - fear(g.x, g.z + d); if (x || z) { this.bolt(g, x, z); from ||= g; } }
      }
      if (from && !s.home) this.flee(s, from.x, from.z);
    }
    for (const r of this.rays) if (r.lies && r.bury > 0.9 && (fear(r.x, r.z) > 0.3 || bugs.some((e) => !e.dead && !e.proxy && e.pos.y < 0.2 && Math.hypot(e.pos.x - r.x, e.pos.z - r.z) < 0.16 + e.r))) r.scare = true;
  }
  bolt(g, x, z) { const l = Math.hypot(x, z) || 1, a = Math.atan2(z / l, x / l) + this.B(-0.5, 0.5); g.bx = Math.cos(a); g.bz = Math.sin(a); g.bolt = this.B(0.4, 0.6); }
  // the shoal makes off, away from (x, z): the turn starts with those nearest that
  flee(s, x, z) { let best = null, most = -9; for (let i = 0; i < 14; i++) { const q = s.place.spots[(this.random() * s.place.spots.length) | 0], m = Math.hypot(q.x - x, q.z - z) - 0.3 * Math.hypot(q.x - s.x, q.z - s.z); if (m > most) { most = m; best = q; } } s.gx = best.x; s.gz = best.z; s.hang = s.up = false; s.t = 7; s.quick = 0.2; this.turn(s, Math.atan2(s.gz - s.z, s.gx - s.x), x, z); }
  // something hit the water at (x, z)
  startle(x, z, r) { for (const s of this.shoals) { if (Math.hypot(s.x - x, s.z - z) > s.wide + r + 0.1) continue; let any = false; for (const g of s.list) if (Math.hypot(g.x - x, g.z - z) < r) { this.bolt(g, g.x - x, g.z - z); any = true; } if (any) this.turn(s, s.yaw + 0.01, x, z); } }
  turn(s, yaw, x, z) { s.yaw = yaw; s.fx = x; s.fz = z; s.since = 0; }
  // where a shoal goes next: about its water, or in under the kelp to hang there; the small ones up their creek and back
  next(s, fear) {
    const { random, B } = this, { spots, shade, creek, hole } = s.place, was = s.hang; s.hang = false; s.quick = B(0.075, 0.125); s.t = B(9, 15);
    if (s.creek && creek.length > 2) { s.up = !s.up; const q = s.up ? creek[creek.length - 1 - ((random() * creek.length * 0.5) | 0)] : hole; s.gx = q.x; s.gz = q.z; s.hang = random() < 0.4; if (s.hang) s.t += 6; return; }
    if (!was && random() < 0.5) { const q = shade.length ? shade[(random() * shade.length) | 0] : spots[(random() * spots.length) | 0]; s.gx = q.x; s.gz = q.z; s.hang = true; s.t = B(12, 22); return; }
    for (let i = 0; i < 12; i++) { const q = spots[(random() * spots.length) | 0], d = Math.hypot(q.x - s.x, q.z - s.z); s.gx = q.x; s.gz = q.z; if (d > 0.35 && d < 1.1 && fear(q.x, q.z) < 0.15) break; }
  }
  // how much water there is over the bed now; and for a fish, no more than there will be when the wave that brought it has gone
  cover(x, z) { return this.swell.level(x, z) - this.land.at(x, z); }
  stays(x, z) { return Math.min(this.cover(x, z), this.land.water(x, z)); }

  swim(s, dt, { P, low, fear }) {
    const { land } = this, L = s.list; let x = 0, z = 0; for (const g of L) { x += g.x; z += g.z; } s.x = x / L.length; s.z = z / L.length; s.t -= dt; s.since += dt;
    // (when the long wave is on its way the sea draws off: they crowd into the deepest there is, until it is over)
    if (this.long !== s.home) { s.home = this.long; if (s.home) { const h = s.place.hole; s.gx = h.x; s.gz = h.z; s.hang = s.up = false; s.quick = 0.26; } s.t = 2; }
    let gx = s.gx - s.x, gz = s.gz - s.z, far = Math.hypot(gx, gz); if (!s.home && (s.t <= 0 || (!s.hang && far < 0.1))) { this.next(s, fear); gx = s.gx - s.x; gz = s.gz - s.z; far = Math.hypot(gx, gz); }
    const still = (s.hang || s.home) && far < 0.13, aim = still ? this.into : Math.atan2(gz, gx);
    if (s.since > 0.9 && Math.abs(wrap(aim - s.yaw)) > (still ? 0.8 : 0.35)) { let first = L[0], most = -9; for (const g of L) { const m = (g.x - s.x) * Math.cos(aim) + (g.z - s.z) * Math.sin(aim); if (m > most) { most = m; first = g; } } this.turn(s, aim, first.x, first.z); }      // (it starts with the one furthest that way)
    s.pace += ((still ? 0.004 : s.quick) - s.pace) * ease(1.6, dt); if (!s.home && s.quick > 0.13) s.quick -= dt * 0.03;
    const room = this.speed > 0.05 ? 0.2 : 0.14;      // (they come nearer to one that stands still)
    for (const g of L) {
      if (g.head !== s.yaw && Math.hypot(g.x - s.fx, g.z - s.fz) < s.since * WAVE + 0.02) g.head = s.yaw;
      const pace = s.pace * (0.8 + 0.4 * g.own); let vx = Math.cos(g.head) * pace, vz = Math.sin(g.head) * pace, quick = 4.5; const cx = s.x - g.x, cz = s.z - g.z, off = Math.hypot(cx, cz) + 1e-5, out = off - s.wide * (0.45 + 0.75 * g.own); if (out > 0) { const k = Math.min(0.24, out * 1.5) / off; vx += cx * k; vz += cz * k; }
      for (const o of L) { const ax = g.x - o.x, az = g.z - o.z, d2 = ax * ax + az * az; if (d2 < 0.00123 && o !== g) { const d = Math.sqrt(d2) + 1e-5, k = 0.085 * (1 - d / 0.035) / d; vx += ax * k; vz += az * k; } }
      const jx = g.x - P.x, jz = g.z - P.z, j = Math.hypot(jx, jz) + 1e-5; if (low && j < room) { const k = (1 - j / room) * 0.75 / j, side = Math.sign(jx * Math.sin(g.head) - jz * Math.cos(g.head)) || 1; vx += jx * k + jz * k * side * 0.35; vz += jz * k - jx * k * side * 0.35; quick = 9; }
      if (g.bolt > 0) { g.bolt -= dt; const k = 0.8 * smooth(-0.05, 0.3, g.bolt); vx += g.bx * k; vz += g.bz * k; quick = 16; }
      const d = land.water(g.x, g.z), deep = this.stays(g.x, g.z), dry = deep < COVER + 0.004; if (d < s.least || dry) { const e = 0.05, a = land.water(g.x + e, g.z) - land.water(g.x - e, g.z), b = land.water(g.x, g.z + e) - land.water(g.x, g.z - e), l = Math.hypot(a, b) + 1e-6, k = dry ? 0.35 : 0.24 * (1 - d / s.least) + 0.03; vx += a / l * k; vz += b / l * k; if (dry) quick = 12; }
      const e = ease(quick, dt); g.vx += (vx - g.vx) * e; g.vz += (vz - g.vz) * e;
      let X = g.x + g.vx * dt, Z = g.z + g.vz * dt; const may = Math.min(deep, COVER); if (this.stays(X, Z) < may) { if (this.stays(X, g.z) >= may) { Z = g.z; g.vz *= -0.3; } else if (this.stays(g.x, Z) >= may) { X = g.x; g.vx *= -0.3; } else { X = g.x; Z = g.z; g.vx *= -0.3; g.vz *= -0.3; } } g.x = X; g.z = Z;
      // how high in the water: its own place in it, and down when it is frightened; up to touch the top when it flicks
      const bed = land.at(X, Z), top = this.swell.level(X, Z), want = g.flick > 0 ? top - 0.004 : bed + 0.006 + Math.max(0, top - bed - 0.02) * g.up * (g.bolt > 0 ? 0.6 : 1), was = g.y; g.flick -= dt; g.y = clamp(g.y + (want - g.y) * ease(g.flick > 0 ? 14 : 4, dt), Math.min(bed + 0.005, top - 0.007), top - (g.flick > 0 ? 0.003 : 0.007));
      // it goes where it looks; leaning over as it turns, which shows its side
      const v = Math.hypot(g.vx, g.vz), to = v > 0.014 ? Math.atan2(g.vz, g.vx) : g.head, by = clamp(wrap(to - g.yaw) * ease(v > 0.014 ? 13 : 2.5, dt), -12 * dt, 12 * dt), rate = by / dt; g.yaw = wrap(g.yaw + by); g.roll += (clamp(rate * 0.2, -1.35, 1.35) + (g.flick > 0 ? 1.1 : 0) - g.roll) * ease(Math.abs(rate) > 2 ? 14 : 5, dt); g.bend += (clamp(rate * 0.11, -1, 1) - g.bend) * ease(12, dt); g.pitch += (clamp((g.y - was) / dt / (v + 0.06), -0.6, 0.6) - g.pitch) * ease(5, dt); g.beat += dt * (3.5 + 75 * v);
      if (Math.abs(rate) > 4.5 && this.random() < dt * 5) this.shed(g.x, g.y, g.z, 0);
    }
    if (s === this.shoals[0] && (this.flick -= dt) <= 0) this.touch(P);
  }
  // one of them near enough to be heard turns over at the top of the water
  touch(P) { const s = this.shoals[(this.random() * this.shoals.length) | 0]; if (s.home || Math.hypot(s.x - P.x, s.z - P.z) > 2.4) { this.flick = 1.5; return; } this.flick = this.B(5, 12); const g = s.list[(this.random() * s.list.length) | 0]; g.flick = 0.4; this.tell('fish-flick', g.x, this.swell.level(g.x, g.z), g.z, 0.2 + 0.3 * g.own); }

  // a ray, lying or on its way
  glide(r, dt, { P, low }) {
    const { land } = this, jx = r.x - P.x, jz = r.z - P.z, j = Math.hypot(jx, jz) + 1e-5; r.t -= dt; r.stir = Math.max(0, r.stir - dt * 0.8);
    if (r.lies) { r.bury = Math.min(1, r.bury + dt / 1.7); r.roll *= 1 - ease(5, dt); r.pace = 0; if (!this.long && r.bury > 0.6 && ((low && j < 0.24) || r.scare || r.t <= 0)) this.lift(r, P); } else {
      const b = this.beds[r.bed], gx = b.x - r.x, gz = b.z - r.z, d = Math.hypot(gx, gz); r.bury = Math.max(0, r.bury - dt / 0.45);
      let ax = gx / (d + 1e-5), az = gz / (d + 1e-5); if (d > 0.1) { if (j < 0.26) { const k = (1 - j / 0.26) * 2.2 / j; ax += jx * k; az += jz * k; } for (const [x, z] of this.posts) { const X = r.x - x, Z = r.z - z, q = X * X + Z * Z; if (q < 0.0064) { const l = Math.sqrt(q) + 1e-5, k = (1 - l / 0.08) * 1.1 / l; ax += X * k; az += Z * k; } } }
      const turn = wrap(Math.atan2(az, ax) - r.yaw), by = clamp(turn * ease(4, dt), -3 * dt, 3 * dt); r.yaw = wrap(r.yaw + by); r.roll += (clamp(by / dt * 0.3, -0.6, 0.6) + 0.14 * Math.sin(r.beat * 0.23) - r.roll) * ease(4, dt);
      const want = Math.min(0.22, 0.03 + d * 1.5) * (0.25 + 0.75 * Math.max(0, Math.cos(turn))); r.pace += (want - r.pace) * ease(3, dt); const X = r.x + Math.cos(r.yaw) * r.pace * dt, Z = r.z + Math.sin(r.yaw) * r.pace * dt;
      if (land.water(X, Z) > 0.045 || land.water(X, Z) > land.water(r.x, r.z)) { r.x = X; r.z = Z; } else r.yaw = wrap(r.yaw + 2.4 * dt * (Math.sin(turn) < 0 ? -1 : 1));
      if (d < 0.018 || (r.t <= 0 && land.water(r.x, r.z) > RAY_BED)) { r.lies = true; r.t = this.B(40, 95); r.scare = false; r.stir = 1; for (let i = 0; i < 5; i++) this.puff(r, 0.6); }
    }
    const bed = land.at(r.x, r.z), top = this.swell.level(r.x, r.z); r.y = Math.min(bed + mix(0.014, 0.0015, smooth(0, 1, r.bury)), Math.max(bed + 0.0015, top - 0.009)); r.beat += dt * (r.lies ? 26 * r.stir * smooth(1, 0.7, r.bury) : 4.5 + 42 * r.pace);
  }
  puff(r, hard) { const a = this.B(0, TAU), d = r.wide * this.B(0.5, 1); this.shed(r.x + Math.cos(a) * d, r.y + 0.004, r.z + Math.sin(a) * d, hard * this.B(0.7, 1.2), Math.cos(a), Math.sin(a)); }
  // up it goes, to the best of the free beds: far from the jelly, and with nothing in the way
  lift(r, P) {
    const { beds, posts } = this; let best = -1, most = -99;
    for (let i = 0; i < beds.length; i++) {
      const b = beds[i], dx = b.x - r.x, dz = b.z - r.z, l = Math.hypot(dx, dz); if (l < 0.16 || this.rays.some((o) => o.bed === i)) continue; let clear = 0.08; for (const [x, z] of posts) { const u = clamp(((x - r.x) * dx + (z - r.z) * dz) / (l * l), 0, 1); clear = Math.min(clear, Math.hypot(r.x + dx * u - x, r.z + dz * u - z)); }
      const u = clamp(((P.x - r.x) * dx + (P.z - r.z) * dz) / (l * l), 0, 1), m = Math.min(0.8, Math.hypot(b.x - P.x, b.z - P.z)) + 1.5 * Math.min(0.2, Math.hypot(r.x + dx * u - P.x, r.z + dz * u - P.z)) + 4 * clear + 0.15 * this.random(); if (m > most) { most = m; best = i; }
    }
    if (best < 0) { r.t = 5; return; } r.bed = best; r.lies = false; r.scare = false; r.t = 9; r.pace = 0.1; r.stir = 1; for (let i = 0; i < 11; i++) this.puff(r, 1); this.tell('ray-lift', r.x, r.y, r.z, 0.5);
  }

  drift(l, dt, { P, dawn }) {
    const t = this.t, x0 = l.x, z0 = l.z; l.up = -0.055 + 0.044 * Math.sin(t * (0.13 + 0.05 * l.own) + l.p) + 0.014 * Math.sin(t * 0.31 + l.q);
    if (!l.bay) {
      const k = 1 - 0.15 * dawn; let x = (l.hx + 0.5 * Math.sin(t * 0.023 + l.p) + 0.2 * Math.sin(t * 0.061 + l.q)) * k, z = (l.hz + 0.5 * Math.cos(t * 0.019 + l.q) + 0.2 * Math.sin(t * 0.053 + l.p)) * k; const m = Math.max(Math.abs(x), Math.abs(z)); if (m < 4.72) { x *= 4.72 / m; z *= 4.72 / m; } l.x = x; l.z = z;
    } else {      // in by the bay's mouth, a while there, and out; when the jelly comes it goes down and dims to nothing, and is next seen outside
      const { from, to } = l.bay, d = Math.hypot(P.x - l.x, P.z - l.z), shy = smooth(2.1, 1.4, d); l.wait -= dt; if (l.wait <= 0 && (l.goes ? l.in >= 1 : l.in <= 0)) { l.goes = 1 - l.goes; l.wait = this.B(30, 70); } if (Math.hypot(P.x - to[0], P.z - to[1]) < 1.7) { l.goes = 0; l.wait = Math.max(l.wait, 12); }
      l.in = clamp(l.in + dt * (l.goes ? 0.017 : -0.017), 0, 1); l.dive += (shy - l.dive) * ease(2.5, dt); if (l.dive > 0.96 || d < 0.6) l.in = 0;      // (the last: the jelly was put down beside it)
      const k = smooth(0, 1, l.in); l.x = mix(from[0], to[0], k) + 0.07 * Math.sin(t * 0.05 + l.p); l.z = mix(from[1], to[1], k) + 0.07 * Math.sin(t * 0.043 + l.q); l.up -= 0.07 * l.dive; l.show = 1 - l.dive;
      if (Math.max(Math.abs(l.x), Math.abs(l.z)) < HALF) l.up = Math.max(l.up, 0.02 - this.cover(l.x, l.z));      // (over the bar there is little water: it rides up)
    }
    if (Math.hypot(l.x - x0, l.z - z0) < 0.1 && l.x !== x0) l.yaw += wrap(Math.atan2(l.z - z0, l.x - x0) - l.yaw) * ease(0.4, dt);
  }

  // the back and the birds: never both, and only while someone looks out to sea (or it has waited long enough)
  far(dt, { look }) {
    const { back, birds, B, random } = this, { sun } = this.land, light = Math.atan2(sun.z, sun.x), turned = wrap(look - light), seaward = Math.abs(turned) < 1.15;
    const due = (e) => { if (birds.t >= 0 || back.t >= 0 || this.long) return false; e.wait -= dt; return e.wait <= 0 && (seaward || e.wait < -45); };
    if (back.t >= 0) {
      const at = back.t * BACK.pace - BACK.half - BACK.over; back.t += dt; if (!back.blown && at > -0.75 * BACK.half - 0.4) { back.blown = true; back.puffed = 0; this.tell('far-blow', back.x, 0.5, back.z, 1); } if (back.blown) back.puffed += dt;
      if (at > BACK.half + BACK.over + 0.3) { back.t = -1; back.wait = B(...this.often || [90, 150]); birds.wait = Math.max(birds.wait, 20); }
    } else if (due(back)) { const a = light + clamp(turned + B(-0.25, 0.25), -0.85, 0.85), r = B(23, 29); Object.assign(back, { t: 0, blown: false, puffed: -1, x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: a + (random() < 0.5 ? 1 : -1) * (Math.PI / 2 + B(-0.35, 0.35)) }); }
    if (birds.t >= 0) { birds.t += dt; if (birds.t > birds.whole) { birds.t = -1; birds.wait = B(110, 190); back.wait = Math.max(back.wait, 20); } } else if (due(birds)) { const a = light + clamp(turned * 0.6 + B(-0.2, 0.2), -0.6, 0.6), r = B(14, 19); Object.assign(birds, { t: 0, whole: 66 / 3.1, x: Math.cos(a) * r, z: Math.sin(a) * r, yaw: a + (random() < 0.5 ? 1 : -1) * (Math.PI / 2 + B(-0.12, 0.12)) }); }
  }
}

// --- how they are drawn ----------------------------------------------------------------
const BOTH = /* glsl */`
#include <common>
${SHARED}${SKY}${SWELL}${RIPPLE}
uniform vec4 uSeaLook, uSwimLook;      // uSwimLook: how bright the sparks are, the Loosed's light, a fish's silver, how dark a shadow
varying vec3 vW; varying float vTop;   // where it is, and how high the sea stands over it
`;
const VERTEX = /* glsl */`
#include <logdepthbuf_pars_vertex>
uniform sampler2D uLand; uniform vec2 uWay; uniform float uFrom;
// how high the sea stands: the near sea's, and past the land's edge the ocean's (coast-sea.js draws both so)
float topAt(vec2 p) { float o = max(abs(p.x), abs(p.y)); if (o < ${f(HALF - 0.04)}) return seaAt(swellAt(p)); float T = (dot(p, uWay) + uFrom) / ${f(SPEED)} + 1.6 * (texture2D(uNoise, p * 0.07).r - 0.5) * smoothstep(4.4, 5.4, o); return seaAt(vec4(T, ${f(TALL)}, 0.0, -1.0)) * smoothstep(9.0, 5.0, o) - 0.004; }
// the light from under water bends where it comes out, by how the water's top is tilted there: what is under it wavers, more the deeper it is
vec3 bent(vec3 w) {
  float d = clamp(vTop - w.y, 0.0, 0.16); vec3 e = cameraPosition - w; vec2 s = w.xz + e.xz / max(e.y, 0.2 * length(e)) * d;
  vec2 tilt = rippleAt(s).xy * 0.5 + (texture2D(uNoise, s * 1.9 - uT * vec2(0.031, -0.024)).ra - 0.5) * 1.1 + (texture2D(uNoise, s * 3.7 + uT * vec2(0.05, 0.037)).ar - 0.5) * 0.5; w.xz += tilt * d * 0.36; return w;
}
// (close: so much nearer the eye than it is, for what hides it only, so that what lies on the bed is not half in it)
void put(vec3 w, float close) {
  vW = w; vec3 e = cameraPosition - w; vec4 mvPosition = viewMatrix * vec4(w + e * min(0.5, close / length(e)), 1.0); gl_Position = projectionMatrix * mvPosition;
  #include <logdepthbuf_vertex>
}
vec3 turned(vec3 p, float a) { float s = sin(a), c = cos(a); p.xz = mat2(c, s, -s, c) * p.xz; return p; }
`;
const FRAGMENT = /* glsl */`
#include <logdepthbuf_pars_fragment>
// how much of what is at w gets here: the water over it takes some (red first), and where its top throws the sky back less comes out
vec3 seen(vec3 w, vec3 v) {
  float d = max(0.0, vTop - w.y), look = max(0.2, abs(v.y)); vec2 s = w.xz + v.xz / look * d, tilt = (texture2D(uNoise, s * 0.83 + uT * vec2(0.021, 0.013)).ga - 0.5) * 0.3 + (texture2D(uNoise, s * 2.7 - uT * vec2(0.031, -0.024)).gb - 0.5) * 0.3 - rippleAt(s).xy * 0.42;
  return exp(-d / look * uSeaLook.x * vec3(2.1, 1.0, 0.82)) * (1.0 - 0.97 * pow(1.0 - clamp(dot(normalize(vec3(tilt.x, 1.0, tilt.y)), v), 0.0, 1.0), 4.6));
}
vec3 lightAt(vec3 n) { vec3 j = uJ + vec3(0.0, 0.06, 0.0) - vW; float d = dot(j, j); return mix(uUnder, uSky, n.y * 0.5 + 0.5) * uNight + uMoon * max(0.0, dot(n, uMoonDir)) * 0.7 + uJellyColor * uJellyLight * 1.3 / (d + uJellySoft.x + 0.004) * (0.35 + 0.65 * max(0.0, dot(j / sqrt(d + 1e-6), n))); }
float airAt(float far) { return 1.0 - (1.0 - hazeAt(min(far, 4.5))) * exp(-max(0.0, far - 4.5) * 0.028); }      // (as the ocean has it)
// lay it over what is drawn: its colour, how much of it is seen, how solid it is. glows: it only adds its light
void lay(vec3 col, float solid, float far, float glows) {
  float air = airAt(far); gl_FragColor = vec4(mix(col, hazeOf(vW - cameraPosition), air * (1.0 - glows)), 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * solid * mix(1.0, 1.0 - air, glows), solid * (1.0 - glows));
}
void under(vec3 col, vec3 v, float far, float solid) { vec3 k = seen(vW, v); float a = dot(k, vec3(0.2, 0.45, 0.35)), fog = clamp(mistAt(vW, 0.0, texture2D(uGlowMap, onMap(vW.xz)).a), 0.0, 1.0); lay(col * k / (a + 1e-4), a * solid * (1.0 - 0.6 * fog), far, 0.0); }
`;

// a fish. aAt: where, how long · aGo: which way, up or down, how far over it leans, how its tail beats · aHow: how it bends, a number of its own
const FISH_VERTEX = /* glsl */`${BOTH}${VERTEX}
attribute vec4 aAt, aGo; attribute vec2 aHow; attribute vec2 aPart;      // aPart: how much it beats; 1: its shadow
varying vec3 vN; varying vec4 vLook;
void main() {
  float far = distance(aAt.xyz, cameraPosition), long_ = aAt.w * smoothstep(4.7, 3.9, far); vec3 p = position, n = normal; vTop = topAt(aAt.xz);
  p.z += aPart.x * (0.06 * sin(aGo.w - p.x * 5.5) + 0.018 * sin(aGo.w)) - aHow.x * p.x * p.x * 0.45; vLook = vec4(0.0, aHow.y, aPart.y, smoothstep(0.06, 0.13, -texture2D(uLand, onMap(aAt.xz)).r));
  if (aPart.y > 0.5) {      // (its shadow: on the bed under it, softer the higher it swims, and a little to the side away from the light)
    float bed = texture2D(uLand, onMap(aAt.xz)).r, up = max(0.0, aAt.y - bed); vLook.x = normal.x; p = turned(p * vec3(1.0, 0.0, 1.0 + up * 26.0), aGo.x) * long_; vec2 at = aAt.xz - uMoonDir.xz * up * 0.7; vec3 w = vec3(at.x + p.x, 0.0, at.y + p.z); w.y = texture2D(uLand, onMap(w.xz)).r + 0.002; vLook.y = 1.0 / (1.0 + up * 22.0); vN = vec3(0.0, 1.0, 0.0); put(bent(w), 0.012); return;
  }
  vLook.x = smoothstep(0.55, -0.1, n.y);                                    // how much of its side this is
  float s = sin(aGo.z), c = cos(aGo.z); p.yz = mat2(c, s, -s, c) * p.yz; n.yz = mat2(c, s, -s, c) * n.yz; s = sin(aGo.y); c = cos(aGo.y); p.xy = mat2(c, s, -s, c) * p.xy; n.xy = mat2(c, s, -s, c) * n.xy;
  vN = turned(n, aGo.x); put(bent(aAt.xyz + turned(p, aGo.x) * long_), 0.004);
}`;
const FISH_FRAGMENT = /* glsl */`${BOTH}${FRAGMENT}
uniform vec3 uFishBack, uFishSide; varying vec3 vN; varying vec4 vLook;
void main() {
  #include <logdepthbuf_fragment>
  vec3 e = cameraPosition - vW; float far = length(e); vec3 v = e / far;
  if (vLook.z > 0.5) { under(vec3(0.0), v, far, uSwimLook.w * vLook.x * vLook.x * vLook.y); return; }
  vec3 n = normalize(vN), L = lightAt(n), r = reflect(-v, n); float side = vLook.x;
  // a dark back, but over the deep, which is darker, the blue of the light coming down on it; and a side that is all small mirrors, and shows whatever light is that way
  vec3 col = mix(uFishBack, uFishSide * vec3(0.3, 0.42, 0.5), vLook.w) * (0.7 + 0.6 * vLook.y) * L * (1.0 - side) + uFishSide * side * uSwimLook.z * (L * 0.5 + 0.55 * mix(hazeOf(r), uAirHigh, 0.6 * max(0.0, r.y)) + uMoon * 0.5 * pow(max(0.0, dot(r, uMoonDir)), 6.0));
  under(col, v, far, 0.94);
}`;

// a ray. aAt: where, how wide (half) · aGo: which way, how far over it leans, how its wings beat, how deep it is buried · aHow: how high off the bed, a number of its own
const RAY_VERTEX = /* glsl */`${BOTH}${VERTEX}
attribute vec4 aAt, aGo; attribute vec2 aHow; attribute vec3 aPart;      // aPart: how far out on it (0 its middle, 1 its edge), what of it (0 its body, 1 its shadow, 2 its tail, 3 an eye), and which way round
varying vec4 vRay; varying vec3 vOn; varying vec3 vN;
void main() {
  vec3 p = position; float bury = aGo.w, own = aHow.y, up = aHow.x, wing = abs(p.z), tail = step(1.5, aPart.y) * step(aPart.y, 2.5); vTop = topAt(aAt.xz); vRay = vec4(aPart.x, aPart.y, bury, own); vOn = p;
  // its edge goes in a slow wave from front to back, more toward the tips
  float beat = sin(aGo.z + p.x * 2.4), lift = 0.34 * wing * wing * beat * (1.0 - bury) - 0.05 * wing * bury; p.z += tail * 0.1 * p.x * sin(aGo.z * 0.5 + p.x * 1.6);
  if (aPart.y > 0.5 && aPart.y < 1.5) { vec3 q = turned(vec3(p.x * 1.04, 0.0, p.z * (1.04 - 0.25 * abs(aGo.y))), aGo.x) * aAt.w; vec2 at = aAt.xz + q.xz - uMoonDir.xz * up * 1.1; vN = vec3(0.0, 1.0, 0.0); put(bent(vec3(at.x, texture2D(uLand, onMap(at)).r + 0.002, at.y)), 0.014); return; }
  float s = sin(aGo.y), c = cos(aGo.y); vec3 q = vec3(p.x, p.y + lift, p.z); q.yz = mat2(c, s, -s, c) * q.yz; q = turned(q, aGo.x) * aAt.w;
  vec3 n = turned(normalize(vec3(normal.x, normal.y, normal.z - 0.68 * p.z * beat)), aGo.x); vN = n;
  vec2 at = aAt.xz + q.xz; float bed = texture2D(uLand, onMap(at)).r, lies = bed + q.y * 0.55 + 0.001; vec3 w = vec3(at.x, mix(max(aAt.y + q.y, bed + 0.003), lies, bury), at.y); put(bent(w), 0.012);
}`;
const RAY_FRAGMENT = /* glsl */`${BOTH}${FRAGMENT}
uniform vec3 uRay, uSandA; varying vec4 vRay; varying vec3 vOn; varying vec3 vN;
void main() {
  #include <logdepthbuf_fragment>
  vec3 e = cameraPosition - vW; float far = length(e), rim = vRay.x, bury = vRay.z; vec3 v = e / far;
  if (vRay.y > 0.5 && vRay.y < 1.5) { under(vec3(0.0), v, far, uSwimLook.w * 1.5 * smoothstep(1.0, 0.45, rim) * (1.0 - bury)); return; }
  vec2 own = vec2(vRay.w * 7.0, vRay.w * 3.0); vec4 a = texture2D(uNoise, vOn.xz * 0.21 + own), b = texture2D(uNoise, vOn.xz * 0.83 - own); vec3 L = lightAt(normalize(vN));
  // the colours of the sand it lies in: clouded, freckled pale, paler along its edge, a ridge down its back
  vec3 col = uRay * (0.62 + 0.75 * a.g + 0.35 * (b.g - 0.5)); col = mix(col, uSandA * 1.5, 0.5 * smoothstep(0.6, 0.72, b.b * 0.6 + b.r * 0.4)); col *= 1.0 - 0.3 * smoothstep(0.05, 0.0, abs(vOn.z)) * step(rim, 0.9); col = mix(col, uSandA * 1.25, 0.45 * smoothstep(0.86, 0.98, rim));
  float edge = smoothstep(1.0, 0.95, rim), solid = 0.96 * edge;
  // buried: the sand over it lies a little proud along its edge, light on one side and dark on the other, broken where it has run together; and its eyes are out
  float line = smoothstep(0.5, 0.86, rim) * smoothstep(1.0, 0.86, rim) * smoothstep(0.34, 0.56, a.r * 0.6 + b.g * 0.5), hump = dot(normalize(vN).xz, uMoonDir.xz);
  if (vRay.y > 2.5) { col = vec3(0.012); solid = 0.95; } else if (vRay.y > 1.5) solid *= 1.0 - 0.9 * bury; else { col = mix(col, uSandA * mix(0.05, 2.0, smoothstep(-0.3, 0.3, hump)), bury * line); solid = mix(solid, 0.95 * line + 0.25 * smoothstep(1.0, 0.7, rim) * a.g, bury); }
  under(col * L, v, far, solid);
}`;

// a grain: a spark of sea-fire, or sand hanging in the water. aAt: where, how big · aHow: how much of it there is, 1 if it is sand, a number of its own
const GRAIN_VERTEX = /* glsl */`${BOTH}${VERTEX}
attribute vec4 aAt; attribute vec3 aHow; varying vec2 vOn; varying vec3 vHow;
void main() { vOn = position.xy; vHow = aHow; vTop = max(topAt(aAt.xz), aAt.y); vec3 x = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), w = bent(aAt.xyz); float flat_ = aHow.y * 0.45; put(w + (x * position.x + y * position.y * (1.0 - flat_)) * aAt.w, 0.02 + 0.6 * aAt.w); vW = w; }`;
const GRAIN_FRAGMENT = /* glsl */`${BOTH}${FRAGMENT}
uniform vec3 uFire, uSandB; varying vec2 vOn; varying vec3 vHow;
void main() {
  #include <logdepthbuf_fragment>
  float r = length(vOn); if (r > 1.0) discard; vec3 e = cameraPosition - vW; float far = length(e); vec3 v = e / far;
  if (vHow.y > 0.5) { vec4 a = texture2D(uNoise, vOn * 0.11 + vHow.z * 7.0); under(uSandB * 0.75 * lightAt(vec3(0.0, 1.0, 0.0)), v, far, vHow.x * smoothstep(1.0, 0.1, r + 0.9 * (a.g - 0.5)) * 0.5); return; }
  vec3 k = seen(vW, v); lay(uFire * k * uEmit * uSwimLook.x * vHow.x * (smoothstep(0.42, 0.1, r) + 0.22 * (1.0 - r) * (1.0 - r)), 1.0, far, 1.0);
}`;

// one of the Loosed. aAt: where, how high over the sea's top (its middle), how big · aGo: which way, how much of it there is, a number of its own
const LOOSED_VERTEX = /* glsl */`${BOTH}${VERTEX}
attribute vec4 aAt; attribute vec3 aGo; attribute vec3 aPart;      // aPart: what of it (0 its bell, 1 an arm, 2 its light on the water), how far down that, which way round
varying vec3 vN; varying vec4 vHow; varying vec2 vOn;
void main() {
  float own = aGo.z, kind = aPart.x, u = aPart.y, beat = fract(uT / (4.6 + 2.4 * own) + own), draw = smoothstep(0.0, 0.13, beat) * (1.0 - smoothstep(0.13, 0.72, beat)); vec3 p = position; vec2 at = aAt.xz; vTop = topAt(at); vOn = p.xz; vHow = vec4(kind, u, aGo.y, draw);
  if (kind > 1.5) { p = vec3(p.x, 0.0, p.z) * aAt.w * 4.4; vHow.y = max(0.0, -aAt.y); vN = vec3(0.0, 1.0, 0.0); vec3 w = vec3(at.x + p.x, vTop + 0.002, at.y + p.z); put(w, 0.05); return; }
  vec3 n = normal;
  if (kind > 0.5) { float a = aPart.z * 6.2832, sway = uT * 0.55 + own * 9.0 + aPart.z * 5.0 - u * 2.6; p = vec3(cos(a) * 0.5, -0.12 - 1.75 * u * (0.7 + 0.3 * fract(aPart.z * 7.3 + own)), sin(a) * 0.5) + vec3(-sin(a), 0.0, cos(a)) * position.x * 0.07 * (1.0 - 0.7 * u) + vec3(sin(sway), 0.0, cos(sway * 0.8)) * 0.2 * u; p.x -= 0.8 * u * u; p.xz *= 1.0 - 0.2 * draw * (1.0 - u); n = vec3(0.0, 1.0, 0.0); }
  else { p.xz *= 1.0 - 0.24 * draw * u; p.y += 0.12 * draw * (1.0 - u) - 0.05 * u * sin(aPart.z * 6.2832 * 7.0); }
  float lean = 0.28 + 0.14 * sin(uT * 0.21 + own * 20.0), s = sin(-lean), c = cos(-lean); p.xy = mat2(c, s, -s, c) * p.xy; n.xy = mat2(c, s, -s, c) * n.xy; vN = turned(n, aGo.x); p = turned(p, aGo.x) * aAt.w;
  put(vec3(at.x, vTop + aAt.y, at.y) + p, 0.0);
}`;
const LOOSED_FRAGMENT = /* glsl */`${BOTH}${FRAGMENT}
uniform vec3 uLoosed; varying vec3 vN; varying vec4 vHow; varying vec2 vOn;
void main() {
  #include <logdepthbuf_fragment>
  vec3 e = cameraPosition - vW; float far = length(e), come = 0.75 + 0.45 * uDawn; vec3 v = e / far;
  // its light in the water round it: broken up by the water's top, and less of it the deeper it is (and more of it far off, where the sky on the water would drown it)
  if (vHow.x > 1.5) { float r = length(vOn), w = texture2D(uNoise, vW.xz * 2.1 + uT * vec2(0.03, 0.02)).g * 0.6 + texture2D(uNoise, vW.xz * 5.3 - uT * 0.04).b * 0.4; if (r > 1.0) discard; lay(uLoosed * vec3(0.5, 0.8, 1.0) * uSwimLook.y * come * (0.55 + 0.45 * vHow.w) * vHow.z * exp(-vHow.y * 6.0) * (1.0 + 0.9 * smoothstep(2.5, 6.0, far)) * pow(1.0 - r, 2.2) * smoothstep(0.3, 0.68, w + 0.2 * (1.0 - r)), 0.6, far, 1.0); return; }
  vec3 n = normalize(vN); if (dot(n, v) < 0.0) n = -n; float rim = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.2), out_ = smoothstep(-0.004, 0.005, vW.y - vTop + 0.006 * (texture2D(uNoise, vW.xz * 9.0).b - 0.5)), bell = 1.0 - step(0.5, vHow.x);
  // (the four rings a moon jelly has in it, as the ones in the Well: coast-well.js)
  vec2 four = abs(vec2(vOn.x + vOn.y, vOn.x - vOn.y)) * 0.7071; float rings = bell * smoothstep(0.1, 0.0, abs(length((four.x > four.y ? vec2(four.x - 0.36, four.y) : vec2(four.y - 0.36, four.x)) * vec2(1.0, 0.8)) - 0.17)), thin = mix(0.35 * (1.0 - vHow.y), 0.26 + 0.5 * rim + 0.2 * rings, bell);
  vec3 col = uLoosed * (lightAt(n) * 0.5 + uSwimLook.y * come * (0.12 + 0.2 * rim + 0.22 * rings + 0.24 * vHow.w * (1.0 - vHow.y))); vec3 k = seen(vW, v); float a = mix(dot(k, vec3(0.2, 0.45, 0.35)), 1.0, out_);
  lay(mix(col * k / (a + 1e-3), col, out_), a * thin * vHow.z, far, 0.0);
}`;

// far out. uBack: where it comes up (x, z), which way it goes, how far along that its middle is · uBlow: s since it breathed (under 0: not yet), and where it did, along its way · uBirds: the middle of
// their way (x, z), which way, how far along it the first is · uSpan: how far through it they are, 0..1
const FAR_VERTEX = /* glsl */`${BOTH}${VERTEX}
uniform vec4 uBack, uBirds; uniform vec2 uBlow; uniform float uSpan; attribute vec3 aPart;      // what it is (0 a back, 1 its breath, 2 a bird), how far along it, which one
varying vec3 vN; varying vec4 vHow; varying vec2 vOn;
void main() {
  float kind = aPart.x, u = aPart.y; vec3 p = position; vTop = 0.0; vOn = p.xy; vN = normal; vHow = vec4(kind, 1.0, 0.0, aPart.z); vec2 way = vec2(cos(uBack.z), sin(uBack.z));
  if (kind < 0.5) {      // it goes over in an arch, head first: each part of it comes up where the last did; but its two ends stay under
    float X = uBack.w + u * ${f(BACK.half)}, o = X / ${f(BACK.over)}, y = ${f(BACK.tall)} * (1.0 - o * o - 1.05 * u * u), down = -2.0 * ${f(BACK.tall)} * (o / ${f(BACK.over)} + 1.05 * u / ${f(BACK.half)}); vec2 t = normalize(vec2(1.0, down));
    vec3 w = vec3(X, y, 0.0) + vec3(-t.y, t.x, 0.0) * p.y; vN = vec3(-t.y * normal.y, t.x * normal.y, normal.z); if (uBack.w > 90.0) w.y = -50.0;
    vec3 q = vec3(w.x * way.x - p.z * way.y, w.y, w.x * way.y + p.z * way.x); vN = vec3(vN.x * way.x - vN.z * way.y, vN.y, vN.x * way.y + vN.z * way.x); put(vec3(uBack.x, 0.0, uBack.y) + q, 0.0); return;
  }
  if (kind < 1.5) {      // the breath: a few soft pieces, thrown up quickly, that hang and go off with the wind
    float i = aPart.z, t = uBlow.x - 0.55 * i; vHow.y = t <= 0.0 ? 0.0 : smoothstep(0.0, 0.5, t) * smoothstep(9.5, 2.5, t); vHow.z = i; float go = 1.0 - exp(-max(0.0, t) * 1.5), wide = 0.3 + 0.75 * go + 0.09 * max(0.0, t);
    vec3 at = vec3(uBack.x + way.x * uBlow.y, 0.55 + go * (0.35 + 1.15 * i) - 0.05 * max(0.0, t), uBack.y + way.y * uBlow.y) + vec3(uCloud.x, 0.0, uCloud.y) * (0.16 * max(0.0, t) + 0.5 * go * i) + vec3(way.x, 0.0, way.y) * (fract(i * 5.7) - 0.5) * 0.8 * go, x = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); put(at + (x * p.x + vec3(0.0, 1.0, 0.0) * p.y * 0.85) * wide * step(0.001, vHow.y), 0.0); return;
  }
  // a bird: long narrow wings held out, a few slow beats that pass back along the line, and a rise and a dip over each swell, one after another
  float i = aPart.z, X = uBirds.w - i * 0.95 - 0.35 * sin(i * 2.3), side = 0.5 * sin(i * 1.7) + 0.12 * i, dip = 0.34 + 0.2 * sin(X * 0.42 + 0.6), beats = smoothstep(0.35, 0.8, sin(uT * 0.42 - i * 0.55)), w = abs(p.z), flap = sin(uT * 6.4 - i * 0.7) * beats; way = vec2(cos(uBirds.z), sin(uBirds.z));
  p.y += w * (0.17 + 0.42 * flap) - w * w * (0.2 + 0.16 * flap); float bank = 0.3 * sin(X * 0.42 + 1.9), s = sin(bank), c = cos(bank); p.yz = mat2(c, s, -s, c) * p.yz; p *= 0.42; vHow.y = smoothstep(0.0, 0.16, uSpan) * smoothstep(1.0, 0.84, uSpan);
  put(vec3(uBirds.x + way.x * (X + p.x) - way.y * (side + p.z), dip + p.y, uBirds.y + way.y * (X + p.x) + way.x * (side + p.z)), 0.0);
}`;
const FAR_FRAGMENT = /* glsl */`${BOTH}${FRAGMENT}
uniform vec3 uFarDark, uFoam; varying vec3 vN; varying vec4 vHow; varying vec2 vOn;
void main() {
  #include <logdepthbuf_fragment>
  vec3 e = cameraPosition - vW; float far = length(e); vec3 v = e / far; if (vHow.y <= 0.0) discard;
  if (vHow.x > 1.5) { lay(uFarDark, vHow.y * 0.9, far, 0.0); return; }
  if (vHow.x > 0.5) { float r = length(vOn), a = texture2D(uNoise, vOn * 0.1 + vHow.z * 0.37 + uT * 0.004).r * 0.6 + texture2D(uNoise, vOn * 0.31 + vHow.z * 0.71 - uT * 0.01).g * 0.4, k = towardSun(normalize(-v.xz)); vec3 col = mix(hazeOf(-v) * 1.15, mix(uRose, uApricot, 0.5 * k), 0.55 * k * k * (0.7 + 0.5 * uDawn)); lay(col, vHow.y * 0.42 * smoothstep(1.0, 0.0, r + 1.1 * (a - 0.5)), min(far, 9.0), 0.0); return; }
  // wet and dark, with the sky along the top of it; the sea breaks a little where it goes under
  vec3 n = normalize(vN); if (vHow.w < 0.5 && dot(n, v) < 0.0) discard; float h = vW.y + 0.05 * (texture2D(uNoise, vW.xz * 0.6 + uT * 0.02).g - 0.5); if (h < 0.0) discard; float glance = 0.04 + 0.6 * pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0); vec3 r = reflect(-v, n);
  vec3 col = uFarDark * (0.7 + 0.6 * texture2D(uNoise, vOn * vec2(0.35, 0.12)).g) + mix(hazeOf(r), uAirHigh, clamp(r.y, 0.0, 1.0)) * glance * 0.5; col = mix(col, uFoam * uSky * 0.55, 0.5 * smoothstep(0.075, 0.0, h) * smoothstep(0.35, 0.6, texture2D(uNoise, vW.xz * 1.9 - uT * 0.05).g)); lay(col, 0.96 * smoothstep(0.0, 0.03, h), far, 0.0);
}`;

// --- their shapes ----------------------------------------------------------------------
class Shape {
  constructor(parts) { this.at = []; this.out = []; this.part = []; this.ix = []; this.parts = parts; }
  put(x, y, z, nx, ny, nz, ...part) { this.at.push(x, y, z); this.out.push(nx, ny, nz); this.part.push(...part); return this.at.length / 3 - 1; }
  tri(a, b, c) { this.ix.push(a, b, c); }
  // n x m squares of corners already put, row by row, from the corner `from`
  net(from, n, m) { for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const a = from + i * (m + 1) + j, b = a + m + 1; this.tri(a, a + 1, b); this.tri(a + 1, b + 1, b); } }
  geometry() { const g = new THREE.InstancedBufferGeometry(), set = (k, a, n) => g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); set('position', this.at, 3); set('normal', this.out, 3); set('aPart', this.part, this.parts); g.setIndex(this.ix); g.instanceCount = 0; this.triangles = this.ix.length / 3; return g; }
}
// one long, its nose at x = 0.5: slim, deeper than it is wide, a forked tail. Its shadow comes first, so that it lies under it
function fishShape() {
  const S = new Shape(2), mid = S.put(0, 0, 0, 1, 0, 0, 0, 1), rim = [[0.52, 0], [0.2, 0.075], [-0.25, 0.05], [-0.56, 0.035], [-0.56, -0.035], [-0.25, -0.05], [0.2, -0.075]].map(([x, z]) => S.put(x, 0, z, 0, 0, 0, 0, 1)); rim.forEach((a, i) => S.tri(mid, rim[(i + 1) % rim.length], a));
  const from = S.at.length / 3; [[0.5, 0.008, 0.007], [0.36, 0.058, 0.044], [0.1, 0.084, 0.054], [-0.2, 0.05, 0.031], [-0.41, 0.015, 0.009]].forEach(([x, h, w]) => { for (let j = 0; j <= 5; j++) { const a = j / 5 * TAU + Math.PI / 2; S.put(x, Math.sin(a) * h, Math.cos(a) * w, x > 0.3 ? 0.5 : -0.1, Math.sin(a), Math.cos(a) * 1.3, 0.12 + 1.1 * Math.max(0, 0.3 - x), 0); } }); S.net(from, 4, 5);
  for (const s of [1, -1]) { const t = [[-0.39, 0], [-0.62, 0.085 * s], [-0.52, 0]].map(([x, y]) => S.put(x, y, 0, 0, 0.35, s, 1.15, 0)); S.tri(...t); S.tri(t[0], t[2], t[1]); }
  return S;
}
// a flat round body with its nose a little out and its wings swept back, one from its middle to a wing tip; a thin tail; two eyes. Its shadow comes first
function rayShape() {
  const S = new Shape(3), edge = (a) => { const c = Math.cos(a), s = Math.abs(Math.sin(a)), w = c > 0 ? 1.45 : 1.65; return ((Math.abs(c) / (c > 0 ? 0.96 : 0.84)) ** w + s ** w) ** (-1 / w); }, many = 22;
  const mid = S.put(0, 0, 0, 0, 1, 0, 0, 1, 0), ring = Array.from({ length: many }, (_, j) => { const a = j / many * TAU, r = edge(a) * 1.12; return S.put(Math.cos(a) * r * 0.94, 0, Math.sin(a) * r, 0, 1, 0, 1, 1, 0); }); ring.forEach((a, j) => S.tri(mid, ring[(j + 1) % many], a));
  const from = S.at.length / 3, rows = [0, 0.28, 0.55, 0.8, 1]; for (const u of rows) for (let j = 0; j <= many; j++) { const a = j / many * TAU, r = edge(a) * u, x = Math.cos(a) * r * 0.94, z = Math.sin(a) * r, h = 0.15 * (1 - u * u) ** 1.4 + 0.05 * Math.exp(-(z * z) * 30) * (1 - u); S.put(x, h, z, Math.cos(a) * u * 0.45, 1, Math.sin(a) * u * 0.45, u, 0, j / many); } S.net(from, 4, many);
  const t0 = S.at.length / 3; for (let i = 0; i <= 5; i++) { const u = i / 5, w = 0.05 * (1 - u) + 0.008; for (const s of [-1, 1]) S.put(-0.72 - 1.15 * u, 0.045 * (1 - u) + 0.01, s * w, 0, 1, 0, 0.5, 2, u); if (i) { const k = t0 + i * 2; S.tri(k - 2, k, k - 1); S.tri(k - 1, k, k + 1); } }
  for (const s of [-1, 1]) { const m = S.put(0.42, 0.21, 0.15 * s, 0, 1, 0, 0, 3, 0), r = Array.from({ length: 5 }, (_, j) => S.put(0.42 + Math.cos(j / 5 * TAU) * 0.055, 0.15, 0.15 * s + Math.sin(j / 5 * TAU) * 0.045, 0, 1, 0, 0, 3, 0)); r.forEach((a, j) => S.tri(m, r[(j + 1) % 5], a)); }
  return S;
}
// a bell one wide from its middle, a few arms, and the flat square its light lies on
function loosedShape() {
  const S = new Shape(3), q = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z]) => S.put(x, 0, z, 0, 1, 0, 2, 0, 0)); S.tri(q[0], q[2], q[1]); S.tri(q[1], q[2], q[3]);
  for (let k = 0; k < 6; k++) { const from = S.at.length / 3; for (let i = 0; i <= 4; i++) for (const s of [-1, 1]) S.put(s, 0, 0, 0, 1, 0, 1, i / 4, (k + 0.3) / 6); S.net(from, 4, 1); }
  const from = S.at.length / 3; for (let i = 0; i <= 5; i++) for (let j = 0; j <= 13; j++) { const u = i / 5, a = j / 13 * TAU, b = u * 1.72; S.put(Math.cos(a) * Math.sin(b), Math.cos(b) * 0.72, Math.sin(a) * Math.sin(b), Math.cos(a) * Math.sin(b), Math.cos(b) * 1.2, Math.sin(a) * Math.sin(b), 0, u, j / 13); } S.net(from, 5, 13);
  return S;
}
function farShape() {
  const S = new Shape(3), rows = 26, round = 8, fat = (u) => 0.95 * Math.max(0, 1 - Math.abs(u) ** (u > 0 ? 3.2 : 1.7)) ** 0.62 + 0.03;
  for (let i = 0; i <= rows; i++) { const u = i / rows * 2 - 1, r = fat(u); for (let j = 0; j <= round; j++) { const a = j / round * 2.6 - 1.3, y = Math.cos(a) * r - r * (j % round ? 1 : 3), z = Math.sin(a) * r * 0.92; S.put(u, y, z, 0, Math.cos(a), Math.sin(a), 0, u, 0); } } S.net(0, rows, round);
  const fin = [[-0.33, -0.06], [-0.43, 0.09], [-0.51, 0.135], [-0.49, 0.05], [-0.53, -0.06]].map(([u, y]) => S.put(u, y, 0, 0, 0.4, 0.9, 0, u, 1)); for (let i = 1; i < 4; i++) S.tri(fin[0], fin[i], fin[i + 1]);
  for (let i = 0; i < 8; i++) { const from = S.at.length / 3; for (const y of [-1, 1]) for (const x of [-1, 1]) S.put(x, y, 0, 0, 1, 0, 1, 0, i / 8); S.net(from, 1, 1); }
  // (a bird: x the way it goes, z out along its wings)
  for (let i = 0; i < BIRDS; i++) for (const s of [-1, 1]) {
    const from = S.at.length / 3; [[0, 0.1, -0.09], [0.22, 0.13, -0.03], [0.5, 0.12, 0.0], [0.78, 0.0, -0.09], [1, -0.17, -0.2]].forEach(([z, a, b]) => { S.put(a, 0, z * s, 0, 1, 0, 2, 0, i); S.put(b, 0, z * s, 0, 1, 0, 2, 0, i); }); S.net(from, 4, 1);
    const body = [[0.3, 0.0], [0.1, 0.05], [-0.24, 0.02], [-0.38, 0], [0.1, -0.05]].map(([x, y]) => S.put(x, y, 0.028 * s * (x > 0.2 || x < -0.3 ? 0 : 1), 0, 1, 0, 2, 0, i)); S.tri(body[0], body[1], body[2]); S.tri(body[0], body[2], body[3]); S.tri(body[0], body[3], body[4]);
  }
  return S;
}

export class Swimmers {
  constructor(ctx) {
    const { root, land, swell, uniforms, ripples, weave, seed } = ctx, c = (n, d) => ({ value: lit('coast-swim-' + n, d) }), { way } = swell; this.ctx = ctx;
    this.grains = Array.from({ length: GRAINS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, t: 1, life: 1, size: 0, sand: 0, own: 0 })); this.grain = 0;
    this.life = new Life(land, swell, seed, (kind, x, y, z, size) => { if (kind === 'fish-flick') ripples.push(x, z, 0.016, 0.55); if (kind === 'ray-lift') ripples.push(x, z, 0.05, 0.5); bus.emit('coast_sound', { kind, pos: { x, y, z }, size }); }, (x, y, z, sand, ox, oz) => this.shed(x, y, z, sand, ox, oz));
    this.life.often = LOOK.nums('coast-swim-back-every', [90, 150]); for (const b of this.life.beds) ctx.rooted.push({ x: b.x, z: b.z, r: 0.06, tall: 0.01 });      // (nothing grows where a ray lies)
    const own = { ...uniforms, uSwimLook: { value: new THREE.Vector4(...LOOK.nums('coast-swim-look', [0.5, 0.3, 0.8, 0.4])) }, uWay: { value: new THREE.Vector2(way.x, way.z) }, uFrom: { value: HALF * (Math.abs(way.x) + Math.abs(way.z)) }, uFishBack: c('back', '#1c2a33'), uFishSide: c('side', '#9fb2bd'), uRay: c('ray', '#57504a'), uLoosed: { value: lit('coast-well-loosed', '#b9d8e2') }, uFarDark: c('far', '#141b2c'), uBack: { value: new THREE.Vector4(0, 0, 0, 99) }, uBlow: { value: new THREE.Vector2(-1, 0) }, uBirds: { value: new THREE.Vector4() }, uSpan: { value: 0 } };
    this.own = own; this.triangles = 0;
    const add = (name, shape, many, atts, order, vertexShader, fragmentShader, more) => {
      const g = shape.geometry(), live = {}; for (const [k, n] of Object.entries(atts)) { live[k] = new THREE.InstancedBufferAttribute(new Float32Array(many * n), n).setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, live[k]); }
      const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ name: 'coast ' + name, uniforms: own, vertexShader, fragmentShader, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, ...more })); m.name = 'coast ' + name; m.frustumCulled = false; m.renderOrder = order; m.userData.noCollide = m.userData.noCameraFade = true; root.add(m); this.triangles += shape.triangles * many; return Object.assign(live, { g });
    };
    const quad = new Shape(1); for (const y of [-1, 1]) for (const x of [-1, 1]) quad.put(x, y, 0, 0, 0, 1, 0); quad.net(0, 1, 1); const sides = { side: THREE.DoubleSide, forceSinglePass: true };
    this.fish = add('fish', fishShape(), FISH, { aAt: 4, aGo: 4, aHow: 2 }, -1.6, FISH_VERTEX, FISH_FRAGMENT); this.rays = add('rays', rayShape(), RAYS, { aAt: 4, aGo: 4, aHow: 2 }, -1.7, RAY_VERTEX, RAY_FRAGMENT); this.specks = add('grains', quad, GRAINS, { aAt: 4, aHow: 3 }, -1.5, GRAIN_VERTEX, GRAIN_FRAGMENT, sides);
    this.loosed = add('Loosed', loosedShape(), LOOSED, { aAt: 4, aGo: 3 }, -1.8, LOOSED_VERTEX, LOOSED_FRAGMENT, sides); this.farOff = add('far', farShape(), 1, {}, -1.9, FAR_VERTEX, FAR_FRAGMENT, sides);
    this.world = { P: null, bugs: [], fear: (x, z) => weave.read(weave.fear, x, z), dawn: 0, look: 0 };
    bus.on('land', ({ pos, drop }) => { if (pos.y < 0.03) this.life.startle(pos.x, pos.z, 0.16 + Math.min(0.2, drop)); }); bus.on('impact', ({ pos }) => { if (pos.y < 0.1) this.life.startle(pos.x, pos.z, 0.24); });
  }
  // sand: 0 for a spark, else how hard it is thrown, and out which way
  shed(x, y, z, sand, ox = 0, oz = 0) {
    const g = this.grains[this.grain = (this.grain + 1) % GRAINS], r = this.life.random, k = sand * (juice.calm ? 0.6 : 1); g.x = x; g.y = y; g.z = z; g.t = 0; g.own = r(); g.sand = sand ? 1 : 0;
    if (sand) { g.vx = ox * 0.11 * k; g.vz = oz * 0.11 * k; g.vy = 0.045 * k * r(); g.life = 1.5 + 1.1 * r(); g.size = 0.02 + 0.014 * r(); } else { g.vx = (r() - 0.5) * 0.03; g.vz = (r() - 0.5) * 0.03; g.vy = 0.004; g.life = 0.7 + 0.8 * r(); g.size = 0.004 + 0.003 * r(); }
  }

  update(dt, view) {
    const { life, world: w, own } = this, { camera, player, bugs, coast } = view, eye = camera.matrixWorld.elements;
    if (!this.met && coast?.spots) { this.met = true; life.plants(coast.spots); }
    if (dt > 0) {
      dt = Math.min(dt, 0.05); w.P = player.position; w.bugs = bugs; w.dawn = own.uDawn.value; w.look = Math.atan2(-eye[10], -eye[8]); life.step(dt, w);
      for (const g of this.grains) if (g.t < g.life) { g.t += dt; const k = Math.exp(-dt * (g.sand ? 2.6 : 1.5)); g.vx *= k; g.vz *= k; g.vy = g.vy * k - (g.sand ? 0.006 * dt : 0); g.x += g.vx * dt; g.y += g.vy * dt; g.z += g.vz * dt; }
    }
    this.show(eye);
  }
  show(eye) {
    const { life, fish, rays, specks, loosed, farOff, own } = this, near = (x, z, r) => (x - eye[12]) ** 2 + (z - eye[14]) ** 2 < r * r; let n = 0;
    for (const s of life.shoals) if (near(s.x, s.z, 5.6)) for (const g of s.list) { fish.aAt.setXYZW(n, g.x, g.y, g.z, g.long); fish.aGo.setXYZW(n, g.yaw, g.pitch, g.roll, g.beat % (TAU * 64)); fish.aHow.setXY(n, g.bend, g.own); n++; }
    this.send(fish, n); n = 0;
    for (const r of life.rays) { rays.aAt.setXYZW(n, r.x, r.y, r.z, r.wide); rays.aGo.setXYZW(n, r.yaw, r.roll, r.beat % (TAU * 64), smooth(0, 1, r.bury)); rays.aHow.setXY(n, r.y - life.land.at(r.x, r.z), r.own); n++; }
    this.send(rays, n); n = 0;
    for (const g of this.grains) if (g.t < g.life) { const u = g.t / g.life; specks.aAt.setXYZW(n, g.x, g.y, g.z, g.size * (g.sand ? 1 + 2.2 * Math.sqrt(u) : 1)); specks.aHow.setXYZ(n, g.sand ? smooth(0, 0.07, u) * (1 - u) : smooth(0, 0.1, u) * (1 - u) * (1 - u), g.sand, g.own); n++; }
    this.send(specks, n); n = 0;
    for (const l of life.loosed) { loosed.aAt.setXYZW(n, l.x, l.up, l.z, l.size); loosed.aGo.setXYZ(n, l.yaw, l.show, l.own); n++; } this.send(loosed, n);
    const { back, birds } = life; farOff.g.instanceCount = back.t >= 0 || birds.t >= 0 || (back.puffed >= 0 && back.puffed < 15) ? 1 : 0;
    if (farOff.g.instanceCount) { own.uBack.value.set(back.x, back.z, back.yaw, back.t >= 0 ? back.t * BACK.pace - BACK.half - BACK.over : 99); own.uBlow.value.set(back.blown ? back.puffed : -1, -0.4); own.uBirds.value.set(birds.x, birds.z, birds.yaw, birds.t >= 0 ? birds.t * 3.1 - 30 : 0); own.uSpan.value = birds.t >= 0 ? birds.t / birds.whole : 0; }
  }
  send(m, n) { m.g.instanceCount = n; if (n) for (const k in m) if (k !== 'g') upload(m[k], n * m[k].itemSize); }
  sleep() { this.life.start(); for (const g of this.grains) g.t = g.life; }
}

export const buildSwimmers = (ctx) => new Swimmers(ctx);
