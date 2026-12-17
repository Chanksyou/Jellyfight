// Set dressing: detailed replacements for baked apartment pieces that read as flat
// cutouts at jelly height (the TV was 14 triangles, the shower curtain 120). Each
// replacement is built to the baked piece's measured box, the baked piece is hidden,
// and the replacement takes its place in the scene before the collision world is
// built, so it collides and camera-fades exactly like the original — and the stage's
// name-based treatments (traversal.js: the curtain's noCollide and half-fade) find it
// by the same name. Geometry only, merged per material: triangles are cheap at this
// scale, draw calls are not (see the v147 Mug for the same treatment on an elite).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { AMBIENT } from './ambient.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { rng, tube, pothosVine, coinLeaf, placeLeaf, clean, lathe, mergeParts, potSet, rubberPlantParts, monsteraParts } from './plant-parts.js';

const paint = (geo, hex) => {
  const c = new THREE.Color(hex), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
};
const std = (opts) => new THREE.MeshStandardMaterial({ vertexColors: true, ...opts });
// RoundedBoxGeometry is non-indexed, the primitives it merges with are indexed;
// mergeGeometries refuses a mix, so bring every part to the same (non-indexed) form
const merge = (parts) => {
  const list = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = mergeGeometries(list);
  for (let i = 0; i < parts.length; i++) {
    if (list[i] !== parts[i]) list[i].dispose();
    parts[i].dispose();
  }
  return out;
};

// Loose belongings share one mesh per host. They never enter the collision or camera sweeps.
function keepsake(group, name, parts) {
  // The camera already fades instanced siblings with the solid piece that carries them.
  const m = new THREE.InstancedMesh(merge(parts), std({ roughness: 0.55 }), 1);
  m.name = name;
  m.userData.noCollide = true;
  group.add(m);
  return m;
}

// The wall TV and its soundbar, after the real ones: a near-frameless glossy panel
// on a wall mount, and a slim fabric-fronted bar under it. The front faces -z (the
// room), the wall is at the box's +z face.
function buildTV(box, { screensaver = false } = {}) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const g = new THREE.Group();
  const panel = new RoundedBoxGeometry(s.x, s.y, 0.03, 3, 0.008).translate(0, 0, 0.012);
  const mount = new THREE.BoxGeometry(s.x * 0.42, s.y * 0.52, 0.022).translate(0, 0, 0.038);
  const body = new THREE.Mesh(merge([paint(panel, 0x0b0b0d), paint(mount, 0x17181a)]),
    std({ roughness: 0.55, metalness: 0.35 }));
  const screen = new THREE.Mesh(new THREE.BoxGeometry(s.x - 0.014, s.y - 0.014, 0.003),
    new THREE.MeshStandardMaterial({ color: 0x05070a, roughness: 0.08, metalness: 0.25, envMapIntensity: 1.6 }));
  screen.position.z = -0.0045;
  if (screensaver) idleScreen(screen.material);
  screen.name = 'TV screen';              // act 4's concert dressing lights it (concert-dressing.js)
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.007, 0.0025, 0.001),
    new THREE.MeshStandardMaterial({ color: 0x1a0505, emissive: 0xff2d1e, emissiveIntensity: 1.6 }));
  led.position.set(s.x / 2 - 0.03, -s.y / 2 + 0.004, -0.006);
  g.add(body, screen, led);
  g.position.copy(c);
  g.position.z -= 0.008;                 // screen front on the baked panel's plane; the mount sinks into the wall
  return g;
}

// The TV's idle screen: slow drifting colour blobs, a screensaver (the same drift as the pool of light it throws
// on the floor, floor-light.js screenColor). All in the screen's own shader; the clock is the ambient one, so it
// holds still under Reduce effects.
function idleScreen(mat) {
  mat.userData.ownShader = true;   // the room's shader patch (baked-ao.js) leaves it alone
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { ambientOn: AMBIENT.uniforms.ambientOn, ambientTime: AMBIENT.uniforms.ambientTime,
      idleRate: { value: LOOK.num('floor-light-rate', 0.2094) }, idleGlow: { value: LOOK.num('floor-light-screen', 0.32) } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vScr;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvScr = position.xy;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vScr; uniform float ambientOn, ambientTime, idleRate, idleGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float idleT = ambientOn > 0.5 ? ambientTime : 0.0;
        vec2 idleP = vScr * 2.2;
        float idleBlob = 0.5 + 0.5 * sin(idleP.x * 3.0 + idleT * idleRate * 1.5) * sin(idleP.y * 4.0 - idleT * idleRate);
        vec3 idleCol = 0.5 + 0.5 * cos(idleT * idleRate + vec3(0.0, 2.0, 4.0) + idleP.x + idleP.y * 0.7);
        totalEmissiveRadiance += idleCol * idleBlob * idleGlow;`);
  };
  mat.needsUpdate = true;
}

function buildSoundbar(box) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const r = Math.min(s.y, s.z) * 0.42;
  const bar = new RoundedBoxGeometry(s.x, s.y, s.z, 4, r);
  const strip = new THREE.BoxGeometry(s.x * 0.96, 0.0015, s.z * 0.4).translate(0, s.y / 2 + 0.0004, 0);
  const mesh = new THREE.Mesh(merge([paint(bar, 0x0f0f12), paint(strip, 0x08080a)]),
    std({ roughness: 0.9, metalness: 0.05 }));
  const led = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.002, 0.001),
    new THREE.MeshStandardMaterial({ color: 0x050505, emissive: 0xbfd9ff, emissiveIntensity: 1.2 }));
  led.position.set(s.x * 0.32, 0, -s.z / 2 - 0.0006);
  const g = new THREE.Group();
  g.add(mesh, led);
  g.position.copy(c);
  return g;
}

// A woven-fabric normal map for the curtain cloth: fine crosshatch weave plus the
// horizontal slub streaks the real curtain has. Procedural, like the grain in surfaces.js.
function weaveNormalMap() {
  const S = 256, h = new Float32Array(S * S);
  let s = 11;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const slub = Array.from({ length: S }, () => rnd());
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    h[y * S + x] = Math.sin(x * Math.PI / 1.5) * Math.sin(y * Math.PI / 1.5) * 0.5   // the weave
      + (slub[y] - 0.5) * 0.55                                                     // horizontal slub streaks
      + (rnd() - 0.5) * 0.12;                                                      // fibre noise
  }
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = h[y * S + ((x + 1) % S)] - h[y * S + ((x - 1 + S) % S)];
    const dy = h[((y + 1) % S) * S + x] - h[((y - 1 + S) % S) * S + x];
    const i = (y * S + x) * 4, inv = 1 / Math.hypot(dx, dy, 1);
    data[i] = (-dx * inv * 0.5 + 0.5) * 255; data[i + 1] = (-dy * inv * 0.5 + 0.5) * 255; data[i + 2] = inv * 255; data[i + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, S, S);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// The shower curtain, after the real one: a cream woven sheet gathered on rings,
// deep folds at the top relaxing downward, shading baked into the fold valleys and
// a fringe along the bottom hem. A chrome rod with rings and clips above it.
// The cloth stays see-through so the tub is visible; the chrome hardware stays solid.
function buildCurtain(box) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const W = s.x, H = s.y, FOLDS = 9, RINGS = 12;
  const fold = (u, v) => {   // z displacement of the sheet at (u across, v down from top)
    const gather = 0.72 + 0.28 * Math.cos(u * RINGS * Math.PI * 2);        // bunched between rings
    const amp = 0.019 * (1 - v * 0.45) * gather;                           // folds relax downward
    return Math.sin(u * FOLDS * Math.PI * 2 + 0.7) * amp + Math.sin(u * 41 + 1.3) * amp * 0.18;
  };
  const cloth = new THREE.PlaneGeometry(W, H, 56, 12);
  {
    const p = cloth.attributes.position, colors = new Float32Array(p.count * 3);
    const base = new THREE.Color(0xefe8d8);
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i) / W + 0.5, v = 0.5 - p.getY(i) / H;
      const z = fold(u, v);
      p.setZ(i, z);
      const shade = (0.76 + 0.24 * (0.5 + 0.5 * Math.sin(u * FOLDS * Math.PI * 2 + 0.7))) * (1 - v * 0.04);
      colors[i * 3] = base.r * shade; colors[i * 3 + 1] = base.g * shade; colors[i * 3 + 2] = base.b * shade;
    }
    cloth.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    cloth.computeVertexNormals();
  }
  const parts = [cloth];
  // the fringe hem: short strands hanging off the bottom edge, following its folds
  const strand = new THREE.BoxGeometry(0.0016, 1, 0.0008);
  const fringes = [];
  for (let i = 0; i < 110; i++) {
    const u = i / 109, len = 0.02 + 0.013 * ((i * 37 % 10) / 10);
    const f = strand.clone();
    f.scale(1, len, 1);
    f.translate(-W / 2 + u * W, -H / 2 - len / 2 + 0.002, fold(u, 1));
    fringes.push(paint(f, 0xe9e2cf));
  }
  strand.dispose();
  parts.push(...fringes);
  const weave = weaveNormalMap();
  weave.repeat.set(W / 0.15, H / 0.15);   // one weave tile ≈ 15 cm of cloth
  const clothMesh = new THREE.Mesh(merge(parts),
    std({ roughness: 0.95, metalness: 0, side: THREE.DoubleSide, normalMap: weave, normalScale: new THREE.Vector2(0.55, 0.55),
      transparent: true, opacity: LOOK.num('shower-curtain-opacity', 0.25), depthWrite: false }));
  clothMesh.position.set(c.x, c.y, c.z);

  // rod, finials, rings and clips in one chrome mesh
  const chrome = [];
  const rodY = box.max.y + 0.055, rodZ = c.z;
  chrome.push(new THREE.CylinderGeometry(0.0105, 0.0105, W + 0.3, 20).rotateZ(Math.PI / 2).translate(c.x, rodY, rodZ));
  for (const e of [-1, 1]) chrome.push(new THREE.SphereGeometry(0.019, 16, 12).translate(c.x + e * (W / 2 + 0.15), rodY, rodZ));
  for (let i = 0; i < RINGS; i++) {
    const x = c.x - W / 2 + (i + 0.5) * (W / RINGS);
    chrome.push(new THREE.TorusGeometry(0.017, 0.0023, 8, 20).rotateY(Math.PI / 2).translate(x, rodY, rodZ));
    chrome.push(new THREE.CylinderGeometry(0.0016, 0.0016, rodY - box.max.y + 0.012, 6).translate(x, (rodY + box.max.y) / 2 - 0.004, rodZ + fold((i + 0.5) / RINGS, 0) * 0.4));
  }
  const rodMesh = new THREE.Mesh(merge(chrome.map((geo) => paint(geo, 0xd8dde2))),
    std({ roughness: 0.28, metalness: 1.0 }));

  const g = new THREE.Group();
  g.add(clothMesh, rodMesh);
  return g;
}

// The candles (act 1's and act 2's toilet-tank one), opened: the baked ones were closed black tins, so the smoke curling off a wick made no sense.
// An open black glass tumbler with white wax inside, a wick and a small flame (the flame's glow is a status light,
// powered.js, and its smoke a thread: stage1.js). The label (facing -z or +z, as the baked one did) and the soft shadow are drawn here.
const buildCandle = (face, label) => (box, { baked }) => {
  const body = baked.children[0];
  const b = new THREE.Box3().setFromObject(body, true), c = b.getCenter(new THREE.Vector3());
  const r = Math.max(b.max.x - b.min.x, b.max.z - b.min.z) / 2, h = b.max.y - b.min.y, wall = 0.0025, floor = 0.006;
  const waxTop = h - 0.012, wickTop = waxTop + 0.008, flame = 0.016;
  const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const glass = [   // outside up, over the rim, inside down: one open shell
    paint(lathe([[0, 0], [r, 0], [r, h], [r - wall, h], [r - wall, floor], [0, floor]]), 0x0a0a0c),
  ];
  const wax = [paint(lathe([[0, waxTop - 0.006], [r - wall - 0.0004, waxTop - 0.006], [r - wall - 0.0004, waxTop], [0.0035, waxTop], [0.0012, waxTop - 0.0012], [0, waxTop - 0.0012]]), 0xf3eee2)];
  wax.push(paint(new THREE.CylinderGeometry(0.0006, 0.0006, wickTop - waxTop + 0.0015, 6).translate(0, (wickTop + waxTop) / 2 - 0.00075, 0), 0x2a2420));
  const g = new THREE.Group();
  const tumbler = new THREE.Mesh(merge(glass), std({ roughness: 0.55, metalness: 0, side: THREE.DoubleSide }));
  const waxMesh = new THREE.Mesh(merge(wax), std({ roughness: 0.6, metalness: 0 }));
  const fl = new THREE.Mesh(lathe([[0, 0], [0.0035, 0.004], [0.0028, 0.009], [0.0009, 0.0145], [0, flame]], 10),
    new THREE.MeshBasicMaterial({ color: LOOK.color('candle-flame', '#ff8f33'), toneMapped: false }));
  fl.position.y = wickTop - 0.0005;
  g.add(tumbler, waxMesh, fl);
  g.position.set(c.x, b.min.y, c.z);
  // a label on the front and a soft shadow on the surface it stands on, drawn here (the baked ones go with the baked
  // candle; moving or cloning them upset the cat's in-view check, ambient/dendi-breathes)
  const labelH = 1.5 * r, labelW = labelH * 0.8;
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 80;
  const x = cv.getContext('2d'); x.fillStyle = '#f4f2ec'; x.fillRect(0, 0, 64, 80); x.fillStyle = '#111'; x.textAlign = 'center';
  if (label) { x.font = 'bold 12px serif'; x.fillText(label[0], 32, 24); x.font = '6px sans-serif'; x.fillText(label[1], 32, 34); x.font = 'bold 8px sans-serif'; x.fillText(label[2], 32, 64); }
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
  const lab = new THREE.Mesh(new THREE.PlaneGeometry(labelW, labelH), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 }));
  lab.position.set(0, h / 2, face * (r + 0.0004)); if (face < 0) lab.rotation.y = Math.PI;
  const sc = document.createElement('canvas'); sc.width = sc.height = 64;
  const sx = sc.getContext('2d'), gr = sx.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 64, 64);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(r * 5, r * 5).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false }));
  sh.position.y = 0.0005;
  g.add(lab, sh);
  return g;
};

// Round glass side table: 3 tapered splayed oak legs, brass mounting collars, beveled glass disc (2 draws).
function buildSideTable(box, { contact }) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const g = new THREE.Group();
  const r = Math.min(s.x, s.z) / 2, h = s.y, bot = -h / 2;
  const parts = [];
  for (const a of [0, 2.094, 4.189]) {
    const leg = new THREE.CylinderGeometry(0.01, 0.015, h - 0.016, 10);
    leg.rotateZ(-Math.cos(a) * 0.12); leg.rotateX(Math.sin(a) * 0.12);
    leg.translate(Math.cos(a) * r * 0.62, bot + (h - 0.016) / 2, Math.sin(a) * r * 0.62);
    parts.push(paint(leg, 0xb88f60));
    const inset = r * 0.62 - (h - 0.016) * 0.06;
    contact(c.x + Math.cos(a) * inset, box.min.y, c.z + Math.sin(a) * inset, 0.016);
    parts.push(paint(new THREE.CylinderGeometry(0.018, 0.014, 0.014, 12).translate(Math.cos(a) * r * 0.56, bot + h - 0.02, Math.sin(a) * r * 0.56), 0xc8a454));
  }
  // subtle cross-brace ring tying legs together
  parts.push(paint(new THREE.TorusGeometry(r * 0.58, 0.006, 6, 24).rotateX(Math.PI / 2).translate(0, bot + h * 0.45, 0), 0x9e784c));
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.55, metalness: 0.15 })));
  const topPts = [[0, 0], [r - 0.006, 0], [r, 0.004], [r, 0.01], [r - 0.006, 0.014], [0, 0.014]].map(([x, y]) => new THREE.Vector2(x, y));
  const glass = new THREE.Mesh(new THREE.LatheGeometry(topPts, 32),
    new THREE.MeshStandardMaterial({ color: 0xdceae8, roughness: 0.06, metalness: 0.15, transparent: true, opacity: 0.45 }));
  glass.position.y = bot + h - 0.014;
  g.add(glass);
  g.position.copy(c);
  return g;
}

// Double stainless step trash & recycling can: rounded body, recessed base trim, hinged dual lids & foot pedals (1 draw).
function buildTrashCan(box) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const g = new THREE.Group();
  const w = s.x * 0.88, h = s.y, d = s.z * 0.96, bot = -h / 2;
  const parts = [
    paint(new RoundedBoxGeometry(w, h - 0.045, d, 3, 0.025).translate(0, bot + 0.015 + (h - 0.045) / 2, 0), 0xb8bec4),
    paint(new RoundedBoxGeometry(w + 0.008, 0.022, d + 0.008, 2, 0.006).translate(0, bot + 0.011, 0), 0x222428),
    paint(new RoundedBoxGeometry(w + 0.01, 0.014, d + 0.01, 2, 0.004).translate(0, bot + h - 0.036, 0), 0x2c2e34),
  ];
  for (const sz of [-1, 1]) {
    parts.push(paint(new RoundedBoxGeometry(w * 0.9, 0.028, d * 0.45, 2, 0.012).translate(0, bot + h - 0.016, sz * d * 0.24), 0x383a40));
    parts.push(paint(new RoundedBoxGeometry(0.018, 0.026, 0.095, 1, 0.003).translate(-w / 2 - 0.002, bot + 0.026, sz * d * 0.24), 0x16171a));
    parts.push(paint(new RoundedBoxGeometry(0.052, 0.016, 0.082, 2, 0.004).rotateZ(0.18).translate(-w / 2 - 0.024, bot + 0.02, sz * d * 0.24), 0xc8ced4));
  }
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.34, metalness: 0.65 })));
  g.position.copy(c);
  return g;
}

// Walnut nightstand: overhanging beveled top, proud drawer front with shadow reveal, brass pull & splayed legs (1 draw).
function buildNightstand(box, { contact }) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const g = new THREE.Group();
  const w = s.x, h = s.y, d = s.z, bot = -h / 2, legH = 0.09, bodyH = h - legH - 0.022;
  const W = 0x624028, W2 = 0x482d1a, BRASS = 0xd2a84e;
  const parts = [
    paint(new RoundedBoxGeometry(w * 1.04, 0.024, d * 1.04, 2, 0.005).translate(0, bot + h - 0.012, 0), W),          // overhanging top
    paint(new RoundedBoxGeometry(w * 0.96, bodyH, d * 0.94, 2, 0.006).translate(0, bot + legH + bodyH / 2, 0), W),    // carcass
    paint(new RoundedBoxGeometry(w * 0.88, bodyH * 0.34, 0.016, 2, 0.004).translate(0, bot + legH + bodyH * 0.78, d * 0.47), W), // upper drawer
    paint(new RoundedBoxGeometry(w * 0.88, bodyH * 0.52, 0.016, 2, 0.004).translate(0, bot + legH + bodyH * 0.3, d * 0.47), W),  // lower drawer
    paint(new THREE.CylinderGeometry(0.0045, 0.0045, 0.085, 8).rotateZ(Math.PI / 2).translate(0, bot + legH + bodyH * 0.78, d * 0.495), BRASS),
    paint(new THREE.CylinderGeometry(0.0045, 0.0045, 0.085, 8).rotateZ(Math.PI / 2).translate(0, bot + legH + bodyH * 0.36, d * 0.495), BRASS),
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.CylinderGeometry(0.014, 0.009, legH + 0.008, 10);
    leg.rotateZ(-sx * 0.08); leg.rotateX(sz * 0.08);
    leg.translate(sx * (w * 0.4), bot + legH / 2, sz * (d * 0.38));
    parts.push(paint(leg, W2));
    contact(c.x + sx * (w * 0.4 - 0.0036), box.min.y, c.z + sz * (d * 0.38 - 0.0036), 0.01);
  }
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.52, metalness: 0.12 })));
  // A stretched hair elastic with a crimp and a pair of pins at the front of the nightstand.
  const bits = [
    paint(new THREE.TorusGeometry(0.024, 0.0018, 5, 22).scale(1.2, 0.8, 1).rotateX(-Math.PI / 2).translate(0, 0.0018, 0), 0x492f39),
    paint(new THREE.CylinderGeometry(0.002, 0.002, 0.006, 6).rotateX(Math.PI / 2).translate(0.0288, 0.002, 0), BRASS),
  ];
  for (const [x, a] of [[0.048, 0.35], [0.061, 0.18]]) {
    for (const side of [-1, 1]) bits.push(paint(new THREE.CylinderGeometry(0.0007, 0.0007, 0.045, 5).rotateX(Math.PI / 2).translate(side * 0.0014, 0, 0).rotateY(a).translate(x, 0.0007, 0), W2));
    bits.push(paint(new THREE.TorusGeometry(0.0014, 0.0007, 4, 6, Math.PI).rotateX(-Math.PI / 2).translate(0, 0, -0.0225).rotateY(a).translate(x, 0.0007, 0), W2));
  }
  keepsake(g, 'Bedside hair elastic and pins', bits).position.set(-w * 0.29, bot + h, d * 0.35);
  g.position.copy(c);
  return g;
}

// Round bedroom air purifier: tapered lathe body, slatted intake round a dark band, concentric top louvers over a grate & status LED (2 draws).
function buildAirPurifier(box) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const g = new THREE.Group();
  const r = Math.min(s.x, s.z) / 2, h = s.y, bot = -h / 2;
  const pts = [[0, 0], [r * 0.92, 0], [r, 0.015], [r, h * 0.5], [r * 0.94, h * 0.94], [r * 0.86, h], [r * 0.72, h], [r * 0.7, h - 0.02], [0, h - 0.02]].map(([x, y]) => new THREE.Vector2(x, y));
  const parts = [
    paint(new THREE.LatheGeometry(pts, 32).translate(0, bot, 0), 0xf2f0ec),
    paint(new THREE.CylinderGeometry(r * 1.004, r * 1.004, h * 0.42, 32, 1, true).translate(0, bot + h * 0.25, 0), 0x2a2c31),
    paint(new THREE.CylinderGeometry(r * 0.7, r * 0.7, 0.004, 32).translate(0, bot + h - 0.019, 0), 0x2a2c31),   // the dark grate under the louvers
  ];
  for (let i = 0; i < 40; i++) {   // the intake: vertical slats standing proud of the dark band
    const a = (i / 40) * Math.PI * 2;
    parts.push(paint(new THREE.BoxGeometry(0.006, h * 0.4, 0.004).translate(0, 0, r * 1.012).rotateY(a).translate(0, bot + h * 0.25, 0), 0xe4e2dd));
  }
  for (const k of [0.22, 0.44, 0.66])
    parts.push(paint(new THREE.TorusGeometry(r * k, 0.005, 6, 24).rotateX(Math.PI / 2).translate(0, bot + h - 0.01, 0), 0x303238));
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.42 })));
  const led = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshStandardMaterial({ color: 0x48e090, emissive: 0x48e090, emissiveIntensity: 1.8 }));
  led.position.set(0, bot + h - 0.003, r * 0.8);
  g.add(led);
  g.position.copy(c);
  return g;
}

// Tripod bedside floor lamp: tapered walnut legs, brass collar hub, inner bulb/socket/spokes & warm linen drum shade (2 draws).
function buildBedsideLamp(box) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const g = new THREE.Group();
  const r = Math.min(s.x, s.z) / 2, h = s.y, bot = -h / 2;
  const shadeH = Math.min(0.28, h * 0.26), shadeR = r * 0.76, hubY = bot + h - shadeH - 0.03;
  const parts = [
    paint(new THREE.CylinderGeometry(0.022, 0.026, 0.035, 14).translate(0, hubY, 0), 0xc8a454),                 // brass hub collar
    paint(new THREE.CylinderGeometry(0.012, 0.014, 0.055, 12).translate(0, hubY + 0.04, 0), 0x2a2a2e),          // bulb socket
    paint(new THREE.SphereGeometry(0.028, 12, 8).translate(0, hubY + 0.09, 0), 0xfff4d8),                       // inner bulb
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const legLen = Math.hypot(r * 0.72, hubY - bot);
    const leg = new THREE.CylinderGeometry(0.009, 0.014, legLen, 10);
    const dir = new THREE.Vector3(-Math.cos(a) * r * 0.72, hubY - bot, -Math.sin(a) * r * 0.72).normalize();
    leg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir));
    leg.translate(Math.cos(a) * r * 0.36, (bot + hubY) / 2, Math.sin(a) * r * 0.36);
    parts.push(paint(leg, 0x6b482c));
    // spider spoke holding the drum shade
    const spoke = new THREE.CylinderGeometry(0.0025, 0.0025, shadeR, 6).rotateZ(Math.PI / 2).rotateY(a).translate(Math.cos(a) * shadeR / 2, hubY + 0.04, -Math.sin(a) * shadeR / 2);
    parts.push(paint(spoke, 0xc8a454));
  }
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.45, metalness: 0.25 })));
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(shadeR * 0.92, shadeR, shadeH, 32, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xf4ead8, emissive: 0xffe0a8, emissiveIntensity: 0.18, roughness: 0.92, side: THREE.DoubleSide }));
  shade.position.y = bot + h - shadeH / 2;
  g.add(shade);
  g.position.copy(c);
  return g;
}

// Tall leaning floor mirror: 4-piece recessed mitered black frame, rear easel strut & glass (2 draws; mirror.js draws the live reflection over it).
function buildFloorMirror(box) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3());
  const g = new THREE.Group();
  const w = Math.min(s.x, 0.54), h = Math.min(s.y, 1.5), t = 0.028, d = 0.032;
  const parts = [
    paint(new RoundedBoxGeometry(t, h, d, 2, 0.004).translate(-w / 2 + t / 2, 0, 0), 0x16171a),
    paint(new RoundedBoxGeometry(t, h, d, 2, 0.004).translate(w / 2 - t / 2, 0, 0), 0x16171a),
    paint(new RoundedBoxGeometry(w, t, d, 2, 0.004).translate(0, h / 2 - t / 2, 0), 0x16171a),
    paint(new RoundedBoxGeometry(w, t, d, 2, 0.004).translate(0, -h / 2 + t / 2, 0), 0x16171a),
    paint(new THREE.BoxGeometry(w - t * 1.4, h - t * 1.4, 0.008).translate(0, 0, 0.008), 0x202226),
  ];
  const frame = new THREE.Mesh(merge(parts), std({ roughness: 0.42, metalness: 0.35 }));
  // the glass when the mirror isn't live (mirror.js; always on Low): a cool tint, lighter at the top as a mirror catches the ceiling
  const gw = w - t * 2, gh = h - t * 2;
  const glassGeo = shade(paint(new THREE.PlaneGeometry(gw, gh, 1, 4), 0x9fb0ba), (x, y) => 0.55 + 0.5 * (y / gh + 0.5) - 0.08 * (x / gw));
  const glass = new THREE.Mesh(glassGeo, std({ metalness: 0.2, roughness: 0.12 }));
  glass.name = 'Floor mirror glass';
  glass.position.z = -0.008; glass.rotation.y = Math.PI;
  const inner = new THREE.Group(); inner.rotation.x = 0.12; inner.add(frame, glass);
  g.add(inner);
  g.position.copy(c);
  return g;
}

// A surface from a grid: at(u, v) gives [x, y, z] for u, v in 0..1 (nu by nv cells), with smooth normals.
// uvAt(u, v) gives the texture coordinate when the piece is textured.
function sheet(nu, nv, at, uvAt = (u, v) => [u, v]) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...at(i / nu, j / nv)); uv.push(...uvAt(i / nu, j / nv)); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
    const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}
const shade = (geo, fn) => {   // multiply the painted colour by fn(x, y, z) per vertex
  const p = geo.attributes.position, c = geo.attributes.color;
  for (let i = 0; i < p.count; i++) { const k = fn(p.getX(i), p.getY(i), p.getZ(i)); c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k); }
  return geo;
};
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The fluted dresser and changing station (act 3): carved flutes down five drawer fronts with shadow gaps and
// gold bar pulls, an overhanging top on tapered legs, and a contoured changing pad: quilted foam that rises
// into a rolled wall along both long sides, a blue liner in the dip and a folded muslin on it (2 draws).
// The baked piece faces +z: its pulls are on the +z face.
function buildDresser(box, { contact }) {
  const { min, max } = box, cx = (min.x + max.x) / 2, W = 0.74, D = 0.44, zc = min.z + 0.01 + D / 2, front = zc + D / 2;
  const legH = 0.12, topY = 1.018, padY = topY + 0.022, WOOD = 0xe2c9a2, OAK = 0xc9a06a, BRASS = 0xd2a84e;
  const wood = [
    paint(new RoundedBoxGeometry(W, topY - legH, D, 1, 0.008).translate(cx, (topY + legH) / 2, zc), WOOD),               // carcass
    paint(new RoundedBoxGeometry(W + 0.02, 0.022, D + 0.02, 1, 0.006).translate(cx, topY + 0.011, zc), OAK),             // overhanging top
  ];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const leg = new THREE.CylinderGeometry(0.016, 0.01, legH + 0.004, 12).rotateZ(-sx * 0.05).rotateX(sz * 0.05);
    wood.push(paint(leg.translate(cx + sx * 0.33, legH / 2, zc + sz * 0.17), OAK));
    contact(cx + sx * 0.327, 0, zc + sz * 0.167, 0.011);
  }
  // five drawer fronts, each a strip of rounded flutes standing 2 to 7 mm proud of the carcass, 3 mm shadow gaps between
  const FLUTES = 30, rows = [[0.13, 0.297], [0.303, 0.467], [0.473, 0.637], [0.643, 0.807], [0.813, 1.0]];
  for (const [y0, y1] of rows) {
    const fw = (W - 0.016) / FLUTES, depth = (u) => 0.002 + 0.005 * Math.pow(Math.abs(Math.sin(Math.PI * u * FLUTES)), 0.5);
    const f = sheet(FLUTES * 3, 1, (u, v) => [cx - W / 2 + 0.008 + u * (W - 0.016), y1 - v * (y1 - y0), front + depth(u)]);
    wood.push(shade(paint(f, WOOD), (x) => 0.62 + 0.38 * Math.pow(Math.abs(Math.sin(Math.PI * ((x - cx + W / 2 - 0.008) / fw))), 0.7)));
  }
  // the changing pad: one sheet over its whole cross-section (back bottom, up and over the back roll, the dip,
  // the front roll, down to the front bottom), ends rounded by easing the height to nothing in the last 2.5 cm
  const PW = 0.76, PD = 0.46, R = 0.03, mid = 0.104, roll = 0.131;   // the dip sits just over the baked pad top: under it, the baked corner shadows read it as inside
  const prof = [[-PD / 2, 0], [-PD / 2, roll - R]];
  for (let k = 1; k <= 4; k++) { const a = Math.PI - (k / 4) * Math.PI; prof.push([-PD / 2 + R + R * Math.cos(a), roll - R + R * Math.sin(a)]); }
  for (let k = 1; k <= 3; k++) { const t = k / 3; prof.push([-PD / 2 + 2 * R + t * 0.06, roll - R + (mid - roll + R) * smooth(0, 1, t)]); }
  for (let k = 1; k <= 3; k++) prof.push([-PD / 2 + 2 * R + 0.06 + (k / 3) * (PD / 2 - 2 * R - 0.06), mid]);   // to the middle, once
  const half = prof.length;
  for (let k = half - 2; k >= 0; k--) prof.push([-prof[k][0], prof[k][1]]);
  const endRound = (x) => { const d = PW / 2 - Math.abs(x); return d >= 0.025 ? 1 : Math.sqrt(Math.max(0, 1 - (1 - d / 0.025) ** 2)); };
  const quilt = (x, z) => 0.0025 * Math.abs(Math.sin((x + z) * 38) * Math.sin((x - z) * 38));
  const along = [0, 0.008, 0.025];
  const xs = [...along, ...Array.from({ length: 13 }, (_, i) => 0.025 + (i + 1) * (PW - 0.05) / 14), ...along.map((d) => PW - d).reverse()].map((d) => d - PW / 2);
  const pad = sheet(xs.length - 1, prof.length - 1, (u, v) => {
    const x = xs[Math.round(u * (xs.length - 1))], [z, y] = prof[Math.round(v * (prof.length - 1))];
    const flat = Math.abs(z) < PD / 2 - 2 * R - 0.05 && y > 0.09;
    return [cx + x, padY + (y + (flat ? quilt(x, z) : 0)) * endRound(x), zc + z];
  });
  wood.push(shade(paint(pad, 0xf6f5f1), (x, y, z) => 0.86 + 0.14 * (1 - Math.abs(Math.sin((x - cx + z - zc) * 38) * Math.sin((x - cx - z + zc) * 38)) ** 0.3)));
  // the blue liner lying in the dip: it follows the pad's profile down the inner wall of one roll, across the dip and up
  // the other's, so no bare wall (it showed as a dark stripe across the pad, Chan: "a weird slit") shows beside it
  const lp = prof.slice(4, prof.length - 4), lx = cx, lw = PW / 2 - 0.03;
  wood.push(paint(sheet(8, lp.length - 1, (u, v) => {
    const x = (u * 2 - 1) * lw, [z, y] = lp[Math.round(v * (lp.length - 1))];
    return [lx + x, padY + y + (Math.abs(z) < PD / 2 - 2 * R - 0.05 && y > 0.09 ? quilt(x, z) : 0) + 0.003, zc + z];
  }), 0x4f93e6));   // deeper than the baked one: the bedroom lamps are warm
  const brass = [];
  for (const [y0] of rows) {
    const y = y0 + 0.105;
    brass.push(paint(new THREE.CylinderGeometry(0.0055, 0.0055, 0.14, 8).rotateZ(Math.PI / 2).translate(cx, y, front + 0.022), BRASS));
    for (const sx of [-1, 1]) brass.push(paint(new THREE.CylinderGeometry(0.0035, 0.0035, 0.02, 8).rotateX(Math.PI / 2).translate(cx + sx * 0.055, y, front + 0.012), BRASS));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) brass.push(paint(new THREE.CylinderGeometry(0.0115, 0.011, 0.012, 12).translate(cx + sx * 0.33, 0.006, zc + sz * 0.17), BRASS));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(wood), std({ roughness: 0.9, metalness: 0 })), new THREE.Mesh(merge(brass), std({ roughness: 0.32, metalness: 0.85 })));
  return g;
}

// The woven checkered vanity chair (act 3), as a barrel chair: one curved shell that is the back and both arms,
// rolled over its top edge and highest at the back, in a basket-woven cream fabric with ochre diamonds; a plump seat
// cushion inside it; four splayed light-wood legs (2 draws). The baked one faces -x: its back is on the +x side.
function wovenChecks() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256;
  const x = cv.getContext('2d');
  x.fillStyle = '#f3ead2'; x.fillRect(0, 0, 256, 256);
  x.fillStyle = '#d9a441';
  for (let j = 0; j < 4; j++) for (let i = 0; i < 4; i++) { x.save(); x.translate(i * 64 + 32, j * 64 + 32); x.rotate(Math.PI / 4); x.fillRect(-21, -21, 42, 42); x.restore(); }
  for (let j = 0; j < 64; j++) for (let i = 0; i < 64; i++) {   // the basket weave: 4 px cells alternating across and down
    x.fillStyle = (i + j) % 2 ? 'rgba(80,50,10,0.06)' : 'rgba(255,255,255,0.06)';
    x.fillRect(i * 4 + ((i + j) % 2 ? 0 : 1), j * 4 + ((i + j) % 2 ? 1 : 0), 3, 3);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  return t;
}
function buildVanityChair(box, { contact }) {
  const { min, max } = box, cx = (min.x + max.x) / 2 - 0.005, cz = (min.z + max.z) / 2, top = max.y;
  const rx = max.x - cx - 0.002, rz = (max.z - min.z) / 2 - 0.004, T = 0.055, BOT = 0.4, TH = 3.84, TILE = 0.28;
  const height = (a) => 0.6 + (top - 0.6) * Math.pow((1 + Math.cos(a)) / 2, 1.5);
  // the closed cross-section of the shell, outward offset r and height: up the outside, over the roll, down the inside
  const loop = [[0, 0], [0, 1]];
  for (let k = 1; k < 7; k++) { const a = (k / 7) * Math.PI; loop.push([-T / 2 + (T / 2) * Math.cos(a), 1 + (T / 2) * Math.sin(a)]); }
  loop.push([-T, 1], [-T, 0], [0, 0]);
  const at = (u, v) => {
    const a = (u - 0.5) * TH, [r, h] = loop[Math.round(v * (loop.length - 1))];
    const n = new THREE.Vector2(Math.cos(a) / rx, Math.sin(a) / rz).normalize();
    const y = h === 0 ? BOT : h >= 1 ? height(a) - T / 2 + (h - 1) : BOT + h * (height(a) - T / 2 - BOT);
    return [cx + rx * Math.cos(a) + n.x * r, y, cz + rz * Math.sin(a) + n.y * r];
  };
  const shell = sheet(40, loop.length - 1, at, (u, v) => {
    const [, h] = loop[Math.round(v * (loop.length - 1))], a = (u - 0.5) * TH;
    return [(u * TH * (rx + rz) / 2) / TILE, (h >= 1 ? height(a) : BOT + h * (height(a) - BOT)) / TILE];
  });
  const caps = [];
  for (const u of [0, 1]) {   // close each arm's end with a fan over its cross-section
    const ring = loop.slice(0, -1).map((_, k) => at(u, k / (loop.length - 1)));
    const c = ring.reduce((s, p) => s.map((x, i) => x + p[i] / ring.length), [0, 0, 0]);
    const pos = [], uv = [];
    for (let k = 0; k < ring.length; k++) { const p = ring[k], q = ring[(k + 1) % ring.length]; pos.push(...(u ? [...c, ...p, ...q] : [...c, ...q, ...p])); uv.push(0, 0, 0, 0, 0, 0); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    caps.push(g);
  }
  const shellMesh = new THREE.Mesh(merge([shell.toNonIndexed(), ...caps].map((g) => paint(g, 0xffffff))), std({ map: wovenChecks(), roughness: 0.92 }));
  // the cushion: a rounded box puffed up in the middle, and the legs
  const cushion = new RoundedBoxGeometry(rx * 2 - 0.07, 0.085, rz * 2 - 0.08, 3, 0.03);
  { const p = cushion.attributes.position, sx = rx - 0.035, sz = rz - 0.04;
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) + 0.014 * (1 - (p.getX(i) / sx) ** 2) * (1 - (p.getZ(i) / sz) ** 2));
    cushion.computeVertexNormals(); }
  const parts = [paint(cushion.translate(cx - 0.012, BOT + 0.04, cz), 0xf3ead2)];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const foot = new THREE.Vector3(cx + sx * 0.2, 0, cz + sz * 0.22), head = new THREE.Vector3(cx + sx * 0.15, BOT + 0.005, cz + sz * 0.17);
    const leg = new THREE.CylinderGeometry(0.014, 0.009, foot.distanceTo(head), 10);
    contact(foot.x, foot.y, foot.z, 0.01);
    leg.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), head.clone().sub(foot).normalize()));
    parts.push(paint(leg.translate((foot.x + head.x) / 2, (foot.y + head.y) / 2, (foot.z + head.z) / 2), 0xc9a06a));
  }
  const g = new THREE.Group();
  g.add(shellMesh, new THREE.Mesh(merge(parts), std({ roughness: 0.75 })));
  return g;
}

// The diaper pail corner (act 3): a sage steel pail with a foot ring, a seam under a white domed lid, a lid hinge and
// a foot pedal, and a purple yoga mat rolled tight and leaning on it, its spiral end and two straps showing. The black
// bag that stood beside them is gone (Chan, Dec 9). 2 draws. Measured from the baked box: pail at its -x end.
function buildDiaperPail(box) {
  const { min } = box, px = min.x + 0.1395, pz = (min.z + box.max.z) / 2, SAGE = 0xa9b99a;
  const lathe = (pts, seg = 32) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const pail = [
    paint(lathe([[0, 0.006], [0.128, 0.006], [0.133, 0.014], [0.131, 0.03], [0.137, 0.04], [0.135, 0.3], [0.131, 0.58], [0.128, 0.588], [0.128, 0.6], [0, 0.6]]).translate(px, 0, pz), SAGE),
    paint(lathe([[0, 0.6], [0.133, 0.6], [0.135, 0.612], [0.13, 0.632], [0.1, 0.648], [0.05, 0.655], [0, 0.656]]).translate(px, 0, pz), 0xf2f2f0),   // domed lid
    paint(new THREE.TorusGeometry(0.1305, 0.002, 4, 32).rotateX(Math.PI / 2).translate(px, 0.598, pz), 0x6d7a62),                              // the seam
    paint(new RoundedBoxGeometry(0.06, 0.014, 0.03, 1, 0.005).translate(px, 0.664, pz), 0xe4e4e2),                                         // lid button
    paint(new RoundedBoxGeometry(0.08, 0.016, 0.02, 1, 0.006).translate(px, 0.606, pz - 0.137), 0x8a977e),                                 // hinge (back, -z)
    paint(new RoundedBoxGeometry(0.11, 0.014, 0.06, 1, 0.005).rotateX(0.2).translate(px, 0.022, pz + 0.155), 0x7f8c73),                   // pedal (front, +z)
  ];
  // the yoga mat: a roll leaning on the pail, the spiral of its layers on the top end, an edge seam and two straps
  const base = new THREE.Vector3(min.x + 0.491, 0.002, (min.z + box.max.z) / 2 + 0.05), top = base.clone().add(new THREE.Vector3(-0.064, 0.8, 0));
  const R = 0.07, L = base.distanceTo(top);
  const mat = [paint(new THREE.CylinderGeometry(R, R, L, 28, 1, true), 0x5b4d86)];
  const spiral = sheet(112, 1, (u, v) => { const a = u * Math.PI * 2 * 7, r = 0.008 + (R - 0.008) * u; return [r * Math.cos(a), L / 2 + 0.0005 + v * 0.0008, r * Math.sin(a)]; });
  for (const end of [1, -1]) mat.push(paint(new THREE.CircleGeometry(R, 28).rotateX(-Math.PI / 2 * end).translate(0, end * L / 2, 0), 0x6a5c96));
  mat.push(paint(spiral, 0x3a3060));
  mat.push(paint(new THREE.BoxGeometry(0.004, L, 0.003).translate(0, 0, R + 0.0005).rotateY(0.6), 0x4c4074));                              // the outer layer's edge
  for (const y of [-0.22, 0.22]) mat.push(paint(new THREE.TorusGeometry(R + 0.0025, 0.003, 4, 24).rotateX(Math.PI / 2).translate(0, y, 0), 0x1f1f22));
  const roll = merge(mat);
  roll.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(base).normalize()));
  roll.translate((base.x + top.x) / 2, (base.y + top.y) / 2, base.z);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(pail), std({ roughness: 0.42, metalness: 0.25 })), new THREE.Mesh(roll, std({ roughness: 0.9 })));
  return g;
}

// The pet corner (act 1, so every act): an automatic feeder (black body and smoked hopper, lid with a handle, display with three
// buttons, a chute over a tray with a steel bowl, all facing +z), a steel fountain (water in a shallow pool, a flower spout with its
// little dome of water), a steel bowl of kibble and the silicone mat they stand on, with its lip and paw prints.
// 2 draws: steel, and everything plastic. The baked feeder faced -z; Chan had it turned round.
function buildPetCorner(box) {
  const { min, max } = box, x0 = min.x, z0 = min.z;
  const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const steel = [], plastic = [];
  // the mat: a rounded slab with a raised lip, two paw prints
  plastic.push(paint(new RoundedBoxGeometry(0.5, 0.006, 0.4, 1, 0.003).translate(x0 + 0.25, 0.003, z0 + 0.22), 0x8e9298));
  for (const [w, d, x, z] of [[0.5, 0.008, 0, -0.196], [0.5, 0.008, 0, 0.196], [0.008, 0.4, -0.246, 0], [0.008, 0.4, 0.246, 0]])
    plastic.push(paint((x === 0 ? new RoundedBoxGeometry(w, 0.01, d, 1, 0.002) : new THREE.BoxGeometry(w, 0.01, d)).translate(x0 + 0.25 + x, 0.005, z0 + 0.22 + z), 0x82868c));
  for (const [px, pz, a] of [[x0 + 0.08, z0 + 0.12, 0.4], [x0 + 0.42, z0 + 0.34, -0.5]]) {
    const paw = [[0, 0, 0.022, 0.018], [-0.026, 0.026, 0.009, 0.011], [-0.009, 0.036, 0.009, 0.011], [0.009, 0.036, 0.009, 0.011], [0.026, 0.026, 0.009, 0.011]];
    for (const [dx, dz, rx, rz] of paw) {
      const c = Math.cos(a), s = Math.sin(a);
      plastic.push(paint(new THREE.CylinderGeometry(1, 1, 0.002, 6).scale(rx, 1, rz).translate(px + dx * c - dz * s, 0.0068, pz + dx * s + dz * c), 0xd6d8dc));
    }
  }
  // the feeder, its front (display, chute, tray with a steel bowl) facing +z, out into the room: a plinth, a body with a
  // seam round its middle and one up each side, a smoked hopper above with a window of kibble, a lid with an inset panel
  // and a pull handle on two pegs, a control panel (display, a round feed button, two small ones, a light), a chute
  // over a rimmed tray and a steel bowl of kibble, a power socket at the back. It stands between the fountain and the kibble bowl.
  const fx = x0 + 0.33, fz = z0 + 0.16, hw = 0.095, hd = 0.085;
  const at = (g, x, y, z) => g.translate(fx + x, y, fz + z);
  const rb = (w, h, d, r, x, y, z, c, seg = 2) => plastic.push(paint(at(seg === 1 && r <= 0.004 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, seg, r), x, y, z), c));   // (a tiny rounding is just a box)
  plastic.push(shade(paint(at(new RoundedBoxGeometry(0.2, 0.03, 0.18, 1, 0.012), 0, 0.015, 0), 0x0b0b0d), (x, y) => 0.8 + 0.2 * smooth(0, 0.03, y)));   // plinth
  plastic.push(shade(paint(at(new RoundedBoxGeometry(2 * hw, 0.2, 2 * hd, 2, 0.028), 0, 0.128, 0), 0x141416), (x, y) => 0.7 + 0.3 * smooth(0.03, 0.14, y)));   // body
  for (const [r, y] of [[0.027, 0.2], [0.0135, 0.034]])   // a seam is a flattened rounded box, so its corners follow the body's (a thin one would clamp its radius)
    plastic.push(paint(at(new RoundedBoxGeometry(2 * hw + 0.0015, 2 * r, 2 * hd + 0.0015, 2, r).scale(1, 0.003 / (2 * r), 1), 0, y, 0), 0x050506));   // the seams between body and hopper, and over the plinth
  rb(2 * hw - 0.002, 0.1, 2 * hd - 0.002, 0.027, 0, 0.25, 0, 0x1b1e23, 2);                    // the smoked hopper
  for (const s of [-1, 1]) plastic.push(paint(at(new THREE.BoxGeometry(0.0015, 0.19, 0.003), s * (hw + 0.0003), 0.13, 0), 0x050506));      // a parting line up each side
  // the lid: lip, inset panel, a pull handle on two pegs, a latch on the front
  rb(2 * hw + 0.012, 0.042, 2 * hd + 0.012, 0.016, 0, 0.321, 0, 0x2a2d33, 2);
  rb(0.15, 0.005, 0.12, 0.0025, 0, 0.343, 0, 0x202226, 1);
  for (const s of [-1, 1]) plastic.push(paint(at(new THREE.CylinderGeometry(0.0045, 0.0055, 0.01, 8), s * 0.036, 0.35, 0), 0x17181b));
  rb(0.1, 0.011, 0.017, 0.005, 0, 0.359, 0, 0x2f3238, 1);
  rb(0.05, 0.014, 0.006, 0.003, 0, 0.318, hd + 0.0075, 0x17181b, 1);
  // the hopper's window, a little kibble showing at the bottom of it
  rb(0.034, 0.09, 0.004, 0.0015, 0, 0.255, hd + 0.001, 0x07090c, 1);
  for (const [dx, dy] of [[-0.008, 0], [0.004, 0.002], [0.01, 0], [-0.003, 0.006], [0.006, 0.007], [-0.01, 0.007], [0, 0.012]])
    plastic.push(paint(at(new THREE.IcosahedronGeometry(0.0045, 0).scale(1, 0.7, 0.4), dx, 0.215 + dy, hd + 0.003), 0x7a4a26));
  // the control panel: display with its four digits and a colon, a feed button in a ring, two small buttons, a light
  rb(0.11, 0.07, 0.006, 0.004, 0, 0.162, hd + 0.0005, 0x0a0a0c, 1);
  plastic.push(paint(at(new THREE.BoxGeometry(0.076, 0.024, 0.002), 0, 0.182, hd + 0.0045), 0x2c5f86));
  for (const dx of [-0.026, -0.014, 0.014, 0.026]) plastic.push(paint(at(new THREE.BoxGeometry(0.007, 0.012, 0.0015), dx, 0.182, hd + 0.0058), 0x9fd2f2));
  for (const dy of [-0.003, 0.003]) plastic.push(paint(at(new THREE.BoxGeometry(0.0025, 0.0025, 0.0015), 0, 0.182 + dy, hd + 0.0058), 0x9fd2f2));
  plastic.push(paint(at(new THREE.TorusGeometry(0.0125, 0.0018, 5, 16), 0, 0.15, hd + 0.0048), 0x4a4d54));
  plastic.push(paint(at(new THREE.CylinderGeometry(0.0095, 0.0095, 0.004, 14).rotateX(Math.PI / 2), 0, 0.15, hd + 0.0055), 0x24262b));
  for (const dx of [-0.034, 0.034]) plastic.push(paint(at(new THREE.CylinderGeometry(0.0055, 0.0055, 0.003, 10).rotateX(Math.PI / 2), dx, 0.15, hd + 0.005), 0x33363c));
  plastic.push(paint(at(new THREE.SphereGeometry(0.0028, 6, 4), 0.043, 0.19, hd + 0.0045), 0x5cf08a));
  // the chute under the panel, tipped down, with its dark mouth, and the power socket at the back
  plastic.push(paint(at(new RoundedBoxGeometry(0.07, 0.036, 0.034, 1, 0.008).rotateX(-0.35), 0, 0.083, hd + 0.014), 0x1b1c20));
  plastic.push(paint(at(new THREE.BoxGeometry(0.046, 0.004, 0.02).rotateX(-0.35), 0, 0.063, hd + 0.018), 0x030304));
  rb(0.024, 0.014, 0.008, 0.003, 0.04, 0.06, -hd - 0.003, 0x050506, 1);
  // the tray, rimmed, in front of the plinth, and the steel bowl in it
  const tz = hd + 0.07;
  rb(0.15, 0.008, 0.12, 0.004, 0, 0.004, tz, 0x141416, 1);
  for (const [w, d, x, z] of [[0.15, 0.006, 0, tz - 0.057], [0.15, 0.006, 0, tz + 0.057], [0.006, 0.12, -0.072, tz], [0.006, 0.12, 0.072, tz]])
    rb(w, 0.011, d, 0.002, x, 0.0125, z, 0x1b1c20, 1);
  steel.push(paint(at(lathe([[0, 0.002], [0.034, 0.002], [0.04, 0.007], [0.052, 0.026], [0.056, 0.03], [0.054, 0.032], [0.05, 0.03], [0.038, 0.012], [0, 0.009]]), 0, 0.008, tz), 0xcfd2d4));
  for (const [dx, dz, c] of [[-0.012, -0.008, 0x7a4a26], [0.01, 0.004, 0x5e3518], [0.0, 0.014, 0x7a4a26], [-0.016, 0.01, 0x5e3518], [0.016, -0.01, 0x7a4a26], [0.002, -0.012, 0x5e3518]])
    plastic.push(paint(at(new THREE.IcosahedronGeometry(0.0065, 0).scale(1, 0.6, 1).rotateY(dx * 90), dx, 0.0245 - (dx * dx + dz * dz) * 5, tz + dz), c));
  // the fountain, after Chan's: a square steel tub with a rolled rim, a domed lid with two slot vents, a clear
  // flower spout on a steel post, and water running off the petal tips in thin streams (flowing in its shader)
  const ux = x0 + 0.13, uz = max.z - 0.18, water = [];
  steel.push(paint(new RoundedBoxGeometry(0.2, 0.11, 0.2, 1, 0.026).translate(ux, 0.061, uz), 0xa7adb3));
  steel.push(paint(new RoundedBoxGeometry(0.206, 0.012, 0.206, 1, 0.006).translate(ux, 0.114, uz), 0xbfc4c9));      // the rolled rim
  steel.push(shade(paint(new THREE.SphereGeometry(0.1, 12, 3, 0, Math.PI * 2, 0, 0.5).scale(0.92, 0.5, 0.92).translate(ux, 0.077, uz), 0xb3b8bd),
    (x, y, z) => 0.85 + 0.15 * smooth(0.11, 0.124, y)));                                                              // the domed lid
  for (const s of [-1, 1]) plastic.push(paint(new RoundedBoxGeometry(0.008, 0.004, 0.045, 1, 0.002).translate(ux + s * 0.07, 0.117, uz), 0x1a1c1f));   // slot vents
  steel.push(paint(new THREE.TorusGeometry(0.024, 0.004, 3, 12).rotateX(Math.PI / 2).translate(ux, 0.124, uz), 0x7d8388));
  steel.push(paint(new THREE.CylinderGeometry(0.006, 0.008, 0.024, 10).translate(ux, 0.134, uz), 0xc9cdd1));       // the post
  // the flower: five petals round a cup, tips drooping
  const fl = new THREE.CylinderGeometry(0.03, 0.011, 0.018, 20, 1, true), fp = fl.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const a = Math.atan2(fp.getZ(i), fp.getX(i)), r = Math.hypot(fp.getX(i), fp.getZ(i)), top = fp.getY(i) > 0.001;
    const k = top ? 1 + 0.2 * Math.cos(a * 5) : 1;
    fp.setXYZ(i, fp.getX(i) * k, fp.getY(i) - (top ? 0.006 * Math.max(0, Math.cos(a * 5)) * (r > 0.02 ? 1 : 0) : 0), fp.getZ(i) * k);
  }
  fl.computeVertexNormals();
  water.push(paint(fl.translate(ux, 0.152, uz), 0xd8ecf4));
  water.push(paint(new THREE.CircleGeometry(0.026, 12).rotateX(-Math.PI / 2).translate(ux, 0.158, uz), 0x9cc6d8));     // the water in the cup
  for (let i = 0; i < 5; i++) {   // a stream off each petal tip, down onto the lid
    const a = (i / 5) * Math.PI * 2, tx = ux + Math.cos(a) * 0.036, tz = uz + Math.sin(a) * 0.036;
    water.push(paint(new THREE.CylinderGeometry(0.0022, 0.003, 0.03, 6, 1, true).translate(tx, 0.139, tz), 0xcfe6f0));
    water.push(paint(new THREE.CircleGeometry(0.006, 8).rotateX(-Math.PI / 2).translate(tx, 0.1245, tz), 0xbcdbe8));   // where it lands
  }
  // the bowl of kibble
  const bx = max.x - 0.075, bz = max.z - 0.1;
  steel.push(paint(lathe([[0, 0.002], [0.05, 0.002], [0.07, 0.03], [0.076, 0.04], [0.072, 0.041], [0.066, 0.032], [0.046, 0.008], [0, 0.008]]).translate(bx, 0, bz), 0xcfd2d4));
  let seed = 5;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.05;
    plastic.push(paint(new THREE.IcosahedronGeometry(0.0065, 0).scale(1, 0.6, 1).rotateY(rnd() * 3).translate(bx + Math.cos(a) * r, 0.024 + (0.05 - r) * 0.2 + rnd() * 0.004, bz + Math.sin(a) * r), rnd() > 0.5 ? 0x7a4a26 : 0x5e3518));
  }
  const g = new THREE.Group();
  const flow = new THREE.Mesh(merge(water), std({ roughness: 0.05, transparent: true, opacity: 0.6, depthWrite: false }));
  flowingWater(flow.material);
  flow.renderOrder = 1;
  flow.userData.noCollide = true;
  g.add(new THREE.Mesh(merge(steel), std({ roughness: 0.28, metalness: 0.85 })), new THREE.Mesh(merge(plastic), std({ roughness: 0.45 })), flow);
  return g;
}
// Running water: bright bands slide down (and outward over a surface) on the ambient clock, so it holds still
// under Reduce effects. Its own shader: the room's patch (baked-ao.js) leaves it alone.
function flowingWater(mat) {
  mat.userData.ownShader = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { ambientOn: AMBIENT.uniforms.ambientOn, ambientTime: AMBIENT.uniforms.ambientTime });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlow;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlow = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFlow; uniform float ambientOn, ambientTime;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float flowT = ambientOn > 0.5 ? ambientTime : 0.0;
        float flowS = vFlow.y * 260.0 + length(vFlow.xz) * 140.0 + flowT * 9.0;
        float flowB = smoothstep(0.55, 1.0, sin(flowS) * 0.5 + 0.5);
        totalEmissiveRadiance += vec3(0.55, 0.7, 0.8) * flowB * 0.5;
        diffuseColor.a *= 0.75 + 0.25 * flowB;`);
  };
  mat.needsUpdate = true;
}

// The upright boxes a baked mesh is made of (books in a stack, board books on a shelf), in world space: each
// part's middle, its long and short sides along the floor (unit vectors), its size and its painted colour
// (linear). A part is the triangles that share corners; only 8-cornered parts (boxes) are kept.
function boxesOf(mesh) {
  mesh.updateWorldMatrix(true, false);
  const p = mesh.geometry.attributes.position, col = mesh.geometry.attributes.color, idx = mesh.geometry.index;
  const key = (i) => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`;
  const up = new Map(), find = (k) => { while (up.get(k) !== k) k = up.get(k); return k; };
  const n = idx ? idx.count : p.count, at = (t) => (idx ? idx.getX(t) : t);
  for (let t = 0; t < n; t += 3) {
    const ks = [key(at(t)), key(at(t + 1)), key(at(t + 2))];
    for (const k of ks) if (!up.has(k)) up.set(k, k);
    const r = find(ks[0]);
    for (const k of ks) up.set(find(k), r);
  }
  const parts = new Map();
  for (let i = 0; i < p.count; i++) {
    const r = find(key(i));
    if (!parts.has(r)) parts.set(r, { pts: new Map(), col: col ? new THREE.Color(col.getX(i), col.getY(i), col.getZ(i)) : new THREE.Color(1, 1, 1) });
    parts.get(r).pts.set(key(i), new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(mesh.matrixWorld));
  }
  const out = [];
  for (const { pts, col: c } of parts.values()) {
    if (pts.size !== 8) continue;
    const all = [...pts.values()], y0 = Math.min(...all.map((v) => v.y)), y1 = Math.max(...all.map((v) => v.y));
    const top = all.filter((v) => v.y > (y0 + y1) / 2), o = top[0];
    const [a, b] = top.slice(1).map((v) => v.clone().sub(o).setY(0)).sort((u, v) => u.length() - v.length());   // the two sides from one corner (the third is the diagonal)
    const mid = top.reduce((m, v) => m.add(v), new THREE.Vector3()).multiplyScalar(0.25).setY((y0 + y1) / 2);
    out.push({ mid, long: b.clone().normalize(), short: a.clone().normalize(), w: b.length(), d: a.length(), h: y1 - y0, col: c });
  }
  return out;
}

// Hardcover books (the stack under the coffee table, board books on the shelf), one for each baked box, where it
// lay: a cover board above and below, a rounded spine on one long side and a cream page block inset from the
// other three, its edge banded. The top book of the coffee-table stack keeps its printed disc. One draw.
function buildBooks(box, { baked }) {
  const parts = [], m = new THREE.Matrix4(), PAGES = new THREE.Color(0xeee4cc);
  let disc = null;
  baked.traverse((o) => {
    if (!o.isMesh || o.material.map) return;
    if (!o.geometry.attributes.color) { disc = o; return; }   // the flat printed disc: an uncoloured mesh
    for (const b of boxesOf(o)) {
      const { w, d, h } = b, board = Math.min(0.003, h * 0.12), lip = Math.min(0.004, d * 0.04);
      const book = [
        paint(new RoundedBoxGeometry(w, board, d, 1, board / 2).translate(0, h / 2 - board / 2, 0), b.col),
        paint(new RoundedBoxGeometry(w, board, d, 1, board / 2).translate(0, -h / 2 + board / 2, 0), b.col),
        paint(new THREE.CylinderGeometry(h / 2, h / 2, w, 10, 1, false, Math.PI / 2, Math.PI).rotateZ(Math.PI / 2).scale(1, 1, 0.35).translate(0, 0, -d / 2 + h * 0.12), b.col),
        shade(paint(new THREE.BoxGeometry(w - 2 * lip, h - 2 * board, d - lip, 1, 8, 1).translate(0, 0, lip / 2), PAGES), (x, y) => 0.86 + 0.14 * Math.abs(Math.sin(y * 900))),
      ];
      const UP = new THREE.Vector3(0, 1, 0);
      m.makeBasis(b.long, UP, b.long.clone().cross(UP)).setPosition(b.mid);   // right-handed, so no face turns inside out
      for (const g of book) parts.push(g.applyMatrix4(m));
    }
  });
  if (disc) {   // the disc printed on the top cover, just proud of it
    const d = new THREE.Box3().setFromObject(disc), c = d.getCenter(new THREE.Vector3()), r = (d.max.x - d.min.x) / 2;
    parts.push(paint(new THREE.CircleGeometry(r, 24).rotateX(-Math.PI / 2).translate(c.x, d.max.y + 0.0006, c.z), disc.material.color));
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.7 })));
  return g;
}

// A rod between two points (a frame tube).
const rod = (a, b, r, seg = 8) => {
  const d = new THREE.Vector3().subVectors(b, a), g = new THREE.CylinderGeometry(r, r, d.length(), seg, 1, true);
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
};

// The folded stroller in the hall, standing against the wall (+z): two side frames of grey tube crossing in an
// X down to four wheels (tyre and hub), the sage seat fabric folded flat between them with a darker
// seam band and the canopy rolled at the top, a leather-wrapped handlebar and a fold latch. One draw.
function buildStroller(box) {
  const { min, max } = box, cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2, top = max.y;
  const V = (x, y, z) => new THREE.Vector3(cx + x, y, cz + z), SAGE = 0x56655b, FRAME = 0x9a9fa3, TYRE = 0x1b1c1e, LEATHER = 0x5a3418;
  const parts = [];
  for (const sx of [-1, 1]) {
    const x = sx * 0.2;
    for (const [z, r] of [[-0.045, 0.075], [0.06, 0.068]]) {   // the wheels: front pair a little bigger, back pair behind
      parts.push(paint(new THREE.TorusGeometry(r - 0.012, 0.012, 4, 14).rotateY(Math.PI / 2).translate(cx + x + sx * 0.012, r, cz + z), TYRE));
      parts.push(paint(new THREE.CylinderGeometry(r - 0.022, r - 0.022, 0.012, 10).rotateZ(Math.PI / 2).translate(cx + x + sx * 0.012, r, cz + z), 0x6f7478));
    }
    // the side frame: two tubes crossing from the wheel axles up to the handle, and a short brace
    parts.push(paint(rod(V(x, 0.075, -0.045), V(x, top - 0.03, 0.05), 0.011), FRAME));
    parts.push(paint(rod(V(x, 0.068, 0.06), V(x, top - 0.12, -0.035), 0.011), FRAME));
    parts.push(paint(rod(V(x, 0.3, -0.01), V(x, 0.3, 0.04), 0.008), FRAME));
    parts.push(paint(new RoundedBoxGeometry(0.03, 0.05, 0.035, 1, 0.008).translate(cx + x, 0.34, cz + 0.01), 0x2c2e31));   // fold latch
    parts.push(paint(new THREE.CylinderGeometry(0.016, 0.016, 0.07, 8, 1, true).translate(cx + x, top - 0.06, cz + 0.05), LEATHER)); // grip down into the corner
  }
  parts.push(paint(new THREE.CylinderGeometry(0.015, 0.015, 0.42, 8, 1, true).rotateZ(Math.PI / 2).translate(cx, top - 0.025, cz + 0.05), LEATHER));   // handlebar
  // the folded seat: a soft slab with a seam band round it, the canopy rolled above it
  parts.push(shade(paint(new RoundedBoxGeometry(0.36, 0.34, 0.11, 1, 0.04).translate(cx, 0.32, cz + 0.005), SAGE), (x, y) => 0.92 + 0.08 * Math.sin((y - 0.15) * 40)));
  parts.push(paint(new THREE.BoxGeometry(0.352, 0.014, 0.106).translate(cx, 0.37, cz + 0.005), 0x46524a));
  parts.push(paint(new THREE.CylinderGeometry(0.055, 0.055, 0.37, 10, 1, true).rotateZ(Math.PI / 2).scale(1, 0.9, 1).translate(cx, 0.52, cz + 0.015), 0x4b5850));
  for (const sx of [-1, 1]) parts.push(paint(new THREE.SphereGeometry(0.055, 6, 4).scale(0.25, 0.9, 1).translate(cx + sx * 0.185, 0.52, cz + 0.015), 0x4b5850));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.6, metalness: 0.1 })));
  return g;
}

// The hall's cubby bench (its front faces +x): a walnut cabinet on a set-back plinth, a top with eased edges,
// a door on the -z half (a reveal gap round it, a brass knob) and an open cubby on the +z half with a woven basket
// in it. What stands on top (the ball; the green vase went) stays the baked piece's own, where it was. One draw.
function buildCubbyBench(box, { baked, contact }) {
  const { min, max } = box, x0 = min.x, x1 = max.x, z0 = min.z, z1 = max.z, D = x1 - x0, H = 0.46, PLINTH = 0.07, T = 0.018;
  const WALNUT = 0x4a2c1c, INSIDE = 0x2e1b11, cx = (x0 + x1) / 2, zm = (z0 + z1) / 2;
  const grain = (geo) => shade(geo, (x, y, z) => 0.9 + 0.1 * Math.sin(z * 180 + Math.sin(y * 40) * 3));
  const parts = [
    grain(paint(new RoundedBoxGeometry(D, 0.026, z1 - z0, 1, 0.006).translate(cx, H - 0.013, zm), WALNUT)),               // top
    paint(new THREE.BoxGeometry(D - 0.03, PLINTH, z1 - z0 - 0.04).translate(cx - 0.015, PLINTH / 2, zm), 0x24150d),        // plinth, set back
    paint(new RoundedBoxGeometry(D - 0.01, T, z1 - z0 - 0.004, 1, 0.002).translate(cx - 0.005, PLINTH + T / 2, zm), WALNUT),          // bottom
    paint(new THREE.BoxGeometry(D - 0.01, H - PLINTH - 0.026, 0.01).translate(cx - 0.005, (H - 0.026 + PLINTH) / 2, z0 + 0.007), WALNUT),
    paint(new THREE.BoxGeometry(D - 0.01, H - PLINTH - 0.026, 0.01).translate(cx - 0.005, (H - 0.026 + PLINTH) / 2, z1 - 0.007), WALNUT),
    paint(new THREE.BoxGeometry(0.01, H - PLINTH - 0.026, z1 - z0).translate(x0 + 0.005, (H - 0.026 + PLINTH) / 2, zm), INSIDE),        // back
    paint(new RoundedBoxGeometry(D - 0.02, H - PLINTH - 0.026, T, 1, 0.002).translate(cx - 0.01, (H - 0.026 + PLINTH) / 2, zm + 0.01), WALNUT),    // divider
  ];
  // The set-back plinth meets the hall floor just behind the door.
  contact(x1 - 0.035, 0, zm, 0.023, (z1 - z0) / 2 - 0.023);
  // the door on the -z half, a 3 mm gap all round, and its knob
  const dz0 = z0 + 0.017, dz1 = zm + 0.003, dh = H - PLINTH - 0.032;
  parts.push(grain(paint(new RoundedBoxGeometry(T, dh, dz1 - dz0, 1, 0.004).translate(x1 - T / 2, PLINTH + 0.003 + dh / 2, (dz0 + dz1) / 2), 0x55331f)));
  parts.push(paint(new THREE.SphereGeometry(0.011, 12, 8).scale(0.8, 1, 1).translate(x1 + 0.009, PLINTH + dh * 0.55, dz1 - 0.035), 0xc9a24e));
  parts.push(paint(new THREE.CylinderGeometry(0.004, 0.004, 0.012, 8).rotateZ(Math.PI / 2).translate(x1 + 0.004, PLINTH + dh * 0.55, dz1 - 0.035), 0xc9a24e));
  // the open cubby: its dark inside walls, and a woven seagrass basket filling most of it
  const oz0 = zm + 0.019, oz1 = z1 - 0.012, bw = oz1 - oz0 - 0.03, bh = 0.24;
  parts.push(paint(new THREE.BoxGeometry(D - 0.03, 0.004, oz1 - oz0).translate(cx - 0.01, PLINTH + T + 0.002, (oz0 + oz1) / 2), INSIDE));
  parts.push(shade(paint(new RoundedBoxGeometry(D - 0.07, bh, bw, 2, 0.02).translate(cx + 0.005, PLINTH + T + bh / 2, (oz0 + oz1) / 2), 0xb49464), (x, y, z) => 0.8 + 0.2 * Math.abs(Math.sin(y * 260)) * (0.85 + 0.15 * Math.sin(z * 300 + x * 300))));
  parts.push(paint(new RoundedBoxGeometry(D - 0.066, 0.018, bw + 0.004, 1, 0.008).translate(cx + 0.005, PLINTH + T + bh - 0.005, (oz0 + oz1) / 2), 0x8e7046));   // its rim
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.62 })));
  // the things on top belong to the baked piece: keep them, where they stand (solid again: the baked piece isn't)
  // (left in the baked node, which shows again with only its body hidden: the light bake finds them there by name)
  baked.visible = true;
  for (const c of baked.children) {
    if (!c.isMesh) continue;
    const onTop = !(c.material.map && c.geometry.attributes.position.count < 100) && new THREE.Box3().setFromObject(c).min.y >= H - 0.01;
    const keep = onTop && !c.material.transparent;   // the see-through green vase is gone (Chan, Dec 10: "a random green cylinder")
    c.visible = keep;
    c.userData.noCollide = !keep;
  }
  return g;
}

// ------------------------------------------------------------------ the desk corner, after Chan's own desk
// A cushion or shell from a surface: at(u, v) gives the front face (its normal is the cross of the v and u
// directions, as sheet() winds it); the back is that face pushed `t` behind along its normals, and a band closes the
// edge. The face is painted `front`, the back and the band `back`.
function slab(nu, nv, at, t, front, back) {
  const f = paint(sheet(nu, nv, at), front), p = f.attributes.position, n = f.attributes.normal;
  const behind = (i) => [p.getX(i) - n.getX(i) * t, p.getY(i) - n.getY(i) * t, p.getZ(i) - n.getZ(i) * t];
  const bpos = [];
  for (let i = 0; i < p.count; i++) bpos.push(...behind(i));
  const fi = f.index.array, bi = [];
  for (let k = 0; k < fi.length; k += 3) bi.push(fi[k], fi[k + 2], fi[k + 1]);
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.Float32BufferAttribute(bpos, 3));
  b.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2));
  b.setIndex(bi); b.computeVertexNormals();
  // the band: round the border of the grid, front to back
  const at0 = (i, j) => j * (nu + 1) + i, ring = [];
  for (let i = 0; i < nu; i++) ring.push(at0(i, 0));
  for (let j = 0; j < nv; j++) ring.push(at0(nu, j));
  for (let i = nu; i > 0; i--) ring.push(at0(i, nv));
  for (let j = nv; j > 0; j--) ring.push(at0(0, j));
  const epos = [], ei = [];
  for (const i of ring) epos.push(p.getX(i), p.getY(i), p.getZ(i), ...behind(i));
  for (let k = 0; k < ring.length; k++) { const a = k * 2, c = ((k + 1) % ring.length) * 2; ei.push(a, c, a + 1, c, c + 1, a + 1); }
  const e = new THREE.BufferGeometry();
  e.setAttribute('position', new THREE.Float32BufferAttribute(epos, 3));
  e.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(epos.length / 3 * 2), 2));
  e.setIndex(ei); e.computeVertexNormals();
  return merge([f, paint(b, back), paint(e, back)]);
}
// (sx, sz) in -1..1 squeezed onto a rounded square (a squircle of power pw): rounded corners for a cushion's grid
const squircle = (sx, sz, pw = 5) => {
  const m = Math.max(Math.abs(sx), Math.abs(sz));
  if (m < 1e-6) return [0, 0];
  const k = m / Math.pow(Math.abs(sx) ** pw + Math.abs(sz) ** pw, 1 / pw);
  return [sx * k, sz * k];
};
const puff = (s) => 1 - s * s * s * s;   // a cushion's crown: full in the middle, flat at the edge

// The task chair, after the Steelcase Leap: a five-star base on twin-wheel casters, a gas lift in its black cover,
// the seat mechanism with its levers, a soft seat with a waterfall front edge, padded height arms on T posts, and the
// tall back: a curved upholstered cushion (narrower at the waist, a lumbar bulge, the sides wrapping forward) on a
// black shell, held up by one spine from the mechanism. Faces -x (the desk). Black fabric, black frame. One draw.
function buildTaskChair(box) {
  const c = box.getCenter(new THREE.Vector3()), FAB = 0x2b2c30, SHELL = 0x131416, FRAME = 0x18191b, STEEL = 0x9a9ea3;
  const parts = [];
  // the base: five legs out from a hub, each a flattened tapered tube dipping to its caster
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.PI / 10;
    const leg = new THREE.CylinderGeometry(0.016, 0.024, 0.29, 8).rotateZ(Math.PI / 2).scale(1, 0.72, 1).translate(0.17, 0, 0);
    parts.push(paint(leg.rotateZ(-0.09).translate(0, 0.095, 0).rotateY(a), FRAME));
    const end = new THREE.Vector3(0.315, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
    parts.push(paint(new THREE.SphereGeometry(0.024, 6, 4).scale(1.2, 0.9, 1).translate(end.x, 0.052, end.z), FRAME));   // the caster's hood
    parts.push(paint(new THREE.CylinderGeometry(0.024, 0.024, 0.046, 8).rotateX(Math.PI / 2).rotateY(a).translate(end.x, 0.025, end.z), 0x0c0c0d));   // its twin wheels
  }
  parts.push(paint(new THREE.CylinderGeometry(0.04, 0.05, 0.06, 12).translate(0, 0.1, 0), FRAME));          // the hub
  parts.push(paint(new THREE.CylinderGeometry(0.03, 0.034, 0.17, 12, 1, true).translate(0, 0.21, 0), FRAME)); // the lift's cover
  parts.push(paint(new THREE.CylinderGeometry(0.018, 0.018, 0.1, 10, 1, true).translate(0, 0.33, 0), STEEL));
  // the mechanism under the seat, its two levers on the right (+x in the chair's own frame) and the arms' cross bar
  parts.push(paint(new RoundedBoxGeometry(0.24, 0.05, 0.26, 1, 0.015).translate(0, 0.395, 0.02), FRAME));
  parts.push(paint(new RoundedBoxGeometry(0.07, 0.012, 0.025, 1, 0.005).translate(0.16, 0.39, -0.08), FRAME));
  parts.push(paint(new RoundedBoxGeometry(0.06, 0.012, 0.025, 1, 0.005).translate(0.155, 0.385, 0.1), FRAME));
  parts.push(paint(new RoundedBoxGeometry(0.5, 0.022, 0.06, 1, 0.009).translate(0, 0.395, 0.03), FRAME));
  // the seat: a soft cushion with rounded corners, a crown, and its front edge rolling down
  const SW = 0.49, SD = 0.45;
  parts.push(slab(10, 9, (u, v) => {
    const [x, z] = squircle(u * 2 - 1, v * 2 - 1, 5);
    const fall = smooth(-0.55, -1, z) * 0.035;                            // the waterfall front (-z)
    return [x * SW / 2, 0.43 + 0.018 * puff(x) * puff(z) - fall, z * SD / 2 + 0.01];
  }, 0.055, FAB, SHELL));
  // the back: rises from behind the seat, leans back, bulges at the lumbar, wraps its sides forward
  const width = (v) => 0.42 - 0.045 * Math.exp(-((v - 0.22) ** 2) / 0.012) + 0.05 * smooth(0.25, 0.75, v);
  parts.push(slab(9, 12, (u, v) => {
    const [sx, sy] = squircle(u * 2 - 1, v * 2 - 1, 4.5), t = (sy + 1) / 2;
    const y = 0.56 + t * 0.64;
    const z = 0.22 + 0.11 * t * t - 0.03 * Math.exp(-((t - 0.3) ** 2) / 0.02) - 0.055 * sx * sx - 0.012 * puff(sx) * puff(sy * 0.9);
    return [-sx * width(t) / 2, y, z];
  }, 0.045, FAB, SHELL));
  // the spine: one flat black member from the mechanism's back, round under the seat's edge and up the shell
  const spine = new THREE.CatmullRomCurve3([[0, 0.39, 0.12], [0, 0.42, 0.25], [0, 0.55, 0.29], [0, 0.72, 0.29], [0, 0.9, 0.33]].map((p) => new THREE.Vector3(...p)));
  parts.push(paint(new THREE.TubeGeometry(spine, 16, 0.018, 6).scale(2.6, 1, 1), FRAME));
  // the arms: a T post each side and a soft pad turned a little in
  for (const sx of [-1, 1]) {
    parts.push(paint(new RoundedBoxGeometry(0.03, 0.26, 0.07, 1, 0.012).translate(sx * 0.262, 0.52, 0.05), FRAME));
    parts.push(paint(new RoundedBoxGeometry(0.09, 0.03, 0.25, 1, 0.013).rotateY(sx * 0.12).translate(sx * 0.258, 0.66, 0.02), 0x222326));
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.82, metalness: 0.08, side: THREE.DoubleSide })));
  g.position.set(c.x, box.min.y, c.z);
  g.rotation.y = Math.PI / 2;   // its front (-z) to the desk (-x)
  return g;
}

// The PC tower, after Chan's Alienware: a black case on two short bar feet, its front's long rounded slot of blue light
// down the edge by the glass, the alien head lit up top, a handle cutout low down, and through the glass side a blue
// fan ring and the graphics card. Stands under the desk, its front to the room (+x), the glass to the knee space (+z).
// Two draws: the case and what glows.
function buildPC(box) {
  const c = box.getCenter(new THREE.Vector3()), W = 0.2, H = 0.44, D = 0.46, F = 0.03, BLACK = 0x15161a;
  const y0 = F, yc = F + H / 2, front = -D / 2, side = W / 2;
  const parts = [
    paint(new RoundedBoxGeometry(W, H, D, 3, 0.022).translate(0, yc, 0), BLACK),
    paint(new RoundedBoxGeometry(W - 0.03, 0.004, D - 0.05, 1, 0.002).translate(0, F + H + 0.001, 0.005), 0x0b0c0e),      // the top grille
  ];
  for (const z of [-0.15, 0.15]) parts.push(paint(new RoundedBoxGeometry(W + 0.05, F, 0.035, 1, 0.012).translate(0, F / 2, z), 0x0e0f11));   // the feet
  // the handle cutout low on the front, away from the glass, and the window's dark glass with its frame
  parts.push(paint(new THREE.CircleGeometry(0.02, 14).scale(0.7, 2.4, 1).rotateY(Math.PI).translate(-W * 0.24, y0 + H * 0.3, front - 0.0012), 0x030304));
  const wz0 = front + 0.06, wz1 = D / 2 - 0.035, wy0 = y0 + 0.05, wy1 = y0 + H - 0.035, wz = (wz0 + wz1) / 2, wyc = (wy0 + wy1) / 2;
  parts.push(paint(new THREE.PlaneGeometry(wz1 - wz0, wy1 - wy0).rotateY(Math.PI / 2).translate(side + 0.0012, wyc, wz), 0x0c1017));
  // inside, seen through it: the card across the lower half (its shroud and the light stripe of its name), the PSU cover, the board
  parts.push(paint(new THREE.BoxGeometry(0.01, 0.055, 0.27).translate(side - 0.002, y0 + 0.15, wz + 0.04), 0x2d3037));
  parts.push(paint(new THREE.BoxGeometry(0.002, 0.008, 0.11).translate(side + 0.0045, y0 + 0.15, wz - 0.03), 0x9aa4b4));
  parts.push(paint(new THREE.BoxGeometry(0.004, 0.06, wz1 - wz0 - 0.01).translate(side + 0.0005, y0 + 0.08, wz), 0x111317));
  parts.push(paint(new THREE.CircleGeometry(0.033, 16).rotateY(Math.PI / 2).translate(side + 0.0018, wy1 - 0.075, wz1 - 0.07), 0x0d0f14));   // the fan's hub
  // a pale streak of reflection across the glass
  parts.push(paint(new THREE.PlaneGeometry(0.012, 0.3).rotateZ(0.5).rotateY(Math.PI / 2).translate(side + 0.0016, wyc + 0.04, wz - 0.08), 0x2a3240));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.38, metalness: 0.4 })));
  // what glows: the rounded slot of light (two rails and their round ends), the fan ring, the alien head
  const SLOT = 0.014, x = side - 0.03, top = y0 + H - 0.05, bot = y0 + 0.04, glow = [];
  for (const dx of [-SLOT, SLOT]) glow.push(new THREE.CylinderGeometry(0.0045, 0.0045, top - bot, 6, 1, true).translate(x + dx, (top + bot) / 2, front - 0.002));
  glow.push(new THREE.TorusGeometry(SLOT, 0.0045, 5, 10, Math.PI).translate(x, top, front - 0.002));
  glow.push(new THREE.TorusGeometry(SLOT, 0.0045, 5, 10, Math.PI).rotateZ(Math.PI).translate(x, bot, front - 0.002));
  glow.push(new THREE.TorusGeometry(0.045, 0.009, 6, 24).rotateY(Math.PI / 2).translate(side + 0.002, wy1 - 0.075, wz1 - 0.07));
  glow.push(new THREE.CircleGeometry(0.011, 12).scale(0.75, 1, 1).rotateY(Math.PI).translate(-W * 0.24, y0 + H - 0.05, front - 0.0015));
  g.add(new THREE.Mesh(merge(glow), new THREE.MeshStandardMaterial({ color: 0x3aa8ff, emissive: 0x2f8cff, emissiveIntensity: 2, roughness: 0.3 })));
  g.position.set(c.x, box.min.y, c.z);
  g.rotation.y = -Math.PI / 2;   // its front (-z) to the room (+x), the glass (+x) to the knee space (+z)
  return g;
}

// Chan's open-back headphones on their stand: a round beech tray with a raised rim, a brushed aluminium upright and a beech hook with a
// lip; on it, a black leather band, black end blocks, silver sliders and yokes round silver cups with black grilles,
// and black velour pads. The cups face along x, the hook reaches in from +z. Two draws: matte and metal.
function buildHeadphones(box) {
  const c = box.getCenter(new THREE.Vector3()), x = c.x, z = c.z, y = box.min.y - 0.012, BEECH = 0xd9ab6d;
  const matte = [], metal = [];
  matte.push(paint(new THREE.CylinderGeometry(0.086, 0.088, 0.024, 28).translate(x, y + 0.012, z), BEECH));   // the tray (over the desk's coaster)                  // the tray
  matte.push(paint(new THREE.TorusGeometry(0.082, 0.0055, 5, 28).rotateX(Math.PI / 2).translate(x, y + 0.025, z), 0xe2b97e));   // ... its rim
  metal.push(paint(new RoundedBoxGeometry(0.034, 0.31, 0.006, 1, 0.0025).translate(x, y + 0.178, z + 0.072), 0xb9bcc0));     // the upright
  matte.push(paint(new RoundedBoxGeometry(0.04, 0.024, 0.1, 1, 0.008).translate(x, y + 0.336, z + 0.03), BEECH));            // the hook
  matte.push(paint(new RoundedBoxGeometry(0.04, 0.02, 0.014, 1, 0.005).translate(x, y + 0.352, z - 0.015), BEECH));          // ... its lip
  // the band over the hook, wide and flat, its end blocks
  const top = y + 0.349, R = 0.085, yc = top + 0.012 - R;
  matte.push(paint(new THREE.TorusGeometry(R, 0.012, 6, 22, Math.PI).scale(1, 1, 1.75).translate(x, yc, z), 0x141416));
  for (const s of [-1, 1]) {
    const ox = x + s * (R + 0.002);
    matte.push(paint(new RoundedBoxGeometry(0.028, 0.04, 0.036, 1, 0.008).translate(ox, yc - 0.012, z), 0x121214));
    metal.push(paint(new THREE.BoxGeometry(0.006, 0.03, 0.014).translate(ox, yc - 0.045, z), 0xd8dade));                    // the slider
    const cy = yc - 0.1, cx = x + s * 0.074;
    // the yoke round the cup, the cup's silver housing, its black grille outside and the velour pad inside
    metal.push(paint(new THREE.TorusGeometry(0.058, 0.0035, 4, 20, Math.PI * 1.2).rotateZ(-Math.PI * 0.1).rotateY(Math.PI / 2).translate(ox, cy, z), 0xd8dade));
    metal.push(paint(new THREE.CylinderGeometry(0.052, 0.05, 0.026, 18, 1, true).rotateZ(Math.PI / 2).translate(cx, cy, z), 0xcfd2d6));
    matte.push(paint(new THREE.CircleGeometry(0.046, 18).rotateY(s * Math.PI / 2).translate(cx + s * 0.012, cy, z), 0x0f1012));
    matte.push(paint(new THREE.TorusGeometry(0.037, 0.014, 6, 18).rotateY(Math.PI / 2).translate(cx - s * 0.02, cy, z), 0x0b0b0c));
    matte.push(paint(new THREE.CircleGeometry(0.03, 14).rotateY(-s * Math.PI / 2).translate(cx - s * 0.014, cy, z), 0x050505));
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(matte), std({ roughness: 0.75 })), new THREE.Mesh(merge(metal), std({ roughness: 0.32, metalness: 0.85 })));
  return g;
}

// The ultrawide's stand, after Chan's: a black neck up the screen's back on two long flat legs in a wide V that
// open toward the desk's front. The screen, its bezel and the webcam stay the baked piece's own (the wallpaper story
// and the light bake find them there); only the old steel base is hidden. One draw.
function buildMonitorStand(box, { baked, contact }) {
  const base = baked.children.find((m) => m.isMesh && !m.material.map && m.geometry.attributes.position.count < 80 && new THREE.Box3().setFromObject(m).min.y <= box.min.y + 0.01);
  const b = base ? new THREE.Box3().setFromObject(base) : box, c = b.getCenter(new THREE.Vector3()), y = b.min.y, BLACK = 0x111214;
  baked.visible = true;
  // (its contact shadow goes too: drawn for the old base's footprint, it lay as a dark slab under the new legs)
  const blob = (m) => m.material.map && m.geometry.attributes.position.count <= 4;
  for (const m of baked.children) if (m.isMesh) { const gone = m === base || blob(m); m.visible = !gone; m.userData.noCollide = gone; }
  const hub = new THREE.Vector3(c.x - 0.075, y, c.z), parts = [];
  parts.push(paint(new RoundedBoxGeometry(0.026, 0.29, 0.075, 1, 0.01).rotateZ(0.06).translate(hub.x - 0.01, y + 0.15, hub.z), BLACK));   // the neck
  contact(hub.x, y, hub.z, 0.036, 0.046);
  parts.push(paint(new RoundedBoxGeometry(0.07, 0.016, 0.09, 1, 0.007).translate(hub.x, y + 0.008, hub.z), BLACK));
  for (const s of [-1, 1]) {
    const end = new THREE.Vector3(hub.x + 0.19, y, hub.z + s * 0.43), d = end.clone().sub(hub), len = d.length();
    parts.push(paint(new RoundedBoxGeometry(len, 0.013, 0.036, 1, 0.006).rotateY(-Math.atan2(d.z, d.x)).translate((hub.x + end.x) / 2, y + 0.0065, (hub.z + end.z) / 2), BLACK));
    contact((hub.x + end.x) / 2, y, (hub.z + end.z) / 2, len / 2, 0.021, Math.atan2(d.z, d.x));
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.45, metalness: 0.35 })));
  // A DJ's backup stick between the monitor feet, with a tape label and a lanyard.
  const usb = [
    paint(new RoundedBoxGeometry(0.018, 0.006, 0.038, 1, 0.002).translate(0, 0.003, 0), 0x243437),
    paint(new RoundedBoxGeometry(0.012, 0.0045, 0.013, 1, 0.0006).translate(0, 0.003, 0.025), 0xacaeae),
    paint(new THREE.BoxGeometry(0.014, 0.0004, 0.023).translate(0, 0.0061, -0.001), 0xd3c49e),
    paint(new THREE.TorusGeometry(0.007, 0.0009, 4, 14).scale(0.7, 1.4, 1).rotateX(-Math.PI / 2).translate(0, 0.001, -0.027), 0x3c3430),
  ];
  for (const side of [-1, 1]) usb.push(paint(new THREE.BoxGeometry(0.002, 0.0003, 0.002).translate(side * 0.003, 0.00525, 0.026), 0x333536));
  // Block lettering faces the front of the desk (+x).
  const ink = ['10101110111', '11100010101', '10101110101', '10101000101', '10101110111'];
  ink.forEach((line, i) => [...line].forEach((bit, j) => {
    if (bit === '1') usb.push(paint(new THREE.PlaneGeometry(0.0018, 0.0018).rotateX(-Math.PI / 2).translate((i - 2) * 0.0018, 0.0064, (5 - j) * 0.0018 - 0.001), 0x32322c));
  }));
  const stick = keepsake(g, 'M2O backup USB', usb);
  stick.position.set(hub.x + 0.114, y, hub.z + 0.115);
  stick.rotation.y = -0.34;
  return g;
}

// The keyboard corner, after Chan's desk: a tan leather mat; a 75% keyboard in a black case (grey-blue keys, lighter
// grey modifiers, a red Esc and Enter, a knob top right) with a coiled cable off its back toward a Snowball mic on its
// tripod; a black mouse with the alien head on it. Rows run along z (Esc at +z, the left), the front is +x.
// Two draws: matte, and the mic's and the knob's metal.
function buildKeyboard(box, { baked }) {
  const kb = baked.children.find((m) => m.isMesh && m.material.map && m.geometry.attributes.position.count < 30 && new THREE.Box3().setFromObject(m).max.y > box.min.y + 0.01);
  const kbox = kb ? new THREE.Box3().setFromObject(kb) : box, k = kbox.getCenter(new THREE.Vector3()), y = box.min.y;
  const matte = [], metal = [];
  matte.push(paint(new RoundedBoxGeometry(0.3, 0.003, 0.72, 1, 0.001).translate(k.x + 0.015, y + 0.0015, k.z - 0.05), 0x9a6238));   // the mat
  const top = y + 0.003, KX = 0.15, KZ = 0.335;
  matte.push(paint(new RoundedBoxGeometry(KX, 0.024, KZ, 1, 0.006).translate(k.x, top + 0.012, k.z), 0x1a1b1e));
  // the keys: rows of [width in units, colour]; a negative width is a gap
  const A = 0x3c414c, M = 0x6c7586, RED = 0xd8353b, U = 0.0193;
  const row = (spec) => spec.flatMap(([n, w, col]) => Array.from({ length: n }, () => [w, col]));
  const ROWS = [
    row([[1, 1, RED], [1, -0.25], [4, 1, M], [1, -0.25], [4, 1, A], [1, -0.25], [4, 1, M], [1, -0.25], [1, 1, M]]),
    row([[13, 1, A], [1, 2, M], [1, 1, M]]),
    row([[1, 1.5, M], [12, 1, A], [1, 1.5, A], [1, 1, M]]),
    row([[1, 1.75, M], [11, 1, A], [1, 2.25, RED], [1, 1, M]]),
    row([[1, 2.25, M], [10, 1, A], [1, 1.75, M], [1, 1, M], [1, 1, M]]),
    row([[3, 1.25, M], [1, 6.25, A], [3, 1, M], [3, 1, M]]),
  ];
  // Remember each cap's run of vertices in the merged matte mesh, including wide keys.
  const caps = [];
  ROWS.forEach((keys, r) => {
    const kx = k.x - 0.052 + r * U;
    let at = 0;
    for (const [w, col] of keys) {
      if (w > 0) {
        const cap = new THREE.CylinderGeometry(0.0062 * Math.SQRT2, 0.0085 * Math.SQRT2, 0.009, 4).rotateY(Math.PI / 4).scale(1, 1, (w * U - 0.0025) / 0.017);
        const z = k.z + KZ / 2 - 0.016 - (at + w / 2) * U;
        caps.push({ x: kx, z, halfWidth: w * U / 2, part: matte.length });
        matte.push(paint(cap.translate(kx, top + 0.026, z), col));
      }
      at += Math.abs(w);
    }
  });
  metal.push(paint(new THREE.CylinderGeometry(0.0085, 0.0085, 0.013, 14).translate(k.x - 0.052, top + 0.028, k.z + KZ / 2 - 0.016 - 15.5 * U), 0x8d9096));   // the knob
  // the coiled cable from the back left to the mic, then plain behind it
  const from = new THREE.Vector3(k.x - KX / 2, top + 0.012, k.z + 0.09), mic = new THREE.Vector3(kbox.min.x - 0.16, y, k.z - 0.035);
  const to = new THREE.Vector3(mic.x + 0.075, y + 0.008, mic.z + 0.03), axis = to.clone().sub(from), side = new THREE.Vector3(0, 1, 0).cross(axis).normalize();
  const up = axis.clone().cross(side).normalize().negate();
  class Coil extends THREE.Curve {
    getPoint(t, out = new THREE.Vector3()) {
      const a = t * Math.PI * 2 * 15;
      return out.copy(from).addScaledVector(axis, t).addScaledVector(side, Math.cos(a) * 0.0065).addScaledVector(up, Math.sin(a) * 0.0065);
    }
  }
  matte.push(paint(new THREE.TubeGeometry(new Coil(), 90, 0.0022, 3), 0x0d0d0e));
  matte.push(paint(rod(to, new THREE.Vector3(mic.x - 0.05, y + 0.003, mic.z + 0.06), 0.0022, 4), 0x0d0d0e));
  // the Snowball: a tripod, a short post, a ring holding the ball, the ball's grille and its badge
  const hub = new THREE.Vector3(mic.x, y + 0.09, mic.z);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    matte.push(paint(rod(hub, new THREE.Vector3(mic.x + Math.cos(a) * 0.075, y + 0.004, mic.z + Math.sin(a) * 0.075), 0.0035, 5), 0x16171a));
  }
  matte.push(paint(rod(hub, new THREE.Vector3(mic.x, y + 0.145, mic.z), 0.006, 8), 0x1d1e21));
  const ball = new THREE.Vector3(mic.x, y + 0.2, mic.z);
  metal.push(shade(paint(new THREE.SphereGeometry(0.053, 14, 10).translate(ball.x, ball.y, ball.z), 0x45484e), (px, py) => 0.75 + 0.25 * Math.abs(Math.sin((py - ball.y) * 260))));
  metal.push(paint(new THREE.TorusGeometry(0.057, 0.0045, 4, 18).rotateY(Math.PI / 2).translate(ball.x, ball.y, ball.z), 0x9a9da3));
  metal.push(paint(new THREE.CircleGeometry(0.022, 14).scale(1, 0.6, 1).rotateY(Math.PI / 2).translate(ball.x + 0.0535, ball.y + 0.012, ball.z), 0x1a1a1c));
  // the mouse: a long low dome on the right (-z), its scroll wheel and the alien head
  const ms = baked.children.find((m) => m.isMesh && !m.material.map && m.geometry.attributes.position.count > 100);
  const mc = ms ? new THREE.Box3().setFromObject(ms).getCenter(new THREE.Vector3()) : new THREE.Vector3(k.x, y, k.z - 0.3);
  matte.push(paint(new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.062, 0.036, 0.034).translate(mc.x + 0.005, top, mc.z), 0x17181b));
  matte.push(paint(new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, 8).rotateX(Math.PI / 2).translate(mc.x - 0.03, top + 0.03, mc.z), 0x050506));
  matte.push(paint(new THREE.CircleGeometry(0.008, 10).scale(1, 1, 0.8).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(mc.x + 0.03, top + 0.0335, mc.z), 0x8e949c));
  const g = new THREE.Group();
  let count = 0;
  const starts = matte.map((p) => { const start = count; count += p.index?.count ?? p.attributes.position.count; return start; });
  const marks = new Float32Array(count * 2);
  caps.forEach(({ part }, i) => {
    for (let j = starts[part]; j < starts[part + 1]; j++) marks[2 * j + 1] = i + 2;
  });
  const keyboard = new THREE.Mesh(merge(matte), std({ roughness: 0.6 }));
  keyboard.geometry.setAttribute('ambient', new THREE.BufferAttribute(marks, 2));
  keyboard.userData.keyboard = { caps, pitch: U, height: top + 0.0305 };
  g.add(keyboard, new THREE.Mesh(merge(metal), std({ roughness: 0.35, metalness: 0.7 })));
  return g;
}
// The bottle sterilizer on the bathroom rack (act 2): a white base with its controls on the room side (+x: a dial,
// two buttons, a lit dot), a frosted chamber with three bottles standing in it, and the blue see-through lid
// with a carry handle. Two draws: the opaque parts and the see-through ones.
function buildSterilizer(box) {
  const { min, max } = box, cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2, y0 = min.y, W = max.x - min.x - 0.004, D = max.z - min.z - 0.004;
  const lathe = (pts, seg = 16) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const solid = [
    paint(new RoundedBoxGeometry(W, 0.085, D, 2, 0.03).translate(cx, y0 + 0.0425, cz), 0xe8e8e4),
    paint(new RoundedBoxGeometry(W - 0.02, 0.012, D - 0.02, 1, 0.005).translate(cx, y0 + 0.088, cz), 0xc9ccce),               // the heating plate's rim
    paint(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 16).rotateZ(Math.PI / 2).translate(max.x + 0.004, y0 + 0.045, cz - 0.03), 0xb9bdc1),   // dial
    paint(new THREE.BoxGeometry(0.004, 0.004, 0.012).translate(max.x + 0.011, y0 + 0.056, cz - 0.03), 0x55595e),
    paint(new THREE.SphereGeometry(0.004, 8, 4).translate(max.x - 0.002, y0 + 0.06, cz + 0.045), 0x6fd08c),                    // lit dot
  ];
  for (const dz of [0.02, 0.045]) solid.push(paint(new RoundedBoxGeometry(0.006, 0.012, 0.018, 1, 0.003).translate(max.x - 0.001, y0 + 0.035, cz + dz), 0xd3d6d8));
  // three bottles in the chamber: body, collar, teat
  for (const [dx, dz] of [[-0.055, -0.05], [0.04, -0.045], [-0.01, 0.055]]) {
    const bx = cx + dx, bz = cz + dz, b0 = y0 + 0.094;
    solid.push(paint(lathe([[0, 0], [0.026, 0], [0.03, 0.01], [0.03, 0.1], [0.026, 0.12], [0, 0.12]]).translate(bx, b0, bz), 0xf4f1ea));
    solid.push(paint(new THREE.CylinderGeometry(0.024, 0.026, 0.022, 16).translate(bx, b0 + 0.131, bz), 0x7fb0d8));
    solid.push(paint(lathe([[0, 0], [0.012, 0], [0.01, 0.015], [0.006, 0.03], [0, 0.034]], 10).translate(bx, b0 + 0.142, bz), 0xe6c79a));
  }
  const clear = [
    paint(new RoundedBoxGeometry(W - 0.01, 0.19, D - 0.01, 2, 0.025).translate(cx, y0 + 0.09 + 0.095, cz), 0xf2f4f5),       // frosted chamber
    paint(new RoundedBoxGeometry(W - 0.014, 0.07, D - 0.014, 3, 0.03).translate(cx, y0 + 0.28 + 0.035, cz), 0x80a8ce),     // lid
    paint(new THREE.TorusGeometry(0.04, 0.007, 6, 16, Math.PI).translate(cx, y0 + 0.35, cz), 0x6d95bd),                     // handle
  ];
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(solid), std({ roughness: 0.35 })));
  const glass = new THREE.Mesh(merge(clear), std({ roughness: 0.2, transparent: true, opacity: 0.5, depthWrite: false }));
  glass.renderOrder = 1;
  g.add(glass);
  return g;
}

// The nursery humidifier on the dresser top (act 3): a cool-mist tower: a white base with a lit dial on its front
// (-z, the room) and a soft blue ring, a see-through tank showing its water a little over half full, a white
// shoulder up to the mist cap. The cap and the jars beside it are the baked piece's own (one painted mesh), kept
// where they are. Two draws: the opaque parts and the tank.
function buildHumidifier(box, { baked }) {
  // the humidifier is the baked body: the untextured mesh painted one colour (the jars and its top cap are a painted mesh)
  const bodyMesh = baked.children.find((c) => c.isMesh && !c.material.map && !c.geometry.attributes.color);
  const body = bodyMesh ? { c: bodyMesh, b: new THREE.Box3().setFromObject(bodyMesh) } : { b: box };
  const { min, max } = body.b, cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2, y0 = min.y, H = max.y - min.y, R = Math.min(max.x - min.x, max.z - min.z) / 2;
  const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const solid = [
    paint(lathe([[0, 0], [R * 0.96, 0], [R, 0.01], [R, 0.07], [R * 0.97, 0.075], [0, 0.075]]).translate(cx, y0, cz), 0xeeeeea),                           // base
    paint(new THREE.TorusGeometry(R * 0.98, 0.003, 4, 28).rotateX(Math.PI / 2).translate(cx, y0 + 0.02, cz), 0x8fc8e8),                                  // blue ring
    paint(new THREE.CylinderGeometry(0.02, 0.02, 0.01, 18).rotateX(Math.PI / 2).translate(cx, y0 + 0.042, min.z + R - R * 0.98 - 0.003), 0xc5c9cc),      // dial
    paint(new THREE.SphereGeometry(0.0035, 8, 4).translate(cx + 0.035, y0 + 0.05, min.z + R - R * 0.96 - 0.002), 0x7fd6ff),                             // lit dot
    paint(new THREE.CylinderGeometry(R * 0.86, R * 0.82, H * 0.5 * 0.55, 28).translate(cx, y0 + 0.075 + H * 0.5 * 0.55 / 2, cz), 0xb8d8e6),               // the water, seen through the tank
    paint(lathe([[R * 0.95, 0], [R * 0.95, 0.02], [R * 0.75, 0.045], [R * 0.32, 0.055], [0, 0.055]]).translate(cx, max.y - 0.055, cz), 0xf2f2ee),          // shoulder
  ];
  const tank = paint(new THREE.CylinderGeometry(R * 0.95, R * 0.95, H - 0.075 - 0.055, 28, 1, true).translate(cx, y0 + 0.075 + (H - 0.13) / 2, cz), 0xd6eaf2);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(solid), std({ roughness: 0.4 })));
  const glass = new THREE.Mesh(tank, std({ roughness: 0.15, transparent: true, opacity: 0.4, depthWrite: false }));
  glass.renderOrder = 1;
  g.add(glass);
  // the cap and the jars stay the baked piece's own (shown again, with only the humidifier body hidden)
  baked.visible = true;
  for (const c of baked.children) if (c.isMesh) { const keep = c !== body.c && !c.material.map; c.visible = keep; c.userData.noCollide = !keep; }
  // the two little jars beside it (a pink and a white cylinder, Chan: "they look like nothing") share the cap's mesh: out
  const cap = baked.children.find((c) => c.isMesh && c !== body.c && !c.material.map);
  if (cap) cutTris(cap, (p) => Math.hypot(p.x - cx, p.z - cz) > R * 1.1);
  return g;
}

// Show the baked piece again with only some of its parts hidden (and those not solid): the light bake maps
// the rest by name, and stories and sounds that look the piece up by name still find it
function keepBaked(baked, hide) {
  baked.visible = true;
  for (const c of baked.children) if (c.isMesh) { const off = hide(c); c.visible = c.visible && !off; c.userData.noCollide = off; }   // (a stage's own hide stays hidden)
}
const part = (baked, n) => baked.children.find((c) => c.name === `${baked.name}_${n}`);
// a rod from a to b that narrows from ra (at a) to rb (at b)
const taper = (a, b, ra, rb, seg = 12) => {
  const d = new THREE.Vector3().subVectors(b, a), g = new THREE.CylinderGeometry(rb, ra, d.length(), seg);
  return g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize())).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);

// The glass coffee table, after Chan's photos (a West Elm Marcio): a rounded glass top square to the base, its
// edge green, on a walnut base. Each side frame is one long beam from a foot at the left end up to the glass at
// the right, a board rising from the beam to the glass at the left (the V), and a leg down from the beam to a
// foot at the right; between the frames a V-shaped magazine trough. Wood takes the room's walnut veneer, its
// grain along each piece. The baked card and pen stay on the glass; the baked top, frame, shelf and stray balls
// go, and the book stack moves from the old lower shelf onto the glass's left end (the trough can't hold it).
// One draw for the wood, one for the glass. Top at the baked height, so the vent landing is unchanged.
function buildCoffeeTable(box, { baked, contact }) {
  const tb = new THREE.Box3().setFromObject(part(baked, 1));
  const cx = (tb.min.x + tb.max.x) / 2, cz = (tb.min.z + tb.max.z) / 2, TOP = tb.max.y, GT = 0.012, TY = TOP - GT;   // glass top, thickness, underside
  const GL = 1.3, GW = 0.78, GR = 0.12, ZS = 0.3, T = 0.038, B = 0.004;   // glass size and corner; frames at ±ZS, T thick; bevel
  const S = 1 / 0.9, TINT = 0xd0b4a0;   // one veneer picture per 90 cm; the tint darkens it to the photos' walnut
  // the veneer's grain along dir (x, y): u along it, v across it and through z
  const grainUV = (geo, dx, dy) => {
    const l = Math.hypot(dx, dy), ux = dx / l, uy = dy / l, p = geo.attributes.position, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); uv[i * 2] = (x * ux + y * uy) * S; uv[i * 2 + 1] = (y * ux - x * uy + z) * S; }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return paint(geo, TINT);
  };
  const wood = [];
  // a flat piece of a side frame: its outline (x from the middle, y from the floor) cut square to the floor and the
  // glass, extruded T thick with softened edges, grain along (dx, dy)
  const plank = (pts, z, dx, dy) => {
    const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(cx + x, Math.min(Math.max(y, B), TY - B))));
    const g = new THREE.ExtrudeGeometry(sh, { depth: T - 2 * B, bevelEnabled: true, bevelThickness: B, bevelSize: B, bevelSegments: 2, curveSegments: 1 });
    wood.push(shade(grainUV(g.translate(0, 0, z - (T - 2 * B) / 2), dx, dy), (x, y) => 0.7 + 0.3 * smooth(0, 0.012, y)));
  };
  // the beam's top edge: y = Y0 + (x + 0.62) * K
  const K = 0.385, Y0 = 0.055, beamTop = (x) => Y0 + (x + 0.62) * K;
  for (const sz of [-1, 1]) {
    const z = cz + sz * ZS;
    contact(cx - 0.62, 0, z, 0.024, T / 2);
    contact(cx + 0.5975, 0, z, 0.031, T / 2);
    plank([[-0.64, 0], [-0.6, 0], [-0.6 + TY / 0.386, TY], [-0.62 + (TY - Y0) / K, TY], [-0.62, Y0]], z, 1, K);   // the long beam, foot to glass
    plank([[-0.585, TY], [-0.5, TY], [-0.26, beamTop(-0.26) - 0.025], [-0.34, beamTop(-0.34) - 0.025]], z, 0.24, -0.29);   // the V's left board edge
    plank([[0.18, 0.36], [0.28, 0.36], [0.625, 0], [0.57, 0]], z, 0.39, -0.36);   // the leg at the right (its foot clear of act 4's vent grille)
  }
  // the trough: two boards between the frames meeting in a crease, the long one on the beams, the short one up to
  // the glass at the left; each board's top surface is on its line, the board under it
  const lift = 0.012, C = new THREE.Vector2(-0.2765, beamTop(-0.2765) - lift);   // the crease (where the two lines meet)
  const board = (a, b, inward) => {
    const d = new THREE.Vector2().subVectors(b, a), len = d.length() + 0.012, ang = Math.atan2(d.y, d.x), BT = 0.014;
    const n = new THREE.Vector2(-d.y, d.x).normalize().multiplyScalar(inward ? 1 : -1);   // into the trough
    const m = new THREE.Vector2().addVectors(a, b).multiplyScalar(0.5).addScaledVector(n, -BT / 2);
    const g = new RoundedBoxGeometry(len, BT, 2 * ZS - T, 2, 0.004).rotateZ(ang).translate(cx + m.x, m.y, cz);
    wood.push(grainUV(g, d.x, d.y));
  };
  board(C, new THREE.Vector2(0.4, beamTop(0.4) - lift), true);
  board(C, new THREE.Vector2(-0.512, TY - 0.002), false);
  // the glass: a rounded slab square to the base; faint on its faces, green through its edge (vertex alpha)
  const sh = new THREE.Shape(), hx = GL / 2, hz = GW / 2;
  sh.moveTo(-hx + GR, -hz); sh.lineTo(hx - GR, -hz); sh.quadraticCurveTo(hx, -hz, hx, -hz + GR); sh.lineTo(hx, hz - GR); sh.quadraticCurveTo(hx, hz, hx - GR, hz);
  sh.lineTo(-hx + GR, hz); sh.quadraticCurveTo(-hx, hz, -hx, hz - GR); sh.lineTo(-hx, -hz + GR); sh.quadraticCurveTo(-hx, -hz, -hx + GR, -hz);
  const gb = 0.002, glass = new THREE.ExtrudeGeometry(sh, { depth: GT - 2 * gb, bevelEnabled: true, bevelThickness: gb, bevelSize: gb, bevelSegments: 1, curveSegments: 10 });
  const face = new THREE.Color(0x9fcabe), edge = new THREE.Color(0x3f9a78), rgba = new Float32Array(glass.attributes.position.count * 4);
  for (const { start, count, materialIndex } of glass.groups) for (let i = start; i < start + count; i++) {
    const c = materialIndex === 0 ? face : edge; rgba.set([c.r, c.g, c.b, materialIndex === 0 ? 0.22 : 0.85], i * 4);
  }
  glass.setAttribute('color', new THREE.BufferAttribute(rgba, 4)); glass.clearGroups();
  glass.rotateX(-Math.PI / 2).translate(cx, TY + gb, cz);
  const g = new THREE.Group();
  const map = part(baked, 6).material.map?.clone();   // the room's walnut veneer (surfaces.js gave the old frame it)
  if (map) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1, 1); map.offset.set(0, 0); map.rotation = 0; map.needsUpdate = true; }
  const woodMat = std({ map, roughness: 0.5 });   // (no fine grain over it: on the veneer it reads as scratches)
  g.add(new THREE.Mesh(merge(wood), woodMat));
  g.add(new THREE.Mesh(glass, std({ transparent: true, roughness: 0.05, depthWrite: false })));
  keepBaked(baked, (c) => c !== part(baked, 3) && c !== part(baked, 4));   // the pen and card stay on the glass
  // the book stack, turned a quarter and laid on the glass's left end
  g.userData.carry = { name: 'Book_stack', place: (books) => {
    const bb = new THREE.Box3().setFromObject(books), c = bb.getCenter(new THREE.Vector3());
    books.applyMatrix4(new THREE.Matrix4().makeTranslation(cx - 0.33, TOP - bb.min.y, cz).multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 + 0.08)).multiply(new THREE.Matrix4().makeTranslation(-c.x, 0, -c.z)));
    books.updateMatrixWorld(true);
  } };
  return g;
}

// The play gym's hanging toys, after the real one: a grey elephant with striped ears, an orange lion with a
// brown mane, a cream giraffe with brown spots and a black-and-white leaf card, each on a short chain of white
// plastic rings from the arches. Still, like everything in the baby corner. The baked mat and arches stay; its
// flat slab on the mat and the hanging eggs go.
function buildPlayGym(box, { baked }) {
  const tops = boxesOrCaps(part(baked, 5));   // where the baked strings met the arches
  const parts = [];
  const ball = (r, sx, sy, sz, x, y, z, col) => paint(new THREE.SphereGeometry(r, 8, 6).scale(sx, sy, sz).translate(x, y, z), col);
  const leg = (x, y, z, r, h, col) => paint(new THREE.CylinderGeometry(r, r * 0.9, h, 6).translate(x, y - h / 2, z), col);
  const toys = [
    (x, y, z) => {   // elephant: body, head, trunk curling down, big striped ears, four stubby legs
      const G = 0x7d8086;
      parts.push(ball(0.026, 1.25, 0.9, 0.95, x, y, z, G), ball(0.018, 1, 1, 1, x + 0.03, y + 0.012, z, G));
      parts.push(paint(taper(V(x + 0.045, y + 0.008, z), V(x + 0.054, y - 0.02, z), 0.007, 0.005, 8), G));
      for (const s of [-1, 1]) parts.push(shade(paint(new THREE.CylinderGeometry(0.016, 0.016, 0.004, 10).rotateX(Math.PI / 2).scale(0.8, 1.15, 1).translate(x + 0.024, y + 0.014, z + s * 0.018), 0xe8e6e1),
        (px, py) => (Math.sin(py * 420) > 0 ? 0.45 : 1)));
      for (const [dx, dz] of [[-0.018, -0.012], [-0.018, 0.012], [0.014, -0.012], [0.014, 0.012]]) parts.push(leg(x + dx, y - 0.014, z + dz, 0.0065, 0.016, G));
    },
    (x, y, z) => {   // lion: body, head in a shaggy brown mane, round ears, a tufted tail
      const O = 0xd9822b;
      parts.push(ball(0.025, 1.25, 0.85, 0.9, x, y, z, O));
      parts.push(shade(ball(0.024, 1, 1, 0.55, x + 0.03, y + 0.016, z, 0x6b3a1a), (px, py, pz) => 0.8 + 0.2 * Math.sin(Math.atan2(py - y, pz - z) * 9)));
      parts.push(ball(0.015, 0.9, 1, 1, x + 0.042, y + 0.016, z, O));
      for (const s of [-1, 1]) parts.push(ball(0.005, 1, 1, 0.6, x + 0.036, y + 0.036, z + s * 0.012, O));
      for (const [dx, dz] of [[-0.018, -0.011], [-0.018, 0.011], [0.014, -0.011], [0.014, 0.011]]) parts.push(leg(x + dx, y - 0.013, z + dz, 0.006, 0.016, O));
      parts.push(paint(taper(V(x - 0.03, y + 0.004, z), V(x - 0.046, y - 0.012, z), 0.003, 0.0025, 6), O), ball(0.006, 1, 1, 1, x - 0.047, y - 0.014, z, 0x6b3a1a));
    },
    (x, y, z) => {   // giraffe: spotted body, long neck, small head with ossicones, four thin legs
      const C = 0xe9dcbf, spots = (geo) => shade(geo, (px, py, pz) => (Math.sin(px * 260) * Math.sin(py * 250 + 1) * Math.sin(pz * 240 + 2) > 0.18 ? 0.5 : 1));
      parts.push(spots(ball(0.022, 1.3, 0.85, 0.85, x, y, z, C)));
      parts.push(spots(paint(taper(V(x + 0.02, y + 0.01, z), V(x + 0.03, y + 0.05, z), 0.009, 0.006, 8), C)));
      parts.push(ball(0.011, 1.4, 0.9, 0.9, x + 0.036, y + 0.054, z, C));
      for (const s of [-1, 1]) parts.push(paint(new THREE.CylinderGeometry(0.0018, 0.0018, 0.01, 5).translate(x + 0.03, y + 0.066, z + s * 0.004), 0x6b4a2a));
      for (const [dx, dz] of [[-0.018, -0.01], [-0.018, 0.01], [0.016, -0.01], [0.016, 0.01]]) parts.push(leg(x + dx, y - 0.012, z + dz, 0.0045, 0.026, C));
    },
    (x, y, z) => {   // the leaf card: black with white veins, hanging edge-on
      parts.push(paint(new THREE.SphereGeometry(0.03, 12, 6).scale(0.75, 1.3, 0.08).rotateY(0.6).translate(x, y, z), 0x141414));
      for (const s of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.0015, 0.06, 0.0034).rotateY(0.6).translate(x, y, z).translate(s * 0.0001, 0, 0), 0xf2f2f2));
      for (let i = -2; i <= 2; i++) parts.push(paint(new THREE.BoxGeometry(0.03 - Math.abs(i) * 0.005, 0.0012, 0.0034).rotateZ(0.5).rotateY(0.6).translate(x, y + i * 0.01 + 0.004, z), 0xf2f2f2));
    },
  ];
  tops.forEach((t, i) => {
    // two white links down from the arch, then the toy
    for (let j = 0; j < 2; j++) parts.push(paint(new THREE.TorusGeometry(0.009, 0.0022, 4, 10).rotateY(j * Math.PI / 2 + i).translate(t.x, t.y - 0.008 - j * 0.015, t.z), 0xf4f2ee));
    toys[i % toys.length](t.x, t.y - 0.07, t.z);
  });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.92 })));
  keepBaked(baked, (c) => c === part(baked, 2) || c === part(baked, 5) || c === part(baked, 6));
  return g;
}
// the top of each separate piece of a mesh (here the baked toy strings), sorted for a stable order
function boxesOrCaps(mesh) {
  mesh.updateWorldMatrix(true, false);
  const p = mesh.geometry.attributes.position, v = new THREE.Vector3(), tops = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
    let t = tops.find((q) => Math.hypot(q.x - v.x, q.z - v.z) < 0.02);
    if (!t) tops.push((t = v.clone())); else if (v.y > t.y) t.y = v.y;
  }
  return tops.sort((a, b) => a.x - b.x || a.z - b.z);
}

// The game console lying in the media console: two white shells round a black core, a light line along its
// front edge, a slot, ports and a power button on the front, vents along the back. The front faces -z.
function buildGameConsole(box, { baked }) {
  const { min, max } = box, cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2, y0 = min.y, W = max.x - min.x - 0.03, D = max.z - min.z - 0.03, H = max.y - min.y;
  const white = [], black = [], glow = [];
  black.push(paint(new RoundedBoxGeometry(W - 0.04, H * 0.5, D - 0.02, 1, 0.008).translate(cx, y0 + H * 0.5, cz), 0x111214));
  // shells: thin, with rounded rims, flaring past the core at the front and back
  for (const [y, t] of [[y0 + H * 0.16, H * 0.3], [y0 + H * 0.84, H * 0.3]])
    white.push(shade(paint(new RoundedBoxGeometry(W, t, D, 2, t * 0.48).translate(cx, y, cz), 0xf1f1ef), (x) => 0.94 + 0.06 * smooth(-W / 2, W / 2, x - cx)));
  for (let i = 0; i < 14; i++) black.push(paint(new THREE.BoxGeometry(0.004, H * 0.3, 0.006).translate(cx - W * 0.4 + i * W * 0.8 / 13, y0 + H * 0.5, max.z - 0.016), 0x050506));   // back vents
  black.push(paint(new THREE.BoxGeometry(W * 0.36, 0.004, 0.004).translate(cx - W * 0.12, y0 + H * 0.5, min.z + 0.026), 0x020203));         // the disc slot
  for (const dx of [0.03, 0.045]) black.push(paint(new THREE.BoxGeometry(0.008, 0.0035, 0.003).translate(cx + W * 0.25 + dx, y0 + H * 0.5, min.z + 0.026), 0x2a2c30));   // ports
  white.push(paint(new THREE.CylinderGeometry(0.0035, 0.0035, 0.003, 8).rotateX(Math.PI / 2).translate(cx + W * 0.25, y0 + H * 0.5, min.z + 0.026), 0xd8d8d6));
  glow.push(paint(new THREE.BoxGeometry(W - 0.08, 0.0015, 0.002).translate(cx, y0 + H * 0.5 + 0.009, min.z + 0.024), 0x3a8cff));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge([...white, ...black]), std({ roughness: 0.35 })));
  g.add(new THREE.Mesh(merge(glow), std({ emissive: 0x2f7bff, emissiveIntensity: 1.4, roughness: 0.4 })));
  keepBaked(baked, (c) => !(c.material.map && c.geometry.attributes.position.count < 100));   // only its baked contact shadow stays
  return g;
}

// The media console's lower shelf: a neat stack of game cases with their spines and labels, and a remote,
// in place of the baked shelf's stray blocks. The console itself (the baked doors, frame and shelves) stays.
function buildMediaShelf(box, { baked }) {
  const stack = new THREE.Box3().setFromObject(part(baked, 5)), y0 = stack.min.y, x = (stack.min.x + stack.max.x) / 2, z = (stack.min.z + stack.max.z) / 2;
  const parts = [], cols = [0x1d4fa8, 0x1d4fa8, 0xb32a2a, 0x2a7d3c, 0x1d4fa8, 0x18191c];
  cols.forEach((c, i) => {
    const y = y0 + 0.0075 + i * 0.0145, tw = (i % 2 ? 0.006 : -0.004);
    parts.push(paint(new RoundedBoxGeometry(0.135, 0.014, 0.17, 1, 0.002).rotateY(tw * 2).translate(x + tw, y, z), c));
    parts.push(paint(new THREE.BoxGeometry(0.0015, 0.008, 0.12).rotateY(tw * 2).translate(x + tw - 0.068, y, z + 0.01), 0xf2f2f2));   // spine label
    parts.push(paint(new THREE.BoxGeometry(0.0015, 0.009, 0.022).rotateY(tw * 2).translate(x + tw - 0.068, y, z - 0.068), c === 0x18191c ? 0xd0d0d0 : 0x0c0c0e));   // the spine's logo band
  });
  const blobs = [part(baked, 1), part(baked, 2), part(baked, 3)].map((m) => new THREE.Box3().setFromObject(m)), r = blobs[1];
  const rx = (r.min.x + r.max.x) / 2, rz = (r.min.z + r.max.z) / 2;
  parts.push(paint(new RoundedBoxGeometry(0.045, 0.014, 0.16, 2, 0.006).rotateY(0.25).translate(rx, r.min.y + 0.007, rz), 0x1a1b1e));   // the remote
  for (let i = 0; i < 9; i++) parts.push(paint(new THREE.CylinderGeometry(0.0035, 0.0035, 0.003, 8).translate(-0.011 + (i % 3) * 0.011, 0, -0.03 + Math.floor(i / 3) * 0.014).rotateY(0.25).translate(rx, r.min.y + 0.0145, rz), 0x5a5d63));
  parts.push(paint(new THREE.CylinderGeometry(0.006, 0.006, 0.003, 10).translate(0, 0, -0.06).rotateY(0.25).translate(rx, r.min.y + 0.0145, rz), 0xb02a2a));   // power key
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.4 })));
  keepBaked(baked, (c) => [1, 2, 3, 5].some((n) => c === part(baked, n)));
  return g;
}

// The lighter cup on the media console: a glazed green cup holding four plastic lighters, each with its steel
// hood, flint wheel and fork, leaning a little. Its own box is the cup and lighters together.
function buildLighters(box) {
  const { min, max } = box, cx = (min.x + max.x) / 2, cz = (min.z + max.z) / 2, y0 = min.y, H = max.y - min.y, w = Math.min(max.x - min.x, max.z - min.z);
  const cupH = H * 0.38, parts = [], steel = parts;   // one draw: the hoods are painted steel, not metal
  parts.push(shade(paint(new RoundedBoxGeometry(w, cupH, w, 2, 0.006).translate(cx, y0 + cupH / 2, cz), 0x1f5a3a), (x, y) => 0.8 + 0.2 * smooth(y0, y0 + cupH, y)));
  parts.push(paint(new THREE.BoxGeometry(w - 0.008, 0.002, w - 0.008).translate(cx, y0 + cupH + 0.0005, cz), 0x0b1f14));   // the dark mouth
  const L = H * 0.82, cols = [0x1e8c86, 0xe3b21c, 0xc4263a, 0x1f4fb4];
  cols.forEach((c, i) => {
    const ox = (i % 2 ? 1 : -1) * w * 0.17, oz = (i < 2 ? -1 : 1) * w * 0.16, lean = (i % 2 ? 1 : -1) * 0.08, base = y0 + 0.006;
    const put = (geo) => geo.rotateZ(lean).translate(cx + ox, base, cz + oz);
    parts.push(put(paint(new THREE.CylinderGeometry(0.0085, 0.0085, L - 0.012, 12).scale(1, 1, 0.6).translate(0, (L - 0.012) / 2, 0), c)));
    steel.push(put(paint(new THREE.BoxGeometry(0.0155, 0.008, 0.0105).translate(0, L - 0.008, 0), 0xb9bcc0)));        // the hood
    steel.push(put(paint(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 10).rotateX(Math.PI / 2).translate(0.003, L + 0.002, 0), 0x6d7075)));   // the wheel
    parts.push(put(paint(new THREE.BoxGeometry(0.007, 0.004, 0.006).translate(-0.005, L - 0.001, 0), 0x1a1a1a)));      // the fork
  });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.3 })));
  return g;
}

// The toilet paper roll (a bathroom shell piece, by its node name, in every act): a soft quilted roll on a
// cardboard tube, its loose sheet hanging over the room side with a perforation line, on a chrome holder whose
// arm comes off a round plate on the wall. The roll's axis runs along the wall (z); the wall is at the box's -x side.
function buildToiletPaper(box) {
  const c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), R = Math.min(s.x, s.y) / 2, L = s.z, CORE = R * 0.4;
  const WALL = box.min.x - 0.08;
  const lathe = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg);
  const toZ = (geo) => geo.rotateX(Math.PI / 2).translate(c.x, c.y, c.z);
  const paper = [], chrome = [];
  paper.push(shade(paint(toZ(lathe([[CORE, -L / 2], [R - 0.004, -L / 2], [R - 0.001, -L / 2 + 0.002], [R, -L / 2 + 0.005], [R, L / 2 - 0.005], [R - 0.001, L / 2 - 0.002], [R - 0.004, L / 2], [CORE, L / 2]])), 0xf3f1ec),
    (x, y, z) => 0.95 + 0.05 * Math.sin(Math.atan2(y - c.y, x - c.x) * 36) * Math.sin(z * 380)));                   // the quilting
  paper.push(paint(toZ(lathe([[CORE - 0.002, -L / 2 - 0.001], [CORE, -L / 2 - 0.001], [CORE, L / 2 + 0.001], [CORE - 0.002, L / 2 + 0.001], [CORE - 0.002, -L / 2 - 0.001]], 14)), 0xa9824f));   // cardboard tube
  // the loose sheet: off the top of the roll on the room side, hanging down with a slight curl, a perforation line
  const drop = R * 2.1;
  paper.push(paint(sheet(4, 8, (u, v) => [c.x + R + 0.0015 + 0.006 * Math.sin(v * 2.6) * v, c.y - v * drop, c.z - L / 2 + 0.002 + u * (L - 0.004)]), 0xf3f1ec));
  paper.push(paint(new THREE.BoxGeometry(0.0008, 0.0012, L - 0.006).translate(c.x + R + 0.0035, c.y - drop * 0.55, c.z), 0xc9c6bf));
  // the holder: a round wall plate, an arm out to the roll's far end, an axle through the tube with a cap
  const AZ = c.z + L / 2 + 0.008;
  chrome.push(paint(lathe([[0, 0], [0.024, 0], [0.026, 0.003], [0.025, 0.008], [0.016, 0.012], [0, 0.012]], 16).rotateZ(-Math.PI / 2).translate(WALL, c.y, AZ), 0xd5d8dc));
  chrome.push(paint(rod(V(WALL + 0.01, c.y, AZ), V(c.x, c.y, AZ), 0.006, 8), 0xd5d8dc));
  chrome.push(paint(new THREE.SphereGeometry(0.0075, 8, 6).translate(c.x, c.y, AZ), 0xd5d8dc));
  chrome.push(paint(rod(V(c.x, c.y, AZ), V(c.x, c.y, c.z - L / 2 - 0.004), 0.0055, 8), 0xd5d8dc));
  chrome.push(paint(new THREE.SphereGeometry(0.007, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2).rotateX(-Math.PI / 2).translate(c.x, c.y, c.z - L / 2 - 0.004), 0xd5d8dc));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(paper), std({ roughness: 0.95, side: THREE.DoubleSide })), new THREE.Mesh(merge(chrome), std({ roughness: 0.15, metalness: 1 })));
  return g;
}

// The bathroom's two prints, as one canvas (original stand-ins in the look of Chan's own: the real prints are
// other artists' work): on top, a busy black-line crowd sketch for the acrylic float frame; below, a blue-sky
// pixel scene (clouds, a shark, a sunfish, long red fish, an orange-striped train) for the black poster frame.
function bathroomPrints() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 768;
  const x = cv.getContext('2d');
  let seed = 11;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  // the crowd sketch (0..512 x 0..384)
  x.fillStyle = '#f7f6f2'; x.fillRect(0, 0, 512, 384);
  x.strokeStyle = '#151515'; x.fillStyle = '#151515'; x.lineWidth = 1.6;
  x.strokeRect(24, 22, 464, 340);
  x.strokeRect(80, 34, 250, 34);                                      // the title banner
  for (let i = 0; i < 11; i++) x.fillRect(92 + i * 21, 42, 13 + (i % 3) * 2, 18);
  for (let i = 0; i < 6; i++) { x.beginPath(); x.moveTo(24, 120 + i * 40); x.lineTo(488, 60 + i * 52); x.stroke(); }   // the street
  x.save(); x.beginPath(); x.rect(24, 250, 70, 18); x.clip();         // a striped barrier
  for (let i = -2; i < 12; i++) { x.beginPath(); x.moveTo(24 + i * 9, 268); x.lineTo(34 + i * 9, 250); x.lineTo(39 + i * 9, 250); x.lineTo(29 + i * 9, 268); x.fill(); }
  x.restore(); x.strokeRect(24, 250, 70, 18);
  x.strokeRect(290, 220, 150, 120);                                   // a house with a hatched roof
  x.beginPath(); x.moveTo(280, 222); x.lineTo(320, 180); x.lineTo(450, 180); x.lineTo(452, 222); x.closePath(); x.stroke();
  for (let i = 0; i < 16; i++) { x.beginPath(); x.moveTo(288 + i * 10, 221); x.lineTo(322 + i * 8, 182); x.stroke(); }
  for (let i = 0; i < 3; i++) x.strokeRect(305 + i * 45, 250, 30, 40);
  for (let i = 0; i < 150; i++) {                                     // the crowd: heads, bodies, waving arms
    const px = 34 + rnd() * 444, py = 80 + rnd() * 270;
    if (px > 285 && px < 445 && py > 175) continue;
    const s = 4 + rnd() * 3;
    x.beginPath(); x.arc(px, py, s, 0, Math.PI * 2); x.fillStyle = '#f7f6f2'; x.fill(); x.stroke();
    x.beginPath(); x.moveTo(px, py + s); x.lineTo(px + (rnd() - 0.5) * 4, py + s * 3.2);
    x.moveTo(px - s * 1.3, py + s * (1 + rnd())); x.lineTo(px, py + s * 1.6); x.lineTo(px + s * 1.3, py + s * (1 + rnd() * 1.4));
    x.moveTo(px, py + s * 3.2); x.lineTo(px - s, py + s * 4.4); x.moveTo(px, py + s * 3.2); x.lineTo(px + s, py + s * 4.4); x.stroke();
    if (rnd() < 0.3) { x.fillStyle = '#151515'; x.fillRect(px - s, py - s, s * 2, s * 0.8); }   // dark hair
  }
  x.fillStyle = '#151515';
  for (let i = 0; i < 4; i++) x.fillRect(440, 80 + i * 16, 36, 3);   // a speech balloon's lines
  x.strokeRect(434, 72, 48, 70);
  // the pixel scene (0..288 x 384..768: 48 x 64 cells of 6 px)
  const C = 6, px = (cx, cy, w, h, col) => { x.fillStyle = col; x.fillRect(cx * C, 384 + cy * C, w * C, h * C); };
  for (let r = 0; r < 64; r++) { const t = r / 63; px(0, r, 48, 1, `rgb(${74 + t * 70},${163 + t * 45},${223 + t * 20})`); }
  for (let i = 0; i < 60; i++) { const cx = 22 + Math.floor(rnd() * 24), cy = 10 + Math.floor(rnd() * 40); px(cx, cy, 2 + Math.floor(rnd() * 5), 2 + Math.floor(rnd() * 3), rnd() < 0.8 ? '#f4f6f8' : '#c9d9e6'); }   // clouds
  for (const [gx, gy] of [[3, 4], [3, 13], [3, 22]]) { px(gx, gy, 7, 2, '#efe6d2'); px(gx + 1, gy + 2, 2, 5, '#efe6d2'); px(gx + 4, gy + 2, 2, 3, '#efe6d2'); px(gx + 4, gy + 5, 4, 2, '#efe6d2'); }   // big title blocks
  for (let i = 0; i < 10; i++) px(30 + i * 1.6, 2, 1, 1, '#efe6d2');                                     // the small caption
  px(39, 4, 6, 3, '#efe6d2');
  for (let i = 0; i < 48; i++) px(i, 50 - i * 0.8, 2, 1, '#5d6f80');                                     // the truss, rising to the right
  for (let i = 0; i < 18; i++) px(2 + i, 27 + Math.abs(i - 9) * 0.28, 1, 6 - Math.abs(i - 9) * 0.5, '#5b6a8c');   // the shark
  px(17, 26, 3, 2, '#5b6a8c'); px(8, 24, 2, 3, '#5b6a8c'); px(3, 29, 2, 1, '#e8ecf2');
  for (let i = 0; i < 9; i++) px(36 + i, 26 + Math.abs(i - 4) * 0.6, 1, 9 - Math.abs(i - 4) * 1.2, '#8b98a6');   // the sunfish
  px(39, 23, 2, 3, '#8b98a6'); px(39, 34, 2, 3, '#8b98a6'); px(37, 28, 1, 1, '#222');
  for (const [fy, fx, len] of [[17, 22, 20], [21, 18, 22], [38, 4, 26], [46, 6, 14], [52, 10, 24]]) {   // the long red fish
    px(fx, fy, len, 1, '#e0503a'); px(fx + 2, fy + 1, len - 6, 1, '#c63c2c'); px(fx + len, fy - 1, 2, 3, '#e0503a'); px(fx + 1, fy, 1, 1, '#222');
  }
  px(28, 40, 20, 16, '#b8bcc6'); px(28, 44, 20, 1, '#e8742c'); px(28, 52, 20, 1, '#e8742c');           // the train
  for (let i = 0; i < 4; i++) px(30 + i * 5, 46, 3, 4, '#3d4a5e');
  px(28, 56, 20, 2, '#4c4f5c'); px(0, 58, 48, 6, '#2f6b66'); px(0, 57, 48, 1, '#9aa6b0');              // undercarriage, the ground, the rail
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

// The bathroom wall above the toilet paper, after Chan's photo: on the right (the baked poster's place) a
// portrait poster in a thin black frame with a white mat; on its left, over the towel bar, a landscape print
// between two clear acrylic sheets held off the wall by four steel standoffs. The wall is at the box's -x side.
function buildBathroomArt(box) {
  const WALL = box.min.x, y0 = box.min.y, y1 = box.max.y, z0 = box.min.z, z1 = box.max.z, H = y1 - y0, W = z1 - z0;
  const solid = [], steel = [], art = [];
  const quad = (xw, ya, yb, za, zb, u0, v0, u1, v1) => {   // a picture facing +x (the room), uv by corners
    const g = new THREE.PlaneGeometry(1, 1).rotateY(Math.PI / 2).scale(1, yb - ya, zb - za).translate(xw, (ya + yb) / 2, (za + zb) / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) ? u1 : u0, uv.getY(i) ? v1 : v0);   // turned to face +x, u runs toward -z: the viewer's right
    return g;
  };
  // the poster: frame 15 mm, 20 mm deep; white mat 22 mm; the art (uv: the atlas's lower left 288 x 384)
  const F = 0.015, M = 0.022, FD = 0.02, cz = (z0 + z1) / 2, cy = (y0 + y1) / 2;
  for (const [h, w, dy, dz] of [[F, W, H / 2 - F / 2, 0], [F, W, -H / 2 + F / 2, 0], [H, F, 0, W / 2 - F / 2], [H, F, 0, -W / 2 + F / 2]])
    solid.push(paint(new RoundedBoxGeometry(FD, h, w, 1, 0.002).translate(WALL + FD / 2, cy + dy, cz + dz), 0x121214));
  solid.push(paint(new THREE.BoxGeometry(0.004, H - 2 * F, W - 2 * F).translate(WALL + FD - 0.006, cy, cz), 0xf4f3ef));   // the mat
  art.push(quad(WALL + FD - 0.0035, y0 + F + M, y1 - F - M, z0 + F + M, z1 - F - M, 0, 0, 288 / 512, 0.5));
  // the float frame: 0.45 x 0.345 m, centred 0.1 m to the poster's left (+z), its top 0.18 m under the poster's
  const fw = 0.45, fh = 0.345, fz = z1 + 0.1 + fw / 2, ftop = y1 - 0.18, fy = ftop - fh / 2, GAP = 0.025;
  art.push(quad(WALL + GAP + 0.004, fy - fh / 2 + 0.03, fy + fh / 2 - 0.03, fz - fw / 2 + 0.035, fz + fw / 2 - 0.035, 0, 0.5, 1, 1));
  for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
    const p = [WALL, fy + sy * (fh / 2 - 0.022), fz + sz * (fw / 2 - 0.022)];
    steel.push(paint(new THREE.CylinderGeometry(0.006, 0.006, GAP, 12).rotateZ(Math.PI / 2).translate(p[0] + GAP / 2, p[1], p[2]), 0xc8cbcf));
    steel.push(paint(new THREE.CylinderGeometry(0.0075, 0.0075, 0.008, 14).rotateZ(Math.PI / 2).translate(p[0] + GAP + 0.01, p[1], p[2]), 0xd8dbdf));   // the cap over the front sheet
  }
  const acrylic = new THREE.Mesh(new RoundedBoxGeometry(0.01, fh, fw, 1, 0.002).translate(WALL + GAP + 0.005, fy, fz),
    new THREE.MeshStandardMaterial({ color: 0xe8f2f2, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.22, depthWrite: false }));
  acrylic.renderOrder = 1;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(solid), std({ roughness: 0.5 })), new THREE.Mesh(merge(steel), std({ roughness: 0.25, metalness: 0.9 })),
    new THREE.Mesh(merge(art), new THREE.MeshStandardMaterial({ map: bathroomPrints(), roughness: 0.7 })), acrylic);
  return g;
}

// The towel bar: a brushed-steel bar on two round posts, a black towel and a charcoal one folded over it,
// hanging longer on the room side with soft ripples (the baked one was a flat slab). The wall is at -x.
function buildTowelBar(box, { baked }) {
  const bar = new THREE.Box3().setFromObject(part(baked, 1)), BX = (bar.min.x + bar.max.x) / 2, BY = (bar.min.y + bar.max.y) / 2, R = 0.009;
  const WALL = bar.min.x - 0.04, za = bar.min.z, zb = bar.max.z, steel = [], cloth = [];
  steel.push(paint(rod(V(BX, BY, za + 0.004), V(BX, BY, zb - 0.004), R, 14), 0xb9bdc2));
  for (const z of [za + 0.012, zb - 0.012]) {
    steel.push(paint(rod(V(WALL, BY, z), V(BX, BY, z), 0.009, 14), 0xb9bdc2));
    steel.push(paint(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 20).rotateZ(Math.PI / 2).translate(WALL + 0.006, BY, z), 0xc4c8cc));
  }
  const threads = [];
  const towel = (z0, z1, front, back, col, seedPh) => {
    const T = 0.006, over = (u, v) => {   // v: 0 bottom of the back panel -> over the bar -> 1 bottom of the front panel
      const L = back + Math.PI * (R + T) + front, s = v * L, z = z0 + u * (z1 - z0), rip = 0.004 * Math.sin(u * Math.PI * 5 + seedPh);
      if (s < back) return [BX - R - T - rip * (1 - s / back), BY - back + s, z];
      if (s < back + Math.PI * (R + T)) { const a = (s - back) / (R + T); return [BX - Math.cos(a) * (R + T), BY + Math.sin(a) * (R + T), z]; }
      const d = s - back - Math.PI * (R + T), hem = 0.012 * Math.sin(u * Math.PI * 3 + seedPh) * (d / front) ** 2;
      return [BX + R + T + rip * (d / front) + 0.01 * (d / front) ** 2, BY - d + hem, z];
    };
    cloth.push(shade(paint(sheet(10, 24, over), col), (px, py, pz) => 0.88 + 0.12 * Math.sin(pz * 900 + py * 300)));
    // A loose loop and a short broken thread, rooted at actual vertices of the hem.
    for (const u of [0.2, 0.8]) {
      const [x, y, z] = over(u, 1), end = over(u + 0.1, 1);
      const path = [V(x, y, z), V(x + 0.002, y - 0.009, z + 0.002), V(x, y - 0.017, z + 0.007)];
      if (u === 0.2) path.push(V(...end));
      threads.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(path), 8, 0.0007, 4), 0x777477));
    }
  };
  const mid = (za + zb) / 2;
  towel(mid + 0.008, zb - 0.03, 0.45, 0.3, 0x111114, 0.6);
  towel(za + 0.03, mid - 0.008, 0.4, 0.27, 0x55585e, 2.1);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(steel), std({ roughness: 0.3, metalness: 0.9 })), new THREE.Mesh(merge(cloth), std({ roughness: 1, side: THREE.DoubleSide })));
  keepsake(g, 'Loose towel threads', threads);
  return g;
}

// The kitchen blender, a Vitamix 5200 after Chan's photos: a black base with a sloped glossy front (two rocker switches
// round a speed dial, a silver strip, vent slots under it), a dark collar, a tall clear tapered jar (square-ish, with
// measuring ticks and a pour spout), a black lid with a clear plug, and a black handle on its right side. Drawn at 0.8
// of real size so it fits the counter bay (the baked blender's box); no brand lettering. Two draws: black plastic and the jar.
function buildBlender(box) {
  const S = 0.8, cx = box.max.x - 0.005 - 0.1175 * S, cz = (box.min.z + box.max.z) / 2 + 0.04, y0 = box.min.y;   // pushed to the fridge side: the Kettle Elite's attacks pass the other
  // built in real metres with the front at +x and the handle side at -z, then scaled and turned to face -x
  const BASE_TOP = 0.178, TILT = 0.2;
  const lean = (geo, x, y, z) => geo.rotateZ(TILT).translate(x, y, z);   // the sloped front panel's parts lean back with it
  const rb = (w, h, d, r, x, y, z, hex, seg = 1) => paint(new RoundedBoxGeometry(w, h, d, seg, r).translate(x, y, z), hex);
  const bx = (w, h, d, x, y, z, hex) => paint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex);
  const cyl = (r0, r1, h, x, y, z, hex, seg = 20) => paint(new THREE.CylinderGeometry(r1, r0, h, seg).translate(x, y, z), hex);
  const plastic = [
    rb(0.235, 0.17, 0.2, 0.022, 0, 0.008 + 0.085, 0, 0x17181b, 2),                                     // the base
    paint(lean(new RoundedBoxGeometry(0.006, 0.085, 0.176, 1, 0.002), 0.1175, 0.128, 0), 0x0b0c0e),  // glossy sloped front panel
    paint(lean(new THREE.BoxGeometry(0.004, 0.0016, 0.15), 0.1215, 0.097, 0), 0xb9bcc1),             // its brushed silver strip
    paint(new THREE.TorusGeometry(0.003, 0.001, 5, 12).translate(0.1212, 0.077, 0.058), 0xc8cbd0),   // a plain mark (no lettering)
    cyl(0.011, 0.011, 0.008, 0.08, 0.004, 0.07, 0x070708, 10), cyl(0.011, 0.011, 0.008, 0.08, 0.004, -0.07, 0x070708, 10),
    cyl(0.011, 0.011, 0.008, -0.08, 0.004, 0.07, 0x070708, 10), cyl(0.011, 0.011, 0.008, -0.08, 0.004, -0.07, 0x070708, 10),
    bx(0.004, 0.044, 0.15, 0.1178, 0.04, 0, 0x050506),                                              // the vent recess low on the front
    bx(0.005, 0.004, 0.15, 0.1182, 0.052, 0, 0x1b1c20), bx(0.005, 0.004, 0.15, 0.1182, 0.04, 0, 0x1b1c20), bx(0.005, 0.004, 0.15, 0.1182, 0.028, 0, 0x1b1c20),
    paint(lean(new THREE.CylinderGeometry(0.019, 0.019, 0.014, 22).rotateZ(Math.PI / 2), 0.1255, 0.128, 0), 0x101113),   // speed dial
    paint(lean(new THREE.TorusGeometry(0.027, 0.0009, 4, 28, Math.PI * 1.5).rotateY(Math.PI / 2).rotateX(Math.PI * 0.75), 0.1228, 0.128, 0), 0x70747a),
    paint(lean(new THREE.BoxGeometry(0.003, 0.012, 0.0035), 0.1335, 0.137, 0), 0xeeeeee),            // its pointer
    cyl(0.088, 0.088, 0.008, 0, BASE_TOP + 0.004, 0, 0x1c1d20, 28),                                  // the pad the jar stands on
    cyl(0.066, 0.06, 0.055, 0, BASE_TOP + 0.0345, 0, 0x37383d, 24),                                  // the jar's dark collar
    cyl(0.012, 0.012, 0.02, 0, 0.255, 0, 0x2a2b2f, 10),                                              // blade hub inside the jar
    bx(0.07, 0.0012, 0.013, 0, 0.266, 0, 0xc4c9cd), paint(new THREE.BoxGeometry(0.07, 0.0012, 0.013).rotateY(Math.PI / 2).translate(0, 0.262, 0), 0xc4c9cd),
    rb(0.152, 0.03, 0.168, 0.012, 0, 0.46, 0, 0x1b1c1f),                                             // the lid
    cyl(0.03, 0.026, 0.012, 0, 0.481, 0, 0xc9cfd1, 18),                                              // its clear plug
    paint(new THREE.BoxGeometry(0.04, 0.012, 0.03).rotateZ(-0.15).translate(0.082, 0.452, 0.062), 0x1b1c1f),   // pour spout, to the left from the front
    bx(0.03, 0.012, 0.03, 0, 0.465, -0.088, 0x242529),                                               // the lid's latch
  ];
  // the handle, on the right side (-z here): arm in, a grip down, arm back in
  plastic.push(rb(0.024, 0.017, 0.044, 0.006, 0, 0.405, -0.1, 0x17181a), rb(0.024, 0.017, 0.044, 0.006, 0, 0.285, -0.1, 0x17181a),
    rb(0.026, 0.14, 0.018, 0.007, 0, 0.345, -0.115, 0x17181a));
  // two rocker switches either side of the dial (left: high / variable, right: on / off), each tipped a little
  for (const [z, tip] of [[0.07, 0.35], [-0.07, -0.35]]) plastic.push(paint(lean(new RoundedBoxGeometry(0.02, 0.032, 0.026, 1, 0.006).rotateZ(tip), 0.1265, 0.128, z), 0x101012));
  // measuring ticks up the front of the jar, on the left
  const hx = (y) => 0.056 + (y - 0.3) / 0.145 * 0.018;   // the jar's half depth at a height
  for (let i = 0; i < 6; i++) { const y = 0.3 + i * 0.026; plastic.push(bx(0.0016, 0.0012, i % 2 ? 0.014 : 0.024, hx(y) + 0.0008, y, 0.05, 0x5d6166)); }
  // the jar: a rounded square in section, narrow at the bottom, wide at the top; open at the top, shut at the bottom.
  // Its faces point out: collision.js meets only the side a piece draws, and inward faces let the jelly in and held it there
  const rings = [[0.235, 0.042, 0.042], [0.3, 0.06, 0.056], [0.375, 0.075, 0.066], [0.445, 0.083, 0.074]], N = 28, P = 4.2;
  const pos = [], idx = [];
  for (const [y, hz, hxx] of rings) for (let i = 0; i < N; i++) {
    const t = i / N * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
    pos.push(Math.sign(c) * Math.abs(c) ** (2 / P) * hxx, y, Math.sign(s) * Math.abs(s) ** (2 / P) * hz);
  }
  for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < N; i++) {
    const a = r * N + i, b = r * N + (i + 1) % N, c = a + N, d = b + N;
    idx.push(a, c, b, b, c, d);
  }
  pos.push(0, rings[0][0], 0);
  for (let i = 0; i < N; i++) idx.push(rings.length * N, i, (i + 1) % N);
  let jar = new THREE.BufferGeometry();
  jar.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  jar.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  jar.setIndex(idx);
  jar.computeVertexNormals();
  jar = paint(jar.toNonIndexed(), 0xdbe8ee);
  const finish = (geo) => geo.scale(S, S, S).rotateY(Math.PI).translate(cx, y0, cz);   // front to -x, standing on the counter
  const g = new THREE.Group();
  g.add(new THREE.Mesh(finish(merge(plastic)), std({ roughness: 0.42 })));
  const glass = new THREE.Mesh(finish(jar), std({ roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.3, depthWrite: false }));   // one-sided: drawn once (engine/see-through-pieces-draw-once)
  glass.renderOrder = 1;
  g.add(glass);
  g.traverse((m) => { m.userData.noCameraFade = true; });   // counter clutter stays opaque (apartment.js OPAQUE_COUNTER)
  return g;
}

// Shoes lined up by the front door, on the floor against the east wall between the hall sideboard and the door, to the left of it as you come in (Chan: two or three pairs of really realistic shoes): white canvas sneakers, tan lace-up boots, blue slides,
// heels to that wall and toes out into the hallway, a little careless. Built on the hall sideboard's baked piece, which stays as it is. Two draws (fabric
// and leather, each with its own fine tiling texture); about 5,500 triangles for the six shoes, more than a piece's
// usual 3,000 because Chan asked for them to look really real up close, and it is one small corner of one room.
// A shoe is made in metres, heel at x 0, toe at +x: a serrated rubber outsole and a midsole slab, an upper lofted over
// them (smooth-shaded, creased across the toe box, scuffed and dirty at the foot, toe cap and heel counter),
// a padded collar round the opening, a tongue, eyelets and criss-crossed laces with a bow; boots add a shaft, brass
// hooks, a pull loop and a heel block. The whole shoe is then bent up at the toe (the toe spring).
function buildEntryShoes(box, { baked }) {
  keepBaked(baked, () => false);
  const L = 0.29, W = 0.047, OUT = 0.011, SOLE = 0.032, DIRT = new THREE.Color(0x7d7462);
  const clamp01 = (t) => Math.max(0, Math.min(1, t)), sstep = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
  const width = (u) => {   // half width along the foot (0 heel to 1 toe): round heel, widest at the ball, round toe
    if (u < 0.16) return W * 0.72 * Math.sqrt(Math.max(0, 1 - ((0.16 - u) / 0.16) ** 2)) + 0.002;
    if (u < 0.7) return W * (0.72 + 0.28 * sstep((u - 0.16) / 0.54));
    return W * Math.sqrt(Math.max(0, 1 - ((u - 0.7) / 0.3) ** 2));
  };
  const noUv = (geo) => (geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2)), geo);
  // a slab with the foot's outline: y0 up h, grown by `grow`; `serrate` scallops the edge (rubber lugs)
  const slab = (hex, y0, h, grow = 0, serrate = 0) => {
    const N = 12, sh = new THREE.Shape(), pts = [], g = (i) => grow + (serrate && i % 2 ? serrate : 0);
    for (let i = 0; i <= N; i++) pts.push([L * i / N, width(i / N) + g(i)]);
    for (let i = N - 1; i >= 1; i--) pts.push([L * i / N, -width(i / N) - g(i)]);
    pts.forEach(([x, z], i) => (i ? sh.lineTo(x, z) : sh.moveTo(x, z)));
    const bt = Math.min(0.002, h / 3);
    return paint(new THREE.ExtrudeGeometry(sh, { depth: h - 2 * bt, bevelEnabled: true, bevelThickness: bt, bevelSize: bt, bevelSegments: 1, curveSegments: 1 })
      .rotateX(Math.PI / 2).translate(0, y0 + h - bt, 0), hex);
  };
  // the upper, lofted over the sole: height hf(u), colour(u, up, across) per vertex; hole = [i0, i1, j0, j1] leaves the foot opening
  const upper = (hf, colour, { hole = null, st = 12, sg = 9, crease = 0 } = {}) => {
    const pos = [], col = [], idx = [], c = new THREE.Color();
    for (let i = 0; i <= st; i++) {
      const u = i / st, w = width(u) * 0.96, h = hf(u);
      const cr = crease * sstep((u - 0.5) / 0.1) * (1 - sstep((u - 0.78) / 0.08)) * Math.max(0, Math.sin(u * 46));   // folds across the toe box
      for (let j = 0; j <= sg; j++) {
        const a = j / sg * Math.PI, sa = Math.sin(a), ca = Math.cos(a), y = SOLE + h * sa ** 0.8 * (i === 0 || i === st ? 0.55 : 1) - 0.003 * cr * sa;
        pos.push(L * u, y, w * ca);
        c.set(colour(u, sa, ca)).multiplyScalar((0.95 + 0.06 * (((i * 7 + j * 13) % 5) / 4)) * (1 - 0.12 * cr)).lerp(DIRT, 0.32 * clamp01(1 - (y - SOLE) / 0.014));   // wear: creases and the foot's edge darker
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < st; i++) for (let j = 0; j < sg; j++) {
      if (hole && i >= hole[0] && i < hole[1] && j >= hole[2] && j < hole[3]) continue;
      const a = i * (sg + 1) + j, b = a + 1, d = a + sg + 1, e = d + 1;
      idx.push(a, d, b, b, d, e);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();   // smooth, while it is still indexed
    return noUv(g.toNonIndexed());
  };
  // a tube round a vertical axis at (cx, 0): rings of [y, rx, rz]; `fold` ripples it (the leather bunching at the ankle)
  const tube = (cx, rings, hex, fold = 0, N = 12) => {
    const pos = [], idx = [];
    rings.forEach(([y, rx, rz], r) => { for (let i = 0; i < N; i++) { const t = i / N * Math.PI * 2, k = 1 + fold * Math.sin(y * 170) * Math.max(0, Math.cos(t)); pos.push(cx + rx * k * Math.cos(t), y, rz * k * Math.sin(t)); } });
    for (let r = 0; r < rings.length - 1; r++) for (let i = 0; i < N; i++) { const a = r * N + i, b = r * N + (i + 1) % N, c2 = a + N, d = b + N; idx.push(a, c2, b, b, c2, d); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return paint(noUv(g.toNonIndexed()), hex);
  };
  const eyelet = (p, hex) => paint(new THREE.CircleGeometry(0.0034, 6).rotateX(-Math.PI / 2).translate(p.x, p.y + 0.0008, p.z), hex);
  const rod = (a, b, hex, r = 0.0022) => paint(taper(a, b, r, r, 4), hex);
  // criss-cross laces between rows of left/right points [[left, right], ...]
  const cross = (rows, hex) => {
    const out = [];
    for (let k = 0; k < rows.length - 1; k++) {
      out.push(rod(rows[k][0], rows[k + 1][1], hex), rod(rows[k][1].clone().add(V(0, 0.0014, 0)), rows[k + 1][0].clone().add(V(0, 0.0014, 0)), hex));
    }
    return out;
  };
  const bow = (p, hex) => {   // two loops and two tails
    const out = [];
    for (const s of [-1, 1]) {
      out.push(paint(new THREE.TorusGeometry(0.0105, 0.0017, 3, 7).rotateX(Math.PI / 2).scale(1, 1, 0.7).translate(p.x + 0.006, p.y + 0.004, p.z + s * 0.011), hex));
      out.push(rod(V(p.x, p.y + 0.002, p.z + s * 0.002), V(p.x + 0.02, p.y - 0.002, p.z + s * 0.02), hex, 0.0018));
    }
    return out;
  };
  const shoes = {
    sneaker() {
      const hf = (u) => 0.034 + 0.054 * Math.sin(Math.PI * Math.min(1, u * 1.12)) ** 1.2 * (1 - u * 0.3) + (u < 0.3 ? 0.014 : 0);
      const surf = (u, z) => { const w = width(u) * 0.96, a = Math.acos(Math.max(-1, Math.min(1, z / w))); return SOLE + hf(u) * Math.sin(a) ** 0.8; };
      const pt = (u, s) => V(L * u, surf(u, s * 0.0205) + 0.0014, s * 0.0205);
      const rows = [0.4, 0.47, 0.54, 0.61, 0.68].map((u) => [pt(u, -1), pt(u, 1)]);
      return [slab(0xc9a86a, 0, OUT, 0.0006, 0.0022), slab(0xf2f0ea, OUT - 0.001, SOLE - OUT + 0.001),
        upper(hf, (u, top, side) => (u > 0.85 ? 0xe4e1d8 : u < 0.12 ? 0x4a7fb5 : (Math.abs(side) > 0.62 && u > 0.3 && u < 0.64 ? 0x4a7fb5 : 0xeeebe4)), { hole: [1, 4, 3, 7], crease: 1 }),
        paint(new THREE.TorusGeometry(0.034, 0.0072, 4, 10).rotateX(Math.PI / 2).scale(1.06, 1, 0.9).translate(L * 0.19, SOLE + hf(0.19) * 0.99, 0), 0xd9d6cf),   // the padded collar
        paint(new THREE.CylinderGeometry(0.028, 0.026, 0.002, 10).translate(L * 0.19, SOLE + 0.04, 0), 0x16181b),                                           // the dark inside
        paint(new RoundedBoxGeometry(0.07, 0.004, 0.036, 1, 0.0015).rotateZ(-0.3).translate(L * 0.37, surf(0.37, 0) + 0.007, 0), 0xf3f1eb),                   // the tongue
        paint(new THREE.BoxGeometry(0.012, 0.022, 0.028).translate(0.004, SOLE + 0.052, 0), 0x2f5d8a),                                                      // the heel tab
        ...rows.flat().map((p) => eyelet(p, 0x9097a0)), ...cross(rows, 0xf7f5ef), ...bow(rows[4][0].clone().lerp(rows[4][1], 0.5).add(V(0.012, 0, 0)), 0xf7f5ef)];
    },
    boot() {
      const hf = (u) => 0.05 + 0.045 * Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 1.1 + (u < 0.3 ? 0.012 : 0);
      const surf = (u, z) => { const w = width(u) * 0.96, a = Math.acos(Math.max(-1, Math.min(1, z / w))); return SOLE + hf(u) * Math.sin(a) ** 0.8; };
      const cx = L * 0.2, top = SOLE + 0.17, LEATHER = 0x7b4a28;
      const shaftR = (y) => [0.047 - 0.003 * clamp01((y - SOLE - 0.05) / 0.12), 0.036 + 0.002 * clamp01((y - SOLE - 0.05) / 0.12)];
      const rings = [0.05, 0.09, 0.13, 0.17].map((d) => [SOLE + d, ...shaftR(SOLE + d)]);
      const foot = [0.42, 0.5, 0.58].map((u) => [V(L * u, surf(u, -0.02) + 0.0014, -0.02), V(L * u, surf(u, 0.02) + 0.0014, 0.02)]);
      const shaftRows = [0.085, 0.11, 0.135, 0.16].map((d) => { const y = SOLE + d, [rx, rz] = shaftR(y), fx = (z) => cx + rx * Math.sqrt(Math.max(0, 1 - (z / rz) ** 2)) + 0.001; return [V(fx(-0.019), y, -0.019), V(fx(0.019), y, 0.019)]; });
      const rows = [...foot, ...shaftRows];
      const hooks = shaftRows.flat().map((p) => paint(new THREE.CylinderGeometry(0.0028, 0.0028, 0.005, 5).rotateZ(Math.PI / 2).translate(p.x + 0.002, p.y, p.z), 0xb58e4a));
      return [slab(0x1d1b19, 0, OUT, 0, 0.003), slab(0xb98d55, OUT - 0.001, SOLE - OUT + 0.001, 0.0015),
        upper(hf, (u) => (u > 0.82 ? 0x6d4322 : LEATHER), { crease: 1.4 }),
        tube(cx, rings, LEATHER, 0.02),
        paint(new THREE.TorusGeometry(0.04, 0.0065, 4, 12).rotateX(Math.PI / 2).scale(1.12, 1, 0.92).translate(cx, top, 0), 0x4a2d18),               // the padded cuff
        paint(new THREE.CylinderGeometry(0.036, 0.036, 0.002, 10).scale(1.1, 1, 0.9).translate(cx, top - 0.012, 0), 0x1f1612),                       // inside
        paint(new THREE.TorusGeometry(0.012, 0.0025, 3, 6, Math.PI).translate(cx - 0.047, top - 0.004, 0), 0x3a2414),                                // the pull loop
        paint(new RoundedBoxGeometry(0.06, 0.026, 0.07, 1, 0.005).translate(0.035, 0.013, 0), 0x251810),                                              // the heel block
        ...foot.flat().map((p) => eyelet(p, 0xb58e4a)), ...hooks, ...cross(rows, 0xe2d8c0)];
    },
    slide() {
      const FB = OUT + 0.014, band = [], bpos = [], bidx = [];
      for (const [u, k] of [[0.5, 0], [0.67, 1]]) for (const [dr, dh] of [[0, 0], [-0.004, -0.0035]]) for (let i = 0; i <= 8; i++) {   // outer and inner layers of the strap
        const a = i / 8 * Math.PI, r = width(u) * 0.97 + dr;
        bpos.push(L * u, FB - 0.002 + Math.sin(a) * (0.034 - k * 0.005 + dh), Math.cos(a) * r);
      }
      for (let layer = 0; layer < 2; layer++) for (let i = 0; i < 8; i++) { const a = layer * 9 + i, b = a + 1, c2 = a + 18, d = c2 + 1; bidx.push(a, c2, b, b, c2, d); }
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.Float32BufferAttribute(bpos, 3));
      bg.setIndex(bidx);
      bg.computeVertexNormals();
      band.push(paint(noUv(bg.toNonIndexed()), 0x4f95d6));
      const print = (u, rx, rz) => paint(new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2).scale(rx, 1, rz).translate(L * u, FB + 0.0004, 0), 0x2f3237);   // worn footprints
      return [slab(0xeceae5, 0, OUT, 0, 0.0018), slab(0x3f434a, OUT - 0.001, 0.015, -0.0015),
        print(0.2, 0.026, 0.03), print(0.8, 0.034, 0.034), ...band];
    },
  };
  // the toe spring (the sole curves up under the toes), then a tiling texture projected along the dominant normal
  const finish = (geo, spring) => {
    const p = geo.attributes.position, n = geo.attributes.normal, uv = geo.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      p.setY(i, p.getY(i) + spring * sstep((p.getX(i) / L - 0.6) / 0.4) ** 1.5);
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (ay >= ax && ay >= az) uv.setXY(i, x * 33, z * 33); else if (ax >= az) uv.setXY(i, z * 33, y * 33); else uv.setXY(i, x * 33, y * 33);
    }
    return geo;
  };
  const texture = (weave) => {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const x = c.getContext('2d'), img = x.createImageData(128, 128);
    for (let i = 0; i < 128 * 128; i++) {
      const px = i % 128, py = (i / 128) | 0, h = ((px * 374761393 + py * 668265263) >>> 0) % 97 / 97;
      let v = 0.9 + 0.1 * h;
      if (weave) { if (((px >> 1) + (py >> 1)) % 2) v *= 0.94; if (px % 4 === 0 || py % 4 === 0) v *= 0.9; } else if (((px * 7 + py * 13) % 11) < 2) v *= 0.8;
      img.data.set([v * 255, v * 255, v * 255, 255], i * 4);
    }
    x.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  // [kind, z along the wall, yaw of the pair]: heels to the east wall between the hall sideboard and the front door, toes out into the hallway (-x),
  // each pair two shoes a little apart and not quite alike
  const pairs = [['boot', 7.55, 0.06], ['slide', 7.73, -0.05], ['sneaker', 7.9, 0.07]];
  const fabric = [], leather = [], floor = box.min.y + 0.001, WALL = 3.625;
  pairs.forEach(([kind, z, yaw], pi) => {
    for (const side of [-1, 1]) {
      const sh = finish(merge(shoes[kind]()), kind === 'boot' ? 0.01 : 0.016), tweak = side * (0.03 + pi * 0.01);
      sh.translate(-L / 2, 0, 0).rotateY(Math.PI + yaw + tweak * (side > 0 ? 1.6 : 0.5)).translate(WALL - L / 2 - 0.008 - (side > 0 ? 0.02 : 0), floor, z + side * 0.043);
      (kind === 'boot' ? leather : fabric).push(sh);
    }
  });
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(fabric), std({ roughness: 0.85, map: texture(true), side: THREE.DoubleSide })),
    new THREE.Mesh(merge(leather), std({ roughness: 0.55, map: texture(false), side: THREE.DoubleSide })));
  return g;
}




// Take triangles out of a baked mesh (those whose centre, in world space, `drop` says yes to), keeping every
// attribute: for the loose bits (the vanity's sponge, the humidifier's jars) that share a mesh with what stays.
function cutTris(mesh, drop) {
  mesh.updateWorldMatrix(true, false);
  const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry, pos = g.attributes.position;
  const keep = [], v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let t = 0; t < pos.count / 3; t++) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(v.fromBufferAttribute(pos, t * 3 + k));
    if (!drop(c.divideScalar(3).applyMatrix4(mesh.matrixWorld))) keep.push(t);
  }
  if (keep.length * 3 === pos.count) return;
  const out = new THREE.BufferGeometry(), get = ['getX', 'getY', 'getZ', 'getW'];
  for (const [name, a] of Object.entries(g.attributes)) {
    const arr = new Float32Array(keep.length * 3 * a.itemSize);
    keep.forEach((t, i) => { for (let k = 0; k < 3; k++) for (let j = 0; j < a.itemSize; j++) arr[(i * 3 + k) * a.itemSize + j] = a[get[j]](t * 3 + k); });
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.itemSize));
  }
  mesh.geometry = out;
}

// Which connected piece (by position) each vertex of a baked mesh belongs to
function pieceIds(geo) {
  const p = geo.attributes.position, idx = geo.index, n = idx ? idx.count : p.count, at = (t) => (idx ? idx.getX(t) : t);
  const key = (i) => `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`;
  const up = new Map(), find = (k) => { while (up.get(k) !== k) { up.set(k, up.get(up.get(k))); k = up.get(k); } return k; };
  for (let t = 0; t < n; t += 3) {
    const ks = [key(at(t)), key(at(t + 1)), key(at(t + 2))];
    for (const k of ks) if (!up.has(k)) up.set(k, k);
    const r = find(ks[0]);
    for (const k of ks) up.set(find(k), r);
  }
  return Array.from({ length: p.count }, (_, i) => find(key(i)));
}

// The bed, after Chan's Thuma frame and his word that the mattress is not to tilt (Dec 10). The baked bed's base was
// raised at the head (an adjustable base): its head mattress, base slab and the sheet's head end slope up at 0.3 from
// z 10.37. Those pieces are sheared down flat in place (the same triangles, so their light map still matches), the
// two pillows and the bolster are laid level on the mattress, and the frame is rebuilt as the Thuma's: walnut with
// the room's veneer grain, four tapered legs and rails, and at each corner the joint's inlaid strips (dark / maple /
// dark) down the leg's face from its top, with a dark cap on the rail end. The baked rails and legs (Bed_4) go, and so
// do the pinned blocks of the deck's mesh (Bed_5), folded flat inside the rails. Two draws for the frame.
export const BED = { hinge: 10.37, slope: 0.3 };
function buildBed(box, { baked, contact }) {
  const X0 = -0.993, X1 = 0.707, Z0 = 9.013, Z1 = 11.213, RAIL = 0.05, RY0 = 0.17, RY1 = 0.33, LEG = 0.088, LEG_TOP = 0.33;   // the baked frame's own box (Bed_4), centred under the mattress and headboard; rails up to the mattress's underside (it sat 5 cm above them) and the legs flush with the rails, as in the Thuma photo
  const up = baked.parent;
  keepBaked(baked, (c) => c === part(baked, 4));
  // 1. the head, flat
  for (const n of [6, 8, 9]) {
    const m = part(baked, n);
    if (!m) continue;
    m.updateWorldMatrix(true, false);
    const g = m.geometry, p = g.attributes.position, nrm = g.attributes.normal, ids = pieceIds(g), inv = m.matrixWorld.clone().invert();
    const boxes = new Map(), v = new THREE.Vector3(), w = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      if (!boxes.has(ids[i])) boxes.set(ids[i], new THREE.Box3());
      boxes.get(ids[i]).expandByPoint(v);
    }
    const head = new Set([...boxes].filter(([, b]) => b.min.z > BED.hinge - 0.08 && b.min.y < 0.62 && b.max.y > 0.5).map(([id]) => id));
    for (let i = 0; i < p.count; i++) {
      if (!head.has(ids[i])) continue;
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      v.y -= BED.slope * Math.max(0, v.z - BED.hinge);
      p.setXYZ(i, ...v.applyMatrix4(inv).toArray());
      if (nrm) {   // the shear's normal: (nx, ny, nz + slope * ny)
        w.fromBufferAttribute(nrm, i).transformDirection(m.matrixWorld);
        w.z += BED.slope * w.y;
        nrm.setXYZ(i, ...w.normalize().transformDirection(inv).toArray());
      }
    }
    p.needsUpdate = true; if (nrm) nrm.needsUpdate = true;
    g.computeBoundingBox(); g.computeBoundingSphere();
  }
  // the deck mesh's four pinned blocks (outside the rails) folded flat into them
  const deck = part(baked, 5);
  if (deck) {
    deck.updateWorldMatrix(true, false);
    const p = deck.geometry.attributes.position, inv = deck.matrixWorld.clone().invert(), v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(deck.matrixWorld);
      if (v.x > X0 + 0.02 && v.x < X1 - 0.02) continue;
      v.x = v.x < 0 ? X0 + RAIL / 2 : X1 - RAIL / 2;
      p.setXYZ(i, ...v.applyMatrix4(inv).toArray());
    }
    p.needsUpdate = true;
  }
  // the pillows are propped pillows that already stand on the flat part of the mattress; the bolster rested on the
  // slope, so it lies on the flat mattress against the headboard
  const bolster = up.children.find((c) => c.name === 'Knit_bolster');
  if (bolster) { bolster.position.y += 0.565 - new THREE.Box3().setFromObject(bolster).min.y; bolster.updateMatrixWorld(true); }
  // 2. the frame
  const map = up.children.find((c) => c.name === 'Nightstand')?.children.find((c) => c.material?.map)?.material.map?.clone();   // the room's walnut veneer
  if (map) { map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(1, 1); map.offset.set(0, 0); map.rotation = 0; map.needsUpdate = true; }
  const TINT = 0xffeee0, S = 1 / 0.9;
  const grain = (geo, axis, off) => {   // the veneer's grain along `axis` (u along it, v across the face)
    const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
    for (let i = 0; i < p.count; i++) {
      const P = [p.getX(i), p.getY(i), p.getZ(i)], N = [Math.abs(n.getX(i)), Math.abs(n.getY(i)), Math.abs(n.getZ(i))];
      const across = [0, 1, 2].filter((a) => a !== axis).sort((a, b) => N[a] - N[b])[0];
      uv[i * 2] = P[axis] * S + off; uv[i * 2 + 1] = P[across] * S + off * 0.7;
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return paint(geo, TINT);
  };
  const wood = [], inlay = [];
  const rail = (x0, x1, z0, z1, axis, off) => wood.push(grain(new RoundedBoxGeometry(x1 - x0, RY1 - RY0, z1 - z0, 2, 0.004).translate((x0 + x1) / 2, (RY0 + RY1) / 2, (z0 + z1) / 2), axis, off));
  rail(X0 + 0.004, X0 + 0.004 + RAIL, Z0, Z1, 2, 0.13); rail(X1 - 0.004 - RAIL, X1 - 0.004, Z0, Z1, 2, 0.51);
  rail(X0, X1, Z0 + 0.004, Z0 + 0.004 + RAIL, 0, 0.27); rail(X0, X1, Z1 - 0.004 - RAIL, Z1 - 0.004, 0, 0.77);
  const dark = 0x2c1a10, maple = 0xe0b06c;
  for (const [i, [sx, sz]] of [[-1, -1], [1, -1], [-1, 1], [1, 1]].entries()) {
    const cx = sx < 0 ? X0 + LEG / 2 : X1 - LEG / 2, cz = sz < 0 ? Z0 + LEG / 2 : Z1 - LEG / 2;
    const leg = new THREE.BoxGeometry(LEG, LEG_TOP, LEG, 1, 4, 1);
    contact(cx, 0, cz, LEG * 0.42);
    const q = leg.attributes.position;
    for (let k = 0; k < q.count; k++) { const f = 0.72 + 0.28 * ((q.getY(k) + LEG_TOP / 2) / LEG_TOP); q.setX(k, q.getX(k) * f); q.setZ(k, q.getZ(k) * f); }
    leg.computeVertexNormals();
    wood.push(shade(grain(leg.translate(cx, LEG_TOP / 2, cz), 1, 0.2 + i * 0.23), (x, y) => 0.65 + 0.35 * smooth(0, 0.06, y)));
    // the joint's strips (dark / maple / dark) down the top 8.5 cm of the leg's outer faces, 1.2 cm in from the rail's corner;
    // each is 8 mm thick, so it stands 1.2 mm proud at the top and still meets the tapering face at its foot
    const hi = LEG_TOP - 0.0425, SW = [[0.005, dark], [0.007, maple], [0.005, dark]], face = LEG / 2 - 0.0028;
    const strips = (onX) => {
      let at = 0.012;
      for (const [w, col] of SW) {
        const u = LEG / 2 - at - w / 2;   // from the leg's centre toward the leg's outer corner
        inlay.push(paint(onX ? new THREE.BoxGeometry(0.008, 0.085, w).translate(cx + sx * face, hi, cz + sz * u) : new THREE.BoxGeometry(w, 0.085, 0.008).translate(cx + sx * u, hi, cz + sz * face), col));
        at += w;
      }
    };
    strips(true);
    if (sz < 0) strips(false);
    // a dark cap on the top of each of the two rails that meet the leg, beside it
    const rz = sz < 0 ? Z0 + 0.004 + RAIL / 2 : Z1 - 0.004 - RAIL / 2, rx = sx < 0 ? X0 + 0.004 + RAIL / 2 : X1 - 0.004 - RAIL / 2;
    inlay.push(paint(new THREE.BoxGeometry(0.032, 0.004, RAIL - 0.008).translate(cx - sx * (LEG / 2 + 0.016), RY1 + 0.002, rz), dark));
    inlay.push(paint(new THREE.BoxGeometry(RAIL - 0.008, 0.004, 0.032).translate(rx, RY1 + 0.002, cz - sz * (LEG / 2 + 0.016)), dark));
    // and across the leg's top, a maple line between two dark ones
    inlay.push(paint(new THREE.BoxGeometry(LEG * 0.6, 0.0016, 0.006).translate(cx, LEG_TOP + 0.0004, cz), maple));
    inlay.push(paint(new THREE.BoxGeometry(LEG * 0.6, 0.0016, 0.005).translate(cx, LEG_TOP + 0.0004, cz + 0.011), dark));
    inlay.push(paint(new THREE.BoxGeometry(LEG * 0.6, 0.0016, 0.005).translate(cx, LEG_TOP + 0.0004, cz - 0.011), dark));
  }
  const woodMat = std({ map, roughness: 0.45 });   // under 0.5: a wooden frame is not a soft piece (ambient.js isSoft would subdivide and dent it)
  woodMat.color.setRGB(2.5, 2.1, 1.7);   // brighter than white: the bed's underside is the room's darkest corner, and the grain must still read there
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(wood), woodMat), new THREE.Mesh(merge(inlay), std({ roughness: 0.45 })));
  return g;
}

// The vanity desk (act 3), Chan's cleanup (Dec 10): the purple ball by the jewellery box and the two pink balls
// (the sponge on its stand) go, and the acrylic drawers and bins, which read as clear glass, are frosted plastic:
// milky white and mostly opaque, the contents faint through them. The rest of the desk is the baked piece's own.
function buildVanity(box, { baked }) {
  keepBaked(baked, (c) => c === part(baked, 2));   // the purple ball
  const sponge = part(baked, 27);
  if (sponge) cutTris(sponge, (p) => p.x > -1.62 && p.x < -1.56 && p.y > 0.77 && p.y < 0.86 && p.z > 8.66 && p.z < 8.72);
  const frosted = new Map();
  for (const c of baked.children) {
    if (!c.isMesh || !c.material.transparent || c.material.opacity >= 0.9) continue;
    if (!frosted.has(c.material)) {
      const m = c.material.clone();
      m.opacity = m.opacity < 0.4 ? 0.7 : 0.88;
      m.color.lerp(new THREE.Color(0xffffff), 0.6);
      m.roughness = 0.65; m.metalness = 0;
      frosted.set(c.material, m);
    }
    c.material = frosted.get(c.material);
  }
  return new THREE.Group();
}

// The black hook rail behind the bedroom door (act 3): the baked one had its hooks in two floating halves. A round
// rod on two wall brackets with five S hooks: each wraps over the rod, runs down, and turns up in a second hook.
function buildHooks(box, { baked }) {
  const rod3 = part(baked, 3), bar = new THREE.Box3().setFromObject(rod3);
  const rails = new THREE.Box3().setFromObject(part(baked, 4));
  const x0 = rails.min.x + 0.01, x1 = rails.max.x - 0.01, RY = 1.58, RZ = (bar.min.z + bar.max.z) / 2, R = 0.0095, WALL = rails.min.z, W = 0.0022;
  const metal = [paint(rod(V(x0, RY, RZ), V(x1, RY, RZ), R, 14), 0x161618)];
  for (const x of [x0, x1]) {
    metal.push(paint(new THREE.SphereGeometry(R * 1.3, 12, 8).translate(x, RY, RZ), 0x161618));
    metal.push(paint(new THREE.BoxGeometry(0.016, 0.05, 0.005).translate(x, RY, WALL + 0.0025), 0x161618));   // the wall plate
    metal.push(paint(rod(V(x, RY, WALL + 0.005), V(x, RY, RZ), 0.007, 8), 0x161618));
  }
  const rr = R + W + 0.0006, lr = 0.0085;   // the upper hook's radius round the rod; the lower hook's
  const pts = [];
  for (let a = 200; a >= -10; a -= 12) pts.push(V(0, RY + rr * Math.sin(a * Math.PI / 180), RZ + rr * Math.cos(a * Math.PI / 180)));   // over the rod, back to front
  const drop = RY - 0.03;
  pts.push(V(0, drop + lr * 0.6, RZ + rr), V(0, drop, RZ + rr));
  for (let a = 180; a <= 420; a += 15) pts.push(V(0, drop + lr * Math.sin(a * Math.PI / 180), RZ + rr + lr + lr * Math.cos(a * Math.PI / 180)));   // the lower hook, round and up
  for (const x of [0.31, 0.49, 0.69, 0.89, 1.03]) {
    const curve = new THREE.CatmullRomCurve3(pts.map((q) => q.clone().setX(x)), false, 'centripetal');
    metal.push(paint(new THREE.TubeGeometry(curve, 32, W, 5, false), 0x161618));
  }
  keepBaked(baked, (c) => c === rod3 || c === part(baked, 4));
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(metal), std({ roughness: 0.4, metalness: 0.55 })));
  return g;
}

// The wall thermostat above the changing table (act 3): a white rounded body with a dark glass display lit with the
// room temperature (72 degrees, heating to 70), three soft keys under it and a green status light.
function buildThermostat(box) {
  const s = box.getSize(new THREE.Vector3()), c = box.getCenter(new THREE.Vector3()), D = 0.02, W = Math.max(s.x, 0.089), H = Math.max(s.y, 0.12);
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192;
  const x = cv.getContext('2d');
  x.fillStyle = '#071018'; x.fillRect(0, 0, 256, 192);
  x.fillStyle = '#dff3ff'; x.font = '700 104px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('72', 112, 84);
  x.font = '700 34px sans-serif'; x.textAlign = 'left'; x.fillText('°F', 172, 52);
  x.fillStyle = '#ff9a3c'; x.font = '600 24px sans-serif'; x.fillText('HEAT', 18, 160);
  x.fillStyle = '#9fb6c6'; x.fillText('SET 70', 150, 160);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge([
    paint(new RoundedBoxGeometry(W, H, D, 3, 0.006).translate(0, 0, 0), 0xf2f2ef),
    paint(new RoundedBoxGeometry(W * 0.84, H * 0.5, 0.003, 2, 0.002).translate(0, H * 0.14, D / 2), 0x0c0f12),                 // the glass's black border
    ...[-1, 0, 1].map((i) => paint(new RoundedBoxGeometry(W * 0.2, H * 0.07, 0.004, 2, 0.0015).translate(i * W * 0.26, -H * 0.3, D / 2), 0xdcdcd8)),   // the keys
    paint(new THREE.SphereGeometry(0.0022, 8, 6).translate(W * 0.36, H * 0.44, D / 2), 0x6fe08a),                              // the status light
  ]), std({ roughness: 0.4 })));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.78, H * 0.44), new THREE.MeshStandardMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.75, roughness: 0.15 }));
  face.position.set(0, H * 0.14, D / 2 + 0.0018);
  g.add(face);
  g.position.set(c.x, c.y, box.max.z - D / 2);   // flush on the wall
  return g;
}

// A plant in one draw: pot, soil, stems and leaves merged (indexed, so the vertices stay shared), one glossy double-sided material.
// Each vertex gets its sway weight (the `ambient` attribute the room's wind reads, ambient.js sway): 0 for the rigid parts (a geometry
// flagged `userData.rigid`: pot, saucer, soil, ledge, a ceramic body), and for the rest the height above the plant's lowest stem point, or, for a
// vine hanging from a point (`anchor`), how far along it the vertex is from there (`reach` m), so the tips move most.
function plantMeshes(solid, leaf, { rough = 0.4, anchor = null, reach = 0.5 } = {}) {
  const all = [...solid, ...leaf], v = new THREE.Vector3();
  let lo = Infinity, hi = -Infinity;
  for (const g of all) if (!g.userData.rigid) { const pos = g.attributes.position; for (let i = 0; i < pos.count; i++) { lo = Math.min(lo, pos.getY(i)); hi = Math.max(hi, pos.getY(i)); } }
  for (const g of all) {
    const pos = g.attributes.position, a = new Float32Array(pos.count * 2);
    if (!g.userData.rigid) for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      a[2 * i] = Math.min(1, Math.max(0, anchor ? v.distanceTo(anchor) / reach : (v.y - lo) / Math.max(0.01, hi - lo)));
    }
    g.setAttribute('ambient', new THREE.BufferAttribute(a, 2));
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(mergeParts(all), std({ roughness: rough, side: THREE.DoubleSide })));
  return g;
}
const rigid = (geo) => { geo.userData.rigid = true; return geo; };

// The Pilea (Chinese money plant) on the console: a glazed cream pot with a rolled rim on a saucer, a short woody stem and
// twenty round coin leaves on long arching stalks, each stalk joining its leaf a little off centre on the underside, the leaves
// cupped and tilted toward the light, small new ones near the middle. Stands where the baked pot stood (its first mesh).
function buildPilea(box, { baked }) {
  const pb = new THREE.Box3().setFromObject(baked.children.find((c) => c.isMesh)), c = pb.getCenter(new THREE.Vector3());
  const R = (pb.max.x - pb.min.x) / 2, k = R / 0.06, H = (pb.max.y - pb.min.y), { rnd, rr } = rng(77);
  const solid = [], leaf = [], P = ([r, y]) => [r * k, y * k];
  solid.push(rigid(lathe([[0, 0], [0.07, 0], [0.078, 0.003], [0.092, 0.011], [0.094, 0.016], [0.09, 0.017], [0.085, 0.012], [0.07, 0.006], [0, 0.006]].map(P), '#d9d3c6', 20)));
  solid.push(rigid(lathe([[0, 0.006], [0.044, 0.006], [0.05, 0.012], [0.055, 0.03], [0.061, 0.07], [0.064, 0.082], [0.066, 0.088], [0.063, 0.092], [0.058, 0.09], [0.056, 0.082], [0.054, 0.07], [0, 0.07]].map(P), '#ece6da', 20)));
  const soilY = 0.075 * k;
  solid.push(rigid(lathe([[0, soilY + 0.006], [0.03, soilY + 0.004], [0.056, soilY], [0.056, soilY - 0.02], [0, soilY - 0.02]].map(([r, y]) => [r * k, y]), '#2d231b', 14)));
  const stemTop = new THREE.Vector3(0, soilY + 0.05, 0);
  solid.push(tube([V(0, soilY - 0.01, 0), V(0.004, soilY + 0.02, 0.002), stemTop], (t) => 0.0042 - 0.001 * t, () => '#7b6a50', 5));
  const n = 20;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + rr(-0.3, 0.3), young = i > 14, L = young ? rr(0.035, 0.06) : rr(0.06, 0.12) * (1 - 0.15 * (i % 3) / 3);
    const out = V(Math.cos(a), 0, Math.sin(a)), start = stemTop.clone().add(V(0, young ? 0.0 : -0.01 * (i % 3), 0));
    const p1 = start.clone().addScaledVector(out, L * 0.3).add(V(0, L * (young ? 0.8 : 0.95), 0)),
      p2 = start.clone().addScaledVector(out, L * (young ? 0.55 : 0.95)).add(V(0, L * (young ? 0.8 : rr(0.35, 0.6)), 0));
    const curve = new THREE.QuadraticBezierCurve3(start, p1, p2);
    solid.push(tube(curve.getPoints(5), (t) => 0.0016 - 0.0004 * t, (t) => new THREE.Color('#85a24e').lerp(new THREE.Color('#9b9a55'), t), 4));
    const r = (young ? rr(0.012, 0.018) : rr(0.024, 0.038)) * k;
    const norm = V(out.x * rr(0.1, 0.45), 1, out.z * rr(0.1, 0.45)).normalize();
    const along = V(Math.cos(a + 1.5), 0.2, Math.sin(a + 1.5)).projectOnPlane(norm).normalize();
    const tint = new THREE.Color('#3f8a38').offsetHSL(rr(-0.015, 0.015), 0, rr(-0.03, 0.05) + (young ? 0.05 : 0));
    const g = coinLeaf(r, rr(0.1, 0.24), tint, i + 1);
    leaf.push(placeLeaf(g, p2.clone().addScaledVector(norm, 0.002).addScaledVector(along, r * 0.16), along, norm));
  }
  const g = plantMeshes(solid, leaf, { rough: 0.4 });
  g.position.set(c.x, pb.min.y, c.z);
  return g;
}

// The banana planter on the hall sideboard: a glossy yellow ceramic banana lying in a smile, five soft ridges along it, green-brown
// toward the stalk end, which is open: a short brown stalk collar round a mouth with soil in it and a golden pothos cutting coming out,
// leaves and vines spilling over the lip and away along the sideboard (none through the body); the other end is the dark blossom tip.
function buildBananaPlanter(box, { baked }) {
  const body = new THREE.Box3().setFromObject(baked.children[0]), cx = (body.min.x + body.max.x) / 2, cz = (body.min.z + body.max.z) / 2;
  const R = 0.041, HALF = (body.max.z - body.min.z) / 2, { rr } = rng(5);
  const pts = [];   // the centre line in the plane x = 0, along z, ends lifted into the smile
  const N = 24, rise = 0.158, yAt = (s) => R * 0.98 + rise * Math.pow(Math.abs(s) / HALF, 2.1) * (s > 0 ? 1.06 : 0.92);
  for (let i = 0; i <= N; i++) { const s = -HALF + (2 * HALF * i) / N; pts.push(V(0, yAt(s), s)); }
  const solid = [], leaf = [];
  const RING = 15, ridge = (th) => 1 + 0.07 * Math.cos(5 * th + 0.4);
  // the body: a rounded five-ridged section along the curve, thinner toward both ends
  const prof = (t) => R * (0.62 + 0.38 * Math.sin(Math.PI * Math.min(1, Math.max(0, t * 0.96 + 0.02)))) * (t > 0.88 ? 1 - 0.0 : 1);
  const bodyGeo = (() => {
    const pos = [], col = [], idx = [], c = new THREE.Color(), T = V(0, 0, 0), A = V(1, 0, 0), B = V(0, 0, 0);
    for (let i = 0; i <= N; i++) {
      const t = i / N; T.copy(pts[Math.min(N, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); B.crossVectors(T, A).normalize();
      const r = prof(t);
      for (let j = 0; j < RING; j++) {
        const th = (j / RING) * Math.PI * 2, rr2 = r * ridge(th), x = Math.cos(th) * rr2, up = Math.sin(th) * rr2;
        pos.push(pts[i].x + A.x * x + B.x * up, pts[i].y + A.y * x + B.y * up, pts[i].z + A.z * x + B.z * up);
        const edge = 0.5 + 0.5 * Math.cos(5 * th + 0.4);   // the ridge crests catch a lighter, worn yellow
        c.set('#e4bd2a').lerp(new THREE.Color('#f1d457'), edge * 0.5).lerp(new THREE.Color('#9a8a3a'), smooth(0.8, 1, t) * 0.6 + smooth(0.2, 0, t) * 0.35);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < RING; j++) { const a = i * RING + j, b = i * RING + (j + 1) % RING, d = a + RING, e = b + RING; idx.push(a, d, b, b, d, e); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  })();
  solid.push(rigid(bodyGeo));
  // the blossom tip (-z end): a dark brown nub on a collar; the stalk end (+z): a brown collar with a mouth
  const tipEnd = pts[0], tipDir = pts[1].clone().sub(pts[0]).normalize();
  solid.push(rigid(clean(new THREE.SphereGeometry(0.014, 12, 8).scale(1, 1, 1.1).translate(tipEnd.x, tipEnd.y, tipEnd.z).translate(-tipDir.x * 0.004, -tipDir.y * 0.004, -tipDir.z * 0.004), '#3a2a1c')));
  const endP = pts[N], endDir = pts[N].clone().sub(pts[N - 1]).normalize();
  const collarPts = [0, 1, 2, 3].map((i) => endP.clone().addScaledVector(endDir, -0.012 + i * 0.012));
  solid.push(rigid(tube(collarPts, (t) => prof(1) * (1.02 + 0.12 * t), () => '#6a4a2a', 15)));
  // the mouth: an inner wall going back into the collar and the soil face
  const inner = tube([endP.clone().addScaledVector(endDir, 0.024), endP.clone().addScaledVector(endDir, -0.012)], () => prof(1) * 0.8, () => '#3c2a1a', 18);
  inner.index.array.reverse();
  inner.computeVertexNormals();
  solid.push(rigid(inner));
  const soilC = endP.clone().addScaledVector(endDir, 0.005);
  solid.push(rigid(clean(new THREE.CircleGeometry(prof(1) * 0.8, 18).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), endDir)).translate(soilC.x, soilC.y, soilC.z), '#2d231b')));
  // the pothos cutting: a few stems up out of the mouth, vines arching over the lip and trailing out and down onto the sideboard
  const up = V(0, 1, 0), side = V(1, 0, 0), m = soilC.clone();
  const lip = (a, b, c) => m.clone().addScaledVector(endDir, a).addScaledVector(up, b).addScaledVector(side, c);
  const vines = [
    // two long vines arch over the lip and trail toward the room (-x) along the sideboard, one a little further along +z
    [lip(0, 0, 0), lip(0.03, 0.05, -0.01), lip(0.07, 0.065, -0.05), lip(0.1, 0.0, -0.1), V(-0.17, 0.012, m.z + 0.03), V(-0.24, 0.007, m.z - 0.07), V(-0.3, 0.007, m.z - 0.16)],
    [lip(0, 0, 0), lip(0.02, 0.06, 0.01), lip(0.05, 0.08, 0.05), lip(0.06, 0.0, 0.09), V(0.07, 0.012, m.z + 0.04), V(0.04, 0.007, m.z + 0.0)],
    [lip(0, 0, 0), lip(0.0, 0.05, -0.02), lip(0.03, 0.095, -0.05), lip(0.07, 0.08, -0.085), lip(0.08, 0.02, -0.11), V(-0.1, 0.012, m.z - 0.06)],
    // short upright shoots out of the soil
    [lip(0, 0, 0), lip(0.0, 0.05, 0.0), lip(0.015, 0.1, 0.02), lip(0.03, 0.135, 0.03)],
    [lip(0, 0, 0.01), lip(0.0, 0.04, 0.02), lip(0.01, 0.08, 0.05), lip(0.02, 0.1, 0.075)],
    [lip(0, 0, -0.01), lip(0.0, 0.045, -0.02), lip(0.02, 0.09, -0.045), lip(0.04, 0.11, -0.07)],
  ];
  vines.forEach((p, i) => {
    const v = pothosVine(p, { count: i < 3 ? 9 : 4, size: i < 3 ? 0.07 : 0.06, tint: '#2c6a27', variegation: '#d6cc5e', radius: 0.0027, seed: 11 + i * 5 });
    solid.push(...v.solid); leaf.push(...v.leaf);
  });
  const g = plantMeshes(solid, leaf, { rough: 0.35, anchor: soilC, reach: 0.35 });
  g.traverse((m) => { if (m.isMesh) m.userData.noCollide = true; });   // (the vent ride from the hall lands among its vines)
  g.position.set(cx, box.min.y + 0.002, cz);
  return g;
}

// ------------------------------------------------------------------ the baby bouncer, after Chan's own
// The cloth atlas: the sling on the left half (heather sage, the white air-mesh panel with its dotted weave, the
// harness bib with its two buckle tabs and centre strap, the legrest flap gathered in rows), a plain sage strip on
// the right for the padded rim and the toy bar. Head at the top of the picture. Returns the colour and its normal
// map (the mesh dots, the weave, the gathers).
function bouncerCloth() {
  const S = 1024, cv = document.createElement('canvas'), hv = document.createElement('canvas');
  cv.width = cv.height = S; hv.width = hv.height = S / 2;
  const x = cv.getContext('2d'), h = hv.getContext('2d');
  h.scale(0.5, 0.5);
  let s = 5;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const rr = (c, px, py, w, hh, r) => { c.beginPath(); c.moveTo(px + r, py); c.arcTo(px + w, py, px + w, py + hh, r); c.arcTo(px + w, py + hh, px, py + hh, r); c.arcTo(px, py + hh, px, py, r); c.arcTo(px, py, px + w, py, r); c.closePath(); };
  x.fillStyle = '#9bae98'; x.fillRect(0, 0, S, S);           // heather: a flat sage with two-tone threads over it
  h.fillStyle = 'rgb(128,128,128)'; h.fillRect(0, 0, S, S);
  for (let k = 0; k < 30000; k++) {
    const px = rnd() * S, py = rnd() * S, horiz = rnd() < 0.5, len = 3 + rnd() * 9, tone = rnd();
    x.fillStyle = tone < 0.4 ? 'rgba(66,82,58,0.22)' : tone < 0.8 ? 'rgba(196,210,176,0.22)' : 'rgba(226,230,212,0.2)';
    horiz ? x.fillRect(px, py, len, 1) : x.fillRect(px, py, 1, len);
    if (k % 4 === 0) { h.fillStyle = tone < 0.5 ? 'rgb(112,112,112)' : 'rgb(146,146,146)'; horiz ? h.fillRect(px, py, len, 1.4) : h.fillRect(px, py, 1.4, len); }
  }
  const mesh = (px, py, w, hh, r) => {   // an air-mesh panel: pale, dotted, sunk a little below the cloth round it
    x.fillStyle = '#eeeef4'; rr(x, px, py, w, hh, r); x.fill();
    h.fillStyle = 'rgb(96,96,96)'; rr(h, px, py, w, hh, r); h.fill();
    x.save(); rr(x, px, py, w, hh, r); x.clip(); h.save(); rr(h, px, py, w, hh, r); h.clip();
    for (let j = 0, yy = py; yy < py + hh; j++, yy += 5) for (let xx = px + (j % 2) * 3; xx < px + w; xx += 6) {
      x.fillStyle = 'rgba(150,150,172,0.42)'; x.beginPath(); x.arc(xx, yy, 1.5, 0, 7); x.fill();
      h.fillStyle = 'rgb(176,176,176)'; h.beginPath(); h.arc(xx, yy, 2.1, 0, 7); h.fill();
    }
    x.restore(); h.restore();
  };
  const seam = (draw) => {   // a stitched seam: a dark groove with a pale dashed thread beside it
    x.strokeStyle = 'rgba(40,52,38,0.45)'; x.lineWidth = 2; draw(x); x.stroke();
    x.strokeStyle = 'rgba(225,230,214,0.5)'; x.setLineDash([7, 5]); x.lineWidth = 1.5; draw(x); x.stroke(); x.setLineDash([]);
    h.strokeStyle = 'rgb(86,86,86)'; h.lineWidth = 3; draw(h); h.stroke();
  };
  mesh(64, 64, 384, 380, 78);                      // the headrest's mesh panel
  mesh(52, 560, 408, 232, 44);                     // the seat mesh under the bib
  // the harness bib: a sage tab across the middle with an ear up at each side for the buckle, and the crotch strap
  const bib = (c) => { c.beginPath(); c.moveTo(40, 470); c.lineTo(112, 470); c.lineTo(112, 408); c.arcTo(112, 392, 130, 392, 18); c.lineTo(188, 392); c.arcTo(212, 392, 212, 416, 22); c.lineTo(212, 470); c.lineTo(300, 470); c.lineTo(300, 416); c.arcTo(300, 392, 324, 392, 22); c.lineTo(382, 392); c.arcTo(400, 392, 400, 410, 18); c.lineTo(400, 470); c.lineTo(472, 470); c.lineTo(472, 560); c.lineTo(40, 560); c.closePath(); };
  x.fillStyle = '#9bae98'; bib(x); x.fill();
  h.fillStyle = 'rgb(150,150,150)'; bib(h); h.fill();
  x.fillStyle = '#9bae98'; x.fillRect(226, 560, 60, 232); h.fillStyle = 'rgb(150,150,150)'; h.fillRect(226, 560, 60, 232);
  seam((c) => { bib(c); });
  seam((c) => { c.beginPath(); c.moveTo(238, 566); c.lineTo(238, 790); c.moveTo(274, 566); c.lineTo(274, 790); });
  seam((c) => rr(c, 64, 64, 384, 380, 78));
  // the legrest flap: plain sage, gathered in soft rows
  x.fillStyle = '#9bae98'; x.fillRect(0, 800, 512, 224); h.fillStyle = 'rgb(128,128,128)'; h.fillRect(0, 800, 512, 224);
  seam((c) => { c.beginPath(); c.moveTo(0, 798); c.lineTo(512, 798); });
  for (let yy = 812; yy < 1024; yy += 15) {
    const g1 = h.createLinearGradient(0, yy, 0, yy + 15); g1.addColorStop(0, 'rgb(148,148,148)'); g1.addColorStop(0.55, 'rgb(108,108,108)'); g1.addColorStop(1, 'rgb(128,128,128)');
    h.fillStyle = g1; h.fillRect(0, yy, 512, 15);
    x.fillStyle = 'rgba(30,40,28,0.07)'; x.fillRect(0, yy + 7 + (yy % 3), 512, 2);
  }
  const map = new THREE.CanvasTexture(cv);
  map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  // the normal map from the height picture
  const N = S / 2, d = h.getImageData(0, 0, N, N).data, hf = (i, j) => d[(((j + N) % N) * N + ((i + N) % N)) * 4];
  const out = new Uint8Array(N * N * 4);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const dx = (hf(i + 1, j) - hf(i - 1, j)) / 255 * 3.2, dy = (hf(i, j + 1) - hf(i, j - 1)) / 255 * 3.2, k = (j * N + i) * 4, inv = 1 / Math.hypot(dx, dy, 1);
    out[k] = (-dx * inv * 0.5 + 0.5) * 255; out[k + 1] = (dy * inv * 0.5 + 0.5) * 255; out[k + 2] = inv * 255; out[k + 3] = 255;
  }
  const normal = new THREE.DataTexture(out, N, N);
  normal.generateMipmaps = true; normal.minFilter = THREE.LinearMipmapLinearFilter; normal.magFilter = THREE.LinearFilter; normal.anisotropy = 4;
  normal.needsUpdate = true;
  return { map, normal };
}

// A tube along a curve whose texture coordinates sit on the atlas's plain sage strip (padded rim, toy bar).
function sageTube(curve, segs, r, radial) {
  const g = new THREE.TubeGeometry(curve, segs, r, radial, false), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.53 + 0.09 * uv.getY(i), 1 - uv.getX(i) * 0.9 - 0.05);
  return g;
}

// The baby bouncer, after the real one (Baby Delight): a white wire frame (two tubes crossed in an X on the
// floor, round rubber feet, a plastic joint at the crossing and a hub at each side of the seat), the heather sage
// sling on it (a puffy padded edge round the head and sides, the white dotted air-mesh panel, the harness bib with its
// two buckles and centre strap, the legrest flap gathered in rows), the padded toy bar clipped into the hubs with two
// soft cream leaf toys on straps. The baked piece's head (the high end) is at -z; its feet end at +z. 2 draws.
function buildBouncer(box) {
  const c = box.getCenter(new THREE.Vector3()), WHITE = 0xf1f1ec, SAGE = 0xffffff;
  const prof = new THREE.CatmullRomCurve3([V(0, 0.415, -0.355), V(0, 0.335, -0.2), V(0, 0.235, 0), V(0, 0.172, 0.14), V(0, 0.118, 0.298)]);
  const half = (t) => 0.213 - 0.03 * smooth(0.55, 1, t);
  const at = (u, t) => {   // the sling's surface: u across (0..1), t from the head (0) to the flap's end (1)
    const p = prof.getPointAt(t), a = u * 2 - 1;
    return [a * half(t), p.y - 0.016 * (1 - a * a) * smooth(0.03, 0.22, t) * (1 - smooth(0.68, 0.95, t)) + 0.006 * a * a * a * a, p.z];
  };
  const NU = 12, NV = 28;
  const sling = paint(sheet(NU, NV, at, (u, t) => [u * 0.5, 1 - t]), SAGE);   // one thin cloth sheet, seen from both sides
  const cloth = [sling];
  // the padded rim: a sage tube round the head corners and up the sides to the hub, over the sling's edge
  const rimPts = [], r0 = 0.09, rT = 0.12, T0 = 0.5, edge = (a, t, lift) => { const q = at((a + 1) / 2, t); return V(q[0] * 0.985, q[1] + lift, q[2]); };
  for (let k = 0; k <= 9; k++) { const t = T0 - (T0 - rT) * (k / 9); rimPts.push(edge(-1, t, 0.009)); }
  for (let k = 1; k <= 5; k++) { const a = (k / 6) * Math.PI / 2; rimPts.push(edge(-1 + 0.2 * (1 - Math.cos(a)) * 1.9, rT - rT * Math.sin(a), 0.009)); }
  for (let k = 5; k >= 1; k--) { const a = (k / 6) * Math.PI / 2; rimPts.push(edge(1 - 0.2 * (1 - Math.cos(a)) * 1.9, rT - rT * Math.sin(a), 0.009)); }
  for (let k = 0; k <= 9; k++) { const t = rT + (T0 - rT) * (k / 9); rimPts.push(edge(1, t, 0.009)); }
  const RIM = 0.019;
  cloth.push(paint(sageTube(new THREE.CatmullRomCurve3(rimPts), 34, RIM, 7), SAGE));
  for (const p of [rimPts[0], rimPts[rimPts.length - 1]]) {   // rounded ends, on plain sage
    const cap = new THREE.SphereGeometry(RIM, 7, 4).translate(p.x, p.y, p.z);
    for (let i = 0; i < cap.attributes.uv.count; i++) cap.attributes.uv.setXY(i, 0.75, 0.5);
    cloth.push(paint(cap, SAGE));
  }
  // the toy bar: a padded tube from hub to hub, arching forward over the seat
  const hubT = 0.545, hub = (sx) => { const q = at(sx < 0 ? 0 : 1, hubT); return V(q[0] + sx * 0.026, q[1] - 0.004, q[2]); };
  const hl = hub(-1), hr = hub(1), barPts = [];
  const arch = [[0, 0.02, 0], [-0.004, 0.07, 0.025], [0.02, 0.112, 0.062], [0.085, 0.146, 0.09], [0.15, 0.157, 0.097]];   // inward, up, forward from a hub
  for (const [dx, dy, dz] of arch) barPts.push(V(hl.x + dx, hl.y + dy, hl.z + dz));
  barPts.push(V(0, hl.y + 0.163, hl.z + 0.101));   // the top of the arch, just above its shoulders
  for (let k = arch.length - 1; k >= 0; k--) { const [dx, dy, dz] = arch[k]; barPts.push(V(hr.x - dx, hr.y + dy, hr.z + dz)); }
  const barCurve = new THREE.CatmullRomCurve3(barPts);
  cloth.push(paint(sageTube(barCurve, 30, 0.012, 7), SAGE));
  // everything white or small: the frame, hubs, buckles, leaf toys
  const parts = [];
  const tube = (pts, r, col, segs = 14) => parts.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, r, 6, false), col));
  const R = 0.0068;
  tube([V(-0.215, 0.02, 0.335), V(-0.19, 0.035, 0.28), V(-0.09, 0.077, 0.13), V(0, 0.092, 0), V(0.09, 0.077, -0.13), V(0.168, 0.035, -0.28), V(0.19, 0.02, -0.335)], R, WHITE);
  tube([V(0.215, 0.02, 0.335), V(0.19, 0.035, 0.28), V(0.09, 0.101, 0.13), V(0, 0.118, 0), V(-0.09, 0.101, -0.13), V(-0.168, 0.035, -0.28), V(-0.19, 0.02, -0.335)], R, WHITE);
  for (const [fx, fz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {   // round rubber feet, lying along the leg
    const ex = fz < 0 ? 0.19 : 0.215, dir = V(fx * ex, 0, fz * 0.335).normalize(), foot = new THREE.CapsuleGeometry(0.0185, 0.034, 2, 6).rotateX(Math.PI / 2).scale(1, 0.86, 1);
    foot.rotateY(Math.atan2(dir.x, dir.z)).translate(fx * (ex + 0.007), 0.0165, fz * 0.343);
    parts.push(paint(foot, 0xf6f6f2));
  }
  const joint = new RoundedBoxGeometry(0.05, 0.05, 0.062, 1, 0.014).translate(0, 0.105, 0);
  parts.push(paint(joint, 0xe8e8e2), paint(new THREE.CylinderGeometry(0.006, 0.006, 0.056, 8).rotateZ(Math.PI / 2).translate(0, 0.105, 0), 0xb6bbc0));
  for (const sx of [-1, 1]) {
    const h = sx < 0 ? hl : hr;
    parts.push(paint(new RoundedBoxGeometry(0.03, 0.058, 0.062, 1, 0.011).translate(h.x, h.y + 0.004, h.z), 0xf4f4f0));   // the side hub the bar clips into
    parts.push(paint(new THREE.CylinderGeometry(0.007, 0.007, 0.004, 8).rotateZ(Math.PI / 2).translate(h.x + sx * 0.016, h.y + 0.004, h.z), 0xc9ccd0));
    tube([V(h.x * 0.92, h.y - 0.024, h.z), V(h.x * 0.55, h.y - 0.09, h.z - 0.02), V(sx * 0.03, 0.105, 0.012)], R, WHITE, 8);   // down from the hub to the joint
    parts.push(paint(rod(V(sx * 0.19, 0.036, 0.28), V(sx * 0.17, 0.104, 0.305), R, 6), WHITE));   // up to the cross tube under the flap
  }
  parts.push(paint(rod(V(-0.185, 0.104, 0.305), V(0.185, 0.104, 0.305), R, 6), WHITE));
  for (const sx of [-1, 1]) parts.push(paint(new RoundedBoxGeometry(0.03, 0.026, 0.03, 1, 0.008).translate(sx * 0.1, 0.104, 0.305), 0xe8e8e2));   // clamps on the cross tube
  // the two white buckles on the harness's ears: an oval, domed, with a ribbed slot, lying on the sling
  for (const u of [0.305, 0.695]) {
    const t = 0.395, p = V(...at(u, t)), p2 = V(...at(u, t + 0.01)), p1 = V(...at(u, t - 0.01));
    const nx = V(1, 0, 0), tz = p2.clone().sub(p1).normalize(), n = new THREE.Vector3().crossVectors(tz, nx).normalize();
    const m = new THREE.Matrix4().makeBasis(nx, n, new THREE.Vector3().crossVectors(nx, n)).setPosition(p.clone().addScaledVector(n, 0.005));
    const dome = new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.021, 0.0085, 0.0165);
    parts.push(paint(dome.applyMatrix4(m), 0xf2f2f0));
    for (const o of [-0.0018, 0.0018]) parts.push(paint(new THREE.BoxGeometry(0.014, 0.0012, 0.0012).translate(0, 0.0087, o).applyMatrix4(m), 0x8f959b));
  }
  // the leaf toys: a strap from the bar, a brown clip, a soft cream leaf with its veins
  const sampled = barCurve.getPoints(240);
  for (const [sx, tip] of [[-1, 0.6], [1, 0]]) {
    const bx = sx * 0.075, bp = sampled.reduce((a, b) => (Math.abs(b.x - bx) < Math.abs(a.x - bx) && b.y > hl.y + 0.1 ? b : a), V(99, 0, 0));
    const top = bp.clone().add(V(0, -0.012, 0.004)), LEN = 0.052, hang = top.y - 0.08;
    parts.push(paint(new THREE.BoxGeometry(0.009, 0.06, 0.002).translate(top.x, top.y - 0.03, top.z + 0.002), 0xe9e4d4));
    parts.push(paint(new RoundedBoxGeometry(0.011, 0.034, 0.005, 1, 0.002).translate(top.x, top.y - 0.06, top.z + 0.003), 0x77603a));
    const leaf = new THREE.SphereGeometry(1, 8, 6);
    { const p = leaf.attributes.position, rx = tip ? 0.03 : 0.024, ry = 0.04;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i); let w = 1 - 0.72 * Math.pow(Math.max(0, y), 1.6);
        if (tip && Math.abs(p.getX(i)) > 0.5 && y > -0.2 && y < 0.5) w *= 0.93 + 0.07 * Math.cos(y * 18);   // the monstera's lobes
        p.setXYZ(i, p.getX(i) * rx * w, y * ry, p.getZ(i) * 0.0075);
      }
      leaf.computeVertexNormals(); }
    const lp = V(top.x, hang - 0.01, top.z + 0.004);
    parts.push(paint(leaf.translate(lp.x, lp.y, lp.z), 0xf3eee0));
    parts.push(paint(new THREE.BoxGeometry(0.0028, 0.072, 0.0016).translate(lp.x, lp.y, lp.z + 0.0072), 0xaaa89c));
    for (const k of [-1, 1]) for (const yy of [-0.012, 0.008]) parts.push(paint(new THREE.BoxGeometry(0.0022, 0.022, 0.0014).rotateZ(k * 0.9).translate(lp.x + k * 0.009, lp.y + yy, lp.z + 0.0068), 0xaaa89c));
  }
  const { map, normal } = bouncerCloth();
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(cloth), std({ map, normalMap: normal, normalScale: new THREE.Vector2(1, 1), roughness: 0.95, metalness: 0, side: THREE.DoubleSide })),
    new THREE.Mesh(merge(parts), std({ roughness: 0.38, metalness: 0 })));
  g.position.set(c.x, 0, c.z);
  return g;
}


// The library props the room places by id (props.glb, layout-baked.js "prop:<id>#n"): each instance is hidden and a stand-in drawn at its place, scale and
// turn (dressSet puts the stand-in's matrix on the prop's), so the plants stay where the layout put them and no baked light map changes.
// The rubber plant: a real Ficus in a ceramic pot on a saucer.
function buildRubberPlant() {
  const { solid, leaf } = rubberPlantParts();
  return plantMeshes(solid, leaf, { rough: 0.4 });
}

// The big Monstera by the kitchen-side wall (act 1 and 4): a moss pole, a climbing stem, shoots from the soil, aerial roots and leaves of every age and size.
function buildMonstera() {
  const { solid, leaf } = monsteraParts();
  return plantMeshes(solid, leaf, { rough: 0.38 });
}

// The marble-pot snake plant keeps its baked leaves (and their light); its low-poly pot, saucer and soil are replaced by a drawn terracotta
// pot standing where the old one's foot was, as wide and as tall.
function buildSnakePot(box, { baked }) {
  const solid = baked.children.find((c) => c.isMesh && /-solid$/.test(c.name));
  keepBaked(baked, (c) => c === solid);
  const pos = solid.geometry.attributes.position, v = new THREE.Vector3(), foot = new THREE.Vector3();
  let n = 0, top = 0, rMax = 0;
  solid.updateMatrix();   // (the model's pot mesh has its own scale and offset inside the prop)
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(solid.matrix); top = Math.max(top, v.y); if (v.y < 0.005) { foot.add(v); n++; } }
  foot.divideScalar(n);
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(solid.matrix); if (v.y < 0.005) rMax = Math.max(rMax, Math.hypot(v.x - foot.x, v.z - foot.z)); }
  const { geos } = potSet(rMax / 0.238, top / 0.286, { pot: '#b4694b', saucer: '#8e5439', soil: '#2d231b' }, 9);
  const g = plantMeshes(geos.map((x) => rigid(x.translate(foot.x, 0, foot.z))), [], { rough: 0.8 });
  return g;
}

// The pothos in a white pot on the toilet tank: a glazed pot with soil, a mound of heart-shaped leaves and vines spilling over the rim and across the tank.
function buildTankPothos() {
  const { geos, soilY } = potSet(0.55, 0.56, { pot: '#f3f1ec', saucer: '#e4e1da', soil: '#2d231b' }, 4);
  const solid = [...geos], leaf = [], V3 = V, rimY = soilY + 0.0, top = 0.17;
  const arc = (a, reach, peak) => [V3(0, soilY, 0), V3(Math.cos(a) * 0.03, soilY + peak * 0.7, Math.sin(a) * 0.03), V3(Math.cos(a) * 0.1, top + peak * 0.5, Math.sin(a) * 0.1),
    V3(Math.cos(a) * 0.15, top * 0.55, Math.sin(a) * 0.15), V3(Math.cos(a + 0.12) * 0.17, 0.02, Math.sin(a + 0.12) * 0.17), V3(Math.cos(a + 0.2) * (0.17 + reach), 0.012, Math.sin(a + 0.2) * (0.17 + reach))];
  [[0.3, 0.11, 0.06], [1.9, 0.14, 0.04], [3.3, 0.09, 0.07], [4.6, 0.13, 0.05], [5.5, 0.1, 0.06]].forEach(([a, reach, peak], i) => {
    const v = pothosVine(arc(a, reach, peak), { count: 7, size: 0.075, tint: '#2c6a27', variegation: '#d6cc5e', radius: 0.0032, seed: 40 + i * 3 });
    solid.push(...v.solid); leaf.push(...v.leaf);
  });
  [[0.8, 0.05], [2.7, 0.06], [4.0, 0.05], [5.2, 0.04]].forEach(([a, h], i) => {
    const c = Math.cos(a), s = Math.sin(a);
    const v = pothosVine([V3(0, soilY, 0), V3(c * 0.02, soilY + 0.07, s * 0.02), V3(c * 0.05, soilY + 0.07 + h, s * 0.05), V3(c * 0.08, soilY + 0.1 + h, s * 0.08)], { count: 4, size: 0.08, tint: '#2c6a27', variegation: '#d6cc5e', radius: 0.0032, seed: 60 + i });
    solid.push(...v.solid); leaf.push(...v.leaf);
  });
  void rimY;
  return plantMeshes(solid, leaf, { rough: 0.4 });
}


// The bedroom's pothos above the bed (act 3): a white planter on a black foot, on a slim walnut ledge (the old shelf under it is deleted by the layout),
// with golden pothos spilling over the front in long vines. The baked planter and the loose hanging leaves (instances of the model's shared leaf
// meshes, only those inside the planter's region) give way. High above the floor, so none of it is solid.
function buildShelfPothos(box, { baked }) {
  const app = baked.parent, REGION = new THREE.Box3(V(box.min.x - 0.85, box.min.y - 0.95, box.min.z - 0.25), V(box.max.x + 0.7, box.max.y + 0.2, box.max.z + 0.2));
  const m4 = new THREE.Matrix4(), p = new THREE.Vector3(), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
  app.traverse((o) => {
    if (!o.isInstancedMesh) return;
    o.updateWorldMatrix(true, false);
    for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, m4); p.setFromMatrixPosition(m4).applyMatrix4(o.matrixWorld); if (REGION.containsPoint(p)) o.setMatrixAt(i, NONE); }
    o.instanceMatrix.needsUpdate = true;
    o.computeBoundingSphere();
  });
  const cx = (box.min.x + box.max.x) / 2, cz = (box.min.z + box.max.z) / 2, y0 = box.min.y, front = box.min.z - 0.045;
  const solid = [], leaf = [];
  solid.push(rigid(lathe([[0, 0], [0.062, 0], [0.068, 0.004], [0.069, 0.034], [0, 0.036]], '#161618', 24).translate(cx, y0, cz)));
  solid.push(rigid(lathe([[0, 0.034], [0.056, 0.034], [0.064, 0.04], [0.071, 0.08], [0.075, 0.115], [0.077, 0.121], [0.073, 0.123], [0.068, 0.12], [0.066, 0.112], [0, 0.112]], '#f1efea', 28).translate(cx, y0, cz)));
  solid.push(rigid(lathe([[0, 0.112], [0.066, 0.108], [0.066, 0.09], [0, 0.09]], '#2d231b', 20).translate(cx, y0 + 0.0, cz)));
  solid.push(rigid(clean(new RoundedBoxGeometry(0.3, 0.016, 0.25, 2, 0.004).translate(cx, y0 - 0.008, cz), '#4a2e1a')));
  for (const sx of [-0.1, 0.1]) solid.push(rigid(clean(new THREE.BoxGeometry(0.012, 0.07, 0.012).translate(cx + sx, y0 - 0.05, cz + 0.1), '#141416')));
  const top = y0 + 0.12;
  const W = (dx, y, z) => V(cx + dx, y, z);
  const vines = [
    // out over the lip, along the shelf front, down and looping back up
    [W(0, top - 0.02, cz), W(-0.02, top + 0.05, cz - 0.04), W(-0.06, top, front), W(-0.14, y0 - 0.06, front), W(-0.26, y0 - 0.22, front), W(-0.42, y0 - 0.4, front), W(-0.58, y0 - 0.56, front), W(-0.7, y0 - 0.6, front), W(-0.8, y0 - 0.46, front - 0.005)],
    [W(0, top - 0.02, cz), W(0.03, top + 0.05, cz - 0.03), W(0.07, top, front), W(0.12, y0 - 0.08, front), W(0.17, y0 - 0.22, front), W(0.22, y0 - 0.36, front), W(0.26, y0 - 0.44, front)],
    [W(0, top - 0.02, cz), W(0, top + 0.06, cz - 0.05), W(-0.03, top + 0.0, front), W(-0.08, y0 - 0.12, front), W(-0.1, y0 - 0.3, front), W(-0.12, y0 - 0.5, front), W(-0.13, y0 - 0.62, front)],
    [W(0, top - 0.02, cz), W(0.01, top + 0.04, cz - 0.02), W(0.05, top + 0.0, front), W(0.09, y0 - 0.1, front), W(0.14, y0 - 0.15, front + 0.01), W(0.3, y0 - 0.14, front + 0.0), W(0.45, y0 - 0.2, front)],
    // short upright shoots
    [W(0.01, top - 0.02, cz), W(0.01, top + 0.04, cz + 0.01), W(0.02, top + 0.09, cz + 0.02), W(0.03, top + 0.12, cz + 0.03)],
    [W(-0.01, top - 0.02, cz), W(-0.02, top + 0.035, cz - 0.01), W(-0.03, top + 0.075, cz), W(-0.045, top + 0.105, cz + 0.01)],
  ];
  vines.forEach((pts, i) => {
    const v = pothosVine(pts, { count: i < 4 ? 13 : 4, size: i < 4 ? 0.07 : 0.055, tint: '#2f6e2a', variegation: '#d8ce60', radius: 0.0026, seed: 90 + i * 7 });
    solid.push(...v.solid); leaf.push(...v.leaf);
  });
  const g = plantMeshes(solid, leaf, { rough: 0.4, anchor: V(cx, top, cz), reach: 0.6 });
  g.traverse((m) => { if (m.isMesh) m.userData.noCollide = true; });
  return g;
}

// The desk's power strip and smart speaker, after Chan's: the baked strip was a white bar with black blobs and the
// speaker a bare grey disc clipping the monitor's leg. Now a white strip on the floor under the desk's back edge (four
// sockets, a switch with a lit red rocker, a mains cable off its end to the wall, the speaker's plug in one socket), and
// a Google Home Mini behind the monitor's stand (a chalk fabric dome on a dark ring, four coloured dots on top) whose
// cable drops over the desk's back edge into the strip. Only the baked strip and disc are hidden: the legs, the top
// and its coaster stay. Two draws: the opaque parts and the lit ones.
function buildDeskPower(box, { baked }) {
  const strip = part(baked, 4), disc = part(baked, 3);
  keepBaked(baked, (c) => c === strip || c === disc);
  const sb = strip ? new THREE.Box3().setFromObject(strip) : box, c = sb.getCenter(new THREE.Vector3());
  const X = c.x, Z = c.z, W = 0.07, H = 0.034, L = 0.28, floor = box.min.y;
  const body = [], dark = [], glow = [], cable = [];
  body.push(paint(new RoundedBoxGeometry(W, H, L, 1, 0.008).translate(X, floor + H / 2, Z), 0xe9e8e3));
  body.push(paint(new RoundedBoxGeometry(W - 0.014, 0.003, L - 0.012, 1, 0.0015).translate(X, floor + H, Z), 0xdad9d4));   // the raised face
  const top = floor + H + 0.0015, sock = [];
  for (let i = 0; i < 4; i++) {
    const z = Z - 0.095 + i * 0.05;
    sock.push(z);
    dark.push(paint(new THREE.BoxGeometry(0.036, 0.003, 0.038).translate(X, top, z), 0x2b2b2e));                // the socket's recess
    for (const dz of [-0.008, 0.008]) dark.push(paint(new THREE.BoxGeometry(0.0035, 0.0012, 0.0014 + 0.006).rotateY(Math.PI / 2).translate(X + 0.004, top + 0.0018, z + dz), 0x0a0a0b));   // two blade slots
    dark.push(paint(new THREE.CylinderGeometry(0.0034, 0.0034, 0.0012, 8).translate(X - 0.0075, top + 0.0018, z), 0x0a0a0b));   // the earth hole
  }
  // the switch at the +z end: a rocker with a lit dot beside it
  const sz = Z + 0.112;
  dark.push(paint(new RoundedBoxGeometry(0.028, 0.004, 0.02, 1, 0.0015).translate(X, top + 0.0005, sz), 0x4a4a4e));
  dark.push(paint(new RoundedBoxGeometry(0.02, 0.0045, 0.012, 1, 0.002).rotateX(-0.25).translate(X, top + 0.0045, sz), 0x1d1d20));
  glow.push(paint(new THREE.CylinderGeometry(0.0028, 0.0028, 0.0012, 8).translate(X + 0.0235, top + 0.0012, sz - 0.0105 + 0.021), 0xff3b2a));
  // feet
  for (const dz of [-0.12, 0.12]) dark.push(paint(new THREE.CylinderGeometry(0.006, 0.006, 0.002, 8).translate(X, floor + 0.001, Z + dz), 0x3a3a3d));
  // the tube a cable makes through its points
  const wire = (pts, r, hex) => cable.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => V(...q)), false, 'catmullrom', 0.3), pts.length * 7, r, 4), hex));
  // the mains cable: out of the -z end, along the floor to the wall and in under the baseboard
  const e = Z - L / 2;
  wire([[X, floor + 0.017, e + 0.006], [X, floor + 0.017, e - 0.03], [X - 0.025, floor + 0.007, e - 0.09], [X - 0.1, floor + 0.007, e - 0.15]], 0.0038, 0xe6e4de);
  // the speaker's plug in the second socket: a block and its cord up and over the desk's back edge
  const pz = sock[1], plugTop = top + 0.036;
  dark.push(paint(new RoundedBoxGeometry(0.026, 0.036, 0.03, 1, 0.004).translate(X, top + 0.016, pz), 0x161618));
  // the Mini, behind the monitor's stand and well clear of its leg: on the desk's back corner
  const mx = X + 0.035, mz = Z, dy = 0.75;   // 0.75 is the desk top
  const R = 0.049, Hm = 0.042;
  body.push(paint(new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(R, Hm, R).translate(mx, dy + 0.004, mz), 0xb7b5af));   // the fabric dome
  dark.push(paint(new THREE.CylinderGeometry(R * 0.93, R * 0.97, 0.005, 24).translate(mx, dy + 0.0025, mz), 0x1c1c1e));                              // the rubber ring
  for (let i = 0; i < 4; i++) {
    const col = [0x4285f4, 0xea4335, 0xfbbc04, 0x34a853][i];
    glow.push(paint(new THREE.SphereGeometry(0.0038, 8, 6).translate(mx, dy + 0.004 + Hm - 0.0006, mz - 0.0135 + i * 0.009), col));
  }
  // its cord: out of the rear (toward the wall), over the back edge of the desk, down to the plug
  const back = box.min.x;
  wire([[mx - R + 0.004, dy + 0.007, mz], [back + 0.02, dy + 0.004, mz], [back - 0.006, dy - 0.012, mz], [back - 0.012, 0.4, mz + 0.004], [back - 0.004, 0.14, mz + 0.01], [X - 0.002, plugTop + 0.012, pz - 0.0]], 0.0028, 0x17171a);
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge([...body, ...dark, ...cable]), std({ roughness: 0.55 })));
  g.add(new THREE.Mesh(merge(glow), new THREE.MeshBasicMaterial({ vertexColors: true })));
  return g;
}

// The hall's reed diffuser: its baked reeds leaned off the bottle's side instead of standing in its neck (Chan,
// Dec 10). The bottle, its oil and its collar stay the baked piece's own; the reeds are new, five thin rattan sticks
// that start low in the oil, pass through the neck's mouth (found from the bottle's highest points) and fan out a
// few degrees each. One draw.
function buildReeds(box, { baked }) {
  const bottle = part(baked, 1), old = part(baked, 3);
  if (!bottle || !old) return new THREE.Group();
  keepBaked(baked, (c) => c === old);
  bottle.updateWorldMatrix(true, false);
  const p = bottle.geometry.attributes.position, v = new THREE.Vector3(), tops = [];
  let topY = -Infinity;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(bottle.matrixWorld); topY = Math.max(topY, v.y); tops.push(v.clone()); }
  const rim = tops.filter((q) => q.y > topY - 0.004), neck = rim.reduce((a, q) => a.add(q), new THREE.Vector3()).multiplyScalar(1 / rim.length);
  const bb = new THREE.Box3().setFromObject(old), reachTop = bb.max.y;
  const pivot = V(neck.x, topY - 0.01, neck.z), parts = [];
  const sticks = [[0.0, 0.0, 0.40, 0xb88945], [1.25, 0.12, 0.36, 0xa67b3c], [2.5, 0.16, 0.42, 0xb88945], [3.75, 0.1, 0.38, 0xa67b3c], [5.0, 0.18, 0.34, 0xb88945]];
  for (const [az, tilt, len, hex] of sticks) {
    const d = V(Math.sin(tilt) * Math.cos(az), Math.cos(tilt), Math.sin(tilt) * Math.sin(az)).normalize();
    const from = pivot.clone().addScaledVector(d, -0.08), to = pivot.clone().addScaledVector(d, Math.min(len, reachTop - pivot.y + 0.02));
    parts.push(paint(rod(from, to, 0.0016, 5), hex));
  }
  const g = new THREE.Group();
  g.add(new THREE.Mesh(merge(parts), std({ roughness: 0.75 })));
  return g;
}

// the step stool's stray flat panel (its first part: a black and white dotted rectangle standing by the desk) goes;
// the stool itself stays
function buildStrayPanel(box, { baked }) {
  const panel = part(baked, 1);
  keepBaked(baked, (c) => c === panel);
  return new THREE.Group();
}

// The lounge chair's woven smiley throw (acts 1 and 4, after Chan's photos): the baked chair stays whole (its seat
// holds act 4's Singing Bowl, its throw keeps its cloth sway and the light bake maps it by name); its woven picture is
// a SURFACES texture (surfaces.js), and this adds only the throw's fringe: loose multicoloured strands knotted
// along both side edges, hanging out and down. Three alpha-cut strand cards fanned about each edge (one flat with
// the throw, one either side of it) in one mesh and one draw; each vertex carries the throw's own cloth weight
// (ambient.y, as Ambient.soft gives the throw), so the fringe ripples and billows with the cloth it hangs from.
let fringeTex = null;
function buildThrowFringe(box, { baked }) {
  baked.visible = true;
  for (const c of baked.children) if (c.isMesh) c.userData.noCollide = !c.visible;   // as it was: the hidden seat pad stays not solid
  const g = new THREE.Group();
  const cloth = baked.children.find((c) => c.isMesh && c.visible && c.material.side === THREE.DoubleSide && c.material.map && c.geometry.attributes.uv);
  if (!cloth) return g;
  cloth.updateWorldMatrix(true, false);
  const pos = cloth.geometry.attributes.position, uv = cloth.geometry.attributes.uv, at = (k) => V(0, 0, 0).fromBufferAttribute(pos, k).applyMatrix4(cloth.matrixWorld);
  let k00 = 0, k11 = 0, k10 = 0, k01 = 0;   // its corners by texture coordinate (u = 0 and u = 1 are its side edges)
  for (let k = 0; k < uv.count; k++) {
    const u = uv.getX(k), v = uv.getY(k), s = (q) => uv.getX(q) + uv.getY(q), d = (q) => uv.getX(q) - uv.getY(q);
    if (u + v < s(k00)) k00 = k; if (u + v > s(k11)) k11 = k; if (u - v > d(k10)) k10 = k; if (u - v < d(k01)) k01 = k;
  }
  const C = [at(k00), at(k01), at(k10), at(k11)], mid = C.reduce((a, p) => a.add(p), V(0, 0, 0)).multiplyScalar(0.25);
  const bb = new THREE.Box3().setFromObject(cloth), top = bb.max.y, tall = Math.max(0.01, bb.max.y - bb.min.y);
  const LEN = LOOK.num('throw-fringe-length', 0.09), TILE = 0.06, ALONG = 14, OUT = 3, FAN = [0, 0.55, -0.55];
  const P = [], N = [], T = [], A = [], I = [];
  for (const [a, b] of [[C[0], C[1]], [C[2], C[3]]]) {   // each side edge, from its top corner down
    const [hi, lo] = a.y > b.y ? [a, b] : [b, a];
    const down = V(0, 0, 0).subVectors(lo, hi), edge = down.length();
    down.normalize();
    const out = V(0, 0, 0).subVectors(hi.clone().lerp(lo, 0.5), mid);
    out.addScaledVector(down, -out.dot(down)).normalize();
    const n = V(0, 0, 0).crossVectors(down, out).normalize();
    FAN.forEach((tilt, layer) => {
      const dir = out.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(n, Math.sin(tilt));
      const base = P.length / 3;
      for (let i = 0; i <= ALONG; i++) {
        const t = 0.015 + 0.985 * i / ALONG, root = hi.clone().lerp(lo, t).addScaledVector(out, -0.004);
        for (let j = 0; j <= OUT; j++) {
          const s = j / OUT, p = root.clone().addScaledVector(dir, LEN * 0.62 * s).addScaledVector(down, LEN * 0.78 * s ** 1.3);
          P.push(p.x, p.y, p.z); N.push(n.x, n.y, n.z);
          T.push(t * edge / TILE + layer * 0.37, 1 - s);
          A.push(0, -THREE.MathUtils.clamp((top - p.y) / tall, 0, 1));   // the throw's cloth weight at this height
        }
      }
      for (let i = 0; i < ALONG; i++) for (let j = 0; j < OUT; j++) {
        const q = base + i * (OUT + 1) + j;
        I.push(q, q + OUT + 1, q + 1, q + 1, q + OUT + 1, q + OUT + 2);
      }
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2));
  geo.setAttribute('ambient', new THREE.Float32BufferAttribute(A, 2));
  geo.setIndex(I);
  if (!fringeTex) {
    fringeTex = new THREE.TextureLoader().load(new URL('../assets/textures/throw-fringe.webp', import.meta.url).href);
    fringeTex.colorSpace = THREE.SRGBColorSpace;
    fringeTex.wrapS = THREE.RepeatWrapping;
    fringeTex.anisotropy = 4;
  }
  const fringe = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: fringeTex, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.95 }));
  fringe.name = 'Throw fringe';
  fringe.userData.noCollide = true;   // loose strands: the jelly passes through them
  g.add(fringe);
  return g;
}

// a stray piece that only spoils the one beside it: hidden and not solid, nothing put in its place
const gone = () => new THREE.Group();

const BUILDERS = [
  ['Candle', buildCandle(-1, ['EMME', 'NEW YORK CITY', 'LYCHEE'])],
  ['Black candle', buildCandle(1, null)],
  ['TV', buildTV],
  ['Soundbar', buildSoundbar],
  ['Shower curtain', buildCurtain],
  ['PC tower', buildPC],
  ['Glass side table', buildSideTable],
  ['Trash and recycling', buildTrashCan],
  ['Nightstand', buildNightstand],
  ['Air purifier', buildAirPurifier],
  ['Bedside floor lamp', buildBedsideLamp],
  ['Bed', buildBed],
  ['Vanity desk', buildVanity],
  ['Caps and hooks', buildHooks],
  ['Thermostat', buildThermostat],
  ['Floor mirror', buildFloorMirror],
  ['Dresser and changing station', buildDresser],
  ['Vanity chair', buildVanityChair],
  ['Diaper pail', buildDiaperPail],
  ['Pet corner', buildPetCorner],
  ['Book stack', buildBooks],
  ['Board books', buildBooks],
  ['Stroller', buildStroller],
  ['Cubby bench', buildCubbyBench],
  ['Task chair', buildTaskChair],
  ['Headphones', buildHeadphones],
  ['Ultrawide monitor', buildMonitorStand],
  ['Keyboard and mouse', buildKeyboard],
  ['Bottle sterilizer', buildSterilizer],
  ['Humidifier', buildHumidifier],
  ['Blender', buildBlender],
  ['Fluted sideboard', buildEntryShoes],   // the hall sideboard stays as it is; the shoes stand on the floor beside it
  ['Spice carousel', gone],         // act 1 (and 4): the silver stack of cans beside the blender, which read as nothing (Chan)
  ['Standing desk', buildDeskPower],
  ['Gear by the end wall', gone],   // act 2's hall: two black blocks and a brown slab beside the stroller (Chan, Dec 10)
  ['Poster', gone],                 // the flat leaf-print rectangle standing under the desk (Chan, Dec 10)
  ['Step stool', buildStrayPanel],
  ['Reed diffuser', buildReeds],
  ['Gold ring', gone],              // act 2: a wooden-looking ring stuck through the sterilizer
  ['Washcloths', gone],             // act 2: flat blobs beside the sterilizer
  ['Glass coffee table', buildCoffeeTable],
  ['Baby play gym', buildPlayGym],
  ['Game console', buildGameConsole],
  ['Media console', buildMediaShelf],
  ['Lighter holder', buildLighters],
  ['Shell_116', buildToiletPaper, { deep: true }],   // the toilet paper roll: one of the bathroom shell's pieces
  ['Anime poster', buildBathroomArt],
  ['Towel bar', buildTowelBar],
  ['Pilea', buildPilea],
  ['Banana vase', buildBananaPlanter],
  ['Pothos planter', buildShelfPothos],
  ['rubberPlant', buildRubberPlant, { prop: true }],   // library props, by id (every instance placed)
  ['monstera', buildMonstera, { prop: true }],
  ['marbleSnake', buildSnakePot, { prop: true }],
  ['pothos', buildTankPothos, { prop: true }],
  ['Baby bouncer', buildBouncer],
  ['Lounge chair', buildThrowFringe],   // keeps the baked chair whole: adds the throw's fringe
];

// the baked pieces it replaces, by node name (the layout editor can't copy these: a copy would be the flat baked one)
export const DRESSED = BUILDERS.filter(([, , o]) => !o?.prop).map(([name]) => THREE.PropertyBinding.sanitizeNodeName(name));

// the library props that have a stand-in (the layout editor can't copy a placed one: the copy would be the blocky prop)
export const DRESSED_PROPS = BUILDERS.filter(([, , o]) => o?.prop).map(([name]) => name);

// The floor under each doorway has a hairline gap at the jambs' feet that showed the sky outside (Chan, Dec 10: the
// bathroom door in act 2 and the bedroom door in act 3; the probe found it at both feet of the bedroom door, 8.07 and 8.99
// along the wall). Fixing the baked floor would change every act's bake, so a dark slab just under the floor closes
// each doorway instead: the wall's thickness wide, from just before the jamb to just past the other. [z from, z to].
const SILLS = { 'door-bedroom': [8.0, 9.15], 'door-bath': [5.98, 7.03], 'door-front': [7.96, 9.04], 'door-laundry': [4.84, 5.78], 'door-coat': [4.9, 5.63] };
function plugSills(scene, app) {
  for (const [name, [z0, z1]] of Object.entries(SILLS)) {
    const door = app.children.find((o) => o.name === name);
    if (!door || door.userData.sill) continue;
    door.userData.sill = true;
    const at = door.getWorldPosition(new THREE.Vector3());
    const slab = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, z1 - z0), new THREE.MeshStandardMaterial({ color: 0x1b1612, roughness: 1 }));
    slab.position.set(at.x, -0.004 - 0.025, (z0 + z1) / 2);
    slab.name = `${name}-sill`;
    slab.userData.noCollide = true;
    scene.add(slab);
  }
}

// Hide each baked piece we have a builder for and put the detailed one in its place.
// Call after the layout is applied and before the collision world is built (boot:
// every loaded act is present, since acts reload the page rather than stream in).
// Returns nothing; safe to call again (already-dressed pieces are skipped).
// A tight core and two soft rings under a foot. Positions are in room metres.
// All the footprints in a loaded part share one transparent draw and no texture.
function contactShadows() {
  const positions = [], colours = [], indices = [], N = 12;
  function foot(x, y, z, rx, rz = rx, yaw = 0) {
    const start = positions.length / 3, c = Math.cos(yaw), s = Math.sin(yaw);
    for (const [pad, alpha] of [[-0.003, 0.44], [0.004, 0.28], [0.014, 0.1], [0.034, 0]]) {
      const row = positions.length / 3;
      for (let i = 0; i < N; i++) {
        const a = i * 2 * Math.PI / N, u = (rx + pad) * Math.cos(a), v = (rz + pad) * Math.sin(a);
        positions.push(x + c * u - s * v, y + 0.00045, z + s * u + c * v);
        colours.push(0, 0, 0, alpha);
        const j = row + i, k = row + (i + 1) % N;
        if (row > start) indices.push(j - N, k, j, j - N, k - N, k);
        else if (i > 0 && i < N - 1) indices.push(start, k, j);
      }
    }
  }
  function addTo(scene) {
    if (!positions.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colours, 4));
    geo.setIndex(indices);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }));
    mesh.name = 'Furniture contact shadows';
    mesh.userData.noCollide = true;
    scene.add(mesh);
  }
  return { foot, addTo };
}

export function dressSet(scene, root, { tvScreensaver = false } = {}) {
  const shadows = contactShadows();
  const app = root.getObjectByName('Apartment') || root;
  for (const [name, build, { deep = false, prop = false } = {}] of BUILDERS) {
    const want = THREE.PropertyBinding.sanitizeNodeName(name);
    // a library prop: every instance the layout placed; a baked piece: the one node of that name
    const pieces = prop ? app.children.filter((o) => o.userData.prop === name) : [[...app.children].find((o) => o.name === want) || (deep ? app.getObjectByName(want) : null)];
    for (const baked of pieces) {
      if (!baked || baked.userData.dressed) continue;
      const box = new THREE.Box3().setFromObject(baked, true);
      if (box.isEmpty()) continue;
      baked.visible = false;
      baked.userData.dressed = true;
      baked.traverse((m) => { if (m.isMesh) m.userData.noCollide = true; });   // not shown, not solid: the replacement is
      const g = build(box, { screensaver: tvScreensaver, baked, contact: shadows.foot });   // (a builder may show again what it keeps of the baked piece)
      if (baked.userData.home) baked.userData.home.v = baked.visible;   // the layout editor's "put back" keeps it as it is now
      baked.userData.standIn = g;          // what an Elite standing in for the piece hides (elites.js)
      g.name = want;                       // stage treatments look pieces up by this name (traversal.js)
      g.userData.standInOf = want;         // main.js gives it the ambient sway its baked piece had
      if (prop) { baked.updateWorldMatrix(true, false); baked.matrixWorld.decompose(g.position, g.quaternion, g.scale); }   // built at the prop's origin, put where the prop stands
      scene.add(g);
    }
  }
  shadows.addTo(scene);
  plugSills(scene, app);
  // a piece that carries another (the coffee table, its books) puts it in place once both are built
  for (const g of scene.children) {
    const carry = g.userData.carry, other = carry && scene.children.find((o) => o.name === carry.name && o !== g);
    if (other && !other.userData.carried) { carry.place(other); other.userData.carried = true; }
  }
}
