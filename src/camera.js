import * as THREE from 'three';
import { original } from './lite-materials.js';
import { hitSpot } from './collision.js';

// Orbit camera that follows the player from a fixed angle and distance (look.css --camera-tilt,
// --camera-distance): it never tilts or snaps on its own, because a view that moves under you
// throws your aim off. The walls, floors and ceilings (userData.structural, tagged in the baked
// apartment: tools/exporter.js) are never faded: they seal the rooms, and a faded wall showed the
// night outside. Instead the camera keeps inside them by dollying in along the same view: it looks
// a little ahead along the turn and the jelly's motion and glides in to be there in time (lookAhead),
// at once only if a wall is reached sooner than that, and eases back out once it's clear (clearTo, update). Whatever else
// would block the view fades out: furniture
// over the jelly (the coffee table, the media console) and anything
// between the camera and the jelly (a sofa back, a door), solid again once it's
// clear. Five rays to the camera, not one, so a wall at the frame's edge counts too, and each
// ray looks through a few layers (a shelf, then the cabinet behind it). A faded piece stays faded
// for HOLD s after it's last in the way, so pieces don't flicker in and out as the rays sweep past
// them. Small items (no larger than twice the jelly's height, cfg.minFadeSize), thin flat items
// lying on the floor (rugs, mats, pet pads/bowls), and open pieces tagged userData.staySolid (the
// Baby play gym) stay solid: they never need to turn see-through to see the jelly.
const SEE_THROUGH = 0.22;      // how solid a faded piece of furniture or wall looks
const HOLD = 0.4;
const MIN_FADE = 0.08925 * 2;  // fallback cutoff (2x jelly height at scale 1) if cfg.minFadeSize isn't set
const FLAT_FLOOR = 0.05;       // m above y=0: thin items lying flat on the floor never hide the jelly
const BODY = 0.05;             // m round the jelly's middle that nothing of the shell may hide (clearBacks)
const SLIDE = 0.36;            // m: the furthest on from the jelly a fight's view with `rises` stands
const OVERHEAD = 1.5;          // rad: the steepest it tilts to stay out of open land (just short of straight down)
const LAYERS = 5;              // how many things one ray may look through
const UP = new THREE.Vector3(0, 1, 0);
const NONE = [];
const _box = new THREE.Box3();
const _size = new THREE.Vector3();
const _scale = new THREE.Vector3();
// True for pieces that never fade: staySolid pieces, thin flat items on the floor, or items <= minSize (2x the jelly).
// Instanced meshes (e.g. sideboard flutes) inherit their parent's fade unless explicitly tagged staySolid.
const staysSolid = (m, minSize) => {
  if (m.userData.staySolid) return true;
  if (m.isInstancedMesh) return false;
  const g = m.geometry;
  if (!g) return false;
  if (!g.boundingBox) g.computeBoundingBox();
  _box.copy(g.boundingBox).applyMatrix4(m.matrixWorld);
  if (_box.min.y < FLAT_FLOOR && _box.max.y <= FLAT_FLOOR) return true;
  g.boundingBox.getSize(_size).multiply(m.getWorldScale(_scale));
  return Math.max(Math.abs(_size.x), Math.abs(_size.y), Math.abs(_size.z)) <= minSize;
};

// A see-through copy of a material. A faded piece is drawn over the room behind it, so every pixel
// of it is lit twice (it, then what's behind): a sofa back filling half a phone screen cost a fifth
// of the frame. So a lit (standard) material fades as a plain diffuse one, which side by side
// looks the same at that faintness at a fraction of the work per lamp, and it's drawn in one pass
// (three.js draws a see-through two-sided piece twice, back faces then front).
const LAMBERT = ['color', 'map', 'lightMap', 'lightMapIntensity', 'aoMap', 'aoMapIntensity', 'emissive', 'emissiveMap', 'emissiveIntensity',
  'bumpMap', 'bumpScale', 'normalMap', 'normalMapType', 'normalScale', 'displacementMap', 'displacementScale', 'displacementBias',
  'alphaMap', 'wireframe', 'flatShading', 'fog'];
const faded = (from) => {
  const mat = original(from);   // Low's plain copy fades as its original does: the same see-through shader on every tier
  let c;
  if (mat.isMeshStandardMaterial) {
    c = THREE.Material.prototype.copy.call(new THREE.MeshLambertMaterial(), mat);
    for (const k of LAMBERT) c[k] = mat[k]?.isColor || mat[k]?.isVector2 ? mat[k].clone() : mat[k];
    c.forceSinglePass = true;   // (only these: any other copy keeps its own shaders, which a boss's warm-up may have built already)
  } else c = mat.clone();
  c.onBeforeCompile = mat.onBeforeCompile;   // clone() leaves it out: the baked corner shadows (baked-ao.js) stay on
  c.transparent = true;
  c.depthWrite = false;
  c.userData.solid = mat.opacity;
  return c;
};
// A kept copy brought up to date with its material before it's used again (a lamp's glow or a texture
// may have changed since): a new texture slot rebuilds its shader, as a new copy would have
const refresh = (c, from) => {
  const mat = original(from);
  for (const k of LAMBERT) {
    if (!(k in c) || !(k in mat)) continue;
    const v = mat[k];
    if (c[k]?.copy && (v?.isColor || v?.isVector2)) c[k].copy(v);
    else if (c[k] !== v) { if (!!c[k] !== !!v) c.needsUpdate = true; c[k] = v; }
  }
  if (c.onBeforeCompile !== mat.onBeforeCompile) { c.onBeforeCompile = mat.onBeforeCompile; c.needsUpdate = true; }   // (baked-ao.js may have set a new one since)
  c.userData.solid = mat.opacity;
};
const SEE_KEPT = 64;   // pieces whose see-through copies are kept for their next fade (past it, the least recent go)

// The player's Settings picks for turning the view: speed (Slow .6, Normal 1, Fast 1.5 times) and Invert Y
export const view = { speed: 1, invertY: false };

export class ThirdPersonCamera {
  constructor(camera, world, cfg) {
    this.camera = camera;
    this.world = world;
    this.cfg = cfg;
    this.yaw = 0;
    this.pitch = cfg.pitch ?? 0.35;   // the tilt (the player can change it with the mouse; nothing else does)
    this.viewPitch = this.pitch;
    this.distance = cfg.distance;
    this.currentDistance = cfg.distance;   // the distance it's at now (this.distance, unless a fight view is easing in)
    // A boss's fight view ({ distance, pitch, ahead }: the shark's, look.css): while it's set the
    // view eases to it, and back to the player's own once it's cleared (run.js sets it for the
    // fight). `ahead`: it aims that far ahead of the jelly instead of at it, so what's in front (a
    // boss standing taller than you) is in frame with the jelly low in it. `rise` and `wide`, for a tall one
    // with your back to a wall: the more the wall takes of its distance, the higher it aims (m) and the wider it sees (degrees)
    this.fight = null;
    this.wide = 0;             // degrees wider than usual it sees now (systems.js sets the lens)
    this.fightK = 0;           // 0: the player's view .. 1: the fight's
    this._fightView = null;    // the last fight view, to ease back out of
    this._seen = { pitch: 0, distance: 0, ahead: 0, up: 0, rise: 0, wide: 0, rises: 0 };   // the fight view as it is now: _fightView, or on the way to it from the one before (`rises`: 0 .. 1)
    this._gap = { ...this._seen }; this._way = 0;   // how far off it was when it took over, and how much of the way is left (1 .. 0)
    // A first run's opening look at the room (run.js): `intro` is how far back and up the view still is
    // (0..1, eased out over its seconds); any camera input from the player cuts it short
    this.intro = 0;
    this.introSeconds = 2;
    this.focus = new THREE.Vector3();
    this._dir = new THREE.Vector3();
    this._side = new THREE.Vector3();
    this._up = new THREE.Vector3();
    this._ray = new THREE.Vector3();
    this._end = new THREE.Vector3();
    this.over = new Set();     // what the rays found: over the jelly, or between it and the camera
    this.solid = new Set();    // ...of which these stay solid: small (<= 2x jelly), flat on the floor, or tagged staySolid
    this._jelly = new THREE.Vector3();   // where the jelly is now (the focus follows a little behind it)
    this.keep = new Map();     // mesh -> how solid: kept faint whether in the way or not (a boss fight's seeThrough: the Clog's curtain and door)
    this._fades = new Map();   // mesh -> { mats: its own material(s), see: the fading copies, k: opacity }
    this._see = new Map();     // mesh -> { mats, see }: its see-through copies, kept for its next fade (least recent first)
    // true while the jelly rides a vent (systems.js): nothing new starts fading, what's faded stays
    // faded while it's in the way. The ride sweeps the jelly up through a whole cabinet in a second,
    // and on a phone the 20 to 30 see-through copies that started at once dropped frames
    this.holdFades = false;
    this.pull = 0;             // m the clearance has dollied the camera in by (0: the view as asked for)
    this._hold = 0;            // s left before the camera starts easing back out
    this.fixtureHit = false;   // the last clearTo stopped at a fixture that never fades (the kitchen) or a door leaf, not a wall
    this.lift = 0;             // 0..1: how far the view has tilted steeper to look over such a fixture
    this.hills = null;         // on open land (the jungle and the Sourmere): how high the ground is at (x, z). What rises behind the jelly is looked over, not backed into
    this.rise = 0;             // rad steeper a fight's view with `rises` looks for the same
    this.slide = 0;            // m it then stands further on than the jelly, where even straight overhead is under something that leans
    this.steep = 0;            // rad steeper it looks for that
    this._rayEnd = new THREE.Vector3();
    this._hit = hitSpot();
    this.wallNeed = 0;         // the least pull that keeps the lens in front of the walls (the last clearTo): never eased
    this.cut = true;           // the next update is somewhere new: no glide from the last view
    this.turn = 0;             // rad/s the view is turning, smoothed (lookAhead)
    this._yaw = 0; this._round = 1;
    this._move = new THREE.Vector3();   // m/s the focus is moving, smoothed
    this._was = new THREE.Vector3();
    this._due = Infinity;      // s until what lookAhead found is in the way
    this.soon = 0;             // the pull that will take
    this.conceal = () => {};   // clearBacks
    this._backs = new Set(); this._wasBacks = new Set(); this._through = new Set();
  }

  // With the jelly's back to a wall the lens stops at clearMin, a little way into it, and sees out through the wall's
  // unseen inside. But it comes out behind a door leaf (too thin), or in a corner behind the wall next to it, and saw only
  // their backs. So a piece of the shell isn't drawn while its back stands between the lens and the jelly (one ray to its
  // middle, four round it). conceal(node, on): StaticBatches', set by main.js
  clearBacks(squeezed) {
    const was = this._backs, now = this._backs = this._wasBacks;
    now.clear();
    if (squeezed) {
      const lens = this.camera.position, r = BODY;
      this._side.crossVectors(this._dir, UP).normalize();
      this._up.crossVectors(this._side, this._dir);
      for (let i = 0; i < 5; i++) {
        this._end.copy(this.focus);
        if (i) this._end.addScaledVector(this._side, i & 1 ? r : -r).addScaledVector(this._up, i & 2 ? r : -r);
        const far = this._ray.subVectors(this._end, lens).length();
        this._ray.multiplyScalar(1 / far);
        this._through.clear();
        for (let k = 0; k < LAYERS; k++) {
          const h = this.world.cast(lens, this._ray, far, this._through, true, this._hit);
          if (!h) break;
          this._through.add(h.mesh);
          // the jelly in front of this face: a wall it is beside, seen from the room
          const n = h.normal, face = n.dot(this._ray) > 0 ? -1 : 1;
          if (face * n.dot(this._end.subVectors(this.focus, h.point)) >= 0) continue;
          now.add(h.mesh.parent?.name.startsWith('door-') ? h.mesh.parent : h.mesh);
        }
      }
    }
    for (const o of was) if (!now.has(o)) this.conceal(o, false);
    for (const o of now) if (!was.has(o)) this.conceal(o, true);
    this._wasBacks = was;
  }

  // How far out along dir (unit, from the focus) the lens can sit with a wall, floor or ceiling in the
  // way: `want`, or less. Five rays, the lens' centre and four points round it, reach past the lens
  // by the approach band: the dolly eases in over that band (so it is under way when the lens gets to
  // the wall) and is cut off at the wall less the margin (near plane and shake). Never closer than clearMin.
  clearTo(dir, want) {
    const c = this.cfg, m = c.clearMargin;
    this.wallNeed = 0;
    if (!m) return want;
    this._side.crossVectors(dir, UP);
    if (this._side.lengthSq() < 1e-6) this._side.set(1, 0, 0);
    this._side.normalize();
    this._up.crossVectors(this._side, dir).normalize();
    const reach = want + c.clearBand + m;
    let room = Infinity, wall = Infinity;
    this.fixtureHit = false;
    for (let i = 0; i < 5; i++) {
      const end = this._rayEnd.copy(this.focus).addScaledVector(dir, reach);
      if (i) end.addScaledVector(this._side, i & 1 ? m : -m).addScaledVector(this._up, i & 2 ? m : -m);
      const len = this._ray.subVectors(end, this.focus).length();
      this._ray.multiplyScalar(1 / len);
      // fixtures that never fade (the kitchen) stop the lens too, except what a boss fight keeps faint
      const h = this.world.cast(this.focus, this._ray, len, this.keep, this.fight ? true : 2, this._hit);
      if (h) {
        const r = h.distance * this._ray.dot(dir);
        if (r < room) { room = r; this.fixtureHit = !h.mesh.userData.structural || !!h.mesh.parent?.name.startsWith('door-'); }   // an open door standing in a room is in the way like a counter: look over it
        if (h.mesh.userData.structural) wall = Math.min(wall, r);
        else if (want - r + m > this.pull) {   // about to glide in through a counter: the wall behind it still counts
          const w = this.world.cast(this.focus, this._ray, len, this.keep, true, this._hit);
          if (w) wall = Math.min(wall, w.distance * this._ray.dot(dir));
        }
      }
    }
    const least = Math.min(want, c.clearMin);
    this.wallNeed = want - Math.max(Math.min(want, wall - m), least);
    if (room === Infinity) return want;
    const spare = room - m - want, k = THREE.MathUtils.clamp(spare / c.clearBand, 0, 1);
    const eased = want - c.clearEase * (1 - k * k * (3 - 2 * k));
    return Math.max(Math.min(eased, room - m), least);
  }

  // How fast (m/s) the camera has to be coming in now to be clear, gliding evenly, of what the turn and
  // the jelly's motion are about to put in the way (0: nothing). One ray per time in clearLook, from the
  // focus to where the lens' leading edge will be. A blocker first shows at the furthest time, so its
  // time left is counted down from there, held between the rays that see it and the ones that don't yet.
  lookAhead(dt, pitch) {
    const c = this.cfg, want = this.currentDistance, times = c.clearLook;
    let clear = 0, rate = 0, first = true;
    this.soon = 0;
    if (c.clearMargin && (Math.abs(this.turn) > 0.2 || this._move.lengthSq() > 0.01)) for (const t of times) {
      const yaw = this.yaw + THREE.MathUtils.clamp(this.turn * t, -2, 2), cp = Math.cos(pitch), sx = Math.sin(yaw), sz = Math.cos(yaw);
      const end = this._rayEnd.set(sx * cp, Math.sin(pitch), sz * cp).multiplyScalar(want + c.clearMargin).addScaledVector(this._move, t);
      const lead = Math.abs(this.turn) > 0.2 ? Math.sign(this.turn) * c.clearMargin : 0;
      end.x += sz * lead; end.z -= sx * lead;
      const len = end.length(), h = this.world.cast(this.focus, end.multiplyScalar(1 / len), len, this.keep, this.fight ? true : 2, this._hit);
      if (!h) { if (first) clear = t; continue; }
      let due = t;
      if (first) { first = false; due = this._due = THREE.MathUtils.clamp(this._due - dt, clear, t); }
      const need = want - Math.max((h.distance / len) * want - c.clearMargin, Math.min(want, c.clearMin));
      this.soon = Math.max(this.soon, need);
      rate = Math.max(rate, (need - this.pull) / Math.max(due, dt));
    }
    if (first) this._due = Infinity;
    return Math.min(rate, c.clearSpeed);
  }

  // What's right over the jelly, and what's between it and the camera: up to LAYERS things along
  // the ray from the jelly to the camera, along the ray straight up and along four more to the
  // camera's corners. The jelly-to-camera ray goes first and starts at the jelly itself (the focus
  // lags it in a jump).
  findOver(camPos) {
    this.over.clear(); this.solid.clear();
    if (this.cfg.seeThrough === false) return;
    const dir = this._dir.subVectors(camPos, this._jelly), far = dir.length();
    if (far < 1e-6) return;
    dir.multiplyScalar(1 / far);
    const r = this.cfg.clearRadius ?? 0.015;
    this.look(this._jelly, dir, far + r);
    this.look(this.focus, UP, this.currentDistance);
    this._side.crossVectors(dir, UP);
    if (this._side.lengthSq() < 1e-6) this._side.set(1, 0, 0);
    this._side.normalize();
    this._up.crossVectors(this._side, dir).normalize();
    for (let i = 0; i < 4; i++) {
      this._end.copy(camPos).addScaledVector(this._side, i & 1 ? r : -r).addScaledVector(this._up, i & 2 ? r : -r);
      const len = this._ray.subVectors(this._end, this.focus).length();
      this.look(this.focus, this._ray.multiplyScalar(1 / len), len + r);
    }
  }

  look(from, dir, far) {
    const minFade = this.cfg.minFadeSize ?? MIN_FADE;
    for (let i = 0; i < LAYERS; i++) {
      const h = this.world.cast(from, dir, far, this.over);
      if (!h?.mesh) return;
      const m = h.mesh, keepSolid = staysSolid(m, minFade);
      this.over.add(m);
      if (keepSolid) this.solid.add(m);
      if (m.userData.noCameraFade || keepSolid) continue;   // it never fades, so nor do its instanced parts (the arena's floor tiles and records, act4-arena.js)
      // and the instanced parts of the same piece (a sideboard's flutes): nothing collides with
      // instanced meshes, so no ray finds them. They fade like the piece they're part of
      const kin = m.parent && !m.parent.isScene ? m.parent.children : NONE;   // not the scene's: the bugs are instanced
      for (let k = 0; k < kin.length; k++) {
        if (!kin[k].isInstancedMesh || !kin[k].visible) continue;
        this.over.add(kin[k]);
      }
    }
  }

  // Fade what's in the way out, and back in (on its own material again) once it's clear
  fade(dt) {
    if (!this.holdFades) for (const m of this.over) if (!this.solid.has(m)) this.startFade(m);
    for (const m of this.keep.keys()) this.startFade(m);
    for (const [m, f] of this._fades) {
      if ((this.over.has(m) && !this.solid.has(m)) || this.keep.has(m)) f.hold = HOLD; else f.hold -= dt;
      const goal = f.hold > 0 ? this.keep.get(m) ?? SEE_THROUGH : 1;
      f.k += (goal - f.k) * (1 - Math.exp(-10 * dt));
      if (goal === 1 && f.k > 0.98) { this.unfade(m, f); continue; }
      for (const s of [].concat(f.see)) s.opacity = s.userData.solid * f.k;
    }
  }

  startFade(m) {
    const kept = this.keep.has(m);
    if (m.userData.structural || (!kept && (m.userData.noCameraFade || staysSolid(m, this.cfg.minFadeSize ?? MIN_FADE))) || this._fades.has(m)) return;
    const mats = m.material;
    // a piece fades again and again as the jelly moves: its copies from last time, unless its material changed
    let was = this._see.get(m);
    this._see.delete(m);
    if (was?.mats === mats) {
      [].concat(was.see).forEach((c, i) => refresh(c, [].concat(mats)[i]));
      for (let i = 0; i < was.rolls; i++) Math.random();   // the rolls making them took (three's uuids), so a seeded run plays on as before
    } else {
      if (was) for (const c of [].concat(was.see)) c.dispose();
      const real = Math.random; let n = 0;
      Math.random = () => (n++, real());
      try { was = { mats, see: Array.isArray(mats) ? mats.map(faded) : faded(mats) }; } finally { Math.random = real; }
      was.rolls = n;
    }
    this._see.set(m, was);
    for (const [o, w] of this._see) {
      if (this._see.size <= SEE_KEPT) break;
      if (this._fades.has(o) || o === m) continue;
      for (const c of [].concat(w.see)) c.dispose();
      this._see.delete(o);
    }
    const see = was.see;
    this._fades.set(m, { mats, see, k: 1, hold: 0 });
    m.material = see;
    // High's N8AO draws every see-through thing again to keep its shading off them; a faded piece
    // is mostly the room behind it, so that room's shading may show through it, and it's drawn once
    m.userData.treatAsOpaque = true;
  }

  // the piece on its own material again (its see-through copies wait in _see for its next fade)
  unfade(m, f) {
    m.material = f.mats;
    delete m.userData.treatAsOpaque;
    this._fades.delete(m);
  }

  // Everything faded back on its own material at once (the layout editor opening)
  unfadeAll() { for (const [m, f] of this._fades) this.unfade(m, f); this.clearBacks(false); }

  // Keep these meshes faint (opacity: how solid) until dropKeep: they fade like anything in the way
  keepFaint(meshes, opacity) { for (const m of meshes) this.keep.set(m, opacity); }

  // Kept pieces solid again at once (a new run), on their own materials
  dropKeep() {
    for (const m of this.keep.keys()) {
      const f = this._fades.get(m);
      if (f) this.unfade(m, f);
    }
    this.keep.clear();
  }

  // Unit vector from the focus toward the camera at this tilt
  dirAt(pitch, out) {
    const cp = Math.cos(pitch);
    return out.set(Math.sin(this.yaw) * cp, Math.sin(pitch), Math.cos(this.yaw) * cp);
  }

  // the least tilt, from `pitch` up to `max`, at which nothing of the land stands between the jelly and a lens this far off
  overHills(pitch, distance, max, step) {
    const c = this.cfg, far = distance + c.clearMargin, d = this._ray;
    if (this.hills(this.focus.x, this.focus.z) > this.focus.y) return pitch;   // (in under a root: no tilt looks over that)
    for (;; pitch += step) {
      if (pitch >= max) return max;
      this.dirAt(pitch, d);
      let k = 0.2; while (k <= 1 && this.focus.y + d.y * far * k > this.hills(this.focus.x + d.x * far * k, this.focus.z + d.z * far * k) + c.clearMargin) k += Math.min(0.1, 0.09 / far);
      if (k > 1) return pitch;
    }
  }

  // the same for a ride (a fight's view with `over`: the jelly is carried across the land): the most tilt it needs here or anywhere it is about to be
  overWay(pitch, distance) {
    const { x, y, z } = this.focus, M = this._move; let most = pitch;
    for (let t = 0; t < 0.7; t += 0.13) {
      const u = x + M.x * t, v = z + M.z * t; this.focus.set(u, Math.max(y + Math.min(0, M.y) * t, this.hills(u, v) + this.cfg.height), v);
      most = Math.max(most, this.overHills(pitch, distance, OVERHEAD, 0.05));
    }
    this.focus.set(x, y, z); return most;
  }

  update(dt, mouse, target) {
    const c = this.cfg;
    const turn = c.sensitivity * view.speed;
    this.yaw -= mouse.x * turn;
    this.pitch = THREE.MathUtils.clamp(this.pitch + mouse.y * turn * (view.invertY ? -1 : 1), c.minPitch, c.maxPitch);
    this.distance = THREE.MathUtils.clamp(this.distance * (1 + mouse.wheel * 0.1), c.minDistance, c.maxDistance);
    const last = this._fightView, F = this._seen, G = this._gap;
    if (this.fight) this._fightView = this.fight;
    // one fight view straight after another (an Elite's, then the ride's to the Boss) eases over too, from what was last seen
    if (last && last !== this._fightView) { this._way = 1; for (const n in F) G[n] = F[n] - (this._fightView[n] || 0); }
    this.fightK += ((this.fight ? 1 : 0) - this.fightK) * (1 - Math.exp(-2.5 * dt));
    if (!this.fight && this.fightK < 1e-3) { this.fightK = 0; this._fightView = null; }
    const k = this._fightView ? this.fightK : 0, w = this._way = Math.max(0, this._way - dt / 1.4), left = w * w * (3 - 2 * w);   // (smoothstep, as the opening's)
    for (const n in F) F[n] = k ? (this._fightView[n] || 0) + G[n] * left : 0;
    this.viewPitch = k ? this.pitch + (F.pitch - this.pitch) * k : this.pitch;
    this.currentDistance = k ? this.distance + (F.distance - this.distance) * k : this.distance;
    // a fight view with `toward` (a point that moves) comes round by itself till that stands before the jelly, `turn` rad/s at the most; not for a second after the player has turned it
    this._hands = mouse.x ? 0 : (this._hands ?? 9) + dt;
    if (k && this.fight?.toward && this._hands > 1) {
      const { toward, turn } = this.fight, x = this.focus.x - toward.x, z = this.focus.z - toward.z; let off = Math.atan2(x, z) - this.yaw; off = Math.atan2(Math.sin(off), Math.cos(off));
      if (Math.abs(off) > 2.6 && off * this._round < 0) off += 2 * Math.PI * this._round;      // (right behind: it goes on the way it was going)
      this._round = Math.sign(off) || 1; const go = Math.min(turn, Math.max(0, Math.abs(off) - 0.45) * 2) * Math.min(1, Math.hypot(x, z) / 0.35) * k;
      this.yaw += this._round * (this._swing = (this._swing || 0) + (go - (this._swing || 0)) * (1 - Math.exp(-4 * dt))) * dt;
    } else this._swing = 0;
    if (this.intro) {
      this.intro = Math.max(0, this.intro - dt / ((mouse.x || mouse.y || mouse.wheel) ? 0.25 : this.introSeconds));
      const e = this.intro * this.intro * (3 - 2 * this.intro);   // smoothstep: settles gently
      this.viewPitch += c.introPitch * e;
      this.currentDistance += c.introDistance * e;
    }

    // Smooth follow on the focus point
    this._jelly.set(target.x, target.y + c.height, target.z);
    this.focus.lerp(this._jelly, 1 - Math.exp(-20 * (1 - (this.lag || 0)) * dt));   // lag (0 to 1, run.js): a thrown jelly is followed a touch late

    // how the view is moving, for lookAhead (a jump to another heading or place is a cut, not a motion)
    const turned = this.yaw - this._yaw;
    this._ray.subVectors(this.focus, this._was);
    if (Math.abs(turned) > 1 || this._ray.lengthSq() > 0.04) this.cut = true;
    const cut = this.cut;
    if (cut) { this.turn = 0; this._move.set(0, 0, 0); this._due = Infinity; }
    else if (dt > 0) {
      const smooth = 1 - Math.exp(-c.clearSense * dt);
      this.turn += (turned / dt - this.turn) * smooth;
      this._move.lerp(this._ray.multiplyScalar(1 / dt), smooth);
    }
    this.cut = false; this._yaw = this.yaw; this._was.copy(this.focus);

    const over = !!(k && this.hills && this.fight?.over);
    if (this.hills) {
      const yaw = this.yaw, own = over ? this.overWay(this.viewPitch, this.currentDistance) : k ? 0 : this.overHills(this.viewPitch, this.currentDistance, c.maxPitch, 0.05);
      this.yaw += THREE.MathUtils.clamp(this.turn * 0.2, -1, 1);   // and what the turn is about to bring round
      const want = Math.max(own, this.overHills(this.viewPitch, c.clearMin, OVERHEAD, 0.05)) - this.viewPitch;
      this.yaw = yaw;
      this.steep = cut ? want : this.steep + (want - this.steep) * (1 - Math.exp(-(over && want > this.steep ? 7 : c.fixtureRate) * dt));
      // the land isn't drawn from beneath, so a lens in it sees out through the whole map: it is steep enough at once
      // (in a fight's view too) for the closest the lens comes, and clearTo keeps it in front of the land from there out
      this.viewPitch = over ? Math.min(OVERHEAD, this.viewPitch + this.steep) : Math.max(this.viewPitch + this.steep, this.overHills(this.viewPitch, c.clearMin, OVERHEAD, 0.01));   // (a ride's lens never comes close)
    }
    // a fight's view with `rises` tilts up to look over what is behind the jelly before it comes any closer, and back down once it could see from a little lower
    if (k && F.rises) {
      const blocked = (up) => { this.dirAt(this.viewPitch + up, this._dir); return this.currentDistance - this.clearTo(this._dir, this.currentDistance) > c.clearEase + 0.01; }, most = OVERHEAD - this.viewPitch;
      if (!over) {   // (a ride looks over the land its own way: what is left of the tilt only goes out)
        if (cut) for (this.rise = 0; this.rise < most && blocked(this.rise); this.rise += 0.1);
        else if (blocked(this.rise)) this.rise += 4 * dt;
        else if (this.rise > 0 && !blocked(Math.max(0, this.rise - 0.15))) this.rise -= 1.5 * dt;
      }
      this.rise = THREE.MathUtils.clamp(this.rise, 0, Math.max(0, most)); this.viewPitch += this.rise * k * F.rises;
      // still blocked straight overhead, close under rock that leans out over the jelly: the lens moves on from over the jelly to over the open ground before it
      if (!over) {
        const clear = (m) => { this.shift(m); const b = !blocked(0), far = this._ray.copy(this.focus).addScaledVector(this._dir, this.currentDistance); this.shift(-m); const len = far.sub(this.focus).length(); return b && !this.world.cast(this.focus, far.multiplyScalar(1 / len), len, this.keep, true, this._hit); };
        let want = this.rise >= most - 1e-3 ? 0 : SLIDE + 1; while (want <= SLIDE && !clear(want)) want += 0.05; if (want > SLIDE) want = 0;      // (nowhere on is any better: it stays)
        this.slide = cut ? want : THREE.MathUtils.clamp(want, this.slide - 0.5 * dt, this.slide + dt);
      }
    } else this.rise = this.slide = 0;
    const slide = k ? this.slide * k * F.rises : 0; this.shift(slide);      // (put back once the view is set)
    this.dirAt(this.viewPitch, this._dir);
    // Clearance: in, gliding, before a wall would be in the way, back out after a pause (the view's
    // yaw and tilt are never touched: only how far along them the camera sits)
    // Where the kitchen is in the way the view also tilts steeper (it looks over the counter more than
    // through it), then the dolly keeps the lens in front of it. What's in the way is judged at the
    // player's own tilt, so the tilt eases back as the jelly leaves, never chasing itself.
    // (a ride goes over the land, never closer in: what is under the lens then may be sinking, and its colliders wait till it lies still)
    if (over) this.soon = this.wallNeed = 0;
    let need = over ? 0 : this.currentDistance - this.clearTo(this._dir, this.currentDistance);
    this.lift += ((this.fixtureHit && !this.fight ? 1 : 0) - this.lift) * (1 - Math.exp(-c.fixtureRate * dt));
    if (this.lift < 5e-3) this.lift = 0;
    if (this.lift) {
      this.viewPitch = Math.max(this.hills ? this.viewPitch : 0, Math.min(c.maxPitch, this.viewPitch + c.fixtureLift * this.lift));
      this.dirAt(this.viewPitch, this._dir);
      const hit = this.fixtureHit;
      need = this.currentDistance - this.clearTo(this._dir, this.currentDistance);
      this.fixtureHit = hit;
    }
    const ahead = cut || over || !(dt > 0) ? 0 : this.lookAhead(dt, this.viewPitch), rest = cut ? need : Math.max(need, this.soon);
    if (cut && need >= this.pull) { this.pull = need; this._hold = c.clearHold; }
    else if (need >= this.pull - 1e-3 || ahead > 0) {   // (as good as there counts: easing out only ever nears it)
      // an even glide in; a wall it is too late to glide for is the one thing that moves it at once
      this.pull = Math.max(this.pull + Math.max(ahead * dt, Math.min(need - this.pull, c.clearSpeed * dt)), F.rises ? Math.min(this.wallNeed, this.pull + 12 * dt) : this.wallNeed);      // (a view that `rises` has looked over all it can by then: it comes in fast, but never in one frame)
      this._hold = c.clearHold;
    } else if ((this._hold -= dt) <= 0) this.pull = Math.max(rest + (this.pull - rest) * Math.exp(-c.clearRecover * dt), this.pull - c.clearSpeedOut * dt);
    const dist = Math.max(this.currentDistance - this.pull, Math.min(this.currentDistance, c.clearMin));
    this.camera.position.copy(this.focus).addScaledVector(this._dir, dist);
    if (over) this.camera.position.y = Math.max(this.camera.position.y, this.hills(this.camera.position.x, this.camera.position.z) + c.clearMargin);
    this.clearBacks(!this.hills && dist < c.clearMin + 1e-3);   // (open land is never between them, and a piece of it not drawn is a hole in the map)
    const aim = Math.max(F.ahead * k * (1 + (dist / this.currentDistance - 1) * F.rises) - slide, slide && 0.02), squeezed = k * this.pull / this.currentDistance;
    this.wide = F.wide * squeezed;
    if (aim) this.camera.lookAt(this._ray.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(aim).add(this.focus).setY(this.focus.y + F.rise * squeezed + F.up * k));
    else this.camera.lookAt(this.focus);
    this.shift(-slide);
    this.findOver(this.camera.position);
    this.fade(dt);
  }

  // A see-through copy of everything solid (anything can end up between the camera and the
  // jelly), one per material, standing where the original is, so main.js can build their shaders
  // behind the Play button: building one the first time the camera sees through it stalled a
  // phone for a frame or more. `within`: only colliders inside this box (a newly loaded act's rooms);
  // `also`: pieces the fight keeps faint, including fixtures that normally never fade
  seeThroughWarmers(within = null, also = []) {
    const found = new Map(), box = new THREE.Box3(), kept = new Set(also), minFade = this.cfg.minFadeSize ?? MIN_FADE;
    for (const m of [...this.world.colliders, ...also]) {
      if (!m.isMesh || m.userData.structural || (!kept.has(m) && (m.userData.noCameraFade || staysSolid(m, minFade)))) continue;
      if (within && !within.intersectsBox(box.setFromObject(m))) continue;
      if (!found.has(m.material)) found.set(m.material, m);
      // and the instanced parts that fade along with it (look)
      if (m.parent && !m.parent.isScene) for (const k of m.parent.children) if (k.isInstancedMesh && !found.has(k.material)) found.set(k.material, k);
    }
    return [...found.values()].map((m) => {
      const mat = Array.isArray(m.material) ? m.material.map(faded) : faded(m.material);
      const copy = m.isInstancedMesh ? new THREE.InstancedMesh(m.geometry, mat, 1) : new THREE.Mesh(m.geometry, mat);
      m.matrixWorld.decompose(copy.position, copy.quaternion, copy.scale);
      return copy;
    });
  }

  // the focus, `m` further on the way the view looks
  shift(m) { this.focus.x -= Math.sin(this.yaw) * m; this.focus.z -= Math.cos(this.yaw) * m; }

  // the first run's opening: start high and back, ease to the normal view (see `intro`)
  startIntro() { this.intro = 1; }

  snapTo(target) {
    this.focus.set(target.x, target.y + this.cfg.height, target.z);
    this._jelly.copy(this.focus);
    this.pull = 0; this.cut = true;   // somewhere new: clearance starts over
    this._fightView = this.fight || this._fightView; this._way = 0;   // (and a fight view set for it is there at once)
  }

  // Back to the player's own view at once (a new run)
  endFight() { this.intro = 0; this.fight = this._fightView = null; this.fightK = this.wide = 0; this.pull = 0; this.cut = true; this.dropKeep(); }
}
