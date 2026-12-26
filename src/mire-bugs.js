// The Sourmere's own bugs (content/worlds/wild.kdl, in="mire"): the scorpionfly, the diving bell spider, the mole cricket and the
// phantom crane fly. Each takes the place of one of act 2's (House fly, House spider, Giant millipede, Ladybug), about as much of a
// threat as it was. Built as critters.js builds its own: { body, face, anim(dt, e) } in radius units, facing +z, posed by
// src/attack-motion.js. src/mire.js bugs() loads this file, which hands them to the enemies (NATIVES).
import * as THREE from 'three';
import { NATIVES } from './enemies.js';   // (before critters.js, which it loads)
import { LOOK } from './look.js';
import { coil, eyes, restEyes, knobs, lockBeat, quiver, recoilBell, recoilKick, settle, snap, stretch } from './attack-motion.js';
import { spring } from './swim.js';
import { V, eyeGroup, mats, rodGeo, seeded, standOut, wingTexture } from './critters.js';
import { loft, segmentedAbdomen, taperedLimb, paintWithUV } from './critter-kit.js';
import { TMP, ball, calmFeelers, feelers, merge, recolor, sheet, sixLegs } from './native-kit.js';
import { solveLeg2Bone } from './bug-gait.js';

const GEO = {}, MAT = {};
const { sin, cos, abs, min, max, PI } = Math, clamp = THREE.MathUtils.clamp, S = THREE.MathUtils.smoothstep, mix = THREE.MathUtils.lerp;

// a see-through wing: its picture carries how clear it is
function clearWing(map, base = 0.3) {
  const m = new THREE.MeshStandardMaterial({ map, transparent: true, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.25, depthWrite: false });
  standOut(m, { base, rim: 0.4 });
  return m;
}
// `n` hairs standing out of the top of a round of radii `q` about `c`, swept back
function hairs(R, c, q, n, hex, long = 0.12, thick = 0.01) {
  return Array.from({ length: n }, () => {
    const a = R() * 2 * PI, h = 0.1 + R() * 0.9, w = Math.sqrt(1 - h * h), out = V(cos(a) * w, h, sin(a) * w), l = long * (0.7 + 0.6 * R()), at = V(c.x + out.x * q.x, c.y + out.y * q.y, c.z + out.z * q.z);
    return paintWithUV(rodGeo(at, at.clone().addScaledVector(V(out.x, out.y, out.z - 0.7).normalize(), l), thick, 0.0015, 3), hex);
  });
}
// a limb's colour in bands along x: from each [x, colour] on
const banded = (geo, bands) => recolor(geo, (p, c) => { let h = bands[0][1]; for (const [x, hex] of bands) if (p.x >= x) h = hex; const k = max(c.r, c.g, c.b); c.set(h).multiplyScalar(0.75 + 0.25 * k); });

// a straight limb out along x in hard-edged bands: `shape` [x, radius]…, `bands` as above (a ring of points either side of every edge)
function bandedLimb(shape, bands, lift = 0, sides = 9) {
  const len = shape.at(-1)[0], at = (x) => { let i = 1; while (i < shape.length - 1 && shape[i][0] < x) i++; const [a, ra] = shape[i - 1], [b, rb] = shape[i]; return mix(ra, rb, clamp((x - a) / (b - a), 0, 1)); };
  const xs = [...shape.map(([x]) => x), ...bands.slice(1).flatMap(([x]) => [x - 0.008, x + 0.008])].sort((a, b) => a - b).filter((x, i, A) => !i || x - A[i - 1] > 0.004);
  return banded(taperedLimb(xs.map((x) => V(x, lift * sin(x / len * PI), 0)), xs.map(at), '#888888', sides), bands);
}

// ------------------------------------------------------------------ scorpionfly
// A scorpionfly: a long horse face drawn down into a beak, four narrow wings barred like smoked glass, and behind it a tail that
// thins, reddens and curls up over its back into a swollen claw with a sting in it. It hangs in the air close to you and strikes with that.
const TAIL = 9, LINK = 0.235;   // the joints of its tail, and how long each is
function scorpionParts() {
  const amber = '#b8741e', dark = '#1c100a', rust = '#a02c10', straw = '#e8c070', R = seeded(71);
  const body = merge([
    loft([
      { z: -0.36, y: 0.02, rx: 0.15, ry: 0.15, color: dark, ao: 0.8 },
      { z: -0.2, y: 0.06, rx: 0.25, ry: 0.25, color: amber },
      { z: 0.0, y: 0.09, rx: 0.28, ry: 0.28, top: 1.1, color: dark },
      { z: 0.16, y: 0.07, rx: 0.25, ry: 0.25, color: amber },
      { z: 0.3, y: 0.03, rx: 0.16, ry: 0.16, color: dark, ao: 0.85 },
      { z: 0.38, y: 0.02, rx: 0.1, ry: 0.1, color: dark, ao: 0.75 },
    ], 14),
    // the head, small behind its eyes, and the beak: long, ridged, bent back a little at the tip
    loft([{ z: 0.36, y: 0.05, rx: 0.1, ry: 0.1, color: dark, ao: 0.8 }, { z: 0.44, y: 0.06, rx: 0.19, ry: 0.18, color: rust }, { z: 0.56, y: 0.04, rx: 0.19, ry: 0.18, color: amber }, { z: 0.66, y: -0.02, rx: 0.1, ry: 0.12, color: rust, ao: 0.9 }], 12),
    taperedLimb([V(0, 0.02, 0.56), V(0, -0.2, 0.67), V(0, -0.46, 0.72), V(0, -0.72, 0.7), V(0, -0.84, 0.64)], [0.125, 0.085, 0.06, 0.055, 0.02], rust, 9),
    ...[-1, 1].flatMap((s) => [taperedLimb([V(s * 0.03, -0.7, 0.71), V(s * 0.08, -0.82, 0.76), V(s * 0.05, -0.94, 0.74)], [0.022, 0.018, 0.006], dark, 5), paintWithUV(rodGeo(V(s * 0.055, -0.08, 0.68), V(s * 0.035, -0.66, 0.74), 0.016, 0.01, 5), dark)]),
    ...[-0.12, 0, 0.12].map((x) => ball(x, 0.225, 0.5, 0.026, 0.026, 0.026, straw, 6)),   // three small eyes on its crown
    ...hairs(R, V(0, 0.09, 0), V(0.27, 0.28, 0.26), 34, dark, 0.13),
    ...hairs(R, V(0, 0.05, 0.5), V(0.18, 0.17, 0.12), 10, dark, 0.08, 0.008),
  ]);
  const eye = merge([-1, 1].map((s) => ball(s * 0.165, 0.08, 0.5, 0.09, 0.125, 0.115, '#3a5a1a', 12)));
  // the links of its tail, each from its joint at the origin back along -z, thick and barred by the body, red and thin by the claw
  const thick = [0.215, 0.23, 0.22, 0.195, 0.165, 0.125, 0.1, 0.085, 0.08], links = [];
  for (let i = 0; i < TAIL; i++) {
    const a = thick[i], b = thick[i + 1] ?? 0.07, red = i > 4, c = red ? rust : i % 2 ? '#3a200c' : amber, seam = red ? '#4a1006' : dark;
    links.push(merge([
      loft([{ z: 0.05, rx: a * 0.7, ry: a * 0.66, color: seam, ao: 0.6 }, { z: 0, rx: a * 0.92, ry: a * 0.86, color: seam, ao: 0.85 }, { z: -LINK * 0.4, rx: a * 1.04, ry: a * 0.98, color: c }, { z: -LINK * 0.82, rx: mix(a, b, 0.7), ry: mix(a, b, 0.7) * 0.95, color: c, ao: 0.95 }, { z: -LINK, rx: b * 0.75, ry: b * 0.72, color: seam, ao: 0.65 }], 12),
      ...hairs(R, V(0, 0, -LINK * 0.5), V(a, a, LINK * 0.4), red ? 4 : 7, dark, 0.09, 0.008),
    ]));
  }
  // the claw at the end: a swollen bulb, two hooked jaws, and the sting between them
  const claw = merge([
    recolor(loft([{ z: 0.03, rx: 0.06, ry: 0.06, color: '#4a1006', ao: 0.7 }, { z: -0.06, rx: 0.15, ry: 0.14, color: rust }, { z: -0.18, rx: 0.2, ry: 0.185, color: rust }, { z: -0.3, rx: 0.17, ry: 0.16, color: rust }, { z: -0.38, rx: 0.09, ry: 0.09, color: dark, ao: 0.85 }], 14), (p, c) => c.multiplyScalar(0.8 + 0.3 * sin(p.z * 40 + p.x * 9))),
    ...[-1, 1].map((s) => recolor(taperedLimb([V(s * 0.1, 0, -0.3), V(s * 0.2, 0.01, -0.44), V(s * 0.19, 0.02, -0.6), V(s * 0.05, 0.03, -0.7)], [0.075, 0.065, 0.045, 0.006], rust, 8), (p, c) => c.lerp(TMP.set('#120604'), S(-p.z, 0.45, 0.62)))),
    taperedLimb([V(0, 0.02, -0.34), V(0, 0.05, -0.56), V(0, -0.02, -0.84)], [0.055, 0.036, 0.003], '#ffd890', 8),
    ...hairs(R, V(0, 0, -0.18), V(0.19, 0.18, 0.13), 12, dark, 0.1, 0.008),
  ]);
  const feeler = (s) => taperedLimb([V(0, 0, 0), V(s * 0.2, 0.24, 0.22), V(s * 0.5, 0.36, 0.5), V(s * 0.86, 0.26, 0.74)], [0.018, 0.013, 0.01, 0.004], dark, 5);
  const limb = (s) => ({
    femur: merge([taperedLimb([V(0, 0, 0), V(s * 0.14, -0.1, 0.03), V(s * 0.3, -0.24, 0.06)], [0.05, 0.046, 0.03], amber, 7)]),
    shin: merge([taperedLimb([V(0, 0, 0), V(s * 0.04, -0.3, 0.02), V(s * 0.08, -0.62, 0.05)], [0.03, 0.022, 0.018], straw, 6), taperedLimb([V(s * 0.08, -0.62, 0.05), V(s * 0.12, -0.84, 0.1), V(s * 0.17, -0.98, 0.18)], [0.02, 0.016, 0.005], dark, 5),
      ...[-0.2, -0.36, -0.5].map((y) => paintWithUV(rodGeo(V(s * 0.05, y, 0.03), V(s * 0.12, y - 0.08, 0.06), 0.009, 0.0015, 3), dark))]),
  });
  // both pairs of wings are one shape: a narrow leaf, its tip round
  const shape = { len: 1.72, wide: [0.24, 0.26], nu: 18, nv: 4, lo: (u) => -0.05 - 0.19 * sin(PI * min(1, u * 0.86 + 0.06)) ** 0.9 + 0.16 * S(u, 0.86, 1), hi: (u) => 0.03 + 0.2 * sin(PI * min(1, u * 0.8 + 0.1)) ** 0.8 - 0.13 * S(u, 0.88, 1), lift: (u, w) => 0.05 * sin(u * PI) + 0.01 * sin(w * 40) };
  const wing = wingTexture(768, 224, (g, w, h) => {
    const base = g.createLinearGradient(0, 0, w, 0); base.addColorStop(0, 'rgba(232,170,80,.75)'); base.addColorStop(0.5, 'rgba(236,206,140,.5)'); base.addColorStop(1, 'rgba(220,190,140,.6)');
    g.fillStyle = base; g.fillRect(0, 0, w, h);
    // the smoke bars: ragged, broken, darkest at the tip
    for (const [x, wide, y0, y1] of [[0.27, 0.05, 0.1, 0.5], [0.44, 0.075, 0, 1], [0.6, 0.045, 0.42, 0.95], [0.72, 0.09, 0, 1], [0.96, 0.12, 0, 1]]) for (let k = 0; k < 3; k++) {
      g.fillStyle = ['rgba(26,12,8,.4)', 'rgba(26,12,8,.6)', 'rgba(20,8,6,.8)'][k]; g.beginPath();
      const half = wide * w * (1.15 - k * 0.22) / 2, top = h * y0, foot = h * y1; for (let q = 0; q <= 20; q++) g.lineTo(x * w - half + (R() - 0.5) * 14 + 20 * sin(q * 0.4), mix(top, foot, q / 20)); for (let q = 20; q >= 0; q--) g.lineTo(x * w + half + (R() - 0.5) * 14 + 20 * sin(q * 0.4), mix(top, foot, q / 20)); g.fill();
    }
    g.lineCap = 'round';
    for (let i = 0; i < 7; i++) { g.strokeStyle = 'rgba(58,26,10,.9)'; g.lineWidth = i === 0 || i === 6 ? 7 : 4; const y = h * (0.08 + i * 0.14); g.beginPath(); g.moveTo(0, h * 0.5); g.bezierCurveTo(w * 0.2, mix(h * 0.5, y, 0.9), w * 0.5, y, w, mix(y, h * 0.5, 0.25)); g.stroke(); }
    g.strokeStyle = 'rgba(58,26,10,.7)'; g.lineWidth = 2.5; for (let i = 0; i < 70; i++) { const x = w * (0.1 + 0.88 * R()), y = h * R(); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 6, y + h * 0.13); g.stroke(); }
  });
  return { body, eye, links, claw, feelL: merge([feeler(-1)]), feelR: merge([feeler(1)]), limbs: [limb(-1), limb(1)], wings: [sheet(-1, shape), sheet(1, shape)], wing };
}
// how far each joint of the tail bends (radians, up over its back): at rest, drawn back to strike, and struck out over its head
const REST = [0.0, 0.06, 0.12, 0.2, 0.28, 0.36, 0.42, 0.42, 0.3], COCK = [0.34, 0.42, 0.46, 0.48, 0.48, 0.46, 0.42, 0.34, -0.15], STRIKE = [1.0, 0.95, 0.62, 0.28, 0.12, 0.04, 0, 0, 0.02];
export function buildScorpionfly() {
  const G = (GEO.scorpion ||= scorpionParts()), M = mats();
  MAT.scorpionWing ||= clearWing(G.wing);
  const outer = new THREE.Group(), body = new THREE.Group();
  outer.add(body);
  body.add(new THREE.Mesh(G.body, M.velvet));
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = eyeGroup(body, [eye]);
  const ants = feelers(body, (s) => (s < 0 ? G.feelL : G.feelR), M.matte, 0.07, 0.2, 0.52);
  const tail = []; let from = body;
  for (let i = 0; i < TAIL; i++) { const j = new THREE.Group(); j.position.set(0, i ? 0 : 0.03, i ? -LINK : -0.3); j.add(new THREE.Mesh(G.links[i], M.chitin)); from.add(j); tail.push(j); from = j; }
  const claw = new THREE.Group(); claw.position.z = -LINK; claw.add(new THREE.Mesh(G.claw, M.shell)); from.add(claw);
  const tip = new THREE.Object3D(); tip.name = 'tip'; tip.position.z = -0.8; claw.add(tip);   // (the stories look for where its sting ends)
  const legs = [];
  for (const [j, s] of [[0, -1], [1, 1]]) for (let i = 0; i < 3; i++) {
    const hip = new THREE.Group(), knee = new THREE.Group();
    hip.position.set(s * 0.15, -0.13, 0.2 - i * 0.19); knee.position.set(s * 0.3, -0.24, 0.06);
    hip.add(new THREE.Mesh(G.limbs[j].femur, M.chitin), knee); knee.add(new THREE.Mesh(G.limbs[j].shin, M.chitin)); body.add(hip);
    legs.push({ hip, knee, s, i, own: i * 1.7 + j, sp: { x: 0, v: 0 } });
  }
  const wings = [-1, 1].flatMap((s, j) => [[0.12, 1.32, 0], [-0.1, 0.92, 0.6]].map(([z, out, late]) => { const beat = new THREE.Group(), turn = new THREE.Group(); beat.position.set(s * 0.1, 0.3, z); beat.add(turn); turn.add(new THREE.Mesh(G.wings[j], MAT.scorpionWing)); body.add(beat); return { beat, turn, s, out, late }; }));
  const pose = REST.map((x) => ({ x, v: 0 })), swayX = { x: 0, v: 0 };
  let t = 0, beat = 0, fwd = 0, side = 0;
  // its strike (attack-motion "lunge"): the tail winds up over its head joint by joint, claw opening, wings thrown high; it stops dead;
  // then it whips straight out over its head as the fly drops its nose and darts in. Landed, the tail springs back up quivering;
  // missed, it is dragged past itself, rolling, and has to reel the tail in
  const anim = (dt, e) => {
    t += dt;
    const near = 1 - Math.exp(-10 * dt), ry = e.root?.rotation.y || 0, v = e.vel;
    fwd += ((v ? v.x * sin(ry) + v.z * cos(ry) : 0) - fwd) * near; side += ((v ? v.x * cos(ry) - v.z * sin(ry) : 0) - side) * near;
    const A = e.atk, ph = A ? A.phase : 'idle', aim = (e.pokePitch ?? 0.4) + 0.12;   // (how far its nose dips to lay the sting on the line it dives down)
    let cock = 0, strike = 0, nose = 0, back = 0, rise = 0, roll = 0, len = 1, shake = 0, high = 0, busy = 0, whip = 0;
    if (ph === 'build') {
      const c = coil(A.k, A.style.hold, A.style.over) * A.vary;
      cock = c; nose = -0.3 * c; back = -0.35 * c; rise = 0.16 * c; high = min(1, c); busy = min(1, c);
      if (lockBeat(A)) { nose += 0.16; whip = 0.5; }
      shake = A.still ? 0 : quiver(A.k, A.t, e.phase) * A.quiet;
    } else if (ph === 'swing') {
      const s = snap(min(1, A.pt / A.style.strike), A.tier.over);
      cock = A.vary * max(0, 1 - s); strike = s; nose = mix(-0.3, aim, min(1, s)); back = -0.35 * (1 - min(1, s)); high = 1 - s; busy = 1;
      len = A.smear ? 1 + (knobs().smear - 1) * 0.6 : 1 + (A.tier.stretch - 1) * min(1, s);
    } else if (ph === 'recoil') {
      const b = settle(A.k, A.style.bounces, A.style.damp) * min(1, A.pt / 0.05), out = 1 - S(A.pt, 0, A.hit ? 0.16 : 0.34);
      strike = out; busy = out; nose = aim * out + (A.hit ? -0.45 : 0.2) * b * (1 - out); back = -(A.hit ? 0.35 : -0.15) * b * (1 - out); roll = A.hit ? 0 : A.side * 0.5 * b; whip = b * (A.hit ? 1 : 0.6);
      len = 1 - (A.hit ? A.tier.squash * 0.6 : 0) * max(0, b);
    }
    const ek = e?.entryK || 0;
    spring(swayX, clamp(-side * 1.4, -0.5, 0.5), 0.12, 1.6, dt);
    for (let i = 0; i < TAIL; i++) {
      const idle = REST[i] + sin(t * 2.2 - i * 0.55 + e.phase) * 0.045 - clamp(fwd * 0.12, -0.05, 0.08), want = idle * (1 - min(1, cock + strike)) + COCK[i] * cock + STRIKE[i] * strike + ek * 0.12;
      const P = pose[i];
      if (busy > 0.01 && (strike > 0.2 || e.unseen)) { P.v = 0; P.x = want; } else spring(P, want, 0.045 + 0.012 * i, 2.2, dt);   // (each joint follows the one before it; a strike is exact)
      tail[i].rotation.set(P.x + whip * 0.11 * sin(t * 38 - i * 0.9), swayX.x * 0.16 + shake * 0.03, 0);
    }
    claw.rotation.set(-0.35 * strike, 0, 0); claw.scale.setScalar(1 + 0.22 * max(cock * 0.6, strike));
    // wings: four, the hind pair half a beat behind; a slow flickering beat you can see, thrown up to strike and swept back as it goes
    beat += dt * (74 + 30 * high);
    for (const W of wings) {
      const stroke = sin(beat - W.late * PI) * (0.62 - 0.4 * high) * (1 - 0.8 * strike);
      W.beat.rotation.set(0.12 * cos(beat - W.late * PI), 0, W.s * (0.18 + stroke + 0.7 * high));
      W.turn.rotation.y = -W.s * (W.out - 0.55 * strike - 0.4 * ek);
    }
    const hang = clamp(fwd * 1.1, -0.35, 0.8);
    for (const L of legs) {
      spring(L.sp, hang + [-0.25, 0.1, 0.5][L.i] - high * [0.9, 0.3, -0.2][L.i] + strike * 0.9 + sin(t * 2.4 + L.own) * 0.1 * (1 - busy), 0.08 + 0.02 * L.i, 2.1, dt);
      L.hip.rotation.set(L.sp.x, 0, L.s * 0.2 * high); L.knee.rotation.x = 0.15 * sin(t * 2.9 + L.own) * (1 - busy) - 0.4 * high * (L.i === 0 ? 1 : 0.4) + 0.5 * strike;
    }
    for (const a of ants) { spring(a.x, 0.35 * high - 0.6 * strike + fwd * 0.4 + sin(t * 2.7 + a.s) * 0.1, 0.06, 2, dt); a.p.rotation.set(-a.x.x, 0, 0); }
    body.position.set(0, (sin(t * 4.2 + e.phase) * 0.07 - 0.04 * cos(beat)) * (1 - busy) + rise - 0.4 * ek, back);
    body.rotation.set(0.05 + clamp(fwd * 0.4, -0.2, 0.3) * (1 - busy) + nose + shake * 0.05, shake * 0.03, clamp(side * 0.9, -0.45, 0.45) * (1 - busy) + roll);
    stretch(body, len);
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = beat = fwd = side = 0; swayX.x = swayX.v = 0; calmFeelers(ants); pose.forEach((P, i) => { P.x = REST[i]; P.v = 0; }); for (const L of legs) L.sp.x = L.sp.v = 0; stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, sounds: { pokeWind: 'stingWind', poke: 'stingStab' }, deathRig: { limbs: legs.map((L) => L.hip), detach: [...wings.map((W) => ({ mesh: W.beat, mode: 'flutter' })), tail[4]], eyes: face } };
}

// ------------------------------------------------------------------ diving bell spider
// A diving bell spider: the one spider that lives under water, by wearing its air. A dark velvet body, fringed swimming legs, great
// upright fangs, and round its abdomen a skin of air as bright as quicksilver, which it draws off, fills with the bog's gas and throws.
function bellSpiderParts() {
  const wine = '#4a1e16', dark = '#1a0c0a', leg = '#5e2c1a', pale = '#b0744a', R = seeded(83);
  const front = recolor(merge([
    loft([
      { z: -0.32, y: 0, rx: 0.12, ry: 0.1, color: dark, ao: 0.75 },
      { z: -0.18, y: 0.03, rx: 0.32, ry: 0.2, top: 1.0, color: wine },
      { z: 0.06, y: 0.06, rx: 0.42, ry: 0.25, top: 1.05, color: wine },
      { z: 0.3, y: 0.1, rx: 0.36, ry: 0.26, top: 1.1, color: leg },
      { z: 0.52, y: 0.13, rx: 0.27, ry: 0.25, top: 1.05, color: leg },
      { z: 0.66, y: 0.11, rx: 0.2, ry: 0.19, color: wine, ao: 0.9 },
      { z: 0.71, y: 0.09, rx: 0.1, ry: 0.1, color: dark, ao: 0.8 },
    ], 18),
    ...hairs(R, V(0, 0.08, 0.15), V(0.4, 0.26, 0.42), 40, pale, 0.09, 0.008),
  ]), (p, c) => c.multiplyScalar(0.72 + 0.36 * sin(Math.atan2(p.x, p.z + 0.12) * 11) ** 2 * S(abs(p.x), 0.03, 0.2) + 0.12 * sin(p.z * 31)));   // furrows running out from the middle of its back
  // its fangs: two stout upright columns, each with a hooked black point folding under
  const fang = (s) => merge([
    taperedLimb([V(0, 0, 0), V(s * 0.02, -0.12, 0.1), V(s * 0.01, -0.3, 0.12), V(0, -0.4, 0.08)], [0.105, 0.13, 0.105, 0.055], leg, 10),
    taperedLimb([V(0, -0.38, 0.1), V(-s * 0.02, -0.5, 0.06), V(-s * 0.06, -0.58, -0.06)], [0.042, 0.03, 0.004], '#0a0404', 7),
    ...hairs(R, V(0, -0.12, 0.12), V(0.12, 0.1, 0.08), 8, pale, 0.09, 0.008),
  ]);
  const at = [[0.075, 0.27, 0.68, 0.05], [0.18, 0.255, 0.64, 0.036], [0.085, 0.36, 0.55, 0.036], [0.2, 0.345, 0.52, 0.04]];
  const eye = merge(at.flatMap(([x, y, z, r]) => [-1, 1].map((s) => ball(s * x, y, z, r, r, r, '#e8f0a0', 9))));
  const palp = merge([taperedLimb([V(0, 0, 0), V(0, 0.12, 0.18), V(0, 0.02, 0.38), V(0, -0.16, 0.44)], [0.045, 0.045, 0.04, 0.05], leg, 7), ...hairs(R, V(0, -0.02, 0.38), V(0.04, 0.06, 0.06), 6, pale, 0.08, 0.008)]);
  // the abdomen: an egg of mouse-dark velvet, its joint at the origin
  const rump = merge([
    recolor(loft([
      { z: 0.02, y: 0, rx: 0.1, ry: 0.1, color: dark, ao: 0.75 }, { z: -0.1, y: 0.04, rx: 0.3, ry: 0.29, color: dark }, { z: -0.32, y: 0.08, rx: 0.44, ry: 0.42, color: '#3a2420' },
      { z: -0.6, y: 0.08, rx: 0.46, ry: 0.44, color: '#3a2420' }, { z: -0.86, y: 0.04, rx: 0.36, ry: 0.35, color: dark }, { z: -1.04, y: 0, rx: 0.18, ry: 0.18, color: dark, ao: 0.85 }, { z: -1.1, y: -0.01, rx: 0.07, ry: 0.07, color: dark, ao: 0.7 }], 18), (p, c) => c.lerp(TMP.set('#8a5a44'), 0.6 * (1 - S(abs(abs(p.x) - 0.13), 0, 0.05)) * S(p.y, 0.2, 0.4) * (sin(p.z * 30) > 0 ? 1 : 0.3))),
    ...[-1, 1].map((s) => taperedLimb([V(s * 0.05, -0.02, -1.06), V(s * 0.07, 0, -1.18), V(s * 0.05, 0.03, -1.26)], [0.04, 0.032, 0.01], pale, 6)),   // spinners
    ...hairs(R, V(0, 0.06, -0.5), V(0.45, 0.42, 0.5), 46, '#8a6450', 0.1, 0.009),
  ]);
  const femur = (sc) => merge([taperedLimb([V(0, 0, 0), V(0.22 * sc, 0.02, 0), V(0.6 * sc, 0, 0), V(0.72 * sc, 0, 0)], [0.07, 0.085, 0.055, 0.055], leg, 8), ball(0.72 * sc, 0, 0, 0.062, 0.062, 0.062, dark, 9), ...hairs(R, V(0.36 * sc, 0, 0), V(0.3 * sc, 0.06, 0.05), 6, pale, 0.08, 0.008)]);
  // the shin, bent at its ankle, dark-ringed; `fringe`: the swimming hairs down the back two pairs
  const shin = (sc, fringe) => merge([
    banded(taperedLimb([0, 0.07, 0.09, 0.32, 0.36, 0.41, 0.45, 0.7, 0.73, 0.8, 0.84, 1.12, 1.36].map((x) => V(x * sc, x < 0.8 ? 0.03 * sin(x / 0.8 * PI) : -0.13 * S(x, 0.78, 1.25), 0)), [0.056, 0.055, 0.054, 0.051, 0.051, 0.05, 0.049, 0.039, 0.038, 0.035, 0.033, 0.023, 0.006], leg, 8), [[0, dark], [0.08 * sc, leg], [0.34 * sc, pale], [0.43 * sc, leg], [0.715 * sc, dark], [0.82 * sc, leg], [1.2 * sc, dark]]),
    ...(fringe ? Array.from({ length: 22 }, (_, i) => { const x = (0.1 + i * 0.045) * sc, q = i % 2 ? 1 : -1, y = -0.1 * S(x, 0.78 * sc, 1.12 * sc); return paintWithUV(rodGeo(V(x, y, 0), V(x + 0.07, y - 0.05, q * 0.16), 0.0095, 0.0015, 3), pale); }) : []),
    ...[0.2, 0.5, 0.7].map((x) => paintWithUV(rodGeo(V(x * sc, 0, 0), V(x * sc + 0.05, 0.13, 0.02), 0.01, 0.0015, 3), dark)),
  ]);
  return { front, fangs: [fang(-1), fang(1)], eye, palp, rump, femurs: [1.12, 0.95, 0.72, 1.05].map(femur), shins: [1.12, 0.95, 0.72, 1.05].map((sc, i) => shin(sc, i > 1)) };
}
// the air it wears, a hair wider than its abdomen: drawn as a bright skin, darkest where you look straight through it
const bellSkin = () => {
  const m = new THREE.MeshStandardMaterial({ color: LOOK.color('bell-air', '#b8d4e0'), metalness: 0.7, roughness: 0.1, transparent: true, opacity: LOOK.num('bell-clear', 0.5), depthWrite: false });
  standOut(m, { base: 0.22, rim: LOOK.num('bell-rim', 1.9) });
  return m;
};
// The bell it throws: silk drawn into a bell, its mouth gathered, gas churning in it and the corruption running over it. The same mesh swells on
// its back as it winds up and flies when it is thrown (userData.throws), so the act's warm-up has drawn it
function bellGeo() {
  const R = seeded(131), lathe = [[0.02, 1.02], [0.3, 0.98], [0.62, 0.78], [0.84, 0.42], [0.92, 0.02], [0.95, -0.34], [0.88, -0.6], [0.62, -0.8], [0.3, -0.9], [0.1, -0.98]], at = (u, a) => { const f = u * (lathe.length - 1), i = min(lathe.length - 2, Math.floor(f)), k = f - i, q = mix(lathe[i][0], lathe[i + 1][0], k); return V(cos(a) * q, mix(lathe[i][1], lathe[i + 1][1], k), sin(a) * q); };
  const film = new THREE.LatheGeometry(Array.from({ length: 19 }, (_, i) => { const p = at(i / 18, 0); return new THREE.Vector2(p.x, p.y); }).reverse(), 26);
  const cord = (pts, w) => taperedLimb(pts, pts.map((_, i) => w * (0.7 + 0.3 * sin(i * 2.1))), '#e0d8cc', 4);
  const silk = merge([
    ...Array.from({ length: 9 }, (_, i) => { const a = i / 9 * 2 * PI + R() * 0.3, lean = (R() - 0.5) * 0.9; return cord(Array.from({ length: 11 }, (_, j) => at(j / 10, a + lean * j / 10).multiplyScalar(1.015)), 0.022); }),
    ...[0.28, 0.5, 0.72, 0.9].map((u) => cord(Array.from({ length: 21 }, (_, j) => at(clamp(u + 0.035 * sin(j * 1.9 + u * 20), 0, 1), j / 20 * 2 * PI).multiplyScalar(1.02)), 0.018)),
    ...Array.from({ length: 9 }, () => { const a = R() * 2 * PI, p = V(cos(a) * 0.1, -0.95, sin(a) * 0.1); return cord([p, V(p.x * 2.4, -1.15 - R() * 0.1, p.z * 2.4), V(p.x * (2 + R() * 3), -1.35 - R() * 0.3, p.z * (2 + R() * 3))], 0.014); }),   // loose ends trailing under it
    ball(0, 1.02, 0, 0.09, 0.07, 0.09, '#e0d8cc', 8),
  ]);
  const gas = wingTexture(512, 256, (g, w, h) => {   // smoke, thick and thin, with a sick light far down in it
    g.fillStyle = 'rgba(34,20,46,.82)'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 150; i++) { const x = R() * w, y = R() * h, q = 14 + R() * 46, lit = R() > 0.72, c = g.createRadialGradient(x, y, 0, x, y, q); c.addColorStop(0, lit ? 'rgba(255,196,60,.32)' : R() > 0.5 ? 'rgba(10,4,16,.6)' : 'rgba(116,84,140,.34)'); c.addColorStop(1, 'rgba(30,18,40,0)'); g.fillStyle = c; for (const k of [-w, 0, w]) { g.save(); g.translate(k, 0); g.fillRect(x - q, y - q, q * 2, q * 2); g.restore(); } }
  });
  return { film, silk, gas };
}
function makeBell() {
  const G = (GEO.gas ||= bellGeo());
  MAT.gas ||= clearWing(G.gas, 0.5);
  const g = new THREE.Group(); g.add(new THREE.Mesh(G.silk, mats().matte), new THREE.Mesh(G.film, MAT.gas));
  return g;
}
const PAIRS = [[24, 1.12], [66, 0.95], [108, 0.72], [148, 1.05]];   // each pair of its legs: how far round from its nose (degrees), and its length
export function buildBellSpider() {
  const G = (GEO.bell ||= bellSpiderParts()), M = mats();
  MAT.bell ||= bellSkin(); GEO.air ||= new THREE.SphereGeometry(1, 24, 16);
  const outer = new THREE.Group(), body = new THREE.Group(), front = new THREE.Group(), rear = new THREE.Group();
  outer.add(body); body.add(front, rear);
  front.position.set(0, 0.56, 0.02); rear.position.set(0, 0.6, -0.26);
  front.add(new THREE.Mesh(G.front, M.velvet));
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = eyeGroup(front, [eye]);
  const fangs = [-1, 1].map((s, j) => { const p = new THREE.Group(); p.position.set(s * 0.115, 0.04, 0.6); p.add(new THREE.Mesh(G.fangs[j], M.chitin)); front.add(p); return p; });
  const palps = [-1, 1].map((s) => { const p = new THREE.Group(); p.position.set(s * 0.24, 0, 0.52); p.add(new THREE.Mesh(G.palp, M.velvet)); front.add(p); return { p, s }; });
  const rump = new THREE.Mesh(G.rump, M.velvet), air = new THREE.Mesh(GEO.air, MAT.bell);
  air.name = 'bell'; air.position.set(0, 0.07, -0.56); rear.add(rump, air);
  const gas = makeBell(); gas.name = 'gas'; front.parent.add(gas); outer.userData.throws = { key: 'gas', make: makeBell };
  const { legs, gait } = sixLegs(body, PAIRS.map(([deg, sc], i) => { const a = deg * PI / 180; return { femur: G.femurs[i], tibia: G.shins[i], L1: 0.72 * sc, L2: 1.36 * sc, x: 0.34 * sin(a), y: 0.52, z: 0.1 + 0.34 * cos(a), rx: 1.52 * sc * sin(a), rz: 0.1 + 1.62 * sc * cos(a) }; }), M.chitin, { stride: 0.62, stepH: 0.32, stepDur: 0.14 });
  const up = { x: 0, v: 0 }, lag = { x: 0, v: 0 }, tip = { x: 0, v: 0 }, wob = { x: 0, v: 0 };
  let t = 0, k = 0, since = 9, fired = 0, reach = 0, feel = 0;
  const raise = (L) => (L.pair === 0 ? up.x + feel * (L.s > 0 ? 0.3 : 0.14) : 0), spread = (L) => (L.pair === 0 ? L.s * 0.3 * reach : L.pair === 3 ? -L.s * 0.55 * reach : 0);
  // its throw (attack-motion "throw", the House spider's own timing): it rears, front legs high, while its hind legs reach back and
  // comb the bell on its abdomen, which swells and shivers; it holds; then the abdomen whips up over it and the bell goes, and it is
  // knocked back on its haunches bare. It draws a new skin of air over itself before the next
  const anim = (dt, e) => {
    t += dt;
    k += (min(1, Math.hypot(e.vel.x, e.vel.z) * 7) - k) * (1 - Math.exp(-8 * dt));
    const A = e.atk, ph = A ? A.phase : 'idle';
    since += dt;
    let rear_ = 0, fling = 0, bell = 0, kick = 0, len = 1, shake = 0;
    if (ph === 'build') { rear_ = coil(A.k, A.style.hold, A.style.over) * A.vary; shake = A.still ? 0 : quiver(A.k, A.t, e.phase) * A.quiet; fired = 0; }
    else if (ph === 'swing') { const s = snap(min(1, A.pt / A.style.strike), A.tier.over); rear_ = A.vary * max(0, 1 - s); fling = s; len = A.smear ? knobs().smear : 1 + (A.tier.stretch - 1) * min(1, s); if (!fired) { fired = 1; since = 0; } }
    else if (ph === 'recoil') { const u = min(1, A.k / A.tier.end); kick = recoilKick(u, 1.1 * knobs().recoilKick); bell = recoilBell(u); fling = max(0, 1 - u * 4); len = 1 - A.tier.squash * bell; }
    reach = min(1, rear_);
    feel = ph === 'idle' && (e.resting || e.noticeT > 0) ? 0.5 + 0.5 * sin(t * 4.4 + e.phase) : 0;
    spring(up, 0.7 * reach - 0.35 * fling + 0.4 * bell, 0.07, 2.1, dt);
    const step = t * (3 + 11 * k) + e.phase, bodyY = abs(sin(step)) * 0.02 * k - 0.1 * bell - 0.04 * reach;
    body.position.set(0, bodyY, -0.12 * reach + 0.22 * fling - 0.35 * bell);
    body.rotation.set(-0.2 * reach + 0.12 * fling - 0.3 * bell - 0.14 * (e?.entryK || 0), 0, sin(step) * 0.02 * k + shake * 0.03);
    stretch(body, len);
    gait.update(dt, e, { bodyY, bend: 1.1 * bell + 0.3 * reach, raiseFn: raise, spreadFn: spread, trigPhase: step, trigAmp: k });
    spring(lag, -gait.turnRate * 0.05 + sin(step) * 0.05 * k, 0.09, 1.8, dt);
    spring(tip, 0.1 * sin(t * 1.3) + 0.3 * reach + 1.2 * fling + 0.4 * kick * (ph === 'recoil' ? 1 : 0), 0.05, 1.9, dt);
    rear.rotation.set(tip.x, lag.x, 0);
    // and the bell of gas it fills from that: over its back, held up on its hind legs, gone the frame it is thrown (never quite nothing, so it is always drawn: the warm-up has it)
    const load = max(0.001, ph === 'build' ? S(reach, 0.15, 1) * LOOK.num('bell-size', 0.78) * (1 + 0.05 * sin(t * 24)) : 0);
    gas.position.set(0, 1.0 + 0.5 * load, -0.7); gas.scale.set(load * (1 + 0.6 * wob.x), load, load * (1 - 0.6 * wob.x)); gas.rotation.set(0.12 * sin(t * 9), 0.3 * sin(t * 2), 0.1 * cos(t * 11));
    // the skin of air: a drop that wobbles as it walks, swelling as its legs comb it, gone as it is thrown, then drawn on again from the tail
    const grown = S(since, 0.35, 1.15), wet = grown * (1 - 0.35 * reach);
    spring(wob, (k * 0.05 * sin(step * 2) + reach * 0.07 * sin(t * 26) + (grown < 1 && grown > 0 ? 0.12 * sin(t * 18) : 0)), 0.05, 1.4, dt);
    air.visible = wet > 0.02;
    air.scale.set(0.545 * wet * (1 + wob.x), 0.535 * wet * (1 - wob.x), 0.66 * wet * (1 + 0.6 * wob.x)); air.position.z = -0.56 - 0.24 * (1 - grown) - 0.2 * reach;
    for (const [j, p] of fangs.entries()) p.rotation.set(-0.55 * reach + 0.25 * fling + 0.05 * sin(t * 3 + j * 2), 0, (j ? 1 : -1) * (0.1 + 0.22 * reach));
    for (const { p, s } of palps) p.rotation.set(0.14 * sin(t * (5 + 12 * reach) + s * 1.4) - 0.3 * reach, s * 0.12, 0);
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = k = fired = reach = feel = 0; since = 9; for (const q of [up, lag, tip, wob]) q.x = q.v = 0; gait.reset(); stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); rear.rotation.set(0, 0, 0); air.visible = true; restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, deathParts: legs.map((L) => L.hip), deathRig: { limbs: legs.map((L) => L.hip), detach: [rear, ...palps.map((q) => q.p)], split: [front, rear], eyes: face } };
}

// ------------------------------------------------------------------ mole cricket
// A mole cricket: a barrel of brown velvet with a great domed shield behind its head, and for hands two horned shovels as broad as
// its face. It scuttles, half burrowing, feelers low; then it puts its head down behind the shovels and ploughs straight at you.
function moleParts() {
  const brown = '#6a4222', dark = '#2a160c', gold = '#b88242', horn = '#2c1408', R = seeded(97);
  const body = recolor(merge([
    segmentedAbdomen({ z0: -1.42, z1: 0.18, y0: 0.42, y1: 0.46, rx: 0.41, ry: 0.36, rings: 8, groove: 0.1, color: brown, bandColor: gold, top: 1, bot: 0.86, radial: 16, arch: 0.03 }),
    // the shield: one great dome, waisted behind, rimmed in front
    loft([
      { z: -0.02, y: 0.46, rx: 0.3, ry: 0.28, color: dark, ao: 0.7 }, { z: 0.06, y: 0.49, rx: 0.45, ry: 0.42, color: gold, ao: 0.9 }, { z: 0.14, y: 0.5, rx: 0.48, ry: 0.45, color: brown },
      { z: 0.4, y: 0.52, rx: 0.52, ry: 0.49, top: 1.04, color: brown }, { z: 0.68, y: 0.5, rx: 0.47, ry: 0.45, color: brown }, { z: 0.86, y: 0.47, rx: 0.38, ry: 0.36, color: brown, ao: 0.95 }, { z: 0.93, y: 0.46, rx: 0.36, ry: 0.34, color: gold, ao: 0.9 }, { z: 0.95, y: 0.45, rx: 0.24, ry: 0.23, color: dark, ao: 0.65 }], 20),
    ...hairs(R, V(0, 0.5, 0.42), V(0.5, 0.48, 0.46), 60, gold, 0.1, 0.009),
    ...hairs(R, V(0, 0.44, -0.72), V(0.4, 0.34, 0.6), 34, gold, 0.1, 0.009),
    // two long tails, feathered with hairs
    ...[-1, 1].flatMap((s) => [taperedLimb([V(s * 0.14, 0.42, -1.34), V(s * 0.26, 0.46, -1.62), V(s * 0.4, 0.6, -1.94)], [0.04, 0.028, 0.005], brown, 6), ...Array.from({ length: 10 }, (_, i) => { const u = i / 10, p = V(s * (0.16 + 0.22 * u), 0.43 + 0.14 * u * u, -1.38 - 0.5 * u); return paintWithUV(rodGeo(p, p.clone().add(V((i % 2 ? 1 : -1) * 0.1, 0.05, -0.05)), 0.007, 0.0015, 3), gold); })]),
  ]), (p, c) => { const heart = p.z > 0.2 && p.z < 0.75 ? 1 - S(Math.hypot(p.x * 1.5, (p.z - 0.45) * 0.7), 0.05, 0.16) : 0; c.multiplyScalar((0.84 + 0.2 * sin(p.x * 17 + 2 * sin(p.z * 9)) * sin(p.z * 21)) * (1 - 0.6 * heart * S(p.y, 0.7, 0.9))); });   // mottled, a dark heart on its shield
  // short leather wings over the front of its back, and the hind pair rolled into two thin tails
  const wings = [-1, 1].map((s) => merge([
    recolor(loft([{ z: 0.1, x: s * 0.14, y: 0.74, rx: 0.1, ry: 0.06, color: dark }, { z: -0.08, x: s * 0.18, y: 0.765, rx: 0.23, ry: 0.075, color: gold }, { z: -0.36, x: s * 0.18, y: 0.76, rx: 0.24, ry: 0.07, color: gold }, { z: -0.62, x: s * 0.14, y: 0.73, rx: 0.17, ry: 0.05, color: gold }, { z: -0.74, x: s * 0.1, y: 0.71, rx: 0.06, ry: 0.03, color: dark }], 12), (p, c) => { if (sin(abs(p.x) * 46 + p.z * 13) > 0.62 || abs(sin(p.z * 14 + abs(p.x) * 5)) < 0.12) c.lerp(TMP.set(dark), 0.75); }),
    taperedLimb([V(s * 0.07, 0.73, -0.6), V(s * 0.08, 0.76, -1.0), V(s * 0.1, 0.78, -1.5)], [0.05, 0.045, 0.006], '#8a5a30', 7),
  ]));
  const head = merge([
    loft([{ z: -0.06, rx: 0.2, ry: 0.19, color: dark, ao: 0.7 }, { z: 0.06, y: 0.01, rx: 0.27, ry: 0.25, color: brown }, { z: 0.2, y: -0.01, rx: 0.24, ry: 0.22, color: brown }, { z: 0.34, y: -0.06, rx: 0.15, ry: 0.15, color: gold }, { z: 0.42, y: -0.1, rx: 0.08, ry: 0.08, color: dark, ao: 0.85 }], 14),
    ...[-1, 1].flatMap((s) => [taperedLimb([V(s * 0.08, -0.12, 0.34), V(s * 0.12, -0.18, 0.46), V(s * 0.02, -0.2, 0.52)], [0.045, 0.036, 0.006], horn, 7), taperedLimb([V(s * 0.1, -0.16, 0.26), V(s * 0.17, -0.3, 0.38), V(s * 0.13, -0.38, 0.46)], [0.026, 0.024, 0.016], gold, 6)]),
    ...hairs(R, V(0, 0.01, 0.12), V(0.25, 0.23, 0.18), 16, gold, 0.08, 0.008),
  ]);
  const eye = merge([-1, 1].map((s) => ball(s * 0.2, 0.09, 0.2, 0.065, 0.075, 0.07, '#e8a030', 11)));
  // a shovel, its shoulder at the origin, reaching out and forward: a thick arm, then the horned palm with four claws spread like a hand
  const shovel = (s) => ({
    arm: merge([taperedLimb([V(0, 0, 0), V(s * 0.14, 0.02, 0.12), V(s * 0.24, -0.02, 0.3)], [0.14, 0.2, 0.15], brown, 11), ...hairs(R, V(s * 0.14, 0.04, 0.14), V(0.17, 0.16, 0.16), 14, gold, 0.1, 0.009)]),
    palm: merge([
      recolor(loft([{ z: -0.08, rx: 0.12, ry: 0.1, color: brown, ao: 0.85 }, { z: 0.06, x: s * 0.02, rx: 0.2, ry: 0.115, color: brown }, { z: 0.22, x: s * 0.05, rx: 0.27, ry: 0.1, color: horn }, { z: 0.36, x: s * 0.06, rx: 0.27, ry: 0.08, color: horn }, { z: 0.44, x: s * 0.06, rx: 0.2, ry: 0.05, color: horn, ao: 0.9 }], 14), (p, c) => c.multiplyScalar(0.85 + 0.3 * abs(sin(p.x * 22)))),
      ...[[-0.2, 0.36, -0.34, 0.24], [-0.05, 0.42, -0.1, 0.32], [0.11, 0.42, 0.14, 0.33], [0.26, 0.34, 0.4, 0.25]].map(([x, z, out, l]) => recolor(taperedLimb([V(s * x, 0, z), V(s * (x + out * l * 0.5), 0.02, z + l * 0.62), V(s * (x + out * l * 0.7), -0.05, z + l * 1.05)], [0.075, 0.055, 0.008], horn, 8), (p, c) => c.lerp(TMP.set('#f0c070'), S(p.z, z + l * 0.25, z + l)))),
      ...hairs(R, V(s * 0.03, 0, 0.06), V(0.2, 0.09, 0.1), 10, gold, 0.1, 0.009),
    ]),
  });
  const feeler = (s) => taperedLimb([V(0, 0, 0), V(s * 0.18, 0.1, 0.22), V(s * 0.48, 0.06, 0.42), V(s * 0.8, -0.1, 0.44)], [0.028, 0.02, 0.014, 0.005], gold, 6);
  const femur = (l, r) => merge([taperedLimb([V(0, 0, 0), V(l * 0.35, 0.02, 0), V(l, 0, 0)], [r * 0.85, r * 1.25, r * 0.7], brown, 9), ...hairs(R, V(l * 0.45, 0, 0), V(l * 0.35, r, r), 7, gold, 0.08, 0.008)]);
  const shin = (l) => merge([taperedLimb([V(0, 0, 0), V(l * 0.5, 0.01, 0), V(l * 0.72, 0, 0), V(l, -0.04, 0)], [0.055, 0.06, 0.03, 0.01], brown, 7), ...[0.4, 0.5, 0.6, 0.68].flatMap((u, i) => [-1, 1].map((q) => paintWithUV(rodGeo(V(l * u, 0, 0), V(l * u + 0.1, -0.02, q * 0.09), 0.018, 0.003, 4), i % 2 ? gold : horn)))]);
  return { body, wings, head, eye, shovels: [shovel(-1), shovel(1)], feelL: merge([feeler(-1)]), feelR: merge([feeler(1)]), femurs: [femur(0.42, 0.08), femur(0.56, 0.12)], shins: [shin(0.6), shin(0.72)] };
}
export function buildMoleCricket() {
  const G = (GEO.mole ||= moleParts()), M = mats();
  const outer = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group();
  outer.add(body);
  body.add(new THREE.Mesh(G.body, M.velvet), head);
  const wings = G.wings.map((g) => { const p = new THREE.Group(); p.add(new THREE.Mesh(g, M.striae)); body.add(p); return p; });
  head.position.set(0, 0.45, 0.98); head.add(new THREE.Mesh(G.head, M.velvet));
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = eyeGroup(head, [eye]);
  const ants = feelers(head, (s) => (s < 0 ? G.feelL : G.feelR), M.matte, 0.1, 0.1, 0.3);
  const hands = [-1, 1].map((s, j) => {
    const arm = new THREE.Group(), palm = new THREE.Group();
    arm.position.set(s * 0.3, 0.34, 0.72); palm.position.set(s * 0.25, -0.03, 0.34);
    arm.add(new THREE.Mesh(G.shovels[j].arm, M.velvet), palm); palm.add(new THREE.Mesh(G.shovels[j].palm, M.shell)); body.add(arm);
    return { arm, palm, s, dig: { x: 0, v: 0 } };
  });
  const { legs, gait } = sixLegs(body, [
    { femur: G.femurs[0], tibia: G.shins[0], L1: 0.42, L2: 0.6, x: 0.36, y: 0.32, z: 0.24, rx: 0.88, rz: 0.3 },
    { femur: G.femurs[1], tibia: G.shins[1], L1: 0.56, L2: 0.72, x: 0.34, y: 0.34, z: -0.12, rx: 0.92, rz: -0.66 },
  ], M.velvet, { stride: 0.38, stepH: 0.16, stepDur: 0.08 });
  const low = { x: 0, v: 0 }, tilt = { x: 0, v: 0 };
  let t = 0, k = 0, dig = 0;
  // its charge (attack-motion "roll", the millipede's own timing: curlK is how far its head is down, spinA drives the shovels): it sinks
  // on its elbows, shovels crossed before its face; paws the ground, faster and faster, rump up and shivering; then ploughs, stretched flat
  // behind the wedge of its shovels; and stops nose down in the heap it has pushed up, hind legs scrabbling, before it backs out and shakes
  const anim = (dt, e) => {
    t += dt;
    k += (min(1, Math.hypot(e.vel.x, e.vel.z) * 7) - k) * (1 - Math.exp(-10 * dt));
    const A = e.atk, ph = A ? A.phase : 'idle', key = A?.key, down = e.curlK || 0, u = A && A.len > 0 ? min(1, A.st / A.len) : 0;
    let rush = 0, paw = 0, stuck = 0, shake = 0, len = 1, back = 0, dizzy = 0;
    if (ph === 'build' && key === 'spin') { paw = 0.35 + 0.65 * u; back = -0.3 * coil(u, A.style.hold, A.style.over) * A.vary; shake = (A.still ? 0 : quiver(u, A.t, e.phase, 40)) * A.quiet; }
    else if (ph === 'build') back = -0.12 * down;
    else if (ph === 'swing') { const s = snap(min(1, A.pt / A.style.strike), A.tier.over); rush = min(1, s); back = -0.3 * (1 - s) + 0.18 * s; len = A.smear ? 1 + (knobs().smear - 1) * 0.7 : 1 + (A.tier.stretch - 1) * 0.8 * min(1, s); }
    else if (ph === 'recoil' && key !== 'rest') { const q = min(1, A.k * 2); stuck = 1 - S(q, 0.72, 1); back = 0.18 * (1 - S(q, 0, 0.3)); len = 1 - 0.22 * settle(min(1, A.pt / 0.35), 2, 2) * min(1, A.pt / 0.03); }
    else if (ph === 'recoil') dizzy = min(1, (1 - u) * 1.6) * min(1, A.st / 0.12) * (1 - S(A.st, 0.7, 1.1));
    dig += dt * (4 + 9 * k + 30 * paw + 46 * rush + 34 * stuck);
    const step = t * (5 + 16 * k), scr = stuck * sin(t * 44);
    spring(low, 0.12 * down + 0.03 * k, 0.05, 2, dt); spring(tilt, 0.2 * down + 0.13 * paw + 0.34 * stuck - 0.12 * rush, 0.06, 1.8, dt);
    const bodyY = abs(sin(step)) * 0.02 * k * (1 - down) - low.x + 0.95 * sin(max(0, tilt.x));   // (its nose stays on the ground as its rump goes up)
    body.position.set(dizzy * 0.05 * sin(t * 34), bodyY, back);
    body.rotation.set(tilt.x + shake * 0.04 - 0.1 * (e?.entryK || 0), 0.05 * scr + dizzy * 0.2 * sin(t * 31), 0.04 * sin(step) * k * (1 - down) + dizzy * 0.24 * sin(t * 31 + 1) + shake * 0.05 + 0.08 * rush * sin(dig));
    stretch(body, len);
    gait.update(dt, e, { bodyY, bend: 0.8 * down, skidZ: -0.28 * rush + 0.14 * scr, trigPhase: step, trigAmp: k });
    // the shovels: patting along as it walks; crossed before its face; clawing turn about; held in a wedge as it goes, sweeping mud aside
    for (const H of hands) {
      const beat = sin(dig + (H.s > 0 ? PI : 0));
      spring(H.dig, beat * (0.22 * k * (1 - down) + 0.75 * paw + 0.3 * rush + 0.5 * stuck), 0.03, 2, dt);
      const lift = max(0, H.dig.x);
      H.arm.rotation.set(0.12 - 0.12 * down - 0.8 * max(0, tilt.x) - 0.7 * lift + 0.35 * min(0, H.dig.x) - 0.1 * rush, H.s * (0.12 - 0.62 * down + 0.45 * (rush + paw) * max(0, -H.dig.x)), 0);
      H.palm.rotation.set(0.1 - 0.3 * down + 0.6 * lift, H.s * (0.1 - 0.4 * down), H.s * (-0.25 + 0.95 * down));
    }
    head.position.set(0, 0.45 - 0.05 * down, 0.98 - 0.1 * down); head.rotation.set(0.14 * k + 0.3 * down - 0.45 * tilt.x, dizzy * 0.5 * sin(t * 29) - gait.turnRate * 0.04, 0);
    wings.forEach((p, j) => p.rotation.set(0.02 * sin(t * 50) * paw, 0, (j ? 1 : -1) * (0.06 * paw + 0.12 * rush) * (0.7 + 0.3 * sin(t * 70))));
    for (const a of ants) { spring(a.x, 0.18 * sin(t * (2 + 6 * k) + a.s * 1.5) * (1 - down) + 0.5 * down, 0.05, 1.9, dt); a.p.rotation.set(a.x.x, -a.s * (0.7 * down + 0.6 * rush), 0); }
    if (A) eyes(face, A);
  };
  anim.reset = () => { t = k = dig = 0; low.x = low.v = tilt.x = tilt.v = 0; for (const H of hands) H.dig.x = H.dig.v = 0; gait.reset(); calmFeelers(ants); stretch(body, 1); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, sounds: { ballCurl: 'moleDown', ballRev: 'moleDig', ballGo: 'moleGo' }, deathParts: legs.map((L) => L.hip), deathRig: { limbs: legs.map((L) => L.hip), detach: [...hands.map((H) => H.arm), ...wings, head], eyes: face } };
}

// ------------------------------------------------------------------ phantom crane fly
// A phantom crane fly: next to no body, and six legs banded black and white, spread like the ribs of an umbrella, that it hangs its
// weight on the air with. Drifting, it comes and goes, dark one moment and pale the next. Over you, the legs let down into a cage.
const BONE = 1.75, SHANK = 2.35;   // how long its legs are, to the knee and from it
function phantomParts() {
  const black = '#16121a', white = '#f4eee0', dusk = '#4a4458', R = seeded(113);
  const body = merge([
    loft([
      { z: -0.26, y: 0.02, rx: 0.08, ry: 0.08, color: black, ao: 0.8 }, { z: -0.12, y: 0.07, rx: 0.17, ry: 0.18, color: dusk }, { z: 0.06, y: 0.1, rx: 0.2, ry: 0.22, top: 1.15, color: black }, { z: 0.2, y: 0.05, rx: 0.15, ry: 0.16, color: dusk }, { z: 0.3, y: 0, rx: 0.07, ry: 0.07, color: black, ao: 0.75 },
      { z: 0.36, y: -0.01, rx: 0.12, ry: 0.12, color: black }, { z: 0.46, y: -0.03, rx: 0.12, ry: 0.12, color: dusk }, { z: 0.56, y: -0.1, rx: 0.05, ry: 0.06, color: black, ao: 0.85 }], 14),
    taperedLimb([V(0, -0.08, 0.52), V(0, -0.22, 0.6), V(0, -0.36, 0.6)], [0.045, 0.034, 0.014], black, 7),
    ...[-1, 1].map((s) => taperedLimb([V(0, 0.09 * 1, 0.2), V(s * 0.012, 0.3, 0.08), V(s * 0.012, 0.28, -0.1)], [0.01, 0.018, 0.008], white, 5)),   // a white stripe down its back
    ...hairs(R, V(0, 0.1, 0.05), V(0.19, 0.24, 0.2), 20, dusk, 0.09, 0.008),
  ]);
  // the abdomen: long, thin, ringed white, a needle at its end
  const rump = merge([
    ...Array.from({ length: 7 }, (_, i) => { const z = -i * 0.2, r = 0.085 + 0.03 * sin(i * 0.7) + (i === 5 ? 0.02 : 0); return loft([{ z: z + 0.02, rx: r * 0.7, ry: r * 0.7, color: white, ao: 0.8 }, { z: z - 0.03, rx: r, ry: r, color: white }, { z: z - 0.06, rx: r * 1.02, ry: r, color: black }, { z: z - 0.17, rx: r, ry: r * 0.98, color: black }, { z: z - 0.2, rx: r * 0.7, ry: r * 0.7, color: black, ao: 0.7 }], 10); }),
    taperedLimb([V(0, 0, -1.36), V(0, 0.02, -1.52), V(0, -0.02, -1.7)], [0.06, 0.04, 0.004], dusk, 7),
  ]);
  const eye = merge([-1, 1].map((s) => ball(s * 0.1, 0.02, 0.44, 0.075, 0.09, 0.08, '#8a3aa0', 11)));
  const feeler = (s) => merge([taperedLimb([V(0, 0, 0), V(s * 0.16, 0.18, 0.16), V(s * 0.42, 0.24, 0.3), V(s * 0.7, 0.16, 0.34)], [0.014, 0.011, 0.008, 0.003], black, 5), ...Array.from({ length: 8 }, (_, i) => { const u = 0.2 + i * 0.09, p = V(s * 0.72 * u, 0.24 * sin(u * 2.2), 0.36 * u); return paintWithUV(rodGeo(p, p.clone().add(V(0, 0.09, 0.03)), 0.006, 0.0015, 3), white); })]);
  const femur = merge([bandedLimb([[0, 0.042], [BONE * 0.3, 0.05], [BONE * 0.92, 0.034], [BONE, 0.042]], [[-1, black], [BONE * 0.4, white], [BONE * 0.55, black], [BONE * 0.9, white]]), ball(BONE, 0, 0, 0.052, 0.052, 0.052, white, 9)]);
  // the shank: thin, then the swollen foot joints full of air that it floats by, white to black, down to a black claw
  const shank = merge([
    bandedLimb([[0, 0.042], [0.28, 0.03], [0.46, 0.028], [0.49, 0.044], [0.55, 0.074], [0.63, 0.07], [0.68, 0.034], [0.71, 0.036], [0.76, 0.056], [0.81, 0.05], [0.85, 0.026], [0.9, 0.028], [1, 0.004]].map(([u, w]) => [u * SHANK, w]), [[-1, black], [0.16 * SHANK, white], [0.28 * SHANK, black], [0.475 * SHANK, white], [0.6 * SHANK, black], [0.7 * SHANK, white], [0.79 * SHANK, black]], 0.05, 10),
    ...Array.from({ length: 14 }, (_, i) => { const u = 0.5 + (i >> 1) * 0.05; return paintWithUV(rodGeo(V(u * SHANK, 0.05, 0), V(u * SHANK + 0.05, 0.05 + (i % 2 ? 0.14 : -0.12), 0), 0.009, 0.0015, 3), dusk); }),
  ]);
  const shape = { len: 1.75, wide: [0.2, 0.18], nu: 16, nv: 3, lo: (u) => -0.03 - 0.17 * sin(PI * min(1, u * 0.78 + 0.1)) ** 0.9 * S(u, 0, 0.2) + 0.12 * S(u, 0.85, 1), hi: (u) => 0.03 + 0.13 * sin(PI * min(1, u * 0.8 + 0.1)) - 0.09 * S(u, 0.86, 1), lift: (u) => 0.05 * sin(u * PI) };
  const wing = wingTexture(512, 128, (g, w, h) => {
    g.fillStyle = 'rgba(196,204,232,.3)'; g.fillRect(0, 0, w, h); g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { g.strokeStyle = 'rgba(30,24,40,.85)'; g.lineWidth = i ? 3 : 6; const y = h * (0.08 + i * 0.165); g.beginPath(); g.moveTo(0, h * 0.5); g.bezierCurveTo(w * 0.25, y, w * 0.6, y, w, mix(y, h / 2, 0.3)); g.stroke(); }
    for (const x of [0.46, 0.7, 0.93]) { const q = g.createRadialGradient(x * w, h * 0.4, 0, x * w, h * 0.4, h * 0.42); q.addColorStop(0, 'rgba(20,14,30,.85)'); q.addColorStop(1, 'rgba(20,14,30,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }
  });
  const knob = (s) => merge([taperedLimb([V(0, 0, 0), V(s * 0.16, 0.02, -0.06), V(s * 0.24, 0.03, -0.08)], [0.012, 0.01, 0.012], white, 5), ball(s * 0.27, 0.03, -0.09, 0.045, 0.036, 0.036, white, 8)]);
  return { body, rump, eye, feelL: feeler(-1), feelR: feeler(1), femur, shank, wings: [sheet(-1, shape), sheet(1, shape)], wing, knobs: [knob(-1), knob(1)] };
}
const LEG_AT = [30, 90, 150, 210, 270, 330].map((d) => d * PI / 180), BENT = { shoulder: 0, knee: 0 };
export function buildPhantomCraneFly() {
  const G = (GEO.phantom ||= phantomParts()), M = mats();
  MAT.phantomWing ||= clearWing(G.wing, 0.35);
  const outer = new THREE.Group(), body = new THREE.Group(), rump = new THREE.Group();
  outer.add(body);
  body.add(new THREE.Mesh(G.body, M.velvet), rump); rump.position.set(0, 0.03, -0.24); rump.add(new THREE.Mesh(G.rump, M.chitin));
  const eye = new THREE.Mesh(G.eye, M.compoundEye), face = eyeGroup(body, [eye]);
  const ants = feelers(body, (s) => (s < 0 ? G.feelL : G.feelR), M.matte, 0.05, 0.08, 0.5);
  const wings = [-1, 1].map((s, j) => { const beat = new THREE.Group(), turn = new THREE.Group(); beat.position.set(s * 0.12, 0.24, 0.06); beat.add(turn); turn.add(new THREE.Mesh(G.wings[j], MAT.phantomWing)); body.add(beat); return { beat, turn, s }; });
  const halteres = [-1, 1].map((s, j) => { const p = new THREE.Group(); p.position.set(s * 0.13, 0.12, -0.14); p.add(new THREE.Mesh(G.knobs[j], M.matte)); body.add(p); return { p, s }; });
  const legs = LEG_AT.map((a, i) => {
    const hip = new THREE.Group(), swing = new THREE.Group(), femur = new THREE.Group(), knee = new THREE.Group();
    hip.position.set(0.13 * sin(a), -0.06, 0.04 + 0.16 * cos(a)); hip.add(swing); swing.add(femur); femur.add(new THREE.Mesh(G.femur, M.chitin), knee); knee.position.x = BONE; knee.add(new THREE.Mesh(G.shank, M.chitin)); body.add(hip);
    return { hip, swing, femur, knee, a, i, x: { x: 2.3 * sin(a), v: 0 }, y: { x: -0.4, v: 0 }, z: { x: 2.3 * cos(a), v: 0 } };
  });
  const sag = { x: 0, v: 0 }, sway = { x: 0, v: 0 };
  const shade = new THREE.Color(0, 0, 0);
  let t = 0, beat = 0, fwd = 0, side = 0, dim = 1, tint = null;
  // its cage (attack-motion "pounce"; the word's own clocks: words.js cage): it drifts in over you and hangs there while its legs open and
  // let down one after another round you, trembling; at the lock they stop, drawn up; they stab down together, the body dropping between them.
  // Caught, it bounces on its legs; missed, they are fast in the mud: it sags and hauls at them, one at a time, till they come free
  const anim = (dt, e) => {
    t += dt;
    const near = 1 - Math.exp(-6 * dt), ry = e.root?.rotation.y || 0, v = e.vel, sc = max(1e-4, e.mesh?.scale.x || e.r || 0.045);
    fwd += ((v ? v.x * sin(ry) + v.z * cos(ry) : 0) - fwd) * near; side += ((v ? v.x * cos(ry) - v.z * sin(ry) : 0) - side) * near;
    const A = e.atk, ph = A ? A.phase : 'idle', key = A?.key, floor = e.cageAt ? (e.cageAt.y - e.pos.y) / sc : -3.4, ring = (e.cageR || 0.13) / sc, own = e.faceLock && e.cageFeet;
    let open = 0, draw = 0, stab = 0, held = 0, high = 0, nod = 0, shake = 0, jolt = 0;
    if (ph === 'build') { open = min(1, coil(min(1, A.k * 1.15), 0.6, 0.04)); draw = A.still ? 1 : S(A.k, 0.6, 0.85); high = open; nod = 0.45 * open; shake = quiver(A.k, A.t, e.phase, 31) * A.quiet * (A.still ? 0 : 1); }
    else if (ph === 'swing') { open = 1; stab = snap(min(1, A.pt / 0.08), 0); draw = 1 - stab; high = 1 - stab; nod = 0.45 + 0.2 * stab; }
    else if (ph === 'recoil') { const off = S(A.k, 0.8, 1); held = 1 - off; open = held; stab = held; nod = 0.5 * held; jolt = settle(min(1, A.pt / 0.5), 3, 2) * min(1, A.pt / 0.03); }
    const ek = e?.entryK || 0;
    // the legs: at ease, spread and rowing gently on the air; else let down on the ring round what is under it
    for (const L of legs) {
      const c = sin(L.a), d = cos(L.a), late = L.i * 1.05 + e.phase, down = own ? (own[L.i] - e.pos.y) / sc : floor, breathe = sin(t * 1.5 + late), wide = 2.25 + 0.22 * breathe - 0.7 * ek;
      const k = clamp(open * 1.5 - (ph === 'build' ? ((L.i * 5) % 6) * 0.09 : 0), 0, 1), haul = held * (A && !A.hit ? max(0, sin(t * 13 + L.i * 2.4)) : 0);
      const ax = c * wide - side * 0.8, az = d * wide - fwd * 1.1, ay = -0.55 + 0.25 * sin(t * 1.5 + late + 1) - 0.35 * abs(fwd);
      const bx = c * ring * (1 + 0.16 * draw), bz = d * ring * (1 + 0.16 * draw), by = mix(down * 0.52 + 0.7 * draw, down, stab) + 0.18 * haul;
      const T = 0.09;
      if (stab > 0.3 && !e.unseen) { L.x.x = bx; L.y.x = by; L.z.x = bz; L.x.v = L.y.v = L.z.v = 0; }
      else { spring(L.x, mix(ax, bx, k), T, 1.7, dt); spring(L.y, mix(ay, by, k) + shake * 0.05 * (L.i % 2 ? 1 : -1), T, 1.7, dt); spring(L.z, mix(az, bz, k), T, 1.7, dt); }
    }
    spring(sag, held * (0.5 + 0.16 * sin(t * 13)) + 0.55 * jolt, 0.05, 1.7, dt); spring(sway, clamp(side * 0.9, -0.35, 0.35), 0.16, 1.5, dt);
    const by = sin(t * 1.9 + e.phase) * 0.14 * (1 - open) - sag.x, rx = 0.12 + clamp(fwd * 0.5, -0.2, 0.3) * (1 - open) + nod + shake * 0.03, rz = sway.x * (1 - open) + held * 0.1 * sin(t * 13);
    body.position.set(0, by, 0); body.rotation.set(rx, 0, rz);
    // each leg solved to its foot, in the body's own tilted frame
    for (const L of legs) {
      const y = L.y.x - by, cz = cos(-rz), sz = sin(-rz), x1 = L.x.x * cz - y * sz, y1 = L.x.x * sz + y * cz, cx = cos(-rx), sx = sin(-rx), y2 = y1 * cx - L.z.x * sx, z2 = y1 * sx + L.z.x * cx;
      const dx = x1 - L.hip.position.x, dy = y2 - L.hip.position.y, dz = z2 - L.hip.position.z;
      solveLeg2Bone(max(0.05, Math.hypot(dx, dz)), dy, BONE, SHANK, BENT);
      L.swing.rotation.y = Math.atan2(-dz, dx); L.femur.rotation.z = BENT.shoulder; L.knee.rotation.z = BENT.knee;
    }
    // it comes and goes: its own colours darken and pale again as it drifts, the streaks in it never. Whole the moment it means you harm
    const T = tint = e.model?.value?.tint;
    if (T) {
      if (!shade.r) shade.copy(T);
      const see = LOOK.num('phantom-fade', 0.22), want = ph === 'idle' && !ek ? mix(see, 1, S(sin(t * LOOK.num('phantom-fade-speed', 0.9) + e.phase * 3), -0.5, 0.6)) : 1;
      dim += (want - dim) * (1 - Math.exp(-(want > dim ? 9 : 3) * dt));
      T.setRGB((Math.floor(shade.r * dim * 256) + (shade.r * 256) % 1) / 256, shade.g * dim, shade.b * dim);   // (the last bits of its red say which streaks it wears: enemies.js)
    }
    beat += dt * (60 + 40 * high + 50 * held);
    for (const W of wings) { W.beat.rotation.set(0.1 * cos(beat), 0, W.s * (0.2 + sin(beat) * (0.5 - 0.2 * high) + 0.45 * high)); W.turn.rotation.y = -W.s * (1.3 - 0.3 * ek); }
    for (const H of halteres) H.p.rotation.z = -H.s * 0.5 * sin(beat);
    rump.rotation.set(-0.12 + 0.07 * sin(t * 1.9 + 0.8) - fwd * 0.3 + 0.7 * high - 0.5 * stab * (1 - held) + 0.3 * jolt, -side * 0.5, 0);
    for (const a of ants) { spring(a.x, 0.12 * sin(t * 2 + a.s) + 0.3 * open, 0.08, 1.8, dt); a.p.rotation.set(-a.x.x, 0, 0); }
    if (A) eyes(face, A);
  };
  anim.whole = () => { if (tint && shade.r) tint.copy(shade); };
  anim.reset = () => { t = beat = fwd = side = 0; dim = 1; shade.setRGB(0, 0, 0); for (const q of [sag, sway]) q.x = q.v = 0; for (const L of legs) { L.x.x = 2.3 * sin(L.a); L.y.x = -0.4; L.z.x = 2.3 * cos(L.a); L.x.v = L.y.v = L.z.v = 0; } calmFeelers(ants); body.position.set(0, 0, 0); body.rotation.set(0, 0, 0); restEyes(face); };
  return { body: outer, face: new THREE.Group(), anim, deathRig: { limbs: legs.map((L) => L.hip), detach: [...wings.map((W) => ({ mesh: W.beat, mode: 'flutter' })), rump], eyes: face } };
}

Object.assign(NATIVES, { scorpionfly: buildScorpionfly, bellspider: buildBellSpider, molecricket: buildMoleCricket, phantom: buildPhantomCraneFly });
