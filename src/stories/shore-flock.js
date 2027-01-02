// Stories: the Paleshore's Saltlings, the flock of tiny waders that lives where the player looks, and the Pin that hunts them (src/shore-flock.js), played on shore number 7 (`shore: true`)
import { G, V, fresh, ok, record, spawn, step, story, tp } from './kit.js';
import { rng } from '../jungle-land.js';
import { walker } from './shore-alive.js';

const DOWN = 0, UP = 1, shore = () => G().APT.jungle, flock = () => shore().parts.find((p) => p.trail), all = (F) => Array.from({ length: F.many }, (_, i) => i), P = () => G().player.position;
const shown = (F, more = 0) => (F.state === 'away' ? 0 : all(F).filter((i) => shore().view.sees(F.x[i], F.y[i], F.z[i], more)).length), off = (F, i, q = P()) => Math.hypot(F.x[i] - q.x, F.y[i] - q.y, F.z[i] - q.z);
// a new night, the flock's own dice the same every time, and the jelly at the way in; or (`wide`) on the road where the most open ground is about it
const night = (wide) => { fresh({ elites: false, bubbles: false }); G().tpc.pitch = 1.05; const F = flock(), about = ([x, z]) => { let n = 0; for (let i = 0; i < 64; i++) { const a = i * 2.4, d = 0.4 + 0.006 * i, X = Math.floor((x + Math.sin(a) * d + 4.4) / 0.05), Z = Math.floor((z + Math.cos(a) * d + 4.4) / 0.05); n += F.open[Z * 176 + X] || 0; } return n; };
  const [x, z] = shore().land.roads.flat().reduce((a, b) => (about(b) > about(a) ? b : a)), p = wide ? [x, 0, z] : shore().stage.start; tp(p[0], shore().land.at(p[0], p[2]) + 0.01, p[2], Math.atan2(p[0], p[2])); step(30); F.sleep(); F.random = rng(11); F.pin.wait = 1e9; Object.assign(F.stat, { lifts: 0, landings: 0, entries: 0, stoops: 0 }); return F; };
// in the picture they are asked to look for ground every half second, sooner than they would themselves
const ask = (F, i) => { if (i % 30 === 0 && F.state === 'up' && !F.landing && !F.unseen && F.clock > 1.5) F.rest(true); };
// on till they stand in the picture; false: they never did
const landed = (F, secs = 90) => step(secs * 60, (i) => (ask(F, i), F.state === 'down' && all(F).every((i) => F.doing[i] === DOWN))) < secs * 60;

story('shore/flock-comes-in-by-the-edge', {
  about: 'Over a minute\'s walk the Saltlings are often in the picture, and never appear or vanish in it: they fly in from outside it and are gone only when none is seen.',
  shore: true,
  setup() { night(); },
  play() {
    const F = flock(), go = walker(); let was = F.state, before = 0, popped = 0, lost = 0, here = 0, n = 0;
    for (let i = 0; i < 3600; i++) { go(); const now = shown(F); if (was === 'away' && F.state !== 'away' && F.stat.entries) popped = Math.max(popped, now); if (was !== 'away' && F.state === 'away') lost = Math.max(lost, before); was = F.state; before = now; if (now > F.many * 0.3) here++; n++; }
    return ok(F.stat.entries >= 2 && popped === 0 && lost === 0 && here / n > 0.15, { ...F.stat, popped, lost, here: here / n });
  },
});

story('shore/flock-settles-and-feeds', {
  about: 'The Saltlings come down on open ground within about six seconds of one another, clear of the jelly, all facing roughly into the wind, and peck and run a little way there.',
  shore: true,
  setup() { night(true); },
  play() {
    const F = flock(); step(5400, (i) => (ask(F, i), F.stat.landings)); const down = step(600, () => all(F).every((i) => F.doing[i] === DOWN)) / 60; step(60); const W = shore().wind || shore().view.shore.wind, up = Math.atan2(-W.x, -W.z), from = all(F).map((i) => [F.x[i], F.z[i]]), nods = new Set();
    const into = all(F).reduce((a, i) => a + Math.cos(F.yaw[i] - up) / F.many, 0), near = Math.min(...all(F).map((i) => off(F, i))), level = Math.max(...all(F).map((i) => Math.abs(F.y[i] - shore().land.at(F.x[i], F.z[i])))), open = all(F).filter((i) => shore().land.level(F.x[i], F.z[i]) < F.y[i] + 0.001).length / F.many;
    step(300, () => { for (const i of all(F)) if (F.tip[i] < -0.3) nods.add(i); return F.state !== 'down'; }); const went = all(F).map((i) => Math.hypot(F.x[i] - from[i][0], F.z[i] - from[i][1])), ran = went.filter((d) => d > 0.012).length / F.many;
    return ok(F.stat.landings === 1 && down < 7 && into > 0.6 && near > 0.18 && level < 0.004 && open === 1 && nods.size > F.many * 0.5 && ran > 0.15, { down, into, near, level, open, nods: nods.size, ran, state: F.state });
  },
});

story('shore/flock-forgets-a-landing-broken-off', {
  about: 'Where the Saltlings were about to land when a night ended, or when they went out of the picture, is forgotten: when they next go up, or come in, they stay up.',
  shore: true,
  setup() { night(true); },
  play() {
    const F = flock(), landing = () => step(5400, (i) => (ask(F, i), F.state === 'up' && F.landing)) < 5400, up = () => step(60, () => F.state !== 'up');
    const one = landing(); for (let k = 0; k < 9 && F.state !== 'down'; k++) { F.sleep(); step(10, () => F.state === 'down'); } const p = P(), was = F.state; F.lift(p.x, p.z, 0.5); const lifted = up();
    const two = landing(); F.state = 'away'; F.clock = 9; F.wait = 0; F.stat.entries = 0; step(600, () => F.stat.entries); const came = up();
    return ok(one && was === 'down' && lifted === 60 && two && F.stat.entries === 1 && came === 60, { one, was, lifted, two, entries: F.stat.entries, came });
  },
});

story('shore/flock-goes-out-of-sight-along-the-ground', {
  about: 'With the camera low there is no edge of the picture for the Saltlings to go out by: off over the land they get smaller, and are gone when they are too small to see, never before.',
  shore: true,
  setup() { night(true); G().tpc.pitch = 0.3; },
  play() {
    const F = flock(), p = P(), { fx, fz } = F.F, was = new Float32Array(F.many); let jump = 0;
    const big = () => { let most = 0; for (const i of all(F)) { const size = F.state !== 'away' && shore().view.sees(F.x[i], F.y[i], F.z[i]) ? F.data.array[i * 12 + 3] : -1; if (size >= 0 && was[i] > 0) jump = Math.max(jump, was[i] - size); was[i] = size; most = Math.max(most, size); } return most; };      // (one that flies out past the side of the picture has not vanished in it)
    step(5400, () => F.state === 'down'); const near = big(); F.lift(p.x, p.z, 0.8); F.leave(); let last = near, far = 0;
    const secs = step(60 * 60, () => { F.stay = 99; F.outX = p.x + fx * 20; F.outZ = p.z + fz * 20; F.landing = 0; F.goal = F.stops; F.left = F.clock; const now = big(); if (F.state === 'away') return true; last = now; far = Math.max(far, off(F, 0)); return false; }) / 60;
    return ok(near > 0 && F.state === 'away' && secs < 40 && far > 5 && last < near * 0.05 && jump < near * 0.2, { near, secs, far, last, jump, state: F.state });
  },
});

story('shore/flock-lifts-in-a-wave', {
  about: 'The jelly comes at the Saltlings where they feed: they go up in a wave from its side, all of them within about a second, and it never gets among them.',
  shore: true,
  setup() { night(true); },
  play() {
    const F = flock(), sounds = record('shore_sound'); let came = landed(F), tries = 0; const at = new Map(), comes = () => {
    at.clear(); let cx = 0, cz = 0; for (const i of all(F)) { cx += F.x[i] / F.many; cz += F.z[i] / F.many; }
    const p = P().clone(), l = Math.hypot(cx - p.x, cz - p.z), lifts = F.stat.lifts, far = []; let k = 0, n = 0, near = 9, first = 0;
    step(360, () => { if (F.stat.lifts === lifts) { k = Math.min(1, k + 0.45 / 60 / l); const x = p.x + (cx - p.x) * k, z = p.z + (cz - p.z) * k; tp(x, shore().land.at(x, z) + 0.01, z); } else if (!first) { first = n; for (const i of all(F)) far[i] = off(F, i); } n++; for (const i of all(F)) { near = Math.min(near, off(F, i)); if (first && F.doing[i] === UP && !at.has(i)) at.set(i, (n - first) / 60); } return first && n - first > 150; }); return { far, first, near, by: Math.min(...far) }; };
    let { far, first, near, by } = comes(); while (first && by > 0.345 && ++tries < 5) { came = landed(F); ({ far, first, near, by } = comes()); }      // (they also go up of themselves, or from something else: then once more)
    const order = all(F).sort((a, b) => far[a] - far[b]), mean = (list) => list.reduce((a, i) => a + at.get(i) / list.length, 0), third = Math.floor(F.many / 3), early = mean(order.slice(0, third)), late = mean(order.slice(-third)), last = Math.max(...at.values());
    return ok(came && first && at.size === F.many && late > early + 0.08 && last < 1.3 && near > 0.06 && sounds.some((s) => s.what === 'flock-rise'), { came, first, up: at.size, early, late, last, near, by, tries });
  },
});

story('shore/flock-minds-the-nearest-bugs', {
  about: 'A bug that walks up to the flock where it feeds sends it up before it is among them, with no other bug about and just as well with a dozen more in the picture, whichever were there first.',
  shore: true,
  setup() { night(true); },
  play() {
    const L = shore().land, out = []; for (const others of [0, 12]) {
      G().enemies.clear(); const F = night(true); if (!landed(F)) { out.push('never down'); continue; } F.stay = 99; const { x, z } = F.spot, a0 = Math.atan2(x - P().x, z - P().z);
      for (let i = 0; i < others; i++) { const a = a0 + Math.PI * (0.55 + 0.9 * i / others), X = x - Math.sin(a0) * 0.3 + Math.sin(a) * 0.62, Z = z - Math.cos(a0) * 0.3 + Math.cos(a) * 0.62; spawn('roach', V(X, L.at(X, Z) + 0.01, Z), { still: true, hp: 99 }); } step(30); F.stay = 99; const calm = F.state === 'down';
      const b = spawn('roach', V(x + Math.sin(a0) * 0.9, L.at(x + Math.sin(a0) * 0.9, z + Math.cos(a0) * 0.9) + 0.01, z + Math.cos(a0) * 0.9), { still: true, hp: 99 }); let near = 9; const n = step(240, (i) => { const d = 0.9 - 0.9 * Math.min(1, i / 180); b.pos.set(x + Math.sin(a0) * d, 0, z + Math.cos(a0) * d); b.pos.y = L.at(b.pos.x, b.pos.z) + 0.01; F.clock = Math.min(F.clock, 1); if (F.state === 'down') near = d; return F.state !== 'down'; }); out.push([calm, n < 240, +near.toFixed(2)]);
    }
    G().enemies.clear(); return ok(out.every(([calm, up, near]) => calm && up && near > 0.1), { out });
  },
});

story('shore/flock-goes-by-and-never-round', {
  about: 'While the jelly stands by a bug for a minute, the Saltlings fly about in the picture: they leave room round both, and if they part round the jelly they are soon by it, never a ring that goes round it.',
  shore: true,
  setup() { night(); },
  play() {
    const F = flock(), e = spawn('roach', P().clone().setX(P().x + 0.4), { still: true, hp: 9999 }); let near = 9, bug = 9, ring = 0, held = 0, here = 0; const round = new Int32Array(12), q = P();
    step(3600, () => { if (F.state === 'away') return false; round.fill(0); for (const i of all(F)) { const d = off(F, i); near = Math.min(near, d); bug = Math.min(bug, off(F, i, e.pos)); if (d < 0.45) round[Math.min(11, Math.floor((Math.atan2(F.x[i] - q.x, F.z[i] - q.z) / Math.PI + 1) * 6))]++; } held = round.filter((c) => c > 1).length > 8 ? held + 1 : 0; ring = Math.max(ring, held); if (shown(F) > 40) here++; return false; });
    return ok(F.stat.entries + F.stat.lifts >= 2 && here > 600 && near > 0.08 && bug > 0.03 && ring < 45, { ...F.stat, here: here / 3600, near, bug, ring });
  },
});

story('shore/flock-bursts-round-the-pin', {
  about: 'Now and then a small quick hunter, the Pin, stoops at the flock from outside the picture: the Saltlings open round it and close up again, it touches none of them, keeps off the jelly, and leaves by the edge.',
  shore: true,
  setup() { night(); },
  play() {
    const F = flock(), pin = F.pin; let popped = 0, near = 9, jelly = 9, left = false, through = 9, on = false; F.pin.wait = 0;
    step(5400, () => { if (pin.on && !on) popped = +shore().view.sees(pin.x, pin.y, pin.z); if (on && !pin.on) { left = true; return true; } on = pin.on; if (on) { F.show = 60; jelly = Math.min(jelly, off({ x: [pin.x], y: [pin.y], z: [pin.z] }, 0)); let x = 0, z = 0; for (const i of all(F)) { near = Math.min(near, off(F, i, pin)); x += F.x[i] / F.many; z += F.z[i] / F.many; } through = Math.min(through, Math.hypot(pin.x - x, pin.z - z)); } return false; });
    return ok(F.stat.stoops === 1 && left && !popped && through < 0.2 && near > 0.012 && jelly > 0.12, { ...F.stat, left, popped, near, through, jelly });
  },
});

story('shore/flock-is-small-and-cheap', {
  about: 'No Saltling is over 5 cm across, nor the Pin; all of them and their shade are two draws of under 5,000 triangles on a phone, and half as many on Low.',
  shore: true,
  setup() { night(); },
  play() {
    const F = flock(), { birds, shades } = F, came = step(1200, () => F.state !== 'away') < 1200, span = (g) => { const p = g.attributes.position; let w = 0; for (let i = 0; i < p.count; i++) w = Math.max(w, 2 * Math.hypot(p.getX(i), p.getZ(i))); return w; };
    const wide = Math.max(...F.big, F.size * 1.75) * span(birds.geometry), cost = () => [birds, shades].reduce((a, m) => a + m.geometry.index.count / 3 * m.geometry.instanceCount, 0), full = cost(), most = (F.all + 1) * (birds.geometry.index.count + 6) / 3, view = { ...shore().view, low: true }; F.update(1 / 60, view); const low = cost();
    return ok(came && wide < 0.05 && full > 0 && most <= 5000 && low <= most / 2 + 40, { came, wide, full, most, low });
  },
});
