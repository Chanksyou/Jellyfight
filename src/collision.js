import { MeshBVH, ExtendedTriangle, acceleratedRaycast } from 'three-mesh-bvh';
import { HIDDEN } from './batch.js';
import { moves } from './static-batch.js';

import * as THREE from 'three';

// indirect: the BVH keeps its own triangle order instead of reordering the geometry's index.
// The compressed apartment shares index buffers between meshes, and reordering one in place
// scrambled the others (holes in furniture).
const BVH_OPTIONS = { indirect: true };
const CELL = 0.5; // metres: broad phase only; the triangle sweep still decides contact
// a hit record to hand to World.cast as `out` (make it once, outside the frame loop)
export const hitSpot = () => ({ distance: 0, point: new THREE.Vector3(), normal: new THREE.Vector3(), mesh: null });
const GROUND_DOWN = new THREE.Vector3(0, -1, 0);

// Raycast-based collision against the apartment meshes. Rays use each mesh's
// current transform, so things that move (doors, the cat) still collide.
// Each collider gets a BVH so a ray only tests the few triangles near it.
export class World {
  constructor(scene, { exclude = [], staticScene = false } = {}) {
    this.colliders = [];
    scene.updateMatrixWorld(true);
    const skip = new Set(exclude);
    // Include hidden objects too: the apartment viewer hides walls between its camera
    // and the room. cast() skips whatever is hidden at the moment of the ray.
    const walk = (o) => {
      if (skip.has(o)) return;
      if (isSolid(o)) this.colliders.push(o);
      for (const c of o.children) walk(c);
    };
    walk(scene);
    for (const m of this.colliders) {
      plainPositions(m.geometry);
      if (!m.geometry.boundsTree) m.geometry.boundsTree = new MeshBVH(m.geometry, BVH_OPTIONS);
      m.raycast = acceleratedRaycast;
    }
    this.raycaster = new THREE.Raycaster();
    this.raycaster.layers.enable(HIDDEN);   // the apartment's batched pieces (static-batch.js)
    this.raycaster.firstHitOnly = true;
    this._normal = new THREE.Vector3();
    this._sphere = new THREE.Sphere();
    // cast() scratch: it runs 100+ times a frame in a fight, so it allocates nothing on a miss
    this._ray = new THREE.Ray();
    this._lray = new THREE.Ray();
    this._inv = new THREE.Matrix4();
    this._p = new THREE.Vector3();
    this._hitN = new THREE.Vector3();
    this._ta = new THREE.Vector3(); this._tb = new THREE.Vector3(); this._tc = new THREE.Vector3();
    this._tri = new THREE.Triangle();
    this._stack = new Int32Array(128);
    this._views = new WeakMap();       // BVH node buffer -> its typed-array views, made once
    this._sweep = {
      line: new THREE.Line3(), ray: new THREE.Ray(), delta: new THREE.Vector3(),
      box: new THREE.Box3(), localBox: new THREE.Box3(), triangle: new ExtendedTriangle(),
      point: new THREE.Vector3(), onLine: new THREE.Vector3(), normal: new THREE.Vector3(),
      radius: 0, length: 0, best: 1, out: null,
    };
    this.spheres = this.colliders.map((m) => {
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      return new THREE.Sphere();
    });
    this.sweepBounds = this.colliders.map(sweepBounds);
    this.staticScene = staticScene;
    // The apartment refreshes all transforms once per focus() tick. Other worlds keep
    // live transform checks on every sweep, as do colliders added individually later.
    this.dynamicColliders = staticScene ? [] : this.colliders.map((_, i) => i);
    this.sweepCells = new Map();
    this.sweepCandidates = [];
    this.sweepSeen = [];
    this.sweepQuery = 0; this.sweepN = 0;
    this._take = (i) => { if (this.sweepSeen[i] !== this._q) { this.sweepSeen[i] = this._q; if (this._qBox.intersectsBox(this.sweepBounds[i].box)) this.sweepCandidates[this.sweepN++] = i; } };
    this.sweepBounds.forEach((_, i) => this.indexCollider(i));
    this.nearby = this.colliders;
    this.nearbySpheres = this.spheres;
    this._focus = new THREE.Vector3(Infinity, 0, 0);
    this._focusAge = 0;
    this._focusR = 1.6;
    this._groundO = new THREE.Vector3(); this._groundEnd = new THREE.Vector3(); this._groundHit = hitSpot();   // groundBelow's scratch
    this._sweepD = new THREE.Vector3(); this._sweepHit = hitSpot();   // hitBetween's
    checkBvhLayout(this);
  }

  // Add a mesh that isn't part of the apartment (invisible walls, props)
  // Everything solid under these objects (an act's rooms arriving: apartment.js)
  addObjects(roots) {
    for (const r of roots) r.traverse((o) => { if (isSolid(o)) this.addCollider(o, !this.staticScene); });
  }

  addCollider(mesh, dynamic = true) {
    mesh.updateMatrixWorld(true);
    plainPositions(mesh.geometry);
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    if (!mesh.geometry.boundsTree) mesh.geometry.boundsTree = new MeshBVH(mesh.geometry, BVH_OPTIONS);
    mesh.raycast = acceleratedRaycast;
    this.colliders.push(mesh);
    this.spheres.push(new THREE.Sphere());
    this.sweepBounds.push(sweepBounds(mesh));
    const i = this.colliders.length - 1;
    if (dynamic) this.dynamicColliders.push(i);
    this.indexCollider(i);
    this._focusAge = Infinity; // rebuild the nearby list next frame
  }

  // Keep a short list of colliders around the player so each ray only checks those.
  // Rebuilt when the player moves or every quarter second (doors swing, the cat walks).
  focus(center, dt, radius = 1.6) {
    // a piece of a frozen apartment only moves through markMoved (static-batch.js), so its bounds are re-checked only after one
    if (this._moves !== moves || this._liveN !== this.colliders.length) {
      this._moves = moves; this._liveN = this.colliders.length; this.live = [];
      for (let i = 0; i < this.colliders.length; i++) { this.refreshCollider(i); if (!frozenUnder(this.colliders[i])) this.live.push(i); }
    } else for (let i = 0; i < this.live.length; i++) this.refreshCollider(this.live[i]);
    this._focusAge += dt;
    if (this._focus.distanceToSquared(center) < 0.04 && this._focusAge < 0.25) return;
    this._focus.copy(center);
    this._focusR = radius;
    this._focusAge = 0;
    if (this.nearby === this.colliders) { this.nearby = []; this.nearbySpheres = []; }   // (they start as the whole list: never clear that)
    this.nearby.length = 0;
    this.nearbySpheres.length = 0;
    for (let i = 0; i < this.colliders.length; i++) {
      const m = this.colliders[i], s = this.spheres[i].copy(m.geometry.boundingSphere).applyMatrix4(m.matrixWorld);
      if (s.center.distanceTo(center) - s.radius < radius) {
        this.nearby.push(m);
        this.nearbySpheres.push(s);
      }
    }
    // each nearby sphere's box, a micrometre wider: cast() skips one its ray's reach can't touch before the sphere tests (which a short ray, a bolt's step, mostly fails)
    const n = this.nearbySpheres.length;
    if (!this.nearbyBox || this.nearbyBox.length < n * 6) this.nearbyBox = new Float64Array(n * 12);
    for (let i = 0, b = this.nearbyBox; i < n; i++) {
      const { center: c, radius: r } = this.nearbySpheres[i], k = r + 1e-6;
      b[i * 6] = c.x - k; b[i * 6 + 1] = c.y - k; b[i * 6 + 2] = c.z - k; b[i * 6 + 3] = c.x + k; b[i * 6 + 4] = c.y + k; b[i * 6 + 5] = c.z + k;
    }
  }

  indexCollider(i) {
    const b = this.sweepBounds[i], box = b.box;
    b.cells = [];
    for (let x = Math.floor(box.min.x / CELL); x <= Math.floor(box.max.x / CELL); x++) {
      let column = this.sweepCells.get(x);
      if (!column) this.sweepCells.set(x, column = new Map());
      for (let z = Math.floor(box.min.z / CELL); z <= Math.floor(box.max.z / CELL); z++) {
        let cell = column.get(z);
        if (!cell) column.set(z, cell = new Set());
        cell.add(i); b.cells.push([x, z]);
      }
    }
  }

  refreshCollider(i) {
    const m = this.colliders[i], b = this.sweepBounds[i];
    if (b.matrix.equals(m.matrixWorld)) return;
    for (const [x, z] of b.cells) {
      const column = this.sweepCells.get(x), cell = column.get(z);
      cell.delete(i);
      if (!cell.size) column.delete(z);
      if (!column.size) this.sweepCells.delete(x);
    }
    b.matrix.copy(m.matrixWorld);
    b.inv.copy(m.matrixWorld).invert();
    b.box.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld);
    this.indexCollider(i);
    this.allSpheres = null;
  }

  sweepNearby(box) {
    for (const i of this.dynamicColliders) this.refreshCollider(i);
    const out = this.sweepCandidates;   // (kept at its longest: its first sweepN entries are the answer, so no sweep shrinks it and grows it back)
    let n = this.sweepN = 0;
    const minX = Math.floor(box.min.x / CELL), maxX = Math.floor(box.max.x / CELL);
    const minZ = Math.floor(box.min.z / CELL), maxZ = Math.floor(box.max.z / CELL);
    // Very long shoves cost at most the old full scan, rather than millions of empty cells.
    if ((maxX-minX+1)*(maxZ-minZ+1) > this.colliders.length) {
      for (let i = 0; i < this.colliders.length; i++) out[n++] = i;
      this.sweepN = n;
      return out;
    }
    const query = this._q = ++this.sweepQuery; this._qBox = box;
    for (let x = minX; x <= maxX; x++) {
      const column = this.sweepCells.get(x);
      if (!column) continue;
      for (let z = minZ; z <= maxZ; z++) {
        const cell = column.get(z);
        if (!cell) continue;
        cell.forEach(this._take);   // (not for...of: that makes an iterator for every cell, for every bug, every frame)
      }
    }
    n = this.sweepN;
    for (let i = 1; i < n; i++) { const v = out[i]; let j = i - 1; for (; j >= 0 && out[j] > v; j--) out[j + 1] = out[j]; out[j + 1] = v; }   // in index order, to keep contact tie-breaking at corners (an in-place insertion sort: Array sort allocates, and these lists are short)
    return out;
  }

  // Like cast(), but checks every collider (slow; for rare lookups far from the player). Its hit
  // also has the surface's world normal there (null if the mesh has no faces to tell)
  castAll(origin, dir, far) {
    if (!this.allSpheres || this.allSpheres.length !== this.colliders.length) {
      this.allSpheres = this.colliders.map((m) => m.geometry.boundingSphere.clone().applyMatrix4(m.matrixWorld));
    }
    this.raycaster.set(origin, dir);
    this.raycaster.near = 0;
    this.raycaster.far = far;
    const ray = this.raycaster.ray;
    const list = this.colliders.filter((m, i) => {
      const s = this.allSpheres[i];
      return ray.distanceSqToPoint(s.center) <= s.radius * s.radius && s.center.distanceTo(origin) - s.radius <= far;
    });
    for (const h of this.raycaster.intersectObjects(list, false)) {
      if (visibleChain(h.object)) return { distance: h.distance, point: h.point, normal: h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : null };
    }
    return null;
  }

  // The height of the floor or furniture top under p (looking `reach` down from p), or null: where something
  // falling there lands. Near the jelly it reads the nearby list and allocates nothing; a ray reaching outside
  // that list (a bug dying across the room) checks every collider, so it lands on the table it was over
  groundBelow(p, reach = 3) {
    const o = this._groundO.copy(p), h = this.cast(o, GROUND_DOWN, reach, null, false, this._groundHit);
    if (this.nearby === this.colliders) return h ? h.point.y : null;
    const R2 = (this._focusR - 1e-3) ** 2, f = this._focus;
    if (o.distanceToSquared(f) < R2 && (h ? h.point : this._groundEnd.copy(o).setY(o.y - reach)).distanceToSquared(f) < R2) return h ? h.point.y : null;   // the whole ray lies in the nearby sphere: nothing it could hit was left out
    return this.castAll(o, GROUND_DOWN, reach)?.point.y ?? null;
  }

  // The first solid thing on the straight line from a to b, or null; else a hit with its point and its world
  // normal (null when the mesh can't tell): what a flying piece runs into. Chooses its colliders like groundBelow
  hitBetween(a, b) {
    const d = this._sweepD.subVectors(b, a), len = d.length();
    if (len < 1e-6) return null;
    d.divideScalar(len);
    const h = this.cast(a, d, len, null, false, this._sweepHit);
    if (this.nearby === this.colliders) return h;
    const R2 = (this._focusR - 1e-3) ** 2, f = this._focus;
    if (a.distanceToSquared(f) < R2 && b.distanceToSquared(f) < R2) return h;
    const all = this.castAll(a, d, len);
    if (!all) return null;
    this._sweepHit.point.copy(all.point); this._sweepHit.distance = all.distance;
    return all.normal ? (this._sweepHit.normal.copy(all.normal), this._sweepHit) : { ...this._sweepHit, normal: null };
  }

  // Nearest hit along a ray, or null. Returned normal is in world space.
  // Walks each nearby collider's BVH itself instead of going through Raycaster (which built and
  // sorted hit objects for every mesh a ray touched) or the BVH's shapecast (which wraps its
  // node buffer in three new typed arrays per call). A miss allocates nothing; a hit, the result.
  // skip: a Set of meshes to see straight through (the camera, looking out from under a table)
  // structural: look only at the pieces that seal the rooms (walls, floors, ceilings, window glass: userData.structural); 2: and the fixtures that never fade (userData.noCameraFade)
  // out: { distance, point, normal, mesh } with its two vectors made once by the caller (`hitSpot()`): a hit is
  // written into it and it is returned, so a ray cast every frame (a floor under a bug, the jelly's feet) allocates nothing
  cast(origin, dir, far, skip = null, structural = false, out = null) {
    const ray = this._ray.set(origin, dir);
    this._best = far;
    this._hit = false;
    let mesh = null;
    const box = this.nearby === this.colliders ? null : this.nearbyBox, ox = origin.x, oy = origin.y, oz = origin.z;
    for (let i = 0; i < this.nearby.length; i++) {
      // (beyond `far` on an axis: the sphere test below fails too, so this only saves its cost)
      if (box && (ox - far > box[i * 6 + 3] || ox + far < box[i * 6] || oy - far > box[i * 6 + 4] || oy + far < box[i * 6 + 1] || oz - far > box[i * 6 + 5] || oz + far < box[i * 6 + 2])) continue;
      const m = this.nearby[i], sp = this.nearbySpheres[i];
      if (structural && !m.userData.structural && !(structural === 2 && m.userData.noCameraFade)) continue;   // 2: the walls and the fixtures that never fade too (the kitchen)
      if (skip && skip.has(m)) continue;
      if (ray.distanceSqToPoint(sp.center) > sp.radius * sp.radius) continue;
      if (sp.center.distanceTo(origin) - sp.radius > this._best) continue;   // entirely beyond the best hit
      if (!visibleChain(m)) continue;                                          // hidden since we collected it
      const was = this._best;
      this.castMesh(m, origin);
      if (this._best < was) mesh = m;
    }
    if (!this._hit) return null;
    if (out) {
      out.distance = this._best; out.mesh = mesh;
      out.point.copy(dir).multiplyScalar(this._best).add(origin); out.normal.copy(this._hitN);
      return out;
    }
    return { distance: this._best, point: dir.clone().multiplyScalar(this._best).add(origin), normal: this._hitN.clone(), mesh };
  }

  castMesh(m, origin) {
    const mw = m.matrixWorld, lray = this._lray, g = m.geometry, bvh = g.boundsTree;
    const inv = m.userData._invM && m.userData._invSrc?.equals(mw) ? m.userData._invM : this._inv.copy(mw).invert();
    lray.copy(this._ray).applyMatrix4(inv);
    // world meters per local unit along this ray (meshes can be scaled)
    const k = this._p.copy(lray.direction).add(lray.origin).applyMatrix4(mw).distanceTo(origin);
    const mat = Array.isArray(m.material) ? null : m.material;
    const side = m.userData.solidOutside ? THREE.FrontSide : mat ? mat.side : THREE.DoubleSide;   // (a hollow piece met only from outside: apartment.js SOLID_OUTSIDE)
    const cull = side === THREE.FrontSide, flip = side === THREE.BackSide;
    const pos = g.attributes.position.array, idx = g.index ? g.index.array : null;
    R.ox = lray.origin.x; R.oy = lray.origin.y; R.oz = lray.origin.z;
    R.dx = lray.direction.x; R.dy = lray.direction.y; R.dz = lray.direction.z;
    R.ix = R.dx ? 1 / R.dx : 0; R.iy = R.dy ? 1 / R.dy : 0; R.iz = R.dz ? 1 / R.dz : 0;
    const A = this._ta, B = this._tb, C = this._tc, P = this._p, stack = this._stack;
    const farT = this._best / k;
    let bestT = farT;
    for (let ri = 0; ri < bvh._roots.length; ri++) {
      const root = bvh._roots[ri];
      let v = this._views.get(root);
      if (!v) this._views.set(root, v = { f: new Float32Array(root), u16: new Uint16Array(root), u32: new Uint32Array(root) });
      const { f, u16, u32 } = v;
      if (enter(f, 0) > bestT) continue;
      let sp = 0;
      stack[sp++] = 0;
      while (sp) {
        const n = stack[--sp];
        if (u16[n * 2 + 15] === 0xFFFF) {
          // a leaf: test its triangles, straight from the typed arrays
          const off = u32[n + 6], count = u16[n * 2 + 14];
          for (let i = off, end = off + count; i < end; i++) {
            const t = bvh.resolveTriangleIndex(i) * 3;
            const a = (idx ? idx[t] : t) * 3, b = (idx ? idx[t + 1] : t + 1) * 3, c = (idx ? idx[t + 2] : t + 2) * 3;
            A.set(pos[a], pos[a + 1], pos[a + 2]);
            B.set(pos[b], pos[b + 1], pos[b + 2]);
            C.set(pos[c], pos[c + 1], pos[c + 2]);
            if (!(flip ? lray.intersectTriangle(C, B, A, true, P) : lray.intersectTriangle(A, B, C, cull, P))) continue;
            const tl = P.distanceTo(lray.origin);
            if (tl < bestT) {
              bestT = tl;
              this._hit = true;
              this._tri.set(A, B, C).getNormal(this._hitN).transformDirection(mw);
            }
          }
        } else {
          // visit the nearer child first so the best hit shrinks early and prunes more
          const l = n + 8, r = u32[n + 6], dl = enter(f, l), dr = enter(f, r);
          if (dl <= dr) {
            if (dr <= bestT) stack[sp++] = r;
            if (dl <= bestT) stack[sp++] = l;
          } else {
            if (dl <= bestT) stack[sp++] = l;
            if (dr <= bestT) stack[sp++] = r;
          }
        }
      }
    }
    if (bestT < farT) this._best = Math.min(this._best, bestT * k);   // (only on a hit: the rounding alone could make a missed mesh look nearer, and cast() name it)
  }

  // Sweep a whole bug body, including triangle edges, from either side of a wall.
  // Checks all scenery: distant bugs must not depend on the player's nearby ray list.
  // `out` is owned by the caller; no objects are allocated in this hot path.
  // crawl: leave out what a bug on open hills crawls over (userData.crawl: bug-crawl.js)
  sweepSphere(center, delta, radius, out, crawl = false) {
    const s = this._sweep;
    s.length = delta.length();
    if (s.length < 1e-9) return false;
    s.line.start.copy(center); s.line.end.copy(center).add(delta);
    s.delta.copy(delta); s.radius = radius; s.best = 1; s.out = out;
    s.ray.set(center, this._p.copy(delta).divideScalar(s.length));
    s.box.makeEmpty().expandByPoint(s.line.start).expandByPoint(s.line.end).expandByScalar(radius);
    out.hit = false;
    const near = this.sweepNearby(s.box), count = near === this.sweepCandidates ? this.sweepN : near.length;
    for (let q = 0; q < count; q++) {
      const mi = near[q];
      const m = this.colliders[mi], bounds = this.sweepBounds[mi];
      if ((crawl && m.userData.crawl) || !s.box.intersectsBox(bounds.box) || !visibleChain(m)) continue;   // (the box first: it rejects most, and costs less than the walk up)
      s.localBox.copy(s.box).applyMatrix4(bounds.inv);
      const g = m.geometry, bvh = g.boundsTree, pos = g.attributes.position.array, idx = g.index?.array;
      const lx0 = s.localBox.min.x, ly0 = s.localBox.min.y, lz0 = s.localBox.min.z;
      const lx1 = s.localBox.max.x, ly1 = s.localBox.max.y, lz1 = s.localBox.max.z;
      for (const root of bvh._roots) {
        let v = this._views.get(root);
        if (!v) this._views.set(root, v = { f: new Float32Array(root), u16: new Uint16Array(root), u32: new Uint32Array(root) });
        const { f, u16, u32 } = v, stack = this._stack;
        let count = 0; stack[count++] = 0;
        while (count) {
          const n = stack[--count];
          if (f[n] > lx1 || f[n + 3] < lx0 || f[n + 1] > ly1 || f[n + 4] < ly0 || f[n + 2] > lz1 || f[n + 5] < lz0) continue;
          if (u16[n * 2 + 15] !== 0xFFFF) { stack[count++] = n + 8; stack[count++] = u32[n + 6]; continue; }
          for (let i = u32[n + 6], end = i + u16[n * 2 + 14]; i < end; i++) {
            const t = bvh.resolveTriangleIndex(i) * 3, tri = s.triangle;
            const ia = (idx ? idx[t] : t) * 3, ib = (idx ? idx[t + 1] : t + 1) * 3, ic = (idx ? idx[t + 2] : t + 2) * 3;
            const ax = pos[ia], bx = pos[ib], cx = pos[ic];
            if ((ax > lx1 && bx > lx1 && cx > lx1) || (ax < lx0 && bx < lx0 && cx < lx0)) continue;
            const ay = pos[ia + 1], by = pos[ib + 1], cy = pos[ic + 1];
            if ((ay > ly1 && by > ly1 && cy > ly1) || (ay < ly0 && by < ly0 && cy < ly0)) continue;
            const az = pos[ia + 2], bz = pos[ib + 2], cz = pos[ic + 2];
            if ((az > lz1 && bz > lz1 && cz > lz1) || (az < lz0 && bz < lz0 && cz < lz0)) continue;
            tri.a.set(ax, ay, az).applyMatrix4(m.matrixWorld);
            tri.b.set(bx, by, bz).applyMatrix4(m.matrixWorld);
            tri.c.set(cx, cy, cz).applyMatrix4(m.matrixWorld);
            const A = tri.a, B = tri.b, C = tri.c, W = s.box;   // a triangle wholly outside the swept box can't be touched: skip the exact test
            if (Math.min(A.x, B.x, C.x) > W.max.x || Math.max(A.x, B.x, C.x) < W.min.x || Math.min(A.y, B.y, C.y) > W.max.y || Math.max(A.y, B.y, C.y) < W.min.y || Math.min(A.z, B.z, C.z) > W.max.z || Math.max(A.z, B.z, C.z) < W.min.z) continue;
            tri.needsUpdate = true;
            this.sweepTriangle();
          }
        }
      }
    }
    out.distance = s.best * s.length;
    return out.hit;
  }

  sweepTriangle() {
    const s = this._sweep, tri = s.triangle, r2 = s.radius * s.radius;
    tri.closestPointToPoint(s.line.start, s.point);
    s.normal.subVectors(s.line.start, s.point);
    if (s.normal.lengthSq() <= r2 + 1e-12) {
      if (s.normal.lengthSq() < 1e-14) tri.getNormal(s.normal);
      s.normal.normalize();
      // Resting on a floor or moving away from an existing contact must stay possible.
      if (s.delta.dot(s.normal) >= -1e-9) return;
      s.best = 0; s.out.hit = true;
      s.out.normal.copy(s.normal); s.out.point.copy(s.point);
      return;
    }
    if (s.best === 0) return;   // a contact at the start already: anything found below starts at lo >= 0 and is never better
    // farther from the start than the radius plus the whole path (with a margin far above rounding): no point of the path comes within the radius
    const reach = s.radius * (1 + 1e-6) + 1e-9 + s.length;
    if (s.normal.lengthSq() >= reach * reach) return;
    let hi;
    if (s.ray.intersectTriangle(tri.a, tri.b, tri.c, false, s.point) && s.point.distanceToSquared(s.line.start) <= s.length ** 2) {
      hi = s.point.distanceTo(s.line.start) / s.length;
    } else {
      if (tri.closestPointToSegment(s.line, s.point, s.onLine) >= s.radius) return;
      hi = s.onLine.sub(s.line.start).dot(s.delta) / (s.length * s.length);
    }
    // Distance to a triangle is convex along the path. Find its first body contact,
    // rather than stopping at the later closest approach (which could cross a thin wall).
    let lo = 0;
    for (let i = 0; i < 16 && (hi - lo) * s.length > 0.00002; i++) {
      const mid = (lo + hi) * 0.5;
      s.onLine.copy(s.line.start).addScaledVector(s.delta, mid);
      tri.closestPointToPoint(s.onLine, s.point);
      if (s.onLine.distanceToSquared(s.point) < r2) hi = mid; else lo = mid;
    }
    if (lo >= s.best) return;
    s.onLine.copy(s.line.start).addScaledVector(s.delta, lo);
    tri.closestPointToPoint(s.onLine, s.point);
    s.out.normal.subVectors(s.onLine, s.point).normalize(); s.out.point.copy(s.point);
    s.best = lo; s.out.hit = true;
  }
}

// Cache static scenery's world bounds; doors and other moving meshes refresh on transform changes.
function sweepBounds(mesh) {
  if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
  const matrix = mesh.matrixWorld.clone(), inv = matrix.clone().invert();
  mesh.userData._invM = inv; mesh.userData._invSrc = matrix;
  return { matrix, inv, box: mesh.geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld) };
}

// castMesh walks the BVH's node buffers itself, which only works with the node layout of the
// three-mesh-bvh in vendor/ (0.8.3; 0.9.4 changed it). Once, at boot, cast a few rays at a test
// sphere both ways and fail loudly if they disagree, instead of every ray quietly missing after
// an upgrade.
let bvhChecked = false;
export function checkBvhLayout(world, force = false) {
  if (bvhChecked && !force) return;
  bvhChecked = true;
  const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  m.position.set(0.3, -0.2, 0.1);
  m.updateMatrixWorld(true);
  const bvh = m.geometry.boundsTree = new MeshBVH(m.geometry, BVH_OPTIONS);
  const fail = (why) => { throw new Error(`three-mesh-bvh's internals aren't what src/collision.js reads (${why}): port castMesh to the vendored version, or put back 0.8.3`); };
  if (!Array.isArray(bvh._roots) || !(bvh._roots[0] instanceof ArrayBuffer)) fail('no _roots node buffers');
  const rc = new THREE.Raycaster(), o = new THREE.Vector3(), d = new THREE.Vector3();
  rc.layers.enable(HIDDEN);
  for (let i = 0; i < 6; i++) {
    o.set(Math.sin(i * 1.7) * 3, Math.cos(i * 2.3) * 3, 3 - i);
    d.set(0.3 - o.x, -0.2 - o.y, 0.1 - o.z).add(new THREE.Vector3(Math.sin(i), Math.cos(i * 3), 0).multiplyScalar(0.3)).normalize();
    rc.set(o, d);
    const hits = [];
    THREE.Mesh.prototype.raycast.call(m, rc, hits);
    world._ray.set(o, d); world._best = 100; world._hit = false;
    world.castMesh(m, o);
    const want = hits.length ? Math.min(...hits.map((h) => h.distance)) : null, got = world._hit ? world._best : null;
    if ((want === null) !== (got === null) || (want !== null && Math.abs(want - got) > 1e-4)) fail(`ray ${i}: ${got} vs ${want}`);
  }
  m.geometry.dispose();
}

function frozenUnder(o) { for (; o; o = o.parent) if (o.userData.frozen) return true; return false; }

function isSolid(o) {
  if (!o.isMesh || o.isInstancedMesh || o.userData.noCollide) return false; // foliage is instanced: walk through leaves
  const mats = Array.isArray(o.material) ? o.material : [o.material];
  return mats.some((m) => m && m.visible !== false && m.colorWrite !== false && !(m.transparent && m.opacity < 0.05));
}

// cast() reads positions straight from a Float32Array; give any interleaved or quantized
// position attribute a plain float copy once, up front
function plainPositions(geo) {
  const p = geo.attributes.position;
  if (!p.isInterleavedBufferAttribute && !p.normalized && p.array instanceof Float32Array) return;
  const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { a[i * 3] = p.getX(i); a[i * 3 + 1] = p.getY(i); a[i * 3 + 2] = p.getZ(i); }
  geo.setAttribute('position', new THREE.BufferAttribute(a, 3));
}

// The local ray for the BVH walk (module scratch: no closure or object per call)
const R = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0, ix: 0, iy: 0, iz: 0 };
// Entry distance of the ray into BVH node n's box (min xyz at f[n..n+2], max at f[n+3..n+5]),
// clamped to 0 when it starts inside; Infinity when it misses.
function enter(f, n) {
  let lo = 0, hi = Infinity, t1, t2;
  if (R.dx === 0) { if (R.ox < f[n] || R.ox > f[n + 3]) return Infinity; }
  else {
    t1 = (f[n] - R.ox) * R.ix; t2 = (f[n + 3] - R.ox) * R.ix;
    if (t1 > t2) { if (t2 > lo) lo = t2; if (t1 < hi) hi = t1; }
    else { if (t1 > lo) lo = t1; if (t2 < hi) hi = t2; }
    if (lo > hi) return Infinity;
  }
  if (R.dy === 0) { if (R.oy < f[n + 1] || R.oy > f[n + 4]) return Infinity; }
  else {
    t1 = (f[n + 1] - R.oy) * R.iy; t2 = (f[n + 4] - R.oy) * R.iy;
    if (t1 > t2) { if (t2 > lo) lo = t2; if (t1 < hi) hi = t1; }
    else { if (t1 > lo) lo = t1; if (t2 < hi) hi = t2; }
    if (lo > hi) return Infinity;
  }
  if (R.dz === 0) { if (R.oz < f[n + 2] || R.oz > f[n + 5]) return Infinity; }
  else {
    t1 = (f[n + 2] - R.oz) * R.iz; t2 = (f[n + 5] - R.oz) * R.iz;
    if (t1 > t2) { if (t2 > lo) lo = t2; if (t1 < hi) hi = t1; }
    else { if (t1 > lo) lo = t1; if (t2 < hi) hi = t2; }
    if (lo > hi) return Infinity;
  }
  return lo;
}

function visibleChain(o) {
  for (; o; o = o.parent) if (!o.visible) return false;
  return true;
}
