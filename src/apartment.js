// Loads the baked apartment (assets/apartment-act<N>.glb + assets/apartment.json, made by
// tools/export.mjs and tools/split.mjs) and sets up its lighting. The apartment is static: geometry,
// materials and textures, plus door nodes a stage can swing open or shut.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { markMoved } from './static-batch.js';
import { HIDDEN } from './batch.js';
import { dressSurfaces } from './surfaces.js';
import { LOOK } from './look.js';
import { dressLinen } from './linen.js';

// Probe once whether fetch() on blob: URLs is allowed (strict CSP sandboxes like claude.ai
// artifacts block it, whereas Cloudflare/Chrome/Safari allow it and benefit from off-thread
// createImageBitmap texture decoding in GLTFLoader).
let blobFetchOk = null;
function canFetchBlob() {
  if (blobFetchOk === null) {
    blobFetchOk = (async () => {
      const url = URL.createObjectURL(new Blob([new Uint8Array(1)]));
      try {
        return (await fetch(url)).ok;
      } catch {
        return false;
      } finally {
        URL.revokeObjectURL(url);
      }
    })();
  }
  return blobFetchOk;
}

// The apartment comes in parts, one per act (tools/split.mjs): act1 is the living room plus
// the shell of every room (walls, floors, doors), act2 the hallway, bathroom and closets, act3
// the bedroom. Load what the starting stage needs; apt.load([...]) brings in more later (the
// next act), merging it into the same Apartment node and adding that part's lights.
export async function meshoptDecoder() {
  try {
    const { MeshoptDecoder } = await import('three/addons/libs/meshopt_decoder.module.js');
    await MeshoptDecoder.ready;
    return MeshoptDecoder;
  } catch {
    return null;
  }
}

export async function loadApartment(scene, renderer, onProgress, parts = ['act1'], actId) {
  // The small files need a WebAssembly decoder; if WebAssembly is blocked, load the plain ones
  const [decoder, meta] = await Promise.all([
    meshoptDecoder(),
    fetch('assets/apartment.json').then((r) => r.json()),
  ]);
  const apt = { root: null, plan: meta.plan, doors: {}, loaded: new Set(), meta };
  apt.load = (more, progress) => loadParts(apt, scene, renderer, decoder, more, progress);
  await apt.load(parts, onProgress);
  scene.background = new THREE.Color().fromArray(meta.background);
  const act = actId ?? (Number((parts[0] || '').replace(/^act/, '')) || 1);
  scene.environment = roomEnvironment(renderer, act);
  return apt;
}

const HIGH_DECOR = [
  'Frog_planter', 'Stone_cup', 'Tea_cake', 'Glass_box', 'Red_box', 'Celadon_tea_set',
  'Mustard_mug', 'White_mug', 'Gray_mug_2', 'Gray_mug_3', 'Teapot', 'Mason_jar', 'Carafe',
  'Tumblers', 'Glass_teapot', 'Short_tumbler', 'Matcha_whisk', 'Juice_glass', 'Cut-crystal_glass', 'Glass_mug', 'Shot_glasses',
  // Heavy ornaments at ceiling level, including the top shelf of the bedroom.
  'Antler_mask', 'Horned_skull', 'Brown_plush', 'Crystal_suncatcher', 'Disco-ball_mobile', 'Yellow_plush',
];

// Load the parts not loaded yet. Returns the objects they added to the Apartment node (for
// collisions, the layout editor's edits and the minimap).
async function loadParts(apt, scene, renderer, decoder, parts, onProgress) {
  const todo = parts.filter((p) => !apt.loaded.has(p)), added = [], meta = apt.meta;
  const prog = new Float32Array(todo.length);
  const report = () => {
    if (!onProgress || !todo.length) return;
    let sum = 0;
    for (let i = 0; i < prog.length; i++) sum += prog[i];
    onProgress(sum / todo.length);
  };
  const buffers = todo.map((part, n) => fetchModel(`assets/apartment-${part}${decoder ? '' : '-q'}.glb`, (f) => { prog[n] = f; report(); }, !!decoder));
  for (let n = 0; n < todo.length; n++) {
    const part = todo[n];
    const buffer = await buffers[n];
    const loader = new GLTFLoader();
    if (decoder) loader.setMeshoptDecoder(decoder);
    // Textures inside the model are unpacked from blob: URLs. On Chrome, three.js fetch()es those,
    // and pages with a strict security policy (claude.ai artifacts) refuse that, so every texture
    // silently went missing. Only hide createImageBitmap when blob: fetch is blocked, so normal
    // hosts keep off-thread createImageBitmap decoding.
    const hideBitmap = !(await canFetchBlob());
    const bitmap = window.createImageBitmap;
    let gltf;
    try {
      if (hideBitmap) window.createImageBitmap = undefined;
      gltf = await loader.parseAsync(buffer, '');
    } finally {
      if (hideBitmap) window.createImageBitmap = bitmap;
    }
    prepareMeshes(gltf.scene, meta, renderer);
    await dressSurfaces(gltf.scene);   // photo textures in place of drawn ones, and each material's fine grain (surfaces.js)
    const from = gltf.scene.getObjectByName('Apartment');
    // The open cupboard over the sink. Gray_mug_1 and _4 are the back and shelf,
    // exported together with the cup. Leave those and every counter fixture alone.
    for (const name of HIGH_DECOR) from.getObjectByName(name)?.removeFromParent();
    if (!apt.root) {
      apt.root = gltf.scene;
      scene.add(apt.root);
      added.push(...from.children);
    } else {
      // move this part's objects into the Apartment node we already have (same place in the world)
      const into = apt.root.getObjectByName('Apartment');
      gltf.scene.updateMatrixWorld(true);   // (attach reads the frozen apartment's own matrices: static-batch.js freeze)
      for (const o of [...from.children]) { into.attach(o); added.push(o); }
    }
    addLights(scene, meta.lights.filter((L) => (L.act || 'act1') === part));
    findDoors(apt, added);
    apt.loaded.add(part);
  }
  if (todo.length) window.APT?.lights?.rescan();
  // Say so if textures failed to load, instead of showing plain white surfaces
  let missing = 0;
  for (const o of added) o.traverse((m) => { if (m.isMesh && m.material.map && !m.material.map.image) missing++; });
  if (missing) window._jfError?.(new Error(`${missing} apartment surfaces are missing their textures`), 'loading');
  return added;
}

// Counter fixtures and clutter normally stay opaque, even when they block the camera.
const OPAQUE_COUNTER = new Set([
  'Kitchen', 'Gas_range', 'Range_controls', 'Saute_pan', 'Saucepan',
  'Water_filter_pitcher', 'Oils_and_grinders', 'Blender', 'Kettle',
  'Spice_carousel', 'Cutting_board', 'Glass_dish', 'Dish_cloth',
]);

// Hollow pieces with a lid or a narrow mouth: the jelly meets their surfaces only from outside (collision.js), so
// one that ends up inside (a knock, a fall) swims out through the wall instead of being shut in (stories/stand-ins.js)
export const SOLID_OUTSIDE = new Set(['Saute_pan', 'Saucepan', 'Wavy_black_vase', 'Face_bowl']);

// Flat floor rugs/mats and the open Baby play gym never fade for the camera (unlike noCameraFade, the camera does not dolly round them).
const STAY_SOLID = new Set(['Baby_play_gym', 'Kitchen_mat', 'Duck_rug', 'Bath_mat', 'Round_bath_rug']);

export function floatPositions(geometry) {
  const pos = geometry.attributes.position;
  if (!pos || pos.array instanceof Float32Array) return;
  const f = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) { f[i * 3] = pos.getX(i); f[i * 3 + 1] = pos.getY(i); f[i * 3 + 2] = pos.getZ(i); }
  geometry.setAttribute('position', new THREE.BufferAttribute(f, 3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}

// Folded sheer curtains keep three.js's back-then-front draw: in one pass their folds sort wrong (checked in act 3 screenshots)
const TWO_PASS = /^Sheer_curtain/;

function prepareMeshes(root, meta, renderer) {
  cleanLoungeChair(root);
  const unpacked = new Set(), opaque = new Map();
  const coarse = matchMedia('(pointer: coarse)').matches;
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), coarse ? 4 : 8);
  softenGlass(root, coarse);
  root.traverse((o) => {
    if (OPAQUE_COUNTER.has(o.name) || o.parent?.userData.noCameraFade) o.userData.noCameraFade = true;
    if (STAY_SOLID.has(o.name) || o.parent?.userData.staySolid) o.userData.staySolid = true;
    if (SOLID_OUTSIDE.has(o.name) || o.parent?.userData.solidOutside) o.userData.solidOutside = true;
    if (!o.isMesh) return;
    if (/^Water_filter_pitcher_[345]$/.test(o.name)) o.userData.noCollide = true;   // its spout hangs over the kitchen sink's corner: nothing to bump your head on
    // The soft-shadow cards under furniture (flat see-through pictures) are left out: the baked AO already darkens
    // the floor there, and they were the room's biggest see-through cost on a phone.
    if ([].concat(o.material).every((m) => m.isMeshBasicMaterial && m.transparent && m.map)) {
      o.layers.set(HIDDEN);   // on the layer no camera draws; still there for collision and the bug map, as before
      if (o.userData.noCameraFade) o.visible = false;
    }
    if (o.userData.noCameraFade) {
      const solid = (m) => {
        if (!m.transparent && !(m.transmission > 0)) return m;
        if (!opaque.has(m)) {
          const copy = m.clone();
          copy.transparent = false; copy.opacity = 1; copy.depthWrite = true;
          if ('transmission' in copy) copy.transmission = 0;
          opaque.set(m, copy);
        }
        return opaque.get(m);
      };
      o.material = Array.isArray(o.material) ? o.material.map(solid) : solid(o.material);
    }
    // The file stores positions as packed integers (smaller download). The collision BVH
    // needs plain floats, so unpack them once here (shared geometry only once).
    if (!unpacked.has(o.geometry)) { floatPositions(o.geometry); unpacked.add(o.geometry); }
    if (TWO_PASS.test(o.name)) dressLinen(o);   // act 3's sheer curtains: woven linen, not a flat sheet (linen.js)
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if ('envMapIntensity' in m) m.envMapIntensity = meta.envMapIntensity;
      if (m.transparent && m.side === THREE.DoubleSide && !TWO_PASS.test(o.name)) m.forceSinglePass = true;   // glass and shades draw once, not back then front (camera.js faded() does the same)
      // Sharp textures at grazing angles: the jelly looks along the floor, and without
      // anisotropic filtering floor tiles and wood grain blur away. glTF doesn't store it.
      for (const k of ['map', 'emissiveMap', 'roughnessMap', 'metalnessMap', 'normalMap']) if (m[k]) m[k].anisotropy = aniso;
      // Wood grain bump (tagged by tools/exporter.js)
      const bump = /bump:([\d.]+)/.exec(m.name);
      if (bump && m.map) { m.bumpMap = m.map; m.bumpScale = parseFloat(bump[1]); m.needsUpdate = true; }
    }
  });
}

// Remove the sheepskin and small cylinder sitting on the lounge chair seat from the baked GLB
// (shortcut: apartment-source.html has them removed too; drop this once apartment-act1.glb is re-exported and re-baked).
function cleanLoungeChair(root) {
  const col = new THREE.Color();
  root.traverse((o) => {
    if (o.isMesh || !/^Lounge_chair(\.\d+|_\d+)?$/.test(o.name)) return;
    for (const c of o.children) {
      if (!c.isMesh || Array.isArray(c.material)) continue;
      const g = c.geometry, m = c.material;
      // Keep the node in place (hidden + 0 triangles) so later child indices like Lounge_chair#1/3 match assets/light-*.json
      if (!m.map && !g.attributes.color && m.color && m.color.r > 0.5 && m.color.g > 0.5 && m.color.b > 0.4) {
        c.visible = false; c.userData.noCollide = true; g.setIndex([]);
        continue;
      }
      const vc = g.attributes.color;
      if (!m.map && vc && g.index) {
        const idx = g.index, kept = [];
        for (let i = 0; i < idx.count; i += 3) {
          const a = idx.getX(i), b = idx.getX(i + 1), d = idx.getX(i + 2);
          if (col.fromBufferAttribute(vc, a).r > 0.5 && col.fromBufferAttribute(vc, b).r > 0.5 && col.fromBufferAttribute(vc, d).r > 0.5) continue;
          kept.push(a, b, d);
        }
        if (kept.length !== idx.count) {
          g.setIndex(kept);
          g.computeBoundingBox();
          g.computeBoundingSphere();
        }
      }
    }
  });
}

// The apartment's glass (the coffee table and side table tops) is the priciest material
// in the game on a touch GPU: a physical material whose clearcoat is a whole second
// specular lobe priced against every lamp, on surfaces that fill the view at the game's
// grazing camera angles. On a coarse-pointer device it keeps its look — transparent,
// tinted, environment-lit — but drops the clearcoat and roughens a touch (0.15), which
// is most of its per-pixel cost. Desktops keep the full glass.
export function softenGlass(root, coarse) {
  if (!coarse) return;
  const done = new Set();
  root.traverse((o) => {
    if (!o.isMesh) return;
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (done.has(m) || !m.isMeshPhysicalMaterial || !(m.clearcoat > 0)) continue;
      done.add(m);
      m.clearcoat = 0;
      m.roughness = Math.max(m.roughness, 0.15);
      m.userData.softened = true;
    }
  });
}

// Lights, as captured at midnight. Intensities are in the apartment's legacy units;
// src/legacy-lighting.js renders them the way the apartment did. Each act brings its rooms'
// lamps: a lamp in a room that isn't loaded would still be shaded on every pixel.
function addLights(scene, lights) {
  const color = (c) => new THREE.Color().fromArray(c);
  for (const L of lights) {
    let light;
    if (L.type === 'HemisphereLight') light = new THREE.HemisphereLight(color(L.color), color(L.groundColor), L.intensity);
    else if (L.type === 'PointLight') light = new THREE.PointLight(color(L.color), L.intensity, L.distance, L.decay);
    else if (L.type === 'SpotLight') light = new THREE.SpotLight(color(L.color), L.intensity, L.distance, L.angle, L.penumbra, L.decay);
    else if (L.type === 'DirectionalLight') light = new THREE.DirectionalLight(color(L.color), L.intensity);
    else if (L.type === 'AmbientLight') light = new THREE.AmbientLight(color(L.color), L.intensity);
    if (!light) continue;
    light.position.fromArray(L.position);
    light.userData.act = L.act;
    if (light.isPointLight) light.userData.lamp = true;   // phones share a few lights among the lamps (light-slots.js)
    if (L.target) { light.target.position.fromArray(L.target); scene.add(light.target); }
    scene.add(light);
  }
}

// Doors: node rotated about its own Y from the closed pose
function findDoors(apt, objects) {
  for (const top of objects) top.traverse((o) => {
    if (!o.name.startsWith('door-')) return;
    const id = o.name.slice(5);
    const base = o.quaternion.clone();
    apt.doors[id] = {
      node: o,
      open: apt.meta.doors[id]?.open ?? 1.5,
      set(angle) { o.quaternion.copy(base).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle)); markMoved(o); },
    };
  });
}

// Downloads the model with progress. Its gzipped copy (<name>.gz, tools/split.mjs) comes first:
// about half the size, and hosts don't compress .glb themselves (Cloudflare doesn't). Some hosts
// (claude.ai artifacts) don't serve .glb files, so a base64 text copy next to it (<name>.b64.txt)
// is used when the .glb isn't there.
export async function fetchModel(file, onProgress, gz) {
  if (gz && typeof DecompressionStream === 'function') {
    try {
      const res = await fetch(file + '.gz');
      if (res.ok) {
        const bytes = await readAll(res, onProgress);
        // a host that sends it with Content-Encoding: gzip has already unpacked it
        if (String.fromCharCode(...bytes.subarray(0, 4)) === 'glTF') return bytes.buffer;
        return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      }
    } catch {}   // not there, or not readable: the plain file
  }
  const res = await fetch(file);
  if (res.ok) return new Uint8Array(await readAll(res, onProgress)).buffer;
  const alt = await fetch(file + '.b64.txt');
  if (!alt.ok) throw new Error(`Couldn't download ${file} (${res.status})`);
  const text = new TextDecoder().decode(await readAll(alt, onProgress));
  const bin = atob(text.trim());
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

async function readAll(res, onProgress) {
  const total = +res.headers.get('content-length') || 0;
  if (!res.body || !total) return new Uint8Array(await res.arrayBuffer());
  const reader = res.body.getReader(), parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onProgress?.(Math.min(1, got / total));
  }
  const out = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

// Act-matched reflection palettes (Acts 1–4); --env-<part>-act<n> in look.css overrides if loaded.
const ENV_PALETTES = {
  1: { ceiling: '#5c524a', mid: '#3a3430', floor: '#26201a', 'win-top': '#2a3d56', 'win-bot': '#182230', lamp: '#ffd296' },
  2: { ceiling: '#c8d6dc', mid: '#7a8c96', floor: '#424c52', 'win-top': '#8fb4cc', 'win-bot': '#5a7080', lamp: '#fff0d8' },
  3: { ceiling: '#2b3550', mid: '#1c243b', floor: '#121726', 'win-top': '#6e96c8', 'win-bot': '#25344f', lamp: '#ffcca0' },
  4: { ceiling: '#6e6058', mid: '#4a4042', floor: '#2d2522', 'win-top': '#a890a8', 'win-bot': '#e0b490', lamp: '#ffd7a8' },
};

// The soft reflections the apartment uses: an act-matched room gradient, two windows and two lamps
export function roomEnvironment(renderer, actId = 1) {
  const base = ENV_PALETTES[actId] || ENV_PALETTES[1];
  const pick = (k) => LOOK.color(`env-${k}-act${actId}`, base[k]);
  const ceiling = pick('ceiling'), mid = pick('mid'), floor = pick('floor');
  const winTop = pick('win-top'), winBot = pick('win-bot'), lamp = pick('lamp');
  const pm = new THREE.PMREMGenerator(renderer);
  const es = new THREE.Scene();
  const tex = (draw, w = 64, h = 256) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const room = tex((q, w, h) => {
    const g = q.createLinearGradient(0, 0, 0, h);
    [[0, ceiling], [0.5, mid], [1, floor]].forEach(([s, c]) => g.addColorStop(s, c));
    q.fillStyle = g; q.fillRect(0, 0, w, h);
  });
  es.add(new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ map: room, side: THREE.BackSide })));
  const win = tex((q, w, h) => {
    const g = q.createLinearGradient(0, 0, 0, h);
    [[0, winTop], [1, winBot]].forEach(([s, c]) => g.addColorStop(s, c));
    q.fillStyle = g; q.fillRect(0, 0, w, h);
    q.fillStyle = 'rgba(20,22,26,.85)';
    [0, 0.33, 0.66].forEach((x) => q.fillRect(x * w, 0, 2, h));
  }, 128, 128);
  const wl = new THREE.MeshBasicMaterial({ map: win });
  const w1 = new THREE.Mesh(new THREE.PlaneGeometry(7, 2.6), wl); w1.position.set(0, 0.4, -4.8); es.add(w1);
  const w2 = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.6), wl); w2.position.set(-4.8, 0.4, 0); w2.rotation.y = Math.PI / 2; es.add(w2);
  const warm = new THREE.MeshBasicMaterial({ color: lamp });
  for (const [x, y, z] of [[3, 1.2, 2], [1.5, 1.6, -3]]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.35, 12, 8), warm); b.position.set(x, y, z); es.add(b); }
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(12, 12), new THREE.MeshBasicMaterial({ color: floor }));
  fl.rotation.x = -Math.PI / 2; fl.position.y = -1.95; es.add(fl);
  const env = pm.fromScene(es, 0.04).texture;
  es.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  room.dispose(); win.dispose();
  pm.dispose();
  return env;
}
