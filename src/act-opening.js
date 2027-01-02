// How an act of the new world opens (?mire=1, ?shore=1, ?coast=1): the camera hovers in over the land, its horizon ahead, and comes round to settle
// behind the jelly, which comes in meanwhile the way it left the act before (act-arrival.js). The jungle's flight (jungle-birth.js) goes the same way, up to the Elderbell's heart.
//
// main.js holds the run while it is `on` (no clock, no bugs, no attacks) and draws it from `frame`, which has flowed into the play camera's
// view by the end, so there is no cut. The opening pick comes after it. A key or a touch hurries it.
// Reduce effects: the play camera from the start, and only the walk.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { HALF, smooth } from './jungle-land.js';
import { isAsleep } from './sfx.js';

const HURRY = 5;                      // how many times as fast when hurried
const ARRIVE = 0.86;                  // how far through it the camera is there; the jelly walks the last of its way into the middle of the view
const STEPS = 24, SPREAD = 6;         // how closely a way is tried: points along it, and rays out from each
// the ways in for an act that is walked into, on either side, the best first: m on from where the jelly starts, m aside, m up. It looks out over the
// middle of the land, at the light on the far horizon, and never leaves the walls of the land (3.6 m: jungle-land.js PLAY)
const WAYS = [{ from: [2.3, 2.7, 0.55], by: [0.9, 1.6, 0.75] }, { from: [2.9, 2.2, 0.5], by: [1.2, 1.2, 0.75] }, { from: [1.6, 2.1, 0.5], by: [0.6, 1.4, 0.8] }], GAZE = [5.5, -1, 0.3];
const LONG = 1 / STEPS;
const V = () => new THREE.Vector3(), A = V(), B = V(), C = V(), D = V();

// A key or a touch hurries `o` along while it runs, but not the press that began it, nor one on a menu over it, nor the page's first
// real one while the browser waits for it to let sound start (an iPhone, after each act's reload): that one brings the voice in (opening-voice.js)
export function hurried(o) {
  let woke = false;
  const hurry = (e) => { if (!woke && e.isTrusted && isAsleep()) { woke = true; return; } if (o.on && o.moves && o.ran > 0.15 && !e.repeat && e.key !== 'Escape') o.hurried = true; };
  addEventListener('keydown', hurry); addEventListener('pointerdown', hurry, true);   // (before a touch button keeps it to itself)
  return (dt) => { o.ran += dt; return o.hurried ? dt * HURRY : dt; };
}

// The camera's way in: a bend from `from` past `by` to wherever the view it ends in is, looking at `gaze` and then as that view does
export class Flight {
  // at(x, z): how high the ground is. ways: { from, by, gaze }, the best first
  constructor(at, ways) { Object.assign(this, { at, ways }); this.way = undefined; this.lift = 0; }

  // the first way with nothing within `room` m of the lens, at the lowest height that any is clear at; none at all: null, and no flight.
  // Branches are thinner than the colliders know (a tree's is its trunk), so theirs are the points they are drawn from (`userData.branches`)
  choose(world, root, end) {
    const room = LOOK.num('opening-room', 0.14), thin = []; this.way = null;
    root.traverse((o) => { if (o.userData.branches) { const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox(); thin.push(g); } });
    for (this.lift = 0; this.lift < 1; this.lift += 0.12) for (const w of this.ways) if (this.clear(world, thin, w, end, room)) { this.way = w; return; }
  }
  clear(world, thin, w, end, room) {
    this.on(w, 0, end, A);
    for (let k = 0; k <= 1; k += LONG) {
      this.on(w, k, end, B);
      const near = room * (1 - 0.6 * smooth(0.75, 1, k));      // (the play camera itself stands closer to things than that)
      if (B.y < this.at(B.x, B.z) + near || Math.max(Math.abs(B.x), Math.abs(B.z)) > HALF - 0.1) return false;
      const far = D.subVectors(B, A).length();
      if (far > 1e-6 && world.castAll(A, D.multiplyScalar(1 / far), far)) return false;
      for (let i = 0; i < SPREAD; i++) { const y = 1 - 2 * (i + 0.5) / SPREAD, a = i * 2.4, r = Math.sqrt(1 - y * y); if (world.castAll(B, D.set(Math.cos(a) * r, y, Math.sin(a) * r), near)) return false; }
      const { x, y, z } = B, n2 = near * near;
      for (const { boundingBox, attributes: { position: { array: p } } } of thin) if (boundingBox.distanceToPoint(B) < near) for (let i = 0; i < p.length; i += 3) { const u = p[i] - x, v = p[i + 1] - y, t = p[i + 2] - z; if (u * u + v * v + t * t < n2) return false; }
      A.copy(B);
    }
    return true;
  }

  // where it is, k of the way along
  on(w, k, end, out) {
    const a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k, up = this.lift * (1 - k * k);
    return out.set(w.from.x * a + w.by.x * b + end.x * c, w.from.y * a + w.by.y * b + end.y * c + up, w.from.z * a + w.by.z * b + end.z * c);
  }

  // puts the camera where it is u of the time through; the camera comes in standing where the flight ends, looking as it will then. see: what it turns to on its way, if anything
  view(camera, u, see = null) {
    if (!this.way) return;
    const k = u * (0.8 + u * (1.4 - 1.2 * u)), g = smooth(0.3, 0.92, u);   // (already gliding as it starts, at rest as it ends)
    camera.getWorldDirection(B);
    this.on(this.way, k, camera.position, A);
    D.subVectors(this.way.gaze, A).normalize();
    if (see) D.lerp(C.subVectors(see, A).normalize(), smooth(0.06, 0.52, u)).normalize().lerp(B, smooth(0.7, 1, u)); else D.lerp(B, g);
    camera.position.copy(A); camera.lookAt(D.add(A));
  }
}

export class WalkIn {
  // comes(walkIn): the way this land is come into, if not on foot (act-arrival.js)
  constructor({ land, start, root }, comes = null) {
    const l = Math.hypot(start.x, start.z), ix = -start.x / l, iz = -start.z / l, y = land.at(start.x, start.z);
    const put = ([ahead, side, up], s) => new THREE.Vector3(start.x + ix * ahead - iz * side * s, y + up, start.z + iz * ahead + ix * side * s);
    Object.assign(this, { land, root, ix, iz, on: false, t: 0, hurried: false, look: V(), end: new THREE.Vector3(start.x, y, start.z) });
    this.comes = comes?.(this) || null; if (this.comes?.ok === false) this.comes = null; const side = this.comes?.side || 1;
    this.flight = new Flight(land.at, WAYS.flatMap(({ from, by }) => [side, -side].map((s) => ({ from: put(from, s), by: put(by, s), gaze: put(GAZE, s) }))));
    this.pace = hurried(this);
  }

  begin(player, calm, world) {
    this.on = true; this.t = this.ran = 0; this.hurried = false; this.calm = calm; this.world = world; this.flight.way = undefined;
    this.walk = LOOK.num('opening-walk', 1.3); this.long = calm ? this.walk : Math.max(this.walk, LOOK.num('opening-seconds', 5));
    this.way = calm ? null : this.comes; this.way?.begin(); this.was = 0; this.swims = { speed: 0, walkSpeed: 1, grounded: false, vy: 0, swim: 0, vel: V() };
    this.place(player, 0);
  }

  // the jelly, on its way in: at its own pace, over the ground as it lies
  place(player, dt) {
    if (this.way) return this.comesIn(player, dt);
    const P = player.position, c = player.cfg, left = Math.min(this.walk, Math.max(0, this.long - this.t)), off = left * c.walkSpeed, goes = left < this.walk;
    P.set(this.end.x - this.ix * off, 0, this.end.z - this.iz * off); P.y = this.land.at(P.x, P.z) + 0.002;
    player.velocity.set(goes ? this.ix * c.walkSpeed : 0, 0, goes ? this.iz * c.walkSpeed : 0); player.grounded = true;
    player.facing = Math.atan2(this.ix, this.iz); player.swim = (player.swim + dt * 1.6) % 1;
    player.syncMesh();
    player.avatar?.update(dt, { speed: goes ? c.walkSpeed : 0, walkSpeed: c.walkSpeed, grounded: true, vy: 0, swim: player.swim, vel: player.velocity, push: goes ? 1 : 0 });
  }

  // ... or as it left the land before
  comesIn(player, dt) {
    const W = this.way, t = Math.max(0, W.secs - Math.max(0, this.long - this.t)), P = player.position, w = this.swims, A = W.place(t); B.copy(P); P.set(A.x, A.y + 0.002, A.z);
    const go = Math.atan2(A.dx, A.dz), off = dt ? Math.atan2(Math.sin(go - player.facing), Math.cos(go - player.facing)) * (1 - Math.exp(-6 * dt)) : go - player.facing; player.facing += off;
    if (dt > 0) w.vel.subVectors(P, B).divideScalar(dt).clampLength(0, 1.2); else w.vel.set(0, 0, 0);
    player.velocity.set(0, 0, 0); player.grounded = true; player.swim = w.swim = (w.swim + dt * 1.2) % 1; w.grounded = !A.swims; w.vy = A.swims ? w.vel.y : 0; w.walkSpeed = player.cfg.walkSpeed; w.speed = Math.min(w.walkSpeed * 1.2, Math.hypot(w.vel.x, w.vel.z));
    player.syncMesh(); player.avatar?.update(dt, w); if (dt > 0 && t > 0) W.moved(this.was, t); this.was = t;
  }

  // one step of it. dt 0: it waits (the pause menu is open)
  step(dt, player) {
    this.moves = dt > 0;                       // (a press on Resume is not a press to hurry it)
    dt = this.pace(dt); this.t += dt;
    this.place(player, dt);
    if (this.t >= this.long) { this.finish(); player.snapToGround(0.05); }
  }

  finish() { this.on = false; }

  // what the play camera looks at meanwhile: where the jelly will stand. So the flight ends at the very spot it was tried to
  get follow() { return this.end; }

  // after the play camera has moved: this frame's view
  frame(camera, player) {
    this.look.copy(player.position).y += player.cfg.height;
    if (!this.calm) {
      if (this.flight.way === undefined) {
        this.flight.choose(this.world, this.root, camera.position.clone());
        if (!this.flight.way && this.way) { this.way = null; this.place(player, 0); this.look.copy(player.position).y += player.cfg.height; }   // (nowhere to fly: it would come in behind the play camera, so it walks in)
      }
      this.flight.view(camera, Math.min(1, this.t / (this.long * ARRIVE)), this.way ? this.look : null);
    }
    return camera.position.distanceTo(this.look);
  }
}
