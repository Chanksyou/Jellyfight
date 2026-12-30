// What makes the new world's Elites something you bump into. Each model with a `brain` says what is solid of it, as it stands this
// frame, in its own `solid(S)`: chains of points, `S.at(x, y, z, r)` in the world, a new chain after `S.cut()`. Between two points of a
// chain it is solid all the way. Wings, plumes, threads, leaves and the thin end of a tail are left out: they give way.
//
// The jelly is moved, never the Elite, and always by the jelly's own way of moving, so a wall or the edge of the map holds it:
//   - what it swam or was thrown into an Elite this frame is taken back, all of it: it slides along the skin
//   - what an Elite moved onto the jelly is only eased out, at EASE: a slow one shoulders it aside, a charge goes through as it always did.
//     One that turns stays on it longer than a charge does, faster than EASE: so the longer it is in, the faster it comes out (HURRY, up to MOST_EASE)
//   - on top of one it can't stay: it is held up, and slides off to one side
//   - shut in between an Elite and a wall for STUCK seconds, it is let through until it's clear
// Which one the jelly is touching this frame, and where, is `touched` and `where`: a corrupted one hurts (`bump` in elites.js).
import { Vector3 } from 'three';
import { drawScale } from './character.js';

const EASE = 0.6;       // m/s
const HURRY = 0.1;      // s: how long shut in until it would be eased out twice as fast
const MOST_EASE = 0.9;  // m/s: and never faster than this: slower than the slowest roll (the Lampback's, 0.95), or that carries it along
const STUCK = 0.4;      // s
const DEEP = 0.015;     // m: further in than this counts as shut in
const SLIDE = 0.25;     // s: how long it goes on sliding off once it has touched the top of one
const STEEP = 0.7;      // how much of the way out points up, for it to be on top
const MOST = 96;        // points

const { min, max, hypot, sqrt } = Math;

export class Solid {
  constructor() {
    this.p = new Float64Array(MOST * 4); this.on = new Uint8Array(MOST); this.whose = new Array(MOST); this.n = 0; this.new = true;   // on: joined to the point before it
    this.touched = null; this.where = new Vector3();
    this.was = { x: 0, y: 0, z: 0 };                                   // where the jelly was when this was last done with it
    this.slide = { x: 0, z: 0, t: 0 }; this.stuck = 0; this.through = false;
    this.out = { d: 0, x: 0, y: 0, z: 0, i: 0 };                       // how deep in, which way is out, and of which point
  }

  clear() { this.n = 0; this.new = true; this.who = null; }
  cut(who = this.who) { this.new = true; this.who = who; }      // who: whose body the points after this are
  at(x, y, z, r) {
    if (this.n === MOST) return;
    const k = this.n * 4, p = this.p; p[k] = x; p[k + 1] = y; p[k + 2] = z; p[k + 3] = r; this.whose[this.n] = this.who;
    this.on[this.n++] = this.new ? 0 : 1; this.new = false;
  }

  // The deepest the jelly is in any of it, standing at (x, y, z): an upright capsule against each piece. False if it's clear
  deepest(x, y, z, r, tall, step) {
    const { p, on, out } = this, lo = y + r, hi = y + tall - r; out.d = 0;
    for (let i = 0; i < this.n; i++) {
      const b = i * 4, a = on[i] ? b - 4 : b; if (!on[i] && on[i + 1] && i + 1 < this.n) continue;
      const ax = p[a], ay = p[a + 1], az = p[a + 2], dx = p[b] - ax, dy = p[b + 1] - ay, dz = p[b + 2] - az, l = dx * dx + dy * dy + dz * dz, level = dx * dx + dz * dz, most = max(p[a + 3], p[b + 3]) + r;
      if (max(ax, p[b]) + most < x || min(ax, p[b]) - most > x || max(az, p[b + 2]) + most < z || min(az, p[b + 2]) - most > z) continue;
      // the nearest two points of the two lines: from the nearest seen from above, back and forth
      let t = level > 1e-10 ? min(1, max(0, ((x - ax) * dx + (z - az) * dz) / level)) : 0, h = lo;
      for (let q = 0; q < 4; q++) { h = min(hi, max(lo, ay + dy * t)); if (l > 1e-10) t = min(1, max(0, ((x - ax) * dx + (h - ay) * dy + (z - az) * dz) / l)); }
      const R = p[a + 3] + (p[b + 3] - p[a + 3]) * t, cy = ay + dy * t; if (cy + R < y + step) continue;      // (low enough to swim over)
      const nx = x - ax - dx * t, ny = h - cy, nz = z - az - dz * t, far = sqrt(nx * nx + ny * ny + nz * nz), d = R + r - far;
      if (d > out.d) { const k = far > 1e-6 ? 1 / far : 0; out.d = d; out.x = nx * k; out.y = ny * k; out.z = nz * k; out.i = i; }
    }
    return out.d > 1e-5;
  }

  // Once a frame, after the jelly has moved and the Elites have. `free`: nothing is solid to it just now (it dashes through, or a vent carries it)
  touch(dt, player, cfg, free) {
    const P = player.position, { out, was, slide } = this, r = cfg.radius, tall = cfg.height * drawScale();      // (as tall as it is drawn)
    let mx = P.x - was.x, my = P.y - was.y, mz = P.z - was.z; if (hypot(mx, my, mz) > 0.25) mx = my = mz = 0;      // (put somewhere else)
    const step = player.grounded ? cfg.stepHeight : 0; slide.t = max(0, slide.t - dt);
    if (player.grounded || free || !this.n || this.through || player.velocity.y > 0.1) slide.t = 0;      // (or it has jumped off)
    const into = !free && this.n > 0 && this.deepest(P.x, P.y, P.z, r, tall, step);
    this.touched = into ? this.whose[out.i] : null;
    if (into) { this.where.set(P.x - out.x * r, P.y + tall * 0.5 - out.y * r, P.z - out.z * r); }
    if (!into) { this.stuck = 0; this.through = false; }
    if (into && !this.through || slide.t) {
      let x = P.x, y = P.y, z = P.z, fx = 0, fz = 0;      // f: the way out of the last piece
      for (let pass = 0; pass < 6 && out.d > 1e-5; pass++) {
        const side = hypot(out.x, out.z);
        if (out.y > STEEP) {                                           // on top of it
          if (!slide.t) this.aside(player, side);
          slide.t = SLIDE; y += out.d / out.y;
        } else if (out.y < -STEEP && !player.grounded) { y -= out.d / -out.y; if (player.velocity.y > 0) player.velocity.y = 0; }      // its head against the belly
        else if (side > 1e-3) {
          const d = out.d / max(0.5, side), nx = out.x / side, nz = out.z / side, back = min(0, nx * fx + nz * fz), k = d / max(0.1, 1 - back * back);      // (back into the last piece, in the crook of a leg: out along that one instead, or it goes to and fro between the two)
          x += (nx - fx * back) * k; z += (nz - fz * back) * k; fx = nx; fz = nz;
        }
        else { this.aside(player, side); x += slide.x * out.d; z += slide.z * out.d; }
        this.deepest(x, y, z, r, tall, step);
      }
      if (slide.t) { const back = max(0, -(mx * slide.x + mz * slide.z)) + EASE * dt; x += slide.x * back; z += slide.z * back; }
      let wx = x - P.x, wz = z - P.z; const l = hypot(wx, wz), ease = min(MOST_EASE, EASE * (1 + this.stuck / HURRY)) * dt;
      if (l > 1e-6) { const k = min(1, (max(0, -(mx * wx + mz * wz) / l) + ease) / l); player.moveHorizontal(wx * k, wz * k); }
      const up = y - P.y; if (up > 0) { P.y += min(up, max(0, -my) + EASE * dt); if (player.velocity.y < 0) player.velocity.y = 0; } else if (up < 0) P.y += max(up, -max(0, my));
      this.stuck = this.deepest(P.x, P.y, P.z, r, tall, step) && out.d > DEEP ? this.stuck + dt : 0; this.through = this.stuck > STUCK;
      player.syncMesh();
    }
    was.x = P.x; was.y = P.y; was.z = P.z;
  }

  // which side it slides off: the way it lies already, or else square across the piece it's on, the way it was going. Kept until it's off
  aside(player, side) {
    const { p, on, out, slide } = this, b = out.i * 4;
    if (side > 0.1) { slide.x = out.x / side; slide.z = out.z / side; return; }
    let x = on[out.i] ? p[b + 2] - p[b - 2] : player.velocity.x, z = on[out.i] ? p[b - 4] - p[b] : player.velocity.z; const l = hypot(x, z); if (l < 1e-6) { x = 1; z = 0; } else { x /= l; z /= l; }
    const way = x * player.velocity.x + z * player.velocity.z < 0 ? -1 : 1; slide.x = x * way; slide.z = z * way;
  }
}
