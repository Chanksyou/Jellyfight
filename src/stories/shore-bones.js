// Stories for the Paleshore: what lies in the dunes (src/shore-bones.js), played on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, sim, spawn, step, story, stub, tp } from './kit.js';
import { bus } from '../events.js';
import { makeShore } from '../shore-land.js';
import { PLAY } from '../jungle-land.js';
import { GONE } from '../shore-crystals.js';

const shore = () => G().APT.jungle, bones = () => shore().parts.find((p) => p.bones).bones, r2 = (v) => +v.toFixed(2);
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };
const face = (a, b) => Math.atan2(b.x - a.x, b.z - a.z) + Math.PI;         // the camera's way, for walking from a to b
const off = () => { const p = bones().place, l = Math.hypot(p.x, p.z), k = 1 - 1.5 / l; return { x: p.x * k, z: p.z * k }; };

story('shore/bones-can-be-walked-into', {
  about: "The jelly walks in at the skull's mouth until it stands under its eyes, and along under the ribs from one end to the other; the skull's side stops it. The bones keep clear of the channel on every shore.",
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const B = bones(), F = B.foot, P = G().player.position, ahead = { x: F.x - F.u * 0.5, z: F.z - F.w * 0.5 }, gap = (q) => Math.hypot(P.x - q.x, P.z - q.z);
    const walk = (a, b, s) => { stand(a.x, a.z, face(a, b)); let best = 9; for (let i = 0; i < s * 5; i++) { sim(0.2, ['KeyW']); best = Math.min(best, gap(b)); } return r2(best); };
    const mouth = walk(ahead, F, 2.4), c0 = B.line(1.02), c1 = B.line(0.46), ribs = walk(c0, c1, 2.4), side = { x: F.x + F.w * 0.42, z: F.z - F.u * 0.42 }, wall = walk(side, F, 2.4);
    const clear = Math.min(...[1, 2, 3, 4, 5, 6, 7].map((s) => { const L = makeShore(s), p = L.places.find((q) => q.kind === 'bones'); return Math.min(...L.channels.flatMap((c) => c.line.map((q) => Math.min(...p.line.map(([x, z]) => Math.hypot(q.x - x, q.z - z)))))); }));
    return ok(mouth < 0.06 && ribs < 0.08 && wall > 0.1 && clear > 0.36, { mouth, ribs, wall, clear: r2(clear) });
  },
});

story('shore/bones-light-goes-along-the-spine', {
  about: 'Once the jelly stands under the ribs a light sets out from the bone above it, and again some seconds after it has gone out; outside the ribs nothing lights.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const B = bones(), heard = record('shore_sound'), lights = () => heard.filter((e) => e.what === 'bone-light').length, c = B.line(0.72), o = off(); stand(o.x, o.z); B.reset(); step(120); const outside = lights();
    stand(c.x, c.z); step(10); const first = lights(), from = B.u.uRun.value.x, there = heard.findLast((e) => e.what === 'bone-light')?.along; step(60 * 5); const early = lights(); step(60 * 3); const again = lights();
    return ok(outside === 0 && first === 1 && Math.abs(from - 0.72) < 0.08 && there > 1 && there < 4 && early === 1 && again === 2, { outside, first, from: r2(from), there: r2(there), early, again });
  },
});

story('shore/bones-hoppers-flee-and-come-back', {
  about: 'The Sandhoppers that live by the bones spring away from the jelly, each its own way, and dig in; not one jumps from place to place unseen. Left alone they all come up again.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const B = bones(), land = shore().land; stand(B.line(0.95).x + 0.25, B.line(0.95).z); B.reset(); const all = B.troop.filter((h) => !h.band), P = G().player.position; const was = all.map((h) => [h.x, h.z]); let jump = 0, low = 1; const ways = new Set(), dug = new Set(), down = new Set(); let home = false;
    const watch = () => all.forEach((h, i) => { jump = Math.max(jump, Math.hypot(h.x - was[i][0], h.z - was[i][1])); was[i] = [h.x, h.z]; if (h.sunk === 0) low = Math.min(low, h.y - land.at(h.x, h.z)); if (h.state === 'hop' && h.t < 0.03) ways.add(Math.round(h.a / 0.8)); if (h.state === 'under') { dug.add(i); if (!home) down.add(i); } else if (h.sunk === 0) down.delete(i); });
    // (a little at a time: put more than 0.6 m off at once is a new run to the shore, and it starts them afresh)
    const go = (X, Z) => { const { x, z } = P, n = Math.ceil(Math.hypot(X - x, Z - z) / 0.3); for (let i = 1; i <= n; i++) { stand(x + (X - x) * i / n, z + (Z - z) * i / n); watch(); } };
    for (let k = 0; k < 30 && (k < 7 || dug.size < 4); k++) { const h = all.filter((q) => q.state === 'sit').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; if (!h) break; go(h.x + 0.1, h.z); step(100, () => { watch(); }); }
    const o = off(); go(o.x, o.z);
    const deep = down.size; home = true; step(60 * 40, () => { watch(); return !down.size; });      // (the Mole-eel sends others down meanwhile, and now and then one of these again: it is these that have to come up)
    return ok(B.troop.length >= 12 && all.length >= 5 && ways.size >= 4 && dug.size >= 3 && down.size === 0 && jump < 0.05 && low > -0.015, { n: all.length, ways: ways.size, dug: dug.size, deep, left: down.size, jump: +jump.toFixed(3), low: +low.toFixed(3), stuck: [...down].map((i) => [all[i].state, +all[i].t.toFixed(1), all[i].x, all[i].z]), P: [P.x, P.z] });
  },
});

story('shore/hoppers-go-off-in-a-fan', {
  about: 'Two bands of Sandhoppers live out on the open salt, wherever the player goes. When the jelly comes at one of a band the fright runs through all of it, and they go off away from it in a fan, one just after another; left alone they hop back together. A band is set down only where it is not seen.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); G().tpc.pitch = 1.05; },
  play() {
    const B = bones(), M = shore(), P = G().player.position; stub(B, 'dig', () => { B.eel.speed = 0; }); const m0 = B.moved || 0;      // (without the Mole-eel, that sends them off too)
     let jumps = 0, was; const watch = () => B.troop.forEach((h, i) => { const w = was[i], here = M.view.sees(h.x, h.y, h.z); if (Math.hypot(h.x - w[0], h.z - w[1]) > 0.05 && (here || w[2])) jumps++; w[0] = h.x; w[1] = h.z; w[2] = here; });
    const band = (b) => B.troop.filter((h) => h.band === b), mid = (l) => ({ x: l.reduce((s, h) => s + h.x, 0) / l.length, z: l.reduce((s, h) => s + h.z, 0) / l.length });
    // (in along the dunes, for both bands to come by)
    const f = off(), l = B.line(0.72); stand(f.x, f.z, face(f, l)); step(30); was = B.troop.map((h) => [h.x, h.z, false]); for (let i = 0; i < 60 * 12; i++) { step(1); watch(); } const moved = (B.moved || 0) - m0; let best = null; const log = [], wait = (n) => { for (let i = 0; i < n; i++) { step(1); watch(); } }; for (let tries = 0; tries < 8 && !best; tries++) {
      const own = [1, 2].map(band).sort((a, b) => Math.hypot(mid(a).x - P.x, mid(a).z - P.z) - Math.hypot(mid(b).x - P.x, mid(b).z - P.z))[0], all = own.filter((h) => h.state === 'sit' && !h.sunk), c = mid(own); if (all.length < 4) { log.push([all.length]); wait(120); continue; } const near = all.sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0], d = Math.hypot(near.x - P.x, near.z - P.z), u = [(near.x - P.x) / d, (near.z - P.z) / d];
      const from = all.map((h) => [h, h.x, h.z]), p0 = [P.x, P.z], at = [near.x - u[0] * 0.09, near.z - u[1] * 0.09], n = Math.ceil(Math.max(0, d - 0.09) / 0.02), went = new Map(); for (let i = 0; i < n + 40; i++) { const k = Math.min(1, (i + 1) / Math.max(1, n)), x0 = p0[0] + (at[0] - p0[0]) * k, z0 = p0[1] + (at[1] - p0[1]) * k; P.set(x0, M.land.at(x0, z0) + 0.01, z0); G().player.velocity.set(0, 0, 0); step(1); watch(); for (const [h] of from) if (!went.has(h) && h.state === 'hop' && h.fright) went.set(h, [i, Math.atan2(h.x1 - h.x0, h.z1 - h.z0), (h.x1 - h.x0) * (h.x0 - x0) + (h.z1 - h.z0) * (h.z0 - z0) > 0]); }
      const w = [...went.values()], spread = Math.max(...w.map((v) => v[0])) - Math.min(...w.map((v) => v[0])); if (w.length >= 3 && spread > 1 && new Set(w.map((v) => Math.round(v[1] / 0.35))).size > 1) best = { of: all.length, went: w.length, away: w.filter((v) => v[2]).length, first: Math.min(...w.map((v) => v[0])), last: Math.max(...w.map((v) => v[0])), ways: new Set(w.map((v) => Math.round(v[1] / 0.35))).size }; else { log.push([all.length, w.length, r2(d), spread]);      // (come at from among them, a few may take fright of the jelly itself in one moment: then the next time counts)
        P.set(f.x + (P.x - f.x) * 0.98, P.y, f.z + (P.z - f.z) * 0.98); wait(420); } }
    // the jelly goes off a little: together again
    const wide = (b) => { const l = band(b), c = mid(l); return Math.max(...l.map((h) => Math.hypot(h.x - c.x, h.z - c.z))); }; wait(60 * 14); const again = r2(Math.min(wide(1), wide(2)));
    return ok(!!best && again < 0.4 && best.away >= best.went - 1 && best.last - best.first > 1 && best.last - best.first <= 50 && best.ways >= 2 && moved < 12 && jumps === 0, { best, again, moved, jumps, log });
  },
});

story('shore/bones-mole-eel-looks-from-afar', {
  about: 'The Mole-eel goes its own way under the salt, never up to the jelly. When the jelly has stopped it puts its eyes up where it is, well off, and looks at it. Walked up to, it is gone; and with a bug about it stays down.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const B = bones(), L = shore().land, P = G().player.position, c = B.line(0.95); let E = B.eel; const gap = () => Math.hypot(P.x - E.x, P.z - E.z); stand(c.x + 0.25, c.z); B.reset(); E = B.eel; let jump = 0, near = 9, x = E.x, z = E.z, first = gap();
    const watch = () => { jump = Math.max(jump, Math.hypot(E.x - x, E.z - z)); x = E.x; z = E.z; first = Math.max(first, gap()); if (first > 0.45) near = Math.min(near, gap()); };
    step(60 * 12, () => { watch(); return E.up > 0.95; }); step(60); const up = E.up, d = gap(), looks = Math.cos(Math.atan2(P.x - E.x, P.z - E.z) - E.yaw), seen = B.eyes.mesh.geometry.instanceCount;
    // up to it in short steps: put down over 0.6 m away, the shore takes it for a new run and deals another eel
    const way = Math.atan2(P.x - E.x, P.z - E.z); for (const k of [2, 1.6, 1.2, 0.8, 0.4, 0.1]) if (k < d) { const X = E.x + Math.sin(way) * k, Z = E.z + Math.cos(way) * k; tp(X, L.at(X, Z) + 0.01, Z, 0); step(1); } step(45); const gone = E === B.eel ? E.up : 1;
    stand(c.x + 0.25, c.z); B.reset(); E = B.eel; spawn('roach', V(P.x + 0.4, L.at(P.x + 0.4, P.z) + 0.01, P.z), { still: true, hp: 1e5 }); let out = 0; step(60 * 12, () => { out = Math.max(out, E.up); }); G().enemies.clear();
    return ok(up > 0.9 && seen === 1 && d > 0.45 && looks > 0.85 && near > 0.35 && jump < 0.02 && gone < 0.1 && out < 0.1, { up: r2(up), d: r2(d), looks: r2(looks), near: r2(near), jump: +jump.toFixed(3), gone: r2(gone), out: r2(out) });
  },
});

story('shore/bones-wake-and-sleep', {
  about: 'Asleep nothing grows on the bones and no bird has a perch there. Once the river has woken the dunes flowers stand all along them and the perches are out; a new night takes both back.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const B = bones(), M = shore(), o = off(), n = () => [B.sprouts.mesh.geometry.instanceCount, B.seats.filter((p) => B.perches.includes(p)).length]; stand(o.x, o.z); M.sleep(); step(20); const asleep = n();
    for (let i = 0; i < 3; i++) M.wake(i); M.awake.set(1, 1, 1); step(20); const awake = n(); M.sleep(); step(20); const after = n();
    return ok(asleep.join() === '0,0' && awake[0] === B.beds.length && awake[1] === B.seats.length && B.seats.length > 12 && after.join() === '0,0', { asleep, awake, after });
  },
});

story('shore/bones-budget', {
  about: 'The dunes cost at most 6 draws and 28,000 triangles with all of it in view, awake, salt falling and the Mole-eel up; and nothing from the other side of the map but the few Sandhoppers that go where the player goes.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const B = bones(), M = shore(), { gfx, tpc: { camera } } = G(), mine = [B.bones, B.dust, B.ridge, B.hoppers.mesh, B.eyes.mesh, B.sprouts.mesh], cost = () => { gfx.render(); const a = { ...gfx.frameInfo }, was = mine.map((m) => m.visible); mine.forEach((m) => { m.visible = false; }); gfx.render(); const b = { ...gfx.frameInfo }; mine.forEach((m, i) => { m.visible = was[i]; }); return [a.calls - b.calls, a.triangles - b.triangles]; };
    for (let i = 0; i < 3; i++) M.wake(i); M.awake.set(1, 1, 1); const o = off(), c = B.line(0.72), p = B.place; stand(o.x, o.z, face(o, p)); bus.emit('land', { pos: { x: c.x, y: 0, z: c.z }, drop: 0.2 }); step(300); const far = cost(); stand(c.x, c.z, face(c, B.foot)); step(300); const under = cost();
    const k = -(PLAY - 0.2) / Math.max(Math.abs(p.x), Math.abs(p.z)), f = { x: p.x * k, z: p.z * k }; stand(f.x, f.z, face(f, p)); step(20); const away = cost(), from = Math.hypot(camera.position.x - p.x, camera.position.z - p.z) - p.r; M.sleep();
    return ok([far, under].every(([d, t]) => d <= 6 && t <= 28000) && far[0] > 2 && from > GONE && away[0] <= 1 && away[1] < 1500, { far, under, away, from });
  },
});
