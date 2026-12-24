// Stories: what the Sourmere does to whoever is careless in it (src/mire-hazards.js, src/mire-beds.js), played on bog number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, sim, spawn, step, story, tp } from './kit.js';
import { PLAYER } from '../events.js';
import { FLOOD, SWELL, makeMire } from '../mire-land.js';
import { BLAST, CLEAR, HERS, WAY, placeHazards } from '../mire-beds.js';
import { seededRandom } from '../story-random.mjs';

const mire = () => G().APT.jungle, haz = () => mire().hazards, r2 = (v) => +v.toFixed(2), far = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const stand = (x, z) => { tp(x, mire().land.at(x, z) + 0.01, z, 0); step(1); mire().since = 30; step(1); };      // (being moved starts her clock again)
const hurts = (log, source, who = PLAYER) => log.filter((d) => d.targetId === who && d.source === source);
const sum = (list) => r2(list.reduce((a, d) => a + d.amount, 0));
// calm water, well before the next high water; everything grown back; stories that spawn bugs clear them again
const calm = () => { const M = mire(); M.since = 30; haz().reset(); };
const bugAt = (x, z, type = 'roach', o = {}) => spawn(type, V(x, mire().land.at(x, z) + 0.01, z), { still: true, ...o });
const done = (result) => { G().enemies.clear(); G().GAME.render(); return result; };
// a spot of dry, plain ground, well away from every hazard
const plain = () => { const M = mire(), L = M.land; for (let r = 0.3; r < 3; r += 0.1) for (let a = 0; a < 6.28; a += 0.3) { const x = Math.cos(a) * (1.3 + r), z = Math.sin(a) * (1.3 + r); if (Math.max(Math.abs(x), Math.abs(z)) < 3.6 && L.at(x, z) > 0.03 && L.at(x, z) < 0.15 && L.sour(x, z) < 0.05 && !haz().near(x, z, 0.4)) return { x, z }; } return null; };

story('mire/sour-water-eats-after-a-moment', {
  about: 'Standing in a Sourpool stings at once but costs nothing for a second; then it drains Health for as long as the jelly stays. Clean water, a causeway and the air over a pool cost nothing, and a bug in a pool is eaten too.',
  mire: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); calm(); },
  play() {
    const { player, run } = G(), M = mire(), L = M.land, p = L.sours.reduce((a, b) => (b.r > a.r ? b : a)), log = record('damage_taken'), eaten = () => sum(hurts(log, 'sour'));
    stand(p.x, p.z); step(50); const grace = eaten(), stings = haz().burn > 0.5;
    step(70); const after = eaten(), name = run.sourceName('sour');
    const road = L.roads[0][30]; stand(road[0], road[1]); step(10); const n = log.length; step(120); const onRoad = hurts(log.slice(n), 'sour').length;
    // a jump over the pool: in the air the whole way
    const m = log.length; for (let i = 0; i < 150; i++) { player.position.set(p.x, 0.12, p.z); player.velocity.set(0, 0, 0); step(1); } const over = hurts(log.slice(m), 'sour').length;
    let clean = null; for (let x = -2.5; x < 2.5 && !clean; x += 0.08) for (let z = -2.5; z < 2.5; z += 0.08) if (M.deep(x, z) > 0.03 && L.sour(x, z) < 0.03 && Math.hypot(x, z) > 1.2 && !haz().near(x, z, 0.1)) { clean = { x, z }; break; }
    stand(clean.x, clean.z); const k = log.length; step(120); const inClean = hurts(log.slice(k), 'sour').length, wading = run.stage.wading(player.position);
    const e = bugAt(p.x, p.z, 'ants'), hp = e.hp; stand(road[0], road[1]); step(90);
    return done(ok(grace === 0 && stings && after > 1.5 && after < 5 && name === 'Sour water' && onRoad === 0 && over === 0 && inClean === 0 && wading && e.hp < hp, { grace, after, name, onRoad, over, inClean, wading, bug: [hp, r2(e.hp)] }));
  },
});

story('mire/a-clasp-forgives-the-first-touch', {
  about: 'Brushing a Clasp once only makes it twitch and light its hairs. Touching it again while they are lit shuts it, for one bite; it half shuts when the ground beside it shakes; stepping out as it tenses is a miss; and a bug that walks in is held till it dies.',
  mire: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); calm(); },
  play() {
    const { player } = G(), H = haz(), c = H.clasps[0], { land } = mire(), log = record('damage_taken'), bites = () => hurts(log, 'clasp').length, off = [c.x + 0.24, c.z];
    const kill = record('enemy_killed');
    const touch = (n) => { stand(c.x, c.z); step(n); }, leave = (n) => { stand(...off); step(n); };
    leave(5); touch(6); const lit = c.felt > 5; leave(40); const first = [bites(), c.shut > 0, r2(c.pose)];
    touch(20); const second = [bites(), c.shut > 0]; leave(30); const shut = r2(c.pose), held = c.shut > 0; step(420); const open = r2(c.pose);
    // it half shuts when the ground beside it shakes
    H.reset(); tp(...[off[0], land.at(...off) + 0.4, off[1]], 0); player.position.y = land.at(...off) + 0.35; let flinch = 1; step(70, () => { flinch = Math.min(flinch, c.pose); });
    // out as it tenses: it shuts on nothing
    H.reset(); step(2); touch(4); leave(20); touch(4); const tense = c.tense > 0; leave(25); const missed = bites() - second[0], snapped = H.shutTimes;
    H.reset(); step(2); const e = bugAt(c.x, c.z, 'ants', { hp: 40 }), x0 = e.pos.x; step(45); const caught = c.prey === e; step(150);
    const eaten = e.dead && kill.some((k) => k.id === e.id || far(k.pos, c) < 0.1);
    return done(ok(lit && first[0] === 0 && !first[1] && second[0] === 1 && held && shut < 0.15 && open > 0.9 && flinch < 0.8 && flinch > 0.4 && tense && missed === 0 && snapped === 1 && caught && eaten, { lit, first, second, shut, open, flinch: r2(flinch), tense, missed, snapped, caught, eaten, at: r2(land.at(c.x, c.z)) }));
  },
});

story('mire/a-swell-bursts-and-sets-off-the-next', {
  about: 'A shot bursts a Swell: it throws and hurts the jelly and the bugs round it, its neighbours go a moment later, a Wisp lights, and it is whole again some seconds on. Walking into one bursts it too. In the moment after a hit, or when it is dodged, a burst doesn\'t throw the jelly either.',
  mire: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false, hurt: true }); calm(); },
  play() {
    const { player } = G(), H = haz(), { land } = mire(), log = record('damage_taken'), near = (s) => H.swells.filter((o) => o !== s && far(o, s) < 0.24), dry = (s) => Array.from({ length: 24 }, (_, i) => ({ x: s.x + Math.cos(i / 24 * 6.283) * 0.17, z: s.z + Math.sin(i / 24 * 6.283) * 0.17 })).find((q) => land.at(q.x, q.z) > 0.012 && !H.near(q.x, q.z, 0.03));
    const s = H.swells.find((o) => near(o).length && dry(o)), at = dry(s); stand(at.x, at.z); const e = bugAt(2 * s.x - at.x, 2 * s.z - at.z, 'ants'), hp = e.hp, d0 = far(e.pos, s), j0 = far(player.position, s); step(3);
    const quiet = H.popped; H.knock(s.x, s.base + 0.02, s.z, 0.01, 'hit'); step(2); const one = H.popped, gone = s.torn > 0; step(6); const speed = Math.hypot(player.velocity.x, player.velocity.z);
    step(25); const chained = H.popped, thrown = far(player.position, s) - j0, shoved = far(e.pos, s) - d0, hurt = hurts(log, 'swell'), lit = H.wisps.some((w) => w.life > 0);
    G().enemies.clear(); stand(...mire().land.roads[0][30]); H.swells.forEach((o) => { if (o.torn) o.torn = 0.05; }); step(230); const whole = s.torn === 0 && s.full > 0.95;
    H.reset(); const before = H.popped; stand(at.x, at.z); for (let i = 0; i < 90 && H.popped === before; i++) { player.position.x += (s.x - player.position.x) * 0.03; player.position.z += (s.z - player.position.z) * 0.03; step(1); }
    const walked = H.popped > before, { run } = G(); H.reset(); stand(at.x, at.z); step(40); run.iFrames = 1; const hp0 = run.health, x0 = player.position.clone(); H.knock(s.x, s.base + 0.02, s.z, 0.01, 'hit'); step(8); const safe = [run.health - hp0, r2(player.position.distanceTo(x0))];
    return done(ok(quiet === 0 && one === 1 && gone && chained > 1 && thrown > 0.02 && hurt.length >= 1 && hurt[0].amount === 3 && e.hp < hp && shoved > 0.02 && lit && whole && walked && safe[0] === 0 && safe[1] < 0.03, { quiet, one, chained, speed: r2(speed), thrown: r2(thrown), shoved: r2(shoved), hurt: hurt.map((d) => d.amount), bug: [hp, r2(e.hp)], lit, whole, walked, safe }));
  },
});

story('mire/a-dewhand-holds-but-never-hurts', {
  about: 'Beside a Dewhand the jelly swims slower and loses no Health, and is free again as soon as it is away; an arm has bent over to it. A bug is slowed and digested. The slow never piles up with wading.',
  mire: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); calm(); },
  play() {
    const { run } = G(), H = haz(), d = H.dews[0], log = record('damage_taken'), slows = record('status_applied');
    const stuck = () => { stand(d.x + 0.09, d.z); }; stuck(); step(90);
    const mine = slows.filter((s) => s.targetId === PLAYER && s.status === 'slow'), curl = Math.max(...d.arms.map((a) => a.curl)), held = run.slowHardT > 0 || run.slowT > 0, strength = mine[0]?.strength;
    const wade = run.stage.wading, n = slows.length; run.stage.wading = () => true; step(12); run.stage.wading = wade; const wet = slows.slice(n).find((s) => s.targetId === PLAYER)?.strength, both = 1 - (1 - wet) * (1 - run.cfg.wade);
    const p = plain(); stand(p.x, p.z); step(30); const k = slows.length; step(30); const free = slows.slice(k).every((s) => s.targetId !== PLAYER);
    const e = bugAt(d.x - 0.08, d.z, 'ants'), hp = e.hp; stand(d.x + 0.6, d.z); step(100);
    return done(ok(mine.length > 5 && strength === 0.35 && curl > 0.5 && Math.abs(both - 0.35) < 0.01 && free && !hurts(log, 'dewhand').length && e.hp < hp && slows.some((s) => s.targetId === e.id && s.status === 'slow'), { slows: mine.length, held, strength, wet: r2(wet), both: r2(both), curl: r2(curl), free, bug: [hp, r2(e.hp)] }));
  },
});

story('mire/the-causeways-are-safe', {
  about: 'Eight bogs from eight seeds: no hazard grows on a causeway, at the start or on her bank, no Swell\'s burst reaches a jelly on one, each causeway stays above high water, and from anywhere on foot dry, clean ground is within 3 seconds. Clasps keep clear of sour water and so do Dewhands.',
  mire: true,
  setup() { fresh(); },
  play() {
    const wade = 0.42 * 0.75, names = ['rust', 'bone', 'honey'], corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]], turns = Array.from({ length: 16 }, (_, i) => [Math.cos(i / 16 * 6.283), Math.sin(i / 16 * 6.283)]), maps = [];   // m/s through water
    for (let seed = 21; seed < 29; seed++) {
      const land = makeMire(seed), { home } = land, start = { x: home.sx * 2.72, z: home.sz * 2.72 }, ways = [...land.roads, land.deepRoot], way = (x, z) => { let d = 9; for (const r of ways) for (const [a, b] of r) d = Math.min(d, Math.hypot(a - x, b - z)); return d; };
      const rest = names.slice(), regions = corners.map(([x, z]) => ({ name: x === home.sx && z === home.sz ? 'home' : rest.pop() })), share = (x, z) => corners.map(([a, b]) => (a * x > 0 && b * z > 0 ? 1 : 0));
      const beds = placeHazards({ land, here: (x, z) => ({ way: way(x, z), slope: land.slope(x, z) }), share, regions, start, random: seededRandom(seed) }), all = Object.values(beds).flat();
      let worst = 0; for (let x = -3.4; x <= 3.4; x += 0.34) for (let z = -3.4; z <= 3.4; z += 0.34) { let r = 0; while (r < 2 && !turns.some(([c, s]) => land.at(x + c * r, z + s * r) > FLOOD + 0.004)) r += 0.05; worst = Math.max(worst, r); }
      maps.push({ seed, many: Object.values(beds).map((l) => l.length).join(' '), way: r2(Math.min(...all.map((p) => way(p.x, p.z) - p.r))), start: r2(Math.min(...all.map((p) => far(p, start)))), her: r2(Math.min(...all.map((p) => Math.hypot(p.x, p.z)))), road: +Math.min(...land.roads.flat().map(([x, z]) => land.at(x, z))).toFixed(3), dry: r2(worst / wade), sour: r2(Math.max(...beds.clasps.concat(beds.dewhands).map((p) => land.sour(p.x, p.z)))) });
    }
    // and in the bog being played: how much room is left between a burst and a jelly at the edge of a causeway's top (0.15 m from its middle)
    const { land: L, hazards: H } = mire(), room = r2(Math.min(...H.swells.map((s) => Math.min(...[...L.roads, L.deepRoot].flat().map(([x, z]) => Math.hypot(x - s.x, z - s.z))) - BLAST - G().run.cfg.radius - 0.15)));
    return ok(room >= 0 && maps.every((m) => m.way >= WAY - 0.02 && m.start > CLEAR && m.her > HERS && m.road > FLOOD + SWELL && m.dry < 3 && m.sour < 0.3), { room, maps });
  },
});

story('mire/bugs-keep-out-of-sourpools', {
  about: 'The map the bugs walk by has no ground in a Sourpool, though the way round every one is open: a bug sent across a pool goes round it.',
  mire: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); calm(); },
  play() {
    const { run } = G(), L = mire().land, inside = L.sours.map((p) => run.stage.shun(p.x, p.z)), dry = L.roads.flat().filter(([x, z]) => run.stage.shun(x, z)).length;
    const p = L.sours.reduce((a, b) => (b.r > a.r ? b : a)), R = p.r + 0.16, ways = Array.from({ length: 24 }, (_, i) => i / 24 * Math.PI).filter((a) => [0, Math.PI].every((o) => { const x = p.x + Math.cos(a + o) * R, z = p.z + Math.sin(a + o) * R; return L.at(x, z) > 0.005 && !run.stage.shun(x, z); })), a = ways[0];
    stand(p.x - Math.cos(a) * R, p.z - Math.sin(a) * R); const e = spawn('roach', V(p.x + Math.cos(a) * R, L.at(p.x + Math.cos(a) * R, p.z + Math.sin(a) * R) + 0.01, p.z + Math.sin(a) * R), { hp: 500 }); let wet = 0, near = 9;
    step(720, () => { if (run.stage.shun(e.pos.x, e.pos.z)) wet++; near = Math.min(near, far(e.pos, G().player.position)); return near < 0.09; });
    return done(ok(inside.every(Boolean) && dry === 0 && ways.length && wet < 12 && near < 0.12, { pools: inside.length, dry, ways: ways.length, wet, near: r2(near) }));
  },
});

story('mire/high-water-is-told-before-it-comes', {
  about: 'When the Underbell lets go, a line says so once a night and the shores round the jelly throw sparks before the water has moved.',
  mire: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false }); calm(); },
  play() {
    const { run } = G(), M = mire(), said = [], toast = run.hud.toast; let sparks = 0; const spark = M.spark; run.hud.toast = (t) => said.push(t); M.spark = function (...a) { sparks++; return spark.apply(this, a); };
    const p = M.land.sours[0]; stand(p.x + p.edge(0) + 0.12, p.z); calm(); step(5); const before = said.filter((t) => /high ground/.test(t)).length; sparks = 0; const low = M.level(p.x, p.z); M.since = 0; step(60);
    const level = M.level(p.x, p.z) - low, n = said.filter((t) => /high ground/.test(t)).length, up = sparks; M.since = 30; step(5); M.since = 0; step(30); const again = said.filter((t) => /high ground/.test(t)).length;
    run.hud.toast = toast; M.spark = spark;
    return ok(before === 0 && n === 1 && again === 1 && up > 20 && Math.abs(level) < 0.004, { before, n, again, up, level: +level.toFixed(4) });
  },
});
