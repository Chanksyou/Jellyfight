// Sheer linen for act 3's bedroom curtains (apartment.js gives it to the Sheer_curtain meshes at load): a woven
// picture painted once in code, like the grain in surfaces.js. Fine plain-weave threads, each a little lighter or
// darker, the thick-and-thin slubs real linen has along both threads, and open gaps between the threads that let
// more light through (the picture's alpha). A matching normal map catches the light on the threads. Numbers are
// --linen-* in content/look.css. One picture pair for every panel; nothing else in the game uses it.
import * as THREE from 'three';
import { LOOK } from './look.js';

const S = 512, P = 4;   // picture size (px) and the thread spacing (px): 128 threads each way per tile
let tiles = null;

function paint() {
  let seed = 23;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const N = S / P;
  // each thread: its own shade, and along it a thickness that swells into slubs (tapered, a few per tile, wrapping)
  const thread = () => {
    const thick = new Float32Array(S).fill(0.34 + rnd() * 0.08), shade = (rnd() - 0.5) * 0.06;
    for (let s = 0, n = rnd() < 0.55 ? 1 + Math.floor(rnd() * 3) : 0; s < n; s++) {
      const at = Math.floor(rnd() * S), len = 16 + Math.floor(rnd() * 140), boost = 0.16 + rnd() * 0.26;
      for (let i = 0; i < len; i++) thick[(at + i) % S] += boost * Math.sin((i / len) * Math.PI);
    }
    return { thick, shade };
  };
  const weft = Array.from({ length: N }, thread), warp = Array.from({ length: N }, thread);   // weft runs across (u), warp down (v)
  const cover = (t, d) => THREE.MathUtils.clamp((t * P * 0.5 - Math.abs(d)) / 0.9 + 0.5, 0, 1);   // how much of a pixel the thread covers
  const h = new Float32Array(S * S), rgba = new Uint8Array(S * S * 4);
  const open = LOOK.num('linen-open', 0.3), tone = LOOK.num('linen-tone', 0.06);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const j = Math.floor(y / P), i = Math.floor(x / P), dy = (y % P) + 0.5 - P / 2, dx = (x % P) + 0.5 - P / 2;
    const a = weft[j], b = warp[i], cw = cover(a.thick[x], dy), cv = cover(b.thick[y], dx);
    const over = (i + j) % 2 === 0;   // plain weave: the weft over the warp, then under
    const c = 1 - (1 - cw) * (1 - cv);
    const top = over ? cw : cv * (1 - cw * 0.5), slub = Math.max(a.thick[x], b.thick[y]) - 0.38;
    h[y * S + x] = c * 0.6 + top * 0.25 + slub * 0.9;
    const lum = 1 - tone + tone * (0.55 * c + 0.45 * Math.min(1, slub * 2.5 + 0.5)) + (over ? a.shade : b.shade);
    const k = (y * S + x) * 4, g = Math.round(THREE.MathUtils.clamp(lum, 0, 1) * 255);
    rgba[k] = g; rgba[k + 1] = Math.round(g * 0.995); rgba[k + 2] = Math.round(g * 0.985);
    rgba[k + 3] = Math.round((1 - open + open * Math.min(1, c + slub * 0.8)) * 255);
  }
  const nrm = new Uint8Array(S * S * 4), str = 2.2;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (h[y * S + ((x + 1) % S)] - h[y * S + ((x - 1 + S) % S)]) * str;
    const dy = (h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x]) * str;
    const k = (y * S + x) * 4, inv = 1 / Math.hypot(dx, dy, 1);
    nrm[k] = (-dx * inv * 0.5 + 0.5) * 255; nrm[k + 1] = (dy * inv * 0.5 + 0.5) * 255; nrm[k + 2] = (inv * 0.5 + 0.5) * 255; nrm[k + 3] = 255;
  }
  const tex = (data, color) => {
    const t = new THREE.DataTexture(data, S, S);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4;
    if (color) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true;
    return t;
  };
  return { map: tex(rgba, true), normalMap: tex(nrm, false) };
}

// Give a hanging panel the linen: coordinates in metres across and down the cloth (one tile = --linen-tile m),
// and the picture on its material (shared, so once per material).
export function dressLinen(mesh) {
  const g = mesh.geometry, pos = g.attributes.position;
  mesh.updateWorldMatrix(true, false);
  const box = new THREE.Box3().setFromObject(mesh), across = box.max.x - box.min.x >= box.max.z - box.min.z ? 0 : 2;
  const tile = LOOK.num('linen-tile', 0.16), v = new THREE.Vector3(), uv = new Float32Array(pos.count * 2);
  for (let k = 0; k < pos.count; k++) {
    v.fromBufferAttribute(pos, k).applyMatrix4(mesh.matrixWorld);
    uv[2 * k] = v.getComponent(across) / tile; uv[2 * k + 1] = v.y / tile;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const m = mesh.material;
  if (m.userData.linen) return;
  tiles ||= paint();
  m.map = tiles.map; m.normalMap = tiles.normalMap;
  const s = LOOK.num('linen-normal', 0.6);
  m.normalScale = new THREE.Vector2(s, s);
  m.userData.linen = true;
  m.needsUpdate = true;
}
