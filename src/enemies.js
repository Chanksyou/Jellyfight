import { ModelPool } from './model-pool.js';
// Enemies. The bugs (critters.js) are the waves: cockroaches, ants that throw pushpins,
// mosquitoes that dart in to bite, and the act 2 bugs. The hair
// tangle is the one dust type: the Clog sheds them.
import * as THREE from 'three';
import { hitSpot } from './collision.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildRoach, buildAnts, buildMosquito, buildLanternfly, buildSpider, buildHouseFly, buildMillipede, buildLadybug, buildDragonfly, buildMantis, buildWorm, buildWasp, buildButterfly, buildFirefly, buildNest, buildMissile, buildBeetle, stagLift, buildCicada, buildPushpin } from './critters.js';
import { juice } from './juice.js';
import { sfx } from './sfx.js';
import { bus, PLAYER, nextId } from './events.js';
import { batcher } from './batch.js';
import { LOOK } from './look.js';
import { tintShader } from './baked-light.js';
import { CONTENT } from './content.js';
import { hitBy } from './words.js';
import { corruption, hostile, FRIENDLY, TeleMaterial, blastHits, shotHits } from './vfx.js';
const FRIENDLY_TEXT = () => LOOK.color('friendly', '#5ff0ff');
import { onPool } from './ground-look.js';
import { GasBells } from './gas-bells.js';
import { BoilShots } from './boil-shots.js';
import { GlowPools } from './glow-pools.js';
import { PrismBalls } from './prism-balls.js';
import { SandDevils } from './sand-devils.js';
import { SnapBubbles } from './snap-bubbles.js';
import { LightStrings } from './light-strings.js';
import { EnergyBalls } from './energy-ball.js';
import { attackClock, beginFrame, newAttack, WORK } from './attack-motion.js';

// what each type bursts into when it dies
const GUTS_BUILTIN = {
  roach: ['#4a2210', '#8a4a1c', '#b27a40', '#e8d070'], ants: ['#1c0a06', '#5a1a0c', '#3a1a10'],
  mosquito: ['#15151a', '#f4f4f0', '#b0202a', '#b0202a'], lanternfly: ['#cdb6a6', '#16141a', '#d01e2a', '#e6b81e'], spider: ['#4a2c1c', '#9a7448', '#2a1a12', '#e8e4dc'], housefly: ['#16161a', '#6a6a72', '#8a2a12', '#d8c8a0'], millipede: ['#161a10', '#4a5428', '#d0581c', '#d6a074'], ladybug: ['#e8260e', '#0a0a0c', '#f4e8c8', '#e8260e'],
  hair: ['#3b2618', '#5a3a24'],
  tigerbeetle: ['#a8501e', '#0f7a4a', '#4a2a8c', '#e8dcb0'], leafcutter: ['#8a3412', '#b05a22', '#4a1808'], vampiremoth: ['#6a3a34', '#e8b070', '#b0202a', '#b0202a'], katydid: ['#7a5a38', '#b8925a', '#d01e6a', '#e6b81e'],   // the jungle's own (jungle-bugs.js)
  scorpionfly: ['#b8741e', '#1c100a', '#a02c10', '#e8c070'], bellspider: ['#4a1e16', '#1a0c0a', '#b0744a', '#d8e8f0'], molecricket: ['#6a4222', '#2a160c', '#b88242', '#f0c070'], phantom: ['#16121a', '#f4eee0', '#4a4458', '#8a3aa0'],   // the Sourmere's (mire-bugs.js)
  beefly: ['#b8601c', '#f0b048', '#22100c', '#f4e4c4'], camelspider: ['#a4541c', '#f0c48a', '#2c120a', '#5a1408'], saltworm: ['#e8c4b4', '#b0707a', '#7a3044', '#fbf6f0'], bombardier: ['#c04a14', '#1c3a6a', '#f0a040', '#0c1626'],   // and the Paleshore's (shore-bugs.js)
  seafirefly: ['#c8602c', '#2a0c10', '#e6ff00', '#8a2c34'], lacewing: ['#d8a020', '#1c1008', '#f8dc90', '#8a3414'], mantisshrimp: ['#3a5a24', '#b83c14', '#1f6aa0', '#e8a83c'],   // and the Morrowstrand's (coast-bugs.js)
  earwig: ['#8a3a14', '#260e08', '#e8b868', '#4a1408'], potterwasp: ['#120c0e', '#b04014', '#f8dc9c'], pots: ['#b07850', '#7a4a34', '#e8d8cc', '#f6f2ee'],
};
// --guts-<type> in content/look.css overrides these
export const GUTS = Object.fromEntries(Object.entries(GUTS_BUILTIN).map(([k, v]) => [k, LOOK.list('guts-' + k, v)]));
export const gutsOf = (type) => GUTS[TYPES[type]?.model] || GUTS[type];   // by its body: a world can give a bug another (content/worlds, bug)
// bodies a world brings for its own bugs, by model name (jungle-bugs.js), so no other page loads them
export const NATIVES = {};
const CAGE_FEET = 6;   // a crane fly's (the cage word)
const UP_AXIS = new THREE.Vector3(0, 1, 0);
export const FLASH = new THREE.MeshBasicMaterial({ color: 0xffffff });
const BLOCK = new THREE.Color('#dfe8ff');
const GUARD_CHIPS = new THREE.Color(LOOK.color('guard-shell', '#f6ecd8'));   // a Brush-Off guard cracking off
const EXHAUST = new THREE.Color('#ffa040');
const ARC = new THREE.Color(LOOK.color('beetle-arc', '#eef2ff'));      // the stag beetle's ball: its white-hot core and the arcs crackling round it
const SCORCH = LOOK.color('beetle-scorch', '#2a1a12');                 // where its ball burst on the floor
const FIRE_CORE = new THREE.Color(LOOK.color('beetle-fire', '#ffd060'));   // the yellow heart of its ball's explosion
const STUN = new THREE.Color(LOOK.color('stunned', '#fff27a'));      // the sparks crackling over a stunned bug (lightning's colour)
const BLAST = new THREE.Color(LOOK.color('fire-blast', '#ff8a3a'));   // status-damage blast= (Flashpoint): a burning bug's hit bursting
const SOFT = {}, SOFT_AT = new THREE.Vector3(), BODY = {};   // BODY: a bug type's body colour (sliced), read once from its model   // a soft hit's glow colour by the hit's colour (glow.emit keeps the Color), and where
const SLICE = new THREE.Color(LOOK.color('slice', '#f4fbff'));   // execute (Pizza Cutter): the slash that finishes a low bug
const FROST = new THREE.Color(LOOK.color('ice-frost', '#9fe4ff'));        // frost drifting up off a chilled bug (ice)
const SLIME = new THREE.Color(LOOK.color('slime-mote', '#d9c8ff'));          // bug-speed under 1 (Snail Shell): a bead left behind each walking bug
const SLOWED = new THREE.Color(LOOK.color('slowed', '#9fe4ff'));          // frost drifting up off any slowed bug
// a chilled bug's crown: seven ice spikes in a ring round its feet, leaning out, uneven (one shared geometry)
function iceCrown() {
  const parts = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + (k % 2) * 0.2, h = 0.45 + ((k * 37) % 5) * 0.09;
    const g = new THREE.ConeGeometry(0.11, h, 4).translate(0, h / 2, 0);
    g.applyMatrix4(new THREE.Matrix4().makeRotationZ(-0.35).premultiply(new THREE.Matrix4().makeRotationY(-a)).setPosition(Math.cos(a), 0, Math.sin(a)));
    parts.push(g.toNonIndexed());
  }
  const g = mergeGeometries(parts); g.computeVertexNormals();
  return g;
}
const SIZE_VARY = LOOK.num('bug-size-vary', 0.06);                     // each bug drawn up to this much bigger or smaller than its kind
const TINT_VARY = { light: LOOK.num('bug-tint-light', 0.04), warm: LOOK.num('bug-tint-warm', 0.02) };   // each bug's own shade: lighter/darker, warmer/cooler
const GOO = LOOK.list('hurt-goo', ['#8fd8ff', '#dff8ff']);              // drops of jelly a bug's hit knocks off (they splat and fade)
const SCUFF = LOOK.color('bug-scuff', '#4a3c30');                      // a fading dust mark where a bug slammed or struck the floor
const BURROW = { crack: LOOK.color('burrow-crack', '#1a120c'), floor: [0x3a2a1e, 0x5a4636, 0x8a7458, 0x2a2018], chunks: LOOK.num('burrow-chunks', 22) };   // the Cicada's cracks and the floor it throws up
const STAG_CORE = 0.24; // visible radius between the teeth, in beetle radii; shot collision stays unchanged
const BALL_AT = { y: 0.72, z: 1.86 };                                 // where that ball sits, between its mandibles (radius units, critters.js buildBeetle)   // a missile's flame glow (glow.hold takes a THREE.Color, not a number)   // a hit glancing off armour

// A wild bug's corruption: glowing streaks torn across its own colours (Chan, Dec 25: a bug must still be told by the colours it was
// made with). Random strokes, each starting, thinning out and ending on its own. spawn deals CORRUPT_LOOKS ways they lie in turn, so a crowd is mixed.
// vLook: which one (whole part), and where this bug's own streaks fall and how they throb (the rest).
export const CORRUPT_LOOKS = 6;
// grit: 0 the streaks are smooth; up to 1 they are frayed and grainy, as if rubbed on in salt (the shore: --shore-corrupt-grit)
const corruptLook = (grit) => /* glsl */`
        float own = fract(vLook);
        // how they lie: the turn from head-to-tail (radians), strokes per body, how short they are, how wide
        vec4 lie = vLook < 1.0 ? vec4(0.15, 4.2, 1.7, 1.0)    // long, head to tail
          : vLook < 2.0 ? vec4(1.45, 4.2, 1.9, 1.0)           // slashed across
          : vLook < 3.0 ? vec4(0.8, 4.6, 2.0, 0.9)            // slantwise
          : vLook < 4.0 ? vec4(-0.6, 6.0, 3.4, 0.8)           // many short scratches
          : vLook < 5.0 ? vec4(0.5, 3.6, 1.3, 1.2)            // a few wide gashes
          : vec4(-1.0, 5.4, 1.5, 0.65);                       // fine and long
        float streak = 0.0, haze = 0.0;${grit ? `
        float lump = fract(sin(dot(floor(vCorrupt * 9.0), vec3(12.99, 78.23, 37.72))) * 437.58), grain = fract(sin(dot(floor(vCorrupt * 21.0), vec3(39.35, 11.14, 83.16))) * 437.58);` : ''}
        for (int i = 0; i < 2; i++) {   // the strokes, then a few finer ones that cross them
          float k = float(i), turn = lie.x + (own - 0.5) * 0.7 + k * 0.9, much = lie.y * (1.0 + 0.3 * k);
          vec3 q = vCorrupt + own * vec3(3.1, 5.3, 7.7) + k * 2.3;
          float along = q.z * cos(turn) + q.x * sin(turn), over = q.x * cos(turn) - q.z * sin(turn) + 0.6 * q.y;
          float at = over * much + 0.9 * sin(along * 1.9 + q.y) + 0.28 * sin(along * 7.0 + over * 3.0) + 0.1 * sin(along * 19.0);
          float line = floor(at / PI + 0.5), roll = fract(sin(line * 12.99 + k * 78.2 + floor(own * 97.0)) * 437.58);
          float off = abs(at - line * PI) / much, on = smoothstep(-0.6 + 0.6 * k, 0.4 + 0.3 * k, sin(along * lie.z + roll * 6.28 + 0.6 * q.y));   // (on: tapers it to a point at both ends)
          float wide = uCorruptK.w * lie.w * (1.0 - 0.45 * k) * on, blur = fwidth(at) / much;   // (never thinner than a pixel can show)${grit ? `
          off += (lump * 0.6 + grain * 0.4 - 0.42) * wide * ${(1.7 * grit).toFixed(2)};` : ''}
          streak = max(streak, on * (1.0 - smoothstep(wide * 0.4, wide + blur, off)));
          haze = max(haze, on * exp(-off / (wide * 2.5 + 0.01)));
        }
        float throb = 0.8 + 0.2 * sin(uCorruptT * (2.5 + 2.0 * own) - vCorrupt.z * 3.0 + own * 40.0);
${grit ? `        streak *= mix(1.0, 0.3 + 1.25 * smoothstep(0.2, 0.75, grain), ${grit.toFixed(2)}); haze *= mix(1.0, 0.4 + 2.6 * step(0.78, grain), ${grit.toFixed(2)});\n` : ''}        float bruise = 1.0 - max(streak, 0.75 * haze);   // the flesh round a streak goes dark, so the streak keeps its hue on a red bug too
        diffuseColor.rgb *= uCorruptK.z * bruise;
        totalEmissiveRadiance = totalEmissiveRadiance * bruise + (uCorrupt * streak + uCorruptEdge * 0.2 * haze) * uCorruptK.x * throb + uCorruptEdge * uCorruptK.y * soRim * (0.3 + haze);`;

// The apartment is dark at night, so enemies stand out from it: each lit material gets a little
// glow in its own colors plus a warm rim light along its silhouette. Pass a material or a whole
// model (every lit material in it is patched once). It also takes a little of the baked light where the bug
// stands (baked-light.js tintShader), unless `tint: false` (a bug drawn outside the apartment: the pick screen).
// `ground` (0 to 1) dims the glow on faces turned down, so a bug's flanks and belly sit dark on the floor (bugs pass it; 0 = even glow).
// `corrupt`: the jungle's bugs (vfx.js corruption): its own colours, torn by glowing streaks that lie in one of CORRUPT_LOOKS ways (red in the jungle, violet in the Sourmere).
export function standOut(target, { base = 0.28, rim = 0.75, tint = true, sheen = 0, ground = 0, corrupt = false } = {}) {
  const rc = new THREE.Color(LOOK.color('rim-color', '#ffcc9e'));
  const patch = (m) => {
    if (!m || m.userData.standOut || !(m.isMeshStandardMaterial || m.isMeshPhysicalMaterial)) return;
    m.userData.standOut = { base, rim, tint, sheen, ground };
    if (m.userData.instancedTwin) patch(m.userData.instancedTwin);   // the twin takes the same patch at the same moment, so the two draw alike
    const soVec = new THREE.Vector4(base, rim, sheen, ground);   // a uniform, so every value shares one shader
    m.onBeforeCompile = function (sh) {
      if (tint) tintShader(sh, this);
      sh.uniforms.uStandOut = { value: soVec };
      sh.uniforms.uStandOutCol = { value: rc };
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec4 uStandOut; uniform vec3 uStandOutCol;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float soNdotV = saturate(abs(dot(normal, normalize(vViewPosition))));
        float soRim = pow(1.0 - soNdotV, 2.5);
        float soUp = 0.5 + 0.5 * inverseTransformDirection(normal, viewMatrix).y;   // 1 facing up, 0 facing down
        ${corrupt ? '// (a wild bug is lit in its own colours, a dark one more, edge and all: what finds it on dark ground is the bug, not its corruption)\n        vec3 soOwn = diffuseColor.rgb * pow(max(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)), 0.02), -uOwn.x) * uOwn.z, soEdge = soOwn * uOwn.y;' : 'vec3 soOwn = diffuseColor.rgb, soEdge = uStandOutCol;'}
        totalEmissiveRadiance += soOwn * uStandOut.x * mix(1.0, soUp, uStandOut.w) + soEdge * soRim * uStandOut.y;
        if (uStandOut.z > 0.0) {
          float soChitin = pow(1.0 - soNdotV, 5.0) * uStandOut.z;
          totalEmissiveRadiance += mix(diffuseColor.rgb, vec3(0.85, 0.92, 1.0), 0.15) * soChitin;
        }
        ${corrupt ? `
        ${corruptLook(LOOK.num('jungle-corrupt-grit', 0))}` : ''}`);
      if (!corrupt) return;
      Object.assign(sh.uniforms, { uOwn: { value: new THREE.Vector3(...LOOK.nums('jungle-bug-own', [0.35, 1.2, 1])) }, uCorruptT: corruption.uT, uCorrupt: { value: new THREE.Color(LOOK.color('jungle-corrupt', '#ff1a0c')) }, uCorruptEdge: { value: new THREE.Color(LOOK.color('jungle-corrupt-edge', '#ff1a0c')) }, uCorruptK: { value: new THREE.Vector4(LOOK.num('jungle-corrupt-streaks', 1.7), LOOK.num('jungle-corrupt-rim', 0.8), LOOK.num('jungle-corrupt-body', 0.85), LOOK.num('jungle-corrupt-wide', 0.04)) } });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vCorrupt; varying float vLook;').replace('#include <begin_vertex>', `#include <begin_vertex>
        vCorrupt = position; vLook = 0.5;
        #ifdef USE_INSTANCING_COLOR
        vLook = fract(instanceColor.r * 256.0) * ${CORRUPT_LOOKS}.0;   // (spawn hides it in the bug's shade: no buffer of its own)
        #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCorrupt; varying float vLook; uniform vec3 uOwn; uniform vec3 uCorrupt, uCorruptEdge; uniform vec4 uCorruptK; uniform float uCorruptT;');
      corruption.salt?.(sh);
    };
    m.customProgramCacheKey = () => `standOut${tint ? ':tint' : ''}${corrupt ? ':corrupt' : ''}${corrupt && corruption.salt ? ':salt' : ''}`;
    m.needsUpdate = true;
  };
  if (target.isMaterial) patch(target);
  else target.traverse((o) => { if (o.isMesh) (Array.isArray(o.material) ? o.material : [o.material]).forEach(patch); });
  return target;
}

// The bug types come from content/enemies.kdl (numbers + behaviour words, see src/words.js)
export const TYPES = CONTENT.enemies;

const DOWN = new THREE.Vector3(0, -1, 0);
const _thread = { geo: null, mat: null };   // the one box and material every silk thread shares (a drop is one extra draw)
const FLOOR_HIT = hitSpot();   // where the floor under a bug is written each frame (World.cast `out`)

// Angry eyes: white eyeballs with small red-rimmed pupils and thick brows slanted down toward
// the middle. Built in "radius units" (the body is about 1 across) facing +z. The face sits on the
// enemy's root, not its body, so it keeps glaring at you while the fuzz rolls and spins.
const EYE = {
  white: new THREE.MeshStandardMaterial({ color: 0xfffdf6, roughness: 0.25, emissive: 0xfff4e6, emissiveIntensity: LOOK.num('eye-glow', 0.35) }),   // eyes catch the light in the dark
  iris: new THREE.MeshStandardMaterial({ color: 0xc8231c, roughness: 0.3, emissive: 0xff2a1a, emissiveIntensity: LOOK.num('iris-glow', 1.1) }),
  pupil: new THREE.MeshStandardMaterial({ color: 0x0c0a0a, roughness: 0.2 }),
  brow: new THREE.MeshStandardMaterial({ color: 0x1c1512, roughness: 0.8 }),
  ball: new THREE.SphereGeometry(1, 16, 12),
  brow_: new THREE.BoxGeometry(1, 1, 1),
  glow: new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xffc23a, emissiveIntensity: 1.2 }),
  halo: new THREE.MeshStandardMaterial({ color: 0xffe08a, emissive: 0xffb020, emissiveIntensity: 1.6, roughness: 0.3 }),
};
// Bugs draw their eyes instanced and Elites plain: one material doing both makes three re-check its shader (getParameters)
// at every switch, so the instanced draw uses a twin (batch.js group). standOut patches both together.
{
  const roll = Math.random;   // a material's uuid is rolled from Math.random: a clone must not move the game's random numbers along
  Math.random = () => 0.5;
  try { for (const k of ['white', 'iris', 'pupil', 'brow']) EYE[k].userData.instancedTwin = EYE[k].clone(); } finally { Math.random = roll; }
}
export function angryEyes({ y = 0.2, z = 0.78, size = 0.34, gap = 0.36, glow = false } = {}) {
  const face = new THREE.Group();
  face.userData.angryEyes = true;
  const white = glow ? new THREE.MeshStandardMaterial({ color: 0xfff4d0, emissive: 0xffe28a, emissiveIntensity: 0.8 }) : EYE.white;
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * gap, y, z);
    eye.rotation.y = s * 0.25;
    face.add(eye);
    const ball = new THREE.Mesh(EYE.ball, white);
    ball.scale.set(size, size * 0.8, size * 0.55);
    eye.add(ball);
    const iris = new THREE.Mesh(EYE.ball, EYE.iris);
    iris.scale.set(size * 0.5, size * 0.45, size * 0.2);
    iris.position.set(-s * size * 0.12, -size * 0.12, size * 0.44);
    eye.add(iris);
    const pupil = new THREE.Mesh(EYE.ball, EYE.pupil);
    pupil.scale.set(size * 0.24, size * 0.24, size * 0.12);
    pupil.position.set(-s * size * 0.12, -size * 0.12, size * 0.58);
    eye.add(pupil);
    // the brow cuts across the top of the eye, low on the inside: the angry V
    const brow = new THREE.Mesh(EYE.brow_, EYE.brow);
    brow.scale.set(size * 2.3, size * 0.5, size * 0.5);
    brow.position.set(-s * size * 0.1, size * 0.62, size * 0.3);
    brow.rotation.z = s * 0.5;
    eye.add(brow);
  }
  return face;
}

// --- Fuzz: every enemy is built from a lumpy core, hundreds of fine fibers and a few bits
// caught in it (a thread, a crumb). Built once per type and merged into one mesh.
function rng(seed) { let x = seed >>> 0; return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296); }
function paint(geo, color) {
  geo = geo.index ? geo.toNonIndexed() : geo;
  geo.deleteAttribute('uv');
  const n = geo.attributes.position.count, c = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { c[k * 3] = color.r; c[k * 3 + 1] = color.g; c[k * 3 + 2] = color.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
// A bumpy ball whose shading varies with the bumps
function core(r, bump, dark, light, seed) {
  const g = new THREE.IcosahedronGeometry(r, 3), p = g.attributes.position, v = new THREE.Vector3();
  const n = (x, y, z) => Math.sin(x * 7.1 + seed) * Math.sin(y * 6.3 + seed * 2) * Math.sin(z * 8.7 + seed * 3) + 0.5 * Math.sin(x * 17 + y * 13 + z * 11 + seed);
  const c = new Float32Array(p.count * 3), a = new THREE.Color(dark), b = new THREE.Color(light), t = new THREE.Color();
  for (let k = 0; k < p.count; k++) {
    v.fromBufferAttribute(p, k).normalize();
    const h = n(v.x, v.y, v.z);
    p.setXYZ(k, v.x * r * (1 + bump * h), v.y * r * (1 + bump * h), v.z * r * (1 + bump * h));
    t.copy(a).lerp(b, THREE.MathUtils.clamp(0.5 + h * 0.6, 0, 1));
    c[k * 3] = t.r; c[k * 3 + 1] = t.g; c[k * 3 + 2] = t.b;
  }
  g.deleteAttribute('uv');
  g.computeVertexNormals();
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
// Fine fibers sticking out of a ball of radius r. lie: 0 = straight out, 1 = lying flat on it.
function fibers(count, r, len, thick, colors, rand, lie = 0.3) {
  const out = [], up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3(), tan = new THREE.Vector3(), q = new THREE.Quaternion();
  for (let k = 0; k < count; k++) {
    d.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).normalize();
    tan.set(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1).cross(d).normalize();
    const dir = d.clone().lerp(tan, lie * (0.5 + rand() * 0.5)).normalize();
    const L = len * (0.5 + rand() * 0.7);
    const g = new THREE.CylinderGeometry(thick * 0.25, thick, L, 3, 1).translate(0, L / 2, 0);
    g.applyQuaternion(q.setFromUnitVectors(up, dir));
    g.translate(d.x * r * 0.9, d.y * r * 0.9, d.z * r * 0.9);
    out.push(paint(g, new THREE.Color(colors[(rand() * colors.length) | 0]).offsetHSL(0, 0, (rand() - 0.5) * 0.08)));
  }
  return out;
}
// A thread or hair: a thin tube along a wandering curve
function strand(points, thick, color, segs = 40) {
  return paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segs, thick, 4), new THREE.Color(color));
}
function curl(rand, r, turns, spread) {
  const pts = [], a0 = rand() * 6.3, tilt = rand() * 3.1;
  for (let k = 0; k <= 24; k++) {
    const t = k / 24, a = a0 + t * turns * Math.PI * 2, rr = r * (0.7 + 0.5 * Math.sin(t * 5 + a0));
    const p = new THREE.Vector3(Math.cos(a) * rr, (t - 0.5) * spread, Math.sin(a) * rr);
    pts.push(p.applyAxisAngle(new THREE.Vector3(1, 0, 0), tilt));
  }
  return pts;
}

const GEO = {};
// The shared fuzz geometry for an enemy type
function fuzzGeometry(type) { return (GEO[type] ||= buildGeometry(type)); }
function buildGeometry(type) {
  const rand = rng({ hair: 51 }[type]);
  const parts = [];
  // hair: curly strands wrapped round a small clump
  parts.push(core(0.4, 0.3, '#2a1c14', '#4a3222', 4));
  for (let k = 0; k < 9; k++) parts.push(strand(curl(rand, 0.55 + rand() * 0.3, 1.5 + rand(), 0.8), 0.022, k < 7 ? (k % 2 ? '#3b2618' : '#5a3a24') : '#9a948e', 60));
  parts.push(...fibers(40, 0.4, 0.5, 0.03, ['#3b2618', '#5a3a24'], rand, 0.5));
  const g = mergeGeometries(parts);
  g.computeBoundingSphere();
  return g;
}

// a pin in flight spins on its long axis, a leaf flat like a saw
const turnShot = (s, dt) => (s.flat ? s.m.rotateY(s.roll * dt) : s.m.rotateZ(s.roll * dt));
function makeLooks() {
  const fuzz = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  const hairMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.1 });
  const body = (type, mat) => {
    const m = new THREE.Mesh(fuzzGeometry(type), mat);
    const g = new THREE.Group();
    g.add(m);
    return g;
  };
  // body: the fuzz (may spin and roll); face: where the angry eyes go
  return {
    hair: () => { const f = angryEyes({ y: 0.2, z: 0.75 }); return { body: body('hair', hairMat), face: f, deathRig: { eyes: f } }; },
    roach: buildRoach,
    ants: buildAnts,
    mosquito: buildMosquito,
    lanternfly: buildLanternfly,
    spider: buildSpider,
    housefly: buildHouseFly,
    millipede: buildMillipede,
    ladybug: buildLadybug,
    dragonfly: buildDragonfly,
    butterfly: buildButterfly,
    firefly: buildFirefly,
    mantis: () => buildMantis(),
    worm: buildWorm,
    wasp: buildWasp,
    nest: buildNest,
    beetle: buildBeetle,
    cicada: buildCicada,
    ...NATIVES,
    fuzz, hairMat,
  };
}

export class Enemies {
  constructor(scene, world, fx) {
    this.scene = scene;
    this.world = world;
    this.fx = fx;
    if (fx?.deaths) fx.deaths.flashMat = FLASH;
    this.list = [];
    if (corruption.on) for (const T of Object.values(TYPES)) T.r *= LOOK.num('jungle-corrupt-size', 1);   // bigger, to be seen: picture, body, shadow and arrival all go by it (this page has only this world)
    this.dealt = 0;   // which corruption the next bug wears (CORRUPT_LOOKS)
    this.keepOut = [];   // safe glows (night-light safe=#true): { x, y, z, r, pool } (pool: the glow as it lies), the gadgets keep it
    this.models = new ModelPool();
    this.projectiles = new ModelPool();
    this.looks = makeLooks();
    this.eliteMats = {};
    this.haloGeo = new THREE.TorusGeometry(0.7, 0.08, 6, 24);
    this.byId = new Map();    // id -> enemy, for events that name their target
    // each status (words.js STATUSES) and how many stacks a bug has of it, 0 for none; bubbles.js adds
    // burning and combat.js bleeding, which they keep themselves
    this.statuses = {
      frozen: (e) => (e.freezeT > 0 ? 1 : 0), chilled: (e) => (e.chillT > 0 ? 1 : 0), slowed: (e) => (e.slowT > 0 ? 1 : 0),
      stunned: (e) => (e.stunT > 0 ? 1 : 0), marked: (e) => (e.markT > 0 ? 1 : 0),
      burning: () => 0, bleeding: () => 0,   // until bubbles.js / combat.js replace them with their own
    };
    this.mods = null;         // the run's combined treasure effects (run.js sets them each frame): status-damage
    this.shots = [];          // web balls and pushpins in flight (the spit word)
    this.energyBalls = new EnergyBalls(scene, fx.reducedMotion);   // what a stag beetle's ball looks like in flight (energy-ball.js)
    this.heldOrbs = [];
    this.sparkShots = [];     // stag beetles' balls in flight (the charge-shot word): fx.shot Shots
    this.glowPools = new GlowPools(scene, fx);   // fireflies' lobs in flight and the glowing pools they leave (the lob word)
    this.boilShots = new BoilShots(scene, fx, this.projectiles, world);   // bombardier beetles' boiling shots (hose)
    this.gasBells = new GasBells(scene, fx, this.projectiles);   // diving bell spiders' bells in flight (the bell word)
    this.prismBalls = new PrismBalls(scene, fx, world);   // butterflies' prism balls in flight and the rings of bolts they fire (the prism word)
    this.sandDevils = new SandDevils(scene, fx, world, (p, fallback) => this.floorBelow(p, fallback, 0.3, 0.08));   // lacewings' sand devils (the sand-devil word)
    this.lightStrings = new LightStrings(scene, fx);   // sea fireflies' strings of lights (the light-string word)
    this.snapBubbles = new SnapBubbles(scene, fx, (p, fallback) => this.floorBelow(p, fallback, 0.6, 0.05));   // mantis shrimps' bubbles (burrow, bubble)
    // a web ball: a fluffy white wad of silk with loose strands sticking out (the spider's spit)
    const wad = new THREE.IcosahedronGeometry(0.009, 2), wp = wad.attributes.position;
    for (let i = 0; i < wp.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(wp, i); v.multiplyScalar(0.8 + 0.4 * Math.abs(Math.sin(v.x * 900 + v.y * 1300 + v.z * 700))); wp.setXYZ(i, v.x, v.y, v.z); }
    wad.computeVertexNormals();
    const strands = [];
    for (let k = 0; k < 14; k++) {
      const d = new THREE.Vector3().randomDirection(), len = 0.006 + Math.random() * 0.008;
      strands.push(new THREE.CylinderGeometry(0.0004, 0.0007, len, 3).translate(0, len / 2 + 0.006, 0).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)));
    }
    this.webGeo = mergeGeometries([wad.toNonIndexed(), ...strands.map((g) => g.toNonIndexed())]);
    this.webGeo.computeVertexNormals();
    this.webMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.9, emissive: 0xffe8f4, emissiveIntensity: 0.55, toneMapped: false });
    this.frame = 0;
    this.gapAt = -Infinity; this.gapBy = null; this.seenWant = false;
    this._bonusAt = 0;   // a new run's first bonus flash isn't held by the last run's clock   // the last bug attack start (the attack gap)
    this._o = new THREE.Vector3();
    this._d = new THREE.Vector3();
    this._closeAt = new THREE.Vector3();
    this._c = { flatDir: new THREE.Vector3(), dir: new THREE.Vector3(), foot: new THREE.Vector3() };   // the frame every word sees
    this.leapMarks = [];      // pooled: the ring under each leaping bug's landing spot (the leap word)
    this.burrowMarks = [];    // pooled: the circle and dome over each locked mound about to burst up (the burrow word)
    this.whipMarks = [];      // pooled: the line each worm is about to whip down along (the whip word)
    this.burstMarks = [];     // pooled: the circle round each carcass about to burst (the burst word)
    this.pokeMarks = [];      // pooled: the line under each fly's poke (the poke word)
    this.missiles = [];       // ladybugs' homing missiles in flight (the sortie word)
    this.passes = [];         // Newton's Cradle: leftover damage on its way to the next bug
    this.lockMarks = [];      // pooled: the reticle round you while a ladybug locks on
    this.cageMarks = [];      // pooled: the ring under each crane fly about to stab (the cage word)
    this.chargeMarks = [];    // pooled: the lane in front of each millipede about to roll (the ball-charge word)

    // Everything that happens to an enemy arrives as an event; this system owns their HP,
    // status timers and position.
    this.lostT = 0;          // after the jelly goes up a vent or onto furniture: the floor bugs mill about this long (content/waves.kdl lose-track)
    bus.on('vent_ride', () => { this.lostT = CONTENT.waves?.loseTrack || 0; });
    bus.on('enemy_killed', ({ pos, elite, floor, targetId }) => {   // the bugs beside one that dies step aside for a moment (waves.kdl startle)
      const W = CONTENT.waves;
      if (!W?.startleRange || elite || !pos) return;
      for (const o of this.list) {
        if (o.dead || o.proxy || o.elite || o.hold || o.T.fly || o.id === targetId || Math.abs(o.pos.y - floor) > 0.1) continue;
        const dx = o.pos.x - pos.x, dz = o.pos.z - pos.z, d = Math.hypot(dx, dz);
        if (d > W.startleRange + o.r || d < 1e-6) continue;
        o.startleT = W.startleTime; (o.startleDir ||= new THREE.Vector3()).set(dx / d, 0, dz / d);
      }
    });
    bus.on('damage_taken', ({ targetId, amount, color, source, sound, feedback }) => {
      if (targetId !== PLAYER) this.applyDamage(this.byId.get(targetId), amount, color, sound || source, {
        targetId, element: ['fire', 'acid', 'lightning', 'poison'].includes(source) ? source : undefined,
        tick: ['fire', 'acid', 'venom', 'poison'].includes(source), ...feedback, by: hitBy(source, feedback?.element), dealtBy: source,
      });
    });
    bus.on('status_applied', ({ targetId, status, duration, more, slow }) => {
      const e = this.byId.get(targetId);
      if (!e || e.dead || e.under) return;   // (a bug under the floor can't be stunned, frozen or marked)
      if (status === 'spot') { e.spotUntil = (this.now ?? 0) + duration; e.spotMore = more ?? 1; return; }   // in the spotlight (Disco Ball): Elites and the boss too
      if (e.proxy && status === 'mark') {   // a Mark counts on Elites and the Boss too, by the clock (they have no status timers)
        const on = e.markUntil > (this.now ?? 0);
        if (!on) { this.treasureLooks?.stamp(this.center(e).add(new THREE.Vector3(0, e.r, 0)), Math.min(e.r, 0.05)); sfx.gadgetPaper(); }
        e.markMore = Math.max(on ? e.markMore : 0, more ?? 0.5); e.markUntil = Math.max(e.markUntil || 0, (this.now ?? 0) + duration);
        return;
      }
      if (e.proxy) {   // Elites and bosses: a stun or pin is only a mini-stun, a chill or slow only a light one; freeze and trap pass them by
        if (e.proxy.beatBound) return;   // (the Encore and the song-beat Elites keep the song's time: nothing here moves it)
        if (status === 'stun' || status === 'pin') {   // then a rest, counted from when the stun ends; one that lands in the rest waits for its end (once), so more Fire rate never stuns less
          if (!(e.stunRest > 0.02)) this.miniStun(e); else if (!(e.stunT > 0)) e.stunWait = true;
        }
        else if (status === 'slow' || status === 'chill' || status === 'wade') {
          e.slowT = Math.max(e.slowT || 0, duration);
          if (status === 'chill') e.chillT = Math.max(e.chillT || 0, duration);   // so Chilled bonuses (Brittle, Frostbite...) count
        }
        return;
      }
      if(status==='mark'){this.treasureLooks?.stamp(this.center(e).add(new THREE.Vector3(0,e.r,0)),e.r);sfx.gadgetPaper();}
      if(status==='pin'){this.treasureLooks?.stamp(this.center(e),e.r,true,e,duration);sfx.gadgetPin();}
      if (status === 'slow') e.slowT = Math.max(e.slowT || 0, duration);
      else if (status === 'wade') { e.wadeK = Math.max(e.wadeT > 0 ? e.wadeK : 0, more ?? 0.3); e.wadeT = Math.max(e.wadeT || 0, duration); }   // wading through a slowing trail or puddle (the wake and puddle words): `more` of its speed lost, no frost
      else if (status === 'crust') e.crust = { more, slow };   // salt has grown over it (for the Stillclaw's fight; nothing on the stage does it): `slow` of its speed lost, until the next hit cracks it, which does `more`
      else if (status === 'mark') { e.markMore = Math.max(e.markT > 0 ? e.markMore || 0 : 0, more ?? 0.5); e.markT = Math.max(e.markT || 0, duration); }   // the strongest mark on it counts
      else if (status === 'stun') { e.stunT = Math.max(e.stunT || 0, duration); }
      else if (status === 'pin') { e.stunT = Math.max(e.stunT || 0, duration); e.vel?.set(0, 0, 0); }   // a stun that stops it dead (pin-on-crit)
      else if (status === 'trap') { e.trapT = Math.max(e.trapT || 0, duration); e.vel?.set(0, 0, 0); }   // held still in a bubble (trap-on-hit): a pin with no sparks
      else if (status === 'squash') e.squashT = e.squashFor = duration;   // stomped (Pogo Stick): flattened for a moment
      else if (status === 'freeze') e.freezeT = duration;
      else if (status === 'thaw') e.freezeT = 0;
      else if (status === 'chill') {   // ice: a slow that shows as frost (chillT), so a chilled death shatters
        e.slowT = Math.max(e.slowT || 0, duration);
        e.chillT = Math.max(e.chillT || 0, duration);
      }
    });
    // a bug's hit really landed on the jelly (run.js): the bug answers it (landed)
    bus.on('player_hurt', ({ amount, from, contact, touch }) => {
      const e = this.byId.get(from);
      if (e && !e.dead && !e.proxy) this.landed(e, contact, touch, amount);
    });
    bus.on('knockback', ({ targetId, dir, force, collisionDamage = 0, pushHits = 0, lift = 0 }) => {
      const e = this.byId.get(targetId);
      if (e && !e.dead && !e.under && !e.proxy && !e.T.rooted) this.push(e, dir, force, collisionDamage, pushHits);
      if (lift > 0 && e && !e.dead && !e.under && !e.proxy && !e.T.fly && !e.T.rooted) { e.vy = lift; e.grounded = false; e.thrown = true; }   // thrown up (a geyser): gravity brings it down
    });
  }

  // A walled boss arena holds its bugs in (run.js keepInArena): any bug closer to its walls than its
  // own radius (dumped out of the Vacuum's bin against one, knocked through) is put back just inside
  keepIn(min, max) {
    for (const e of this.list) {
      if (e.dead || e.proxy) continue;
      const p = e.pos, r = e.r;
      p.x = THREE.MathUtils.clamp(p.x, min[0] + r, max[0] - r);
      p.z = THREE.MathUtils.clamp(p.z, min[2] + r, max[2] - r);
    }
  }

  // living bugs (the wave cap): not the elites or the boss, nor the dead the list still holds
  get alive() { let n = 0; for (const e of this.list) if (!e.dead && !e.proxy) n++; return n; }

  // tough: the tough variant, 35% bigger, 2.2x health, 4x XP, gold, with a spinning halo and glowing eyes. true is an elite
  // bug (e.elite: it drops a chest and acts as an Elite); 'big' is a Big One (tough-bugs, e.big), which looks and hits the
  // same but is an ordinary bug to everything else (the attack gap, decoys, steering, chests, Elite bonuses)
  spawn(type, pos, hpScale = 1, tough = false) {
    const big = !!tough, elite = tough === true;
    let T = TYPES[type];
    const model = this.models.take(`${type}:${big}`, () => {
      const { body: mesh, face, anim, ballRadius, deathParts, deathRig, shadowLinks, sounds } = this.looks[T.model || type]();
      const root = new THREE.Group();
      // the tough variant (a Big One, tough-bugs): a third bigger with a glowing ring over it, so every kind reads as tougher;
      // a still-bodied bug also glows amber and its eyes light (an animated one's many parts keep their own materials)
      if (big) {
        if (!anim) {
          const m = mesh.children[0];
          this.eliteMats[type] ||= Object.assign(m.material.clone(), { emissive: new THREE.Color(0xffb020), emissiveIntensity: 0.35 });
          m.material = this.eliteMats[type];
          face.traverse((o) => { if (o.isMesh && o.material === EYE.white) o.material = EYE.glow; });
        }
        const halo = new THREE.Mesh(this.haloGeo, EYE.halo);
        halo.name = 'halo';
        halo.rotation.x = Math.PI / 2;
        halo.position.y = T.r * 1.35 * 1.35;
        halo.scale.setScalar(T.r * 1.35);
        root.add(halo);
      }
      mesh.scale.multiplyScalar(T.r * (big ? 1.35 : 1));
      root.add(mesh, face);
      return { root, mesh, face, anim, ballRadius, deathParts, deathRig, shadowLinks, sounds, size: mesh.scale.x };   // size: its kind's drawn size, before each life's variety
    });
    const { root, mesh, face, anim, ballRadius, deathParts, deathRig, shadowLinks, sounds, size } = model.value;
    if (big) {
      T = { ...T, xp: T.xp * 4, r: T.r * 1.35, dmg: T.dmg + 1 };
      hpScale *= 2.2;
    }
    anim?.reset?.();
    if (root.userData.guard) root.userData.guard.visible = false;   // a pooled body's shell from its last life (guard)
    root.position.copy(pos);
    this.scene.add(root);
    batcher.track(root);                  // every part drawn instanced with the other bugs' (batch.js)
    const e = {
      model, id: nextId(), type, T, root, mesh, face, anim, deathParts, deathRig, shadowLinks, sounds, elite, big: tough === 'big', pos: root.position, r: T.r, shootT: 0, aimT: 0, hold: false,
      hp: T.hp * hpScale, maxHp: T.hp * hpScale,
      vel: new THREE.Vector3(), vy: 0, grounded: false,
      state: 'approach', stateT: 0, dashDir: new THREE.Vector3(),
      slowT: 0, pop: 0, spawnT: 0, phase: Math.random() * 10, baseScale: size,   // (size variety below: picture only)
      ballR: ballRadius ? ballRadius * T.r : 0,   // a millipede's rolling ball (meters)
      atk: T.attackMotion && anim ? newAttack(T) : null,   // its attack's build-up, swing and recoil (attack-motion.js)
    };
    e.baseScale *= 1 + SIZE_VARY * (2 * ((e.phase * 0.618) % 1) - 1);   // no two alike: drawn size only, from its phase (no new random roll); e.r stays
    // and its own shade, as subtle: a little lighter or darker, warmer or cooler (batch.js userData.tint, the bug materials only)
    const lit = 1 + TINT_VARY.light * (2 * ((e.phase * 0.377) % 1) - 1), warm = TINT_VARY.warm * (2 * ((e.phase * 0.859) % 1) - 1);
    if (!model.value.tint) { model.value.tint = new THREE.Color(); mesh.traverse((o) => { if (o.isMesh) o.userData.tint = model.value.tint; }); }
    model.value.tint.setRGB(lit * (1 + warm), lit, lit * (1 - warm));
    if (corruption.on) { e.corrupt = this.dealt++ % CORRUPT_LOOKS; model.value.tint.r = (Math.floor(model.value.tint.r * 256) + (e.corrupt + 0.1 + 0.08 * (e.phase % 10)) / CORRUPT_LOOKS) / 256; }   // which corruption it wears, and its own turn of it, under what an eye can tell of the shade
    if (corruption.salt) model.value.tint.g = Math.floor(model.value.tint.g * 256) / 256;   // (and the same place in its green is the salt on it: none yet)
    mesh.scale.setScalar(0.001); // grows in
    face.scale.setScalar(0.001);
    for (const w of T.words) w.init?.(e);
    this.list.push(e);
    this.byId.set(e.id, e);
    bus.emit('enemy_spawned', { targetId: e.id, type });
    return e;
  }

  // bug-guard (Brush-Off, a Pressure): the bug blocks its next `n` direct hits. It wears a pale pearl shell with a thin
  // ring for each guard, kept on its pooled body (drawn instanced with the other bugs' parts, batch.js). `bare`: whoever guards it draws the shell itself (stillclaw-crust.js)
  guard(e, n, bare = false) {
    e.guards = n;
    let G = e.root.userData.guard;
    if (bare) { if (G) G.visible = false; return; }
    if (!G) {
      this.guardGeo ||= new THREE.IcosahedronGeometry(1, 1);
      this.guardRingGeo ||= new THREE.TorusGeometry(1.06, 0.022, 4, 32);
      this.guardMat ||= new THREE.MeshStandardMaterial({ color: LOOK.color('guard-shell', '#f6ecd8'), emissive: LOOK.color('guard-glow', '#a08a62'), emissiveIntensity: 0.45, transparent: true, opacity: LOOK.num('guard-opacity', 0.3), roughness: 0.15, metalness: 0.35, flatShading: true, depthWrite: false });
      this.guardRingMat ||= new THREE.MeshStandardMaterial({ color: LOOK.color('guard-shell', '#f6ecd8'), emissive: LOOK.color('guard-glow', '#a08a62'), emissiveIntensity: 0.9, roughness: 0.2, metalness: 0.5 });
      G = new THREE.Group();
      G.add(new THREE.Mesh(this.guardGeo, this.guardMat));
      for (const tilt of [0.35, -0.35]) { const ring = new THREE.Mesh(this.guardRingGeo, this.guardRingMat); ring.rotation.set(Math.PI / 2 + tilt, 0, tilt); G.add(ring); }
      e.root.userData.guard = G;
    }
    if (G.parent !== e.root) e.root.add(G);   // (a pooled body comes back bare: model-pool.js)
    G.scale.setScalar(e.r * LOOK.num('guard-size', 1.18));
    G.position.y = e.T.fly ? 0 : e.r;
    this.guardShow(e);
  }
  guardShow(e) {
    const G = e.root.userData.guard;
    if (!G) return;
    G.visible = e.guards > 0;
    G.children[1].visible = e.guards >= 1;
    G.children[2].visible = e.guards >= 2;
  }
  // a direct hit on a guarded bug: no damage, one guard cracks off with a clink, a pale burst and "Blocked"
  blocked(e, soft = false) {
    e.guards--;
    e.pop = 1;
    const c = this.center(e);
    this.fx.impact(c, GUARD_CHIPS, e.r * (e.guards ? 0.6 : 0.9), e.guards ? 6 : 10);
    this.fx.number(c.setY(c.y + e.r * 1.6), 'Blocked', LOOK.color('guard-text', '#f6ecd8'), 13);
    if (!soft) sfx.clink();   // a steady sting (aura, orbit, ribbon) strips the shell too, like Hades' Damage Control, without a clink a frame
    this.guardShow(e);
  }

  skull(size) {
    this.skullMat ||= new THREE.SpriteMaterial({ map: skullTexture(), transparent: true, depthWrite: false, toneMapped: false });
    const m = new THREE.Sprite(this.skullMat);
    m.scale.setScalar(Math.max(0.034, size)); m.renderOrder = 6;
    return m;
  }

  // the same skull over a marked Elite (it has no root of its own here: it stands in the room); a Boss's is beside its
  // name on the HUD, since one over a Boss is mostly off the top of the screen
  markProxy(e) {
    const on = !e.dead && !(e.proxy.hp <= 0) && e.markUntil > this.now;   // (a beaten Boss can be doomed, not dead, until the cat gets it)
    if (e.boss) { if (on !== !!e.marked) bus.emit('boss_marked', { on: e.marked = on, face: this.skullFace ||= skullTexture().image.toDataURL() }); return; }
    if (!on) { if (e.note) { this.scene.remove(e.note); e.note = null; } return; }
    if (!e.note) { e.note = this.skull(Math.min(e.r * 1.7, LOOK.num('mark-elite-most', 0.06))); this.scene.add(e.note); }
    const at = this.center(e, e.note.position), bar = e.proxy.bar;   // over its Health bar
    const top = bar?.isObject3D ? Math.max(at.y + e.r, bar.getWorldPosition(S.o).y) : at.y + e.r * 1.2;
    at.y = top + LOOK.num('mark-elite-lift', 0.05) + e.note.scale.y * 0.5 + Math.sin(performance.now() / 180 + e.id) * e.note.scale.y * 0.07;
  }

  // The mark (Sticky Note, acid): a little skull over the enemy while it takes extra damage, always
  // facing the camera and bobbing; frozen: a shell of frost; slowed (Ice Cube, Glitter Glue):
  // pale frost drifting up off it
  markLook(e, dt) {
    e.markT = Math.max(0, (e.markT || 0) - dt);
    if (e.markT > 0 && !e.note) { e.note = this.skull(e.r * 1.7); e.root.add(e.note); }
    if (e.note) {
      e.note.visible = e.markT > 0;
      e.note.position.y = e.r * 2.7 + Math.sin(performance.now() / 180 + e.id) * e.r * 0.12;
    }
    if (e.freezeT > 0 && !e.frost) {
      this.frostMat ||= new THREE.MeshStandardMaterial({ color: 0xcff6ff, emissive: 0x3a8aa8, emissiveIntensity: 0.6, transparent: true, opacity: 0.5, roughness: 0.08, flatShading: true });
      if (this.fx?.deaths) this.fx.deaths.frostMat = this.frostMat;
      this.frostGeo ||= mergeGeometries([   // jagged cluster of encasing ice crystals (shared: 1 mesh)
        new THREE.ConeGeometry(0.68, 1.85, 5).translate(0, 0.15, 0).toNonIndexed(),
        new THREE.ConeGeometry(0.55, 1.55, 5).rotateZ(0.55).rotateY(0.4).translate(0.28, -0.05, 0.2).toNonIndexed(),
        new THREE.ConeGeometry(0.52, 1.5, 5).rotateZ(-0.6).rotateY(1.6).translate(-0.26, -0.08, 0.22).toNonIndexed(),
        new THREE.ConeGeometry(0.5, 1.45, 5).rotateX(0.58).rotateY(2.8).translate(0.12, -0.1, -0.32).toNonIndexed(),
        new THREE.ConeGeometry(0.48, 1.4, 5).rotateX(-0.52).rotateY(4.1).translate(-0.24, -0.06, -0.24).toNonIndexed(),
        new THREE.OctahedronGeometry(0.88, 0).toNonIndexed(),
      ]);
      e.frost = new THREE.Mesh(this.frostGeo, this.frostMat);
      e.frost.scale.setScalar(e.r * 1.25);
      e.frost.position.y = e.T.fly ? 0 : e.r;
      e.root.add(e.frost);
    }
    if (e.frost) e.frost.visible = e.freezeT > 0;
    if (e.guards > 0 && e.root.userData.guard) e.root.userData.guard.rotation.y += dt * 0.9;   // a guarded bug's rings turn slowly
    const slowed = e.slowT > 0 && !(e.freezeT > 0);
    // slowed: frost drifts up off it while the slow lasts (no floor ring: those are for Warnings and area reach)
    if (slowed && !e.dead && Math.random() < dt * 6) this.fx.glow.emit(S.spot.copy(this.center(e, S.o)).add(S.ray.randomDirection().multiplyScalar(e.r)), SLOWED, e.r * 0.35, e.r * 0.2, 0.6, 0.8, S.want.set(0, 0.03, 0), 0.1);
    // chilled (ice): a crown of ice spikes round its feet as well, turning, and more frost drifting
    // up off it, exactly while the chill lasts (a slow, never a frozen shell)
    const chilled = slowed && e.chillT > 0 && !e.dead;
    if (chilled && !e.iceCrown) {
      this.crownGeo ||= iceCrown();
      this.crownMat ||= new THREE.MeshStandardMaterial({ color: LOOK.color('ice-shard', '#cfefff'), emissive: LOOK.color('ice-shard-glow', '#3aa8ff'), emissiveIntensity: 0.8, roughness: 0.05, metalness: 0.35, flatShading: true, transparent: true, opacity: 0.85 });
      e.iceCrown = new THREE.Mesh(this.crownGeo, this.crownMat);
      e.iceCrown.scale.setScalar(e.r * 1.35);
      e.iceCrown.position.y = (e.T.fly ? -e.r : 0) + 0.001;
      e.root.add(e.iceCrown);
    }
    if (e.iceCrown) {
      e.iceCrown.visible = chilled;
      if (chilled) {
        e.iceCrown.rotation.y -= dt * 1.2;
        if (Math.random() < dt * 6) this.fx.glow.emit(S.spot.copy(this.center(e, S.o)).add(S.ray.randomDirection().multiplyScalar(e.r)), FROST, e.r * 0.35, e.r * 0.2, 0.6, 0.8, S.want.set(0, 0.03, 0), 0.1);
      }
    }
    // stunned (lightning): sparks crackle over it for exactly as long as the stun lasts
    if (e.stunT > 0 && !e.dead && Math.random() < dt * 20) {                  // a little arc jumping across it
      const c = this.center(e, S.o), a = S.spot.copy(c).add(S.ray.randomDirection().multiplyScalar(e.r)), b = S.away.copy(c).add(S.want.randomDirection().multiplyScalar(e.r));
      for (let i = 0; i <= 4; i++) this.fx.glow.emit(S.ray.copy(a).lerp(b, i / 4).add(S.want.randomDirection().multiplyScalar(e.r * 0.15)), STUN, e.r * (i % 4 ? 0.3 : 0.18), 0, 0.08, 1);
    }
  }

  // Something else (a boss) that tentacles can target. obj needs position, r and damage(amount, color, feedback?).
  addProxy(obj) {
    const e = { id: nextId(), proxy: obj, T: { fly: false }, get pos() { return obj.position; }, get r() { return obj.r; }, dead: false };
    obj.entry = e;
    this.list.push(e);
    this.byId.set(e.id, e);
    return e;
  }

  center(e, out = new THREE.Vector3()) {
    if (e.proxy?.center) return e.proxy.center(out);     // bosses know where their middle is
    if (e.up) return out.copy(e.pos).addScaledVector(e.up, e.hitR || e.r);   // on open hills it stands out from the slope (bug-crawl.js)
    return out.copy(e.pos).setY(e.pos.y + (e.T.fly ? 0 : e.hitR || e.r));   // hitR: a bug that's changed size (a millipede's ball)
  }

  // Off the ground right now: a flier that hasn't landed (sortie's landing, perch, a cage's feet in the mud), or a
  // ground bug mid-leap, thrown up, falling or on a silk thread. One holding on to a side it climbs isn't in the air
  inAir(e) {
    if (e.T.fly) return !(e.perched || e.flyK === 0 || e.state === 'stuck');
    if (e.climb) return !!e.climb.drop;
    if (e.airborne || (e.state === 'dazed' && e.burrowLandT > 0)) return true;   // (burst out of its burrow: its body hangs in the air a moment)
    if (e.grounded) return false;
    if (e.thrown) return true;
    const y = this.world.groundBelow(S.spot.copy(e.pos).setY(e.pos.y + e.r));   // (just spawned, not settled yet: on the ground if it's there)
    return y == null || e.pos.y - y > (e.hitR || e.r);   // (leaning on a lip or sliding off one, its side holds it up to that far off the floor under its middle)
  }

  // Is a bug in the open from `from`: nothing solid (a wall, furniture) between there and the edge of its body?
  // The jelly's auto-attacks only pick such bugs, since a shot at one behind a wall would only hit the wall.
  // Bosses and Elites always count. One ray, kept 0.25 s of game time (not the wall clock: stories step faster than real time) while neither end has moved 4 cm (a phone looks at every bug in range each frame).
  sees(from, e) {
    const w = this.world;
    if (!w || e.proxy) return true;
    const c = this.center(e, S.o), L = e._los ||= { t: -9, ok: true, fx: 0, fy: 0, fz: 0, cx: 0, cy: 0, cz: 0 }, now = this.now ?? 0;
    if (now >= L.t && now - L.t < 0.25 && Math.abs(from.x - L.fx) + Math.abs(from.y - L.fy) + Math.abs(from.z - L.fz) < 0.04 && Math.abs(c.x - L.cx) + Math.abs(c.y - L.cy) + Math.abs(c.z - L.cz) < 0.04) return L.ok;
    const d = c.distanceTo(from) - e.r;
    L.ok = d <= 0.01 || !w.cast(from, S.ray.copy(c).sub(from).normalize(), d);
    L.t = now; L.fx = from.x; L.fy = from.y; L.fz = from.z; L.cx = c.x; L.cy = c.y; L.cz = c.z;
    return L.ok;
  }

  // (the damage_taken listener) elites and bosses keep their own HP
  applyDamage(e, amount, color = '#fff', sound, feedback = {}) {
    if (!e || e.dead || e.under) return;   // under the floor (the burrow word): nothing reaches it
    if (!feedback.pass) amount *= this.damageMult ?? 1;      // Easy mode (2x dealt); damage a hit passes on already has it
    if (e.guards > 0 && !feedback.tick && !feedback.dot) { this.blocked(e, feedback.soft); return; }   // bug-guard (Brush-Off): a direct hit is shrugged off before anything else (no shatter, no bonus signs); damage over time passes through; a steady sting counts, quietly
    // One additive situational bucket: status, fresh, close, high, shield-full, focus-ramp, travel-boost, spotlight, wanted, elite/mark
    let bonus = (feedback.bonus || 0) + (this.shieldFullMore || 0), blast = 0, share = 0;
    if (!feedback.tick && !feedback.pass) {   // (a Cradle pass is plain: no status-damage or fresh-damage) status-damage: a hit on a bug with a status does more (Shatter thaws it)
      const k = this.statusMore(e, feedback.by);
      blast = this._blast; share = this._blastDmg;
      bonus += k - 1;
      if (k !== 1 && this._thaw) { this.shatter(e); color = '#ffffff'; }
      const M = this.mods, H = e.proxy || e;   // fresh-damage (Rolling Pin): a hit on something still near full Health
      if (M?.freshMore && H.maxHp && H.hp >= H.maxHp * M.freshAbove) { bonus += M.freshMore; if (!feedback.soft) this.bonusSign(e, 'fresh'); }
      const away = (M?.closeMore || M?.farMore) && this.player?.position ? Math.max(0, this.center(e, this._closeAt).distanceTo(this.player.position) - e.r) : -1;   // to its edge, as Range is measured
      if (M?.closeMore && away >= 0 && away <= M.closeRange) {
        bonus += M.closeMore;
        if (!feedback.soft) this.bonusSign(e, 'close');
      }
      if (M?.farMore && away > M.farRange) {   // far-damage (Toy Telescope)
        bonus += M.farMore;
        if (!feedback.soft) this.bonusSign(e, 'far');
      }
      if (this._burnMore && !feedback.soft) this.bonusSign(e, 'melt');   // Melt, after the others so it never takes their slot (a Burn tick never gets here: it is a tick, and bonusSign allows 5 a second)
      const Hi = M?.highDamage, up = Hi && this.player?.position ? this.player.position.y - e.pos.y : 0;   // high-damage (Step Stool): every whole step your feet are above the bug's
      if (Hi && up >= Hi.step) {
        bonus += Math.min(Hi.most, Math.floor(up / Hi.step + 1e-6) * Hi.per);
        if (!feedback.soft) this.bonusSign(e, 'high');
      }
    }
    e.lastBy = feedback.by;               // what dealt the last hit: on-kill-of by=
    if (!feedback.tick) e.lastGolden = !!feedback.golden;   // golden-bubble coin: the last real hit was golden
    if (e.spotUntil > (this.now ?? 0)) bonus += e.spotMore;   // in the spotlight (Disco Ball)
    if (e === this.wanted && this.mods?.wantedUp.vuln) bonus += this.mods.wantedUp.vuln;   // Wanted (wanted-up vuln: Black Spot)
    if (e.proxy) {
      if (this.eliteDamage > 1 && !feedback.tick && !feedback.soft) this.bonusSign(e, 'elite');   // (a steady soft sting gets no thud)
      bonus += (this.eliteDamage ?? 1) - 1;   // elite-damage (treasures)
      if (e.markUntil > (this.now ?? 0)) bonus += e.markMore;   // Sticky Note
      const dealt = amount * (1 + bonus);
      this.dealtLog(feedback, Math.min(dealt, Math.max(0, e.proxy.hp ?? dealt)));
      if (blast) this.statusBlast(e, blast, dealt * share);
      const before = e.proxy.hp;
      e.proxy.damage(dealt, color, feedback);
      if (e.proxy.hp < before && !e.proxy.dead) bus.emit('elite_hit', { targetId: e.id, pos: this.center(e), sound, feedback });   // it really took it (not shielded or asleep): feedback.js thunks
      const X = this.mods?.execute, P = e.proxy;   // execute (Pizza Cutter): an Elite low enough is finished off, never the boss
      if (X?.elites && !e.boss && !P.dead && P.maxHp && P.hp > 0 && P.hp < P.maxHp * X.elites) { this.sliced(e); P.damage(P.hp, '#ffffff', { tick: true }); }
      if (e.proxy.dead) { e.dead = true; this.byId.delete(e.id); }
      return;
    }
    if (e.markT > 0) bonus += e.markMore ?? 0.5;   // Sticky Note
    if (e.crust && !feedback.tick && !feedback.dot && !feedback.soft && !feedback.pass) { bonus += e.crust.more; e.crust = null; bus.emit('crust_cracked', { targetId: e.id, pos: this.center(e), r: e.r }); }
    amount *= 1 + bonus;
    if (blast) this.statusBlast(e, blast, amount * share);
    if (e.armor) {                        // armoured (a curled-up millipede): a glancing spark, most of the hit is lost
      amount *= 1 - e.armor;
      if (!(e.blockT > 0)) {
        e.blockT = 0.35;
        this.fx.impact(this.center(e), BLOCK, e.r * 0.4, 5);
        sfx.clink();
      }
    }
    this.dealtLog(feedback, Math.min(amount, Math.max(0, e.hp)));   // what really came off its Health: not the overkill
    e.hp -= amount;
    if (e.hp <= 0) this.overkill(e, -e.hp, feedback);   // Newton's Cradle: the leftover
    e.lastElement = feedback.element;     // what finished it, if this was the last hit (feedback.js: a glitter-finished bug bursts into glitter)
    e.lastSource = sound || feedback.source || null;
    e.lastCrit = !!feedback.crit;
    e.lastSlam = !!feedback.slam;
    e.lastOverkill = e.hp <= 0 ? (-e.hp / (e.maxHp || 1)) : 0;
    if (feedback.dir) (e.lastDir ||= new THREE.Vector3()).copy(feedback.dir).multiplyScalar(feedback.slam ? -1 : 1);   // which way it was hit (a wind-finished bug is blown that way; off a wall, back out)
    else e.lastDir?.set(0, 0, 0);
    e.hits = (e.hits || 0) + 1;           // the evade word watches this
    e.pop = 1;
    // flashes white for a moment, then can't again for a beat: under steady fire a big bug blinks with
    // the hits instead of staying a solid white shape
    // (a soft hit, a Treasure's steady sting: no white flash, so a crowd under it doesn't strobe; a short glow in the hit's colour round the bug instead)
    if (feedback.soft) this.fx.glow.emit(this.center(e, SOFT_AT), SOFT[color] ||= new THREE.Color(color), (e.r || 0.03) * 2, (e.r || 0.03) * 2.6, LOOK.num('soft-hit-life', 0.14), LOOK.num('soft-hit-glow', 0.3));
    else if (!(e.flashCd > 0)) { e.flashT = LOOK.num('hit-flash', 0.07); e.flashCd = LOOK.num('hit-flash-gap', 0.2); }
    const X = this.mods?.execute;
    const execute = X && e.hp > 0 && e.hp < e.maxHp * X.under;
    bus.emit('enemy_hit', { targetId: e.id, amount, color, pos: this.center(e), sound, feedback,
      lethal: e.hp <= 0 || !!execute, heavy: e.maxHp > 0 && amount >= e.maxHp / 3, shell: !!e.hardShell });
    if (execute) { this.sliced(e); e.hp = 0; }   // execute (Pizza Cutter)
    if (e.hp <= 0) this.kill(e);
  }

  // the run's damage by source (run.dealt): Health a hit really took, after marks and bonuses, never the overkill
  dealtLog(feedback, amount) {
    if (amount > 0 && feedback.dealtBy) bus.emit('damage_dealt', { source: feedback.dealtBy, amount });
  }

  // overkill (Newton's Cradle): what a killing hit had left over passes to the nearest bug in reach, a beat later
  // (queued, delivered in update(): never a hit inside a hit). A passed hit is plain and can pass again.
  overkill(e, left, feedback) {
    const O = this.mods?.overkill, depth = feedback.pass || 0;
    if (!O || feedback.tick || depth >= O.passes || left < O.least) return;
    const from = this.center(e, new THREE.Vector3());
    let best = null, bestD = O.reach;
    for (const n of this.list) {
      if (n === e || n.dead || n.under || n.proxy?.immune) continue;
      const d = this.center(n, S.o).distanceTo(from);
      if (d <= bestD) { best = n; bestD = d; }
    }
    if (!best) return;
    const delay = LOOK.num('cradle-delay', 0.06);
    this.passes.push({ at: (this.now ?? 0) + delay, from, to: best.id, amount: left, depth: depth + 1, full: depth + 1 >= O.passes,
      ball: this.treasureLegends?.cradleLaunch(from, e.id, best, delay) });   // the steel ball carrying it lands as it does
  }
  deliverPasses() {
    for (let i = 0; i < this.passes.length; i++) {
      const p = this.passes[i];
      if (p.at > this.now) continue;
      this.passes.splice(i--, 1);
      const n = this.byId.get(p.to);
      if (!n || n.dead) { this.treasureLegends?.cradleLand(p.ball, null); continue; }
      const c = this.center(n, S.o);
      this.treasureLegends?.cradleLand(p.ball, n, c, p.depth, p.full);
      n.swingT = 1; n.swingX = c.x - p.from.x; n.swingZ = c.z - p.from.z;   // the ball knocks it: it swings away and back (a look; e.pos stays)
      this.fx.impact(c, FRIENDLY(), n.r * 0.5, 5);
      sfx.cradle(p.depth);
      bus.emit('damage_taken', { targetId: n.id, amount: p.amount, color: '#9ff3ff', source: 'cradle', feedback: { pass: p.depth } });
    }
  }

  // fresh / close / high / elite damage added to a hit (`kind`): a sign (buff-looks.js), at most 5 a second
  bonusSign(e, kind) {
    if ((this._bonusAt ?? 0) > (this.now ?? 0)) return;
    this._bonusAt = (this.now ?? 0) + LOOK.num('bonus-flash-gap', 0.2);
    bus.emit('bonus_damage', { pos: this.center(e), r: e.r, kind });
  }

  // a bug type's body colour: the average over its model's vertices, read once per type (null: no model, an Elite's or the boss's proxy)
  bodyColor(e) {
    if (!e.mesh) return null;
    if (BODY[e.type] !== undefined) return BODY[e.type];
    const sum = new THREE.Color(0, 0, 0); let n = 0;
    e.mesh.traverse((o) => {   // each vertex: its colour (if painted) times its material's, eyes and legs weighed by their share
      const P = o.geometry?.attributes?.position, c = o.geometry?.attributes?.color, m = Array.isArray(o.material) ? o.material[0] : o.material;
      if (!P || !m?.color) return;
      for (let i = 0; i < P.count; i++) { sum.r += (c ? c.getX(i) : 1) * m.color.r; sum.g += (c ? c.getY(i) : 1) * m.color.g; sum.b += (c ? c.getZ(i) : 1) * m.color.b; }
      n += P.count;
    });
    return (BODY[e.type] = n ? sum.multiplyScalar(1 / n) : null);
  }

  // execute: the moment a low bug is finished off, a white slash across it
  sliced(e) {
    e.wasSliced = true;
    const c = this.center(e);
    this.fx.impact(c, SLICE, e.r * 0.7, 6);
    this.fx.number(c.clone().setY(c.y + e.r * 2), 'SLICED', '#ffffff', 15);
    bus.emit('enemy_sliced', { pos: c, r: e.r, color: this.bodyColor(e) });   // buff-looks.js: the slash and the halves (in the bug's colour)
    sfx.crit();
  }

  // status-damage (words.js): how much harder a hit by `by` lands on e for the statuses it has.
  // Pure but for _thaw (a status-damage with thaw=#true counted): the bubbles ask it for their shove too
  statusMore(e, by) {
    let more = 0;
    this._burnMore = false;   // a Burning bug took more (Melt): applyDamage shows a sign
    this._thaw = false; this._blast = 0; this._blastDmg = 0;
    for (const D of this.mods?.statusDamage || []) {
      if ((e.proxy ? !D.elites : D.bugs === false) || (D.by !== 'all' && D.by !== by)) continue;
      const n = D.status === 'burning' && e === this.freshBurn ? 0 : this.statuses[D.status](e);   // freshBurn: the Fire hit landing now lit it (bubbles.js strike)
      if (!n) continue;
      if (D.after > 0 && !(this.statusAge[D.status]?.(e) >= D.after)) continue;   // after=: only once the status has run that long (Festering)
      more += D.more + D.perStack * n;
      if (D.status === 'burning' && D.more + D.perStack * n > 0) this._burnMore = true;
      this._thaw ||= D.thaw;
      if (D.blast) { this._blast = Math.max(this._blast, D.blast); this._blastDmg += D.blastDmg; }   // blast= (Flashpoint)
    }
    return 1 + more;
  }
  // status-damage blast=: the hit on e bursts, hurting every other bug within r of its middle for `amount`
  // (damage over time's path: it can't set off another blast; pass: the hit's own damage, passed on)
  statusBlast(e, r, amount) {
    const c = this.center(e), o = S.o;
    this.fx.impact(c, BLAST, r * 0.6, 6);
    this.fx.ring(c.clone().setY(c.y - e.r * 0.8), BLAST.getHex(), r, 0.3);
    sfx.fireDeath();
    for (const n of this.list) {
      if (n === e || n.dead || n.under || n.proxy?.immune) continue;
      if (this.center(n, o).distanceTo(c) - n.r > r) continue;   // a sphere of r round its middle, touching n's body
      bus.emit('damage_taken', { targetId: n.id, amount, color: '#ffa65a', source: 'fire', feedback: { tick: true, pass: 1, element: 'fire' } });
    }
  }
  // the ice shatters: a hit ends a bug's freeze
  shatter(e) {
    const c = this.center(e);
    sfx.shatter(); juice.feel('impact');
    bus.emit('status_applied', { targetId: e.id, status: 'thaw' });
    this.fx.number(c.clone().setY(c.y + e.r * 2), 'SHATTER!', '#bff4ff', 18);
  }
  // what statuses e has right now, by name, with their stacks (on-kill-of reads them as it dies)
  statusesOf(e) {
    const out = {};
    for (const k in this.statuses) { const n = this.statuses[k](e); if (n) out[k] = n; }
    return out;
  }

  // Bursts, shakes and sounds are feedback.js's; the reward is run.js's
  kill(e, silent = false) {
    if (e.dead) return;
    e.fireDeathSilent = silent;
    e.dead = true;
    e.chargeSound?.();                    // a dragonfly killed mid-charge goes quiet
    this.byId.delete(e.id);
    e.model?.value.anim?.whole?.();       // one that fades (a crane fly) falls in its full colours
    this.scene.remove(e.root);
    if (!e.proxy) e.pos = e.pos.clone();   // keep the gameplay death position while feedback moves the body
    // the ground under it (a flyer dies up in the air): where its parts, splats and corpse land
    const ground = e.proxy ? e.pos.y : this.world.groundBelow(S.o.copy(e.pos).setY(e.pos.y + 0.005)) ?? e.pos.y;   // (any distance from the jelly: a bug on a far table lands on it)
    bus.emit('enemy_killed', { targetId: e.id, type: e.type, elite: !!e.elite, pos: this.center(e), floor: e.pos.y, ground, r: e.r, xp: e.T.xp, silent, golden: !!e.lastGolden, chilled: e.chillT > 0, element: e.lastElement, dir: e.lastDir, by: e.lastBy, source: e.lastSource, crit: !!e.lastCrit, overkill: e.lastOverkill || 0, slam: !!e.lastSlam, sliced: !!e.wasSliced, trapped: (e.trapT || 0) > 0, statuses: this.statusesOf(e), bug: e, body: e.proxy ? null : e.root,
      remains: e.deathMotion ? { root: e.root, mesh: e.mesh, parts: e.deathParts, rig: e.deathRig, style: e.deathMotion, weight: e.deathWeight || 'mid', r: e.baseScale, velocity: e.vel,   // r: its drawn size (a mosquito is drawn smaller than its radius, look.css --mosquito-size)
        floor: ground } : null });
    this.models.release(e.model);
    if (!silent) for (const w of e.T.words) w.died?.(e, this);   // what happens after (the hatch word)
  }

  clear() {
    for (const e of this.list) if (e.proxy) { e.markUntil = 0; this.markProxy(e); }
    this.passes.length = 0;
    this.gapAt = -Infinity; this.gapBy = null; this.seenWant = false;
    this._bonusAt = 0;   // a new run's first bonus flash isn't held by the last run's clock
    this.lostT = 0; this.wasUp = false;   // nor do its bugs start out having lost the jelly
    this.nav?.reset();
    for (const e of this.list) {
      if (e.dead) continue; // Death effects own dead models until their own cleanup.
      e.chargeSound?.(); e.chargeSound = null;   // a whine that was charging stops with the bug
      e.dead = true; if (e.root) this.scene.remove(e.root);
      if (!e.proxy) e.pos = e.pos.clone();
      this.models.release(e.model);
    }
    this.list = [];
    this.byId.clear();
    this.asleep = null;
    this.clearShots();
  }

  // everything they have in the air, or have left lying about to strike with
  clearShots() {
    this.shots.forEach((s) => { this.scene.remove(s.m); this.projectiles.release(s.pooled); });
    this.shots = [];
    while (this.heldOrbs.length) this.energyBalls.free(this.heldOrbs.pop());
    this.sparkShots.forEach((s) => { this.fx.free(s.m); this.energyBalls.free(s.ball); });
    this.sparkShots = [];
    this.missiles.forEach((m) => { this.scene.remove(m.m); this.projectiles.release(m.pooled); });
    this.missiles = [];
    for (const w of this.whirls || []) if (w.live) this.endWhirl(w);
    this.pull = null;
    this.glowPools.clear(); this.sandDevils.clear(); this.snapBubbles.clear(); this.lightStrings.clear();
    this.gasBells.clear(); this.boilShots.clear();
    this.prismBalls.clear();
  }

  // Every bug falls asleep where it is (a Boss whose arrival asks for it: run.js startBossIntro): what it was about to do is off, what it had in the
  // air is gone, and nothing wakes it. `takes(x, z)`: how many seconds later the ground there has it
  lull(takes = () => Infinity) {
    this.clearShots();
    this.asleep = { takes };
    for (const e of this.list) {
      if (e.dead || e.proxy) continue;
      e.chargeSound?.(); e.chargeSound = null;
      for (const w of e.T.words) w.init?.(e);
      e.state = 'approach'; e.hold = e.airborne = e.under = false; e.flashT = 0;
      if (e.atk) e.atk = newAttack(e.T);
      e.dozeT = -0.4 * ((e.phase * 0.618) % 1);      // (not all in one moment)
      e.sleep = 0; e.fellFrom = e.pos.y; e.bed = this.world.groundBelow(S.o.copy(e.pos).setY(e.pos.y + 0.02)) ?? e.pos.y;
    }
  }
  // one asleep: it comes down softly if it was in the air, goes slack, and only breathes; and in the end the ground closes over it
  doze(e, dt, calm) {
    const s = e.dozeT += dt, k = e.sleep = THREE.MathUtils.smoothstep(s, 0, 1), gone = THREE.MathUtils.smoothstep(s - this.asleep.takes(e.pos.x, e.pos.z), 0, 0.9);
    e.vel.set(0, 0, 0);
    e.pos.y = THREE.MathUtils.lerp(e.fellFrom, e.bed + (e.T.fly ? e.r * 0.45 : 0), k) - gone * e.r * 2.8;
    const sc = e.baseScale * Math.max(e.spawnT, k), flat = 0.2 * k - 0.025 * k * Math.sin(s * 2.4 + e.phase);
    e.mesh.scale.set(sc * (1 + flat * 0.3), sc * (1 - flat), sc * (1 + flat * 0.3)); e.face.scale.copy(e.mesh.scale);
    if (k < 1) e.anim?.(dt * (1 - k) ** 2, e, calm);
    if (gone >= 1) { e.dead = true; this.byId.delete(e.id); this.scene.remove(e.root); e.pos = e.pos.clone(); this.models.release(e.model); }
  }

  // A bug's hit landed on the jelly (the player_hurt event): the bug squashes with the blow (e.recoil,
  // drawn in update), a few drops of jelly fly off and splat on the floor under it (harmless, fading),
  // and a wet slap. A touch (contact: a bite, a rolling ball) also flashes where the two met.
  landed(e, contact, touch, amount = 1) {
    if (e.bleeds) bus.emit('status_applied', { targetId: PLAYER, status: 'bleed', duration: e.bleeds.seconds, strength: e.bleeds.dps, unit: e.type });   // the bleeds word
    const P = this.player;
    if (!P) return;
    const mid = S.hurt.copy(P.position).setY(P.position.y + (P.height || 0.09) * 0.5);
    e.recoil = 1;
    const words = e.T.attack;
    if (e.atk && (!words ? true : !touch) && (!words || e.atk.phase === 'swing' || words.phases[e.state] === 'swing' || (words.phases[e.state] === 'fire' && e.atk.phase === 'build') || (words.phases[e.state] === 'build' && (words.timer[e.state] ? e[words.timer[e.state]] : e.stateT) <= 0))) e.atk.hit = true;   // its swing landed (on the swing's first frame too, before the clock has stepped into it; a burst that hits as it steps from its build-up into its fire step, the Cicada's; a beam fires from the frame its charge runs out): the contact pose holds (a Shot landing later, or a touch while it rests, doesn't); a bug with no attack word (the Cockroach) jabs when its touch lands
    if (contact) {
      const roll = e.state === 'dash' && e.T.words.some((w) => w.chargeLen);
      this.fx.impact(this.center(e, S.o).lerp(mid, 0.6), hostile(roll ? 'millipede' : LOOK.has('hostile-' + e.type) ? e.type : 'bite'), roll ? 0.02 : 0.013, roll ? 10 : 6);
    }
    const floor = this.floorBelow(P.position, P.position.y);
    const w = Math.min(1, Math.max(0, (amount - 1) / 9));
    this.fx.burst(mid, GOO, Math.round(5 + w * 6), 0.0025 + w * 0.001, 0.3 + w * 0.12, floor);
    this.fx.splat(S.o.set(P.position.x, floor, P.position.z), GOO[0], 0.012 + w * 0.01);
    sfx.bugHit(contact);
  }

  // the spit word: `count` shots from e at `at` (the jelly's middle when it locked on), fanned
  // across `spread` degrees, with a flash at the muzzle. A pin is the ant's pushpin (its own model, at the ant's size), thrown from its jaws spinning on its long axis.
  // A web ball is lobbed: it arcs up and falls onto where you were (gravity `arc` m/s²), and
  // sticks: `slow` s of slowed swimming on a hit.
  // Physical backward recoil impulse when a bug fires a projectile: smoothly slides `e.pos` opposite the shot
  // over `dur` s (via this.move(), sweeping collision radius) and kicks up a dust puff under grounded shooters.
  shotRecoil(e, vx, vz, mult = 1, dur = 0.55) {
    if (!e || e.dead || e.proxy || e.T.rooted) return;
    let dx = -vx, dz = -vz, len = Math.hypot(dx, dz);
    if (len < 1e-4) { const a = e.root.rotation.y; dx = -Math.sin(a); dz = -Math.cos(a); len = 1; }
    const dist = e.r * LOOK.num('bug-attack-recoil-slide', 3.4) * mult;
    const speed = (3 * dist) / dur;   // integral of (1 - t/dur)^2 over [0, dur] is dur/3 -> exact distance = dist
    e.recVx = (dx / len) * speed;
    e.recVz = (dz / len) * speed;
    e.recT = e.recMax = dur;
    if (!e.T.fly) this.fx.puff(S.spot.copy(e.pos).setY(e.pos.y + 0.008), 0xd8c8b4, e.r * 1.1, 0.35);
  }

  spit(e, at, { speed, life, dmg, count = 1, spread = 0, shot = 'web', height = 0, slow = 0, arc = 0 }) {
    const from = this.center(e).add(S.ray.set(0, height * e.r, 0));
    const aim = at.clone().sub(from).normalize();
    const kind = shot;
    const color = hostile(kind);
    const flight = at.distanceTo(from) / speed;
    for (let i = 0; i < count; i++) {
      const turn = count > 1 ? THREE.MathUtils.degToRad(spread) * (i / (count - 1) - 0.5) : 0;
      const v = aim.clone().applyAxisAngle(UP_AXIS, turn).multiplyScalar(speed);
      if (arc) v.y += 0.5 * arc * flight;                                // lobbed: up first, landing on target
      const own = kind === 'pin' ? e.mesh.userData.throws : null;   // what this body throws in place of a pushpin (jungle-bugs.js: a leaf, spun flat)
      const pooled = this.projectiles.take(`${kind}:${own ? own.key : kind === 'pin' ? e.mesh.userData.pin : ''}`, () => ({ root: own ? own.make() : kind === 'pin' ? buildPushpin(e.mesh.userData.pin) : new THREE.Mesh(this.webGeo, this.webMat) }));
      const m = batcher.track(pooled.root);
      const pinR = e.r * LOOK.num('pin-size', 1.6);   // a pin in flight is drawn bigger than in the jaws so it reads from the camera
      if (kind === 'pin') m.scale.setScalar(pinR);
      m.position.copy(from).addScaledVector(v, (kind === 'pin' ? e.r * 0.94 : 0.03) / speed);   // leaves from in front of its mouth (a pin from its jaws)
      m.lookAt(m.position.clone().add(v));
      this.scene.add(m);
      this.shots.push(Object.assign(pooled.value.state ||= {}, { done: false, stuckT: 0, pooled, m, v, t: life, dmg, from: e.id, back: null, unit: e.type, spin: kind === 'web' ? 6 : 0, roll: kind === 'pin' ? 16 : 0, r: kind === 'pin' ? pinR : e.r, source: kind, c: color, trailT: 0, slow, arc, web: kind === 'web', flat: !!own?.flat, sink: own?.sink ?? 1, stick: e.sounds?.pinStick || 'pinStick' }));
    }
    this.shotRecoil(e, aim.x, aim.z, 1, 0.55);
    this.fx.impact(from.addScaledVector(aim, 0.03), color, 0.01, 4);   // the muzzle flash
    sfx.spit(kind);
  }

  // A pin ant that has locked its aim: a dotted line of glow from its jaws along where the pin will fly, lighting up
  // outward as the throw nears (k 0..1). The pin goes straight, so the line is where it lands.
  pinLine(e, at, k, reach) {
    const from = this.center(e, S.o), dir = S.dir.copy(at).sub(from);
    const len = dir.length(), c = hostile('pin');
    if (len < 1e-4) return;
    dir.multiplyScalar(1 / len);
    const n = Math.round(THREE.MathUtils.clamp(Math.min(len, reach) / 0.05, 2, 14));
    for (let i = 1; i <= n; i++) {
      const f = i / n;
      if (f > k + 0.15) break;
      this.fx.glow.hold(S.ray.copy(from).addScaledVector(dir, f * Math.min(len, reach)), c, 0.02, 0.35 + 0.35 * f);
    }
  }

  // A leaping bug comes down (the leap word): a thump, a ring of dust, and the jelly is hit if
  // it's standing inside the marked circle (the dust and ring lie on the ground, even if furniture stopped its hop short in the air)
  slam(e, c, radius, dmg) {
    const at = e.pos.clone(); at.y = this.groundUnder(at) ?? at.y;
    this.fx.impact(at.clone().setY(at.y + 0.01), hostile('leap'), radius * 0.45, 16);
    this.fx.ring(at.clone().setY(at.y + 0.003), hostile('leap'), radius * 1.05, 0.4);
    this.fx.puff(at.clone().setY(at.y + 0.01), 0xd8c8b4, radius * 0.8, 0.35);
    this.fx.splat(at, SCUFF, radius * 0.55, 'dust');              // a scuff in the dust where it came down (fades)
    sfx.leapSlam();
    e.landT = 1;
    const dx = (c.realFoot || c.foot).x - at.x, dz = (c.realFoot || c.foot).z - at.z;
    if (Math.hypot(dx, dz) < radius && Math.abs((c.realFoot || c.foot).y - e.pos.y) < 0.06) bus.emit('damage_taken', { targetId: PLAYER, amount: dmg, source: e.type, from: e.id, at: e.pos });
  }

  // springing off (the leap word): a kick of dust where it crouched, a flick of wings
  leapGo(e) { this.fx.puff(S.spot.copy(e.pos).setY(e.pos.y + 0.005), 0xd8c8b4, e.r * 1.2, 0.3); sfx.leapJump(); }

  // ---------------------------------------------------------------- ladybugs (the sortie word)
  // the floor under a point (or `fallback`): looks from `up` above it, `reach` down. A thing dropped from the air
  // asks for the whole drop (reach 3, up 0.01) so it lands on the floor or furniture top below, never hangs
  floorBelow(p, fallback, reach = 0.6, up = 0.3) {
    const h = this.world.cast(S.o.set(p.x, p.y + up, p.z), DOWN, reach, null, false, FLOOR_HIT);
    return h ? h.point.y : fallback;
  }
  // the ground the jelly would come down on from p (or null): the highest under its footprint, as player.js stands it, so
  // the rim of a table counts as the table
  groundUnder(p) {
    const r = (this.playerRadius || 0.03) * 0.7;
    let y = null;
    for (const [x, z] of FOOTPRINT) {
      const g = this.world.groundBelow(S.spot.set(p.x + x * r, p.y + 0.01, p.z + z * r));
      if (g !== null && (y === null || g > y)) y = g;
    }
    return y;
  }
  ladyLand(e) { this.fx.puff(e.pos.clone().setY(e.pos.y - 0.7 * e.r), 0xd8c8b4, e.r * 1.5, 0.35); sfx.ladyLand(); }
  ladyTakeoff(e) { sfx.ladyBuzz(); }
  lockBeep(k, e) {
    let pan = null;
    const camera = this.fx?.camera;
    if (!k && camera && e) {
      // Camera-space x keeps its sign behind the player, where projection flips it.
      const v = e.pos.clone().applyMatrix4(camera.matrixWorldInverse);
      const side = Math.sign(v.x);
      if (v.z >= 0 || Math.abs(v.applyMatrix4(camera.projectionMatrix).x) > 1 || Math.abs(v.y) > 1) pan = side * 0.85;
    }
    sfx.lockBeep(k, pan);
  }

  // the missile leaves the rail on its back: a flash, a cloud of smoke, the ignition roar. It
  // climbs for a moment, then turns to hunt you.
  launchMissile(e, p) {
    const pooled = this.projectiles.take('missile', () => { const M = buildMissile(0.04); return { root: M.group, ...M }; });
    const M = pooled.value, yaw = e.root.rotation.y, fwd = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    const at = e.pos.clone().addScaledVector(fwd, -e.r * 0.2).setY(e.pos.y + e.r * 0.9);
    M.group.position.copy(at);
    const vel = fwd.clone().multiplyScalar(0.12).setY(0.5);
    M.group.lookAt(at.clone().add(vel));
    batcher.track(M.group);
    this.scene.add(M.group);
    this.missiles.push(Object.assign(pooled.value.state ||= {}, { done: false, downT: 0, coughT: 0, pooled, m: M.group, flame: M.flame, unit: e.type, vel, t: 0, state: 'boost', fuel: p.fuel, speed: p.rocket, turn: p.turn, dmg: p.dmg, smokeT: 0, hissT: 0 }));
    this.shotRecoil(e, fwd.x, fwd.z, 1.25, 0.65);
    const red = hostile('missile');
    this.fx.impact(at, 0xffd28a, 0.03, 12);
    this.fx.puff(at.clone().setY(at.y - 0.01), 0xd0d0d0, 0.05, 0.7);
    sfx.missileLaunch();
  }

  // the reticle round you while a ladybug locks on: a red ring closing in, flashing faster
  drawLocks(t) {
    let n = 0;
    for (const e of this.list) {
      if (e.dead || e.state !== 'aim' || !e.lockAt) continue;
      let M = this.lockMarks[n];
      if (!M) {
        M = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new TeleMaterial(hostile('missile'), 'circle'));
        M.renderOrder = 3;
        this.scene.add(M);
        this.lockMarks.push(M);
      }
      const k = 1 - Math.max(0, e.stateT) / (e.aimMax || 0.9);
      M.position.copy(e.lockAt).setY(e.lockAt.y + 0.003);
      M.scale.setScalar(0.15 - 0.09 * k);
      M.rotation.y = t * 3;
      M.material.progress = k;
      M.material.opacity = 0.75 + 0.25 * Math.abs(Math.sin(t * (8 + k * 30)));
      M.visible = true;
      n++;
    }
    for (let i = n; i < this.lockMarks.length; i++) this.lockMarks[i].visible = false;
  }

  // homing missiles: hunting you for `fuel` s (turning at most `turn` a second, so a sharp turn
  // can shake one off), exploding on you or on whatever they fly into; out of fuel they cough,
  // sputter and fall, trailing black smoke, and fizzle out on the floor
  updateMissiles(dt, pc, radius) {
    const dir = S.dir, red = hostile('missile');
    for (const m of this.missiles) {
      m.t += dt;
      const P = m.m.position;
      if (m.state === 'boost' || m.state === 'home') {
        if (m.state === 'boost' && m.t > 0.22) m.state = 'home';
        if (m.state === 'home') {
          const v = S.step.copy(m.vel).normalize(), want = S.want.copy(pc).sub(P).normalize();
          const ang = Math.acos(THREE.MathUtils.clamp(v.dot(want), -1, 1));
          if (ang > 1e-4) {
            const axis = S.away.crossVectors(v, want);
            if (axis.lengthSq() < 1e-8) axis.set(0, 1, 0);
            v.applyAxisAngle(axis.normalize(), Math.min(ang, m.turn * dt));
          }
          const sp = m.vel.length() + (m.speed - m.vel.length()) * (1 - Math.exp(-4 * dt));
          m.vel.copy(v).multiplyScalar(sp);
        }
        // the flame flickers; smoke streams behind
        const f = 0.8 + Math.random() * 0.5;
        m.flame.scale.set(f, f, 0.8 + Math.random() * 0.7);
        dir.copy(m.vel).normalize();
        const tail = S.o.copy(P).addScaledVector(dir, -0.022);
        this.fx.glow.hold(tail, EXHAUST, 0.04, 0.95);
        this.fx.glow.hold(P, red, 0.03, 0.5);
        if ((m.smokeT -= dt) <= 0) { m.smokeT = 0.03; this.fx.puff(tail.clone(), 0xcfcfcf, 0.007 + Math.random() * 0.004, 0.7); }
        if ((m.hissT -= dt) <= 0) { m.hissT = 0.22; sfx.missileHiss(); }
        const step = m.vel.length() * dt;
        if (P.distanceTo(pc) < radius + 0.014) { this.boom(m, pc, radius); continue; }
        if (m.t > 0.15 && this.world.cast(P, dir, step + 0.008, null, false, FLOOR_HIT)) { this.boom(m, pc, radius); continue; }
        P.addScaledVector(m.vel, dt);
        m.m.lookAt(S.spot.copy(P).add(m.vel));
        if (m.t >= m.fuel) { m.state = 'sputter'; m.coughT = 0; sfx.missileSputter(); }
      } else if (m.state === 'sputter') {
        // engine out: it noses over and falls, coughing smoke and the odd spit of flame
        m.vel.y -= 1.1 * dt;
        m.vel.x *= Math.exp(-0.8 * dt); m.vel.z *= Math.exp(-0.8 * dt);
        m.flame.visible = Math.random() < 0.2;
        m.flame.scale.setScalar(0.4 + Math.random() * 0.4);
        if ((m.smokeT -= dt) <= 0) { m.smokeT = 0.035; this.fx.puff(P.clone(), 0x2a2a2a, 0.009 + Math.random() * 0.006, 0.9); }
        if ((m.coughT -= dt) <= 0) { m.coughT = 0.15 + Math.random() * 0.2; sfx.missileCough(); }
        dir.copy(m.vel).normalize();
        const step = m.vel.length() * dt;
        const hit = this.world.cast(P, dir, step + 0.004, null, false, FLOOR_HIT);
        if (hit) {
          // down: it lies on the floor, smoking, then fizzles out
          P.copy(hit.point).addScaledVector(hit.normal, 0.004);
          const flat = S.away.set(m.vel.x, 0, m.vel.z);
          if (flat.lengthSq() < 1e-6) flat.set(1, 0, 0);
          m.m.lookAt(S.spot.copy(P).add(flat));
          m.state = 'down'; m.downT = 1.4; m.flame.visible = false;
          this.fx.puff(P.clone(), 0x3a3a3a, 0.02, 0.6);
          this.fx.burst(P.clone(), ['#ffb050', '#5a5a5a'], 5, 0.0025, 0.25, P.y);
          sfx.missileClink();
        } else {
          P.addScaledVector(m.vel, dt);
          m.m.lookAt(S.spot.copy(P).add(m.vel));
        }
        if (m.t > m.fuel + 4) m.done = true;                         // fell into nothing
      } else if (m.state === 'down') {
        m.downT -= dt;
        if (Math.random() < dt * 6) this.fx.puff(P.clone().setY(P.y + 0.004), 0x4a4a4a, 0.006, 0.8);
        if (m.downT < 0.3) m.m.scale.setScalar(Math.max(0.001, m.downT / 0.3));
        if (m.downT <= 0) m.done = true;
      }
      if (m.done) { this.scene.remove(m.m); this.projectiles.release(m.pooled); }
    }
    this.missiles = this.missiles.filter((m) => !m.done);
  }

  // a missile goes off: a fireball, sparks, a smoke cloud and a shockwave; you're hit if it got you
  boom(m, pc, radius) {
    const P = m.m.position.clone(), red = hostile('missile');
    m.done = true;
    this.scene.remove(m.m);
    this.projectiles.release(m.pooled);
    this.fx.impact(P, 0xffb040, 0.055, 22);
    this.fx.impact(P, red, 0.035, 10);
    this.fx.burst(P, ['#fff0b0', '#ffb040', '#ff4a20', '#3a3a3a'], 16, 0.003, 0.35, this.floorBelow(P, P.y - 0.1));
    this.fx.puff(P, 0x5a5550, 0.06, 0.9);
    const floor = this.floorBelow(P, P.y - 0.05);
    this.fx.ring(new THREE.Vector3(P.x, floor + 0.004, P.z), red, 0.09, 0.4);
    if (P.y - floor < 0.12) this.fx.splat(S.spot.set(P.x, floor, P.z), SCORCH, 0.04, 'scorch');   // a scorch on the floor (fades)
    if (P.distanceTo(pc) < 0.4) juice.feel('impact-big');   // only on you or a near miss: bugs stay quieter than Elites (L2)
    sfx.missileBoom();
    if (P.distanceTo(pc) < radius + 0.04) bus.emit('damage_taken', { targetId: PLAYER, amount: m.dmg, source: 'missile', unit: m.unit, at: P });
  }

  // A millipede's ball (the ball-charge word): a clicking rattle as it coils, a rising whirr and
  // kicked-up dust as it revs, a rumble as it rolls
  ballCurl(e) { sfx[e.sounds?.ballCurl || 'milliCurl'](); }
  ballRev(e, dur) { sfx[e.sounds?.ballRev || 'milliRev'](dur); }
  ballDust(e) {
    if ((e.dustT = (e.dustT || 0) - 1) > 0) return;
    e.dustT = 5;                                              // every few frames
    const back = S.away.set(-Math.sin(e.root.rotation.y), 0, -Math.cos(e.root.rotation.y));
    this.fx.puff(e.pos.clone().addScaledVector(back, e.r * 1.4).setY(e.pos.y + e.r * 0.3), 0xc8b8a0, e.r * 0.9, 0.3);
  }
  ballGo(e, dur) { sfx[e.sounds?.ballGo || 'milliRoll'](dur); }
  // ball-charge mud=#true: it ploughs. Clods fly off either side and a furrow is left behind it (from: where the last bit of it was laid)
  plough(e) {
    const at = e.ploughAt ||= new THREE.Vector3(9e9, 0, 0);
    if (at.distanceToSquared(e.pos) < 0.0064) return;   // (every 8 cm)
    const colors = LOOK.list('mud-clods', ['#2a1c12', '#4a3420', '#6a4e30']);
    at.copy(e.pos);
    this.fx.splat(at, colors[0], e.r * 1.1, 'slime');
    const side = S.away.set(e.dashDir.z, 0, -e.dashDir.x);
    for (const k of [-1, 1]) this.fx.burst(S.spot.copy(at).addScaledVector(side, k * e.r * 0.9).setY(at.y + e.r * 0.4), colors, 5, e.r * 0.2, 0.55, at.y);
    this.fx.puff(S.spot.copy(at).setY(at.y + e.r * 0.4), colors[0], e.r * 1.1, 0.4);
  }
  // and stops nose down in the heap it pushed up
  heap(e) {
    const colors = LOOK.list('mud-clods', ['#2a1c12', '#4a3420', '#6a4e30']), at = S.spot.copy(e.pos).addScaledVector(e.dashDir, e.r * 1.2);
    this.fx.burst(at.setY(e.pos.y + e.r * 0.5), colors, 16, e.r * 0.24, 0.65, e.pos.y);
    this.fx.puff(at, colors[0], e.r * 2, 0.5); this.fx.splat(at.setY(e.pos.y), colors[0], e.r * 1.8, 'slime');
    sfx.moleStop();
  }

  // the warning in front of every millipede revving up to roll: its lane on the floor, filling as
  // the roll comes, then flashing while it rolls
  drawCharges(t) {
    let n = 0;
    for (const e of this.list) {
      if (e.dead || e.T.fly || !e.faceLock || (e.state !== 'spin' && e.state !== 'dash')) continue;
      let M = this.chargeMarks[n];
      if (!M) {
        M = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 32).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new TeleMaterial(hostile('millipede'), 'strip'));   // (cut across, so on open hills it follows them: vfx.js lays each vertex on the land)
        M.renderOrder = 3;
        this.scene.add(M);
        this.chargeMarks.push(M);
      }
      if (e.state === 'spin') (e.chargeFrom ||= new THREE.Vector3()).copy(e.pos);
      const len = e.T.words.find((w) => w.chargeLen)?.chargeLen ?? 0.6;
      M.position.set(e.chargeFrom.x, (e.chargeFloor ?? e.pos.y) + 0.003, e.chargeFrom.z);
      M.rotation.y = Math.atan2(e.dashDir.x, e.dashDir.z);
      M.scale.set(e.r * 2.6, 1, len);
      M.material.progress = e.state === 'dash' ? 1 : 1 - Math.max(0, e.stateT) / (e.spinMax || 0.9);
      const base = LOOK.num('charge-warning-opacity', 0.3), pulse = LOOK.num('charge-warning-pulse', 0.06);
      M.material.opacity = e.state === 'dash' ? base + pulse : base + pulse * Math.abs(Math.sin(t * 14));
      M.visible = true;
      n++;
    }
    for (let i = n; i < this.chargeMarks.length; i++) this.chargeMarks[i].visible = false;
  }

  // ---------------------------------------------------------------- dragonflies (zip, evade)
  zip(e) { sfx.zip(); }
  evade(e) { sfx.evade(); this.fx.puff(this.center(e), 0xcfe6f4, e.r * 0.8, 0.25); }

  // ---------------------------------------------------------------- the dragonfly's whirlwind
  // Four pitched wings, a stepped hub and short fading arcs. Two shared meshes per shot.
  // The head winds up the first rotor. Any more (the word's `count`) leave at full speed.
  whirlMuzzle(e, out) {
    const a = e.root.rotation.y;
    return this.center(e, out).add(S.ray.set(Math.sin(a) * e.r * 1.6, -e.r * 0.2, Math.cos(a) * e.r * 1.6));
  }
  whirlModel() {
    if (!this.whirlGeo) {
      const rose = hostile('dragonfly'), pearl = new THREE.Color(LOOK.color('whirl-pearl', '#fff5da'));
      const steel = new THREE.Color(LOOK.color('whirl-steel', '#321b40'));
      const opal = new THREE.Color(LOOK.color('whirl-opal', '#ac84ff'));
      const blade = [], wake = [];
      // Vertex colours keep the bevels and veins readable even in the darkest bedroom.
      const quad = (out, a, b, c, d) => out.push(a, b, c, a, c, d);
      const polar = (a, r, y, col, alpha = 1) => [r * Math.cos(a), y, r * Math.sin(a), col, alpha];
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2, cs = Math.cos(a), sn = Math.sin(a);
        const wing = (r, z, col, h = 0) => [cs * r - sn * z, h - z * 0.3, sn * r + cs * z, col, 1];
        // Radius, leading and trailing edges, membrane tint. Blunt swept tips with a hot stripe.
        const profile = [[0.11, -0.05, 0.05, steel], [0.26, -0.105, 0.115, opal],
          [0.72, -0.09, 0.15, pearl], [0.79, -0.085, 0.15, steel], [0.81, -0.08, 0.15, rose], [0.99, -0.025, 0.125, rose]];
        let prev;
        for (const [r, l, t, tint] of profile) {
          const row = [wing(r, l, r > 0.8 ? rose : steel, -0.05), wing(r, l, pearl), wing(r, l + 0.033, steel),
            wing(r, l + 0.045, tint), wing(r, t - 0.032, tint), wing(r, t, rose), wing(r, t, tint, -0.05)];
          if (prev) {
            for (let j = 0; j < row.length - 1; j++) quad(blade, prev[j], prev[j+1], row[j+1], row[j]);
            quad(blade, prev[6], prev[0], row[0], row[6]);
          }
          prev = row;
        }
        quad(blade, prev[0], prev[1], prev[5], prev[6]);
        for (const r of [0.3, 0.43, 0.56]) {
          quad(blade, wing(r, -0.05, steel, 0.004), wing(r + 0.018, -0.05, steel, 0.004),
            wing(r + 0.17, 0.113, opal, 0.004), wing(r + 0.16, 0.113, opal, 0.004));
        }
        // Positive Y rotation sweeps toward -Z. Leave space between successive tip trails.
        for (const [radius, width] of [[0.99, 0.16], [0.75, 0.027]]) {
          const arc = (j, edge) => polar(a + 0.11 + j * 0.12, radius - edge * width * (1 - j / 8),
            -0.015, edge ? rose : pearl, (1 - j / 8) ** 2);
          for (let j = 0; j < 8; j++) quad(wake, arc(j, 0), arc(j, 1), arc(j+1, 1), arc(j+1, 0));
        }
      }
      const hub = [[0, -0.11, steel], [0.2, -0.06, steel], [0.2, 0.06, steel], [0.17, 0.1, pearl],
        [0.13, 0.1, steel], [0.1, 0.145, rose], [0, 0.15, pearl]];
      for (let i = 0; i < 16; i++) {
        const rim = (k, j) => polar(k * Math.PI / 8, ...hub[j]);
        for (let j = 1; j < hub.length; j++) quad(blade, rim(i, j-1), rim(i, j), rim(i+1, j), rim(i+1, j-1));
      }
      const geometry = (verts) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(verts.flatMap(([x,y,z]) => [x,y,z]), 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(verts.flatMap(([,,,c,a]) => [c.r,c.g,c.b,a]), 4));
        return g;
      };
      this.whirlGeo = { top: geometry(blade), blur: geometry(wake), chips: [rose.getHex(), pearl.getHex(), opal.getHex()] };
      const opacity = LOOK.num('whirl-blade-opacity', 1);
      const base = { vertexColors: true, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false };
      this.whirlMats = {
        blade: new THREE.MeshBasicMaterial({ ...base, transparent: opacity < 1, opacity }),
        blur: new THREE.MeshBasicMaterial({ ...base, transparent: true, opacity: LOOK.num('whirl-blur-opacity', 0.67), depthWrite: false }),
      };
      this.whirls = [];
    }
    let w = this.whirls.find((x) => !x.live);
    if (!w) {
      const g = new THREE.Group(), top = new THREE.Mesh(this.whirlGeo.top, this.whirlMats.blade);
      g.add(top);
      top.add(new THREE.Mesh(this.whirlGeo.blur, this.whirlMats.blur));
      for (const m of [top, ...top.children]) { m.userData.noCollide = true; m.renderOrder = 3; }
      this.scene.add(g);
      w = { g, top, v: new THREE.Vector3() };
      this.whirls.push(w);
    }
    w.live = true; w.held = true; w.g.visible = true; w.top.rotation.y = 0; w.g.rotation.set(0, 0, 0); w.streamT = 0; w.age = 0;
    return w;
  }
  // the wind-up: the rotor forms at its head with a rising whirr (updateWhirls grows it); `quiet`
  // for the volley's follow-ups, which are flung at once
  whirlCharge(e, { size, windup }, quiet) {
    const w = this.whirlModel();
    w.owner = e; w.size = size;
    w.core = this.fx.orb(hostile('dragonfly'), size * 0.055);
    this.whirlMuzzle(e, w.g.position); w.core.position.copy(w.g.position);
    w.g.scale.setScalar(size * 0.25);
    e.whirl = w;
    if (!quiet) sfx.whirlCharge(windup);
  }
  // broken off (frozen, stunned or dodging): it puffs apart
  breakWhirl(e) {
    const w = e.whirl;
    e.whirl = null;
    if (!w) return;
    this.fx.puff(w.g.position, 0xcfe6f4, w.size * 0.8, 0.25);
    this.endWhirl(w);
  }
  endWhirl(w) { w.live = false; w.g.visible = false; this.fx.free(w.core); w.core = null; w.owner = null; }
  // the release: a flash and a whoosh at its head, the dragonfly rocking back (whirlKick), and the
  // rotor flung at `at`
  whirlFling(e, at, { speed, life, dmg }) {
    const w = e.whirl;
    e.whirl = null;
    if (!w) return;
    w.held = false; w.owner = null; w.t = life; w.dmg = dmg; w.from = e.id; w.source = e.type;
    this.whirlMuzzle(e, w.g.position);
    w.v.copy(at).sub(w.g.position).normalize().multiplyScalar(speed);
    w.g.scale.setScalar(w.size);
    this.shotRecoil(e, w.v.x, w.v.z, 0.85, 0.35);
    this.fx.impact(w.g.position, hostile('dragonfly'), w.size * 0.5, 8);
    sfx.whirlFling();
  }
  // each frame: held ones grow at the dragonfly's head; flung ones fly and end on the jelly (a
  // hit), a wall or furniture, or when their flight is over
  updateWhirls(dt) {
    if (!this.whirls) return;
    const P = this.player, glow = this.fx.glow, color = hostile('dragonfly');
    for (const w of this.whirls) {
      if (!w.live) continue;
      const at = w.g.position;
      let k = 1;
      if (w.held) {
        const e = w.owner;
        if (!e || e.dead || e.whirl !== w) { this.endWhirl(w); continue; }
        k = e.whirlK;
        this.whirlMuzzle(e, at);
        w.g.scale.setScalar(w.size * (0.25 + 0.75 * k));
      } else {
        w.age += dt;
        w.g.rotation.x = 0.14 * Math.sin(w.age * 7);
        w.g.rotation.z = 0.18 * Math.cos(w.age * 6);
        w.t -= dt;
        const wall = this.world.cast(at, S.dir.copy(w.v).normalize(), w.v.length() * dt + w.size * 0.3);
        at.addScaledVector(w.v, dt);
        const hit = !!P && shotHits(at, w.size * 0.85, P.position, P);
        if (hit) {
          bus.emit('damage_taken', { targetId: PLAYER, amount: w.dmg, source: w.source, from: w.from, at: at.clone() });
          bus.emit('knockback', { targetId: PLAYER, dir: w.v.clone().setY(0).normalize(), force: 0.3 });
        }
        if (hit || wall || w.t <= 0) {
          if (hit) at.set(P.position.x, P.position.y + P.height * 0.5, P.position.z);   // the flash on the jelly, not at the blades' edge
          this.fx.impact(at, color, w.size * (hit ? 0.7 : 0.4), hit ? 12 : 6);
          this.fx.puff(at, 0xcfe6f4, w.size * 0.9, 0.3);
          if (wall || hit) {
            this.fx.burst(at, this.whirlGeo.chips, 8, w.size * 0.066, 0.34, at.y - w.size * 2);
            this.fx.ring(at, color, w.size * 1.35, 0.16);
          }
          sfx.whirlEnd(hit);
          this.endWhirl(w);
          continue;
        }
      }
      w.core.position.copy(at);
      w.core.position.y += 0.15 * w.g.scale.x;
      this.fx.orbTick(w.core, dt, 0.6 + 0.4 * k);
      // Four blade passes per turn. Keep them below 15 Hz so 30 fps phones see forward spin.
      const phase = w.top.rotation.y;
      w.top.rotation.y += (3 + 14 * k) * dt;
      if (!w.held && P && Math.floor(phase * 2 / Math.PI) !== Math.floor(w.top.rotation.y * 2 / Math.PI)) {
        sfx.whirlChop(Math.max(0, 1 - at.distanceTo(P.position)));
      }
      if ((w.streamT -= dt) <= 0) {                                  // air streaming in, spiralling round it
        w.streamT = 0.035;
        const a = Math.random() * Math.PI * 2, R = w.size * (w.held ? 1.3 : 1.8), y = (Math.random() - 0.4) * w.size * 0.5;
        const from = S.spot.set(at.x + Math.cos(a) * R, at.y + y, at.z + Math.sin(a) * R);
        const v = S.want.set(-Math.cos(a) - Math.sin(a) * 1.4, -y / w.size * 0.5, -Math.sin(a) + Math.cos(a) * 1.4).multiplyScalar(R * 2.2);
        glow.emit(from, Math.random() < 0.5 ? color : ARC, w.size * 0.14, w.size * 0.03, 0.4, 0.8, v, 0);
      }
    }
  }

  // ---------------------------------------------------------------- the stag beetle (charge-shot)
  // where its ball sits: between its mandibles, in front of and a little above its head
  muzzle(e, out) {
    const a = e.root.rotation.y, k = e.mesh.scale.x;
    if (e.up) return out.set(0, BALL_AT.y * k, BALL_AT.z * k).applyQuaternion(e.root.quaternion).add(e.pos);   // (on open hills its body tilts)
    return out.set(e.pos.x + Math.sin(a) * BALL_AT.z * k, e.pos.y + BALL_AT.y * k, e.pos.z + Math.cos(a) * BALL_AT.z * k);
  }
  // the charge: a whine rising for `dur` s with crackles in it (drawSparkBalls draws the ball)
  sparkCharge(e, dur) { e.chargeSound?.(); e.chargeSound = sfx.sparkCharge(dur); }
  breakSpark(e) { e.chargeSound?.(); e.chargeSound = null; }
  // the release: a flash and a zap at its jaws on the frame the ball leaves, flying at `at`
  sparkShot(e, at, { speed, size, life, dmg, blast, knock }) {
    e.chargeSound = null;
    const color = hostile(e.type), from = this.muzzle(e, new THREE.Vector3());
    const s = this.fx.shot(color, from, at, { speed, size, life });
    s.dmg = dmg; s.blast = blast; s.knock = knock; s.from = e.id; s.source = e.type;
    s.m.scale.setScalar(0);                                             // (the plain white core is replaced by the energy ball)
    s.core = STAG_CORE * e.mesh.scale.x;
    s.travel = 0;
    s.ball = this.energyBalls.spawn(from, s.v, size);
    s.ball.scale.setScalar(s.core);   // match the held orb even before the first flight update
    this.sparkShots.push(s);
    this.shotRecoil(e, at.x - from.x, at.z - from.z, 1.05, 0.65);
    this.fx.glow.emit(from, ARC, size * 9, size * 3, 0.12, 1.4);
    this.fx.impact(from, color, size * 1.6, 10);
    sfx.sparkFire();
  }
  // the balls in flight: a white-hot core, crackling, trailing hot sparks. Wherever one ends (on the
  // jelly, the furniture, the floor or out of flight) it explodes: a Blast `blast` round
  updateSparkShots(dt) {
    if (!this.sparkShots.length && !this.heldOrbs.length) return;
    const P = this.player, glow = this.fx.glow;
    this.energyBalls.tick(dt, this.sparkShots);
    for (const s of this.sparkShots) {
      const hit = this.fx.shotStep(s, dt, this.world, P.position, P);
      const at = s.m.position;
      if (!s.done) {
        s.ball.position.copy(at);
        // Expand the visible core only after clearing the forks. The halo still shows the attack range.
        s.travel += s.v.length() * dt;
        const clearance = at.y - this.floorBelow(at, -9, s.size + 0.01, 0);
        const growth = THREE.MathUtils.smoothstep(s.travel / s.core, 1, 5);
        s.ball.scale.setScalar(Math.max(0, Math.min(clearance * 0.9, THREE.MathUtils.lerp(s.core, s.ball.scale.x, growth))));
        glow.hold(at, ARC, s.size * 1.5, 0.6);                                                // the hot light round the ball
        const v = S.want.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(0.6);
        glow.emit(at, Math.random() < 0.5 ? ARC : s.color, s.size * 1.6, s.size * 0.3, 0.22, 1, v, 0.8);   // sparks shed behind
        continue;
      }
      this.energyBalls.free(s.ball);
      this.sparkBlast(s, at.clone(), hit || blastHits(at, s.blast, P.position, P));
    }
    this.sparkShots = this.sparkShots.filter((s) => !s.done);
  }
  // the explosion: a white flash swelling into a hot fireball, a shockwave ring out to the Blast's
  // edge on the floor, arcs of lightning forking out, sparks thrown high and falling, bits of floor
  // kicked up, smoke, and a scorch with embers left behind; a boom under the crackle. Anything of the
  // jelly inside takes `dmg` and is shoved away from it
  sparkBlast(s, at, hurt) {
    const glow = this.fx.glow, R = s.blast, floor = this.floorBelow(at, -9), low = at.y - floor < R;
    glow.emit(at, ARC, R * 0.8, R * 2.2, 0.12, 1.6);                                          // the flash
    glow.emit(at, s.color, R * 1.2, R * 2.8, 0.32, 1.1);                                       // the fireball swelling
    for (let k = 0; k < 7; k++) {                                                              // and billowing up, hot orange cooling to embers
      const b = S.spot.set(at.x + (Math.random() - 0.5) * R * 0.8, at.y + Math.random() * R * 0.4, at.z + (Math.random() - 0.5) * R * 0.8);
      glow.emit(b, k % 3 ? s.color : FIRE_CORE, R * (0.6 + Math.random() * 0.5), R * (1.4 + Math.random() * 0.8), 0.35 + Math.random() * 0.25, 0.9, S.want.set((b.x - at.x) * 1.5, 0.08 + Math.random() * 0.08, (b.z - at.z) * 1.5), -0.05);
    }
    this.fx.impact(at, s.color, R * 0.5, 16);
    if (low) this.fx.ring(S.spot.set(at.x, floor + 0.003, at.z), s.color, R, 0.35);              // the shockwave
    this.fx.ring(at.clone(), ARC, R * 0.7, 0.2);
    for (let k = 0; k < 5; k++) {                                                              // lightning forking out
      const dir = S.away.set(Math.random() - 0.5, Math.random() * 0.8 - (low ? 0 : 0.4), Math.random() - 0.5).normalize();
      for (let i = 1, p = S.spot.copy(at); i <= 6; i++) {
        p.addScaledVector(dir, R * 0.18).add(S.ray.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(R * 0.12));
        glow.emit(p, ARC, R * 0.2, R * 0.05, 0.08 + Math.random() * 0.06, 1.2);
      }
    }
    for (let k = 0; k < 16; k++) {                                                             // sparks thrown up and falling
      const v = S.want.set(Math.random() - 0.5, 0.4 + Math.random() * 0.8, Math.random() - 0.5).normalize().multiplyScalar(0.4 + Math.random() * 0.5);
      glow.emit(at, k % 3 ? s.color : ARC, R * 0.12, R * 0.02, 0.45 + Math.random() * 0.4, 1, v, 2.5);
    }
    if (low) {
      this.fx.burst(at, [0x3a2a1e, 0x1e140c, 0x5a4636], 8, 0.004, 0.45, floor);                // bits of floor kicked up
      this.fx.splat(S.spot.set(at.x, floor, at.z), SCORCH, R * 0.8, 'scorch');                             // the scorch (harmless, fades)
      for (let k = 0; k < 4; k++) {                                                            // embers on it, dying out
        const e = S.spot.set(at.x + (Math.random() - 0.5) * R, floor + 0.002, at.z + (Math.random() - 0.5) * R);
        glow.emit(e, s.color, R * 0.12, R * 0.04, 0.8 + Math.random() * 0.6, 0.8, S.want.set(0, 0.01, 0), 0);
      }
    }
    this.fx.puff(at, 0x4a4440, R * 0.7, 0.6);                                                  // smoke
    sfx.sparkBoom();
    const P = this.player, d = P ? P.position.distanceTo(at) : 9;
    if (hurt) {
      bus.emit('damage_taken', { targetId: PLAYER, amount: s.dmg, source: s.source, from: s.from, at });
      bus.emit('knockback', { targetId: PLAYER, dir: P.position.clone().sub(at).setY(0).normalize(), force: s.knock, launch: 0.15 });
      sfx.sparkHit();
    } else if (d < 0.4) juice.feel('impact');                                                   // a near miss still rocks the screen
  }
  // Draw the same sphere that flies. Reuse slots across chargers, including interruptions.
  drawSparkBalls() {
    const glow = this.fx.glow, held = this.heldOrbs;
    const calm = juice.calm || this.fx.reducedMotion?.matches;
    const count = calm ? 0 : this.fx.low() ? 6 : 14;
    let n = 0;
    for (const e of this.list) {
      if (e.dead || e.state !== 'charge' || !(e.ballK > 0) || !e.shotAt) continue;
      const k = e.ballK, at = this.muzzle(e, S.o), color = hostile(e.type), r = e.mesh.scale.x;
      const lift = stagLift(k), a = e.root.rotation.y;
      at.y += r * 3.16 * lift;
      at.x -= Math.sin(a) * r * 0.81 * lift;
      at.z -= Math.cos(a) * r * 0.81 * lift;
      // Grow above the forks, then compress before passing back between their teeth.
      const radius = r * (THREE.MathUtils.lerp(0.07, STAG_CORE, THREE.MathUtils.smoothstep(k, 0, 0.8))
        + 0.52 * lift * lift * THREE.MathUtils.smoothstep(k, 0.18, 0.78));
      const orb = held[n] ||= this.energyBalls.spawn(at, e.shotDir, radius);
      n++;
      orb.position.copy(at);
      orb.scale.setScalar(radius);
      glow.hold(at, color, radius * 3.1, 0.32);
      const lock = Math.max(0, 1 - Math.abs(k - 0.5) * 22);
      if (!calm && lock) glow.hold(at, ARC, radius * 3.6, lock * 0.65);
      // Stagger curved paths from the surrounding air. Stop collecting before the downswing.
      for (let i = 0; i < count && k < 0.86; i++) {
        const u = (k * 2.7 + i * 0.618) % 1, d = (1 - u * u) * 3.8;
        const theta = i * 2.4 + u * 1.7, fade = Math.min(1, u * 5, (0.86 - k) * 12, k * 12);
        const p = S.spot.set(at.x + Math.cos(theta) * r * d, at.y + (i % 5 - 1) * r * d * 0.31, at.z + Math.sin(theta) * r * d);
        p.y = Math.max(e.pos.y + r * 0.1, p.y);
        glow.hold(p, i % 3 ? ARC : color, r * (0.19 + u * 0.18), fade);
        glow.hold(p, color, r * 0.55, fade * 0.4);
      }
    }
    while (held.length > n) this.energyBalls.free(held.pop());
  }

  // ---------------------------------------------------------------- the mantis (swat) and its worm (burst, whip)
  swatWind(e, dur) { if (e.sounds?.swatWind) sfx[e.sounds.swatWind](dur); }
  // The forelegs snap shut: you're hit if you're inside the wedge it locked onto
  swat(e, c, { reach, arc, dmg }) {
    sfx[e.sounds?.swat || 'mantisSwat']();
    const dx = (c.realFoot || c.foot).x - e.pos.x, dz = (c.realFoot || c.foot).z - e.pos.z, d = Math.hypot(dx, dz);
    const off = d > 1e-4 ? Math.acos(THREE.MathUtils.clamp((dx * e.swatDir.x + dz * e.swatDir.z) / d, -1, 1)) : 0;
    const pad = (this.playerRadius || 0.03), half = THREE.MathUtils.degToRad(arc) / 2;
    const hit = d < reach + pad && (off < half || d * Math.sin(off - half) < pad) && Math.abs((c.realFoot || c.foot).y - e.pos.y) < 0.12;
    const at = e.pos.clone().addScaledVector(e.swatDir, Math.min(d, reach)).setY(e.pos.y + e.r);
    this.fx.impact(hit ? (c.realPc || c.pc).clone() : at, hostile('mantis'), hit ? 0.02 : 0.012, hit ? 10 : 5);
    if (hit) bus.emit('damage_taken', { targetId: PLAYER, amount: dmg, source: e.type, from: e.id });
  }
  // The worm bursts out of the carcass: a Blast round where it comes out (or its middle)
  burst(e, { radius, dmg }) {
    const from = e.emergeAt || e.pos, at = S.o.set(from.x, e.pos.y + e.r * 0.5, from.z).clone(), col = hostile('worm');
    sfx.wormBurst();
    this.fx.impact(at, col, radius * 0.4, 16);
    this.fx.ring(at.clone().setY(e.pos.y + 0.003), col, radius * 1.05, 0.4);
    this.fx.puff(at, LOOK.color('worm-gore-puff', '#6f6a55'), radius * 0.7, 0.45);
    this.fx.burst(at, LOOK.list('worm-gore-bits', ['#4c4a34', '#69654a', '#2a1a10']), 14, 0.004, 0.4, e.pos.y);
    this.fx.splat(S.spot.set(at.x, e.pos.y, at.z), LOOK.color('worm-gore', '#4d4a38'), radius * 0.4, 'slime');   // what it burst out of, spattered (fades)
    if (this.player && blastHits(at, radius, this.player.position, this.player)) bus.emit('damage_taken', { targetId: PLAYER, amount: dmg, source: e.type, from: e.id, at });
  }
  // The worm cracks down along its line: you're hit if you're on it and not jumping over it
  whip(e, c, { reach, width, dmg }) {
    sfx.wormCrack();
    const a = e.emergeAt || e.pos, d = e.whipDir;
    const t = THREE.MathUtils.clamp(((c.realFoot || c.foot).x - a.x) * d.x + ((c.realFoot || c.foot).z - a.z) * d.z, 0, reach);
    const off = Math.hypot((c.realFoot || c.foot).x - (a.x + d.x * t), (c.realFoot || c.foot).z - (a.z + d.z * t));
    const hit = off < (this.playerRadius || 0.03) + width && (c.realFoot || c.foot).y < (e.whipFloor ?? e.pos.y) + 0.03;
    const tip = S.spot.set(a.x + d.x * reach, (e.whipFloor ?? e.pos.y) + 0.005, a.z + d.z * reach);
    this.fx.impact(hit ? (c.realPc || c.pc).clone() : tip.clone(), hostile('worm'), hit ? 0.02 : 0.012, hit ? 10 : 6);
    this.fx.puff(tip, 0xc8b8a0, 0.02, 0.35);
    this.fx.splat(tip.lerp(S.o.set(a.x, tip.y, a.z), 0.3), SCUFF, 0.014, 'dust');   // a scuff along where it cracked down (fades)
    if (hit) bus.emit('damage_taken', { targetId: PLAYER, amount: dmg, source: e.type, from: e.id });
  }
  whipLash(e) { sfx.whipLash(); }
  // a pooled floor Warning: the i-th mark of `pool`, made with `make` the first time
  mark(pool, i, make) {
    let M = pool[i];
    if (!M) { M = make(); M.renderOrder = 3; this.scene.add(M); pool.push(M); }
    M.visible = true;
    return M;
  }
  // the Warnings: the line before a whip, the circle before a burst (a swat has none: the rearing up is its warning)
  drawParasites(t) {
    let b = 0, k = 0;
    for (const e of this.list) {
      if (e.dead) continue;
      if (e.whipDir && (e.state === 'windup' || e.state === 'lash')) {
        const M = this.mark(this.whipMarks, b++, () => new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new TeleMaterial(hostile('worm'), 'strip')));
        const from = e.emergeAt || e.pos;
        M.position.set(from.x, (e.whipFloor ?? e.pos.y) + 0.003, from.z);
        M.rotation.y = Math.atan2(e.whipDir.x, e.whipDir.z);
        M.scale.set(0.03, 1, e.whipReach);
        M.material.progress = e.state === 'lash' ? 1 : 1 - Math.max(0, e.stateT) / (e.whipMax || 0.7);
        M.material.opacity = e.state === 'lash' ? 1 : 0.8 + 0.2 * Math.abs(Math.sin(t * 14));
      }
      if (e.state === 'emerge') {
        const r = e.T.words.find((w) => w.burstRadius)?.burstRadius ?? 0.1;
        const M = this.mark(this.burstMarks, k++, () => new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new TeleMaterial(hostile('worm'), 'circle')));
        const from = e.emergeAt || e.pos;
        M.position.set(from.x, e.pos.y + 0.003, from.z);
        M.scale.setScalar(r);
        M.material.progress = 1 - Math.max(0, e.stateT) / (e.emergeMax || 0.9);
        M.material.opacity = LOOK.num('burst-warning-opacity', 0.3) + LOOK.num('burst-warning-pulse', 0.06) * Math.abs(Math.sin(t * 18));
      }
    }
    for (let i = b; i < this.whipMarks.length; i++) this.whipMarks[i].visible = false;
    for (let i = k; i < this.burstMarks.length; i++) this.burstMarks[i].visible = false;
  }
  // ---------------------------------------------------------------- the cicada (burrow)
  // it digs in: a puff of dust and a scrape (it sinks out of sight over the dig)
  burrowDig(e) { sfx[e.sounds?.burrowDig || 'burrowDig'](); this.fx.puff(S.spot.copy(e.pos).setY(e.pos.y + 0.01), 0xb8a890, e.r * 1.6, 0.4); this.fx.burst(e.pos.clone(), [0x3a2a1e, 0x5a4636, 0x9ab85a], 6, 0.003, 0.3, e.pos.y); }
  burrowRumble(k, e) { sfx[e?.sounds?.burrowRumble || 'burrowRumble'](k); }   // k: 0..1 along the trail, the song swelling
  // it is under: the mound shows (its model), and the floor kicks up as it goes
  burrowGo(e) { this.fx.puff(S.spot.copy(e.pos).setY(e.pos.y + 0.01), 0xb8a890, e.r * 1.2, 0.3); }
  // on each beat under, the mound humps: a puff, and a crack left behind it (not on Low)
  burrowHeave(e, k) {
    sfx.burrowHeave(k);
    this.fx.puff(S.spot.copy(e.pos).setY(e.pos.y + 0.01), 0xb8a890, e.r * 1.1, 0.3, 0.4);
    if (!this.fx.low()) this.fx.splat(e.pos, BURROW.crack, e.r * 1.8, 'scorch');
  }
  // it locks (the hush): cracks run out to the Warning's edge
  burrowLock(e, radius) { sfx.burrowLock(); if (radius) this.fx.splat(e.burrowAt, BURROW.crack, radius, 'scorch'); }
  // a mantis shrimp's heap, heaving under you (heaves): one, two, three, each a heavier thump that throws the sand further, the last as far as the punch will reach
  burrowCount(e, n, p) {
    const at = e.burrowAt, k = (n + 1) / p.heaves, sand = LOOK.color('shrimp-sand', '#a08278');
    sfx.shrimpHeave(k);
    for (let i = 0; i < 2 + n; i++) { const a = e.phase + i * 2.4 + n; this.fx.puff(S.spot.set(at.x + Math.cos(a) * e.r * k, at.y + 0.012, at.z + Math.sin(a) * e.r * k), sand, e.r * (0.8 + 0.5 * k), 0.4, 0.5); }
    this.fx.burst(S.spot.copy(at).setY(at.y + e.r * (0.6 + k)), BURROW.floor, this.fx.low() ? 4 : 5 + 4 * n, 0.004, p.radius * 3.2 * k, at.y);
  }
  // the swell: pebbles hop inside the circle (not on Low)
  burrowSwell(e, radius, secs) {
    sfx.burrowSwell(secs);
    if (this.fx.low()) return;
    for (let i = 0; i < 3; i++) { const a = e.phase + i * 2.1; this.fx.burst(S.spot.set(e.burrowAt.x + Math.cos(a) * radius * 0.6, e.burrowAt.y + 0.004, e.burrowAt.z + Math.sin(a) * radius * 0.6), BURROW.floor, 3, 0.0025, 0.12, e.burrowAt.y); }
  }
  // it bursts up where it locked: a Blast on the floor, `radius` round. You're hurt if inside it (a jump high over the dome clears it),
  // shoved away from the middle and tossed up
  burrowBurst(e, c, p) {
    const { radius, dmg, knock, launch, tumble } = p, at = e.burrowAt, col = hostile('cicada'), P = this.player, f = c.realFoot || c.foot;
    if (p.bubble) this.snapBubbles.stand(e, p, p.bubble * c.spb);
    sfx[e.sounds?.burrowBurst || 'burrowBurst']();
    this.fx.impact(S.o.set(at.x, at.y + 0.015, at.z).clone(), col, radius * 0.45, 16);
    if (!p.heaves) this.fx.ring(S.spot.set(at.x, at.y + 0.003, at.z), col, radius * 1.05, 0.4);
    this.fx.puff(S.spot.set(at.x, at.y + 0.015, at.z), 0xb8a890, radius * 0.9, 0.5);
    const n = this.fx.low() ? BURROW.chunks >> 1 : BURROW.chunks;
    this.fx.burst(at.clone().setY(at.y + 0.01), BURROW.floor, n, 0.006, 0.7, at.y);   // a ring of floor chunks thrown out
    for (let i = 0; i < 3; i++) this.fx.puff(S.spot.set(at.x, at.y + 0.02 + i * e.r * 1.4, at.z), 0x8a7458, radius * (0.4 - i * 0.08), 0.4 + i * 0.1, 0.28);   // a column of dust
    this.fx.splat(S.spot.set(at.x, at.y, at.z), SCUFF, radius * 0.6, 'dust');
    this.fx.splat(at, BURROW.crack, radius * 1.15, 'scorch');   // the crater's cracks
    e.burrowLandT = LOOK.num('burrow-up', 0.06) + LOOK.num('burrow-hang', 0.1) + LOOK.num('burrow-fall', 0.1);   // when it comes down (drawBurrows)
    if (P && blastHits(S.o.set(at.x, at.y, at.z), radius, P.position, P)) {
      this.fx.impact((c.realPc || c.pc).clone(), col, 0.022, 12);
      sfx.burrowHit();
      bus.emit('damage_taken', { targetId: PLAYER, amount: dmg, source: e.type, from: e.id, at });
      const away = S.dir.set(f.x - at.x, 0, f.z - at.z);
      if (away.lengthSq() < 1e-8) away.set(Math.cos(e.phase), 0, Math.sin(e.phase));   // right on top of it: any way is away
      bus.emit('knockback', { targetId: PLAYER, dir: away.normalize().clone(), force: knock, launch, tumble: tumble * c.spb });   // (beats to seconds)
      if (tumble) juice.feel('launched');   // a throw: a freeze on the squashed jelly, then it flies
    } else if (P && P.position.distanceTo(at) < radius * 2.5) juice.feel('impact');   // a near miss still rocks the screen
  }
  // the Warning over each locked mound: a floor circle and the dome over it, filling together to the beat it bursts up on
  drawBurrows(t, dt) {
    let n = 0;
    for (const e of this.list) {
      if (e.burrowLandT > 0 && (e.burrowLandT -= dt) <= 0 && !e.dead) {   // it comes down heavy: a second, smaller ring, dust, chunks raining back
        sfx.burrowLand();
        const at = e.burrowAt;
        this.fx.ring(S.spot.set(at.x, at.y + 0.003, at.z), 0xb8a890, e.r * 2.4, 0.35);
        this.fx.puff(S.spot.set(at.x, at.y + 0.01, at.z), 0xb8a890, e.r * 2, 0.4, 0.45);
        if (!this.fx.low()) this.fx.burst(S.spot.set(at.x, at.y + e.r * 3, at.z).clone(), BURROW.floor, 6, 0.004, 0.15, at.y);
      }
      if (e.dead || !e.under || !e.burrowLocked) continue;
      const w = e.T.words.find((x) => x.burrowRadius);
      if (!w) continue;   // (it heaves instead: burrowCount)
      let M = this.burrowMarks[n];
      if (!M) {
        const floor = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), new TeleMaterial(hostile('cicada'), 'circle'));
        floor.renderOrder = 3; this.scene.add(floor);
        const vol = this.fx.volume(hostile('cicada'), 'dome', e.pos, 1);
        vol.material.uniforms.uGlow.value = LOOK.num('burrow-dome-glow', 0.8);
        M = { floor, vol }; this.burrowMarks.push(M);
      }
      n++;
      const a = e.burrowAt, pulse = 0.85 + 0.15 * Math.abs(Math.sin(t * 14));
      M.floor.visible = M.vol.visible = true;
      M.floor.position.set(a.x, a.y + 0.003, a.z); M.floor.scale.setScalar(w.burrowRadius);
      M.vol.position.set(a.x, a.y, a.z); M.vol.scale.setScalar(w.burrowRadius);
      M.floor.material.progress = M.vol.material.progress = e.burrowK;
      M.floor.material.opacity = pulse * LOOK.num('burrow-floor-opacity', 0.3);
      M.vol.material.opacity = pulse * LOOK.num('burrow-dome-opacity', 0.24);
    }
    for (let i = n; i < this.burrowMarks.length; i++) this.burrowMarks[i].floor.visible = this.burrowMarks[i].vol.visible = false;
  }
  // ---------------------------------------------------------------- wasps and their nest (dive, brood)
  diveWind(e, dur) { sfx.waspWind(dur); }
  diveGo(e) { sfx.diveGo(); this.fx.puff(this.center(e, S.spot), 0xe8e4d8, e.r * 0.8, 0.25); }
  // the sting lands: a big hit, and the wasp dies doing it (no kill for you, no XP)
  sting(e, c, { dmg }) {
    sfx.waspSting();
    this.fx.impact((c.realPc || c.pc).clone(), hostile(e.type), 0.025, 14);
    bus.emit('damage_taken', { targetId: PLAYER, amount: dmg, source: e.type, from: e.id });
    this.fx.burst(this.center(e, S.spot), gutsOf(e.type) || ['#121010', '#f2d21a', '#e08a1c'], 6, e.r * 0.25, 0.3, this.floorBelow(e.pos, e.pos.y - 0.1));   // it breaks up, spent
    this.kill(e, true);
  }
  // ---------------------------------------------------------------- the firefly (lob)
  lobWind(e, dur) { sfx.glowWind(dur); }
  // the throw: from the tip of its lamp (behind it), at the floor under where you are now
  lob(e, c, p) {
    const k = e.mesh.scale.x, a = e.root.rotation.y, floor = this.floorBelow(c.foot, c.foot.y);
    const from = S.spot.set(e.pos.x - Math.sin(a) * k * 1.5, e.pos.y + k * 0.3, e.pos.z - Math.cos(a) * k * 1.5);
    this.glowPools.throw(from, S.away.set(c.foot.x, floor, c.foot.z), p, e.id, e.type);
    this.shotRecoil(e, c.foot.x - from.x, c.foot.z - from.z, 1.15, 0.55);
  }
  // ---------------------------------------------------------------- the sea firefly (light-string)
  stringWind(e, dur) { sfx.glowWind(dur); }
  stringGo(e) { sfx.seaDart(); this.fx.impact(this.center(e, S.spot), hostile(e.type), 0.014, 6); }
  // the ground at (x, z), looked for from the hill there on open hills (y: from there indoors)
  landAt(x, z, y) { const at = S.spot.set(x, this.crawl ? this.crawl.land(x, z) : y, z); return this.floorBelow(at, at.y, 3, 0.15); }
  // ---------------------------------------------------------------- the diving bell spider (bell)
  bellWind(e, dur) { sfx.bellWind(dur); }
  // the throw: off its back, at the floor under `at`
  bell(e, at, p) {
    const k = e.mesh.scale.x, a = e.root.rotation.y, floor = this.floorBelow(at, at.y, 0.6, 0.05);
    const from = S.spot.set(e.pos.x - Math.sin(a) * k * 0.7, e.pos.y + k * 1.5, e.pos.z - Math.cos(a) * k * 0.7);
    this.gasBells.throw(from, S.away.set(at.x, floor, at.z), p, e.mesh.userData.throws, k * LOOK.num('bell-size', 0.78), e.id, e.type);
    this.shotRecoil(e, at.x - from.x, at.z - from.z, 1, 0.55);
  }
  // ---------------------------------------------------------------- the bee fly (stitch)
  stitchWind(dur) { sfx.stitchWind(dur); }
  stitchGo(e) { sfx.stitchGo(e.stitchN); this.fx.puff(this.center(e, S.spot), LOOK.color('stitch-dust', '#b8a8b4'), e.r * 0.9, 0.35, 0.5); }
  // the streak behind a dart: a short tail of light, gone at once
  stitchTrail(e) { this.fx.glow.emit(this.center(e, S.spot), hostile('stitch'), e.r * LOOK.num('stitch-trail', 0.75), e.r * 0.12, 0.2, 0.7); }
  // ---------------------------------------------------------------- the camel spider (shadow, swat)
  shadowGo(e) { sfx.camelSprint(); this.fx.puff(S.spot.copy(e.pos).setY(e.pos.y + 0.01), LOOK.color('shadow-dust', '#b8a89a'), e.r * 1.3, 0.45, 0.5); }
  shadowDust(e) { if (((this.frame + e.id) % 4) === 0) this.fx.puff(S.spot.copy(e.pos).setY(e.pos.y + 0.008), LOOK.color('shadow-dust', '#b8a89a'), e.r * 0.7, 0.4, 0.4); }
  // ---------------------------------------------------------------- the bombardier beetle (hose)
  // the tip of its tail, in the world
  boilTail(e, out) {
    const k = e.mesh.scale.x, a = e.root.rotation.y;
    if (e.up) return out.set(0, 0.8 * k, -2 * k).applyQuaternion(e.root.quaternion).add(e.pos);   // (on open hills its body tilts)
    return out.set(e.pos.x - Math.sin(a) * k * 2, e.pos.y + k * 0.8, e.pos.z - Math.cos(a) * k * 2);
  }
  // where a hose must reach up to, when you stand on a rock: { x, y, z }, or null when you are on the ground
  hoseUp(e, c) {
    const top = this.crawl ? this.groundUnder(c.pc) : null; if (top === null || top < this.crawl.land(c.pc.x, c.pc.z) + 0.05) return null;
    return { x: c.pc.x, y: top + c.pc.y - c.foot.y, z: c.pc.z };
  }
  // one gout of the hose, out of its tail toward `a`, level with the ground it goes over, or lobbed over the edge of the rock you stood on, down on to its top
  hoseShot(e, a, p) {
    const from = this.boilTail(e, S.away), far = p.speed * p.life, x = from.x + Math.sin(a) * far, z = from.z + Math.cos(a) * far;
    const half = this.landAt((from.x + x) / 2, (from.z + z) / 2, e.pos.y), end = this.landAt(x, z, e.pos.y), to = S.want.set(x, Math.max(end, 2 * half - from.y + 0.03) + 0.055, z);
    this.boilShots.fire(from, to, p, e.mesh.userData.throws, e.hoseHit, e.id, e.type, e.hoseN, e.hoseUp && { y: e.hoseUp.y, d: Math.max(0.1, Math.hypot(e.hoseUp.x - e.pos.x, e.hoseUp.z - e.pos.z) - Math.hypot(from.x - e.pos.x, from.z - e.pos.z)) });
    this.shotRecoil(e, Math.sin(a), Math.cos(a), 0.07, 0.14);
  }
  // ---------------------------------------------------------------- the salt worm (metronome)
  tickWind(dur) { sfx.wormCoil(dur); }
  tickGo(e, p) { sfx.wormTick(e.tickN); }
  // one frame of a swing, from angle `was` to where it lies now: true if it caught you. It drags the salt along with it
  tickSweep(e, c, p, was, done) {
    const from = e.emergeAt || e.pos, foot = c.realFoot || c.foot, len = e.whipReach, a = e.tickA, dx = foot.x - from.x, dz = foot.z - from.z, d = Math.hypot(dx, dz), pad = (this.playerRadius || 0.03) + p.width;
    const tip = S.spot.set(from.x + Math.sin(a) * len, 0, from.z + Math.cos(a) * len); tip.y = this.landAt(tip.x, tip.z, e.pos.y) + 0.006; const at = tip;
    if ((this.frame & 1) === 0) { const q = this.frame * 2.4, r = 0.018; this.fx.puff(S.o.set(at.x + Math.cos(q) * r, at.y + 0.006 * (1 + Math.sin(q * 1.7)), at.z + Math.sin(q) * r), LOOK.color('tick-dust', '#d8c8c0'), 0.026 + 0.012 * Math.sin(q * 3.1), 0.45, 0.3); }
    if ((this.frame + e.id) % 5 === 0) this.fx.burst(at, LOOK.list('tick-salt', ['#fbf6f2', '#e4d4dc', '#b8a0ac']), 2, 0.003, 0.22, at.y);
    if (done || d > len + pad) return false;
    const wrap = (q) => Math.atan2(Math.sin(q), Math.cos(q)), mid = (was + a) / 2, reach = Math.abs(wrap(a - was)) / 2 + Math.asin(Math.min(1, pad / Math.max(pad, d)));
    if (Math.abs(wrap(Math.atan2(dx, dz) - mid)) > reach || foot.y > this.landAt(foot.x, foot.z, e.pos.y) + p.high) return false;
    this.fx.impact((c.realPc || c.pc).clone(), hostile('worm'), 0.02, 10);
    bus.emit('damage_taken', { targetId: PLAYER, amount: p.dmg, source: e.type, from: e.id });
    return true;
  }
  // ---------------------------------------------------------------- the phantom crane fly (cage)
  cageWind(e, dur) { sfx.cageWind(dur); }
  // it has locked: where each foot will come down, on the ground there (CAGE_FEET, round the way it faces)
  cageLock(e, radius) {
    const F = e.cageFeet ||= new Float32Array(CAGE_FEET), at = e.cageAt;
    for (let i = 0; i < CAGE_FEET; i++) { const a = e.root.rotation.y + (i + 0.5) / CAGE_FEET * Math.PI * 2; F[i] = this.floorBelow(S.spot.set(at.x + Math.sin(a) * radius, at.y, at.z + Math.cos(a) * radius), at.y, 0.6, 0.1); }
    sfx.cageLock();
  }
  // six feet come down: a Blast as wide as the ring they stand in. True if it caught you
  cage(e, c, p) {
    const at = e.cageAt, color = hostile('cage'), hurt = blastHits(at, p.radius, c.realFoot || c.foot, this.player), colors = LOOK.list('mud-clods', ['#2a1c12', '#4a3420', '#6a4e30']);
    for (let i = 0; i < CAGE_FEET; i++) {
      const a = e.root.rotation.y + (i + 0.5) / CAGE_FEET * Math.PI * 2, foot = S.spot.set(at.x + Math.sin(a) * p.radius, e.cageFeet?.[i] ?? at.y, at.z + Math.cos(a) * p.radius);
      this.fx.glow.emit(foot, color, 0.03, 0.06, 0.18, 1.2);
      this.fx.burst(foot, colors, 3, 0.004, 0.35, foot.y); this.fx.splat(foot, colors[0], 0.022, 'slime');
    }
    this.fx.impact(S.spot.copy(at).setY(at.y + 0.02), color, p.radius * 0.28, 12);
    this.fx.ring(S.spot.copy(at).setY(at.y + 0.004), color, p.radius, 0.35);
    sfx.cageShut(hurt); juice.feel(hurt ? 'impact' : 'hit');
    if (hurt) bus.emit('damage_taken', { targetId: PLAYER, amount: p.dmg, source: e.type, from: e.id, at: at.clone() });
    return hurt;
  }
  cageFree(e) { sfx.cageFree(); this.fx.puff(S.spot.copy(e.cageAt).setY(e.cageAt.y + 0.01), LOOK.color('bug-scuff', '#4a3c30'), e.r * 1.6, 0.4); }
  // the Warning under each: the ring its feet will stand in, filling, and a hot point where each foot is to come down, lit one after another
  drawCages(t) {
    let n = 0;
    for (const e of this.list) {
      if (e.dead || !e.cageAt || (e.state !== 'loom' && e.state !== 'stab')) continue;
      let M = this.cageMarks[n];
      if (!M) {
        M = { floor: new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new TeleMaterial(hostile('cage'), 'circle')), vol: this.fx.volume(hostile('cage'), 'dome', S.spot.set(0, 0, 0), 1) };
        M.floor.renderOrder = 3; this.scene.add(M.floor); this.cageMarks.push(M);
      }
      const k = e.state === 'stab' ? 1 : e.loomK, r = e.cageR, locked = e.faceLock;
      M.floor.position.copy(e.cageAt).setY(e.cageAt.y + 0.003); M.vol.position.copy(e.cageAt);
      M.floor.scale.setScalar(r); M.vol.scale.setScalar(r);
      M.floor.material.progress = M.vol.material.progress = k;
      M.floor.material.opacity = LOOK.num('cage-warning-opacity', 0.6) * (0.85 + 0.15 * Math.abs(Math.sin(t * (locked ? 24 : 12))));
      M.floor.visible = M.vol.visible = true;
      for (let i = 0; i < CAGE_FEET; i++) if (k * CAGE_FEET * 1.5 > i) { const a = e.root.rotation.y + (i + 0.5) / CAGE_FEET * Math.PI * 2; this.fx.glow.hold(S.spot.set(e.cageAt.x + Math.sin(a) * r, (locked ? e.cageFeet[i] : e.cageAt.y) + 0.006, e.cageAt.z + Math.cos(a) * r), hostile('cage'), locked ? 0.03 : 0.02, locked ? 1 : 0.6); }
      n++;
    }
    for (let i = n; i < this.cageMarks.length; i++) this.cageMarks[i].floor.visible = this.cageMarks[i].vol.visible = false;
  }
  // ---------------------------------------------------------------- the butterfly (prism)
  prismWind(e, dur) { sfx.prismWind(dur); }
  // the fling: from between its forelegs, at the floor under where you are now
  prism(e, c, p) {
    const k = e.mesh.scale.x, a = e.root.rotation.y, floor = this.floorBelow(c.foot, c.foot.y);
    const from = S.spot.set(e.pos.x + Math.sin(a) * k * 0.75, e.pos.y - k * 0.2, e.pos.z + Math.cos(a) * k * 0.75);
    this.prismBalls.throw(from, S.away.set(c.foot.x, floor, c.foot.z), p, e.id, e.type, this.beat ?? this.now * 2);
    this.shotRecoil(e, c.foot.x - from.x, c.foot.z - from.z, 1.2, 0.6);
  }
  // ---------------------------------------------------------------- the ribbon-winged lacewing (sand-devil)
  devilWind(e, dur) { sfx.devilWind(dur); }
  // where its streamers struck, on the ground a little before it
  whipDevil(e, c, p) {
    const k = e.mesh.scale.x, a = e.root.rotation.y, at = S.away.set(e.pos.x + Math.sin(a) * k * 2.2, 0, e.pos.z + Math.cos(a) * k * 2.2); at.y = this.landAt(at.x, at.z, e.pos.y);
    this.shotRecoil(e, c.foot.x - at.x, c.foot.z - at.z, 1.2, 0.6);
    return this.sandDevils.throw(at, c.foot, e, p);
  }
  // a mosquito's bite (the bite word): it draws back with its whine climbing, darts in with a zip, and
  // its bite pricks where its mouth meets you (enemies.js landed then answers if the hit got through)
  biteWind(e, dur) { sfx[e.sounds?.biteWind || 'biteWind'](dur); }
  biteGo(e) { sfx[e.sounds?.biteGo || 'biteGo'](); this.fx.puff(this.center(e, S.spot), 0xe8e4d8, e.r * 0.5, 0.2); }
  bite(e, c, dmg) {
    sfx.bite();
    this.fx.impact(this.center(e, S.spot).lerp(c.realPc || c.pc, 0.5), hostile(e.type), 0.016, 8);
    bus.emit('damage_taken', { targetId: PLAYER, amount: dmg, source: e.type, from: e.id, contact: true });
  }
  hatch(nest, wasp) {
    sfx.waspHatch();
    const a = nest.root.rotation.y;
    wasp.root.rotation.y = a;
    wasp.vel.set(Math.sin(a) * 0.23, -0.12, Math.cos(a) * 0.23);
    if (juice.calm || this.fx.reducedMotion?.matches) return;
    wasp.hatchYaw = a;
    if (!this.fx.low()) this.fx.burst(wasp.pos, [0xe0cca3, 0xa78054, 0xcbb698], 5, 0.002, 0.13, this.floorBelow(wasp.pos, -9, 0.6, 0));
  }

  // A fly's straw reaches full length (the poke word): a sharp jab sound, and you're hit if you're
  // still where it aimed (within your radius of the line from its head to the tip)
  pokeWind(e, dur) { if (e.sounds?.pokeWind) sfx[e.sounds.pokeWind](dur); }
  poke(e, c, dmg, blocked = false) {   // blocked: a body that darts (poke dart=) was stopped on the way: it stings nothing
    sfx[e.sounds?.poke || 'flyPoke']();
    const a = e.pokeFrom || e.pos, b = e.pokeAt, ab = S.dir.copy(b).sub(a), t = THREE.MathUtils.clamp(S.away.copy((c.realPc || c.pc)).sub(a).dot(ab) / Math.max(1e-6, ab.lengthSq()), 0, 1);
    const near = !blocked && S.spot.copy(a).addScaledVector(ab, t).distanceTo((c.realPc || c.pc)) < (this.playerRadius || 0.03) + 0.008;
    this.fx.impact(b.clone(), hostile('fly'), near ? 0.018 : 0.01, near ? 10 : 5);
    if (near) bus.emit('damage_taken', { targetId: PLAYER, amount: dmg, source: e.type, from: e.id });
  }

  // the warning under every fly about to poke you: a short line on the floor from it to where its
  // straw will reach, filling as the poke comes, flashing while it's out
  drawPokes(t) {
    let n = 0;
    for (const e of this.list) {
      if (e.dead || !e.pokeAt || !['windup', 'poke'].includes(e.state)) continue;
      let M = this.pokeMarks[n];
      if (!M) {
        M = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 8).rotateX(-Math.PI / 2).translate(0, 0, 0.5), new TeleMaterial(hostile('fly'), 'strip'));
        M.renderOrder = 3;
        this.scene.add(M);
        this.pokeMarks.push(M);
      }
      const from = (e.state === 'poke' && e.pokeFrom) || e.pos, to = e.pokeAt;
      const dx = to.x - from.x, dz = to.z - from.z, len = Math.max(0.02, Math.hypot(dx, dz) + 0.015);
      const hill = this.crawl && Math.abs(e.pokeFloor - this.crawl.land(to.x, to.z)) < 0.05;   // on open hills, with you on the ground: it starts from the ground under the fly, or it isn't laid on them (vfx.js)
      M.position.set(from.x, (hill ? this.crawl.land(from.x, from.z) : e.pokeFloor) + 0.003, from.z);
      M.rotation.y = Math.atan2(dx, dz);
      M.scale.set(e.r * 1.2, 1, len);
      M.material.progress = e.state === 'poke' ? 1 : 1 - Math.max(0, e.stateT) / (e.pokeMax || 0.5);
      M.material.opacity = e.state === 'poke' ? 1 : 0.8 + 0.2 * Math.abs(Math.sin(t * 16));
      M.visible = true;
      n++;
    }
    for (let i = n; i < this.pokeMarks.length; i++) this.pokeMarks[i].visible = false;
  }

  // the warning under every bug about to land on you: a red ring with a disc filling in as the
  // leap comes (crouching: half full; in the air: filling to the brim)
  drawLeaps(t) {
    let n = 0;
    for (const e of this.list) {
      if (e.dead || !e.leapAt || (e.state !== 'crouch' && e.state !== 'leap')) continue;
      let M = this.leapMarks[n];
      if (!M) {
        M = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new TeleMaterial(hostile('leap'), 'circle'));
        M.material.uniforms.uWash.value = LOOK.num('leap-warning-fill', 0.07);
        M.material.uniforms.uRing.value = LOOK.num('leap-warning-ring', 0.05);
        M.renderOrder = 3;
        this.scene.add(M);
        this.leapMarks.push(M);
      }
      const r = e.T.words.find((w) => w.leapRadius)?.leapRadius ?? 0.075;
      const k = e.state === 'crouch' ? (e.leapK || 0) * 0.5 : 0.5 + (e.leapK || 0) * 0.5;
      M.position.copy(e.leapAt).setY(e.leapAt.y + 0.003);
      M.scale.setScalar(r);
      M.material.progress = k;
      M.material.opacity = LOOK.num('leap-warning-opacity', 0.8) + LOOK.num('leap-warning-pulse', 0.06) * Math.abs(Math.sin(t * (e.state === 'leap' ? 24 : 12)));
      M.visible = true;
      n++;
    }
    for (let i = n; i < this.leapMarks.length; i++) this.leapMarks[i].visible = false;
  }

  // the first web ball or pin in flight within radius of pc, used up (an impact where it lands), or null.
  // A pin stuck in the scenery and a swatted Shot (the jelly's now) hit nothing. No allocation.
  takeShot(pc, radius) {
    for (const s of this.shots) {
      if (s.done || s.stuckT > 0 || s.back !== null || s.m.position.distanceTo(pc) >= radius + 0.005) continue;
      s.done = true;
      this.fx.impact(s.m.position, s.c, 0.02, 10);
      return s;
    }
    return null;
  }

  // every web ball or pin that reached the player this frame (a Jelly Mould's jellies take theirs: turrets.js shots)
  shotHits(pc, radius) {
    for (let s; (s = this.takeShot(pc, radius)); ) {
      bus.emit('damage_taken', { targetId: PLAYER, amount: s.dmg ?? 1, source: s.source, from: s.from, unit: s.unit, at: s.m.position });
      if (s.slow) {                                                      // webbed: stuck for a moment
        bus.emit('status_applied', { targetId: PLAYER, status: 'slow', duration: s.slow });
        this.fx.puff(s.m.position, 0xf4f2ee, 0.035, 0.6);
      }
    }
  }

  // swat (Badminton Racket): every bug Shot in flight within r of `at` (just the first with `one`) is knocked back
  // at the bug that fired it: gone from the air if nothing is near enough to take it. No allocation: this runs
  // for every one of your attacks each frame, but only while a Shot is out.
  swatShots(at, r, one = false) {
    const W = this.mods?.swat;
    if (!W || !this.shots.length) return;
    const r2 = r * r;
    for (const s of this.shots) {
      if (s.done || s.stuckT > 0 || s.back !== null || s.m.position.distanceToSquared(at) > r2) continue;
      let to = this.byId.get(s.from);
      if (!to || to.dead) {                              // its owner is gone: the nearest bug within 30 cm
        to = null;
        let best = LOOK.num('swat-spare-reach', 0.3);
        for (const n of this.list) {
          const d = this.center(n, S.o).distanceTo(s.m.position);
          if (!n.dead && !n.proxy?.immune && d < best) { to = n; best = d; }
        }
      }
      this.fx.impact(s.m.position, FRIENDLY(), 0.012, 5);
      sfx.racketSwat();
      if (to) {   // the racket flashes in facing where the Shot goes back (treasure-bursts.js), SWAT!, and a beat of hit-stop
        const dir = this.center(to, S.o).sub(s.m.position).normalize();
        bus.emit('shot_swatted', { pos: s.m.position.clone(), dir: dir.clone() });
        this.fx.number(s.m.position.clone().setY(s.m.position.y + 0.025), 'SWAT!', FRIENDLY_TEXT(), 14);
        juice.feel('hit');
        s.back = to.id; s.c = FRIENDLY(); s.dmg = 0; s.slow = 0; s.arc = 0;
        s.v.setLength(s.v.length() * LOOK.num('swat-speed', 1.5));
        s.t = LOOK.num('swat-life', 1.5);
        s.m.lookAt(this.center(to, S.o));                 // (a pin flies tip first)
      } else s.done = true;
      if (one) return;
    }
  }

  // a swatted Shot: homes on its target at its new speed, and hits it for `back` x Attack damage as a plain hit
  flyBack(s, dt) {
    const n = this.byId.get(s.back), W = this.mods?.swat;
    if (!n || n.dead || !W || s.t <= 0) { this.fx.impact(s.m.position, s.c, 0.012, 5); s.done = true; return; }
    const speed = s.v.length(), to = S.ray.copy(this.center(n, S.o)).sub(s.m.position), d = to.length(), step = speed * dt;
    if (d <= (n.hitR || n.r) + step) {
      s.done = true;
      this.fx.impact(S.o, s.c, n.r * 0.6, 8);
      sfx.thwock();
      juice.feel('hit-big');   // its own Shot, back in its face
      bus.emit('damage_taken', { targetId: n.id, amount: (this.power ?? 1) * W.back, color: '#' + s.c.getHexString(), source: 'swat' });
      return;
    }
    s.v.copy(to).multiplyScalar(speed / d);
    s.m.position.addScaledVector(s.v, dt);
    if (s.spin) s.m.rotateX(s.spin * dt);
    if (s.roll) turnShot(s, dt);
    const small = s.spin || s.roll;
    this.fx.glow.hold(s.m.position, s.c, small ? 0.04 : 0.05, 0.9);
    if ((s.trailT -= dt) <= 0) { s.trailT = 0.016; this.fx.glow.emit(s.m.position, s.c, small ? 0.025 : 0.03, 0.006, 0.22, 0.8); }
  }

  updateShots(dt) {
    for (const s of this.shots) {
      if (s.done) { this.scene.remove(s.m); this.projectiles.release(s.pooled); continue; }   // (popped by a swat, or hit the jelly: let go of it now)
      if (s.stuckT > 0) {                                // a pin stuck in the scenery, harmless, until it goes
        if ((s.stuckT -= dt) <= 0) { s.done = true; this.scene.remove(s.m); this.projectiles.release(s.pooled); }
        else this.fx.glow.hold(s.m.position, s.c, 0.03, 0.5 * Math.min(1, s.stuckT));   // a missed pin glows where it stuck, then fades
        continue;
      }
      s.t -= dt;
      if (s.back !== null) {                             // swatted (Badminton Racket): on its way back
        this.flyBack(s, dt);
        if (s.done) { this.scene.remove(s.m); this.projectiles.release(s.pooled); }
        continue;
      }
      const step = s.v.length() * dt;
      const wall = this.world.cast(s.m.position, S.ray.copy(s.v).normalize(), step + 0.004 + (s.roll ? s.r * 1.28 : 0));   // (a pin's tip is out in front)
      if (wall) {
        this.fx.impact(s.roll ? wall.point : s.m.position, s.c, 0.012, 6);   // scorches (or pings off) the wall
        if (s.roll) { s.stuckT = LOOK.num('pin-stuck', 2); s.m.position.copy(wall.point).addScaledVector(S.ray, -s.r * s.sink); sfx[s.stick](); continue; }   // the needle sinks in (a leaf, its edge)
        s.done = true;
      }
      if (s.arc) s.v.y -= s.arc * dt;                    // a lobbed web ball falls
      s.m.position.addScaledVector(s.v, dt);
      if (s.spin) s.m.rotateX(s.spin * dt);              // web balls roll
      if (s.roll) turnShot(s, dt);
      // a halo and a glowing trail, in the shooter's colour
      const small = s.spin || s.roll;
      this.fx.glow.hold(s.m.position, s.c, s.roll ? 0.065 : small ? 0.04 : 0.05, 0.9);
      if ((s.trailT -= dt) <= 0) { s.trailT = 0.016; this.fx.glow.emit(s.m.position, s.c, s.roll ? 0.04 : small ? 0.025 : 0.03, 0.006, s.roll ? 0.35 : 0.22, 0.8); }
      if (s.t <= 0) s.done = true;
      if (s.done) { this.scene.remove(s.m); this.projectiles.release(s.pooled); }
    }
    this.shots = this.shots.filter((s) => !s.done);
  }

  // an Elite's or boss's mini-stun, and the rest after it. 0.02 left is over: a Lightning Jelly's steady beat, 0.455 s, can come 0.017 s early at 30 frames a second
  miniStun(e) { e.stunT = LOOK.num('boss-stun', 0.1); e.stunRest = e.stunT + LOOK.num('boss-stun-gap', 0.35); e.stunWait = false; }
  // How fast an Elite's or boss's own clock runs this frame: 0 in a mini-stun, 1 - (--boss-chill) chilled, else 1.
  // Its owner multiplies the dt it gives that proxy by this, so a Warning and the hit it ends stay in step.
  timeScale(proxy) {
    const e = proxy?.entry;
    return !e || e.dead ? 1 : e.stunT > 0 ? 0 : e.slowT > 0 ? 1 - LOOK.num('boss-chill', 0.1) : 1;
  }

  // player: { position, radius, height }
  // decoys: what ordinary bugs can go for instead of you, each { position, center, range }; one that `takes`
  // (a Jelly Mould's jelly, src/turrets.js) is real: a bug nearer it than you aims its hits at it, and they land on it
  update(dt, player, t, decoys = []) {
    this.frame++;
    this.now = t;
    if (this.passes.length) this.deliverPasses();
    this.playerRadius = player.radius;
    this.player = player;
    this.nav?.update(dt, player.position);   // the floor map floods from the jelly's square when it changes (bug-nav.js)
    const pace = this.pace ?? 1;   // bug-speed (treasures): every bug's speed
    // Snail Shell: one shared timer; when it fires, the walking bugs this frame each leave a bead (at most `slime-motes` of them)
    let slime = 0;
    if (pace < 0.99 && !this.fx?.low() && !juice.calm && !this.fx?.reducedMotion?.matches && (this._slimeT = (this._slimeT ?? 0) - dt) <= 0) { this._slimeT = LOOK.num('slime-mote-gap', 0.5); slime = LOOK.num('slime-motes', 6); }
    const pc = this._o.copy(player.position).setY(player.position.y + player.height * 0.5);
    const list = this.list;

    const up = !!this.nav?.job?.up;   // the jelly stepped up onto furniture: the floor bugs lose it for a moment too
    if (up && !this.wasUp) this.lostT = Math.max(this.lostT, CONTENT.waves?.loseTrack || 0);
    this.wasUp = up;
    this.lostT = Math.max(0, this.lostT - dt);
    const cam = this.fx?.camera, view = S.view, animFar = LOOK.num('bug-anim-far', 1.5);
    if (cam) view.setFromProjectionMatrix(S.viewProj.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    beginFrame();
    const calm = juice.calm || !!this.fx?.reducedMotion?.matches;
    const gap = CONTENT.waves.attackGap ?? 0;
    const seenWant = this.seenWant; this.seenWant = false;   // a bug on screen was held by the attack gap last frame
    for (const e of list) {
      if (e.proxy) {   // an Elite's or boss's clocks (timeScale)
        if (e.stunWait && !(e.stunRest > 0.02)) this.miniStun(e);
        e.slowT = Math.max(0, (e.slowT || 0) - dt); e.chillT = Math.max(0, (e.chillT || 0) - dt); e.stunT = Math.max(0, (e.stunT || 0) - dt); e.stunRest = Math.max(0, (e.stunRest || 0) - dt);
        this.markProxy(e);
        continue;
      }
      if (e.dead) continue;
      if (this.asleep) { this.doze(e, dt, calm); continue; }
      e.spawnT = Math.min(1, e.spawnT + dt * 4);
      if (e.blockT > 0) e.blockT -= dt;
      e.slowT = Math.max(0, e.slowT - dt);
      e.wadeT = Math.max(0, (e.wadeT || 0) - dt);
      e.chillT = Math.max(0, (e.chillT || 0) - dt);
      e.freezeT = Math.max(0, (e.freezeT || 0) - dt);
      this.markLook(e, dt);
      e.stunT = Math.max(0, (e.stunT || 0) - dt);                    // lightning
      e.trapT = Math.max(0, (e.trapT || 0) - dt);
      if (e.entryDuration) {
        e.entryK = calm ? 0 : THREE.MathUtils.smoothstep(e.noticeT / e.entryDuration, 0, 1);
        if (!(e.noticeT > 0)) e.entryDuration = 0;
      }
      if (e.noticeT > 0) e.noticeT -= dt;   // a bug just out stands head up (waves.kdl notice): no walking, no attack starts
      const slow = (e.freezeT > 0 || e.stunT > 0 || e.trapT > 0 || e.noticeT > 0 ? 0 : Math.min(e.slowT > 0 ? 0.55 : e.wadeT > 0 ? 1 - e.wadeK : 1, e.crust ? 1 - e.crust.slow : 1)) * pace;
      let lure = null;
      if (decoys.length && !e.elite && e.state !== 'hold') {
        const at = this.center(e, tmp), you = at.distanceToSquared(pc);
        let best = Infinity;
        for (const d of decoys) {
          const q = d && at.distanceToSquared(d.center);
          if (d && q <= d.range ** 2 && q < best && !(d.takes && q >= you)) { best = q; lure = d; }
        }
      }
      if (e.drawn) lure = e.drawn;            // drawn to one place whatever is nearer (the Underbell's sleepers): a decoy of its own
      const aim = lure ? lure.center : pc;
      const toP = this._d.copy(aim).sub(this.center(e, tmp));
      const dist = toP.length();
      const near = dist < 1.4;

      // its behaviour words (content/enemies.kdl, src/words.js), in the order it lists them
      const c = this._c;
      // the attack gap (content/waves.kdl attack-gap): no attack starts within `gap` s of another bug's; a bug off screen also waits while one on screen does, so the seen one goes first
      const gapped = !e.elite && gap > 0 && ((t - this.gapAt < gap && this.gapBy !== e.id) || (seenWant && !(cam && view.intersectsSphere(S.sphere.set(e.pos, e.r * 2)))));
      c.dt = dt; c.t = t; c.beat = this.beat ?? t * 2; c.spb = 60 / (this.bpm || 120); c.wait = c.gapped = gapped; c.start = c.want = false; c.pc = aim; c.foot.copy(lure ? lure.position : player.position); c.slow = slow; c.dist = dist; c.near = near; c.toP = toP;
      const real = lure?.takes ? lure : null;   // its hits check against that jelly, and run.js hands them to it (striking)
      c.realPc = real ? real.center : pc; c.realFoot = real ? real.position : player.position;
      c.lured = !!lure;   // going for a decoy (a Jelly Mould's jelly too), not you: straight at it, no floor map, no lead, no climbing
      c.flatDir.copy(toP).setY(0);
      c.flat = c.flatDir.length();
      c.flatDir.normalize();
      c.speed = 0;
      c.dir.set(0, 0, 0);
      if (e.noticeT > 0) c.wait = true;
      this.striking = real;
      if (!e.hold) for (const w of e.T.words) w.tick?.(e, c, this);
      this.striking = null;
      if (c.start && !e.elite) { this.gapAt = t; this.gapBy = e.id; }
      if (c.want && cam && view.intersectsSphere(S.sphere.set(e.pos, e.r * 2))) this.seenWant = true;
      const unseen = dist > animFar || (cam && !view.intersectsSphere(S.sphere.set(e.pos, e.r * 2)));
      if (!e.T.fly && !e.elite && e.state === 'approach' && (!e.atk || e.atk.phase === 'idle')) {
        if (e.startleT > 0) { e.startleT -= dt; c.dir.copy(e.startleDir); c.speed = LOOK.num('bug-startle-speed', 0.3) * slow; }   // a neighbour just died: step aside
        else if (this.lostT > 0 && !e.hold && !lure) {                                                                              // it lost you: mill about
          const a = e.phase * 3 + t * LOOK.num('bug-wander-turn', 0.8);
          c.dir.set(Math.sin(a), 0, Math.cos(a)); c.speed = LOOK.num('bug-wander-speed', 0.12) * slow;
        }
      }
      if (!e.T.fly) {                        // ground bugs walk where their words point, with collision
        e.vel.x += (c.dir.x * c.speed - e.vel.x) * (1 - Math.exp(-8 * dt));
        e.vel.z += (c.dir.z * c.speed - e.vel.z) * (1 - Math.exp(-8 * dt));
        // a far bug that's only walking sweeps on alternate frames, with both frames' time (the sweep takes any length, so walls still hold).
        // By distance only, never by what the camera sees: a replayed fight (tests/balance) must move the same whatever the view
        e.moveDt = (e.moveDt || 0) + dt;
        const lazy = dist > animFar && !e.elite && e.state === 'approach' && e.grounded && !e.airborne && (!e.atk || e.atk.phase === 'idle') && dist > e.T.reach + 0.25;
        e.moveOdd = !e.moveOdd;   // (its own count, from its spawn: a replayed fight sweeps on the same frames)
        if (!lazy || e.moveOdd) { this.moveGround(e, e.moveDt, near); e.moveDt = 0; }
      }
      for (const z of this.keepOut) {      // a safe glow (night-light safe=#true): ordinary bugs stop at its edge
        const dx = e.pos.x - z.x, dz = e.pos.z - z.z, d = Math.hypot(dx, dz), r = z.r + e.r;
        if (d < r && d > 1e-6 && (Math.abs(e.pos.y - z.y) < 0.15 || onPool(z.pool, e.pos, e.r, 0.15))) this.move(e, S.step.set(dx / d * (r - d), 0, dz / d * (r - d)));
      }
      // look at the player, pop when hit, grow in when spawned
      // turn smoothly toward the player (snapping every frame made them twitch up close)
      if (dist > e.r * 0.5 && !e.faceLock) {
        // a walking ground bug faces where it is going; it faces you when in reach, mid-attack, backing off or nearly still
        const vx = e.vel.x, vz = e.vel.z, sp2 = vx * vx + vz * vz, ax = aim.x - e.pos.x, az = aim.z - e.pos.z;
        const walk = !e.T.fly && !e.elite && e.state === 'approach' && (!e.atk || e.atk.phase === 'idle') && dist - this.playerRadius - e.r > e.T.reach + LOOK.num('bug-face-reach', 0.05)
          && sp2 > LOOK.num('bug-face-min-speed', 0.03) ** 2 && !e.backing;
        if (slime > 0 && walk) { slime--; this.fx.glow.emit(S.spot.set(e.pos.x - vx * 0.05, e.pos.y + e.r * 0.25, e.pos.z - vz * 0.05), SLIME, e.r * LOOK.num('slime-mote-size', 0.5), e.r * 0.2, LOOK.num('slime-mote-life', 0.9), 0.7, S.want.set(0, 0.004, 0), 0.02); }
        const toJelly = Math.atan2(ax, az);
        if (e.lookAt) e.look = Math.atan2(Math.sin(toJelly - e.root.rotation.y), Math.cos(toJelly - e.root.rotation.y));   // which way the jelly lies from where it faces, for a model that turns its head to it (it sets lookAt, critters.js)
        let d = (walk ? Math.atan2(vx, vz) : toJelly) - e.root.rotation.y;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        e.root.rotation.y += THREE.MathUtils.clamp(d * (1 - Math.exp(-10 * dt)), -6 * dt, 6 * dt);
      }
      if (this.crawl && !e.T.fly && !e.climb && !(e.climbK > 0)) this.crawl.lean(e, dt);   // open hills: flat to the slope
      if (e.climbK > 0 || e.climb) {   // the climbs word: body flat to the side it climbs, nose up
        if (!e.climb) e.climbK = Math.max(0, e.climbK - dt * 6);
        e.root.rotation.order = 'YXZ';
        e.root.rotation.x = (e.climbDown ? 1 : -1) * Math.PI / 2 * THREE.MathUtils.smoothstep(e.climbK, 0, 1);   // nose up a side it climbs, nose down a wall it came down
        if (!e.climbK) { e.root.rotation.x = 0; e.root.rotation.order = 'XYZ'; }
      }
      if (e.T.headUp) {   // head-up word: the nose lifts while it notices you, then eases down (Reduce effects: no tilt)
        e.headK = (e.headK || 0) + ((e.noticeT > 0 && !calm ? 1 : 0) - (e.headK || 0)) * (1 - Math.exp(-12 * dt));
        e.mesh.rotation.x = e.headK < 0.002 ? 0 : -e.T.headUp * e.headK;
      }
      e.pop = Math.max(0, e.pop - dt * 6);
      // white hit flash: swap every mesh to a flat white for a moment
      if (e.flashCd > 0) e.flashCd -= dt;
      if (e.flashT > 0 || e.flashing) {
        e.flashT = Math.max(0, (e.flashT || 0) - dt);
        const on = e.flashT > 0;
        if (on !== !!e.flashing) {
          e.flashing = on;
          e.mesh.traverse((o) => { if (!o.isMesh) return; if (on) { o.userData.mat = o.material; o.material = FLASH; } else if (o.userData.mat) o.material = o.userData.mat; });
        }
      }
      let sc = e.baseScale * (e.hatchYaw != null ? 1 : e.spawnT) * (1 + e.pop * 0.35);
      if (e.state === 'windup' && !e.atk) sc *= 1 + Math.sin(t * 60) * 0.08;   // (a bug with an attack-motion shows its build-up in its pose)
      if (e.beatPulse > 0) sc *= 1 + LOOK.num('bug-beat-pulse', 0.12) * e.beatPulse * e.beatPulse;   // on-beat: a pump on every beat
      e.mesh.scale.setScalar(sc);
      e.face.scale.setScalar(sc);
      if (e.recoil > 0) {                    // its hit landed (landed): a quick squash with the blow
        e.recoil = Math.max(0, e.recoil - dt * 5);
        const q = e.recoil * e.recoil;
        e.mesh.scale.y *= 1 - 0.28 * q; e.mesh.scale.x *= 1 + 0.14 * q; e.mesh.scale.z *= 1 + 0.14 * q;
      }
      if (e.swingT > 0 || e.swung) {         // a Newton's Cradle ball knocked it (deliverPasses): the body swings away and back
        e.swingT = Math.max(0, (e.swingT || 0) - dt * LOOK.num('cradle-swing-speed', 4));
        const n = Math.hypot(e.swingX, e.swingZ) || 1, k = calm ? 0 : Math.sin(e.swingT * Math.PI) * e.r * LOOK.num('cradle-swing', 0.5) / n;
        const a = -e.root.rotation.y, x = e.swingX * k, z = e.swingZ * k, lx = x * Math.cos(a) + z * Math.sin(a), lz = -x * Math.sin(a) + z * Math.cos(a);
        const o = e.swung ||= { x: 0, z: 0 };
        e.mesh.position.x += lx - o.x; e.mesh.position.z += lz - o.z; o.x = lx; o.z = lz;
        if (e.swingT === 0) e.swung = null;
      }
      if (e.squashT > 0) {                   // stomped: squashed flat, springing back
        e.squashT = Math.max(0, e.squashT - dt);
        const q = (e.squashT / e.squashFor) ** 2, k = LOOK.num('stomp-squash', 0.55) * q;
        e.mesh.scale.y *= 1 - k; e.mesh.scale.x *= 1 + k * 0.5; e.mesh.scale.z *= 1 + k * 0.5;
      }
      if (e.elite || e.big) { const h = e._halo !== undefined ? e._halo : (e._halo = e.root.getObjectByName('halo') || null); if (h) h.rotation.z += dt * 3; }
      if (e.recT > 0 && !e.dead && !e.proxy) {   // physical backward recoil slide from firing a projectile
        const rk = e.recT / e.recMax;
        e.recT = Math.max(0, e.recT - dt);
        const step = rk * rk * dt, C = this.nav?.climb;
        if (C && e.grounded && C.onTop(e.pos.x, e.pos.y, e.pos.z)) {   // up on furniture: the slide stops at the edge, never off it
          const v = Math.hypot(e.recVx, e.recVz) || 1, a = e.r + 0.02;
          if (!C.onTop(e.pos.x + e.recVx / v * a, e.pos.y, e.pos.z + e.recVz / v * a)) e.recT = 0;
        }
        if (e.up?.y < 0.8) e.recT = 0;   // climbing a face, it holds on: its own shots never push it back down
        if (e.recT > 0) this.move(e, S.ray.set(e.recVx * step, 0, e.recVz * step), 1, true);
        e.root.position.copy(e.pos);
      }
      if (e.anim) {   // a far or off-screen bug's legs move at half rate (on alternate frames, with both frames' time): nobody sees it, a crowd costs less
        e.animDt = (e.animDt || 0) + dt;
        e.unseen = unseen;
        const w0 = WORK.n;
        if (e.atk) attackClock(e, slow > 0 ? dt : 0, unseen ? null : this.fx, calm, dist / e.r);   // every frame: its pose is a function of this clock
        if (!unseen || (this.frame + e.id) % 2 === 0) { e.anim(e.animDt, e, calm); e.animDt = 0; }
        if (WORK.n - w0 > WORK.most) WORK.most = WORK.n - w0;
      }
      else if (e.T.fly) e.mesh.rotation.x += dt * 2;
      else if (e.T.rolls) e.mesh.rotation.x += Math.hypot(e.vel.x, e.vel.z) * dt / e.r;
    }

    // keep them from stacking into one blob: accumulate separation forces first so each bug calls sweepSphere at most once
    let anySep = false;
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (a.dead || a.proxy || a.under) continue;   // (a mound under the floor is nobody's to shove: it must stay on its Warning)
      for (let j = i + 1; j < list.length; j++) {
        const b = list[j];
        if (b.dead || b.proxy || b.under) continue;
        const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z;
        const min = (a.r + b.r) * 1.05;
        const dy = a.pos.y - b.pos.y, d2 = dx * dx + dz * dz + (this.crawl ? dy * dy : 0);   // (on open hills one above the other on a cliff isn't touching)
        if (d2 >= min * min || d2 < 1e-10 || Math.abs(dy) > min) continue;
        const d = Math.sqrt(d2), push = (min - d) * 0.5 / d;
        a._sepX = (a._sepX || 0) - dx * push; a._sepZ = (a._sepZ || 0) - dz * push;
        b._sepX = (b._sepX || 0) + dx * push; b._sepZ = (b._sepZ || 0) + dz * push;
        anySep = true;
      }
    }
    if (anySep) {
      for (let i = 0; i < list.length; i++) {
        const e = list[i];
        if (e._sepX || e._sepZ) {
          if (!e.climb) this.move(e, S.separate.set(e._sepX, 0, e._sepZ));   // (a bug on a side isn't shoved off it by the crowd)
          e._sepX = e._sepZ = 0;
        }
      }
    }

    this.updateShots(dt);
    this.updateSparkShots(dt);
    this.glowPools.update(dt, player, t);
    this.gasBells.update(dt, player, t);
    this.boilShots.update(dt, player, t, this.list, this.boilTail);
    this.sandDevils.update(dt, player);
    this.lightStrings.update(dt, player);
    this.prismBalls.update(dt, player, this.beat ?? t * 2);
    this.snapBubbles.update(dt, player, t);
    this.drawSparkBalls();
    this.drawLeaps(t);
    this.drawPokes(t);
    this.drawCharges(t);
    this.drawCages(t);
    this.updateWhirls(dt);
    this.drawParasites(t);
    this.drawBurrows(t, dt);
    this.updateMissiles(dt, pc, player.radius || 0.03);
    this.drawLocks(t);
    if (this.frame % 30 === 0) this.list = list.filter((e) => { if (e.dead && e.proxy) this.markProxy(e); return !e.dead; });
  }

  // Only the scenery collision world is queried, never other enemies.
  // pushHits (pushed-hits, Bowling): the pushed bug hits every other bug it slides into for that much
  push(e, direction, distance, collisionDamage = 0, pushHits = 0) {
    if (!(collisionDamage > 0)) { this.move(e, direction, distance); return; }
    const dir = S.windDir.copy(direction).setY(0).normalize(), center = this.center(e, S.windCenter), across = S.windAcross.set(-dir.z, 0, dir.x);
    let travel = distance, contact = false;
    for (const [side, height] of PUSH_RAYS) {
      const origin = S.windOrigin.copy(center).addScaledVector(across, side * e.r); origin.y += height * e.r;
      const hit = this.world.cast(origin, dir, distance + e.r);
      if (!hit || Math.abs(hit.normal.y) > 0.7 || Math.abs(hit.normal.dot(dir)) < 0.15) continue;
      const front = e.r * Math.sqrt(1 - side * side - height * height);
      const reach = Math.max(0, hit.distance - front - 0.001);
      if (reach <= travel) { travel = reach; S.windContact.copy(hit.point); contact = true; }
    }
    const from = S.windFrom.copy(e.pos);
    if (this.move(e, dir, travel, false)) {
      contact = Math.abs(S.moveHit.normal.y) <= 0.7 && Math.abs(S.moveHit.normal.dot(dir)) >= 0.15;
      if (contact) S.windContact.copy(S.moveHit.point);
    }
    if (!e.T.fly && from.distanceToSquared(e.pos) > 1e-6) this.fx.wind.skid(from, e.pos, e.pos.y, e.r);   // dust kicked up along its slide
    if (pushHits > 0) this.bowl(e, from, dir, pushHits);
    if (contact) {
      this.fx.impact(S.windContact, FRIENDLY(), e.r * 0.5, 7);
      this.fx.burst(S.windContact, ['#c2cbd1', '#edf9ff'], 5, e.r * 0.12, 0.09, e.pos.y);
      this.fx.wind.debris(S.windContact, S.windBack.copy(dir).negate(), 8, 0.35, e.pos.y);       // dust knocked off the wall, back out at you
      this.fx.splat(S.windFrom.copy(e.pos), SCUFF, e.r * 1.2, 'dust');                                    // a scuff where it hit
      sfx.windSlam(); juice.feel('impact');
      bus.emit('damage_taken', { targetId: e.id, amount: collisionDamage, color: '#d9f6ff', source: 'wind-collision', sound: 'wind-collision', feedback: { element: 'wind', slam: true, dir } });
    }
  }

  // Bowling: the bug `e` slid from `from` to where it is now; every other bug (not Elites or the boss) that slide went through takes `dmg`
  // and a little shove along it, and a dust puff marks each
  bowl(e, from, dir, dmg) {
    const ax = from.x, az = from.z, dx = e.pos.x - ax, dz = e.pos.z - az, len2 = dx * dx + dz * dz;
    for (const o of this.list) {
      if (o === e || o.dead || o.proxy) continue;
      const t = len2 > 1e-9 ? Math.max(0, Math.min(1, ((o.pos.x - ax) * dx + (o.pos.z - az) * dz) / len2)) : 0;
      if (Math.hypot(o.pos.x - ax - dx * t, o.pos.z - az - dz * t) >= e.r + o.r) continue;
      const at = this.center(o, S.windContact);
      this.fx.wind.streaks(at, dir, 4, 1.1, o.r * 3.5);
      this.fx.puff(at, 0xd8d0c2, o.r * 1.2, 0.3);
      bus.emit('damage_taken', { targetId: o.id, amount: dmg, color: '#d9f6ff', source: 'wind-bowl', feedback: { element: 'wind', dir: dir.clone() } });
      if (!o.dead && !o.T.fly) bus.emit('knockback', { targetId: o.id, dir: dir.clone(), force: 0.015 });
    }
  }

  // The one movement path for bodies: walk, retreat, flight, leaps, separation and shove.
  // Scene rays remain for aiming and floor lookups; a moving body sweeps its full radius.
  // On open hills (bug-crawl.js) a bug's way follows the surface and only walls stop it (a dive, slide = false, still ends at the ground); `walk`: it is walking there, not shoved
  move(e, delta, scale = 1, slide = true, walk = false) {
    if (e.dead || e.proxy || (e.T.rooted && (delta.x || delta.z || delta.y > 0))) return false;
    const remaining = S.moveDelta.copy(delta).multiplyScalar(scale), radius = e.hitR || e.r, crawl = e.T.fly && !slide ? null : this.crawl, held = crawl?.begin(e, remaining, walk);
    let blocked = false;
    for (let i = 0; i < 4; i++) {
      const len = remaining.length();
      if (len < 1e-8) break;
      const center = this.center(e, S.moveCenter);
      if (!this.world.sweepSphere(center, remaining, radius, S.moveHit, !!crawl)) { e.pos.add(remaining); break; }
      blocked = true;
      const fraction = Math.max(0, S.moveHit.distance - 0.0001) / len;
      e.pos.addScaledVector(remaining, fraction);
      if (S.moveHit.normal.y > 0.5 && remaining.y < 0) { e.grounded = true; e.vy = 0; }
      const into = e.vel.dot(S.moveHit.normal);
      if (into < 0) e.vel.addScaledVector(S.moveHit.normal, -into);
      if (!slide) break;
      remaining.multiplyScalar(1 - fraction);
      const inward = remaining.dot(S.moveHit.normal);
      if (inward < 0) remaining.addScaledVector(S.moveHit.normal, -inward);
    }
    crawl?.end(e, held);
    return blocked;
  }

  moveTo(e, target) { return this.move(e, S.moveTo.subVectors(target, e.pos)); }

  // The climbs word: a bug goes up the side ahead of it (dir, flat) onto the top at (x, top, z). It
  // holds against the side (the face found by a cast) and turns to it; letGo ends the climb, on top or falling
  startClimb(e, dir, top, x, z) {
    const from = S.o.copy(e.pos).setY(e.pos.y + e.r * 0.5), hit = this.world.cast(from, dir, 0.1);
    if (hit) { e.pos.x = hit.point.x - dir.x * e.r * 0.4; e.pos.z = hit.point.z - dir.z * e.r * 0.4; }
    e.climb = { x: e.pos.x, z: e.pos.z, dx: dir.x, dz: dir.z, top, tx: x, tz: z, up: true };
    e.climbDown = false; e.climbK = e.climbK || 0;
    e.faceLock = true; e.root.rotation.y = Math.atan2(dir.x, dir.z);
    e.vel.x = e.vel.z = 0; e.vy = 0;
  }
  // A wall arrival (run.js arriveFrom): the bug clings head-down to the wall face W (x, z where, dx, dz toward the wall, floor) where it spawned and the climbs word walks it down
  startDescent(e, W) {
    e.climb = { x: W.x, z: W.z, dx: W.dx, dz: W.dz, down: true, floor: W.floor };
    e.climbDown = true; e.climbK = 1; e.grounded = false;
    e.faceLock = true; e.root.rotation.y = Math.atan2(-W.dx, -W.dz);   // facing into the room, its back to the wall
    e.vel.x = e.vel.z = 0; e.vy = 0;
  }
  // A thread arrival (run.js arriveFrom): the bug hangs in the air above its floor spot on a silk thread (one thin box up to out of view) and the climbs word lowers it to `floor`
  startDrop(e, floor) {
    e.climb = { x: e.pos.x, z: e.pos.z, dx: 0, dz: 0, drop: true, floor };
    e.climbDown = false; e.climbK = 0; e.grounded = false;
    e.faceLock = true;
    e.vel.x = e.vel.z = 0; e.vy = 0;
    const th = new THREE.Mesh((_thread.geo ||= new THREE.BoxGeometry(0.0025, 1, 0.0025)), (_thread.mat ||= new THREE.MeshBasicMaterial({ color: LOOK.color('spider-silk', '#e8e4f0') })));
    th.frustumCulled = false; th.userData.silk = true;
    const k = 1 / (e.root.scale.y || 1);
    th.scale.y = LOOK.num('spider-drop-height', 0.7) * 2 * k; th.position.y = th.scale.y / 2 + e.r * k;   // twice the drop: it reaches up past the top of the view
    e.root.add(th); e.thread = th;
  }
  letGo(e, onTop = false) {
    if (e.thread) { e.root.remove(e.thread); e.thread = null; }
    const climbedUp = e.climb?.top != null;
    e.climb = null; e.faceLock = false; e.grounded = onTop; e.vy = 0;
    if (!onTop) { e.vel.x = e.vel.z = 0; return; }   // falls straight down off the side
    if (!climbedUp) return;
    // over the edge onto a top: rest the body on what's under it. On a rounded edge (a draped blanket) the square's
    // floor is lower than the top beside it, and a body set down there would sit inside it and never walk on
    const c = this.center(e, S.o), r = e.hitR || e.r;
    c.y += r;
    if (this.world.sweepSphere(c, S.ray.set(0, -2 * r, 0), r, S.moveHit) && S.moveHit.distance > 1e-4) e.pos.y = Math.max(e.pos.y, c.y - S.moveHit.distance - r);
  }

  moveGround(e, dt, near) {
    if (e.grounded) e.thrown = false;     // (it came down)
    if (e.airborne || e.climb) return;    // mid-leap: the leap word flies it; climbing: the climbs word moves it
    const blocked = this.move(e, S.step.set(e.vel.x * dt, 0, e.vel.z * dt), 1, true, true);
    if (blocked && e.state === 'dash') { e.state = 'rest'; e.stateT = 0.6; }
    if (this.crawl && e.grounded) return;   // holding on
    // Gravity uses the same sweep, including for bugs outside the camera's nearby list.
    e.vy = Math.max(-1, e.vy - 1.0 * dt);
    e.grounded = false;
    this.move(e, DOWN, -e.vy * dt);
  }
}

const tmp = new THREE.Vector3();
const FOOTPRINT = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]];   // (player.js groundOffsets)
const PUSH_RAYS = [[0, 0], [0.7, 0], [-0.7, 0], [0, 0.5], [0, -0.5]];
// scratch vectors for the per-frame movement code (no garbage per enemy per frame)
const S = { step: new THREE.Vector3(), dir: new THREE.Vector3(), o: new THREE.Vector3(), away: new THREE.Vector3(), spot: new THREE.Vector3(), want: new THREE.Vector3(), up: new THREE.Vector3(0, 1, 0), ray: new THREE.Vector3(), windDir: new THREE.Vector3(), windCenter: new THREE.Vector3(), windAcross: new THREE.Vector3(), windOrigin: new THREE.Vector3(), windContact: new THREE.Vector3(), windFrom: new THREE.Vector3(), windBack: new THREE.Vector3(), separate: new THREE.Vector3(), hurt: new THREE.Vector3(), moveDelta: new THREE.Vector3(), moveCenter: new THREE.Vector3(), moveTo: new THREE.Vector3(), moveHit: { normal: new THREE.Vector3(), point: new THREE.Vector3(), distance: 0 }, view: new THREE.Frustum(), viewProj: new THREE.Matrix4(), sphere: new THREE.Sphere() };

// The mark's skull: white bone with dark eye sockets, nose and teeth, on a soft red glow
let _skull = null;
function skullTexture() {
  if (_skull) return _skull;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const glow = g.createRadialGradient(64, 62, 8, 64, 62, 62);
  glow.addColorStop(0, '#ff3a3aaa'); glow.addColorStop(1, '#ff3a3a00');
  g.fillStyle = glow; g.fillRect(0, 0, 128, 128);
  g.lineWidth = 6; g.strokeStyle = '#1a0a0e'; g.fillStyle = '#f4efe6';
  // cranium and jaw
  g.beginPath(); g.ellipse(64, 54, 36, 34, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath(); g.roundRect(42, 72, 44, 28, 8); g.fill(); g.stroke();
  g.beginPath(); g.ellipse(64, 60, 33, 30, 0, 0, Math.PI * 2); g.fill();      // join them without a line
  // eye sockets and nose
  g.fillStyle = '#1a0a0e';
  g.beginPath(); g.ellipse(50, 58, 10, 12, 0.15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(78, 58, 10, 12, -0.15, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.moveTo(64, 70); g.lineTo(58, 80); g.lineTo(70, 80); g.closePath(); g.fill();
  // teeth
  g.lineWidth = 3;
  for (const x of [52, 60, 68, 76]) { g.beginPath(); g.moveTo(x, 86); g.lineTo(x, 98); g.stroke(); }
  // a red glint in each socket
  g.fillStyle = '#ff4a4a';
  g.beginPath(); g.arc(52, 60, 3, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(76, 60, 3, 0, Math.PI * 2); g.fill();
  _skull = new THREE.CanvasTexture(c);
  _skull.colorSpace = THREE.SRGBColorSpace;
  return _skull;
}
