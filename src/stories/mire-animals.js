// Stories: the Sourmere's animals (src/mire-animals.js), played on bog number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { rng } from '../jungle-land.js';
import { G, V, fresh, ok, spawn, step, story, stub, tp } from './kit.js';

const bog = () => G().APT.jungle, still = () => fresh({ elites: false, bubbles: false, lash: false });
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
// the jelly at (x, z), and the animals dealt the same way every time
const stand = (x, z) => { const J = bog(); tp(x, J.land.at(x, z) + 0.01, z, 0); step(3); J.animals.random = rng(5); J.animals.reset(G().player.position); return J.animals; };
// the bank with the most clean water round it, off the Underbell's own
const shore = () => { const A = bog().animals, wet = (p) => A.pools.filter((o) => far(o, p) < 0.4).length; return A.banks.filter((p) => p.y < 0.035 && Math.hypot(p.x, p.z) > 1.4).reduce((a, b) => (wet(b) > wet(a) ? b : a)); };

story('mire/a-sootwing-comes-to-the-light', {
  about: 'A Sootwing resting near the jelly lifts off and circles its light with its eye-spots lit, never more than three at once, then loses interest and settles somewhere else.',
  mire: true,
  setup: still,
  play() {
    const at = shore(), A = stand(at.x, at.z), P = G().player.position, a = A.byName.sootwing[0], before = A.visits;
    a.x = a.tx = P.x + 0.25; a.z = a.tz = P.z; a.y = a.ty = P.y + 0.01; a.mode = 'rest'; a.calm = 0; a.wait = 9;
    let close = 0, lit = 0, most = 0, off = null;
    step(60 * 24, (i) => { if (a.mode === 'guest') { close += far(a, P) < 0.22; lit = Math.max(lit, a.lit); } most = Math.max(most, A.guests); if (close && off === null && a.mode === 'rest') off = far(a, P); return off !== null; });
    return ok(A.visits > before && close > 240 && lit > 0.9 && most <= 3 && off > 0.1, { visits: A.visits - before, close, lit, most, off });
  },
});

story('mire/skaters-keep-to-the-water', {
  about: 'For half a minute, with a jelly wading among them for part of it, every Skater stands on clean water and never on dry ground.',
  mire: true,
  setup: still,
  play() {
    const at = shore(), A = stand(at.x, at.z), J = bog(); let dry = 0, sour = 0;
    step(60 * 28, () => { for (const a of A.byName.skater) { if (a.show < 0.4 || a.air > 0) continue; if (J.deep(a.x, a.z) <= 0) dry++; if (J.sour(a.x, a.z) > 0.5) sour++; } });
    return ok(dry === 0 && sour === 0 && A.strokes > 50, { dry, sour, strokes: A.strokes });
  },
});

story('mire/what-swims-stays-where-it-is-deep', {
  about: 'Inklets swim only in water deep enough to hide them, and haul out on the banks to rest. The Lull is seen only where the water covers it, goes under the ridges between, and comes to look at a jelly that wades, then leaves it.',
  mire: true,
  setup: still,
  play() {
    const J = bog(), A0 = J.animals, pool = A0.deeps.filter((p) => Math.hypot(p.x, p.z) > 1.3).reduce((a, b) => (A0.deeps.filter((o) => far(o, b) < 0.8).length > A0.deeps.filter((o) => far(o, a) < 0.8).length ? b : a)), A = stand(pool.x, pool.z), E = A.eel, passes = A.passes;
    let shallow = 0, bare = 0, rested = 0, looked = 0, left = 0, seen = 0, hid = 0; const beached = new Map();
    step(60 * 60, () => {
      for (const a of A.byName.inklet) { if (a.show < 0.4) continue; if (a.mode === 'rest') rested++; const dry = a.mode !== 'rest' && a.pose < 0.2 && J.deep(a.x, a.z) < 0.004; beached.set(a, dry ? (beached.get(a) || 0) + 1 : 0); if (beached.get(a) > 6) shallow++; }   // (one that dashes up a bank takes a tenth of a second to find its feet)
      for (const p of A.spine) { const ground = J.land.at(p.x, p.z); if (p.y + 0.017 > Math.max(ground, J.level(p.x, p.z)) + 0.004) bare++; if (p.w > 0.9) seen++; if (p.w < 0.1) hid++; }
      if (E.look > 0) looked++; else if (looked && E.bored > 0 && far(A.spine[0], G().player.position) > 0.8) left = 1;
    });
    return ok(shallow === 0 && bare === 0 && rested > 0 && looked > 120 && left && seen && hid && A.passes > passes, { shallow, bare, rested, looked, left, seen, hid, passes: A.passes - passes });
  },
});

story('mire/a-bug-clears-the-small-ones', {
  about: 'Where a bug stands the Skaters burst away, a Sootwing leaves its perch, an Inklet slips off with its light out and a Siltback shuts itself up; when it is gone the snail looks out again.',
  mire: true,
  setup: still,
  play() {
    const at = shore(), A = stand(at.x, at.z), J = bog(), P = G().player.position, by = (n) => A.byName[n], pool = A.pools.filter((p) => far(p, P) > 0.3 && A.pools.filter((o) => far(o, p) < 0.2).length > 8).reduce((a, b) => (far(b, P) < far(a, P) ? b : a));
    const bank = A.banks.filter((p) => far(p, P) > 0.25).reduce((a, b) => (far(b, pool) < far(a, pool) ? b : a));
    stub(A, 'hush', () => false);   // (the Lull passing by would keep the snail shut)
    A.shoals[0].x = pool.x; A.shoals[0].z = pool.z; for (const a of by('skater').slice(0, 6)) A.settle(a, P.x, P.z);
    const moth = by('sootwing')[0], newt = by('inklet')[0], snail = by('siltback')[0];
    for (const a of [moth, newt, snail]) { a.x = a.tx = bank.x; a.z = a.tz = bank.z; a.y = a.ty = bank.y; a.wait = 60; a.calm = a.name === 'sootwing' ? 60 : 0; a.px = pool.x; a.pz = pool.z; a.mode = 'rest'; a.show = 1; a.pose = a.name === 'siltback' ? 1 : a.pose; }
    step(90);
    const here = () => by('skater').slice(0, 6).filter((a) => far(a, pool) < 0.16).length, before = { skaters: here(), moth: far(moth, bank), newt: far(newt, bank), snail: snail.pose };
    const e = spawn('roach', V((pool.x + bank.x) / 2, Math.max(0, bank.y) + 0.01, (pool.z + bank.z) / 2), { still: true, hp: 9999 });
    step(60 * 3);
    const bug = e.pos, after = { skaters: by('skater').slice(0, 6).filter((a) => a.show > 0.3 && far(a, bug) < 0.16).length, moth: far(moth, bug), newt: far(newt, bug), lit: newt.lit, snail: snail.pose };
    G().enemies.clear(); step(60 * 8); const again = snail.pose; G().GAME.render();
    return ok(before.skaters >= 3 && before.moth < 0.05 && before.newt < 0.08 && before.snail > 0.8 && after.skaters === 0 && after.moth > 0.25 && (after.newt > 0.16 || after.lit < 0.2) && after.snail < 0.1 && again > 0.8, { before, after, again, deep: J.deep(pool.x, pool.z) });
  },
});

story('mire/what-is-eaten-is-given-back', {
  about: 'A Sootwing that lingers at a Gulper\'s lure is eaten: the plant is fed, sap lies where it stood, and Glimmers near it burn brighter. An Inklet that is hungry stalks a Skater and takes it.',
  mire: true,
  setup: still,
  play() {
    const at = shore(), A = stand(at.x, at.z), J = bog(), P = G().player.position, W = J.weave, bank = A.banks.filter((p) => far(p, P) > 0.6 && far(p, P) < 1.2 && Math.hypot(p.x, p.z) > 2)[0], plant = { x: bank.x, y: bank.y, z: bank.z, r: 0.08, size: 1, yaw: 0 }, fed = [];
    stub(J.beds, 'gulpers', [plant]); stub(J.beds, 'dewhands', []); stub(J.hazards, 'wisps', []); stub(J.hazards, 'light', () => {}); stub(J.hazards, 'feed', (x, z) => fed.push([x, z]));
    stub(A, 'hush', () => false); W.nectar.fill(0);   // (the Lull passing by would keep the Inklet still, and sap left by an earlier story has the Glimmers lit already)
    const moth = A.byName.sootwing[0], taken = A.taken, g = A.glimmers[0];
    moth.x = plant.x + 0.3; moth.z = plant.z; moth.y = plant.y + 0.06; moth.mode = 'lure'; moth.lure = A.lureBy(moth); moth.left = 0; moth.wait = 16; moth.show = 1;
    g.hx = g.x = plant.x; g.hz = g.z = plant.z; const dim = g.fed = 0;
    step(60 * 14, () => A.taken > taken); const sap = W.read(W.nectar, plant.x, plant.z); step(90);
    const newt = A.byName.inklet[0], prey = A.byName.skater[0], caught = A.caught, room = (p) => Math.min(...[-0.04, 0, 0.06, 0.12, 0.2].map((d) => J.deep(p.x + d, p.z)));
    const near = A.pools.filter((p) => far(p, P) > 0.5 && far(p, P) < 1.4).reduce((a, b) => (room(b) > room(a) ? b : a));   // (the deepest water about: the level breathes)
    A.shoals[0].x = near.x; A.shoals[0].z = near.z; prey.x = near.x + 0.12; prey.z = near.z; prey.show = 1; prey.wait = 9; prey.vx = prey.vz = 0; newt.x = near.x; newt.z = near.z; newt.mode = 'swim'; newt.prey = null; newt.hunger = 0; newt.wait = 0; newt.show = 1; newt.scare = 0;
    step(60 * 8, () => A.caught > caught);
    return ok(A.taken > taken && fed.length === A.taken - taken && sap > 0.4 && g.fed > dim + 0.3 && A.caught > caught, { taken: A.taken - taken, fed, sap, glow: g.fed, caught: A.caught - caught });
  },
});
