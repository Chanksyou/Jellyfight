// The Morrowstrand's ghost crabs: pale as the sand and half see-through, tall on their toes, their eyes on stalks. They harm nobody and nothing harms them.
//
// They live in two or three colonies above the beaches, each with a hole of its own. They come out in ones and twos, pick at the sand, wave a claw to a neighbour, square up to it and
// think better of it. Once a wave has turned they go down after it to feed along the lit hem it leaves, and sprint back up, sideways, before the next. The jelly (NEAR), a bug (BUG) or a
// heavy landing makes one freeze, then bolt for the nearest hole: it is gone, and a good while later its eyes come up first. As the dawn comes more are out, and for longer.
//
// A crab goes where its body does not point: it runs along its own side, whichever is nearer the way it wants, and hardly turns. Its feet are laid in the shader from how far it has gone,
// so a foot that is down stays where it is.
import * as THREE from 'three';
import { bus } from './events.js';
import { rng, smooth } from './jungle-land.js';
import { lit } from './jungle-shader.js';
import { FOOT, HEAD, HOLE, LIGHT, Shape, TAU, clamp, ease, many, springs, wrap } from './coast-walk.js';

const FAN = [-0.028, 0.09, 0.056];                   // m: a hole and what is thrown out of it: from, to, and half as wide
const COLONIES = [6, 4, 4], SIZE = 0.039;           // how many live in each; how wide one stands (m): less than the smallest bug
const NEAR = 0.5, BUG = 0.6;                         // m: the jelly, or a bug, this close and they bolt
const SPRINT = 0.62, TROT = 0.16, STEP = 0.045;      // m/s
const OUT = 0.55, FLOOD = [5, -9];                    // how many of them may be out at once, before the dawn; and from how long before the long wave is there to how long after they stay down (s)
const DOWN = 0.55;                                   // how much of the time a foot is down
const QUICK = [9, 10, 8, 7, 7, 9, 6, 14], [DEEP, TALL, EYES, WAVE, SPREAD, FEED, LOOK, ROLL] = [0, 1, 2, 3, 4, 5, 6, 7];      // its joints: how far down its hole it is, how tall it stands, its eyes, its big claw up, both spread, feeding, where it looks, and its lean

function crabShape() {
  const s = new Shape();
  s.egg([0, 0.12, 0.45, 0.82, 1], 7, [0.225, 0.115, 0.185], [0, 0, 0], (u) => Math.sin(Math.PI * clamp(u, 0, 1)) ** 0.42 * (0.86 + 0.16 * u));
  for (const side of [-1, 1]) {
    for (let pair = 0; pair < 4; pair++) s.pipe([0, 0.5, 1], 3, (u) => (u < 0.4 ? 0.036 : u < 0.6 ? 0.03 : 0.009), 1, side, pair);
    s.pipe([0, 0.5, 1], 3, () => 0.032, 2, side, 0); s.egg([0, 0.45, 1], 4, [0.05, 0.036, 0.1], [3, side, 0], (u) => [0.35, 1, 0.25][Math.round(u * 2)]); s.pipe([0, 1], 3, (u) => 0.018 * (1 - 0.8 * u), 4, side, 0);
    s.pipe([0, 1], 3, () => 0.014, 5, side, 0); s.egg([0, 0.3, 0.72, 1], 4, [0.022, 0.022, 0.031], [6, side, 0], (u) => Math.sin(Math.PI * u) ** 0.7);
  }
  return s.done();
}
const VERTEX = /* glsl */`
uniform vec3 uShell, uLimb;
attribute vec4 aPart, aAt, aRot;     // where its feet are, how big it is · how it is turned
attribute vec4 aGo;                  // how far it has gone (steps), how long a step is, and which way that is (its own frame)
attribute vec4 aDo;                  // its big claw up, feeding, its eyes up, how tall it stands
attribute vec4 aOwn;                 // a number of its own, which hand is the big one, where it looks, how far its legs are drawn in
attribute vec4 aMore;                // both claws spread, how high the ground is, and the sea
flat varying float vPart; centroid varying vec2 vSkin;
${HEAD}
void main() {
  float part = aPart.x, side = aPart.y, u = aPart.w, own = aOwn.x, by = mix(0.13, 0.33, aDo.w) + 0.012 * sin(aGo.x * 12.566) * min(1.0, aGo.y * 3.0), in_ = aOwn.w; vec3 tint = uShell; vec2 way = aGo.zw; vPart = part; vec3 lean = vec3(way.x, 0.0, way.y) * aGo.y * 0.06;
  if (part < 0.5) { at_ = position + vec3(0.0, by, 0.0) + lean; at_.y += 0.03 * position.z; no_ = normal; tint *= 0.86 + 0.24 * smoothstep(-0.5, 0.8, normal.y); }
  else if (part < 1.5) {
    // four walking legs a side, one and the next turn about: down, a foot goes back as fast as the crab goes on
    float p = aPart.z, f = fract(aGo.x + 0.5 * mod(p + step(0.0, side), 2.0) + 0.07 * p), back = f < ${DOWN} ? 0.5 - f / ${DOWN} : smoothstep(0.0, 1.0, (f - ${DOWN}) / ${(1 - DOWN).toFixed(2)}) - 0.5, up = f < ${DOWN} ? 0.0 : sin(3.1416 * (f - ${DOWN}) / ${(1 - DOWN).toFixed(2)}) * min(1.0, aGo.y * 2.5), q = p - 1.5;
    vec3 hip = vec3(side * 0.15, by - 0.02, -q * 0.075) + lean, foot = vec3(side * (0.47 - 0.035 * q * q - 0.07 * aDo.w), 0.0, -q * 0.15 + 0.01), knee;
    foot = mix(foot, vec3(side * 0.17, by - 0.12, -q * 0.08), in_); foot += vec3(way.x * back * aGo.y, 0.1 * up, way.y * back * aGo.y) * (1.0 - in_); knee = mix(hip, foot, 0.46) + vec3(side * 0.045, 0.13 + 0.05 * up + 0.05 * aDo.w, 0.0) * (1.0 - 0.6 * in_);
    pipe(hip, knee, foot, u, position.z); tint = mix(uLimb, uShell, 0.5 * step(0.75, u));
  } else if (part < 4.5) {
    // the claws: picking, one after the other; the big one waved, up and out and in again; or both spread wide
    float big = side * aOwn.y > 0.0 ? 1.0 : 0.0, size = mix(0.78, 1.2, big), wave = aDo.x * big, meal = aDo.y * (0.5 + 0.5 * sin(uT * 7.0 + side * 1.57 + own * 40.0)), beat = 0.5 + 0.5 * sin(uT * 5.2 + own * 30.0);
    vec3 shoulder = vec3(side * 0.12, by - 0.01, 0.13) + lean, wrist = vec3(side * 0.18, by * 0.5 - 0.02, 0.25), to = vec3(-side * 0.55, -0.4, 0.7);
    wrist = mix(wrist, vec3(side * 0.11, 0.05, 0.28), aDo.y); to = mix(to, vec3(-side * 0.2, -0.85, 0.35), aDo.y); wrist = mix(wrist, vec3(side * 0.07, by - 0.05, 0.25), meal); to = mix(to, vec3(-side * 0.6, 0.35, -0.1), meal);
    wrist = mix(wrist, vec3(side * 0.31, by + 0.05, 0.24), aMore.x); to = mix(to, vec3(side * 0.35, 0.55, 0.6), aMore.x); wrist = mix(wrist, vec3(side * mix(0.32, 0.14, beat), by + mix(0.2, 0.06, beat), 0.22), wave); to = mix(to, vec3(-side * 0.35, mix(0.9, 0.3, beat), 0.35), wave);
    wrist = mix(wrist, vec3(side * 0.08, by - 0.06, 0.18), in_); wrist += lean;
    vec3 Z = normalize(to), X = normalize(cross(vec3(side * 0.25, 0.9, 0.35), Z)), Y = cross(Z, X); mat3 hand = mat3(X, Y, Z);
    if (part < 2.5) { pipe(shoulder, mix(shoulder, wrist, 0.5) + vec3(side * 0.05, 0.03, -0.01), wrist, u, position.z); tint = uLimb; }
    else if (part < 3.5) { at_ = wrist + hand * ((position + vec3(0.0, 0.0, 0.08)) * size); no_ = hand * normal; tint = mix(uShell, uLimb, 0.5) * 1.06; }
    else { vec3 a = wrist + hand * (vec3(-side * 0.03, 0.0, 0.1) * size), b = wrist + hand * (vec3(-side * (0.03 + 0.03 * max(wave, aMore.x)), 0.0, 0.21) * size); pipe(a, mix(a, b, 0.5), b, u, position.z * size); tint = uLimb; }
  } else {
    // its eyes, on stalks: up they go first
    vec3 root = vec3(side * 0.085, by + 0.07, 0.15) + lean, tip = root + mix(vec3(side * 0.09, 0.02, 0.0), vec3(side * 0.022, 0.125, 0.015), aDo.z) + vec3(sin(aOwn.z), 0.0, cos(aOwn.z) - 1.0) * 0.035;
    if (part < 5.5) { pipe(root, mix(root, tip, 0.5), tip, u, position.z); tint = uLimb; } else { at_ = tip + vec3(position.x, position.z, position.y); no_ = normal.xzy; tint = vec3(0.03, 0.034, 0.045); }
  }
  vSkin = position.xz * 1.7 + own * 7.0; vTint = tint * (0.9 + 0.2 * fract(own * 7.3)); vN = turned(aRot, normalize(no_)); stand(aAt.xyz + turned(aRot, at_ * aAt.w), aMore.y, aAt.w * 0.45, aMore.z);
}`;
const FRAGMENT = /* glsl */`
flat varying float vPart; centroid varying vec2 vSkin;
${LIGHT}
void main() {
  #include <logdepthbuf_fragment>
  vec3 n = normalize(vN), eye = normalize(cameraPosition - vAt); if (dot(n, eye) < 0.0) n = -n; vec4 g = texture2D(uNoise, vSkin); float rim = 1.0 - max(0.0, dot(n, eye));
  if (vPart > 5.5) { gl_FragColor = vec4(shown(vTint, n, 1.4), vOn.w); }
  else {
    // the sand shows through it, most where it is thin
    vec3 col = vTint * (0.72 + 0.56 * g.g) * (1.0 - 0.3 * smoothstep(0.56, 0.7, g.b * 0.6 + g.r * 0.4) * step(vPart, 0.5)); float solid = vPart < 0.5 ? 0.8 : vPart < 1.5 ? 0.66 : 0.78;
    gl_FragColor = vec4(shown(col, n, 0.35), mix(solid, 1.0, rim * rim * 0.7) * vOn.w);
  }
${FOOT}`;

const _q = new THREE.Quaternion(), _lean = new THREE.Quaternion(), _turn = new THREE.Quaternion(), _up = new THREE.Vector3(0, 1, 0), _x = new THREE.Vector3(1, 0, 0), _z = new THREE.Vector3(0, 0, 1), _n = new THREE.Vector3(), _v = { x: 0, z: 0 };
// how a thing lies on the ground there, turned `yaw`: into _q
export function laid(gx, gz, yaw, roll = 0, tip = 0) { _lean.setFromUnitVectors(_up, _n.set(-gx, 1, -gz).normalize()); _q.copy(_lean).multiply(_turn.setFromAxisAngle(_up, yaw)); if (roll) _q.multiply(_turn.setFromAxisAngle(_z, roll)); if (tip) _q.multiply(_turn.setFromAxisAngle(_x, tip)); return _q; }

export class Crabs {
  constructor(ctx, ground, marks, say) {
    Object.assign(this, { ground, marks, say, seed: ctx.seed }); this.uniforms = ctx.uniforms; this.holes = this.dig(rng(ctx.seed * 61 + 13));
    for (const h of this.holes) ctx.rooted.push({ x: h.x, z: h.z, r: 0.035, tall: 0 });
    const own = { ...ctx.uniforms, uShell: { value: lit('coast-crab', '#aea392') }, uLimb: { value: lit('coast-crab-limb', '#c0b6a6') } };
    this.of = many(ctx.root, 'ghost crabs', crabShape(), ['aAt', 'aRot', 'aGo', 'aDo', 'aOwn', 'aMore'], this.holes.length, own, VERTEX, FRAGMENT, -1, { side: THREE.DoubleSide, forceSinglePass: true });
    this.sleep();
    bus.on('land', ({ pos, drop }) => { if (drop > 0.12) for (const c of this.all) if (Math.hypot(c.x - pos.x, c.z - pos.z) < 0.55 + drop && c.v[DEEP] < 0.5) this.scare(c, pos.x, pos.z); });
  }

  // the holes: above the beaches, out of the common waves' reach, each with a clear way down to sand they wash (`low`)
  dig(random) {
    const G = this.ground, { land, swell } = G, holes = [], homes = [];
    for (const kind of ['flats', 'kelp', '']) { const p = land.places.find((q) => q.kind === kind), s = G.spots.find((q) => !homes.includes(q) && homes.every((h) => Math.hypot(h.x - q.x, h.z - q.z) > 0.9) && (!p || Math.hypot(p.x - q.x, p.z - q.z) < p.r + 0.6)); if (s) homes.push(s); }
    for (const s of G.spots) if (homes.length < COLONIES.length && !homes.includes(s)) homes.push(s);
    homes.forEach((s, i) => {
      for (let t = 0, n = 0; t < 900 && n < COLONIES[i]; t++) {
        const from = s.wet[(random() * s.wet.length) | 0], a = random() * TAU, d = 0.14 + (0.34 + t * 0.0006) * random(), x = from.x + Math.cos(a) * d, z = from.z + Math.sin(a) * d, up = G.at(x, z) - swell.tall(x, z);
        if (up < 0.006 || up > 0.16 || land.slope(x, z, 0.05) > 0.36 || holes.some((h) => Math.hypot(h.x - x, h.z - z) < (t < 500 ? 0.17 : 0.11))) continue;
        let room = true; for (let k = 0; k < 8 && room; k++) room = G.may(x + 0.055 * Math.cos(k * TAU / 8), z + 0.055 * Math.sin(k * TAU / 8)) === 2; if (!room) continue;
        const low = s.wet.filter((p) => Math.hypot(p.x - x, p.z - z) < 0.85 && G.clear(x, z, p.x, p.z)).sort((p, q) => Math.hypot(p.x - x, p.z - z) - Math.hypot(q.x - x, q.z - z)).filter((_, k) => k % 3 === 0).slice(0, 8); if (!low.length) continue;
        const e = 0.03, gx = G.at(x + e, z) - G.at(x - e, z), gz = G.at(x, z + e) - G.at(x, z - e), yaw = Math.atan2(-gx, -gz) + (random() - 0.5) * 1.2; if (this.bent(x, z, yaw) > (t < 600 ? 0.006 : 0.011)) continue; holes.push({ x, z, low, home: i, own: random(), yaw, size: SIZE * (0.8 + 0.2 * random()) }); n++;      // (it throws the sand downhill)
      }
    });
    return holes;
  }

  // how far the ground there comes up through a flat sheet laid on it by its corners, as a hole and its fan are drawn (m)
  bent(x, z, yaw) { const G = this.ground, s = Math.sin(yaw), c = Math.cos(yaw), [a, b, w] = FAN, at = (u, v) => { const p = a + (b - a) * u, q = w * (2 * v - 1); return G.at(x + s * p + c * q, z + c * p - s * q); }, A = at(0, 0), B = at(1, 0), C = at(0, 1), D = at(1, 1); let most = 0; for (let j = 0; j <= 4; j++) for (let i = 0; i <= 4; i++) { const u = i / 4, v = j / 4; most = Math.max(most, at(u, v) - (u + v < 1 ? A + (B - A) * u + (C - A) * v : D + (C - D) * (1 - u) + (B - D) * (1 - v))); } return most; }

  // a new night: about half of them out, by their holes
  sleep() {
    const random = this.random = rng(this.seed * 131 + 7), G = this.ground; this.bolted = this.trips = this.squared = 0; this.t = 0;
    this.all = this.holes.map((hole, i) => {
      const out = random() < OUT * 0.8, a = random() * TAU, c = { i, hole, S: hole.size, own: random(), hand: random() < 0.6 ? 1 : -1, x: hole.x, z: hole.z, y: 0, yaw: random() * TAU, vx: 0, vz: 0, go: 0, step: 0, dx: 1, dz: 0, gx: 0, gz: 0, v: new Float32Array(QUICK.length), s: new Float32Array(QUICK.length), to: new Float32Array(QUICK.length), mode: 'in', t: 1 + 14 * random(), stay: 12 + 25 * random(), tx: hole.x, tz: hole.z, next: null, mate: null, from: { x: 0, z: 0 }, stuck: 0, fast: 0, hold: 0, quiet: 0, after: null, sea: -9, near: 9 };
      if (out) for (let k = 0; k < 9; k++) { const x = hole.x + Math.cos(a + k) * 0.05, z = hole.z + Math.sin(a + k) * 0.05; if (G.may(x, z) === 2 && G.clear(hole.x, hole.z, x, z) && G.at(x, z) > G.swell.tall(x, z)) { c.x = x; c.z = z; c.mode = 'pick'; c.t = 1 + 3 * random(); break; } }
      if (c.mode === 'in') c.v[DEEP] = c.to[DEEP] = 1; else { c.v[TALL] = c.v[EYES] = 1; } this.settle(c, 0); return c;
    });
  }

  // --- what frightens them
  scare(c, x, z) {
    if (c.mode === 'freeze' || c.mode === 'bolt') { c.from.x = x; c.from.z = z; return; }
    if (c.mode === 'in' || c.mode === 'peek') { if (c.mode === 'peek') { c.mode = 'in'; c.t = 0; } c.t = Math.max(c.t, 5 + 5 * c.own); return; }
    c.mode = 'freeze'; c.t = 0.1 + 0.22 * c.own; c.from.x = x; c.from.z = z; c.after = null; if (c.mate) { c.mate.mate = null; c.mate = null; }
  }
  // the nearest hole it can get to that is not past what frightens it
  refuge(c) {
    const G = this.ground; let best = c.hole, least = 9;
    for (const h of this.holes) { const dx = h.x - c.x, dz = h.z - c.z, d = Math.hypot(dx, dz); if (d > 1.1) continue; const k = clamp(((c.from.x - c.x) * dx + (c.from.z - c.z) * dz) / (d * d + 1e-6), 0, 1), miss = Math.hypot(c.x + dx * k - c.from.x, c.z + dz * k - c.from.z), s = d + (k > 0.05 && miss < 0.16 ? 0.8 : 0) + (G.clear(c.x, c.z, h.x, h.z) ? 0 : 1.5); if (s < least) { least = s; best = h; } }
    return best;
  }

  // --- going: toward (x, z) at up to `fast` (m/s), one of its sides first. How far it still has to go
  go(c, x, z, fast, dt) {
    const G = this.ground, dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), want = Math.min(fast, d * 14), k = fast > 0.3 ? 9 : 3.2, l = d + 1e-6, ax = dx / l * want - c.vx, az = dz / l * want - c.vz, a = Math.hypot(ax, az), most = Math.min(1, k * fast * dt / (a + 1e-6)); c.vx += ax * most; c.vz += az * most;
    let X = c.x + c.vx * dt, Z = c.z + c.vz * dt; if (!G.may(X, Z) && G.may(c.x, c.z)) { let free = false; for (const turn of [0.7, -0.7, 1.4, -1.4]) { const s = Math.sin(turn), o = Math.cos(turn), vx = c.vx * o - c.vz * s, vz = c.vz * o + c.vx * s; if (G.may(c.x + vx * dt * 2, c.z + vz * dt * 2)) { c.vx = vx; c.vz = vz; X = c.x + vx * dt; Z = c.z + vz * dt; free = true; break; } } if (!free) { c.vx = c.vz = 0; X = c.x; Z = c.z; } c.stuck += dt; }
    c.x = X; c.z = Z; const v = Math.hypot(c.vx, c.vz); if (v > 0.03 && d > 0.012) { const run = Math.atan2(c.vx, c.vz), a1 = wrap(run - Math.PI / 2 - c.yaw), a2 = wrap(run + Math.PI / 2 - c.yaw), off = Math.abs(a1) < Math.abs(a2) ? a1 : a2; c.yaw += clamp(off * 9, -7, 7) * dt * smooth(0.02, 0.1, v); }
    return Math.hypot(x - c.x, z - c.z);
  }
  still(c, dt) { const k = Math.exp(-16 * dt); c.vx *= k; c.vz *= k; c.x += c.vx * dt; c.z += c.vz * dt; }
  face(c, x, z, dt) { const off = wrap(Math.atan2(x - c.x, z - c.z) - c.yaw); c.yaw += clamp(off * 5, -3, 3) * dt; if (Math.abs(off) > 0.1) c.step = Math.max(c.step, 0.08); c.go += Math.abs(clamp(off * 5, -3, 3)) * dt * 0.35; return Math.abs(off); }
  // somewhere to step to near its hole
  near(c, far) { const r = this.random, G = this.ground; for (let i = 0; i < 10; i++) { const a = r() * TAU, d = 0.035 + far * r(), x = c.hole.x + Math.cos(a) * d, z = c.hole.z + Math.sin(a) * d; if (G.may(x, z) === 2 && G.at(x, z) > G.swell.tall(x, z) + 0.002 && G.clear(c.x, c.z, x, z) && G.clear(c.hole.x, c.hole.z, x, z) && !this.all.some((o) => o !== c && o.v[DEEP] < 0.5 && Math.hypot(o.x - x, o.z - z) < 0.045)) { c.tx = x; c.tz = z; return true; } } return false; }
  wet(c, s) { return this.ground.deep(c.x, c.z, s) > 0.0012; }
  // one of its neighbours that is out and has nothing better to do
  other(c, far) { return this.all.find((o) => o !== c && o.mode === 'pick' && !o.mate && Math.hypot(o.x - c.x, o.z - c.z) < far && this.ground.clear(c.x, c.z, o.x, o.z)); }

  // down hole h; one that couldn't get there digs itself in where it is, and is in the hole once nothing of it shows
  down(c, h, there) { if (there) { c.x = h.x; c.z = h.z; } c.under = there ? null : h; }

  // --- one step of a life
  live(c, dt, dawn) {
    const r = this.random, { to } = c, G = this.ground, h = c.hole; c.t -= dt; c.quiet -= dt; to.fill(0); to[TALL] = 0.85; to[EYES] = 1; to[LOOK] = c.look || 0;
    if (c.mode === 'in') { to[DEEP] = 1; to[EYES] = 0; to[TALL] = 0.2; this.still(c, dt); if (c.under && c.v[DEEP] > 0.985) { c.x = c.under.x; c.z = c.under.z; c.vx = c.vz = 0; c.under = null; } if (c.t <= 0) { if (this.up >= this.all.length * (OUT + 0.3 * dawn)) c.t = 2 + 5 * r(); else { this.up++; c.mode = 'peek'; c.t = 1.4 + 1.8 * r(); c.look = (r() - 0.5) * 1.6; } } return; }
    // its eyes come up first, and look about; then the rest of it
    if (c.mode === 'peek') { to[DEEP] = 0.27; to[TALL] = 0.2; if (c.t < 0.7 && c.near < 0.85) { c.mode = 'in'; c.t = 5 + 6 * r(); } else if (c.t <= 0) { if (this.wet(c, 0.6)) c.t = 1; else if (this.near(c, 0.03)) { c.mode = 'walk'; c.next = 'pick'; c.fast = STEP; c.stay = (18 + 28 * r()) * (1 + dawn); } else c.t = 1; } return; }
    if (c.mode === 'freeze') { to[TALL] = 0.5; this.still(c, dt); if (c.t <= 0) { const q = this.refuge(c); c.goal = q; c.mode = 'bolt'; c.t = 3; c.stuck = 0; this.bolted++; this.say('crab-scuttle', c, 0.5 + 0.3 * c.own); } return; }
    if (c.mode === 'bolt') { to[TALL] = 0.62; to[EYES] = 0.35; const d = this.go(c, c.goal.x, c.goal.z, SPRINT, dt); to[DEEP] = 0.6 * smooth(0.05, 0, d); if (d < 0.009 || c.t <= 0) { this.down(c, c.goal, d < 0.009); c.vx *= 0.2; c.vz *= 0.2; c.mode = 'in'; c.t = (13 + 12 * r()) / (1 + 0.5 * dawn); } return; }
    if (c.mode !== 'back' && c.mode !== 'hem' && this.wet(c, 0.45)) this.back(c);
    c.stay -= dt;
    if (c.mode === 'walk') { const there = this.go(c, c.tx, c.tz, c.fast, dt) < 0.006; if (there || c.stuck > 0.7) { c.stuck = 0; c.mode = c.next; c.t = c.mode === 'pick' ? 1.2 + 3.5 * r() : 2; if (c.mode === 'in') { this.down(c, h, there); c.t = (9 + 16 * r()) / (1 + dawn); } } return; }
    if (c.mode === 'back') { to[TALL] = 0.75; to[EYES] = 0.6; if (this.go(c, c.tx, c.tz, SPRINT * 0.85, dt) < 0.01 || c.stuck > 0.7) { c.stuck = 0; c.mode = 'pick'; c.t = 0.6 + r(); } return; }
    // down behind the wave: up on its toes a moment, and then after it
    if (c.mode === 'ready') { to[TALL] = 1.25; this.still(c, dt); if (c.t <= 0) { c.mode = 'down'; this.trips++; } return; }
    if (c.mode === 'down') { if (G.soon(c.x, c.z, SPRINT * 0.7)) return this.back(c); if (G.deep(c.x + clamp(c.tx - c.x, -0.05, 0.05), c.z + clamp(c.tz - c.z, -0.05, 0.05)) > 0.001) this.still(c, dt); else if (this.go(c, c.tx, c.tz, TROT * (1 + c.own), dt) < 0.012 || c.stuck > 0.7) { c.stuck = 0; c.mode = 'hem'; c.t = 5 + 6 * r(); c.hold = 0.8; } if (c.stay < -8) this.back(c); return; }
    if (c.mode === 'hem') {      // along the lit hem, picking, a few side-steps at a time
      if (G.soon(c.x, c.z, SPRINT * 0.7) || c.t <= 0) return this.back(c);
      to[FEED] = 1; to[TALL] = 0.7; to[EYES] = 0.9; if ((c.hold -= dt) < 0) { const low = h.low, p = low[(r() * low.length) | 0], d = Math.hypot(p.x - c.x, p.z - c.z), k = Math.min(1, 0.05 / (d + 1e-3)); c.tx = c.x + (p.x - c.x) * k; c.tz = c.z + (p.z - c.z) * k; c.hold = 1 + 1.5 * r(); } if (c.hold > 0.7) this.go(c, c.tx, c.tz, STEP, dt); else this.still(c, dt); return;
    }
    if (c.mode === 'greet') { this.still(c, dt); const o = c.mate; to[WAVE] = c.t > 0.3 ? 1 : 0; to[TALL] = 1.1; if (o) this.face(c, o.x, o.z, dt); if (c.t <= 0) { c.mode = 'pick'; c.mate = null; c.t = 1 + r(); } return; }
    if (c.mode === 'square') return this.square(c, dt);
    if (c.mode === 'trail') {     // now and then one goes a little way after the last of the hatchlings, and thinks better of it
      const a = c.after, d = a && Math.hypot(a.x - c.x, a.z - c.z); if (!a || a.gone || a.sea > a.y + 0.002 || c.t <= 0 || Math.hypot(c.x - h.x, c.z - h.z) > 0.7 || c.stuck > 0.5) { c.after = null; c.stuck = 0; return this.back(c, TROT); }
      to[TALL] = 1.05; if (d > 0.13) this.go(c, a.x, a.z, 0.075, dt); else { this.still(c, dt); this.face(c, a.x, a.z, dt); if (d < 0.08) c.t -= dt * 2; } return;
    }
    // by its hole, picking at the sand
    this.still(c, dt); to[FEED] = c.t > 0.4 ? 1 : 0; to[TALL] = 0.75 + 0.2 * c.own; if (c.t > 0) return;
    const dice = r(), out = Math.hypot(c.x - h.x, c.z - h.z); c.look = (r() - 0.5) * 1.8;
    if (c.stay < 0) { c.tx = h.x; c.tz = h.z; c.next = 'in'; c.fast = STEP * 1.4; c.mode = 'walk'; return; }
    if (dice < 0.36 && this.timed(c)) { c.mode = 'ready'; c.t = 0.35 + 0.3 * c.own; return; }
    if (dice < 0.52) { const o = this.other(c, 0.45); if (o) { c.mate = o; c.mode = 'greet'; c.t = 1.8 + 1.4 * r(); return; } }
    if (dice < 0.62) { const o = this.other(c, 0.32); if (o && this.meet(c, o)) return; }
    if (this.near(c, out > 0.1 ? 0.05 : 0.12)) { c.mode = 'walk'; c.next = 'pick'; c.fast = STEP * (0.8 + 0.5 * r()); } else c.t = 1 + r();
  }
  // is a wave just drawing off, somewhere below that it can get to? Then that is where it goes
  timed(c) { const G = this.ground, r = this.random; for (let i = 0; i < 4; i++) { const p = c.hole.low[(r() * c.hole.low.length) | 0], now = G.deep(p.x, p.z), way = Math.hypot(p.x - c.x, p.z - c.z) / TROT; if (G.deep(p.x, p.z, 0.3) < now && now > -0.02 && G.deep(p.x, p.z, way + 0.5) < 0 && G.deep(p.x, p.z, way + 1.4) < 0 && G.clear(c.x, c.z, p.x, p.z)) { c.tx = p.x + (r() - 0.5) * 0.04; c.tz = p.z + (r() - 0.5) * 0.04; return true; } } return false; }
  // up out of the wave's way, to the side of its hole
  back(c, fast) { const h = c.hole; if (!this.near(c, 0.06)) { c.tx = h.x; c.tz = h.z; } c.stuck = 0; if (fast) { c.mode = 'walk'; c.next = 'pick'; c.fast = fast; return; } if (c.mode === 'hem' || c.mode === 'down') this.say('crab-scuttle', c, 0.25); c.mode = 'back'; }
  // two of them come face to face, stand as tall as they can with their claws wide, and push to and fro; one gives way
  meet(c, o) {
    const x = (c.x + o.x) / 2, z = (c.z + o.z) / 2, d = Math.hypot(o.x - c.x, o.z - c.z) + 1e-5, ux = (o.x - c.x) / d, uz = (o.z - c.z) / d; if (this.ground.may(x, z) !== 2 || this.wet(c, 4)) return false; this.squared++;
    for (const [a, k] of [[c, -1], [o, 1]]) { a.mate = a === c ? o : c; a.mode = 'square'; a.t = 6.5; a.push = 0; a.mx = x + ux * k * 0.52 * a.S; a.mz = z + uz * k * 0.52 * a.S; a.ux = ux * k; a.uz = uz * k; } c.loses = this.random() < 0.5; o.loses = !c.loses; return true;
  }
  square(c, dt) {
    const o = c.mate, { to } = c; if (!o || o.mode !== 'square') { c.mate = null; c.mode = 'pick'; c.t = 1; return; }
    to[TALL] = 1.15; to[SPREAD] = 1; const there = c.push > 0 || this.go(c, c.mx, c.mz, STEP * 1.6, dt) < 0.006; this.face(c, o.x, o.z, dt); if (!there) { if (c.t < 1.5) c.t = 1.5; if ((c.stuck += dt) > 5) { c.mate = null; c.mode = 'pick'; c.t = 1; c.stuck = 0; } return; }
    c.push += dt; if (!o.push) return; const sway = Math.sin(Math.min(c.push, o.push) * 4.4) * 0.006 * (c === this.all[Math.min(c.i, o.i)] ? 1 : -1), x = c.mx + c.ux * sway, z = c.mz + c.uz * sway; c.vx = (x - c.x) * 9; c.vz = (z - c.z) * 9; c.x += c.vx * dt; c.z += c.vz * dt;
    if (c.push > 0.6 && c.quiet < 0) { c.quiet = 1.3; this.say('crab-click', c, 0.4); }
    if (Math.min(c.push, o.push) > 3.2) { const [w, l] = c.loses ? [o, c] : [c, o]; w.mate = null; w.mode = 'greet'; w.t = 1.4; w.stuck = l.stuck = 0; l.mate = null; this.back(l); }
  }

  // --- a frame
  update(dt, J, bugs, dawn, hatchlings) {
    const G = this.ground, long = G.swell.uniforms.uLong.value; this.t += dt; this.frame = (this.frame || 0) + 1; this.up = 0; for (const c of this.all) if (c.mode !== 'in') this.up++;
    for (const c of this.all) {
      if (long.y > 0) { const s = G.swell.longTime(c.x, c.z) - long.x; if (s < FLOOD[0] && s > FLOOD[1]) this.scare(c, c.hole.low[0].x, c.hole.low[0].z); }
      c.near = Math.abs(J.y - c.y) < 0.35 ? Math.hypot(c.x - J.x, c.z - J.z) : 9; if (c.near < NEAR) this.scare(c, J.x, J.z);
      if ((this.frame + c.i) % 5 === 0) {
        for (const e of bugs) if (!e.dead && !e.proxy && Math.hypot(e.pos.x - c.x, e.pos.z - c.z) < BUG && Math.abs(e.pos.y - c.y) < 0.5) { this.scare(c, e.pos.x, e.pos.z); break; }
        // a hatchling going by: it steps aside; or, once in a while, goes after a straggler
        if (c.mode === 'pick' || c.mode === 'hem') for (const a of hatchlings) if (!a.gone && a.up > 0.9) { const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz); if (d < 0.1) { const x = c.x + dx / (d + 1e-5) * 0.07, z = c.z + dz / (d + 1e-5) * 0.07; if (G.may(x, z) === 2) { c.tx = x; c.tz = z; c.mode = 'walk'; c.next = 'pick'; c.fast = TROT; } break; } if (a.last && c.mode === 'pick' && d < 0.3 && !a.tail && c.own < 0.35) { a.tail = true; c.mode = 'trail'; c.after = a; c.t = 6; break; } }
      }
      const x = c.x, z = c.z; this.live(c, dt, dawn); this.settle(c, dt, x, z);
    }
  }
  // its feet follow what it has gone, and its body the ground
  settle(c, dt, x = c.x, z = c.z) {
    const G = this.ground, dx = c.x - x, dz = c.z - z, d = Math.hypot(dx, dz), v = dt > 0 ? d / dt : 0, s = Math.sin(c.yaw), o = Math.cos(c.yaw), k = dt > 0 ? ease(11, dt) : 1, e = 0.016;
    c.step += ((v > 0.004 ? clamp(0.16 + v * 0.85, 0.16, 0.62) : 0) - c.step) * ease(v > 0.004 ? 20 : 9, dt || 1); if (d > 1e-6) { const w = ease(24, dt), a = (dx * o - dz * s) / d, b = (dx * s + dz * o) / d; c.dx += (a - c.dx) * w; c.dz += (b - c.dz) * w; } c.go += d * DOWN / (Math.max(c.step, 0.12) * c.S);
    c.to[ROLL] = c.v[DEEP] > 0.1 && c.v[DEEP] < 0.9 ? 0.5 * c.hand * smooth(0, 0.5, c.v[DEEP]) : 0; if (dt > 0) springs(c, QUICK, dt, c.mode === 'bolt' || (c.mode === 'in' && c.t > 12) ? 2.6 : 1);
    c.gx += ((G.at(c.x + e, c.z) - G.at(c.x - e, c.z)) / (2 * e) - c.gx) * k; c.gz += ((G.at(c.x, c.z + e) - G.at(c.x, c.z - e)) / (2 * e) - c.gz) * k; c.y = G.at(c.x, c.z); c.sea = G.deep(c.x, c.z) + c.y;
  }
  draw(seen, dawn) {
    const E = this.of.rows, w = this.of.wide; let n = 0;
    for (const h of this.holes) if (seen(h.x, this.ground.at(h.x, h.z), h.z, 0.1)) this.marks.put(HOLE, h.x, h.z, h.yaw, FAN[0], FAN[1], FAN[2], 1, h.own);
    for (const c of this.all) {
      const { v } = c; if (v[DEEP] > 0.97 || !seen(c.x, c.y, c.z, 0.05)) continue; const o = n++ * w, S = c.S;
      E[o] = c.x; E[o + 1] = c.y - v[DEEP] * 0.95 * S; E[o + 2] = c.z; E[o + 3] = S; laid(c.gx, c.gz, c.yaw, v[ROLL]).toArray(E, o + 4); E[o + 8] = c.go % 64; E[o + 9] = c.step; E[o + 10] = c.dx; E[o + 11] = c.dz;
      E[o + 12] = v[WAVE]; E[o + 13] = v[FEED]; E[o + 14] = v[EYES]; E[o + 15] = v[TALL]; E[o + 16] = c.own; E[o + 17] = c.hand; E[o + 18] = v[LOOK]; E[o + 19] = smooth(0.02, 0.3, v[DEEP]); E[o + 20] = v[SPREAD]; E[o + 21] = c.y; E[o + 22] = c.sea; E[o + 23] = 0;
      this.marks.shade(c.x, c.z, 0.3 * S * v[TALL], 0.2 * S, 0.24 * S, 1 - smooth(0, 0.3, v[DEEP]));
    }
    this.of.send(n);
  }
}
