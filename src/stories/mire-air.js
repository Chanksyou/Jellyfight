// Stories: what moves through the Sourmere's air and what answers what in it (src/mire-air.js, and the parts of src/mire-hazards.js and
// src/mire-animals.js that answer it), played on bog number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, spawn, step, story, stub, tp } from './kit.js';

const bog = () => G().APT.jungle, still = () => fresh({ elites: false, bubbles: false, lash: false }), r2 = (v) => +v.toFixed(2);
const far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const stand = (x, z) => { tp(x, Math.max(0, bog().land.at(x, z)) + 0.01, z, 0); step(3); return bog(); };
// how many sparks of a kind are thrown, from now on
const sparks = (J, kind) => { const seen = { n: 0 }, was = J.spark; stub(J, 'spark', function (x, y, z, r, k = 0) { seen.n += k === kind; return was.call(this, x, y, z, r, k); }); return seen; };

story('mire/a-deep-breath-rolls-over-the-bog', {
  about: 'Every six of her breaths the Underbell draws in deep and lets it go. It reaches what is near her before what is far, sets the Sourpools bubbling and slides the Skaters along as it passes, makes a Clasp flinch and hurts nobody, then the bog is still again.',
  mire: true,
  setup: still,
  play() {
    const J = bog(), S = J.sigh, c = J.hazards.clasps.reduce((a, b) => (Math.hypot(b.x, b.z) < Math.hypot(a.x, a.z) ? b : a)), P = G().player.position;
    stand(c.x + 0.4, c.z); const health = G().run.health, gas = sparks(J, 1), went = S.count;
    step(60 * 8); const quiet = gas.n; gas.n = 0;
    S.wait = 1; step(60 * 9, () => S.count > went); let near = 0, out = 0, flinch = 1, blew = 0;
    step(60 * 14, (i) => { if (!near && S.at(1, 0) > 0.5) near = i / 60; if (!out && S.at(3.2, 0) > 0.5) out = i / 60; if (i === 60 * 8 - 1) blew = gas.n; flinch = Math.min(flinch, c.pose); return S.now.y <= 0; });
    const over = S.now.y, count = S.count; let gap = 0; step(60 * 60, () => { gap++; return S.count > count; });
    return ok(went < S.count && near > 0.4 && out > near + 2 && blew > quiet * 2 && flinch < 0.85 && over === 0 && gap > 60 * 20 && gap < 60 * 46 && G().run.health >= health && P.y > -0.1, { near: r2(near), out: r2(out), bubbles: [quiet, blew], flinch: r2(flinch), over, next: r2(gap / 60) });
  },
});

story('mire/vapour-only-off-sour-water', {
  about: 'Vapour comes up only from sour water, which hurts, never from clean water, the ground or a causeway; the more gas a pool holds the more there is of it, and there is some over every pool.',
  mire: true,
  setup: still,
  play() {
    const J = bog(), F = J.vapour.mesh.geometry.attributes.aFoot.array, n = J.vapour.pools.length; let least = 1, way = 9;
    for (let i = 0; i < n; i++) for (let k = 0; k < 8; k++) { const x = F[i * 4] + 0.045 * Math.cos(k), z = F[i * 4 + 1] + 0.045 * Math.sin(k); least = Math.min(least, J.sour(x, z)); way = Math.min(way, J.here(x, z).way); }
    const p = J.land.sours[0], i = J.vapour.pools.indexOf(p), thick = [0, 0.5, 1].map((gas) => { p.gas = gas; for (let k = 0; k < 20; k++) J.vapour.update([], V(9, 0, 9)); return r2(J.vapour.thick.array[i]); });
    return ok(least > 0.5 && way > 0.1 && J.land.sours.every((q) => J.vapour.pools.includes(q)) && thick[0] < 0.01 && thick[1] > 0.2 && thick[2] > 0.99, { n, least: r2(least), way: r2(way), thick });
  },
});

story('mire/a-marsh-light-leads-you-off', {
  about: 'A pale flame stands out on clean water some way off. Walk to it and it leans away, then goes on ahead of you to the next dark water; run it down, or bring a bug, and it goes under.',
  mire: true,
  setup: still,
  play() {
    const J = bog(), H = J.hazards, P = G().player.position, w = H.wisps.find((o) => o.marsh), leans = []; stub(J, 'random', () => 0.5);
    const put = H.flames.put; stub(H.flames, 'put', function (x, y, z, s, on, seed, lx, lz, low) { if (x === w.x && z === w.z) leans[0] = (lx * (x - P.x) + lz * (z - P.z)) / (Math.hypot(x - P.x, z - P.z) + 1e-5); return put.call(this, x, y, z, s, on, seed, lx, lz, low); });
    const road = J.land.roads[1][40];
    // (by the bog's edge one may have nowhere to lead you, and only goes under: then the next one)
    const leads = () => { const real = Math.random; Math.random = () => 0; try { return H.onward({ ...w }, P); } finally { Math.random = real; } };
    let lit, off, clean, least, lean, led, went;
    // (it drifts a little as you come, and may have nowhere left to go from there: up to three lights, and one of them leads on)
    for (let go = 0; go < 3 && !led; go++) {
      stand(road[0], road[1]);
      for (let i = 0; i < 8; i++) { step(60 * 12, () => w.life > 0 && w.k > 0.95); if (leads()) break; w.life = 0; }
      lit = w.life > 0; off = far(w, P); clean = J.deep(w.x, w.z) > 0.01 && J.sour(w.x, w.z) < 0.1; least = 9; lean = 0; const from = { x: w.x, z: w.z };
      // after it, at a slow swim (0.25 m/s)
      for (let i = 0; i < 60 * 9 && w.steps < 2 && w.life > 1.2; i++) { const d = far(w, P); if (d > 0.5) { P.x += (w.x - P.x) / d * 0.25 / 60; P.z += (w.z - P.z) / d * 0.25 / 60; P.y = Math.max(0, J.land.at(P.x, P.z)) + 0.01; } else least = Math.min(least, d); step(1); if (d < 0.8) lean = Math.max(lean, leans[0]); }
      led = w.steps; went = far(w, from);
      if (!led) w.life = 0;
    }
    // (it may go on the moment the jelly is 0.75 m off, where it leans by 0.39; one that doesn't lean never passes 0)
    w.life = 40; step(60 * 4);      // (it gets where it was going)
    spawn('roach', V(w.x, 0.02, w.z), { still: true, hp: 9999 }); step(60 * 2, () => w.life <= 0); const under = w.life <= 0;
    return ok(lit && off > 0.6 && clean && led >= 1 && went > 0.15 && lean > 0.3 && least > 0.2 && under, { off: r2(off), clean, led, went: r2(went), lean: r2(lean), least: r2(least), under });
  },
});

story('mire/a-fallen-bug-feeds-the-bog', {
  about: 'When a bug falls near a plant that eats, its light runs along the ground to that plant, which takes it in and gives sap back; far from any it only goes out.',
  mire: true,
  setup: still,
  play() {
    const J = bog(), H = J.hazards, W = J.weave, d = H.dews.find((p) => Math.hypot(p.x, p.z) > 1.4), all = [...H.gulpers, ...H.dews, ...H.clasps];
    stand(d.x + 0.45, d.z); const kill = (x, z) => G().enemies.kill(spawn('roach', V(x, Math.max(0, J.land.at(x, z)) + 0.01, z), { still: true, hp: 1 }));
    H.runWait = 0; const before = H.fedBy; kill(d.x + 0.3, d.z); const r = H.runs.find((o) => o.to), to = r?.to, long = r?.long;
    step(8); const lit = r?.to ? r.at : 0; step(60 * 3, () => H.fedBy > before); const took = H.fedBy - before; step(6); const sap = to ? W.read(W.nectar, to.x, to.z) : 0;
    // nowhere near any
    let x = 0, z = 0, most = 0; for (let i = 0; i < 900; i++) { const X = -3.4 + 6.8 * (i % 30) / 29, Z = -3.4 + 6.8 * ((i / 30) | 0) / 29, q = Math.min(...all.map((p) => Math.hypot(p.x - X, p.z - Z))); if (q > most) { most = q; x = X; z = Z; } }
    H.runWait = 0; stub(H, 'gulpers', []); stub(H, 'dews', []); stub(H, 'clasps', []); H.takes(x, z); const none = H.runs.every((o) => !o.to);
    return ok(!!to && long < 1.5 && lit > 0.1 && lit < long && took === 1 && (sap > 0.2 || to.gulp > 0) && none, { long: long && r2(long), lit: r2(lit), took, sap: r2(sap), none });
  },
});

story('mire/moths-go-up-off-a-dead-tree', {
  about: 'Sootwings sit up in a dead tree. Swim up to it and they all go up at once, circle it, and come down on another; the Lull going by under a flame makes it burn low.',
  mire: true,
  setup: still,
  play() {
    const J = bog(), A = J.animals, P = G().player.position, moths = () => A.byName.sootwing.filter((a) => a.tree), s = A.trees.find((t) => { const l = Math.hypot(t.x, t.z), x = t.x * (1 - 1 / l), z = t.z * (1 - 1 / l); return J.land.at(x, z) > 0 && J.sour(x, z) < 0.1; }), l = Math.hypot(s.x, s.z);
    stand(s.x * (1 - 1 / l), s.z * (1 - 1 / l)); A.byName.sootwing.slice(0, 5).forEach((a, i) => { const p = s.sits[i % s.sits.length]; Object.assign(a, { tree: s, mode: 'rest', x: p.x, y: p.y, z: p.z, tx: p.x, ty: p.y, tz: p.z, show: 1, scare: 0, wait: 60, calm: 60 }); });
    step(30); const sat = moths().filter((a) => a.tree === s && a.mode === 'rest').length, before = A.flushed;
    for (let i = 0; i < 120 && A.flushed === before; i++) { P.x += s.x / l * 0.4 / 60; P.z += s.z / l * 0.4 / 60; P.y = Math.max(0, J.land.at(P.x, P.z)) + 0.01; step(1); }
    const up = A.flushed - before, at = far(P, s); step(60 * 12); const back = A.byName.sootwing.slice(0, 5).filter((a) => a.tree === s && a.mode === 'rest').length;
    // a flame over the Lull (with none of the bog's deep breath, which lowers flames too, and the Lull itself nowhere near till it is asked for)
    stub(J.sigh, 'at', () => 0); stub(A, 'hush', () => false); const w = J.hazards.wisps[0]; J.hazards.light(P.x + 0.4, 0.05, P.z, null); step(60); const high = w.low; stub(A, 'hush', () => true); step(90); const low = w.low;
    return ok(sat >= 4 && up >= 4 && at > 0.4 && back === 0 && high > 0.8 && low < 0.3, { sat, up, at: r2(at), back, flame: [r2(high), r2(low)] });
  },
});

story('mire/what-drifts-never-hides-a-fight', {
  about: 'With vapour thick over a Sourpool and ash and spores in the air, the jelly on its near side and a bug on its far side are drawn just as clearly as with none of it.',
  mire: true, readback: true,
  setup: still,
  play() {
    const { APT, GAME } = G(), J = bog(), C = APT.camera, gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, P = G().player.position, p = V(0, 0, 0), air = [J.vapour.mesh, J.root.children.find((o) => o.material?.name === 'mire air')], out = [];
    const read = () => { GAME.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    // how much a square round (x, y, z), r metres to a side, changes: the mean over its pixels, out of 255
    const moved = (a, b, x, y, z, r) => { p.set(x, y, z).project(C); const e = Math.max(3, r / C.position.distanceTo(V(x, y, z)) * h * 0.5 / Math.tan(C.fov * Math.PI / 360)), X = (p.x + 1) / 2 * w, Y = (p.y + 1) / 2 * h; let sum = 0, n = 0; for (let j = Math.max(0, Y - e | 0); j < Math.min(h, Y + e); j++) for (let i = Math.max(0, X - e | 0); i < Math.min(w, X + e); i++) { const o = (j * w + i) * 4; sum += Math.max(Math.abs(a[o] - b[o]), Math.abs(a[o + 1] - b[o + 1]), Math.abs(a[o + 2] - b[o + 2])); n++; } return n ? r2(sum / n) : -1; };
    for (const q of J.land.sours.filter((s) => s.r > 0.2).slice(0, 3)) {
      stand(q.x, q.z + q.r + 0.12); const e = spawn('roach', V(q.x, 0.03, q.z - q.r - 0.05), { still: true, hp: 9999 }); step(60); q.gas = 1; C.position.set(P.x, P.y + 0.42, P.z + 0.85); C.lookAt(q.x, 0.02, q.z); C.updateMatrixWorld(); for (let k = 0; k < 20; k++) J.vapour.update(G().enemies.list, C.position);
      const on = read(); air.forEach((m) => { m.visible = false; }); const off = read(); air.forEach((m) => { m.visible = true; });
      out.push([moved(on, off, P.x, P.y + 0.05, P.z, 0.05), moved(on, off, e.pos.x, e.pos.y + 0.03, e.pos.z, 0.05), moved(on, off, q.x, 0.08, q.z, q.r)]); e.dead = true; step(2);
    }
    return ok(out.length === 3 && out.every(([a, b]) => a >= 0 && a < 4 && b >= 0 && b < 4) && out.some((o) => o[2] > 1), { out });
  },
});
