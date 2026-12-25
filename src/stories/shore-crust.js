// Stories: the Paleshore's crust and its thin salt (src/shore-crust.js), on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, hitJelly, ok, record, sim, spawn, step, story, tp } from './kit.js';
import { bus } from '../events.js';
import { seededRandom } from '../story-random.mjs';
import { corruption } from '../vfx.js';
import { shut } from './shore.js';
import { makeShore } from '../shore-land.js';
import { CRUST, THIN } from '../shore-crust.js';
import { TIDE } from '../shore-tide.js';

const shore = () => G().APT.jungle, part = () => shore().parts.find((p) => p.crust), crust = () => part().crust, thins = () => part().thins, tide = () => part().tide;
const still = () => { shore().t = 24 * 30 + 4; shore().uniforms.uT.value = shore().t; tide().clear(); };      // 23 s till the next swell
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };
const open = () => { const r = shore().land.roads[0]; stand(...r[Math.floor(r.length * 0.42)]); };      // out on the pan, on a road: nothing thin near
const quiet = (opts = {}) => fresh({ bubbles: false, lash: false, elites: false, ...opts });
const heard = (log, what) => log.filter((s) => s.what === what);
const grow = () => step(60 * (CRUST.whole + 1), () => crust().whole);
const done = () => { G().enemies.clear(); shore().sleep(); G().GAME.render(); };
const onto = (s, dx = 0, dz = 0) => { tp(s.x + dx, s.top + 0.01, s.z + dz, 0); step(2); };

story('shore/crust-grows-on-the-still', {
  about: 'On the Paleshore, a jelly that stands still sees salt from 1.5 s and has a whole crust at 4 s, with one tick and no harm. Turning, and a drift of 2 cm, still count as standing. Moving about, it never grows one.',
  shore: true,
  setup() { quiet({ hurt: true }); },
  play() {
    const { tpc, player } = G(), log = record('shore_sound'), hurt = record('damage_taken'), C = crust(); open();
    step(60); const early = C.mesh.visible;
    tpc.yaw += 2; step(60); const seen = C.mesh.visible && !C.whole;
    player.position.x += 0.02; step(54); const before = C.whole;
    const took = 2 + 0.9 + grow() / 60, on = heard(log, 'crust-on').length;
    C.clear(); let ever = false; G().input.keys = new Set(['KeyW']); step(60 * 5, (i) => { if (i % 50 === 0) tpc.yaw += 1.6; ever ||= C.whole || C.mesh.visible; }); G().input.keys = new Set();
    done();
    return ok(!early && seen && !before && Math.abs(took - CRUST.whole) < 0.15 && on === 1 && !hurt.length && !ever, { early, seen, before, took, on, hurt: hurt.length, ever });
  },
});

story('shore/crust-softens-one-hit', {
  about: 'A whole crust takes half of the next hit and breaks with a hard crack; the hit after that does all it does.',
  shore: true,
  setup() { quiet({ hurt: true }); },
  play() {
    const { run } = G(), log = record('shore_sound'), C = crust(); open(); grow();
    const lose = () => { const was = run.health; hitJelly(4); step(1); return was - run.health; };
    const first = lose(), off = heard(log, 'crust-off'), broken = !C.whole && C.gone >= 0; const second = lose();
    step(60 * 2); const cleared = C.gone < 0; done();
    return ok(second > 0 && Math.abs(first / second - (1 - CRUST.softer)) < 0.01 && off.length === 1 && off[0].hard === 1 && broken && cleared, { first, second, off, broken, cleared });
  },
});

story('shore/crust-slows-till-a-jump', {
  about: 'In a whole crust the jelly swims a quarter slower. A jump shakes it off (a softer crack, the jelly unhurt), and it is as quick as ever.',
  shore: true,
  setup() { quiet(); },
  play() {
    const { input, player } = G(), log = record('shore_sound'), C = crust(), r = shore().land.roads[0], a = r[Math.floor(r.length * 0.3)], b = r[Math.floor(r.length * 0.6)], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI;
    const run = () => { sim(0.6, ['KeyW']); let v = 0; input.keys = new Set(['KeyW']); step(30, () => { v += player.speed / 30; }); input.keys = new Set(); return v; };
    stand(a[0], a[1], yaw); const free = run();
    stand(a[0], a[1], yaw); grow(); const slow = run(), kept = C.whole;
    input.jumpQueued = true; step(12); const shed = !C.whole, off = heard(log, 'crust-off'); step(60);
    stand(a[0], a[1], yaw); const again = run(); done();
    return ok(Math.abs(slow / free - (1 - CRUST.slower)) < 0.05 && kept && shed && off.length === 1 && off[0].hard < 1 && Math.abs(again / free - 1) < 0.05, { free, slow, again, kept, shed, off });
  },
});

story('shore/crust-waits-for-menus-and-goes-with-the-night', {
  about: 'Time in a menu is not standing still. Dying, and a new night, leave no salt on the jelly.',
  shore: true,
  setup() { quiet({ hurt: true, levels: true }); },
  play() {
    const { run, menus } = G(), C = crust(), clean = () => !C.whole && !C.t && !C.mesh.visible; open(); step(90);
    const was = C.t, cover = document.getElementById('g-over'); run.levelUp(); const shut = !!menus.open; step(60 * 5); const cards = C.t - was; menus.close(); step(2); cover.hidden = false; step(60 * 5); cover.hidden = true; const held = cards < 0.05 && C.t - was < 0.1;
    grow(); const phase = run.phase; run.phase = 'dead'; step(30); const dead = clean(); run.phase = phase;
    open(); grow(); const whole = C.whole; quiet(); step(3); const night = clean(); done();
    return ok(shut && held && dead && whole && night, { shut, was, t: C.t, held, dead, whole, night });
  },
});

story('crust/only-on-the-paleshore', {
  about: 'In the apartment standing still grows nothing: a hit after 5 s does all it does, the jelly is as quick as it was, a bug that waits is as quick and as tough, and no bug is drawn with salt.',
  setup() { quiet({ hurt: true }); },
  play() {
    const { run, player } = G(); tp(3.2, 0.05, 3.0, 0); const e = spawn('roach', V(3.2, 0.02, 3.5), { still: true, hp: 100 }), log = record('shore_sound'), cracked = record('crust_cracked');
    const lose = () => { const was = run.health; hitJelly(4); step(1); return was - run.health; }, first = lose(); step(60 * 5); const later = lose();
    bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'story' }); const took = 100 - e.hp, slow = run.slowT > 0;
    G().enemies.clear();
    return ok(first > 0 && first === later && took === 10 && !e.crust && !e.salt && !slow && !log.length && !cracked.length && corruption.salt === null && !run.stage.soften, { first, later, took, crust: e.crust ?? null, slow, sounds: log.length, speed: player.speed });
  },
});

story('shore/crust-on-bugs', {
  about: 'A bug that waits 4 s crusts over: 40% slower, and the next hit does half as much again and cracks it off, once. One in the air does not, nor does an elite bug; and all of it shows in the shade it is drawn with.',
  shore: true,
  setup() { quiet(); },
  play() {
    const { player } = G(), log = record('shore_sound'), cracked = record('crust_cracked'); open(); const p = player.position, at = (dx, dz) => V(p.x + dx, shore().land.at(p.x + dx, p.z + dz) + 0.005, p.z + dz);
    const a = spawn('roach', at(0.4, 0), { still: true, hp: 100 }), b = spawn('roach', at(-0.4, 0), { still: true, hp: 100 }), fly = spawn('mosquito', at(0, 0.4), { still: true, hp: 100 }); b.elite = true;
    const salt = (e) => (e.model.value.tint.g * 256) % 1; step(60 * 3.6); const soon = !!a.crust; step(50);
    const crusted = !!a.crust, shown = salt(a), others = !b.crust && !fly.crust && salt(b) < 0.1;
    const hit = (e) => { const was = e.hp; bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'story' }); return was - e.hp; };
    const first = hit(a), second = hit(a), off = heard(log, 'crust-off'); step(20); const bare = salt(a);
    // how fast one goes with a crust on, and without: two alike each time, with the same luck, so that nothing else tells them apart
    const luck = Math.random, pace = (k, salted) => { Math.random = seededRandom(k + 1); const c = spawn('roach', at(0.8, 0), { hp: 100 }); step(20); if (salted) crust().crusted(c); step(12); const x = c.pos.x, z = c.pos.z; step(12); const d = Math.hypot(c.pos.x - x, c.pos.z - z); G().run.enemies.clear(); return d; };
    let free = 0, slow = 0; try { for (let k = 0; k < 6; k++) { free += pace(k, false); slow += pace(k, true); } } finally { Math.random = luck; }
    done();
    return ok(!soon && crusted && shown > 0.8 && others && Math.abs(first / second - (1 + CRUST.bug.more)) < 0.01 && cracked.length === 1 && off.length === 1 && bare < 0.1 && slow > 0 && slow < free * 0.8, { soon, crusted, shown, others, first, second, cracked: cracked.length, bare, free, slow });
  },
});

story('shore/thin-salt-carries-the-careful', {
  about: 'Thin salt carries a jelly that swims on to it or stands there, for as long as it likes. Coming down on it from a jump breaks it: a sting, once, and slow going until it is out of the brine.',
  shore: true,
  setup() { quiet({ hurt: true }); },
  play() {
    const { player, input, run } = G(), log = record('shore_sound'), hurt = record('damage_taken'), slow = record('status_applied'), s = [...thins().list].sort((a, b) => b.r - a.r)[0]; still(); tp(s.x + s.r * 1.6, s.top + 0.02, s.z, Math.PI / 2); step(5);
    const over = thins().holds(s, player.position); onto(s); step(60 * 5);
    const held = { whole: s.whole, low: player.position.y - s.top, creaks: heard(log, 'thin-crack').length, hits: hurt.filter((d) => d.source === 'thin-salt').length }; G().enemies.clear(); hurt.length = 0; run.health = 100; input.jumpQueued = true; step(90);
    const mine = hurt.filter((d) => d.targetId === 'player'), slowed = slow.some((d) => d.targetId === 'player' && d.status === 'slow'), deep = s.top - player.position.y, whole = s.whole; onto(s, s.r * 2); step(20); slow.length = 0; step(20); const free = !slow.some((d) => d.targetId === 'player'); done();
    return ok(!over && held.whole && Math.abs(held.low) < 0.02 && held.creaks > 0 && !held.hits && !whole && mine.length === 1 && mine[0].source === 'thin-salt' && slowed && deep > 0.01 && free, { over, held, whole, hits: mine.length, slowed, deep, free });
  },
});

story('shore/thin-salt-drops-the-heavy', {
  about: 'A heavy bug falls through thin salt by itself and wades there, slow; a light one crosses it.',
  shore: true,
  setup() { quiet(); },
  play() {
    const slow = record('status_applied'), s = [...thins().list].sort((a, b) => b.r - a.r)[0], r = {}; still(); tp(s.x + 1, 0.5, s.z, 0);
    for (const type of ['spider', 'beetle']) { G().enemies.clear(); thins().sleep(); slow.length = 0; step(2); const e = spawn(type, V(s.x, s.top + 0.02, s.z), { still: true, hp: 1000 }); step(40); r[type] = { whole: s.whole, wades: slow.some((d) => d.targetId === e.id && d.status === 'wade') }; } done();
    return ok(r.spider.whole && !r.spider.wades && !r.beetle.whole && r.beetle.wades, r);
  },
});

story('shore/tide-runs-out-from-the-hill', {
  about: 'Every second breath of the hill a swell runs out under the salt, about 5 s to the edge. Each patch it comes to bulges for a second and bursts, the nearest to the hill first, each once; in 24 s they are whole again. It lights the cracks, and is gone at the edge.',
  shore: true,
  setup() { quiet(); },
  play() {
    const T = tide(), log = [], { run } = G(); open(); still(); const away = record('shore_sound'), list = [...thins().list].sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)), swells = [];
    T.uT.value = TIDE.at + TIDE.every * 40 - 0.05; shore().t = T.uT.value; T.was = T.turn; let lit = 0, took = 0; const was = new Set();
    for (let i = 0; i < 60 * 12; i++) { step(1); lit = Math.max(lit, T.uSwell.value.y); if (T.front >= 0) took += 1 / 60; for (const s of list) if (!s.whole && !was.has(s)) { was.add(s); log.push([Math.hypot(s.x, s.z), took]); } }
    const right = log.every(([d, t]) => Math.abs(t - ((d - TIDE.from) / TIDE.pace + TIDE.bulge)) < 0.12), rises = heard(away, 'tide-rise').length, bursts = heard(away, 'tide-burst').length, off = T.front < 0 && T.uSwell.value.y === 0 && !T.columns.length;
    for (let i = 0; i < 170; i++) part().tick(run, 0.1); const back = list.every((s) => s.whole); done();
    return ok(list.length > 3 && log.length === list.length && right && rises === list.length && bursts === list.length && lit === 1 && off && back, { patches: list.length, burst: log.length, right, rises, bursts, lit, off, back, log: log.slice(0, 4) });
  },
});

story('shore/tide-throws-whoever-is-there', {
  about: 'The tide bursting up takes a jelly on the patch, or jumping over it, for its Health once and throws it higher than a full jump; bugs on it are hurt more and thrown too. A jelly or a bug beside the patch is left alone.',
  shore: true,
  setup() { quiet({ hurt: true }); },
  play() {
    const { player, run } = G(), s = [...thins().list].sort((a, b) => b.r - a.r)[0], hurt = record('damage_taken'), r = {}; still();
    const mine = () => hurt.filter((d) => d.source === 'tide' && d.targetId === 'player').length;
    const go = (name, dx, up) => { thins().sleep(); tide().clear(); hurt.length = 0; run.health = 100; step(60); tp(s.x + dx, s.top + 0.01 + up, s.z, 0); player.velocity.set(0, 0, 0); step(up ? 1 : 3); const hp = run.health; tide().burst(s, run); let top = 0; step(80, () => { top = Math.max(top, player.position.y - s.top); }); r[name] = { hits: mine(), lost: +(hp - run.health).toFixed(2), top: +top.toFixed(2) }; };
    go('on', 0.03, 0); go('over', 0.03, 0.18); go('beside', s.r * 1.4 + 0.12, 0);
    thins().sleep(); tide().clear(); tp(s.x + 1, 0.5, s.z, 0); step(2); const a = spawn('roach', V(s.x, s.top + 0.01, s.z), { still: true, hp: 100 }), b = spawn('roach', V(s.x + s.r * 1.4 + 0.12, shore().land.at(s.x + s.r * 1.4 + 0.12, s.z) + 0.01, s.z), { still: true, hp: 100 }); step(5); tide().burst(s, run); let high = 0; step(50, () => { high = Math.max(high, a.pos.y - s.top); }); const bugs = { on: 100 - a.hp, beside: 100 - b.hp, high }; done();
    return ok(r.on.hits === 1 && r.on.lost > 0 && r.on.top > 0.3 && r.over.hits === 1 && r.over.lost > 0 && !r.beside.hits && r.beside.top < 0.05 && bugs.on === TIDE.bug && bugs.on > r.on.lost && !bugs.beside && high > 0.15, { ...r, bugs });
  },
});

story('shore/tide-forgives-one-landing', {
  about: 'Thrown by the tide onto another thin patch, the jelly does not break it; the next landing there does. A new run forgets the throw: its first landing breaks the salt.',
  shore: true,
  setup() { quiet({ hurt: true }); },
  play() {
    const { player, run } = G(), [s, other] = [...thins().list].sort((a, b) => b.r - a.r), r = {}; still();
    const drop = () => { tp(other.x, other.top + 0.01, other.z, 0); player.position.y = other.top + 0.15; player.velocity.set(0, 0, 0); step(40); return other.whole; };
    const thrown = () => { shore().sleep(); step(60); tp(s.x + 0.03, s.top + 0.01, s.z, 0); player.velocity.set(0, 0, 0); step(3); tide().burst(s, run); step(12); return player.position.y - s.top > 0.1; };
    r.up = thrown(); r.forgiven = drop(); r.next = drop(); r.again = thrown(); shore().sleep(); r.newRun = drop(); done();
    return ok(r.up && r.forgiven && !r.next && r.again && !r.newRun, r);
  },
});

story('shore/tide-is-drawn', {
  about: 'The column of water is one draw while it stands and none after, its shader builds on the graphics card, and every patch on the shore can have one at once.',
  shore: true,
  setup() { quiet(); },
  play() {
    const { APT, GAME, run } = G(), T = tide(); open(); still(); GAME.render(); const none = T.mesh.geometry.instanceCount;
    for (const s of thins().list) T.burst(s, run); step(8); GAME.render(); const up = T.mesh.geometry.instanceCount, built = APT.renderer.info.programs.filter((p) => p.name === 'shore tide'), broken = built.map((p) => p.diagnostics?.fragmentShader.log || p.diagnostics?.programLog).filter(Boolean);
    step(60 * (TIDE.gone + 0.2)); GAME.render(); const after = T.mesh.geometry.instanceCount; done();
    return ok(!none && up === thins().list.length && built.length > 0 && !broken.length && !after, { none, up, built: built.length, broken, after });
  },
});

story('shore/tide-stops', {
  about: 'Where a river has been let go the thin salt melts away with no burst, and the swell passes. Once the Boss is up there is no tide at all.',
  shore: true,
  setup() { quiet({ hurt: true }); },
  play() {
    const { run } = G(), T = tide(), log = record('shore_sound'); open(); still(); for (let i = 0; i < 3; i++) shore().wake(i, 1); step(3); const asleep = thins().list.every((s) => !s.whole); T.start(); step(60 * 8); const awake = heard(log, 'tide-burst').length;
    shore().sleep(); step(2); const whole = thins().list.every((s) => s.whole), phase = run.phase; T.start(); T.front = 1.5; part().tick(run, 0.02); run.phase = 'boss'; part().tick(run, 0.02); const boss = T.front < 0 && thins().list.every((s) => !s.load); run.phase = phase; done();
    return ok(asleep && !awake && whole && boss, { asleep, awake, whole, boss });
  },
});

story('shore/thin-salt-grows-back-asleep', {
  about: 'Broken, thin salt grows back over in about 20 s while the shore sleeps, but not over anyone standing in it. Where the river has come it never does.',
  shore: true,
  setup() { quiet(); },
  play() {
    const s = thins().list[0], T = thins(), { run } = G(); open(); still();
    const smash = () => { T.break(s, run, V(s.x, s.top, s.z)); }, wait = (secs) => { for (let i = 0; i < secs * 10; i++) part().tick(run, 0.1); };      // (its part alone: 20 s of the whole game is slow)
    step(2); smash(); wait(THIN.back * 0.6); const part_ = s.back > 0.2 && !s.whole; wait(THIN.back * 0.45); const back = s.whole && s.solid.visible;
    smash(); tp(s.x, shore().land.at(s.x, s.z) + 0.01, s.z, 0); step(2); wait(THIN.back * 1.2); const kept = !s.whole; open();
    s.back = 0.5; for (let i = 0; i < 3; i++) shore().wake(i, 1); wait(THIN.back * 1.5); const gone = !s.whole && s.back < 0; done(); step(2);
    return ok(part_ && back && kept && gone && s.whole, { part_, back, kept, gone, healed: s.whole });
  },
});

story('shore/thin-salt-lies-out-of-the-way', {
  about: 'On other shores too: 5 to 9 thin places, 25 to 45 cm across, off the roads, the start, the high grounds, the channels, the springs, the pools and the four places; and with their pockets dug, every spot can still be got to and got away from.',
  shore: true,
  setup() { quiet(); },
  play() {
    const bad = [], many = [];
    for (const seed of [7, 11, 12, 13, 50, 53]) {      // (50 and 53 once had one on the Saltwright's ground)
      const L = makeShore(seed), closed = shut(L.H) + shut(L.H, true);
      if (L.thins.some((p) => L.springs.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r) || L.soft(p.x, p.z) > 0.2)) bad.push([seed, 'in a spring or a place']);
      many.push(L.thins.length); if (L.thins.length < 5 || L.thins.length > 9) bad.push([seed, 'count', L.thins.length]);
      if (closed) bad.push([seed, 'shut in', closed]);
      for (const p of L.thins) {
        const off = Math.min(...L.roads.flatMap((r) => r.map(([x, z]) => Math.hypot(x - p.x, z - p.z)))) - p.r, home = Math.hypot(p.x - L.home.sx * 2.78, p.z - L.home.sz * 2.78);
        if (L.channels.some((c) => c.line.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.half + p.r)) || L.sinks.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r)) bad.push([seed, 'in a channel or a pool', p.x, p.z]);
        if (p.r < 0.12 || p.r > 0.23 || off < 0.2 || home < 1 || L.tops.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 0.9)) bad.push([seed, p.x, p.z, p.r, off, home]);
        if (p.y - L.at(p.x, p.z) < 0.02) bad.push([seed, 'no pocket', p.x, p.z]);
      }
    }
    return ok(!bad.length, { many, bad: bad.slice(0, 5) });
  },
});

story('shore/crust-costs-little', {
  about: 'The crust and the thin salt are 2 draws and under 12,000 triangles between them; no crust, 1 draw; and a crusted crowd costs not one draw more. Its shader is the one made before the night began.',
  shore: true,
  setup() { quiet(); },
  play() {
    const { APT, GAME, player } = G(), info = APT.renderer.info, made = info.programs.filter((p) => p.name === 'shore crust').length, count = () => { GAME.render(); return [info.render.calls, info.render.triangles]; }, C = crust(), T = thins(); open(); grow(); step(2);
    const all = count(); C.mesh.visible = T.mesh.visible = false; const none = count(); T.mesh.visible = true; const tris = (C.mesh.geometry.attributes.position.count + T.mesh.geometry.attributes.position.count) / 3;
    C.clear(); shore().root.visible = false; step(2); const p = player.position, bugs = Array.from({ length: 30 }, (_, i) => { const a = i / 30 * 6.28, x = p.x + Math.cos(a) * 0.6, z = p.z + Math.sin(a) * 0.6; return spawn('roach', V(x, shore().land.at(x, z) + 0.01, z), { still: true, hp: 100 }); });
    step(40); const plain = count()[0]; bugs.forEach((e) => C.crusted(e)); step(20); const salted = count()[0]; shore().root.visible = true; done();      // (the shore's own life comes and goes meanwhile, so it isn't counted)
    const now = info.programs.filter((p) => p.name === 'shore crust').length;
    return ok(all[0] - none[0] <= 2 && tris < 12000 && salted === plain && made === 1 && now === 1, { draws: all[0] - none[0], tris, plain, salted, made, now });
  },
});
