// Stories: what a card's "You can't be hurt" keeps off (run.js cantBeHurt), whom a Hand Mirror answers (run.js hitter), and
// which Treasures are offered beside the ones you own (run.js takeable: needs-cooldown, not-with). Shared helpers are in ./kit.js
import { PLAYER, bus } from '../events.js';
import { TREASURES } from '../stats.js';
import { EVERY_ATTACK, G, act2, act3, act4, dmgBy, encoreFight, fresh, give, hitJelly, holdJelly, night4, ok, record, setupFight, spy, startVacuum, step, story, stub, tp } from './kit.js';

const find = (id) => TREASURES.find((t) => t.id === id);
// Health one event takes off the jelly
const cost = (amount, more = {}) => { const { run } = G(), was = run.health; bus.emit('damage_taken', { targetId: PLAYER, amount, source: 'story', ...more }); return +(was - run.health).toFixed(4); };
const drain = () => cost(0.1, { source: 'boss', drain: true });   // (Boss suction, acid: one frame of it)
// a jelly held still with plenty of Health, no Dodge, and Bleed on it for as long as the story runs
const bleeding = (types = 'normal') => {
  setupFight({ types, hurt: true, bubbles: false, lash: false });
  const { run } = G(); Object.assign(run.stats, { dodge: 0, regen: 0, health: 200, luck: 300 }); step(1);
  run.health = run.S.health; run.bleeds.push({ dps: 2, t: 999 }); holdJelly(); return run;
};
// Health the Bleed takes over `s` s
const bled = (s) => { const { run } = G(), was = run.health; step(Math.round(s * 60)); return +(was - run.health).toFixed(2); };
const lucky = (play) => { const real = Math.random; Math.random = () => 0; try { play(); } finally { Math.random = real; } };

const WINDOWS = {
  handMirror: [1, () => { give('handMirror'); hitJelly(3); }],
  doorstop: [0.4, (run) => { give('doorstop'); run.wallSpring({ x: 1, y: 0, z: 0 }, G().player.position.clone()); }],
  cryoSleep: [1, (run) => { run.upgrades.push('cryoSleep'); run.stats.shield = 4; step(1); run.shield.hp = run.shield.max; hitJelly(run.shield.max); }, 'ice'],
  rabbitsFoot: [1, () => { give('rabbitsFoot'); lucky(() => hitJelly(9999)); }],
  snooze: [1.5, () => { give('snooze'); hitJelly(9999); }],
};
story('treasures/cant-be-hurt-stops-damage-over-time', {
  about: 'While Hand Mirror, Doorstop, Cryo Sleep, Rabbit\'s Foot or Snooze Button says you can\'t be hurt, Bleed, acid and Boss suction take no Health either, for the time on the card; then they do again. The 0.4 s after an ordinary hit, and the moment after Dead Man\'s Hoard gives up a Treasure (its card promises none), still let them through.',
  setup() {},
  play() {
    const out = {};
    for (const [id, [time, go, types]] of Object.entries(WINDOWS)) {
      const run = bleeding(types); go(run);
      const held = run.phase !== 'dead' && run.iFrames > 0, now = drain(), during = bled(time - 0.05), late = drain(); step(6); run.health = 100;   // (Rabbit's Foot left 1)
      out[id] = { held, now, during, late, after: bled(0.5), drained: drain() };
    }
    let run = bleeding(); hitJelly(1); const plain = { drain: drain(), bled: bled(0.3), still: run.iFrames > 0 };
    run = bleeding('plunder'); run.upgrades.push('deadMansHoard'); give('lemon'); hitJelly(9999); const hoard = { drain: drain(), bled: bled(0.5), still: run.iFrames > 0 };
    const safe = (o) => o.held && !o.now && !o.during && !o.late && Math.abs(o.after - 1) < 0.05 && o.drained === 0.1;
    return ok(Object.values(out).every(safe) && plain.drain === 0.1 && Math.abs(plain.bled - 0.6) < 0.05 && plain.still && hoard.drain === 0.1 && Math.abs(hoard.bled - 1) < 0.05 && hoard.still, { ...out, plain, hoard });
  },
});

story('treasures/cant-be-hurt-never-cut-short', {
  about: 'A Doorstop spring in the same moment as a hit keeps its whole 0.4 s: another bug\'s touch, which gets through a hit\'s own 0.4 s, does not land. A shorter "can\'t be hurt" (Doorstop) or a hit in the middle leaves a longer one (Hand Mirror) as it was, and a spring late in a hit\'s 0.4 s runs its own full time.',
  setup() {},
  play() {
    const touch = (from) => cost(1, { from, contact: true, touch: true, body: true });
    let run = bleeding(); run.bleeds.length = 0; hitJelly(1); const through = touch(901);
    run = bleeding(); run.bleeds.length = 0; give('doorstop'); hitJelly(1); WINDOWS.doorstop[1](run); const same = touch(902);
    run = bleeding(); give('handMirror', 'doorstop'); hitJelly(3); step(12); WINDOWS.doorstop[1](run); cost(5); touch(903);
    const mirror = bled(0.7); step(8); const over = bled(0.5);
    run = bleeding(); give('doorstop'); hitJelly(1); step(18); WINDOWS.doorstop[1](run); const spring = [bled(0.35), cost(5)]; step(6); const lands = cost(5) > 0;
    return ok(through > 0 && same === 0 && mirror === 0 && Math.abs(over - 1) < 0.05 && !spring[0] && !spring[1] && lands, { through, same, mirror, over, spring, lands });
  },
});

story('mire/cant-be-hurt-in-sour-water', {
  about: 'The new world\'s sour water: a jelly standing in a Sourpool loses Health to it, none for the 1 s its Hand Mirror (Mirror Shell) says it can\'t be hurt, and then loses it again.',
  mire: true,
  setup() { fresh({ bubbles: false, lash: false, elites: false, hurt: true }); G().run.stage.jungle?.hazards?.reset?.(); },
  play() {
    const { run, APT } = G(), L = APT.jungle.land, p = L.sours.reduce((a, b) => (b.r > a.r ? b : a));
    Object.assign(run.stats, { dodge: 0, regen: 0, health: 200 }); tp(p.x, L.at(p.x, p.z) + 0.01, p.z); step(1); run.health = run.S.health; holdJelly();
    step(90); const eats = bled(0.5);
    give('handMirror'); hitJelly(3); const safe = bled(0.95); step(6); const again = bled(0.5);
    return ok(eats > 1 && safe === 0 && again > 1, { eats, safe, again });
  },
});

// --- Pocket Watch, Pot Lid

// every Treasure `n` chests, `n` Boss rewards and a reload that owes `owed` put on offer
const offered = (owed, n = 150) => {
  const { run } = G(), ids = new Set(); stub(run, 'offer', (_t, _s, list) => list.forEach((t) => ids.add(t.id)));
  for (let i = 0; i < n; i++) { run.pickTreasure('', '', i % 2 ? 'elite' : 'room'); run.pickLegendary('', ''); }
  run.dealTreasures('', '', 'room', undefined, false, 0, owed); return ids;
};
story('treasures/needs-cooldown', {
  about: 'needs-cooldown (Pocket Watch): offered only once you own a Treasure whose card has a cooldown or timer ("4 s cooldown.", "Every 5 s:"), every one of those and no other (Windowsill Cactus\'s hidden 0.2 s doesn\'t count, nor does an Attack upgrade\'s timer: it shortens Treasure cooldowns). Till then no chest, Boss reward or reload holds it.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run } = G(), watch = find('pocketWatch'), wrong = [];
    const none = run.takeable(watch); run.upgrades.push('cyclone'); const upgrade = run.takeable(watch); run.upgrades.length = 0;
    for (const t of TREASURES) if (t !== watch && !t.retired) { run.owned.clear(); give(t.id); if (run.takeable(watch) !== /[\d.] s cooldown|Every [\d.]+ s:/.test(t.text)) wrong.push(t.id); }
    run.owned.clear(); give('cactus', 'nailClipper'); const without = offered(['pocketWatch', 'lemon']).has('pocketWatch');
    give('rubberDuck'); const beside = offered(['pocketWatch', 'lemon']).has('pocketWatch');
    return ok(!none && !upgrade && !wrong.length && !without && beside, { none, upgrade, wrong, without, beside });
  },
});
story('treasures/not-with-a-list', {
  about: 'not-with="bloodyFangs hotWaterBottle" (Pot Lid): with a Shield, owning either one keeps Pot Lid out of chests, Boss rewards and a reload, and owning Pot Lid keeps both of them out; with none of the three, all three are offered.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run } = G(), IDS = ['potLid', 'bloodyFangs', 'hotWaterBottle'], out = {}; run.stats.shield = 3;
    for (const own of [null, ...IDS]) { run.owned.clear(); if (own) give(own); step(1); const ids = offered([...IDS, 'lemon'], 400); out[own || 'none'] = IDS.filter((id) => ids.has(id)).join(); }
    return ok(out.none === IDS.join() && out.potLid === '' && out.bloodyFangs === 'hotWaterBottle' && out.hotWaterBottle === 'bloodyFangs', out);
  },
});

// --- Hand Mirror against Elites and Bosses: a real attack of each, played out on a jelly held in front of it

// each Elite's and the Boss's attacks tried in turn till one lands: what the Mirror sent back, and to whom
const answers = (attacks) => {
  const out = {}, bad = [];
  for (const [who, list] of Object.entries(attacks)) {
    for (const [name, a] of Object.entries(list)) {
      if (!a.start) continue;
      a.start(); const { run, player } = G(), e = run.elites.list.find((x) => x.kind === who) || run.boss; if (!e?.entry) { out[who] = 'nobody there'; continue; }
      const at = player.position.clone(); stub(player, 'update', () => { player.velocity.set(0, 0, 0); });
      give('handMirror'); run.stats.dodge = 0; step(1); run.iFrames = 0;
      const log = record('damage_taken'), hits = spy(run, 'hit'), k = run.mods.reflect.dmg; let hp = e.hp;
      step(60 * 8, () => { if (dmgBy(log, 'reflect').length || run.reflectAt > run.t) return true; hp = e.hp; player.position.copy(at); return false; }); step(1);   // (it goes back the frame after)
      const back = dmgBy(log, 'reflect').filter((d) => d.targetId === e.entry?.id);
      out[who] = { by: name, landed: hits.length, x: back.map((d) => +(d.amount / run.power).toFixed(2)), took: Math.round(hp - e.hp), cd: +(run.reflectAt - run.t).toFixed(2) };
      if (back.length === 1 && Math.abs(back[0].amount - run.power * k) < 1e-6 && hp > e.hp && Math.abs(run.reflectAt - run.t - 10) < 0.1) { out[who].ok = true; break; }
      if (hits.length && run.reflectAt > run.t) break;   // it landed, and nothing (or too little) went back
    }
    if (!out[who]?.ok) bad.push(who);
  }
  return ok(!bad.length && Object.keys(out).length > 0, { bad, ...out });
};
const ABOUT = (where) => `${where}: a real attack of every Elite and of the Boss lands on a jelly with a Hand Mirror, and goes back at that very one for 10x Attack damage, once, on the usual 10 s cooldown.`;
const only = (list, ...names) => Object.fromEntries(names.map((n) => [n, list[n]]));
story('treasures/mirror-answers-act-1', { about: ABOUT('The apartment'), setup() {}, play: () => answers(only(EVERY_ATTACK[1], 'controller', 'mug', 'kettle', 'vacuum')) });
act2('mirror-answers-elites-and-the-boss', { about: ABOUT('The bathroom'), setup() {}, play: () => answers(only(EVERY_ATTACK[2], 'soap', 'clock', 'whipper', 'clog')) });
act3('mirror-answers-elites-and-the-boss', { about: ABOUT('The bedroom'), setup() {}, play: () => answers(only(EVERY_ATTACK[3], 'croc', 'bull', 'coffer', 'shark')) });
night4('mirror-answers-elites', { about: ABOUT('The living room'), setup() {}, play: () => answers(only(EVERY_ATTACK[4], 'bowl', 'pillow', 'headphones')) });
act4('mirror-answers-the-encore', { about: ABOUT('The arena'), setup() {}, play: () => answers({ encore: { wall: { start: () => { encoreFight(); holdJelly(); EVERY_ATTACK[4].encore.wall.start(); } } } }) });
story('jungle/mirror-answers-elites-and-the-boss', { jungle: true, about: ABOUT('The jungle'), setup() {}, play: () => answers(EVERY_ATTACK.jungle) });
story('mire/mirror-answers-elites-and-the-boss', { mire: true, about: ABOUT('The Sourmere'), setup() {}, play: () => answers(EVERY_ATTACK.mire) });
story('shore/mirror-answers-elites-and-the-boss', { shore: true, about: ABOUT('The Paleshore'), setup() {}, play: () => answers(EVERY_ATTACK.shore) });
story('coast/mirror-answers-elites-and-the-boss', { coast: true, about: ABOUT('The Morrowstrand'), setup() {}, play: () => answers(EVERY_ATTACK.coast) });

story('jungle/mirror-kills-the-boss-mid-spit', {
  jungle: true, about: 'The Tanglecrown on its last Health spits at a jelly with a Hand Mirror: what goes back kills it cleanly, with no error out of its own half-done attack.',
  setup() {},
  play() {
    EVERY_ATTACK.jungle.tanglecrown.spit.start(); const { run, player } = G(), B = run.boss, at = player.position.clone(); stub(player, 'update', () => { player.velocity.set(0, 0, 0); });
    give('handMirror'); run.stats.dodge = 0; step(1); run.iFrames = 0; let threw = null;
    try { step(60 * 8, () => { player.position.copy(at); if (!run.reflectAt) B.hp = B.entry.hp = 1; return run.bossWon; }); } catch (e) { threw = String(e.stack || e).slice(0, 300); }
    return ok(!threw && run.bossWon && run.reflectAt > 0, { threw, won: run.bossWon, reflected: run.reflectAt });
  },
});
story('treasures/mirror-spares-a-shielded-boss', {
  about: 'Hand Mirror while the Vacuum is SHIELDED: you still take none of the hit, but nothing goes back at the Vacuum and no line is drawn to it; a hit from the room itself (no Elite, no Boss) goes back at nobody.',
  setup() {},
  play() {
    const B = startVacuum('charge'), { run } = G(), log = record('damage_taken'); holdJelly(); give('handMirror'); B.state = 'chase'; B.stateT = 1e9;
    const lines = spy(run.gadgets.looks, 'streak'), hurt = spy(run, 'hurt'), hp = B.hp, hit = (source) => { run.iFrames = 0; run.reflectAt = 0; bus.emit('damage_taken', { targetId: PLAYER, amount: 3, source }); step(1); };   // (it goes back the frame after)
    B.guards.push({ dead: false }); const shut = B.shielded; hit('boss'); B.guards.length = 0; hit('lightning');
    const none = !dmgBy(log, 'reflect').length && !lines.length && !hurt.length && B.hp === hp;
    hit('boss'); const back = dmgBy(log, 'reflect').length === 1 && B.hp < hp;
    return ok(shut && none && back, { shut, none, back, lines: lines.length, hurt: hurt.length });
  },
});
