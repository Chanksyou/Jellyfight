// Stories: the Morrowstrand's three natural hazards: the long wave, the sand that slips off a crest, and the sand that sinks (src/coast-hazards.js), played on coast number 7. Shared helpers are in ./kit.js and ./coast.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, spawn, step, story } from './kit.js';
import { PLAYER } from '../events.js';
import { juice } from '../juice.js';
import { makeCoast } from '../coast-land.js';
import { LONG, Swell } from '../coast-swell.js';
import { WAVE } from '../coast-wave.js';
import { SLIP, faces } from '../coast-slip.js';
import { SINK } from '../coast-sinks.js';
import { coast, stand } from './coast.js';

const part = () => coast().parts.find((p) => p.wave), begin = (opts = {}) => { fresh({ bubbles: false, lash: false, elites: false, weather: true, ...opts }); part().wave.wait = 999; };
const done = () => { G().enemies.clear(); part().sleep(); G().GAME.render(); }, kinds = (log) => log.map((s) => s.kind), mine = (log) => log.filter((d) => d.targetId === PLAYER), bugAt = (x, z, opts) => spawn('roach', V(x, coast().land.at(x, z) + 0.005, z), { still: true, hp: 1000, ...opts });
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), r2 = (v) => +v.toFixed(2);
// open sand the long wave comes over and a common wave does not: { x, z, at: s it gets there }
const beach = () => { const { land, swell } = coast(); for (let r = 1.9; r < 3; r += 0.04) for (let a = 0; a < 6.28; a += 0.05) { const x = Math.cos(a) * r, z = Math.sin(a) * r, h = land.at(x, z); if (h > 0.022 && h < 0.035 && swell.longShare(x, z) > 0.95 && land.slope(x, z) < 0.25) return { x, z, at: swell.longTime(x, z) }; } return null; };
const wash = (p, before) => { const { wave } = part(); wave.start(); wave.long.x = p.at - before; };
// the middle of the longest crest that can slip, and which spot of it that is
const crest = () => { const face = [...part().slip.faces].sort((a, b) => b.length - a.length)[0], i = face.length >> 1; return { face, i, l: face[i] }; };
const below = (l, share) => [l.x + l.dx * l.run * share, l.z + l.dz * l.run * share];

story('coast/long-wave-shows-itself-first', {
  about: 'Before the long wave the sea draws off: for more than 4 s a creek\'s mouth lies all but dry. Then the wave comes higher than the sea ever stands, and in a few seconds it has drained away. It is heard three times: as the sea goes, as it comes, as it lands.',
  coast: true,
  setup() { begin(); },
  play() {
    const { land, swell } = coast(), away = record('coast_sound'), g = land.guts[1].line, [x, z] = g.find(([a, b]) => land.water(a, b) > 0.015 && land.water(a, b) < 0.05 && swell.longShare(a, b) > 0.9), at = swell.longTime(x, z), deep = () => Math.max(0, swell.level(x, z) - land.at(x, z)), usual = land.water(x, z), p = beach(); stand(p.x, p.z);
    wash({ at }, 9.5); let dry = 0, top = 0, over = 0; step(60 * 15, () => { const d = deep(), s = part().wave.long.x - at; if (s < 0) dry += (d < usual * 0.4) / 60; else { top = Math.max(top, d); if (d > usual + 0.02) over = s; } }); const log = kinds(away).filter((k) => /sea|long/.test(k)); done();
    return ok(dry > 4 && top > usual + 0.04 && over < 6 && log.join() === 'sea-draws-off,long-wave-comes,long-wave-lands', { usual: r2(usual), dry: r2(dry), top: r2(top), over: r2(over), log });
  },
});

story('coast/long-wave-carries-what-it-hits', {
  about: 'The long wave takes the jelly for its Health once and carries it up the beach, and a bug beside it, which it hurts more. Up past the wrack line it leaves the jelly alone, and a jump over its front, in time, does too.',
  coast: true,
  setup() { begin({ hurt: true }); },
  play() {
    const { player, run, input } = G(), { land, swell } = coast(), hurt = record('damage_taken'), p = beach(), r = {}, d = V(0, 0, 0), took = () => mine(hurt).filter((h) => h.source === 'long-wave').length;
    part().wave.way(p.x, p.z, d); const go = (x, z, jump) => { G().enemies.clear(); step(20); hurt.length = 0; run.health = 100; stand(x, z); wash(p, 1); let due = jump === undefined ? 1e9 : Math.round((1 - jump) * 60); step(150, (i) => { if (i === due) input.jumpQueued = true; }); return { hits: took(), lost: r2(100 - run.health), moved: r2((player.position.x - x) * d.x + (player.position.z - z) * d.z) }; };
    r.on = go(p.x, p.z); let up = null; for (let v = 0.1; v < 2 && !up; v += 0.05) { const x = p.x + d.x * v, z = p.z + d.z * v; if (land.at(x, z) > LONG.high + 0.015 && land.slope(x, z) < 0.6) up = [x, z]; } r.up = up && go(...up);
    const leads = [0.4, 0.35, 0.3, 0.25, 0.2, 0.15, 0.1, 0.05, 0].filter((v) => !go(p.x, p.z, v).hits);
    G().enemies.clear(); stand(p.x + d.x * 1.5, p.z + d.z * 1.5); const e = bugAt(p.x, p.z), was = e.pos.clone(); wash(p, 0.5); step(110); const bug = { lost: 1000 - e.hp, moved: r2(flat(e.pos, was)) }; done();
    return ok(r.on.hits === 1 && r.on.lost > 0 && r.on.moved > 0.15 && r.up && !r.up.hits && leads.length >= 3 && bug.lost === WAVE.bug && bug.lost > r.on.lost && bug.moved > 0.12, { ...r, leads, bug });
  },
});

story('coast/hazards-keep-off-the-trails', {
  about: 'On eight coasts the long wave at its highest reaches no trail, nor the start, nor a high ground; no slip runs out over one; and no sinking sand lies on one. Each of the eight has a face that slips (about one coast in twenty has none) and three to five patches of sinking sand.',
  coast: true,
  setup() { begin(); },
  play() {
    const maps = Array.from({ length: 8 }, (_, i) => {
      const L = makeCoast(i + 1), S = new Swell(L), road = [...L.roads, L.wayIn].flat(), home = [L.home.sx * 2.78, L.home.sz * 2.78], tops = L.tops.flatMap((t) => Array.from({ length: 12 }, (_, k) => [t.x + Math.cos(k / 2) * 0.2, t.z + Math.sin(k / 2) * 0.2])), seen = { wave: 0, slip: 0, sink: 0 }, F = faces(L, [...L.roads, L.wayIn], { x: home[0], z: home[1] });
      for (let t = -4; t < LONG.ends; t += 0.25) { S.set(3, t, 1); for (const [x, z] of [...road.filter(([x, z]) => Math.hypot(x, z) > 0.85), home, ...tops]) if (S.longShare(x, z) > 0.02 && t > S.longTime(x, z) - 0.2) seen.wave += S.level(x, z) - L.at(x, z) > 0.012; }
      const runs = F.flat().flatMap((l) => [0, 0.25, 0.5, 0.75, 1].map((v) => [l.x + l.dx * l.run * v, l.z + l.dz * l.run * v]));
      for (const [x, z] of road) { seen.slip += runs.some((q) => Math.hypot(q[0] - x, q[1] - z) < 0.12); seen.sink += L.sinks.some((s) => Math.hypot(s.x - x, s.z - z) < s.r * 1.2 + 0.1); }
      seen.slip += runs.filter((q) => Math.hypot(q[0] - home[0], q[1] - home[1]) < 0.5 || L.tops.some((t) => t.out(...q) < 0)).length; seen.sink += L.sinks.filter((s) => Math.hypot(s.x - home[0], s.z - home[1]) < 0.5 + s.r).length;
      return { ...seen, faces: F.length, sinks: L.sinks.length };
    });
    return ok(maps.every((m) => !m.wave && !m.slip && !m.sink && m.faces > 0 && m.sinks >= 3 && m.sinks <= 5), { maps });
  },
});

story('coast/slip-hums-then-lets-go', {
  about: 'Weight on a dune\'s crest makes it hum for as long as its table says, and only then does the face let go. A bug under it is hurt and carried down; so is a jelly that stands on the face; one that stepped back up the wind\'s side is not. The same face rests before it goes again.',
  coast: true,
  setup() { begin({ hurt: true }); },
  play() {
    const { player, run } = G(), { slip } = part(), hurt = record('damage_taken'), away = record('coast_sound'), { l } = crest(), back = [l.x - l.dx * 0.3, l.z - l.dz * 0.3], r = {}, live = () => slip.slots.find((s) => s.t >= 0);
    stand(...back); const e = bugAt(...below(l, 0.45)), was = e.pos.clone(); stand(l.x, l.z); let hum = 1 / 30, early = 0; step(120, (i) => { if (i === 45) stand(...back); if (kinds(away).includes('dune-slips')) return true; hum += (i === 45 ? 3 : 1) / 60; early = hurt.length; }); step(110);
    r.hum = r2(hum); r.bug = { lost: 1000 - e.hp, down: r2((e.pos.x - was.x) * l.dx + (e.pos.z - was.z) * l.dz) }; r.stepped = mine(hurt).map((h) => h.source);
    stand(l.x, l.z); step(30); r.rests = kinds(away).filter((k) => k === 'dune-hum').length === 1; G().enemies.clear(); stand(...back); step(60 * SLIP.rest, () => !live()); hurt.length = 0; run.health = 100;
    stand(l.x, l.z); step(3); r.again = kinds(away).filter((k) => k === 'dune-hum').length === 2; stand(...below(l, 0.4)); const from = player.position.clone(); step(60 * (SLIP.hum + SLIP.runs)); r.jelly = { hits: mine(hurt).filter((h) => h.source === 'sand-slide').length, lost: r2(100 - run.health), down: r2((player.position.x - from.x) * l.dx + (player.position.z - from.z) * l.dz) }; done();
    return ok(Math.abs(hum - SLIP.hum) < 0.1 && !early && r.bug.lost === SLIP.bug && r.bug.down > 0.1 && !r.stepped.length && r.rests && r.again && r.jelly.hits === 1 && r.jelly.lost > 0 && r.jelly.lost < SLIP.bug && r.jelly.down > 0.1, r);
  },
});

story('coast/sinking-sand-takes-your-feet', {
  about: 'Sinking sand slows the jelly more the longer it stays, and hurts only once it is deep, once a second. A jump gets it out, and it starts again from the top. The jelly\'s body stands lower in it and is up again after.',
  coast: true,
  setup() { begin({ hurt: true }); },
  play() {
    const { player, run, input } = G(), { sinks } = part(), s = coast().land.sinks[0], hurt = record('damage_taken'), slow = record('status_applied'), away = record('coast_sound'), pull = () => mine(slow).filter((q) => q.status === 'slow').at(-1)?.strength ?? 0, low = () => { G().GAME.render(); return r2(player.position.y - player.mesh.position.y); };
    const pains = () => mine(hurt).filter((h) => h.source === 'sinking-sand').length; run.health = 100; stand(s.x, s.z); step(12); const first = pull(), free = SINK.deep * SINK.takes; step(Math.round((free - 0.5) * 60)); const early = pains(); let when = 0; step(60 * 4, () => { when += 1 / 60; return pains() === 1; }); step(125); const deep = { pull: r2(pull()), hits: pains(), low: low(), lost: r2(100 - run.health) };
    input.jumpQueued = true; step(12); const out = { depth: sinks.depth, low: low() }, sounds = kinds(away).filter((k) => k.startsWith('sand-')); step(90); const again = r2(sinks.depth); done();
    return ok(first < SINK.slow[0] + 0.1 && !early && deep.pull > 0.8 && deep.hits === 3 && deep.lost === 3 * SINK.hurt && deep.low > 0.03 && out.depth === 0 && Math.abs(out.low) < 0.005 && again < 0.65 && sounds.join() === 'sand-takes-foot,sand-lets-go', { first: r2(first), early, when: r2(when), deep, out, again, sounds });
  },
});

story('coast/sinking-sand-swallows-bugs', {
  about: 'A bug that walks into sinking sand is held where it is, goes down and is gone, and is worth its XP. One that flies is not held, nor one beside it; one knocked out of it stands on the sand again.',
  coast: true,
  setup() { begin(); },
  play() {
    const { land } = coast(), s = land.sinks[0], dead = record('enemy_killed'), held = record('status_applied'), far = [s.x - Math.sign(s.x) * 0.9, s.z]; stand(...far); const e = bugAt(s.x, s.z), by = bugAt(s.x, s.z + s.r * 1.5), fly = spawn('butterfly', V(s.x, land.at(s.x, s.z) + 0.15, s.z), { still: true, hp: 1000 }), y = e.mesh.position.y, at = e.pos.clone();
    step(Math.round(SINK.bug * 30)); const half = { down: r2(y - e.mesh.position.y), moved: r2(flat(e.pos, at)), dead: e.dead }; step(Math.round(SINK.bug * 30) + 20); const gone = dead.filter((d) => d.targetId === e.id || d.id === e.id || d.enemy === e).length || e.dead, trapped = new Set(held.filter((h) => h.status === 'trap').map((h) => h.targetId));
    const others = by.dead || fly.dead, f = bugAt(s.x, s.z); step(60); const sunk = f.mesh.position.y; f.pos.set(s.x, land.at(s.x, s.z + s.r * 1.6), s.z + s.r * 1.6); step(5); const up = f.mesh.position.y > sunk && !f.dead; done();
    return ok(half.down > 0.005 && half.moved < 0.03 && !half.dead && gone && !others && trapped.has(e.id) && !trapped.has(by.id) && !trapped.has(fly.id) && up, { half, gone: !!gone, trapped: trapped.size, up, others });
  },
});

story('coast/hazards-can-be-held-back', {
  about: 'Held back (as in stories about other things) no wave comes, no crest hums and no sand takes hold. Let go, the first long wave comes at the time in its table; a new night sends one on its way back to the sea and starts that wait again; and all of them are over when the Boss comes up.',
  coast: true,
  setup() { begin(); },
  play() {
    const { run } = G(), P = part(), away = record('coast_sound'), { l } = crest(), s = coast().land.sinks[0], busy = () => P.wave.running || P.slip.slots.some((q) => q.t >= 0) || P.sinks.depth > 0, haz = () => kinds(away).filter((k) => /sea-draws|long|dune|sand-/.test(k)).length;
    P.hold(true); for (let i = 0; i < 300; i++) P.tick(run, 0.5); stand(l.x, l.z); step(60); stand(s.x, s.z); step(60); const held = !busy() && !haz(); P.hold(false);
    stand(...(() => { const w = coast().land.wayIn; return w[w.length >> 1]; })()); let first = 0; while (!P.wave.running && first < 100) { P.tick(run, 0.25); first += 0.25; } const next = P.wave.wait;
    P.slip.start(crest().face, crest().i); const on = busy(); coast().sleep(); const reset = !busy() && P.wave.wait === WAVE.first && !P.wave.mesh.visible && !P.slip.mesh.visible;
    P.wave.start(); P.slip.start(crest().face, crest().i); const phase = run.phase; run.phase = 'boss'; P.tick(run, 0.1); const over = !busy(); run.phase = phase; done();
    return ok(held && Math.abs(first - WAVE.first) < 0.6 && next >= WAVE.every[0] - 1 && next <= WAVE.every[1] && on && reset && over, { held, first, next: r2(next), on, reset, over });
  },
});

story('coast/hazards-shake-nothing-when-calm', {
  about: 'With Reduce effects on, neither the long wave nor a dune letting go shakes the picture; without it both do, a little.',
  coast: true,
  setup() { begin(); },
  play() {
    const was = juice.calm, p = beach(), { l } = crest(), look = (calm) => { juice.calm = calm; let most = 0; const see = () => { most = Math.max(most, juice.trauma ?? juice.shakeT ?? 0); }; part().sleep(); part().wave.wait = 999; stand(p.x, p.z); wash(p, 0.2); step(30, see); const wave = most; most = 0; part().sleep(); part().wave.wait = 999; stand(l.x, l.z); step(90, see); return [r2(wave), r2(most)]; };
    const loud = look(false), calm = look(true); juice.calm = was; done();
    return ok(loud.every((v) => v > 0) && calm.every((v) => v === 0), { loud, calm });
  },
});

story('coast/hazards-cost-little', {
  about: 'The three of them together, with every dune that can go going at once, are at most 6 draws and 6,000 triangles, all built before play; a wave and a slip build nothing new.',
  coast: true,
  setup() { begin(); },
  play() {
    const P = part(), meshes = [P.wave.mesh, P.slip.mesh, P.slip.haze], tris = meshes.reduce((n, m) => n + m.geometry.index.count / 3 * (m.geometry.instanceCount ?? 1), 0), idle = meshes.filter((m) => m.visible).length, p = beach(); stand(p.x, p.z); G().GAME.render(); const { info } = G().APT.renderer;
    P.wave.start(); for (const f of P.slip.faces) P.slip.start(f, f.length >> 1); P.slip.show(); G().GAME.render(); const programs = info.programs.length, geometries = info.memory.geometries; step(120); G().GAME.render(); const again = [info.programs.length - programs, info.memory.geometries - geometries], busy = meshes.filter((m) => m.visible).length;
    done();
    return ok(!idle && busy === 3 && busy <= 6 && tris <= 6000 && again[0] === 0, { tris, idle, busy, again });
  },
});
