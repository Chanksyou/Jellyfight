// Stories: the one-of-a-kind Epic Treasures (content/treasures.kdl, "one of a kind" at its end) and the
// words they brought: fall-slow (Feather), high-damage (Step Stool), focus-ramp copies adding (Dartboard),
// ripen-xp (Cheese Wedge), wall-spring (Doorstop), attack-scale (Metronome, Sewing Machine), heal-on-treasure (Get Well Card).
import { bus } from '../events.js';
import { sfx } from '../sfx.js';
import { juice } from '../juice.js';
import { LOOK } from '../look.js';
import { CONTENT, compileTreasures } from '../content.js';
import { parse } from '../kdl.js';
import { G, V, give, hitJelly, near, ok, record, roachAt, setupFight, spy, step, story, stub, tp, withElement } from './kit.js';
import { TREASURES } from '../stats.js';

// the error a word's mistake throws, or null if it compiles
const mistake = (src) => { try { compileTreasures(parse(`treasure "x" name="X" icon="x" text="x" {\n${src}\n}`, 't.kdl'), 't.kdl'); return null; } catch (e) { return e.message; } };

// a held jump from where the jelly stands: how high it rises, frames up and down, and the fastest fall
function jump() {
  const { player, input } = G(), start = player.position.y;
  let peak = start, up = 0, down = 0, fastest = 0;
  input.keys.add('Space'); input.jumpQueued = true;
  for (let i = 0; i < 400; i++) {
    step(1);
    if (player.position.y > peak) { peak = player.position.y; up = i; }
    fastest = Math.min(fastest, player.velocity.y);
    if (i > 2 && player.grounded) { down = i - up; break; }
  }
  input.keys.delete('Space');
  return { height: +(peak - start).toFixed(3), up, down, fastest: +fastest.toFixed(3) };
}

story('treasures/fall-slow', {
  about: 'fall-slow 0.4 (Feather): a jump rises as high and as fast as before, but the fall takes about 2.5x as long and is never faster than 40% of the usual; no mid-air jump comes with it; scale 0 or 1 is a mistake.',
  setup() { setupFight({ bubbles: false, lash: false }); step(30); },
  play() {
    const { run } = G();
    const plain = jump();
    step(20);
    give('feather');
    step(2);
    const feather = jump(), ratio = +(feather.down / plain.down).toFixed(2), speed = +(feather.fastest / plain.fastest).toFixed(2);
    return ok(Math.abs(feather.height - plain.height) < 0.004 && Math.abs(feather.up - plain.up) <= 1 && ratio > 2.1 && ratio < 2.9 && speed <= 0.42
      && run.mods.extraJumps === 0 && !!mistake('fall-slow 0') && !!mistake('fall-slow 1'), { plain, feather, ratio, speed });
  },
});

story('treasures/high-damage', {
  about: 'high-damage 6 step=0.05 most=90 (Step Stool): a hit does +6% for every whole 5 cm your feet are above the bug\'s (25 cm: +30%), up to +90% (1 m); level with it, nothing; Burn and other damage over time get nothing; an Elite or the Boss counts too; most below percent is a mistake.',
  setup() { setupFight({ bubbles: false, lash: false }); give('stepStool'); roachAt(0.1, 0); },
  play() {
    step(1);
    const { enemies, player } = G(), e = enemies.list[0], got = [];
    const elite = enemies.addProxy({ position: e.pos.clone(), r: 0.03, damage: (n) => got.push(n) });
    e.hp = e.maxHp = 1000;
    const at = (bug, up, feedback = {}) => {
      const y = player.position.y;
      player.position.y = bug.pos.y + up;
      const hp0 = bug.hp, n0 = got.length;
      bus.emit('damage_taken', { targetId: bug.id, amount: 10, source: 'story', feedback });
      player.position.y = y;
      return +(bug.proxy ? got[n0] : hp0 - bug.hp).toFixed(4);
    };
    const level = at(e, 0), low = at(e, 0.03), mid = at(e, 0.25), top = at(e, 1), tick = at(e, 0.25, { tick: true }), boss = at(elite, 0.25);
    return ok(level === 10 && low === 10 && mid === 13 && top === 19 && tick === 10 && boss === 13 && !!mistake('high-damage 6 most=5') && !!mistake('high-damage 0'),
      { level, low, mid, top, tick, boss });
  },
});

story('treasures/dartboard', {
  about: 'focus-ramp 0.15 most=0.6 (Dartboard) on the Tentacle jelly: stings in a row on one bug do 1, 1.15, 1.3, 1.45, 1.6, 1.6x, an Elite or the Boss too, and a sting on another bug starts over; with Normal\'s Rapid Pop the two add (0.3 a hit, up to 1.8).',
  setup() { setupFight({ types: 'tentacle', bubbles: false, lash: false }); give('dartboard'); roachAt(0.06, 0); roachAt(-0.06, 0); },
  play() {
    step(2);
    const { run, enemies, player } = G(), [a, b] = enemies.list, got = [];
    for (const e of [a, b]) e.hp = e.maxHp = 9999;
    const elite = enemies.addProxy({ position: a.pos.clone(), r: 0.03, damage: (n) => got.push(n) });
    run.lash.mods = run.mods;
    const sting = (e) => {
      const hp0 = e.hp, n0 = got.length;
      run.lash.land({ hits: {}, target: e, dmg: 10, main: true }, player.position, enemies.center(e));
      return +(e.proxy ? got[n0] : hp0 - e.hp).toFixed(3);
    };
    const seq = [1, 2, 3, 4, 5, 6].map(() => sting(a)), other = sting(b), back = sting(a);
    const boss = [1, 2, 3, 4, 5].map(() => sting(elite));
    const one = { ...run.mods.focusRamp };
    run.upgrades = ['rapidPop'];
    const both = { ...run.mods.focusRamp };
    const want = [10, 11.5, 13, 14.5, 16, 16];
    return ok(seq.every((x, i) => Math.abs(x - want[i]) < 0.01) && other === 10 && back === 10 && Math.abs(boss[4] - 16) < 0.01
      && Math.abs(one.step - 0.15) < 1e-9 && Math.abs(both.step - 0.3) < 1e-9 && Math.abs(both.most - 1.8) < 1e-9, { seq, other, back, boss, one, both });
  },
});

story('treasures/ripen-xp', {
  about: 'ripen-xp time=45 bonus=0.5 (Cheese Wedge): 10 XP left on the floor is still 10 at 44.5 s, ripe and worth 15 by 46 s (bigger, in the ripe gold) and pays 15 when picked up; XP picked up at 5 s pays its plain 10; without the Treasure nothing ripens; time 0 is a mistake.',
  setup() { setupFight({ bubbles: false, lash: false }); step(2); },
  play() {
    const { run } = G(), X = run.xpDrops, paid = [];
    stub(run, 'gainXp', (n) => paid.push(n));
    const total = () => X.list.reduce((s, d) => s + d.value, 0);
    const lay = (t) => { X.clear(); X.drop(near(0.6, 0.6), 10); for (const d of X.list) d.t = t; };
    const collect = () => { const n = paid.length; X.magnetAll = true; step(180, () => { X.magnetAll = true; return paid.length > n && !X.list.length; }); return paid.slice(n).reduce((s, v) => s + v, 0); };
    lay(44); step(30);
    const plain = total();   // no Cheese Wedge: 44.5 s and nothing ripens
    give('cheeseWedge'); step(2);
    lay(44); step(30);
    const early = total(), earlyRipe = X.list.some((d) => d.ripe);
    step(90);
    const late = total(), ripe = X.list.length > 0 && X.list.every((d) => d.ripe && d.m.material === X.ripeMat && d.k > 1.2);
    const pay = collect();
    lay(5); step(2);
    const young = collect();
    return ok(plain === 10 && early === 10 && !earlyRipe && late === 15 && ripe && pay === 15 && young === 10 && !!mistake('ripen-xp time=0'),
      { plain, early, earlyRipe, late, ripe, pay, young });
  },
});

story('treasures/ripen-xp-pulse', {
  about: 'The moment XP ripens (Cheese Wedge) it swells once and settles at its ripe size, with one glow that fades; under Reduce effects only a dimmer glow, no swell. A drop flying to you when it ripens is no different.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const see = (calm) => {
      setupFight({ bubbles: false, lash: false });
      const { run } = G(), X = run.xpDrops, R = X.ripeMat.emissive, glows = [], real = run.fx.glow.emit;
      stub(juice, 'calm', calm);
      give('cheeseWedge'); step(2);
      X.clear(); X.drop(near(0.5, 0.4), 5); const d = X.list[0]; d.t = 44.5; d.vel.set(0, 0, 0);
      stub(run.fx.glow, 'emit', function (p, c, s0, s1, life, a, ...rest) { if (c === R) glows.push(a); return real.call(this, p, c, s0, s1, life, a, ...rest); });
      step(60, () => d.ripe);
      let peak = 0, end = 0;
      step(60, (i) => { const s = d.m.scale.x; peak = Math.max(peak, s); if (i > 32) end = Math.max(end, s); });
      return { ripe: d.ripe, peak: +peak.toFixed(2), end: +end.toFixed(2), glows };
    };
    const full = see(false), calm = see(true), settled = LOOK.num('xp-ripe-scale', 1.28) * 1.09;   // (its usual bob is 8%)
    return ok(full.ripe && calm.ripe && full.peak > settled * 1.2 && full.end <= settled && calm.peak <= settled && full.glows.length === 1 && calm.glows.length === 1 && calm.glows[0] < full.glows[0], { full, calm, settled });
  },
});

// the jelly 8 cm from the nearest wall or furniture round the fight's start, the camera facing it; the way to it
function facingWall() {
  const { world, tpc } = G(), o = V(3.2, 0.06, 3.0);
  let best = null;
  for (let i = 0; i < 16; i++) {
    const a = i / 16 * Math.PI * 2, d = V(Math.sin(a), 0, Math.cos(a)), hit = world.cast(o, d, 3);
    if (hit && (!best || hit.distance < best.dist)) best = { d, dist: hit.distance };
  }
  const at = o.clone().addScaledVector(best.d, best.dist - 0.08);
  tp(at.x, 0.05, at.z, Math.atan2(-best.d.x, -best.d.z));
  tpc.yaw = Math.atan2(-best.d.x, -best.d.z);
  return best.d;
}
// swim forward (toward the wall) for up to n frames, until `until`
function swim(n, until) { const { input } = G(); input.keys = new Set(['KeyW']); const i = step(n, until); input.keys = new Set(); return i; }

story('treasures/wall-spring', {
  about: 'wall-spring (Doorstop): swimming into a wall springs the jelly back off it, +60% Move speed for 1.5 s and 0.4 s where it can\'t be hurt; again within 4 s does nothing, after 4 s (3 s with Pocket Watch) it springs again; standing still against it does nothing; cooldown 0 is a mistake.',
  setup() { setupFight({ bubbles: false, lash: false }); give('doorstop'); step(2); },
  play() {
    const { run, player } = G(), base = run.S.moveSpeed, into = facingWall();
    step(10);
    const still = run.wallSpeedT;   // standing next to it: nothing
    let away = 0;
    const hitAt = swim(90, () => run.wallSpeedT > 0);
    away = player.velocity.x * into.x + player.velocity.z * into.z;   // < 0: going away from the wall
    const fast = +(run.S.moveSpeed / base).toFixed(3), safe = run.iFrames;
    hitJelly(5);
    const unhurt = run.health === run.S.health;
    step(100);
    const slowAgain = +(run.S.moveSpeed / base).toFixed(3);
    facingWall(); swim(40);
    const early = run.t < run.wallSpringAt - 1.5 && run.wallSpeedT === 0;   // within the cooldown: no second spring
    run.wallSpringAt = run.t;   // the cooldown runs out
    swim(90, () => run.wallSpeedT > 0);
    const again = run.wallSpeedT > 0, cd = +(run.wallSpringAt - run.t).toFixed(2);
    give('pocketWatch'); step(1);
    run.wallSpringAt = 0; run.wallSpeedT = 0; facingWall(); swim(90, () => run.wallSpeedT > 0);
    const watch = +(run.wallSpringAt - run.t).toFixed(2);
    return ok(still === 0 && hitAt < 90 && away < 0 && fast === 1.6 && safe >= 0.35 && unhurt && slowAgain === 1 && early && again && cd > 3.8 && cd <= 4 && watch > 2.8 && watch <= 3
      && !!mistake('wall-spring cooldown=0'), { still, hitAt, away, fast, safe, unhurt, slowAgain, early, again, cd, watch });
  },
});

story('treasures/attack-scale', {
  about: 'attack-scale (Metronome, Sewing Machine): Metronome halves Fire rate, makes Attack size 1.5x and a bubble 2.5x the damage (Treasures that go off on a hit keep your Attack damage); Sewing Machine doubles Fire rate and makes a tentacle sting or a Fire shot 0.55x; both together: Fire rate as before, 1.375x damage; all 1 or rate 0 is a mistake.',
  setup() { setupFight({ types: 'normal', bubbles: false, lash: false }); roachAt(0, -0.15); step(2); },
  play() {
    const { run, player } = G(), B = run.bubbles, shots = [];
    const blow = B.blow.bind(B), shoot = B.shoot.bind(B);
    stub(B, 'blow', (o, t, x) => { shots.push(x.dmg); return blow(o, t, x); });
    stub(B, 'shoot', (o, t, x) => { shots.push(x.dmg); return shoot(o, t, x); });
    const at = () => player.position.clone().setY(player.position.y + 0.04);
    const bubble = () => { shots.length = 0; B.volley(at(), run.S, run.mods); return shots[0]; };
    const fire = () => { shots.length = 0; B.elementVolley('fire', run.mods.element.fire, at(), run.S, run.mods); return shots[0]; };
    withElement('fire');
    const s0 = { rate: run.S.fireRate, size: run.S.bubbleSize, dmg: run.S.bubbleDamage, bubble: bubble(), fire: fire() };
    give('metronome'); step(1); withElement('fire');
    const m = { rate: run.S.fireRate / s0.rate, size: run.S.bubbleSize / s0.size, dmg: run.S.bubbleDamage / s0.dmg, bubble: bubble() / s0.bubble };
    give('sewingMachine'); step(1); withElement('fire');
    const both = { ...run.mods.attackScale, rate: run.S.fireRate / s0.rate, fire: fire() / s0.fire };
    const r = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, +v.toFixed(4)]));
    const near1 = (a, b) => Math.abs(a - b) < 1e-3;
    // Sewing Machine alone on the Tentacle jelly: twice the lashes a second, each sting 0.5x
    setupFight({ types: 'tentacle', bubbles: false, lash: false }); step(2);
    const t0 = { ...run.tentacleStats };
    give('sewingMachine'); step(1);
    const t1 = run.tentacleStats, tent = { speed: t1.tentacleSpeed / t0.tentacleSpeed, dmg: t1.tentacleDamage / t0.tentacleDamage };
    return ok(near1(m.rate, 0.5) && near1(m.size, 1.5) && near1(m.dmg, 1) && near1(m.bubble, 2.5)
      && near1(both.rate, 1) && near1(both.dmg, 1.375) && near1(both.size, 1.5) && near1(both.fire, 1.375)
      && near1(tent.speed, 2) && near1(tent.dmg, 0.55)
      && !!mistake('attack-scale') && !!mistake('attack-scale rate=0'), { m: r(m), both: r(both), tent: r(tent) });
  },
});

story('treasures/idle-flash', {
  about: 'idle-flash (Camera Flash): with nothing in range the charge fills to 3 s; the next hit flashes where it lands: that bug, one 20 cm from it and an Elite there take 5x Attack damage and the bugs are Stunned 1.2 s, one 40 cm from it is untouched, and the charge starts again; an Elite hit on its own sets it off too; part charged, a hit flashes nothing and keeps what it has; the slow Prism Jelly fighting nonstop never charges; charge 0 is a mistake.',
  setup() { setupFight({ types: 'normal', lash: false }); give('cameraFlash'); step(2); },
  play() {
    let log = record('damage_taken');
    const { run, enemies } = G(), flashes = () => log.filter((d) => d.source === 'flash'), got = [];
    step(260);
    const full = +run.flashT.toFixed(2);
    const a = roachAt(0, -0.2), beside = roachAt(0.2, -0.2), far = roachAt(0.45, -0.2);
    enemies.addProxy({ position: a.pos.clone().add(V(0, 0, -0.1)), r: 0.03, damage: (n) => got.push(n) });
    step(120, () => flashes().length > 0);
    const hit = flashes().map((d) => d.targetId), dmg = +(flashes()[0]?.amount / run.S.bubbleDamage).toFixed(3), stun = +beside.stunT.toFixed(2), after = run.flashT;
    // an Elite alone: a hit on it sets it off too
    setupFight({ types: 'normal', lash: false }); give('cameraFlash'); step(2); run.flashT = 3; step(2);
    const solo = { position: a.pos.clone(), r: 0.03, hp: 1e5, maxHp: 1e5, damage(n) { this.hp -= n; } }, eliteAt = enemies.addProxy(solo); log = record('damage_taken');
    step(200, () => flashes().length > 0);
    const elite = flashes().length === 1 && flashes()[0].targetId === eliteAt.id;
    setupFight({ types: 'normal', lash: false }); give('cameraFlash'); step(2); roachAt(0, -0.2); log = record('damage_taken');
    // part of a charge: nothing yet, and it is kept
    log.length = 0; run.flashT = 1.5; step(90);
    const part = { hits: log.filter((d) => d.source === 'bubble').length, flashes: flashes().length, kept: run.flashT };
    // the Prism Jelly, always firing at a bug in range: never charges
    setupFight({ types: 'prism', lash: false }); give('cameraFlash'); roachAt(0, -0.15); step(2);
    let most = 0;
    step(360, () => { most = Math.max(most, run.flashT); });
    return ok(full === 3 && hit.includes(a.id) && hit.includes(beside.id) && !hit.includes(far.id) && got.length > 0 && elite && dmg === 5 && stun >= 1.1 && after < 0.1
      && part.hits > 0 && !part.flashes && part.kept >= 1.5 && most < 0.25 && !!mistake('idle-flash charge=0') && !!mistake('idle-flash radius=0'),
    { full, hit: hit.length, got, elite, dmg, stun, after, part, most: +most.toFixed(3) });
  },
});

story('treasures/idle-flash-long-range', {
  about: 'idle-flash (Camera Flash) goes off at whatever your next hit lands on, however far your Range reaches (3 Drinking Straws, a bug 45 cm away), and for each kind of attack: Fire\'s shot and a tentacle\'s sting too.',
  setup() {},
  play() {
    const out = {};
    for (const [type, z] of [['normal', -0.45], ['fire', -0.2], ['tentacle', -0.08]]) {
      setupFight({ types: type }); give('cameraFlash', 'straw', 'straw', 'straw'); step(2);
      const { run } = G(), log = record('damage_taken'); run.flashT = 3; step(2);
      const bug = roachAt(0, z); step(200, () => log.some((d) => d.source === 'flash'));
      const hit = log.filter((d) => d.source === 'flash'); out[type] = hit.length === 1 && hit[0].targetId === bug.id && Math.abs(hit[0].amount / run.S.bubbleDamage - 5) < 1e-6;
    }
    return ok(out.normal && out.fire && out.tentacle, out);
  },
});

story('treasures/spread-statuses', {
  about: 'spread-statuses count=3 range=0.2 (Domino): a bug dying Marked, Chilled, Burning, with 3 Poison stacks and 2 Bleed stacks passes all of them to the 3 nearest bugs within 20 cm, not a 4th a little farther, one 32 cm away or an Elite beside it; a bug dying with no status passes nothing; count 0 is a mistake.',
  setup() { setupFight({ bubbles: false, lash: false }); give('domino'); step(2); },
  play() {
    const { run, enemies } = G(), B = run.bubbles, L = run.lash, clacks = [];
    stub(sfx, 'dominoClack', (n) => clacks.push(n));
    const dead = roachAt(0, -0.25, { still: true, hp: 5 });
    const at = (dx, dz) => roachAt(dx, -0.25 + dz);
    const near3 = [at(0.07, 0), at(-0.08, 0), at(0, -0.09)], fourth = at(0.12, -0.12), far = at(0.32, 0);
    const got = [], elite = enemies.addProxy({ position: dead.pos.clone().add(V(0, 0, 0.05)), r: 0.03, damage: (n) => got.push(n) });
    bus.emit('status_applied', { targetId: dead.id, status: 'mark', duration: 4, more: 0.5 });
    bus.emit('status_applied', { targetId: dead.id, status: 'chill', duration: 3 });
    B.ignite(dead, 10, null); B.poison(dead, 10, null, 3); L.bleed(dead, 2, { stacks: 5, dps: 0.25, time: 3 }, 10);
    bus.emit('damage_taken', { targetId: dead.id, amount: 999, source: 'story' });
    const has = (e) => ({ mark: e.markT > 0, chill: e.chillT > 0, burn: B.burning.get(e)?.t > 0, poison: B.poisoned.get(e)?.n === 3, bleed: L.venom.get(e)?.stacks === 2 });
    const all = (e) => Object.values(has(e)).every(Boolean), none = (e) => !Object.values(has(e)).some(Boolean);
    const plain = roachAt(0.05, 0.1, { still: true, hp: 5 }), n0 = clacks.length;
    bus.emit('damage_taken', { targetId: plain.id, amount: 999, source: 'story' });
    return ok(dead.dead && near3.every(all) && none(fourth) && none(far) && !got.length && clacks[0] === 3 && clacks.length === n0
      && !!mistake('spread-statuses count=0'), { near: near3.map(has), fourth: has(fourth), far: has(far), clacks });
  },
});

story('treasures/domino-status-colour-cascade', {
  about: 'Domino, how it looks: the streaks and tipping tiles from a dying bug take the colour of the status that went (Burn orange, Chill pale blue, a Stun-only bug yellow), one bug a beat (0.04 s) after the last, each tile standing on the floor and tipping over.',
  setup() { setupFight({ bubbles: false, lash: false }); give('domino'); step(2); },
  play() {
    const { run } = G(), Lk = run.gadgets.looks, B = run.bubbles;
    const tiles = () => Lk.pools.tag.filter((p) => p.alive && p.kind === 'tile');
    const kill = (setup) => { const dead = roachAt(0, -0.25, { still: true, hp: 5 }); [0.06, -0.07, 0.08].forEach((dx, i) => roachAt(dx, -0.25 + (i === 2 ? 0.05 : 0), { still: true })); setup(dead); bus.emit('damage_taken', { targetId: dead.id, amount: 999, source: 'story' }); };
    kill((d) => B.ignite(d, 10, null));
    const first = tiles().length; step(3); const second = tiles().length; step(3); const burn = tiles().map((p) => '#' + p.m.userData.color.getHexString());
    const up = tiles()[0]?.m.rotation.x; step(12); const tipped = Math.abs(tiles()[0]?.m.rotation.x ?? 0) > 1.2;
    step(30); Lk.reset(); for (const e of [...G().enemies.list]) e.dead || bus.emit('damage_taken', { targetId: e.id, amount: 9999, source: 'story' }); step(30); Lk.reset();
    kill((d) => bus.emit('status_applied', { targetId: d.id, status: 'stun', duration: 2 })); step(6);
    const stun = tiles().map((p) => '#' + p.m.userData.color.getHexString());
    return ok(first === 1 && second >= 2 && burn.length === 3 && burn.every((c) => c === '#ffa65a') && tipped && stun.length >= 1 && stun.every((c) => c === '#fff27a'), { first, second, burn, up, tipped, stun });
  },
});

const modal = () => document.querySelector('.jf-modal');
const skipBtn = () => modal().querySelector('[data-skip]'), rerollBtn = () => modal().querySelector('[data-act="reroll"]');
const cardNames = () => [...modal().querySelectorAll('.jf-card')].map((c) => c.textContent).join('|');

story('treasures/skip-treasure', {
  about: 'skip-treasure (Price Tag): without it a chest pick has no Skip; with it the Skip button names what it gives, and a skip adds +1 Attack damage, +5% of the starting Fire rate and +3 max Health (healed too), kept into the next act; Store Coupon\'s extra pick still comes after a skip; skipping the Legendary pick pays too; nothing in it is a mistake.',
  setup() { setupFight({ bubbles: false, lash: false }); step(2); },
  play() {
    const { run, menus } = G();
    run.pickTreasure();
    const none = !skipBtn();
    modal().querySelector('.jf-card').click(); step(40);
    give('priceTag'); step(1);
    const s0 = { dmg: run.S.bubbleDamage, rate: run.S.fireRate, health: run.S.health, hp: run.health };
    run.pickTreasure();
    const words = skipBtn()?.textContent || '';
    skipBtn().click(); step(40);
    const s1 = { dmg: run.S.bubbleDamage - s0.dmg, rate: run.S.fireRate - s0.rate, health: run.S.health - s0.health, hp: run.health - s0.hp };
    const want = run.baseStats.fireRate * 0.05;
    // Store Coupon: the first chest of the act offers one more pick, even after a skip
    run.actTreasuresOpened = 0; give('storeCoupon'); step(1);
    run.pickTreasure();
    skipBtn().click(); step(40);
    const coupon = /Store Coupon/.test(modal().querySelector('h2')?.textContent || '') && !modal().hidden;
    if (coupon) { skipBtn().click(); step(40); }
    run.pickLegendary('A Legendary treasure', 'x', () => run.resume());
    const dmg2 = run.S.bubbleDamage;
    skipBtn()?.click(); step(40);
    const legendary = Math.abs(run.S.bubbleDamage - dmg2 - 1) < 1e-9;
    const kept = run.carryOver().grown.bubbleDamage >= 3;
    menus.close();
    return ok(none && /\+1 Attack damage, \+5% Fire rate, \+3 max Health/.test(words) && Math.abs(s1.dmg - 1) < 1e-9 && Math.abs(s1.rate - want) < 1e-9 && s1.health === 3 && s1.hp >= 3
      && coupon && legendary && kept && !!mistake('skip-treasure dmg=0 rate=0 health=0'), { none, words, s1, want, coupon, legendary, kept });
  },
});

story('treasures/treasure-reroll', {
  about: 'treasure-reroll (Receipt): without it a chest pick has no Reroll; taking it mid-act gives a reroll at once (1 → 2); a chest\'s Reroll swaps the cards, spends a reroll (greyed out at 0) and isn\'t another chest opened; the Legendary pick rerolls too; the next act starts with 2; a reload keeps what was left; extra 1.5 is a mistake.',
  setup() { setupFight({ bubbles: false, lash: false }); step(2); },
  play() {
    const { run, menus } = G();
    run.pickTreasure();
    const none = !rerollBtn();
    menus.close(); run.ui.modal.hidden = true;
    const r0 = run.rerolls;
    // take the Receipt from a pick, as a player would
    run.offer('A Treasure', 'x', [{ ...CONTENT.treasures.find((t) => t.id === 'receipt'), tier: null }]);
    modal().querySelector('.jf-card').click(); step(40);
    const now = run.rerolls, chests = run.chestsOpened;
    run.pickTreasure();
    const before = cardNames(), opened = run.chestsOpened;
    let changed = false;
    for (let i = 0; i < 2 && rerollBtn() && !rerollBtn().disabled; i++) { rerollBtn().click(); changed ||= cardNames() !== before; }
    const spent = run.rerolls === 0 && rerollBtn().disabled && run.chestsOpened === opened && run.challenges.rerolls >= 2;
    modal().querySelector('.jf-card').click(); step(40);
    run.rerolls = 1;
    run.pickLegendary('A Legendary treasure', 'x', () => run.resume());
    const legendBefore = cardNames(); rerollBtn()?.click();
    const legend = run.rerolls === 0 && cardNames() !== legendBefore;
    skipBtn()?.click(); step(40);
    stub(run, 'carry', run.carryOver()); run.start();
    const nextAct = run.rerolls;
    run.rerolls = 1;
    const kept = run.progress().rerolls;
    menus.close();
    return ok(none && r0 === 1 && now === 2 && chests >= 1 && changed && spent && legend && nextAct === 2 && kept === 1 && !!mistake('treasure-reroll extra=1.5'),
      { none, r0, now, changed, spent, legend, nextAct, kept });
  },
});

story('treasures/extra-rerolls', {
  about: 'extra-rerolls (Cassette Tape): taking it mid-act adds 2 rerolls at once (1 → 3) without enabling Treasure-pick rerolls; all 3 can be used consecutively on one level-up (button enabled until 0, then disabled, card log records 3); a second copy adds 2 more and carries into the next act (5); a reload keeps what was left; count 0 or 1.5 is a mistake.',
  setup() { setupFight({ bubbles: false, lash: false, levels: true }); step(2); },
  play() {
    const { run, menus } = G();
    const takeTape = () => {
      run.offer('A Treasure', 'x', [{ ...CONTENT.treasures.find((t) => t.id === 'cassetteTape'), tier: null }]);
      modal().querySelector('.jf-card').click(); step(40);
    };
    const r0 = run.rerolls;
    takeTape();
    const r1 = run.rerolls;
    // still no Reroll button on Treasure picks without Receipt
    run.pickTreasure();
    const noChestReroll = !rerollBtn();
    modal().querySelector('.jf-card').click(); step(40);
    // spend all 3 rerolls consecutively on a single level-up
    run.pendingLevels = 1;
    run.levelUp();
    const seen = [];
    for (let i = 0; i < 3; i++) {
      seen.push({ left: run.rerolls, enabled: !!rerollBtn() && !rerollBtn().disabled, label: rerollBtn()?.textContent || '' });
      rerollBtn().click();
    }
    const spent = run.rerolls === 0 && !!rerollBtn()?.disabled && /\(0\)/.test(rerollBtn().textContent) && run.challenges.rerolls === 3;
    modal().querySelector('.jf-card').click(); step(40);
    const logged = run.cardLog[run.cardLog.length - 1]?.[3] === 3;
    // stacking a second copy adds 2 more immediately, and the next act starts with 1 + 4 = 5
    takeTape();
    const stacked = run.rerolls === 2;
    stub(run, 'carry', run.carryOver()); run.start();
    const nextAct = run.rerolls;
    run.rerolls = 2;
    const kept = run.progress().rerolls;
    menus.close();
    const goodSteps = seen.every((s, i) => s.left === 3 - i && s.enabled && s.label.includes(`(${3 - i})`));
    const bad = !!mistake('extra-rerolls 0') && !!mistake('extra-rerolls 1.5');
    return ok(r0 === 1 && r1 === 3 && noChestReroll && goodSteps && spent && logged && stacked && nextAct === 5 && kept === 2 && bad,
      { r0, r1, noChestReroll, seen, spent, logged, stacked, nextAct, kept, bad });
  },
});


story('treasures/heal-on-treasure', {
  about: 'heal-on-treasure 0.25 (Get Well Card): taking it heals 25% of max Health at once (it counts itself), and so does each Treasure taken after, shown as "+N Health"; never above max Health; a Twin Cherries copy heals nothing; without it a Treasure heals nothing; a share of 0 or above 1 is a mistake.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run } = G(), nums = spy(run.fx, 'number'), T = (id) => TREASURES.find((t) => t.id === id), max = () => run.S.health;
    run.health = 10; run.gain(T('lemon'));
    const plain = run.health;
    run.gain(T('getWellCard'));
    const self = run.health;
    run.health = 10; run.gain(T('lemon'));
    const next = run.health, shown = nums.some((a) => a[1] === `+${Math.round(max() * 0.25)} Health`);
    run.health = 10; run.gain(T('lemon'), true);
    const twin = run.health;
    run.health = max() - 1; run.gain(T('magnet'));
    const capped = run.health;
    return ok(plain === 10 && Math.abs(self - (10 + max() * 0.25)) < 1e-6 && Math.abs(next - (10 + max() * 0.25)) < 1e-6 && shown && twin === 10 && capped === max()
      && !!mistake('heal-on-treasure 0') && !!mistake('heal-on-treasure 1.5') && !mistake('heal-on-treasure 0.25'), { plain, self, next, twin, capped, max: max() });
  },
});
