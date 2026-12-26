// Instanced drawing for the many small moving things: bug parts, bubbles, puffs, gut chunks,
// rings, XP drops, tentacles, spit. Each one stays an ordinary mesh in the scene graph, so
// the code that moves, animates, hides or re-colors it doesn't change, but the renderer no
// longer draws it (it's moved to a camera layer nobody renders). Once a frame, before the
// render, sync() gathers every visible tracked mesh, groups them by geometry + material, and
// draws each group as one InstancedMesh: a fight is a few dozen draw calls instead of 2,000.
//
// Per-instance color and opacity: a material marked `material.userData.perInstance = true`
// takes each mesh's `userData.color` (a THREE.Color) and `userData.opacity` (0..1), so pooled
// effects can share one material while every puff has its own tint and fade. A ShaderMaterial does its
// own instancing (it reads instanceColor and instanceOpacity itself, bubble-film.js) and keeps its uniforms;
// A lit material with `userData.selfLit` glows in its own colour (emissive times its colour), so a body stays readable at night.
// one that also sets `userData.extra` gets an `instanceExtra` float from each mesh's `userData.extra` (0 if unset).
// Opaque tint: a material marked `material.userData.tint = true` stays opaque and unchanged (no shader patch: three's own
// instanceColor) and multiplies each mesh's colour by its `userData.tint` (a THREE.Color; white if unset): every bug its own shade.
import * as THREE from 'three';

export const HIDDEN = 31;          // the layer tracked meshes move to; the camera never enables it
const WHITE = new THREE.Color(1, 1, 1);
const _frustum = new THREE.Frustum();
const _projScreen = new THREE.Matrix4();
const _sphere = new THREE.Sphere();

// instanced copy of a per-instance material: multiplies the output alpha by an instance attribute
// (a material with userData.soft also fades toward its silhouette: a soft puff, not a ball; over 1, a cloud with no edge at all)
function withInstanceOpacity(src) {
  const m = src.clone(), soft = src.userData.soft, selfLit = !!src.userData.selfLit;
  if (src.isShaderMaterial) { m.uniforms = src.uniforms; return m; }   // shared: its clock and knobs move once for every copy
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float instanceOpacity;\nvarying float vInstanceOpacity;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInstanceOpacity = instanceOpacity;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vInstanceOpacity;')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a *= vInstanceOpacity;');
    if (selfLit) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance *= diffuseColor.rgb;');   // glows in its own colour, so darks stay dark
    if (soft) {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFacing;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFacing = abs(dot(normalize(mat3(modelViewMatrix * instanceMatrix) * normal), normalize(-(modelViewMatrix * instanceMatrix * vec4(position, 1.0)).xyz)));');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFacing;')
        .replace('gl_FragColor.a *= vInstanceOpacity;', `gl_FragColor.a *= vInstanceOpacity * smoothstep(0.0, ${Math.min(1, Math.max(0.01, soft)).toFixed(2)}, ${soft > 1 ? `pow(vFacing, ${soft.toFixed(2)})` : 'vFacing'});`);
    }
  };
  m.customProgramCacheKey = () => 'instanceOpacity' + (soft ? `Soft${soft}` : '') + (selfLit ? 'SelfLit' : '');
  m.transparent = true;
  return m;
}

// Send `count` values of `attr` to the graphics card next render. A range three hasn't uploaded yet
// (clearUpdateRanges runs after an upload) is kept, so a frame that wasn't drawn never loses its change.
export function upload(attr, count) {
  const r = attr.updateRanges;
  for (let i = 0; i < r.length; i++) count = Math.max(count, r[i].start + r[i].count);
  attr.clearUpdateRanges();
  attr.addUpdateRange(0, count);
  attr.needsUpdate = true;
}

// Same vertices, normals, paint and seam as the full sphere, a coarser grid of indices.
// Keep all shapes sharing a draw at the nearest one's detail to avoid splitting a batch.
function shellDetail(geo) {
  const { widthSegments: w, heightSegments: h, thetaStart, thetaLength } = geo.parameters;
  const indices = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    const b = y * (w + 1) + x, a = b + 2, c = b + 2 * (w + 1), d = c + 2;
    if (y || thetaStart > 0) indices.push(a, b, d);
    if (y + 2 < h || thetaStart + thetaLength < Math.PI) indices.push(b, c, d);
  }
  return { geo, full: geo.index, small: new THREE.Uint16BufferAttribute(indices, 1), near: false };
}

export class Batcher {
  constructor(scene = null) {
    this.scene = scene;
    this.shells = new Map();
    this.roots = new Set();
    this.groups = new Map();     // geometry.id -> Map(material.id -> group): no arithmetic key, so no collision however large the ids grow (material clones mint new ids all session)
    this.all = [];               // every group in one list, so a frame walks an array, not two Maps' iterators
    this.drawn = 0;              // instances drawn last sync (for the debug readout)
    this.whole = [];             // roots whose every visible part this sync gathered: nothing under them draws itself (park)
    this.pure = true;
    this.keep = null;            // a THREE.Sphere whose roots stay drawn out of the camera's view (the live floor mirror sees them: mirror.js)
    this._visit = (o) => this.collect(o);
  }

  // Draw this object (and everything under it, including meshes added later) instanced.
  // Roots are dropped automatically once they're removed from the scene.
  track(root) { this.roots.add(root); return root; }

  group(geo, mat) {
    mat = mat.userData.instancedTwin || mat;   // a material that is also drawn plain (the bugs' and Elites' eyes) is drawn instanced as its twin
    let byMat = this.groups.get(geo.id);
    if (!byMat) { byMat = new Map(); this.groups.set(geo.id, byMat); }
    let g = byMat.get(mat.id);
    if (!g) {
      const per = !!mat.userData.perInstance, tint = !per && !!mat.userData.tint;
      g = { geo, src: mat, per, tint, mat: per ? withInstanceOpacity(mat) : mat, mesh: null, cap: 0, n: 0, list: [] };
      if (geo.userData.shellGrid && geo.parameters && !per) {
        if (!this.shells.has(geo)) this.shells.set(geo, shellDetail(geo));
        g.detail = this.shells.get(geo);
      }
      byMat.set(mat.id, g); this.all.push(g);
    }
    return g;
  }

  grow(g, need) {
    let cap = Math.max(16, g.cap);
    while (cap < need) cap *= 2;
    if (g.mesh) { this.scene.remove(g.mesh); g.mesh.dispose(); }
    const m = new THREE.InstancedMesh(g.geo, g.mat, cap);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.renderOrder = g.src.userData.renderOrder || 0;   // a material can say where it draws among the transparent things
    m.frustumCulled = false;           // instances move every frame; the GPU clips them
    m.matrixAutoUpdate = false;
    if (g.per || g.tint) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3).setUsage(THREE.DynamicDrawUsage);
    if (g.per) {
      m.geometry = g.geo.clone();      // the opacity attribute lives on this group's own copy
      m.geometry.setAttribute('instanceOpacity', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage));
      if (g.src.userData.extra) m.geometry.setAttribute('instanceExtra', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage));
      g.geo2?.dispose();
      g.geo2 = m.geometry;
    }
    m.count = 0;
    this.scene.add(m);
    g.mesh = m;
    g.cap = cap;
  }

  collect(o) {
    if (!o.isMesh || o.isInstancedMesh || o.userData.ownDraw) {   // ownDraw: a mesh with uniforms of its own (a Treasure's floor glow) draws itself
      if (o.isMesh || o.isPoints || o.isLine || o.isSprite || o.isLight || o.isLOD || o.isLightProbeGrid) this.pure = false;   // something the renderer must still reach
      return;
    }
    if (o.layers.mask !== 1 << HIDDEN) o.layers.set(HIDDEN);
    if (o.batchMaterial) {
      o.userData.opacity = o.material.opacity;
      o.userData.extra = o.material.progress;
      if (!o.userData.opacity) return;
    }
    const g = this.group(o.geometry, o.batchMaterial || o.material);
    g.list[g.n++] = o;
  }

  // Gather this frame's instances. Call once per frame, right before rendering.
  // current: this.scene's matrices are already this frame's (updateShown just ran), so a root in it isn't walked again
  // camera: when provided, off-screen roots (explicit cullRadius or single meshes with a boundingSphere) are skipped
  sync(current = false, camera = null, tier = 'high') {
    this.tier = tier;
    for (const d of this.shells.values()) { d.wasNear = d.near; d.near = false; }
    for (let i = 0; i < this.all.length; i++) this.all[i].n = 0;
    this.whole.length = 0;
    if (camera) {
      _projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      _frustum.setFromProjectionMatrix(_projScreen, camera.coordinateSystem, camera.reversedDepth);
    }
    for (const root of this.roots) {
      if (!root.parent) { this.roots.delete(root); continue; }
      if (!root.visible) continue;
      if (!current || top(root) !== this.scene) root.updateMatrixWorld();
      if (camera) {
        const cr = root.userData.cullRadius;
        if (cr > 0) {
          _sphere.center.setFromMatrixPosition(root.matrixWorld);
          _sphere.radius = cr;
          if (!_frustum.intersectsSphere(_sphere) && !this.keep?.intersectsSphere(_sphere)) continue;
        } else if (root.isMesh && !root.userData.noCull) {
          const geo = root.geometry;
          if (geo) {
            if (!geo.boundingSphere && geo.attributes?.position) geo.computeBoundingSphere();
            const bs = geo.boundingSphere;
            if (bs) {
              const e = root.matrixWorld.elements;
              const s = Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[4], e[5], e[6]), Math.hypot(e[8], e[9], e[10]));
              _sphere.center.copy(bs.center).applyMatrix4(root.matrixWorld);
              _sphere.radius = bs.radius * s * 1.25;
              if (!_frustum.intersectsSphere(_sphere) && !this.keep?.intersectsSphere(_sphere)) {
                if (root.layers.mask !== 1 << HIDDEN) root.layers.set(HIDDEN);
                continue;
              }
            }
          }
        }
      }
      this.pure = true;
      root.traverseVisible(this._visit);
      if (this.pure) this.whole.push(root);
    }
    let drawn = 0;
    for (let k = 0; k < this.all.length; k++) {
      const g = this.all[k];
      g.list.length = g.n; // release removed model subtrees; retain the reusable GPU batch
      if (g.n > g.cap || (g.n && !g.mesh)) this.grow(g, g.n);
      if (!g.mesh) continue;
      const m = g.mesh;
      m.count = g.n;
      m.visible = g.n > 0;
      if (!g.n) continue;
      if (g.detail && tier !== 'high' && camera) {
        const range = (tier === 'low' ? 0.24 : 0.38) + (g.detail.wasNear ? 0.04 : 0);
        for (let i = 0; i < g.n && !g.detail.near; i++) {
          _sphere.center.setFromMatrixPosition(g.list[i].matrixWorld);
          g.detail.near = _sphere.center.distanceToSquared(camera.position) < range * range;
        }
      }
      const op = g.per ? m.geometry.attributes.instanceOpacity : null, ex = g.per ? m.geometry.attributes.instanceExtra : null;
      const M = m.instanceMatrix.array, C = g.per || g.tint ? m.instanceColor.array : null, O = op ? op.array : null, E = ex ? ex.array : null;
      let dM = false, dC = false, dO = false, dE = false;   // each buffer goes up only if a value differs from what it holds (stored as float32, so compare after the write)
      for (let i = 0; i < g.n; i++) {
        const o = g.list[i], el = o.matrixWorld.elements, b = i * 16;
        for (let k = 0; k < 16; k++) { const was = M[b + k]; M[b + k] = el[k]; if (M[b + k] !== was) dM = true; }
        if (g.per) {
          const c = o.userData.color || WHITE, c3 = i * 3;
          let was = C[c3]; C[c3] = c.r; if (C[c3] !== was) dC = true;
          was = C[c3 + 1]; C[c3 + 1] = c.g; if (C[c3 + 1] !== was) dC = true;
          was = C[c3 + 2]; C[c3 + 2] = c.b; if (C[c3 + 2] !== was) dC = true;
          was = O[i]; O[i] = o.userData.opacity ?? 1; if (O[i] !== was) dO = true;
          if (E) { was = E[i]; E[i] = o.userData.extra || 0; if (E[i] !== was) dE = true; }
        } else if (g.tint) {
          const c = o.userData.tint || WHITE, c3 = i * 3;
          let was = C[c3]; C[c3] = c.r; if (C[c3] !== was) dC = true;
          was = C[c3 + 1]; C[c3 + 1] = c.g; if (C[c3 + 1] !== was) dC = true;
          was = C[c3 + 2]; C[c3 + 2] = c.b; if (C[c3 + 2] !== was) dC = true;
        }
      }
      if (dM) upload(m.instanceMatrix, g.n * 16);
      if (dC) upload(m.instanceColor, g.n * 3);
      if (dO) upload(op, g.n);
      if (dE) upload(ex, g.n);
      drawn += g.n;
    }
    this.drawn = drawn;
  }

  // Just before the render (systems.js RenderSystem), after sync: the renderer walks every node every frame, even
  // the parts it can't draw, so the roots whose parts are all drawn instanced are hidden from it, and unpark()
  // shows them again right after (in a finally): the rest of the frame sees them as they are.
  detail(reflection) {
    for (const d of this.shells.values()) d.geo.index = this.tier !== 'high' && (reflection || !d.near) ? d.small : d.full;
  }

  park() {
    this.detail(false);
    for (let i = 0; i < this.whole.length; i++) this.whole[i].visible = false;
  }
  unpark() {
    for (const d of this.shells.values()) d.geo.index = d.full;
    for (let i = 0; i < this.whole.length; i++) this.whole[i].visible = true;
  }
}

const top = (o) => { while (o.parent) o = o.parent; return o; };

// The frame's one matrix pass (systems.js RenderSystem), in place of the renderer's own scene.updateMatrixWorld():
// the same, except a hidden piece one or two levels down (a pooled effect, shot or Warning not in use, a hidden
// group's parts) is left as it was while it's hidden. Nobody draws it, and the frame it shows it's brought current.
const PLAIN = THREE.Object3D.prototype.updateMatrixWorld;
export function updateShown(o, force = false, depth = 0) {
  if (o.matrixAutoUpdate) o.updateMatrix();
  if (o.matrixWorldNeedsUpdate || force) {
    if (o.matrixWorldAutoUpdate) { if (o.parent) o.matrixWorld.multiplyMatrices(o.parent.matrixWorld, o.matrix); else o.matrixWorld.copy(o.matrix); }
    o.matrixWorldNeedsUpdate = false;
    force = true;
  }
  const kids = o.children;
  for (let i = 0; i < kids.length; i++) {
    const c = kids[i];
    if (!c.visible) { c.staleWhileHidden = true; continue; }
    const f = force || c.staleWhileHidden === true;
    c.staleWhileHidden = false;
    if (depth > 0 || c.updateMatrixWorld !== PLAIN) c.updateMatrixWorld(f);   // deeper down (a bug's own parts, the jelly's rig), and anything with its own (a frozen apartment, a camera): as three does it
    else updateShown(c, f, 1);
  }
}

// The game's one batcher; main.js gives it the scene, anything can track meshes with it
export const batcher = new Batcher();

// Run fn with what it tracks going to `other` instead (a menu's own little scene: the pick screen's
// attack preview, attack-preview.js), so the game's systems can be run there unchanged. other.sync()
// draws them.
export function batchingInto(other, fn) {
  const { scene, roots, groups } = batcher;
  Object.assign(batcher, { scene: other.scene, roots: other.roots, groups: other.groups });
  try { return fn(); } finally { Object.assign(batcher, { scene, roots, groups }); }
}
