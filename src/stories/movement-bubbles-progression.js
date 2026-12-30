// Stories: movement, the bubble stream, progression. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import * as THREE from 'three';
import { CONFIG } from '../config.js';
import { bus, PLAYER } from '../events.js';
import { CONTENT } from '../content.js';
import { BASE_STATS, applyCard, fireRateMult, knockFor, rollCards, rollTreasures, TREASURE_RARITY, xpToNext, cardText, RARITY } from '../stats.js';
import { sfx } from '../sfx.js';
import { juice } from '../juice.js';
import { jellyStats } from '../jelly-types.js';
import { G, V, fresh, give, holdJelly, near, offs, ok, record, restore, spawn, spy, startVacuum, steadyBugs, step, story, stub, tp } from './kit.js';
import { ACT1_POWER } from '../stage1.js';

// --- movement
story('movement/jelly-steady-speed', {
  about: 'The jelly swims at a steady 0.42 m/s: the bell pulses, the speed does not.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.7, 0); },
  play() {
    const { player, input } = G();
    input.keys = new Set(['KeyW']);
    step(30);
    const s = [];
    for (let i = 0; i < 60; i++) { const p0 = player.position.clone(); G().GAME.step(1 / 60); s.push(Math.hypot(player.position.x - p0.x, player.position.z - p0.z) * 60); }
    input.keys = new Set();
    const min = Math.min(...s), max = Math.max(...s);
    return ok(Math.abs(min - 0.42) < 0.01 && Math.abs(max - 0.42) < 0.01, { min: +min.toFixed(3), max: +max.toFixed(3) });
  },
});
story('movement/roach-slower-than-jelly', {
  about: 'A cockroach chases at 0.3 m/s, slower than the jelly, so one can always be outswum.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); steadyBugs(); tp(3.2, 0.05, 4.0, 0); spawn('roach', V(3.2, 0, 2.3)); },
  play() {
    const e = G().enemies.list[0];
    step(40); const a = e.pos.clone(); step(60);
    const v = e.pos.distanceTo(a);
    return ok(Math.abs(v - 0.3) < 0.02 && v < CONFIG.player.walkSpeed, { roach: +v.toFixed(3), jelly: CONFIG.player.walkSpeed });
  },
});

// --- the bubble stream
story('movement/hit-pushes-the-jelly-back', {
  about: 'A hit shoves the jelly away from what hit it with impact that scales with damage (CONFIG.player.hitPush): heavier hits push further (10 > 6 > 1), add a brief grip slide and vertical hop, scale screen shake up the --feel-hurt* ladder, cancel velocity toward the attacker, and push away from `at` when no attacker id is given. An attack with its own knockback or knock: true adds no second shove.',
  setup() { fresh({ hurt: true, elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); spawn('roach', near(0.15, 0), { still: true, hp: 9999 }); },
  play() {
    const { run, player, enemies } = G(), e = enemies.list[0], P = player.position;
    stub(juice, 'calm', false);
    const hitBy = (amount, extra = {}, before, after) => {
      tp(3.2, 0.05, 3.0, 0); step(20); run.iFrames = 0; run.health = 99; juice.trauma = 0;
      const shoves = record('knockback'), x0 = P.x, y0 = P.y;
      before?.(); bus.emit('damage_taken', { targetId: PLAYER, amount, source: 'story', from: e.id, ...extra }); after?.();
      const trauma = +juice.trauma.toFixed(2);
      let peakY = y0;
      for (let i = 0; i < 30; i++) { step(1); if (P.y > peakY) peakY = P.y; }
      const mine = shoves.filter((k) => k.targetId === PLAYER);
      return { shoves: mine.map((k) => +k.force.toFixed(3)), dirX: +(mine[0]?.dir.x ?? 0).toFixed(2), moved: +(x0 - P.x).toFixed(4), hop: +(peakY - y0).toFixed(4), trauma };
    };
    const own = () => bus.emit('knockback', { targetId: PLAYER, dir: V(0, 0, 1), force: 0.3 });
    const small = hitBy(1), mid = hitBy(6), heavy = hitBy(10);
    const into = hitBy(1, {}, () => { player.velocity.set(0.42, 0, 0); });
    const atOrigin = hitBy(6, { from: null, at: V(3.35, 0.05, 3.0) });
    const ownAfter = hitBy(6, {}, null, own), ownBefore = hitBy(6, {}, own), boss = hitBy(6, { knock: true });
    const scaled = small.shoves.length === 1 && mid.shoves.length === 1 && heavy.shoves.length === 1
      && heavy.shoves[0] > mid.shoves[0] && mid.shoves[0] > small.shoves[0]
      && heavy.moved > mid.moved && mid.moved > small.moved && small.moved > 0.02 && mid.moved > 0.1 && heavy.moved > 0.2
      && mid.dirX < -0.9 && heavy.hop > mid.hop && mid.hop > 0.002 && small.hop < 0.001;
    const feelLadder = small.trauma === 0.22 && mid.trauma === 0.38 && heavy.trauma === 0.55;
    const edgeCases = into.moved > 0.02 && atOrigin.dirX < -0.9 && atOrigin.moved > 0.1
      && ownAfter.shoves.length === 1 && ownAfter.shoves[0] === 0.3 && ownBefore.shoves.length === 1 && ownBefore.shoves[0] === 0.3 && boss.shoves.length === 0;
    return ok(scaled && feelLadder && edgeCases, { small, mid, heavy, into, atOrigin, ownAfter, ownBefore, boss });
  },
});
story('act1/hits-take-80-percent', {
  about: 'Act 1 is 20% easier: the jelly takes 80% of every hit there (stage1.js power), so a 10 hit costs 8 Health.',
  setup() { fresh({ hurt: true, elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { run } = G();
    const stage = ACT1_POWER;   // the act's own power (stage1.js), applied to the run's act 1 stage
    run.stage.power = stage;
    run.iFrames = 0; run.health = 99;
    bus.emit('damage_taken', { targetId: PLAYER, amount: 10, source: 'story' });
    const lost = +(99 - run.health).toFixed(3);
    return ok(run.stage.id === 1 && stage === 0.8 && ACT1_POWER === 0.8 && Math.abs(lost - 8) < 1e-6, { stage: run.stage.id, power: stage, lost });
  },
});
story('attack/bubble-stream', {
  about: 'With one bubble, bubbles come out one at a time (never two in a frame), about 1.76 a second to start.',
  setup() { fresh({ elites: false, lash: false }); tp(3.2, 0.05, 3.0, 0); const P = G().player.position; spawn('roach', P.clone().add(V(0, 0, -0.2)), { still: true, hp: 9999 }); },
  play() {
    const { run, enemies } = G();
    const e = enemies.list[0], home = e.pos.clone(), born = [];
    let f = 0;
    const blow = run.bubbles.blow.bind(run.bubbles);
    stub(run.bubbles, 'blow', (...a) => { born.push(f); return blow(...a); });
    for (f = 0; f < 600; f++) { G().GAME.step(1 / 60); e.pos.copy(home); }
    const perSec = born.length / 10, sameFrame = born.filter((x, i) => i && born[i - 1] === x).length;
    const dps = (9999 - e.hp) / 10;
    return ok(Math.abs(perSec - 1.76) < 0.25 && sameFrame === 0 && dps > 8, { perSec, sameFrame, dps: +dps.toFixed(1) });
  },
});

story('attack/bubble-feel', {
  about: 'The ordinary bubble completes the Attack Feel chain (docs/agents/attack-feel.md): the bell squeeze, blow and flight whoosh on the frame it leaves; a flash at the contact; the roach flashes white and is shoved by knockFor(damage); a wet splat stays on the floor about 2 s and then goes.',
  setup() { fresh({ elites: false, lash: false }); tp(3.2, 0.05, 3.0, 0); spawn('roach', G().player.position.clone().add(V(0, 0, -0.2)), { still: true, hp: 9999 }); },
  play() {
    const { run, enemies, fx } = G(), B = run.bubbles, e = enemies.list[0];
    let f = 0;
    const at = { blow: [], whiz: [], born: [], impact: [], splat: [] }, spy = (o, k, log) => { const fn = o[k].bind(o); stub(o, k, (...a) => { log.push(f); return fn(...a); }); };
    spy(sfx, 'blow', at.blow); spy(sfx, 'whiz', at.whiz); spy(B, 'blow', at.born); spy(fx, 'impact', at.impact); spy(fx, 'splat', at.splat);
    const shoves = record('knockback'), hits = record('damage_taken');
    let flashed = false;
    for (f = 0; f < 120 && !at.splat.length; f++) { G().GAME.step(1 / 60); flashed ||= e.flashT > 0; }
    step(2); flashed ||= e.flashT > 0;
    const hit = hits.find((h) => h.source === 'bubble'), shove = shoves.find((k) => k.targetId === e.id);
    const splatsAt = (t) => { step(Math.round(t * 60)); return fx.splats.filter((x) => x.alive).length; };
    const after1 = splatsAt(1);
    stub(B, 'volley', () => false);   // no more bubbles: the last splats go 2 s after the last pop
    const after2 = splatsAt(2.4);
    // more damage, bigger shove (stopping at 3 cm)
    const force = (dmg) => { const log = record('knockback'); B.strike({ dmg, vel: V(0, 0, -1), elems: new Set(), hit: new Set() }, e, run.mods); return log.at(-1)?.force; };
    const ladder = [6, 24, 100].map(force);
    const sameFrame = at.blow[0] === at.born[0] && at.whiz[0] === at.born[0];
    return ok(sameFrame && at.impact.length > 0 && at.impact[0] === at.splat[0] && flashed && hit && Math.abs(shove.force - knockFor(hit.amount)) < 1e-9
      && after1 >= 1 && after2 === 0 && ladder[0] < ladder[1] && ladder[1] < ladder[2] && ladder[2] === 0.03,
      { at: Object.fromEntries(Object.entries(at).map(([k, v]) => [k, v[0]])), flashed, dmg: hit?.amount, force: shove?.force, after1, after2, ladder });
  },
});
story('attack/sting-feel', {
  about: 'The tentacle sting completes its Attack Feel chain (docs/agents/attack-feel.md) and reads from the play camera: the bell twitches on the frame the tentacles whip out; the striking tentacle swells and a glow streak trails its tip; it lands on the near side of the bug, up its back (in sight from above), with a flash and a crescent swept across the bug on the same frame; the bug flashes white and is shoved by knockFor(damage), so a 4-damage sting shoves 4 mm.',
  setup() { fresh({ types: 'tentacle', elites: false, bubbles: false }); tp(3.2, 0.05, 3.0, 0); spawn('roach', G().player.position.clone().add(V(0, 0, -0.07)), { still: true, hp: 9999 }); },
  play() {
    const { run, enemies, fx, player } = G(), L = run.lash, e = enemies.list[0];
    let f = 0;
    const at = { pulse: [], strike: [], impact: [], slash: [] }, spy = (o, k, log) => { const fn = o[k].bind(o); stub(o, k, (...a) => { log.push(f); return fn(...a); }); };
    spy(player.avatar, 'pulse', at.pulse); spy(L, 'strike', at.strike); spy(fx, 'impact', at.impact); spy(L, 'slash', at.slash);
    const shoves = record('knockback'), hits = record('damage_taken');
    let flashed = false, streak = 0, swell = 0, glows = 0;
    for (f = 0; f < 180 && !at.impact.length; f++) {
      glows = fx.glow.count;
      G().GAME.step(1 / 60); flashed ||= e.flashT > 0;
      if (at.strike.length && !at.impact.length) streak = Math.max(streak, fx.glow.count - glows);
    }
    const S = L.strikes[0], T = S?.rig?.list[S.tent], c = enemies.center(e, V(0, 0, 0)), b = L.contact(e, player.position, V(0, 0, 0));
    step(1); swell = T ? T.k : 0; flashed ||= e.flashT > 0;
    step(1); flashed ||= e.flashT > 0;
    const hit = hits.find((h) => h.source === 'tentacle'), shove = shoves.find((k) => k.targetId === e.id);
    const flat = (v) => Math.hypot(v.x - player.position.x, v.z - player.position.z), inSight = b.y > c.y && flat(b) < flat(c);
    return ok(at.strike.length && at.pulse[0] === at.strike[0] && at.impact.length && at.slash[0] === at.impact[0] && streak > 0 && swell === 1 && S.rig.strikeThick > 1 && inSight
      && flashed && hit && shove && Math.abs(shove.force - knockFor(hit.amount)) < 1e-9,
      { at: Object.fromEntries(Object.entries(at).map(([k, v]) => [k, v[0]])), streak, swell, inSight, flashed, dmg: hit?.amount, force: shove?.force });
  },
});
story('attack/sting-ribbon-and-snap', {
  about: 'A landed sting leaves its arc hanging as a ribbon of glow that fades from the root (the tip end lasts longest, graded dim to white-hot), flashes the tip and throws venom drops that fall; on the pick screen\'s stage (fx.showcase) there are twice the ribbon points and three times the drops. Hit timing and damage are as before.',
  setup() { fresh({ types: 'tentacle', elites: false, bubbles: false }); tp(3.2, 0.05, 3.0, 0); spawn('roach', G().player.position.clone().add(V(0, 0, -0.07)), { still: true, hp: 9999 }); },
  play() {
    const { run, fx } = G(), L = run.lash;
    const counts = [];
    for (const show of [false, true]) {
      fx.showcase = show;
      fx.glow.clear();
      L.snap(V(0, 0.05, 0), V(0, 0.05, -0.1));
      const parts = Array.from({ length: fx.glow.count }, (_, i) => ({ life: fx.glow.d[i * 12 + 10], g: fx.glow.d[i * 12 + 11] })), life = parts.map((q) => q.life);
      counts.push({ n: parts.length, falling: parts.filter((q) => q.g > 0).length, rootShorter: Math.min(...life.slice(0, 3)) < Math.max(...life) });
    }
    fx.showcase = false;
    const [p, q] = counts;
    return ok(p.n >= 10 && p.falling === 3 && p.rootShorter && q.n >= 1.8 * p.n && q.falling === 9, { play: p, stage: q });
  },
});
story('attack/sting-miss-no-crack', {
  about: 'A tentacle that reaches a bug already dead when it lands gives no false hit: no flash, no crescent, no damage.',
  setup() { fresh({ types: 'tentacle', elites: false, bubbles: false }); tp(3.2, 0.05, 3.0, 0); spawn('roach', G().player.position.clone().add(V(0, 0, -0.07)), { still: true, hp: 9999 }); },
  play() {
    const { run, enemies, fx } = G(), L = run.lash, e = enemies.list[0];
    const slashes = spy(L, 'slash'), impacts = spy(fx, 'impact'), hits = record('damage_taken');
    step(120, () => L.strikes.length > 0);
    e.dead = true;
    step(20);
    return ok(L.count > 0 && !slashes.length && !impacts.length && !hits.some((h) => h.source === 'tentacle'), { lashes: L.count, slashes: slashes.length, impacts: impacts.length });
  },
});
story('attack/armor-is-a-last-resort', {
  about: 'Bubbles and tentacles both aim past an armoured bug (a curled millipede: hits do 75% less) at an unarmoured one farther off, and only fall back to the armoured one when nothing else is in range.',
  setup() { fresh({ hurt: true, elites: false }); tp(3.2, 0.05, 3.0, 0); const e = spawn('millipede', near(0, -0.25)); e.ballCd = 0.3; },
  play() {
    const { run, enemies, player } = G(), mill = enemies.list[0];   // the millipede from setup (fresh leaves it alone in the list)
    const roach = spawn('roach', player.position.clone().add(V(0.1, 0, -0.55)), { still: true, hp: 9999 });
    step(60 * 3, () => mill.armor > 0);   // curled up and revving: armoured, and still where it curled
    const c = new THREE.Vector3(), P = player.position;
    const dMill = enemies.center(mill, c).distanceTo(P), dRoach = enemies.center(roach, c).distanceTo(P);
    const first = { bubbles: run.bubbles.inRange(P, 0.6)[0], lash: run.lash.inReach(P, 0.6)[0] };
    enemies.applyDamage(roach, 1e5);
    const fallback = { bubbles: run.bubbles.inRange(P, 0.6)[0], lash: run.lash.inReach(P, 0.6)[0] };
    const pass = mill.armor > 0 && dMill < dRoach && first.bubbles === roach && first.lash === roach && fallback.bubbles === mill && fallback.lash === mill;
    return ok(pass, { armor: mill.armor, dMill: +dMill.toFixed(2), dRoach: +dRoach.toFixed(2), firstIsRoach: first.bubbles === roach && first.lash === roach, fallbackIsMill: fallback.bubbles === mill && fallback.lash === mill });
  },
});
story('attack/lash-skips-a-shielded-boss', {
  about: "While the Vacuum's guards are up it can't be hurt, and the tentacles know it: they leave its shielded proxies alone and strike a bug in reach instead.",
  setup() { startVacuum('flies'); },
  play() {
    const { run, enemies } = G(), B = run.boss, player = holdJelly();
    B.stateT = B.prevT = 1.05;   // startVacuum's timer table has no 'flies': give it a windup so the launch (stateT crossing 0.4) can fire
    const roach = spawn('roach', player.position.clone().add(V(0.1, 0, -0.3)), { still: true, hp: 9999 });
    step(90, () => B.guards.length > 0);
    const c = new THREE.Vector3();
    const guardNear = enemies.list.some((e) => e.proxy === B && enemies.center(e, c).distanceTo(player.position) < 2);
    const reach = run.lash.inReach(player.position, 2);
    const pass = B.shielded && guardNear && reach.includes(roach) && !reach.some((e) => e.proxy === B);
    return ok(pass, { guards: B.guards.length, shielded: B.shielded, guardNear, reached: reach.map((e) => e.kind || 'boss') });
  },
});

story('attack/aim-skips-a-doomed-boss', {
  about: "A Vacuum beaten to 0 Health waits for the cat's finishing smack and can't be hurt: tentacles and bubbles stop picking it (it would eat a tentacle) and go for a bug in reach instead.",
  setup() { startVacuum('charge'); },
  play() {
    const { run, enemies } = G(), B = run.boss, player = holdJelly(), P = player.position;
    const entry = enemies.list.find((e) => e.proxy === B);
    const roach = spawn('roach', P.clone().add(V(0.1, 0, -0.3)), { still: true, hp: 9999 });
    const far = 1.5 + enemies.center(entry, new THREE.Vector3()).distanceTo(P);   // the boss is well within this reach
    const before = run.lash.inReach(P, far).includes(entry) && run.bubbles.inRange(P, far).includes(entry);
    B.damage(B.hp);   // doomed, not dead: held for the cat
    const lash = run.lash.inReach(P, far), bubbles = run.bubbles.inRange(P, far);
    const pass = before && B.dying && B.immune && !entry.dead && !lash.includes(entry) && !bubbles.includes(entry) && lash.includes(roach) && bubbles.includes(roach);
    return ok(pass, { before, dying: B.dying, immune: B.immune, lash: lash.map((e) => (e.proxy ? 'boss' : e.type)), bubbles: bubbles.map((e) => (e.proxy ? 'boss' : e.type)) });
  },
});

story('attack/side-by-side-bubbles', {
  about: 'With 3 bubbles, each blow is 3 bubbles leaving at the same moment side by side, flying parallel, each doing 56% damage (25% less per extra bubble).',
  setup() { fresh({ elites: false, lash: false }); tp(3.2, 0.05, 3.0, 0); const P = G().player.position; spawn('roach', P.clone().add(V(0, 0, -0.25)), { still: true, hp: 9999 }); G().run.stats.bubbles = 3; },
  play() {
    const { run } = G();
    const born = [];
    let f = 0;
    const blow = run.bubbles.blow.bind(run.bubbles);
    stub(run.bubbles, 'blow', (...a) => { const b = blow(...a); born.push({ f, b }); return b; });
    for (f = 0; f < 120 && born.length < 3; f++) G().GAME.step(1 / 60);
    const first = born.slice(0, 3), b = first.map((x) => x.b);
    step(4);
    const sameFrame = first.every((x) => x.f === first[0].f);
    const dirs = b.map((x) => x.vel.clone().setY(0).normalize());
    const parallel = dirs.every((d) => d.dot(dirs[0]) > 0.995);
    const gaps = [b[0].m.position.distanceTo(b[1].m.position), b[1].m.position.distanceTo(b[2].m.position)];
    const dmg = b[0].dmg / run.S.bubbleDamage;
    return ok(first.length === 3 && sameFrame && parallel && gaps.every((g) => g > 0.01) && Math.abs(dmg - 0.75 ** 2) < 1e-6,
      { n: first.length, sameFrame, parallel, gaps: gaps.map((g) => +g.toFixed(3)), dmg: +dmg.toFixed(3) });
  },
});

story('enemies/ant-pin-colours', {
  about: 'Each ant spawns with one of the five thumbtack colours (--pin-colors), and the pin it throws is that colour too.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { enemies } = G(), seen = new Set();
    for (let i = 0; i < 40; i++) seen.add(spawn('ants', near(0.5 + (i % 8) * 0.06, 0.3 + Math.floor(i / 8) * 0.06), { still: true }).mesh.userData.pin);
    const e = enemies.list[0];
    enemies.spit(e, near(0, 0, 0.05), { speed: 0.8, life: 1, dmg: 2, shot: 'pin', height: -0.4 });
    const thrown = enemies.shots.at(-1).m.geometry, held = e.root.getObjectsByProperty('geometry', thrown).length > 0;
    return ok(seen.size === 5 && held, { colours: [...seen].sort(), held });
  },
});
story('enemies/ant-and-roach-same-size', {
  about: 'An ant and a cockroach are the same length nose to tail (within 5 mm), so neither reads as the bigger bug.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); spawn('roach', near(0.5, 0), { still: true }); spawn('ants', near(-0.5, 0), { still: true }); },
  play() {
    step(90);                                            // grown in
    const len = {};
    for (const e of G().enemies.list) {
      const q = e.root.quaternion.clone();
      e.root.quaternion.identity(); e.root.updateMatrixWorld(true);
      len[e.type] = +new THREE.Box3().setFromObject(e.mesh).getSize(new THREE.Vector3()).z.toFixed(3);
      e.root.quaternion.copy(q); e.root.updateMatrixWorld(true);
    }
    return ok(Math.abs(len.roach - len.ants) < 0.005, len);
  },
});
story('enemies/ant-keeps-off-and-throws', {
  about: 'An ant walks after you, stops a little off, and throws its pushpin at you.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); const P = G().player.position; spawn('ants', P.clone().add(V(0.6, 0, 0))); },
  play() {
    const { enemies, player } = G(), e = enemies.list[0];
    let thrown = false;
    step(60 * 8, () => (thrown = enemies.shots.some((s) => s.roll)));
    const d = Math.hypot(e.pos.x - player.position.x, e.pos.z - player.position.z);
    return ok(thrown && d > 0.2 && d < 0.5, { thrown, distance: +d.toFixed(2) });
  },
});
story('enemies/mosquito-bites', {
  about: 'A mosquito zips round you faster than you swim, then darts in and bites, and you bleed.',
  setup() { fresh({ hurt: true, elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); const P = G().player.position; spawn('mosquito', P.clone().add(V(0, 0.1, -0.3))); },
  play() {
    const { run } = G(), e = G().enemies.list[0];
    run.iFrames = 0;
    const m0 = run.health;
    let fastest = 0;
    e.biteCd = 3;                                               // circling first
    step(60 * 3, () => { fastest = Math.max(fastest, e.vel.length()); });
    step(60 * 8, () => run.bleeds.length > 0);
    return ok(run.health < m0 && run.bleeds.length > 0 && fastest > CONFIG.player.walkSpeed, { lost: +(m0 - run.health).toFixed(2), bleeding: run.bleeds.length, fastest: +fastest.toFixed(2), swim: CONFIG.player.walkSpeed });
  },
});

// --- progression
story('content/levelup-and-elite-tuning', {
  about: 'The requested level-up and elite tuning reaches the compiled game content.',
  setup() {},
  play() {
    const L = CONTENT.levelups, E = CONTENT.elites;
    const actual = {
      xp: L.xp, rarities: L.rarities,
      cards: Object.fromEntries(['health', 'fireRate', 'regen', 'dodge', 'bubbleSize'].map((id) => [id, L.cards[id].amounts])),
      bubbles: L.cards.bubbles.weight, bubbleSize: L.cards.bubbleSize.weight, pace: E.pace,
      aggro: ['controller', 'mug', 'kettle', 'soap', 'whipper'].map((id) => E[id].aggro),
      mug: [E.mug.skills.spill.puddles, E.mug.skills.coffee.lobs, E.mug.skills.coffee.drain],
      soap: [E.soap.skills.trap.count, E.soap.skills.trap.angryCount, E.soap.skills.ring.rings, E.soap.skills.ring.angryRings],
    };
    const expected = {
      xp: { first: [3, 9, 16, 26, 38, 53, 70], growth: 1.14 }, rarities: { common: 65, rare: 25, epic: 10 },
      cards: { health: [3, 5, 7], fireRate: [12, 18, 24], regen: [0.12, 0.18, 0.24], dodge: [8.5, 11, 13.6], bubbleSize: [15, 20, 25] },
      bubbles: 0, bubbleSize: 0, pace: { recover: 1, tempo: 1.4 }, aggro: [1.1, 0.9, 1.4, 1.2, 1.25], mug: [7, 5, 3], soap: [1, 2, 3, 5],
    };
    return ok(JSON.stringify(actual) === JSON.stringify(expected), { actual });
  },
});
story('progression/card-tiers', {
  about: 'Level-up cards give their tier\'s amount (Dodge at 0%: 8.5 / 11 / 13.6%); Attacks and Attack size are no longer offered.',
  setup() {},
  play() {
    const seen = {};
    for (let i = 0; i < 3000; i++) for (const c of rollCards({ bubbles: 1 }, 3)) (seen[c.stat] ||= new Set()).add(`${c.rarity.id}:${c.amount}`);
    const bubbles = [...(seen.bubbles || []), ...(seen.bubbleSize || [])], dodge = [...(seen.dodge || [])].sort();
    return ok(bubbles.length === 0 && dodge.join() === 'common:8.5,epic:13.6,rare:11', { bubbles, dodge });
  },
});
story('progression/attack-damage-card-scales-per-jelly', {
  about: 'An Attack damage card adds its percent of the jelly type\'s own starting Attack damage: a Common lifts a Prism Jelly (12) and a Lightning Jelly (5.5) by the same 12%, and reads "+12% Attack damage".',
  setup() { fresh({ elites: false, levels: true }); },
  play() {
    const { run } = G(), out = {}, amount = CONTENT.levelups.cards.bubbleDamage.amounts[0];
    let take; stub(run, 'onResume', () => {}); stub(run.ui, 'levelUp', (_l, _c, _s, _r, t) => { take = t; });
    for (const type of ['prism', 'lightning']) {
      stub(run, 'jelly', type); run.stats = jellyStats(type);
      const start = run.stats.bubbleDamage, card = { stat: 'bubbleDamage', amount, rarity: { id: 'common' } };
      run.owedCards = [[card]]; run.pendingLevels = 1; run.levelUp(); take(card);
      out[type] = +((run.stats.bubbleDamage - start) / start).toFixed(4);
    }
    const text = cardText({ stat: 'bubbleDamage', amount });
    return ok(amount === 12 && out.prism === 0.12 && out.lightning === 0.12 && text === '+12% Attack damage', { ...out, text });
  },
});
story('progression/one-reroll-per-act', {
  about: 'Level-up cards can be rerolled once an act: after the reroll is spent, the next level-up\'s Reroll button is greyed out; a later act (a fresh start, carrying the run) gives one back.',
  setup() { fresh({ elites: false, levels: true }); },
  play() {
    const { run, menus } = G();
    const button = () => document.querySelector('.jf-modal [data-act="reroll"]');
    run.pendingLevels = 2;
    run.levelUp();
    const first = !button().disabled;
    button().click();
    const spent = run.rerolls === 0 && button().disabled;
    document.querySelector('.jf-modal .jf-card').click();
    step(50);
    run.levelUp();
    const second = button().disabled && /\(0\)/.test(button().textContent);
    document.querySelector('.jf-modal .jf-card').click();
    step(50);
    run.start();                          // what a later act does on load (with the run's carry)
    const back = run.rerolls === 1;
    menus.close();
    return ok(first && spent && second && back, { first, spent, second, back });
  },
});
story('progression/focus-third-pick-doubles', {
  about: 'Level-up Focus: each card shows three dots that fill as you take it; the third pick of the same card gets the Focus look (rainbow border, "Focus x2", old amount struck through) and counts double. The first level-up with a filled dot says what the dots mean, once ever, in place of "Choose an upgrade."; never again after.',
  setup() { fresh({ elites: false, levels: true }); const was = localStorage.getItem('jellyrun.focus'); localStorage.removeItem('jellyrun.focus'); offs.push(() => (was === null ? localStorage.removeItem('jellyrun.focus') : localStorage.setItem('jellyrun.focus', was))); },   // put back after (restore)
  play() {
    const { run, menus } = G();
    const rows = [];
    const take = () => {
      run.owedCards = [[{ stat: 'health', rarity: RARITY[0], amount: 3 }]];
      run.pendingLevels = 1; run.levelUp();
      const card = document.querySelector('.jf-modal .jf-card');
      rows.push({ dots: card.querySelectorAll('.jf-dots i.on').length, focus: card.classList.contains('jf-focus'), tag: !!card.querySelector('.jf-focus-tag'), was: !!card.querySelector('.jf-was'),
        tip: /third pick counts 2x/.test(document.querySelector('.jf-modal .jf-level .sub')?.textContent || '') });
      const before = run.stats.health;
      card.click(); step(50);
      rows[rows.length - 1].gain = run.stats.health - before;
    };
    take(); take(); take(); take(); take();
    menus.close();
    const [a, b, c, d, e] = rows;
    return ok(a.dots === 0 && !a.focus && a.gain === 3 && b.dots === 1 && b.gain === 3
      && c.focus && c.tag && c.was && c.dots === 3 && c.gain === 6 && !d.focus && d.dots === 0 && d.gain === 3
      && !a.tip && b.tip && !c.tip && !d.tip && e.dots === 1 && !e.tip && localStorage.getItem('jellyrun.focus') === '1', { rows });
  },
});
story('progression/disabled-cards-never-offered', {
  about: 'A zero-weight card is excluded even when every available card is requested and randomness picks the first entry.',
  setup() {},
  play() {
    stub(Math, 'random', () => 0);
    stub(CONTENT.levelups.cards.range, 'weight', 0);
    try {
      const cards = rollCards({ bubbles: 1 }, 99, 0, 0).map((c) => c.stat);
      return ok(CONTENT.levelups.cards.bubbles.weight === 0 && cards.length === 8 && !cards.includes('bubbles') && !cards.includes('bubbleSize') && !cards.includes('range'), { cards });
    } finally { restore(); }
  },
});
story('progression/luck', {
  about: 'Luck (a level-up card) makes rarer level-up cards and treasures come up more often.',
  setup() {},
  play() {
    const share = (luck) => {
      let epic = 0, cards = 0, top = 0, treasures = 0;
      for (let i = 0; i < 1500; i++) {
        for (const c of rollCards({ bubbles: 6 }, 3, 0, luck)) { cards++; if (c.rarity.id === 'epic') epic++; }
        for (const t of rollTreasures(CONTENT.treasures, 3, luck)) { treasures++; if (t.rarity === 'epic') top++; }
      }
      return { epicCards: +(epic / cards).toFixed(3), epicTreasures: +(top / treasures).toFixed(3) };
    };
    const none = share(0), lucky = share(120);
    return ok(lucky.epicCards > none.epicCards * 1.6 && lucky.epicTreasures > none.epicTreasures * 1.4, { none, lucky });
  },
});
story('content/every-treasure-has-a-rarity', {
  about: 'Every treasure is rated common, rare, epic or legendary, every rarity has treasures, and every element is Legendary.',
  setup() {},
  play() {
    const ids = TREASURE_RARITY.map((r) => r.id), count = Object.fromEntries(ids.map((id) => [id, 0]));
    for (const t of CONTENT.treasures) count[t.rarity] = (count[t.rarity] ?? NaN) + 1;
    const plainElements = CONTENT.treasures.filter((t) => t.vocabulary.includes('element') && t.rarity !== 'legendary').map((t) => t.id);
    return ok(ids.every((id) => count[id] > 0) && Object.keys(count).length === ids.length && !plainElements.length, { ...count, plainElements });
  },
});
story('progression/regen-card-reads-every-5-seconds', {
  about: 'The Health regen level-up card gives 0.12 / 0.18 / 0.24 Health a second (common / rare / epic) and reads as Health every 5 s: +0.6, +0.9, +1.2.',
  setup() {},
  play() {
    const amounts = CONTENT.levelups.cards.regen.amounts;
    const texts = amounts.map((amount) => cardText({ stat: 'regen', amount }));
    const want = ['+0.6 Health every 5 s', '+0.9 Health every 5 s', '+1.2 Health every 5 s'];
    return ok(amounts.join() === '0.12,0.18,0.24' && texts.every((t, i) => t === want[i]), { amounts, texts });
  },
});
story('progression/health-card-says-max-health', {
  about: 'The Health level-up card reads "+5 Max Health": its current value only, with no before and after.',
  setup() {},
  play() {
    const text = cardText({ stat: 'health', amount: 5 });
    return ok(text === '+5 Max Health', { text });
  },
});
story('progression/range-card-stretches-tentacle-reach', {
  about: 'The Range card adds its percentage to Range and to Tentacle reach, and its text says Range; other cards leave reach alone.',
  setup() {},
  play() {
    const s = { ...BASE_STATS }, card = { stat: 'range', amount: 20 };
    applyCard(s, card);
    const other = { ...BASE_STATS }; applyCard(other, { stat: 'fireRate', amount: 12 });
    const grew = Math.abs(s.reach - BASE_STATS.reach * 1.2) < 1e-9 && Math.abs(s.range - BASE_STATS.range * 1.2) < 1e-9;
    return ok(grew && other.reach === BASE_STATS.reach && cardText(card) === '+20% Range', { reach: s.reach, text: cardText(card) });
  },
});
story('progression/fire-rate-scaling', {
  about: 'Fire rate cards and Kitchen Timer scale off each starting jelly\'s own base Fire rate, taper above 2.5x toward 4x, floor at 0.25x, and multiply with attack-scale afterward.',
  setup() {},
  play() {
    const close = (a, b) => Math.abs(a - b) < 1e-6;
    // Per-jelly card scaling: Prism (0.75/s) and Lightning (2.2/s) both get +12% of their own base
    fresh({ types: 'prism', elites: false, bubbles: false, lash: false });
    const pRun = G().run, p0 = pRun.baseStats.fireRate;
    applyCard(pRun.stats, { stat: 'fireRate', amount: 12 }, pRun.baseStats);
    const prismCard = close(pRun.S.fireRate, p0 * 1.12);
    // Kitchen Timer (+4% every 12 kills) scales off Prism's own base rate
    give('stopwatch');
    for (let i = 0; i < 12; i++) bus.emit('enemy_killed', { type: 'roach', pos: near(0.05, 0, 0.02), floor: G().player.position.y, r: 0.02, xp: 0 });
    const prismTimer = close(pRun.S.fireRate, p0 * 1.16);
    // Floor at 0.25x, linear at 2.5x, soft cap above 2.5x approaching 4x, attack-scale multiplies after
    pRun.stats.fireRate = -p0;
    const floored = close(pRun.S.fireRate, p0 * 0.25);
    pRun.stats.fireRate = p0 * 4;   // +300% raw -> 2.5 + 1.5*1.5/(1.5+1.5) = 3.25x
    const soft = close(pRun.S.fireRate, p0 * fireRateMult(4.04));   // +4% from Kitchen Timer
    give('sewingMachine');
    const withScale = close(pRun.S.fireRate, p0 * fireRateMult(4.04) * 2);
    // Lightning (2.2/s) gets +12% of 2.2/s, not Normal's 1.76/s
    fresh({ types: 'lightning', elites: false, bubbles: false, lash: false });
    const lRun = G().run, l0 = lRun.baseStats.fireRate;
    applyCard(lRun.stats, { stat: 'fireRate', amount: 12 }, lRun.baseStats);
    const lightCard = close(lRun.S.fireRate, l0 * 1.12);
    return ok(prismCard && prismTimer && floored && soft && withScale && lightCard,
      { prismCard, prismTimer, floored, soft, withScale, lightCard });
  },
});
story('progression/regen', {
  about: 'Health regen (a card or Hand Cream) refills health every second.',
  setup() { fresh({ elites: false, lash: false, bubbles: false }); tp(3.2, 0.05, 3.0, 0); G().run.stats.regen = 0.5; G().run.health = 10; },
  play() { step(60 * 4); const m = G().run.health; return ok(Math.abs(m - 12) < 0.05, { health: +m.toFixed(2) }); },
});
story('progression/dodge', {
  about: 'Dodge % makes that share of hits miss (starts at 0, capped at 60).',
  setup() { fresh({ elites: false, lash: false, bubbles: false, hurt: true }); tp(3.2, 0.05, 3.0, 0); G().run.stats.dodge = 50; },
  play() {
    const { run } = G();
    let missed = 0;
    for (let i = 0; i < 200; i++) { run.health = 50; run.iFrames = 0; bus.emit('damage_taken', { targetId: PLAYER, amount: 1, source: 'story' }); if (run.health === 50) missed++; }
    run.stats.dodge = 500;
    return ok(missed > 70 && missed < 130 && run.S.dodge === 60, { missed, of: 200, capped: run.S.dodge });
  },
});
story('progression/dodge-diminishes', {
  about: 'Dodge level-ups have diminishing returns: each pick closes the same share of the gap to the 60% cap (Common +8.5% at 0 Dodge, +4.3% at 30), so twelve picks in a row each still add some Dodge and never reach 60. Dodge from treasures (Odd Sock) counts toward the gap, and once treasures alone reach 60 the card is no longer offered.',
  setup() { fresh({ elites: false, lash: false, levels: true }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { run, menus } = G();
    for (const [k, c] of Object.entries(CONTENT.levelups.cards)) if (k !== 'dodge') stub(c, 'weight', 0);   // only Dodge is offered
    stub(CONTENT.levelups.rarities, 'rare', 0); stub(CONTENT.levelups.rarities, 'epic', 0);   // always Common
    const pick = () => {
      run.pendingLevels = 1; run.challenges.cards = {};   // (not a Focus pick: that one counts double)
      run.levelUp();
      const card = document.querySelector('.jf-modal .jf-card'), text = card.querySelector('.ui-card-name').textContent;
      const was = run.S.dodge;
      card.click();
      step(50);
      return { text, gain: +(run.S.dodge - was).toFixed(2) };
    };
    const picks = [];
    for (let i = 0; i < 12; i++) picks.push(pick());
    const gains = picks.map((p) => p.gain), top = run.S.dodge;
    const shrinking = gains.every((g, i) => g > 0 && (i === 0 || g < gains[i - 1]));
    const reads = picks.every((p) => p.text === `+${p.gain}% Dodge`);
    run.stats.dodge = 0; give('sock');   // 8% from the Odd Sock, which lifts the cap to 65: the first card gives 8.5 x 57/65 = 7.5
    const sock = pick();
    menus.close();
    const atCap = rollCards(run.stats, 3, 0, 0, { ...run.S, dodge: run.S.dodgeCap }).length;   // treasures alone at the (Sock's 65) cap: no Dodge card at all
    return ok(gains[0] === 8.5 && picks[0].text === '+8.5% Dodge' && shrinking && reads && top < 60 && sock.gain === 7.5 && atCap === 0, { gains, top: +top.toFixed(1), sock, atCap });
  },
});
story('progression/level-curve', {
  about: 'The first seven level-ups need 3, 9, 16, 26, 38, 53 and 70 XP; after them each needs 1.14x the last (80, 91, 104…). XP that brings a well-played run to the end of each act (run log, Dec 2026) is 7, 6, 5 and 4 level-ups. Three cockroaches (1 XP each) is level 2.',
  setup() { fresh({ elites: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { run } = G(), curve = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(xpToNext);
    let killed = 0;
    for (let k = 0; k < 3; k++) {
      const e = spawn('roach', near(0, -0.15), { still: true, hp: 1 });
      step(240, () => e.dead);
      if (e.dead) killed++;
      tp(e.pos.x, 0.05, e.pos.z);                  // swim over to where it burst and pick up the XP
      step(120);
    }
    const roaches = run.level, ends = [237, 1009, 2119, 4016].map((all) => { fresh({ elites: false }); G().run.gainXp(all); return G().run.level; });
    const ok1 = curve.join() === '3,9,16,26,38,53,70,80,91,104' && killed === 3 && roaches === 2 && ends.join() === '8,14,19,23';
    return ok(ok1, { curve, killed, roaches, ends });
  },
});

story('movement/jump-feel', {
  about: 'The jump, tuned like a platformer\'s: held, it reaches its full height (20 cm) with a beat of hang at the top, then drops in clearly less time than it rose; tapped (let go early) it\'s a short hop; a press just before landing jumps on touchdown (buffer). The bell stretches up at takeoff and squashes flat on landing; takeoff pops droplets with a bloop, and a real landing leaves a splash mark on the floor.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); step(30); },
  play() {
    const { player, input, fx, run } = G(), y0 = player.position.y, splats = () => fx.splats.filter((s) => s.alive).length;
    let jumps = 0; const oj = run.player.onJump; run.player.onJump = () => { jumps++; oj(); };
    const jump = (holdFrames) => {
      const start = player.position.y; let peak = start, up = 0, down = 0, stretch = 1;
      input.keys.add('Space'); input.jumpQueued = true;
      for (let i = 0; i < 240; i++) {
        if (i === holdFrames) input.keys.delete('Space');
        step(1);
        stretch = Math.max(stretch, player.avatar.squash.scale.y);
        if (player.position.y > peak) { peak = player.position.y; up = i; }
        if (i > 2 && player.grounded) { down = i - up; break; }
      }
      input.keys.delete('Space');
      return { height: +(peak - start).toFixed(3), up, down, stretch: +stretch.toFixed(3) };
    };
    const s0 = splats(), full = jump(999), splash = splats() > s0;
    let squash = 1; for (let i = 0; i < 12; i++) { step(1); squash = Math.min(squash, player.avatar.squash.scale.y); }
    step(30);
    const hop = jump(4);
    step(30);
    // the buffer: jump, and press again just before touching down; it jumps again on landing
    input.jumpQueued = true; step(1);
    step(240, () => player.velocity.y < 0 && player.position.y - y0 < 0.012);
    const before = jumps; input.jumpQueued = true;
    step(20);
    const buffered = jumps === before + 1 && player.velocity.y > 0.2;
    run.player.onJump = oj;
    return ok(full.height > 0.19 && full.height < 0.23 && full.down < full.up * 0.85 && hop.height < full.height * 0.6 && buffered && splash && full.stretch > 1.08 && squash < 0.94,
      { full, hop, buffered, splash, squash: +squash.toFixed(3) });
  },
});

story('progression/attack-damage-scaling', {
  about: 'Percent Attack damage multiplies (Base + Flat), situational hit bonuses (Reading Glasses, Oven Mitt, Rolling Pin, Crit) add into one bucket while Crit multiplies on top, and level-up cards scale off each jelly type\'s own base stats.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const { run } = G();
    // 1. (Base + Flat) x (1 + %AttackDamage): Normal (7) + 3 flat = 10, x 1.5 (Shot Glass) = 15
    run.stats.bubbleDamage += 3;
    give('shotGlass');
    const flatTimesPct = run.S.bubbleDamage;
    run.owned.clear(); run.stats.bubbleDamage = BASE_STATS.bubbleDamage;

    // 2. Consolidated situational bucket: Reading Glasses (+30%) + Oven Mitt (+30%) + Rolling Pin (+50%) = 1 + 1.1 = 2.1x
    give('readingGlasses', 'ovenMitt', 'rollingPin');
    run.stats.shield = 6; run.shield.max = 6; run.shield.hp = 6;
    const roach = spawn('roach', near(0.08, 0), { still: true, hp: 1000 });
    step(2);
    bus.emit('damage_taken', { targetId: roach.id, amount: 10, source: 'story' });
    const stacked = +(1000 - roach.hp).toFixed(4);
    roach.hp = 1000;
    bus.emit('damage_taken', { targetId: roach.id, amount: 10 * 3, source: 'story', feedback: { crit: true } });
    const critStacked = +(1000 - roach.hp).toFixed(4);

    // 3. Per-jelly card scaling: Prism (base 12, rate 0.75) vs Plunder (base 5, rate 1.45)
    const prismBase = jellyStats('prism'), plunderBase = jellyStats('plunder');
    const prismStats = { ...prismBase };
    applyCard(prismStats, { stat: 'bubbleDamage', amount: 12 }, prismBase);
    applyCard(prismStats, { stat: 'fireRate', amount: 12 }, prismBase);
    const plunderStats = { ...plunderBase };
    applyCard(plunderStats, { stat: 'bubbleDamage', amount: 12 }, plunderBase);
    applyCard(plunderStats, { stat: 'fireRate', amount: 12 }, plunderBase);
    const prismDmgPct = +((prismStats.bubbleDamage / prismBase.bubbleDamage - 1) * 100).toFixed(4);
    const plunderDmgPct = +((plunderStats.bubbleDamage / plunderBase.bubbleDamage - 1) * 100).toFixed(4);
    const prismRatePct = +((prismStats.fireRate / prismBase.fireRate - 1) * 100).toFixed(4);
    const plunderRatePct = +((plunderStats.fireRate / plunderBase.fireRate - 1) * 100).toFixed(4);

    return ok(
      Math.abs(flatTimesPct - 15) < 1e-6
      && Math.abs(stacked - 21) < 1e-6
      && Math.abs(critStacked - 63) < 1e-6
      && Math.abs(prismDmgPct - 12) < 1e-6 && Math.abs(plunderDmgPct - 12) < 1e-6
      && Math.abs(prismRatePct - 12) < 1e-6 && Math.abs(plunderRatePct - 12) < 1e-6,
      { flatTimesPct, stacked, critStacked, prismDmgPct, plunderDmgPct, prismRatePct, plunderRatePct },
    );
  },
});

