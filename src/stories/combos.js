// Stories: Treasures, Attack upgrades and evolutions that used to clash when owned together (the Dec 7
// conflict audit). Each one owns the pair and checks both halves still do what their text says.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { elementParams } from '../words.js';
import { EVOLUTIONS } from '../stats.js';
import { G, dmgBy, evolve, give, ok, record, roachAt, setupFight, spy, step, story, stub, withElement } from './kit.js';

story('combos/weaker-burn-keeps-yours', {
  about: 'A weaker Burn or Poison landing on a stronger one (a Man o\' War polyp\'s, a Jelly Mould little jelly\'s) keeps the stronger strength, stack cap and time; a stronger one still takes over.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); step(2); },
  play() {
    const B = G().run.bubbles, e = G().enemies.list[0];
    const hot = { ...elementParams('fire'), burnStacks: 3, burnTime: 5 }, plain = elementParams('fire');
    for (let i = 0; i < 3; i++) B.ignite(e, 10, hot);
    const was = { ...B.burning.get(e) };
    B.ignite(e, 3, plain);   // a little jelly's shot: base Fire numbers, a third of the power
    const f = B.burning.get(e), burnKept = f.dps === was.dps && f.ep === hot && f.n === 3 && f.most === 3 && f.t === 5;
    B.ignite(e, 30, plain);
    const burnTaken = B.burning.get(e).dps > was.dps && B.burning.get(e).most === 3;

    const toxic = { ...elementParams('poison'), poisonStacks: 10, poisonTime: 6 }, weak = elementParams('poison');
    B.poison(e, 10, toxic, 8);
    const pw = { ...B.poisoned.get(e) };
    B.poison(e, 3, weak);
    const p = B.poisoned.get(e), poisonKept = p.dps === pw.dps && p.n === 9 && p.most === 10 && p.t === 6;
    B.poison(e, 3, weak, 5);
    const capKept = B.poisoned.get(e).n === 10;
    return ok(burnKept && burnTaken && poisonKept && capKept, { burn: { was: was.dps, after: f.dps, n: f.n, most: f.most, t: f.t }, burnTaken, poison: { was: pw.dps, after: p.dps, n: p.n, most: p.most }, capKept });
  },
});

story('combos/weaker-frostbite-keeps-yours', {
  about: 'Frostbite works like Burn and Poison: a weaker Ice hit (a polyp\'s, or a plain hit after a Crit) keeps the stronger Frostbite share and the longer time; a stronger hit still takes over.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('ice'); roachAt(0, -0.1); step(1); },
  play() {
    const { run, enemies, player } = G(), B = run.bubbles, e = enemies.list[0], ep = { ...run.mods.element.ice, frostbite: 0.5 }, real = Math.random;
    const origin = player.position.clone().setY(enemies.center(e).y); B.mods = run.mods;
    const shoot = (dmg) => { B.blow(origin, e, { size: 1, dmg, tint: 'ice', elems: ['ice'], ep, pierce: 1 }); for (let i = 0; i < 120 && B.list.length; i++) B.fly(1 / 120, run.S, run.mods); return { ...B.frostbitten.get(e) }; };
    try {
      Math.random = () => 0.99;   // no Crits
      const strong = shoot(10), weak = shoot(1), stronger = shoot(20);
      return ok(Math.abs(strong.dps - 5) < 1e-9 && weak.dps === strong.dps && weak.t >= strong.t - 0.2 && Math.abs(stronger.dps - 10) < 1e-9, { strong, weak, stronger });
    } finally { Math.random = real; }
  },
});

story('combos/man-o-war-fire-burn-holds', {
  about: 'Man o\' War on the Fire Jelly: the polyps\' weaker shots never pull a bug\'s Burn down from the jelly\'s own.',
  setup() { setupFight({ types: 'fire', lash: false }); evolve('manOWar'); roachAt(0, -0.15); step(2); },
  play() {
    const { run } = G(), B = run.bubbles, e = G().enemies.list[0], lit = spy(B, 'ignite');
    let top = 0, drops = 0;
    for (let i = 0; i < 60 * 6; i++) {
      step(1);
      const f = B.burning.get(e);
      if (!(f?.t > 0)) continue;
      if (f.dps < top - 1e-9) drops++;
      top = Math.max(top, f.dps);
    }
    const powers = new Set(lit.filter((a) => a[0] === e).map((a) => +a[1].toFixed(4)));
    return ok(powers.size >= 2 && top > 0 && drops === 0, { powers: [...powers], top, drops });
  },
});

story('combos/cotton-ball-with-updraft', {
  about: 'Cotton Ball with Wind\'s Updraft: one landing ring that both stings (Cotton Ball) and shoves (Updraft), as wide as the wider of the two.',
  setup() { setupFight({ types: 'wind', bubbles: false, lash: false }); give('cottonBall'); G().run.upgrades.push('updraft'); roachAt(0.08, 0); step(2); },
  play() {
    const { run, input } = G(), L = run.mods.landingShockwave, hits = record('damage_taken'), knocks = record('knockback');
    input.jumpQueued = true; step(120);
    const merged = L.radius === 0.2 && L.dmg === 1.2 && L.push === 0.06;
    return ok(merged && dmgBy(hits, 'shockwave').length > 0 && knocks.length > 0, { ring: { ...L }, stings: dmgBy(hits, 'shockwave').length, shoves: knocks.length });
  },
});

story('combos/max-health-floor', {
  about: 'Max Health never drops below 1: Smuggler\'s Cut lets the Plunder Jelly stack eight Plastic Fangs (-5 max Health each), and it still has 1 max Health and 1 Health, and healing stops at 1.',
  setup() { setupFight({ types: 'plunder', bubbles: false, lash: false }); G().run.upgrades.push('smugglersCut'); step(1); },
  play() {
    const { run } = G();
    for (let i = 0; i < 8; i++) give('fangs');
    run.health = Math.min(run.health, run.S.health); step(1);
    run.heal(5); step(1);
    return ok(run.owned.count('fangs') === 8 && run.S.health === 1 && run.health === 1 && run.phase !== 'dead', { fangs: run.owned.count('fangs'), max: run.S.health, health: run.health, phase: run.phase });
  },
});

story('combos/rebound-not-for-summoner', {
  about: 'Rebound Jelly is never offered to the Summoner Jelly (its Signal shots never come back, so only the Fire rate cost was left); Normal still gets it.',
  setup() { setupFight({ types: 'summoner', bubbles: false, lash: false }); },
  play() {
    const ev = EVOLUTIONS.find((x) => x.id === 'rebound'), summoner = G().run.forAttack(ev);
    setupFight({ types: 'normal', bubbles: false, lash: false });
    const normal = G().run.forAttack(ev);
    return ok(!summoner && normal, { summoner, normal });
  },
});

story('combos/immortal-reborn-skips-regen', {
  about: 'Immortal Jelly: once its revive has saved you (Health regen 0 for good), the Health regen card, Hand Cream and Tea Bag are not offered; before it, they are.',
  setup() { setupFight({ bubbles: false, lash: false }); evolve('immortal'); step(1); },
  play() {
    const { run } = G(), REGEN = ['handCream', 'teaBag'];
    const offers = () => {
      const ids = new Set(), cards = new Set();
      stub(run, 'offer', (t, sub, list) => { for (const x of list) ids.add(x.id); });
      for (let i = 0; i < 300; i++) { run.pickTreasure(); for (const c of run.rollLevelUp()) cards.add(c.stat); }
      return { treasures: REGEN.filter((id) => ids.has(id)), regenCard: cards.has('regen'), health: ids.has('fangs') };
    };
    const before = offers();
    run.reborn = true; step(1);
    const after = offers();
    return ok(before.treasures.length && before.regenCard && !after.treasures.length && !after.regenCard && after.health && run.S.regen === 0, { before, after, regen: run.S.regen });
  },
});
