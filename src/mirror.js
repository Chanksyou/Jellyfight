// The act 3 bedroom's floor mirror (set-dressing.js buildFloorMirror) as a real mirror: on High and Medium a live
// picture of the room near it, the jelly and the bugs, drawn once a frame before the scene (graphics.js render),
// and only while the camera is close (--mirror-near), in front of the glass and it fills enough of the screen.
// Otherwise, and on Low, it is its own tinted glass; the live picture cross-fades in and out over it (--mirror-fade).
// Medium, and High on a phone, redraw it every --mirror-every-medium frames and hold the last picture while more than
// --mirror-crowd bugs are within --mirror-reach of it.
//
// Its own planar reflection, not three's Reflector: that one's oblique near plane draws nothing under the game's
// reversed depth buffer. The reflection is cropped to the glass's outline (every texel lands on the glass) and
// cut about --mirror-reach past the glass (at least that on its corners' lines of sight), past the bedroom's walls, so the
// cut never sweeps through the room as the camera moves; the furniture wholly farther than that is left out of the picture (hideFar: or it draws the whole
// apartment). The furniture batches and the instanced bugs cull to the
// camera, so while it's live they keep what's within that reach: the bugs drawn (batch.js keep), the furniture out of
// the camera's view shown for the picture alone (static-batch.js keep, reveal).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { IS_TOUCH } from './touch.js';
import { batcher, HIDDEN } from './batch.js';

const PARKED = (1 << HIDDEN) >>> 0;   // a piece its furniture batch draws (static-batch.js)

const VERT = /* glsl */`
uniform mat4 textureMatrix;
varying vec4 vUv;
#include <common>
#include <logdepthbuf_pars_vertex>
void main() {
  vUv = textureMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`;
const FRAG = /* glsl */`
uniform sampler2D map;
uniform vec3 tint;
uniform float fade, edge;
varying vec4 vUv;
#include <logdepthbuf_pars_fragment>
void main() {
  #include <logdepthbuf_fragment>
  vec2 uv = clamp(vUv.xy / vUv.w, edge, 1.0 - edge);   // held off the picture's edge: no stair-steps where the glass meets the frame
  gl_FragColor = vec4(texture2D(map, uv).rgb * tint, fade);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const _p = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Vector3(), _v = new THREE.Vector3(), _t = new THREE.Vector3();
const _rot = new THREE.Matrix4(), _m = new THREE.Matrix4(), _frustum = new THREE.Frustum(), _box = new THREE.Box3(), _plane = new THREE.Plane(), _clip = new THREE.Vector4(), _q = new THREE.Vector4(), _corner = new THREE.Vector4();
const CX = [-1, 1, 1, -1], CY = [-1, -1, 1, 1];   // the glass's corners (indexed: no iterator a frame)

export class FloorMirror {
  // glass: the mirror's glass mesh (a PlaneGeometry facing +z into the room); statics: the furniture batches
  // rooms: the apartment's root and the set dressing's pieces, whose far furniture the picture leaves out
  constructor(glass, { gfx, enemies, statics, rooms = [] }) {
    Object.assign(this, { glass, gfx, enemies, statics, rooms });
    this.far = null;         // the furniture drawn by itself wholly past --mirror-reach (found the first time live)
    this.hid = [];
    this.reach = LOOK.num('mirror-reach', 4);
    this.near = LOOK.num('mirror-near', 2.5);
    this.minScreen = LOOK.num('mirror-min-screen', 0.03);
    this.fadeTime = LOOK.num('mirror-fade', 0.3);
    this.every = Math.max(1, Math.round(LOOK.num('mirror-every-medium', 2)));
    this.crowd = LOOK.num('mirror-crowd', 8);
    this.size = { high: IS_TOUCH ? LOOK.num('mirror-size-phone-high', 512) : LOOK.num('mirror-size-high', 1024), medium: LOOK.num('mirror-size-medium', 512) };
    this.samples = { high: IS_TOUCH ? LOOK.num('mirror-msaa-phone-high', 2) : LOOK.num('mirror-msaa-high', 4), medium: 0 };
    this.cam = new THREE.PerspectiveCamera();
    this.target = null;
    this.textureMatrix = new THREE.Matrix4();
    this.live = new THREE.Mesh(glass.geometry, new THREE.ShaderMaterial({
      name: 'FloorMirror', vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false,
      uniforms: { map: { value: null }, tint: { value: new THREE.Color(LOOK.color('mirror-tint', '#dfe6ea')) }, fade: { value: 0 }, edge: { value: LOOK.num('mirror-edge', 0.004) }, textureMatrix: { value: this.textureMatrix } },
    }));
    this.live.name = 'Floor mirror live';
    this.live.position.copy(glass.position); this.live.quaternion.copy(glass.quaternion);
    this.live.translateZ(0.001);   // just in front of the glass, on the room side
    this.live.visible = false;
    this.home = glass.parent;
    this.attach(gfx.quality !== 'low');
    this.k = 0;              // how much of the live picture shows (0 the glass alone)
    this.has = false;        // the target holds a picture from this time live
    this.since = 0;          // frames live since it last went off
    this.frame = 0;
    this.drawn = 0;          // pictures drawn (stories)
    this.keepSphere = new THREE.Sphere();
  }

  // In the scene (its shader built with the room's: main.js prepareGraphics) on High and Medium only, so Low builds none for it
  attach(on) { if (on) this.home.add(this.live); else this.live.removeFromParent(); }

  // Is the mirror worth drawing live this frame? In front of the glass, within --mirror-near, on screen and covering --mirror-min-screen of it
  wanted(camera) {
    this.small = false;
    const g = this.glass;
    if (!g.parent || !shown(g)) return false;
    _p.setFromMatrixPosition(g.matrixWorld);
    _n.set(0, 0, 1).transformDirection(g.matrixWorld);
    _c.setFromMatrixPosition(camera.matrixWorld);
    if (_v.subVectors(_c, _p).dot(_n) <= 0 || _v.length() > this.near) return false;
    if (!g.geometry.boundingBox) g.geometry.computeBoundingBox();
    _frustum.setFromProjectionMatrix(_m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    if (!_frustum.intersectsBox(_box.copy(g.geometry.boundingBox).applyMatrix4(g.matrixWorld))) return false;   // off screen
    const P = g.geometry.parameters;
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
    for (let i = 0; i < 4; i++) {
      const sx = CX[i], sy = CY[i];
      _corner.set(sx * P.width / 2, sy * P.height / 2, 0, 1).applyMatrix4(g.matrixWorld).applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
      if (_corner.w <= 0) return true;   // on screen and reaching behind the camera: it's right up against the glass
      const x = _corner.x / _corner.w, y = _corner.y / _corner.w;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    x0 = Math.max(-1, x0); y0 = Math.max(-1, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1);
    const area = (x1 - x0) * (y1 - y0) / 4;
    this.small = batcher.tier === 'medium' && area < this.minScreen * 2;
    return x1 > x0 && y1 > y0 && area >= this.minScreen;
  }

  // Once a frame, before the scene draws (graphics.js render)
  draw() {
    const { gfx } = this, q = gfx.quality, camera = gfx.camera;
    const dt = 1 / 60;   // the fade counts frames (as at 60 fps), so a stalled frame doesn't skip it
    this.frame++;
    if (q === 'low' || !this.live.parent) {   // (detached: Low's plain materials, main.js prepareGraphics)
      if (this.target) { this.target.dispose(); this.target = null; }
      this.k = 0; this.has = false; this.live.visible = false; this.keep(false);
      return;
    }
    const want = this.wanted(camera);
    this.k = want ? Math.min(1, this.k + dt / this.fadeTime) : Math.max(0, this.k - dt / this.fadeTime);
    if (!this.k) { this.has = false; this.since = 0; }
    this.live.visible = this.k > 0;
    this.live.material.uniforms.fade.value = this.k;
    this.keep(want);
    if (!want) return;   // fading out: the last picture holds
    // the first two live frames always draw: the batches only keep what's behind the camera from the next frame's sync
    if (this.since++ >= 2 && this.has && (q !== 'high' || IS_TOUCH) && (this.frame % (this.small ? 2 * this.every : this.every) || this.crowded())) return;
    this.render(q, camera);
  }

  // bugs within --mirror-reach of the glass, past --mirror-crowd: Medium (and a phone's High) holds its last picture
  crowded() {
    const list = this.enemies?.list || [], r2 = this.reach * this.reach;
    _p.setFromMatrixPosition(this.glass.matrixWorld);
    let n = 0;
    for (const e of list) if (!e.dead && e.pos && e.pos.distanceToSquared(_p) < r2 && ++n > this.crowd) return true;
    return false;
  }

  // what's within reach stays in the batches while live
  keep(on) {
    const s = on ? this.keepSphere.set(_p.setFromMatrixPosition(this.glass.matrixWorld), this.reach) : null;
    batcher.keep = s;
    if (this.statics) this.statics.keep = s;
  }

  ensureTarget(q) {
    // sharper or softer with the picture's own pixel ratio, up to 1 (the frame governor's, src/pacing.js), in powers of two
    const f = Math.min(1, this.gfx.renderer.getPixelRatio()), size = Math.max(64, 2 ** Math.round(Math.log2(this.size[q] * f))), samples = this.samples[q];
    if (this.target && this.target.width === size && this.target.samples === samples) return this.target;
    this.target?.dispose();
    this.target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, samples });
    this.live.material.uniforms.map.value = this.target.texture;
    this.has = false;
    return this.target;
  }

  // At load and after a graphics switch (main.js uploadAll): ready the target and the room's surfaces for it, a 4 by 4 corner
  warm(scene, camera) {
    const q = this.gfx.quality;
    if (q === 'low') return;
    const r = this.gfx.renderer, t = this.ensureTarget(q), was = r.getRenderTarget(), live = this.live.visible;
    t.scissorTest = true; t.scissor.set(0, 0, 4, 4);
    this.live.visible = false;   // (it reads this picture)
    try { r.setRenderTarget(t); r.render(scene, camera); } finally { t.scissorTest = false; this.live.visible = live; r.setRenderTarget(was); }
  }

  render(q, camera) {
    const g = this.glass, cam = this.cam, r = this.gfx.renderer, scene = this.gfx.scene, target = this.ensureTarget(q);
    // the camera seen in the glass: its position and view reflected through the glass's plane
    _p.setFromMatrixPosition(g.matrixWorld);
    _n.set(0, 0, 1).transformDirection(g.matrixWorld);
    _c.setFromMatrixPosition(camera.matrixWorld);
    cam.position.subVectors(_p, _c).reflect(_n).negate().add(_p);
    _rot.extractRotation(camera.matrixWorld);
    _t.set(0, 0, -1).applyMatrix4(_rot).add(_c);
    _t.subVectors(_p, _t).reflect(_n).negate().add(_p);
    cam.up.set(0, 1, 0).applyMatrix4(_rot).reflect(_n);
    cam.lookAt(_t);
    cam.far = camera.far;   // (the background reads it)
    cam.layers.mask = camera.layers.mask;
    cam._reversedDepth = camera.reversedDepth;   // (three would otherwise rebuild its projection, the first time, from its own lens)
    cam.updateMatrixWorld();
    const pm = cam.projectionMatrix.copy(camera.projectionMatrix), e = pm.elements;
    // cropped to the glass's outline: the whole picture lands on the glass
    const P = g.geometry.parameters;
    let x0 = 1, x1 = -1, y0 = 1, y1 = -1, whole = false;
    for (let i = 0; i < 4; i++) {
      const sx = CX[i], sy = CY[i];
      _corner.set(sx * P.width / 2, sy * P.height / 2, 0, 1).applyMatrix4(g.matrixWorld).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(pm);
      if (_corner.w <= 0) { whole = true; break; }
      const x = _corner.x / _corner.w, y = _corner.y / _corner.w;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (!whole) {
      x0 = Math.max(-1, x0); y0 = Math.max(-1, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1);
      if (x1 - x0 > 1e-4 && y1 - y0 > 1e-4) {
        const ax = 2 / (x1 - x0), bx = -(x1 + x0) / (x1 - x0), ay = 2 / (y1 - y0), by = -(y1 + y0) / (y1 - y0);
        for (let k = 0; k < 4; k++) { e[k * 4] = ax * e[k * 4] + bx * e[k * 4 + 3]; e[k * 4 + 1] = ay * e[k * 4 + 1] + by * e[k * 4 + 3]; }
      }
    }
    this.textureMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(pm).multiply(cam.matrixWorldInverse).multiply(this.live.matrixWorld);
    // the near plane on the glass, the far one (below) about --mirror-reach out: depth runs from the glass (d = 0) to d = w / k
    _plane.setFromNormalAndCoplanarPoint(_n, _p).applyMatrix4(cam.matrixWorldInverse);
    _clip.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    // k puts the cut --mirror-reach past the glass on the nearest-cut of its four corners' lines of sight (the least k): one
    // plane, slanted to the glass, so it lies farther on the other corners and can lie nearer on middle lines from very
    // close up; from where the game's camera gets, it lies past the bedroom on every line (story floor-mirror-cut-lies-past-the-bedroom)
    const bias = 0.001;
    let k = Infinity;
    for (let i = 0; i < 4; i++) {
      _t.set(CX[i] * P.width / 2, CY[i] * P.height / 2, 0).applyMatrix4(g.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
      _t.multiplyScalar(1 + this.reach / _t.length());   // that corner's line of sight, --mirror-reach past the glass
      k = Math.min(k, -_t.z / Math.max(1e-3, _clip.x * _t.x + _clip.y * _t.y + _clip.z * _t.z + _clip.w));
    }
    if (camera.reversedDepth) {   // z/w: 1 on the glass, 0 at the far cut
      e[2] = e[3] - k * _clip.x; e[6] = e[7] - k * _clip.y; e[10] = e[11] - k * _clip.z; e[14] = e[15] - k * (_clip.w - bias);
    } else {                      // z/w: -1 on the glass, 1 at the far cut (normal and log depth: the clip planes are the same)
      e[2] = 2 * k * _clip.x - e[3]; e[6] = 2 * k * _clip.y - e[7]; e[10] = 2 * k * _clip.z - e[11]; e[14] = 2 * k * (_clip.w - bias) - e[15];
    }
    cam.projectionMatrixInverse.copy(pm).invert();
    const was = r.getRenderTarget(), wasGlass = g.visible;
    g.visible = false; this.live.visible = false;
    try {
      r.setRenderTarget(target);
      r.state.buffers.depth.setMask(true);
      r.clear();
      this.statics?.reveal(true);   // the furniture behind the camera, which only the mirror sees
      this.hideFar(true);
      if (q === 'medium') {
        // The reflection occupies only part of the screen. Keep attack cues, skip ambient dust.
        for (const o of scene.children) if (o.visible && o.name === 'motes') {
          o.visible = false; this.hid.push(o);
        }
      }
      batcher.detail(true);
      r.render(scene, cam);
    } finally {
      batcher.detail(false);
      this.hideFar(false);
      this.statics?.reveal(false);
      r.setRenderTarget(was);
      g.visible = wasGlass; this.live.visible = true;
    }
    this.has = true;
    this.drawn++;
  }

  // The furniture drawn by itself and wholly past --mirror-reach, hidden for the picture (on) and back (off)
  hideFar(on) {
    if (!on) { for (const o of this.hid) o.visible = true; this.hid.length = 0; return; }
    if (!this.far) {
      this.far = [];
      const s = new THREE.Sphere();
      _p.setFromMatrixPosition(this.glass.matrixWorld);
      for (const root of this.rooms) {
        root.traverse((o) => {
          if (!o.isMesh || o.children.length || o.layers.mask === PARKED || !o.geometry) return;   // (a batched piece: its batch draws it)
          if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
          s.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld);
          if (s.center.distanceTo(_p) - s.radius > this.reach) this.far.push(o);
        });
      }
    }
    for (const o of this.far) if (o.visible) { o.visible = false; this.hid.push(o); }
  }
}

const shown = (o) => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
