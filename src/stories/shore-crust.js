// Stories: the Paleshore's crust and its thin salt (src/shore-crust.js), on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, hitJelly, ok, record, sim, spawn, step, story, tp } from './kit.js';
import { bus } from '../events.js';
import { seededRandom } from '../story-random.mjs';
import { corruption } from '../vfx.js';
import { shut } from './shore.js';
import { makeShore } from '../shore-land.js';
import { CRUST, THIN } from '../shore-crust.js';

const shore = () => G().APT.jungle, part = () => shore().parts.find((p) => p.crust), crust = () => part().crust, thins = () => part().thins;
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

story('shore/thin-salt-carries-the-quick', {
  about: 'Thin salt carries a jelly that crosses it at a run. Under one that stands on it, it ticks as it cracks and breaks in about a second: the jelly drops in to the knees and comes out crusted, unhurt.',
  shore: true,
  setup() { quiet({ hurt: true }); },
  play() {
    const { player, run } = G(), log = record('shore_sound'), hurt = record('damage_taken'), s = [...thins().list].sort((a, b) => b.r - a.r)[0]; let most = 0;
    // over the middle of the biggest, at full speed
    const yaw = Math.atan2(-s.x, -s.z), away = s.r + 0.16; tp(s.x - Math.sin(yaw) * away, shore().land.at(s.x - Math.sin(yaw) * away, s.z - Math.cos(yaw) * away) + 0.01, s.z - Math.cos(yaw) * away, yaw + Math.PI); step(2);
    G().input.keys = new Set(['KeyW']); let low = 9, inside = 0; step(60 * 2.5, () => { if (thins().holds(s, player.position)) { inside++; low = Math.min(low, player.position.y - s.top); } most = Math.max(most, s.load); return inside > 5 && !thins().holds(s, player.position); }); G().input.keys = new Set();
    const crossed = s.whole && inside > 10 && low > -0.01;
    thins().sleep(); crust().clear(); onto(s); const hp = run.health, from = log.length, took = step(60 * 3, () => !s.whole) / 60, cracks = heard(log.slice(from), 'thin-crack').length, whole = crust().whole; step(40);
    const sunk = s.top - player.position.y, broke = heard(log, 'thin-break').length; done();
    return ok(crossed && took > 0.6 && took < 1.4 && cracks >= 3 && broke === 1 && whole && sunk > 0.02 && run.health === hp && !hurt.length, { crossed, inside, low, most, took, cracks, broke, whole, sunk, hurt: hurt.length });
  },
});

story('shore/thin-salt-breaks-under-bugs', {
  about: 'Thin salt breaks under a bug that is on it, sooner under a heavy one; the bug falls in and comes out crusted, and takes no damage from it. Bugs walk on it as on the ground till then.',
  shore: true,
  setup() { quiet(); },
  play() {
    const s = [...thins().list].sort((a, b) => b.r - a.r)[0]; tp(s.x + s.r + 0.5, 0.5, s.z, 0); step(2);
    const under = (type) => { thins().sleep(); step(2); const e = spawn(type, V(s.x, s.top + 0.02, s.z), { still: true, hp: 100 }); step(12); const high = e.pos.y - s.top, took = step(60 * 5, () => !s.whole) / 60, crusted = !!e.crust; step(40); const r = { took: +took.toFixed(2), high: +high.toFixed(3), sunk: +(s.top - e.pos.y).toFixed(3), crusted, hp: e.hp }; G().enemies.clear(); return r; };
    const roach = under('roach'), beetle = under('beetle'); done();
    return ok([roach, beetle].every((q) => Math.abs(q.high) < 0.012 && q.sunk > 0.015 && q.crusted && q.hp === 100) && beetle.took < roach.took && roach.took < 1.6, { roach, beetle });
  },
});

story('shore/thin-salt-grows-back-asleep', {
  about: 'Broken, thin salt grows back over in about 20 s while the shore sleeps, but not over anyone standing in it. Where the river has come it never does.',
  shore: true,
  setup() { quiet(); },
  play() {
    const s = thins().list[0], T = thins(), { run } = G(); open();
    const smash = () => { T.break(s, run, V(s.x, s.top, s.z)); }, wait = (secs) => { for (let i = 0; i < secs * 10; i++) part().tick(run, 0.1); };      // (its part alone: 20 s of the whole game is slow)
    step(2); smash(); wait(THIN.back * 0.6); const part_ = s.back > 0.2 && !s.whole; wait(THIN.back * 0.45); const back = s.whole && s.solid.visible;
    smash(); tp(s.x, shore().land.at(s.x, s.z) + 0.01, s.z, 0); step(2); wait(THIN.back * 1.2); const kept = !s.whole; open();
    s.back = 0.5; for (let i = 0; i < 3; i++) shore().wake(i, 1); wait(THIN.back * 1.5); const gone = !s.whole && s.back < 0; done(); step(2);
    return ok(part_ && back && kept && gone && s.whole, { part_, back, kept, gone, healed: s.whole });
  },
});

story('shore/thin-salt-lies-out-of-the-way', {
  about: 'On other shores too: 1 to 7 thin places, 25 to 45 cm across, off the roads, the start, the high grounds, the channels, the springs, the pools and the four places; and with their pockets dug, every spot can still be got to and got away from.',
  shore: true,
  setup() { quiet(); },
  play() {
    const bad = [], many = [];
    for (const seed of [7, 11, 12, 13]) {
      const L = makeShore(seed), closed = shut(L.H) + shut(L.H, true);
      if (L.thins.some((p) => L.springs.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r) || L.soft(p.x, p.z) > 0.2)) bad.push([seed, 'in a spring or a place']);
      many.push(L.thins.length); if (L.thins.length < 1 || L.thins.length > 7) bad.push([seed, 'count', L.thins.length]);
      if (closed) bad.push([seed, 'shut in', closed]);
      for (const p of L.thins) {
        const off = Math.min(...L.roads.flatMap((r) => r.map(([x, z]) => Math.hypot(x - p.x, z - p.z)))) - p.r, home = Math.hypot(p.x - L.home.sx * 2.78, p.z - L.home.sz * 2.78);
        if (L.channels.some((c) => c.line.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.half + p.r)) || L.sinks.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r)) bad.push([seed, 'in a channel or a pool', p.x, p.z]);
        if (p.r < 0.12 || p.r > 0.23 || off < 0.2 || home < 1 || L.tops.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 0.6)) bad.push([seed, p.x, p.z, p.r, off, home]);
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
