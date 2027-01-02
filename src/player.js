import * as THREE from 'three';
import { strokeRate } from './swim.js';
import { hitSpot } from './collision.js';
import { tintWithBake } from './baked-light.js';

const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
const GROUND_HIT = hitSpot();   // the ground under a foot, written each frame (World.cast `out`)

// position = the player's feet. The mesh is built so its origin is at the feet too.
export class Player {
  constructor(world, cfg) {
    this.world = world;
    this.cfg = cfg;
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.grounded = false;
    this.facing = 0;
    this.time = 0;

    this.mesh = new THREE.Group();
    this.mesh.name = 'Player';
    this.avatar = null;
    this.peakY = 0;          // highest point since leaving the ground
    this.onLand = null;      // (dropMeters) => void
    this.groundMesh = null;  // the piece under the jelly's feet, as of the last time it looked
    this.onFall = null;      // (fromY, toY) => true if the fall hit something that bounced you (a stomp, run.js): no landing then
    this.climbing = false;
    this.flight = null;      // a vent launch in progress (scripted arc, see launch())
    this.airJumps = 0;       // mid-air jumps left
    this.gliding = false;    // holding jump to drift down (the glide word)
    this.swim = 0;           // bell pulse phase, 0..1; each pulse gives a little surge forward
    this.speed = 0;

    // Ray origins for horizontal collision: just above step height, middle, near top
    this.probeHeights = [cfg.stepHeight + 0.002, cfg.height * 0.5, cfg.height * 0.9];
    // Ground probes: center plus 4 points around the footprint so we don't slip into gaps
    const r = cfg.radius * 0.7;
    this.groundOffsets = [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]];
    this.pushDirs = Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return new THREE.Vector3(Math.sin(a), 0, Math.cos(a));
    });

    this._o = new THREE.Vector3();
    this._d = new THREE.Vector3();
  }

  // Swap the model (see character.js for the avatar interface)
  setAvatar(avatar) {
    if (this.avatar) {
      this.mesh.remove(this.avatar.root);
      this.avatar.dispose();
    }
    this.avatar = avatar;
    tintWithBake(avatar.root);   // a little of the baked light where it swims (baked-light.js)
    this.mesh.add(avatar.root);
  }

  // Put the feet on whatever is below (used right after spawning)
  snapToGround(maxDrop = 1) {
    this._o.set(this.position.x, this.position.y + this.cfg.height * 0.5, this.position.z);
    const hit = this.world.cast(this._o, DOWN, this.cfg.height * 0.5 + maxDrop);
    if (!hit) return;
    this.position.y = hit.point.y;
    this.peakY = hit.point.y;
    this.grounded = true;
    this.syncMesh();
  }

  spawn(p) {
    this.position.copy(p);
    this.velocity.set(0, 0, 0);
    this.flight = null;
    this.avatar?.tentacles?.reset();     // tentacles start on their pose, not dragged from the old spot
    this.avatar?.arms?.reset();
    this.avatar?.settle?.();
    this.peakY = p.y;
    this.grounded = false;
    this.syncMesh();
  }

  // Ride the air from a vent to `to` (a surface point). The arc is scripted, not simulated, so it always
  // lands: one smooth arc (two parabolas meeting flat at the peak) from the vent to `to`, peaking `apex` (a margin over the higher end and `over`, the
  // highest edge between them, a rim) and moving across at an even pace.
  launch(to, over = 0) {
    const from = this.position.clone();
    to = new THREE.Vector3(...to);
    const apex = Math.max(from.y, to.y, over) + this.cfg.ventArcMargin;
    const T = (0.8 + (apex - from.y) * 0.35 + Math.hypot(to.x - from.x, to.z - from.z) * 0.8) * (this.cfg.ventRide ?? 1);
    this.flight = { from, to, apex, T, t: 0, over };
    this.velocity.set(0, 0, 0);
    this.grounded = false;
    this.avatar?.pulse?.();
  }

  updateFlight(dt) {
    const f = this.flight;
    f.t += dt;
    const u = Math.min(1, f.t / f.T);
    const pk = this.cfg.ventArcPeak;   // the peak comes early: the climb clears the furniture beside the vent, the long way down glides onto the top
    const y = u < pk ? f.apex - (f.apex - f.from.y) * ((u - pk) / pk) ** 2 : f.apex - (f.apex - f.to.y) * ((u - pk) / (1 - pk)) ** 2;   // two parabolas meeting flat at the peak
    const w = Math.max(0, (u - this.cfg.ventArcLift) / (1 - this.cfg.ventArcLift)), xz = w * w * w * (w * (6 * w - 15) + 10);   // sideways eases in from a standstill and out to a soft landing
    const prev = this.position.clone();
    this.position.set(f.from.x + (f.to.x - f.from.x) * xz, y, f.from.z + (f.to.z - f.from.z) * xz);
    this.velocity.copy(this.position).sub(prev).divideScalar(Math.max(dt, 1e-4));
    if (u >= 1) {
      this.flight = null;
      this.velocity.set(0, 0, 0);
      this.snapToGround(0.05);
      this.airJumps = this.maxAirJumps ?? 0;
      this.avatar?.land(0.6);
      this.onLand?.(0);
    }
  }

  // env (all optional): speedMul, jumpMul, airJumps (mid-air jumps), vent (a vent underfoot),
  // climb (inside climbable fabric), push (THREE.Vector3 m/s added to movement, e.g. a drain's
  // pull), slow (0..1 speed penalty)
  update(dt, input, cameraYaw, env = {}) {
    const c = this.cfg;
    this.time += dt;
    this.maxAirJumps = env.airJumps ?? 0;
    this.jumpMul = env.jumpMul ?? 1;
    this.gliding = false;

    if (!this.flight && env.vent) this.launch(env.vent.land, env.vent.over);
    if (this.flight) {
      input.consumeJump();
      this.updateFlight(dt);
      this.swim = (this.swim + dt * 1.6) % 1;
      this.syncMesh();
      this.avatar?.update(dt, { speed: 0.1, walkSpeed: c.walkSpeed, grounded: false, vy: this.velocity.y, swim: this.swim, vel: this.velocity });
      return;
    }

    // --- Desired horizontal velocity, relative to the camera --------------
    const axes = input.moveAxes();
    const fwd = new THREE.Vector3(-Math.sin(cameraYaw), 0, -Math.cos(cameraYaw));
    const right = new THREE.Vector3(Math.cos(cameraYaw), 0, -Math.sin(cameraYaw));
    const wish = fwd.multiplyScalar(axes.y).add(right.multiplyScalar(axes.x));
    if (wish.lengthSq() > 1) wish.normalize();
    // Swimming: each stroke of the bell (swim.js) is a surge and then a glide, and the avatar
    // squeezes its bell in time with it. Strokes come faster the harder you push and the higher
    // your move speed. Averages out to walk speed.
    const push = this.wish = Math.min(1, wish.length());   // (`wish`: how hard it is told to swim this frame, 0..1; a hop is 1)
    const before = this.swim;
    this.swim = (this.swim + dt * strokeRate(push, env.speedMul ?? 1)) % 1;
    if (this.swim < before && push > 0.3) this.onStroke?.();
    const walk = c.walkSpeed * (env.speedMul ?? 1) * (1 - (env.slow ?? 0));   // steady: the bell still pulses, the speed doesn't
    wish.multiplyScalar(walk);

    // slipping (soap underfoot): almost no grip, so you keep sliding the way you were going
    // (tumbling, thrown by a hit: the same loss of grip on the ground and in the air)
    this.spin = env.spin || 0;   // a throw's somersault (syncMesh)
    const grip = Math.max(0.95 * (env.tumble ?? 0), (c.hitPush?.slideGrip ?? 0.72) * (env.hitSlide ?? 0));
    const accel = (this.grounded ? c.groundAccel * (1 - 0.88 * (env.slip ?? 0)) : c.airAccel) * (1 - grip);
    const t = 1 - Math.exp(-accel * dt);
    this.velocity.x += (wish.x - this.velocity.x) * t;
    this.velocity.z += (wish.z - this.velocity.z) * t;

    // --- Jump, climbing, updrafts, gravity --------------------------------
    // Jump from the ground, or pulse the bell for a mid-air jump (only with Pen Spring: one per copy)
    // (coyote time: a jump still works just after walking off an edge; a press just before landing
    // is buffered and jumps on touchdown; let go while rising and the jump is cut short)
    // (a slope too steep to stand on gives nothing to push off from: see footing)
    if (this.grounded && !this.slipping) { this.airJumps = this.maxAirJumps; this.coyote = c.coyoteTime ?? 0.1; }
    else this.coyote = Math.max(0, (this.coyote ?? 0) - dt);
    this.jumpBuffered = Math.max(0, (this.jumpBuffered ?? 0) - dt);
    const pressed = input.consumeJump(); if (pressed) this.wish = 1;
    const ground = (this.grounded && !this.slipping) || this.coyote > 0;
    if (pressed && !ground && !(this.airJumps > 0 && !env.climb)) this.jumpBuffered = c.jumpBuffer ?? 0;
    if (pressed || (ground && this.jumpBuffered > 0)) {
      const v = Math.sqrt(2 * c.gravity * c.jumpHeight * (env.jumpMul ?? 1));
      if (ground) {
        this.velocity.y = v;
        this.coyote = 0; this.jumpBuffered = 0;
        this.held = input.jumpHeld; this.cut = false;   // a held jump can be cut short by letting go
        this.grounded = false;
        this.avatar?.pulse?.();
        this.avatar?.takeoff?.();
        this.onJump?.();
      } else if (pressed && this.airJumps > 0 && !env.climb) {
        this.airJumps--;
        this.onAirJump?.();
        this.velocity.y = Math.max(this.velocity.y, v * c.airJumpMul);
        this.held = input.jumpHeld; this.cut = false;
        this.swim = 0;                                   // a big squeeze of the bell
        this.avatar?.pulse?.();
        this.avatar?.takeoff?.();
      }
    }
    if (this.held && !input.jumpHeld) { this.held = false; this.cut = true; }   // let go: from here the rise is cut short
    this.climbing = !!env.climb && input.jumpHeld;
    if (this.climbing) {
      this.velocity.y = c.climbSpeed;
      this.airJumps = this.maxAirJumps;
    } else {
      // a heavier fall than rise, a beat of hang at the top of a held jump, and a short hop if let go
      const vy = this.velocity.y;
      // fall-slow (Feather, env.fallScale): coming down, the whole descent is the usual one slowed to that share: gravity
      // scaled by its square and the hang's band by it, so at every height you fall that share as fast (v = sqrt(2 g s² h)
      // = s v0) and the fastest fall is that share too; rising is untouched
      const fs = vy < 0 ? env.fallScale ?? 1 : 1, band = (c.apexBand ?? 0) * fs;
      const g = vy < -band ? c.fallGravity ?? 1
        : Math.abs(vy) <= band && this.held ? c.apexHang ?? 1
        : vy > 0 && this.cut && !this.blocked ? c.jumpCut ?? 1 : 1;
      this.velocity.y = Math.max(-c.maxFall * fs, vy - c.gravity * g * fs * fs * dt);
      // glide (env.glide: the share of the fall speed left): holding jump in the air while falling drifts down slowly
      this.gliding = env.glide > 0 && input.jumpHeld && !this.grounded && this.velocity.y < 0;
      if (this.gliding) this.velocity.y = Math.max(this.velocity.y, -c.maxFall * Math.min(env.glide, fs));
    }

    // --- Move -------------------------------------------------------------
    const px = env.push ? env.push.x : 0, pz = env.push ? env.push.z : 0;
    // wall-spring (Doorstop, env.onWall): swimming head-on into a wall or furniture, once a frame (never a vent ride's flight)
    this.wallHit = env.onWall && push > 0.3 && !this.climbing && !this.flight ? env.onWall : null;
    let mx = (this.velocity.x + px) * dt, mz = (this.velocity.z + pz) * dt;
    if (this.hills) { const m = this.footing(mx, mz, dt); mx = m.x; mz = m.z; }
    const x0 = this.position.x, z0 = this.position.z;
    if (!this.hills || !this.workFree(mx, mz)) {
      this.moveHorizontal(mx, mz, this.grounded && !this.climbing ? env.onWalk : null);
      this.depenetrate();
    }
    this.wallHit = null;
    // pushing into something: a tap isn't cut short, so it clears the lip it is pressed against (a sink is 14-17 cm deep, a cut tap 10)
    this.blocked = push > 0.3 && Math.hypot(this.position.x - x0, this.position.z - z0) < 0.9 * Math.hypot(mx, mz);
    const wasGrounded = this.grounded;
    const vyBefore = this.velocity.y, yBefore = this.position.y;
    this.moveVertical(dt, this.climbing);
    if (!wasGrounded && vyBefore < 0 && this.onFall?.(yBefore, this.position.y)) { /* bounced (bounce): not a landing */ }
    else if (!this.grounded) this.peakY = wasGrounded ? this.position.y : Math.max(this.peakY, this.position.y);
    else if (!wasGrounded) {
      this.avatar?.land(-vyBefore);
      this.onLand?.(this.peakY - this.position.y);
    }

    // --- Face movement direction -----------------------------------------
    const hv = Math.hypot(this.velocity.x, this.velocity.z);
    this.speed = hv;
    this.fullSpeed = push > 0.9 && hv >= walk * 0.9;   // swimming flat out (while when="moving")
    if (hv > 0.02) {
      const target = Math.atan2(this.velocity.x, this.velocity.z);
      let diff = target - this.facing;
      diff = Math.atan2(Math.sin(diff), Math.cos(diff));
      this.facing += diff * (1 - Math.exp(-c.turnSpeed * dt));
    }

    this.syncMesh();
    this.avatar?.update(dt, { speed: hv, walkSpeed: c.walkSpeed, grounded: this.grounded || this.climbing, vy: this.climbing ? 0 : this.velocity.y, swim: this.swim, vel: this.velocity, push });
  }

  // a stomp (run.js): spring back up from `y` (a bug's back) at full jump speed, mid-air jumps back
  bounce(y, impact) {
    this.position.y = Math.max(this.position.y, y);
    this.velocity.y = Math.sqrt(2 * this.cfg.gravity * this.cfg.jumpHeight * (this.jumpMul ?? 1));
    this.grounded = false; this.held = false; this.cut = false;   // the full bounce, held or not (a tap on a phone too)
    this.airJumps = this.maxAirJumps ?? 0;
    this.peakY = this.position.y;
    this.avatar?.land(impact);
    this.avatar?.pulse?.();
  }

  // it has swum or fallen `deep` into something soft whose skin faces (nx, ny, nz) there (the Elderbell): back out of it, and
  // sprung off it. From above, the full bounce. Returns how hard it hit (m/s)
  spring(nx, ny, nz, deep, speed) {
    const P = this.position, v = this.velocity, hit = -(v.x * nx + v.y * ny + v.z * nz);
    P.x += nx * deep; P.y += ny * deep; P.z += nz * deep;
    if (hit <= 0) return 0;
    const back = hit + speed;
    v.x += nx * back; v.y += ny * back; v.z += nz * back;
    if (ny > 0.5) this.bounce(P.y, hit); else { this.held = false; this.avatar?.land(hit); }
    this.syncMesh();
    return hit;
  }

  // Open hills (this.hills: the ground's height under a point, jungle-land.js). Ground steeper than cfg.maxSlope can't be
  // swum up: the uphill part of a move is taken away, so the jelly slides along the foot of it. If it comes down on
  // such a face it slips to the bottom and can't jump off it. Takes and gives this frame's move
  footing(mx, mz, dt) {
    const at = this.hills, P = this.position, d = 0.03, max = this.cfg.maxSlope, out = this._foot ||= { x: 0, z: 0 };
    const steepAt = (x, z, w = d) => { out.gx = (at(x + w, z) - at(x - w, z)) / (2 * w); out.gz = (at(x, z + w) - at(x, z - w)) / (2 * w); return Math.hypot(out.gx, out.gz); };
    // (it stands on the highest ground under its rim, so on a steep face its middle hangs well clear; a root down a face is no ledge
    // either, but the top of a stone is)
    const off = P.y - at(P.x, P.z), len = Math.hypot(mx, mz), near = off < 0.03 + this.cfg.radius * steepAt(P.x, P.z) || (this.grounded && (off < 0.13 || this.groundMesh?.name === 'jungle ground'));
    this.slipping = false;
    if (near && len > 1e-7) {
      // its leading edge, and halfway there: whichever is too steep turns the move along the slope
      for (const reach of [this.cfg.radius, this.cfg.radius * 0.5, 0]) {
        const s = steepAt(P.x + mx / len * reach, P.z + mz / len * reach), up = (mx * out.gx + mz * out.gz) / (s || 1);
        if (s > max && up > 0) { mx -= out.gx / s * up; mz -= out.gz / s * up; if (Math.hypot(mx, mz) < 1e-7) break; }
      }
    }
    const steep = near && this.velocity.y <= 0 && steepAt(P.x, P.z) > max;
    // (caught in a crease or on a stone for a moment, it goes the way the wider ground falls; still caught after a second, it may jump)
    this.heldUp = steep && P.y > (this.slipY ?? 0) - 0.05 * dt ? (this.heldUp ?? 0) + dt : 0;
    this.slipY = P.y;
    if (steep) {
      this.slipping = this.heldUp < 1;
      const s = steepAt(P.x, P.z, this.heldUp > 0.1 ? 0.12 : d) || 1, v = this.cfg.slipSpeed * dt;
      mx -= out.gx / s * v; mz -= out.gz / s * v;
    }
    out.x = mx; out.z = mz;
    return out;
  }

  // Wedged in a crease of a cliff, its rim on both sides: with nothing but the ground itself in the way, it is eased out
  // over the ground instead of round it. True if it was moved
  workFree(mx, mz) {
    const P = this.position, at = this.hills, len = Math.hypot(mx, mz);
    if (!(this.heldUp > 0.1) || len < 1e-7) return false;
    this._d.set(mx / len, 0, mz / len);
    for (const h of this.probeHeights) { const hit = this.world.cast(this._o.set(P.x, P.y + h, P.z), this._d, this.cfg.radius + len); if (hit && hit.mesh !== this.groundMesh) return false; }
    P.x += mx; P.z += mz;
    for (const [x, z] of this.groundOffsets) P.y = Math.max(P.y, at(P.x + x, P.z + z));
    return true;
  }

  moveHorizontal(dx, dz, onWalk = null) {
    const len = Math.hypot(dx, dz);
    if (len < 1e-8) return;
    // Sub-step so we never move more than half a radius per step (no tunneling)
    const steps = Math.max(1, Math.ceil(len / (this.cfg.radius * 0.5)));
    const step = new THREE.Vector3(dx / steps, 0, dz / steps);
    for (let i = 0; i < steps; i++) this.tryMove(step.clone(), onWalk);
  }

  // Move by v, sliding along whatever we hit.
  tryMove(v, onWalk = null) {
    const r = this.cfg.radius;
    for (let iter = 0; iter < 3; iter++) {
      const len = v.length();
      if (len < 1e-8) return;
      const dir = this._d.copy(v).divideScalar(len);

      let nearest = null;
      for (const h of this.probeHeights) {
        this._o.set(this.position.x, this.position.y + h, this.position.z);
        const hit = this.world.cast(this._o, dir, r + len);
        if (hit && (!nearest || hit.distance < nearest.distance)) nearest = hit;
      }

      if (!nearest) { onWalk?.(this.position, dir, len); this.position.add(v); return; }

      const allowed = Math.max(0, nearest.distance - r);
      if (allowed > 1e-8) onWalk?.(this.position, dir, allowed);
      this.position.addScaledVector(dir, allowed);

      const n = nearest.normal;
      n.y = 0;
      if (n.lengthSq() < 1e-8) return;
      n.normalize();
      if (this.wallHit && dir.dot(n) < -0.6) { const f = this.wallHit; this.wallHit = null; f(n, nearest.point); }   // head-on, not sliding along it
      v.multiplyScalar(1 - allowed / len);
      v.addScaledVector(n, -v.dot(n));
    }
  }

  // Push out of walls we've ended up too close to (corners, diagonal slides).
  depenetrate() {
    const r = this.cfg.radius;
    this._o.set(this.position.x, this.position.y + this.cfg.height * 0.5, this.position.z);
    for (const d of this.pushDirs) {
      const hit = this.world.cast(this._o, d, r);
      if (hit) this.position.addScaledVector(d, -(r - hit.distance));
    }
  }

  moveVertical(dt, ignoreCeiling = false) {
    const c = this.cfg;
    const vy = this.velocity.y;
    const half = c.height * 0.5;

    if (vy > 0 && ignoreCeiling) {       // climbing: you're gripping fabric, not bumping into it
      this.position.y += vy * dt;
      this.grounded = false;
      return;
    }
    if (vy > 0) {
      // Ceiling check
      this._o.set(this.position.x, this.position.y + half, this.position.z);
      const hit = this.world.cast(this._o, UP, half + vy * dt);
      if (hit) {
        this.position.y += Math.max(0, hit.distance - half);
        this.velocity.y = 0;
      } else {
        this.position.y += vy * dt;
      }
      this.grounded = false;
      return;
    }

    // Falling or standing: find the highest ground under our footprint
    const snap = this.grounded ? c.stepHeight : 0;
    const far = half + Math.max(0, -vy * dt) + snap;
    let groundY = -Infinity;
    for (const [ox, oz] of this.groundOffsets) {
      this._o.set(this.position.x + ox, this.position.y + half, this.position.z + oz);
      const hit = this.world.cast(this._o, DOWN, far, null, false, GROUND_HIT);
      if (hit && this._o.y - hit.distance > groundY) { groundY = this._o.y - hit.distance; this.groundMesh = hit.mesh; }   // (what a landing sounds like)
    }

    if (groundY > -Infinity) {
      this.position.y = groundY;
      this.velocity.y = 0;
      this.grounded = true;
    } else {
      this.position.y += vy * dt;
      this.grounded = false;
    }
  }

  // spin (radians, run.js thrownSpin): a throw's somersault, turned about the jelly's middle along the way it faces
  syncMesh() {
    this.mesh.position.copy(this.position);
    this.mesh.rotation.y = this.facing;
    const a = this.spin || 0;
    this.mesh.rotation.x = a;
    if (a) {
      this.mesh.rotation.order = 'YXZ';
      const h = this.cfg.height * 0.5;
      this.mesh.position.y += h - h * Math.cos(a);
      this.mesh.position.x -= Math.sin(this.facing) * h * Math.sin(a);
      this.mesh.position.z -= Math.cos(this.facing) * h * Math.sin(a);
    }
  }
}
