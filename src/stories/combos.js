// Stories: Treasures, Attack upgrades and evolutions that used to clash when owned together (the Dec 7
// conflict audit). Each one owns the pair and checks both halves still do what their text says.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { elementParams } from '../words.js';
import { CONTENT } from '../content.js';
import { EVOLUTIONS, TREASURES } from '../stats.js';
import { bus } from '../events.js';
import { G, V, dmgBy, evolve, fresh, give, hitJelly, holdJelly, near, ok, record, roachAt, setupFight, spy, step, story, stub, theKettle, tp, withElement } from './kit.js';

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

// --- the Dec 27 Treasure review -------------------------------------------------------------------
story('combos/lint-roller-or-fridge-magnet', {
  about: 'Lint Roller gathers all the XP Fridge Magnet would, so owning either stops the other being offered (not-with=); with neither, both are.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const L = find('lintRoller'), M = find('magnet'), out = { neither: G().run.takeable(L) && G().run.takeable(M) };
    give('magnet'); out.withM = G().run.takeable(L);
    setupFight({ bubbles: false, lash: false }); give('lintRoller'); out.withL = G().run.takeable(M);
    return ok(out.neither && !out.withM && !out.withL, out);
  },
});
story('combos/cheese-wedge-with-fridge-magnet', {
  about: 'With Cheese Wedge, Fridge Magnet\'s extra reach leaves unripe XP on the floor to ripen (it still flies in from the usual 9 cm), pulls ripe XP from its full reach once it has swelled, and in the night\'s last 45 s, too late to ripen, pulls everything. Without Cheese Wedge it pulls everything all night.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const pulled = (ids, left, at, age = 0, frames = 40) => {   // is XP `at` m away, `age` s old, on its way with `left` s of the night to go?
      setupFight({ bubbles: false, lash: false });
      const { run } = G(), X = run.xpDrops;
      give(...ids); run.t = run.duration - left; step(1);
      X.clear(); X.drop(near(at, 0, 0.01), 5); const d = X.list[0]; d.vel.set(0, 0, 0); d.t = age;
      step(frames);
      return d.pull;
    };
    const M = ['magnet', 'magnet', 'magnet'], both = [...M, 'cheeseWedge'], out = {
      magnet: pulled(M, 100, 0.4), unripe: pulled(both, 100, 0.4), near: pulled(both, 100, 0.05), ripe: pulled(both, 100, 0.4, 44.95), swelling: pulled(both, 100, 0.4, 44.95, 20),
      beforeLast: pulled(both, 46, 0.4), last: pulled(both, 44.9, 0.4), noMagnet: pulled(['cheeseWedge'], 44.9, 0.4),
    };
    return ok(out.magnet && !out.unripe && out.near && out.ripe && !out.swelling && !out.beforeLast && out.last && !out.noMagnet, out);
  },
});
story('combos/snooze-waits-for-a-reborn-immortal', {
  about: 'Snooze Button saves you before Immortal Jelly until Immortal Jelly has revived you once in the run; from then on its revive, back each act, goes first and Snooze Button is kept. It holds through a new act and a reload part way through one.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); },
  play() {
    const { run } = G(), was = run.carry;
    const blow = () => { step(400, () => !(run.polypT > 0)); const saved = run.saved; hitJelly(9999); return run.polypT > 0 ? 'polyp' : run.saved && !saved ? 'snooze' : run.phase; };
    const back = (carry) => { run.carry = JSON.parse(JSON.stringify(carry)); run.resumed = false; run.start(); run.elites.clear(); run.startPicked = true; };
    const nextAct = () => back(run.carryOver()), reload = () => back({ ...run.carryOver(), mid: run.progress() });
    try {
      evolve('immortal'); give('snooze'); step(1);
      const fresh = [blow(), blow()].join();
      setupFight({ hurt: true, bubbles: false, lash: false }); evolve('immortal'); step(1);
      const reborn = [blow()]; give('snooze');
      nextAct(); reload(); reborn.push(blow());
      step(400, () => !(run.polypT > 0)); reload(); reborn.push(blow(), blow());
      return ok(fresh === 'snooze,polyp' && reborn.join() === 'polyp,polyp,snooze,dead', { fresh, reborn });
    } finally { run.carry = was; run.resumed = false; }
  },
});
story('combos/little-jellies-take-attack-scale-damage', {
  about: 'Metronome (2.5x) and Sewing Machine (0.5x) change what a little jelly\'s shot does by the same as your own attack\'s, once, along with its Fire rate: on a Normal Jelly and on the Summoner.',
  setup() { setupFight({ lash: false }); },
  play() {
    const out = {};
    for (const types of ['normal', 'summoner']) for (const id of [null, 'sewingMachine', 'metronome']) {
      setupFight({ types, lash: false });
      if (id) give(id);
      const { run } = G(), e = roachAt(0, -0.12), at = e.pos.clone(), log = record('damage_taken');
      step(1);
      run.turrets.place(near(0.05, -0.02), { time: 60, health: 9999, dmg: 0.6, most: 1 });
      step(60 * 5, () => { e.pos.copy(at); });
      const most = (source) => Math.max(0, ...dmgBy(log, source).map((d) => d.amount));   // (most: past the Summoner's first Signal)
      out[`${types}/${id}`] = { jelly: most('turret'), own: most('bubble') };
    }
    const times = (types, id, who) => +(out[`${types}/${id}`][who] / out[`${types}/null`][who]).toFixed(4);
    const got = ['normal', 'summoner'].map((t) => ['sewingMachine', 'metronome'].map((id) => [times(t, id, 'jelly'), times(t, id, 'own')]));
    return ok(got.every(([sew, metro]) => sew.every((k) => k === 0.5) && metro.every((k) => k === 2.5)), { got, out });
  },
});

story('combos/burn-poison-and-frostbite-follow-damage-a-second', {
  about: 'attack-scale: how hard a Burn (and one it spreads), a Poison stack and Frostbite tick follows Fire rate x damage, 1x with Sewing Machine and 1.25x with Metronome, from your own attack and from a little jelly; a Glitter splash follows the hit (0.5x, 2.5x). So on one bug Fire and Poison do about 1x and 1.25x in all.',
  setup() { setupFight(); },
  play() {
    const fight = (types, id, kind) => {
      setupFight({ types, lash: false });
      const { run } = G(), B = run.bubbles, e = roachAt(0, -0.12, { still: true, hp: 1e8 }), by = roachAt(0.03, -0.12, { still: true, hp: 1e8 }), at = [e, by].map((x) => x.pos.clone()), log = record('damage_taken');
      if (id) give(id);
      if (types === 'ice') run.upgrades.push('frostbite');
      if (kind === 'jelly') { stub(B, 'elementVolley', () => true); step(1); run.turrets.place(near(0.05, -0.02), { time: 60, health: 9999, dmg: 0.6, most: 1 }); }
      const hold = () => { e.pos.copy(at[0]); by.pos.copy(at[1]); };
      step(60 * 6, hold);
      const M = { fire: B.burning, poison: B.poisoned, ice: B.frostbitten }[types], from = log.length;
      if (kind === 'splash') return Math.max(...log.filter((d) => d.source === 'splash').map((d) => d.amount));
      if (kind === 'spread') { const f = B.burning.get(e); B.burning.delete(by); B.spreadFire(e, f, false); return B.burning.get(by).dps; }
      if (kind === 'all') { step(60 * 18, hold); return log.slice(from).reduce((n, d) => n + (d.targetId === e.id ? d.amount : 0), 0); }
      return (M.get(e) || M.get(by)).dps;   // (the little jelly aims at the bug nearer it)
    };
    const out = {}, times = (types, kind) => { const n = [null, 'sewingMachine', 'metronome'].map((id) => fight(types, id, kind)); return (out[`${types} ${kind}`] = [n[1] / n[0], n[2] / n[0]].map((k) => +k.toFixed(3))); };
    const is = (got, sew, metro, by = 0.001) => Math.abs(got[0] - sew) <= by && Math.abs(got[1] - metro) <= by;
    const ticks = [['fire', 'own'], ['fire', 'spread'], ['fire', 'jelly'], ['poison', 'own'], ['poison', 'jelly'], ['ice', 'own']].map((x) => is(times(...x), 1, 1.25));
    const splash = is(times('glitter', 'splash'), 0.5, 2.5), sums = [times('fire', 'all'), times('poison', 'all')].map((x) => is(x, 1, 1.25, 0.12));
    return ok(ticks.every(Boolean) && splash && sums.every(Boolean), out);
  },
});

story('combos/fast-stuns-never-lock-an-elite', {
  about: 'Lightning arcs stop the Kettle for 0.1 s, then it has 0.35 s in which nothing Stuns it (--boss-stun-gap): Lightning with Sewing Machine and +100% Fire rate stops it under a quarter of the time, however fast the arcs land; a plain Lightning Jelly stops it about as much as with no rest (a fifth of the time), at 30 frames a second too, and +6 to 50% Fire rate never stops it less (an arc that lands in the rest waits for its end).',
  setup() { setupFight(); },
  play() {
    const held = (fast, fps = 60, rate = 0) => {
      fresh({ types: 'lightning', lash: false });
      const { run, enemies } = G(), k = theKettle(), c = k.position, a = Math.atan2(4.5 - c.x, 3.45 - c.z), d = k.r + 0.14;
      tp(c.x + Math.sin(a) * d, 0.96, c.z + Math.cos(a) * d, 0);
      if (fast) { run.grown.fireRate = run.baseStats.fireRate; give('sewingMachine'); }
      run.grown.fireRate = (run.grown.fireRate || 0) + run.baseStats.fireRate * rate;
      k.hp = k.maxHp = 1e8; step(2); holdJelly();
      const e = roachAt(-Math.sin(a) * 0.07, -Math.cos(a) * 0.07, { still: true, hp: 1e8 }), at = e.pos.clone(), log = record('status_applied');   // the shot hits the roach, an arc the Kettle
      let n = 0;
      for (let i = 0; i < fps * 20; i++) { G().GAME.step(1 / fps); e.pos.copy(at); if (enemies.timeScale(k) === 0) n++; }
      return { share: +(n / fps / 20).toFixed(3), stuns: log.filter((s) => s.targetId === k.entry.id && s.status === 'stun').length / 20 };
    };
    const plain = held(false), slow = held(false, 30), fast = held(true), some = [0.06, 0.12, 0.24, 0.5].map((r) => held(false, 60, r).share);
    return ok(some.every((x) => x >= plain.share - 0.01 && x < 0.25) && plain.stuns > 1.8 && plain.share > 0.15 && plain.share < 0.23 && slow.share > 0.18 && slow.share < 0.25 && fast.stuns > 7 && fast.share > 0.15 && fast.share < 0.25, { plain, slow, fast, some });
  },
});

story('combos/stacked-range-costs-stop-at-40-percent', {
  about: 'Range costs (Hot Chili, Cinder Jelly) take at most 60% of the starting Range or Tentacle reach between them, what 2 Hot Chilis take: 3 or 4 Hot Chilis still leave 40%, a gain (Drinking Straw) on top counts in full, and the jelly still hits a bug beside it.',
  setup() { setupFight(); },
  play() {
    const share = {}, hits = {}, r = (n) => +n.toFixed(4);
    for (const types of ['normal', 'tentacle']) {
      const key = types === 'tentacle' ? 'reach' : 'range';
      share[types] = [1, 2, 3, 4].map((n) => { setupFight({ types }); give(...Array(n).fill('chili')); return r(G().run.S[key] / G().run.baseStats[key]); });
      evolve('cinder'); share[types].push(r(G().run.S[key] / G().run.baseStats[key]));
      setupFight({ types, lash: types === 'tentacle' }); give('chili', 'chili', 'chili', 'chili');
      roachAt(0, -0.06);
      const log = record('damage_taken');
      step(120); hits[types] = dmgBy(log, types === 'tentacle' ? 'tentacle' : 'bubble').length;
    }
    const straw = ['chili', 'straw'].map((first) => { setupFight(); give(first, 'chili', 'chili', 'chili', first === 'chili' ? 'straw' : 'chili'); return r(G().run.S.range / G().run.baseStats.range); });
    return ok(Object.values(share).every((s) => s.join() === '0.7,0.4,0.4,0.4,0.4') && straw.join() === '0.8,0.8' && hits.normal > 0 && hits.tentacle > 0, { share, straw, hits });
  },
});

// one shot of `types`' own attack at a bug 10 cm off with these Treasures, flown until it is gone: what it sent out
function oneShot(types, ids, bugs, { charge = null, roll = 0.5, golden = false, hp = 9999, size = null } = {}) {
  setupFight({ types, bubbles: false, lash: false });
  give(...ids);
  const { run, enemies, player } = G(), B = run.bubbles, real = Math.random;
  if (size) run.stats.bubbleSize = size;
  const es = bugs.map(([x, z], i) => roachAt(x, z, { still: true, hp: i ? hp : 9999 }));
  step(2);
  const hits = record('damage_taken'), status = record('status_applied'), kills = record('enemy_killed'), origin = player.position.clone().setY(enemies.center(es[0]).y);
  B.main = types === 'normal' ? null : types;   // (update, held still here, sets it: Pierce reaches a type's own attack only)
  B.charge = charge; B.goldShots = B.volleys = golden ? run.mods.bubbles.golden.every - 1 : 0;
  try {
    Math.random = () => roll;
    if (types === 'normal') B.volley(origin, run.S, run.mods); else B.elementVolley(types, B.mainParams(types, run.mods), origin, run.S, run.mods);
    for (let i = 0; i < 480 && B.list.length; i++) B.fly(1 / 120, run.S, run.mods);
  } finally { Math.random = real; }
  return { es, hits, status, kills, direct: dmgBy(hits, 'bubble').length, arcs: dmgBy(hits, 'lightning').length, stuns: status.filter((s) => s.status === 'stun').length };
}
const TRIO = [[0, -0.1], [0.08, -0.12], [-0.08, -0.12]], LINE = [[0, -0.08], [0, -0.14], [0, -0.2], [0, -0.26], [0.08, -0.26]];   // the fifth stands beside the line's end, out of the shot's way

story('combos/piercing-shots-still-arc-and-snap', {
  about: 'A shot that pierces (Bobby Pin, the Wind Jelly\'s gust) lets off Lightning\'s arcs, its charged strike and Static Balloon\'s snap on its first hit, exactly as a plain shot does where it pops, and once only: not again when it pops on its last bug.',
  setup() { setupFight(); },
  play() {
    const charge = () => ({ strike: 0.2, dmg: 1, chain: 0, keys: [] }), balloon = ['staticBalloon', 'staticBalloon'];
    const n = {
      arcs: [oneShot('lightning', [], TRIO).arcs, oneShot('lightning', ['bobbyPin'], TRIO).arcs],
      charged: [oneShot('lightning', [], TRIO, { charge: charge() }).arcs, oneShot('lightning', ['bobbyPin'], TRIO, { charge: charge() }).arcs],
      snaps: [oneShot('normal', balloon, TRIO).stuns, oneShot('normal', [...balloon, 'bobbyPin'], TRIO).stuns, oneShot('wind', balloon, TRIO).stuns],
    };
    const line = oneShot('lightning', ['bobbyPin'], LINE), snapLine = oneShot('normal', [...balloon, 'bobbyPin'], LINE);   // the 4 in line hit: it pops on the last, with a bug beside it still to catch
    n.line = [line.direct, line.arcs, snapLine.direct, snapLine.stuns];
    return ok(n.arcs.join() === '2,2' && n.charged.join() === '4,4' && n.snaps.join() === '2,2,2' && n.line.join() === '4,3,4,2', n);
  },
});

story('combos/splash-and-arcs-carry-hit-treasures', {
  about: 'What a hit carries goes with a Glitter bomb\'s splash and Lightning\'s arcs: Gold Ring (a bug a golden attack\'s splash or arc kills drops its gold gem; a plain attack\'s doesn\'t), Sticky Note\'s Mark, and on a splash that is a Crit, Thumbtack\'s Stun. A golden bubble\'s own splash is golden too.',
  setup() { setupFight(); },
  play() {
    const out = {}, ids = ['goldRing', 'stickyNote', 'thumbtack'];
    for (const [types, bugs] of [['glitter', [[0, -0.1], [0.05, -0.1]]], ['lightning', [[0, -0.1], [0.08, -0.1]]]]) {
      const S = oneShot(types, ids, bugs, { roll: 0.01, golden: true }), side = S.es[1].id, on = (s) => S.status.filter((x) => x.targetId === side && x.status === s).length;
      const kill = (golden) => oneShot(types, ids, bugs, { roll: 0.5, golden, hp: 0.5 }).kills.map((k) => k.golden).join();
      out[types] = { marks: on('mark'), pins: on('pin'), golden: kill(true), plain: kill(false) };
    }
    out.bubble = oneShot('normal', ids, [[0, -0.1], [0.072, -0.09]], { golden: true, hp: 0.5, size: 2 }).kills.map((k) => k.golden).join();
    const { glitter: g, lightning: l } = out;
    return ok(g.marks === 1 && g.pins === 1 && l.marks === 1 && [g, l].every((x) => x.golden === 'true' && x.plain === 'false') && out.bubble === 'true', out);
  },
});

story('combos/near-and-far-measure-to-the-edge', {
  about: 'Reading Glasses (within 14 cm) and Toy Telescope (over 20 cm) measure to an enemy\'s edge, as Range does: standing beside the Vacuum, 17 cm from middle to edge, counts as near, and it is far only once its edge is.',
  setup() { setupFight(); },
  play() {
    const took = (id, edge, r = 0.17) => {
      setupFight({ bubbles: false, lash: false });
      give(id);
      const { player, enemies } = G(), P = player.position, big = { position: V(P.x, P.y, P.z - r - edge), r, hp: 1e6, maxHp: 1e6, dead: false, took: 0, center(out) { return out.copy(this.position); }, damage(n) { this.took += n; } };
      const e = enemies.addProxy(big);
      step(1);
      bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'bubble' });
      return +big.took.toFixed(4);
    };
    const near = [took('readingGlasses', 0.05), took('readingGlasses', 0.13), took('readingGlasses', 0.15), took('readingGlasses', -0.05)], far = [took('telescope', 0.18), took('telescope', 0.22)];
    return ok(near.join() === '13,13,10,13' && far.join() === '10,14', { near, far });
  },
});
