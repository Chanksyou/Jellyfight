// Stories: the Paleshore's own bugs (src/shore-bugs.js, content/worlds/wild.kdl bug … in="shore"), played on shore number 7. Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, V, fresh, ok, record, step, story, tp } from './kit.js';
import { PLAYER } from '../events.js';
import { compileEnemies } from '../content.js';
import { parse } from '../kdl.js';
import { LOOK } from '../look.js';
import { NEST } from '../critters.js';
import { TeleMaterial } from '../vfx.js';

const shore = () => G().APT.jungle;
// a dry, nearly level spot with nothing standing within half a metre, the same every time
let spot = null;
function dry() {
  if (spot) return spot;
  const L = shore().land, { world } = G(), all = [];
  for (let x = -2.4; x <= 2.4; x += 0.15) for (let z = -2.4; z <= 2.4; z += 0.15) {
    let lo = 9, hi = -9, wet = false;
    for (let i = 0; i < 25; i++) { const a = x + (i % 5 - 2) * 0.17, b = z + (Math.floor(i / 5) - 2) * 0.17, y = L.at(a, b); lo = Math.min(lo, y); hi = Math.max(hi, y); wet ||= L.water(a, b) > 0; }
    if (!wet) all.push({ x, z, rough: hi - lo });
  }
  const open = (s) => { world.focus(V(s.x, L.at(s.x, s.z), s.z), 1); for (let i = 0; i < 48; i++) { const a = i / 24 * Math.PI, up = i < 24 ? 0.05 : 0.2; if (world.cast(V(s.x, L.at(s.x, s.z) + up + s.rough, s.z), V(Math.cos(a), 0, Math.sin(a)), 0.5)) return false; } return true; };
  return (spot = all.sort((a, b) => a.rough - b.rough).find(open));
}
// you on that spot and one of the bugs beside you, a moment from its attack
function meet(id, dx, dz, up, over = {}, d = dry()) {
  fresh({ hurt: true, elites: false, bubbles: false, lash: false });
  const L = shore().land; tp(d.x, L.at(d.x, d.z) + 0.01, d.z, 0); G().player.velocity.set(0, 0, 0); step(2);
  const e = G().enemies.spawn(id, V(d.x + dx, L.at(d.x + dx, d.z + dz) + up, d.z + dz)); step(1);
  return Object.assign(e, over);
}
// open ground that falls away evenly toward +z, over 6 cm in the first 15: from { x, z }, `fall` m
function slope() {
  const L = shore().land, { world } = G();
  for (let x = -2.4; x <= 2.4; x += 0.1) for (let z = -2.4; z <= 2.4; z += 0.1) {
    const y = L.at(x, z), fall = y - L.at(x, z + 0.15), wet = [0, 0.15, 0.4].some((k) => L.water(x, z + k) > 0);
    if (wet || fall < 0.06 || fall > 0.11 || Math.abs(y - L.at(x, z + 0.075) - fall / 2) > 0.01) continue;
    world.focus(V(x, y, z), 1); let clear = true;
    for (let i = 0; i < 25 && clear; i++) { const p = V(x + (i % 5 - 2) * 0.12, 0, z + Math.floor(i / 5) * 0.09), g = L.at(p.x, p.z), top = world.groundBelow(p.setY(g + 0.6)); clear = top !== null && top - g < 0.02; }
    if (clear) return { x, z: z + 0.15, fall };
  }
  return null;
}
// flat rock tops 14 to 32 cm over the ground, 0.3 m apart or more, each with how far its rim is from you (`rim`) on a side toward (dx, dz) where the ground is open 0.4 m from you
function rockTops() {
  const L = shore().land, { world } = G(), all = [], over = (x, z) => { const g = L.at(x, z), y = world.groundBelow(V(x, g + 0.6, z)); return y === null ? 0 : y - g; };
  for (let x = -3; x <= 3; x += 0.06) for (let z = -3; z <= 3; z += 0.06) {
    if (all.some((q) => Math.hypot(q.x - x, q.z - z) < 0.3)) continue;
    world.focus(V(x, L.at(x, z), z), 1); const o = over(x, z); if (o < 0.14 || o > 0.32 || [[0.05, 0], [-0.05, 0], [0, 0.05], [0, -0.05]].some(([a, b]) => Math.abs(over(x + a, z + b) - o) > 0.05)) continue;
    for (let i = 0; i < 8; i++) { const sx = Math.sin(i * Math.PI / 4), sz = Math.cos(i * Math.PI / 4); if (![0.34, 0.4, 0.46].every((k) => over(x + sx * k, z + sz * k) < 0.02) || L.water(x + sx * 0.4, z + sz * 0.4) > 0) continue; let rim = 0; while (rim < 0.34 && over(x + sx * rim, z + sz * rim) > 0.1) rim += 0.02; all.push({ x, z, y: L.at(x, z) + o, over: +o.toFixed(2), rim: +rim.toFixed(2), dx: sx * 0.4, dz: sz * 0.4 }); break; }
  }
  return all;
}
const aside = (dx, dz) => { const P = G().player.position, x = P.x + dx, z = P.z + dz; tp(x, shore().land.at(x, z) + 0.01, z); };
const took = (log, id) => log.filter((d) => d.targetId === PLAYER && d.source === id).map((d) => d.amount);

const NATIVE = { dragonfly: ['Bee fly', 'beefly'], mantis: ['Camel spider', 'camelspider'], worm: ['Salt worm', 'saltworm'], beetle: ['Bombardier beetle', 'bombardier'], nest: ["Potter wasps' pots", 'pots'], wasp: ['Potter wasp', 'potterwasp'], roach: ['Shore earwig', 'earwig'] };
story('shore/its-own-bugs', {
  about: "The Paleshore has its own bugs: a Bee fly, a Camel spider and the Salt worm in it, a Bombardier beetle, Potter wasps and their pots, and in the Stillclaw's swarm a Shore earwig. Each has its own body and name, and the Health, size and XP of the apartment's bug whose place it takes, and 1 less touch damage (never under 1). The pots are no bigger than the nest they stand in for, so they hang where it did.",
  shore: true,
  setup() { meet('dragonfly', 0.6, 0.6, 0.1); },
  async play() {
    const { enemies, GAME, run } = G(), bad = [], says = {};
    const file = compileEnemies(parse(await (await fetch('/content/enemies.kdl')).text(), 'content/enemies.kdl'));
    enemies.clear();
    for (const [id, [name, model]] of Object.entries(NATIVE)) {
      const e = meet(id, 0.5, 0.5, 0.05), T = e.T, was = file[id];
      if (T.name !== name || T.model !== model || enemies.looks[model] === enemies.looks[id]) bad.push(`${id}: ${T.name}, ${T.model}`);
      if (T.dmg !== Math.max(1, was.dmg - 1)) bad.push(`${id} dmg: ${T.dmg}, was ${was.dmg}`);
      for (const k of ['hp', 'xp', 'fly']) if (T[k] !== was[k]) bad.push(`${id} ${k}: ${T[k]}, was ${was[k]}`);
      if (Math.abs(T.r / was.r - LOOK.num('jungle-corrupt-size', 1)) > 0.001) bad.push(`${id} r: ${T.r}`);
      if (run.sourceName(id) !== name) bad.push(`${id}: named ${run.sourceName(id)}`);
      says[id] = T.vocabulary.at(-1);
    }
    const lo = V(9, 9, 9), hi = V(-9, -9, -9), at = V(0, 0, 0), pots = enemies.looks.pots().body; pots.updateMatrixWorld(true);
    pots.traverse((o) => { const p = o.geometry?.attributes.position; if (p) for (let i = 0; i < p.count; i++) { at.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); lo.min(at); hi.max(at); } });
    const tall = Math.max(hi.y, -lo.y) / (NEST.height / 2), back = -lo.z / NEST.width; if (tall > 1.12 || back > 1.25) bad.push(`pots: ${tall} tall, ${back} back`);
    step(30); enemies.clear(); GAME.render();   // (rendered, so no later story counts these bugs in its draws)
    return ok(!bad.length, { bad, says, tall, back });
  },
});

// floor Warnings on show
function marks() { let n = 0; G().APT.scene.traverseVisible((o) => { if (o.material instanceof TeleMaterial) n++; }); return n; }
const yaw = (e, to) => Math.atan2(to.x - e.pos.x, to.z - e.pos.z), turn = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

// a bee fly stitches at you; act(e, s since it locked) may move you
function stitch(act = null) {
  const e = meet('dragonfly', 0.4, 0, 0.1, { stitchCd: 0.1, zipT: 9 }), log = record('player_hurt'), out = { darts: [], held: 0, warned: 0, past: 0 };
  let was = null, from = null, lock = 0, prev = '';
  const done = step(60 * 9, () => {
    if (e.state === 'aim') { lock = e.stitchLock ? lock + 1 / 60 : 0; if (e.stitchLock && e.stateT > 0.02) { was ||= e.pos.clone(); out.held = Math.max(out.held, e.pos.distanceTo(was)); act?.(e, lock); } }
    if (e.state === 'dash' && prev !== 'dash') from = e.pos.clone();
    if (prev === 'dash' && e.state !== 'dash') { out.darts.push(+e.pos.distanceTo(from).toFixed(2)); was = null; }
    out.warned = Math.max(out.warned, marks()); prev = e.state;
    return e.state === 'rest' && e.stateT < 0.1;
  });
  return { ...out, done, hits: log.map((d) => d.amount).join() };
}
story('words/stitch', {
  about: 'stitch: a Bee fly stops dead, points its nose at you and darts straight through where you were, three times, the second and third after half a second each. Stand there and every dart hurts you for 1. Step across its line once it has stopped turning, and all three miss. Nothing is marked on the ground.',
  shore: true,
  setup() { meet('dragonfly', 0.4, 0, 0.1); },
  play() {
    const hit = stitch(), miss = stitch((e, s) => { if (s < 0.02) aside(-e.stitchDir.z * 0.13, e.stitchDir.x * 0.13); });
    return ok(hit.hits === '1,1,1' && miss.hits === '' && [hit, miss].every((x) => x.done && x.darts.length === 3 && x.darts.every((d) => d > 0.6 && d < 0.72) && x.held < 0.01 && !x.warned), { hit, miss });
  },
});
story('shore/a-bee-flys-darts-are-outswum', {
  about: 'With 30% more Move speed, swimming across its line from the moment a Bee fly stops turning gets you clear of each of its three darts.',
  shore: true,
  setup() { meet('dragonfly', 0.4, 0, 0.1); },
  play() {
    let way = null; const out = stitch((e) => { way = e.stitchDir.clone(); aside(-way.z * 0.55 / 60, way.x * 0.55 / 60); });
    return ok(out.done && out.darts.length === 3 && !out.hits, out);
  },
});

// a bombardier hoses at you; act(e, s since the first shot) may move you
function hose(act = null) {
  const e = meet('beetle', 0, -0.4, 0.02, { hoseCd: 0.1 }), { enemies, player } = G(), B = enemies.boilShots, log = record('damage_taken'), shoved = record('knockback');
  const out = { shots: 0, from: 0, to: 0, warned: 0, turned: 9, spent: 0, most: 0 }, mid = () => yaw(e, player.position); let t = -1, m = 0, first = null, last = 0, fired = 0;
  const done = step(60 * 7, () => {
    if (e.state === 'charge' && e.stateT > 1) m = mid();
    if (e.state === 'charge' && e.stateT < 0.05) out.turned = Math.abs(turn(e.root.rotation.y + Math.PI, e.hoseMid));
    if (e.state === 'hose') { t = Math.max(0, t) + 1 / 60; act?.(e, t); }
    if (e.hoseN !== fired) { fired = e.hoseN; if (fired) { out.shots++; last = e.root.rotation.y + Math.PI; first ??= last; } }
    out.most = Math.max(out.most, B.shots.length); out.warned = Math.max(out.warned, marks());
    if (e.state === 'rest') out.spent += 1 / 60;
    return e.state === 'approach' && t > 0 && !B.shots.length;
  });
  out.drift = +turn(m, e.hoseMid).toFixed(2);
  return { ...out, sweep: Math.abs(turn(last, first ?? 0)), done, hits: took(log, 'beetle').join(), shoved: shoved.filter((k) => k.targetId === PLAYER).length, face: Math.cos(e.root.rotation.y - mid()) };
}
story('words/hose', {
  about: 'hose: a Bombardier beetle turns its back on you, swings its tail out to one side and hoses nine boiling shots right across to the other. Stand there and one of them hurts you, for 4, with a shove, and the rest only splash you. Swim round it ahead of the sweep and they all miss. Nothing is marked on the ground. Spent, it stands a moment, then comes round to look at you.',
  shore: true,
  setup() { meet('beetle', 0, -0.4, 0.02); },
  play() {
    const hit = hose();
    const miss = hose((e, t) => { { const P = G().player.position, a = yaw(e, P) + e.hoseWay * 0.42 / 60 / 0.4, r = Math.hypot(P.x - e.pos.x, P.z - e.pos.z); aside(e.pos.x + Math.sin(a) * r - P.x, e.pos.z + Math.cos(a) * r - P.z); } });
    return ok(hit.hits === '4' && hit.shoved === 1 && miss.hits === '' && [hit, miss].every((x) => x.done && x.shots === 9 && x.most > 2 && x.sweep > 1.7 && x.sweep < 2 && Math.abs(x.turned - 0.92) < 0.1 && !x.warned && x.spent > 1) && hit.face > 0.9, { hit, miss });
  },
});
story('shore/a-rock-is-no-cover-from-a-bombardier', {
  about: 'Stand still on top of any low rock and a Bombardier beetle lobs its shots up over the edge at you: of its first two hoses nearly all hurt you, and one at least on every rock, from a step away and from right against the rock.',
  shore: true,
  setup() { meet('beetle', 0, -0.4, 0.02); },
  play() {
    const out = rockTops().map((q) => {
      const e = meet('beetle', q.dx, q.dz, 0.02, { hoseCd: 0.5 }, q), { player } = G(), log = record('damage_taken'); let n = 0, was = '';
      step(60 * 20, () => { player.position.set(q.x, q.y + 0.005, q.z); player.velocity.set(0, 0, 0); player.invuln = 0; if (e.state === 'charge' && was !== 'charge') n++; was = e.state; return n > 2; });
      return [q.over, q.rim, took(log, 'beetle').filter((d) => d === 5).length];
    });
    return ok(out.length > 5 && out.every((o) => o[2] > 0) && out.reduce((n, o) => n + o[2], 0) > out.length * 1.7, { out });
  },
});
story('shore/a-bombardier-stopped-goes-off-the-boil', {
  about: 'Freeze a Bombardier beetle while it heats, or kill it halfway through its hose, and no more shots come.',
  shore: true,
  setup() { meet('beetle', 0, -0.4, 0.02); },
  play() {
    const go = (when, how) => { const e = meet('beetle', 0, -0.4, 0.02, { hoseCd: 0.1 }), B = G().enemies.boilShots, there = step(60 * 5, () => when(e)); how(e); const n = B.shots.length; step(20); const more = B.shots.length > n; step(60); return { there, more, left: B.shots.length, state: e.state }; };
    const frozen = go((e) => e.state === 'charge' && e.ballK > 0.5, (e) => { e.freezeT = 1; }), killed = go((e) => e.state === 'hose' && e.hoseN === 4, (e) => G().enemies.kill(e));
    return ok([frozen, killed].every((x) => x.there && !x.more && !x.left), { frozen, killed });
  },
});

// a camel spider and you, swimming to and fro along z while swim(s) says so (turning only while it is behind you)
function shadowed(swim, secs, dodge = false) {
  const e = meet('mantis', 0, -0.3, 0.02), { player, input, tpc } = G(), log = record('damage_taken'), jaw = e.root.getObjectByName('jaw'), home = player.position.clone();
  const out = { behind: 0, seen: 0, warned: 0, rear: 0, wide: 0, side: 0, at: 0, moved: false }; let t = 0, way = 1, side = 0, reared = 0, turned = 0;
  const done = step(60 * secs, () => {
    t += 1 / 60; const v = swim(t);
    if (!e.roundT && e.state === 'approach' && Math.abs(player.position.z - home.z) > 0.45 && way !== (player.position.z > home.z ? -1 : 1)) { way = -way; turned = t; }
    tpc.yaw = way > 0 ? Math.PI : 0; input.keys = new Set(v && (e.state === 'approach' || !dodge) ? ['KeyW'] : []);
    if (e.state === 'approach' && t - turned > 0.8 && !e.roundT && v) { out.seen++; if ((e.pos.z - player.position.z) * way < 0) out.behind++; }
    if (e.state === 'windup') {
      if (!reared) out.at = +t.toFixed(2), side = Math.sign((e.pos.z - player.position.z) * way); reared += 1 / 60; out.side = side; out.wide = Math.max(out.wide, jaw.rotation.x);
      if (dodge && !out.moved && e.stateT < 0.4) { out.moved = true; aside(-e.swatDir.z * 0.16 - e.swatDir.x * -0.1, e.swatDir.x * 0.16 + e.swatDir.z * 0.1); }
    }
    out.warned = Math.max(out.warned, marks());
    return e.state === 'rest';
  });
  input.keys = new Set();
  return { ...out, e, rear: +reared.toFixed(2), done, hits: took(log, 'mantis').filter((d) => d === 4).length };
}
story('words/shadow', {
  about: 'shadow: a Camel spider runs right behind you while you swim. Stop, and it rears with its jaws wide, then bites for 3. Keep swimming straight, and after a while it sprints round, rears in front of you and bites as you swim into it. Get out of its reach as it rears and it bites nothing. Nothing is marked on the ground. Killed, it lies on its back and a Salt worm comes out of it.',
  shore: true,
  setup() { meet('mantis', 0, -0.3, 0.02); },
  play() {
    const { e: _a, ...stop } = shadowed((t) => t < 1.8, 8), { e: _b, ...miss } = shadowed((t) => t < 1.8, 8, true), { e, ...on } = shadowed(() => true, 9);
    G().enemies.kill(e); step(4); const worm = G().enemies.list.find((x) => x.type === 'worm' && !x.dead);
    return ok(stop.hits === 1 && stop.at > 1.9 && stop.at < 2.6 && stop.side < 0 && miss.moved && !miss.hits && on.hits === 1 && on.side > 0 && [stop, miss, on].every((x) => x.done && x.rear > 0.75 && x.wide > 0.7 && !x.warned) && on.behind > on.seen * 0.8 && worm?.T.name === 'Salt worm', { stop, miss, on, worm: worm?.T.name });
  },
});

// a salt worm already out of its husk swings at you `far` m away; act(e, n) may move you
function swings(far, act = null, d = dry()) {
  const e = meet('worm', 0, -far, 0.02, {}, d); step(60 * 4, () => e.state === 'approach'); e.tickCd = 0.1;
  const log = record('damage_taken'), { player } = G(), out = { ticks: 0, warned: 0, gaps: [], reach: [], sides: '' }; let was = '', t = 0, last = 0, n = 0;
  tp(e.emergeAt.x, shore().land.at(e.emergeAt.x, e.emergeAt.z + far) + 0.01, e.emergeAt.z + far); step(1);
  const done = step(60 * 9, () => {
    t += 1 / 60;
    if (e.state === 'tick' && was !== 'tick') { out.ticks++; if (last) out.gaps.push(+(t - last).toFixed(2)); last = t; out.reach.push(+e.whipReach.toFixed(2)); out.sides += turn(e.tickA, e.tickMid) > 0 ? '+' : '-'; }
    if (log.length > n) { n = log.length; if (!log[n - 1].touch) (out.on ||= []).push([out.ticks, +(player.position.y - shore().land.at(player.position.x, player.position.z)).toFixed(3), +(0.36 - e.stateT).toFixed(2)]); }
    act?.(e, out.ticks); out.warned = Math.max(out.warned, marks()); was = e.state;
    return e.state === 'rest' && e.stateT < 0.2;
  });
  out.far = +Math.hypot(player.position.x - e.emergeAt.x, player.position.z - e.emergeAt.z).toFixed(2);
  return { ...out, done, hits: took(log.filter((d) => !d.touch), 'worm').join() };
}
story('words/metronome', {
  about: 'metronome: a Salt worm lays itself down to one side of you, then swings low from side to side, five times, 0.82 s apart, each swing reaching 6 cm further than the last. Close by, every swing hurts you for 1; further out only the last ones reach you; hop each one and none does, downhill of it too. Frozen, it hurts nothing. Only its bursting out is marked on the ground.',
  shore: true,
  setup() { meet('worm', 0, -0.16, 0.02); },
  play() {
    const near = swings(0.15), far = swings(0.35), hops = (e) => { const { input } = G(), up = (e.state === 'tock' || e.state === 'coil') && e.stateT < 0.03; if (up) input.jumpQueued = true; input.keys = new Set(up || (e.state === 'tick' && e.stateT > 0.24) ? ['Space'] : []); }, hop = swings(0.15, hops), hill = slope(), down = hill && swings(0.15, hops, hill);
    const e = meet('worm', 0, -0.15, 0.02), log = record('damage_taken'), { player } = G(); step(60 * 4, () => e.state === 'approach'); e.tickCd = 0.1; step(60 * 4, () => e.state === 'tock'); aside(0, 0.6); step(60 * 4, () => e.state === 'tick' && e.stateT < 0.2); e.freezeT = 1; step(1); aside(e.emergeAt.x + e.whipDir.x * 0.1 - player.position.x, e.emergeAt.z + e.whipDir.z * 0.1 - player.position.z); player.invuln = 0; log.length = 0; step(30); const frozen = log.filter((q) => !q.touch).length;
    const steady = (x) => x.done && x.ticks === 5 && x.gaps.every((g) => Math.abs(g - 0.82) < 0.04) && (x.sides === '+-+-+' || x.sides === '-+-+-') && !x.warned;
    return ok([near, far, hop, down].every((x) => x && steady(x)) && near.hits.length >= 7 && far.hits.length < near.hits.length && far.hits.length > 0 && hop.hits === '' && down.hits === '' && !frozen && near.reach[4] - near.reach[0] > 0.2, { near, far, hop, hill, down, frozen });
  },
});

story('shore/a-salt-worm-lies-over-the-ground', {
  about: 'On sloping ground too, uphill, downhill and across, a Salt worm swings its body over the salt and not through it: what is about to hit you can be seen.',
  shore: true,
  setup() { meet('worm', 0, -0.16, 0.02); },
  play() {
    const L = shore().land, { player } = G(), all = [], p = V(0, 0, 0), s = V(0, 0, 0);
    for (let x = -2.4; x <= 2.4; x += 0.2) for (let z = -2.4; z <= 2.4; z += 0.2) {
      const y = L.at(x, z), fall = L.at(x, z - 0.2) - y, side = L.at(x + 0.2, z) - y; if ([0, -0.2, -0.4].some((k) => L.water(x, z + k) > 0) || Math.abs(fall) > 0.13 || Math.max(Math.abs(fall), Math.abs(side)) < 0.05) continue;
      G().world.focus(V(x, y, z), 1); let clear = true; for (let i = 0; i < 25 && clear; i++) { const q = V(x + (i % 5 - 2) * 0.1, 0, z - 0.2 + (Math.floor(i / 5) - 2) * 0.1), g = L.at(q.x, q.z), top = G().world.groundBelow(q.setY(g + 0.6)); clear = top !== null && top - g < 0.02; }
      if (clear) all.push({ x, z, fall: +fall.toFixed(2), side: +side.toFixed(2) });
    }
    const out = all.filter((_, i) => i % Math.ceil(all.length / 12) === 0).map((d) => {
      const e = meet('worm', 0, -0.2, 0.02, {}, d), parts = []; e.root.traverse((o) => { if (o.name === 'worm piece') parts.push(o); });
      step(60 * 4, () => e.state === 'approach'); e.tickCd = 0.1; let sunk = 0, high = 0, n = 0;
      step(60 * 8, () => {
        player.position.set(d.x, L.at(d.x, d.z) + 0.005, d.z); player.velocity.set(0, 0, 0); if (e.state !== 'tick') return e.state === 'rest';
        e.root.updateMatrixWorld(true); let under = 0; for (const b of parts) { b.getWorldPosition(p); b.getWorldScale(s); const over = p.y - L.at(p.x, p.z); if (over < -0.3 * s.x) under++; if (b === parts.at(-1)) high = Math.max(high, over); }
        n++; sunk = Math.max(sunk, under / parts.length);
      });
      return [d.fall, d.side, +sunk.toFixed(2), +high.toFixed(3), n];
    });
    return ok(out.length > 7 && out.every((o) => o[4] > 90 && o[2] < 0.1 && o[3] < 0.05), { spots: all.length, out });
  },
});

story('shore/an-earwig-throws-its-tongs-over', {
  about: "Close to you a Shore earwig's tail comes up over its back with the tongs open; its touch landing throws them down past its head, and they are back behind it once it is off you.",
  shore: true,
  setup() { meet('roach', 0, -0.3, 0.02); },
  play() {
    const e = meet('roach', 0, -0.3, 0.02), log = record('damage_taken'), at = V(0, 0, 0), tip = () => { e.root.updateMatrixWorld(true); const a = e.root.rotation.y; e.root.getObjectByName('tongs').getWorldPosition(at).sub(e.pos); return (at.x * Math.sin(a) + at.z * Math.cos(a)) / e.r; };
    let far = 0, near = -9, up = -9; step(60 * 6, () => { const k = tip(); far = Math.min(far, k); if (e.atk.phase === 'build') up = Math.max(up, k); if (e.atk.phase === 'swing') near = Math.max(near, k); return took(log, 'roach').length > 0 && e.atk.phase === 'recoil'; });
    return ok(far < -1 && up > far + 0.6 && near > 0 && took(log, 'roach')[0] === 1, { far, up, near, hits: took(log, 'roach') });
  },
});
