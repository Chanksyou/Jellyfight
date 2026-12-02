// Stories: the one-of-a-kind Epic Treasures (content/treasures.kdl, "one of a kind" at its end) and the
// words they brought: fall-slow (Feather), high-damage (Step Stool), focus-ramp copies adding (Dartboard),
// ripen-xp (Cheese Wedge).
import { bus } from '../events.js';
import { compileTreasures } from '../content.js';
import { parse } from '../kdl.js';
import { G, give, near, ok, roachAt, setupFight, step, story, stub } from './kit.js';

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
  about: 'focus-ramp 0.15 most=0.6 (Dartboard) on the Tentacle jelly: stings in a row on one bug do 1, 1.15, 1.3, 1.45, 1.6, 1.6x, an Elite or the Boss too, and a sting on another bug starts over; with Normal\'s Rapid Pop the two add (0.35 a hit, up to 2.6).',
  setup() { setupFight({ types: 'tentacle', bubbles: false, lash: false }); give('dartboard'); roachAt(0.06, 0); roachAt(-0.06, 0); },
  play() {
    step(2);
    const { run, enemies, player } = G(), [a, b] = enemies.list, got = [];
    for (const e of [a, b]) e.hp = e.maxHp = 9999;
    const elite = enemies.addProxy({ position: a.pos.clone(), r: 0.03, damage: (n) => got.push(n) });
    run.lash.mods = run.mods;
    const sting = (e) => {
      const hp0 = e.hp, n0 = got.length;
      run.lash.land({ hits: {}, target: e, dmg: 10 }, player.position, enemies.center(e));
      return +(e.proxy ? got[n0] : hp0 - e.hp).toFixed(3);
    };
    const seq = [1, 2, 3, 4, 5, 6].map(() => sting(a)), other = sting(b), back = sting(a);
    const boss = [1, 2, 3, 4, 5].map(() => sting(elite));
    const one = { ...run.mods.focusRamp };
    run.upgrades = ['rapidPop'];
    const both = { ...run.mods.focusRamp };
    const want = [10, 11.5, 13, 14.5, 16, 16];
    return ok(seq.every((x, i) => Math.abs(x - want[i]) < 0.01) && other === 10 && back === 10 && Math.abs(boss[4] - 16) < 0.01
      && Math.abs(one.step - 0.15) < 1e-9 && Math.abs(both.step - 0.35) < 1e-9 && Math.abs(both.most - 2.6) < 1e-9, { seq, other, back, boss, one, both });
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
