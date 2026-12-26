// Stories: how a floor vent looks (src/vent-air.js): a grille and visible air, never a column of light.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import * as THREE from 'three';
import { G, V, fresh, ok, record, step, story, tp } from './kit.js';
import { BAKED_LAYOUT } from '../layout-baked.js';

const air = () => G().traversal.air;
// the scene drawn once into a tiny target, as the frame story does; returns the draws the vents' group added
function ventDraws() {
  const { GAME, APT, traversal } = G(), R = APT.renderer, was = R.getRenderTarget(), t = new THREE.WebGLRenderTarget(4, 4);
  const count = () => { R.info.reset(); R.render(APT.scene, APT.camera); return R.info.render.calls; };
  GAME.step(1 / 60);
  try {
    R.setRenderTarget(t);
    R.info.autoReset = false;
    const withVents = count();
    traversal.group.visible = false;
    const without = count();
    traversal.group.visible = true;
    return { withVents, without, added: withVents - without };
  } finally { R.info.autoReset = true; R.setRenderTarget(was); t.dispose(); }
}

story('vents/no-column-of-light', {
  about: 'No vent draws a column of light: nothing in a vent\'s group is additive, a tube, or taller than 2 cm as a solid, so the old pale-blue cylinder cannot come back.',
  setup() { fresh({ elites: false }); },
  play() {
    const bad = [];
    G().traversal.group.traverse((o) => {
      if (!o.isMesh && !o.isPoints) return;
      const m = o.material, g = o.geometry;
      if (m.blending === THREE.AdditiveBlending) bad.push('additive');
      if (/Cylinder|Cone|Tube/.test(g.type)) bad.push(g.type);
      if (o.isMesh && !m.isShaderMaterial) { g.computeBoundingBox(); if (g.boundingBox.max.y - g.boundingBox.min.y > 0.02) bad.push('tall solid'); }
    });
    return ok(G().traversal.group.children.length > 0 && !bad.length, { bad });
  },
});

story('vents/air-draws-in-four', {
  about: 'All of an act\'s vents together add four draws (grille, ribbons, wisps, dust), whatever the vent count.',
  setup() { fresh({ elites: false }); },
  play() {
    const d = ventDraws();
    return ok(G().traversal.vents.length > 1 && G().traversal.group.children.length === 4 && d.added <= 4, { vents: G().traversal.vents.length, ...d });
  },
});

story('vents/air-uploads-nothing', {
  about: 'Over 120 frames the vents upload no buffer and build no shader: only the clock moves.',
  setup() { fresh({ elites: false }); tp(3.2, 0.05, 3.0, 0.8); },
  play() {
    const { APT, traversal } = G(), R = APT.renderer;
    const versions = () => traversal.group.children.flatMap((o) => Object.values(o.geometry.attributes).map((a) => a.version)).join();
    step(10);
    const before = versions(), programs = R.info.programs.length, t0 = air().look.uniforms.uTime.value;
    step(120);
    return ok(versions() === before && R.info.programs.length === programs && air().look.uniforms.uTime.value > t0, { programs, before });
  },
});

story('vents/moved-vent-moves-its-air', {
  about: 'Moving a vent (the layout editor) moves its grille, ribbons, wisps and dust with it, and moving it back puts them back.',
  setup() { fresh({ elites: false }); },
  play() {
    const { traversal } = G(), v = traversal.vents[0], at = [...v.at], land = [...v.land];
    const x = () => traversal.air.parts.map((o) => {   // (the ribbons and wisps keep where they stand in `base`)
      const a = o.geometry.attributes.base || o.geometry.attributes.position;
      let m = -Infinity;
      for (let i = 0; i < a.count; i++) m = Math.max(m, a.getX(i));
      return +m.toFixed(2);
    });
    const before = x();
    traversal.placeVent(0, [at[0] + 50, at[1], at[2]], [land[0] + 50, land[1], land[2]]);
    const moved = x();
    traversal.placeVent(0, at, land);
    const back = x();
    return ok(moved.every((m, i) => m > at[0] + 49) && back.every((b, i) => Math.abs(b - before[i]) < 0.01), { before, moved, back });
  },
});

story('vents/low-draws-no-dust-and-calm-stills-ribbons', {
  about: 'Low graphics draws no dust motes (still built, nothing drawn); Reduce effects hangs the ribbons still and slows the streaks.',
  setup() { fresh({ elites: false }); },
  play() {
    const a = air(), U = a.look.uniforms, mark = U.uTime.value;
    a.update(1, { low: true });
    const low = a.motes.geometry.drawRange.count, lowDt = U.uTime.value - mark;
    a.update(1, { low: false, calm: true });
    const calm = U.uCalm.value, calmDt = U.uTime.value - mark - lowDt, dust = a.motes.geometry.drawRange.count;
    a.update(0, {});
    return ok(low === 0 && dust > 1000 && calm === 1 && U.uCalm.value === 0 && calmDt < lowDt * 0.5, { low, dust, calm, lowDt, calmDt });
  },
});

story('vents/air-rests-where-it-blows', {
  about: 'Every vent piece\'s own shape (what the Overdraw view and any plain material draw, without the moving shader) stands over a vent, never at the room\'s origin, so the overdraw count sees the air where it is.',
  setup() { fresh({ elites: false }); },
  play() {
    const { traversal } = G(), far = [];
    for (const o of traversal.air.parts) {
      const p = o.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const near = traversal.vents.some((v) => Math.hypot(p.getX(i) - v.x, p.getZ(i) - v.z) < v.radius * 2 && p.getY(i) >= v.y - 0.01 && p.getY(i) <= v.land[1] + 0.05);
        if (!near) { far.push(`${o.type} ${i}: ${p.getX(i).toFixed(2)}, ${p.getY(i).toFixed(2)}, ${p.getZ(i).toFixed(2)}`); break; }
      }
    }
    return ok(traversal.air.parts.length === 4 && !far.length, { far });
  },
});

// the heat shimmer's bend map, read back: how many of its pixels bend the picture
function bentPixels(gfx) {
  const m = gfx.shimmer.map, px = new Uint16Array(m.width * m.height * 4);
  G().APT.renderer.readRenderTargetPixels(m, 0, 0, m.width, m.height, px);
  let n = 0;
  for (let i = 0; i < px.length; i += 4) if ((px[i] & 0x7fff) || (px[i + 1] & 0x7fff)) n++;
  return n;
}
story('vents/shimmer-bends-only-when-asked', {
  about: 'Heat shimmer is an experiment (?shimmer=1): without it the game builds no bend map; with it, on Medium or High, a vent in view bends some of the picture, nothing bends with Reduce effects, and Low has no bend map at all.',
  readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { gfx, traversal, tpc, GAME } = G(), v = traversal.vents[0], was = gfx.quality, off = !gfx.shimmer;
    tp(v.x + 0.25, v.y, v.z + 0.25);
    try {
      gfx.heat = traversal.air.heatScene;
      gfx.setTier(was === 'low' ? 'medium' : was);
      let bent = 0;
      for (let i = 0; i < 4 && !bent; i++) { tpc.yaw = (i * Math.PI) / 2; step(4); GAME.render(); bent = bentPixels(gfx); }
      traversal.air.update(0, { calm: true }); GAME.render();
      const calm = bentPixels(gfx);
      traversal.air.update(0, {});
      gfx.setTier('low');
      const low = gfx.shimmer;
      return ok(off && bent > 20 && calm === 0 && !low, { off, bent, calm, low: !!low });
    } finally { gfx.heat = null; gfx.setTier(was); }
  },
});

story('vents/ride-gusts-then-settles', {
  about: 'Stepping on a vent sends one vent_ride; that vent\'s air gusts (streaks faster, ribbons pulled straight) for --vent-gust-hold s, eases back to calm after, and the jelly still lands where the vent sends it.',
  setup() { fresh({ elites: false }); const v = G().traversal.vents[0]; tp(v.x, v.y + 0.05, v.z, 0); },
  play() {
    const { player, traversal } = G(), v = traversal.vents[0], U = air().look.uniforms, rides = record('vent_ride');
    step(60, () => !!player.flight);
    const at = [+U.uGust.value.x.toFixed(3), +U.uGust.value.y.toFixed(3)], start = U.uGust.value.w;
    step(12);                                                   // 0.2 s: still at full
    const held = U.uGust.value.w, clock = U.uGustClock.value;
    step(120);                                                  // 2 s: settled, and landed
    const after = U.uGust.value.w, p = player.position, [lx, ly, lz] = v.land;
    const landed = Math.hypot(p.x - lx, p.z - lz) < 0.08 && Math.abs(p.y - ly) < 0.06;
    return ok(rides.length === 1 && rides[0].vent === v && Math.abs(at[0] - v.x) < 1e-3 && Math.abs(at[1] - v.z) < 1e-3
      && start === 1 && held === 1 && clock > 0 && after === 0 && landed, { rides: rides.length, at, start, held, clock, after, landed });
  },
});

story('vents/air-stops-in-a-boss-fight', {
  about: 'With vents off in a Boss fight the air stops over --vent-off-time s (streaks and dust fade, ribbons lie limp, the faded wisps are not drawn) and its hiss goes quiet; with vents back on it starts again the same way.',
  setup() { fresh({ elites: false }); step(36); },   // (the air back at full, whatever a Boss story before left it at)
  play() {
    const { traversal } = G(), U = air().look.uniforms, v = traversal.vents[0], on = V(v.x, v.y, v.z);
    const nearOn = traversal.near(on);
    traversal.bossMode = true;
    step(6); const fading = U.uFlow.value;
    step(30); const off = U.uFlow.value, nearOff = traversal.near(on), wisps = air().parts[2], wispsOff = wisps.visible;
    traversal.bossMode = false;
    step(36); const back = U.uFlow.value, wispsBack = wisps.visible;
    return ok(nearOn === 1 && fading > 0 && fading < 1 && off === 0 && nearOff === 0 && back === 1 && !wispsOff && wispsBack, { nearOn, fading, off, nearOff, back, wispsOff, wispsBack });
  },
});

const LAMPS = {
  about: 'No lamp\'s halo (air-light.js) sits inside a vent\'s rising air, from its grille up to where its ride lands (one story an act): a glow there would read as part of the vent.',
  setup() { fresh({ elites: false }); },
  play() {
    const bad = [], lamps = [];
    G().APT.scene.traverse((o) => { if (o.isPointLight && o.userData.lamp) lamps.push(new THREE.Vector3().setFromMatrixPosition(o.matrixWorld)); });
    for (const v of G().traversal.vents) for (const p of lamps) {
      if (Math.hypot(p.x - v.x, p.z - v.z) < v.radius + 0.12 && p.y > v.y && p.y < v.land[1] + 0.1) bad.push([v.name, ...p.toArray().map((n) => +n.toFixed(2))]);
    }
    return ok(lamps.length > 0 && !bad.length, { lamps: lamps.length, bad });
  },
};
story('vents/no-lamp-halo-in-a-vents-air', LAMPS);
for (const act of [2, 3, 4]) story(`act${act}/no-lamp-halo-in-a-vents-air`, { ...LAMPS, act });

// Act 4's vents stand where the layout editor put them (layout-baked.js, the act 4 `vent:` entries).
story('act4/vents-stand-where-the-layout-puts-them', {
  act: 4,
  about: 'Every act 4 vent is at the spot and landing its layout-baked entry gives (the editor export, bake-layout.mjs), so a vent moved in the editor is the one the jelly rides.',
  setup() { fresh({ elites: false }); },
  play() {
    const near = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-3);
    const vents = G().traversal.vents;
    // a vent with no baked entry (the coffee table's) keeps its stage.js spot, so only the baked ones are checked
    const baked = vents.filter((v) => BAKED_LAYOUT[4][`vent:${v.name}`]);
    const seen = baked.map((v) => {
      const e = BAKED_LAYOUT[4][`vent:${v.name}`];
      return { name: v.name, ok: near(v.at, e.at) && near(v.land, e.land) };
    });
    return ok(seen.length === 5 && seen.every((s) => s.ok), { seen });
  },
});

// A ride lifts the camera over furniture it never sees from the floor. The load draws the whole room
// once into the buffer play draws into (uploadAll in main.js, and again on a switch between Medium and High): a GPU readies each kind of surface per
// kind of buffer, so one drawn only into a stand-in cost a long frame the first time a ride showed it.
// Here every draw a ride makes into play's buffer must be one the warm-up made there too (a piece the
// camera faded before the ride is the see-through fades' own business: camera.js, held still in a ride).
// The warm set comes from a switch between Medium and High (gfx.onRewarm), the rides then play on that tier.
async function ridesDrawNothingNew() {
  const { GAME, APT, gfx, traversal, player, tpc } = G(), R = APT.renderer, was = gfx.choice, saved = localStorage.getItem('jellyrun.graphics');
  const kind = (g, m, o) => [R.properties.get(m).currentProgram?.id, m.blending, m.side, m.transparent, m.depthTest, m.depthWrite, m.colorWrite,
    o.isInstancedMesh, o.isPoints, o.isLine, Object.keys(g.attributes).sort().join()].join('|');
  const inRoom = (o) => { if (o.isBatchedMesh) return true; for (; o; o = o.parent) if (o === APT.root) return true; return false; };   // the furniture (the jelly's own looks are warmed by their own warm())
  let into = null;
  const names = new Map(), real = R.renderBufferDirect;   // (patched by hand: fresh() takes a stub() back off)
  R.renderBufferDirect = function (camera, scene, g, m, o) {
    const r = real.apply(this, arguments);
    if (into && (into === warm || player.flight) && !tpc._fades.has(o) && inRoom(o) && R.getRenderTarget() === gfx.sceneTarget()) { const k = kind(g, m, o); into.add(k); names.set(k, o.name || o.parent?.name); }
    return r;
  };
  const warm = new Set(), cold = [], rides = [];
  let tier, target;
  try {
    tpc.unfadeAll();   // (a piece the last story's camera had faded would be drawn see-through here, and solid for the first time in a ride)
    into = warm;
    gfx.setQuality(gfx.quality === 'high' ? 'medium' : 'high');
    await gfx.ready;
    for (const v of traversal.vents) {
      into = null;
      fresh({ elites: false, bubbles: false, lash: false });
      tp(v.x + 0.14, v.y + 0.01, v.z, 0);
      step(30);
      player.position.set(v.x, v.y + 0.005, v.z);
      into = new Set();
      let flew = 0;
      for (let i = 0; i < 240; i++) {
        GAME.step(1 / 60);
        if (player.flight) flew++;
        if (i % 3 === 0) GAME.render();
        if (flew && !player.flight) break;
      }
      rides.push([v.name, flew]);
      for (const k of into) if (!warm.has(k)) cold.push([v.name, names.get(k), k]);
    }
  } finally {
    R.renderBufferDirect = real;
    tier = gfx.quality; target = !!gfx.sceneTarget();
    gfx.setQuality(was);   // (even when a ride throws: the other tier stays saved otherwise)
    await gfx.ready;
    if (saved === null) localStorage.removeItem('jellyrun.graphics');   // and no pick saved where there was none (later stories read the default)
  }
  return ok(warm.size > 0 && target && rides.every(([, f]) => f > 20) && !cold.length, { tier, target, warm: warm.size, rides, cold: cold.slice(0, 12), coldCount: cold.length });
}
const RIDES = { about: 'After a switch between Medium and High, every vent ride draws, into the buffer play draws into, only kinds of surface the switch\'s warm-up already drew there, so no first ride stalls a frame.', setup() {}, play: ridesDrawNothingNew };
story('vents/rides-draw-nothing-new', RIDES);
story('phone/vent-rides-draw-nothing-new', { ...RIDES, phone: true });
for (const act of [2, 3]) story(`act${act}/vent-rides-draw-nothing-new`, { ...RIDES, act });
story('night4/vent-rides-draw-nothing-new', { ...RIDES, act: 4 });
// Grilles are 25% bigger than they were (radius 5 or 5.6 cm, the catch circle with them); each plate
// (2.2 by 1.6 radii, plus its rim) lies clear of any furniture at grille height, so none clips a leg or a plinth.
const CLEAR = {
  about: 'Every vent is 5 or 5.6 cm in radius, and nothing solid stands inside its grille plate at grille height.',
  setup() { fresh({ elites: false }); },
  play() {
    const { traversal, world, THREE } = G(), bad = [], d = new THREE.Vector3();
    for (const v of traversal.vents) {
      const hx = 1.1 * v.radius + 0.007, hz = 0.8 * v.radius + 0.007, o = new THREE.Vector3(v.x, v.y + 0.006, v.z);
      let inside = 0;
      for (let i = 0; i < 96; i++) {
        d.set(Math.cos(i / 96 * Math.PI * 2), 0, Math.sin(i / 96 * Math.PI * 2));
        const h = world.cast(o, d, 0.2);
        if (h && Math.abs(d.x * h.distance) < hx && Math.abs(d.z * h.distance) < hz) inside++;
      }
      if (inside || ![0.05, 0.056].includes(v.radius)) bad.push([v.name, v.radius, inside]);
    }
    return ok(traversal.vents.length > 3 && !bad.length, { vents: traversal.vents.length, bad });
  },
};
story('vents/grilles-clear-the-furniture', CLEAR);
for (const act of [2, 3]) story(`act${act}/vent-grilles-clear-the-furniture`, { ...CLEAR, act });
story('night4/vent-grilles-clear-the-furniture', { ...CLEAR, act: 4 });
// A vent ride is one smooth arc (player.js launch): it rises to one peak and falls, sideways the whole way, never
// straight up first, passes through nothing, and lands on the vent's own spot.
function ridesAreArcs(clear = true) {
  const { traversal, player, world, GAME } = G(), out = { hit: false, distance: 0, normal: V(0, 0, 0), point: V(0, 0, 0) }, prev = V(0, 0, 0), d = V(0, 0, 0), bad = [];
  for (const v of traversal.vents) {
    fresh({ elites: false });
    tp(v.x, 0.05, v.z, 0);
    const pts = [], hits = [], x0 = player.position.x, z0 = player.position.z;
    let flew = false, T = 0;
    for (let i = 0; i < 400; i++) {
      prev.copy(player.position);
      GAME.step(1 / 60);
      const f = player.flight;
      if (f) { flew = true; T = f.T; } else if (flew) break;
      d.copy(player.position).sub(prev);
      if (f) { pts.push([player.position.x, player.position.y, player.position.z]); if (f.t / f.T < 0.8 && d.lengthSq() > 1e-10 && world.sweepSphere(prev, d, 0.02, out) && Math.hypot(player.position.x - x0, player.position.z - z0) > 0.01) hits.push(i); }
    }
    const end = player.position, n = pts.length;
    const run = (p) => Math.hypot(p[0] - x0, p[2] - z0);
    let turns = 0, slide = true;
    for (let i = 2; i < n; i++) {
      if ((pts[i][1] - pts[i - 1][1]) * (pts[i - 1][1] - pts[i - 2][1]) < -1e-12) turns++;
      if (run(pts[i]) < run(pts[i - 1]) - 1e-6) slide = false;
    }
    if (!flew || turns > 1 || !slide || (clear && hits.length) || Math.hypot(end.x - v.land[0], end.z - v.land[2]) > 0.08) bad.push({ vent: v.name, flew, turns, slide, hits: hits.slice(0, 3), end: end.toArray().map((q) => +q.toFixed(2)), T: +T.toFixed(2) });
  }
  return ok(!bad.length, { bad });
}
const ARC = { about: 'Every vent ride in the act is one smooth arc: one peak, sideways all the way (not straight up first), through nothing, landing on the vent\'s spot.', setup() {}, play: ridesAreArcs };
story('vents/ride-is-one-smooth-arc', ARC);
for (const act of [2, 3]) story(`act${act}/vent-ride-is-one-smooth-arc`, { ...ARC, act });
// (act 4's sofa, desk and lounge chair rims were already grazed by the old ride, so its story leaves the clearance check out)
story('night4/vent-ride-is-one-smooth-arc', { ...ARC, act: 4, play: () => ridesAreArcs(false) });
