// The Clog: act 2's boss, a huge matted hairball that rises out of the bathtub drain. Between
// attacks it bounds after you in squashing hops, juking to one side as it crouches; bumping into
// it is a wet, heavy slam (3, thrown back and tangled). It cycles through telegraphed attacks:
//   pinball   three leaps at you: each landing spot is a circle with a half sphere over it that
//             follows you, then locks just before it slams down there as a Blast (3, thrown back);
//             the third slam also rolls a low ring wave out across the tub: jump it
//   comb      hair curtains slam down across the tub in lanes beside each other, too tall to jump:
//             every other lane, then the ones between, then every other again; step into the lane
//             that just struck
//   lash      a hair rope rears up while a line on the tub floor shows where it will land (the
//             aim locks halfway), under a low lane (3 cm: jump it), then whips down along it: 3,
//             and it tangles you (slowed). Angry, two ropes lash at once.
//   snare     three circles fill on the floor round you, each a floor Blast (a half sphere: jump
//             clear of it), then tufts of hair spring up in them: 2 and slowed if you're caught
//   roll      it spins up while its lane lights up, a lane as tall as the hairball (a jump doesn't
//             clear it: get out of it), then rolls down it at you: 4
//   shed      it shakes off hair tangles that join the fight
//   spray     (angry) it spins, spraying globs of drain gunk all round in three streams: Shots
//             alternating floor level and jump height
//   acid      at 75% and again at 25%: the spout pours toxic violet acid until the tub is half full (it
//             hurts to float in), and the four rubber ducks on the tub floor bob up on it. From the
//             head of the tub, where it can't be hurt, it lobs a hair chunk at three of the ducks
//             every 1.5 s (each duck's circle and splash column fill till it lands; jumping off doesn't clear it): get on the fourth.
//             Eight rounds, then it drains. The second time the acid swirls and the ducks circle;
//             each chunk lands where its duck will be.
// Below 65% health it's angry: faster, shorter pauses, the spray and double lashes.
// Same interface as the Vacuum: position, r, center(), damage(), dead, shielded, update() -> {push}.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { angryEyes, standOut } from './enemies.js';
import { LOOK } from './look.js';
import { bus, PLAYER } from './events.js';
import { hostile, TeleMaterial, laneHits, blastHits, ringHits, shotTarget, SHOT_HEIGHT } from './vfx.js';
import { sfx } from './sfx.js';
import { juice } from './juice.js';
import { CONTENT } from './content.js';
import { RollWave } from './roll-wave.js';
import { stepChain } from './chain.js';
import { IS_TOUCH } from './touch.js';
import { ClogHair } from './clog-hair.js';
import { ClogAcidSim, clogAcidMaterial, buildAcidStreamGeo, acidStreamMaterial, acidBubbleMaterial } from './clog-acid.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _rel = new THREE.Vector3();
const GUNK = () => LOOK.color('clog-gunk', '#3a2a16');   // its wet smears (fx.splat: harmless, they fade)
const HAIR = ['#1e130c', '#2a1a10', '#33200f', '#3b2618', '#24160e', '#4a2a16', '#5a3418', '#7a7470', '#b8904a'];   // mostly dark brown; a grey and a blonde one

const WAVE_BAND = 0.03;   // m: how thick the wave its last pinball slam rolls out is
const ROPE_SEG = 14;   // segments along each braided hair rope (15 chain points)
const ROPE_RAD = 8;    // vertices around each rope ring

function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
function paint(geo, color) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  if (geo.attributes.uv) geo.deleteAttribute('uv');
  const c = new THREE.Color(color), n = geo.attributes.position.count, a = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { a[k * 3] = c.r; a[k * 3 + 1] = c.g; a[k * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return geo;
}
// a curl of hair from point `a` outward along `d`, `len` long, wandering; when `flex > 0`, bakes
// `aHair` (t, phase, flex, seed) so the vertex shader can whip tips, trail, writhe, and bristle
function curl(R, a, d, len, thick, color, segs = 10, flex = 0) {
  const pts = [a.clone()], side = new THREE.Vector3().randomDirection().cross(d).normalize();
  let p = a.clone(), dir = d.clone();
  for (let k = 1; k <= 5; k++) {
    dir.addScaledVector(side, (R() - 0.5) * 1.2).addScaledVector(new THREE.Vector3().randomDirection(), 0.35).normalize();
    p = p.clone().addScaledVector(dir, len / 5);
    pts.push(p);
  }
  const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, thick, 3);
  if (flex > 0) {
    const n = geo.attributes.position.count, ah = new Float32Array(n * 4), ph = R() * Math.PI * 2, sd = R();
    for (let v = 0; v < n; v++) {
      const t = Math.min(1, Math.floor(v / 4) / segs);
      ah[v * 4] = t; ah[v * 4 + 1] = ph; ah[v * 4 + 2] = flex; ah[v * 4 + 3] = sd;
    }
    geo.setAttribute('aHair', new THREE.BufferAttribute(ah, 4));
  }
  return paint(geo, color);
}

// compose a vertex deformation patch on top of standOut's onBeforeCompile (keeps rim glow & baked tint)
function patchClogMat(m, key, uniforms, vertBody, decls = '') {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
  m.onBeforeCompile = function (sh, r) {
    if (prev) prev.call(this, sh, r);
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nuniform float uClogTime;\nuniform vec3 uClogVel;\nuniform vec4 uClogFX;\n${decls}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${vertBody}`);
  };
  m.customProgramCacheKey = () => `${prevKey ? prevKey.call(m) : ''}:${key}`;
  m.needsUpdate = true;
}

const CORE_VERT = /* glsl */ `{
  float clR = length(transformed) + 1e-5;
  vec3 clN = transformed / clR;
  float clW = sin(transformed.y * 24.0 - uClogTime * 4.2 + transformed.x * 15.0)
            * cos(transformed.z * 21.0 + uClogTime * 3.1 - transformed.y * 12.0)
            + 0.45 * sin(transformed.x * 36.0 + transformed.z * 32.0 + uClogTime * 5.8);
  transformed += clN * (clW * min(uClogFX.y, 0.5) * 0.28 + uClogFX.w * 0.04 * sin(uClogTime * 48.0 + transformed.y * 42.0)) * clR;
  float clBot = smoothstep(0.55, -0.95, clN.y);
  transformed.xz *= 1.0 + max(uClogFX.x, 0.0) * clBot * 0.4;
  transformed.y -= max(uClogFX.x, 0.0) * clBot * clR * 0.12;
  transformed -= uClogVel * (0.07 * clR * (1.0 - clBot * 0.55));
}`;

const STRAND_VERT = /* glsl */ `{
  float clT = aHair.x, clT2 = clT * clT, clPh = aHair.y, clFl = aHair.z;
  float clR = length(transformed) + 1e-5;
  vec3 clDir = transformed / clR;
  float clB = min(uClogFX.y, 0.55);
  vec3 clWr = vec3(
    sin(uClogTime * 3.4 + clPh + clT * 4.5),
    cos(uClogTime * 2.7 + clPh * 1.3 + clT * 3.8) * 0.85,
    sin(uClogTime * 3.1 - clPh * 0.7 + clT * 4.2)
  );
  transformed += clWr * (clT2 * clFl * clB * 0.42 * clR);
  transformed -= uClogVel * (clT2 * clFl * 0.82 * clR);
  vec3 clSpinOut = normalize(vec3(transformed.x, 0.0, transformed.z) + vec3(1e-5));
  transformed += clDir * (clT * (0.28 + 0.52 * clFl) * clB * 0.34 * clR);
  transformed += clSpinOut * (clT2 * clFl * uClogFX.z * 0.58 * clR);
  vec3 clTan = vec3(-clDir.z, 0.25 * sin(clPh), clDir.x);
  transformed += clTan * (sin(uClogTime * 54.0 + clPh * 3.0 + clT * 6.0) * clT2 * uClogFX.w * 0.24 * clR);
  float clBot = smoothstep(0.55, -0.95, clDir.y);
  transformed.xz *= 1.0 + max(uClogFX.x, 0.0) * clBot * 0.4;
}`;

// a single continuous braided dynamic tube for one hair rope (replaces 8 rigid meshes -> cuts 28 draw calls)
function buildRopeGeo(colorOffset) {
  const verts = (ROPE_SEG + 1) * ROPE_RAD;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(verts * 3), 3));
  const col = new Float32Array(verts * 3), c = new THREE.Color();
  for (let j = 0; j <= ROPE_SEG; j++) {
    for (let k = 0; k < ROPE_RAD; k++) {
      c.set(HAIR[(colorOffset + k + (j & 1)) % 6]);
      const idx = (j * ROPE_RAD + k) * 3;
      col[idx] = c.r; col[idx + 1] = c.g; col[idx + 2] = c.b;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const idx = [];
  for (let j = 0; j < ROPE_SEG; j++) {
    for (let k = 0; k < ROPE_RAD; k++) {
      const a = j * ROPE_RAD + k, b = j * ROPE_RAD + (k + 1) % ROPE_RAD, d = a + ROPE_RAD, e = b + ROPE_RAD;
      idx.push(a, b, d, b, e, d);
    }
  }
  g.setIndex(idx);
  return g;
}

// the hairball, in meters, radius `r`, facing +z. `roll` turns as it rolls; the face, maw and
// ropes stay facing you.
// matted hair: thousands of fine curved strokes, light and dark, over a dark ground
function hairTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d'), R = rng(5);
  g.fillStyle = '#2a2018'; g.fillRect(0, 0, 512, 512);
  g.lineCap = 'round';
  for (let k = 0; k < 5000; k++) {
    const x = R() * 512, y = R() * 512, a = R() * Math.PI * 2, L = 12 + R() * 40, bend = (R() - 0.5) * 30;
    const v = R();
    g.strokeStyle = v < 0.45 ? `rgba(8,5,3,${0.5 + R() * 0.4})` : v < 0.9 ? `rgba(${90 + R() * 60 | 0},${60 + R() * 40 | 0},${35 + R() * 25 | 0},${0.35 + R() * 0.4})` : `rgba(200,190,170,${0.3 + R() * 0.3})`;
    g.lineWidth = 0.6 + R() * 1.2;
    g.beginPath(); g.moveTo(x, y);
    g.quadraticCurveTo(x + Math.cos(a) * L / 2 - Math.sin(a) * bend, y + Math.sin(a) * L / 2 + Math.cos(a) * bend, x + Math.cos(a) * L, y + Math.sin(a) * L);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function buildClog(r) {
  const R = rng(97);
  const wet = new THREE.MeshPhysicalMaterial({ vertexColors: true, map: hairTexture(), roughness: 0.42, metalness: 0.05, clearcoat: 0.6, clearcoatRoughness: 0.35 });
  const strandMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05 });
  const ropeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.52, metalness: 0.05 });
  const root = new THREE.Group(), roll = new THREE.Group();
  root.add(roll);
  // the core: a lumpy matted mass, darker in the hollows
  const core = new THREE.IcosahedronGeometry(r * 0.92, 4), p = core.attributes.position, v = new THREE.Vector3();
  const col = new Float32Array(p.count * 3), dark = new THREE.Color('#0a0604'), light = new THREE.Color('#33200f'), t = new THREE.Color();
  for (let k = 0; k < p.count; k++) {
    v.fromBufferAttribute(p, k).normalize();
    const h = Math.sin(v.x * 9 + 1) * Math.sin(v.y * 7 + 2) * Math.sin(v.z * 8 + 3) + 0.5 * Math.sin(v.x * 21 + v.y * 17 + v.z * 13);
    v.multiplyScalar(r * 0.92 * (1 + 0.14 * h));
    p.setXYZ(k, v.x, v.y, v.z);
    t.copy(dark).lerp(light, THREE.MathUtils.clamp(0.5 + h * 0.6, 0, 1));
    col[k * 3] = t.r; col[k * 3 + 1] = t.g; col[k * 3 + 2] = t.b;
  }
  core.computeVertexNormals();
  core.setAttribute('color', new THREE.BufferAttribute(col, 3));
  core.computeBoundingSphere(); core.boundingSphere.radius *= 1.6;
  const coreMesh = new THREE.Mesh(core, wet);
  roll.add(coreMesh);
  // the matted layer: hundreds of short curls lying over it, and long loose strands
  const strands = [];
  // (a parting is left over the face, so the eyes and maw show through)
  const parted = (d) => d.z > 0.72 && Math.abs(d.x) < 0.5 && d.y > -0.55 && d.y < 0.62;
  for (let k = 0; k < 1500; k++) {
    const d = new THREE.Vector3().randomDirection();
    if (parted(d)) continue;
    const a = d.clone().multiplyScalar(r * (0.88 + R() * 0.1));
    const tan = new THREE.Vector3().randomDirection().cross(d).normalize();
    strands.push(curl(R, a, tan.lerp(d, 0.12).normalize(), r * (0.3 + R() * 0.45), r * 0.009, HAIR[(R() * 7) | 0], 5, 0.36));
  }
  for (let k = 0; k < 70; k++) {
    const d = new THREE.Vector3().randomDirection();
    if (parted(d)) continue;
    const a = d.clone().multiplyScalar(r * 0.95);
    if (d.y > 0.6) d.y *= -0.3;                                         // long ones droop
    strands.push(curl(R, a, d.clone().setY(d.y - 0.6).normalize(), r * (0.9 + R() * 1.1), r * 0.008, HAIR[(R() * HAIR.length) | 0], 12, 1.0));
  }
  const strandGeo = mergeGeometries(strands);
  strandGeo.computeBoundingSphere(); strandGeo.boundingSphere.radius *= 2.4;
  const strandMesh = new THREE.Mesh(strandGeo, strandMat);
  roll.add(strandMesh);
  // things caught in it: each bounces on its own damped spring (bobble, twang, elastic flop, jelly squish)
  const props = [];
  const addProp = (obj, kind, freq, amp) => {
    roll.add(obj);
    props.push({ obj, kind, freq, amp, basePos: obj.position.clone(), baseRot: obj.rotation.clone(), baseScale: obj.scale.clone(), ax: 0, az: 0, vx: 0, vz: 0, phase: R() * Math.PI * 2 });
  };
  const tie = new THREE.Mesh(new THREE.TorusGeometry(r * 0.22, r * 0.045, 8, 24), new THREE.MeshStandardMaterial({ color: 0xff5aa0, roughness: 0.5 }));
  tie.position.set(r * 0.55, r * 0.55, r * 0.5); tie.rotation.set(0.6, 0.3, 0.2);
  addProp(tie, 'elastic', 1.0, 1.25);
  // merged bobby pin (pivoted near its embedded base so it twangs like a diving board)
  const pinGeo = mergeGeometries([-1, 1].map((s) => new THREE.CylinderGeometry(r * 0.012, r * 0.012, r * 0.7, 6).translate(s * r * 0.03, r * 0.28, 0).rotateZ(s * 0.06)));
  const pin = new THREE.Mesh(pinGeo, new THREE.MeshStandardMaterial({ color: 0x2a2a30, metalness: 0.8, roughness: 0.3 }));
  pin.position.set(-r * 0.7, r * 0.35, r * 0.55); pin.rotation.set(0.4, 0, 1.1);
  addProp(pin, 'twang', 1.75, 1.6);
  const scum = new THREE.MeshPhysicalMaterial({ color: 0xe8e4d4, roughness: 0.3, transparent: true, opacity: 0.85, clearcoat: 0.8 });
  for (let k = 0; k < 7; k++) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(r * (0.08 + R() * 0.08), 10, 8), scum);
    b.position.copy(new THREE.Vector3().randomDirection().multiplyScalar(r * 0.95));
    b.scale.y = 0.6;
    addProp(b, 'scum', 0.85 + R() * 0.5, 0.9);
  }
  const bead = new THREE.Mesh(new THREE.SphereGeometry(r * 0.08, 12, 10), new THREE.MeshStandardMaterial({ color: 0x3aa8ff, roughness: 0.1, metalness: 0.2 }));
  bead.position.set(r * 0.2, -r * 0.5, r * 0.85);
  addProp(bead, 'dangle', 1.25, 1.35);
  // merged cotton bud (protrudes like an antenna, whips on hops & shudders)
  const budParts = [paint(new THREE.CylinderGeometry(r * 0.02, r * 0.02, r * 0.8, 8).translate(0, r * 0.2, 0), '#f4f0ff')];
  for (const s of [-1, 1]) budParts.push(paint(new THREE.SphereGeometry(r * 0.06, 8, 6).scale(1, 1.5, 1).translate(0, r * 0.2 + s * r * 0.42, 0), '#ffffff'));
  const bud = new THREE.Mesh(mergeGeometries(budParts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 }));
  bud.position.set(-r * 0.4, -r * 0.2, -r * 0.8); bud.rotation.set(0.5, 0.5, 0.8);
  addProp(bud, 'twang', 1.45, 1.7);
  // extra drain junk: a broken teal comb fragment perched near the crown, and a dangling gold ring
  const combParts = [paint(new THREE.BoxGeometry(r * 0.42, r * 0.07, r * 0.04).translate(0, r * 0.16, 0), '#38b6a8')];
  for (let k = 0; k < 6; k++) combParts.push(paint(new THREE.BoxGeometry(r * 0.026, r * 0.16, r * 0.024).translate((k - 2.5) * r * 0.07, r * 0.06, 0), '#38b6a8'));
  const combPiece = new THREE.Mesh(mergeGeometries(combParts), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 }));
  combPiece.position.set(r * 0.12, r * 0.82, -r * 0.28); combPiece.rotation.set(-0.35, 0.4, -0.25);
  addProp(combPiece, 'twang', 1.3, 1.5);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.11, r * 0.024, 8, 18).translate(0, -r * 0.11, 0), new THREE.MeshStandardMaterial({ color: 0xf4c842, metalness: 0.85, roughness: 0.22 }));
  ring.position.set(-r * 0.78, -r * 0.1, -r * 0.35); ring.rotation.set(0.2, 0.8, 0.3);
  addProp(ring, 'dangle', 1.5, 1.85);

  // the face (doesn't roll): glowing eyes peering through a parting in the hair, and the maw
  const face = new THREE.Group();
  root.add(face);
  const eyes = angryEyes({ y: 0, z: 0, size: 0.34, gap: 0.4, glow: true });
  eyes.scale.setScalar(r * 0.6);
  eyes.position.set(0, r * 0.3, r * 0.98);
  face.add(eyes);
  // cache each eye's sub-parts (ball, iris, pupil, brow) and rest positions for zero-alloc expression animation
  const eyeParts = eyes.children.map((g, i) => {
    const [ball, iris, pupil, brow] = g.children;
    return { g, ball, iris, pupil, brow, sign: i ? 1 : -1, irisPos: iris.position.clone(), pupilPos: pupil.position.clone(), browZ: brow.rotation.z, browY: brow.position.y, mat: ball.material };
  });
  const maw = new THREE.Group();
  maw.position.set(0, -r * 0.22, r * 0.9);
  face.add(maw);
  maw.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.32, 20, 12).scale(1, 0.55, 0.3), new THREE.MeshBasicMaterial({ color: 0x080404 })));
  const gums = new THREE.MeshStandardMaterial({ color: 0x5a2a20, roughness: 0.6 });
  const toothMat = new THREE.MeshStandardMaterial({ color: 0xd8d0b0, roughness: 0.5 });
  const teeth = [];
  for (const [y, s] of [[1, -1], [-1, 1]]) for (let k = 0; k < 6; k++) {
    const tooth = new THREE.Mesh(new THREE.ConeGeometry(r * 0.03, r * 0.1, 6), toothMat);
    tooth.position.set((k - 2.5) * r * 0.09, y * r * 0.13, r * 0.06);
    tooth.rotation.z = s > 0 ? 0 : Math.PI;
    maw.add(tooth);
    teeth.push({ m: tooth, row: y, baseY: y * r * 0.13, phase: k * 0.85 });
  }
  maw.add(new THREE.Mesh(new THREE.TorusGeometry(r * 0.3, r * 0.04, 6, 24).scale(1, 0.55, 1), gums));
  // slime drips hanging off the bottom (gravity stretch & pinch-off cycle)
  const slime = new THREE.MeshPhysicalMaterial({ color: 0x8a9a5a, roughness: 0.15, transparent: true, opacity: 0.72, clearcoat: 1 });
  const drips = [];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2 + 0.4, d = new THREE.Mesh(new THREE.SphereGeometry(r * 0.06, 10, 8), slime);
    d.position.set(Math.cos(a) * r * 0.55, -r * 0.8, Math.sin(a) * r * 0.55);
    d.scale.set(1, 2.4, 1);
    root.add(d);
    drips.push({ m: d, basePos: d.position.clone(), phase: k / 6 + R() * 0.12, rate: 0.32 + R() * 0.16, prevU: 0, recoil: 0 });
  }
  // the hair ropes: 4 smooth braided dynamic tubes simulated in world space via stepChain()
  const ropes = [[-0.55, 0.15], [0.55, 0.15], [-0.35, -0.35], [0.35, -0.35]].map(([x, y], i) => {
    const geo = buildRopeGeo(i);
    const mesh = new THREE.Mesh(geo, ropeMat);
    mesh.frustumCulled = false;
    root.add(mesh);
    const anchor = V(x * r, y * r, r * 0.6);
    const len = r * 2.85;
    const pts = Array.from({ length: ROPE_SEG + 1 }, () => new THREE.Vector3());
    const sim = Array.from({ length: ROPE_SEG + 1 }, () => new THREE.Vector3());
    const vel = Array.from({ length: ROPE_SEG + 1 }, () => new THREE.Vector3());
    const goal = Array.from({ length: ROPE_SEG + 1 }, () => new THREE.Vector3());
    return { i, x, y, anchor, len, thick: r * 0.115, mesh, geo, pts, sim, vel, goal, phase: i * 1.65 };
  });
  standOut(root, { base: LOOK.num('boss-glow', 0.15) * 0.5, rim: LOOK.num('boss-rim', 0.6) * 0.4 });   // dimmer than other bosses: a thin strand is nearly all rim, and it washed the hair out pale
  const uniforms = {
    uClogTime: { value: 0 },
    uClogVel: { value: new THREE.Vector3() },
    uClogFX: { value: new THREE.Vector4() },
  };
  patchClogMat(wet, 'clogCore', uniforms, CORE_VERT);
  patchClogMat(strandMat, 'clogHair', uniforms, STRAND_VERT, 'attribute vec4 aHair;');
  return { root, roll, face, maw, teeth, drips, ropes, eyes, eyeParts, props, uniforms };
}

// a rubber duck `L` m long (bill to tail), sat on y 0 facing +z: one merged mesh, coloured per vertex
function buildDuck(L) {
  const Y = LOOK.color('clog-duck', '#ffd21a'), B = LOOK.color('clog-duck-bill', '#ff7a1a');
  const ball = (r, sx, sy, sz, c, x, y, z) => paint(new THREE.SphereGeometry(r, 18, 12).scale(sx, sy, sz).translate(x, y, z), c);
  return mergeGeometries([
    ball(L * 0.5, 0.78, 0.62, 1, Y, 0, L * 0.3, -L * 0.04),                    // body
    ball(L * 0.16, 1, 0.9, 1.1, Y, 0, L * 0.48, -L * 0.4).rotateX(0),          // tail, tipped up
    ball(L * 0.24, 1, 1, 1, Y, 0, L * 0.66, L * 0.24),                         // head
    ball(L * 0.12, 1.1, 0.42, 1.25, B, 0, L * 0.6, L * 0.47),                  // bill
    ball(L * 0.035, 1, 1, 0.6, '#141414', L * 0.12, L * 0.73, L * 0.42),       // eyes
    ball(L * 0.035, 1, 1, 0.6, '#141414', -L * 0.12, L * 0.73, L * 0.42),
    ball(L * 0.17, 0.4, 0.8, 1.2, Y, L * 0.36, L * 0.34, -L * 0.06),          // wings
    ball(L * 0.17, 0.4, 0.8, 1.2, Y, -L * 0.36, L * 0.34, -L * 0.06),
  ]);
}

// its attacks in the order it takes them, calm and angry (pick); the stories check each one's Warning
// (`always`: not a turn: the acid phases come at set points of its Health)
export const ATTACKS = { calm: ['lash', 'pinball', 'snare', 'roll', 'comb', 'shed'], angry: ['pinball', 'lash', 'spray', 'comb', 'roll', 'snare', 'lash', 'shed'], always: ['acid'] };

export class Clog {
  static bugs = ['hair'];   // what it calls in (run.js stageBugs warms them at load)
  constructor(scene, enemies, fx, arena, world) {
    Object.assign(this, { scene, enemies, fx, arena, world });
    this.kind = 'hair';
    this.r = 0.1;
    this.def = CONTENT.bosses.clog;   // its numbers (content/bosses.kdl), read fresh each attack so the Tuner's edits land mid-fight
    this.maxHp = this.hp = this.def.hp;
    this.dead = false;
    this.dying = false;   // doomed at 0 hp: held for Dendi's finishing smack (die())
    this.t = 0;
    this.rise = 0;
    this.state = 'chase';
    this.stateT = 3;
    this.next = 0;
    this.heading = 0;
    this.knock = 0;
    this.knockDir = new THREE.Vector3();
    this.drain = V(...arena.drain);
    this.floor = this.drain.y;
    this.shots = [];
    this.tufts = [];
    this.sink = 0;             // 0 up, 1 down in the drain (as it dies)

    const M = buildClog(this.r);
    Object.assign(this, { model: M, body: M.root });
    this.holder = new THREE.Group();
    this.holder.add(M.root);
    this.holder.position.copy(this.drain);
    M.root.scale.setScalar(0.001);
    scene.add(this.holder);

    const tele = (shape, geo) => { const m = new THREE.Mesh(geo, new TeleMaterial(hostile('clog'), shape)); m.material.opacity = 0; m.renderOrder = 3; m.visible = false; scene.add(m); return m; };
    const strip = () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5);
    this.lines = [tele('strip', strip()), tele('strip', strip())];
    this.snares = [0, 1, 2].map(() => tele('circle', new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2)));
    // over them, the space each attack fills (vfx.js volumes), shown and filled with its floor
    // shape (syncVolumes): the lash's low lane (3 cm: jump it), the roll's lane as tall as the
    // hairball (a jump doesn't clear it), each snare's half sphere
    this.lashH = 0.03; this.lashLen = 0.48; this.lashW = 0.07;
    this.rollH = this.r * 2; this.rollLen = 0.8; this.rollW = this.r * 1.8;
    this.snareR = 0.05;
    const vol = (kind, s) => { const m = fx.volume(hostile('clog'), kind, this.drain, s); m.visible = false; return m; };
    this.lashVols = [0, 1].map(() => vol('lane', V(this.lashW, this.lashH, this.lashLen)));
    this.rollVol = vol('lane', V(this.rollW, this.rollH, this.rollLen));
    this.snareVols = [0, 1, 2].map(() => vol('dome', this.snareR));
    this.rollAt = new THREE.Vector3();
    this.rollDir = new THREE.Vector3();
    // pinball: where it will land (a circle and a half sphere, scaled to the slam's radius); the ring
    // wave its last slam rolls out (roll-wave.js, and its hidden 'ring' wall)
    this.pinTele = tele('circle', new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2));
    this.pinVol = vol('dome', 1);
    this.waveMesh = new RollWave(); this.waveMesh.visible = false; scene.add(this.waveMesh);
    this.waveVol = vol('ring', V(1, 1, 1));
    this.wave = null;
    // comb: the lanes its hair curtains slam down in (strips across the tub, each with its tall lane)
    this.combTeles = [0, 1, 2, 3, 4].map(() => tele('strip', strip()));
    this.combVols = [0, 1, 2, 3, 4].map(() => vol('lane', V(1, 1, 1)));
    this.combX = [];
    this.hair = new ClogHair(scene, (c) => {   // a curtain slaps down: wet smears along its lane (harmless, they fade)
      for (let k = 0; k < 3; k++) this.fx.splat(this._puff.set(c.x, this.floor, c.z + c.len * (k + 0.5) / 3), GUNK(), c.width * 0.4);
    });
    // its hops between attacks, and how squashed (+) or stretched (-) it is (2nd-order spring)
    this.hop = null; this.hopWait = 0.3; this.lift = 0; this.squash = 0; this.squashV = 0;
    this.tiltX = 0; this.tiltXV = 0; this.tiltZ = 0; this.tiltZV = 0;
    this.faceY = 0; this.faceYV = 0; this.faceYaw = 0; this.faceYawV = 0;
    this.bristle = 0; this.shudder = 0; this.spinFlare = 0; this.winceT = 0; this.lobT = 0; this.enrageT = 0; this.lashT = 0;
    this.lockPopT = 0; this.ropesFresh = true; this.ropeAcc = 0;
    this.prevPos = this.drain.clone(); this.velSmoothed = new THREE.Vector3(); this.velLocal = new THREE.Vector3();
    this.prevHeading = 0; this.jukeDir = 0;
    const rK = LOOK.num('clog-motion-rope-k', 280), rTipK = LOOK.num('clog-motion-rope-tip-k', 28), rDrag = LOOK.num('clog-motion-rope-drag', 7.5);
    this.ropeK = Array.from({ length: ROPE_SEG + 1 }, (_, j) => rK + (rTipK - rK) * (j / ROPE_SEG) ** 0.7);
    this.ropeC = this.ropeK.map((k) => Math.max(rDrag, 2 * 0.48 * Math.sqrt(k)));
    this._at = new THREE.Vector3(); this._from = new THREE.Vector3();
    // tick() & animate() scratch: reuse instead of minting vectors/matrices every frame
    this._toP = new THREE.Vector3(); this._toDrain = new THREE.Vector3(); this._side = new THREE.Vector3();
    this._d = new THREE.Vector3(); this._tip = new THREE.Vector3(); this._lane = new THREE.Vector3(); this._puff = new THREE.Vector3(); this._contact = new THREE.Vector3();
    this._invRoot = new THREE.Matrix4(); this._qInv = new THREE.Quaternion();
    this._rp = new THREE.Vector3(); this._rt = new THREE.Vector3(); this._rn = new THREE.Vector3(); this._rb = new THREE.Vector3();
    this._goalP = new THREE.Vector3(); this._worldP = new THREE.Vector3(); this._look = new THREE.Vector3();
    this.tuftGeo = new THREE.ConeGeometry(0.004, 0.05, 5).translate(0, 0.025, 0);
    this.tuftMat = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.8 });
    // the drain itself: a dark grate that churns while it gurgles
    this.grate = new THREE.Mesh(new THREE.CircleGeometry(0.035, 24).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1a1a1e, metalness: 0.7, roughness: 0.4 }));
    this.grate.position.copy(this.drain).setY(this.floor + 0.0015);
    scene.add(this.grate);
    // the acid (acid phases): interactive 2D shallow-water wave simulation + unified bathroom-lit
    // acid surface shader (handles rising swell, ripples, porcelain wall meniscus, phase-2 whirlpool
    // funnel, and drain suction vortex in one draw), gravity-tapered spout stream, and iridescent
    // bubbles. Under the sheet, an unseen floor you float on, a little below its top so the jelly
    // wades in it (added to the world on the first tick, so the shader warm-up's copy never leaves one behind)
    const a = arena;
    const tubW = a.arenaMax[0] - a.arenaMin[0], tubL = a.arenaMax[2] - a.arenaMin[2];
    this.mid = V((a.arenaMin[0] + a.arenaMax[0]) / 2, this.floor, (a.arenaMin[2] + a.arenaMax[2]) / 2);
    this.acidY = this.floor;
    this.acidSim = new ClogAcidSim(a.arenaMin[0], a.arenaMax[0], a.arenaMin[2], a.arenaMax[2]);
    this._waveSample = { h: 0, sx: 0, sz: 0 };
    this._prevAcidP = null;
    this._prevAcidGrounded = true;
    const segX = IS_TOUCH ? 38 : 52, segZ = IS_TOUCH ? 28 : 38;
    const waterGeo = new THREE.PlaneGeometry(tubW, tubL, segX, segZ).rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(waterGeo, clogAcidMaterial());
    this.water.name = 'Clog tub acid';
    this.water.userData.noCollide = true;
    this.water.position.copy(this.mid);
    this.water.renderOrder = 2;
    this.water.visible = false;
    const wu = this.water.material.uniforms;
    wu.uCenter.value.set(this.mid.x, this.mid.z);
    wu.uExtent.value.set(tubW * 0.5, tubL * 0.5);
    wu.uDrainPos.value.set(this.drain.x, this.drain.z);
    wu.uSpoutPos.value.set(0.226 + 0.022, this.drain.z - 0.05);
    wu.uWaveMap.value = this.acidSim.texture;
    scene.add(this.water);
    this.acidFloor = new THREE.Mesh(new THREE.PlaneGeometry(tubW, tubL).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide, forceSinglePass: true }));   // one pass: never drawn, but its program must match the one the warm-up builds
    this.acidFloor.name = 'Acid surface';
    this.acidFloor.position.copy(this.mid);
    this.acidFloor.visible = false;
    scene.add(this.acidFloor);
    this.stream = new THREE.Mesh(buildAcidStreamGeo(), acidStreamMaterial());
    this.stream.name = 'Acid spout stream';
    this.stream.userData.noCollide = true;
    this.stream.position.set(0.226, this.floor, this.drain.z - 0.05);   // from the spout, just behind the drain (bathroom.js)
    this.stream.renderOrder = 3;
    this.stream.visible = false;
    scene.add(this.stream);
    // toxic bubbles: one instanced draw; each swells on the displaced surface, then pops with a ripple
    this.bubbleN = 36;
    this.bubbles = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), acidBubbleMaterial(), this.bubbleN);
    this.bubbles.name = 'Acid bubbles'; this.bubbles.userData.noCollide = true; this.bubbles.frustumCulled = false; this.bubbles.renderOrder = 3;
    this.bubbles.visible = false;
    this.bubbleList = Array.from({ length: this.bubbleN }, () => ({ x: this.mid.x, z: this.mid.z, t: 1, life: 1, size: 0 }));
    scene.add(this.bubbles);
    // the four rubber ducks, evenly round the middle of the tub floor; each has an unseen round
    // top you can stand on (its back)
    const D = this.def.skills.ducks;
    this.duckL = D.size;
    this.duckR = Math.min(D.ring, (a.arenaMax[2] - a.arenaMin[2]) / 2 - D.size * 0.6, (a.arenaMax[0] - a.arenaMin[0]) / 2 - D.size * 0.6);
    this.duckTop = D.size * 0.62;   // its back, over its bottom
    const duckGeo = buildDuck(D.size), duckMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0, emissive: LOOK.color('clog-duck', '#ffd21a'), emissiveIntensity: 0.12 });
    const backGeo = new THREE.CylinderGeometry(D.size * 0.34, D.size * 0.34, this.duckTop, 16).translate(0, this.duckTop / 2, 0), backMat = new THREE.MeshBasicMaterial({ visible: false });
    this.duckAng = Math.PI / 4;   // the ring turns by this (the whirlpool)
    this.ducks = [0, 1, 2, 3].map((i) => {
      const g = new THREE.Group(), body = new THREE.Mesh(duckGeo, duckMat), back = new THREE.Mesh(backGeo, backMat);
      back.name = 'Rubber duck';
      g.add(body, back);
      scene.add(g);
      return { i, g, body, back, dip: 0, y: this.floor, floating: false };
    });
    this.placeDucks(0);
    // the hair chunks it lobs at them: a thick clump of curls each, with its Warning on the duck
    // (a circle on its back and the column it splashes up, taller than a jump)
    const R = rng(31), clump = [];
    for (let k = 0; k < 26; k++) { const d = new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(); clump.push(curl(R, d.clone().multiplyScalar(0.008), new THREE.Vector3(R() - 0.5, R() - 0.5, R() - 0.5).normalize(), 0.03, 0.0028, HAIR[(R() * 7) | 0], 6)); }
    clump.push(paint(new THREE.IcosahedronGeometry(0.014, 1), HAIR[1]));
    const chunkGeo = mergeGeometries(clump), chunkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 });
    this.chunks = [0, 1, 2].map(() => {
      const m = new THREE.Mesh(chunkGeo, chunkMat);
      m.visible = false; scene.add(m);
      return { m, tele: tele('circle', new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2)), vol: vol('disc', 1), on: false, duck: 0, t: 0, from: new THREE.Vector3(), to: new THREE.Vector3() };
    });
    this.acid = null;
    this.acidDone = 0;   // how many acid phases it has had
  }

  // the shader warm-up (main.js): show what only an acid phase shows, so it's built up front
  warm(on) { for (const m of [this.water, this.stream, this.bubbles, ...this.chunks.map((c) => c.m)]) m.visible = on; this.hair.warm(on); }

  // where duck i sits on the ring (its middle on the water, or the floor), turned by duckAng
  duckAt(i, out, ang = this.duckAng) {
    const a = ang + i * Math.PI / 2;
    return out.set(this.mid.x + Math.cos(a) * this.duckR, 0, this.mid.z + Math.sin(a) * this.duckR);
  }
  // the ducks: floating on the acid (half under), or sat on the tub floor; each bobs on the
  // simulated waves, tilts with local wave slope, leaves wakes when orbiting, and dips when hit
  placeDucks(dt, spin = 0) {
    const waveAmp = this.water.material.uniforms.uWaveAmp.value;
    const ws = this._waveSample;
    for (const d of this.ducks) {
      const g = d.g;
      this.duckAt(d.i, g.position);
      d.y = Math.max(this.floor, this.acidY - this.duckL * 0.3);
      d.dip *= Math.exp(-6 * dt);
      const floating = d.y > this.floor + 0.001;
      if (floating && !d.floating) {
        d.floating = true;
        this.acidSim.splash(g.position.x, g.position.z, 0.085, 0.28, 0.32);   // buoyancy lift-off ripple
      } else if (!floating) {
        d.floating = false;
      }
      let bob = 0, roll = 0, pitch = 0;
      if (floating) {
        this.acidSim.sample(g.position.x, g.position.z, ws);
        bob = ws.h * waveAmp * 0.75 + Math.sin(this.t * 2.2 + d.i * 1.6) * 0.0022;
        roll = THREE.MathUtils.clamp(-ws.sx * 0.45 + bob * 4.5, -0.22, 0.22);
        pitch = THREE.MathUtils.clamp(ws.sz * 0.45, -0.22, 0.22);
        if (spin && dt > 0 && !juice.calm) {
          const ang = this.duckAng + d.i * Math.PI / 2;
          const speed = spin * this.duckR;
          this.acidSim.wake(g.position.x, g.position.z, -Math.sin(ang) * speed, Math.cos(ang) * speed, 0.068, 0.16, 0.24);
        }
      }
      g.position.y = d.y + bob - d.dip * 0.02;
      g.rotation.y = spin ? -(this.duckAng + d.i * Math.PI / 2) : Math.atan2(this.drain.x - g.position.x, this.drain.z - g.position.z);   // circling: along the ring; still: it looks at the drain
      g.rotation.z = roll;
      g.rotation.x = pitch;
      g.updateMatrixWorld(true);
    }
  }
  // the top of duck i's back (where a chunk lands), at ring angle `ang`
  duckBack(i, out, ang) { return this.duckAt(i, out, ang).setY(this.ducks[i].y + this.duckTop); }

  get position() { return this.holder.position; }
  center(out = new THREE.Vector3()) { return out.copy(this.holder.position).setY(this.holder.position.y + this.r * (1 - this.sink * 0.9)); }
  get stompTop() { return this.holder.position.y + this.r * 1.2 * (1 - this.sink * 0.9); }   // the crown of the hairball, within a jump (stomp, Pogo Stick)
  get shielded() { return this.state === 'acid'; }
  get immune() { return this.dying || this.rise < 1 || this.shielded; }   // damage() does nothing now: attacks shouldn't pick it
  get angry() { return this.hp < this.maxHp * this.def.skills.enrage.at; }

  damage(amount, color = '#fff', feedback = {}) {
    if (this.dead || this.dying || this.rise < 1) return;
    if (this.shielded) { this.fx.number(this.center().setY(this.holder.position.y + this.r * 2.2), 'SHIELDED', '#cfe6ff', 12); return; }
    this.hp -= amount;
    this.hitPop = 1;
    // reactive wet flinch: jiggle impulse, hair bristle, eye wince, subtle recoil tilt
    this.squashV += 4.2;
    this.bristle = Math.min(1.4, this.bristle + 0.75);
    this.winceT = 0.14;
    this.tiltXV -= 3.2;
    this.tiltZV += (Math.sin(this.t * 37) >= 0 ? 1 : -1) * 2.6;
    this.fx.number(this.center().setY(this.holder.position.y + this.r * 2.2), amount, color, 16, feedback);
    if (this.hp <= 0) { this.hp = 0; this.dying = true; }   // doomed, not dead: the cat finishes it (main.js)
  }

  // Dendi's paw lands: now it dies (the death animation in tick() takes over)
  die(impulseDir = null) {
    if (!this.dying) return;
    this.dying = false;
    this.dead = true;
    const dir = impulseDir ? impulseDir.clone().setY(0) : new THREE.Vector3(1, 0, 0);
    this.deathDir = dir.lengthSq() > 1e-6 ? dir.normalize() : dir.set(1, 0, 0);
    this.deathT = 0;
    this.deathVel = 0.65;
    this.deathPuffT = 0;
    this.deathSplatted = false;
  }

  update(dt, player) {
    const out = this.tick(dt, player);
    if (out.hurt) bus.emit('damage_taken', { targetId: PLAYER, amount: out.hurt, source: 'boss', drain: true });
    if (out.hit) bus.emit('damage_taken', { targetId: PLAYER, amount: out.hit, source: 'boss', knock: this.knock > 0 });
    if (out.bump) bus.emit('damage_taken', { targetId: PLAYER, amount: out.bump, source: 'boss', knock: this.knock > 0, body: true });   // a touch: once a second (run.js hit)
    if (out.slow) bus.emit('status_applied', { targetId: PLAYER, status: 'slow', duration: out.slow });
    bus.emit('boss_health', { name: this.arena.name, hp: this.hp, maxHp: this.maxHp, shielded: this.shielded, shieldText: 'SHIELDED: GET ON A DUCK' });
    return { push: out.push };
  }

  // roll along the heading, turning toward `target` at most `turn` rad/s; true if it hit the tub wall
  drive(dt, target, speed, turn) {
    const p = this.holder.position;
    if (target) {
      let d = Math.atan2(target.x - p.x, target.z - p.z) - this.heading;
      d = Math.atan2(Math.sin(d), Math.cos(d));
      this.heading += THREE.MathUtils.clamp(d, -turn * dt, turn * dt);
    }
    p.x += Math.sin(this.heading) * speed * dt;
    p.z += Math.cos(this.heading) * speed * dt;
    const a = this.arena, x0 = a.arenaMin[0] + this.r, x1 = a.arenaMax[0] - this.r, z0 = a.arenaMin[2] + this.r, z1 = a.arenaMax[2] - this.r;
    const wall = p.x < x0 || p.x > x1 || p.z < z0 || p.z > z1;
    p.x = THREE.MathUtils.clamp(p.x, x0, x1);
    p.z = THREE.MathUtils.clamp(p.z, z0, z1);
    this.model.root.rotation.y = this.heading;
    this.model.roll.rotation.x += speed * dt / this.r;                 // the hair rolls; the face stays on you
    return wall;
  }

  tick(dt, player) {
    this.t += dt;
    if (!this.solid) { this.solid = true; this.world.addCollider(this.acidFloor); for (const d of this.ducks) this.world.addCollider(d.back); }
    if (this.dying || this.dead) this.hair.clear(); else this.hair.update(dt);
    const SK = this.def.skills;
    const out = { push: null, hurt: 0, hit: 0, slow: 0, bump: 0 };
    const p = this.holder.position, P = player.position, M = this.model;
    const hide = () => { for (const m of [...this.lines, ...this.snares, ...this.volumes(), this.pinTele, ...this.combTeles, this.waveMesh]) { m.visible = false; } this.hair.clear(); this.wave = this.pin = this.comb = this.hop = null; this.lift = 0; this.struck = this.sprung = false; this.rearing = 0; };
    if (this.dead) {
      if (!this.deathSound) { this.deathSound = true; sfx.clogDeath(); hide(); this.endAcid(); }
      this.deathT = (this.deathT || 0) + dt;
      if (juice.calm) {
        this.sink = Math.min(1, this.sink + dt * 0.6);
        this.place(dt);
        this.animate(dt, 1, this._toP.set(0, 0, 1));
        this.holder.scale.multiplyScalar(Math.max(0, 1 - dt * 0.8));
        return out;
      }
      if (!this.deathDir) this.deathDir = new THREE.Vector3(1, 0, 0);
      if (this.deathVel == null) this.deathVel = 0.65;
      if (!this.deathSplatted) {
        this.deathSplatted = true;
        this.squash = 0.95;
        this.squashV = 0;
        this.tiltZV += (this.deathDir.x >= 0 ? -1 : 1) * 5;
        this.tiltXV += (this.deathDir.z >= 0 ? 1 : -1) * 5;
        for (let k = 0; k < 4; k++) {
          const a = k * (Math.PI / 2) + 0.4;
          this._puff.set(p.x + Math.cos(a) * this.r * 0.9, p.y + this.r * 0.5, p.z + Math.sin(a) * this.r * 0.9);
          this.fx.puff(this._puff, k % 2 ? 0x3b2618 : 0x8a9a5a, 0.036, 0.48);
        }
      }
      if (this.deathT < 0.10) {
        this.squash = 0.95;
        this.squashV = 0;
        this.place(dt);
        this.animate(dt, 1, this._toP.set(0, 0, 1));
        M.root.scale.set(1.32, 0.48, 1.32);
      } else {
        this.deathVel *= Math.exp(-dt * 5.5);
        p.x += this.deathDir.x * this.deathVel * dt;
        p.z += this.deathDir.z * this.deathVel * dt;
        if (this.arena?.arenaMin && this.arena?.arenaMax) {
          const a = this.arena;
          p.x = THREE.MathUtils.clamp(p.x, a.arenaMin[0] + this.r, a.arenaMax[0] - this.r);
          p.z = THREE.MathUtils.clamp(p.z, a.arenaMin[2] + this.r, a.arenaMax[2] - this.r);
        }
        if (this.deathT >= 0.18) this.sink = Math.min(1, this.sink + dt * 0.6);
        this.heading += dt * (4 + this.sink * 18);   // corkscrew whirlpool spin down the drain
        M.root.rotation.y = this.heading;
        this.place(dt);
        this.animate(dt, 1, this._toP.set(0, 0, 1));
        this.holder.scale.multiplyScalar(Math.max(0, 1 - dt * 0.8));
        this.deathPuffT = (this.deathPuffT || 0) - dt;
        if (this.deathPuffT <= 0 && this.holder.scale.x > 0.05) {
          this.deathPuffT = 0.08;
          const a = this.deathT * 23;
          this._puff.set(p.x + Math.cos(a) * this.r * 0.85, p.y + this.r * (0.7 - this.sink * 0.5), p.z + Math.sin(a) * this.r * 0.85);
          this.fx.puff(this._puff, (Math.floor(this.deathT * 12) % 2) ? 0x3b2618 : 0x8a9a5a, 0.032, 0.5);
        }
      }
      return out;
    }
    // doomed: it stops where it was hit and waits for the cat, stunned: a slow sway, lazy dazed eyes,
    // a ring of dizzy sparks. Nothing swells or shrinks (no breathing, jiggle, shudder or hit pop)
    if (this.dying) {
      this.shudder = this.bristle = this.squash = this.squashV = this.hitPop = 0;
      this.dazeT = (this.dazeT || 0) + dt;
      if (!juice.calm && this.dazeT >= 0.3) {
        this.dazeT = 0; this.dazeA = (this.dazeA || 0) + 1.3;
        const a = this.dazeA, y = p.y + this.r * 2.1;
        this.fx.puff(this._puff.set(p.x + Math.cos(a) * this.r * 0.7, y, p.z + Math.sin(a) * this.r * 0.7), 0xffe68a, 0.014, 0.5);
      }
      this.place(dt);
      this.animate(dt, 0.12, this._toP.copy(P).sub(p).setY(0));
      return out;
    }
    // rise out of the drain: squeezed tall & narrow through the grate, then popping bulbous
    if (this.rise < 1) {
      if (this.rise === 0) sfx.clogRise();
      const prevRise = this.rise;
      this.rise = Math.min(1, this.rise + dt * 0.55);
      const squeeze = 1 - Math.min(1, this.rise * 1.15);
      const sx = this.rise * (1 - squeeze * 0.55), sy = this.rise * (1 + squeeze * 0.65);
      M.root.scale.set(sx, sy, sx);
      p.y = this.floor + this.r * (this.rise - 1);
      this.heading = Math.atan2(P.x - p.x, P.z - p.z);
      M.root.rotation.y = this.heading;
      this.shudder = Math.max(this.shudder, 0.5 * (1 - this.rise));
      this.bristle = Math.max(this.bristle, 0.7 * this.rise);
      if (prevRise < 1 && this.rise >= 1) { this.squash = 0.55; this.squashV = 4.5; }   // big wet pop as it clears the drain
      if (Math.random() < dt * 30) this.fx.puff(this.drain.clone().setY(this.floor + 0.01), 0x8a9a5a, 0.02, 0.4);
      this.animate(dt, this.rise * 0.7, this._toP.copy(P).sub(p).setY(0));
      return out;
    }
    this.hitPop = Math.max(0, (this.hitPop || 0) - dt * 6);
    const angry = this.angry, toP = this._toP.copy(P).sub(p).setY(0), dist = toP.length();
    let mouth = 0;
    this.stateT -= dt;

    // the acid phases: at 75%, then 25%, whatever it was doing
    const acidAt = [SK.acid.first, SK.acid.second][this.acidDone];
    if (acidAt != null && this.hp < this.maxHp * acidAt && this.state !== 'acid') { hide(); this.startAcid(); }

    if (this.state === 'chase') {
      this.bound(dt, P, toP, dist, angry);
      if (this.stateT <= 0 && !this.hop) this.pick();
    } else if (this.state === 'pinball') {
      mouth = this.pinball(dt, P, player, out, angry);
    } else if (this.state === 'comb') {
      mouth = this.combing(dt, P, player, out, angry);
    } else if (this.state === 'lash') {
      // a rope (two when angry) rears up while its line fills on the floor; the aim locks halfway
      const wind = angry ? SK.lash.angryWindup : SK.lash.windup, n = angry ? 2 : 1;
      if (this.stateT > 0.3) {
        const prevU = this.rearing > 0 ? this.rearing : 0;
        const u = 1 - (this.stateT - 0.3) / wind;
        if (u < 0.5) this.drive(dt, P, 0, 4);
        if (prevU < 0.5 && u >= 0.5) this.lockPopT = 0.1;   // eyes snap wide on aim lock
        this.lines.forEach((L, i) => {
          L.visible = i < n;
          if (!L.visible) return;
          L.position.copy(p).setY(this.floor + 0.003);
          L.rotation.y = this.heading + (n > 1 ? (i ? 0.38 : -0.38) : 0);
          L.scale.set(0.07, 1, 0.48);
          L.material.progress = u;
          L.material.opacity = 0.8 + Math.sin(this.t * 26) * 0.2;
        });
        this.rearing = u;
        this.tiltX += (-0.28 * u - this.tiltX) * Math.min(1, dt * 8);   // lean back coiling
        this.bristle = Math.max(this.bristle, u * 0.7);
        if (u >= 0.5) this.shudder = Math.max(this.shudder, 0.35);
      } else {
        if (!this.struck) {
          this.struck = true;
          this.lashT = 0;
          sfx.clogLash();
          juice.feel('impact');
          this.squash = Math.max(this.squash, 0.5); this.squashV += 5.5;  // it heaves down with the rope
          this.tiltXV += 6.5;
          this.lines.forEach((L, i) => {
            if (!L.visible) return;
            L.material.progress = 1;
            const a = L.rotation.y, d = this._d.set(Math.sin(a), 0, Math.cos(a));
            const tip = this._tip.copy(p).addScaledVector(d, 0.42).setY(this.floor + 0.01);
            this.fx.impact(tip, hostile('clog'), 0.03, 12);
            this.fx.burst(tip, ['#3b2618', '#8a9a5a', '#5a3a24'], 6, 0.003, 0.25, this.floor);
            this.fx.splat(tip, GUNK(), 0.03);                              // where the rope slapped down: a wet smear
            this.fx.splat(this._puff.copy(p).addScaledVector(d, 0.22).setY(this.floor), GUNK(), 0.022);
            // anything of the jelly in the low lane along the line (jumping over it clears it)
            if (laneHits(this._lane.copy(L.position).setY(this.floor), d, this.lashLen, this.lashW, this.lashH, P, player.cfg)) { out.hit = SK.lash.dmg; out.slow = SK.lash.slow; this.contact(P, player.cfg); }
          });
        }
        this.lashT += dt;
        this.rearing = -1;                                              // slammed down along the line
        if (this.stateT <= 0) { hide(); this.struck = false; this.rearing = 0; this.toChase(); }
      }
    } else if (this.state === 'roll') {
      // spin up in place while the lane lights up, then roll along it
      if (!this.locked) {
        this.drive(dt, P, 0, 3);
        const w = 1 - this.stateT / (this.rollWind || Math.max(0.01, this.stateT));
        M.roll.rotation.x += dt * 30 * (1 - this.stateT);
        this.spinFlare = Math.max(this.spinFlare, 0.25 + w * 0.75);
        this.shudder = Math.max(this.shudder, w * 0.45);
        this.tiltX += (0.22 * w - this.tiltX) * Math.min(1, dt * 8);
        const L = this.lines[0];
        L.visible = true;
        L.position.copy(p).setY(this.floor + 0.003);
        L.rotation.y = this.heading;
        L.scale.set(this.r * 1.8, 1, 0.8);
        this.rollWind ??= Math.max(0.01, this.stateT);
        L.material.progress = 1 - this.stateT / this.rollWind;
        L.material.opacity = 0.8 + Math.sin(this.t * 30) * 0.2;
        if (Math.random() < dt * 20) this.fx.puff(p.clone().setY(this.floor + 0.01), 0x8a9a5a, 0.02, 0.3);
        if (this.stateT <= 0) {
          this.locked = true; this.stateT = SK.roll.time; this.rollWind = null; L.visible = false; sfx.clogRoll();
          // off it goes: a burst of grime behind it, stretched long, the camera kicked
          this.fx.impact(this._puff.copy(p).setY(this.floor + 0.02), hostile('clog'), LOOK.num('act2-muzzle-flash', 0.014) * 2.5, 10);
          this.fx.puff(this._puff, 0x6a5a3a, 0.05, 0.4);
          this.squash = -0.5; this.squashV = -3; this.trailT = 0; juice.feel('hit');
          this.rollAt.copy(p).setY(this.floor); this.rollDir.set(Math.sin(this.heading), 0, Math.cos(this.heading)); this.rollHit = false;
        }
      } else {
        this.spinFlare = Math.max(this.spinFlare, 0.85);
        // the lane it rolls down, as far as its front has got: anything of the jelly in it is hit
        // (once a roll), at any height up to the top of the hairball, so a jump doesn't clear it
        const reached = Math.min(this.rollLen, _rel.copy(p).sub(this.rollAt).dot(this.rollDir) + this.r);
        if (!this.rollHit && this.knock <= 0 && laneHits(this.rollAt, this.rollDir, reached, this.rollW, this.rollH, P, player.cfg)) {
          this.rollHit = true; out.hit = SK.roll.dmg; this.knockBack(toP, 1.0);
          this.slam(_rel.copy(toP).normalize().multiplyScalar(this.r).add(p).setY(P.y + 0.03), 1);   // it rolls into you: the wet slam where it struck
        }
        const wall = this.drive(dt, null, angry ? SK.roll.angrySpeed : SK.roll.speed, 0);
        if (Math.random() < dt * 25) this.fx.puff(p.clone().setY(this.floor + 0.01), 0x6a5a3a, 0.025, 0.35);
        if ((this.trailT -= dt) <= 0) { this.trailT = LOOK.num('clog-trail-every', 0.1); this.fx.splat(this._puff.copy(p).setY(this.floor), GUNK(), this.r * 0.35); }   // the track it leaves
        if (wall || this.stateT <= 0) {
          this.locked = false; sfx.clogSlam(); this.squash = 0.85; this.squashV = 7.5; this.tiltXV = -5;
          this.fx.impact(p.clone().setY(this.floor + 0.02), hostile('clog'), this.r * 0.6, 16);
          this.fx.burst(p.clone().setY(this.floor + 0.04), HAIR.slice(0, 6), 12, 0.004, 0.45, this.floor);
          this.fx.splat(this._puff.copy(p).setY(this.floor), GUNK(), this.r * 0.6);
          juice.feel(wall ? 'impact-big' : 'hit');
          this.toChase();
        }
      }
    } else if (this.state === 'snare') {
      // three circles fill round you (they follow you until halfway), then hair springs up in them
      const wind = SK.snare.windup - 0.25;   // the state's last quarter second is the spring itself
      if (this.stateT > 0.25) {
        const u = 1 - (this.stateT - 0.25) / wind;
        this.drive(dt, P, 0.03, 1);
        this.bristle = Math.max(this.bristle, u * 0.6);
        this.shudder = Math.max(this.shudder, u * 0.3);
        this.snares.forEach((m, i) => {
          if (u < 0.5 || !m.visible) {
            const a = i * 2.1 + this.t * 0.3, d = i ? 0.075 : 0;
            m.position.set(P.x + Math.cos(a) * d, this.floor + 0.003, P.z + Math.sin(a) * d);
          }
          m.visible = true;
          m.scale.setScalar(0.05);
          m.material.progress = u;
          m.material.opacity = 0.75 + 0.25 * Math.abs(Math.sin(this.t * 14));
        });
        mouth = 0.4;
      } else if (!this.sprung) {
        this.sprung = true;
        sfx.clogSnare();
        juice.feel('impact');
        this.squash = Math.max(this.squash, 0.5); this.squashV += 5; this.chomp = 0.3;   // it clenches as its hair springs
        for (const m of this.snares) {
          const c = m.position;
          this.fx.impact(this._puff.copy(c).setY(this.floor + 0.01), hostile('clog'), 0.025, 8);
          this.fx.splat(this._puff.setY(this.floor), GUNK(), 0.035);
          for (let k = 0; k < 7; k++) {
            const tuft = new THREE.Mesh(this.tuftGeo, this.tuftMat);
            const a = (k / 7) * Math.PI * 2;
            tuft.position.set(c.x + Math.cos(a) * 0.025, this.floor, c.z + Math.sin(a) * 0.025);
            tuft.rotation.set(Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4);
            this.scene.add(tuft);
            this.tufts.push({ m: tuft, t: 0, rx: tuft.rotation.x, rz: tuft.rotation.z, sx: 1, sz: 1, ph: a });
          }
          this.fx.burst(c.clone().setY(this.floor + 0.01), ['#3b2618', '#2a1a10', '#8a9a5a'], 6, 0.003, 0.3, this.floor);
          if (blastHits(_rel.copy(c).setY(this.floor), this.snareR, P, player.cfg)) { out.hit = SK.snare.dmg; out.slow = SK.snare.slow; this.contact(P, player.cfg); }   // a floor Blast: its half sphere
          m.visible = false;
        }
      }
      if (this.stateT <= 0) { this.sprung = false; hide(); this.toChase(); }
    } else if (this.state === 'acid') {
      mouth = this.acidPhase(dt, P, player, out);
    } else if (this.state === 'shed') {
      // wet-dog shudder, and hair tangles fly off it
      mouth = 0.55;
      this.shudder = Math.max(this.shudder, 1.0);
      this.bristle = Math.max(this.bristle, 0.9);
      this.tiltZV += Math.sin(this.t * 48) * 18 * dt;
      if (this.prevT > 0.4 && this.stateT <= 0.4) {
        const n = SK.shed.count + (angry ? 1 : 0);
        for (let k = 0; k < n; k++) {
          const a = this.heading + (k - (n - 1) / 2) * 1.1 + Math.PI;
          const q = p.clone().add(V(Math.sin(a), 0, Math.cos(a)).multiplyScalar(this.r + 0.04));
          this.clampIn(q);
          this.enemies.spawn('hair', q.setY(this.floor), 1.3);
          // a clump flying off it to where the tangle lands (it grows in as the clump gets there), and a smear there
          const from = this.center(this._puff);
          this.fx.glow.emit(from, hostile('clog'), 0.03, 0.012, 0.22, 1, this._side.copy(q).sub(from).divideScalar(0.22));
          this.fx.burst(from, HAIR.slice(0, 6), 3, 0.004, 0.4, this.floor);
          this.fx.splat(q, GUNK(), 0.03);
        }
        this.fx.puff(this.center(), 0x3b2618, 0.07, 0.5);
        this.fx.impact(this.center(this._puff), hostile('clog'), 0.04, 14);
        this.squash = Math.max(this.squash, 0.6); this.squashV += 6; juice.feel('hit');
        sfx.clogShed();
      }
      if (this.stateT <= 0) { M.root.position.x = 0; this.toChase(); }
    } else if (this.state === 'spray') {
      // spinning, spraying globs of drain gunk all round
      this.heading += dt * 8;
      M.root.rotation.y = this.heading;
      this.spinFlare = Math.max(this.spinFlare, 1.0);
      mouth = 1;
      this.sprayT = (this.sprayT ?? 0) - dt;
      if (this.sprayT <= 0) {
        // three streams at once, a third of a turn apart, a glob every tenth of a second: Shots
        // (fx.shot), each volley alternating floor level (jump it) and jump height (stay down)
        this.sprayT = SK.spray.every;
        this.volley = ((this.volley || 0) + 1) % 2;
        const y = shotTarget(P, player.cfg, this.volley ? SHOT_HEIGHT.jump : SHOT_HEIGHT.floor, this.floor).y;
        for (let k = 0; k < 3; k++) {
          const a = this.heading + k * Math.PI * 2 / 3, dir = V(Math.sin(a), 0, Math.cos(a));
          const from = p.clone().addScaledVector(dir, this.r).setY(y), to = p.clone().addScaledVector(dir, Math.max(dist, this.r + 0.15)).setY(y);
          this.shots.push(this.fx.shot(hostile('clog'), from, to, { speed: SK.spray.speed, size: 0.008, life: 1.4 }));
          this.fx.impact(from, hostile('clog'), LOOK.num('act2-muzzle-flash', 0.014), 2);   // spat out of its hair
        }
        this.squashV += 2.2;                                             // a heave with every volley
        sfx.clogSpit();
      }
      if (this.stateT <= 0) this.toChase();
    }
    this.syncVolumes();
    if (this.state !== 'acid') this.placeDucks(dt);
    this.prevT = this.stateT;
    if (angry && !this.wasAngry) { sfx.bossShift(); this.enrageT = 0.55; this.bristle = 1.3; this.squashV += 6; }
    this.wasAngry = angry;
    if ((this.chomp = Math.max(0, (this.chomp || 0) - dt)) > 0) mouth = 1;
    this.place(dt);
    this.animate(dt, mouth, toP);

    // bumping into it knocks you back
    if (this.knock <= 0 && dist < this.r + 0.02 && Math.abs(P.y - (p.y - this.r * 0.05)) < 0.12) {
      const rolling = this.state === 'roll' && this.locked;
      if (rolling) out.hit = Math.max(out.hit, SK.roll.dmg); else out.bump = this.def.contact;   // the roll is its attack; a plain bump is a touch
      out.slow = Math.max(out.slow, SK.chase.tangle ?? 0.8);                  // a mouthful of hair: tangled for a moment
      this.knockBack(toP, rolling ? 1.0 : 0.8);
      this.slam(_rel.copy(toP).normalize().multiplyScalar(this.r).add(p).setY(P.y + 0.03), 1);
      this.chomp = 0.45;
    }
    this.waves(dt, P, player, out);
    if (this.knock > 0) { this.knock -= dt; out.push = (out.push || new THREE.Vector3()).clone().addScaledVector(this.knockDir, this.knockSpeed); }

    // gunk globs
    for (const s of this.shots) {
      if (this.fx.shotStep(s, dt, this.world, P, player.cfg)) { out.hit = Math.max(out.hit, SK.spray.dmg); this.contact(P, player.cfg, 0.6); }
      if (s.done) { this.fx.splat(this._puff.set(s.m.position.x, this.floor, s.m.position.z), GUNK(), 0.014); sfx.clogSplat(); }   // where the glob ended: a smear
    }
    this.shots = this.shots.filter((s) => !s.done);
    // hair tufts from a snare: overshooting elastic pop-up, writhing sway, then wilt down
    for (const f of this.tufts) {
      f.t += dt;
      const up = f.t < 0.18 ? Math.sin((f.t / 0.18) * Math.PI * 0.68) * 1.18 : 1;
      const down = Math.max(0, 1 - Math.max(0, f.t - 0.52) * 2.1);
      const sy = Math.max(0, up * down);
      const sx = (f.sx || 1) * (1 + (1 - Math.min(1, f.t * 5)) * 0.25);
      f.m.scale.set(sx, sy, (f.sz || 1) * (sx / (f.sx || 1)));
      if (!juice.calm) {
        const w = Math.sin(this.t * 14 + (f.ph || 0)) * 0.16 * down;
        f.m.rotation.x = (f.rx || 0) + w;
        f.m.rotation.z = (f.rz || 0) + Math.cos(this.t * 11 + (f.ph || 0)) * 0.14 * down;
      }
      if (f.t > 1) { this.scene.remove(f.m); f.done = true; }
    }
    this.tufts = this.tufts.filter((f) => !f.done);
    return out;
  }

  volumes() { return [...this.lashVols, this.rollVol, ...this.snareVols, this.pinVol, this.waveVol, ...this.combVols]; }   // (the chunks' are their own: acidPhase)
  // each volume shows, sits, turns and fills with the floor Warning it stands over
  syncVolumes() {
    const pair = (v, f, on) => {
      v.visible = on && f.visible;
      if (!v.visible) return;
      v.position.copy(f.position).setY(this.floor);
      v.rotation.y = f.rotation.y;
      v.material.progress = f.material.progress;
      v.material.opacity = f.material.opacity;
    };
    this.lashVols.forEach((v, i) => pair(v, this.lines[i], this.state === 'lash'));
    pair(this.rollVol, this.lines[0], this.state === 'roll');
    this.snareVols.forEach((v, i) => pair(v, this.snares[i], true));
    pair(this.pinVol, this.pinTele, this.state === 'pinball');
    if (this.pinVol.visible) { this.pinVol.position.copy(this.pinTele.position).setY(this.floor); this.pinVol.scale.setScalar(this.pinTele.scale.x); }
    this.combVols.forEach((v, i) => {
      pair(v, this.combTeles[i], this.state === 'comb');
      if (v.visible) v.scale.set(this.combTeles[i].scale.x, this.combH, this.combTeles[i].scale.z);
    });
  }

  // how high it sits: on the tub floor, sunk into the drain as `sink` goes to 1; integrates the
  // underdamped squash-and-stretch jiggle spring and pitch/roll banking
  place(dt) {
    const p = this.holder.position, M = this.model, calm = juice.calm;
    const h = Math.min(dt, 0.05);
    const acidBob = this.state === 'acid' && !calm && this.lift > 0.005 ? Math.sin(this.t * 2.8) * 0.009 : 0;
    p.y = this.floor + this.r * 0.05 - this.sink * this.r * 1.6 + this.lift + acidBob;
    // 2nd-order underdamped wet-mass jiggle spring (2-3 juicy wobbles on every slam/hop/hit)
    const jK = LOOK.num('clog-motion-jiggle-k', 135), jC = LOOK.num('clog-motion-jiggle-c', 8.5);
    if (calm) {
      this.squash *= Math.exp(-8 * h); this.squashV = 0;
    } else {
      this.squashV += (-jK * this.squash - jC * this.squashV) * h;
      this.squash = THREE.MathUtils.clamp(this.squash + this.squashV * h, -0.75, 0.95);
    }
    // pitch/roll banking & recoil springs
    this.tiltXV += (-95 * this.tiltX - 11 * this.tiltXV) * h;
    this.tiltZV += (-95 * this.tiltZ - 11 * this.tiltZV) * h;
    this.tiltX = THREE.MathUtils.clamp(this.tiltX + this.tiltXV * h, -0.55, 0.55);
    this.tiltZ = THREE.MathUtils.clamp(this.tiltZ + this.tiltZV * h, -0.55, 0.55);
    const acidRockX = this.state === 'acid' && !calm ? Math.sin(this.t * 2.1) * 0.08 : 0;
    const acidRockZ = this.state === 'acid' && !calm ? Math.cos(this.t * 1.7) * 0.09 : 0;
    M.root.rotation.x = calm ? 0 : this.tiltX + acidRockX;
    const sway = this.dying && !calm ? Math.sin(this.t * 1.8) * 0.1 : 0;   // stunned: a slow lean side to side
    M.root.rotation.z = calm ? 0 : this.tiltZ + acidRockZ + sway;
    // volume-preserving squash-and-stretch (plus corkscrew stretch when sucked down the drain)
    const b = 1 + (this.hitPop || 0) * 0.05;
    const sy = THREE.MathUtils.clamp(1 - this.squash * 0.36 + (this.dead ? this.sink * 0.85 : 0), 0.52, 1.9);
    const sxz = 1 / Math.sqrt(sy);
    M.root.scale.set(b * sxz, b * sy, b * sxz);
  }

  // the living bits: GPU hair & core flow, XPBD braided hair ropes, bobbling caught debris,
  // expressive eyes/brows/teeth/face lag, and gravity-stretching slime drips
  animate(dt, mouth, toP) {
    const M = this.model, t = this.t, calm = juice.calm, angry = this.angry;
    const h = Math.min(Math.max(dt, 1e-4), 0.05);
    const pace = angry ? 1.55 : 1.0;

    // 1. Decay transient impulses & compute smoothed world/local velocity for secondary inertia
    this.bristle *= Math.exp(-5.5 * h);
    this.shudder *= Math.exp(-9 * h);
    this.spinFlare *= Math.exp(-6 * h);
    this.winceT = Math.max(0, this.winceT - h);
    this.lockPopT = Math.max(0, this.lockPopT - h);
    this.lobT = Math.max(0, this.lobT - h);
    this.enrageT = Math.max(0, this.enrageT - h);

    const p = this.holder.position;
    this._d.copy(p).sub(this.prevPos).divideScalar(h);   // instantaneous world velocity (m/s)
    this.prevPos.copy(p);
    // clamp teleport spikes so shaders/springs never explode on story teleports
    if (this._d.lengthSq() > 16) { this._d.set(0, 0, 0); this.ropesFresh = true; }
    const oldVx = this.velSmoothed.x, oldVy = this.velSmoothed.y, oldVz = this.velSmoothed.z;
    const vLerp = 1 - Math.exp(-11 * h);
    this.velSmoothed.lerp(this._d, vLerp);
    // linear acceleration for debris/face inertia
    const accX = (this.velSmoothed.x - oldVx) / h, accY = (this.velSmoothed.y - oldVy) / h, accZ = (this.velSmoothed.z - oldVz) / h;
    let dHead = this.heading - this.prevHeading;
    dHead = Math.atan2(Math.sin(dHead), Math.cos(dHead));
    const yawRate = dHead / h;
    this.prevHeading = this.heading;

    // organic breathing pulse on body
    if (!calm && !this.dying) {
      const breath = 1 + Math.sin(t * 3.4 * pace) * (angry ? 0.055 : 0.038);
      M.root.scale.y *= breath;
      M.root.scale.x /= Math.sqrt(breath);
      M.root.scale.z /= Math.sqrt(breath);
    }

    // 2. GPU hair strands & churning core uniforms (zero CPU vertex work!)
    M.root.updateMatrixWorld(true);
    M.roll.getWorldQuaternion(this._qInv).invert();
    const hairDrag = LOOK.num('clog-motion-hair-drag', 0.42);
    this.velLocal.copy(this.velSmoothed).applyQuaternion(this._qInv).multiplyScalar(hairDrag);
    if (this.velLocal.length() > 1.2) this.velLocal.setLength(1.2);
    const U = M.uniforms;
    if (calm) {
      U.uClogVel.value.set(0, 0, 0);
      U.uClogFX.value.set(Math.max(0, this.squash) * 0.25, 0, 0, 0);
    } else {
      U.uClogTime.value += h * pace;
      U.uClogVel.value.copy(this.velLocal);
      const baseWrithe = LOOK.num('clog-motion-hair-writhe', 0.16) * (angry ? 1.45 : 1);
      const bristleAmp = LOOK.num('clog-motion-hair-bristle', 0.24) * (this.bristle + (angry ? 0.35 : 0) + this.enrageT * 0.9);
      U.uClogFX.value.set(this.squash, baseWrithe + bristleAmp, this.spinFlare, this.shudder + this.enrageT * 0.7);
    }

    // 3. Physics-driven braided hair ropes (stepChain in world space + floor/acid clamping)
    this.stepRopes(h, calm, angry);

    // 4. Caught-debris 2-DOF damped springs (bobble, twang, elastic flop, gelatinous soap scum)
    const propK = LOOK.num('clog-motion-prop-k', 180), propC = LOOK.num('clog-motion-prop-c', 7.0);
    const impX = THREE.MathUtils.clamp(-accZ * 0.45 - this.squashV * 0.65, -24, 24);
    const impZ = THREE.MathUtils.clamp(accX * 0.45 + yawRate * 1.4, -24, 24);
    for (const pr of M.props) {
      if (calm) {
        pr.obj.rotation.copy(pr.baseRot);
        pr.obj.scale.copy(pr.baseScale);
        continue;
      }
      const fk = propK * pr.freq * pr.freq, fc = propC * pr.freq;
      const sh = this.shudder * 28 * Math.sin(t * 46 + pr.phase);
      const idle = Math.sin(t * 2.6 * pr.freq * pace + pr.phase) * 0.8;
      pr.vx += (impX * pr.amp + sh + idle - fk * pr.ax - fc * pr.vx) * h;
      pr.vz += (impZ * pr.amp - sh * 0.8 + Math.cos(t * 2.1 * pr.freq * pace + pr.phase) * 0.8 - fk * pr.az - fc * pr.vz) * h;
      pr.ax = THREE.MathUtils.clamp(pr.ax + pr.vx * h, -0.75, 0.75);
      pr.az = THREE.MathUtils.clamp(pr.az + pr.vz * h, -0.75, 0.75);
      if (pr.kind === 'scum') {
        const w = 1 + Math.sin(t * 4.2 * pr.freq * pace + pr.phase) * 0.14 + pr.ax * 0.42;
        const iw = 1 / Math.sqrt(Math.max(0.45, w));
        pr.obj.scale.set(pr.baseScale.x * iw, pr.baseScale.y * w, pr.baseScale.z * iw);
      } else if (pr.kind === 'elastic') {
        pr.obj.rotation.set(pr.baseRot.x + pr.ax * 0.8, pr.baseRot.y + pr.az * 0.4, pr.baseRot.z + pr.az * 0.8);
        const s = 1 + pr.ax * 0.28 + this.spinFlare * 0.22;
        pr.obj.scale.set(pr.baseScale.x * s, pr.baseScale.y / Math.sqrt(Math.max(0.5, s)), pr.baseScale.z);
      } else {
        pr.obj.rotation.set(pr.baseRot.x + pr.ax, pr.baseRot.y, pr.baseRot.z + pr.az);
      }
    }

    // 5. Floating face lag, expressive eyes/brows/pupils, and gnashing maw/teeth
    if (!calm) {
      this.faceYV += (-120 * this.faceY - 10 * this.faceYV - accY * 0.04 - this.squashV * 0.015) * h;
      this.faceY = THREE.MathUtils.clamp(this.faceY + this.faceYV * h, -this.r * 0.18, this.r * 0.18);
      this.faceYawV += (-110 * this.faceYaw - 11 * this.faceYawV - yawRate * 0.35) * h;
      this.faceYaw = THREE.MathUtils.clamp(this.faceYaw + this.faceYawV * h, -0.26, 0.26);
      M.face.position.y = this.faceY;
      M.face.rotation.y = this.faceYaw;
    } else {
      M.face.position.y = 0; M.face.rotation.y = 0;
    }
    this.mouthK = (this.mouthK || 0) + (mouth - (this.mouthK || 0)) * (1 - Math.exp(-12 * h));
    const windup = (this.state === 'lash' && this.rearing > 0) || (this.state === 'pinball' && this.pin?.phase === 'crouch')
      || (this.state === 'roll' && !this.locked) || (this.state === 'snare' && !this.sprung) || this.state === 'comb';
    const gnash = !calm && (windup || angry || this.state === 'shed') ? Math.sin(t * (angry ? 28 : 19)) * 0.14 : 0;
    M.maw.scale.set(1 + this.mouthK * 0.22, Math.max(0.32, 0.5 + this.mouthK * 1.15 + gnash), 1);
    M.maw.rotation.z = calm ? 0 : Math.sin(t * 6.5) * 0.08 * this.mouthK + (angry ? 0.06 : 0);
    for (const th of M.teeth) {
      const chatter = !calm ? Math.sin(t * (angry ? 30 : 21) + th.phase) * (windup || angry ? 0.018 : 0.005) * this.r : 0;
      th.m.position.y = th.baseY + th.row * chatter;
      th.m.rotation.x = th.row * this.mouthK * 0.38;   // teeth flare outward when roaring/chomping
    }
    // eyes: staggered blinking, pupil tracking, windup squint, lock-beat pop, hit wince, angry pulse
    let lookX = 0, lookY = 0;
    if (toP && toP.lengthSq() > 1e-4) {
      const sH = Math.sin(this.heading), cH = Math.cos(this.heading);
      const localX = toP.x * cH - toP.z * sH, localZ = toP.x * sH + toP.z * cH;
      lookX = THREE.MathUtils.clamp(Math.atan2(localX, Math.max(0.05, localZ)) * 0.12, -0.09, 0.09);
      lookY = this.lift > 0.02 ? -0.05 : 0;
    }
    if (this.dying && !calm) { lookX = Math.sin(t * 2.4) * 0.09; lookY = Math.cos(t * 2.4) * 0.06; }   // dazed: eyes drift in a slow circle
    for (let i = 0; i < M.eyeParts.length; i++) {
      const ep = M.eyeParts[i];
      const blinkPeriod = angry ? 2.6 : 3.8;
      const bPh = (t + i * 0.06 + 1.1) % blinkPeriod;
      const blink = !calm && !this.dying && bPh < 0.13 ? Math.sin((bPh / 0.13) * Math.PI) : 0;
      let sy = 1 - blink * 0.86;
      if (this.winceT > 0) sy = Math.min(sy, 0.16);
      else if (this.dying) sy = Math.min(sy, 0.7);   // heavy lids
      else if (this.lockPopT > 0) sy = Math.max(sy, 1.38);
      else if (windup) sy *= 0.62;
      else if (this.mouthK > 0.7) sy *= 1.18;
      ep.g.scale.y = sy;
      ep.iris.position.set(ep.irisPos.x + lookX, ep.irisPos.y + lookY, ep.irisPos.z);
      ep.pupil.position.set(ep.pupilPos.x + lookX * 1.15, ep.pupilPos.y + lookY * 1.15, ep.pupilPos.z);
      const pupilScale = angry && !calm ? 0.75 + Math.sin(t * 18 + i) * 0.15 : 1;
      ep.pupil.scale.set(0.34 * 0.24 * pupilScale, 0.34 * 0.24 * pupilScale, 0.34 * 0.12);
      const browAng = (windup ? 0.22 : 0) + (angry ? 0.18 + Math.sin(t * 14 + i * 2) * 0.07 : 0) - (this.dying ? 0.35 : 0);
      ep.brow.rotation.z = ep.browZ + ep.sign * browAng;
      ep.brow.position.y = ep.browY - (windup ? 0.05 : 0) + (this.lockPopT > 0 ? 0.08 : 0);
      if (ep.mat && ep.mat.emissiveIntensity != null) {
        ep.mat.emissiveIntensity = (angry ? 1.15 + Math.sin(t * 12) * 0.25 : 0.8) + (this.lockPopT > 0 ? 0.6 : 0);
      }
    }

    // 6. Living slime drips: gravity elongation, pinch-off recoil, and jump/spin stretch
    const liftStretch = Math.min(1.6, this.lift * 9);
    for (const d of M.drips) {
      if (calm) {
        d.m.position.copy(d.basePos);
        d.m.scale.set(1, 2.2, 1);
        d.m.rotation.set(0, 0, 0);
        continue;
      }
      const u = (t * d.rate * pace + d.phase) % 1;
      if (u < d.prevU) d.recoil = 1;   // pinched off -> snap back with elastic bounce!
      d.prevU = u;
      d.recoil *= Math.exp(-12 * h);
      const droop = u < 0.86 ? (u / 0.86) ** 1.4 : 1 - (u - 0.86) / 0.14;
      const bounce = Math.sin(d.recoil * Math.PI * 2.5) * d.recoil * 0.55;
      const sy = Math.max(0.85, 1.15 + droop * 2.45 + liftStretch - bounce);
      const sxz = 1 / Math.sqrt(Math.max(0.5, sy * 0.55));
      d.m.scale.set(sxz, sy, sxz);
      d.m.position.set(d.basePos.x, d.basePos.y - (sy - 1.4) * this.r * 0.045, d.basePos.z);
      // tilt opposite horizontal velocity + flare outward on spin
      d.m.rotation.set(THREE.MathUtils.clamp(-this.velLocal.z * 0.45, -0.7, 0.7), 0, THREE.MathUtils.clamp(this.velLocal.x * 0.45 + this.spinFlare * 0.55, -0.8, 0.8));
    }
  }

  // simulate all 4 braided hair ropes in world space via stepChain() and skin their tube vertices
  stepRopes(dt, calm, angry) {
    const M = this.model, t = this.t, r = this.r, p = this.holder.position;
    const sH = Math.sin(this.heading), cH = Math.cos(this.heading);
    const floorY = Math.max(this.floor, this.acid ? this.acidY - 0.008 : this.floor);
    const pace = angry ? 1.55 : 1.0;

    // build world-space goal pose for each rope based on the Clog's current combat state
    for (const R of M.ropes) {
      const lashing = this.state === 'lash' && R.i < (angry ? 2 : 1);
      const upper = R.i < 2;
      // root world position from root matrix
      this._goalP.copy(R.anchor).applyMatrix4(M.root.matrixWorld);
      R.goal[0].copy(this._goalP);

      // determine target reach & curve profile
      const reach = lashing && this.rearing < 0 ? R.len * 1.45 : R.len;
      const segL = reach / ROPE_SEG;
      // lash line angle if lashing
      const lashAng = lashing && this.lines[R.i]?.visible ? this.lines[R.i].rotation.y : this.heading;
      const sL = Math.sin(lashAng), cL = Math.cos(lashAng);
      const sideX = cH, sideZ = -sH;   // right vector in world space

      for (let j = 1; j <= ROPE_SEG; j++) {
        const u = j / ROPE_SEG;
        let lx = R.x * r * (1 + u * 0.65);   // local right
        let ly = R.y * r - u * reach * 0.35; // local up
        let lz = r * 0.6 + u * reach * 0.85; // local forward

        if (this.dead) {
          // flailing desperately skyward as it spirals down
          const fl = t * 14 + R.phase + u * 3.5;
          lx = R.x * r * (1.2 + u * 1.8) + Math.sin(fl) * r * 0.8 * u;
          ly = R.y * r + u * reach * 0.95;
          lz = r * 0.4 + Math.cos(fl) * r * 0.8 * u;
        } else if (this.rise < 1) {
          // erupting out of the drain first to grip the floor
          lx = R.x * r * (1.1 + u * 1.6);
          ly = R.y * r + Math.sin(u * Math.PI) * r * 0.9 - u * r * 0.8;
          lz = r * 0.5 + u * reach * 0.9;
        } else if (lashing && this.rearing > 0) {
          // scorpion-tail coil high overhead (base leads, tip lags)
          const coil = Math.min(1, this.rearing * 1.25 - u * 0.25);
          const q = this.rearing >= 0.5 && !calm ? Math.sin(t * 48 + j) * r * 0.14 * u : 0;
          lx = R.x * r * (1 - coil * 0.55) + q;
          ly = R.y * r + coil * reach * 0.95 * Math.sin(u * Math.PI * 0.72);
          lz = r * 0.6 + (1 - coil * 1.55) * u * reach * 0.75;
        } else if (lashing && this.rearing < 0) {
          // progressive whip-wave crack slamming straight along the lash line!
          const wave = THREE.MathUtils.clamp(this.lashT * 11 - u * 0.55, 0, 1);
          const arc = Math.sin(wave * Math.PI) * r * 0.65 * (1 - u * 0.4);
          const gx = R.goal[0].x + sL * (u * reach * (0.35 + 0.65 * wave));
          const gz = R.goal[0].z + cL * (u * reach * (0.35 + 0.65 * wave));
          const gy = Math.max(floorY + R.thick, R.goal[0].y * (1 - wave) + (floorY + R.thick) * wave + arc);
          R.goal[j].set(gx, gy, gz);
          continue;
        } else if (this.state === 'pinball') {
          if (this.pin?.phase === 'crouch') {
            // braced down into the tub floor like coiled springs
            lx = R.x * r * (1.5 + u * 1.7);
            ly = -r * 0.85 - u * r * 0.2;
            lz = r * 0.4 + u * reach * 0.65;
          } else if (this.pin?.phase === 'air') {
            // streaming wildly upward and back during the leap
            lx = R.x * r * (1.3 + u * 1.1) + Math.sin(t * 16 + R.phase + u * 3) * r * 0.35 * u;
            ly = R.y * r + u * reach * 0.75;
            lz = r * 0.3 - u * reach * 0.85;
          } else {
            // slammed flat radially across the floor
            lx = R.x * r * (1.8 + u * 2.2);
            ly = -r * 0.9;
            lz = r * 0.5 + u * reach * 0.75;
          }
        } else if (this.state === 'comb') {
          // thrashing high overhead in rhythm with the comb waves
          const sway = Math.sin(t * 9 * pace + R.phase + u * 2.4) * r * 1.1 * u;
          lx = R.x * r * (1.2 + u * 1.1) + sway;
          ly = R.y * r + u * reach * 0.85;
          lz = r * 0.5 + u * reach * 0.45;
        } else if (this.state === 'snare') {
          // plunging straight down into the tub floor as if burrowing to pop up as snares
          lx = R.x * r * (1.2 + u * 1.4);
          ly = R.y * r - u * reach * 0.95;
          lz = r * 0.55 + u * reach * 0.45;
        } else if (this.state === 'roll') {
          if (!this.locked) {
            // tucked tight while revving up
            lx = R.x * r * (0.9 + u * 0.4);
            ly = R.y * r - u * r * 0.35;
            lz = r * 0.45 - u * reach * 0.45;
          } else {
            // whip-tails streaming straight behind the rolling hairball
            lx = R.x * r * (1.1 + u * 0.7) + Math.sin(t * 22 + R.phase + u * 4) * r * 0.3 * u;
            ly = R.y * r + Math.sin(u * Math.PI) * r * 0.35;
            lz = -r * 0.3 - u * reach * 0.95;
          }
        } else if (this.state === 'shed') {
          // wet-dog chaotic corkscrew flailing outward
          const fl = t * 24 + R.phase + u * 4.5;
          lx = R.x * r * (1.4 + u * 1.9) + Math.cos(fl) * r * 0.7 * u;
          ly = R.y * r + Math.sin(fl * 1.2) * r * 0.9 * u;
          lz = r * 0.3 + Math.sin(fl) * r * 0.7 * u;
        } else if (this.state === 'spray') {
          // flared straight out horizontally, whipping centrifugally
          lx = R.x * r * (1.6 + u * 2.4);
          ly = R.y * r + Math.sin(t * 14 + R.phase + u * 3) * r * 0.35 * u;
          lz = r * 0.2 - u * reach * 0.4;
        } else if (this.state === 'acid') {
          // floating & swaying on the acid surface; upper ropes sling forward on lobChunks!
          const sling = upper && this.lobT > 0 ? Math.sin((this.lobT / 0.45) * Math.PI) : 0;
          lx = R.x * r * (1.3 + u * 1.2) + Math.sin(t * 3 + R.phase + u * 2) * r * 0.45 * u;
          ly = R.y * r + sling * reach * 0.75 * u - (1 - sling) * r * 0.35 * u;
          lz = r * 0.55 + u * reach * (0.75 + sling * 0.45);
        } else {
          // chase & hops: creepy reaching tendrils, kicking back mid-hop, sprawling on landing
          const w1 = !calm ? Math.sin(t * 3.1 * pace + R.phase + u * 2.8) * r * 0.55 * u : 0;
          const w2 = !calm ? Math.cos(t * 2.4 * pace + R.phase + u * 2.1) * r * 0.35 * u : 0;
          const hopBack = this.hop ? -reach * 0.55 * u : 0;
          const landSpread = Math.max(0, this.squash) * r * 1.4 * u;
          lx = R.x * r * (1.1 + u * 0.8) + Math.sign(R.x) * landSpread + w1;
          ly = R.y * r + (this.hop ? u * r * 0.7 : -u * reach * 0.32) + w2;
          lz = r * 0.6 + u * reach * 0.8 + hopBack;
        }

        // transform local goal into world space (using heading & holder position)
        const wx = p.x + sideX * lx + sH * lz;
        const wy = Math.max(floorY + R.thick * (1 - u * 0.5), p.y + ly);
        const wz = p.z + sideZ * lx + cH * lz;
        R.goal[j].set(wx, wy, wz);
      }
      // enforce segment length on goal so stepChain's rest-length matches
      for (let j = 1; j <= ROPE_SEG; j++) {
        this._d.copy(R.goal[j]).sub(R.goal[j - 1]);
        const dLen = this._d.length();
        if (dLen > 1e-6) R.goal[j].copy(R.goal[j - 1]).addScaledVector(this._d, segL / dLen);
      }
    }

    // initialize or substep chains (fixed 1/60s steps like tentacles.js)
    const STEP = 1 / 60;
    if (this.ropesFresh || calm) {
      this.ropesFresh = false;
      for (const R of M.ropes) {
        for (let j = 0; j <= ROPE_SEG; j++) { R.sim[j].copy(R.goal[j]); R.vel[j].set(0, 0, 0); }
      }
    } else {
      this.ropeAcc = Math.min(this.ropeAcc + dt, STEP * 3);
      while (this.ropeAcc >= STEP) {
        this.ropeAcc -= STEP;
        for (const R of M.ropes) {
          stepChain(R.sim, R.vel, R.goal, this.ropeK, this.ropeC, STEP, 0.45, 0.002, 0.62, 0.12);
          // floor / acid surface collision so ropes slap and sprawl naturally
          for (let j = 1; j <= ROPE_SEG; j++) {
            const minY = floorY + R.thick * (1 - (j / ROPE_SEG) * 0.6);
            if (R.sim[j].y < minY) { R.sim[j].y = minY; if (R.vel[j].y < 0) R.vel[j].y *= -0.2; }
          }
        }
      }
    }

    // skin each braided rope tube in root-local space using parallel transport (zero kinks or flips)
    this._invRoot.copy(M.root.matrixWorld).invert();
    for (const R of M.ropes) {
      for (let j = 0; j <= ROPE_SEG; j++) R.pts[j].copy(R.sim[j]).applyMatrix4(this._invRoot);
      // 1-pass curve relaxation on interior points for silky wet-hair flow
      for (let j = 1; j < ROPE_SEG; j++) {
        R.pts[j].x = R.pts[j].x * 0.5 + (R.pts[j - 1].x + R.pts[j + 1].x) * 0.25;
        R.pts[j].y = R.pts[j].y * 0.5 + (R.pts[j - 1].y + R.pts[j + 1].y) * 0.25;
        R.pts[j].z = R.pts[j].z * 0.5 + (R.pts[j - 1].z + R.pts[j + 1].z) * 0.25;
      }
      const pos = R.geo.attributes.position.array, nrm = R.geo.attributes.normal.array;
      for (let j = 0; j <= ROPE_SEG; j++) {
        const u = j / ROPE_SEG;
        const rad = R.thick * (1 - u * 0.65);
        const cur = R.pts[j];
        if (j === 0) this._rt.copy(R.pts[1]).sub(cur);
        else if (j === ROPE_SEG) this._rt.copy(cur).sub(R.pts[j - 1]);
        else this._rt.copy(R.pts[j + 1]).sub(R.pts[j - 1]);
        if (this._rt.lengthSq() < 1e-10) this._rt.set(0, 0, 1); else this._rt.normalize();
        // parallel transport: initialize frame at root, then project previous normal onto new tangent plane
        if (j === 0) {
          if (Math.abs(this._rt.y) < 0.9) this._rn.set(-this._rt.z, 0, this._rt.x).normalize();
          else this._rn.set(1, 0, 0).cross(this._rt).normalize();
        } else {
          this._rn.addScaledVector(this._rt, -this._rn.dot(this._rt));
          if (this._rn.lengthSq() < 1e-8) this._rn.set(0, 1, 0).cross(this._rt);
          this._rn.normalize();
        }
        this._rb.crossVectors(this._rt, this._rn);
        let lut = Clog._ropeLut;
        if (!lut) {
          lut = Clog._ropeLut = new Float32Array((ROPE_SEG + 1) * ROPE_RAD * 3);
          for (let sj = 0; sj <= ROPE_SEG; sj++) {
            const tw = sj * 0.65;
            for (let sk = 0; sk < ROPE_RAD; sk++) {
              const ang = (sk / ROPE_RAD) * Math.PI * 2 + tw;
              const o = (sj * ROPE_RAD + sk) * 3;
              lut[o] = Math.cos(ang);
              lut[o + 1] = Math.sin(ang);
              lut[o + 2] = 1 + 0.16 * Math.cos(3 * (sk / ROPE_RAD) * Math.PI * 2 + sj * 0.9);
            }
          }
        }
        const base = j * ROPE_RAD * 3;
        for (let k = 0; k < ROPE_RAD; k++) {
          const lo = base + k * 3, ca = lut[lo], sa = lut[lo + 1], braid = lut[lo + 2];
          const nx = this._rn.x * ca + this._rb.x * sa;
          const ny = this._rn.y * ca + this._rb.y * sa;
          const nz = this._rn.z * ca + this._rb.z * sa;
          const idx = (j * ROPE_RAD + k) * 3;
          pos[idx] = cur.x + nx * rad * braid;
          pos[idx + 1] = cur.y + ny * rad * braid;
          pos[idx + 2] = cur.z + nz * rad * braid;
          nrm[idx] = nx; nrm[idx + 1] = ny; nrm[idx + 2] = nz;
        }
      }
      R.geo.attributes.position.needsUpdate = true;
      R.geo.attributes.normal.needsUpdate = true;
    }
  }

  // Between attacks it bounds after you: it crouches (squashing, turning to you), then hops a
  // short way toward you, juking a little to one side, stretched tall in the air, and lands with
  // a squash, a thud and dust
  bound(dt, P, toP, dist, angry) {
    const H = this.def.skills.chase, p = this.holder.position;
    if (!this.hop) {
      this.drive(dt, P, 0, 3);
      this.hopWait -= dt;
      if (this.hopWait < 0.16) {
        const c = 1 - this.hopWait / 0.16;
        this.squash = Math.max(this.squash, 0.58 * c);                   // the crouch
        this.tiltX += (0.18 * c - this.tiltX) * Math.min(1, dt * 12);
      }
      if (this.hopWait <= 0) {
        const juke = (Math.random() - 0.5) * 1.1, len = Math.min(H.hop ?? 0.16, Math.max(0.04, dist - this.r * 0.6));
        const a = Math.atan2(toP.x, toP.z) + juke;
        this.jukeDir = Math.sign(juke);
        this.hop = { t: 0, dur: H.air ?? 0.32, from: p.clone(), to: this.clampIn(p.clone().add(V(Math.sin(a), 0, Math.cos(a)).multiplyScalar(len))) };
        this.heading = a;
        this.squashV = -4.2;                                             // springy launch stretch
        this.tiltXV = 2.8; this.tiltZV = -this.jukeDir * 3.4;            // bank into the juke
        sfx.clogHop(false);
      }
      return;
    }
    const h = this.hop;
    h.t += dt;
    const u = Math.min(1, h.t / h.dur);
    p.x = h.from.x + (h.to.x - h.from.x) * u;
    p.z = h.from.z + (h.to.z - h.from.z) * u;
    this.lift = 4 * (H.height ?? 0.05) * u * (1 - u);
    this.squash = -0.4 * Math.sin(Math.PI * u);
    this.model.root.rotation.y = this.heading;
    this.model.roll.rotation.x += dt * 9;
    if (u >= 1) {
      this.hop = null; this.lift = 0; this.squash = 0.65; this.squashV = 6.5;   // juicy wet landing jiggle
      this.tiltXV = -3.2; this.bristle = Math.max(this.bristle, 0.45);
      this.hopWait = angry ? (H.angryEvery ?? 0.4) : (H.every ?? 0.6);
      for (let k = 0; k < 4; k++) this.fx.puff(_rel.copy(p).setY(this.floor + 0.008).add(this._side.set(Math.cos(k * 1.57), 0, Math.sin(k * 1.57)).multiplyScalar(this.r * 0.9)), 0x8a7a5a, 0.022, 0.35);
      sfx.clogHop(true);
      if (dist < 0.5) juice.feel('hit');
    }
  }

  // a heavy wet impact at `at`: a flash, hair and gunk flying, a puff, a splat left on the floor,
  // a slam you feel (k: how big, 1 a bump into it or a pinball landing)
  slam(at, k = 1) {
    this.fx.impact(at, hostile('clog'), 0.045 * k, 20);
    this.fx.burst(at, [...HAIR.slice(0, 6), '#8a9a5a', '#8a9a5a'], 14, 0.0045, 0.5, this.floor);
    this.fx.puff(at, 0x3b2618, 0.05 * k, 0.5);
    this.fx.splat(_rel.set(at.x, this.floor, at.z), GUNK(), 0.045 * k);
    juice.feel('impact-big');
    sfx.clogSlam();
    this.squash = Math.max(this.squash, 0.8);
    this.squashV += 7.5 * k;
    this.bristle = Math.max(this.bristle, 0.85 * k);
  }

  // an attack catching the jelly (P its feet): a flash and gunk flying off it, a smear under it,
  // the impact shake (k: how big)
  contact(P, cfg, k = 1) {
    const c = this._contact.copy(P).setY(P.y + cfg.height * 0.5);
    this.fx.impact(c, hostile('clog'), LOOK.num('act2-contact-flash', 0.03) * k, 10);
    this.fx.burst(c, [...HAIR.slice(0, 4), '#8a9a5a'], 6, 0.0035, 0.35, this.floor);
    this.fx.splat(this._contact.setY(this.floor), GUNK(), 0.025 * k);
    juice.feel('impact');
  }

  // Pinball: three leaps at you. Each crouch and flight its landing spot (a circle with a half
  // sphere over it, the slam's radius) follows you, locking `lock` s before it lands; the landing
  // is a Blast round it. The last slam rolls a ring wave out (waves()). Returns how open its maw is.
  pinball(dt, P, player, out) {
    const S = this.def.skills.pinball, p = this.holder.position, R = S.radius;
    const J = (this.pin ||= { k: 0, phase: 'crouch', t: 0, at: new THREE.Vector3().copy(P), from: new THREE.Vector3() });
    J.t += dt;
    const wind = J.k ? S.windup * 0.7 : S.windup, left = J.phase === 'crouch' ? wind - J.t + S.air : J.phase === 'air' ? S.air - J.t : 0;
    if (J.phase !== 'land') {
      if (left > S.lock) this.clampIn(J.at.set(P.x, this.floor, P.z));
      const T = this.pinTele;
      T.visible = true;
      T.position.copy(J.at).setY(this.floor + 0.003);
      T.scale.setScalar(R);
      T.material.progress = 1 - left / (wind + S.air);
      T.material.opacity = 0.75 + 0.25 * Math.abs(Math.sin(this.t * (left < S.lock ? 30 : 12)));
    }
    if (J.phase === 'crouch') {
      this.drive(dt, J.at, 0, 5);
      const u = Math.min(1, J.t / wind);
      this.squash = Math.max(this.squash, 0.78 * u);
      this.shudder = Math.max(this.shudder, 0.3 + u * 0.55);
      this.bristle = Math.max(this.bristle, 0.35 + u * 0.6);
      this.tiltX += (0.24 * u - this.tiltX) * Math.min(1, dt * 10);
      if (J.t >= wind) {
        J.phase = 'air'; J.t = 0; J.from.copy(p); this.squashV = -6.5; this.tiltXV = 4.5;
        sfx.clogLeap(); this.fx.puff(_rel.copy(p).setY(this.floor + 0.01), 0x8a7a5a, 0.05, 0.4);
      }
      return 0.6;
    }
    if (J.phase === 'air') {
      const u = Math.min(1, J.t / S.air);
      p.x = J.from.x + (J.at.x - J.from.x) * u;
      p.z = J.from.z + (J.at.z - J.from.z) * u;
      this.lift = 4 * S.height * u * (1 - u);
      this.squash = -0.52 * Math.sin(Math.PI * u);
      this.model.roll.rotation.x += dt * 16;
      if (u >= 1) {
        this.lift = 0; this.pinTele.visible = false;
        this.slam(_rel.copy(J.at).setY(this.floor + 0.02), 1.4);
        this.fx.ring(this._puff.copy(J.at).setY(this.floor + 0.004), hostile('clog'), R * 1.2, 0.35);
        if (blastHits(this._at.copy(J.at).setY(this.floor), R, P, player.cfg)) { out.hit = S.dmg; this.knockBack(_rel.copy(P).sub(J.at), S.knock); }
        J.k++; J.phase = 'land'; J.t = 0;
        if (J.k >= S.count) { this.wave = { at: J.at.clone(), r: this.r, hit: false }; this.waveMesh.start('clog', { band: WAVE_BAND, reach: S.ring, speed: S.ringSpeed, box: { min: this.arena.arenaMin, max: this.arena.arenaMax } }); }
      }
      return 1;
    }
    if (J.t >= (J.k >= S.count ? 0.6 : 0.16)) {
      if (J.k >= S.count) { this.pin = null; this.toChase(); } else { J.phase = 'crouch'; J.t = 0; }
    }
    return 0.3;
  }

  // the ring wave the last pinball slam rolls out: a low wall across the tub floor; jump it
  waves(dt, P, player, out) {
    const W = this.wave, S = this.def.skills.pinball;
    if (!W) { this.waveMesh.visible = this.waveVol.visible = false; return; }
    const was = W.r;
    W.r = Math.min(S.ring, W.r + dt * S.ringSpeed);
    const k = W.r / S.ring;
    this.waveMesh.visible = this.waveVol.visible = true;
    this.waveMesh.position.copy(W.at).setY(this.floor + 0.002);
    this.waveMesh.roll(W.r, S.ringH, 0.95 * (1 - k ** 6), dt);   // (plain to see until it's nearly spent: it hits all the way out)
    this.waveVol.position.copy(W.at).setY(this.floor);
    this.waveVol.scale.set(W.r, S.ringH, W.r);
    this.waveVol.material.progress = 1;
    this.waveVol.material.opacity = 1 - k;
    if (!W.hit && ringHits(this._at.copy(W.at).setY(this.floor), Math.max(0, was - WAVE_BAND), W.r, S.ringH, P, player.cfg)) {
      W.hit = true; out.hit = Math.max(out.hit, S.ringDmg); this.knockBack(_rel.copy(P).sub(W.at), 0.5);
    }
    if (W.r >= S.ring) this.wave = null;
  }

  // Comb: hair curtains slam down across the tub in `lanes` lanes side by side round where you
  // were (each a strip across the tub with a lane too tall to jump): every other lane, then the
  // ones between, then every other again, each wave's Warning filling for `windup` (`next` after
  // the first). Step into the lane that just struck. Returns how open its maw is.
  combing(dt, P, player, out, angry) {
    const S = this.def.skills.comb, a = this.arena, n = this.combTeles.length;
    if (!this.comb) {
      // the lanes, centred on you, kept inside the tub
      const w = S.width, half = (n * w) / 2, x0 = THREE.MathUtils.clamp(P.x, a.arenaMin[0] + half, a.arenaMax[0] - half);
      this.combX = this.combTeles.map((_, i) => x0 - half + w * (i + 0.5));
      this.comb = { wave: 0, t: 0 };
      this.combH = S.height;
    }
    const C = this.comb, wind = (C.wave ? S.next : S.windup) * (angry ? 0.8 : 1), len = a.arenaMax[2] - a.arenaMin[2];
    C.t += dt;
    this.drive(dt, P, 0, 3);
    const cu = Math.min(1, C.t / wind);
    this.shudder = Math.max(this.shudder, 0.35 + cu * 0.45);
    this.bristle = Math.max(this.bristle, 0.4 + cu * 0.5);
    this.combTeles.forEach((T, i) => {
      T.visible = i % 2 === C.wave % 2;
      if (!T.visible) return;
      T.position.set(this.combX[i], this.floor + 0.003, a.arenaMin[2]);
      T.rotation.y = 0;
      T.scale.set(S.width, 1, len);
      T.material.progress = cu;
      T.material.opacity = 0.75 + 0.25 * Math.abs(Math.sin(this.t * 22));
    });
    // the curtains whip up over the last moment of it, standing full height on the frame they hit
    if (C.t >= wind - this.hair.rise) this.combTeles.forEach((T, i) => { if (T.visible) this.hair.strike(i, this._tip.set(this.combX[i], this.floor, a.arenaMin[2]), len, S.width, S.height, Math.min(0, C.t - wind)); });
    if (C.t >= wind) {
      sfx.clogLash(); juice.feel('impact');
      this.squash = Math.max(this.squash, 0.45); this.squashV += 5.5; this.tiltXV += 4.5;
      const dir = this._d.set(0, 0, 1);
      this.combTeles.forEach((T, i) => {
        if (!T.visible) return;
        for (let k = 0; k < 3; k++) {
          const at = this._tip.set(this.combX[i], this.floor + 0.02, a.arenaMin[2] + len * (k + 0.5) / 3);
          this.fx.impact(at, hostile('clog'), 0.025, 8);
          this.fx.burst(at, HAIR.slice(0, 5), 4, 0.003, 0.3, this.floor);
        }
        if (laneHits(this._lane.set(this.combX[i], this.floor, a.arenaMin[2]), dir, len, S.width, S.height, P, player.cfg)) { out.hit = S.dmg; out.slow = S.slow; }
        T.visible = false;
      });
      C.wave++; C.t = 0;
      if (C.wave >= S.waves) { this.comb = null; this.toChase(); }
    }
    return 0.8;
  }

  // An acid phase starts: a roar, the spout pours, and what's in the tub (its tangles) melts away
  startAcid() {
    const AC = this.def.skills.acid, a = this.arena;
    this.acid = { phase: 'rise', t: 0, round: 0, next: 0, safe: -1, whirl: this.acidDone === 1 ? AC.whirl : 0, spin: 0, fizzT: 0 };
    this.acidDone++;
    this.state = 'acid'; this.stateT = 99; this.locked = false;
    this.head = V(a.arenaMin[0] + this.r + 0.04, this.floor, this.mid.z);
    this.acidSim.reset();
    this._prevAcidP = null;
    for (const d of this.ducks) d.floating = false;
    const wu = this.water.material.uniforms;
    wu.uWhirlTime.value = 0; wu.uWhirl.value = 0; wu.uDrain.value = 0; wu.uRise.value = 0; wu.uPour.value = 1;
    this.acidSim.splash(this.drain.x, this.drain.z, 0.13, -0.55, 0.7);
    this.water.visible = this.acidFloor.visible = this.stream.visible = this.bubbles.visible = true;
    for (const b of this.bubbleList) { b.size = 0; b.t = b.life = Math.random() * 1.5; }   // (each comes up after a moment of its own)
    sfx.clogRoar(); sfx.clogPour(AC.rise);
    this.squash = Math.max(this.squash, 0.6); this.squashV += 5.5; this.chomp = 0.6; juice.feel('impact');
    for (const e of [...this.enemies.list]) {
      if (e.dead || e.proxy || e.elite || e.pos.x < a.arenaMin[0] || e.pos.x > a.arenaMax[0] || e.pos.z < a.arenaMin[2] || e.pos.z > a.arenaMax[2]) continue;
      this.fx.puff(this.enemies.center(e), LOOK.color('clog-acid-fume', '#d8a8ff'), 0.03, 0.5);
      this.enemies.kill(e, true);
    }
  }

  // the acid gone (drained, or the phase cut short): everything it showed hidden, the ducks back down
  endAcid() {
    if (!this.acid) return;
    for (const m of [this.water, this.stream, this.bubbles, this.acidFloor]) m.visible = false;
    for (const c of this.chunks) { c.on = false; c.m.visible = c.tele.visible = c.vol.visible = false; }
    this.acidSim.reset();
    const wu = this.water.material.uniforms;
    wu.uWhirl.value = 0; wu.uDrain.value = 0; wu.uRise.value = 0; wu.uPour.value = 0;
    this.acid = null; this.acidY = this.floor; this.lift = 0; this._prevAcidP = null;
    this.placeDucks(0);
  }

  // Acid: the tub fills (rise), it lobs hair chunks at three of the four ducks a round (volley),
  // then it drains. It floats at the head of the tub the whole time and can't be hurt. Floating in
  // the acid hurts; on a duck's back you're safe unless a chunk lands there. The second time the
  // acid swirls: the ducks circle the middle (carrying you), and each chunk is aimed where its
  // duck will be when it lands. Returns how open its maw is.
  acidPhase(dt, P, player, out) {
    const AC = this.def.skills.acid, A = this.acid, cfg = player.cfg, calm = juice.calm;
    const wu = this.water.material.uniforms;
    A.t += dt;
    let mouth = 0.4;
    if (A.phase === 'rise') {
      const u = Math.min(1, A.t / AC.rise);
      this.acidY = this.floor + 0.004 + u * AC.level;
      A.spin = A.whirl * u;
      this.stream.scale.y = Math.max(0.01, 0.633 - this.acidY);
      this.stream.position.y = this.acidY;
      this.stream.material.uniforms.uTime.value = this.t;
      this.stream.material.uniforms.uCalm.value = calm ? 1 : 0;
      if (!calm) {
        this.acidSim.spoutPour(this.stream.position.x + 0.022, this.stream.position.z, this.t, u);
        this.acidSim.drainUpwell(this.drain.x, this.drain.z, this.t, u);
      }
      wu.uRise.value = u;
      wu.uPour.value = 1 - Math.max(0, (u - 0.88) / 0.12);
      wu.uDrain.value = 0;
      if (Math.random() < dt * 40) this.fx.puff(this._puff.set(this.stream.position.x + 0.022, this.acidY + 0.005, this.stream.position.z + (Math.random() - 0.5) * 0.02), LOOK.color('clog-acid-fume', '#d8a8ff'), 0.012, 0.35);
      this.drive(dt, this.head, Math.min(0.35, this.holder.position.distanceTo(this._at.copy(this.head).setY(this.holder.position.y)) * 4), 6);
      mouth = 0.8;
      if (u >= 1) { A.phase = 'volley'; A.t = 0; this.stream.visible = false; wu.uPour.value = 0; }
    } else if (A.phase === 'volley') {
      wu.uRise.value = 1; wu.uPour.value = 0; wu.uDrain.value = 0;
      this.drive(dt, this.mid, 0, 4);                                   // facing the ducks
      if (!calm) this.acidSim.splash(this.holder.position.x, this.holder.position.z, 0.13, Math.sin(this.t * 2.2) * 0.018, 0);
      if (A.next < 0.3 && A.round < AC.rounds) {                        // wind-back heave before lobbing
        this.tiltX += (-0.25 - this.tiltX) * Math.min(1, dt * 8);
        this.bristle = Math.max(this.bristle, 0.5);
      }
      if ((A.next -= dt) <= 0 && A.round < AC.rounds) this.lobChunks(AC, A);
      if (A.round >= AC.rounds && !this.chunks.some((c) => c.on)) { A.phase = 'drain'; A.t = 0; sfx.clogDrain(AC.drain); }
    } else {
      const u = Math.min(1, A.t / AC.drain);
      this.acidY = this.floor + 0.004 + AC.level * (1 - u);
      A.spin = A.whirl * (1 - u);
      wu.uRise.value = 1 - u;
      wu.uPour.value = 0;
      wu.uDrain.value = Math.sin(u * Math.PI);
      if (!calm) this.acidSim.drainGlug(this.drain.x, this.drain.z, this.t, u);
      this.drive(dt, this.mid, 0.12, 2);
      mouth = 0.2;
      if (u >= 1) {
        // the acid gone: scum rings left on the tub floor a while (harmless: they fade)
        for (let k = 0; k < 8; k++) { const a = k * 0.8 + Math.random() * 0.5, rr = 0.05 + Math.random() * this.duckR * 1.4; this.fx.splat(this._puff.set(this.mid.x + Math.cos(a) * rr, this.floor, this.mid.z + Math.sin(a) * rr), LOOK.color('clog-scum', '#8a9a7a'), 0.03 + Math.random() * 0.03); }
        this.endAcid(); this.toChase();
        return 0;
      }
    }
    this.duckAng += A.spin * dt;
    this.placeDucks(dt, A.whirl);
    this.lift = Math.max(0, this.acidY - this.floor - this.r * 0.9);   // it floats, half under
    this.water.position.y = this.acidY;
    this.acidFloor.position.y = Math.max(this.floor - 0.01, this.acidY - 0.03);   // you wade in it, 3 cm deep
    this.acidFloor.updateMatrixWorld(true);

    // Interactive jelly wading wakes & splash-in/jump-out ripples
    const back = this.ducks.find((d) => Math.abs(P.y - (d.y + this.duckTop)) < 0.02 && Math.hypot(P.x - d.g.position.x, P.z - d.g.position.z) < this.duckL * 0.34 + cfg.radius);
    if (!calm && dt > 1e-4 && this.acidY > this.floor + 0.01) {
      const inAcid = !back && P.y < this.acidY + 0.035;
      if (this._prevAcidP) {
        const vx = (P.x - this._prevAcidP.x) / dt, vz = (P.z - this._prevAcidP.z) / dt, spd = Math.hypot(vx, vz);
        if (inAcid && spd > 0.04) this.acidSim.wake(P.x, P.z, vx, vz, 0.072, THREE.MathUtils.clamp(spd * 0.38, 0.05, 0.20), THREE.MathUtils.clamp(spd * 0.35, 0.08, 0.26));
        if (this._prevAcidGrounded && !player.grounded && P.y < this.acidY + 0.09) this.acidSim.splash(P.x, P.z, 0.085, 0.22, 0.30);
        else if (!this._prevAcidGrounded && player.grounded && inAcid) this.acidSim.splash(P.x, P.z, 0.11, 0.34, 0.42);
      }
      this._prevAcidP = (this._prevAcidP || new THREE.Vector3()).copy(P);
      this._prevAcidGrounded = !!player.grounded;
    }

    // Step the 2D shallow-water solver and update unified surface shader uniforms
    this.acidSim.step(dt, calm);
    wu.uTime.value = this.t;
    wu.uCalm.value = calm ? 1 : 0;
    wu.uWhirl.value = A.whirl > 0 ? Math.min(1, A.spin / (A.whirl * 0.35)) : 0;
    wu.uWhirlTime.value += A.spin * dt;
    this.bubbles.material.uniforms.uTime.value = this.t;

    this.bubbling(dt, A);

    // the chunks in flight, and their Warnings riding on the ducks they're coming down on
    for (const c of this.chunks) if (c.on) this.chunkStep(c, dt, AC, P, player, out);

    // on a duck's back: carried round with it while it circles. In the acid: it hurts (and swirls you)
    const toMid = this._toDrain.copy(P).sub(this.mid).setY(0), tan = this._side.set(-toMid.z, 0, toMid.x);
    if (back && A.spin) out.push = tan.normalize().multiplyScalar(A.spin * this.duckR).clone();
    else if (!back && this.acidY > this.floor + 0.01 && P.y < this.acidY) {
      out.hurt = AC.dmg * dt;
      if (A.spin) out.push = tan.multiplyScalar(A.spin * 0.5).clone();   // (tan is toMid turned: its length is the distance out)
      // it eats at you: fumes fizz off the jelly every so often, a hiss
      if ((A.fizzT -= dt) <= 0) {
        A.fizzT = 0.35;
        this.fx.puff(this._puff.copy(P).setY(this.acidY + 0.01), LOOK.color('clog-acid-fume', '#d8a8ff'), 0.02, 0.4);
        this.fx.impact(this._puff.setY(P.y + cfg.height * 0.5), hostile('clog'), LOOK.num('act2-contact-flash', 0.03) * 0.4, 4);
        sfx.acidSizzle();
      }
    }
    return mouth;
  }

  // the toxic bubbles: each swells on the displaced acid surface for its life, then pops with a
  // capillary ripple and fume puff; in the whirlpool they orbit, and while draining they pull toward the drain
  bubbling(dt, A) {
    const a = this.arena, hx = (a.arenaMax[0] - a.arenaMin[0]) / 2 - 0.03, hz = (a.arenaMax[2] - a.arenaMin[2]) / 2 - 0.03, m = this._m4 ||= new THREE.Matrix4();
    const waveAmp = this.water.material.uniforms.uWaveAmp.value, ws = this._waveSample, draining = A.phase === 'drain';
    for (let i = 0; i < this.bubbleN; i++) {
      const b = this.bubbleList[i];
      if ((b.t += dt * (draining ? 1.75 : 1)) >= b.life) {
        if (b.size) {
          if (!juice.calm) this.acidSim.splash(b.x, b.z, 0.030 + b.size * 1.4, 0.06, 0.10);
          if (Math.random() < 0.35) {
            this.fx.puff(this._puff.set(b.x, this.acidY + b.size, b.z), LOOK.color('clog-acid-fume', '#d8a8ff'), b.size * 1.6, 0.4);
            if (Math.random() < 0.3) sfx.acidSizzle();
          }
        }
        b.t = 0; b.life = 0.8 + Math.random() * 1.8; b.size = 0.004 + Math.random() * 0.01;
        b.x = this.mid.x + (Math.random() * 2 - 1) * hx; b.z = this.mid.z + (Math.random() * 2 - 1) * hz;
      }
      if (A.spin) {                                                       // swept round the whirlpool
        const dx = b.x - this.mid.x, dz = b.z - this.mid.z, r = Math.hypot(dx, dz), w = A.spin * dt * (0.6 + 0.08 / (r + 0.05));
        const c = Math.cos(w), s = Math.sin(w);
        b.x = this.mid.x + dx * c - dz * s; b.z = this.mid.z + dx * s + dz * c;
      }
      if (draining) {                                                     // pulled inward toward the drain as it empties
        const dx = this.drain.x - b.x, dz = this.drain.z - b.z, r = Math.hypot(dx, dz) + 0.04;
        const pull = Math.min(0.35, 0.09 / r) * dt;
        b.x += (dx / r) * pull; b.z += (dz / r) * pull;
      }
      this.acidSim.sample(b.x, b.z, ws);
      const u = b.t / b.life, k = b.size * (u < 0.85 ? Math.sqrt(u / 0.85) : 1 + (u - 0.85) * 4);   // swells, then bulges as it pops
      m.makeScale(k, k * 0.72, k).setPosition(b.x, this.acidY + ws.h * waveAmp + k * 0.2, b.z);
      this.bubbles.setMatrixAt(i, m);
    }
    this.bubbles.instanceMatrix.needsUpdate = true;
  }

  // a round: a hair chunk lobbed at each duck but one (never the same one spared twice running),
  // aimed where that duck will be when it lands
  lobChunks(AC, A) {
    A.round++; A.next = AC.every;
    const spare = [0, 1, 2, 3].filter((i) => i !== A.safe);
    A.safe = spare[(Math.random() * spare.length) | 0];
    const land = this.duckAng + A.spin * AC.flight, from = this.center(this._puff).setY(this.holder.position.y + this.r * 1.6);
    let k = 0;
    for (let i = 0; i < 4; i++) {
      if (i === A.safe) continue;
      const c = this.chunks[k++];
      c.on = true; c.duck = i; c.t = 0;
      c.from.copy(from);
      this.duckBack(i, c.to, land);
      c.m.visible = c.tele.visible = c.vol.visible = true;
      c.m.position.copy(from);
    }
    // thrown out of its hair: a flash there, it heaves and chomps, ropes catapult forward
    this.fx.impact(from, hostile('clog'), 0.035, 12);
    this.fx.burst(from, HAIR.slice(0, 6), 6, 0.004, 0.4, this.acidY);
    this.squash = Math.max(this.squash, 0.5); this.squashV += 5.5; this.tiltXV += 6; this.lobT = 0.45; this.chomp = 0.35;
    sfx.clogSpit(); sfx.clogLash(); sfx.clogLeap(); juice.feel('hit');
  }

  chunkStep(c, dt, AC, P, player, out) {
    c.t += dt;
    const u = Math.min(1, c.t / AC.flight), m = c.m, R = AC.radius;
    m.position.lerpVectors(c.from, c.to, u);
    m.position.y += 4 * (0.1 + c.from.distanceTo(c.to) * 0.25) * u * (1 - u);   // lobbed high
    m.rotation.x += dt * 9; m.rotation.z += dt * 5;
    const stretch = 1 + Math.sin(u * Math.PI) * 0.28;
    m.scale.set(1 / Math.sqrt(stretch), stretch, 1 / Math.sqrt(stretch));
    this.fx.glow.hold(m.position, hostile('clog'), 0.05, 0.6);
    if (Math.random() < dt * 30) this.fx.glow.emit(m.position, hostile('clog'), 0.02, 0.006, 0.25, 0.7);
    // its Warning on its duck (where that duck is now: when it lands, that's where the chunk comes down)
    const at = this.duckBack(c.duck, this._tip, this.duckAng);
    for (const w of [c.tele, c.vol]) {
      w.position.copy(at).setY(at.y + (w === c.tele ? 0.003 : 0));
      if (w === c.tele) w.scale.setScalar(R); else w.scale.set(R, AC.splash, R);
      w.material.progress = u;
      w.material.opacity = 0.75 + 0.25 * Math.abs(Math.sin(this.t * (u > 0.75 ? 30 : 14)));
    }
    if (u < 1) return;
    // it lands: a wet slam on the duck's back, the duck dunked and squeaking, heavy ripple & hair bits on the acid
    c.on = false; m.visible = c.tele.visible = c.vol.visible = false;
    const d = this.ducks[c.duck];
    d.dip = 1;
    this.acidSim.splash(c.to.x, c.to.z, 0.16, 0.55, 0.55);
    this.fx.impact(c.to, hostile('clog'), 0.04, 14);
    this.fx.burst(c.to, [...HAIR.slice(0, 6), '#8a9a5a'], 10, 0.0045, 0.45, this.acidY);
    this.fx.puff(this._puff.copy(c.to).setY(this.acidY + 0.01), LOOK.color('clog-acid-fume', '#d8a8ff'), 0.04, 0.5);
    sfx.clogSplat(); sfx.duckSqueak();
    juice.feel('impact');
    // it splashes up in a column taller than a jump, so jumping off a struck duck doesn't clear it
    if (Math.hypot(P.x - c.to.x, P.z - c.to.z) < R + player.cfg.radius && P.y < c.to.y + AC.splash && P.y + player.cfg.height > c.to.y - R) { out.hit = Math.max(out.hit, AC.hit); this.knockBack(_rel.copy(P).sub(c.to), 0.7); this.contact(P, player.cfg); }
  }

  clampIn(q) {
    const a = this.arena;
    q.x = THREE.MathUtils.clamp(q.x, a.arenaMin[0] + 0.05, a.arenaMax[0] - 0.05);
    q.z = THREE.MathUtils.clamp(q.z, a.arenaMin[2] + 0.05, a.arenaMax[2] - 0.05);
    return q;
  }

  knockBack(toP, speed) {
    this.knock = 0.3;
    this.knockSpeed = speed;
    this.knockDir.copy(toP).setY(0).normalize();
  }

  toChase() {
    this.model.root.position.x = 0;
    this.state = 'chase';
    this.stateT = this.angry ? this.def.skills.chase.angryTime : this.def.skills.chase.time;
    this.locked = false;
  }

  // the next attack, in a loop (the spray joins once it's angry)
  pick() {
    const order = this.angry ? ATTACKS.angry : ATTACKS.calm;
    this.state = order[this.next++ % order.length];
    const SK = this.def.skills;
    this.stateT = { lash: (this.angry ? SK.lash.angryWindup : SK.lash.windup) + 0.3, snare: SK.snare.windup, roll: SK.roll.windup, shed: SK.shed.time, spray: SK.spray.time, pinball: 99, comb: 99 }[this.state];
    this.pin = this.comb = null;
    ({ lash: () => sfx.clogLashWind(), roll: () => sfx.clogRollWind(), snare: () => sfx.clogRustle(), spray: () => sfx.clogRoar(), pinball: () => sfx.clogRoar(), comb: () => sfx.clogRustle() })[this.state]?.();
    this.prevT = this.stateT;
    this.locked = false;
  }

  dispose() {
    this.scene.remove(this.holder);
    for (const m of [...this.lines, ...this.snares, ...this.volumes(), this.pinTele, ...this.combTeles, this.waveMesh, this.grate, this.water, this.stream, this.bubbles, this.acidFloor, ...this.ducks.map((d) => d.g), ...this.chunks.flatMap((c) => [c.m, c.tele, c.vol])]) this.scene.remove(m);
    this.water.geometry.dispose();
    this.stream.geometry.dispose();
    this.hair.dispose();
    this.acidSim.dispose();
    // its stand-on surfaces stay in the world's list: hidden, they're never hit again
    this.acidFloor.visible = false; for (const d of this.ducks) d.back.visible = false;
    this.tufts.forEach((f) => this.scene.remove(f.m));
    this.shots.forEach((s) => this.fx.free(s.m));
  }
}
