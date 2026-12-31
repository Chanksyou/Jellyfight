// The bugs' shadows in the new world (systems.js ShadowSystem): every bug model, drawn once at load as the land's one low light
// (its moon, or the coast's dawn) throws it on the ground, from DIRS sides, because a bug turns and the light doesn't.
// Each picture keeps three things: the cast shadow, crisp by the feet and softer the higher the part that throws it (red);
// the same all soft, for a bug in the air (green); and the dark right under the body, where it touches the ground (blue).
// In play a bug takes the nearest side's picture, sheared by what is left of the turn (`lay`), so its shadow turns without a step.
// All of it is one read of one picture for each pixel of shadow, as the round ones are: nothing is drawn or worked out in play.
import * as THREE from 'three';
import { LOOK } from './look.js';

export const DIRS = 16;
const CELL = 96, TAU = Math.PI * 2;

// a box blur of radius `r`, `passes` times, by running sums (its cost is the same for any r)
function blur(src, r, passes) {
  let a = src, b = new Float32Array(src.length); const n = 2 * r + 1;
  if (r < 1) return Float32Array.from(src);
  a = Float32Array.from(src);
  for (let p = 0; p < passes * 2; p++) {
    const du = p % 2 ? CELL : 1, dv = p % 2 ? 1 : CELL;
    for (let v = 0; v < CELL; v++) {
      const o = v * dv; let s = 0;
      for (let u = 0; u < r; u++) s += a[o + u * du];
      for (let u = 0; u < CELL; u++) { if (u + r < CELL) s += a[o + (u + r) * du]; if (u - r - 1 >= 0) s -= a[o + (u - r - 1) * du]; b[o + u * du] = s / n; }
    }
    [a, b] = [b, a];
  }
  return a;
}

export class ShadowCasts {
  // `light`: the way to the land's light
  constructor(light, most) {
    const flat = Math.hypot(light.x, light.z);
    this.x = -light.x / flat; this.z = -light.z / flat;                                              // the way shadows fall
    this.long = Math.min(LOOK.num('shadow-cast-long', 1.5), flat / Math.max(0.05, light.y));         // how far, for each metre of height
    this.yaw = Math.atan2(this.x, this.z);
    this.sharp = LOOK.num('shadow-cast-sharp', 1); this.soft = LOOK.num('shadow-cast-soft', 4); this.touch = LOOK.num('shadow-cast-touch', 0.02);
    this.rows = most; this.cells = new Map(); this.data = new Uint8Array(CELL * DIRS * CELL * most * 4);
    this.texture = new THREE.DataTexture(this.data, CELL * DIRS, CELL * most, THREE.RGBAFormat);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter; this.texture.generateMipmaps = false;
    this.renders = 0;
  }
  // what a part is drawn with: how much light it stops (red) and how high it is (green), the most of what lies over each other
  ink(k, uniforms) {
    const inks = this.inks ||= new Map(); if (!inks.has(k)) inks.set(k, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...uniforms, uStops: { value: k } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'uniform vec2 uThrow; varying float vY; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vY = max(0.0, w.y); w.xz += uThrow * vY; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'uniform float uTop, uStops; varying float vY; void main() { gl_FragColor = vec4(uStops, vY / uTop, 1.0 - vY / uTop, 1.0); }' }));
    return inks.get(k);
  }
  get(key) { return this.cells.get(key); }

  // Draw `object` (standing at its own origin, its size as it plays) from every side into the row `key`. `r`: the bug's radius, which the sizes kept are in.
  draw(renderer, key, object, r) {
    if (this.cells.has(key) || this.cells.size >= this.rows) return;
    const scene = this.scene ||= new THREE.Scene(), hidden = [], shown = [], corners = [], uniforms = this.uniforms ||= { uThrow: { value: new THREE.Vector2() }, uTop: { value: 1 } }; let top = 1e-3;
    scene.add(object); object.updateMatrixWorld(true);
    object.traverseVisible((o) => {
      const m = [o.material].flat()[0], glow = m && (m.blending === THREE.AdditiveBlending || m.depthTest === false);
      if (o.isMesh && !o.isInstancedMesh && !glow) {
        shown.push([o, o.frustumCulled, o.material]); o.frustumCulled = false;                      // (it is drawn sheared, not where it stands)
        o.material = this.ink(m.transparent ? Math.min(1, m.opacity) : 1, uniforms);                // a clear wing throws a faint shadow
        o.geometry.boundingBox || o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox;
        for (let i = 0; i < 8; i++) { const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(o.matrixWorld); p.y = Math.max(0, p.y); corners.push(p); top = Math.max(top, p.y); }
      } else if (o.isMesh || o.isPoints || o.isLine || o.isSprite) { hidden.push(o); o.visible = false; }
    });
    const prev = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear };
    try {
      if (!corners.length) return;
      const W = CELL * DIRS, H = CELL * 2, rt = this.rt ||= new THREE.WebGLRenderTarget(W, H), cam = this.cam ||= new THREE.OrthographicCamera(), px = this.px ||= new Uint8Array(W * H * 4), row = this.cells.size, dirs = [];
      uniforms.uTop.value = top; cam.near = 0.001; cam.far = top + 2;
      renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
      // each side's picture lies along its shadow and fits it: first a look at how far the ink reaches (every pixel round it would be a layer on a phone), then the picture
      const pad = (this.soft + 1) / CELL * 2;
      for (const fit of [0, 1]) {
        renderer.setRenderTarget(rt); rt.viewport.set(0, 0, W, H); renderer.setRenderTarget(rt); renderer.clear();
        for (let i = 0; i < DIRS; i++) {
          const a = i / DIRS * TAU, s = Math.sin(a), c = Math.cos(a), tx = s * this.long, tz = c * this.long; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
          if (!fit) for (const p of corners) for (const q of [0, 1]) { const x = p.x + tx * p.y * q, z = p.z + tz * p.y * q, u = x * c - z * s, v = x * s + z * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
          else {
            for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) if (px[((CELL - 1 - y) * W + i * CELL + x) * 4] || px[((H - 1 - y) * W + i * CELL + x) * 4]) { u0 = Math.min(u0, x); u1 = Math.max(u1, x + 1); v0 = Math.min(v0, y); v1 = Math.max(v1, y + 1); }
            const D = dirs[i], at = (m, h, k) => m + (k / CELL * 2 - 1) * h; [u0, u1, v0, v1] = [at(D.u, D.hu, u0), at(D.u, D.hu, u1), at(D.v, D.hv, v0), at(D.v, D.hv, v1)];
          }
          const u = (u0 + u1) / 2, v = (v0 + v1) / 2, hu = Math.max(1e-3, (u1 - u0) / 2) * (1 + fit * pad), hv = Math.max(1e-3, (v1 - v0) / 2) * (1 + fit * pad), cx = u * c + v * s, cz = v * c - u * s; dirs[i] = { u, v, hu, hv };
          cam.left = -hu; cam.right = hu; cam.top = hv; cam.bottom = -hv; cam.position.set(cx, top + 1, cz); cam.up.set(-s, 0, -c); cam.lookAt(cx, 0, cz); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
          for (const thrown of [1, 0]) { uniforms.uThrow.value.set(tx * thrown, tz * thrown); rt.viewport.set(i * CELL, thrown ? 0 : CELL, CELL, CELL); renderer.setRenderTarget(rt); renderer.render(scene, cam); }
        }
        renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
      }
      this.renders++;
      const cast = new Float32Array(CELL * CELL), high = new Float32Array(CELL * CELL), near = new Float32Array(CELL * CELL), d = this.data;
      for (let i = 0; i < DIRS; i++) {
        for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
          const k = y * CELL + x, j = ((CELL - 1 - y) * W + i * CELL + x) * 4, u = j + CELL * W * 4;   // (read back from its foot up, which is the shadow's far end)
          cast[k] = px[j] / 255; high[k] = px[j + 1] / 255; near[k] = px[u] / 255 * Math.exp((px[u + 2] / 255 - 1) * top / this.touch);   // (blue: how low its lowest part is)
        }
        const sharp = blur(cast, this.sharp, 2), soft = blur(cast, this.soft, 2), up = blur(high, 3, 1), on = blur(cast, 3, 1), under = blur(near, 3, 2);
        for (let y = 1; y < CELL - 1; y++) for (let x = 1; x < CELL - 1; x++) {   // (a clear rim: no bleed from the next picture)
          const k = y * CELL + x, to = ((row * CELL + y) * W + i * CELL + x) * 4, h = on[k] > 0.01 ? Math.min(1, up[k] / on[k]) : 1, full = Math.min(1, sharp[k] * 1.25);
          d[to] = 255 * (full + (soft[k] - full) * h * 0.7); d[to + 1] = 255 * soft[k]; d[to + 2] = 255 * Math.min(1, under[k] * 1.3);
        }
      }
      this.cells.set(key, { row, dirs, r }); this.texture.needsUpdate = true;
    } finally {
      for (const o of hidden) o.visible = true; for (const [o, was, m] of shown) { o.frustumCulled = was; o.material = m; }
      scene.remove(object); renderer.autoClear = prev.auto; renderer.setRenderTarget(prev.target); renderer.setClearColor(prev.color, prev.alpha);
    }
  }

  // A bug of radius `r` turned to `yaw` whose shadow falls (tx, tz) for each metre of height: which picture it takes, and the ground
  // it covers, as `to`: ax az, bx bz the ground a step across and a step along the picture is, x z its middle from the bug, u v its corner.
  lay(cell, yaw, r, tx, tz, to) {
    const turn = Math.atan2(tx, tz) - yaw, i = ((Math.round(turn / TAU * DIRS) % DIRS) + DIRS) % DIRS, D = cell.dirs[i];
    const a = i / DIRS * TAU + yaw, dx = Math.sin(a), dz = Math.cos(a), ex = tx / this.long - dx, ez = tz / this.long - dz;   // the way it was drawn, and what is left over
    const put = (u, v, name) => { to[name + 'x'] = (u * dz + v * (dx + ex)) * r; to[name + 'z'] = (v * (dz + ez) - u * dx) * r; };
    put(D.hu / cell.r, 0, 'a'); put(0, D.hv / cell.r, 'b'); put(D.u / cell.r, D.v / cell.r, ''); to.u = i / DIRS; to.v = cell.row / this.rows; return to;
  }
  finish() { this.rt?.dispose(); this.inks?.forEach((m) => m.dispose()); this.rt = this.inks = this.scene = this.cam = this.px = null; }
}
