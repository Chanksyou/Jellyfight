// The apartment's furniture in fewer draws. An act's rooms are 900-odd meshes, and three.js
// pays the CPU for each one it draws every frame (a phone feels it). Pieces that share a
// material are drawn together as one BatchedMesh, which also skips the pieces out of view one by
// one (static-batch culls them itself, on a slower clock than the frame: see cull()). Each piece stays an ordinary mesh in the scene: solid (collision), moved by doors and the
// layout editor, faded by the camera. It's only moved to a camera layer nobody draws (batch.js's,
// so raycasters that look at the apartment enable it), and sync() keeps the batch in step: a piece
// the camera fades (its own see-through material) or hides drops out of the batch and is drawn
// by itself; a piece that moves takes its place in the batch with it. While the frame draws, the
// pieces on that layer are also out of their parents' children (park), so the renderer doesn't
// walk them; after load a piece's layer is set here only, so the walk follows it the frame it changes.
//
// Left out: see-through lit pieces (glass, sheer fabric: drawn back to front among everything
// else), instanced ones, pieces with several materials, and materials only one piece uses. The
// soft-shadow cards under furniture are see-through too, but flat on the floor: their batch
// sorts them among themselves.
import * as THREE from 'three';
import { HIDDEN } from './batch.js';
import { original } from './lite-materials.js';
import { LOOK } from './look.js';

const shape = (g) => Object.keys(g.attributes).sort().map((k) => { const a = g.attributes[k]; return `${k}${a.itemSize}${a.array.constructor.name}${a.normalized}`; }).join() + (g.index ? '|i' : '');
const flatColorEligible = (m) => !!(
  m.isMeshStandardMaterial
  && !m.map && !m.emissiveMap && !m.normalMap && !m.bumpMap && !m.roughnessMap && !m.metalnessMap && !m.alphaMap
  && !m.transparent && !m.isMeshPhysicalMaterial && !(m.transmission > 0) && !m.aoMap && !m.lightMap && !m.displacementMap
  && !m.vertexColors && !m.userData.animatedMaterial
  && !(m.emissive && (m.emissive.r > 0 || m.emissive.g > 0 || m.emissive.b > 0))
);
const bucketKey = (m, g) => `flat|${m.roughness}|${m.metalness}|${m.side}|${m.flatShading}|${m.userData.detail || ''}|${m.envMapIntensity ?? 1}|${m.onBeforeCompile?.toString().length || 0}|${shape(g)}`;
const PARKED = (1 << HIDDEN) >>> 0;   // (as three keeps a mask: unsigned)
const parkable = (o) => o.isMesh && o.layers.mask === PARKED && !o.children.length;   // a leaf no camera draws (a piece its batch draws, a soft-shadow card)
const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
const _v = new THREE.Vector3(), _sc = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Sphere(), _f = new THREE.Frustum();

// The furniture holds still, so its ~2,000 matrices needn't be recomputed every frame. freeze(root)
// stops the scene's frame update at the apartment's root; whatever moves a piece under it (a door,
// the layout editor, a boss set) calls markMoved(piece), which updates that piece's matrices and has
// the next sync() move its batch copy. The story runner fails any story that leaves a piece moved
// without it (stories/kit.js stillMismatch).
let moved = true;
export let moves = 0;   // counts markMoved and freeze calls: the collision world re-checks a frozen piece's bounds only when it changes (collision.js focus)
export function markMoved(o) { o.updateMatrixWorld(true); moved = true; moves++; }
export function freeze(root) {
  moves++;
  root.updateMatrixWorld(true);
  root.userData.frozen = true;
  root.updateMatrixWorld = () => {};   // also skips an explicit scene.updateMatrixWorld(true): the pieces are already current
}

export class StaticBatches {
  constructor(scene, camera, fabricBase = null) {
    this.fabricBase = fabricBase;
    this.scene = scene;
    this.camera = camera;
    this.batches = [];   // { batch, pieces: [{ mesh, id, material, matrix, inBatch, inView }] }
    this.move = LOOK.num('batch-cull-move', 0.05);
    this.turn = LOOK.num('batch-cull-turn', 4) * Math.PI / 180;
    this.at = { pos: new THREE.Vector3(Infinity, 0, 0), quat: new THREE.Quaternion(), proj: new THREE.Matrix4() };   // the camera at the last cull
    this.leaves = [];
    this.fabric = [];
    this.culls = 0;   // (stories)
    this._keep = null;
    this.kept = [];   // [batch entry, piece, ...]: pieces out of the camera's view within keep, drawn only for the mirror's picture (reveal)
    // The renderer walks every node every frame, even a leaf on the hidden layer it can't draw. park() takes those
    // leaves out of their parents' children for the render (unpark() puts them back): everything else sees the scene as it is.
    this.walk = new Map();   // parent -> { all: its children, draw: the ones the renderer must visit } (null: work it out again)
    this.parked = [];
    this.stale = (e) => this.walk.set(e.target, null);   // a child added or removed
    this.parkUnder = (w, parent) => {   // (bound once: park() runs every frame)
      let v = w;
      if (!v || parent.children !== v.all || parent.children.length !== v.n) {
        const all = parent.children, draw = [];
        for (const o of all) {
          if (!parkable(o)) draw.push(o);
          else if (!o.hasEventListener('childadded', this.staleLeaf)) o.addEventListener('childadded', this.staleLeaf);
        }
        v = { all, n: all.length, draw: draw.length < all.length ? draw : null };
        this.walk.set(parent, v);
      }
      if (v.draw) { parent.children = v.draw; this.parked.push(parent, v.all); }
    };
    this.staleLeaf = (e) => { if (e.target.parent) this.walk.set(e.target.parent, null); };   // a leaf given a child of its own
  }

  watch(parent) {
    if (!parent || parent.isScene) return;   // (the scene's own children come and go all the time: bugs, effects)
    if (!this.walk.has(parent)) { parent.addEventListener('childadded', this.stale); parent.addEventListener('childremoved', this.stale); }
    this.walk.set(parent, null);
  }

  // just before the render: the parked leaves out of the walk (systems.js RenderSystem; unpark() right after, in a finally)
  park() {
    this.walk.forEach(this.parkUnder);
    // Only the draw sees the compact buffers. Collision, the editor and raycasts see the originals.
    for (const p of this.leaves) {
      p.mesh.instanceMatrix = p.draw;
      p.mesh.count = p.n;
    }
    for (const p of this.fabric) if (p.far) p.mesh.geometry = p.base;
  }
  unpark() {
    for (const p of this.leaves) {
      p.mesh.instanceMatrix = p.matrix;
      p.mesh.count = p.count;
    }
    for (const p of this.fabric) if (p.far) p.mesh.geometry = p.full;
    const p = this.parked;
    for (let i = 0; i < p.length; i += 2) p[i].children = p[i + 1];
    p.length = 0;
  }

  // batch the pieces under root (an act's rooms; called again for rooms loaded later, and for a
  // copy the layout editor drops in, whose pieces join their source's batches: no new draw)
  add(root) {
    const groups = new Map();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (parkable(o)) this.watch(o.parent);
      if (o.isInstancedMesh && !o.instanceColor && /^Shell_(119|120)$/.test(o.name) && o.count > 100) this.addLeaves(o);
      const base = this.fabricBase?.get(o);
      if (base && o.geometry.attributes.ambient?.getX(0) >= 2 && o.geometry.attributes.position.count > 6000 && (!o.isInstancedMesh || o.count === 1) && !o.geometry.attributes.skinIndex) {
        // The original surface already has the UVs and normals. The added vertices only serve close-up dents.
        if (!base.attributes.ambient) base.setAttribute('ambient', new THREE.BufferAttribute(new Float32Array(base.attributes.position.count * 2), 2));
        this.fabric.push({ mesh: o, full: o.geometry, base, far: false, box: new THREE.Box3() });
      }
      if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh || Array.isArray(o.material) || o.layers.mask !== 1) return;
      const m = o.material;
      if ((m.transparent && !m.isMeshBasicMaterial) || m.transmission > 0 || o.morphTargetInfluences || o.userData.noBatch) return;   // the see-through soft-shadow cards are fine: the batch sorts them
      const src = original(m);
      const bucketed = flatColorEligible(src);
      const key = bucketed ? bucketKey(src, o.geometry) : src.uuid + '|' + shape(o.geometry);
      if (this.join(o, key)) return;
      if (!groups.has(key)) groups.set(key, { meshes: [], bucketed });
      groups.get(key).meshes.push(o);
    });
    for (const [key, { meshes, bucketed }] of groups) {
      if (meshes.length < 2) continue;
      let verts = 0, index = 0;
      for (const o of meshes) { verts += o.geometry.attributes.position.count; index += o.geometry.index?.count || 0; }
      let mat = meshes[0].material;
      if (bucketed) {
        const src = original(mat);
        const canon = src.clone();
        canon.color.setHex(0xffffff);
        canon.name = 'bucket:' + src.name;
        canon.onBeforeCompile = src.onBeforeCompile;
        canon.defaultAttributeValues = src.defaultAttributeValues;
        mat = canon;
      }
      const batch = new THREE.BatchedMesh(meshes.length, verts, index, mat);
      batch.name = (bucketed ? 'bucket:' : 'batch:') + meshes[0].material.name;
      const b = { batch, pieces: [], ids: new Map(), key, bucketed };   // ids: a geometry shared by several pieces goes in once
      for (const o of meshes) {
        if (!b.ids.has(o.geometry)) b.ids.set(o.geometry, batch.addGeometry(o.geometry));
        this.place(b, o);
      }
      batch.frustumCulled = false;   // its pieces are culled one by one (cull()); its own bounds don't follow a door's swing
      // three would cull and sort every piece, and upload the draw list, every frame; with both off it reuses
      // the last list until a piece's visibility changes (cull() and sync() set it)
      batch.perObjectFrustumCulled = false;
      batch.sortObjects = false;   // opaque: a phone's GPU rejects hidden pixels itself (the see-through shadow cards sort on a cull frame)
      this.scene.add(batch);
      this.batches.push(b);
    }
  }

  place({ batch, pieces, ids, bucketed }, o) {
    const id = batch.addInstance(ids.get(o.geometry));
    batch.setMatrixAt(id, o.matrixWorld);
    if (bucketed) batch.setColorAt(id, o.material.color);
    const vis = shown(o);
    batch.setVisibleAt(id, vis);
    pieces.push({ mesh: o, id, material: o.material, matrix: o.matrixWorld.clone(), inBatch: vis, inView: true });
    if (vis) o.layers.set(HIDDEN);
    this.watch(o.parent);
    this.at.pos.x = Infinity;   // a new piece: cull on the next frame
  }

  // a piece whose geometry is already in a batch of its material (a copy) goes in that batch
  join(o, key) {
    const b = this.batches.find((x) => x.key === key && x.ids.has(o.geometry));
    if (!b) return false;
    if (b.batch.instanceCount >= b.batch.maxInstanceCount) b.batch.setInstanceCount(b.batch.maxInstanceCount + 8);
    this.place(b, o);
    return true;
  }

  // Stop drawing everything under a node (on), or draw it again as it was: a door the camera is up against the far
  // side of (camera.js clearDoors). It stays solid: rays and sweeps don't look at layers
  conceal(node, on) {
    node.traverse((o) => {
      if (!o.isMesh || on === (o.userData.concealed !== undefined)) return;
      if (on) { o.userData.concealed = o.layers.mask; o.layers.set(HIDDEN); }
      else { o.layers.mask = o.userData.concealed; delete o.userData.concealed; }
      this.watch(o.parent);
    });
  }

  // once a frame, before drawing: a piece faded, hidden or shown again; a piece moved (markMoved);
  // and, when the camera has moved or turned enough, which pieces are in view
  sync() {
    const check = moved;
    moved = false;
    let changed = check;
    for (const { batch, pieces } of this.batches) {
      for (const p of pieces) {
        const o = p.mesh, concealed = o.userData.concealed !== undefined, inBatch = o.material === p.material && !concealed && shown(o);
        const back = inBatch !== p.inBatch;
        if (back) {
          p.inBatch = inBatch;
          batch.setVisibleAt(p.id, inBatch && p.inView);
          o.layers.set(inBatch || concealed ? HIDDEN : 0);   // faded (or hidden): drawn by itself
          this.watch(o.parent);
          changed = true;
        }
        if ((check || back) && inBatch && !o.matrixWorld.equals(p.matrix)) {
          p.matrix.copy(o.matrixWorld);
          batch.setMatrixAt(p.id, p.matrix);
          p.sphere = null;
        }
      }
    }
    this.cull(changed);
  }

  // The export groups leaves by colour across multiple rooms. Keep the two draws,
  // but only pack the nearby clusters whose padded bounds either camera can reach.
  addLeaves(mesh) {
    const cells = new Map(), matrix = mesh.instanceMatrix;
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, _m);
      if (!_m.getMaxScaleOnAxis()) continue;   // replaced by the detailed planter
      _s.copy(mesh.geometry.boundingSphere).applyMatrix4(_m.premultiply(mesh.matrixWorld));
      const c = _s.center, key = [Math.floor(c.x), Math.floor(c.y), Math.floor(c.z)].join();
      if (!cells.has(key)) cells.set(key, { sphere: new THREE.Sphere(), ids: [], visible: null });
      const cell = cells.get(key);
      cell.sphere.union(_s);
      cell.ids.push(i);
    }
    this.leaves.push({ mesh, matrix, count: mesh.count, draw: matrix.clone(), n: mesh.count, cells: [...cells.values()] });
  }

  // Which pieces are in view, worked out only when the camera has moved more than --batch-cull-move or
  // turned more than --batch-cull-turn since the last time (or its lens changed, or a piece moved or came
  // back): each piece is padded by both, so one the camera's view reaches before the next cull is already drawn.
  // A cut (a teleport, a cut scene) is just a big move: culled that frame.
  cull(force) {
    const cam = this.camera, at = this.at;
    if (!cam || !this.batches.length) return;
    cam.updateMatrixWorld();   // (the renderer does the same before it draws: the camera has no parent)
    cam.matrixWorld.decompose(_v, _q, _sc);
    if (!force && _v.distanceTo(at.pos) <= this.move && _q.angleTo(at.quat) <= this.turn && cam.projectionMatrix.equals(at.proj)) {
      for (const { batch } of this.batches) if (batch.sortObjects) batch.sortObjects = false;
      return;
    }
    at.pos.copy(_v); at.quat.copy(_q); at.proj.copy(cam.projectionMatrix);
    this.culls++;
    _f.setFromProjectionMatrix(_m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth);
    const sway = 2 * Math.sin(this.turn / 2);   // how far a turn of that much can move a view plane, per meter from the camera
    for (const p of this.fabric) {
      const mat = p.mesh.isInstancedMesh ? (p.mesh.getMatrixAt(0, _m), _m.premultiply(p.mesh.matrixWorld)) : p.mesh.matrixWorld;
      p.box.copy(p.full.boundingBox).applyMatrix4(mat);
      p.far = p.mesh.layers.mask !== PARKED && p.box.distanceToPoint(_v) > (p.far ? 1.65 : 1.9);
    }
    for (const p of this.leaves) {
      let dirty = false;
      for (const cell of p.cells) {
        _s.copy(cell.sphere);
        _s.radius += this.move + sway * (_s.center.distanceTo(_v) + this.move);
        const visible = _f.intersectsSphere(_s) || !!this._keep?.intersectsSphere(_s);
        if (cell.visible !== visible) { cell.visible = visible; dirty = true; }
      }
      if (dirty) {
        p.n = 0;
        for (const cell of p.cells) if (cell.visible) for (const id of cell.ids) p.draw.copyAt(p.n++, p.matrix, id);
        p.draw.needsUpdate = true;
      }
    }
    this.kept.length = 0;
    for (const entry of this.batches) {   // (the batches sit at the origin: their pieces' matrices are world matrices)
      const { batch, pieces } = entry;
      let anyVisible = false;
      for (const p of pieces) {
        if (!p.sphere) {
          p.sphere = batch.getBoundingSphereAt(batch.getGeometryIdAt(p.id), new THREE.Sphere()).applyMatrix4(p.matrix);
        }
        _s.copy(p.sphere);
        _s.radius += this.move + sway * (_s.center.distanceTo(_v) + this.move);   // the camera may move and turn that much before the next cull
        const inView = _f.intersectsSphere(_s);
        if (!inView && this._keep?.intersectsSphere(p.sphere)) this.kept.push(entry, p);
        if (inView !== p.inView) { p.inView = inView; if (p.inBatch) batch.setVisibleAt(p.id, inView); }
        if (inView && p.inBatch) anyVisible = true;
      }
      batch.visible = entry.anyVisible = anyVisible;
      batch.sortObjects = anyVisible && batch.material.transparent;   // the shadow cards: back to front, from here
    }
  }

  // A THREE.Sphere (or null): the pieces in it out of the camera's view are kept (this.kept) for the live floor mirror (mirror.js)
  get keep() { return this._keep; }
  set keep(s) { if (s !== this._keep) { this._keep = s; this.at.pos.x = Infinity; } }   // cull again on the next sync
  // the kept pieces drawn (on), just for the mirror's picture, or back out (off). While on, each batch also culls its
  // pieces to the mirror's own view (three's per-piece test against the camera it draws for): the main view's pieces
  // the glass can't show are left out of the picture.
  reveal(on) {
    for (const { batch } of this.batches) batch.perObjectFrustumCulled = on;
    const k = this.kept;
    for (let i = 0; i < k.length; i += 2) {
      const entry = k[i], p = k[i + 1];
      if (p.inBatch) entry.batch.setVisibleAt(p.id, on);
      entry.batch.visible = on || entry.anyVisible;
    }
  }

  // Every batch drawn whole, out of view or not (the load's warm-up, main.js uploadAll): the next sync() culls again
  showAll() {
    for (const { batch, pieces } of this.batches) {
      for (const p of pieces) { p.inView = true; if (p.inBatch) batch.setVisibleAt(p.id, true); }
      batch.visible = true;
    }
    this.at.pos.set(Infinity, 0, 0);
  }

  // pieces drawn in batches, and how many batches (the F3 readout, stories)
  get count() { return this.batches.reduce((n, b) => n + b.pieces.filter((p) => p.inBatch).length, 0); }
}
