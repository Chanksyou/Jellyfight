// The Paleshore's own bugs (content/worlds/wild.kdl, in="shore"): the bee fly, the camel spider and the salt worm in it, the bombardier
// beetle, the shore earwig, and the potter wasps with their pots. Each takes the place of one of act 3's (Dragonfly, Praying mantis,
// Horsehair worm, Stag beetle, Cockroach, Wasp, Wasp nest), about as much of a threat as it was. Built as critters.js builds its own:
// { body, face, anim(dt, e) } in radius units, facing +z, posed by src/attack-motion.js. src/shore.js bugs() loads this file, which
// hands them to the enemies (NATIVES).
import * as THREE from 'three';
import { NATIVES } from './enemies.js';   // (before critters.js, which it loads)
import { LOOK } from './look.js';
import { coil, eyes, restEyes, knobs, lockBeat, quiver, recoilBell, settle, snap, stretch } from './attack-motion.js';
import { spring } from './swim.js';
import { NEST, V, buildWasp, buildWorm, eyeGroup, mats, rodGeo, seeded, standOut, wingTexture } from './critters.js';
import { loft, segmentedAbdomen, taperedLimb, paintWithUV, sculpt } from './critter-kit.js';
import { TMP, ball, banded, calmFeelers, clearWing, feelers, hairs, merge, recolor, sheet, sixLegs } from './native-kit.js';

const GEO = {}, MAT = {};
const { sin, cos, abs, min, max, hypot, PI } = Math, clamp = THREE.MathUtils.clamp, S = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;

// `n` tufts of fur all round a body of radii `q` about `c`, lying back along -z; `hue(out)` is each one's colour
const fur = (R, c, q, n, hue, long = 0.24, thick = 0.024) => Array.from({ length: n }, (_, i) => {
  const h = 1 - 2 * (i + 0.5) / n, a = i * 2.39996 + R() * 0.7, w = Math.sqrt(1 - h * h), out = V(cos(a) * w, h, sin(a) * w), at = V(c.x + out.x * q.x, c.y + out.y * q.y, c.z + out.z * q.z);
  return paintWithUV(rodGeo(at.clone().addScaledVector(out, -0.04), at.addScaledVector(V(out.x + (R() - 0.5) * 0.5, out.y + (R() - 0.5) * 0.5, out.z - 1.1).normalize(), long * (0.6 + 0.8 * R())), thick, 0.0021, 3), hue(out, R()));
});
// a lump: a round of radius 1, dented and grainy
const lump = (R, detail, rough) => { const k = R() * 9; return sculpt(new THREE.IcosahedronGeometry(1, detail), (p) => { const n = 1 + rough * (sin(p.x * 5 + k) * sin(p.y * 6 + k * 2) * sin(p.z * 5 - k) + 0.4 * sin(p.x * 13 + p.y * 11 + k) * sin(p.z * 14 + k)); p.x *= n; p.y *= n; p.z *= n; }); };
// halite: `n` little cubes of salt grown on a round of radii `q` about `c`
const halite = (R, c, q, n, size, tones = ['#f6f2ee', '#e6d8dc', '#d8e0ea']) => Array.from({ length: n }, () => {
  const h = 2 * R() - 1, a = R() * 2 * PI, w = Math.sqrt(1 - h * h), s = size * (0.45 + R() * 0.9);
  return paintWithUV(new THREE.BoxGeometry(s, s, s * (0.7 + R() * 0.6)).rotateX(R() * 3).rotateY(R() * 3).translate(c.x + cos(a) * w * q.x, c.y + h * q.y, c.z + sin(a) * w * q.z), tones[(R() * tones.length) | 0]);
});
// what the shore's corruption burns like where it runs in a crack
const burn = () => (MAT.burn ||= new THREE.MeshBasicMaterial({ color: LOOK.color('shore-corrupt', '#e0288c'), toneMapped: false }));

// ------------------------------------------------------------------ bee fly
// A bee fly: a ball of rust fur with a spear for a mouth, on two smoked wings. It hangs dead still in the air, then is somewhere else.
// Real ones flick their eggs at the ground from the air, rolled in sand first; this one's are caked in salt.
function beeflyParts() {
  const R = seeded(211), rust = '#b8601c', gold = '#f0b048', dark = '#22100c', pale = '#f4e4c4';
  const coat = (o, r) => (o.y < -0.45 ? pale : abs(o.x) > 0.62 && r > 0.3 ? dark : r > 0.6 ? gold : rust);
  const body = merge([
    loft([{ z: -0.34, rx: 0.2, ry: 0.2, color: dark, ao: 0.7 }, { z: -0.22, y: 0.02, rx: 0.42, ry: 0.4, color: rust }, { z: 0.02, y: 0.05, rx: 0.5, ry: 0.47, color: rust }, { z: 0.24, y: 0.03, rx: 0.42, ry: 0.4, color: rust }, { z: 0.38, rx: 0.2, ry: 0.2, color: dark, ao: 0.7 }], 16),
    ...fur(R, V(0, 0.04, 0.02), V(0.48, 0.45, 0.34), 430, coat, 0.3),
    loft([{ z: 0.34, rx: 0.12, ry: 0.12, color: dark, ao: 0.7 }, { z: 0.44, rx: 0.28, ry: 0.27, color: dark }, { z: 0.6, y: -0.01, rx: 0.27, ry: 0.27, color: rust }, { z: 0.74, y: -0.04, rx: 0.15, ry: 0.16, color: dark, ao: 0.85 }], 14),
    ...fur(R, V(0, 0.02, 0.56), V(0.2, 0.26, 0.16), 60, (o) => (o.y > 0.3 ? dark : gold), 0.15, 0.022),
    // a brow of black bristles, drawn down over its eyes
    ...[-1, 1].flatMap((s) => Array.from({ length: 7 }, (_, i) => paintWithUV(rodGeo(V(s * (0.03 + i * 0.04), 0.23 + i * 0.012, 0.66 - i * 0.02), V(s * (0.02 + i * 0.045), 0.25 + i * 0.025, 0.86 - i * 0.03), 0.02, 0.002, 4), dark))),
    ...[-1, 1].map((s) => taperedLimb([V(s * 0.05, 0.12, 0.74), V(s * 0.12, 0.2, 0.88), V(s * 0.16, 0.2, 1.02)], [0.034, 0.04, 0.004], dark, 6)),   // short horns of feelers
  ]);
  // its beak: a lance as long as it is, with two blades that part
  const lance = [-1, 1].map((s) => merge([
    taperedLimb([V(s * 0.02, 0, 0), V(s * 0.03, -0.03, 0.35), V(s * 0.022, -0.07, 0.8), V(0, -0.12, 1.18)], [0.06, 0.042, 0.028, 0.003], '#3a1408', 7),
    ...Array.from({ length: 6 }, (_, i) => paintWithUV(rodGeo(V(s * 0.03, -0.02 - i * 0.012, 0.14 + i * 0.13), V(s * 0.08, 0.02 - i * 0.012, 0.08 + i * 0.13), 0.01, 0.0015, 3), gold)),
  ]));
  const eye = merge([-1, 1].map((s) => ball(s * 0.19, 0.07, 0.6, 0.14, 0.2, 0.17, '#8a1020', 14)));
  // its rump, a second ball of fur on a hinge, ringed, with a comb of spines at the tip that holds the egg
  const rump = merge([
    loft([{ z: 0.1, rx: 0.22, ry: 0.2, color: dark, ao: 0.7 }, { z: -0.06, rx: 0.44, ry: 0.4, color: rust }, { z: -0.3, rx: 0.5, ry: 0.44, color: dark }, { z: -0.52, rx: 0.38, ry: 0.35, color: rust }, { z: -0.7, rx: 0.2, ry: 0.2, color: dark }, { z: -0.76, rx: 0.13, ry: 0.13, color: '#5a2010', ao: 0.8 }], 16),
    ...fur(R, V(0, 0, -0.26), V(0.47, 0.42, 0.44), 400, (o, r) => { const z = o.z; return o.y < -0.5 ? pale : z < -0.78 ? pale : z < -0.3 && z > -0.62 ? dark : r > 0.5 ? gold : rust; }, 0.29),
    ...Array.from({ length: 10 }, (_, i) => { const a = i / 10 * 2 * PI; return taperedLimb([V(cos(a) * 0.12, sin(a) * 0.12, -0.72), V(cos(a) * 0.2, sin(a) * 0.2, -0.86), V(cos(a) * 0.13, sin(a) * 0.13, -1.0)], [0.026, 0.022, 0.003], dark, 5); }),
  ]);
  const limb = (s, l) => ({
    femur: merge([taperedLimb([V(0, 0, 0), V(s * 0.16, -0.12, 0.02), V(s * 0.26, -0.3 * l, 0)], [0.05, 0.045, 0.03], '#5a2c14', 7)]),
    shin: merge([taperedLimb([V(0, 0, 0), V(s * 0.05, -0.3 * l, -0.04), V(s * 0.1, -0.62 * l, -0.06), V(s * 0.16, -0.86 * l, 0.02)], [0.03, 0.024, 0.018, 0.005], dark, 6), ...[0.15, 0.3, 0.45].map((y) => paintWithUV(rodGeo(V(s * 0.05, -y * l, -0.02), V(s * 0.13, -y * l - 0.08, -0.05), 0.01, 0.0015, 3), gold))]),
  });
  const shape = { len: 1.62, wide: [0.3, 0.24], nu: 20, nv: 5, lo: (u) => -0.04 - 0.25 * sin(PI * min(1, u * 0.84 + 0.08)) ** 0.8 + 0.2 * S(u, 0.84, 1), hi: (u) => 0.04 + 0.17 * sin(PI * min(1, u * 0.75 + 0.14)) ** 0.8 - 0.1 * S(u, 0.9, 1), lift: (u, w) => 0.06 * sin(u * PI) + 0.012 * sin(w * 34) };
  // smoke along the front edge, ending in a ragged tide line; clear glass behind it, veined
  const wing = wingTexture(768, 256, (g, w, h) => {
    g.fillStyle = 'rgba(226,214,206,.3)'; g.fillRect(0, 0, w, h);
    for (let k = 0; k < 3; k++) { g.fillStyle = ['rgba(52,24,14,.5)', 'rgba(40,18,12,.65)', 'rgba(26,10,8,.9)'][k]; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h * 0.1); for (let q = 0; q <= 40; q++) { const x = q / 40, edge = 0.26 + 0.42 * S(x, 0.12, 0.9) + 0.07 * sin(x * 24) + 0.05 * sin(x * 57) + k * 0.06; g.lineTo(x * w, min(h, edge * h + (R() - 0.5) * 9)); } g.lineTo(w, h); g.fill(); }
    g.lineCap = 'round';
    for (let i = 0; i < 7; i++) { g.strokeStyle = 'rgba(30,12,8,.92)'; g.lineWidth = i > 5 ? 9 : 4; const y = h * (0.06 + i * 0.15); g.beginPath(); g.moveTo(0, h * 0.55); g.bezierCurveTo(w * 0.2, mix(h * 0.55, y, 0.9), w * 0.55, y, w, mix(y, h * 0.5, 0.3)); g.stroke(); }
    g.lineWidth = 3; for (let i = 0; i < 22; i++) { const x = w * (0.2 + 0.75 * R()), y = h * (0.05 + 0.75 * R()); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 12, y + h * 0.15); g.stroke(); }
  });
  return { body, lance, eye, rump, limbs: [-1, 1].map((s) => [0.9, 1, 1.3].map((l) => limb(s, l))), wings: [sheet(-1, shape), sheet(1, shape)], wing };
}
// The egg it throws: dark as roe inside, rolled in wet salt till it is all crust and cubes, and the corruption burning in the cracks. The same mesh
// grows at the end of its rump and flies when it is thrown (userData.throws), so the act's warm-up has drawn it
function eggParts() {
  const R = seeded(223), crust = recolor(paintWithUV(lump(R, 3, 0.16), '#a07c84'), (p, c) => {
    const seam = abs(sin(p.x * 4.2 + 1.3 * sin(p.y * 3.1)) * cos(p.z * 3.7 + p.y * 2)); c.multiplyScalar(0.62 + 0.38 * S(seam, 0.03, 0.2)); if (seam < 0.09) c.lerp(TMP.set('#3a0c22'), 0.85); else if (sin(p.x * 31 + p.y * 17) * sin(p.z * 29) > 0.5) c.lerp(TMP.set('#a08c8c'), 0.45);
  });
  // veins wandering over it, just proud of the crust
  const veins = Array.from({ length: 6 }, (_, i) => { let a = i * 1.05 + R(), h = -0.7 + R() * 0.5; const pts = Array.from({ length: 9 }, () => { a += (R() - 0.35) * 0.5; h = clamp(h + 0.19 * (0.4 + R()), -0.95, 0.95); const w = Math.sqrt(1 - h * h); return V(cos(a) * w, h, sin(a) * w).multiplyScalar(1.02 + 0.05 * R()); }); return taperedLimb(pts, pts.map((_, j) => 0.034 * sin((j + 0.6) / 9.2 * PI) + 0.004), '#ffffff', 4); });
  return { crust: merge([crust, ...halite(R, V(0, 0, 0), V(0.98, 0.98, 0.98), 40, 0.25), ...halite(R, V(0, 0, 0), V(1.02, 1.02, 1.02), 60, 0.12)]), veins: merge(veins) };
}
export function makeEgg() {
  const G = (GEO.egg ||= eggParts()), g = new THREE.Group();
  g.add(new THREE.Mesh(G.crust, mats().matte), new THREE.Mesh(G.veins, burn()));
  return g;
}
export function buildBeefly() {
  const G = (GEO.beefly ||= beeflyParts()), M = mats();
  MAT.beeflyWing ||= clearWing(G.wing, 0.28);
  const outer = new THREE.Group(), body = new THREE.Group(), rump = new THREE.Group(), head = new THREE.Group();
  outer.add(body);
  body.add(new THREE.Mesh(G.body, M.velvet), rump, head);
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = eyeGroup(body, [eye]);
  head.position.set(0, -0.04, 0.7);
  const blades = G.lance.map((g, j) => { const m = new THREE.Mesh(g, M.shell); head.add(m); return { m, s: j ? 1 : -1 }; });
  rump.position.set(0, 0, -0.32); rump.add(new THREE.Mesh(G.rump, M.velvet));
  const egg = makeEgg(); egg.name = 'egg'; rump.add(egg); outer.userData.throws = { key: 'egg', make: makeEgg };
  const wings = [-1, 1].map((s, j) => { const beat = new THREE.Group(), turn = new THREE.Group(); beat.position.set(s * 0.26, 0.34, 0.06); beat.add(turn); turn.add(new THREE.Mesh(G.wings[j], MAT.beeflyWing)); body.add(beat); return { beat, turn, s }; });
  const legs = [-1, 1].flatMap((s, j) => [0, 1, 2].map((i) => { const hip = new THREE.Group(), knee = new THREE.Group(), L = G.limbs[j][i]; hip.position.set(s * 0.18, -0.3, 0.2 - i * 0.19); knee.position.set(s * 0.26, -0.3 * [0.9, 1, 1.3][i], 0); hip.add(new THREE.Mesh(L.femur, M.chitin), knee); knee.add(new THREE.Mesh(L.shin, M.chitin)); body.add(hip); return { hip, knee, s, i, own: i * 1.9 + j * 0.8, sp: { x: 0, v: 0 } }; }));
  const curl = { x: 0, v: 0 }, sway = { x: 0, v: 0 }, nod = { x: 0, v: 0 };
  let t = 0, beat = 0, fwd = 0, side = 0;
  // its throw (attack-motion "throw"): the wings go to a whine and it climbs, tipping its face down at you, while the rump curls under it and an
  // egg swells in the comb at its end; at the lock it stops dead; then the rump cracks forward between its legs and the egg is gone, and it is
  // flung up and back on its tail, legs flying, before the wings bite again
  const anim = (dt, e) => {
    t += dt;
    const near = 1 - Math.exp(-14 * dt), ry = e.root?.rotation.y || 0, v = e.vel;
    fwd += ((v ? v.x * sin(ry) + v.z * cos(ry) : 0) - fwd) * near; side += ((v ? v.x * cos(ry) - v.z * sin(ry) : 0) - side) * near;
    const A = e.atk, ph = A ? A.phase : 'idle', ek = e?.entryK || 0;
    let wind = 0, fling = 0, back = 0, rise = 0, lean = 0, roll = 0, len = 1, shake = 0, load = 0, busy = 0, kick = 0;
    if (ph === 'build') {
      wind = coil(A.k, A.style.hold, A.style.over) * A.vary; busy = min(1, wind); load = S(A.k, 0.08, 0.75);
      back = -0.22 * wind; rise = 0.3 * wind; lean = 0.42 * wind + (lockBeat(A) ? 0.14 : 0); shake = A.still ? 0 : quiver(A.k, A.t, e.phase) * A.quiet;
    } else if (ph === 'swing') {
      const s = snap(min(1, A.pt / A.style.strike), A.tier.over);
      wind = max(0, 1 - s); fling = s; busy = 1; back = -0.22 * wind + 0.12 * s; rise = 0.3 * (1 - s) + 0.1 * s; lean = 0.42 * wind - 0.5 * s; len = A.smear ? 1 + (knobs().smear - 1) * 0.6 : 1 + (A.tier.stretch - 1) * min(1, s);
    } else if (ph === 'recoil') {
      const u = min(1, A.k / A.tier.end), b = settle(u, A.style.bounces, A.style.damp) * min(1, A.pt / 0.04); kick = recoilBell(u);
      fling = max(0, 1 - u * 2.6); busy = fling; back = -0.4 * knobs().recoilKick * b; rise = 0.42 * knobs().recoilKick * b; lean = -0.75 * b; roll = A.side * 0.4 * kick; len = 1 - A.tier.squash * kick;
    }
    // the rump: carried level, trailing its turns; curled right under to load; cracked forward to throw
    if (ph === 'swing') { curl.x = mix(-1.5, -2.75, min(1.1, fling)); curl.v = 0; } else spring(curl, -0.12 - 1.4 * wind - 2.3 * fling + 0.5 * clamp(fwd, -0.5, 0.6) * (1 - busy) + 0.05 * sin(t * 3.1 + e.phase), 0.06, 1.7, dt);
    spring(sway, clamp(-side * 0.5, -0.5, 0.5), 0.1, 1.7, dt);
    rump.rotation.set(curl.x + shake * 0.07, sway.x, 0);
    const swell = max(0.001, ph === 'build' ? load * LOOK.num('egg-size', 0.42) * (1 + 0.07 * shake) : 0);   // (never quite nothing, so it is always drawn: the warm-up has it)
    egg.position.set(0, 0, -0.98 - 0.5 * swell); egg.scale.setScalar(swell); egg.rotation.set(t * 1.3, t * 2.1, 0);
    // two wings, held flat out: a blur you can only see the edges of, faster and higher as it winds up, thrown forward by the kick
    beat += dt * (96 + 40 * wind);
    for (const W of wings) {
      W.beat.rotation.set(0.1 * cos(beat), 0, W.s * (0.1 + sin(beat) * (0.62 - 0.2 * wind) + 0.3 * wind + 0.5 * kick));
      W.turn.rotation.y = -W.s * (1.28 + 0.3 * wind - 0.75 * kick - 0.5 * ek);
    }
    const hang = clamp(fwd * 1.6, -0.6, 1.1);
    for (const L of legs) {
      spring(L.sp, 0.3 + hang + [-0.55, 0, 0.4][L.i] - 0.5 * wind * (2 - L.i) + 1.4 * fling * (L.i > 0 ? -1 : 1) - 1.1 * kick + 0.09 * sin(t * 2.3 + L.own) * (1 - busy), 0.07 + 0.018 * L.i, 1.9, dt);
      L.hip.rotation.set(L.sp.x, 0, L.s * (0.12 + 0.55 * max(wind, fling))); L.knee.rotation.x = 0.3 + 0.5 * wind - 0.5 * fling + 0.12 * sin(t * 2.9 + L.own) * (1 - busy);
    }
    // its beak: aimed at you, the blades scissoring as it means harm
    spring(nod, 0.12 * sin(t * 1.7 + e.phase) * (1 - busy) + 0.18 * wind - 0.35 * kick, 0.05, 2, dt);
    head.rotation.set(nod.x, 0, 0); for (const b of blades) b.m.rotation.y = b.s * (0.015 + 0.1 * wind * abs(sin(t * 31)) + 0.16 * kick);
    body.position.set(0, sin(t * 2.6 + e.phase) * 0.05 * (1 - busy) + 0.018 * sin(beat) + rise - 0.3 * ek, back);
    body.rotation.set(clamp(fwd * 0.55, -0.35, 0.5) * (1 - busy) + lean + shake * 0.04, shake * 0.04, clamp(-side * 0.8, -0.6, 0.6) * (1 - busy) + roll);
    stretch(body, len);
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = beat = fwd = side = 0; for (const q of [curl, sway, nod]) q.x = q.v = 0; for (const L of legs) L.sp.x = L.sp.v = 0; stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); rump.rotation.set(0, 0, 0); restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, deathRig: { limbs: legs.map((L) => L.hip), detach: [...wings.map((W) => ({ mesh: W.beat, mode: 'flutter' })), rump, head], eyes: face } };
}

// ------------------------------------------------------------------ camel spider
// A camel spider: not a spider, though it has the legs. A third of it is jaws: two great pincers side by side that saw against each other
// with a dry rattle. It runs with its long arms held up before its face, and never stops moving its mouth.
function camelParts() {
  const R = seeded(307), tan = '#a4541c', dark = '#2c120a', pale = '#f0c48a', horn = '#5a1408', bone = '#1a0806';
  const body = recolor(merge([
    // the head shield, high and domed over the jaws' muscles, then two short plates to the waist
    loft([{ z: -0.42, y: 0.56, rx: 0.2, ry: 0.18, color: dark, ao: 0.7 }, { z: -0.3, y: 0.58, rx: 0.33, ry: 0.23, color: tan }, { z: -0.2, y: 0.59, rx: 0.29, ry: 0.21, color: dark, ao: 0.8 }, { z: -0.1, y: 0.61, rx: 0.37, ry: 0.26, color: tan }, { z: 0.0, y: 0.62, rx: 0.32, ry: 0.23, color: dark, ao: 0.8 }, { z: 0.12, y: 0.66, rx: 0.44, ry: 0.31, color: tan }, { z: 0.34, y: 0.7, rx: 0.5, ry: 0.35, top: 1.1, color: tan }, { z: 0.5, y: 0.7, rx: 0.45, ry: 0.33, top: 1.05, color: '#7a3412' }, { z: 0.58, y: 0.68, rx: 0.3, ry: 0.24, color: dark, ao: 0.75 }], 18),
    ball(0, 1.02, 0.44, 0.1, 0.06, 0.09, dark, 10),   // the turret its eyes sit on
    ...hairs(R, V(0, 0.64, 0.24), V(0.46, 0.34, 0.3), 46, pale, 0.2, 0.012), ...hairs(R, V(0, 0.6, -0.2), V(0.34, 0.24, 0.16), 18, pale, 0.16, 0.011),
  ]), (p, c) => c.multiplyScalar(0.8 + 0.22 * sin(p.x * 19) * sin(p.z * 17 + p.y * 9)));
  const eye = merge([-1, 1].map((s) => ball(s * 0.062, 1.05, 0.5, 0.055, 0.055, 0.055, '#ff3018', 12)));
  // the abdomen: ten soft rings, a dark stripe down its back, bristling; its joint at the origin
  const rump = merge([
    recolor(segmentedAbdomen({ z0: -1.62, z1: 0.1, y0: -0.06, y1: 0, rx: 0.44, ry: 0.38, rings: 10, groove: 0.13, color: '#8a4418', bandColor: '#b86a2c', top: 1, bot: 0.9, radial: 18, arch: 0.07 }), (p, c) => { c.lerp(TMP.set(dark), 0.85 * S(p.y, 0.12, 0.26) * (1 - S(abs(p.x), 0.09, 0.17))); c.multiplyScalar(0.86 + 0.2 * sin(p.x * 23) * sin(p.z * 27)); }),
    ...hairs(R, V(0, 0.02, -0.76), V(0.42, 0.36, 0.78), 76, pale, 0.21, 0.011),
  ]);
  // one jaw (hinge at the origin): a swollen bulb of muscle, a hooked upper blade with teeth, and (its own mesh) the lower blade that shuts on it
  const jaw = (s) => ({
    upper: merge([
      loft([{ z: -0.04, rx: 0.12, ry: 0.13, color: dark, ao: 0.75 }, { z: 0.1, y: 0.02, rx: 0.205, ry: 0.27, color: tan }, { z: 0.32, y: 0.01, rx: 0.215, ry: 0.28, color: '#8a3c14' }, { z: 0.54, y: 0.0, rx: 0.16, ry: 0.2, color: horn }, { z: 0.64, y: 0.04, rx: 0.09, ry: 0.1, color: bone, ao: 0.9 }], 14),
      recolor(taperedLimb([V(0, 0.08, 0.52), V(s * 0.02, 0.16, 0.8), V(s * 0.0, 0.1, 1.06), V(-s * 0.05, -0.08, 1.2)], [0.13, 0.1, 0.066, 0.006], horn, 9), (p, c) => c.lerp(TMP.set(bone), S(p.z, 0.75, 1.08))),
      ...[0.66, 0.78, 0.9, 1.0].map((z, i) => paintWithUV(rodGeo(V(0, 0.07, z), V(-s * 0.01, -0.06 - (i % 2) * 0.04, z + 0.05), 0.042 - i * 0.004, 0.004, 5), bone)),
      ...hairs(R, V(0, 0.02, 0.26), V(0.2, 0.27, 0.24), 20, pale, 0.2, 0.012),
    ]),
    lower: merge([
      recolor(taperedLimb([V(0, 0, -0.06), V(s * 0.02, -0.07, 0.2), V(0, -0.05, 0.42), V(-s * 0.03, 0.1, 0.58)], [0.1, 0.092, 0.06, 0.005], horn, 9), (p, c) => c.lerp(TMP.set(bone), S(p.z, 0.2, 0.48))),
      ...[0.14, 0.26, 0.37].map((z, i) => paintWithUV(rodGeo(V(0, -0.03, z), V(0, 0.09 + (i % 2) * 0.03, z + 0.03), 0.04 - i * 0.005, 0.004, 5), bone)),
    ]),
  });
  // its arms: as thick as legs and longer, a pale pad at the end that grips
  const arm = {
    upper: merge([taperedLimb([V(0, 0, 0), V(0.05, 0.06, 0.36), V(0, 0, 0.78)], [0.09, 0.115, 0.08], tan, 9), ...hairs(R, V(0, 0.02, 0.4), V(0.1, 0.1, 0.34), 16, pale, 0.2, 0.011)]),
    fore: merge([taperedLimb([V(0, 0, 0), V(0, 0.03, 0.3), V(0, 0, 0.66), V(0, -0.02, 0.8)], [0.08, 0.09, 0.07, 0.06], '#7a3412', 9), ball(0, -0.02, 0.84, 0.075, 0.07, 0.08, pale, 10), ...hairs(R, V(0, 0, 0.4), V(0.08, 0.08, 0.36), 18, pale, 0.24, 0.011)]),
  };
  const feeler = (s) => merge([taperedLimb([V(0, 0, 0), V(s * 0.3, 0.26, 0.3), V(s * 0.52, 0.16, 0.8), V(s * 0.56, -0.1, 1.2)], [0.045, 0.036, 0.028, 0.006], '#c07030', 6), ...Array.from({ length: 9 }, (_, i) => { const u = 0.15 + i * 0.09, p = V(s * 0.56 * sin(u * 1.7), 0.3 * sin(u * 3.1), 1.15 * u); return paintWithUV(rodGeo(p, p.clone().add(V(s * 0.06, 0.13, -0.05)), 0.008, 0.0015, 3), pale); })]);
  const femur = (l) => merge([taperedLimb([V(0, 0, 0), V(l * 0.25, 0.02, 0), V(l * 0.75, 0.01, 0), V(l, 0, 0)], [0.08, 0.1, 0.07, 0.062], tan, 9), ball(l, 0, 0, 0.068, 0.068, 0.068, dark, 9), ...hairs(R, V(l * 0.5, 0.02, 0), V(l * 0.4, 0.07, 0.07), 11, pale, 0.2, 0.011)]);
  const shin = (l) => merge([banded(taperedLimb([0, 0.12, 0.35, 0.6, 0.82, 0.94, 1].map((u) => V(u * l, 0.04 * sin(u * PI), 0)), [0.062, 0.066, 0.05, 0.036, 0.026, 0.02, 0.005], tan, 8), [[-1, dark], [0.1 * l, '#b86a2c'], [0.62 * l, dark]]), ...Array.from({ length: 12 }, (_, i) => { const u = 0.12 + i * 0.065, q = i % 3 - 1; return paintWithUV(rodGeo(V(u * l, 0.03, 0), V(u * l + 0.05, 0.16 - 0.1 * abs(q), q * 0.15), 0.01, 0.0015, 3), i % 2 ? pale : dark); })]);
  return { body, eye, rump, jaws: [jaw(-1), jaw(1)], arm, feelL: feeler(-1), feelR: feeler(1), femurs: [0.62, 0.7, 0.86].map(femur), shins: [0.96, 1.06, 1.36].map(shin) };
}
const CAMEL = { jaw: V(0.2, 0.66, 0.5), waist: V(0, 0.58, -0.36) };
export function buildCamelSpider({ dead = false } = {}) {
  const G = (GEO.camel ||= camelParts()), M = mats();
  const outer = new THREE.Group(), body = new THREE.Group(), rump = new THREE.Group();
  outer.add(body); body.add(new THREE.Mesh(G.body, M.chitin), rump);
  rump.position.copy(CAMEL.waist); rump.add(new THREE.Mesh(G.rump, M.velvet));
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = dead ? null : eyeGroup(body, [eye]); if (dead) body.add(eye);
  const jaws = [-1, 1].map((s, j) => { const up = new THREE.Group(), low = new THREE.Group(); up.position.set(s * CAMEL.jaw.x, CAMEL.jaw.y, CAMEL.jaw.z); low.position.set(0, -0.12, 0.54); low.name = 'jaw'; up.add(new THREE.Mesh(G.jaws[j].upper, M.shell), low); low.add(new THREE.Mesh(G.jaws[j].lower, M.shell)); body.add(up); return { up, low, s }; });
  const arms = [-1, 1].map((s) => { const up = new THREE.Group(), fore = new THREE.Group(); up.position.set(s * 0.36, 0.62, 0.36); fore.position.z = 0.78; up.add(new THREE.Mesh(G.arm.upper, M.velvet), fore); fore.add(new THREE.Mesh(G.arm.fore, M.velvet)); body.add(up); return { up, fore, s, x: { x: 0, v: 0 }, y: { x: 0, v: 0 }, f: { x: 0, v: 0 } }; });
  const ants = feelers(body, (s) => (s < 0 ? G.feelL : G.feelR), M.chitin, 0.36, 0.56, 0.2);
  const { legs, gait } = sixLegs(body, [[0.62, 0.96, 0.36, 0.56, 0.06, 1.12, 0.5], [0.7, 1.06, 0.34, 0.54, -0.12, 1.26, -0.36], [0.86, 1.36, 0.28, 0.54, -0.3, 1.14, -1.34]].map(([L1, L2, x, y, z, rx, rz], i) => ({ femur: G.femurs[i], tibia: G.shins[i], L1, L2, x, y, z, rx, rz })), M.chitin, { stride: 0.7, stepH: 0.3, stepDur: 0.1 });
  if (dead) {
    // a husk on its back: legs drawn in over it, jaws fallen open, and its rump split where something is coming
    for (const L of legs) { L.swing.rotation.y = L.s > 0 ? 0.5 - L.pair * 0.5 : PI - 0.5 + L.pair * 0.5; L.femur.rotation.z = -1.1 - 0.12 * L.pair; L.knee.rotation.z = -1.5; }
    for (const q of arms) { q.up.rotation.set(0.5, q.s * 0.4, 0); q.fore.rotation.x = 1.9; } for (const q of jaws) { q.up.rotation.set(-0.3, q.s * 0.25, 0); q.low.rotation.x = 0.8; }
    rump.rotation.x = 0.16; body.rotation.z = 2.72; body.position.y = 0.98;
    const tail = new THREE.Object3D(); tail.position.set(0, 0.06, -1.5); rump.add(tail);
    return { body: outer, face: new THREE.Group(), anim: null, rig: { body, tail } };
  }
  const tilt = { x: 0, v: 0 }, high = { x: 0, v: 0 }, lag = { x: 0, v: 0 }, sag = { x: 0, v: 0 }, turn = { x: 0, v: 0 }, stuck = LOOK.num('bug-attack-mantis-stuck', 0.15);
  let t = 0, k = 0, saw = 0, rocked = 0;
  // its bite (attack-motion "swipe", the mantis's own timing): it stops and rears on its hind legs, arms flung wide, jaws gaping and sawing
  // turn about with a rattle; they stop, wide open; then it falls on you, arms slapping in and all four blades shut. Landed, it shakes what it
  // has; missed, it is down on its chin with its jaws locked shut before it drags itself up
  const anim = (dt, e) => {
    t += dt;
    k += (min(1, hypot(e.vel.x, e.vel.z) * 6) - k) * (1 - Math.exp(-9 * dt));
    const A = e.atk, ph = A ? A.phase : 'idle', ek = e?.entryK || 0;
    let rear = 0, bite = 0, gape = 0.16 + 0.1 * k, wide = 0, z = 0, y = 0, rx = 0, len = 1, shake = 0, worry = 0, rattle = 0.35 + 0.4 * k, hug = 0;
    if (ph === 'build') {
      rear = coil(A.k, A.style.hold, A.style.over) * A.vary; wide = rear; gape = mix(gape, 0.95, min(1.1, rear)); shake = A.still ? 0 : quiver(A.k, A.t, e.phase) * A.quiet; rattle = A.still ? 0 : 1.6;
      z = -0.22 * rear; y = 0.3 * rear; rx = -0.62 * rear + (lockBeat(A) ? 0.12 : 0);
    } else if (ph === 'swing') {   // (tested on its first frame, as the mantis's is: the blades are shut from that frame on)
      const b = 1 + A.tier.over; bite = 1; gape = -0.06; rattle = 0; hug = 1; z = 0.62 * A.vary * b; y = -0.1; rx = 0.2 * b; len = 1 + (A.tier.stretch - 1) * 0.6 * b;
    } else if (ph === 'recoil') {
      const span = max(1e-3, A.len - A.style.follow), E = A.tier.end, q = A.hit ? min(1, A.k / E) : clamp((A.k * span - stuck) / max(1e-3, E * span - stuck), 0, 1), h = 1 - S(q, 0, 1), rock = sin(PI * q);
      bite = h; hug = h; gape = mix(0.16, -0.06, h) + 0.5 * rock * (A.hit ? 0.3 : 1); rattle = 0.4 * q; z = 0.55 * A.vary * h - 0.12 * rock; y = -0.1 * h; rx = (A.hit ? 0.12 : 0.3) * h - 0.2 * rock; worry = A.hit ? h * sin(t * 34) : 0; len = 1 - A.tier.squash * 0.6 * rock;
    }
    if (ph === 'swing') { tilt.x = rx; tilt.v = high.v = 0; high.x = y; } else { spring(tilt, rx, 0.04, 2, dt); spring(high, y, 0.04, 2, dt); }
    const step = t * (4 + 15 * k) + e.phase, calm = ph === 'idle' ? 1 : 0;
    e.lookAt = true;   // (asks enemies.js for e.look: which way the jelly lies from where it faces)
    rocked += ((e.rock || 0) - rocked) * (1 - Math.exp(-6 * dt));
    const rocking = sin(t * LOOK.num('mantis-rock-rate', 5) + e.phase) * rocked * calm, bodyY = high.x + abs(sin(step)) * 0.035 * k * calm;
    body.position.set(0, bodyY, z);
    body.rotation.set(tilt.x - 0.12 * ek, rocking * 0.6 + worry * 0.16, sin(step) * 0.035 * k * calm + rocking * 0.2 + worry * 0.12 + shake * 0.03);
    stretch(body, len);
    gait.update(dt, e, { bodyY, bend: 0.5 * rear + 0.5 * bite, skidZ: -z * 0.85, trigPhase: step, trigAmp: k });
    // the jaws: one forward as the other goes back, sawing; wide to strike; shut
    saw += dt * (9 + 34 * rattle);
    spring(turn, clamp(e.look || 0, -0.5, 0.5) * calm, 0.06, 2, dt);
    for (const J of jaws) {
      const pull = sin(saw + (J.s > 0 ? PI : 0)), bitten = ph === 'swing' ? 0 : 0.5 * rattle * (0.5 + 0.5 * pull) * 0.22;
      J.up.position.z = CAMEL.jaw.z + 0.075 * pull * min(1, rattle);
      J.up.rotation.set(-0.42 * max(0, gape) + 0.1 * bite - 0.05 * pull * rattle, J.s * (0.04 + 0.26 * max(0, gape - 0.2) - 0.05 * bite) + turn.x * 0.5, 0);
      J.low.rotation.x = 1.05 * max(0, gape) + bitten - 0.08 * bite;
    }
    // the arms: up before its face, patting the air as it runs; flung out and up; slapped in round you
    for (const q of arms) {
      const pat = sin(step * 0.8 + (q.s > 0 ? 1.9 : 0));
      if (ph === 'swing') { q.x.x = 0.3; q.y.x = -0.34; q.f.x = 0.24; q.x.v = q.y.v = q.f.v = 0; }
      else { spring(q.x, -0.42 + 0.16 * pat * (0.4 + k) - 0.85 * wide + 0.6 * hug, 0.06, 1.8, dt); spring(q.y, 0.24 + 0.95 * wide - 0.55 * hug + 0.05 * pat, 0.06, 1.8, dt); spring(q.f, 0.5 + 0.2 * pat * k - 0.95 * wide - 0.2 * hug, 0.05, 1.7, dt); }
      q.up.rotation.set(q.x.x + shake * 0.07 * q.s, q.s * q.y.x + turn.x * 0.4, 0); q.fore.rotation.set(q.f.x, -q.s * (0.18 * (1 - wide) + 0.4 * hug), 0);
    }
    for (const a of ants) { spring(a.x, 0.16 * sin(t * (3 + 5 * k) + a.s * 1.4) - 0.5 * wide + 0.3 * bite, 0.06, 1.8, dt); spring(a.y, 0.2 * sin(t * 2.3 + a.s) * a.s + a.s * 0.4 * wide, 0.06, 1.8, dt); a.p.rotation.set(a.x.x, a.y.x, 0); }
    // the rump drags behind its turns, and slaps down as it falls on you
    spring(lag, -gait.turnRate * 0.07 + sin(step) * 0.07 * k, 0.1, 1.7, dt); spring(sag, 0.1 - 0.5 * rear * 0.6 + 0.55 * bite + 0.04 * sin(t * 2.1), 0.07, 1.6, dt);
    rump.rotation.set(sag.x, lag.x, 0); rump.scale.set(1 + 0.02 * sin(t * 2.6), 1 + 0.035 * sin(t * 2.6), 1);
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = k = saw = rocked = 0; for (const q of [tilt, high, lag, sag, turn, ...arms.flatMap((q) => [q.x, q.y, q.f])]) q.x = q.v = 0; calmFeelers(ants); gait.reset(); stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, sounds: { swatWind: 'camelRattle', swat: 'camelBite' }, deathParts: legs.map((L) => L.hip), deathRig: { limbs: legs.map((L) => L.hip), detach: [rump, ...jaws.map((J) => J.up), ...arms.map((q) => q.up)], eyes: face } };
}

// ------------------------------------------------------------------ salt worm
// What lives in the camel spider: long, pale and ringed, wet with brine, salt grown on it in cubes, with a mouth like a lamprey's. It comes out
// of the split in the husk and whips as the horsehair worm does (critters.js buildWorm moves it)
function wormParts() {
  const R = seeded(331), pale = '#e8c4b4', wet = '#b0707a';
  // one ring of it along +z (a unit long, a unit round): a fat fold, a pinched seam, two rows of warts, a grain of salt
  const bead = merge([
    recolor(loft([{ z: -0.5, rx: 0.86, ry: 0.86, color: wet, ao: 0.7 }, { z: -0.3, rx: 1.03, ry: 1.03, color: pale }, { z: 0, rx: 1.12, ry: 1.12, color: pale }, { z: 0.3, rx: 1.03, ry: 1.03, color: pale }, { z: 0.5, rx: 0.86, ry: 0.86, color: wet, ao: 0.7 }], 12, { capStart: false, capEnd: false }), (p, c) => c.lerp(TMP.set('#7a3044'), 0.5 * S(p.y, 0.5, 1.05) * (0.6 + 0.4 * sin(p.x * 9)))),
    ...[0.5, 1.7, 2.9, 4.2, 5.4].map((a) => ball(cos(a) * 1.06, sin(a) * 1.06, 0.05, 0.2, 0.2, 0.16, wet, 6)),
    ...[1.1, 3.6].map((a) => paintWithUV(new THREE.BoxGeometry(0.3, 0.3, 0.16).rotateZ(a + 0.4).rotateX(0.5).translate(cos(a) * 1.1, sin(a) * 1.1, 0.1), '#fbf6f0')),
  ]);
  const head = merge([
    loft([{ z: -0.5, rx: 1.0, ry: 1.0, color: pale }, { z: 0.1, rx: 1.7, ry: 1.7, color: pale }, { z: 0.5, rx: 1.95, ry: 1.95, color: wet }, { z: 0.62, rx: 1.75, ry: 1.75, color: '#7a2038' }, { z: 0.45, rx: 1.2, ry: 1.2, color: '#4a0c1c', ao: 0.7 }, { z: 0.1, rx: 0.4, ry: 0.4, color: '#1a0408', ao: 0.5 }], 16),
    ...Array.from({ length: 12 }, (_, i) => { const a = i / 12 * 2 * PI, q = i % 2 ? 1.62 : 1.3; return paintWithUV(rodGeo(V(cos(a) * q, sin(a) * q, 0.5), V(cos(a) * q * 0.5, sin(a) * q * 0.5, 0.86), 0.2, 0.01, 5), '#fff4e0'); }),
    ...halite(R, V(0, 0, -0.1), V(1.5, 1.5, 0.3), 7, 0.5),
  ]);
  return { bead, head };
}
export function buildSaltWorm() {
  const G = (GEO.worm ||= wormParts());
  if (!MAT.worm) { MAT.worm = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2 }); standOut(MAT.worm, { base: 0.3, rim: 0.6, sheen: 0.16 }); }
  return buildWorm({ carcass: buildCamelSpider({ dead: true }), skin: MAT.worm, bead: G.bead, head: G.head, thick: LOOK.num('salt-worm-thick', 0.1) });
}

// ------------------------------------------------------------------ bombardier beetle
// A bombardier beetle: rust-red before, blue-black behind, wing cases ribbed and cut off short so its rump can aim. In there it mixes two
// things that boil when they meet. It turns its back on you to use it.
function bombardierParts() {
  const R = seeded(353), rust = '#c04a14', dark = '#2a0c08', blue = '#1c3a6a', ink = '#0c1626', amber = '#f0a040';
  const body = recolor(merge([
    loft([{ z: -0.74, y: 0.42, rx: 0.4, ry: 0.2, color: ink, ao: 0.7 }, { z: -0.5, y: 0.4, rx: 0.56, ry: 0.27, color: ink }, { z: 0, y: 0.4, rx: 0.57, ry: 0.28, color: ink }, { z: 0.34, y: 0.42, rx: 0.4, ry: 0.24, color: ink }, { z: 0.44, y: 0.43, rx: 0.2, ry: 0.16, color: dark, ao: 0.7 }], 18),   // the trunk, under its cases
    // a heart of a shield, pinched behind and rimmed, a groove down it; the head low and long before it
    loft([{ z: 0.42, y: 0.45, rx: 0.22, ry: 0.17, color: dark, ao: 0.75 }, { z: 0.5, y: 0.47, rx: 0.3, ry: 0.22, color: rust }, { z: 0.72, y: 0.48, rx: 0.38, ry: 0.25, top: 1.1, color: rust }, { z: 0.86, y: 0.47, rx: 0.34, ry: 0.23, color: rust }, { z: 0.94, y: 0.45, rx: 0.2, ry: 0.16, color: dark, ao: 0.7 }], 18),
    loft([{ z: 0.92, y: 0.43, rx: 0.17, ry: 0.14, color: dark, ao: 0.75 }, { z: 1.04, y: 0.44, rx: 0.26, ry: 0.18, color: rust }, { z: 1.2, y: 0.42, rx: 0.24, ry: 0.16, color: rust }, { z: 1.34, y: 0.38, rx: 0.15, ry: 0.1, color: amber }, { z: 1.38, y: 0.37, rx: 0.08, ry: 0.06, color: dark }], 14),
    ...[-1, 1].flatMap((s) => [taperedLimb([V(s * 0.1, 0.36, 1.3), V(s * 0.17, 0.35, 1.48), V(s * 0.03, 0.35, 1.62)], [0.055, 0.045, 0.005], dark, 7), taperedLimb([V(s * 0.12, 0.32, 1.24), V(s * 0.24, 0.22, 1.4), V(s * 0.2, 0.18, 1.52)], [0.026, 0.024, 0.028], amber, 6)]),
    ...hairs(R, V(0, 0.48, 0.7), V(0.34, 0.24, 0.2), 16, amber, 0.1, 0.009),
  ]), (p, c) => { if (p.z > 0.45) c.multiplyScalar((0.82 + 0.2 * sin(p.x * 29) * sin(p.z * 31)) * (1 - 0.45 * (1 - S(abs(p.x), 0.01, 0.045)) * S(p.y, 0.6, 0.7))); });
  // a wing case on side s: seven ribs down it, cut off square behind, its edge pale
  const shell = (s) => recolor(sculpt(merge([loft([{ z: 0.42, x: s * 0.14, y: 0.6, rx: 0.12, ry: 0.06, color: ink }, { z: 0.3, x: s * 0.21, y: 0.6, rx: 0.25, ry: 0.15, color: blue }, { z: -0.06, x: s * 0.28, y: 0.58, rx: 0.33, ry: 0.22, color: blue }, { z: -0.46, x: s * 0.29, y: 0.55, rx: 0.34, ry: 0.21, color: blue }, { z: -0.72, x: s * 0.27, y: 0.52, rx: 0.3, ry: 0.17, color: blue }, { z: -0.78, x: s * 0.27, y: 0.5, rx: 0.27, ry: 0.13, color: ink, ao: 0.8 }], 40)]), (p) => { p.y += 0.014 * sin(abs(p.x) * 62) * S(p.y, 0.55, 0.66); }), (p, c) => { c.multiplyScalar(0.72 + 0.4 * (0.5 + 0.5 * sin(abs(p.x) * 62))); c.lerp(TMP.set(amber), 0.8 * S(-p.z, 0.72, 0.755)); });
  // its rump (joint at the origin): soft rings that slide out of each other, then the turret with two nozzles
  const rump = merge([
    segmentedAbdomen({ z0: -0.62, z1: 0.22, rx: 0.46, ry: 0.27, rings: 5, groove: 0.16, color: '#7a2410', bandColor: rust, bot: 0.9, radial: 18 }),
    loft([{ z: -0.5, rx: 0.24, ry: 0.17, color: dark, ao: 0.8 }, { z: -0.62, rx: 0.2, ry: 0.17, color: amber }, { z: -0.74, rx: 0.17, ry: 0.15, color: rust }, { z: -0.8, rx: 0.1, ry: 0.09, color: dark, ao: 0.7 }], 14),
    ...[-1, 1].map((s) => loft([{ z: -0.7, x: s * 0.08, rx: 0.06, ry: 0.06, color: dark }, { z: -0.84, x: s * 0.09, rx: 0.05, ry: 0.05, color: ink }, { z: -0.93, x: s * 0.1, rx: 0.085, ry: 0.085, color: ink }, { z: -0.9, x: s * 0.1, rx: 0.05, ry: 0.05, color: '#ff7020' }, { z: -0.8, x: s * 0.09, rx: 0.02, ry: 0.02, color: '#ff7020' }], 10)),
    ...hairs(R, V(0, 0, -0.3), V(0.42, 0.26, 0.3), 18, amber, 0.1, 0.009),
  ]);
  const eye = merge([-1, 1].map((s) => ball(s * 0.225, 0.5, 1.12, 0.07, 0.08, 0.085, '#100808', 12)));
  const feeler = (s) => { const pts = Array.from({ length: 12 }, (_, i) => { const u = i / 11; return V(s * (0.06 + 0.95 * sin(u * 1.4)), 0.24 * sin(u * 2.6), 0.75 * sin(u * 2.1)); }); return merge([taperedLimb(pts, pts.map((_, i) => 0.036 - 0.0024 * i), amber, 6), ...pts.slice(2, 11).map((p, i) => ball(p.x, p.y, p.z, 0.034 - 0.0018 * i, 0.034 - 0.0018 * i, 0.034 - 0.0018 * i, rust, 6))]); };
  const femur = (l) => merge([taperedLimb([V(0, 0, 0), V(l * 0.3, 0.02, 0), V(l * 0.8, 0.01, 0), V(l, 0, 0)], [0.075, 0.105, 0.07, 0.06], amber, 9), ball(l, 0, 0, 0.066, 0.066, 0.066, dark, 9)]);
  const shin = (l) => merge([taperedLimb([V(0, 0, 0), V(l * 0.55, 0.01, 0), V(l * 0.62, 0, 0)], [0.052, 0.046, 0.05], rust, 8), taperedLimb([V(l * 0.6, 0, 0), V(l * 0.8, -0.01, 0), V(l * 0.96, 0, 0), V(l, -0.03, 0)], [0.034, 0.03, 0.024, 0.006], amber, 6), ...[0.25, 0.4, 0.52, 0.62].flatMap((u) => [-1, 1].map((q) => paintWithUV(rodGeo(V(l * u, 0, 0), V(l * u + 0.09, -0.02, q * 0.07), 0.014, 0.002, 4), dark)))]);
  return { body, shells: [shell(-1), shell(1)], rump, eye, feelL: feeler(-1), feelR: feeler(1), femurs: [0.5, 0.52, 0.62].map(femur), shins: [0.72, 0.76, 0.98].map(shin) };
}
// what it fires: a gout of the stuff at the boil, bubbles crowding out of it, scum and burning corruption drawn out over it as it flies. A unit round, flying along +z
function boilParts() {
  const R = seeded(367), tear = (q) => sculpt(new THREE.SphereGeometry(q, 30, 20), (p) => { const b = S(-p.z / q, 0, 1), n = 1 + 0.1 * sin(p.x * 5 + 2) * sin(p.y * 6) * sin(p.z * 5 + 1); p.x *= n * (1 - 0.55 * b); p.y *= n * (1 - 0.55 * b); p.z *= n * (1 + 0.95 * b); });
  const skin = wingTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#b8400c'; g.fillRect(0, 0, w, h);
    const round = (x, y, q, a, b) => { for (const k of [-w, 0, w]) { const c = g.createRadialGradient(x + k, y, 0, x + k, y, q); c.addColorStop(0, a); c.addColorStop(1, b); g.fillStyle = c; g.fillRect(x + k - q, y - q, q * 2, q * 2); } };
    for (let i = 0; i < 70; i++) round(R() * w, R() * h, 20 + R() * 50, R() > 0.45 ? 'rgba(255,176,50,.6)' : 'rgba(70,14,6,.6)', 'rgba(160,50,10,0)');
    for (let i = 0; i < 110; i++) { const x = R() * w, y = R() * h, q = 3 + R() * 11; g.fillStyle = 'rgba(255,214,120,.5)'; g.beginPath(); g.arc(x, y, q, 0, 7); g.fill(); g.strokeStyle = 'rgba(90,20,6,.9)'; g.lineWidth = 2; g.stroke(); g.fillStyle = 'rgba(255,255,240,.95)'; g.beginPath(); g.arc(x - q * 0.3, y - q * 0.35, q * 0.28, 0, 7); g.fill(); }
  });
  const foam = Array.from({ length: 30 }, () => { const h = 2 * R() - 1, a = R() * 2 * PI, w = Math.sqrt(1 - h * h), z = sin(a) * w, back = S(-z, 0, 1), q = 0.08 + R() * 0.17; return ball(cos(a) * w * (1 - 0.5 * back), h * (1 - 0.5 * back), z * (1 + 0.8 * back), q, q, q, R() > 0.4 ? '#ffd890' : '#f08030', 8); });
  const drops = Array.from({ length: 9 }, (_, i) => { const a = i * 2.4, z = -2.0 - R() * 1.6, q = 0.09 + R() * 0.13; return ball(cos(a) * 0.4 * R(), sin(a) * 0.4 * R(), z, q, q, q * 1.8, '#ffb850', 8); });
  const veins = Array.from({ length: 7 }, (_, i) => { const a = i / 7 * 2 * PI + R() * 0.4, pts = Array.from({ length: 9 }, (_, j) => { const u = j / 8, z = 0.7 - u * 2.3, w = z > 0 ? Math.sqrt(1 - z * z) : 1 - 0.55 * S(-z, 0, 1.7) * 1.2, b = a + 0.5 * sin(u * 5 + i); return V(cos(b) * w * 1.03, sin(b) * w * 1.03, z); }); return taperedLimb(pts, pts.map((_, j) => 0.045 * sin((j + 0.5) / 9 * PI) + 0.004), '#ffffff', 4); });
  return { heart: tear(1), skin, foam: merge([...foam, ...drops]), veins: merge(veins) };
}
export function makeBoil() {
  const G = (GEO.boil ||= boilParts()), g = new THREE.Group();
  if (!MAT.boil) { MAT.boil = new THREE.MeshStandardMaterial({ map: G.skin, emissiveMap: G.skin, emissive: 0xffffff, emissiveIntensity: LOOK.num('boil-heat', 0.9), roughness: 0.2 }); standOut(MAT.boil, { base: 0.2, rim: 0.9 }); }
  const foam = new THREE.Mesh(G.foam, mats().shell); foam.name = 'foam';
  g.add(new THREE.Mesh(G.heart, MAT.boil), foam, new THREE.Mesh(G.veins, burn()));
  return g;
}
export function buildBombardier() {
  const G = (GEO.bombardier ||= bombardierParts()), M = mats();
  if (!MAT.case) { MAT.case = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.45, clearcoat: 0.8, clearcoatRoughness: 0.15 }); standOut(MAT.case, { base: 0.22, rim: 0.5, sheen: 0.16 }); }
  const outer = new THREE.Group(), body = new THREE.Group(), rump = new THREE.Group();
  outer.add(body); body.add(new THREE.Mesh(G.body, M.chitin), rump);
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = eyeGroup(body, [eye]);
  const shells = [-1, 1].map((s, j) => { const p = new THREE.Group(); p.position.set(s * 0.1, 0.62, 0.4); const m = new THREE.Mesh(G.shells[j], MAT.case); m.position.set(-s * 0.1, -0.62, -0.4); p.add(m); body.add(p); return { p, s }; });
  rump.position.set(0, 0.42, -0.62); rump.add(new THREE.Mesh(G.rump, M.chitin));
  const boil = makeBoil(); boil.name = 'boil'; rump.add(boil); outer.userData.throws = { key: 'boil', make: makeBoil };
  const ants = feelers(body, (s) => (s < 0 ? G.feelL : G.feelR), M.matte, 0.14, 0.52, 1.2);
  const { legs, gait } = sixLegs(body, [[0.5, 0.72, 0.28, 0.4, 0.68, 0.96, 1.0], [0.52, 0.76, 0.4, 0.38, 0.12, 1.16, 0.06], [0.62, 0.98, 0.4, 0.38, -0.3, 1.08, -1.0]].map(([L1, L2, x, y, z, rx, rz], i) => ({ femur: G.femurs[i], tibia: G.shins[i], L1, L2, x, y, z, rx, rz })), M.chitin, { stride: 0.5, stepH: 0.2, stepDur: 0.13 });
  const aim = { x: 0, v: 0 }, swing = { x: 0, v: 0 }, out = { x: 0, v: 0 }, lift = { x: 0, v: 0 };
  let t = 0, k = 0;
  // its shot (attack-motion "throw"; words.js charge-shot, boil): it shuffles right round, rump up, and the turret slides out and hunts for you,
  // swelling, shuddering harder as it heats; at the lock it sets; then it goes off in a string of cracks, each one kicking it along the ground,
  // wing cases jumping. Spent, it lets the rump down, smoking, and comes round to look
  const anim = (dt, e) => {
    t += dt;
    k += (min(1, hypot(e.vel.x, e.vel.z) * 8) - k) * (1 - Math.exp(-8 * dt));
    const A = e.atk, ph = A ? A.phase : 'idle', heat = ph === 'build' ? e.ballK || 0 : 0, set = ph === 'build' && A.lockT >= 0, ek = e?.entryK || 0;
    let plant = 0, kick = 0, bell = 0, len = 1, shake = 0, pop = 0, spent = 0;
    if (ph === 'build') { plant = S(A.k, 0.05, 0.4); shake = (A.still ? 0.3 : 1) * heat * heat * A.quiet; }
    else if (ph === 'swing') { const s = snap(min(1, A.pt / A.style.strike), A.tier.over); plant = 1; kick = s; pop = s; len = A.smear ? 1 + (knobs().smear - 1) * 0.6 : 1 + (A.tier.stretch - 1) * min(1, s); }
    else if (ph === 'recoil') { const u = min(1, A.k / A.tier.end), jets = max(0, 1 - u * 1.9); plant = 1 - S(u, 0.45, 1); kick = (1 - S(u, 0.1, 0.9)) * (1 + 0.35 * abs(sin(A.pt * 42)) * jets); pop = jets * abs(sin(A.pt * 42)); bell = recoilBell(u); spent = sin(PI * u); len = 1 - A.tier.squash * bell; }
    const step = t * (2.6 + 10 * k) + e.phase, hot = sin(t * (24 + 30 * heat)), bodyY = abs(sin(step)) * 0.02 * k + 0.16 * plant - 0.06 * bell;
    spring(lift, 0.3 * plant - 0.12 * bell, 0.07, 1.9, dt);
    body.position.set(0, bodyY, 0.5 * knobs().recoilKick * kick);   // (its back is to you: the kick sends it the way it faces)
    body.rotation.set(lift.x - 0.16 * kick - 0.12 * ek, 0, sin(step) * LOOK.num('beetle-roll', 0.05) * k + shake * hot * 0.02 + A?.side * 0.1 * bell || 0);
    stretch(body, len);
    gait.update(dt, e, { bodyY, bend: 0.6 * plant, skidZ: -0.2 * kick, trigPhase: step, trigAmp: k });
    // the rump: tucked in as it walks; out, up and hunting; steady once it has locked; blown in by each jet
    spring(out, 0.34 * plant - 0.3 * pop, 0.035, 1.8, dt); spring(aim, -lift.x - 0.2 * plant + 0.2 * pop, 0.05, 1.8, dt); spring(swing, plant && !set ? 0.4 * sin(t * 5.2) * (1 - heat) : -gait.turnRate * 0.05, 0.05, 1.8, dt);
    rump.position.set(0, 0.42, -0.62 - out.x); rump.rotation.set(aim.x + shake * hot * 0.03, swing.x, 0);
    const fat = 1 + 0.2 * heat + 0.07 * shake * hot - 0.16 * pop + 0.05 * spent * sin(t * 20); rump.scale.set(fat, fat, 1 + 0.12 * heat);
    // the gout at its nozzles, boiling out of them, gone the frame it is fired (never quite nothing, so it is always drawn: the warm-up has it)
    const load = max(0.001, S(heat, 0.18, 1) * LOOK.num('boil-size', 0.4) * (1 + 0.09 * shake * sin(t * 47)));
    boil.position.set(0, 0, -0.9 - 0.75 * load); boil.scale.set(load, load, load); boil.rotation.set(0, PI, t * 2.2);
    for (const W of shells) W.p.rotation.set(0.05 * heat + 0.12 * pop, W.s * -(0.05 * heat + 0.16 * pop), W.s * (0.07 * heat + 0.025 * shake * hot + 0.3 * pop));
    for (const a of ants) { spring(a.x, 0.14 * sin(t * (2 + 6 * k) + a.s * 1.6) * (1 - plant) + 0.35 * plant - 0.5 * pop, 0.06, 1.8, dt); spring(a.y, a.s * (0.12 * sin(t * 1.7 + a.s) - 0.5 * plant), 0.07, 1.8, dt); a.p.rotation.set(a.x.x, a.y.x, 0); }
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = k = 0; for (const q of [aim, swing, out, lift]) q.x = q.v = 0; calmFeelers(ants); gait.reset(); stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); rump.scale.set(1, 1, 1); restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, deathParts: shells.map((W) => W.p), deathRig: { limbs: legs.map((L) => L.hip), detach: [...shells.map((W) => W.p), rump], eyes: face } };
}

// ------------------------------------------------------------------ shore earwig
// A shore earwig: long, flat and quick, a pair of tongs for a tail. It comes in low with them trailing, then throws them over its own head.
const EAR = 4, RING = 0.27;   // the joints of its tail, and how long each is
function earwigParts() {
  const R = seeded(389), red = '#8a3a14', dark = '#260e08', straw = '#e8b868', horn = '#4a1408';
  const body = merge([
    loft([{ z: -0.5, y: 0.3, rx: 0.24, ry: 0.13, color: dark, ao: 0.75 }, { z: -0.36, y: 0.31, rx: 0.29, ry: 0.16, color: red }, { z: -0.1, y: 0.32, rx: 0.3, ry: 0.17, color: dark }, { z: 0.2, y: 0.32, rx: 0.28, ry: 0.16, color: red }, { z: 0.3, y: 0.31, rx: 0.16, ry: 0.11, color: dark, ao: 0.7 }], 14),
    recolor(loft([{ z: 0.26, y: 0.34, rx: 0.2, ry: 0.11, color: dark, ao: 0.8 }, { z: 0.32, y: 0.35, rx: 0.3, ry: 0.13, color: straw }, { z: 0.5, y: 0.35, rx: 0.3, ry: 0.14, color: straw }, { z: 0.6, y: 0.33, rx: 0.2, ry: 0.11, color: dark, ao: 0.75 }], 14), (p, c) => c.lerp(TMP.set(dark), 0.8 * (1 - S(abs(p.x), 0.1, 0.17)))),
    loft([{ z: 0.58, y: 0.32, rx: 0.13, ry: 0.1, color: dark, ao: 0.75 }, { z: 0.7, y: 0.33, rx: 0.24, ry: 0.15, color: red }, { z: 0.86, y: 0.31, rx: 0.22, ry: 0.14, color: red }, { z: 1.0, y: 0.28, rx: 0.12, ry: 0.08, color: straw }], 14),
    ...[-1, 1].flatMap((s) => [
      recolor(loft([{ z: 0.3, x: s * 0.12, y: 0.44, rx: 0.1, ry: 0.04, color: dark }, { z: 0.18, x: s * 0.15, y: 0.46, rx: 0.17, ry: 0.07, color: '#b05a20' }, { z: -0.06, x: s * 0.15, y: 0.46, rx: 0.17, ry: 0.065, color: '#b05a20' }, { z: -0.16, x: s * 0.13, y: 0.44, rx: 0.13, ry: 0.035, color: dark }], 10), (p, c) => c.multiplyScalar(0.8 + 0.3 * sin(p.z * 40 + p.x * 20) ** 2)),   // stubs of wing cases
      taperedLimb([V(s * 0.08, 0.27, 0.96), V(s * 0.12, 0.25, 1.1), V(s * 0.02, 0.24, 1.16)], [0.045, 0.036, 0.005], horn, 6),
    ]),
    ...hairs(R, V(0, 0.33, 0.1), V(0.28, 0.16, 0.5), 16, straw, 0.11, 0.009),
  ]);
  const eye = merge([-1, 1].map((s) => ball(s * 0.2, 0.37, 0.76, 0.06, 0.065, 0.075, '#0c0606', 10)));
  // the rings of its tail, each from its joint back along -z, wider than its waist, with a horn at each side
  const wide = [0.3, 0.34, 0.33, 0.3, 0.27], rings = Array.from({ length: EAR }, (_, i) => { const a = wide[i], b = wide[i + 1]; return merge([
    loft([{ z: 0.05, rx: a * 0.72, ry: a * 0.38, color: dark, ao: 0.6 }, { z: -0.02, rx: a, ry: a * 0.55, color: i % 2 ? red : '#6a2a10' }, { z: -RING * 0.42, rx: a * 1.05, ry: a * 0.58, color: red }, { z: -RING * 0.5, rx: a * 0.92, ry: a * 0.5, color: dark, ao: 0.7 }, { z: -RING * 0.58, rx: a * 1.03, ry: a * 0.56, color: red }, { z: -RING * 0.95, rx: b, ry: b * 0.54, color: straw }, { z: -RING, rx: b * 0.75, ry: b * 0.4, color: dark, ao: 0.65 }], 14),
    ...[-1, 1].map((s) => paintWithUV(rodGeo(V(s * a * 0.95, 0.02, -RING * 0.7), V(s * (a + 0.09), 0.05, -RING * 1.1), 0.03, 0.004, 4), dark)), ...hairs(R, V(0, 0, -RING / 2), V(a, a * 0.55, RING * 0.4), 5, straw, 0.12, 0.009),
  ]); });
  const stump = merge([loft([{ z: 0.03, rx: 0.2, ry: 0.11, color: dark, ao: 0.7 }, { z: -0.08, rx: 0.27, ry: 0.15, color: '#6a2a10' }, { z: -0.2, rx: 0.24, ry: 0.13, color: horn }, { z: -0.26, rx: 0.12, ry: 0.07, color: dark, ao: 0.7 }], 12)]);
  // one of the tongs, hinge at the origin: a stout root with teeth, bowed out, hooked in at the tip
  const tong = (s) => merge([
    recolor(taperedLimb([V(0, 0, 0.04), V(s * 0.05, 0, -0.14), V(s * 0.19, 0.02, -0.4), V(s * 0.17, 0.05, -0.66), V(s * 0.03, 0.06, -0.86), V(-s * 0.06, 0.05, -0.9)], [0.085, 0.095, 0.07, 0.054, 0.034, 0.004], '#a8481a', 9), (p, c) => c.lerp(TMP.set('#160604'), S(-p.z, 0.45, 0.8))),
    ...[[0.0, -0.1], [0.03, -0.2], [0.09, -0.36]].map(([x, z]) => paintWithUV(rodGeo(V(s * x, 0, z), V(s * (x - 0.13), 0, z - 0.03), 0.042, 0.004, 5), horn)),
  ]);
  const feeler = (s) => merge(Array.from({ length: 11 }, (_, i) => { const at = (j) => V(s * 0.74 * sin(j / 11 * 1.3), 0.2 * sin(j / 11 * 2.7), 0.72 * (j / 11)); return taperedLimb([at(i), at(i + 0.9)], [0.026 - 0.0014 * i, 0.03 - 0.0015 * i], i === 8 || i === 9 ? '#fff0d0' : i % 2 ? red : straw, 5); }));
  const femur = merge([taperedLimb([V(0, 0, 0), V(0.14, 0.01, 0), V(0.34, 0, 0)], [0.05, 0.066, 0.042], straw, 7)]), shin = merge([taperedLimb([V(0, 0, 0), V(0.24, 0.01, 0), V(0.36, 0, 0), V(0.46, -0.02, 0)], [0.04, 0.034, 0.022, 0.005], straw, 6), ...[0.1, 0.2, 0.28].map((x) => paintWithUV(rodGeo(V(x, 0, 0), V(x + 0.06, 0.02, 0.05), 0.012, 0.002, 3), dark))]);
  return { body, eye, rings, stump, tongs: [tong(-1), tong(1)], feelL: feeler(-1), feelR: feeler(1), femur, shin };
}
const TRAIL = [0.04, 0.06, 0.08, 0.1, 0.06], OVER = [0.74, 0.72, 0.68, 0.6, 0.34], NIP = [0.92, 0.88, 0.8, 0.66, 0.3];   // how far each joint of its tail bends (radians, up over its back): trailing, held over it, and struck down past its head
export function buildEarwig() {
  const G = (GEO.earwig ||= earwigParts()), M = mats();
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body); body.add(new THREE.Mesh(G.body, M.shell));
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = eyeGroup(body, [eye]);
  const tail = []; let from = body;
  for (let i = 0; i <= EAR; i++) { const j = new THREE.Group(); j.position.set(0, i ? 0 : 0.31, i ? -RING : -0.42); j.add(new THREE.Mesh(i < EAR ? G.rings[i] : G.stump, M.shell)); from.add(j); tail.push(j); from = j; }
  const tongs = [-1, 1].map((s, j) => { const p = new THREE.Group(); p.position.set(s * 0.1, 0, -0.2); p.add(new THREE.Mesh(G.tongs[j], M.shell)); p.name = 'tongs'; from.add(p); return { p, s }; });
  const ants = feelers(body, (s) => (s < 0 ? G.feelL : G.feelR), M.matte, 0.13, 0.36, 0.9);
  const { legs, gait } = sixLegs(body, [[0.42, 0.72, 0.62], [0.1, 0.8, 0.06], [-0.2, 0.74, -0.52]].map(([z, rx, rz]) => ({ femur: G.femur, tibia: G.shin, L1: 0.34, L2: 0.46, x: 0.22, y: 0.27, z, rx, rz })), M.shell, { stride: 0.4, stepH: 0.16, stepDur: 0.08 });
  const pose = TRAIL.map((x) => ({ x, v: 0 })), wag = { x: 0, v: 0 }, grip = { x: 0, v: 0 };
  let t = 0, k = 0;
  // its nip (attack-motion "nip"): close to you its tail comes up over its back, tongs opening, and hangs there trembling; its touch landing
  // throws it down past its head and shuts them; then it is off backwards, tail whipping
  const anim = (dt, e) => {
    t += dt;
    k += (min(1, hypot(e.vel.x, e.vel.z) * 6) - k) * (1 - Math.exp(-9 * dt));
    const A = e.atk, ph = A ? A.phase : 'idle', ek = e?.entryK || 0;
    let up = 0, nip = 0, jab = 0, dip = 0, len = 1, b = 0;
    if (ph === 'build') { up = coil(A.k, A.style.hold, A.style.over) * A.vary; dip = 0.16 * up; jab = -0.06 * up; }
    else if (ph === 'swing') { const s = snap(min(1, A.pt / A.style.strike), A.tier.over); nip = s; up = max(0, 1 - s); dip = 0.16 + 0.12 * s; jab = 0.3 * A.vary * s; len = 1 + (A.tier.stretch - 1) * min(1, s); }
    else if (ph === 'recoil') { b = settle(A.k, A.style.bounces, A.style.damp) * min(1, A.pt / 0.04); up = max(0, 0.8 - 1.6 * A.k); jab = -0.26 * b; dip = -0.16 * b; }
    if (e.resting && ph === 'idle') up = 0.3;   // (standing still in its bursts, it shows them to you)
    const step = t * (4 + 18 * k) + e.phase, bodyY = abs(sin(step)) * 0.02 * k;
    spring(wag, -gait.turnRate * 0.06 + sin(step * 0.5) * 0.12 * k + 0.25 * b * (A?.side || 1), 0.06, 1.6, dt);
    for (let i = 0; i <= EAR; i++) {
      const P = pose[i], want = TRAIL[i] * (1 - min(1, up + nip)) + OVER[i] * up + NIP[i] * nip + 0.03 * sin(t * 5 - i) + 0.1 * ek;
      if (nip > 0.2) { P.x = want; P.v = 0; } else spring(P, want, 0.035 + 0.01 * i, 1.8, dt);
      tail[i].rotation.set(P.x, wag.x * (0.5 + 0.2 * i), 0);
    }
    if (nip > 0.2) { grip.x = 0.62 * (1 - min(1, nip)); grip.v = 0; } else spring(grip, 0.1 + 0.52 * min(1, up) + 0.06 * sin(t * 26) * up + 0.2 * b, 0.03, 1.6, dt);
    for (const q of tongs) q.p.rotation.y = q.s * -(grip.x - 0.08);
    body.position.set(0, bodyY, jab); body.rotation.set(dip - 0.1 * ek, sin(step) * 0.06 * k, sin(step) * 0.03 * k);
    stretch(body, len);
    gait.update(dt, e, { bodyY, bend: 0.4 * up, skidZ: -jab * 0.7, trigPhase: step, trigAmp: k });
    for (const a of ants) { const w = e.resting ? 1 : 0; spring(a.x, 0.12 * sin(t * (4 + 6 * w) + a.s * 1.7) * (1 + w) - 0.4 * up + 0.4 * nip, 0.05, 1.9, dt); spring(a.y, 0.16 * sin(t * (3 + 4 * w) + a.s), 0.05, 1.9, dt); a.p.rotation.set(a.x.x, a.y.x - a.s * 0.3 * nip, 0); }
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = k = 0; pose.forEach((P, i) => { P.x = TRAIL[i]; P.v = 0; }); wag.x = wag.v = grip.x = grip.v = 0; calmFeelers(ants); gait.reset(); stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, deathParts: legs.map((L) => L.hip), deathRig: { limbs: legs.map((L) => L.hip), detach: [tail[1], ...ants.map((a) => a.p)], eyes: face } };
}

// ------------------------------------------------------------------ potter wasp, and its pots
// A potter wasp: black and rust, cream-ringed, with a stalk for a waist and a drop of an abdomen swinging at the end of it. It flies and stings as
// the Wasp does (critters.js buildWasp moves it)
function potterParts() {
  const R = seeded(401), black = '#120c0e', rust = '#b04014', cream = '#f8dc9c';
  const body = merge([
    loft([{ z: 0.68, y: 0.02, rx: 0.12, ry: 0.12, color: black, ao: 0.7 }, { z: 0.76, y: 0.04, rx: 0.28, ry: 0.27, color: black }, { z: 0.9, y: 0.02, rx: 0.27, ry: 0.27, color: rust }, { z: 1.02, y: -0.04, rx: 0.17, ry: 0.19, color: cream }, { z: 1.06, y: -0.08, rx: 0.08, ry: 0.1, color: black }], 16),
    ...[-1, 1].flatMap((s) => [taperedLimb([V(s * 0.07, -0.18, 1.0), V(s * 0.12, -0.32, 1.08), V(s * 0.02, -0.46, 1.1)], [0.05, 0.042, 0.005], '#5a1a0a', 7), taperedLimb([V(s * 0.07, 0.12, 1.0), V(s * 0.13, 0.34, 1.12), V(s * 0.22, 0.3, 1.34), V(s * 0.3, 0.02, 1.5), V(s * 0.26, -0.1, 1.46)], [0.03, 0.026, 0.034, 0.03, 0.008], black, 7), ball(s * 0.075, 0.13, 0.99, 0.045, 0.045, 0.045, cream, 8)]),
    ball(0, 0, 0.66, 0.15, 0.15, 0.13, black, 12), ball(0, -0.02, 0.06, 0.1, 0.1, 0.12, rust, 12),
    ...hairs(R, V(0, 0.04, 0.42), V(0.3, 0.3, 0.36), 56, '#8a5a34', 0.09, 0.009), ...hairs(R, V(0, 0.06, 0.86), V(0.26, 0.24, 0.12), 16, '#8a5a34', 0.07, 0.008),
  ]);
  const thoraxGeo = recolor(merge([loft([{ z: 0.0, y: 0, rx: 0.12, ry: 0.13, color: black, ao: 0.75 }, { z: 0.1, y: 0.02, rx: 0.25, ry: 0.24, color: black }, { z: 0.2, y: 0.05, rx: 0.31, ry: 0.28, color: cream }, { z: 0.25, y: 0.06, rx: 0.33, ry: 0.31, color: black }, { z: 0.46, y: 0.06, rx: 0.34, ry: 0.33, top: 1.06, color: black }, { z: 0.6, y: 0.04, rx: 0.28, ry: 0.27, color: rust }, { z: 0.68, y: 0.03, rx: 0.16, ry: 0.16, color: black, ao: 0.75 }], 18)]), (p, c) => { if (p.z > 0.26 && p.z < 0.56 && abs(abs(p.x) - 0.13) < 0.035 && p.y > 0.2) c.set(rust); });
  // the abdomen from its joint: a long thin stalk that swells into a bell, then the drop, ringed
  const gasterGeo = merge([
    loft([{ z: 0.02, rx: 0.075, ry: 0.075, color: rust, ao: 0.85 }, { z: -0.1, rx: 0.06, ry: 0.06, color: rust }, { z: -0.42, y: 0.03, rx: 0.075, ry: 0.075, color: rust }, { z: -0.56, y: 0.04, rx: 0.15, ry: 0.15, color: black }, { z: -0.63, y: 0.04, rx: 0.17, ry: 0.17, color: cream }, { z: -0.67, y: 0.04, rx: 0.13, ry: 0.13, color: black, ao: 0.7 }], 14),
    loft([[0, 0.12, black, 0.7], [0.05, 0.27, black], [0.16, 0.38, black], [0.24, 0.41, cream], [0.29, 0.415, black], [0.42, 0.38, rust], [0.5, 0.34, cream], [0.54, 0.32, black], [0.66, 0.24, rust], [0.78, 0.14, black], [0.88, 0.05, black, 0.8]].map(([z, r, color, ao = 1]) => ({ z: -0.66 - z, y: 0.02 - 0.1 * z, rx: r, ry: r * 0.98, color, ao })), 20),
    ...hairs(R, V(0, 0.02, -1.0), V(0.4, 0.39, 0.32), 16, '#8a5a34', 0.08, 0.008),
  ]);
  const wingShape = (len, k) => sheet(1, { len, wide: [0.3 * k, 0.12 * k], nu: 18, nv: 4, lo: (u) => k * (-0.05 - 0.23 * sin(PI * min(1, u * 0.7 + 0.12)) + 0.18 * S(u, 0.86, 1)), hi: (u) => k * (0.04 + 0.05 * sin(PI * u)), lift: (u) => 0.04 * sin(u * PI) }).rotateY(-PI / 2);
  const wing = wingTexture(512, 160, (g, w, h) => {   // smoked amber, violet at the tip
    const m = g.createLinearGradient(0, 0, w, 0); m.addColorStop(0, 'rgba(180,90,30,.8)'); m.addColorStop(0.5, 'rgba(150,84,60,.6)'); m.addColorStop(1, 'rgba(70,40,90,.72)'); g.fillStyle = m; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(40,14,10,.95)'; g.lineCap = 'round';
    for (let i = 0; i < 5; i++) { g.lineWidth = i > 3 ? 8 : 3.5; const y = h * (0.1 + i * 0.2); g.beginPath(); g.moveTo(0, h * 0.7); g.bezierCurveTo(w * 0.2, mix(h * 0.7, y, 0.9), w * 0.6, y, w * 0.95, mix(y, h * 0.5, 0.3)); g.stroke(); }
    g.lineWidth = 3; for (const x of [0.3, 0.44, 0.58, 0.7, 0.8]) { g.beginPath(); g.moveTo(w * x, h * (0.15 + 0.3 * R())); g.lineTo(w * (x + 0.04), h * 0.85); g.stroke(); }
  });
  const leg = (fwd, l) => merge([banded(taperedLimb([V(0, 0, 0), V(0.14, -0.1, fwd * 0.05), V(0.3 * l, -0.42 * l, fwd * 0.16)], [0.05, 0.05, 0.036], black, 7), [[-1, black], [0.12, rust]]), taperedLimb([V(0.3 * l, -0.42 * l, fwd * 0.16), V(0.35 * l, -0.84 * l, fwd * 0.12 - 0.05)], [0.036, 0.026], rust, 7), taperedLimb([V(0.35 * l, -0.84 * l, fwd * 0.12 - 0.05), V(0.37 * l, -1.04 * l, fwd * 0.1 - 0.08), V(0.42 * l, -1.18 * l, fwd * 0.1)], [0.024, 0.018, 0.005], black, 6), ball(0.3 * l, -0.42 * l, fwd * 0.16, 0.042, 0.042, 0.042, cream, 7)]);
  return { body, thoraxGeo, gasterGeo, wing, eyeGeo: paintWithUV(new THREE.SphereGeometry(1, 18, 14).scale(0.1, 0.19, 0.13), '#3a0a10', 0.1), sting: merge([taperedLimb([V(0, -0.07, -1.5), V(0, -0.09, -1.62), V(0, -0.13, -1.76)], [0.034, 0.024, 0.003], '#ffe0a0', 7)]), foreGeo: wingShape(1.5, 1), hindGeo: wingShape(1.02, 0.8), legs: [[0.55, 1, 0.9], [0.4, 0, 1], [0.27, -1, 1.12]].map(([z, fwd, l]) => ({ z, geo: leg(fwd, l) })) };
}
export function buildPotter() {
  const G = (GEO.potter ||= potterParts()), M = mats();
  MAT.potterWing ||= clearWing(G.wing, 0.3);
  return buildWasp({ parts: G, skins: { wpBody: M.shell, wpThorax: M.velvet, wpEye: M.compoundEye, wpGaster: M.shell, wpWing: MAT.potterWing } });
}
// Its nest: jugs of mud and brine built one on another against the wood, each coiled up in rings, with a flared lip; salt has come out of the
// clay and grown on it, and what is wrong with the shore shows in the throats. As big as the paper nest is (critters.js NEST), and it hangs the same
const BIG = 3.2;   // its shapes are made this much smaller and drawn that much bigger: the corruption's streaks go by a shape's own size, and would be a net over it
const POTS = [   // x, y, z of its middle, its radius, the way its mouth looks (turn, tilt down), and what became of it
  { at: [0.2, -1.5, -0.7], r: 4.0, turn: 0.1, dip: 0.42, open: true },
  { at: [-2.3, 3.3, -2.0], r: 2.65, turn: -0.5, dip: 0.05, open: true },
  { at: [2.2, 3.0, -2.3], r: 2.35, turn: 0.55, dip: 0.2 },
  { at: [3.3, -4.1, -2.6], r: 1.75, turn: 0.7, dip: 0.6, open: true },
  { at: [-3.4, -4.4, -2.7], r: 1.5, turn: -0.8, dip: 0.3 },
];
const facing = (P) => V(0, 0, 1).applyEuler(new THREE.Euler(P.dip, P.turn, 0, 'YXZ')), NECK = 1.42;   // how far out from a pot's middle its lip is, in its radii
function potParts() {
  const R = seeded(419), clay = '#b07850', wet = '#7a4a34', chalk = '#e8d8cc';
  const jug = (P, i) => {
    const seg = i ? 26 : 36, rows = i ? 15 : 22, rings = [];
    for (let j = 0; j <= rows; j++) { const a = -PI / 2 + j / rows * (PI * 0.88), ridge = j % 2 ? 1.018 : 0.978; rings.push({ z: sin(a) * ridge, rx: max(0.01, cos(a) * ridge), ry: max(0.01, cos(a) * ridge), color: j % 2 ? clay : wet, ao: j % 2 ? 1 : 0.84 }); }
    if (P.open) rings.push({ z: 1.04, rx: 0.36, ry: 0.36, color: wet, ao: 0.85 }, { z: 1.16, rx: 0.34, ry: 0.34, color: clay }, { z: 1.3, rx: 0.42, ry: 0.42, color: clay }, { z: NECK, rx: 0.6, ry: 0.6, color: chalk }, { z: NECK + 0.03, rx: 0.58, ry: 0.58, color: chalk }, { z: 1.33, rx: 0.4, ry: 0.4, color: wet, ao: 0.6 }, { z: 1.18, rx: 0.28, ry: 0.28, color: '#4a1c26', ao: 0.5 }, { z: 0.8, rx: 0.3, ry: 0.3, color: '#1c060e', ao: 0.4 }, { z: 0.6, rx: 0.01, ry: 0.01, color: '#0c0206', ao: 0.4 });
    else rings.push({ z: 1.02, rx: 0.34, ry: 0.34, color: wet, ao: 0.85 }, { z: 1.12, rx: 0.36, ry: 0.36, color: clay }, { z: 1.2, rx: 0.24, ry: 0.24, color: chalk }, { z: 1.23, rx: 0.01, ry: 0.01, color: chalk });   // (sealed: something is in it)
    const k = i * 3.7;
    return sculpt(loft(rings, seg), (p) => { const n = 1 + 0.03 * sin(p.x * 3.1 + k) * sin(p.y * 3.7 + k) + 0.018 * sin(Math.atan2(p.y, p.x) * 11 + p.z * 9 + k); p.x *= n; p.y *= n; if (p.y < 0) p.y *= 1.05; }).scale(P.r, P.r, P.r).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), facing(P))).translate(...P.at);
  };
  // the mud it is all stuck on with, spread over the wood
  const bed = sculpt(new THREE.SphereGeometry(1, 40, 28).scale(4.7, 5.9, 1.9).translate(0, 0, -4.1), (p) => { const n = 1 + 0.12 * sin(p.x * 1.3 + 1) * sin(p.y * 1.1) + 0.05 * sin(p.x * 4) * sin(p.y * 3.6); p.x *= n; p.y = clamp(p.y * n, -6, 6); });
  const crust = (p, c) => {   // salt drawn out of the clay: a pale tide line, thick underneath, broken into grains
    const tide = sin(p.x * 0.9 + 1.2 * sin(p.y * 0.8)) + 0.5 * sin(p.y * 2.3 + p.z), grain = sin(p.x * 13) * sin(p.y * 11) * sin(p.z * 12);
    c.multiplyScalar(0.86 + 0.24 * sin(p.x * 7 + p.y * 3) * sin(p.y * 8 + p.z * 5)); c.lerp(TMP.set('#f4ece8'), 0.75 * S(tide + 0.8 * grain, 0.75, 1.15));
  };
  const mud = merge([recolor(paintWithUV(bed, wet, 0.1), crust), ...POTS.map((P, i) => recolor(jug(P, i), (p, c) => { if (max(c.r, c.g, c.b) > 0.3) crust(p, c); })),
    ...Array.from({ length: 60 }, () => { const a = R() * 2 * PI, q = 0.6 + R() * 0.45, s = 0.16 + R() * 0.22; return ball(cos(a) * 4.5 * q, sin(a) * 5.4 * q, -2.6 - 1.3 * R(), s, s, s, R() > 0.5 ? clay : wet, 6); }),   // pellets not yet smoothed in
    ...POTS.flatMap((P, i) => halite(R, V(P.at[0], P.at[1] - P.r * 0.35, P.at[2]), V(P.r * 0.95, P.r * 0.72, P.r * 0.9), i ? 9 : 18, 0.55)), ...halite(R, V(0, -1, -3.4), V(4.5, 4.8, 1.1), 26, 0.7)]);
  // the light in the open throats, and the cracks it has run out along
  const lit = merge(POTS.flatMap((P, i) => { const n = facing(P), side = V(0, 1, 0).cross(n).normalize(), up = n.clone().cross(side), on = (a, z, q) => V(...P.at).addScaledVector(n, z * P.r).addScaledVector(side, cos(a) * q * P.r).addScaledVector(up, sin(a) * q * P.r);
    return Array.from({ length: i ? 4 : 8 }, (_, j) => { let a = j / (i ? 4 : 8) * 2 * PI + R() * 0.5; const pts = Array.from({ length: 9 }, (_, m) => { const z = 0.95 - m * 0.17; a += (R() - 0.5) * 0.5; return on(a, z, Math.sqrt(max(0.05, 1 - z * z)) * 1.03); }); return taperedLimb(pts, pts.map((_, m) => P.r * 0.024 * (1 - m / 9) + 0.004), '#ffffff', 4); }); }));
  return { mud: mud.scale(1 / BIG, 1 / BIG, 1 / BIG), lit: lit.scale(1 / BIG, 1 / BIG, 1 / BIG) };
}
const mudTexture = () => { const R = seeded(431), T = wingTexture(512, 512, (g, w, h) => {   // dabs of a wasp's jaws, laid like scales
  g.fillStyle = '#c8b8ac'; g.fillRect(0, 0, w, h);
  for (let y = -10; y < h + 20; y += 15) for (let x = -20; x < w + 20; x += 22) { const X = x + (y / 15 % 2) * 11 + R() * 7, Y = y + R() * 6, q = 11 + R() * 5, v = 190 + R() * 65 | 0; g.fillStyle = `rgb(${v},${v - 14},${v - 26})`; g.beginPath(); g.ellipse(X, Y, q, q * 0.66, R() * 0.7 - 0.35, 0, 7); g.fill(); g.strokeStyle = 'rgba(70,40,30,.5)'; g.lineWidth = 2; g.stroke(); }
  for (let i = 0; i < 9000; i++) { g.fillStyle = R() < 0.5 ? 'rgba(255,250,244,.5)' : 'rgba(60,34,28,.3)'; g.fillRect(R() * w, R() * h, 1 + R() * 2, 1 + R() * 2); }
}); T.wrapS = T.wrapT = THREE.RepeatWrapping; T.repeat.set(4, 3); return T; };
export function buildPots() {
  const G = (GEO.pots ||= potParts());
  if (!MAT.mud) { MAT.mud = new THREE.MeshStandardMaterial({ map: mudTexture(), vertexColors: true, roughness: 0.95 }); standOut(MAT.mud, { base: 0.4, ground: 0.25, rim: 0.12 }); }
  const outer = new THREE.Group(), body = new THREE.Group(); outer.add(body);
  for (const m of [new THREE.Mesh(G.mud, MAT.mud), new THREE.Mesh(G.lit, burn())]) { m.scale.setScalar(BIG); body.add(m); }
  const main = POTS[0], door = V(...main.at).addScaledVector(facing(main), main.r * NECK), UPV = V(0, 1, 0), thud = { x: 0, v: 0 };
  let t = 0, shake = 0;
  // before each wasp comes out (the brood word's timer, only if one will) the pots draw in, tight and trembling, then swell as it is let go
  const anim = (dt, e, calm) => {
    t += dt;
    if (e.hatchedT > 0) { shake = 1; e.hatchedT = 0; thud.v += 2.2; }
    shake *= Math.exp(-6 * dt);
    const N = knobs().nest, q = e.broodT > 0 && e.broodT < N.lead && !e.broodFull ? 1 - e.broodT / N.lead : 0, grow = e.spot && !calm ? S(t, 0, 0.64) : 1;
    spring(thud, 0, 0.09, 1.4, dt);
    const w = (1 - N.squeeze * 0.6 * q + (calm ? 0 : 0.012 * sin(t * 1.9)) + thud.x) * grow;
    body.scale.set(w, (1 + N.bulge * 0.5 * q + thud.x * 0.6) * grow, w);
    body.position.set(0, 0, (grow - 1) * NEST.width);
    body.rotation.z = calm ? 0 : sin(t * 30) * 0.022 * shake + sin(t * 44) * 0.012 * q;
    // where wasps come out, in the world: the brood word reads it
    (e.emergeAt ||= new THREE.Vector3()).copy(door).multiply(body.scale).applyQuaternion(body.quaternion).add(body.position).multiply(outer.scale).applyAxisAngle(UPV, e.root.rotation.y).add(e.pos);
  };
  anim.reset = () => { t = shake = thud.x = thud.v = 0; body.scale.set(1, 1, 1); body.position.set(0, 0, 0); body.rotation.z = 0; };
  return { body: outer, face: new THREE.Group(), anim, deathRig: { crush: true } };
}

Object.assign(NATIVES, { beefly: buildBeefly, camelspider: buildCamelSpider, saltworm: buildSaltWorm, bombardier: buildBombardier, earwig: buildEarwig, potterwasp: buildPotter, pots: buildPots });
