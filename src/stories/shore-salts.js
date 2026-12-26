// Stories: what the Paleshore's salt has made and keeps: the towers, the Stopped and the sleeper under the hill (src/shore-salts.js), played on shore number 7 (`shore: true`). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import * as THREE from 'three';
import { bus } from '../events.js';
import { Crawl } from '../bug-crawl.js';
import { HALF } from '../jungle-land.js';
import { makeShore } from '../shore-land.js';
import { buildSalts } from '../shore-salts.js';
import { G, fresh, ok, record, sim, step, story, stub, tp } from './kit.js';

const shore = () => G().APT.jungle, salts = () => shore().parts.find((p) => p.sleeper);
const stand = (x, z, yaw = 0) => { tp(x, shore().land.at(x, z) + 0.01, z, yaw); step(2); };
const quiet = () => fresh({ bubbles: false, lash: false, elites: false });

story('shore/salt-stands-clear', {
  about: 'Three shores from three seeds: every road, at the hill too, is open for a hand\'s breadth either side; seven towers or more and four of the Stopped stand off the roads, the river beds, the way in and the middle of the high grounds; every tower and arch has its whole foot in the ground; and the sleeper has two claws, two eyes and legs on each.',
  shore: true,
  setup: quiet,
  play() {
    stub(bus, 'on', () => () => {});      // (these shores are never played on: they listen for nothing)
    const bad = [], seen = [];
    for (const seed of [1, 3, 42]) {
      const land = makeShore(seed), { home, tops, river } = land, ways = [...land.roads, land.deepRoot], start = { x: home.sx * 2.78, z: home.sz * 2.78 };
      const S = buildSalts({ land, ways, start, seed, root: new THREE.Group(), rooted: [], uniforms: shore().uniforms, moonAt: new THREE.Vector3(0.6, 0.4, 0.5).normalize(), awakeAt: () => 0 }), over = new Crawl(land.at, S.solids, HALF);
      const off = (t, r) => Math.min(...ways.flat().map(([x, z]) => Math.hypot(x - t.x, z - t.z))) > 0.25 + r && river.every((p) => Math.hypot(p.x - t.x, p.z - t.z) > p.half + r) && Math.hypot(start.x - t.x, start.z - t.z) > 0.4 && tops.every((o) => Math.hypot(o.x - t.x, o.z - t.z) > 0.75);
      const tall = S.towers.filter((t) => t.h > 0.06), shut = ways.flat().filter(([x, z]) => [0, 1, 2, 3, 4, 5, 6, 7].some((i) => over.rise(x + Math.cos(i * 0.785) * 0.2, z + Math.sin(i * 0.785) * 0.2) > 0.02));
      const out = S.feet.filter((rim) => Array.from({ length: rim.length / 3 * 4 }, (_, k) => { const a = (k >> 2) * 3, b = (a + 3) % rim.length, t = k % 4 / 4, on = (m) => rim[a + m] + (rim[b + m] - rim[a + m]) * t; return on(1) - land.at(on(0), on(2)); }).some((up) => up > 0)).length;      // (all along its rim, between the corners too)
      if (shut.length || out || !S.feet.length || S.stopped.some((b) => !off(b, b.r)) || !tall.every((t) => off(t, t.r)) || tall.length < 7 || S.sleeper.claws.length !== 2 || S.sleeper.legs.length < 3) bad.push(seed);
      seen.push({ seed, towers: tall.length, legs: S.sleeper.legs.length, claws: S.sleeper.claws.map((c) => +c.long.toFixed(2)), shut: shut.length, feet: S.feet.length, out });
    }
    return ok(!bad.length, { bad, seen });
  },
});

story('shore/the-stopped-answer-once', {
  about: 'A jelly that comes close to one of the Stopped is answered: one hum, and one slow beat of light that goes again. Staying, or going off and straight back, wakes nothing; a good while later it answers again.',
  shore: true,
  setup: quiet,
  play() {
    const S = salts(), b = S.stopped[0], L = shore().land, away = () => stand(L.home.sx * 2.78, L.home.sz * 2.78), hum = record('shore_sound'), heard = () => hum.filter((h) => h.what === 'block-hum').length, by = () => stand(b.x + b.r + 0.12, b.z);
    away(); by(); step(80);
    const lit = S.answer[0], once = heard(); step(240);
    const gone = S.answer[0]; away(); by(); step(30);
    const still = heard(); away(); b.rest = 0.01; step(3); by();
    return ok(once === 1 && lit > 0.2 && gone < 0.01 && still === 1 && heard() === 2, { once, lit, gone, still, again: heard() });
  },
});

story('shore/the-sleeper-stirs', {
  about: 'When a river let go comes in round the hill, the Stillclaw stirs: a claw settles and stays so, an eye opens a slit and shuts. The next river moves its other claw. A new night, and it lies as it lay.',
  shore: true,
  setup: quiet,
  play() {
    const { sleeper: s } = salts(), { parts } = s, lies = () => ['big', 'small', 'eyeALid', 'eyeBLid'].map((n) => +parts[n].rotation.x.toFixed(3) + +parts[n].position.y.toFixed(4));
    step(5); const rest = lies(); shore().wake(0, 0.95); let open = 0;
    step(700, () => { open = Math.max(open, s.open); return s.stirs.length && s.t - s.stirs[0] > 8.9; });
    const first = lies(), shut = s.open; shore().wake(1, 0.95); step(260);
    const second = lies(); fresh({ bubbles: false, lash: false, elites: false }); step(3);
    return ok(open > 0.8 && shut < 0.01 && first[0] !== rest[0] && first[1] === rest[1] && second[1] !== rest[1] && String(lies()) === String(rest) && !s.stirs.length, { rest, open, shut, first, second, after: lies() });
  },
});

story('shore/the-shy-go-in', {
  about: 'One of the Shy, in a hole of a salt tower, is in as soon as the jelly is close, stays in while it is there, and looks out again a moment after it has gone. One further off does not mind.',
  shore: true,
  setup: quiet,
  play() {
    const { folk } = salts(), { at, home } = shore().land, out = (i) => folk.out.array[i * 2], far = ([x, y, z]) => Math.hypot(p[0] - x, p[1] - y, p[2] - z), low = folk.homes.map(({ p: q, d }, i) => ({ i, up: q[1] - at(q[0] + d[0] * 0.2, q[2] + d[2] * 0.2) })).sort((a, b) => a.up - b.up)[0].i, { p, d } = folk.homes[low];
    const other = folk.homes.map((h, i) => ({ i, d: far(h.p) })).sort((a, b) => b.d - a.d)[0].i, away = () => stand(home.sx * 2.78, home.sz * 2.78), most = (i, n) => { let m = 0; step(n, () => { m = Math.max(m, out(i)); }); return m; };      // (now and then one draws in by itself)
    away(); step(240); const before = most(low, 180); stand(p[0] + d[0] * 0.16, p[2] + d[2] * 0.16); step(20); const by = out(low); let calm = 0; const still = most(low, 180); calm = most(other, 180); away(); const after = most(low, 420);
    return ok(before > 0.95 && by < 0.05 && still < 0.05 && calm > 0.95 && after > 0.95, { before, by, still, calm, after, homes: folk.homes.length });
  },
});

story('shore/salt-is-solid', {
  about: 'The jelly swims up against one of the Stopped and is stopped itself; a bug would climb it. All the salt has made is 12 draws, and 34,000 triangles at most from any one place: what is far off is drawn coarser.',
  shore: true,
  setup: quiet,
  play() {
    const S = salts(), b = S.stopped[0], { player } = G(), d = b.r + 0.13, near = () => Math.hypot(player.position.x - b.x, player.position.z - b.z);
    stand(b.x, b.z - d, 0); const from = near(); let least = 9;
    for (const key of ['KeyW', 'KeyS']) { stand(b.x, b.z - d, 0); sim(0.8, [key]); least = Math.min(least, near()); }
    const { at } = shore().land, count = () => S.drawn.reduce((n, m) => n + (m.visible ? Math.min((m.geometry.index || m.geometry.attributes.position).count, m.geometry.drawRange.count) / 3 * (m.count || 1) : 0), 0), seen = (x, z, up) => { S.look({ x, y: at(x, z) + up, z }); return count(); };
    let triangles = 0; for (let x = -3.6; x < 3.7; x += 0.4) for (let z = -3.6; z < 3.7; z += 0.4) triangles = Math.max(triangles, seen(x, z, 0.3));
    const draws = S.drawn.length, far = seen(0, 0, 40), climbs = shore().crawl.rise(b.x, b.z);
    return ok(from > 0.18 && least > b.r * 0.6 && least < from - 0.02 && climbs > 0.15 && draws <= 12 && triangles <= 34000 && far < triangles * 0.7, { from, least, climbs, draws, triangles, far });
  },
});
