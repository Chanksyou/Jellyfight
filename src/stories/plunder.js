// Stories: the Plunder Jelly's words (docs/jelly-types/types/plunder.md): its Treasure picks (Re-spin, Trade, Gamble,
// Pair Up: run.js dealTreasures, ui.js choose actions) and its hoard (stack-cap, on-stack, on-treasure, on-treasure-stats,
// treasure-save, per of="epic-treasures"). Shared helpers are in ./kit.js.
import { CONTENT, compileUpgrades } from '../content.js';
import { parse } from '../kdl.js';
import { TREASURES, threeOfAKindTreasures, BASE_STATS } from '../stats.js';
import { tierOdds } from '../spin.js';
import { seededRandom } from '../story-random.mjs';
import { bus, PLAYER } from '../events.js';
import { G, V, fresh, give, near, ok, record, roachAt, setupFight, spy, step, story, stub } from './kit.js';

// The run takes an extra Attack upgrade made of `kdl` (effect words), for this story only; its mods
function words(kdl) {
  const { run } = G();
  const [u] = compileUpgrades(parse(`upgrade "storyWords" jelly="normal" name="Story" icon="🧪" text="Story words." {\n${kdl}\n}`, 'story.kdl'), CONTENT.jellies, 'story.kdl');
  stub(CONTENT, 'upgrades', [...CONTENT.upgrades.filter((x) => x.id !== u.id), u]);
  run.upgrades = [...run.upgrades.filter((id) => id !== u.id), u.id];
  return run.mods;
}
const randoms = (...values) => { const q = [...values]; stub(Math, 'random', () => (q.length ? q.shift() : 0.9)); };
const modal = () => document.querySelector('.jf-modal');
const button = (id) => modal().querySelector(`[data-act="${id}"]`);
const cards = () => [...modal().querySelectorAll('.jf-pick .jf-card')];
const titleNow = () => modal().querySelector('h2')?.textContent || '';
const plain = (rarity, not = []) => TREASURES.filter((t) => t.rarity === rarity && t.levels.length === 1 && t.stack > 1 && !t.needs && !t.retired && !not.includes(t.id));
const levelled = () => TREASURES.find((t) => t.levels.length > 1 && !t.needs && !t.retired);
const total = () => [...G().run.owned].reduce((n, id) => n + G().run.owned.count(id), 0);
const close = (a, b, d = 1e-6) => Math.abs(a - b) < d;

story('treasures/treasure-respin', {
  about: 'treasure-respin (the Plunder Jelly, Loaded Dice): a Treasure pick has a Re-spin button. With 2 Re-spins and luck=15, each one deals new Treasures (rolled with 15, then 30 more Luck) and counts down; at 0 it is disabled and does nothing; a card picked after it is taken as usual.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), M = words('treasure-respin 2 luck=15'), luck = [];
    const real = run.rollChest.bind(run);
    stub(run, 'rollChest', (source, n, rng, l = 0) => { if (n === 3) luck.push(l); return real(source, n, rng, l); });
    run.pickTreasure();
    const first = button('respin')?.textContent;
    button('respin').click();
    const second = button('respin')?.textContent;
    button('respin').click();
    const third = button('respin'), off = third?.disabled;
    third?.click();
    const rolls = luck.length, before = total();
    cards()[0].click();
    return ok(M.treasureRespin.count === 2 && /Re-spin \(2\)/.test(first) && /Re-spin \(1\)/.test(second) && /Re-spin \(0\)/.test(third?.textContent) && off
      && rolls === 3 && luck.join() === '0,15,30' && total() === before + 1, { first, second, third: third?.textContent, off, luck, owned: total() });
  },
});

story('treasures/spin-match', {
  about: 'spin-match 2 (Pair Up): 2 Treasures of a rarity on a Treasure Spin upgrade 1 of them (never the other card) a rarity; the highest rarity there twice goes first. Without it a pair stays as dealt and 3 of a kind still upgrades.',
  setup() { fresh({ elites: false }); },
  play() {
    const [a, b, c] = plain('common'), [r1, r2] = plain('rare'), pool = TREASURES.filter((t) => !t.retired);
    const tier = (o) => o.map((t) => t.rarity).join();
    const pair = threeOfAKindTreasures([a, b, r1], pool, seededRandom(3), 2);
    const kept = threeOfAKindTreasures([a, b, r1], pool, seededRandom(3), 3);
    const high = threeOfAKindTreasures([r1, a, r2], pool, seededRandom(4), 2);
    const three = threeOfAKindTreasures([a, b, c], pool, seededRandom(5), 3);
    // in a real deal: the chest's roll comes back with Pair Up applied
    const { run } = G(); words('spin-match 2');
    let shown = null;
    stub(run, 'rollChest', () => [a, b, r1]);
    stub(run, 'offer', (t, s, list) => { shown = list; });
    run.pickTreasure();
    const dealt = shown?.filter((t) => t.upgraded).length === 1 && shown.some((t) => t.id === r1.id);
    return ok(tier(pair).split(',').filter((r) => r === 'rare').length === 2 && pair[2] === r1 && pair.filter((t) => t.upgraded).length === 1
      && kept.every((t, i) => t === [a, b, r1][i]) && high.filter((t) => t.rarity === 'epic').length === 1 && high[1] === a
      && three.filter((t) => t.upgraded && t.rarity === 'rare').length === 1 && dealt,
    { pair: tier(pair), kept: tier(kept), high: tier(high), three: tier(three), dealt: shown && tier(shown) });
  },
});

story('treasures/spin-option', {
  about: 'spin-option: Trade (count=2) skips the offer and levels up 2 Treasures you own, never adding a copy of one without levels, and with none to level it is disabled. Gamble (takes=2 speed=8): a win (a roll under 0.5) lets you pick 2 of the offered cards, one at a time; a loss takes none, costs no Health and gives +8% Move speed for the act. A second gamble word (takes=3 damage=15) merges: a win takes all 3 at once, a loss also gives +15% Attack damage. The act\'s stats are kept on a reload and are gone in a new act.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), out = {};
    // Trade: none owned, one without levels, then 2 to level
    words('spin-option "trade" count=2');
    run.pickTreasure();
    out.none = button('trade')?.disabled && /none can level up/.test(button('trade').textContent);
    run.ui.close();
    const [c] = plain('common'); give(c.id);
    run.pickTreasure();
    out.none &&= button('trade').disabled;
    run.ui.close();
    const [a, b] = TREASURES.filter((t) => t.levels.length > 1 && t.rarity === 'common' && !t.needs && !t.retired); give(a.id, b.id);
    const before = total();
    run.pickTreasure();
    button('trade').click();
    out.trade = total() === before + 2 && run.owned.count(a.id) === 2 && run.owned.count(b.id) === 2 && run.owned.count(c.id) === 1;
    run.ui.close();
    // Gamble won: two picks
    run.owned.clear();
    words('spin-option "gamble" takes=2 speed=8');
    run.pickTreasure();
    out.label = /1 in 2 for 2/.test(button('gamble')?.textContent);
    randoms(0.1); button('gamble').click();
    const won = titleNow();
    cards()[0].click();
    const more = modal().querySelector('.sub')?.textContent || '', left = cards().length;
    cards()[0].click();
    out.won = /Gamble won/.test(won) && /1 more/.test(more) && left === 2 && total() === 2;
    run.ui.close();
    // Gamble lost: nothing, no Health, +8% Move speed for the act
    run.owned.clear();
    const hp = run.health, speed = run.S.moveSpeed;
    run.pickTreasure(); randoms(0.9); button('gamble').click();
    out.lost = total() === 0 && run.health === hp && close(run.S.moveSpeed - speed, BASE_STATS.moveSpeed * 0.08);
    run.ui.close();
    // Double Down: merged, all 3 at once; its loss adds Attack damage too
    run.actBonus = {}; run.owned.clear();
    const D = words('spin-option "gamble" takes=2 speed=8\nspin-option "gamble" takes=3 damage=15');
    out.merged = D.spinOptions.gamble.takes === 3 && D.spinOptions.gamble.speed === 8 && D.spinOptions.gamble.damage === 15;
    run.pickTreasure(); randoms(0.1); button('gamble').click();
    out.all = total() === 3 && cards().every((c) => c.classList.contains('jf-won'));
    run.ui.close();
    run.owned.clear();
    const dmg = run.S.bubbleDamage;
    run.pickTreasure(); randoms(0.9); button('gamble').click();
    out.downLost = total() === 0 && close(run.S.bubbleDamage - dmg, BASE_STATS.bubbleDamage * 0.15);
    run.ui.close();
    out.kept = run.progress().actBonus.bubbleDamage > 0 && !('actBonus' in run.carryOver());
    return ok(Object.values(out).every(Boolean), out);
  },
});

story('combos/twin-cherries-with-gamble', {
  about: 'Twin Cherries on a won Gamble: each Treasure it takes rolls for the extra copy, picked one at a time or all at once; a one-of-a-kind one never does, a copy never rolls again, and at 0 Luck none come.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), T = (id) => TREASURES.find((t) => t.id === id), IDS = ['nailClipper', 'goldRing', 'feather'], out = {};
    stub(run, 'onResume', () => {});
    const win = (takes, luck) => {
      run.owned.clear(); give('twinCherries'); run.stats.luck = luck;
      stub(run.ui, 'choose', (_t, _s, left, pick) => pick(left[0]));
      stub(Math, 'random', () => 0.1);
      run.gamble({ takes }, IDS.map(T), () => {}, () => {});
      return IDS.map((id) => run.owned.count(id)).join();
    };
    out.all = win(3, 100); out.two = win(2, 100); out.unlucky = win(3, 0);
    return ok(out.all === '2,2,1' && out.two === '2,2,0' && out.unlucky === '1,1,1', out);
  },
});

story('treasures/chest-rarity-mult', {
  about: 'chest-rarity-mult "common" 0.5 (All In): Common Treasures turn up about half as often in a chest\'s roll, and the Spin\'s Luck panel shows the lower Common chance (the panel\'s before stays as it was).',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G();
    const commons = () => { stub(Math, 'random', seededRandom(11)); let n = 0; for (let i = 0; i < 600; i++) if (run.rollChest('room', 1)[0]?.rarity === 'common') n++; return n / 600; };
    const pool = TREASURES.filter((t) => run.takeable(t));
    const plainShare = commons(), plainOdds = tierOdds('treasure', { pool })[0];
    const M = words('chest-rarity-mult "common" 0.5');
    const halfShare = commons(), halfOdds = tierOdds('treasure', { pool, rarityMult: M.chestRarityMult })[0];
    const expect = plainShare * 0.5 / (plainShare * 0.5 + 1 - plainShare);
    return ok(M.chestRarityMult.common === 0.5 && Math.abs(halfShare - expect) < 0.06 && halfOdds.now < plainOdds.now && close(halfOdds.was, plainOdds.was),
      { plainShare, halfShare, expect, plainOdds, halfOdds });
  },
});

story('treasures/stack-cap', {
  about: 'stack-cap 8 (Smuggler\'s Cut): a stackable Treasure (stack=5) can be taken up to 8 copies, and its pick card says 1/8; a Treasure with levels and a Legendary keep their own caps.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), [t] = plain('common'), L = levelled(), leg = TREASURES.find((x) => x.rarity === 'legendary' && !x.needs && !x.retired);
    for (let i = 0; i < 5; i++) give(t.id);
    const before = run.takeable(t);
    words('stack-cap 8');
    const five = run.takeable(t);
    for (let i = 0; i < 3; i++) give(t.id);
    const eight = run.takeable(t);
    let shown = null;
    run.owned.clear();
    stub(run, 'rollChest', () => [t]);
    stub(run, 'offer', (x, s, list) => { shown = list; });
    run.pickTreasure();
    return ok(!before && five && !eight && run.stackCap(t) === 8 && run.stackCap(L) === L.stack && run.stackCap(leg) === 1 && shown?.[0]?.delta === '1/8',
      { before, five, eight, levelled: run.stackCap(L), legendary: run.stackCap(leg), delta: shown?.[0]?.delta });
  },
});

story('treasures/on-stack', {
  about: 'on-stack "bubble-damage" 8 percent=#true (Smuggler\'s Cut): taking a second copy of a stackable Treasure gives +8% Attack damage for the run; the first copy and levelling up a Treasure with levels give nothing. It is kept into the next act.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), [t] = plain('common'), L = levelled(), base = run.baseStats.bubbleDamage;
    words('on-stack "bubble-damage" 8 percent=#true');
    const d0 = run.S.bubbleDamage;
    run.gain(t); const first = run.S.bubbleDamage - d0;
    run.gain(t); const second = run.S.bubbleDamage - d0;
    run.gain(L); run.gain(L); const lv = run.S.bubbleDamage - d0;
    run.ui.close();
    return ok(close(first, 0) && close(second, base * 0.08) && close(lv, second) && close(run.carryOver().grown.bubbleDamage, base * 0.08), { first, second, lv });
  },
});

story('treasures/on-treasure', {
  about: 'on-treasure { ring 0.2 dmg=2.2 stun=1 } (Treasure Map): touching a Treasure in the room hits bugs within 20 cm for 2.2x power (4x Attack damage) and Stuns them for 1 s, before its pick opens; a bug 30 cm off is not hit, and the Store Coupon\'s extra pick does not set it off again.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, player } = G();
    words('on-treasure {\n    ring 0.2 dmg=2.2 stun=1\n}');
    const log = record('damage_taken'), stuns = record('status_applied');
    const inside = roachAt(0.1, 0), outside = roachAt(0.3, 0);
    const chest = run.placeTreasure(player.position.clone(), Infinity, 0);
    stub(chest, 'update', () => 'taken');
    run.updateRoomTreasures(0);
    chest.hide();
    const hits = log.filter((d) => d.targetId === inside.id), far = log.filter((d) => d.targetId === outside.id);
    const stunned = stuns.some((s) => s.targetId === inside.id && s.status === 'stun');
    const picking = !!modal().querySelector('.jf-pick');
    run.ui.close();
    const n = log.length;
    run.pickTreasure('Store Coupon!', 'Choose an extra Treasure.', 'room', 0);
    run.ui.close();
    return ok(hits.length === 1 && close(hits[0].amount, run.power * 2.2, 0.01) && !far.length && stunned && picking && log.length === n,
      { hits: hits.map((d) => d.amount), power: run.power, far: far.length, stunned, picking });
  },
});

story('treasures/on-treasure-stats', {
  about: 'on-treasure-stats health=3 shield=3 shield-most=12 (Dead Man\'s Hoard): each Treasure touched in the room gives +3 Health (healed too) and +3 Shield for the act; after 5 Treasures that is +15 Health and the Shield stops at +12. A new act starts without them.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G();
    words('on-treasure-stats health=3 shield=3 shield-most=12');
    const h0 = run.S.health, s0 = run.S.shield;
    run.health = h0;
    for (let i = 0; i < 5; i++) run.treasureOpened();
    const dh = run.S.health - h0, ds = run.S.shield - s0, healed = run.health === run.S.health;
    return ok(dh === 15 && ds === 12 && healed && !('actBonus' in run.carryOver()), { dh, ds, healed });
  },
});

story('treasures/treasure-save', {
  about: 'treasure-save health=0.5 (Dead Man\'s Hoard): once per act, a hit that would take the last Health gives up 1 Treasure you own that is not Legendary and leaves you at 50% Health; the Legendary stays. A second killing hit that act, or one with only Legendaries owned, is not saved.',
  setup() { fresh({ elites: false, hurt: true }); },
  play() {
    const { run } = G(), [c] = plain('common'), leg = TREASURES.find((x) => x.rarity === 'legendary' && !x.needs && !x.retired && !x.heals);
    const deaths = []; stub(run, 'die', () => deaths.push(run.t));
    words('treasure-save health=0.5');
    give(c.id, leg.id);
    run.health = 1; run.iFrames = 0;
    run.hurt(5);
    const saved = close(run.health, run.S.health * 0.5) && !run.owned.has(c.id) && run.owned.has(leg.id) && run.treasureSaved && !deaths.length;
    run.health = 1; run.iFrames = 0;
    run.hurt(5);
    const once = deaths.length === 1;
    // a fresh act with only the Legendary: no save
    run.treasureSaved = false; run.health = 1; run.iFrames = 0;
    run.hurt(5);
    const onlyLegendary = deaths.length === 2 && run.owned.has(leg.id);
    return ok(saved && once && onlyLegendary, { saved, once, onlyLegendary, health: run.health });
  },
});

story('treasures/per-rarity-sources', {
  about: 'per of="epic-treasures" and of="legendary-treasures" (All In): they count copies of Epic Treasures owned, and Legendary Treasures plus evolutions, live as they change: +6% Fire rate per Epic and +12% Attack damage per Legendary.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), base = run.baseStats;
    const [e] = plain('epic'), leg = TREASURES.find((x) => x.rarity === 'legendary' && !x.needs && !x.retired);
    give(e.id, e.id, leg.id);
    const epics = run.ownedOf('epic'), legendaries = run.ownedOf('legendary');
    run.evolved.push(CONTENT.evolutions[0].id);
    const withEvo = run.ownedOf('legendary');
    run.evolved.pop(); run.owned.clear();
    words('per "fire-rate" 6 of="epic-treasures" percent=#true\nper "bubble-damage" 12 of="legendary-treasures" percent=#true');
    const f0 = run.S.fireRate, d0 = run.S.bubbleDamage;
    stub(run, 'ownedOf', (r) => ({ epic: 2, legendary: 3 })[r] || 0);
    const df = run.S.fireRate - f0, dd = run.S.bubbleDamage - d0;
    return ok(epics === 2 && legendaries === 1 && withEvo === 2 && close(df, base.fireRate * 0.12) && close(dd, base.bubbleDamage * 0.36), { epics, legendaries, withEvo, df, dd });
  },
});

// the Doubloon (the Plunder Jelly's main attack) fired by hand at the nearest bug, and what's flying let land
function doubloon(M) {
  const { run, player } = G(), B = run.bubbles;
  B.hit = 1;
  return B.elementVolley('plunder', B.mainParams('plunder', M), player.position.clone().add(V(0, 0.06, 0)), run.S, M);
}
const land = () => { const { run } = G(); for (let i = 0; i < 90 && run.bubbles.list.length; i++) { run.bubbles.fly(1 / 60, run.S, run.mods); run.bubbles.effects(1 / 60, run.S); } };
const kill = (e) => bus.emit('damage_taken', { targetId: e.id, amount: 1e6, source: 'story' });

story('treasures/wanted', {
  about: 'wanted (the Plunder Jelly): every few seconds a bug with no mark gets a teal Wanted ring. Killing it brings the next room Treasure 4 s sooner, gives Hot Hand (+25% of base Fire rate for 4 s) and clears the ring; killing another bug does none of that.',
  setup() { setupFight({ lash: false, bubbles: false }); roachAt(0, -0.3); roachAt(0.1, -0.3); },
  play() {
    const { run, enemies } = G(), g = run.gadgets, M = words('wanted every=2 pull=4 rate=25 time=4');
    run.treasureTimesLeft = [run.t + 30];
    step(60 * 3, () => g.wantedId != null);
    const marked = enemies.list.find((e) => e.id === g.wantedId), other = enemies.list.find((e) => e !== marked && !e.dead), shown = g.wantedMark.visible;
    const at = run.treasureTimesLeft[0], fr0 = run.S.fireRate;
    kill(other); step(1);
    const afterOther = run.treasureTimesLeft[0], hot0 = run.hotHandT || 0;
    kill(marked); step(1);
    const after = run.treasureTimesLeft[0], fr1 = run.S.fireRate, base = BASE_STATS.fireRate;
    return ok(!!M.wanted && !!marked && shown && afterOther === at && !hot0 && close(after, at - 4) && run.hotHandT > 3.9 && close(fr1 - fr0, base * 0.25, 1e-6) && g.wantedId === null && !g.wantedMark.visible,
      { shown, at, afterOther, after, fr0, fr1, hot: run.hotHandT });
  },
});

story('treasures/wanted-up', {
  about: 'wanted-up (Black Spot, Overclocked Hoard): the Wanted bug takes 40% more damage than another; killing it pulls Treasure cooldowns 3 s nearer (the mouse, reflect); a Wanted Elite killed with elite-drop=1 leaves an extra Treasure in the room.',
  setup() { setupFight({ lash: false, bubbles: false }); roachAt(0, -0.3, { still: true, hp: 100 }); roachAt(0.1, -0.3, { still: true, hp: 100 }); },
  play() {
    const { run, enemies } = G(), g = run.gadgets, M = words('wanted every=4 pull=0 rate=0 time=0\nwanted-up every=0.5 vuln=0.4 elites=#true elite-drop=1 cooldown=3');
    step(60 * 2, () => g.wantedId != null);
    const soon = g.wantedId != null;   // 4 x 0.5 = 2 s, first one at 60% of that
    const marked = enemies.list.find((e) => e.id === g.wantedId), other = enemies.list.find((e) => e !== marked);
    for (const e of [marked, other]) bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'story' });
    const lostW = 100 - marked.hp, lostO = 100 - other.hp;
    g.t.mouse = 5; run.reflectAt = run.t + 5;
    kill(marked); step(1);
    const mouse = g.t.mouse, reflect = run.reflectAt - run.t;
    run.phase = 'explore';
    const placed = spy(run, 'placeTreasure');
    run.wantedKill(run.player.position.clone(), 0.03, run.player.position.y, { base: run.player.position.clone() });
    return ok(!!M.wantedUp && soon && close(lostW, 14) && close(lostO, 10) && mouse < 2.1 && reflect < 2.1 && placed.length === 1,
      { soon, lostW, lostO, mouse, reflect, placed: placed.length });
  },
});

story('combos/overclocked-hoard-trims-every-cooldown', {
  about: 'Overclocked Hoard: a Wanted kill brings Whale Bath Toy, Doorstop, Disco Ball, Chore List and Bioluminescent Wake 3 s nearer too, as it does a timed Treasure (Guitar Pick).',
  setup() { setupFight({ types: 'plunder', lash: false, bubbles: false }); G().run.upgrades.push('overclockedHoard'); give('whale', 'doorstop', 'discoBall', 'choreList', 'bioWake', 'guitarPick'); step(2); },
  play() {
    const { run } = G(), g = run.gadgets, M = run.mods, pick = M.timed.find((x) => x.owner === 'guitarPick').key;
    run.spoutAt = run.t; run.wallSpringAt = run.t + 4; run.wake.lastIgnite = run.wake.clock; g.t.spotlight = 4; g.t.bounty = 20; g.t[pick] = 5;
    const left = () => ({ whale: M.landHeal.every - (run.t - run.spoutAt), doorstop: run.wallSpringAt - run.t, disco: g.t.spotlight, chores: g.t.bounty, wake: M.wake.cooldown - (run.wake.clock - run.wake.lastIgnite), guitar: g.t[pick] });
    const was = left();
    run.wantedKill(run.player.position.clone(), 0.03, run.player.position.y);
    const now = left(), nearer = Object.fromEntries(Object.keys(was).map((k) => [k, +(was[k] - now[k]).toFixed(3)]));
    return ok(Object.keys(nearer).length === 6 && Object.values(nearer).every((n) => n === 3), nearer);
  },
});

story('treasures/roll-damage', {
  about: 'roll-damage (Cursed Doubloon): each hit of your own main attack rolls: 7 in 10 do 1.35x, the rest 0.5x, so a lucky Doubloon does 2.7x a dull one.',
  setup() { setupFight({ lash: false, bubbles: false }); roachAt(0, -0.14); },
  play() {
    const M = words('roll-damage chance=0.7 high=1.35 low=0.5'), bug = G().enemies.list[0];
    const hit = (r) => { const log = record('damage_taken'); stub(Math, 'random', () => r); doubloon(M); land(); return log.filter((d) => d.targetId === bug.id && d.targetId !== PLAYER).map((d) => d.amount); };
    const lucky = hit(0.1), dull = hit(0.95);
    return ok(lucky.length === 1 && dull.length === 1 && close(lucky[0] / dull[0], 1.35 / 0.5, 1e-6), { lucky, dull });
  },
});

story('treasures/broadside', {
  about: 'broadside (Broadside): every 2nd Doubloon volley also fires 1 more Doubloon per Epic or Legendary owned (3 here), up to most=6 (6 with 10 owned); other volleys fire as usual.',
  setup() { setupFight({ lash: false, bubbles: false }); roachAt(0, -0.14); },
  play() {
    const { run } = G(), M = words('broadside every=2 most=6 spread=28'), B = run.bubbles;
    let own = { epic: 2, legendary: 1 };
    stub(run, 'ownedOf', (r) => own[r] || 0);
    const shots = () => { const n0 = B.list.length; doubloon(M); const n = B.list.length - n0; land(); return n; };
    const one = shots(), two = shots(); own = { epic: 5, legendary: 5 };
    const three = shots(), four = shots();
    return ok(two - one === 3 && three === one && four - one === 6, { one, two, three, four });
  },
});

// --- the Plunder Jelly itself (content/jellies.kdl "plunder") and its 12 Attack upgrades
const PLUNDER_POOL = ['loadedDice', 'pairUp', 'pawnShop', 'doubleDown', 'allIn', 'cursedDoubloon', 'broadside', 'overclockedHoard', 'smugglersCut', 'treasureMap', 'blackSpot', 'deadMansHoard'];
const asPlunder = () => { setupFight({ types: 'plunder', lash: false }); G().player.velocity.set(0, 0, 0); stub(G().player, 'update', () => {}); };

story('types/plunder-plays', {
  about: 'A Plunder Jelly hurts bugs only with its Doubloons, 5 a hit (Attack damage 5 x hit 1) at its Fire rate of 1.45, with 18 Health and 102% Move speed. It starts with Wanted, 1 Re-spin and Gamble on Treasure picks, and +0.5 Attack damage per Treasure found: 6 found is 8.',
  setup: () => asPlunder(),
  play() {
    const { run } = G(), M = run.mods, log = record('damage_taken'), bug = roachAt(0, -0.15), home = bug.pos.clone();
    for (let i = 0; i < 60 * 4; i++) { step(1); bug.pos.copy(home); }
    const hits = log.filter((d) => d.targetId === bug.id), coins = hits.filter((d) => d.feedback?.element === 'plunder');
    const S = run.S, base = { dmg: S.bubbleDamage, fr: S.fireRate, hp: S.health, ms: S.moveSpeed };
    run.chestsOpened = 6; run._modsE = null;
    const found = run.S.bubbleDamage;
    return ok(hits.length >= 4 && coins.length === hits.length && hits.every((d) => close(d.amount, 5)) && close(base.dmg, 5) && close(base.fr, 1.45) && base.hp === 18 && close(base.ms, 1.02)
      && close(found, 8) && !!M.wanted && M.treasureRespin.count === 1 && M.spinOptions.gamble?.takes === 2 && run.attack.kind === 'plunder',
      { hits: hits.map((d) => +d.amount.toFixed(2)), base, found, kind: run.attack.kind });
  },
});

story('types/plunder-look', {
  about: 'The Plunder Jelly wears its corsair look (three coins and a gold star circling over its bell, no added lights) and its Doubloon flies as a spinning coin; another jelly wears none.',
  setup: () => asPlunder(),
  play() {
    const { run } = G();
    const lights = () => { let n = 0; G().APT.scene.traverse((o) => { if (o.isLight) n++; }); return n; };
    const l0 = lights();
    step(5);
    const piece = () => run.adorn.pieces.corsair, on = !!piece()?.group.visible && piece().group.children.every((c) => c.visible), parts = piece()?.group.children.length;
    roachAt(0, -0.15);
    step(60 * 2, () => run.bubbles.list.some((b) => b.tint === 'plunder'));
    const flying = run.bubbles.list.some((b) => b.tint === 'plunder'), l1 = lights();
    fresh({ types: 'fire' }); step(5);
    const off = !piece()?.group.visible;
    return ok(on && parts === 4 && flying && l0 === l1 && off, { on, parts, flying, l0, l1, off });
  },
});

story('types/plunder-has-12-upgrades', {
  about: 'The Plunder Jelly has exactly 12 Attack upgrades, each compiles and every one of them works on top of its kit (taking all 12 at once still leaves the run sound).',
  setup: () => asPlunder(),
  play() {
    const { run } = G(), mine = CONTENT.upgrades.filter((u) => u.jelly === 'plunder').map((u) => u.id);
    run.upgrades = [...PLUNDER_POOL]; run._modsE = null;
    const M = run.mods;
    step(30);
    return ok(mine.join() === PLUNDER_POOL.join() && M.treasureRespin.count === 2 && M.spinMatch === 2 && M.spinOptions.trade?.count === 2 && M.spinOptions.gamble?.takes === 3
      && M.rollDamage && M.broadside && M.wantedUp.vuln === 0.4 && M.stackCap === 8 && M.onTreasure.length === 1 && M.treasureSave && Number.isFinite(run.S.bubbleDamage),
      { mine, respin: M.treasureRespin, options: M.spinOptions });
  },
});

story('phone/plunder-treasure-pick-buttons', {
  phone: true,
  about: 'On a phone, a Plunder Jelly\'s Treasure pick with Pawn Shop shows Re-spin, Trade and Gamble as buttons at least 44 px tall with text at least 12 px, on screen and without the pick scrolling sideways.',
  setup() { fresh({ types: 'plunder', elites: false }); },
  play() {
    const { run } = G();
    run.upgrades = ['pawnShop']; run._modsE = null;
    run.pickTreasure();
    const m = modal(), btns = ['respin', 'trade', 'gamble'].map((id) => button(id));
    const sizes = btns.map((b) => { const r = b?.getBoundingClientRect(); return b && { h: Math.round(r.height), right: Math.round(r.right), font: parseFloat(getComputedStyle(b).fontSize) }; });
    const W = innerWidth, wide = m.scrollWidth <= m.clientWidth + 1;
    return ok(sizes.every((s) => s && s.h >= 44 && s.font >= 12 && s.right <= W) && wide, { sizes, W, wide });
  },
});

story('combos/gamble-keeps-not-with-apart', {
  about: 'A won Gamble never gives two Treasures that cancel each other out (not-with=), whichever way round they are and whichever of them says so: taking every card, the first of the two on the table is taken and the other stays, and the toast says so; picking one at a time, the other leaves the offer.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), T = (id) => TREASURES.find((t) => t.id === id), out = {};
    stub(run, 'onResume', () => {});
    let said = '', then = 0;
    stub(run.hud, 'toast', (t) => { said = t; });
    const win = (takes, ids) => {
      run.owned.clear(); said = ''; then = 0;
      const offers = [];
      stub(run.ui, 'choose', (_t, _s, left, pick) => { offers.push(left.map((t) => t.id).join('+')); pick(left[0]); });
      stub(Math, 'random', () => 0.1);
      run.gamble({ takes }, ids.map(T), () => { then++; }, () => {});
      return [ids.filter((id) => run.owned.has(id)).join('+'), then, ...offers].join(' ');
    };
    const M = 'metronome', S = 'sewingMachine', F = 'feather';
    out.all = win(3, [M, F, S]); out.said = said;
    out.turned = win(3, [S, F, M]);
    out.two = win(2, [M, S, F]);
    out.short = win(3, [M, F, S, 'stepStool']);
    out.none = win(2, [M, S, S]);                  // nothing left to pick: the pick just ends
    // only one of the two says it (as Pot Lid may of Bloody Fangs): either order still keeps them apart
    const real = T(S).notWith; T(S).notWith = [];
    try { out.oneWay = win(3, [M, F, S]); out.oneWayTurned = win(3, [S, F, M]); } finally { T(S).notWith = real; }
    out.plain = win(3, [F, 'stepStool', 'dartboard']);
    return ok(out.all === 'metronome+feather 1' && /Sewing Machine/.test(out.said) && !/all 3/.test(out.said) && out.turned === 'sewingMachine+feather 1'
      && out.two === 'metronome+feather 1 metronome+sewingMachine+feather feather' && out.short === 'metronome+feather+stepStool 1 metronome+feather+sewingMachine+stepStool feather+stepStool stepStool'
      && out.none === 'metronome 1 metronome+sewingMachine+sewingMachine' && out.oneWay === out.all && out.oneWayTurned === out.turned && out.plain === 'feather+stepStool+dartboard 1', out);
  },
});
