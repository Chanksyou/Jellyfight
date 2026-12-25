// Stories for the Paleshore: what lies in the dunes (src/shore-bones.js), played on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, fresh, ok, record, sim, step, story, tp } from './kit.js';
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
  about: 'Sandhoppers spring away from the jelly, each its own way, and dig in; not one jumps from place to place unseen. Left alone they all come up again.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const B = bones(), land = shore().land; stand(B.line(0.95).x + 0.25, B.line(0.95).z); B.reset(); const all = B.troop, P = G().player.position; const was = all.map((h) => [h.x, h.z]); let jump = 0, low = 1; const ways = new Set(), dug = new Set(), down = new Set(); let home = false;
    const watch = () => all.forEach((h, i) => { jump = Math.max(jump, Math.hypot(h.x - was[i][0], h.z - was[i][1])); was[i] = [h.x, h.z]; if (h.sunk === 0) low = Math.min(low, h.y - land.at(h.x, h.z)); if (h.state === 'hop' && h.t < 0.03) ways.add(Math.round(h.a / 0.8)); if (h.state === 'under') { dug.add(i); if (!home) down.add(i); } else if (h.sunk === 0) down.delete(i); });
    // (a little at a time: put more than 0.6 m off at once is a new run to the shore, and it starts them afresh)
    const go = (X, Z) => { const { x, z } = P, n = Math.ceil(Math.hypot(X - x, Z - z) / 0.3); for (let i = 1; i <= n; i++) { stand(x + (X - x) * i / n, z + (Z - z) * i / n); watch(); } };
    for (let k = 0; k < 30 && (k < 7 || dug.size < 4); k++) { const h = all.filter((q) => q.state === 'sit').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; if (!h) break; go(h.x + 0.1, h.z); step(100, () => { watch(); }); }
    const o = off(); go(o.x, o.z);
    const deep = down.size; home = true; step(60 * 40, () => { watch(); return !down.size; });      // (the Mole-eel sends others down meanwhile, and now and then one of these again: it is these that have to come up)
    return ok(all.length >= 12 && B.troop === all && ways.size >= 5 && dug.size >= 3 && down.size === 0 && jump < 0.05 && low > -0.015, { n: all.length, ways: ways.size, dug: dug.size, deep, left: down.size, jump: +jump.toFixed(3), low: +low.toFixed(3), stuck: [...down].map((i) => [all[i].state, +all[i].t.toFixed(1), all[i].x, all[i].z]), P: [P.x, P.z] });
  },
});

story('shore/bones-mole-eel-looks-from-behind', {
  about: 'The Mole-eel follows the jelly under the salt and, when it has stopped, puts its eyes up behind it, looking at it. Walked up to, it is gone. With the skull between them it comes round it.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const B = bones(), P = G().player.position, a = B.line(1.0), b = B.line(0.6), side = -a.w * Math.cos(B.place.a) + a.u * Math.sin(B.place.a) < 0 ? 1 : -1, A = { x: a.x + a.w * 0.36 * side, z: a.z - a.u * 0.36 * side }, C = { x: b.x + b.w * 0.36 * side, z: b.z - b.u * 0.36 * side };
    stand(A.x, A.z, face(A, C)); B.reset(); sim(1.2, ['KeyW']); let jump = 0, x = B.eel.x, z = B.eel.z; const E = B.eel; step(60 * 9, () => { jump = Math.max(jump, Math.hypot(E.x - x, E.z - z)); x = E.x; z = E.z; });
    const way = Math.atan2(P.x - E.x, P.z - E.z), d = Math.hypot(P.x - E.x, P.z - E.z), looks = Math.cos(way - E.yaw), behind = Math.cos(way - B.way), up = E.up, seen = B.eyes.mesh.geometry.instanceCount;
    tp(E.x + 0.1, shore().land.at(E.x + 0.1, E.z) + 0.01, E.z, 0); step(45); const gone = E.up;
    // from right behind the skull, the jelly on its other side: on six sides of it
    const F = B.foot, L = shore().land; let tried = 0, came = 0; for (let k = 0; k < 24 && tried < 6; k++) { const q = k * 2.4, s = Math.sin(q), c = Math.cos(q), x = F.x + s * 0.27, z = F.z + c * 0.27, X = F.x - s * 0.55, Z = F.z - c * 0.55; if (!B.fit(x, z) || !B.fit(X, Z) || !B.near(X, Z, -0.1)) continue; tried++; stand(X, Z, q); B.reset(); Object.assign(B.eel, { x, z }); step(60 * 9); came += B.eel.up > 0.9; }
    return ok(up > 0.9 && seen === 1 && d > 0.2 && d < 0.65 && looks > 0.85 && behind > 0.3 && jump < 0.02 && gone < 0.1 && tried > 2 && came === tried, { tried, came, up: r2(up), d: r2(d), looks: r2(looks), behind: r2(behind), jump: +jump.toFixed(3), gone: r2(gone) });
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
  about: 'The dunes cost at most 6 draws and 28,000 triangles with all of it in view, awake, salt falling and the Mole-eel up; and nothing at all from the other side of the map.',
  shore: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const B = bones(), M = shore(), { gfx, tpc: { camera } } = G(), mine = [B.bones, B.dust, B.ridge, B.hoppers.mesh, B.eyes.mesh, B.sprouts.mesh], cost = () => { gfx.render(); const a = { ...gfx.frameInfo }, was = mine.map((m) => m.visible); mine.forEach((m) => { m.visible = false; }); gfx.render(); const b = { ...gfx.frameInfo }; mine.forEach((m, i) => { m.visible = was[i]; }); return [a.calls - b.calls, a.triangles - b.triangles]; };
    for (let i = 0; i < 3; i++) M.wake(i); M.awake.set(1, 1, 1); const o = off(), c = B.line(0.72), p = B.place; stand(o.x, o.z, face(o, p)); bus.emit('land', { pos: { x: c.x, y: 0, z: c.z }, drop: 0.2 }); step(300); const far = cost(); stand(c.x, c.z, face(c, B.foot)); step(300); const under = cost();
    const k = -(PLAY - 0.2) / Math.max(Math.abs(p.x), Math.abs(p.z)), f = { x: p.x * k, z: p.z * k }; stand(f.x, f.z, face(f, p)); step(20); const away = cost(), from = Math.hypot(camera.position.x - p.x, camera.position.z - p.z) - p.r; M.sleep();
    return ok([far, under].every(([d, t]) => d <= 6 && t <= 28000) && far[0] > 2 && from > GONE && away[0] === 0, { far, under, away, from });
  },
});
