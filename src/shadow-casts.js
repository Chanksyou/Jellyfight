// The bugs' shadows in the new world (systems.js ShadowSystem): every bug model, drawn once at load as the land's one low light
// (its moon, or the coast's dawn) throws it on the ground, from DIRS sides, because a bug turns and the light doesn't.
// Each picture keeps four things: the cast shadow, crisp by the feet and softer the higher the part that throws it (red);
// the same all soft, for a bug in the air (green); the dark right under the body, where it touches the ground (blue);
// and how high the part that throws it is (alpha). In play a bug takes the nearest side's picture, and each bit of it is moved by what is
// left of the turn, as far as it is high (the feet stay under the feet): so a shadow turns with its bug and never jumps from one side's to the next.
// The outline is one still pose. Nothing is drawn or worked out for it in play but where it lies.
import * as THREE from 'three';
import { LOOK } from './look.js';

export const DIRS = 32;
const CELL = 80, TAU = Math.PI * 2;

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
    this.away = LOOK.num('shadow-cast-away', 0.15);   // m up: a bug higher than this has its shadow no further off
    this.sharp = LOOK.num('shadow-cast-sharp', 1); this.soft = LOOK.num('shadow-cast-soft', 3); this.touch = LOOK.num('shadow-cast-touch', 0.02);
    this.rows = most; this.cells = new Map(); this.data = new Uint8Array(CELL * DIRS * CELL * most * 4);
    this.texture = new THREE.DataTexture(this.data, CELL * DIRS, CELL * most, THREE.RGBAFormat);
    this.texture.magFilter = this.texture.minFilter = THREE.LinearFilter; this.texture.generateMipmaps = false;
    this.renders = 0;
  }
  get(key) { return this.cells.get(key); }

  // every triangle of `object` that stops light, where it is now, in one mesh: [x, y, z] and how much light it stops (a clear wing throws a faint shadow)
  body(object) {
    const at = [], stops = [], v = new THREE.Vector3(); object.updateMatrixWorld(true);
    object.traverseVisible((o) => {
      const m = [o.material].flat()[0], P = o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position; if (!P || m.blending === THREE.AdditiveBlending || m.depthTest === false) return;
      const ix = o.geometry.index, k = m.transparent ? Math.min(1, m.opacity) : 1;
      for (let i = 0, n = ix ? ix.count : P.count; i < n; i++) { v.fromBufferAttribute(P, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld); at.push(v.x, Math.max(0, v.y), v.z); stops.push(k); }
    });
    return at.length ? { at: new Float32Array(at), stops: new Float32Array(stops) } : null;
  }

  // Draw `object` (standing at its own origin, its size as it plays) from every side into the row `key`. `r`: the bug's radius, which the sizes kept are in.
  draw(renderer, key, object, r) {
    if (this.cells.has(key) || this.cells.size >= this.rows) return;
    const B = this.body(object); if (!B) return;
    const { at } = B, W = CELL * DIRS, H = CELL * 2, dirs = [], g = new THREE.BufferGeometry(); let top = 1e-3; for (let i = 1; i < at.length; i += 3) top = Math.max(top, at[i]);
    g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('aStops', new THREE.BufferAttribute(B.stops, 1));
    const ink = this.ink ||= new THREE.ShaderMaterial({ side: THREE.DoubleSide, transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,   // the most of what lies over each other
      uniforms: { uThrow: { value: new THREE.Vector2() }, uTop: { value: 1 } },
      vertexShader: 'uniform vec2 uThrow; attribute float aStops; varying vec2 vInk; void main() { vInk = vec2(aStops, max(0.0, position.y)); gl_Position = projectionMatrix * viewMatrix * vec4(position + vec3(uThrow.x, 0.0, uThrow.y) * vInk.y, 1.0); }',
      fragmentShader: 'uniform float uTop; varying vec2 vInk; void main() { float y = vInk.y / uTop; gl_FragColor = vec4(vInk.x, y, 1.0 - y, 1.0); }' });
    const scene = this.scene ||= new THREE.Scene(), cam = this.cam ||= new THREE.OrthographicCamera(), rt = this.rt ||= new THREE.WebGLRenderTarget(W, H), px = this.px ||= new Uint8Array(W * H * 4), row = this.cells.size, mesh = new THREE.Mesh(g, ink), U = ink.uniforms;
    const prev = { target: renderer.getRenderTarget(), color: renderer.getClearColor(new THREE.Color()), alpha: renderer.getClearAlpha(), auto: renderer.autoClear }, pad = 1 + (this.soft + 1) / CELL * 2;
    mesh.frustumCulled = false; scene.add(mesh); U.uTop.value = top; cam.near = 0.001; cam.far = top + 2;
    try {
      renderer.setClearColor(0x000000, 0); renderer.autoClear = false; rt.viewport.set(0, 0, W, H); renderer.setRenderTarget(rt); renderer.clear();
      for (let i = 0; i < DIRS; i++) {   // each side's picture lies along its shadow and just holds it (every pixel round it would be a layer on a phone), and room at its sides for the feet to move
        const a = i / DIRS * TAU, s = Math.sin(a), c = Math.cos(a), tx = s * this.long, tz = c * this.long; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9, feet = 0;
        for (let k = 0; k < at.length; k += 3) { const x = at[k], z = at[k + 2], u = x * c - z * s, v = x * s + z * c, e = v + at[k + 1] * this.long; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (e > v1) v1 = e; if (v > feet) feet = v; }
        const slip = Math.max(feet, -v0) * Math.tan(Math.PI / DIRS) * 0.5, u = (u0 + u1) / 2, v = (v0 + v1) / 2, hu = (Math.max(2e-3, u1 - u0) / 2 + slip) * pad, hv = Math.max(2e-3, v1 - v0) / 2 * pad, cx = u * c + v * s, cz = v * c - u * s; dirs.push({ u, v, hu, hv });
        cam.left = -hu; cam.right = hu; cam.top = hv; cam.bottom = -hv; cam.position.set(cx, top + 1, cz); cam.up.set(-s, 0, -c); cam.lookAt(cx, 0, cz); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
        for (const thrown of [1, 0]) { U.uThrow.value.set(tx * thrown, tz * thrown); rt.viewport.set(i * CELL, thrown ? 0 : CELL, CELL, CELL); renderer.setRenderTarget(rt); renderer.render(scene, cam); }
      }
      renderer.readRenderTargetPixels(rt, 0, 0, W, H, px); this.renders++;
      const cast = new Float32Array(CELL * CELL), high = new Float32Array(CELL * CELL), near = new Float32Array(CELL * CELL), d = this.data;
      for (let i = 0; i < DIRS; i++) {
        for (let y = 0; y < CELL; y++) for (let x = 0; x < CELL; x++) {
          const k = y * CELL + x, j = ((CELL - 1 - y) * W + i * CELL + x) * 4, u = j + CELL * W * 4;   // (read back from its foot up, which is the shadow's far end)
          cast[k] = px[j] / 255; high[k] = px[j + 1] / 255; near[k] = px[u] / 255 * Math.exp((px[u + 2] / 255 - 1) * top / this.touch);   // (blue: how low its lowest part is)
        }
        const sharp = blur(cast, this.sharp, 2), soft = blur(cast, this.soft, 2), up = blur(high, 3, 2), on = blur(cast, 3, 2), under = blur(near, 3, 2);
        for (let y = 1; y < CELL - 1; y++) for (let x = 1; x < CELL - 1; x++) {   // (a clear rim: no bleed from the next picture)
          const k = y * CELL + x, to = ((row * CELL + y) * W + i * CELL + x) * 4, h = on[k] > 1e-3 ? Math.min(1, up[k] / on[k]) : (y + 0.5) / CELL, full = Math.min(1, sharp[k] * 1.25);
          d[to] = 255 * (full + (soft[k] - full) * h * 0.7); d[to + 1] = 255 * soft[k]; d[to + 2] = 255 * Math.min(1, under[k] * 1.3); d[to + 3] = 255 * h;   // (1.25, 1.3: a thin leg, and the edge of the dark under it, keep their weight through the blur)
        }
      }
      this.cells.set(key, { row, dirs, r, tall: top * this.long / r }); this.texture.needsUpdate = true;
    } finally { scene.remove(mesh); g.dispose(); renderer.autoClear = prev.auto; renderer.setRenderTarget(prev.target); renderer.setClearColor(prev.color, prev.alpha); }
  }

  // A bug of radius `r` turned to `yaw` whose shadow falls (tx, tz) for each metre of height: which picture it takes, and the ground
  // it covers, as `to`: ax az, bx bz the ground a step across and a step along the picture is, x z its middle from the bug, u v its corner; and for moving each bit by its height
  // (SHADOW_FRAG): eu ev how far a step along moves it, tall how far along the highest part is thrown, mid and half where the picture's middle is along the shadow, and half its length.
  lay(cell, yaw, r, tx, tz, to) {
    const turn = Math.atan2(tx, tz) - yaw, i = ((Math.round(turn / TAU * DIRS) % DIRS) + DIRS) % DIRS, D = cell.dirs[i];
    const a = i / DIRS * TAU + yaw, dx = Math.sin(a), dz = Math.cos(a), ex = tx / this.long - dx, ez = tz / this.long - dz;   // the way it was drawn, and what is left over
    const put = (u, v, name) => { to[name + 'x'] = (u * dz + v * (dx + ex)) * r; to[name + 'z'] = (v * (dz + ez) - u * dx) * r; };
    put(D.hu / cell.r, 0, 'a'); put(0, D.hv / cell.r, 'b'); put(D.u / cell.r, D.v / cell.r, ''); to.eu = (ex * dz - ez * dx) / (2 * D.hu / cell.r); to.ev = (ex * dx + ez * dz) / (2 * D.hv / cell.r); to.tall = cell.tall; to.mid = D.v / cell.r; to.half = D.hv / cell.r; to.u = i / DIRS; to.v = cell.row / this.rows; return to;
  }
  finish() { this.rt?.dispose(); this.ink?.dispose(); this.rt = this.ink = this.scene = this.cam = this.px = null; }
}
