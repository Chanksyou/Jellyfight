// Stories: the Paleshore's Rosewades (src/shore-birds.js), played on shore number 7 (`shore: true`). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { G, V, fresh, ok, record, step, story, stub, tp } from './kit.js';
import { bus } from '../events.js';
import { rng } from '../jungle-land.js';
import { makeShore } from '../shore-land.js';
import { AT, BIG, PACE, hides, rangeOf, roosts } from '../shore-birds.js';

const r2 = (v) => +v.toFixed(2), shore = () => G().APT.jungle, birds = () => shore().parts.find((p) => p.flocks), far = (a, x, z) => Math.hypot(a.x - x, a.z - z), modes = (all = birds().birds) => all.map((a) => a.mode);
const stand = (x, z) => { tp(x, shore().land.at(x, z) + 0.01, z, 0); step(2); };
// the night begun again and the birds with it, the jelly at the way in and the same dice every time. `lives`: a place that is awake from the start ({ x, z, r }), as if there were a living spring
// (and nowhere else, whatever springs the land has; and with no life at all where the land sleeps, `livelyAt`: these are about how the birds take it. How a real night begins: birds-are-up-before-the-river)
const night = (lives) => { fresh({ elites: false, bubbles: false }); const p = shore().stage.start; stand(p[0], p[2]); shore().sleep(); const B = birds(), U = shore().uniforms.uAwake.value, L = shore().land; B.random = rng(11); const up = (x, z) => Math.max([0, 1, 2].reduce((sum, i) => sum + L.thirdAt[i](x, z) * U.getComponent(i), 0), lives && far(lives, x, z) < lives.r ? 1 : 0); stub(B, 'awakeAt', up); stub(B, 'livelyAt', up); B.sleep(); B.looks = B.moved = B.marches = B.flights = 0; };
// the birds alone, `s` seconds on, thirty steps to a second; `each` after every one of them
const pass = (s, each, bugs = []) => { const { APT, player, tpc } = G(), B = birds(), view = { player, bugs, foes: bugs, shore: shore(), camera: tpc.camera, low: false, renderer: APT.renderer }; for (let i = 0; i < s * 30; i++) { B.update(1 / 30, view); if (each?.(i / 30)) return i / 30; } return s; };
const wake = (...thirds) => { for (const i of thirds) shore().uniforms.uAwake.value.setComponent(i, 1); }, thirdOf = (F) => [0, 1, 2].reduce((a, i) => (shore().land.thirdAt[i](F.x, F.z) > shore().land.thirdAt[a](F.x, F.z) ? i : a), 0);
const head = (a) => (a.joints[49] - 0.226) * a.size, wet = (a) => (a.joints[49] - 0.05) * a.size + a.y < a.level;          // how high its head is over its body (m); is its bill in the water?
const main = () => birds().flocks.reduce((a, F) => (F.n > a.n ? F : a));                                                                                  // the flock with the most birds in it

story('shore/birds-sleep-on-one-leg', {
  about: 'The Rosewades where the ground is asleep: two or three flocks of four or five close together, no two the same size, a dusty grey, on one leg with the head laid down on the back. They stay where they stand, and breathe and change legs there.',
  shore: true,
  setup() { night(); },
  play() {
    const B = birds(), all = B.birds; pass(3); const from = all.map((a) => [a.x, a.z]), legs = all.map((a) => a.leg), breath = new Set(); let slept = true, low = true, one = 0, n = 0, eye = 0;
    pass(60, () => { for (const a of all) { slept &&= a.mode === 'asleep'; low &&= head(a) < 0.09 * BIG; one += Math.max(a.v[AT.lift0], a.v[AT.lift1]) > 0.8 ? 1 : 0; n++; eye = Math.max(eye, a.v[AT.lid]); } breath.add(B.data[2 * 4 + 3].toFixed(1)); });
    const sizes = all.map((a) => a.size * 0.485).sort((a, b) => a - b), apart = Math.min(...sizes.slice(1).map((s, i) => s - sizes[i])), moved = Math.max(...all.map((a, i) => far(a, ...from[i]))), changed = all.filter((a, i) => a.leg !== legs[i]).length;
    return ok(B.flocks.length >= 2 && B.flocks.length <= 3 && B.flocks.every((F) => { const mine = all.filter((a) => a.flock === F); return mine.length >= 4 && mine.length <= 5 && mine.every((a) => far(a, F.x, F.z) < 0.9 * BIG); }) && slept && low && moved < 0.01 && one / n > 0.85 && changed > 0 && eye > 0.2 && breath.size > 8 && sizes[0] > 0.34 * BIG && sizes.at(-1) < 0.54 * BIG && apart > 0.001 && all.every((a) => a.colour === 0 && a.salt > 0.7), { n: all.length, slept, low, moved, one: one / n, changed, eye, breath: breath.size, sizes, apart });
  },
});

story('shore/birds-look-up-at-a-heavy-landing', {
  about: 'A heavy landing near by makes the sleeping birds within about 2 m look up at it one after another, and tuck their heads away again; a light one, and one far off, wakes nobody.',
  shore: true,
  setup() { night(); },
  play() {
    const B = birds(), F = main(), mine = B.birds.filter((a) => a.flock === F), pos = V(F.x + 0.7, shore().land.at(F.x + 0.7, F.z), F.z); pass(2);
    bus.emit('land', { pos, drop: 0.05 }); pass(3); const light = B.looks;
    const at = new Map(); let up = 0, turned = 0; bus.emit('land', { pos, drop: 0.3 });
    pass(3, (t) => { for (const a of B.birds) if (a.mode === 'look') { if (!at.has(a)) at.set(a, t); if (a.flock === F) { up = Math.max(up, head(a)); turned = Math.max(turned, Math.abs(a.v[AT.headAside])); } } });
    const others = [...at.keys()].filter((a) => far(a, pos.x, pos.z) > 2.05).length, times = new Set([...at.values()].map((t) => t.toFixed(2))); pass(9);
    return ok(light === 0 && mine.every((a) => at.has(a)) && others === 0 && times.size > 1 && up > 0.12 * BIG && turned > 0.15 && modes().every((m) => m === 'asleep') && B.birds.every((a) => head(a) < 0.09 * BIG), { light, looked: at.size, mine: mine.length, others, times: [...times], up, turned, after: modes() });
  },
});

story('shore/birds-keep-clear-of-what-is-solid', {
  about: 'However the jelly chases the Rosewades about for a minute and a half, asleep or awake, they walk round the crystals, the coral, the trees and the salt: no bird\'s body, neck or head goes into any of it.',
  shore: true,
  setup() { night(); },
  play() {
    const B = birds(), M = shore(), J = G().player.position, dice = rng(5), q = new THREE.Vector3(), c = new THREE.Vector3(), near = new Map(), C = 0.05, key = (x, z) => Math.floor((x + 5) / C) * 4096 + Math.floor((z + 5) / C), into = {}; let seen = 0, cut = 0;
    for (const m of M.solids) if (!/edge|thin salt/.test(m.name)) { m.updateMatrixWorld(true); const { index, attributes: { position: p } } = m.geometry; for (let i = 0, n = index ? index.count : p.count; i < n; i += 3) {
      const [a, b, d] = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(p, index ? index.getX(i + k) : i + k).applyMatrix4(m.matrixWorld)), t = { name: m.name, on: new THREE.Triangle(a, b, d) };
      for (let x = Math.min(a.x, b.x, d.x) - C; x < Math.max(a.x, b.x, d.x) + 2 * C; x += C) for (let z = Math.min(a.z, b.z, d.z) - C; z < Math.max(a.z, b.z, d.z) + 2 * C; z += C) { const k = key(x, z); if (!near.has(k)) near.set(k, []); near.get(k).push(t); }
    } }
    const touches = (x, y, z, r) => (near.get(key(x, z)) || []).find((t) => t.on.closestPointToPoint(q.set(x, y, z), c).distanceTo(q) < r);
    for (const awake of [[], [0, 1, 2]]) {
      wake(...awake); let n = 0;
      pass(45, () => {
        if (n++ % 45 === 0) { const a = B.birds[Math.floor(dice() * B.birds.length)], w = dice() * 6.28, r = 0.12 + 0.05 * dice(); if (a.mode !== 'fly') J.set(a.x + Math.sin(w) * r, M.land.at(a.x + Math.sin(w) * r, a.z + Math.cos(w) * r) + 0.01, a.z + Math.cos(w) * r); }
        for (const a of B.birds) if (a.mode !== 'fly' && a.mode !== 'perched') {
          const s = Math.sin(a.yaw), o = Math.cos(a.yaw), on = (x, y, z, r) => touches(a.x + (x * o + z * s) * a.size, a.y + y * a.size, a.z + (z * o - x * s) * a.size, r * a.size); seen++;
          let t = on(0, 0.226, 0, 0.03) || on(0, 0.226, -0.05, 0.02); for (let i = 1; i < 13 && !t; i++) t = on(a.joints[i * 4], a.joints[i * 4 + 1], a.joints[i * 4 + 2], 0.007); if (t) { cut++; into[t.name] = (into[t.name] || 0) + 1; }
        }
      });
    }
    const crowded = B.birds.filter((a) => a.mode !== 'fly' && a.mode !== 'perched' && B.range.gap(a.x, a.z) < 0.02 + 0.06 * BIG).length;
    return ok(B.moved > 25 && seen > 12000 && cut / seen < 0.002 && !crowded, { moved: B.moved, seen, cut, into, crowded });
  },
});

story('shore/birds-step-away-from-the-jelly', {
  about: 'A Rosewade the jelly walks right up to steps away on its thin legs, no faster than a walk and with its standing foot planted, to somewhere clear of the jelly, and goes back to sleep there.',
  shore: true,
  setup() { night(); },
  play() {
    const B = birds(), out = [];
    for (const F of new Set(B.birds.map((a) => a.flock))) {
      const a = B.birds.find((b) => b.flock === F); stand(a.x + 0.09, a.z); const J = G().player.position, feet = a.feet.map((p) => [p.x, p.z, p.t]); let fast = 0, slid = 0, x = a.x, z = a.z;
      pass(16, () => { fast = Math.max(fast, far(a, x, z) * 30); x = a.x; z = a.z; a.feet.forEach((p, i) => { if (p.t >= 1 && feet[i][2] >= 1 && Math.max(a.v[AT.lift0 + i], a.v[AT.reach0 + i]) < 0.4) slid = Math.max(slid, far(p, feet[i][0], feet[i][1])); feet[i] = [p.x, p.z, p.t]; }); });
      out.push({ away: far(a, J.x, J.z), fast, slid, mode: a.mode });
    }
    return ok(out.length > 1 && out.every((o) => o.away > 0.24 && o.fast < 0.25 * PACE && o.slid < 0.004 && o.mode === 'asleep') && B.moved >= out.length, { out, moved: B.moved });
  },
});

story('shore/birds-feed-and-turn', {
  about: 'When the river has come to their third the birds there wake each in its own time, stretch, and feed with the bill in the water, and what they eat turns them from grey to a pale sand colour over a minute or so. Those where it has not come sleep on, grey.',
  shore: true,
  setup() { night(); },
  play() {
    const B = birds(), third = thirdOf(main()), on = (a) => shore().land.thirdAt[third](a.home.x, a.home.z), mine = B.birds.filter((a) => on(a) > 0.8), rest = B.birds.filter((a) => on(a) < 0.2), woke = new Map(), colour = [], sounds = record('shore_sound'); let fed = 0, n = 0, wing = 0; B.next = 1e9; wake(third);
    pass(16, (t) => { for (const a of mine) { if (a.mode !== 'asleep' && !woke.has(a)) woke.set(a, t); wing = Math.max(wing, a.v[AT.open0], a.v[AT.open1]); } });
    for (let i = 0; i < 6; i++) { pass(25, () => { for (const a of mine) if (a.mode === 'feed') { n++; if (wet(a)) fed++; } }); colour.push(Math.min(...mine.map((a) => a.colour))); }
    const times = [...woke.values()];
    return ok(woke.size === mine.length && Math.max(...times) - Math.min(...times) > 0.3 && wing > 0.7 && fed / n > 0.35 && colour[0] < 0.75 && colour.at(-1) > 0.9 && colour.every((p, i) => !i || p >= colour[i - 1]) && rest.length > 0 && rest.every((a) => a.mode === 'asleep' && a.colour === 0) && sounds.some((c) => c.what === 'bird-wings') && sounds.some((c) => c.what === 'bird-call'), { times, wing, fed: fed / n, colour, rest: modes(rest), sounds: sounds.length });
  },
});

story('shore/birds-at-a-living-spring', {
  about: 'Where the ground is awake from the first second of a night (a living spring) the birds are up, in colour and feeding there as it opens, and they go where a cloud of shrimp is; the others sleep.',
  shore: true,
  setup() { night(); },
  play() {
    const F = main(); night({ x: F.x, z: F.z, r: 0.75 }); const B = birds(), mine = B.birds.filter((a) => a.flock === F), rest = B.birds.filter((a) => a.flock !== F), first = modes(mine), colour = Math.min(...mine.map((a) => a.colour)); B.next = 1e9; F.rest = 1e9;
    pass(1); const a = mine[0]; let best = null; for (let i = 0; i < 90; i++) { const r = 0.3 - i * 0.0024, p = { x: a.x + Math.sin(i * 2.4) * r, z: a.z + Math.cos(i * 2.4) * r }; if (!best && B.wet(p.x, p.z) > 0.01 && B.canGo(a.x, a.z, p.x, p.z) && far(F, p.x, p.z) < 0.4) best = p; }      // (no further out than a flock strays from its middle)
    best ||= mine.at(-1).home; stub(B, 'clouds', () => [best]); let fed = 0, n = 0; const before = far(a, best.x, best.z);
    pass(40, () => { for (const b of mine) if (b.mode === 'feed') { n++; if (wet(b)) fed++; } }); const near = Math.min(...mine.map((b) => far(b, best.x, best.z)));
    return ok(first.every((m) => m === 'feed') && colour === 1 && near < 0.15 && fed / n > 0.35 && rest.length > 0 && rest.every((b) => b.mode === 'asleep' && b.colour === 0), { first, colour, before, near, fed: fed / n, rest: modes(rest) });
  },
});

story('shore/birds-and-bugs', {
  about: 'A bug going by near a Rosewade gets a turned head. One that comes close to a bird that is awake sends its whole flock off, that bird first, low over the water and round the brine and home; one that comes close to a sleeping bird makes it step out of the way and sleep on.',
  shore: true,
  setup() { night(); },
  play() {
    const B = birds(), at = (a, d) => ({ pos: V(a.x + d, shore().land.at(a.x + d, a.z), a.z), r: 0.02 }), a = B.birds[0], seen = at(a, 0.33); pass(1);
    pass(1.5, null, [seen]); const looked = a.mode === 'look'; pass(6); const slept = a.mode, close = at(a, 0.1); pass(1, null, [close]); const steps = a.mode; pass(14); const again = a.mode, off = far(a, close.pos.x, close.pos.z);
    night(); wake(0, 1, 2); B.flown = true; B.next = 1e9; for (const F of B.flocks) F.rest = 1e9; for (const b of B.birds) { b.fed = 99; b.dozes = false; b.mode = 'feed'; } pass(1); const from = a.flock, mine = B.birds.filter((b) => b.flock === from), n = B.flushes; pass(0.4, null, [at(a, 0.1)]); const flies = a.mode, off0 = mine.filter((b) => b.mode === 'fly').length; let first = 9, low = 9; pass(60, (t) => { if (a.wait <= 0) first = Math.min(first, t); if (a.gone > 0.05 && a.gone < 0.4) low = Math.min(low, 0.3 - (a.y - shore().land.at(a.x, a.z))); return a.mode !== 'fly'; }); pass(20, () => mine.every((b) => b.mode !== 'fly'));
    return ok(looked && slept === 'asleep' && steps === 'away' && again === 'asleep' && off > 0.2 && flies === 'fly' && off0 >= mine.length - 1 && low > 0 && low < 9 && B.flushes === n + 1 && a.mode === 'feed' && a.flock === from && from.stands.some((p) => far(a, p.x, p.z) < 0.2), { looked, slept, steps, again, off, flies, off0, of: mine.length, low, then: a.mode, home: a.flock === from });
  },
});

story('shore/birds-up-on-a-dead-tree', {
  about: 'Now and then one flies up on to a flat place on a dead tree (`ctx.perches`), stands there on one leg a while, and flies down to a pool again: at once if the tree gives.',
  shore: true,
  setup() { night(); },
  play() {
    const B = birds(), own = B.perches.slice(), a = B.birds[0], F = a.flock; let perch = null;
    wake(0, 1, 2); B.flown = true; for (const b of B.birds) { b.fed = 99; b.dozes = false; b.mode = 'feed'; } B.next = 1e9; for (const q of B.flocks) q.rest = 1e9; pass(1);
    for (let i = 0; i < 40 && a.mode !== 'fly'; i++) { const b = i * 0.7, x = F.x + Math.sin(b) * (0.7 + i * 0.02), z = F.z + Math.cos(b) * (0.7 + i * 0.02); perch = { x, y: shore().land.at(x, z) + 0.45, z }; B.perches.push(perch); if (!B.off(a, perch, 0, true)) B.perches.pop(); }
    pass(65, () => a.mode === 'perched'); const up = a.mode, foot = a.feet[a.leg]; pass(3); const off = Math.hypot(foot.x - perch.x, foot.y - perch.y, foot.z - perch.z), one = a.v[AT.lift0 + 1 - a.leg]; B.perches.splice(B.perches.indexOf(perch), 1); pass(0.2); const gives = a.mode; pass(80, () => a.mode === 'feed');
    B.perches.length = 0; B.perches.push(...own);
    return ok(up === 'perched' && off < 0.012 && one > 0.8 && gives === 'fly' && a.mode === 'feed' && !a.perch, { up, off, one, gives, then: a.mode });
  },
});

story('shore/birds-fly-round-together', {
  about: 'Once all three thirds are awake and the birds have some colour the flocks fly together, once: along the water, round the whole shore, and down in the pools again. No bird jumps from one place to another on the way, or goes through the ground or what stands there.',
  shore: true,
  setup() { night(); },
  play() {
    const B = birds(), L = shore().land, n = B.birds.length; B.next = 1e9; for (const F of B.flocks) F.rest = 1e9; wake(0, 1, 2); pass(16); for (const a of B.birds) a.fed = 60; const before = B.flights, round = B.birds.map(() => 0), was = B.birds.map((a) => [a.x, a.y, a.z]); let jump = 0, high = 0, under = 0, hit = 0, open = 0, all = 0, down = 0; const flying = B.birds.map(() => false);
    const t = pass(130, (t) => {
      B.birds.forEach((a, i) => {
        const p = was[i]; jump = Math.max(jump, Math.hypot(a.x - p[0], a.y - p[1], a.z - p[2]));
        if (a.mode === 'fly') { round[i] += Math.atan2(p[0] * a.z - p[2] * a.x, p[0] * a.x + p[2] * a.z); high = Math.max(high, a.y); open = Math.max(open, a.v[AT.open0]); under = Math.max(under, L.at(a.x, a.z) - a.y); if (a.y < L.at(a.x, a.z) + 0.3) for (const r of B.rooted) if (far(a, r.x, r.z) < r.r) hit++; for (const r of B.trees) if (far(a, r.x, r.z) < r.thick + 0.08 && a.y < r.y + r.tall) hit++; }
        if (flying[i] && a.mode !== 'fly' && a.flock.stands.some((p) => far(a, p.x, p.z) < 0.03)) down++;
        flying[i] = a.mode === 'fly'; was[i] = [a.x, a.y, a.z];
      });
      all = Math.max(all, modes().filter((m) => m === 'fly').length); return B.flown && t > 12 && modes().every((m) => m !== 'fly');
    });
    const flew = B.flights - before;
    return ok(flew >= n - 1 && flew <= n && all >= n - 1 && t < 129 && jump < 0.09 && high > 1.2 && under < 0.02 && hit === 0 && open > 0.9 && down === flew && round.filter((r) => Math.abs(r) > 6).length === flew, { n, flew, all, t, jump, high, under, hit, open, down, round });
  },
});

story('shore/birds-asleep-again-at-nightfall', {
  about: 'A new night has every Rosewade that lives where the ground sleeps asleep again, grey, salted and back where it lives, whatever it was doing.',
  shore: true,
  setup() { night(); },
  play() {
    const B = birds(); wake(0, 1, 2); pass(20); for (const a of B.birds) a.fed = 60; B.together(); pass(4); const flying = modes().filter((m) => m === 'fly').length; shore().uniforms.uAwake.value.set(0, 0, 0); B.sleep(); pass(1);
    return ok(flying > 0 && B.birds.every((a) => a.mode === 'asleep' && a.colour === 0 && a.salt > 0.7 && far(a, a.home.x, a.home.z) < 0.01 && head(a) < 0.09 * BIG && a.v[AT.open0] < 0.01) && !B.flown, { flying, modes: modes(), colour: B.birds.map((a) => a.colour) });
  },
});

story('shore/birds-keep-off-roads-and-grounds', {
  about: 'On any shore the flocks stand by shallow water, half a metre and more off the roads and well off the fighting grounds, two or three of them on a shore with four or five birds in each, none on another\'s feet.',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const out = [];
    for (let seed = 1; seed <= 6; seed++) {
      const land = makeShore(seed), springs = land.springs || [], flocks = roosts(land, rangeOf(land, { x: land.home.sx * 2.78, z: land.home.sz * 2.78 }, []), rng(seed), (x, z) => (springs.some((q) => far(q, x, z) < q.r) ? 1 : 0)), all = flocks.flatMap((F) => F.stands); let road = 9, top = 9, apart = 9, dry = 0;
      for (const p of all) { for (const line of [...land.roads, land.deepRoot]) for (const q of line) road = Math.min(road, Math.hypot(q[0] - p.x, q[1] - p.z)); for (const t of land.tops) top = Math.min(top, far(t, p.x, p.z)); for (const q of all) if (q !== p) apart = Math.min(apart, far(q, p.x, p.z)); if (land.shore(p.x, p.z) > 0.16) dry++; }
      out.push({ seed, each: flocks.map((F) => F.n), road, top, apart, dry });
    }
    return ok(out.every((o) => o.each.every((n) => n >= 4 && n <= 5) && o.each.length >= 2 && o.each.length <= 3 && o.road > 0.45 && o.top > 1.1 && o.apart > 0.2 * BIG && o.dry === 0), { out });
  },
});

story('shore/birds-in-sight-of-the-roads', {
  about: 'Life in the background: from the roads, wherever a flock is within two and a half metres, whoever looks its way sees it, paler than what is behind it, and it takes hardly any of the picture. Counted in the picture itself, drawn with the birds and without. Nothing tall grows between a flock and the nearest stretch of road.',
  shore: true, readback: true,
  setup() { fresh({ elites: false, bubbles: false }); },
  play() {
    const { GAME, player, tpc, APT } = G(), M = shore(), L = M.land, B = birds(), was = tpc.pitch, gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, flocks = B.flocks.filter((F) => F.n), out = [];
    const look = (on) => { B.near.m.visible = on && B.near.g.instanceCount > 0; B.far.m.visible = on && B.far.g.instanceCount > 0; GAME.render(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); const px = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    for (const [x, z] of L.roads.flatMap((l) => l.filter((_, i) => i % 40 === 9))) {
      const F = flocks.reduce((a, q) => (far(q, x, z) < far(a, x, z) ? q : a)); if (far(F, x, z) > 2.5) continue;
      const yaw = Math.atan2(F.x - x, F.z - z); tp(x, L.at(x, z) + 0.01, z, yaw + Math.PI); player.facing = yaw; tpc.pitch = 0.45; step(12);
      const a = look(true), b = look(false); let all = 0, pale = 0; for (let i = 0; i < a.length; i += 4) { const d = a[i] + a[i + 1] + a[i + 2] - b[i] - b[i + 1] - b[i + 2]; if (Math.abs(d) > 24) all++; if (d > 24) pale++; }
      out.push([r2(far(F, x, z)), r2(all / w / h * 1000), r2(pale / w / h * 1000)]);      // (how far off, and thousandths of the picture)
    }
    tpc.pitch = was; const seen = out.filter(([, , p]) => p > 0.15).length, most = Math.max(...out.map(([, a]) => a));
    let plants = 0, over = 0; for (const { kind, sorted } of M.meadow.kinds) for (let i = 0; i < sorted.length; i += 8) { const [x, , z, size] = sorted.subarray(i, i + 4), tall = kind.tall * size; if (tall > 0.05) { plants++; if (hides(L, flocks, x, L.at(x, z) + tall, z)) over++; } }
    return ok(out.length > 4 && seen >= 0.75 * out.length && most < 4 && plants > 100 && over === 0, { spots: out.length, seen, most, plants, over, out });
  },
});

story('shore/birds-a-flock-goes-round', {
  about: 'Every minute or two one flock that is awake lifts off, all of it together, goes once round far out over the brine, most of the way low enough for the camera, which looks down, and comes down in its own pool. Never with a bug near the jelly.',
  shore: true,
  setup() { night(); },
  play() {
    const B = birds(), L = shore().land, P = G().player.position; night({ x: main().x, z: main().z, r: 0.75 }); B.flocks.forEach((F) => { F.rest = 1e9; });
    const bug = { pos: V(P.x + 0.5, P.y, P.z), r: 0.02 }; pass(130, null, [bug]); const inFight = B.flights, F = main(), mine = B.birds.filter((a) => a.flock === F), times = []; let up = false, most = 0, out = 0, away = 0, low = 0, under = 0, others = 0;
    pass(300, (t) => { const f = B.birds.filter((a) => a.mode === 'fly'); if (f.length > 2 && !up) times.push(t); up = f.length > 0; most = Math.max(most, f.filter((a) => a.flock === F).length); others += f.filter((a) => a.flock !== F).length; for (const a of f) { const r = Math.hypot(a.x, a.z); if (r > out) out = r; if (r > 3.9) { away++; if (a.y < 1.2) low++; } under = Math.max(under, L.at(a.x, a.z) - a.y); } });
    pass(60, () => B.birds.every((a) => a.mode !== 'fly')); const gaps = times.slice(1).map((t, i) => t - times[i]), home = mine.filter((a) => a.mode === 'perched' || far(a, F.x, F.z) < 1).length;
    return ok(inFight === 0 && times.length >= 2 && gaps.every((g) => g > 55 && g < 150) && most >= mine.length - 1 && others === 0 && out > 3.9 && low > 0.5 * away && under < 0.02 && home === mine.length, { inFight, times, gaps, n: mine.length, most, others, out, low: low / away, under, home });
  },
});

story('shore/birds-are-up-before-the-river', {
  about: 'As a real night begins, every river asleep, most Rosewades are up and feeding, dull and dusted with salt, and only about one in four sleeps on. When an Elite falls and the river comes to them all shake off the salt, stretch, and turn their full colour.',
  shore: true,
  setup() { fresh({ elites: false, bubbles: false }); const p = shore().stage.start; stand(p[0], p[2]); const B = birds(), real = B.awakeAt; stub(B, 'awakeAt', (x, z) => (shore().uniforms.uAwake.value.x < 0.5 ? 0 : real(x, z))); B.random = rng(11); shore().sleep(); },
  play() {
    const B = birds(), n = B.birds.length, up = B.birds.filter((a) => a.mode === 'feed'), dull = Math.max(...B.birds.map((a) => a.colour)), sleeps = B.birds.filter((a) => a.mode === 'asleep').length; let wetBill = 0, moved = 0; const from = B.birds.map((a) => [a.x, a.z]); B.next = 1e9;
    pass(40, () => { for (const a of up) if (wet(a)) wetBill++; }); up.forEach((a) => { if (far(a, ...from[a.i]) > 0.03) moved++; }); const still = Math.max(...B.birds.map((a) => a.colour)); wake(0, 1, 2); const shook = new Set(); pass(20, () => { for (const a of B.birds) if (a.mode === 'waking') shook.add(a); }); for (const a of B.birds) a.fed = 99; pass(12); const bright = Math.min(...B.birds.map((a) => a.colour));
    return ok(up.length >= 0.55 * n && sleeps > 0 && dull < 0.5 && still < 0.5 && wetBill > 0 && moved > 0 && shook.size === n && bright > 0.9, { n, up: up.length, sleeps, dull, still, wetBill, moved, shook: shook.size, bright });
  },
});

story('shore/birds-in-budget', {
  about: 'All the Rosewades with their likenesses, shadows and what falls off them are five draws, and under 30,000 triangles wherever the camera is.',
  shore: true,
  setup() { night(); },
  play() {
    const B = birds(), draws = []; shore().root.traverse((o) => { if (/shore birds/.test(o.name)) draws.push(o.name); }); let most = 0;
    for (const F of B.flocks) for (const [x, z] of [[0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) { stand(F.x + x, F.z + z); most = Math.max(most, B.triangles); }
    const all = B.near.triangles * 3 + B.far.triangles * (2 * B.birds.length - 3) + B.shades.triangles * B.birds.length;
    return ok(draws.length === 5 && all < 30000 && most > 0, { draws, most, all });
  },
});
