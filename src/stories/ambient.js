// Ambient life (src/ambient.js): plants sway and glasses shiver in the room's shared shader patch.
import * as THREE from 'three';
import { G, V, fresh, tp, step, ok, stub, record, story } from './kit.js';
import { AMBIENT_VERTEX, FIRM, HANG, ROCK, SOFT } from '../ambient.js';
import { bus } from '../events.js';
import { moves } from '../static-batch.js';
import { GLOW_KIND } from '../treasure-glow.js';
import { juice } from '../juice.js';

// the plants every act-1 room has (act 4 is the same room: the same list)
const ACT1_PLANTS = ['Aloe', 'Monstera', 'Pilea', 'Pothos', 'Rubber_plant', 'Snake_plant', 'Tall_snake_plant'];
const marked = (kind) => G().ambient.pieces.filter((p) => p.userData.ambient === kind);
const baseName = (n) => n.replace(/(\.\d+|_\d+)+$/, '');

// how the marks sit: plants move above the pot only, glasses all over, and no batch is split by them
function marks() {
  const { statics } = G(), out = { plants: [], glasses: marked('rattle').map(p => baseName(p.name)), still: [], mixed: [] };
  for (const p of marked('sway')) {
    let top = 0, pot = 0;
    p.traverse((o) => {
      const a = o.isMesh && o.geometry.attributes.ambient;
      if (!a) return;
      let most = 0;
      for (let i = 0; i < a.count; i++) most = Math.max(most, a.getX(i));
      top = Math.max(top, most);
      if (most === 0) pot++;
    });
    out.plants.push(baseName(p.name));
    // (a stand-in pot with no leaves of its own is all rigid by design; its plant's leaves are the baked ones beside it)
    if (top < 0.5 && !p.userData.standInOf) out.still.push(p.name);
  }
  // a material drawn in a batch with the mark and in another without it would have cost a draw
  const by = new Map();
  for (const b of statics.batches) {
    const k = b.batch.material.uuid, has = !!b.batch.geometry.attributes.ambient;
    if (!by.has(k)) by.set(k, new Set());
    by.get(k).add(has);
  }
  for (const [k, s] of by) if (s.size > 1) out.mixed.push(k);
  return out;
}

story('ambient/sink-cupboard-is-empty', {
  about: 'The open shelves are empty. The cabinet back and shelf, counter, water filter and Elite Mug remain.',
  setup() { fresh({ elites: false }); },
  play() {
    const room = G().APT.root;
    const missing = ['Kitchen', 'Gray_mug_1', 'Gray_mug_4', 'Water_filter_pitcher', 'Mug'].filter(n => !room.getObjectByName(n));
    const left = ['Gray_mug_2', 'Gray_mug_3', 'Glass_mug', 'White_mug', 'Shot_glasses', 'Antler_mask'].filter(n => room.getObjectByName(n));
    return ok(!missing.length && !left.length, { missing, left });
  },
});

story('ambient/plants-and-glasses-are-marked', {
  about: 'Every act-1 plant sways above its pot and the glassware can shiver; the marks never split a furniture batch, so no draw is added.',
  setup() { fresh({ elites: false }); },
  play() {
    const m = marks(), missing = ACT1_PLANTS.filter((n) => !m.plants.includes(n));
    return ok(!missing.length && m.glasses.includes('Water_filter_pitcher') && m.glasses.includes('Crystal_pitcher') && !m.still.length && !m.mixed.length, { ...m, plants: m.plants.length, missing });
  },
});

story('ambient/act4-sways-like-act1', {
  about: "Act 4 is act 1's room at dawn: the same plants sway and the same glasses shiver, and no batch is split.",
  act: 4,
  setup() { fresh({ elites: false }); },
  play() {
    const m = marks(), missing = ACT1_PLANTS.filter((n) => !m.plants.includes(n));
    return ok(!missing.length && m.glasses.includes('Water_filter_pitcher') && m.glasses.includes('Crystal_pitcher') && !m.still.length && !m.mixed.length, { ...m, plants: m.plants.length, missing });
  },
});

// The room drawn small from a camera on a plant, with the clock and the gusts set by hand
const target = {};
function shot(piece, { time, gust = 0, calm = false, hem = false }) {
  const { APT, ambient, statics } = G(), R = APT.renderer, u = ambient.uniforms;
  const box = new THREE.Box3().setFromObject(piece), c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  const cam = target.cam ||= new THREE.PerspectiveCamera(40, 1, 0.01, 10);
  if (hem) {   // a hanging seen edge-on at its hem (along its long side), so a ripple across it shows sideways
    const s = box.getSize(new THREE.Vector3()), long = s.x > s.z ? V(1, 0, 0) : V(0, 0, 1);
    c.y = box.min.y + 0.1;
    cam.position.copy(c).addScaledVector(long, 0.55).add(V(0, 0.1, 0)); cam.far = 4;
  } else cam.position.copy(c).add(V(0.7, 0.35, 0.7).multiplyScalar(size));
  cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
  ambient.calm = () => calm;
  ambient.update(0, V(99, 0, 99), 0);   // (the jelly far off: only the gust set below)
  u.ambientTime.value = time;
  u.ambientGust.value.forEach((g) => g.set(0, 0, 0, 0));
  u.ambientGust.value[1].set(c.x + (hem ? 0 : 0.05), c.y, c.z + (hem ? 0.05 : 0), gust);
  const was = [statics.camera, R.getRenderTarget()];
  statics.camera = cam; statics.at.pos.x = Infinity; statics.sync();   // the batches culled for this camera
  target.rt ||= new THREE.WebGLRenderTarget(192, 192);
  const px = new Uint8Array(192 * 192 * 4);
  try { R.setRenderTarget(target.rt); R.render(APT.scene, cam); R.readRenderTargetPixels(target.rt, 0, 0, 192, 192, px); }
  finally { statics.camera = was[0]; statics.at.pos.x = Infinity; R.setRenderTarget(was[1]); }
  return px;
}
const moved = (a, b) => { let n = 0; for (let i = 0; i < a.length; i += 4) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) n++; return n; };

story('ambient/plants-answer-a-gust', {
  about: 'A Monstera sways a little on its own and bends away from a gust; with Reduce effects on it holds its rest pose, gust or not, and nothing is uploaded for it.',
  readback: true,
  setup() { fresh({ elites: false }); tp(3.2, 0.05, 3.0, 0.8); step(2); },
  play() {
    const { ambient } = G(), plant = marked('sway').find((p) => baseName(p.name) === 'Monstera');
    if (!plant) return ok(false, { plant: 'no Monstera marked' });
    const calm = ambient.calm, versions = () => ambient.pieces.flatMap((p) => { const v = []; p.traverse((o) => o.isMesh && o.geometry.attributes.ambient && v.push(o.geometry.attributes.ambient.version)); return v; }).join();
    const v0 = versions();
    try {
      const a = shot(plant, { time: 1 }), idle = moved(a, shot(plant, { time: 2.6 }));
      const gusted = moved(a, shot(plant, { time: 1, gust: 1 }));
      const r = shot(plant, { time: 1, calm: true }), held = moved(r, shot(plant, { time: 2.6, gust: 1, calm: true }));
      step(60);
      const uploads = v0 === versions() ? 0 : 1;
      return ok(idle > 0 && gusted > 0 && held === 0 && uploads === 0, { idle, gusted, held, uploads });
    } finally { ambient.calm = calm; }
  },
});

story('ambient/hits-and-the-jelly-make-gusts', {
  about: "The jelly moving is a gust round itself and still is none; a big hit landing (a Boss slam) is a gust that dies away, a small one isn't.",
  setup() { fresh({ elites: false }); tp(3.2, 0.05, 3.0, 0.8); step(2); },
  play() {
    const { ambient, fx, player } = G(), g = ambient.uniforms.ambientGust.value;
    stub(player, 'update', () => {});
    player.velocity.set(0, 0, 0); step(1);
    const still = g[0].w;
    player.velocity.set(0.8, 0, 0); step(1);
    const moving = g[0].w, near = Math.hypot(g[0].x - player.position.x, g[0].y - player.position.y, g[0].z - player.position.z) < 1e-6;
    g.forEach((x, i) => i && (x.w = 0));
    fx.impact(player.position.clone(), 0xffffff, 0.01, 0);
    const small = Math.max(g[1].w, g[2].w, g[3].w);
    fx.impact(player.position.clone(), 0xffffff, 0.08, 0);
    const big = Math.max(g[1].w, g[2].w, g[3].w);
    step(60);
    const later = Math.max(g[1].w, g[2].w, g[3].w);
    return ok(still === 0 && moving > 0.9 && near && small === 0 && big > 0.9 && later === 0, { still, moving, near, small, big, later });
  },
});

// ---- cloth: curtains and shades (A2)
const hangs = (name) => G().ambient.pieces.filter((p) => p.userData.ambient === 'cloth' && baseName(p.name) === name);
const clothOf = (p) => { const out = []; p.traverse((o) => { const a = o.isMesh && o.geometry.attributes.ambient; if (a) out.push(a); }); return out; };
// every hanging: its vertices move toward the hem and never at the rail, and no batch is split by the mark
function clothMarks(name) {
  const pieces = hangs(name), bad = [];
  let hem = 0, rail = 0;
  for (const p of pieces) for (const a of clothOf(p)) for (let i = 0; i < a.count; i++) {
    const y = a.getY(i);
    if (y > 0 || (a.getX(i) !== 0 && y > -2)) bad.push(p.name);   // (a sheer panel's x is its room behind and in front: roomAround)
    if (y < -0.95) hem++;
    if (y === 0) rail++;
  }
  return { pieces: pieces.length, hem, rail, bad: bad.length };
}
const hangStory = (id, about, name, act) => story(id, {
  about, act,
  setup() { fresh({ elites: false }); },
  play() {
    const m = clothMarks(name), { statics } = G(), by = new Map();
    for (const b of statics.batches) { const k = b.batch.material.uuid; (by.get(k) || by.set(k, new Set()).get(k)).add(!!b.batch.geometry.attributes.ambient); }
    const mixed = [...by.values()].filter((s) => s.size > 1).length;
    return ok(m.pieces > 0 && m.hem > 0 && m.rail > 0 && !m.bad && !mixed, { ...m, mixed });
  },
});
hangStory('ambient/curtains-hang-from-the-rail-act-2', 'The shower curtain is pinned at its rod and free at the hem; the mark splits no batch.', 'Shower_curtain', 2);
hangStory('ambient/curtains-hang-from-the-rail-act-3', 'The sheer curtains are pinned at their rail and free at the hem; the mark splits no batch.', 'Sheer_curtain', 3);
hangStory('ambient/roller-shades-hang-from-the-rail', "The roller shades (act 1, and act 4 is the same room) swing from their rail; the mark splits no batch.", 'Roller_shade');
hangStory('ambient/gray-towel-hangs-from-its-bar', 'The bathroom towel is pinned at its bar and free at the hem; the mark splits no batch.', 'Gray_towel', 2);
hangStory('ambient/drawstring-bag-hangs-from-its-top', 'The drawstring bag is pinned at its top and free at the hem; the mark splits no batch.', 'Drawstring_bag', 2);
hangStory('ambient/dish-cloth-hangs-from-its-top', 'The kitchen dish cloth (acts 1 and 4) is pinned at its top and free at the hem; the mark splits no batch.', 'Dish_cloth');
hangStory('ambient/act4-shades-match-act1', "Act 4 is act 1's room: its roller shades swing the same way.", 'Roller_shade', 4);

story('ambient/curtain-ripples-billows-and-holds-still-when-calm', {
  about: 'The shower curtain ripples a little on its own and billows out of the way when the jelly passes it; with Reduce effects on it holds its rest pose.',
  act: 2,
  readback: true,
  setup() { fresh({ elites: false }); step(2); },
  play() {
    const { ambient } = G(), curtain = hangs('Shower_curtain')[0];
    if (!curtain) return ok(false, { curtain: 'not marked' });
    const calm = ambient.calm;
    try {
      const a = shot(curtain, { time: 1, hem: true }), idle = moved(a, shot(curtain, { time: 2.6, hem: true }));
      const gusted = moved(a, shot(curtain, { time: 1, gust: 1, hem: true }));
      const held = moved(shot(curtain, { time: 1, calm: true, hem: true }), shot(curtain, { time: 2.6, gust: 1, calm: true, hem: true }));
      return ok(idle > 0 && gusted > 0 && held === 0, { idle, gusted, held });
    } finally { ambient.calm = calm; }
  },
});

story('ambient/clog-fight-curtain-still-faint-and-moving', {
  about: "The Clog's see-through shower curtain keeps its ripple when the fight fades it: the faint copy runs the same shader.",
  act: 2,
  setup() { fresh({ elites: false }); },
  play() {
    const curtain = hangs('Shower_curtain')[0];
    if (!curtain) return ok(false, { curtain: 'not marked' });
    const mats = []; curtain.traverse((o) => o.isMesh && o.geometry.attributes.ambient && mats.push(o.material));
    return ok(mats.length > 0 && mats.every((m) => m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile && m.defaultAttributeValues?.ambient), { patched: mats.length });
  },
});

// ---- joints and the sheer curtains (B1): what the room's own shader does to a vertex, read back
// The real ambientOffset (AMBIENT_VERTEX) run on chosen points: each point's world position, normal and `ambient` mark
// in, its offset (m, world) out, one pixel each of a float target. The same code the room draws with, on the same uniforms.
const probe = (() => {
  let mat, rt;
  return (pts, eye = null) => {
    const { APT } = G(), R = APT.renderer, W = 256, H = Math.max(1, Math.ceil(pts.length / W));
    mat ||= new THREE.ShaderMaterial({
      uniforms: G().ambient.uniforms,
      vertexShader: AMBIENT_VERTEX + `
        attribute float cell; uniform vec2 probeSize; uniform vec4 probeEye; varying vec3 vOff;
        void main() {
          vOff = probeEye.w > 0.0 ? vec3(ambientSheen(position, normal, probeEye.xyz)) : ambientOffset(position, normal);
          float c = mod(cell, probeSize.x), r = floor(cell / probeSize.x);
          gl_Position = vec4((c + 0.5) / probeSize.x * 2.0 - 1.0, (r + 0.5) / probeSize.y * 2.0 - 1.0, 0.0, 1.0);
          gl_PointSize = 1.0;
        }`,
      fragmentShader: 'varying vec3 vOff; void main() { gl_FragColor = vec4(vOff, 1.0); }',
    });
    mat.uniforms.probeEye = { value: eye ? new THREE.Vector4(eye.x, eye.y, eye.z, 1) : new THREE.Vector4(0, 0, 0, 0) };
    mat.uniforms.probeSize = { value: new THREE.Vector2(W, H) };
    if (!rt || rt.height !== H) { rt?.dispose(); rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flatMap((q) => q.p), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pts.flatMap((q) => q.n || [0, 0, 1]), 3));
    g.setAttribute('ambient', new THREE.Float32BufferAttribute(pts.flatMap((q) => q.a), 2));
    g.setAttribute('cell', new THREE.Float32BufferAttribute(pts.map((_, i) => i), 1));
    const pointsObj = new THREE.Points(g, mat), scene = new THREE.Scene(), cam = new THREE.OrthographicCamera();
    pointsObj.frustumCulled = false; scene.add(pointsObj);
    const was = R.getRenderTarget(), px = new Float32Array(W * H * 4);
    try { R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(scene, cam); R.readRenderTargetPixels(rt, 0, 0, W, H, px); }
    finally { R.setRenderTarget(was); g.dispose(); }
    return pts.map((_, i) => V(px[4 * i], px[4 * i + 1], px[4 * i + 2]));
  };
})();
story('ambient/fibres-and-leaves-catch-light', {
  about: 'The room shader gives velvet more grazing light than plain cloth. Thin leaves light from the opposite side, with no change on a pot or wall.',
  readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const p = [0, 0, 0], n = [0, 0, 1];
    const [flat, fabric, velvet, through, pot] = probe([
      { p, n, a: [0, 0] }, { p, n: [0, 1, 0], a: [2, 0] }, { p, n: [0, 1, 0], a: [2, 1] },
      { p, n, a: [1, 0] }, { p, n, a: [0, 0] },
    ], V(0, 0, 1)).map((v) => v.x);
    const [face, front] = probe([{ p, n, a: [2, 1] }, { p, n, a: [1, 0] }], V(0, 0, -1)).map((v) => v.x);
    return ok(velvet > fabric && fabric > 0 && through > 0 && !flat && !pot && !front && !face, { fabric, velvet, through, flat, pot, face, front });
  },
});

story('ambient/leaf-brush-is-local', {
  about: 'A bell resting beside a leaf parts it gently without moving foliage a metre above it or moving the pot.',
  readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { ambient } = G(), u = ambient.uniforms, wake = u.ambientGust.value[0], saved = wake.clone(), on = u.ambientOn.value;
    const pts = [{ p: [0.026, 0.02, 0], a: [1, 0] }, { p: [0.026, 1, 0], a: [1, 0] }, { p: [0.026, 0.02, 0], a: [0, 0] }];
    try {
      u.ambientOn.value = 1;
      wake.set(3, 0, 0, 0); const far = probe(pts);
      wake.set(0, 0, 0, 0); const near = probe(pts);
      const shift = near[0].x - far[0].x;
      return ok(shift > 0.002 && shift < 0.014 && near[1].equals(far[1]) && near[2].length() === 0, { shift });
    } finally { wake.copy(saved); u.ambientOn.value = on; }
  },
});

story('ambient/keyboard-press-and-release', {
  about: 'A cap clicks once, stays down and eases back up without changing the collider. Adjacent keys and Reduce effects stay still.',
  readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, ambient } = G(), keys = ambient.uniforms.ambientKeys.value, calm = ambient.calm;
    let mesh;
    APT.scene.traverse((o) => { if (o.userData.keyboard) mesh = o; });
    if (!mesh) return ok(false, { missing: true });
    const { caps, height } = mesh.userData.keyboard, a = mesh.geometry.attributes.ambient;
    const ids = new Set(); for (let i = 0; i < a.count; i++) ids.add(a.getY(i));
    const pt = V(caps[0].x, height, caps[0].z), events = record('stir'), pos = mesh.geometry.attributes.position, version = pos.version;
    const probes = [2, 3].map((id) => ({ p: pt.toArray(), a: [0, id] }));
    try {
      ambient.calm = () => false;
      keys.set(0, 0, 0, 0);
      for (let i = 0; i < 8; i++) ambient.update(1 / 60, pt, 0, mesh);
      const [down, still] = probe(probes).map((v) => v.y);
      ambient.update(1 / 60, pt, 0);
      const easing = probe(probes)[0].y;
      for (let i = 0; i < 24; i++) ambient.update(1 / 60, pt, 0);
      const up = probe(probes)[0].y;
      ambient.calm = () => true; ambient.update(1 / 60, pt, 0, mesh);
      const taps = events.filter((e) => e.kind === 'key').length;
      return ok(ids.size === caps.length + 1 && taps === 1 && down < -0.002 && still === 0 && easing > down && easing < 0 && up === 0 && keys.length() === 0 && pos.version === version,
        { taps, down, still, easing, up, caps: caps.length, ids: ids.size });
    } finally { ambient.calm = calm; keys.set(0, 0, 0, 0); ambient.update(0, G().player.position, 0); }
  },
});

const joints = (kind) => G().ambient.joints.filter((j) => !kind || j.kind === kind);
// every vertex of a joint's meshes: world position and its mark
function jointPoints(j) {
  const out = [], v = new THREE.Vector3();
  j.piece.traverse((o) => {
    const a = o.isMesh && o.geometry.attributes.ambient;
    if (!a || a.getX(0) !== -(j.slot + 1)) return;
    const pos = o.geometry.attributes.position;
    for (let k = 0; k < pos.count; k++) { v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld); out.push({ p: [v.x, v.y, v.z], a: [a.getX(k), a.getY(k)] }); }
  });
  return out;
}
// drive the room's clock and springs by hand: the jelly far off, `gust` (a point and how hard) held on gust 1 the whole time
function drive(seconds, gust = null, dt = 1 / 60) {
  const { ambient } = G(), g = ambient.uniforms.ambientGust.value;
  for (let t = 0; t < seconds; t += dt) {
    g.forEach((x) => x.set(0, 0, 0, 0));
    if (gust) g[1].set(gust.x, gust.y, gust.z, gust.w ?? 1);
    ambient.update(dt, V(99, 0, 99), 0);
  }
}
const angle = (j) => G().ambient.uniforms.ambientTurn.value[j.slot].length();
const DEG = Math.PI / 180;
// a gust just beside a joint (on its -x side unless told), so it pushes the joint toward +x
const beside = (j, dir = V(1, 0, 0), d = 0.05) => ({ x: j.at.x - dir.x * d, y: j.at.y, z: j.at.z - dir.z * d, w: 1 });
function moving(run) {   // the room unheld for a story (Reduce effects off), put back after
  const { ambient } = G(), calm = ambient.calm;
  ambient.calm = () => false;
  try { return run(ambient); } finally { ambient.calm = calm; drive(0.02); }
}

story('ambient/hanging-things-swing-and-settle', {
  about: "Act 1's hanging ornaments (the wind chime, the jellyfish and UFO ornaments, the hot-air balloon) swing a few degrees from where they hang on their own, up to about 12 in a gust, and settle back; the wind chime's gust is a 'stir' (its notes). Under Reduce effects they hold their rest pose.",
  readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const names = [...new Set(joints('hang').map((j) => baseName(j.piece.name)))].sort(), missing = HANG.filter((n) => !names.includes(n));
    const chime = joints('hang').find((j) => baseName(j.piece.name) === 'Wind_chime');
    if (!chime) return ok(false, { names, missing });
    const stirs = record('stir');
    return moving((ambient) => {
      drive(0.5); let idle = 0;
      for (let i = 0; i < 300; i++) { drive(1 / 30); idle = Math.max(idle, angle(chime)); }
      let gust = 0;
      for (let i = 0; i < 60; i++) { drive(1 / 60, beside(chime)); gust = Math.max(gust, angle(chime)); }
      const tipped = ambient.uniforms.ambientTurn.value[chime.slot].z > 0;   // the bottom swings along +x, away from the gust
      drive(12);
      const settled = chime.s.length() / DEG;
      // drawn: the chime's bottom moves, swung, and not at all under Reduce effects
      chime.s.set((12 - 4) * DEG, 0); chime.v.set(0, 0); ambient.update(0, V(99, 0, 99), 0);
      const pts = jointPoints(chime), low = pts.reduce((a, b) => (b.p[1] < a.p[1] ? b : a));
      const swung = probe([low])[0].length();
      ambient.calm = () => true; drive(0.1, beside(chime));
      const held = probe(pts).reduce((m, o) => Math.max(m, o.length()), 0);
      const heard = stirs.some((s) => s.kind === 'hang' && baseName(s.name) === 'Wind_chime');
      return ok(!missing.length && idle > 2 * DEG && idle < 5 * DEG && gust > 8 * DEG && gust <= 12 * DEG + 1e-6 && tipped && settled < 0.5 && swung > 0.03 && held === 0 && heard,
        { names, missing, idle: idle / DEG, gust: gust / DEG, tipped, settled, swung, held, heard });
    });
  },
});

story('ambient/doors-shiver-without-moving-their-collider', {
  about: 'A big hit beside the front door makes its leaf shiver on its hinge (at most 1 cm at its free edge) and settle, with a rattle; nothing but the drawing moves: the door\'s matrices, its collider\'s bounds and the bugs\' map are as they were. A small hit is no shiver.',
  readback: true,
  setup() { fresh({ elites: false }); tp(3.2, 0.05, 3.0, 0.8); step(2); },
  play() {
    const { APT, fx, world } = G(), door = joints('hinge').find((j) => j.piece === APT.doors.front?.node), names = joints('hinge').map((j) => j.piece.name).sort();
    if (!door) return ok(false, { names });
    const stirs = record('stir'), meshes = [];
    door.piece.traverse((o) => o.isMesh && meshes.push(o));
    const mats = () => meshes.map((m) => m.matrixWorld.elements.join()).join('|'), m0 = mats(), moved0 = moves;
    const ids = world.colliders.map((c, i) => (meshes.includes(c.mesh || c) ? i : -1)).filter((i) => i >= 0);
    const bounds = () => ids.map((i) => world.sweepBounds[i]?.box && [...world.sweepBounds[i].box.min.toArray(), ...world.sweepBounds[i].box.max.toArray()].join()).join('|'), b0 = bounds();
    return moving((ambient) => {
      const out = V(door.edge.z, 0, -door.edge.x).normalize(), hit = door.at.clone().addScaledVector(out, 0.3);
      fx.impact(hit.clone(), 0xffffff, 0.01, 0); drive(0.05);
      const small = angle(door);
      fx.impact(hit.clone(), 0xffffff, 0.08, 0);
      let most = 0, sign = 0, edge = 0;
      for (let i = 0; i < 20; i++) {
        drive(1 / 60);
        const a = ambient.uniforms.ambientTurn.value[door.slot].y;
        if (Math.abs(a) > most) { most = Math.abs(a); sign ||= Math.sign(a); }
        if (i === 1) edge = probe(jointPoints(door)).reduce((m, o) => Math.max(m, o.length()), 0);   // drawn: the free edge moves, by at most a centimetre
      }
      drive(3);
      const settled = angle(door);
      const rattled = stirs.some((s) => s.kind === 'hinge' && s.name === door.piece.name);
      return ok(names.length === 5 && small === 0 && most * door.width > 0.004 && most * door.width <= 0.01 + 1e-6 && edge > 0.001 && edge <= 0.0101 && settled < 1e-5 && sign === -1 && rattled
        && mats() === m0 && moves === moved0 && bounds() === b0,
        { names, small, edgeCm: most * door.width * 100, drawnCm: edge * 100, settled, sign, rattled, matrices: mats() === m0, moves: moves - moved0, bounds: bounds() === b0, colliders: ids.length });
    });
  },
});

story('ambient/ajar-doors-drift-in-the-wake', {
  about: "Act 2's two closet doors stand ajar: they lean a touch as the jelly swims past and drift back; the shut ones don't, and none of it moves a collider.",
  act: 2,
  setup() { fresh({ elites: false }); },
  play() {
    const ajar = joints('hinge').filter((j) => j.drift).map((j) => j.piece.name).sort(), shut = joints('hinge').filter((j) => !j.drift);
    const door = joints('hinge').find((j) => j.drift);
    if (!door) return ok(false, { ajar });
    const moved0 = moves;
    for (const j of joints('hinge')) j.amp = 0;   // (a shiver an earlier story's hit left fades but never reaches 0)
    return moving((ambient) => {
      const g = ambient.uniforms.ambientGust.value;
      drive(3);   // (any shiver from before settled)
      let most = 0;
      for (let i = 0; i < 90; i++) { ambient.update(1 / 60, door.at, 0.8); g.forEach((x, k) => k && x.set(0, 0, 0, 0)); most = Math.max(most, angle(door)); }
      const shutStill = shut.every((j) => angle(j) === 0);
      drive(10);
      const back = angle(door);
      return ok(ajar.join() === 'door-coat,door-laundry' && most * door.width > 0.001 && most * door.width <= 0.0101 && shutStill && back < 1e-4 && moves === moved0,
        { ajar, driftCm: most * door.width * 100, shutStill, back, moves: moves - moved0 });
    });
  },
});

story('ambient/light-bottles-rock-on-a-gust', {
  about: "Act 2's light bottles (mouthwash, lotion, the small and spray bottles; the paper towels from act 1's kitchen) tip away from a gust about the rim of their base (a few degrees, the base planted) and wobble back upright; the soap dispenser is an Elite and nothing shaped like it moves.",
  act: 2,
  readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const names = [...new Set(joints('rock').map((j) => baseName(j.piece.name)))].sort(), bottle = joints('rock').find((j) => baseName(j.piece.name) === 'Lotion_bottle');
    if (!bottle) return ok(false, { names });
    const elite = joints().filter((j) => /soap|mug|kettle/i.test(j.piece.name)).map((j) => j.piece.name);
    return moving((ambient) => {
      let most = 0, crossed = false, sx = 0;
      for (let i = 0; i < 30; i++) { drive(1 / 60, beside(bottle)); most = Math.max(most, angle(bottle)); }
      const away = ambient.uniforms.ambientTurn.value[bottle.slot].z < 0;   // the top tips along +x
      const pts = jointPoints(bottle), off = probe(pts);
      const floor = Math.min(...pts.map((q) => q.p[1])), planted = pts.every((q, i) => q.p[1] + off[i].y >= floor - 1e-4);
      for (let i = 0; i < 180; i++) { drive(1 / 60); const x = bottle.s.x; if (sx > 0 && x < 0) crossed = true; sx = x; }
      const upright = angle(bottle) / DEG;
      return ok(names.length >= 4 && !elite.length && most > 3 * DEG && most <= 6 * DEG + 1e-6 && away && planted && crossed && upright < 0.1,
        { names, elite, most: most / DEG, away, planted, wobbled: crossed, upright });
    });
  },
});

story('ambient/joints-stay-inside-their-limits', {
  about: 'Every jointed piece in act 2 (the hangings, the five door leaves, the bottles) pushed by the strongest gusts from eight sides, held and let go: no turn passes its limit (12 degrees hanging, 6 for a bottle, 1 cm at a door\'s free edge), and as drawn no vertex leaves the piece\'s box padded by that turn, nor sinks under a bottle\'s base.',
  act: 2,
  readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const bad = [], seen = {}, LIMIT = { hang: 12 * DEG, rock: 6 * DEG };
    return moving((ambient) => {
      const all = joints(), worst = new Map(), g = ambient.uniforms.ambientGust.value, dt = 1 / 60;
      ambient.update(0, V(99, 0, 99), 0);   // (the room on: each joint is then stepped by hand, under its own gust)
      let t = ambient.uniforms.ambientTime.value;
      for (let s = 0; s < 8; s++) {
        const dir = V(Math.cos(s * Math.PI / 4), 0, Math.sin(s * Math.PI / 4));
        for (let i = 0; i < 40; i++, t += dt) {
          for (const j of all) {
            g.forEach((x) => x.set(0, 0, 0, 0));
            if (j.kind === 'hinge') { if (i % 10 === 0) ambient.gust(beside(j, dir, 0.3), 1); g.forEach((x) => x.set(0, 0, 0, 0)); }
            else { const b = beside(j, dir); g[0].set(b.x, b.y, b.z, 1); g[1].set(b.x, b.y, b.z, 1); }
            ambient.joint(j, dt, t);
            const a = angle(j);
            if (a > (worst.get(j)?.a ?? -1)) worst.set(j, { a, s: j.s.clone(), amp: j.amp, age: j.age, t });
          }
        }
      }
      // each joint at its worst: its turn against the limit, and every vertex as the room's shader draws it
      for (const j of all) {
        const w = worst.get(j), limit = j.kind === 'hinge' ? j.most : LIMIT[j.kind];
        seen[j.kind] = (seen[j.kind] || 0) + 1;
        if (w.a > limit + 1e-6) { bad.push(`${j.piece.name}: ${(w.a / DEG).toFixed(2)} deg`); continue; }
        j.s.copy(w.s); j.amp = w.amp; j.age = w.age; ambient.joint(j, 0, w.t);
        const pts = jointPoints(j), off = probe(pts), a = angle(j);
        let reach = 0; for (const q of pts) reach = Math.max(reach, V(...q.p).distanceTo(j.pivot));
        const box = j.box.clone().expandByScalar(reach * Math.max(a, limit) + 0.001), floor = j.box.min.y - 1e-4;
        const out = pts.filter((q, i) => !box.containsPoint(V(...q.p).add(off[i])) || (j.kind === 'rock' && q.p[1] + off[i].y < floor)).length;
        const edge = j.kind === 'hinge' ? Math.max(...off.map((o) => o.length())) : 0;
        if (out || edge > 0.0101) bad.push(`${j.piece.name}: ${out} out, edge ${(edge * 100).toFixed(2)} cm`);
      }
      return ok(!bad.length && seen.hang === HANG.length && seen.hinge === 5 && seen.rock >= 4, { bad, seen });
    });
  },
});

story('ambient/sheer-curtain-moves-looser-than-the-shower-curtain', {
  about: "Act 3's sheer curtains move like loose fabric: under the same gust their hem moves further than the shower curtain's would (the same vertices marked as the other cloth), and further idle too; both hold their rest pose under Reduce effects. The other cloth keeps its own numbers.",
  act: 3,
  readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { ambient } = G(), panels = ambient.panels;
    if (panels.length !== 4) return ok(false, { panels: panels.length });
    // the first panel's hem vertices (the lowest tenth), as marked (sheer) and as the shower curtain is (plain cloth: y = -how far down)
    let sheer = [];
    hangs('Sheer_curtain')[0].traverse((o) => {
      const a = o.isMesh && o.geometry.attributes.ambient; if (!a) return;
      const pos = o.geometry.attributes.position, v = new THREE.Vector3(), n = o.geometry.attributes.normal;
      for (let k = 0; k < pos.count; k++) {
        const y = a.getY(k), u = -y - 2, panel = Math.floor(u / 2), h = u - 2 * panel;
        if (y > -2 || panel !== 0 || h < 0.9) continue;
        v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld);
        const nn = n ? new THREE.Vector3().fromBufferAttribute(n, k).transformDirection(o.matrixWorld) : V(1, 0, 0);
        sheer.push({ p: [v.x, v.y, v.z], n: [nn.x, nn.y, nn.z], a: [0, y], h });
      }
    });
    sheer = sheer.slice(0, 400);
    const plain = sheer.map((q) => ({ ...q, a: [0, -q.h] })), P = panels[0];
    const most = (pts) => probe(pts).reduce((m, o) => Math.max(m, o.length()), 0);
    const gust = { x: P.at.x - P.n.x * 0.1, y: P.at.y, z: P.at.z - P.n.z * 0.1, w: 1 };
    const cloth = ambient.uniforms.ambientCloth.value.toArray();
    return moving(() => {
      let idleS = 0, idleC = 0, gustS = 0, gustC = 0;
      for (let i = 0; i < 6; i++) { drive(1.3); idleS = Math.max(idleS, most(sheer)); idleC = Math.max(idleC, most(plain)); }
      for (let i = 0; i < 6; i++) { drive(0.25, gust); gustS = Math.max(gustS, most(sheer)); gustC = Math.max(gustC, most(plain)); }
      // the hem lags: let go, it swings on past rest the other way before settling
      let over = 0; for (let i = 0; i < 120; i++) { drive(1 / 60); over = Math.min(over, P.hem.x); }
      ambient.calm = () => true; drive(0.1, gust);
      const held = most(sheer) + most(plain);
      return ok(gustS > gustC && gustS > 0.08 && idleS > idleC && over < -0.05 && held === 0 && cloth.join() === '0.006,0.05,0.9',
        { panels: panels.length, hem: sheer.length, idleSheer: idleS, idleCloth: idleC, gustSheer: gustS, gustCloth: gustC, overshoot: over, held, cloth });
    });
  },
});

story('ambient/sheer-curtains-are-linen-bend-and-never-pass-the-window', {
  about: "Act 3's sheer curtains are woven linen (a weave picture with see-through gaps and a thread normal map) cut into rows so each panel bends down its height, each panel on its own spring; blown as far as they go, either way, at any moment of their idle drift, no part of a panel passes through the window, its frame or anything in front of it (with the room limit taken off, the same push would).",
  act: 3,
  readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { ambient, APT } = G(), panels = ambient.panels, u = ambient.uniforms;
    if (panels.length !== 4) return ok(false, { panels: panels.length });
    const pts = [], meshes = [], heights = new Set(), v = new THREE.Vector3();
    let linen = 0;
    hangs('Sheer_curtain')[0].traverse((o) => {
      const a = o.isMesh && o.geometry.attributes.ambient; if (!a) return;
      meshes.push(o);
      if (o.material.map && o.material.normalMap && o.geometry.attributes.uv) linen++;
      const pos = o.geometry.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const y = a.getY(k); if (y > -2) continue;
        heights.add(Math.round((-y - 2) % 2 * 100));
        v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld);
        pts.push({ p: [v.x, v.y, v.z], a: [a.getX(k), y] });
      }
    });
    const feel = new Set(panels.map((p) => p.feel)).size;
    // everything near the panels but the panels (and the vent air): what a panel must never pass through
    const box = new THREE.Box3(); meshes.forEach((m) => box.expandByObject(m)); box.expandByScalar(0.3);
    const near = [];
    APT.scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || o.isBatchedMesh || !o.layers.isEnabled(0) || meshes.includes(o)) return;
      for (let q = o; q; q = q.parent) if (!q.visible || q.name === 'Traversal' || baseName(q.name) === 'Sheer_curtain') return;
      if (new THREE.Box3().setFromObject(o).intersectsBox(box)) near.push(o);
    });
    const ray = new THREE.Raycaster();
    const crossings = (list) => {   // vertices whose move from rest to where the shader puts them crosses a surface
      const off = probe(list);
      let n = 0, most = 0;
      list.forEach((q, i) => {
        const d = off[i].length(); most = Math.max(most, d);
        if (d < 0.003) return;
        ray.set(V(...q.p), off[i].clone().normalize()); ray.far = d;
        if (ray.intersectObjects(near, false).length) n++;
      });
      return { n, most };
    };
    return moving(() => {
      const worst = { window: 0, room: 0, free: 0, most: 0 };
      for (const [side, far] of [['window', -1.4], ['room', 1.4]]) for (const t of [0, 3.1, 7.7]) {
        drive(0.02);
        u.ambientTime.value = t;
        for (const p of panels) u.ambientSheerPanel.value[p.slot].set(p.n.x, p.n.z, far * 0.86, far);
        const c = crossings(pts);
        worst[side] = Math.max(worst[side], c.n); worst.most = Math.max(worst.most, c.most);
        if (side === 'window' && t === 0) worst.free = crossings(pts.map((q) => ({ ...q, a: [0, q.a[1]] }))).n;   // the limit off
      }
      return ok(linen === 4 && heights.size >= 10 && feel === 4 && worst.window === 0 && worst.room === 0 && worst.free > 0 && worst.most > 0.08,
        { linen, rows: heights.size, feel, points: pts.length, near: near.length, ...worst });
    });
  },
});

// --- Dendi asleep on the cat scratcher (acts 1 and 4; cat.js addDendi, a stage's `cat`)
const SCRATCHER = [3.775, 0.058, 4.498];
const drawn = (n, dt = 1 / 60) => { for (let i = 0; i < n; i++) { G().GAME.step(dt); G().GAME.render(); } };
const calls = () => { const R = G().APT.renderer; R.info.reset(); R.info.autoReset = false; G().GAME.render(); const c = R.info.render.calls; R.info.autoReset = true; return c; };
function asleepOnScratcher() {
  const { dendi: d, APT } = G();
  let solid = 0; d.group.traverse((o) => { if (o.isMesh && !o.userData.noCollide) solid++; });
  const at = d.group.position.toArray().every((v, i) => Math.abs(v - SCRATCHER[i]) < 1e-3);
  // Check Dendi's skinned vertices sit flush on the scratcher without clipping it or hovering above it
  const prop = APT.root.getObjectByName('Cat_scratcher_and_box');
  d.group.updateMatrixWorld(true);
  d.mesh.skeleton.update();
  const pos = d.mesh.geometry.attributes.position, skinIdx = d.mesh.geometry.attributes.skinIndex, skinW = d.mesh.geometry.attributes.skinWeight;
  const v = V(0, 0, 0), down = V(0, -1, 0), rc = new THREE.Raycaster();
  let minClearance = Infinity, torsoMin = Infinity, overProp = 0;
  for (let i = 0; i < pos.count; i += 4) {
    v.fromBufferAttribute(pos, i);
    d.mesh.applyBoneTransform(i, v);
    d.mesh.localToWorld(v);
    rc.set(V(v.x, 1, v.z), down);
    const hits = prop ? rc.intersectObject(prop, true) : [];
    if (hits.length) {
      overProp++;
      const c = v.y - hits[0].point.y;
      minClearance = Math.min(minClearance, c);
      let best = 0, bw = -1;
      for (let j = 0; j < 4; j++) { const w = skinW.getComponent(i, j); if (w > bw) { bw = w; best = skinIdx.getComponent(i, j); } }
      if (best <= 2) torsoMin = Math.min(torsoMin, c);   // hips (0), spine (1), chest (2) must rest on the pad
    }
  }
  const clear = overProp > 100 && minClearance >= -0.001 && torsoMin <= 0.012;
  // Solid sleeping collider: a horizontal ray through Dendi's body hits his collider, and a
  // downward ray from above lands on his back (~0.18 m) instead of passing through to the pad (0.05 m).
  const { world } = G();
  world.focus(V(3.775, 0.1, 4.47), 1);
  const sideHit = world.cast(V(3.775, 0.12, 4.25), V(0, 0, 1), 0.35);
  const topHit = world.cast(V(3.775, 0.40, 4.47), V(0, -1, 0), 0.40);
  const blocks = !!sideHit && sideHit.point.z < 4.46 && !!topHit && topHit.point.y > 0.14;
  return ok(d.asleep && d.group.visible && d.state() === 'sleep' && at && d.atHome() && solid === 0 && clear && blocks,
    { asleep: d.asleep, visible: d.group.visible, state: d.state(), at: d.group.position.toArray(), solid, overProp, minClearance: +minClearance.toFixed(4), torsoMin: +torsoMin.toFixed(4), sideZ: sideHit ? +sideHit.point.z.toFixed(3) : null, topY: topHit ? +topHit.point.y.toFixed(3) : null });
}
story('ambient/dendi-sleeps-on-the-scratcher', {
  about: 'In act 1 Dendi sleeps on the cat scratcher all night: shown, in the sleep pose, resting flush on the pad without clipping it or his box, and solid to the jelly (visual mesh stays noCollide, sleeping capsule collider blocks movement).',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() { step(30); return asleepOnScratcher(); },
});
story('ambient/dendi-sleeps-in-act-4-too', {
  about: 'Act 4 is act 1\'s room at dawn: Dendi is still asleep on the same cat scratcher.',
  act: 4,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() { step(30); return asleepOnScratcher(); },
});
story('ambient/dendi-breathes-in-view-and-costs-nothing-out-of-it', {
  about: 'Seen, Dendi\'s sides rise and fall (his bones are posed a few times a second); turned away from, his bones are not touched and he adds no draw. Reduce effects holds him in one pose.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); stub(juice, 'calm', false); },
  play() {
    const { dendi: d, tpc } = G(), spine = () => d.bones.spine.quaternion.clone();
    // Dendi's sleep pose steps at 12 fps while seen (onBeforeRender); 0.1 s per render advances his breath
    // without queueing ~180 full composer frames onto CI's software GPU.
    const look = (yaw, x = 3.76, z = 4.05) => { tp(x, 0, z, yaw); tpc.yaw = yaw; tpc.snapTo(G().player.position); drawn(2, 0.1); };
    // in view: he moves, and costs his draws
    look(Math.PI);
    const a = spine(); let breathes = false; for (let i = 0; i < 6; i++) { drawn(1, 0.1); breathes ||= a.angleTo(spine()) > 1e-4; }   // (at any of them: his breath starts anywhere, and is as full just before its top as just after)
    const withCat = calls(); d.group.visible = false; const without = calls(); d.group.visible = true;
    // out of view: no posing, no draw
    look(0, 3.5, 3.0);
    const b = spine(); drawn(3, 0.1); step(40); const still = b.equals(spine());   // (equals, not angleTo: a quaternion that isn't exactly unit is a tiny angle from itself)
    const awayWith = calls(); d.group.visible = false; const awayWithout = calls(); d.group.visible = true;
    // Reduce effects: one pose, held
    look(Math.PI);
    juice.calm = true; drawn(2, 0.1);
    const c = spine(); drawn(5, 0.1); const calm = c.equals(spine());
    juice.calm = false;
    return ok(breathes && still && awayWith === awayWithout && withCat > without && calm,
      { breathes, still, drawsInView: withCat - without, drawsAway: awayWith - awayWithout, calm });
  },
});

// --- Rain on the windows: act 1 only (rain.js, a stage's `rain`)
const rainyPanes = () => { const out = []; G().APT.root.traverse((o) => { if (o.isMesh && o.material?.userData?.rain) out.push(o); }); return out; };
const cityHaze = () => { let h = null; G().APT.scene?.traverse?.((o) => { if (o.name === 'Skyline') h = o.material; }); return h; };
story('ambient/rain-only-in-act-1', {
  about: 'Act 1\'s window glass carries the rain (on the panes\' own material: no new mesh, so no draw is added) and its room tone has the rain layers; act 4 is the same room at dawn and stays dry.',
  setup() { fresh({ elites: false }); },
  async play() {
    const panes = rainyPanes(), { BEDS, ONCE } = await import('../ambience.js');
    const own = panes.every((p) => p.parent?.name === 'Shell' && p.material.transparent);
    const sound = BEDS[1].length > BEDS[4].length && ONCE[1].some((e) => e.name === 'far-thunder') && !ONCE[4].some((e) => e.name === 'far-thunder');
    return ok(panes.length >= 2 && own && sound, { panes: panes.map((p) => p.name), own, sound });
  },
});
story('ambient/light-rain-keeps-the-view-clear', {
  about: 'The wet panes share light, sparse drops, and the city keeps its contrast in Act 1.',
  setup() { fresh({ elites: false }); },
  play() {
    const panes = rainyPanes(), rain = panes[0]?.material.userData.rain, city = cityHaze();
    if (!rain || !city) return ok(false, { panes: panes.length, city: !!city });
    const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <map_fragment>' };
    city.onBeforeCompile(shader);
    const haze = shader.uniforms.cityHaze.value;
    const { y: density, z: radius, w: glint } = rain.rainDrops.value;
    const opacity = rain.rainTint.value.w, streaks = rain.rainStreaks.value.y;
    return ok(panes.every(p => p.material.userData.rain === rain)
      && haze > 0 && haze <= 0.12 && density > 0 && density <= 0.25
      && radius > 0 && radius <= 0.26 && glint > 0 && glint <= 0.32
      && opacity > 0 && opacity <= 0.28 && streaks > 0 && streaks <= 0.22,
      { haze, density, radius, glint, opacity, streaks });
  },
});
story('ambient/act4-glass-is-dry', {
  about: 'Act 4 is act 1\'s room at dawn: no rain on its glass.',
  act: 4,
  setup() { fresh({ elites: false }); },
  play() { const panes = rainyPanes(); return ok(!panes.length, { panes: panes.length }); },
});
story('ambient/rain-adds-no-draws', {
  about: 'The rain costs no draw call: the same view draws exactly as many calls with the drops painted as with the glass clear.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const panes = rainyPanes(), { tpc } = G();
    tp(3.4, 0, 0.9, 0); tpc.yaw = 0; tpc.snapTo(G().player.position); drawn(2);
    const wet = calls(), u = panes[0]?.material.userData.rain, was = u?.rainTint.value.w;
    if (u) u.rainTint.value.w = 0;
    const dry = calls();
    if (u) u.rainTint.value.w = was;
    return ok(panes.length > 0 && wet === dry, { wet, dry });
  },
});

// ---- light on the floor, the idle screen and a living city (A3)
const pools = () => G().APT.root.children.filter((o) => o.name.startsWith('Floor light'));
const tvScreen = () => { let m; G().APT.scene.traverse((o) => { if (o.name === 'TV screen') m = o; }); return m; };

story('ambient/floor-pools-are-one-soft-draw-each', {
  about: "Act 1's TV, monitor and media console strip pools are one draw each (twice over when the frame draws the room for its AO and its picture), soft (the Treasure glow's soft kind: no ring, fading to nothing at the edge, dimmer than the jelly's glow), no light, and they drift in colour but hold a steady one under Reduce effects.",
  setup() { fresh({ elites: false }); tp(1.6, 0.05, 3.4, Math.PI); step(2); },
  play() {
    const { ambient, floorLight } = G(), found = pools(), was = found.map((p) => p.visible);
    if (found.length !== 3 || !floorLight) return ok(false, { pools: found.length });
    const soft = found.every((p) => !p.isLight && !p.material.polygonOffset && p.material.uniforms.uKind.value === GLOW_KIND.soft && p.material.uniforms.uOpacity.value <= (p.name.endsWith('strip') ? 0.7 : 0.4));
    const low = found.filter((p) => !p.name.endsWith('strip')).every((p) => p.position.y > 0 && p.position.y < 0.01);
    const calm = ambient.calm, colour = (t) => { ambient.uniforms.ambientTime.value = t; floorLight.update(); return found[0].material.uniforms.uColor.value.getHex(); };
    let moves, still;
    try {
      moves = colour(0) !== colour(9);
      ambient.calm = () => true;
      still = colour(0) === colour(9);
    } finally { ambient.calm = calm; }
    found.forEach((p) => (p.visible = false));
    drawn(2);
    const without = calls();
    found.forEach((p, i) => (p.visible = was[i]));
    const delta = calls() - without;
    return ok(soft && low && moves && still && delta <= found.length * 2, { soft, low, moves, still, delta });
  },
});

story('ambient/console-strip-washes-the-wall-pink', {
  about: "Act 1 has a steady pink wash on the wall behind the media console (the LED strip), standing upright against the wall; act 4 has none.",
  setup() { fresh({ elites: false }); step(2); },
  play() {
    const w = pools().find((p) => p.name === 'Floor light strip');
    if (!w) return ok(false, { found: false });
    const hex = w.material.uniforms.uColor.value;
    return ok(w.visible && Math.abs(w.rotation.x + Math.PI / 2) < 1e-6 && hex.r > hex.g && hex.b > hex.g && w.position.y > 0.5, { y: w.position.y, hex: hex.getHexString() });
  },
});

story('ambient/act4-keeps-the-tv-for-the-concert', {
  about: "Act 4 has only the monitor's pool and a TV with no screensaver (the concert dressing owns it); act 1's TV has one.",
  act: 4,
  setup() { fresh({ elites: false }); },
  play() {
    const tv = tvScreen();
    return ok(pools().length === 1 && tv && !tv.material.userData.ownShader, { pools: pools().length, tv: !!tv, screensaver: !!tv?.material.userData.ownShader });   // (it takes the room's shading patch like any piece; the screensaver is its own shader)
  },
});

story('ambient/tv-shows-a-screensaver', {
  about: "Act 1's wall TV is no longer a black panel: it draws slow drifting colours of its own (and the same draw as before).",
  setup() { fresh({ elites: false }); },
  play() {
    const tv = tvScreen();
    return ok(tv && tv.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile && tv.material.type === 'MeshStandardMaterial', { tv: !!tv });
  },
});

story('ambient/night-light-pool-in-act-3', {
  about: "Act 3's night light has its own soft pool on the floor that drifts between pink and amber; act 3 has no TV pools.",
  act: 3,
  setup() { fresh({ elites: false }); },
  play() {
    const { floorLight, ambient } = G(), found = pools();
    if (found.length !== 1 || found[0].name !== 'Floor light night') return ok(false, { names: found.map((p) => p.name) });
    const colour = (t) => { ambient.uniforms.ambientTime.value = t; floorLight.update(); return found[0].material.uniforms.uColor.value.getHex(); };
    return ok(colour(0) !== colour(40), { a: colour(0), b: colour(40) });
  },
});

// The city's own windows and traffic are worked out in the skyline's shader from the room's one clock (ambient.js).
// A picture of it is not taken here: drawing the skyline into a target of its own recompiled its heavy shader and took
// minutes under CI's software renderer. What is checked is what the shader is given.
story('ambient/city-twinkles-at-night', {
  about: "The city outside runs on the room's one clock: its windows switch and headlights move on two streets while that clock runs, and with Reduce effects it is held (the clock's \"on\" is 0), so the city holds its original photograph.",
  setup() { fresh({ elites: false }); },
  play() {
    const { ambient, APT } = G(), calm = ambient.calm, sky = APT.scene.getObjectByName('Skyline');
    const mat = sky?.material, U = ambient.uniforms;
    if (!mat) return ok(false, { sky: false });
    try {
      ambient.calm = () => false; ambient.update(0.5, V(99, 0, 99), 0);
      const on = U.ambientOn.value, t0 = U.ambientTime.value; ambient.update(0.5, V(99, 0, 99), 0);
      const runs = on === 1 && U.ambientTime.value > t0;
      ambient.calm = () => true; ambient.update(0.5, V(99, 0, 99), 0);
      const held = U.ambientOn.value === 0;
      const shader = { uniforms: {}, vertexShader: '#include <begin_vertex>', fragmentShader: '#include <map_fragment>' };
      mat.onBeforeCompile(shader);
      const patched = shader.uniforms.ambientOn === U.ambientOn && shader.uniforms.ambientTime === U.ambientTime
        && shader.uniforms.cityDay.value === mat.userData.dayMap && shader.fragmentShader.split('carLights(p,').length === 5;
      return ok(runs && held && patched, { runs, held, patched });
    } finally { ambient.calm = calm; ambient.update(0, V(99, 0, 99), 0); }
  },
});

// ---- the powered apartment (A4): status lights and smoke (src/powered.js)
const poweredParts = () => G().powered?.parts || [];
const lightCount = () => G().powered?.lights?.geometry.attributes.position.count ?? 0;

story('ambient/status-lights-and-smoke-are-one-draw-each', {
  about: "Act 1's little lights (the PC and the console) are one Points draw and its two smoke threads one more (drawn twice over when the frame draws the room for its AO and its picture); neither adds a light.",
  setup() { fresh({ elites: false }); tp(1.5, 0.05, 3.5, Math.PI); step(2); },
  play() {
    const { powered, APT } = G(), parts = poweredParts();
    if (!powered?.lights || !powered.smoke) return ok(false, { parts: parts.length });
    let lights = 0; APT.scene.traverse((o) => { if (o.isLight) lights++; });
    const was = parts.map((p) => p.visible);
    drawn(2);
    const withAll = calls();
    parts.forEach((p) => (p.visible = false));
    const without = calls();
    parts.forEach((p, i) => (p.visible = was[i]));
    const delta = withAll - without;
    return ok(lightCount() === 4 && delta > 0 && delta <= parts.length * 2 && parts.every((p) => p.parent === APT.root), { lights: lightCount(), delta, parts: parts.length, inRoom: parts.every((p) => p.parent === APT.root) });
  },
});

story('ambient/smoke-is-the-vent-wisp-shader-in-grey', {
  about: 'The smoke is the vents\' own wisp shader (no new program), grey-white and drawn with normal blending, never additive; Low draws none of it.',
  setup() { fresh({ elites: false }); },
  play() {
    const { powered, traversal } = G(), wisp = traversal.air.parts[2].material, m = powered?.smoke?.material;
    if (!m) return ok(false, { smoke: false });
    const c = m.uniforms.uColor.value, same = m.vertexShader === wisp.vertexShader && m.fragmentShader === wisp.fragmentShader;
    const plain = m.blending === THREE.NormalBlending && c.r > 0.7 && Math.abs(c.r - c.g) < 0.05 && Math.abs(c.g - c.b) < 0.08;
    const low = powered.low; let dropped, kept;
    try { powered.low = () => true; powered.update(0.016); dropped = !powered.smoke.visible; powered.low = () => false; powered.update(0.016); kept = powered.smoke.visible; } finally { powered.low = low; }
    return ok(same && plain && dropped && kept, { same, plain, dropped, kept });
  },
});

story('ambient/status-lights-blink-and-hold-steady-when-calm', {
  about: 'The lights run on the clock (the blink, the breath and the flicker are worked out in their shader); under Reduce effects every light stays on and nothing blinks.',
  setup() { fresh({ elites: false }); },
  play() {
    const { powered } = G(), u = powered?.lights?.material.uniforms;
    if (!u) return ok(false, { lights: false });
    const calm = powered.calm; let moving, held, calmFlag;
    try {
      powered.calm = () => false; powered.update(0.5); const a = u.uTime.value; powered.update(0.5); moving = u.uTime.value > a && u.uCalm.value === 0;
      powered.calm = () => true; powered.update(0.5); held = u.uTime.value === 0; calmFlag = u.uCalm.value === 1;
    } finally { powered.calm = calm; }
    const pats = [...powered.lights.geometry.attributes.pat.array].filter((_, i) => i % 4 === 0), period = [...powered.lights.geometry.attributes.pat.array].filter((_, i) => i % 4 === 1);
    return ok(moving && held && calmFlag && new Set(pats).size >= 2 && period.every((p) => 600 % p === 0), { moving, held, calmFlag, patterns: [...new Set(pats)], period });
  },
});

story('ambient/act4-has-the-same-lights-and-smoke', {
  about: 'Act 4 is act 1\'s room: it has the same status lights (the candle flame among them) and the same two smoke threads.',
  act: 4,
  setup() { fresh({ elites: false }); },
  play() { return ok(lightCount() === 4 && !!G().powered?.smoke, { lights: lightCount(), smoke: !!G().powered?.smoke }); },
});

story('ambient/act2-has-smoke-and-a-flame', {
  about: "Act 2's bathroom has the candle's and the oil burner's curls (no steam over the tub), and one light: the candle's flame.",
  act: 2,
  setup() { fresh({ elites: false }); },
  play() { return ok(lightCount() === 1 && !!G().powered?.smoke, { lights: lightCount(), smoke: !!G().powered?.smoke }); },
});

story('ambient/act2-no-steam-over-the-tub', {
  about: "Act 2's empty tub has no steam rising over it: its two smoke threads (the candle and the oil burner) are all the stage lists, and none is a steam sheet.",
  act: 2,
  setup() { fresh({ elites: false }); },
  play() {
    const smoke = G().run.stage.smoke;
    return ok(smoke.length === 2 && smoke.every((x) => x.kind !== 'steam'), { smoke: smoke.map((x) => x.kind) });
  },
});

story('ambient/bedroom-appliance-cycles', {
  about: 'The humidifier and purifier rise and settle independently, driving their plume and LED. Reduce effects keeps both steady.',
  act: 3,
  setup() { fresh({ elites: false }); },
  play() {
    const { powered: p } = G(), t = p.time, calm = p.calm;
    try {
      p.calm = () => false;
      p.time = 5; p.update(0); const thick = p.look.uniforms.uWisp.value, fast = p.lights.material.uniforms.uLevel.value;
      p.time = 15; p.update(0); const thin = p.look.uniforms.uWisp.value;
      p.time = 40; p.update(0); const slow = p.lights.material.uniforms.uLevel.value;
      p.calm = () => true; p.update(1);
      return ok(thick > thin && fast > slow && p.mist === 1 && p.fan === 1 && p.look.uniforms.uWisp.value === p.opacity, { thick, thin, fast, slow });
    } finally { p.time = t; p.calm = calm; p.update(0); }
  },
});

story('ambient/act3-has-a-light-and-a-plume', {
  about: "Act 3's bedroom has the air purifier's light and the humidifier's plume, and nothing for the sleeping baby.",
  act: 3,
  setup() { fresh({ elites: false }); },
  play() { return ok(lightCount() === 1 && !!G().powered?.smoke, { lights: lightCount(), smoke: !!G().powered?.smoke }); },
});

story('ambient/candle-is-open-with-a-flame', {
  about: "Act 1's candle is an open tumbler with wax inside and a flame, and its smoke starts at the flame (act 4 is the same room).",
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, powered, run } = G();
    const candle = APT.scene.children.find((o) => o.name === 'Candle' && o.userData.dressed !== true && o.children.some((c) => c.material?.isMeshBasicMaterial));
    const flame = candle?.children.find((c) => c.material?.isMeshBasicMaterial);
    const wax = candle?.children.filter((c) => c.material?.isMeshStandardMaterial).length;
    const top = flame && new THREE.Box3().setFromObject(flame).max.y;
    const smoke = run.stage.smoke.find((s) => Math.abs(s.at[0] - 1.725) < 0.01);
    const light = run.stage.status.some((s) => s.colour === 'flame');
    return ok(!!flame && wax >= 2 && smoke && smoke.at[1] >= top && smoke.at[1] - top < 0.03 && light && !!powered?.smoke,
      { flame: !!flame, wax, top, smoke: smoke?.at, light });
  },
});

story('ambient/toilet-candle-is-open-with-a-flame', {
  about: "Act 2's candle on the toilet tank is an open tumbler with wax and a flame, its lid gone, and its smoke starts at the flame.",
  act: 2,
  setup() { fresh({ elites: false }); },
  play() {
    const { APT, run } = G();
    const candle = APT.scene.children.find((o) => o.name === 'Black_candle' && o.children.some((c) => c.material?.isMeshBasicMaterial));
    const flame = candle?.children.find((c) => c.material?.isMeshBasicMaterial);
    const top = flame && new THREE.Box3().setFromObject(flame).max.y;
    const smoke = run.stage.smoke.find((s) => Math.abs(s.at[0] - 0.43) < 0.01);
    const hid = (APT.root.getObjectByName('Apartment') || APT.root).children.filter((o) => o.name === 'Black_candle' && o.userData.dressed && !o.visible).length;
    return ok(!!flame && hid === 1 && smoke && smoke.at[1] >= top && smoke.at[1] - top < 0.03, { flame: !!flame, hid, top, smoke: smoke?.at });
  },
});

// ---- soft things give where the jelly lands (B2): pillows, the sofa, chairs, the bed and plush
const softPoints = (piece) => {   // [world position, mesh] of every vertex marked soft (x = 2) in a piece
  const out = [], v = new THREE.Vector3();
  piece.traverse((o) => {
    const a = o.isMesh && o.geometry.attributes.ambient;
    if (!a) return;
    const pos = o.geometry.attributes.position;
    for (let k = 0; k < pos.count; k++) if (a.getX(k) >= 2) out.push({ p: v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld).toArray(), mesh: o });
  });
  return out;
};
story('ambient/soft-things-dent-where-the-jelly-lands', {
  about: "A landing on a soft thing presses it in around the landing (pillows much deeper and wider than the sofa, puffing outward at their sides), holds a gentle impression while the jelly rests on it, and springs back once it leaves; the Mushroom pillow gives like the others and hard things don't; Reduce effects holds the rest pose.",
  readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    return moving((ambient) => {
      const soft = marked('soft').map((p) => baseName(p.name)), sofa = marked('soft').find((p) => baseName(p.name) === 'Corduroy_sofa');
      const pillow = marked('soft').find((p) => baseName(p.name) === 'Blue_pillow');
      if (!sofa || !pillow) return ok(false, { soft });
      const pts = softPoints(sofa), top = pts.reduce((a, b) => (b.p[1] > a.p[1] ? b : a)), at = V(...top.p);
      const around = (r) => pts.filter((q) => Math.hypot(q.p[0] - at.x, q.p[2] - at.z) < r);
      const probeAt = (list, yMark = 0) => probe(list.map((q) => ({ p: q.p, n: [0, 1, 0], a: [2.5, yMark] })));
      const D = ambient.uniforms.ambientDent.value;
      drive(0.1);
      bus.emit('land', { pos: at, drop: 0.3, mesh: top.mesh });
      drive(0.12);   // right around peak squish
      const deep = Math.max(...probeAt(around(0.05), 0).map((o) => -o.y));
      const pillowDeep = Math.max(...probeAt(around(0.05), 1).map((o) => -o.y));
      const sideBulge = probe([{ p: [at.x + 0.1, at.y, at.z], n: [1, 0, 0], a: [2.5, 1] }])[0].x;
      const farOff = Math.max(0, ...probeAt(pts.filter((q) => Math.hypot(q.p[0] - at.x, q.p[2] - at.z) > 0.5).slice(0, 200), 0).map((o) => o.length()));
      drive(1.3);
      const after = Math.abs(D.w);
      // Resting weight while standing on a pillow holds a steady impression, then puffs back when leaving
      let pilMesh = null; pillow.traverse((o) => { if (!pilMesh && o.isMesh && o.geometry.attributes.ambient?.getY(0) === 1) pilMesh = o; });
      for (let i = 0; i < 30; i++) ambient.update(1 / 60, at, 0, pilMesh);
      const resting = D.w;
      drive(1.3);
      const afterRest = Math.abs(D.w);
      bus.emit('land', { pos: at, drop: 0.01, mesh: top.mesh });   // a step, not a landing
      drive(0.05);
      const stepped = Math.abs(D.w);
      const hard = G().APT.scene.getObjectByName('Glass_coffee_table');
      let hardMesh = null; hard?.traverse((o) => { if (!hardMesh && o.isMesh) hardMesh = o; });
      bus.emit('land', { pos: at, drop: 0.3, mesh: hardMesh });
      drive(0.05);
      const onGlass = Math.abs(D.w);
      const calm = ambient.calm; ambient.calm = () => true; drive(0.05);
      bus.emit('land', { pos: at, drop: 0.3, mesh: top.mesh }); drive(0.05);
      const held = D.w; ambient.calm = calm;
      return ok(deep > 0.014 && deep <= 0.025 && pillowDeep > deep * 1.8 && sideBulge > 0.008 && farOff === 0 && after < 1e-4
        && resting > 0.005 && afterRest < 1e-4 && stepped < 1e-4 && onGlass < 1e-4 && soft.includes('Mushroom_pillow') && held === 0 && soft.length > 4,
        { soft, deep, pillowDeep, sideBulge, farOff, after, resting, afterRest, stepped, onGlass, held });
    });
  },
});
story('ambient/dent-never-moves-a-collider', {
  about: "A landing on a pillow presses it in the drawing only: the pillow's mesh, matrix and collider stay put, the jelly stands where the solid pillow is, and nothing marks the bug map or wakes a furniture batch.",
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    return moving((ambient) => {
      const { player, APT } = G(), pillow = marked('soft').find((p) => baseName(p.name) === 'Blue_pillow');
      if (!pillow) return ok(false, { pillow: 'not marked' });
      const box = new THREE.Box3().setFromObject(pillow), c = box.getCenter(V()), before = pillow.matrixWorld.toArray().join(), moved0 = moves;
      tp(c.x, box.max.y + 0.25, c.z, 0); player.grounded = false; player.peakY = box.max.y + 0.25;
      let landed = null; const off = bus.on('land', (e) => { landed = e; });
      for (let i = 0; i < 120 && !player.grounded; i++) G().GAME.step(1 / 60);
      off();
      const y = player.position.y;
      for (let i = 0; i < 2; i++) G().GAME.step(1 / 60);
      const dented = ambient.uniforms.ambientDent.value.w, what = (() => { const n = []; for (let o = landed?.mesh; o; o = o.parent) n.push(o.name); return n.slice(0, 3).join('<'); })();
      for (let i = 0; i < 4; i++) G().GAME.step(1 / 60);
      const stood = Math.abs(player.position.y - y) < 1e-3;   // (still standing on the solid pillow, not sinking with the drawing)
      return ok(landed && landed.mesh && dented > 0.0005 && stood && pillow.matrixWorld.toArray().join() === before && moves === moved0,
        { landed: !!landed, what, dented, stood, y, top: box.max.y, moves: moves - moved0 });
    });
  },
});
// every up-facing soft vertex of a mesh (world position, normal and its mark: x = 2 + its room below)
const softTops = (o) => {
  const out = [], v = new THREE.Vector3(), n = new THREE.Vector3(), a = o.geometry.attributes.ambient, pos = o.geometry.attributes.position, nrm = o.geometry.attributes.normal;
  const nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
  for (let k = 0; k < pos.count; k++) {
    if (a.getX(k) < 2 || n.fromBufferAttribute(nrm, k).applyMatrix3(nm).normalize().y < 0.2) continue;
    out.push({ p: v.fromBufferAttribute(pos, k).applyMatrix4(o.matrixWorld).toArray(), n: n.toArray(), a: [a.getX(k), a.getY(k)] });
  }
  return out;
};
story('ambient/act3-bed-dents-stop-above-what-lies-under', {
  about: "In the bedroom, the knit throw lies a centimetre over the sheet and the pillows lean into the mattress: a landing on either presses it in, but never deeper than the room under each spot, so the sheet or the mattress inside a pillow never shows through (no flat patch, no dark slit).",
  act: 3,
  readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    return moving((ambient) => {
      const { APT } = G(), bed = APT.root.getObjectByName('Bed'), pillow = APT.root.getObjectByName('Right_pillow');
      let knit = null, pil = null;
      bed?.traverse((o) => { if (!knit && o.isMesh && o.material.map && o.geometry.attributes.ambient) knit = o; });
      pillow?.traverse((o) => { if (!pil && o.isMesh && o.geometry.attributes.ambient) pil = o; });
      if (!knit || !pil) return ok(false, { knit: !!knit, pillow: !!pil });
      const press = (mesh) => {
        const pts = softTops(mesh), top = pts.reduce((a, b) => (b.p[1] > a.p[1] ? b : a)), at = V(...top.p);
        drive(1.5);
        bus.emit('land', { pos: at, drop: 0.3, mesh });
        drive(0.12);   // around the deepest squish
        const near = pts.filter((q) => Math.hypot(q.p[0] - at.x, q.p[2] - at.z) < 0.15);
        const sink = probe(near).map((o) => -o.y), free = probe(near.map((q) => ({ ...q, a: [2.5, q.a[1]] }))).map((o) => -o.y);
        const room = near.map((q) => q.a[0] - 2), over = Math.max(...sink.map((d, i) => d - room[i]));
        return { n: near.length, deepest: Math.max(...sink), over: +over.toFixed(4), held: free.filter((d, i) => d > room[i] + 0.001).length, minRoom: +Math.min(...room).toFixed(3) };
      };
      const throwRoom = softTops(knit).filter((q) => q.p[1] > 0.595).map((q) => q.a[0] - 2), sheetUnder = throwRoom.filter((r) => r < 0.02).length / Math.max(1, throwRoom.length);
      const onThrow = press(knit), onPillow = press(pil);
      drive(1.5);
      return ok(sheetUnder > 0.9 && onThrow.n > 10 && onThrow.deepest > 0.004 && onThrow.over <= 0.0001 && onThrow.held > 0
        && onPillow.n > 10 && onPillow.deepest > 0.01 && onPillow.over <= 0.0001,
        { sheetUnder: +sheetUnder.toFixed(2), onThrow, onPillow });
    });
  },
});
// A soft mesh is split finer so it can dent; an edge split on one side and not on the other leaves a crack that opens
// into a dark slash when the dent moves the new corner. Measured as the length of edges only one triangle uses.
const openEdges = (g) => {
  const pos = g.attributes.position, idx = g.index, n = idx ? idx.count : pos.count, seen = new Map(), a = new THREE.Vector3(), b = new THREE.Vector3();
  const key = (k) => `${pos.getX(k)},${pos.getY(k)},${pos.getZ(k)}`;
  for (let t = 0; t < n; t += 3) for (let e = 0; e < 3; e++) {
    const i = idx ? idx.getX(t + e) : t + e, j = idx ? idx.getX(t + (e + 1) % 3) : t + (e + 1) % 3, ki = key(i), kj = key(j);
    if (ki === kj) continue;
    const k = ki < kj ? ki + '|' + kj : kj + '|' + ki, s = seen.get(k);
    if (s) s.n++; else seen.set(k, { n: 1, len: a.fromBufferAttribute(pos, i).distanceTo(b.fromBufferAttribute(pos, j)) });
  }
  let len = 0;
  for (const s of seen.values()) if (s.n === 1) len += s.len;
  return len;
};
const softSplitsOpenNoCracks = () => {
  const bad = [];
  let meshes = 0;
  for (const piece of marked('soft')) piece.traverse((m) => {
    const before = m.isMesh && FIRM.get(m);
    if (!before || m.geometry === before) return;
    meshes++;
    const grew = openEdges(m.geometry) - openEdges(before);
    if (grew > 1e-4) bad.push(`${m.name || piece.name}: +${grew.toFixed(3)}`);
  });
  return ok(meshes > 2 && !bad.length, { meshes, bad: bad.slice(0, 8) });
};
story('ambient/soft-dents-never-tear-the-fabric', {
  about: "The sofa, the lounge chair and the pillows are split finer so a landing can dent them, and every split edge is split on both of its triangles, so no crack opens into a dark slash across the fabric when it sinks.",
  setup() { fresh({ elites: false }); },
  play: softSplitsOpenNoCracks,
});
story('ambient/act3-soft-dents-never-tear-the-fabric', {
  about: "The bed, its throw and the bedroom's pillows and plush are split so every split edge is shared, so a landing never tears a dark slash across them.",
  act: 3,
  setup() { fresh({ elites: false }); },
  play: softSplitsOpenNoCracks,
});
story('ambient/lounge-chair-blanket-has-curtain-cloth-physics', {
  about: 'The lounge chair has no sheepskin or disc on its seat; its draped smiley checkerboard cloth stays, is pinned at its top and free at its hem, ripples on its own, billows in a gust, and holds its rest pose under Reduce effects.',
  readback: true,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { ambient, APT } = G(), chair = APT.root.getObjectByName('Lounge_chair');
    if (!chair) return ok(false, { chair: 'missing' });
    const meshes = [];
    chair.traverse((o) => { if (o.isMesh) meshes.push(o); });
    const cloth = meshes.find((m) => m.material.side === THREE.DoubleSide && m.material.map);
    const sheepskin = meshes.some((m) => m.visible && !m.material.map && !m.geometry.attributes.color && m.material.color?.r > 0.5);
    let brightSeatVerts = 0;
    const col = new THREE.Color();
    for (const m of meshes) {
      const vc = m.geometry.attributes.color, idx = m.geometry.index;
      if (!vc || !idx) continue;
      for (let i = 0; i < idx.count; i++) if (col.fromBufferAttribute(vc, idx.getX(i)).r > 0.5) brightSeatVerts++;
    }
    const amb = cloth?.geometry.attributes.ambient;
    let rail = 0, hem = 0, bad = 0;
    if (amb) for (let i = 0; i < amb.count; i++) {
      const x = amb.getX(i), y = amb.getY(i);
      if (x !== 0 || y > 0) bad++;
      if (y === 0) rail++;
      if (y < -0.95) hem++;
    }
    const calm = ambient.calm;
    try {
      const a = cloth ? shot(cloth, { time: 1, hem: true }) : [];
      const idle = cloth ? moved(a, shot(cloth, { time: 2.6, hem: true })) : 0;
      const gusted = cloth ? moved(a, shot(cloth, { time: 1, gust: 1, hem: true })) : 0;
      const held = cloth ? moved(shot(cloth, { time: 1, calm: true, hem: true }), shot(cloth, { time: 2.6, gust: 1, calm: true, hem: true })) : 1;
      return ok(!!cloth && !sheepskin && brightSeatVerts === 0 && rail > 0 && hem > 0 && !bad && idle > 0 && gusted > 0 && held === 0,
        { cloth: !!cloth, sheepskin, brightSeatVerts, rail, hem, bad, idle, gusted, held });
    } finally { ambient.calm = calm; }
  },
});

