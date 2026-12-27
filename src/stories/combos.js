// Stories: Treasures, Attack upgrades and evolutions that used to clash when owned together (the Dec 7
// conflict audit). Each one owns the pair and checks both halves still do what their text says.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { elementParams } from '../words.js';
import { CONTENT } from '../content.js';
import { EVOLUTIONS, TREASURES } from '../stats.js';
import { G, V, dmgBy, evolve, give, hitJelly, ok, record, roachAt, setupFight, spy, step, story, stub, withElement } from './kit.js';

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

story('combos/moon-jelly-keeps-second-wind', {
  about: 'Moon Jelly with Wind\'s Second Wind: the surge every 2 s adds its own burst and never cuts Second Wind\'s +50% Move speed short of its 5 s.',
  setup() { setupFight({ types: 'wind', bubbles: false, lash: false, hurt: true }); evolve('moonJelly'); G().run.upgrades.push('secondWind'); step(1); },
  play() {
    const { run } = G(), calm = run.baseStats.moveSpeed + 0.5 - 1e-6, surges = spy(run, 'dash');
    run.health = run.S.health * 0.25; hitJelly(1);
    let fast = 0, top = 0;
    step(60 * 8, () => { const v = run.S.moveSpeed; if (v >= calm) fast++; top = Math.max(top, v); return v < calm; });
    const secs = fast / 60;
    return ok(surges.length >= 3 && Math.abs(secs - 5) < 0.1 && top > calm + 1, { secs: +secs.toFixed(2), dashes: surges.length, top });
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

// --- combos that counted twice (their fixes make the pair weaker)

story('combos/letter-opener-keeps-its-bleed-time', {
  about: 'Letter Opener with Stinging Nettle (or Venom Sac): a Nettle sting after a cut adds to the same Bleed but no longer cuts its longer time short.',
  setup() { setupFight({ types: 'tentacle', bubbles: false, lash: false }); roachAt(0, -0.15); step(1); },
  play() {
    const { run, enemies } = G(), L = run.lash, e = enemies.list[0];
    L.bleed(e, 1, { dps: 2.4 / 5, time: 5, stacks: 5 }, 10, 'bleed');      // a Letter Opener cut: 5 s
    L.bleed(e, 5, { dps: 0.25, time: 3, stacks: 5 }, 10);                  // then a Nettle sting: 3 s
    const V = L.venom.get(e);
    return ok(V.t === 5 && V.stacks === 5 && Math.abs(V.perStack - 4.8) < 1e-9 && V.style === 'bleed' && !L.cuts, { bleed: { ...V } });
  },
});

story('combos/rebound-weeby-counts-the-way-out', {
  about: 'Rebound Jelly with Weeby: the return hit gets the bonus for the distance flown out, not out and back again.',
  setup() { setupFight({ bubbles: false, lash: false }); evolve('rebound'); G().run.upgrades.push('weeby'); step(1); },
  play() {
    const { run, enemies, player } = G(), B = run.bubbles, T = run.mods.travelBoost;
    const e = roachAt(0, -0.1, { still: true, hp: 9999 });
    const origin = player.position.clone().setY(enemies.center(e).y); B.origin = origin; B.mods = run.mods;
    const b = B.blow(origin, e, { size: 1, dmg: 1, pierce: 1 }), log = record('damage_taken'), stats = { ...run.S, range: 0.14 };
    for (let i = 0; i < 240; i++) B.fly(1 / 120, stats, run.mods);
    const hits = log.filter((d) => d.source === 'bubble' && d.targetId === e.id).map((d) => d.feedback?.bonus || 0), most = T.step * b.outTravel / T.per;   // (the bonus rides on the hit: enemies.js adds it)
    return ok(T && hits.length === 2 && hits[1] > hits[0] && Math.abs(hits[1] - most) < 1e-9, { bonus: hits, most, out: b.outTravel });
  },
});

story('combos/rebound-popcorn-splits-once', {
  about: 'Rebound Jelly with Popcorn: a rebounding bubble splits at its first hit only, not on every hit of both legs.',
  setup() { setupFight({ bubbles: false, lash: false }); evolve('rebound'); G().run.upgrades.push('popcorn'); step(1); },
  play() {
    const { run, enemies, player } = G(), B = run.bubbles;
    const e = roachAt(0, -0.1, { still: true, hp: 9999 });
    const origin = player.position.clone().setY(enemies.center(e).y); B.origin = origin; B.mods = run.mods;
    const splits = spy(B, 'split');
    const b = B.blow(origin, e, { size: 1, dmg: 1, pierce: 1 }), log = record('damage_taken'), stats = { ...run.S, range: 0.14 };
    let turned = false;
    for (let i = 0; i < 240; i++) { B.fly(1 / 120, stats, run.mods); turned ||= !!b.returning; }
    const mine = splits.filter((a) => a[0] === b).length, hits = log.filter((d) => d.source === 'bubble' && d.targetId === e.id).length;
    return ok(turned && hits >= 2 && mine === 1, { splits: mine, hits });
  },
});

story('combos/glitter-splash-one-crit', {
  about: 'Juice Box (or Espresso Cup) on the Glitter Jelly: a splash that Crits over three bugs counts one Crit for "on a Crit": one heal, one Fire rate stack. Every bug still takes the Crit damage.',
  setup() { setupFight({ types: 'glitter', bubbles: false, lash: false }); give('juiceBox', 'espressoCup'); roachAt(0.03, -0.12); roachAt(-0.03, -0.12); roachAt(0, -0.09); step(1); },
  play() {
    const { run, enemies } = G(), B = run.bubbles;
    B.mods = run.mods;   // (full Health: a heal still counts, with no sip glow to outlive the story)
    const heals = spy(run, 'heal'), buffs = [], log = record('damage_taken'), real = Math.random;
    stub(run, 'buff', (k) => buffs.push([k]));   // (counted, not applied: an Espresso Fire rate glow would outlive the story)
    const at = enemies.center(enemies.list[2]).clone();
    try { Math.random = () => 0; B.confetti(at, 1, run.S, run.mods); } finally { Math.random = real; }
    const crits = dmgBy(log, 'splash').filter((d) => d.feedback?.crit).length;
    const healed = heals.filter((a) => a[0] === run.mods.healOnCrit).length, critBuffs = buffs.filter((a) => a[0] === 'crit').length;
    return ok(crits === 3 && healed === 1 && critBuffs === 1, { crits, healed, critBuffs });
  },
});

// --- Chan's calls (Dec 7): Pot Lid is full Health, focus counts the main shot, Racket not on Prism, Metronome or Sewing Machine

const find = (id) => TREASURES.find((t) => t.id === id) || CONTENT.upgrades.find((u) => u.id === id);

story('combos/pot-lid-is-full-health', {
  about: 'Pot Lid: 1 of 1 max Health is full Health, so low-Health effects never turn on (Hot Water Bottle stays off), and Hot Water Bottle, Bloody Fangs, Hot Head, Second Wind and Leech are not offered with it; before Pot Lid they are.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); G().run.stats.shield = 3; step(1); },
  play() {
    const { run } = G(), IDS = ['hotWaterBottle', 'bloodyFangs', 'hotHead', 'secondWind', 'leech'];
    const fits = () => IDS.filter((id) => run.fitsHealth(find(id)));
    const before = fits(), rate = run.S.fireRate;
    give('potLid', 'hotWaterBottle'); run.health = Math.min(run.health, run.S.health); step(1);
    const after = fits(), off = run.S.health === 1 && run.health === 1 && Math.abs(run.S.fireRate - rate) < 1e-9 && !run.lowHealthWhile();
    return ok(before.length === IDS.length && !after.length && off, { before, after, fireRate: [rate, run.S.fireRate], health: [run.health, run.S.health] });
  },
});

story('combos/pot-lid-saves-refill-the-shield', {
  about: 'Pot Lid with Snooze Button or Dead Man\'s Hoard: the save brings back half the Shield too, since nearly all your max Health is Shield, so the next touch doesn\'t kill. Without Pot Lid a save leaves the Shield empty, as before.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); },
  play() {
    const out = {};
    for (const [name, lid, hoard] of [['snooze', true, false], ['hoard', true, true], ['snoozeNoLid', false, false], ['hoardNoLid', false, true]]) {
      setupFight({ types: hoard ? 'plunder' : 'normal', hurt: true, bubbles: false, lash: false });
      const { run } = G(); run.stats.shield = 4;
      if (hoard) { run.upgrades.push('deadMansHoard'); give('lemon'); } else give('snooze');
      if (lid) give('potLid');
      step(1); run.health = run.S.health;
      hitJelly(999);
      const o = out[name] = { health: run.health / run.S.health, shield: run.shield.hp / run.S.shield, safe: run.iFrames };
      step(1); o.kept = run.shield.hp / run.S.shield;
      run.iFrames = 0; hitJelly(1); o.alive = run.phase !== 'dead';
    }
    const good = (o, shield) => o.health === 0.5 && o.shield === shield && o.kept === shield && o.safe === 1.5 && o.alive;
    return ok(good(out.snooze, 0.5) && good(out.hoard, 0.5) && good(out.snoozeNoLid, 0) && good(out.hoardNoLid, 0), out);
  },
});

story('combos/focus-counts-the-main-shot', {
  about: 'Dartboard, Rapid Pop and Focus Lock count only a main shot\'s first hit: an extra hit (pierce, a split, a polyp, the other tentacles) on another bug neither resets the count nor adds to it, and gets no bonus.',
  setup() { setupFight({ bubbles: false, lash: false }); give('dartboard'); step(1); },
  play() {
    const { run, enemies, player } = G(), B = run.bubbles, a = roachAt(0, -0.2, { still: true, hp: 9999 }), b = roachAt(0.2, -0.2, { still: true, hp: 9999 });
    const log = record('enemy_hit'), shot = (e, main) => B.strike({ elems: new Set(), tint: null, dmg: 10, pierce: 1, vel: V(0, 0, -0.3), hit: new Set([e]), r: 0.0065, main }, e, run.mods);
    shot(a, true); shot(a, true); shot(b, false); shot(a, false); shot(a, true);
    const seq = log.map((d) => +d.amount.toFixed(3));
    // tentacles: the lash's first sting is its main one; the others don't break the run on the first bug
    setupFight({ types: 'tentacle', bubbles: false, lash: false }); give('dartboard'); step(1);
    const L = G().run.lash, x = roachAt(0.06, 0, { still: true, hp: 9999 }), y = roachAt(-0.06, 0, { still: true, hp: 9999 }); L.mods = G().run.mods;
    const sting = (e, main) => { const hp0 = e.hp; L.land({ hits: {}, target: e, dmg: 10, main }, G().player.position, G().enemies.center(e)); return +(hp0 - e.hp).toFixed(3); };
    const lash = [sting(x, true), sting(y, false), sting(x, true), sting(y, false), sting(x, true)];
    return ok([10, 11.5, 10, 10, 13].every((v, i) => Math.abs(seq[i] - v) < 0.01) && [10, 10, 11.5, 10, 13].every((v, i) => Math.abs(lash[i] - v) < 0.01), { seq, lash });
  },
});

story('combos/racket-not-for-prism', {
  about: 'Badminton Racket is never offered to the Prism Jelly (its beam never swats a Shot); other jelly types still get it.',
  setup() { setupFight({ types: 'prism', bubbles: false, lash: false }); },
  play() {
    const racket = find('racket'), prism = G().run.forAttack(racket);
    setupFight({ types: 'normal', bubbles: false, lash: false });
    return ok(!prism && G().run.forAttack(racket), { prism, normal: G().run.forAttack(racket) });
  },
});

story('combos/metronome-or-sewing-machine', {
  about: 'Metronome and Sewing Machine cancel each other out, so owning one stops the other being offered (not-with=); with neither, both are.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run } = G(), M = find('metronome'), S = find('sewingMachine');
    const neither = run.takeable(M) && run.takeable(S);
    give('metronome'); const withM = run.takeable(S);
    setupFight({ bubbles: false, lash: false }); give('sewingMachine'); const withS = G().run.takeable(M);
    return ok(neither && !withM && !withS, { neither, withM, withS });
  },
});
