// Close-up surfaces. The jelly is 3.5 cm tall, so the camera sits about 30 cm from whatever it is near,
// and textures drawn for a person-sized view look soft and plain there. Two things fix that, both drawn
// by the rooms' one shader patch (baked-ao.js), so neither adds a draw, a light or a program:
//
//  - The grain: one 256 px tile drawn here at load, four grey patterns in its four channels (wood
//    pores, woven cloth, paint stipple, stone speckle), read by world position on the surface's main
//    axis (so walls and merged furniture without texture coordinates get it too) and multiplied into
//    the surface's colour, so the baked light shows it everywhere, not only in live light. Mipmaps fade
//    it to nothing with distance. Each material picks a pattern at load (detailOf) with its strength
//    from look.css (--detail-*); Low's plain materials leave it out of their shader.
//  - SURFACES: photo textures (CC0, assets/textures, credited in README) that replace a drawn one in the
//    apartment model, loaded as their own files and assigned here when a part loads. The model files stay
//    as they are, so nothing needs baking again (the baked light is multiplied by the surface's colour
//    live). Keep a new picture's average colour close to the drawn one's, so the bake's bounce light
//    still matches it.
import * as THREE from 'three';
import { LOOK } from './look.js';
import { kindOf } from './ambient.js';

// A photo texture in place of a drawn one. match(mesh, material) picks the materials it replaces (the
// model's materials have no names: match by what they have, like the texture's size or the piece's
// name); repeat is times the drawn texture's repeat; detail the grain pattern it takes.
export const SURFACES = [
  // Poly Haven laminate_floor_02, made paler to the drawn floor's colour (tools/textures.mjs). One floor
  // material runs through every room, so acts 1 to 4 change together. The drawn one tiles every 2 m with
  // 11 boards (18 cm); the photo has 8 boards, so it tiles every 1.5 m for 19 cm boards.
  { name: 'floor', finish: true, file: 'floor-laminate.webp', repeat: 1.3, detail: 'wood',
    match: (mesh, m) => mesh.parent?.name === 'Shell' && m.map?.image?.width === 512 && m.map.image.height === 512 && m.map.repeat.x === 0.5 },

  // The corduroy sofa (act 1 and 4): ridges drawn in code (tools/textures.py corduroy; no CC0 fabric
  // set was reachable), the same 16 per tile as the drawn one, so the repeat is unchanged.
  { name: 'sofa', file: 'sofa-corduroy.webp', detail: 'cloth',
    match: (mesh, m) => mesh.parent?.name === 'Corduroy_sofa' && m.map?.image?.width === 128 },
  // The lounge chair's throw (acts 1 and 4): Chan's woven smiley blanket, drawn in code after the photos
  // (tools/textures.py smiley_throw): the jacquard weave, its fuzzy black squares and the stitched edge band.
  // Its fringe is the set dressing's (set-dressing.js buildThrowFringe).
  { name: 'smiley-throw', file: 'smiley-throw.webp', detail: 'cloth',
    match: (mesh, m) => mesh.parent?.name === 'Lounge_chair' && m.map?.image?.width === 400 && m.map.image.height === 500 },
  // The sofa pillows (act 1 and 4), drawn after Chan's photo of the real ones (tools/textures.py): the mustard and
  // teal ones crushed velvet with wrinkles (the teal with its wavy marbling and cream piping), the mushroom a red
  // minky cap with stitched cream spots over a cream corduroy body with a stitched face. The cap already had a
  // drawn texture; the others had only a colour, so `uv` gives them coordinates (fabricUv below) and the picture
  // is scaled to the colour they had (the baked light's bounce was worked out with it). `rim` is the strip of
  // the picture (a share of its width) that the pillow's sides show.
  { name: 'pillow-mustard', file: 'pillow-mustard.webp', uv: 'face', rim: 30 / 512,
    match: (mesh, m) => mesh.parent?.name === 'Mustard_pillow' && !m.map },
  { name: 'pillow-teal', file: 'pillow-teal.webp', uv: 'face', rim: 24 / 512,
    match: (mesh, m) => mesh.parent?.name === 'Blue_pillow' && !m.map },
  { name: 'mushroom-cap', file: 'mushroom-cap.webp',
    match: (mesh, m) => mesh.parent?.name === 'Mushroom_pillow' && m.map?.image?.width === 256 },
  { name: 'mushroom-stem', file: 'mushroom-stem.webp', uv: 'round',
    match: (mesh, m) => mesh.parent?.name === 'Mushroom_pillow' && !m.map && !m.userData.noFabric && m.roughness === 1 },
  // Wood veneers (Poly Haven oak_veneer_03, oak_veneer_01, natural_walnut_veneer), each colour-matched
  // to the drawn wood it replaces. The kitchen's and the Media console's are one picture.
  { name: 'veneer-kitchen', finish: true, file: 'veneer-kitchen.webp', detail: 'wood',
    match: (mesh, m) => isWood(m) && (['Kitchen', 'Refrigerator', 'Vanity'].includes(mesh.parent?.name) || (mesh.parent?.name === 'Media_console' && m.map.repeat.x === 1)) },
  { name: 'veneer-oak', file: 'veneer-oak.webp', detail: 'wood',
    match: (mesh, m) => isWood(m) && ['Standing_desk', 'Cat_window_perches', 'Ladder_bookshelf', 'Plushie_shelf'].includes(mesh.parent?.name) },
  { name: 'veneer-walnut', file: 'veneer-walnut.webp', detail: 'wood',
    match: (mesh, m) => isWood(m) && ['Fluted_sideboard', 'Glass_coffee_table', 'Cubby_bench', 'Nightstand', 'Bed'].includes(mesh.parent?.name) },
  // Act 2's bathroom: white wall tile (Poly Haven long_white_tiles; 0.5 makes its tiles 5 by 7.5 cm like
  // the drawn ones) and the floor: the photographed charcoal 2 by 8 cm mosaic (tools/textures.py mosaic,
  // drawn in code; 16 columns by 4 rows per picture, so 0.8125 of the drawn 3.5 repeat gives 2.2 by 8.8 cm cells).
  { name: 'tile-white', finish: true, file: 'tile-white.webp', repeat: 0.5,
    match: (mesh, m) => mesh.parent?.name === 'Shell' && isTexture(m, 256) && Math.abs(m.map.repeat.y - 4.58) < 0.01 },
  { name: 'tile-dark', file: 'tile-dark.webp', repeat: 0.8125,
    match: (mesh, m) => mesh.parent?.name === 'Shell' && isTexture(m, 256) && m.map.repeat.x === 3.5 },
  // The kitchen's and bathroom vanity's counter (granite_tile_03, cropped and mirrored to tile) and glazed backsplash
  // (rounded_square_tiled_wall).
  { name: 'counter', finish: true, file: 'counter-stone.webp', detail: 'stone',
    match: (mesh, m) => ['Kitchen', 'Vanity'].includes(mesh.parent?.name) && isTexture(m, 256) && m.map.repeat.x === 6 },
  { name: 'backsplash', finish: true, file: 'backsplash.webp', repeat: 0.4,
    match: (mesh, m) => mesh.parent?.name === 'Kitchen' && isTexture(m, 256) && m.map.repeat.x === 9 },
];

function isTexture(m, size) { return m.map?.image?.width === size && m.map.image.height === size; }
// a drawn wood: the bump-tagged 256 px texture (the Media console's is the same picture, tinted)
function isWood(m) { return isTexture(m, 256) && (/bump:/.test(m.name) || m.map.repeat.x === 1); }

const KINDS = ['wood', 'cloth', 'paint', 'stone'];
const uniforms = { detailTile: { value: null }, detailSize: { value: 0.25 } };
let detailTileFallback = false;

function configureDetailTile(t) {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.colorSpace = THREE.NoColorSpace;
  t.flipY = false;
  if (t.image && !('data' in t.image)) {
    let cached = null;
    Object.defineProperty(t.image, 'data', {
      configurable: true,
      get() {
        if (!cached) {
          const c = document.createElement('canvas');
          c.width = this.naturalWidth || this.width;
          c.height = this.naturalHeight || this.height;
          const q = c.getContext('2d');
          q.drawImage(this, 0, 0);
          cached = q.getImageData(0, 0, c.width, c.height).data;
        }
        return cached;
      },
    });
  }
  t.needsUpdate = true;
  return t;
}

// The grain's uniforms for a material's shader (baked-ao.js's patch): the shared tile (preloaded from
// detail-grain.png, with grainTile() as a synchronous fallback), and this material's pattern at its strength
export function detailUniforms(kind) {
  if (!uniforms.detailTile.value) {
    uniforms.detailTile.value = grainTile();
    detailTileFallback = true;
  }
  uniforms.detailSize.value = LOOK.num('detail-size', 0.25);
  return { ...uniforms, detailMix: { value: new THREE.Vector4().fromArray(KINDS.map((k) => (k === kind ? LOOK.num(`detail-${k}`, 0) : 0))) } };
}

// Which grain a material takes (null: none): drawn wood (the bump-tagged textures) pores; the rooms'
// plain paint (walls, ceilings, trim, doors) and matt flat colours a stipple; very rough flat colours
// (bedding, upholstery, rugs) a weave. Glass, metal, glowing and see-through things, and drawn
// pictures (posters, prints) none.
export function detailOf(mesh, m, surface) {
  if (surface) return surface.detail || null;
  if (!m.isMeshStandardMaterial || m.transparent || m.transmission > 0 || m.metalness > 0.3 || m.emissiveMap) return null;
  if (/bump:/.test(m.name)) return 'wood';
  if (m.map) return null;
  for (let o = mesh; o; o = o.parent) if (o.name === 'Shell' || o.name.startsWith('door-')) return 'paint';
  if (m.roughness >= 0.9) return 'cloth';
  return m.roughness >= 0.6 ? 'paint' : null;
}

const pictures = new Map();
function picture(file) {
  if (!pictures.has(file)) pictures.set(file, new THREE.TextureLoader().loadAsync(new URL(`../assets/textures/${file}`, import.meta.url).href)
    .catch((e) => { console.warn(`texture ${file} did not load: the drawn one stays`, e); return null; }));
  return pictures.get(file);
}

// Dress a freshly loaded part of the apartment: photo textures in place of the drawn ones, and each
// material's grain (its kind in userData.detail; the numbers are read when its shader is built, since
// look.css loads after the rooms). Before it is drawn, so a replaced texture is never uploaded.
export async function dressSurfaces(root) {
  const found = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of [].concat(o.material)) {
      if ('detail' in m.userData) continue;
      const surface = SURFACES.find((s) => s.match(o, m));
      m.userData.detail = detailOf(o, m, surface);
      m.userData.surface = surface?.name || null;
      if (surface) found.push([surface, m, o]);
    }
  });
  const detailPromise = !uniforms.detailTile.value || detailTileFallback ? picture('detail-grain.png') : null;
  await Promise.all([
    ...[...new Set(found.map(([s]) => s.file))].map(picture),
    ...(detailPromise ? [detailPromise] : []),
  ]);
  if (detailPromise) {
    const prebaked = await detailPromise;
    if (prebaked) {
      if (detailTileFallback && uniforms.detailTile.value) uniforms.detailTile.value.dispose();
      uniforms.detailTile.value = configureDetailTile(prebaked);
      detailTileFallback = false;
    }
  }
  const copies = new Map();
  for (const [surface, m, mesh] of found) {
    const image = await picture(surface.file);
    if (!image) continue;
    if (surface.uv) { fabricOn(mesh, m, image, surface); continue; }
    const old = m.map, key = `${surface.file}|${old.repeat.x},${old.repeat.y}`;
    if (!copies.has(key)) {
      const t = image.clone();   // (copies share one image and one upload)
      if (surface.finish) t.userData.finish = true;
      t.colorSpace = THREE.SRGBColorSpace;
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.copy(old.repeat).multiplyScalar(surface.repeat || 1);
      for (const k of ['offset', 'center']) t[k].copy(old[k]);
      for (const k of ['rotation', 'flipY', 'channel', 'anisotropy']) t[k] = old[k];
      t.needsUpdate = true;
      copies.set(key, t);
    }
    m.map = copies.get(key);
    m.userData.surface = surface.name;
  }
  return found.length;
}

// A picture on a piece that had only a colour. 'face': a flat cushion (its thin axis the shortest side of its box),
// the picture spread over its face once, the outer `rim` of it on the sides (a vertex's share of the face's normal
// slides its coordinate from the picture's inside to its very edge, so the bevel runs into the rim). 'round': a
// cylinder round y, once round (the picture's middle at +z) and once up. The colour is divided by the picture's
// average so the pillow keeps the brightness it had.
function fabricOn(mesh, m, image, surface) {
  const { uv, rim = 0 } = surface;
  const g = mesh.geometry;
  if (!g.attributes.uv) {
    g.computeBoundingBox();
    const pos = g.attributes.position, nor = g.attributes.normal, b = g.boundingBox, size = b.getSize(new THREE.Vector3()), mid = b.getCenter(new THREE.Vector3());
    const out = new Float32Array(pos.count * 2), P = [0, 0, 0], N = [0, 0, 0];
    const thin = size.x < size.y ? (size.x < size.z ? 0 : 2) : (size.y < size.z ? 1 : 2), [a, c] = [0, 1, 2].filter((k) => k !== thin);
    for (let i = 0; i < pos.count; i++) {
      P[0] = pos.getX(i) - mid.x; P[1] = pos.getY(i) - mid.y; P[2] = pos.getZ(i) - mid.z;
      if (uv === 'round') {
        out[2 * i] = Math.atan2(P[0], P[2]) / (2 * Math.PI) + 0.5;
        out[2 * i + 1] = P[1] / size.y + 0.5;
      } else {
        N[0] = nor.getX(i); N[1] = nor.getY(i); N[2] = nor.getZ(i);
        const k = 1 - 2 * rim * Math.abs(N[thin]);
        out[2 * i] = 0.5 + (P[a] / [size.x, size.y, size.z][a]) * k;
        out[2 * i + 1] = 0.5 + (P[c] / [size.x, size.y, size.z][c]) * k;
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
    if (uv === 'round') mendSeam(g);
  }
  const t = image.clone();
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 4;
  t.needsUpdate = true;
  const mean = meanLinear(image.image);
  m.color.setRGB(m.color.r / mean[0], m.color.g / mean[1], m.color.b / mean[2], THREE.LinearSRGBColorSpace);
  m.map = t;
  m.userData.surface = surface.name;
  m.needsUpdate = true;
}

// a picture's average colour in linear light
function meanLinear(image) {
  const S = 32, c = document.createElement('canvas');
  c.width = c.height = S;
  const q = c.getContext('2d');
  q.drawImage(image, 0, 0, S, S);
  const d = q.getImageData(0, 0, S, S).data, sum = [0, 0, 0], lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += lin(d[i + k] / 255);
  return sum.map((v) => v / (S * S));
}

// round a cylinder the coordinate jumps from 1 back to 0 at the back: give each triangle that crosses it its own
// copies of the low vertices, coordinates a whole turn higher (the picture repeats), so nothing smears across it
function mendSeam(g) {
  const uv = g.attributes.uv;
  if (!g.index) return;
  // edit a copy: the compressed apartment shares index buffers between meshes, and changing this one in
  // place pointed the others at vertices they don't have (collision then ran on NaN triangles)
  const idx = new THREE.BufferAttribute(new Uint32Array(g.index.array), 1);
  const copies = new Map(), add = [], base = g.attributes.position.count;
  for (let t = 0; t < idx.count; t += 3) {
    const u = [0, 1, 2].map((k) => uv.getX(idx.getX(t + k)));
    if (Math.max(...u) - Math.min(...u) <= 0.5) continue;
    for (let k = 0; k < 3; k++) {
      if (u[k] >= 0.5) continue;
      const v = idx.getX(t + k);
      if (!copies.has(v)) { copies.set(v, base + add.length); add.push(v); }
      idx.setX(t + k, copies.get(v));
    }
  }
  if (!add.length) return;
  for (const name of Object.keys(g.attributes)) {
    const at = g.attributes[name], n = at.itemSize, arr = new at.array.constructor((base + add.length) * n);
    arr.set(at.array.subarray(0, base * n));
    add.forEach((v, j) => { for (let k = 0; k < n; k++) arr[(base + j) * n + k] = at.array[v * n + k]; });
    const out = new THREE.BufferAttribute(arr, n, at.normalized);
    if (name === 'uv') add.forEach((v, j) => out.setX(base + j, at.getX(v) + 1));
    g.setAttribute(name, out);
  }
  g.setIndex(idx);
}

// Synchronous fallback for the grain tile if detail-grain.png has not loaded yet: 256 px, every
// pattern tiling, each channel's average 0.5 (no change) and the same spread.
function grainTile(S = 256) {
  let seed = 7;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const wrap = (v) => ((v % S) + S) % S;
  // tileable value noise: cx by cy cells over the tile, added into h
  const noise = (h, cx, cy, amp) => {
    const g = Array.from({ length: cx * cy }, rnd), at = (i, j) => g[(j % cy) * cx + (i % cx)];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const fx = (x / S) * cx, fy = (y / S) * cy, x0 = Math.floor(fx), y0 = Math.floor(fy);
      let tx = fx - x0, ty = fy - y0;
      tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
      h[y * S + x] += amp * ((at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty);
    }
  };
  const ch = KINDS.map(() => new Float32Array(S * S));
  const [wood, cloth, paint, stone] = ch;
  // wood: grain streaks along u (noise stretched 16 to 1), then pores, short dark dashes along the grain
  noise(wood, 4, 64, 0.6); noise(wood, 8, 128, 0.4);
  for (let k = 0; k < 2200; k++) {
    const x = Math.floor(rnd() * S), y = Math.floor(rnd() * S), len = 2 + Math.floor(rnd() * 6), d = 0.25 + rnd() * 0.35;
    for (let i = 0; i < len; i++) wood[y * S + wrap(x + i)] -= d;
  }
  // cloth: a plain weave, threads 4 px (about 4 mm) apart, each thread a little lighter or darker
  const warp = Array.from({ length: S / 4 }, rnd), weft = Array.from({ length: S / 4 }, rnd);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = x >> 2, j = y >> 2, u = Math.sin(Math.PI * ((x % 4) + 0.5) / 4), v = Math.sin(Math.PI * ((y % 4) + 0.5) / 4);
    cloth[y * S + x] = (i + j) & 1 ? u * (0.55 + 0.45 * v) + 0.3 * warp[i] : v * (0.55 + 0.45 * u) + 0.3 * weft[j];
  }
  // paint: a roller's stipple, mostly 2 to 8 px bumps over a faint unevenness
  noise(paint, 16, 16, 0.15); noise(paint, 64, 64, 0.4); noise(paint, 128, 128, 0.45);
  // stone: a little cloudiness and speckles, light and dark, 1 to 4 px
  noise(stone, 8, 8, 0.3); noise(stone, 32, 32, 0.2);
  for (let k = 0; k < 1800; k++) {
    const cx = rnd() * S, cy = rnd() * S, r = 0.6 + rnd() * 1.6, d = (rnd() < 0.6 ? -1 : 1) * (0.3 + rnd() * 0.5);
    for (let y = Math.floor(cy - r); y <= cy + r; y++) for (let x = Math.floor(cx - r); x <= cx + r; x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= r * r) stone[wrap(y) * S + wrap(x)] += d;
    }
  }
  const data = new Uint8Array(S * S * 4);
  ch.forEach((h, c) => {
    let mean = 0, sq = 0;
    for (const v of h) { mean += v; sq += v * v; }
    mean /= h.length;
    const sd = Math.sqrt(sq / h.length - mean * mean) || 1;
    for (let i = 0; i < h.length; i++) data[i * 4 + c] = Math.max(0, Math.min(255, Math.round(127.5 + ((h[i] - mean) / sd) * 0.17 * 255)));
  });
  const tex = new THREE.DataTexture(data, S, S, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// The shader's side (baked-ao.js puts it in the rooms' patch): a factor round 1 for the surface's colour,
// read on the world plane the surface faces most. Not in Low's plain (Lambert) materials.
export const DETAIL_FRAGMENT = /* glsl */`
  uniform sampler2D detailTile;
  uniform float detailSize;
  uniform vec4 detailMix;
  float surfaceDetail() {
    vec3 n = abs(vAoNormal);
    vec2 p = n.y >= max(n.x, n.z) ? vAoPos.xz : (n.x >= n.z ? vAoPos.zy : vAoPos.xy);
    return 1.0 + dot(texture(detailTile, p / detailSize) - 0.5, detailMix) * 2.0;
  }`;

// What a mesh sounds like when the jelly lands on it or a bubble pops on it (src/sfx.js `surfaceTick`): one of
// SOUND_KINDS, by the piece's name first (plants, cloth, glassware), then by what the material is. Cached on
// the material. A mesh with several materials takes its first; the rooms' shell (the floor) is wood.
export const SOUND_KINDS = ['glass', 'tile', 'wood', 'metal', 'fabric', 'plastic', 'plant'];
const FABRIC = /pillow|plush|cushion|sofa|bed\b|rug|mat\b|blanket|towel|cloth|curtain|shade|bag|cat_|dendi|chair|bolster|knit|crochet/i;
const BY_SURFACE = { floor: 'wood', sofa: 'fabric', 'tile-white': 'tile', 'tile-dark': 'tile', counter: 'tile', backsplash: 'tile' };
export function soundOf(mesh) {
  const m = [].concat(mesh?.material || [])[0];
  if (!m) return 'wood';
  if (m.userData.sound) return m.userData.sound;
  let kind = null;
  for (let o = mesh; o && !kind; o = o.parent) {
    const uc = o.userData?.usdcraft?.surface;
    if (uc && SOUND_KINDS.includes(uc)) { kind = uc; break; }
    const k = kindOf(o.name);
    kind = k === 'sway' ? 'plant' : k === 'rattle' ? 'glass' : k === 'cloth' || FABRIC.test(o.name) ? 'fabric' : null;
  }
  kind ||= BY_SURFACE[m.userData.surface];
  if (!kind) {
    if (m.transparent || m.transmission > 0) kind = 'glass';
    else if (m.metalness > 0.4) kind = 'metal';
    else if (/bump:/.test(m.name) || m.userData.detail === 'wood') kind = 'wood';
    else if (m.roughness >= 0.9) kind = 'fabric';
    else if (m.userData.detail === 'stone') kind = 'tile';
    else kind = m.roughness < 0.45 ? 'plastic' : 'wood';
  }
  return (m.userData.sound = kind);
}
