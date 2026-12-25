// Stories: the Paleshore's thin salt (src/shore-thin.js), on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, hitJelly, ok, record, sim, spawn, step, story, tp } from './kit.js';
import { bus } from '../events.js';
import { shut } from './shore.js';
import { makeShore } from '../shore-land.js';
import { THIN } from '../shore-thin.js';

const shore = () => G().APT.jungle, part = () => shore().parts.find((p) => p.thins), thins = () => part().thins;
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };
const open = () => { const r = shore().land.roads[0]; stand(...r[Math.floor(r.length * 0.42)]); };      // out on the pan, on a road: nothing thin near
const quiet = (opts = {}) => fresh({ bubbles: false, lash: false, elites: false, ...opts });
const heard = (log, what) => log.filter((s) => s.what === what);
const done = () => { G().enemies.clear(); shore().sleep(); G().GAME.render(); };
const onto = (s, dx = 0, dz = 0) => { tp(s.x + dx, s.top + 0.01, s.z + dz, 0); step(2); };

story('shore/standing-still-grows-nothing', {
  about: 'Standing still on the Paleshore for 6 s changes nothing: a hit does all it did, the jelly is as quick, and a bug that waited as long is as quick to be hurt.',
  shore: true,
  setup() { quiet({ hurt: true }); },
  play() {
    const { run, player, input } = G(), r = shore().land.roads[0], a = r[Math.floor(r.length * 0.3)], b = r[Math.floor(r.length * 0.6)], yaw = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI;
    const lose = () => { const was = run.health; hitJelly(4); step(1); return was - run.health; }, pace = () => { sim(0.6, ['KeyW']); let v = 0; input.keys = new Set(['KeyW']); step(30, () => { v += player.speed / 30; }); input.keys = new Set(); return v; };
    stand(a[0], a[1], yaw); const free = pace(); stand(a[0], a[1], yaw); const p = player.position, e = spawn('roach', V(p.x + 0.4, shore().land.at(p.x + 0.4, p.z) + 0.005, p.z), { still: true, hp: 100 });
    const first = lose(); step(60 * 6); const later = lose(); bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'story' }); const took = 100 - e.hp; G().enemies.clear(); const after = pace(); done();
    return ok(first > 0 && first === later && took === 10 && Math.abs(after / free - 1) < 0.05, { first, later, took, free, after });
  },
});

story('shore/thin-salt-carries-the-quick', {
  about: 'Thin salt carries a jelly that crosses it at a run. Under one that stands on it, it ticks as it cracks and breaks in about a second: the jelly drops in to the knees, unhurt.',
  shore: true,
  setup() { quiet({ hurt: true }); },
  play() {
    const { player, run } = G(), log = record('shore_sound'), hurt = record('damage_taken'), s = [...thins().list].sort((a, b) => b.r - a.r)[0]; let most = 0;
    // over the middle of the biggest, at full speed
    const yaw = Math.atan2(-s.x, -s.z), away = s.r + 0.16; tp(s.x - Math.sin(yaw) * away, shore().land.at(s.x - Math.sin(yaw) * away, s.z - Math.cos(yaw) * away) + 0.01, s.z - Math.cos(yaw) * away, yaw + Math.PI); step(2);
    G().input.keys = new Set(['KeyW']); let low = 9, inside = 0; step(60 * 2.5, () => { if (thins().holds(s, player.position)) { inside++; low = Math.min(low, player.position.y - s.top); } most = Math.max(most, s.load); return inside > 5 && !thins().holds(s, player.position); }); G().input.keys = new Set();
    const crossed = s.whole && inside > 10 && low > -0.01;
    thins().sleep(); onto(s); const hp = run.health, from = log.length, took = step(60 * 3, () => !s.whole) / 60, cracks = heard(log.slice(from), 'thin-crack').length; step(40);
    const sunk = s.top - player.position.y, broke = heard(log, 'thin-break').length; done();
    return ok(crossed && took > 0.6 && took < 1.4 && cracks >= 3 && broke === 1 && sunk > 0.02 && run.health === hp && !hurt.length, { crossed, inside, low, most, took, cracks, broke, sunk, hurt: hurt.length });
  },
});

story('shore/thin-salt-breaks-under-bugs', {
  about: 'Thin salt breaks under a bug that is on it, sooner under a heavy one; the bug falls in, and takes no damage from it. Bugs walk on it as on the ground till then.',
  shore: true,
  setup() { quiet(); },
  play() {
    const s = [...thins().list].sort((a, b) => b.r - a.r)[0]; tp(s.x + s.r + 0.5, 0.5, s.z, 0); step(2);
    const under = (type) => { thins().sleep(); step(2); const e = spawn(type, V(s.x, s.top + 0.02, s.z), { still: true, hp: 100 }); step(12); const high = e.pos.y - s.top, took = step(60 * 5, () => !s.whole) / 60; step(40); const r = { took: +took.toFixed(2), high: +high.toFixed(3), sunk: +(s.top - e.pos.y).toFixed(3), hp: e.hp }; G().enemies.clear(); return r; };
    const roach = under('roach'), beetle = under('beetle'); done();
    return ok([roach, beetle].every((q) => Math.abs(q.high) < 0.012 && q.sunk > 0.015 && q.hp === 100) && beetle.took < roach.took && roach.took < 1.6, { roach, beetle });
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

story('shore/thin-salt-costs-little', {
  about: 'The thin salt is 1 draw and under 8,000 triangles, however many skins of it there are.',
  shore: true,
  setup() { quiet(); },
  play() {
    const { APT, GAME } = G(), info = APT.renderer.info, T = thins(), count = () => { GAME.render(); return info.render.calls; }; open();
    const all = count(); T.mesh.visible = false; const none = count(); T.mesh.visible = true; const tris = T.mesh.geometry.attributes.position.count / 3; done();
    return ok(all - none <= 1 && tris < 8000, { draws: all - none, tris });
  },
});
