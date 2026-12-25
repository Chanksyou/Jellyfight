// Stories: the Paleshore's reef (src/shore-reef.js), played on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, sim, spawn, step, story, tp } from './kit.js';
import { bus } from '../events.js';

const shore = () => G().APT.jungle, reef = () => shore().parts.find((p) => p.name === 'reef'), r2 = (v) => +v.toFixed(2);
// put the jelly `d` m from the lagoon's middle, `side` round from the way in, facing that middle
const stand = (d, side = 0, n = 2) => { const { p } = reef(), a = p.a + side, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; tp(x, shore().land.at(x, z) + 0.01, z, Math.atan2(p.x - x, p.z - z) + Math.PI); step(n); };
const setup = () => { fresh({ elites: false, bubbles: false, lash: false }); reef().reset(); };   // (a landing in the story before may still hold it shut)

story('shore/reef-shuts-and-trusts', {
  about: 'The reef is open when the jelly comes to it. What it walks by shuts, and the far side does not; a few seconds after it stands still, what is round it has opened again.',
  shore: true, setup,
  play() {
    const R = reef(), { p } = R; stand(1.3, 0, 30); step(900, () => R.openAt(p.x, p.z) > 0.995); const P = G().player.position, open = r2(R.openAt(p.x, p.z)); let least = 1, back = 1; const b = [p.x - Math.cos(p.a) * p.r * 0.8, p.z - Math.sin(p.a) * p.r * 0.8];
    for (let i = 0; i < 12; i++) { sim(0.1, ['KeyW']); least = Math.min(least, R.openAt(P.x, P.z)); back = Math.min(back, R.openAt(...b)); }
    step(420); let again = 0; for (let k = 0; k < 24; k++) { const d = 0.05 + 0.2 * Math.sqrt(k / 24); again += R.openAt(P.x + Math.cos(k * 2.4) * d, P.z + Math.sin(k * 2.4) * d) / 24; } again = r2(again);      // (what is round it, not one spot: a worm shuts for a moment under a fish)
    return ok(open === 1 && least < 0.1 && back > 0.9 && again > 0.75, { open, least: r2(least), back: r2(back), again });
  },
});

story('shore/reef-landing-goes-through-it-all', {
  about: 'A heavy landing in the reef shuts it all, the near before the far, within a second and a half; a light one shuts only what is beside it. It has all opened again within ten seconds.',
  shore: true, setup,
  play() {
    const R = reef(), { p } = R; stand(0.3, 0, 300); const pos = V(p.x, 0, p.z), line = (a) => [0.1, 0.45, 0.8].map((d) => [p.x + Math.cos(a) * d, p.z + Math.sin(a) * d]),
      // (the way out that keeps furthest from the clams: one of those shuts what is round it whenever a starfish comes by)
      room = (a) => Math.min(...line(a).flatMap(([x, z]) => R.clams.map((c) => Math.hypot(c.it.x - x, c.it.z - z)))), at = line(Array.from({ length: 24 }, (_, k) => k * Math.PI / 12).sort((a, b) => room(b) - room(a))[0]),
      // (a patch of worms at each place, not one: one shuts by itself when a fish goes over it)
      open = ([x, z]) => { let s = 0; for (let k = 0; k < 12; k++) s += R.openAt(x + Math.cos(k * 2.4) * 0.022 * Math.sqrt(k), z + Math.sin(k * 2.4) * 0.022 * Math.sqrt(k)); return s / 12; }, when = (drop) => { step(600, () => at.every((q) => open(q) > 0.9)); bus.emit('land', { pos, drop }); const t = at.map(() => null); step(110, (i) => { at.forEach((q, k) => { if (t[k] === null && open(q) < 0.4) t[k] = i; }); }); return t; };
    const light = when(0.03); step(480); const heavy = when(0.12); const best = at.map(() => 0); step(600, () => { at.forEach((q, k) => { best[k] = Math.max(best[k], open(q)); }); return best.every((o) => o > 0.95); }); const again = best.map(r2);
    return ok(light[0] !== null && light[1] === null && light[2] === null && heavy.every((t) => t !== null) && heavy[0] < heavy[1] && heavy[1] < heavy[2] && heavy[2] < 90 && again.every((o) => o > 0.9), { light, heavy, again });
  },
});

story('shore/reef-fish-hide-and-come-to-look', {
  about: 'When the jelly wades in, the fish near it dive into the coral. When it stands still they come out a few at a time and look at it from a way off, never more than four. None of them ever jumps, and none leaves the lagoon.',
  shore: true, setup,
  play() {
    const R = reef(), P = G().player.position, { p } = R; let jump = 0, off = 0, most = 0, near = 9; stand(p.r + 0.55, 0, 60);
    // (four of them are on this side of the lagoon, wherever the rest have got to)
    R.fish.slice(0, 4).forEach((f, i) => { f.x = f.gx = p.x + Math.cos(p.a + (i - 1.5) * 0.3) * p.r * 0.6; f.z = f.gz = p.z + Math.sin(p.a + (i - 1.5) * 0.3) * p.r * 0.6; f.y = f.gy = Math.max(shore().land.at(f.x, f.z), R.tide) + 0.15; f.vx = f.vy = f.vz = 0; f.state = 'roam'; f.t = 4; });
    const was = R.fish.map((f) => [f.x, f.y, f.z]);
    const watch = () => R.fish.forEach((f, i) => { const w = was[i]; jump = Math.max(jump, Math.hypot(f.x - w[0], f.y - w[1], f.z - w[2])); w[0] = f.x; w[1] = f.y; w[2] = f.z; off = Math.max(off, R.far(f)); }); watch(); jump = 0;
    let hid = 0; for (let i = 0; i < 240 && R.far(P) > R.p.r - 0.35; i++) { sim(1 / 60, ['KeyW']); watch(); hid = Math.max(hid, R.fish.filter((f) => f.state === 'hide').length); }
    step(600, () => { watch(); const out = R.fish.filter((f) => f.state === 'look'); most = Math.max(most, out.length); for (const f of out) near = Math.min(near, Math.hypot(f.x - P.x, f.z - P.z)); });
    return ok(hid >= 3 && most >= 1 && most <= 4 && near < 0.62 && near > 0.25 && jump < 0.04 && off < R.p.r + 0.3, { hid, most, near: r2(near), jump: +jump.toFixed(3), off: r2(off) });
  },
});

story('shore/reef-clam-shuts-with-a-tap', {
  about: 'A clam stands open with a light in it. Stepped by, it shuts at once, with a tap and a puff, and some seconds later it opens again.',
  shore: true, setup,
  play() {
    const R = reef(), c = R.clams[0], { x, z } = c.it, taps = record('shore_sound'); stand(1.3, 0, 200); step(900, () => c.open > 0.8); const open = r2(c.open), a = Math.atan2(R.p.z - z, R.p.x - x); let best = null;
    // (from whichever side it can be walked up to)
    for (let k = 0; k < 12 && !best; k++) { const b = a + k * 0.52, X = x + Math.cos(b) * 0.3, Z = z + Math.sin(b) * 0.3; if (Math.abs(shore().land.at(X, Z) - c.it.y) < 0.06) best = [X, Z]; }
    tp(best[0], shore().land.at(...best) + 0.01, best[1], Math.atan2(x - best[0], z - best[1]) + Math.PI); c.held = 0; c.open = 0.9; taps.length = 0; let shut = 1; for (let i = 0; i < 40 && shut > 0.2; i++) { sim(1 / 30, ['KeyW']); shut = c.open; }
    const puff = R.beads.filter((b) => b.dust && b.t < b.life).length; stand(1.3, 0, 60); step(900, () => c.open > 0.65); const again = r2(c.open);
    return ok(open > 0.6 && shut < 0.2 && puff > 5 && taps.some((t) => t.what === 'shell-tap') && again > 0.6, { open, shut: r2(shut), puff, taps: taps.length, again });
  },
});

story('shore/reef-a-bug-leaves-it-pale', {
  about: 'Where a corrupted bug stands in the reef, what grows there shuts and goes pale; the rest of it does not, and it gets over it once the bug is gone.',
  shore: true, setup,
  play() {
    const R = reef(), { p } = R, x = p.x + Math.cos(p.a) * 0.3, z = p.z + Math.sin(p.a) * 0.3, cell = () => { const k = 64 / 3.7; return R.sick[Math.floor((z - p.z + 1.85) * k) * 64 + Math.floor((x - p.x + 1.85) * k)]; }; stand(1.4, 0, 30);
    spawn('beetle', V(x, shore().land.at(x, z) + 0.01, z), { still: true, hp: 1e6 }); step(90); const pale = r2(cell()), shut = r2(R.openAt(x, z)), far = r2(R.openAt(p.x - Math.cos(p.a) * 0.6, p.z - Math.sin(p.a) * 0.6)); G().enemies.clear(); step(600); const after = [r2(cell()), r2(R.openAt(x, z))];
    return ok(pale > 0.8 && shut < 0.1 && far > 0.9 && after[0] === 0 && after[1] === 1, { pale, shut, far, after });
  },
});

story('shore/reef-dead-coral-comes-back', {
  about: 'Dead coral stands round the lagoon. When the river reaches a third of the shore, what stands in that third takes its colour back and lets its spawn go; the rest stays dead, and a new night puts it all to sleep.',
  shore: true, setup,
  play() {
    const M = shore(), R = reef(); stand(1.3, 0, 30); const dead = R.items.filter((i) => i.awake < 0.05), before = dead.length; for (const b of R.beads) b.t = b.life;
    const third = (i) => [0, 1, 2].reduce((a, b) => (M.land.thirdAt[b](i.x, i.z) > M.land.thirdAt[a](i.x, i.z) ? b : a), 0), own = third(dead[0]); M.wake(own, 1); step(20);
    const mine = dead.filter((i) => M.land.thirdAt[own](i.x, i.z) > 0.9), rest = dead.filter((i) => M.land.thirdAt[own](i.x, i.z) < 0.05), alive = mine.filter((i) => i.awake > 0.85).length, still = rest.filter((i) => i.awake < 0.1).length, spawned = R.beads.filter((b) => b.t < b.life).length; M.sleep(); const slept = dead.filter((i) => i.awake < 0.05).length;
    return ok(before >= 6 && mine.length > 0 && alive === mine.length && still === rest.length && spawned >= 7 && slept === before, { before, mine: mine.length, alive, rest: rest.length, still, spawned, slept });
  },
});

story('shore/reef-can-be-waded', {
  about: 'Nothing in the reef holds the jelly up for long: with a hop now and then it wades from the way in, and from either side of it, to the middle of the lagoon.',
  shore: true, setup,
  play() {
    const R = reef(), P = G().player.position, got = [-0.5, 0, 0.5].map((side) => { stand(1.2, side); let near = 9; for (let i = 0; i < 12; i++) { sim(0.25, ['KeyW'], 12); near = Math.min(near, R.far(P)); } return r2(near); });
    return ok(got.every((d) => d < 0.4), { got });
  },
});

story('shore/reef-budget', {
  about: 'The reef draws no more than 7 meshes and 40,000 triangles from anywhere in it or round it, and nothing at all from the far side of the shore.',
  shore: true, setup,
  play() {
    const R = reef(), { p } = R, all = [R.mesh, R.like, R.fishMesh, R.beadMesh]; let draws = 0, most = 0; const count = () => { let d = 0, n = 0; for (const { geometry: g } of all) if (g.instanceCount) { d++; n += (g.drawRange.count === Infinity ? g.index.count : g.drawRange.count) / 3 * g.instanceCount; } draws = Math.max(draws, d); most = Math.max(most, n); return n; };
    for (const d of [0.2, 0.8, 1.4]) for (let k = 0; k < 8; k++) { stand(d, k * Math.PI / 4, 3); count(); } const k = -3.3 / Math.hypot(p.x, p.z), x = p.x * k, z = p.z * k; tp(x, shore().land.at(x, z) + 0.01, z, Math.atan2(p.x - x, p.z - z) + Math.PI); step(3); const far = count();
    return ok(draws > 0 && draws <= 7 && most > 8000 && most <= 40000 && far === 0, { draws, most, far });
  },
});
