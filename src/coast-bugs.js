// The Morrowstrand's own bugs (content/worlds/wild.kdl, in="coast"): the sea firefly, the ribbon-winged lacewing and the mantis shrimp. Each
// takes the place of one of act 4's (Firefly, Monarch butterfly, Cicada), about as much of a threat as it was. Built as critters.js builds its
// own: { body, face, anim(dt, e) } in radius units, facing +z, posed by src/attack-motion.js. src/coast.js bugs() loads this file, which hands
// them to the enemies (NATIVES).
import * as THREE from 'three';
import { NATIVES } from './enemies.js';   // (before critters.js, which it loads)
import { LOOK } from './look.js';
import { hostile } from './vfx.js';
import { coil, eyes, restEyes, heavy, knobs, lockBeat, quiver, recoilBell, settle, snap, stretch } from './attack-motion.js';
import { spring } from './swim.js';
import { V, eyeGroup, mats, rodGeo, seeded, standOut, wingTexture } from './critters.js';
import { loft, segmentedAbdomen, taperedLimb, paintWithUV, sculpt } from './critter-kit.js';
import { TMP, ball, banded, calmFeelers, clearWing, feelers, hairs, merge, recolor, sheet, sixLegs, wingMat } from './native-kit.js';

const GEO = {}, MAT = {};
const { sin, cos, abs, min, max, hypot, PI } = Math, clamp = THREE.MathUtils.clamp, S = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;
// how fast it goes along its own nose and its own side
const own = (e, out) => { const v = e.vel, a = e.root?.rotation.y || 0; out.f = v ? v.x * sin(a) + v.z * cos(a) : 0; out.s = v ? v.x * cos(a) - v.z * sin(a) : 0; return out; };
const WAY = { f: 0, s: 0 };
// a limb that bends in a curve, through a few points
const curved = (pts, radii, hex, sides, n = 10) => { const c = new THREE.CatmullRomCurve3(pts); return taperedLimb(Array.from({ length: n + 1 }, (_, i) => c.getPoint(i / n)), Array.from({ length: n + 1 }, (_, i) => { const u = i / n * (radii.length - 1), k = min(radii.length - 2, u | 0); return mix(radii[k], radii[k + 1], u - k); }), hex, sides); };

// ------------------------------------------------------------------ sea firefly
// A sea firefly: a glass shell in two halves, hinged along its back, with a hooked beak, and everything it is made of showing through: a gut
// that burns, a dark heart, a fist of legs. It rows itself through the sea mist in jerks, on two feathered oars. Real ones are no bigger
// than a seed, and squirt light at what tries to eat them.
const VALVE = { x: 0.56, y: 0.8, z: 1.08 };
// the shell's outline at height y (-1..1): how far forward and back it goes, with the hooked beak and the notch under it
const beak = (y) => 1 + 0.3 * Math.exp(-(((y - 0.3) / 0.17) ** 2)) - 0.26 * Math.exp(-(((y + 0.02) / 0.12) ** 2));
function seafireflyParts() {
  const R = seeded(401), amber = '#c8602c', dark = '#2a0c10', pale = '#ffd8b0', flesh = '#8a2c34';
  const valve = (s) => {
    const g = new THREE.SphereGeometry(1, 26, 22, s > 0 ? PI / 2 : -PI / 2, PI);
    sculpt(g, (p) => { const q = p.z > 0 ? beak(p.y) : 1 + 0.1 * Math.exp(-(((p.y + 0.45) / 0.3) ** 2)); p.z *= q; p.x *= 1 + 0.05 * sin(p.y * 9 + p.z * 4) * sin(p.z * 11); p.x = p.x * VALVE.x + s * 0.012; p.y *= VALVE.y; p.z *= VALVE.z; });
    const at = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < at.count; i++) uv.setXY(i, 0.5 + at.getZ(i) / 3, 0.5 + at.getY(i) / 1.8);   // (its picture is laid on from the side)
    return g.translate(0, -VALVE.y * 0.86, 0);   // hinged along its back
  };
  // the thick lip each half shuts on, set with thorns that lean forward: solid, so the shell has an edge to be seen by
  const lip = (s) => {
    const pts = Array.from({ length: 49 }, (_, i) => { const a = 0.01 + (i / 48) * (2 * PI - 0.02), y = cos(a), z = sin(a); return V(s * 0.03, y * VALVE.y - VALVE.y * 0.86, z * VALVE.z * (z > 0 ? beak(y) : 1 + 0.1 * Math.exp(-(((y + 0.45) / 0.3) ** 2)))); });
    return merge([recolor(taperedLimb(pts, pts.map((q) => (q.z > 1.05 ? 0.055 : 0.042)), amber, 7), (q, c) => c.lerp(TMP.set(dark), S(q.z, 1.05, 1.3))),
      ...pts.flatMap((q, i) => {
        if (i % 3 || i < 5 || i > 43 || q.z > 1.12) return [];
        const out = V(0, q.y + VALVE.y * 0.86, q.z).normalize(), under = q.y < -0.85;
        return [recolor(curved([q, q.clone().addScaledVector(out, under ? 0.13 : 0.07).add(V(s * 0.03, 0, 0.02)), q.clone().addScaledVector(out, under ? 0.26 : 0.13).add(V(s * 0.05, 0, 0.1))], [0.04, 0.026, 0.002], dark, 5, 4), (v, c) => c.lerp(TMP.set(amber), 0.6 * (1 - S(v.distanceTo(q), 0, 0.09))))];
      })]);
  };
  const inner = merge([
    // the body hung in the shell: a dark lump of muscle, the head with its fringe, ribs of gut folded round the light
    ball(0, 0.08, 0.24, 0.3, 0.36, 0.36, flesh, 14), ball(0, 0.2, -0.1, 0.24, 0.28, 0.4, dark, 12), ball(0, -0.06, 0.6, 0.18, 0.2, 0.22, flesh, 12),
    ...Array.from({ length: 6 }, (_, i) => paintWithUV(new THREE.TorusGeometry(0.3 - abs(i - 2.5) * 0.03, 0.03, 6, 16).translate(0, -0.1, -0.1 - i * 0.12), i % 2 ? amber : dark)),
    ...[-1, 1].flatMap((s) => Array.from({ length: 5 }, (_, i) => taperedLimb([V(s * 0.08, -0.2, 0.5 - i * 0.12), V(s * 0.24, -0.46, 0.62 - i * 0.14), V(s * 0.16, -0.74 - 0.04 * (i % 2), 0.74 - i * 0.17)], [0.04, 0.032, 0.005], i % 2 ? pale : amber, 6))),   // its fist of legs
  ]);
  const eye = merge([-1, 1].map((s) => ball(s * 0.17, 0.16, 0.6, 0.13, 0.15, 0.15, '#12060a', 14)));
  const gut = sculpt(new THREE.SphereGeometry(1, 14, 12), (p) => { const n = 1 + 0.12 * sin(p.x * 6 + p.y * 5) * sin(p.z * 7); p.multiplyScalar(n); }).scale(0.21, 0.25, 0.36);
  // an oar: a thick muscled arm, then a feathered blade of long bristles
  const arm = (s) => merge([taperedLimb([V(0, 0, 0), V(s * 0.2, 0.08, 0.04), V(s * 0.5, 0.02, 0)], [0.11, 0.12, 0.06], flesh, 9), ball(s * 0.5, 0.02, 0, 0.07, 0.07, 0.07, dark, 9)]);
  const blade = (s) => merge([
    banded(taperedLimb(Array.from({ length: 8 }, (_, i) => V(abs(s) * i * 0.13, 0.03 * sin(i * 0.5), 0)), [0.06, 0.056, 0.05, 0.044, 0.037, 0.03, 0.02, 0.005], amber, 7), [[-1, amber], [0.24, dark], [0.36, amber], [0.5, dark], [0.62, amber]]).scale(1, 1, 1),
    ...Array.from({ length: 34 }, (_, i) => { const u = 0.12 + (i >> 1) * 0.046, q = i % 2 ? 1 : -1, l = 0.42 * sin(PI * min(1, u * 0.9 + 0.22)); return paintWithUV(rodGeo(V(u, 0, 0), V(u + l * 0.62, 0.02 * sin(i), q * l), 0.012, 0.0022, 3), pale); }),
  ]).applyMatrix4(new THREE.Matrix4().makeRotationZ(s < 0 ? PI : 0));   // (turned over, not mirrored)
  // the rake it kicks with: a plate with claws in pairs
  const rake = merge([loft([{ z: 0.1, rx: 0.1, ry: 0.08, color: dark }, { z: -0.1, rx: 0.13, ry: 0.09, color: flesh }, { z: -0.36, rx: 0.1, ry: 0.06, color: dark }], 10), ...[-1, 1].flatMap((s) => Array.from({ length: 6 }, (_, i) => taperedLimb([V(s * 0.07, 0, -0.02 - i * 0.065), V(s * 0.12, -0.1, -0.18 - i * 0.085), V(s * 0.09, -0.27 + i * 0.018, -0.26 - i * 0.11)], [0.034, 0.026, 0.002], i % 2 ? amber : dark, 5)))]);
  const skin = wingTexture(512, 384, (g, w, h) => {   // seen from the side: beak to the right
    const q = g.createRadialGradient(w * 0.48, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.36); q.addColorStop(0, 'rgba(255,176,110,.10)'); q.addColorStop(0.6, 'rgba(226,120,70,.24)'); q.addColorStop(1, 'rgba(122,34,34,.8)'); g.fillStyle = q; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i++) { g.strokeStyle = `rgba(90,20,24,${0.1 + i * 0.035})`; g.lineWidth = 2 + (i % 3); g.beginPath(); g.ellipse(w * 0.5, h * (0.42 + i * 0.008), w * (0.05 + i * 0.038), h * (0.05 + i * 0.05), 0, 0, 7); g.stroke(); }   // the years it has grown
    for (let i = 0; i < 520; i++) { const a = R() * 7, d = Math.sqrt(R()), x = w * (0.5 + 0.37 * d * cos(a)), y = h * (0.5 + 0.45 * d * sin(a)); g.fillStyle = d > 0.55 ? 'rgba(60,12,20,.4)' : 'rgba(255,214,170,.28)'; g.beginPath(); g.arc(x, y, 1.5 + 2.4 * R() * d, 0, 7); g.fill(); }
    for (let i = 0; i < 9; i++) { g.fillStyle = 'rgba(255,226,190,.6)'; g.beginPath(); g.ellipse(w * (0.55 + 0.035 * cos(i * 2.4)), h * (0.42 + 0.05 * sin(i * 2.4)), 7, 4, i, 0, 7); g.fill(); }   // where its muscle holds the shell shut
  });
  return { valves: [valve(-1), valve(1)], lips: [lip(-1), lip(1)], inner, eye, gut, arms: [arm(-1), arm(1)], blades: [blade(-1), blade(1)], rake, skin };
}
export function buildSeaFirefly() {
  const G = (GEO.seafirefly ||= seafireflyParts()), M = mats();
  if (!MAT.glass) {
    MAT.glass = clearWing(G.skin, 0.34); MAT.glass.side = THREE.FrontSide; MAT.glass.roughness = 0.12;
    MAT.gut = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }); MAT.gut.userData.perInstance = true;   // its light, a colour a bug (batch.js)
  }
  const outer = new THREE.Group(), body = new THREE.Group(), rake = new THREE.Group(); outer.add(body);
  body.add(new THREE.Mesh(G.inner, M.shell), rake);
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = eyeGroup(body, [eye]);
  const gut = new THREE.Mesh(G.gut, MAT.gut); gut.userData.color = new THREE.Color(); gut.position.set(0, -0.12, -0.36); gut.name = 'gut'; body.add(gut);
  const halves = [-1, 1].map((s, j) => { const h = new THREE.Group(); h.position.y = VALVE.y * 0.86; h.add(new THREE.Mesh(G.valves[j], MAT.glass), new THREE.Mesh(G.lips[j], M.shell)); h.name = 'shell'; body.add(h); return { h, s }; });
  const oars = [-1, 1].map((s, j) => { const root = new THREE.Group(), tip = new THREE.Group(); root.position.set(s * 0.24, 0.0, 0.84); tip.position.set(s * 0.5, 0.02, 0); root.add(new THREE.Mesh(G.arms[j], M.shell), tip); tip.add(new THREE.Mesh(G.blades[j], M.matte)); body.add(root); return { root, tip, s }; });
  rake.position.set(0, -0.46, -0.52); rake.add(new THREE.Mesh(G.rake, M.shell));
  const dim = new THREE.Color(LOOK.color('sea-firefly-dim', '#5a4408')), hot = new THREE.Color(), kick = { x: 0, v: 0 }, gape = { x: 0, v: 0 }, tilt = { x: 0, v: 0 }, bank = { x: 0, v: 0 };
  let t = 0, row = 0, go = 0;
  // its spit (attack-motion "throw"): the oars haul back and hold it dead still in the air, the shell creeps open on its hinge and the light in it
  // swells till it shows through everything; then the shell claps shut, the light is gone out of it, and it is shot backwards by its own spit,
  // rolling, oars flung forward, before they bite again
  const anim = (dt, e) => {
    t += dt; own(e, WAY);
    go += (min(1, hypot(WAY.f, WAY.s) * 3.5) - go) * (1 - Math.exp(-6 * dt));
    const A = e.atk, ph = A ? A.phase : 'idle', ek = e?.entryK || 0;
    let wind = 0, clap = 0, back = 0, rise = 0, lean = 0, roll = 0, len = 1, shake = 0, lit = 0.28 + 0.14 * sin(t * 2.1 + e.phase) , busy = 0, bell = 0;
    if (ph === 'build') { wind = coil(A.k, A.style.hold, A.style.over) * A.vary; busy = min(1, wind); shake = A.still ? 0 : quiver(A.k, A.t, e.phase) * A.quiet; lit = mix(lit, 1.25, S(A.k, 0.05, 0.85)); back = -0.2 * wind; rise = 0.12 * wind; lean = -0.32 * wind - (lockBeat(A) ? 0.12 : 0); }
    else if (ph === 'swing') { clap = snap(min(1, A.pt / A.style.strike), A.tier.over); wind = max(0, 1 - clap); busy = 1; lit = 1.5 - 0.9 * clap; back = -0.2 * wind + 0.2 * clap; lean = -0.32 + 0.62 * clap; len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * min(1, clap); }
    else if (ph === 'recoil') { const u = min(1, A.k / A.tier.end), q = settle(u, A.style.bounces, A.style.damp) * min(1, A.pt / 0.04); bell = recoilBell(u); clap = 1 - u; busy = max(0, 1 - 1.6 * u); lit = 0.1 + 0.18 * u; back = -0.62 * knobs().recoilKick * q; rise = 0.2 * bell; lean = -0.7 * q; roll = A.side * 0.55 * bell; len = 1 - A.tier.squash * bell; }
    // it rows: a hard stroke back, a slow feathered reach forward, and the whole of it goes by jerks
    row = (row + dt * (1.5 + 1.5 * go) * (1 - 0.85 * busy)) % 1;
    const stroke = row < 0.3 ? S(row, 0, 0.3) : 1 - S(row, 0.3, 1), pull = row < 0.3 ? sin(row / 0.3 * PI) : 0;
    for (const O of oars) {
      O.root.rotation.set(0, O.s * mix(mix(-0.75, 0.8, stroke), 1.25 - 2.2 * max(clap, bell), max(busy, bell)), O.s * (0.18 + 0.25 * sin(row * 2 * PI) * (1 - busy) + 0.35 * wind));
      O.tip.rotation.set(pull * 0.2 + (1 - stroke) * 1.2 * (1 - busy), O.s * (mix(-0.5, 0.55, stroke) * (1 - busy) + 0.5 * wind - 0.9 * bell), 0);
    }
    spring(gape, 0.1 + 0.05 * sin(t * 1.3 + e.phase) + 0.62 * wind - 0.1 * clap, ph === 'swing' ? 0.012 : 0.05, 2, dt);
    for (const H of halves) H.h.rotation.z = H.s * max(0, gape.x + 0.03 * shake);
    spring(kick, 0.35 + 0.5 * pull - 1.1 * wind + 1.5 * clap * (ph === 'swing' ? 1 : 0.4), 0.05, 1.8, dt); rake.rotation.x = kick.x;
    lit = clamp(lit, 0, 1.5) * (1 - 0.7 * ek); hot.copy(hostile('firefly')).multiplyScalar(LOOK.num('sea-firefly-glow', 1.9)); gut.userData.color.copy(dim).lerp(hot, min(1, lit)); gut.scale.setScalar(0.85 + 0.4 * lit + 0.04 * sin(t * 9));
    spring(tilt, clamp(WAY.f * 0.8, -0.35, 0.45) * (1 - busy) + 0.14 * pull * (1 - busy), 0.07, 1.8, dt); spring(bank, clamp(-WAY.s * 0.9, -0.5, 0.5) * (1 - busy), 0.09, 1.8, dt);
    body.position.set(shake * 0.03, sin(t * 2.2 + e.phase) * 0.08 * (1 - busy) + 0.1 * pull * (1 - busy) + rise, back + 0.12 * pull * (1 - busy));
    body.rotation.set(tilt.x + lean + shake * 0.04, shake * 0.05, bank.x + roll); stretch(body, len);
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = row = go = 0; for (const q of [kick, gape, tilt, bank]) q.x = q.v = 0; stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); for (const H of halves) H.h.rotation.z = 0; gut.scale.setScalar(1); restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, deathRig: { limbs: oars.map((O) => O.root), detach: [...halves.map((H) => ({ mesh: H.h, mode: 'flutter' })), rake], props: [{ mesh: gut, mode: 'flicker' }], eyes: face } };
}

// ------------------------------------------------------------------ ribbon-winged lacewing
// A ribbon-winged lacewing: sulphur and soot, a thin body on two broad glass wings, and for hind wings two streamers longer than all the rest
// of it, that go on moving after it has stopped. Its young wait under dunes with jaws like sickles, and this one has kept them.
const RIB = { n: 7, len: 0.6 };
const ribWide = (u) => 0.075 + 0.13 * Math.exp(-(((u - 0.62) / 0.1) ** 2)) + 0.2 * Math.exp(-(((u - 0.88) / 0.085) ** 2)) - 0.045 * S(u, 0.95, 1);   // a ribbon that swells twice into a spoon
function lacewingParts() {
  const R = seeded(433), sulphur = '#d8a020', soot = '#1c1008', straw = '#f8dc90', rust = '#8a3414';
  const body = merge([
    loft([{ z: -0.4, rx: 0.13, ry: 0.13, color: soot, ao: 0.7 }, { z: -0.28, y: 0.03, rx: 0.24, ry: 0.24, color: sulphur }, { z: -0.1, y: 0.05, rx: 0.2, ry: 0.21, color: soot, ao: 0.85 }, { z: 0.08, y: 0.07, rx: 0.28, ry: 0.28, color: sulphur }, { z: 0.28, y: 0.05, rx: 0.2, ry: 0.2, color: soot, ao: 0.8 }, { z: 0.4, y: 0.03, rx: 0.13, ry: 0.13, color: sulphur }, { z: 0.52, y: 0.02, rx: 0.11, ry: 0.11, color: soot, ao: 0.8 }], 16),
    ...hairs(R, V(0, 0.05, 0.05), V(0.24, 0.25, 0.34), 90, straw, 0.2, 0.013), ...hairs(R, V(0, 0.05, -0.02), V(0.22, 0.24, 0.3), 40, soot, 0.24, 0.012),
    // the head, drawn out into a long snout
    loft([{ z: 0.48, rx: 0.1, ry: 0.1, color: soot }, { z: 0.6, y: 0.03, rx: 0.2, ry: 0.17, color: sulphur }, { z: 0.72, y: 0.0, rx: 0.17, ry: 0.15, color: rust }, { z: 0.88, y: -0.06, rx: 0.09, ry: 0.09, color: sulphur }, { z: 1.06, y: -0.13, rx: 0.06, ry: 0.06, color: soot }], 14),
    paintWithUV(rodGeo(V(-0.05, 0.17, 0.55), V(-0.01, 0.12, 0.86), 0.03, 0.008, 5), soot), paintWithUV(rodGeo(V(0.05, 0.17, 0.55), V(0.01, 0.12, 0.86), 0.03, 0.008, 5), soot),
    ...hairs(R, V(0, 0.04, 0.62), V(0.15, 0.14, 0.12), 16, soot, 0.13, 0.01),
  ]);
  const eye = merge([-1, 1].map((s) => ball(s * 0.19, 0.06, 0.66, 0.115, 0.135, 0.13, '#5a0c18', 14)));
  const jaw = (s) => merge([recolor(curved([V(0, 0, -0.03), V(s * 0.15, 0.01, 0.12), V(s * 0.19, 0.0, 0.32), V(s * 0.1, -0.02, 0.5), V(-s * 0.05, -0.04, 0.58)], [0.055, 0.052, 0.042, 0.028, 0.003], rust, 8), (p, c) => c.lerp(TMP.set(soot), S(p.z, 0.22, 0.5))), ...[0.16, 0.28, 0.4].map((z, i) => paintWithUV(rodGeo(V(s * (0.17 - i * 0.02), 0, z), V(s * (0.05 - i * 0.02), -0.01, z + 0.06), 0.02, 0.002, 4), soot))]);
  const tail = merge([
    recolor(segmentedAbdomen({ z0: -1.32, z1: 0.06, y0: 0, y1: 0, rx: 0.155, ry: 0.15, rings: 9, groove: 0.16, color: sulphur, bandColor: soot, top: 1, bot: 0.95, radial: 14 }), (p, c) => { c.lerp(TMP.set(soot), 0.8 * (1 - S(abs(p.x), 0.015, 0.05)) * S(p.y, 0.05, 0.1)); }),
    ...[-1, 1].map((s) => taperedLimb([V(s * 0.03, 0, -1.28), V(s * 0.09, 0.03, -1.42), V(s * 0.03, 0.0, -1.54)], [0.034, 0.028, 0.003], rust, 6)), ...hairs(R, V(0, 0, -0.64), V(0.14, 0.13, 0.6), 34, straw, 0.12, 0.009),
  ]);
  const feeler = (s) => merge([curved([V(0, 0, 0), V(s * 0.12, 0.2, 0.26), V(s * 0.3, 0.3, 0.6), V(s * 0.48, 0.28, 0.92)], [0.022, 0.018, 0.015, 0.012], soot, 5), ball(s * 0.49, 0.28, 0.96, 0.035, 0.035, 0.07, rust, 8)]);
  const limb = (s, l) => merge([taperedLimb([V(0, 0, 0), V(s * 0.16, -0.08, 0.05), V(s * 0.26, -0.26 * l, 0.02), V(s * 0.2, -0.5 * l, -0.04), V(s * 0.26, -0.62 * l, 0.03)], [0.034, 0.03, 0.022, 0.015, 0.004], rust, 6), ...[0.3, 0.42].map((y) => paintWithUV(rodGeo(V(s * 0.22, -y * l, -0.01), V(s * 0.32, -y * l - 0.06, 0), 0.008, 0.0015, 3), soot))]);
  const shape = { len: 1.95, wide: [0.42, 0.3], nu: 24, nv: 7, lo: (u) => -0.04 - 0.36 * sin(PI * min(1, u * 0.8 + 0.1)) ** 0.9 + 0.3 * S(u, 0.86, 1), hi: (u) => 0.04 + 0.22 * sin(PI * min(1, u * 0.78 + 0.1)) ** 0.8 - 0.14 * S(u, 0.9, 1), lift: (u, w) => 0.07 * sin(u * PI) + 0.012 * sin(w * 30) };
  const wing = wingTexture(768, 288, (g, w, h) => {
    g.fillStyle = 'rgba(248,226,160,.42)'; g.fillRect(0, 0, w, h);
    // four soot bands that break up toward the back edge
    for (const [x, wide] of [[0.2, 0.045], [0.42, 0.06], [0.66, 0.065], [0.92, 0.09]]) { g.fillStyle = 'rgba(30,14,6,.93)'; g.beginPath(); for (let q = 0; q <= 24; q++) { const y = q / 24; g.lineTo(w * (x - wide * (0.6 + 0.5 * sin(y * 9 + x * 20)) - 0.05 * y), h * y); } for (let q = 24; q >= 0; q--) { const y = q / 24; g.lineTo(w * (x + wide * (0.65 + 0.45 * sin(y * 8 + x * 31)) - 0.05 * y), h * y); } g.fill(); }
    g.lineCap = 'round'; for (let i = 0; i < 11; i++) { g.strokeStyle = 'rgba(58,28,8,.85)'; g.lineWidth = i > 8 ? 8 : 3; const y = h * (0.03 + i * 0.094); g.beginPath(); g.moveTo(0, h * 0.55); g.bezierCurveTo(w * 0.2, mix(h * 0.55, y, 0.85), w * 0.5, y, w, mix(y, h * 0.5, 0.15)); g.stroke(); }
    g.strokeStyle = 'rgba(58,28,8,.6)'; g.lineWidth = 1.6; for (let i = 0; i < 230; i++) { const x = w * (0.1 + 0.88 * R()), y = h * R(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 5 - 10 * R(), y + h * 0.09); g.stroke(); }
  });
  // a streamer, in lengths that hinge on each other; one picture runs down all of them
  const strip = Array.from({ length: RIB.n }, (_, i) => { const a = i / RIB.n, at = (u) => a + u / RIB.n, g = sheet(1, { len: RIB.len, lo: (u) => -ribWide(at(u)), hi: (u) => ribWide(at(u)), wide: [0.3, 0.3], nu: 7, nv: 4, lift: (u, w) => -0.6 * w * w }); const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setX(k, at(uv.getX(k))); return g; });
  const ribbon = wingTexture(1024, 128, (g, w, h) => {
    g.fillStyle = '#e8c060'; g.fillRect(0, 0, w, h);
    for (let x = 0.07; x < 0.5; x += 0.085) { g.fillStyle = '#241206'; g.beginPath(); g.ellipse(w * x, h / 2, w * 0.022, h, 0.25, 0, 7); g.fill(); }
    for (const [x, q] of [[0.62, 0.05], [0.885, 0.07]]) { g.fillStyle = '#241206'; g.beginPath(); g.ellipse(w * x, h / 2, w * q, h * 0.36, 0, 0, 7); g.fill(); g.fillStyle = '#b8401c'; g.beginPath(); g.ellipse(w * x, h / 2, w * q * 0.62, h * 0.22, 0, 0, 7); g.fill(); g.fillStyle = '#f8e4a8'; g.beginPath(); g.ellipse(w * x, h / 2, w * q * 0.22, h * 0.09, 0, 0, 7); g.fill(); }   // an eye in each spoon
    g.strokeStyle = 'rgba(60,26,8,.75)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.5); g.stroke();
    g.lineWidth = 1.5; for (let i = 0; i < 260; i++) { const x = w * R(), s = R() < 0.5 ? -1 : 1; g.strokeStyle = 'rgba(80,36,10,.5)'; g.beginPath(); g.moveTo(x, h / 2); g.lineTo(x + 14, h / 2 + s * h * 0.38); g.stroke(); }
  });
  return { body, eye, jaws: [jaw(-1), jaw(1)], tail, feelL: feeler(-1), feelR: feeler(1), limbs: [-1, 1].map((s) => [0.8, 1, 1.15].map((l) => limb(s, l))), wings: [sheet(-1, shape), sheet(1, shape)], wing, strip, ribbon };
}
export function buildLacewing() {
  const G = (GEO.lacewing ||= lacewingParts()), M = mats();
  MAT.lacewing ||= clearWing(G.wing, 0.3); MAT.ribbon ||= wingMat(G.ribbon, 0.32);
  const outer = new THREE.Group(), body = new THREE.Group(), tail = new THREE.Group(), head = new THREE.Group(); outer.add(body);
  body.add(new THREE.Mesh(G.body, M.velvet), tail, head); tail.position.set(0, 0.02, -0.36); tail.add(new THREE.Mesh(G.tail, M.chitin));
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = eyeGroup(body, [eye]);
  const jaws = [-1, 1].map((s, j) => { const q = new THREE.Group(); q.position.set(s * 0.05, -0.12, 0.98); q.add(new THREE.Mesh(G.jaws[j], M.shell)); body.add(q); return { q, s }; });
  const ants = feelers(body, (s) => (s < 0 ? G.feelL : G.feelR), M.chitin, 0.07, 0.17, 0.66);
  const wings = [-1, 1].map((s, j) => { const beat = new THREE.Group(), turn = new THREE.Group(); beat.position.set(s * 0.16, 0.24, 0.12); beat.add(turn); turn.add(new THREE.Mesh(G.wings[j], MAT.lacewing)); body.add(beat); return { beat, turn, s }; });
  const legs = [-1, 1].flatMap((s, j) => [0, 1, 2].map((i) => { const q = new THREE.Group(); q.position.set(s * 0.13, -0.16, 0.2 - i * 0.2); q.add(new THREE.Mesh(G.limbs[j][i], M.chitin)); body.add(q); return { q, s, i, sp: { x: 0, v: 0 } }; }));
  const ribbons = [-1, 1].map((s) => {
    const root = new THREE.Group(), links = []; root.position.set(s * 0.13, 0.17, -0.14); body.add(root);
    let up = root; for (let i = 0; i < RIB.n; i++) { const q = new THREE.Group(); q.position.z = i ? -RIB.len : 0; q.add(new THREE.Mesh(G.strip[i], MAT.ribbon)); up.add(q); up = q; links.push({ q, sp: { x: 0, v: 0 } }); }
    return { root, links, s, yaw: { x: 0, v: 0 } };
  });
  const tip = { x: 0, v: 0 }, sway = { x: 0, v: 0 }, sag = { x: 0, v: 0 };
  let t = 0, beat = 0, whirl = 0;
  // its whirl (attack-motion "throw"): it stands up in the air, glass wings clapped over its back, jaws spread, and its streamers go round and
  // round under it, faster and tighter, winding the sand up; they stop, drawn in; then both crack forward like whips and it is thrown back by them
  const anim = (dt, e) => {
    t += dt; own(e, WAY);
    const A = e.atk, ph = A ? A.phase : 'idle', ek = e?.entryK || 0;
    let wind = 0, crack = 0, back = 0, rise = 0, lean = 0, roll = 0, len = 1, shake = 0, busy = 0, bell = 0;
    if (ph === 'build') { wind = coil(A.k, A.style.hold, A.style.over) * A.vary; busy = min(1, wind); shake = A.still ? 0 : quiver(A.k, A.t, e.phase) * A.quiet; back = -0.18 * wind; rise = 0.34 * wind; lean = -0.62 * wind - (lockBeat(A) ? 0.1 : 0); whirl += dt * (7 + 16 * A.k) * (A.still ? 0 : 1); }
    else if (ph === 'swing') { crack = snap(min(1, A.pt / A.style.strike), A.tier.over); wind = max(0, 1 - crack); busy = 1; back = -0.18 * wind + 0.25 * crack; rise = 0.34 * wind + 0.05; lean = -0.62 * wind + 0.5 * crack; len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * min(1, crack); }
    else if (ph === 'recoil') { const u = min(1, A.k / A.tier.end), q = settle(u, A.style.bounces, A.style.damp) * min(1, A.pt / 0.04); bell = recoilBell(u); crack = max(0, 1 - 2.2 * u); busy = crack; back = -0.5 * knobs().recoilKick * q; rise = 0.3 * bell; lean = -0.65 * q; roll = A.side * 0.4 * bell; len = 1 - A.tier.squash * bell; }
    beat += dt * (30 + 26 * wind + 14 * min(1, hypot(WAY.f, WAY.s) * 3));
    const flap = sin(beat);
    for (const W of wings) { W.beat.rotation.set(0.12 * cos(beat), 0, W.s * (0.16 + 0.58 * flap * (1 - 0.86 * wind) + 1.0 * wind - 0.75 * (ph === 'swing' ? crack : 0) + 0.6 * bell)); W.turn.rotation.y = -W.s * (1.32 + 0.2 * wind - 0.5 * bell - 0.6 * ek); }
    // the streamers: each length follows the one before it, late, so what the body did a moment ago runs down them
    const drag = clamp(WAY.f * 1.5, -0.4, 0.9);
    for (const B of ribbons) {
      spring(B.yaw, B.s * (0.2 + 0.05 * sin(t * 1.3)) * (1 - busy) + clamp(WAY.s * 0.8, -0.5, 0.5), 0.12, 1.6, dt);
      const w = whirl + (B.s > 0 ? PI : 0);
      B.root.rotation.set(mix(-0.55 + 0.4 * drag, -1.25 + 0.42 * sin(w), min(1, wind)) - 2.1 * crack, B.yaw.x + 0.5 * wind * cos(w), 0);
      B.links.forEach((L, i) => {
        const wave = sin(t * 3.1 - i * 0.75 + e.phase + B.s * 0.4) * (0.07 + 0.012 * i), hang = i < 3 ? -0.05 : 0.09;
        spring(L.sp, (hang + wave - 0.05 * flap) * (1 - busy) + wind * (0.36 + 0.05 * i) - crack * (0.1 + 0.03 * i) + bell * 0.3 * sin(i * 1.4), 0.05 + 0.022 * i, 1.7, dt); L.q.rotation.x = L.sp.x;
      });
    }
    spring(tip, 0.2 + 0.05 * sin(t * 2.3) + clamp(-WAY.f * 0.4, -0.3, 0.3) + 0.75 * wind - 0.95 * crack, 0.08, 1.7, dt); spring(sway, clamp(-WAY.s * 0.5, -0.4, 0.4), 0.1, 1.7, dt); tail.rotation.set(tip.x, sway.x, 0);
    for (const J of jaws) J.q.rotation.y = J.s * (0.12 + 0.06 * sin(t * 5 + e.phase) + 0.5 * wind - 0.28 * crack + 0.2 * bell);
    for (const a of ants) { spring(a.x, -0.1 + 0.15 * sin(t * 2.1 + a.s) - 0.5 * wind + 0.6 * crack, 0.05, 1.8, dt); a.p.rotation.set(a.x.x, a.s * 0.2 * wind, 0); }
    for (const L of legs) { spring(L.sp, 0.35 + drag * 0.7 + 0.16 * L.i - 0.7 * wind * (L.i < 1 ? 1.4 : 0.6) + 0.8 * crack - 0.8 * bell + 0.07 * sin(t * 2.4 + L.i * 1.7 + L.s) * (1 - busy), 0.07, 1.9, dt); L.q.rotation.set(L.sp.x, 0, L.s * 0.45 * max(wind, bell)); }
    spring(sag, clamp(WAY.f * 0.6, -0.3, 0.45) * (1 - busy), 0.08, 1.8, dt);
    body.position.set(shake * 0.02, (-0.07 * flap + 0.09 * sin(t * 1.9 + e.phase)) * (1 - busy) + rise, back);
    body.rotation.set(sag.x + lean + shake * 0.03, shake * 0.04, clamp(-WAY.s * 0.8, -0.55, 0.55) * (1 - busy) + roll); stretch(body, len);
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = beat = whirl = 0; for (const q of [tip, sway, sag, ...legs.map((L) => L.sp), ...ribbons.flatMap((B) => [B.yaw, ...B.links.map((L) => L.sp)])]) q.x = q.v = 0; calmFeelers(ants); stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face); };
  const shadowPose = () => {   // for its shadow (systems.js buildShapes): its streamers apart, as they hang in flight, and its wings level in their beat
    for (const B of ribbons) { B.root.rotation.set(-0.5, B.s * 0.2, 0); B.links.forEach((L, i) => { L.q.rotation.x = i < 3 ? -0.05 : 0.09; }); }
    for (const W of wings) W.beat.rotation.set(0, 0, W.s * 0.16);
    tail.rotation.set(0.2, 0, 0);
  };
  return { body: outer, face: new THREE.Group(), anim, shadowPose, deathRig: { limbs: legs.map((L) => L.q), detach: [...wings.map((W) => ({ mesh: W.beat, mode: 'flutter' })), ...ribbons.map((B) => ({ mesh: B.root, mode: 'flutter' })), tail], eyes: face } };
}

// ------------------------------------------------------------------ mantis shrimp
// A mantis shrimp: a painted tank, green and rust and blue, every plate of it edged. Two eyes on stalks that never look the same way until
// they both look at you, and under its chin two folded clubs that open faster than anything else that lives. It digs.
const HEAVE = [[1.0, 1.25], [1.5, 1.5], [2.1, 1.8]], COUNT = HEAVE.length;   // its heap, each time it heaves before it comes up (heaves=): how high and how wide, against its plain self
const TAIL = 4, LONG = 0.31, FORE = 0.4;   // how many hinged pieces its back is in behind the shield, how long each is, and how far forward of its middle its shield sits
function shrimpParts() {
  const R = seeded(467), olive = '#3a5a24', deep = '#10240f', rust = '#b83c14', blue = '#1f6aa0', gold = '#e8a83c', cream = '#f4dcae', horn = '#d8481c';
  const blotch = (g, k) => recolor(g, (p, c) => { const n = sin(p.x * 9 + k) * sin(p.z * 8 - k * 2) + 0.5 * sin(p.x * 21 + p.z * 17 + k); if (n > 0.55 && p.y > 0) c.lerp(TMP.set(deep), 0.55); else if (n < -0.75 && p.y > 0) c.lerp(TMP.set(gold), 0.4); });
  // one plate of its back: a low arch with a raised, bright hind edge, keeled, with a spine at each lower corner
  const plate = (w, h, l, k, spines) => merge([
    blotch(loft([{ z: 0.1, rx: w * 0.86, ry: h * 0.84, bot: 0.45, color: deep, ao: 0.7 }, { z: 0.02, rx: w * 0.97, ry: h * 0.97, bot: 0.5, color: olive }, { z: -l * 0.55, rx: w, ry: h, bot: 0.5, color: olive }, { z: -l * 0.8, rx: w * 1.02, ry: h * 1.03, bot: 0.5, color: rust }, { z: -l * 0.93, rx: w * 1.05, ry: h * 1.07, bot: 0.5, color: gold }, { z: -l, rx: w * 1.0, ry: h * 1.0, bot: 0.5, color: deep, ao: 0.6 }], 22), k),
    ...[-0.55, -0.2, 0.2, 0.55].map((x) => { const y = h * Math.sqrt(1 - x * x) * 1.01; return taperedLimb([V(w * x, y - 0.01, 0), V(w * x, y + 0.025, -l * 0.6), V(w * x * 1.04, y + 0.05, -l * (spines ? 1.12 : 0.92))], [0.018, 0.03, 0.004], x * x > 0.1 ? blue : rust, 5); }),
    ...[-1, 1].flatMap((s) => [taperedLimb([V(s * w * 0.93, -h * 0.12, -0.02), V(s * w * 1.08, -h * 0.3, -l * 0.5), V(s * w * 1.02, -h * 0.42, -l * 1.08)], [0.05, 0.05, 0.004], blue, 6),
      ...[0.25, 0.65].map((z) => taperedLimb([V(s * w * 0.6, -h * 0.35, -l * z), V(s * w * 0.72, -h * 0.75, -l * z - 0.03), V(s * w * 0.6, -h * 1.05, -l * z - 0.12)], [0.06, 0.07, 0.012], z > 0.5 ? rust : horn, 6))]),   // the paddles under it
  ]);
  const backs = Array.from({ length: TAIL }, (_, i) => plate(0.5 - 0.008 * i * i, 0.32 - 0.008 * i, LONG + 0.04, i * 1.7, i > 1));
  // the shield over its head and arms, with a blunt spike between the eyes, and the ringed neck behind it
  const shield = merge([
    blotch(loft([{ z: -0.42, y: 0.0, rx: 0.44, ry: 0.27, bot: 0.5, color: deep, ao: 0.7 }, { z: -0.3, y: 0.02, rx: 0.47, ry: 0.3, bot: 0.5, color: olive }, { z: -0.2, y: 0.02, rx: 0.43, ry: 0.28, bot: 0.5, color: deep, ao: 0.75 }, { z: -0.08, y: 0.05, rx: 0.51, ry: 0.35, bot: 0.55, color: gold }, { z: 0.02, y: 0.05, rx: 0.49, ry: 0.35, bot: 0.55, color: olive }, { z: 0.34, y: 0.05, rx: 0.42, ry: 0.31, bot: 0.6, color: olive }, { z: 0.56, y: 0.03, rx: 0.31, ry: 0.24, bot: 0.7, color: rust }, { z: 0.72, y: 0.0, rx: 0.2, ry: 0.16, color: horn }, { z: 0.78, y: -0.02, rx: 0.1, ry: 0.08, color: deep, ao: 0.8 }], 24), 3.1),
    taperedLimb([V(0, 0.27, 0.5), V(0, 0.24, 0.72), V(0, 0.17, 0.92)], [0.1, 0.07, 0.006], gold, 8),
    ...[-1, 1].flatMap((s) => [taperedLimb([V(s * 0.24, 0.34, -0.04), V(s * 0.23, 0.33, 0.25), V(s * 0.17, 0.24, 0.6)], [0.03, 0.032, 0.006], blue, 6),
      // the painted paddles beside its face, fringed
      loft([{ z: 0.0, x: s * 0.24, y: -0.02, rx: 0.05, ry: 0.03, color: deep }, { z: 0.16, x: s * 0.38, rx: 0.13, ry: 0.025, color: rust }, { z: 0.36, x: s * 0.5, rx: 0.15, ry: 0.022, color: horn }, { z: 0.52, x: s * 0.56, rx: 0.09, ry: 0.016, color: blue }, { z: 0.6, x: s * 0.58, rx: 0.02, ry: 0.01, color: blue }], 12).translate(0, 0, 0.52),
      ...Array.from({ length: 13 }, (_, i) => { const a = -0.9 + i * 0.2; return paintWithUV(rodGeo(V(s * (0.47 + 0.14 * cos(a)), 0, 0.88 + 0.22 * sin(a)), V(s * (0.47 + 0.26 * cos(a)), 0.0, 0.9 + 0.36 * sin(a)), 0.01, 0.002, 3), cream); }),
      // small jaws, always working
      taperedLimb([V(s * 0.12, -0.12, 0.6), V(s * 0.15, -0.24, 0.72), V(s * 0.04, -0.22, 0.84)], [0.045, 0.04, 0.005], horn, 6), taperedLimb([V(s * 0.18, -0.14, 0.44), V(s * 0.24, -0.3, 0.58), V(s * 0.1, -0.32, 0.72)], [0.045, 0.04, 0.006], cream, 6)]),
  ]);
  // an eye: a barrel laid across its stalk, split by the band it sees colour with
  const stalk = merge([taperedLimb([V(0, 0, 0), V(0, 0.12, 0.03), V(0, 0.24, 0.05)], [0.045, 0.038, 0.06], horn, 8)]);
  const eyeball = recolor(paintWithUV(new THREE.SphereGeometry(1, 20, 16).scale(0.1, 0.13, 0.115), '#58d8a0'), (p, c) => { const q = abs(p.y); if (q < 0.012) c.set('#fff2c0'); else if (q < 0.03) c.set('#1a0610'); else c.lerp(TMP.set('#1c5a78'), S(q, 0.05, 0.12)); if (p.z > 0.075 && q >= 0.03 && abs(p.x) < 0.035) c.set('#10040a'); }).translate(0, 0.31, 0.06);
  // its feelers: three whips from one root
  const whips = (s) => merge([0, 1, 2].map((i) => banded(curved([V(0, 0, 0), V(s * (0.08 + 0.1 * i), 0.1 + 0.05 * i, 0.3), V(s * (0.2 + 0.2 * i), 0.18 - 0.05 * i, 0.72), V(s * (0.3 + 0.3 * i), 0.02 - 0.08 * i, 1.1 - 0.12 * i)], [0.026, 0.02, 0.014, 0.003], rust, 5, 12), [[-9, i % 2 ? cream : rust]])));
  // the club: a thick upper arm grooved to take the lower, and the lower ending in a knob of enamel
  const arm = {
    upper: merge([loft([{ z: -0.04, rx: 0.07, ry: 0.08, color: deep }, { z: 0.1, y: 0.02, rx: 0.12, ry: 0.15, color: olive }, { z: 0.34, y: 0.03, rx: 0.13, ry: 0.17, color: olive }, { z: 0.5, rx: 0.1, ry: 0.12, color: cream }, { z: 0.58, rx: 0.06, ry: 0.07, color: deep }], 14), ball(0, 0.02, 0.56, 0.075, 0.08, 0.075, rust, 10), ...[0, 1, 2].map((i) => taperedLimb([V(0, 0.16 - i * 0.02, 0.12 + i * 0.13), V(0, 0.27 - i * 0.03, 0.2 + i * 0.13)], [0.035, 0.003], blue, 5))]),
    fore: merge([taperedLimb([V(0, 0, 0), V(0, 0.04, 0.16), V(0, 0.02, 0.4), V(0, 0, 0.5)], [0.06, 0.085, 0.07, 0.07], rust, 10), ball(0, 0.0, 0.58, 0.13, 0.145, 0.15, horn, 16), ball(0, 0.05, 0.63, 0.1, 0.1, 0.11, cream, 14), ...[0, 1, 2].map((i) => paintWithUV(new THREE.TorusGeometry(0.128 - i * 0.012, 0.012, 6, 16).translate(0, 0, 0.5 - i * 0.035), i % 2 ? gold : deep)), taperedLimb([V(0, -0.05, 0.62), V(0, -0.12, 0.76), V(0, -0.1, 0.88)], [0.045, 0.03, 0.003], cream, 6)]),
  };
  const femur = (l) => merge([taperedLimb([V(0, 0, 0), V(l * 0.4, 0.03, 0), V(l, 0, 0)], [0.055, 0.06, 0.045], horn, 8), ball(l, 0, 0, 0.05, 0.05, 0.05, blue, 8)]);
  const shin = (l) => merge([banded(taperedLimb([V(0, 0, 0), V(l * 0.4, 0.03, 0), V(l * 0.8, 0.01, 0), V(l, 0, 0)], [0.045, 0.045, 0.028, 0.005], cream, 7), [[-1, rust], [l * 0.35, cream], [l * 0.7, blue]]), ...Array.from({ length: 5 }, (_, i) => paintWithUV(rodGeo(V(l * (0.55 + i * 0.08), 0.01, 0), V(l * (0.62 + i * 0.08), 0.07, 0.03 * (i % 2 ? 1 : -1)), 0.009, 0.0015, 3), cream))]);
  // its tail fan: an armoured plate with six blades, two painted eyes on it, and a paddle on either side
  const fan = merge([
    blotch(loft([{ z: 0.08, rx: 0.36, ry: 0.2, bot: 0.4, color: deep, ao: 0.7 }, { z: -0.04, rx: 0.42, ry: 0.23, bot: 0.4, color: olive }, { z: -0.26, rx: 0.4, ry: 0.19, bot: 0.4, color: olive }, { z: -0.44, rx: 0.33, ry: 0.12, bot: 0.4, color: rust }, { z: -0.52, rx: 0.27, ry: 0.06, bot: 0.4, color: gold }], 20), 5.3),
    ...[-0.3, -0.19, -0.07, 0.07, 0.19, 0.3].map((x, i) => taperedLimb([V(x * 0.9, 0.04, -0.44), V(x * 1.1, 0.05, -0.62), V(x * 1.2, 0.07, -0.78 + abs(x) * 0.3)], [0.045, 0.036, 0.003], i % 2 ? cream : horn, 6)),
    taperedLimb([V(0, 0.22, -0.02), V(0, 0.22, -0.28), V(0, 0.1, -0.56)], [0.03, 0.045, 0.006], blue, 6),
    ...[-1, 1].flatMap((s) => [ball(s * 0.2, 0.17, -0.2, 0.085, 0.05, 0.085, deep, 12), ball(s * 0.2, 0.19, -0.2, 0.05, 0.045, 0.05, gold, 10)]),
  ]);
  const paddle = (s) => merge([loft([{ z: 0.02, rx: 0.06, ry: 0.05, color: deep }, { z: -0.18, x: s * 0.1, rx: 0.11, ry: 0.035, color: blue }, { z: -0.4, x: s * 0.2, rx: 0.15, ry: 0.025, color: horn }, { z: -0.58, x: s * 0.27, rx: 0.1, ry: 0.016, color: cream }, { z: -0.66, x: s * 0.29, rx: 0.02, ry: 0.01, color: cream }], 12), ...Array.from({ length: 6 }, (_, i) => paintWithUV(rodGeo(V(s * (0.14 + 0.045 * i), 0, -0.16 - i * 0.075), V(s * (0.28 + 0.045 * i), 0.0, -0.24 - i * 0.085), 0.022, 0.002, 4), gold))]);
  // the sand it pushes up: a heap with ripples running down it
  const sandy = (g) => { const at = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) * 0.42 + 0.5, at.getZ(i) * 0.42 + 0.5); return g; };   // (its grain is laid on from above)
  const heap = sandy(paintWithUV(sculpt(new THREE.LatheGeometry(Array.from({ length: 17 }, (_, i) => { const x = 1.34 * (1 - i / 16); return new THREE.Vector2(max(0.001, x), 1.06 * Math.exp(-((x / 0.62) ** 2)) - 0.09 * S(x, 0.7, 1.34)); }), 34), (p) => {
    const a = Math.atan2(p.z, p.x), d = hypot(p.x, p.z), n = 1 + 0.09 * sin(a * 3 + 1) + 0.05 * sin(a * 7); p.x *= n; p.z *= n;   // slumped, and ploughed into furrows that run back from its nose
    p.y += (0.055 * sin(p.x * 15 + 1.6 * sin(p.z * 4)) + 0.03 * sin(p.x * 31 + p.z * 9)) * S(d, 0.12, 0.4) * (1 - S(d, 0.8, 1.2));
  }), '#ffffff', 0.25));
  const grain = wingTexture(256, 256, (g, w, h) => { g.fillStyle = '#c8c0b8'; g.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const k = R(); g.fillStyle = k > 0.6 ? 'rgba(255,244,228,.55)' : k > 0.2 ? 'rgba(110,86,80,.3)' : 'rgba(60,44,46,.3)'; g.fillRect(w * R(), h * R(), 1 + 1.6 * R(), 1 + R()); } });
  const pit = sandy(paintWithUV(sculpt(new THREE.LatheGeometry([[1.34, 0], [1.2, 0.16], [1.02, 0.6], [0.86, 0.92], [0.72, 0.5], [0.45, 0.06], [0.02, 0.02]].map(([x, y]) => new THREE.Vector2(x, y)), 26), (p) => { const a = Math.atan2(p.z, p.x); p.y *= 0.8 + 0.3 * sin(a * 5) * sin(a * 2 + 1) + 0.12 * sin(a * 13 + p.x * 9); }), '#ffffff', 0.25));
  return { shield, backs, stalk, eyeball: merge([eyeball]), whips: [whips(-1), whips(1)], arm, femurs: [0.44, 0.46, 0.5].map(femur), shins: [0.66, 0.7, 0.78].map(shin), fan, paddles: [paddle(-1), paddle(1)], heap, pit, grain };
}
export function buildMantisShrimp() {
  const G = (GEO.shrimp ||= shrimpParts()), M = mats();
  MAT.sand ||= new THREE.MeshStandardMaterial({ map: G.grain, vertexColors: true, color: LOOK.color('shrimp-sand', '#a08278'), roughness: 1 });   // (plain sand: it is not what is corrupted)
  const outer = new THREE.Group(), body = new THREE.Group(); outer.add(body);
  const HIGH = 0.46, torso = new THREE.Group(); torso.position.z = FORE; body.add(torso); torso.add(Object.assign(new THREE.Mesh(G.shield, M.chitin), { name: 'shield' }));
  const looker = (parent, s) => { const q = new THREE.Group(); q.position.set(s * 0.13, 0.17, 0.68); q.add(new THREE.Mesh(G.stalk, M.shell), new THREE.Mesh(G.eyeball, M.compoundEye)); parent.add(q); return { q, s, x: { x: 0, v: 0 }, y: { x: 0, v: 0 } }; };
  const sight = [-1, 1].map((s) => looker(torso, s));
  const ants = feelers(torso, (s) => G.whips[s < 0 ? 0 : 1], M.chitin, 0.09, 0.07, 0.72);
  const clubs = [-1, 1].map((s) => { const up = new THREE.Group(), fore = new THREE.Group(); up.position.set(s * 0.33, -0.06, 0.3); fore.position.z = 0.56; up.add(new THREE.Mesh(G.arm.upper, M.shell), fore); fore.add(new THREE.Mesh(G.arm.fore, M.shell)); fore.name = 'club'; torso.add(up); return { up, fore, s }; });
  const links = []; { let at = torso; for (let i = 0; i < TAIL; i++) { const q = new THREE.Group(); q.position.z = i ? -LONG : -0.36; q.add(new THREE.Mesh(G.backs[i], M.chitin)); at.add(q); at = q; links.push({ q, x: { x: 0, v: 0 }, y: { x: 0, v: 0 } }); } const f = new THREE.Group(); f.position.z = -LONG; f.add(new THREE.Mesh(G.fan, M.chitin)); at.add(f); links.push({ q: f, x: { x: 0, v: 0 }, y: { x: 0, v: 0 } }); }
  const fan = links.at(-1).q, paddles = [-1, 1].map((s, j) => { const q = new THREE.Group(); q.position.set(s * 0.3, -0.03, 0.0); q.add(new THREE.Mesh(G.paddles[j], M.shell)); fan.add(q); return { q, s }; });
  const { legs, gait } = sixLegs(body, [[0.44, 0.66, 0.3, 0.9, 0.68], [0.46, 0.7, 0.33, 0.98, 0.18], [0.5, 0.78, 0.33, 0.94, -0.36]].map(([L1, L2, x, rx, rz], i) => ({ femur: G.femurs[i], tibia: G.shins[i], L1, L2, x, y: -0.1, z: 0.12 + FORE - i * 0.24, rx, rz })), M.shell, { stride: 0.46, stepH: 0.2, stepDur: 0.12 });
  // the sand it leaves on top: the heap that follows you, its two eyes standing out of it, and the pit it comes up from
  const mound = new THREE.Group(), pit = new THREE.Mesh(G.pit, MAT.sand), scope = new THREE.Group(); mound.add(new THREE.Mesh(G.heap, MAT.sand)); mound.name = 'mound'; pit.name = 'crater'; scope.name = 'scope';
  const peek = [-1, 1].map((s) => looker(scope, s)); outer.add(mound, pit, scope); mound.visible = pit.visible = scope.visible = false;
  const B = (GEO.shrimpBurst ||= Object.fromEntries([['up', 0.06], ['hang', 0.1], ['fall', 0.1], ['rise', 1.7], ['crater', 1.8]].map(([n, d]) => [n, LOOK.num('burrow-' + n, d)]))), outAt = LOOK.num('dig-out-climb', 0.5);
  const tilt = { x: 0, v: 0 }, high = { x: HIGH, v: 0 }, last = { a: 0, w: 0 };
  let t = 0, k = 0, walk = 0;
  const look = (list, calm, locked, dt, e) => { for (const E of list) { const o = E.s * 2.1 + e.phase, gx = 0.5 * sin(t * 0.9 + o) + 0.35 * sin(t * 2.3 + o * 2), gy = 0.7 * sin(t * 0.7 + o * 3) + 0.4 * sin(t * 1.9 + o); spring(E.x, locked ? 0.25 : gx * calm, 0.035, 2, dt); spring(E.y, locked ? 0 : gy * calm, 0.035, 2, dt); E.q.rotation.set(E.x.x, E.y.x, -E.s * (0.42 + 0.12 * sin(t * 1.1 + o) * calm)); } };
  // its burrow (attack-motion "pounce", on the burrow word's own clocks: e.digK, e.burrowK, e.burstT). It rears, slaps its fan down and goes in head
  // first, legs raking; under, a heap of sand comes after you with two eyes standing out of it, swivelling. Locked, both look at you, and sink. Then
  // it is up out of the ground on end, both clubs already open; it hangs, drops on its belly, and lies there with its eyes going round until it has its wits back
  const anim = (dt, e) => {
    t += dt; own(e, WAY);
    k += (min(1, hypot(WAY.f, WAY.s) * 7) - k) * (1 - Math.exp(-9 * dt)); walk += dt * (2 + 9 * k);
    const dig = e.state === 'dig' ? e.digK || 0 : 0, out = e.state === 'dig-out' ? e.digOutK || 0 : -1, climb = out >= 0 ? S(out, outAt, 1) : 0, locked = !!(e.under && e.burrowLocked), lock = locked ? e.burrowK || 0 : 0, down = e.state === 'dazed';
    const under = out >= 0 ? climb < 0.01 : !!e.under, bt = down ? e.burstT || 0 : -1, land = B.up + B.hang + B.fall, after = bt - land, left = down ? max(0, e.stateT) : 0, A = e.atk, calm = A ? A.quiet : 1;
    let sink = out >= 0 ? 1 - climb : under ? 1 : S(dig, 0.32, 1), rear = dig ? S(dig, 0, 0.14) * (1 - S(dig, 0.26, 0.42)) : 0, dive = dig ? S(dig, 0.3, 0.5) : 0, up = 0, stand = 0, punch = 0, daze = 0, squash = 0, cock = rear;
    if (down) {
      if (bt < B.up) { const u = bt / B.up; up = (1 - (1 - u) ** 3) * B.rise; stand = 1; } else if (bt < B.up + B.hang) { up = B.rise; stand = 1; } else if (bt < land) { const u = (bt - B.up - B.hang) / B.fall; up = B.rise * (1 - u * u); stand = 1 - S(u, 0.2, 1); }
      punch = bt < land + 0.12 ? 1 : 1 - S(after, 0.12, 0.6);
      if (after >= 0) { squash = 0.34 * heavy(min(1, after / 0.55)); daze = S(after, 0.05, 0.3) * S(left, 0, 0.3); }
    }
    const raking = dig > 0.3 || climb > 0.01 && climb < 0.99;
    // the heap, the eyes in it, the pit
    const heap = out >= 0 ? S(out, 0, outAt) * (1 - 0.7 * climb) : under ? 1 : S(dig, 0.4, 0.95), hump = under && !locked ? Math.exp(-(max(0, (out >= 0 ? e.digOutBeats : e.burrowBeats) || 0) % 1) * 6) : 0, count = locked ? min(COUNT - 1, Math.floor(lock * COUNT)) : 0, beat = locked ? lock * COUNT - count : 0;
    // locked, it heaves: each time it jumps up higher and wider than the last, then slumps, but not all the way
    const jump = locked ? S(beat, 0, 0.16) * (1 - 0.32 * S(beat, 0.2, 0.9)) : 0, tall = locked ? mix(count ? HEAVE[count - 1][0] * 0.68 : 0.62, HEAVE[count][0] * (1 - 0.32 * S(beat, 0.2, 0.9)), S(beat, 0, 0.16)) : 0.62 + 0.3 * hump, wide = locked ? mix(count ? HEAVE[count - 1][1] : 1.15, HEAVE[count][1], S(beat, 0, 0.16)) : 1.15;
    mound.visible = !down && heap > 0.02; if (mound.visible) { const w = heap * wide; mound.scale.set(w, heap * tall, w * (under && !locked && out < 0 ? 1.45 : 1)); mound.position.set(0.03 * sin(t * 57) * jump * calm, 0, under && !locked && out < 0 ? -0.2 : 0); }
    const peer = under && out < 0 ? (locked ? 1 - S(lock, 0.05, 0.3) : 1) : 0; scope.visible = peer > 0.01; if (scope.visible) { scope.position.set(0, 0.24 + 0.3 * hump - 0.5 * (1 - peer), -0.45); look(peek, 1, locked, dt, e); }
    if (down && after < 0) last.a = e.root.rotation.y;
    const fade = after >= 0 ? S(after, 0, 0.1) * (1 - S(bt, B.crater * 0.6, B.crater)) : down ? 1 : 0; pit.visible = fade > 0.02; pit.scale.set(1.25, 0.26 * fade, 1.25);
    body.visible = !(under || sink > 0.97);
    // the body
    const pitch = -0.75 * rear + 1.0 * dive - (out >= 0 ? 0.9 * (1 - climb) : 0) - 1.25 * stand + 0.06 * daze, base = HIGH - 1.2 * sink + 0.3 * rear;
    if (down && bt < land) { tilt.x = pitch; tilt.v = 0; high.x = HIGH + up; high.v = 0; } else { spring(tilt, pitch, 0.045, 1.9, dt); if (sink) { high.x = base; high.v = 0; } else spring(high, base - 0.24 * squash - 0.13 * daze, 0.045, 1.8, dt); }
    const wob = daze * sin(t * 4.2);
    body.position.set(0.05 * wob, high.x + 0.02 * sin(walk * 2) * k, 0.15 * dive); body.rotation.set(tilt.x, 0.12 * wob, 0.035 * sin(walk) * k + 0.13 * wob); { const y = 1 - squash, w = 1 / Math.sqrt(y); body.scale.set(w, y, w); }
    // its back: a wave runs down it as it goes; it arches to rear, whips to dive, hangs behind it in the air
    const turn = clamp(gait.turnRate || 0, -3, 3);
    links.forEach((L, i) => { spring(L.x, 0.05 * sin(t * 1.7 - i * 0.6) + 0.05 * sin(walk * 2 - i * 0.8) * k + (i === TAIL ? 0.1 : 0) + 0.16 * rear + (dive ? 0.2 * sin(t * 26 - i) * dive : 0) + 0.2 * stand - 0.06 * daze, 0.05 + 0.012 * i, 1.8, dt); spring(L.y, clamp(-turn * 0.07, -0.2, 0.2) + 0.05 * sin(walk - i * 0.7) * k + 0.05 * wob, 0.06 + 0.014 * i, 1.8, dt); L.q.rotation.set(L.x.x, L.y.x, 0); });
    const flare = max(rear, stand, 0.25 + 0.15 * sin(t * 1.3)); for (const P of paddles) P.q.rotation.set(0.1 * sin(t * 2 + P.s), P.s * (0.1 + 0.55 * flare), P.s * 0.2 * flare);
    // its clubs: folded tight under its chin, twitching; cocked back as it rears; flung wide open as it bursts out; limp while it is dazed
    for (const C of clubs) {
      const twitch = 0.05 * max(0, sin(t * 3.1 + C.s * 1.4 + e.phase)) ** 6, rake = raking ? sin(t * 32 + (C.s > 0 ? PI : 0)) : 0;
      C.up.rotation.set(0.28 - 0.5 * cock - 0.75 * punch + 0.5 * rake + 0.3 * daze * (1 - punch), C.s * (0.1 + 0.28 * punch + 0.1 * cock), 0); C.fore.rotation.x = mix(2.75 + twitch + 0.12 * cock - 0.7 * daze, 0.05, punch) - (raking ? 0.8 + 0.5 * rake : 0);
    }
    look(sight, down ? 0 : 1, !down && (e.state === 'dig' || (e.burrowCd ?? 9) < 0.4), dt, e); if (daze) for (const E of sight) { E.q.rotation.x = 0.5 * daze * sin(t * 6 * E.s + 1); E.q.rotation.y = 0.9 * daze * cos(t * 6 * E.s); }
    for (const a of ants) { spring(a.x, 0.18 * sin(t * 2.7 + a.s) - 0.5 * rear + 0.5 * stand + 0.3 * daze, 0.05, 1.6, dt); spring(a.y, a.s * (0.1 + 0.2 * sin(t * 1.9 + a.s * 2)) - clamp(turn * 0.1, -0.3, 0.3), 0.06, 1.6, dt); a.p.rotation.set(a.x.x, a.y.x, 0); }
    if (body.visible) gait.update(dt, e, { bodyY: high.x, trigPhase: walk, trigAmp: k, pitchLift: rear, raiseFn: (L) => (down && after < 0 ? 1 : raking ? 0.5 + 0.5 * sin(t * 30 + L.pair * 2 + (L.s > 0 ? PI : 0)) : 0) });
  };
  anim.reset = () => { t = k = walk = 0; for (const q of [tilt, ...links.flatMap((L) => [L.x, L.y]), ...sight.concat(peek).flatMap((E) => [E.x, E.y])]) q.x = q.v = 0; high.x = HIGH; high.v = 0; calmFeelers(ants); gait.reset(); body.visible = true; mound.visible = pit.visible = scope.visible = false; body.position.set(0, HIGH, 0); body.rotation.set(0, 0, 0); body.scale.set(1, 1, 1); };
  return { body: outer, face: new THREE.Group(), anim, deathRig: { limbs: legs.map((L) => L.hip), detach: [fan, ...clubs.map((C) => C.up)] }, sounds: { burrowDig: 'shrimpDig', burrowRumble: 'shrimpRumble', burrowBurst: 'shrimpBurst' } };
}

Object.assign(NATIVES, { seafirefly: buildSeaFirefly, lacewing: buildLacewing, mantisshrimp: buildMantisShrimp });
