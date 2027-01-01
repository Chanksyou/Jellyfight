// Stories: treasure effect words. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import * as THREE from 'three';
import { sfx } from '../sfx.js';
import { bus, PLAYER } from '../events.js';
import { CONTENT, compileMods, compileTreasures } from '../content.js';
import { rollCards, RARITY, BASE_STATS, TREASURES } from '../stats.js';
import { elementParams } from '../words.js';
import { parse } from '../kdl.js';
import { juice } from '../juice.js';
import { bagRows } from '../treasure-bag.js';
import { seededRandom } from '../story-random.mjs';
import { BASE_FIRE_RATE, G, V, dmgBy, fresh, give, hitJelly, holdJelly, near, ok, record, restore, roachAt, setupFight, spawn, startVacuum, spy, steadyBugs, step, story, stub, tp, withElement } from './kit.js';

// --- treasures: one story per effect word (content/treasures.kdl, TREASURE_WORDS in words.js)

story('treasures/pierce', {
  about: 'pierce (Bobby Pin): a bubble pops through up to 3 bugs in a line.',
  setup() { setupFight({ lash: false }); give('bobbyPin'); G().run.stats.bubbles = 1; [0.2, 0.25, 0.3].forEach((z) => roachAt(0, -z)); },
  play() { step(240); const hurt = G().enemies.list.filter((e) => e.hp < e.maxHp).length; return ok(hurt >= 2, { hurt }); },
});
story('treasures/pierce-splash', {
  about: 'pierce (Bobby Pin): a piercing bubble still splashes, where it first hits, so a bug beside the one it pierces takes the splash.',
  setup() { setupFight({ lash: false }); give('bobbyPin'); Object.assign(G().run.stats, { bubbles: 1, bubbleSize: 2 }); roachAt(0, -0.2); roachAt(0.02, -0.2); },   // big bubbles: a wide splash, so the bugs' own spacing can't dodge it
  play() {
    const log = record('damage_taken');
    step(120, () => dmgBy(log, 'splash').length > 0);
    const splash = dmgBy(log, 'splash').length, direct = dmgBy(log, 'bubble').length;
    return ok(splash > 0 && direct > 0, { splash, direct });
  },
});
story('treasures/golden-bubble', {
  about: 'golden-bubble (Gold Ring): every 10th bubble is golden (Gold Ring\'s does no extra damage: its payout is the coin).',
  setup() { setupFight({ lash: false }); give('goldRing'); roachAt(0, -0.15); },
  play() {
    const { run } = G(), opts = [];
    const blow = run.bubbles.blow.bind(run.bubbles);
    stub(run.bubbles, 'blow', (o, t, x) => { opts.push(x.golden); return blow(o, t, x); });
    step(60 * 13);
    const golden = opts.filter((g) => g === 1).length;
    return ok(opts.length >= 20 && golden === Math.floor(opts.length / 10), { blown: opts.length, golden });
  },
});
story('treasures/golden-coin', {
  about: 'golden-bubble coin= (Gold Ring) on a Fire jelly: every 10th Element volley is golden too, keeping its fire look; a bug a golden hit finishes drops a big gold XP gem worth 4x its XP; one finished by an ordinary hit drops plain XP.',
  setup() { setupFight({ bubbles: false, lash: false }); give('goldRing'); withElement('fire'); roachAt(0, -0.15); step(2); },
  play() {
    const { run } = G(), B = run.bubbles, opts = [];
    const blow = B.blow.bind(B);
    stub(B, 'blow', (o, t, x) => { opts.push(x); return blow(o, t, x); });
    const at = G().player.position.clone().setY(G().player.position.y + 0.04);
    for (let i = 0; i < 10; i++) B.elementVolley('fire', run.mods.element.fire, at, run.S, run.mods);
    const shots = opts.filter((x) => x.tint === 'fire'), gold = shots.filter((x) => x.golden);
    const kill = (golden) => { const e = roachAt(0.05, 0.05, { hp: 1 }), n = run.xpDrops.list.length; bus.emit('damage_taken', { targetId: e.id, amount: 50, source: 'story', feedback: { golden } }); return run.xpDrops.list.slice(n).reduce((s, d) => s + d.value, 0); };
    const xp = G().enemies.list[0].T.xp, coin = kill(true), plain = kill(false);
    return ok(gold.length >= 1 && gold.length <= Math.ceil(shots.length / 10) && coin >= xp * 4 && plain < xp * 4, { shots: shots.length, gold: gold.length, coin, plain, xp });
  },
});
story('treasures/giant-bubble', {
  about: 'giant-bubble (Reed Stick): every 6th bubble brings a giant, slow one.',
  setup() { setupFight({ lash: false }); give('reedStick'); roachAt(0, -0.15); },
  play() {
    const { run } = G(), opts = [];
    const blow = run.bubbles.blow.bind(run.bubbles);
    stub(run.bubbles, 'blow', (o, t, x) => { opts.push(x); return blow(o, t, x); });
    step(60 * 8);
    const giants = opts.filter((x) => x.big).length, normal = opts.length - giants;
    return ok(giants >= 1 && giants === Math.floor(normal / 6) && opts.find((x) => x.big).size === 2.5, { normal, giants });
  },
});
// the combined effects of one treasure written in these words (no run needed)
const modsOf = (src) => {
  const [t] = compileTreasures(parse(`treasure "w" name="W" icon="x" rarity="legendary" text="x" {\n${src}\n}`, 'w.kdl'), 'w.kdl');
  const m = compileMods(new Set(), [], []);
  for (const fx of t.effects) fx(m, 0);
  return m;
};
story('treasures/element-up', {
  about: 'element-up: changes one number of an element attack: some add (burnTime, count) and the rest multiply (burn), as a jelly type\'s Attack upgrades use it.',
  setup() {},
  play() {
    const m = modsOf('element-up "fire" burn=2 burnTime=3'), base = elementParams('fire');
    return ok(m.element.fire.burn === base.burn * 2 && m.element.fire.burnTime === base.burnTime + 3, { burn: m.element.fire.burn, burnTime: m.element.fire.burnTime });
  },
});
story('treasures/wind-blade', {
  about: 'Wind (Paper Fan) throws a crescent blade: it hits a bug 1.5 cm to the side of its flight line, where a plain bubble of the same size would miss.',
  setup() { setupFight({ lash: false }); roachAt(0, -0.3); },
  play() {
    const { run, player } = G(), B = run.bubbles, e = G().enemies.list[0], from = player.position.clone().setY(player.position.y + 0.03);
    const wind = B.blow(from, e, { size: 1, dmg: 1, tint: 'wind', elems: ['wind'], pierce: 2 });
    const plain = B.blow(from, e, { size: 1, dmg: 1, pierce: 1 });
    const side = wind.m.position.clone().add(V(0.015, 0, 0));
    const hits = [B.touches(wind, side, 0.005), B.touches(plain, side, 0.005)];
    B.release(wind); B.release(plain); B.list = B.list.filter((b) => b !== wind && b !== plain);
    return ok(hits[0] && !hits[1] && wind.m.userData.blade, { wind: hits[0], plain: hits[1], halfWidth: +wind.side.toFixed(4) });
  },
});
story('treasures/rarity-by-source', {
  about: 'At 0 Luck, ordinary room options roll 60/30/8/2 and elite options 40/40/15/5 across Common/Rare/Epic/Legendary (the roll, before three of a kind). Luck still lifts rarer tiers.',
  setup() { setupFight({ lash: false }); },
  play() {
    const { run } = G(), seen = { room: {}, elite: {} };let src = 'room';
    stub(run, 'offer', () => {});
    const roll = run.rollChest.bind(run);
    stub(run, 'rollChest', (source, ...a) => { const list = roll(source, ...a); for (const c of list) seen[src][c.rarity] = (seen[src][c.rarity] || 0) + 1; return list; });
    run.stats.luck = 0;stub(Math, 'random', seededRandom(41023));
    for (src of ['room', 'elite']) for (let i = 0; i < 1600; i++) { run.chestsOpened = 0; run.pickTreasure('', '', src); }
    const rates = { room: { ...seen.room }, elite: { ...seen.elite } }, expected = { room: { common: .6, rare: .3, epic: .08, legendary: .02 }, elite: { common: .4, rare: .4, epic: .15, legendary: .05 } };
    const matches = Object.entries(expected).every(([source, tiers]) => Object.entries(tiers).every(([tier, share]) => rates[source][tier] > 0 && Math.abs(rates[source][tier] / 4800 - share) < .025));
    const rareShare = (luck) => { stub(Math, 'random', seededRandom(41023)); run.stats.luck = luck; src = 'room'; seen.room = {}; for (let i = 0; i < 1600; i++) { run.chestsOpened = 0; run.pickTreasure('', '', 'room'); } return seen.room.rare / (seen.room.rare + seen.room.common); };
    const plain = rareShare(0), lucky = rareShare(100);run.stats.luck = 0;restore();
    return ok(matches && lucky > plain * 1.2, { rates, matches, plain, lucky });
  },
});
story('treasures/chest-rolls-have-no-minimum-rarity', {
  about: 'Either source can roll three Common treasures; no old Rare/Epic guarantee replaces the final option (three of a kind then makes one of them Rare).',
  setup() { setupFight({ lash: false }); },
  play() {
    const { run } = G();let list = [];const allCommon = {};
    stub(Math, 'random', seededRandom(125833));run.stats.luck = 0;
    for (const source of ['room', 'elite']) for (let i = 0; i < 200; i++) {list = run.rollChest(source);allCommon[source] ||= list.length === 3 && list.every(c => c.rarity === 'common');}
    restore();return ok(allCommon.room && allCommon.elite, { allCommon });
  },
});
story('treasures/pick-screen-order-and-rarity', {
  about: 'The treasure pick screen (UI.choose): the kit card: the big icon, the rarity written out above the name, then the text, and its levels as gems when it has more than one. The whole card wears its rarity: an Epic card washes and glows harder than a Common one, a Legendary gets the animated sheen. Picking pulses the won card while the other two burn away, and the modal closes a beat later.',
  setup() { setupFight({ lash: false }); },
  async play() {
    const { run } = G(), ui = run.ui;
    let picked = null;
    ui.choose('✨ A treasure!', 'Pick one to keep.', [
      { icon: '🧲', name: 'Plain Magnet', text: 'Pulls XP in.', tier: { name: 'Common', color: '#cfd6e0' } },
      { icon: '🔮', name: 'Deep Orb', text: 'Does something epic.', tier: { name: 'Epic', color: '#c77bff' }, at: 2, levels: [1, 2, 3] },
      { icon: '👑', name: 'Old Crown', text: 'Rule changer.', tier: { name: 'Legendary', color: '#ffe9a0' }, at: 3, levels: [1, 2, 3] },
    ], (c) => { picked = c; });
    const cards = [...ui.modal.querySelectorAll('.jf-card')];
    const inOrder = cards.every((el) => {
      const kids = [...el.children], at = (s) => kids.indexOf(el.querySelector(s));
      return at('.ic') < at('.rar') && at('.rar') < at('.ui-card-name') && at('.ui-card-name') < at('.ui-card-body') && el.classList.contains('ui-card');
    });
    const tints = cards.map((el) => el.style.getPropertyValue('--tint'));
    const deltas = cards.map((el) => el.querySelector('.jf-badges .jf-gems')?.getAttribute('aria-label') || null);
    const sheen = cards.map((el) => el.classList.contains('jf-sheen'));
    const sheenAnim = getComputedStyle(cards[2], '::before').animationName;   // (the sheen is the card's ::before)
    cards[1].click();
    const outro = cards.map((el) => el.classList.contains('jf-burn') ? 'burn' : el.classList.contains('jf-won') ? 'won' : '');
    const resolvedAtOnce = picked && picked.name === 'Deep Orb' && !ui.modal.hidden;
    step(45);   // the outro runs on the game's clock: ~0.64 s of steps closes the modal
    const closed = ui.modal.hidden;
    ui.close();
    return ok(cards.length === 3 && inOrder && tints.join() === '18%,36%,48%' && deltas.join() === ',Level 2 of 3,Level 3 of 3'
      && sheen.join() === 'false,false,true' && sheenAnim.includes('jfSheen') && outro.join() === 'burn,won,burn' && resolvedAtOnce && closed,
      { tints, deltas, sheen, sheenAnim, outro, resolvedAtOnce, closed });
  },
});
story('treasures/choices-resume-mouse-during-selection', {
  about: 'Treasure picks resume synchronously during the selection gesture, once, while their visual outro remains. A newer modal still blocks resume and survives the old outro.',
  setup() { setupFight({ lash: false }); },
  play() {
    const { run } = G(), ui = run.ui;
    let resumes = 0;
    stub(run, 'onResume', () => { resumes++; });
    run.pickTreasure();
    const blockedBeforePick = ui.open && !ui.closing;
    run.resume();
    const noEarlyResume = resumes === 0;
    const card = ui.modal.querySelector('.jf-card');
    card.click(); card.click();
    const treasure = resumes === 1 && ui.open && ui.closing;
    ui.tick(1);
    const closed = !ui.open && !ui.closing && resumes === 1;
    const choice = { icon: '*', name: 'Next menu', text: '' };
    ui.choose('One', '', [choice], () => {
      ui.choose('Two', '', [choice], () => {});
      run.resume();
    });
    ui.modal.querySelector('.jf-card').click();
    ui.tick(1);
    const nextMenu = ui.open && !ui.closing && resumes === 1 && ui.modal.textContent.includes('Two');
    ui.close(); restore();
    return ok(blockedBeforePick && noEarlyResume && treasure && closed && nextMenu,
      { resumes, blockedBeforePick, noEarlyResume, treasure, closed, nextMenu });
  },
});
story('treasures/held-key-recovers-after-focus-loss', {
  about: 'A movement key still held after a treasure focus interruption resumes on its next repeat, without another press; repeating jump never queues another jump.',
  setup() { setupFight({ lash: false }); },
  play() {
    const { run, input } = G();
    const key = (code, repeat = false) => dispatchEvent(new KeyboardEvent('keydown', { code, repeat }));
    key('KeyW');
    run.pickTreasure();
    dispatchEvent(new Event('blur'));
    const cleared = input.moveAxes().y === 0;
    run.ui.modal.querySelector('.jf-card').click();
    run.ui.tick(1);
    key('KeyW', true);
    const resumed = input.moveAxes().y === 1;
    key('Space', true);
    const noJump = !input.consumeJump();
    input.keys.clear();
    return ok(cleared && resumed && noJump, { cleared, resumed, noJump });
  },
});

story('treasures/levels', {
  about: 'Treasures with level blocks (Fairy Lights) level up when taken again: 3 bulbs, then 4, then 5; the pick offers only the next level, with what it does, and nothing past level 3.',
  setup() { setupFight({ lash: false }); },
  play() {
    const { run } = G(), TREASURES_ALL = () => CONTENT.treasures;
    const bulbs = [], cards = [];
    // what the pick card would say: the only treasure left to offer is the Fairy Lights
    stub(run.ui, 'choose', (title, sub, list) => { cards.push(list.map((t) => `${t.name} | ${t.text} | ${t.at || ''}`).join()); });
    const all = TREASURES_ALL();
    for (let k = 0; k < 3; k++) {
      all.forEach((t) => { if (t.id !== 'fairyLights') while (run.owned.count(t.id) < t.levels.length) run.owned.add(t.id); });
      run.pickTreasure(undefined, undefined, 'elite');   // Fairy Lights is Epic: an Elite's chest
      run.owned.add('fairyLights'); step(2); bulbs.push(run.mods.orbit?.count);
    }
    const before = cards.length; run.pickTreasure(undefined, undefined, 'elite');
    const offeredPast3 = cards.length > before && cards[cards.length - 1].includes('Fairy');
    const lv2 = /\| 2$/.test(cards[1]) && /4 bulbs/.test(cards[1]), lv3 = /\| 3$/.test(cards[2]) && /5 .*bulbs/.test(cards[2]);
    return ok(bulbs.join() === '3,4,5' && lv2 && lv3 && /\| 1$/.test(cards[0]) && !offeredPast3, { bulbs, cards, offeredPast3 });
  },
});
story('pickups/big-xp-drops', {
  about: 'XP comes as big drops worth 5 and small ones for the rest: 12 XP is two big drops and two small ones, and picking them all up gives 12.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run, xpDrops } = G(), xp0 = run.xp, lv0 = run.level;
    xpDrops.drop(near(0.05, 0, 0.01), 1, 12);
    const sizes = xpDrops.list.map((d) => d.value).sort().join();
    const bigger = xpDrops.list.find((d) => d.big)?.m.geometry.parameters.radius > xpDrops.list.find((d) => !d.big)?.m.geometry.parameters.radius;
    step(240);
    const gained = run.level > lv0 ? null : run.xp - xp0;
    return ok(sizes === '1,1,5,5' && bigger && xpDrops.list.length === 0 && (gained === null || gained === 12), { sizes, bigger, left: xpDrops.list.length, gained });
  },
});
story('treasures/mark-on-hit', {
  about: 'mark-on-hit (Sticky Note): bugs you hit are marked and take 25% more damage.',
  setup() { setupFight({ lash: false }); give('stickyNote'); roachAt(0, -0.15); },
  play() { const e = G().enemies.list[0]; step(120, () => e.markT > 0); return ok(e.markT > 0 && !!e.note, { markT: +e.markT.toFixed(2) }); },
});
story('treasures/marks-and-stomps-reach-elites', {
  about: 'Sticky Note\'s mark and Cotton Ball\'s shockwave work on Elites and the Boss too: a marked one takes 25% more for 3 s and then no more, with the skull over it all that time (a Boss has it beside its name), and a landing hits one on the ground.',
  setup() { setupFight({ lash: false, bubbles: false }); give('stickyNote', 'cottonBall'); },
  play() {
    step(1);
    const { run, enemies, player } = G(), log = record('damage_taken');
    const obj = { position: player.position.clone().add(V(0.08, 0, 0)), r: 0.03, dead: false, hp: 1000, maxHp: 1000, damage(a) { this.hp -= a; } }, e = enemies.addProxy(obj);
    const hit = () => { const was = obj.hp; bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'story' }); return +(was - obj.hp).toFixed(6); };
    try {
      bus.emit('status_applied', { targetId: e.id, status: 'mark', duration: 3, more: 0.25 });
      const marked = hit(); step(60); const skull = !!e.note?.parent; step(60 * 2 + 5); const after = hit(), gone = !e.note;
      e.boss = true; const face = document.querySelector('#hud .boss .mark'), before = face.hidden;
      bus.emit('status_applied', { targetId: e.id, status: 'mark', duration: 1, more: 0.25 }); step(2);
      const bar = before && !face.hidden && /url/.test(face.style.backgroundImage) && !e.note; step(65); const barGone = face.hidden; e.boss = false;
      run.shockwave(player.position, 0.2, 5, '#ffffff');
      const stomp = dmgBy(log, 'shockwave').filter((d) => d.targetId === e.id).length;
      return ok(marked === 12.5 && after === 10 && stomp === 1 && skull && gone && bar && barGone, { skull, gone, bar, barGone, marked, after, stomp });
    } finally { e.dead = true; enemies.list.splice(enemies.list.indexOf(e), 1); enemies.byId.delete(e.id); }
  },
});
story('treasures/a-boss-mark-clears-the-treasures', {
  phone: true,
  about: 'On a phone a Marked Boss\'s skull stands just right of its name, touching neither the name, the Health bar, the map (40 px clear of it, for a notch or wider letters) nor any of 12 Treasures, the longest name with its shield line too; and the name doesn\'t move for it.',
  setup() { setupFight({ lash: false, bubbles: false }); give(...TREASURES.filter((t) => t.rarity !== 'legendary').slice(0, 12).map((t) => t.id)); },
  play() {
    const { run } = G(), $ = (s) => document.querySelector('#hud ' + s), box = (n) => n.getBoundingClientRect(), out = {};
    const apart = (a, b) => a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top;
    step(2);
    const face = $('.boss .mark'), items = [...document.querySelectorAll('#hud .items span')];
    try {
      for (const [key, more] of [['name', { name: 'The Vacuum' }], ['long', { name: 'The Great White One', shielded: true, shieldText: 'BENEATH THE QUILT' }]]) {
        bus.emit('boss_health', { hp: 50, maxHp: 100, ...more });
        const text = document.createRange(); text.selectNodeContents($('.boss .nm'));
        bus.emit('boss_marked', { on: false }); const was = box(text).left;
        bus.emit('boss_marked', { on: true, face: '' }); const m = box(face), n = box(text);
        out[key] = { size: m.width, still: Math.abs(n.left - was) < 0.5, beside: m.left - n.right, map: box($('.map')).left - m.right, name: apart(m, n), bar: apart(m, box($('.boss .bar'))), over: items.filter((i) => !apart(m, box(i))).length };
      }
    } finally { bus.emit('boss_marked', { on: false }); run.hud.setBoss(null); }
    return ok(items.length === 12 && Object.values(out).every((o) => o.size >= 20 && o.still && o.beside >= 0 && o.beside < 12 && o.map >= 40 && o.name && o.bar && !o.over), { items: items.length, ...out });
  },
});
story('treasures/range-cost-is-a-share-of-what-you-have', {
  about: 'Hot Chili\'s -30% Range comes off your Range as it is, after every gain: two Straws and a Chili give 1.8 x 0.7, and three Chilis leave 0.7 x 0.7 x 0.7, never 0.',
  setup() { setupFight({ lash: false, bubbles: false }); },
  play() {
    const { run } = G(), base = run.S.range, now = () => run.S.range / base;
    give('chili'); const one = now();
    give('straw', 'straw'); const straws = now();
    run.owned.clear(); give('chili', 'chili', 'chili'); const three = now();
    return ok(Math.abs(one - 0.7) < 1e-9 && Math.abs(straws - 1.8 * 0.7) < 1e-9 && Math.abs(three - 0.343) < 1e-9, { one, straws, three });
  },
});
story('treasures/mark-on-hit-levels', {
  about: 'mark-on-hit more= (Sticky Note level 3): marked enemies take 45% more damage, and a hit on one lands 1.45x.',
  setup() { setupFight({ lash: false }); give('stickyNote', 'stickyNote', 'stickyNote'); roachAt(0, -0.15); },
  play() {
    const e = G().enemies.list[0];
    step(120, () => e.markT > 0);
    const hp = e.hp;
    bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'test' });
    const landed = +(hp - e.hp).toFixed(3);
    return ok(e.markT > 0 && landed === 14.5, { markT: +e.markT.toFixed(2), landed });
  },
});
story('treasures/crit', {
  about: 'crit (Nail Clipper, 10%): now and then a hit does double damage, well under half of them.',
  setup() { setupFight({ lash: false }); give('nailClipper'); roachAt(0, -0.15); },
  play() {
    const log = record('damage_taken'), pop = G().run.stats.bubbleDamage, e = G().enemies.list[0], home = e.pos.clone();
    // held in range: a crit's bigger shove (knockFor) would push it out. A minute (~100 hits): at 10% none crit 1 time in 38,000
    step(60 * 60, () => { e.pos.copy(home); });
    const hits = dmgBy(log, 'bubble'), crits = hits.filter((d) => Math.abs(d.amount - pop * 2) < 1e-6).length;
    return ok(hits.length > 60 && crits > 0 && crits < hits.length * 0.5, { hits: hits.length, crits });
  },
});
story('treasures/echo-bubble', {
  about: 'echo-bubble dmg=0.4: a bubble that pops on a bug fires again from there at the next bug close by, for 40% of its damage.',
  setup() { setupFight({ lash: false }); roachAt(0, -0.15); roachAt(0.06, -0.24); },
  play() {
    const undo = withWords('echo-bubble dmg=0.4');
    const { enemies, run } = G(), [first, second] = enemies.list, log = record('damage_taken');
    step(60 * 3, () => dmgBy(log, 'bubble').some((d) => d.targetId === second.id));
    const echoes = dmgBy(log, 'bubble').filter((d) => d.targetId === second.id), full = run.S.bubbleDamage;
    undo();
    return ok(echoes.length > 0 && echoes.every((d) => Math.abs(d.amount - full * 0.4) < 1e-6), { echoes: echoes.map((d) => d.amount), full, onFirst: dmgBy(log, 'bubble').filter((d) => d.targetId === first.id).length });
  },
});
story('treasures/bubble-ring', {
  about: 'bubble-ring (Bubble Bath, every 4 s): 8 bubbles at once, spread evenly all around the jelly.',
  setup() { setupFight({ lash: false }); give('bubbleBath'); roachAt(0, -0.15); },
  play() {
    const { run } = G(), B = run.bubbles, orig = B.ring.bind(B);
    let rings = 0, out = 0;
    stub(B, 'ring', (...a) => { const n0 = B.list.length; orig(...a); rings++; out = B.list.length - n0; });
    step(60 * 6, () => rings);
    const dirs = B.list.filter((b) => !b.target).map((b) => Math.atan2(b.vel.z, b.vel.x));
    let gap = 0;
    step(60 * 6, () => { gap++; return rings === 2; });
    restore();
    return ok(rings === 2 && Math.abs(gap - 240) <= 2 && out === 8 && dirs.length === 8, { rings, gap, out, dirs: dirs.map((a) => +a.toFixed(2)) });
  },
});
story('treasures/toy-mouse', {
  about: 'toy-mouse (Cat Toy Mouse): a big wind-up mouse trundles to the nearest bug and slams into it for 9x your power, hitting a bug beside it too (splash) but not one far off; it never trips over the jelly.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); give('toyMouse'); roachAt(0.25, 0.1); roachAt(0.25, 0.16); roachAt(-0.6, 0.6); },
  play() {
    const { run } = G(), [e, side, far] = G().enemies.list, log = record('damage_taken'), hard = run.power * run.mods.mouse.dmg;
    let sent = 0, bit = 0, me = 0;
    for (let k = 0; k < 4; k++) {
      run.gadgets.t.mouse = 0.001; step(1);
      if (run.gadgets.mouse.visible) sent++;
      step(60 * 4, () => log.some((d) => d.source === 'toy-mouse' && d.targetId === e.id && !d.counted && (d.counted = true)));
    }
    let splashed = 0, farHit = 0;
    for (const d of log) if (d.source === 'toy-mouse') d.targetId === PLAYER ? me++ : d.targetId === e.id && d.amount === hard ? bit++ : d.targetId === side.id ? splashed++ : d.targetId === far.id && farHit++;
    return ok(sent === 4 && bit === 4 && splashed === 4 && farHit === 0 && me === 0 && run.gadgets.mouse.scale.x > 2, { sent, bit, splashed, farHit, me });
  },
});
story('treasures/toy-mouse-every-5-s', {
  about: 'toy-mouse (Cat Toy Mouse): its 5 s run on while the mouse chases, so it sets off every 5 s; a chase still on when the next is due finishes first (one mouse at a time), then the next sets off at once.',
  setup() { setupFight({ bubbles: false, lash: false }); give('toyMouse'); roachAt(0.45, 0.1); },
  play() {
    const { run } = G(), g = run.gadgets, e = G().enemies.list[0], home = e.pos.clone(), log = record('damage_taken');
    const starts = []; let was = null, clock = 0;
    const watch = () => { clock++; e.pos.copy(home); if (g.mouseRun && g.mouseRun !== was) starts.push(clock / 60); was = g.mouseRun || was; };
    step(60 * 31, watch);
    const hits = dmgBy(log, 'toy-mouse').length, gaps = starts.slice(1).map((t, i) => +(t - starts[i]).toFixed(2));
    step(60 * 6, () => { watch(); return !!g.mouseRun; });   // a chase, with the next one due 1 s into it
    const first = g.mouseRun, slow = g.mouse.position.clone(); g.t.mouse = 1;
    let early = 0; step(120, () => { e.pos.copy(home); g.mouse.position.copy(slow); if (g.mouseRun !== first) early++; });
    const next = step(300, () => { e.pos.copy(home); return !g.mouseRun; }), wait = step(60, () => g.mouseRun && g.mouseRun !== first);
    return ok(hits === 6 && gaps.length === 5 && gaps.every((t) => Math.abs(t - 5) < 0.04) && !early && next < 300 && wait <= 2, { hits, gaps, early, next, wait });
  },
});
story('treasures/pin-on-crit', {
  about: 'pin-on-crit (Thumbtack, with a Nail Clipper\'s crits): a critical hit pins the bug in place for 1 s; it stops dead and doesn\'t walk while pinned (bubble hits can still nudge it).',
  setup() { setupFight({ lash: false }); give('nailClipper', 'thumbtack'); roachAt(0, -0.15, { hp: 9999 }); },
  play() {
    const { enemies } = G(), e = enemies.list[0], log = record('status_applied');
    // up to a minute for the first crit: at 8% a 10 s wait (~17 hits) came up empty about 1 run in 4
    step(60 * 60, () => log.some((s) => s.status === 'pin' && s.targetId === e.id));
    const pin = log.find((s) => s.status === 'pin' && s.targetId === e.id);
    // a pin stops the bug moving itself; bubble hits still nudge it, so stop blowing and let the
    // ones in the air land before measuring
    G().run.bubbles.timer = -1e6;
    step(15);
    const at = e.pos.clone();
    step(30);                                                       // 0.25 s to 0.75 s into the 1 s pin
    const moved = e.pos.distanceTo(at);
    return ok(pin?.duration === 1 && moved < 0.002, { pin: pin?.duration, moved: +moved.toFixed(4) });
  },
});
story('treasures/zap-on-pop', {
  about: 'zap-on-pop (Static Balloon): 1 in 3 bubble pops (33%) snap static to up to 2 other bugs close by, stunning each for 0.5 s; a second Static Balloon makes it 66%.',
  setup() { setupFight({ lash: false }); give('staticBalloon'); roachAt(0, -0.15); roachAt(0.08, -0.17); },
  play() {
    const { enemies } = G(), log = record('status_applied');
    const real = Math.random;
    Math.random = () => 0.05;                                       // every pop's 33% comes up
    step(60 * 4, () => log.some((s) => s.status === 'stun'));
    Math.random = real;
    const stuns = log.filter((s) => s.status === 'stun');
    give('staticBalloon');                                          // a second one: 66%, still 2 bugs
    const Z = G().run.mods.popZap;
    return ok(Math.abs(Z.chance - 0.66) < 1e-9 && Z.count === 2 && stuns.length >= 1 && stuns.every((s) => s.duration === 0.5) && enemies.list.some((e) => e.id === stuns[0].targetId), { stuns: stuns.map((s) => [s.targetId, s.duration]) });
  },
});
story('treasures/extra-jumps', {
  about: 'extra-jumps (Pen Spring): no mid-air jump without it; each level adds one, up to a quadruple jump with 3.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run, player } = G();
    step(2);
    const none = player.maxAirJumps;
    const per = [];
    for (let k = 0; k < 3; k++) { run.owned.add('penSpring'); step(2); per.push(player.maxAirJumps); }
    return ok(none === 0 && per.join() === '1,2,3', { none, per });
  },
});
story('treasures/landing-shockwave', {
  about: 'landing-shockwave (Cotton Ball): landing from a jump sends out a stinging ring.',
  setup() { setupFight({ bubbles: false, lash: false }); give('cottonBall'); roachAt(0.06, 0); },
  play() { const log = record('damage_taken'); G().input.jumpQueued = true; step(120); return ok(dmgBy(log, 'shockwave').length > 0, { hits: dmgBy(log, 'shockwave').length }); },
});
story('treasures/landing-shockwave-ground-only', {
  about: 'Cotton Ball\'s shockwave hits bugs on the ground, never one in the air: a Cockroach, one climbing, a landed Ladybug, a perched Dragonfly and a Millipede leaning on a lip it rolled into are hit; a Mosquito, a flying Ladybug, a flying Dragonfly, a Spotted lanternfly mid-leap a Cockroach thrown up, a Cicada bursting out and a falling Horsehair worm are not. Walking bugs always count as on the ground, and one thrown up by a geyser is in the air until it is down.',
  setup() { setupFight({ bubbles: false, lash: false }); give('cottonBall'); },
  play() {
    const { run, enemies, player } = G(), P = player.position, Q = run.mods.landingShockwave, log = record('damage_taken');
    const put = (type, up, set = {}) => Object.assign(spawn(type, V(P.x + 0.08, P.y + up, P.z), { still: true, hp: 9999 }), set);
    const bugs = {
      roach: put('roach', 0), landed: put('ladybug', 0.035, { state: 'aim', flyK: 0 }), perched: put('dragonfly', 0.045, { perched: true }), climbing: put('roach', 0.05, { climb: { up: true } }), leaning: put('millipede', 0.023),
      mosquito: put('mosquito', 0.05), ladybug: put('ladybug', 0.1), dragonfly: put('dragonfly', 0.045), leaping: put('lanternfly', 0.1, { airborne: true }), thrown: put('roach', 0.06), thread: put('spider', 0.05, { climb: { drop: true } }),
      burst: put('cicada', 0, { state: 'dazed', burrowLandT: 0.2 }), hatched: put('worm', 0.06),
    };
    player.onLand(0.1);
    const hit = Object.keys(bugs).filter((k) => log.some((d) => d.source === 'shockwave' && d.targetId === bugs[k].id));
    const inReach = Object.values(bugs).every((e) => enemies.center(e).distanceTo(P) < Q.radius);
    enemies.clear();
    const walkers = ['roach', 'ants', 'millipede'].map((k, i) => spawn(k, near(-0.3, 0.1 * i), { hp: 9999 }));
    let air = 0, frames = 0;
    step(30); step(240, () => { for (const e of walkers) if (!e.airborne && !e.climb) { frames++; if (enemies.inAir(e)) air++; } });
    enemies.clear();
    const up = spawn('roach', near(-0.3, 0), { still: true, hp: 9999 }); step(20);
    const before = enemies.inAir(up); bus.emit('knockback', { targetId: up.id, dir: V(0, 0, 0), force: 0, lift: 0.4 });
    let flight = 0, low = 0; step(120, () => { if (up.grounded) return true; flight++; if (!enemies.inAir(up)) low++; });
    const geyser = !before && flight > 30 && low === 0 && !enemies.inAir(up);
    return ok(hit.join() === 'roach,landed,perched,climbing,leaning' && inReach && frames > 500 && air === 0 && geyser, { hit, inReach, air, frames, before, flight, low });
  },
});
story('treasures/squeak-when-hit', {
  about: 'squeak-when-hit (Rubber Duck): when you get hit, bugs close by are Stunned and hit for 200% Attack damage (dmg= is times your power), and are not shoved.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); give('rubberDuck'); roachAt(0.05, 0); },
  play() {
    const e = G().enemies.list[0], d0 = e.pos.distanceTo(G().player.position), log = record('damage_taken');
    G().run.iFrames = 0;
    bus.emit('damage_taken', { targetId: PLAYER, amount: 1, source: 'story' });
    const d1 = e.pos.distanceTo(G().player.position);
    const hit = dmgBy(log, 'squeak');
    return ok(hit.length === 1 && Math.abs(hit[0].amount / G().run.S.bubbleDamage - 2) < 0.001 && e.stunT > 0 && Math.abs(d1 - d0) < 0.005, { pushed: +(d1 - d0).toFixed(3), stun: e.stunT, hit: hit.map((h) => h.amount), power: G().run.power });
  },
});
story('treasures/squeak-reach-counts-height', {
  about: 'squeak-when-hit (Rubber Duck): its 25 cm is measured in 3D, so a flying bug 60 cm overhead is left alone while one 15 cm up and a bug on the floor 20 cm away are hit.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); give('rubberDuck'); },
  play() {
    const high = spawn('mosquito', near(0.03, 0, 0.6), { still: true, hp: 999 }), low = spawn('mosquito', near(0.03, 0, 0.15), { still: true, hp: 999 }), floor = roachAt(0.2, 0), log = record('damage_taken');
    hitJelly();
    const hit = dmgBy(log, 'squeak').map((d) => d.targetId);
    return ok(!hit.includes(high.id) && !(high.stunT > 0) && hit.includes(low.id) && hit.includes(floor.id) && hit.length === 2, { high: hit.includes(high.id), low: hit.includes(low.id), floor: hit.includes(floor.id) });
  },
});
story('treasures/when-hit', {
  about: 'when-hit (Windowsill Cactus): getting hit sprays needles at the bugs around you, at most 5 times a second.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); give('cactus'); roachAt(0.1, 0); roachAt(-0.12, 0.05); },
  play() {
    const { run, enemies } = G(), log = record('damage_taken');
    const hitMe = (amount, from) => { run.iFrames = 0; bus.emit('damage_taken', { targetId: PLAYER, amount, source: 'story', from }); };
    hitMe(1);
    const sprayed = new Set(dmgBy(log, 'ring').map((d) => d.targetId)).size;
    hitMe(1);                                                   // within its 0.2 s cooldown: nothing
    const again = dmgBy(log, 'ring').length;
    step(70); hitMe(1);                                         // later: again
    const later = dmgBy(log, 'ring').length;
    return ok(sprayed === 2 && again === 2 && later === 4, { sprayed, again, later });
  },
});
story('treasures/lash', {
  about: 'lash (Toaster Cord, when hit): a tentacle lashes back at the bug that hit you, for twice your Tentacle damage, and not at the other bug closer to you; at most 5 times a second.',
  setup() { setupFight({ hurt: true, bubbles: false }); give('kettleCord'); roachAt(0.12, 0); roachAt(0.16, 0.05); },   // both out of the tentacles' own reach
  play() {
    const { run, enemies } = G(), [other, biter] = enemies.list, log = record('damage_taken');
    const hitMe = () => { run.iFrames = 0; bus.emit('damage_taken', { targetId: PLAYER, amount: 2, source: 'story', from: biter.id }); };
    hitMe(); step(6);
    hitMe(); step(30);                                          // within its 0.2 s: no second lash
    const lashes = dmgBy(log, 'tentacle');
    return ok(lashes.length === 1 && lashes[0].targetId === biter.id && Math.abs(lashes[0].amount - run.S.tentacleDamage * 2) < 1e-6,
      { lashes: lashes.map((d) => [d.targetId === biter.id ? 'biter' : d.targetId === other.id ? 'other' : d.targetId, d.amount]), want: run.S.tentacleDamage * 2 });
  },
});
story('treasures/ring-slow', {
  about: 'ring slow=: a cold snap slows the bugs close by for 2 s (not the ones farther out), and frost drifts up off a slowed bug (no ring on the floor).',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0.1, 0); roachAt(0.4, 0); },
  play() {
    const undo = withWords('every 6 {\n ring 0.16 dmg=0.5 slow=2 color="#bff4ff" show=0.6\n}');
    const { enemies } = G(), [close, far] = enemies.list, log = record('status_applied');
    step(60 * 6, () => log.some((s) => s.status === 'slow'));
    const glows = spy(G().fx.glow, 'emit'), rings = spy(G().fx, 'ring');
    step(60);
    const slowed = log.filter((s) => s.status === 'slow').map((s) => s.targetId);
    const frost = glows.filter((a) => a[1]?.getHexString?.() === '9fe4ff').length, floorRings = rings.filter((a) => a[1] === 0x9fe4ff).length;
    undo();
    return ok(slowed.includes(close.id) && !slowed.includes(far.id) && log.find((s) => s.targetId === close.id)?.duration === 2 && !(close.freezeT > 0) && frost > 0 && !floorRings,
      { slowed: slowed.map((id) => (id === close.id ? 'close' : id === far.id ? 'far' : id)), frost, floorRings });
  },
});
story('treasures/reflect', {
  about: 'reflect (Hand Mirror): the first hit bounces back, the frame after, at the bug that dealt it for 1000% Attack damage, however big the hit was, you take none of it and can\'t be hurt for 1 s; a bug beside it is untouched; another hit within 10 s lands as usual.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); give('handMirror'); roachAt(0.1, 0); roachAt(0.05, 0.05); },
  play() {
    const { run, enemies } = G(), e = enemies.list[0], log = record('damage_taken');
    run.health = 20;
    bus.emit('damage_taken', { targetId: PLAYER, amount: 3, source: 'story', from: e.id });
    const h1 = run.health, inv = run.iFrames; step(1); const back = dmgBy(log, 'reflect');   // (it goes back the frame after)
    step(69);                                                   // past the 1 s, well inside the 10 s
    bus.emit('damage_taken', { targetId: PLAYER, amount: 3, source: 'story', from: e.id });
    const p = run.stage.power || 1, h2 = run.health;
    return ok(back.length === 1 && back[0].targetId === e.id && Math.abs(back[0].amount / run.S.bubbleDamage - 10) < 0.001 && run.reflectAt - run.t > 8 && h1 === 20 && inv === 1 && Math.abs(h2 - (20 - 3 * p)) < 1e-6 && dmgBy(log, 'reflect').length === 1,
      { back: back.map((d) => d.amount), h1, inv, h2 });
  },
});
story('treasures/death-save', {
  about: 'death-save (Snooze Button): the first hit that would take your last Health leaves you at half your max Health instead; the next one ends the run.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); give('snooze'); },
  play() {
    const { run } = G();
    stub(run.hud, 'toast', () => {});
    run.health = 2; run.iFrames = 0;
    bus.emit('damage_taken', { targetId: PLAYER, amount: 5, source: 'story' });
    const saved = run.health, phase1 = run.phase;
    run.health = 2; run.iFrames = 0;
    bus.emit('damage_taken', { targetId: PLAYER, amount: 5, source: 'story' });
    const phase2 = run.phase;
    restore();
    return ok(Math.abs(saved - run.S.health / 2) < 1e-6 && phase1 !== 'dead' && phase2 === 'dead', { saved, max: run.S.health, phase1, phase2 });
  },
});
story('treasures/damage-taken', {
  about: 'damage-taken (Shot Glass): hits take 25% more health.',
  setup() { setupFight({ hurt: true }); give('shotGlass'); },
  play() { const { run } = G(), m0 = run.health; run.iFrames = 0; bus.emit('damage_taken', { targetId: PLAYER, amount: 4, source: 'story' }); return ok(Math.abs(m0 - run.health - 5) < 1e-9, { lost: m0 - run.health }); },
});
story('treasures/heal-on-kill', {
  about: 'heal-on-kill (Baby Bottle): every bug you clear gives back a sip of health.',
  setup() { setupFight({ lash: false }); give('babyBottle'); G().run.health = 10; roachAt(0, -0.15, { still: true }); },
  play() { const e = G().enemies.list[0]; step(300, () => e.dead); return ok(e.dead && G().run.health === 10.2, { health: G().run.health }); },
});
story('treasures/burst-on-kill', {
  about: 'burst-on-kill (Bath Salt): a bug that dies explodes for 180% Attack damage at level 1, 270% at level 2 and 360% at level 3, on a bug and on an Elite beside it.',
  setup() {},
  play() {
    const out = [];
    for (let n = 1; n <= 3; n++) {
      setupFight({ bubbles: false, lash: false }); for (let i = 0; i < n; i++) give('bathSalt');
      const { run, enemies } = G(), log = record('damage_taken'), got = [], a = roachAt(0, -0.2, { still: true, hp: 1 }), b = roachAt(0.05, -0.2);
      enemies.addProxy({ position: a.pos.clone().add(V(0, 0, 0.05)), r: 0.03, damage: (x) => got.push(x) });
      bus.emit('damage_taken', { targetId: a.id, amount: 999, source: 'story' }); step(2);
      const hit = dmgBy(log, 'burst'); out.push({ on: hit.length, bug: hit.some((d) => d.targetId === b.id), elite: got.length, pct: Math.round(hit[0]?.amount / run.S.bubbleDamage * 100) });
    }
    return ok(out.every((o, i) => o.on === 2 && o.bug && o.elite === 1 && o.pct === [180, 270, 360][i]), out);
  },
});
story('treasures/xp-reach', {
  about: 'xp-reach (Fridge Magnet): XP flies to you from much farther away.',
  setup() { setupFight({ bubbles: false, lash: false }); give('magnet'); G().xpDrops.drop(near(0.18, 0, 0.01), 1, 1); },
  play() { step(120); return ok(G().xpDrops.list.length === 0, { left: G().xpDrops.list.length }); },
});
story('treasures/xp-mult', {
  about: 'xp-mult (Spilled Sugar): bugs drop 15% more XP.',
  setup() { setupFight({ lash: false }); give('sugar'); spawn('mosquito', near(0, -0.15), { still: true, hp: 1 }); },
  play() { const e = G().enemies.list[0]; step(300, () => e.dead); const total = G().xpDrops.list.reduce((a, d) => a + d.value, 0); return ok(e.dead && total === Math.round(e.T.xp * 1.15), { xp: total, base: e.T.xp }); },
});
story('treasures/card-rarity', {
  about: 'card-rarity (Game Die): level-up cards roll one rarity higher (never common).',
  setup() { setupFight(); give('dice'); },
  play() {
    let common = 0;
    for (let i = 0; i < 40; i++) for (const c of rollCards(G().run.stats, 3, G().run.mods.cardRarity)) if (c.rarity === RARITY[0]) common++;
    return ok(G().run.mods.cardRarity === 1 && common === 0, { common });
  },
});
story('treasures/levels-stop-at-the-top', {
  about: 'Lemon Slice (levels=5) adds up level by level and stops being offered at its top one; a rule-changer (Thumbtack) has one level and is never offered twice, and one level is what a Treasure has without levels=.',
  setup() { setupFight(); give('lemon', 'lemon', 'lemon', 'lemon', 'thumbtack'); },
  play() {
    const { run } = G(), b = run.stats.bubbleDamage;
    const four = run.S.bubbleDamage;
    const byDefault = compileTreasures(parse('treasure "x" name="X" icon="x" text="x" {\n    pierce 3\n}', 't.kdl'), 't.kdl')[0].levels.length;
    let offered = [];
    stub(run.ui, 'choose', (title, sub, choices) => { offered = choices.map((c) => c.id); });
    const seen = new Set();
    for (let i = 0; i < 200; i++) { run.pickTreasure(); offered.forEach((id) => seen.add(id)); }
    const lemonOffered = seen.has('lemon');
    give('lemon');
    seen.clear();
    for (let i = 0; i < 200; i++) { run.pickTreasure(); offered.forEach((id) => seen.add(id)); }
    return ok(four === b + 8 && run.S.bubbleDamage === b + 10 && run.owned.count('lemon') === 5 && lemonOffered && !seen.has('lemon') && !seen.has('thumbtack') && byDefault === 1,
      { four, five: run.S.bubbleDamage, lemonOffered, afterFull: seen.has('lemon'), tack: seen.has('thumbtack'), byDefault });
  },
});
story('treasures/per', {
  about: 'per (Medicine Ball, Paperclip Chain, Roller Skate, Piggy Bank): a stat grows with another, live: Attack damage follows max Health (+1 per 10), Tentacle damage follows Levels gained, Fire rate follows Move speed above the start, Attack damage follows treasures found.',
  setup() { setupFight({ lash: false }); },
  play() {
    const { run } = G(), S = () => run.S;
    const bd0 = S().bubbleDamage, hp = S().health;
    give('medicineBall');
    const ball = S().bubbleDamage - bd0;                       // 25 max Health: +2.5
    run.stats.health += 10;                                    // a Health card
    const ballAfterCard = S().bubbleDamage - bd0;              // 35: +3.5
    const td0 = run.tentacleStats.tentacleDamage;
    give('paperclipChain');
    const clip0 = run.tentacleStats.tentacleDamage - td0;
    run.level += 2;
    const clip2 = run.tentacleStats.tentacleDamage - td0;      // two Levels gained: +2
    const fr0 = S().fireRate;
    give('rollerSkate');
    const skate0 = S().fireRate - fr0;
    run.stats.moveSpeed += 0.2;                                // +20% Move speed: +6% Fire rate
    const skate = (S().fireRate - fr0) / BASE_STATS.fireRate * 100;
    const bd1 = S().bubbleDamage;
    give('piggyBank');
    run.chestsOpened = 5;                                      // five treasures found: +15%
    const piggy = (S().bubbleDamage - bd1) / bd1 * 100;
    run.chestsOpened = 20;                                     // capped at 10 treasures: +30%, not +60%
    const piggyCap = (S().bubbleDamage - bd1) / bd1 * 100;
    const near = (a, b) => Math.abs(a - b) < 1e-6;
    return ok(near(ball, hp / 10) && near(ballAfterCard, (hp + 10) / 10) && clip0 === 0 && clip2 === 2 && skate0 === 0 && near(skate, 10) && near(piggy, 15) && near(piggyCap, 30),
      { ball, ballAfterCard, clip0, clip2, skate0, skate: +skate.toFixed(3), piggy: +piggy.toFixed(3), piggyCap: +piggyCap.toFixed(3) });
  },
});
story('treasures/spring-insole-air-speed', {
  about: 'while airborne (Spring Insole): +10% Move speed only in the air (on top of the +50% Jump height), none once landed.',
  setup() { setupFight({ lash: false, bubbles: false }); give('insole'); },
  play() {
    const { run, player } = G(), ms = () => (run.S.moveSpeed - run.stats.moveSpeed) / BASE_STATS.moveSpeed * 100;
    tp(3.2, 0.05, 3.0); player.position.y = 0.25; player.grounded = false; step(2);
    const air = ms();
    step(120, () => player.grounded);
    const floor = ms(), near = (a, b) => Math.abs(a - b) < 1e-6;
    return ok(near(air, 10) && near(floor, 0), { air, floor });
  },
});
story('treasures/while', {
  about: 'while (Dry Sock): Dry Sock adds 40% Attack damage in the air and none once landed.',
  setup() { setupFight({ lash: false }); give('drySock'); },
  play() {
    const { run, player } = G(), bd = () => (run.S.bubbleDamage - run.stats.bubbleDamage) / BASE_STATS.bubbleDamage * 100;
    tp(3.2, 0.05, 3.0); player.position.y = 0.25; player.grounded = false; step(2);   // falling: in the air
    const air = bd(), grounded0 = player.grounded;
    step(120, () => player.grounded);
    const floor = bd();                                            // landed on the floor
    const near = (a, b) => Math.abs(a - b) < 1e-6;
    return ok(!grounded0 && near(air, 40) && near(floor, 0), { air, floor, grounded0 });
  },
});
story('treasures/while-low-health', {
  about: 'while low-health under=0.65 (Hot Water Bottle): +50% Fire rate, +40% Attack damage and +20% Move speed only while under 65% of your max Health; steam pours off you while it holds.',
  setup() { setupFight({ lash: false }); give('hotWaterBottle'); },
  play() {
    const { run } = G(), g = run.gadgets, pct = (k) => (run.S[k] - run.stats[k]) / BASE_STATS[k] * 100;
    const read = () => [pct('fireRate'), pct('bubbleDamage'), pct('moveSpeed')];
    run.health = run.S.health;
    const full = read(); step(5); const dry = !g.steamOn;
    run.health = run.S.health * 0.7;
    const above = read();
    run.health = run.S.health * 0.45;
    const low = read(); step(20); const steam = g.steamOn && g.looks.pools.foam.some((p) => p.alive);
    const same = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
    return ok(same(full, [0, 0, 0]) && same(above, [0, 0, 0]) && same(low, [50, 40, 20]) && dry && steam, { full, above, low, dry, steam });
  },
});
story('treasures/found-count-carries-over', {
  about: 'The count of treasures found (each one opened adds 1) carries into the next act with the rest of the run.',
  setup() { setupFight({ lash: false }); },
  play() {
    const { run } = G();
    stub(run.ui, 'choose', () => {});
    run.chestsOpened = 0;
    for (let i = 0; i < 4; i++) run.pickTreasure('', '', 'room');
    const counted = run.chestsOpened;
    restore();
    const carry = run.carryOver();
    run.carry = carry; run.start();
    const after = run.chestsOpened;
    run.carry = null; run.start();
    const fresh = run.chestsOpened;
    return ok(counted === 4 && carry.chestsOpened === 4 && after === 4 && fresh === 0, { counted, carried: carry.chestsOpened, after, fresh });
  },
});
story('treasures/stat', {
  about: 'stat (Lemon Slice, Coffee Bean): a treasure adds to a stat, flat or by a percent.',
  setup() { setupFight({ lash: false }); give('lemon'); give('coffeeBean'); },
  play() {
    const { run } = G(), b = run.stats;
    return ok(run.S.bubbleDamage === b.bubbleDamage + 2 && Math.abs(run.S.fireRate - b.fireRate * 1.15) < 1e-9, { pop: [b.bubbleDamage, run.S.bubbleDamage], blowRate: [b.fireRate, +run.S.fireRate.toFixed(3)] });
  },
});
story('treasures/level-up-kick', {
  about: 'stack-buff "level-up" (Coffee Bean): each Level-up gives +40% Fire rate for 8 s, on top of its +15%; a second Level-up restarts the time, not doubling it.',
  setup() { setupFight({ lash: false, bubbles: false }); give('coffeeBean'); },
  play() {
    const { run } = G(), b = run.stats.fireRate, rate = () => run.S.fireRate / b;
    const before = rate(); run.buff('level-up'); step(1); const kicked = rate(); run.buff('level-up'); step(1); const again = rate();
    step(60 * 8.2); const after = rate();
    return ok(Math.abs(before - 1.15) < 1e-6 && Math.abs(kicked - 1.55) < 1e-6 && Math.abs(again - 1.55) < 1e-6 && Math.abs(after - 1.15) < 1e-6, { before, kicked, again, after });
  },
});
story('treasures/shot-speed', {
  about: 'shot-speed (Drinking Straw): bubbles fly 40% faster.',
  setup() { setupFight({ lash: false, bubbles: false }); roachAt(0, -0.2); },
  play() {
    const { run, player } = G(), B = run.bubbles, at = player.position.clone().setY(player.position.y + 0.04);
    B.volley(at, run.S, run.mods); const plain = B.list.at(-1).speed;
    give('straw'); step(1); B.volley(at, run.S, run.mods); const fast = B.list.at(-1).speed;
    return ok(Math.abs(fast / plain - 1.4) < 1e-6, { plain, fast });
  },
});
story('treasures/while-unhurt', {
  about: 'while "unhurt" (Hand Cream): no Health regen from it until 4 s pass without a hit; a hit starts the wait again.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); give('handCream'); },
  play() {
    const { run } = G(), r0 = run.stats.regen;
    run.iFrames = 0; run.hit(1); step(2); const early = run.S.regen;
    step(60 * 4.2); const later = run.S.regen;
    run.iFrames = 0; run.hit(1); step(2); const reset = run.S.regen;
    return ok(early === r0 && Math.abs(later - r0 - 0.5) < 1e-9 && reset === r0, { r0, early, later, reset });
  },
});
story('treasures/while-unhurt-waits-out-damage-over-time', {
  about: 'while "unhurt" (Hand Cream): Bleed, acid and sour water start the 4 s wait again like a hit does, for as long as they last.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); give('handCream'); G().run.health = G().run.S.health; },
  play() {
    const { run } = G(), r0 = run.stats.regen, on = () => run.S.regen > r0, out = {};
    const drains = { bleed: (i) => { if (!i) bus.emit('status_applied', { targetId: PLAYER, status: 'bleed', duration: 5, strength: 0.1 }); } };
    for (const source of ['acid', 'sour']) drains[source] = () => bus.emit('damage_taken', { targetId: PLAYER, amount: 0.1 / 60, source, drain: true });
    for (const [source, drain] of Object.entries(drains)) {
      step(60 * 4.2); const before = on();
      let during = 0; step(60 * 5, (i) => { drain(i); if (i > 1 && on()) during++; });
      step(60 * 3.5); const early = on(); step(60 * 0.8);
      out[source] = { before, during, early, after: on() };
    }
    return ok(Object.values(out).every((o) => o.before && !o.during && !o.early && o.after), out);
  },
});
story('treasures/dodge-cap', {
  about: 'Each level of Odd Sock gives +8% Dodge and raises the most Dodge you can have by 5% (dodge-cap): 8, 16, 24 and 32% with a top of 65, 70, 75 and 80%. With Dodge cards on top it stops at that top, and without a Sock at 60%.',
  setup() { setupFight({ lash: false }); },
  play() {
    const { run } = G(), got = [], caps = [];
    run.stats.dodge = 500; const plain = run.S.dodge; run.stats.dodge = 0;   // no Sock yet: the usual 60
    for (let i = 0; i < 4; i++) { give('sock'); got.push(+run.S.dodge.toFixed(6)); caps.push(run.S.dodgeCap); }
    run.stats.dodge = 60; const both = run.S.dodge;
    return ok(plain === 60 && got.join() === '8,16,24,32' && caps.join() === '65,70,75,80' && both === 80, { plain, got, caps, both });
  },
});
story('treasures/pick-shows-stats-now-and-after', {
  about: 'A Treasure pick card for a treasure that changes a stat says it: "Dodge 8% → 16%" (Odd Sock with one already owned), now and after one more level; a treasure that changes no stat adds no such line.',
  setup() { setupFight({ lash: false }); give('sock'); },
  play() {
    const { run } = G(), ui = run.ui;
    const sock = CONTENT.treasures.find((t) => t.id === 'sock'), plain = CONTENT.treasures.find((t) => t.id !== 'sock' && !run.statChanges(t).length);
    const c = run.statChanges(sock), none = run.statChanges(plain);
    run.offer('Test', '', [{ ...sock, tier: { name: 'Common' }, changes: c }, { ...plain, tier: { name: 'Common' }, changes: none }]);
    const lines = [...ui.modal.querySelectorAll('.jf-card')].map((el) => el.querySelector('.jf-now')?.textContent || '');
    ui.close(); restore();
    return ok(c.length === 1 && c[0].stat === 'dodge' && Math.abs(c[0].from - 8) < 1e-6 && Math.abs(c[0].to - 16) < 1e-6 && lines[0] === '🍃 Dodge 8% → 16%' && !lines[1], { c, lines, plain: plain.id });
  },
});
story('treasures/rear-shot', {
  about: 'rear-shot (Bubble Wand): every volley also fires one shot straight behind you, at full Attack damage, while the ones at the bug keep theirs.',
  setup() { setupFight({ lash: false, bubbles: false }); give('bubbleWand'); roachAt(0, -0.2); },
  play() {
    const { run, player } = G(), B = run.bubbles, at = player.position.clone().setY(player.position.y + 0.04), n = B.list.length;
    B.volley(at, run.S, run.mods);
    const shots = B.list.slice(n), front = shots[0], back = shots.find((b) => b.vel.dot(front.vel) < 0);
    return ok(shots.length === 2 && !!back && Math.abs(back.dmg - run.S.bubbleDamage) < 1e-9, { shots: shots.length, back: back?.dmg, full: run.S.bubbleDamage });
  },
});
story('treasures/stat-jump-tentacles', {
  about: 'stat reaches the stats nothing raised before: Jump height and the tentacles (Spring Insole, Spaghetti Strand, Tape Measure, Chopsticks, Stinging Nettle); the lash using them is proven by the Tentacle jelly stories.',
  setup() { setupFight({ bubbles: false }); give('insole', 'spaghetti', 'tapeMeasure', 'chopsticks', 'nettle'); },
  play() {
    const { run } = G(), b = BASE_STATS, S = run.S, T = run.tentacleStats, near = (a, c) => Math.abs(a - c) < 1e-9;
    const stats = near(S.jumpHeight, b.jumpHeight * 1.5) && T.tentacles === b.tentacles + 2
      && near(T.reach, b.reach * 1.6) && near(T.tentacleSpeed, b.tentacleSpeed * 1.4) && T.tentacleDamage === b.tentacleDamage + 4;
    return ok(stats, { jump: S.jumpHeight, T: { ...T } });
  },
});
story('treasures/more-treasures', {
  about: 'more-treasures (Wind-Up Key): a treasure that turns up in the room on the schedule may bring another one 5 s after it goes (here the 20% always comes up); the extra one brings no more.',
  setup() { fresh({ treasures: true, elites: false, bubbles: false, lash: false }); give('windUpKey'); },
  play() {
    const { run } = G(), stay = run.stage.treasures.stay, first = run.treasureTimesLeft[0], real = Math.random;
    const before = run.treasureTimesLeft.length;
    Math.random = () => 0.01;
    run.t = first; run.scheduleTreasures();
    const queued = run.treasureTimesLeft.includes(first + stay + 5) && run.treasureTimesLeft.length === before;   // one used, one added
    run.roomTreasures.forEach((t) => { t.active = false; });         // the first one went
    const bonusAt = first + stay + 5, nextIsBonus = run.treasureTimesLeft[0] === bonusAt, n = run.treasureTimesLeft.length;
    run.t = bonusAt; run.scheduleTreasures();                          // the extra one turns up…
    Math.random = real;
    const noMore = run.treasureTimesLeft.length === n - 1;             // …and brings none of its own
    return ok(queued && nextIsBonus && noMore && run.roomTreasures.some((t) => t.active), { queued, nextIsBonus, noMore, left: run.treasureTimesLeft.map((x) => +x.toFixed(1)) });
  },
});
story('treasures/elite-damage', {
  about: 'elite-damage (Can Opener): hits on Elites and the boss do 25% more; ordinary bugs take the same as before.',
  setup() { setupFight({ lash: false, bubbles: false }); give('canOpener'); roachAt(0.3, 0); },
  play() {
    const { enemies } = G(), roach = enemies.list[0];
    const big = { position: near(-0.3, 0), r: 0.02, dead: false, hp: 1000, damage(a) { this.hp -= a; } };
    const e = enemies.addProxy(big);
    step(1);
    const hp0 = roach.hp;
    bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'story' });
    bus.emit('damage_taken', { targetId: roach.id, amount: 10, source: 'story' });
    big.dead = e.dead = true; enemies.list.splice(enemies.list.indexOf(e), 1); enemies.byId.delete(e.id);
    return ok(Math.abs(1000 - big.hp - 12.5) < 1e-9 && hp0 - roach.hp === 10, { elite: 1000 - big.hp, bug: hp0 - roach.hp });
  },
});
// the run's effects plus a few words that no Treasure uses as written any more (undo() puts the real ones back)
function withWords(src) {
  const { run } = G();
  const [t] = compileTreasures(parse(`treasure "w" name="W" icon="x" text="x" {\n${src}\n}`, 'w.kdl'), 'w.kdl');
  const m = compileMods(run.owned, run.evolved || [], run.upgrades || [], run.attack ? run.jelly : null);
  for (const fx of t.effects) fx(m, 0);
  Object.defineProperty(run, 'mods', { value: m, configurable: true, writable: true });
  return () => { delete run.mods; };
}
story('treasures/grow-on-kills', {
  about: 'grow-on-kills (Bandage): every 10 bugs you clear, +1 max health for good (and it refills), up to +15 at level 1; with another cap (+0.2% Attack damage a bug, up to +100%) it stops at the cap.',
  setup() { setupFight({ bubbles: false, lash: false }); give('bandage'); },
  play() {
    const { run } = G(), max0 = run.S.health;
    const kill = () => bus.emit('enemy_killed', { type: 'roach', pos: near(0.05, 0, 0.02), floor: G().player.position.y, r: 0.02, xp: 1 });
    const health = (n) => { for (let i = 0; i < n; i++) kill(); return run.S.health - max0; };
    const at9 = health(9), at10 = health(1), at150 = health(140), at280 = health(130);
    // with a cap (+0.2% Attack damage a bug, up to +100%): it stops at the cap
    const undo = withWords('grow-on-kills "bubble-damage" 0.2 kills=1 percent=#true cap=100');
    const pct = () => (run.S.bubbleDamage - run.stats.bubbleDamage) / BASE_STATS.bubbleDamage * 100;
    for (let i = 0; i < 300; i++) kill();
    const part = pct();
    for (let i = 0; i < 800; i++) kill();
    const capped = pct(); undo();
    const same = (a, b) => Math.abs(a - b) < 1e-6;
    return ok(at9 === 0 && at10 === 1 && at150 === 15 && at280 === 15 && same(part, 60) && same(capped, 100),
      { max0, at9, at10, at150, at280, part: +part.toFixed(3), capped: +capped.toFixed(3) });
  },
});
story('treasures/pause-lists-what-you-carry', {
  about: 'Pausing shows every treasure you carry on a shelf, and its card says what it does, its level, and for the ones that grow during the run what they have given so far and how near the next step is.',
  setup() { setupFight({ bubbles: false, lash: false }); give('trophy', 'lemon', 'lemon', 'bobbyPin', 'bobbyPin', 'paperclipChain'); },
  async play() {
    const { run } = G(), overlay = document.getElementById('g-over');
    const kill = () => bus.emit('enemy_killed', { type: 'roach', pos: near(0.05, 0, 0.02), floor: G().player.position.y, r: 0.02, xp: 1 });
    for (let i = 0; i < 13; i++) kill();
    overlay.hidden = false;
    await Promise.resolve();                                  // the menu fills as it opens
    const card = (id) => overlay.querySelector(`.pz-detail[data-id="${id}"]`)?.textContent || '';
    const shown = overlay.querySelector('.pz-shelf').getBoundingClientRect().height > 0;
    const trophy = card('trophy'), lemon = card('lemon'), pin = card('bobbyPin'), clip = card('paperclipChain');
    overlay.hidden = true;
    return ok(shown && run.level === 1
      && trophy.includes('Little Trophy') && trophy.includes('+0.25 / +5 Attack damage') && !trophy.includes('So far:')
      && lemon.includes('Level 2') && lemon.includes('+4 Attack damage')
      && pin.includes('Level 2') && pin.includes('pierce up to 8') && !pin.includes('pierce up to 4') && !pin.includes('Next level')
      && clip.includes('Now: +0 Tentacle damage, from 0 Levels gained') && clip.includes('at Level 2'),
    { shown, trophy, lemon, pin, clip });
  },
});
story('treasures/pause-shows-jelly-stats', {
  about: 'Pausing shows the jelly\'s Attack damage, Fire rate, Range and Move speed as stat tiles as they stand now, Treasures included, and adds Crit chance, Dodge or another stat (Luck, Shield) only once it differs from the start.',
  setup() { setupFight({ bubbles: false, lash: false }); give('lemon', 'lemon'); },
  async play() {
    const { run } = G(), overlay = document.getElementById('g-over');
    overlay.hidden = false;
    await Promise.resolve();
    const row = () => Object.fromEntries([...overlay.querySelectorAll('.pz-stat')].map((e) => [e.querySelector('span').textContent, e.querySelector('b').textContent]));
    const first = row(), dmg = `${+run.S.bubbleDamage.toFixed(1)}`;
    const names = Object.keys(first), five = ['Attack damage', 'Fire rate', 'Range', 'Move speed'];
    run.stats.luck += 10; run.mods.hits.bubbles.crit = { chance: 0.2, mult: 3 }; overlay.hidden = true; overlay.hidden = false;
    await Promise.resolve();
    const later = row();
    overlay.hidden = true;
    return ok(five.every((n, i) => names[i] === n) && names.length === 4 && !('Crit chance' in first) && first['Attack damage'] === dmg && later.Luck === '10' && later['Crit chance'] === '20%',
      { first, dmg, later });
  },
});
story('treasures/crumb-on-kill', {
  about: 'crumb-on-kill: a bug you clear sometimes leaves a crumb; it drifts to you like XP and gives back 1 Health.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run, player } = G(), undo = withWords('crumb-on-kill chance=0.1 health=1');
    const none = run.crumbs.list.length;
    run.health = 10;
    const real = Math.random;
    Math.random = () => 0.001;                                 // this kill's 2% comes up
    bus.emit('enemy_killed', { type: 'roach', pos: near(0.04, 0, 0.02), floor: player.position.y, r: 0.02, xp: 1 });
    Math.random = real;
    const dropped = run.crumbs.list.length;
    step(240, () => !run.crumbs.list.length); undo();
    return ok(none === 0 && dropped === 1 && run.crumbs.list.length === 0 && Math.abs(run.health - 11) < 0.01, { dropped, health: +run.health.toFixed(2), left: run.crumbs.list.length });
  },
});
story('treasures/leave-on-kill', {
  about: 'leave-on-kill (Dustpan, Leftover Meatball): a cleared bug sometimes leaves a dust bunny, and every 10th one a meatball (not the 9th), that stays put. Close by it doesn\'t drift to you; swim onto it to pick it up. A dust bunny gives a stack of +15% Fire rate for 5 s; a meatball +3 Health and +20% Move speed for 3 s. One not picked up is gone after its time.',
  setup() { setupFight({ bubbles: false, lash: false }); give('dustpan', 'meatball'); },
  play() {
    const { run, player } = G(), real = Math.random, meatball = run.mods.leaves.find((L) => L.every).event, fire0 = run.S.fireRate, move0 = run.S.moveSpeed;
    Math.random = () => 0.999; run.growCount[meatball] = 8;
    bus.emit('enemy_killed', { type: 'roach', pos: near(0.6, 0.6, 0.02), floor: player.position.y, r: 0.02, xp: 1 });
    const ninth = run.left.meatball?.list.length || 0;
    Math.random = () => 0.001;
    bus.emit('enemy_killed', { type: 'roach', pos: near(0.06, 0, 0.02), floor: player.position.y, r: 0.02, xp: 1 });
    Math.random = real;
    const dust = run.left.dust.list[0], meat = run.left.meatball.list[0];
    step(60);
    const waits = run.left.dust.list.length === 1 && run.left.meatball.list.length === 1 && dust.pos.distanceTo(player.position) > 0.07;
    run.health = 10;
    player.position.x = dust.pos.x; player.position.z = dust.pos.z; step(20);
    player.position.x = meat.pos.x; player.position.z = meat.pos.z; step(20);
    const picked = !run.left.dust.list.length && !run.left.meatball.list.length;
    const buffed = run.S.fireRate > fire0 * 1.149 && run.S.moveSpeed > move0 * 1.19 && Math.abs(run.health - 13) < 0.05;
    Math.random = () => 0.001; run.growCount[meatball] = 9;
    bus.emit('enemy_killed', { type: 'roach', pos: near(0.3, 0.3, 0.02), floor: player.position.y, r: 0.02, xp: 1 });
    Math.random = real;
    step(60 * 8.5);
    const gone = !run.left.dust.list.length && !run.left.meatball.list.length;
    return ok(ninth === 0 && waits && picked && buffed && gone, { ninth, waits, picked, buffed, health: run.health, fire: run.S.fireRate / fire0, gone });
  },
});
story('treasures/heal-on-hit', {
  about: 'heal-on-hit (Plastic Fangs): about 1 bubble or tentacle hit in 10 gives back 1 health, with a small +1 over the jelly; at full Health there is no number.',
  setup() { setupFight({ bubbles: false, lash: false }); give('fangs'); roachAt(0.3, 0); },
  play() {
    const { run } = G(), e = G().enemies.list[0];
    const shown = [], number = run.fx.number; stub(run.fx, 'number', function (at, text, ...rest) { if (String(text)[0] === '+') shown.push(text); return number.call(this, at, text, ...rest); });
    let heals = 0;
    for (let i = 0; i < 300; i++) { run.health = 5; bus.emit('damage_taken', { targetId: e.id, amount: 0.01, source: 'bubble' }); if (run.health > 5) heals++; }
    run.health = 5; bus.emit('damage_taken', { targetId: e.id, amount: 0.01, source: 'zap' });
    const hurt = shown.length, all = shown.every((s) => s === '+1');
    run.mods.healOnHit = { chance: 1, health: 1 }; run.health = run.S.health; bus.emit('damage_taken', { targetId: e.id, amount: 0.01, source: 'bubble' });
    return ok(heals > 12 && heals < 55 && hurt === heals && all && shown.length === hurt, { heals, of: 300, hurt, shown: shown.length });
  },
});
story('treasures/card-choices', {
  about: 'card-choices (Notebook): level-ups offer 4 cards.',
  setup() { setupFight(); give('notebook'); },
  play() {
    const { run } = G();
    let shown = 0;
    stub(run.ui, 'levelUp', (lvl, cards) => { shown = cards.length; });
    run.pendingLevels = 1;
    Object.getPrototypeOf(run).levelUp.call(run);
    return ok(shown === 4, { shown });
  },
});
story('treasures/bug-speed', {
  about: 'bug-speed (Snail Shell): bugs crawl 20% slower; more than that stops at 0.4x speed, and a Chill still slows them further.',
  setup() { setupFight({ bubbles: false, lash: false }); steadyBugs(); },
  play() {
    const run1 = (chill) => { G().enemies.clear(); const e = spawn('roach', near(0.6, 0), { hp: 9999 }); if (chill) bus.emit('status_applied', { targetId: e.id, status: 'chill', duration: 9 }); const d0 = e.pos.distanceTo(G().player.position); step(40); return d0 - e.pos.distanceTo(G().player.position); };
    const plain = run1();
    give('snailShell');
    const slow = run1();
    const undo = withWords('bug-speed 0.3'), { bugSpeed } = G().run.mods, floor = run1(), chilled = run1(true); undo();
    return ok(slow / plain > 0.75 && slow / plain < 0.93 && bugSpeed === 0.4 && floor / plain > 0.33 && floor / plain < 0.48 && chilled / floor < 0.7,
      { plain: +plain.toFixed(3), slow: +slow.toFixed(3), ratio: +(slow / plain).toFixed(2), bugSpeed, floor: +(floor / plain).toFixed(2), chilled: +(chilled / floor).toFixed(2) });
  },
});
story('treasures/more-bugs', {
  about: 'more-bugs (Spilled Sugar): 30% more bugs come out of the vents.',
  setup() { setupFight(); },
  play() {
    const { run, enemies } = G();
    let n = 0;
    stub(enemies, 'spawn', () => { n++; });
    stub(run, 'spawnPoint', () => near(0.4, 0));
    const count = () => { n = 0; run.spawnAcc = 0; Object.getPrototypeOf(run).spawnWaves.call(run, 200); return n; };
    const plain = count();
    give('sugar');
    const more = count();
    return ok(plain > 20 && Math.abs(more / plain - 1.3) < 0.08, { plain, more });
  },
});
story('treasures/xp', {
  about: 'xp inside every (Houseplant): every 10 s, 3 XP drips at your feet.',
  setup() { setupFight({ bubbles: false, lash: false }); give('houseplant'); },
  play() { const { run } = G(), p0 = run.purse; step(60 * 9); return ok(run.purse - p0 === 3, { gained: run.purse - p0 }); },
});
story('treasures/every', {
  about: 'every + ring (Guitar Pick): every 5 s a chord stings and pushes back everything close.',
  setup() { setupFight({ bubbles: false, lash: false }); give('guitarPick'); roachAt(0.08, 0); },
  play() {
    const log = record('damage_taken');
    step(60 * 9);
    const rings = dmgBy(log, 'ring').length, e = G().enemies.list[0];
    return ok(rings === 2 && e.pos.distanceTo(G().player.position) > 0.1, { rings, distance: +e.pos.distanceTo(G().player.position).toFixed(3) });
  },
});
story('treasures/ring', {
  about: 'ring (every 6 s): a ring round you stings everything close for 2x your power, and nothing farther out.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0.06, 0); roachAt(0.3, 0); },
  play() {
    const undo = withWords('every 6 first=6 {\n ring 0.12 dmg=2\n}');
    const { run, enemies } = G(), [close, far] = enemies.list, log = record('damage_taken');
    step(60 * 7, () => dmgBy(log, 'ring').length > 0);
    const hits = dmgBy(log, 'ring');
    undo();
    return ok(hits.length === 1 && hits[0].targetId === close.id && Math.abs(hits[0].amount - run.power * 2) < 1e-6, { hits: hits.map((d) => [d.targetId === close.id ? 'close' : 'far', +d.amount.toFixed(1)]) });
  },
});
story('treasures/zap', {
  about: 'zap (TV Remote): every 5 s, the 3 nearest bugs get zapped.',
  setup() { setupFight({ bubbles: false, lash: false }); give('remote'); [0.2, -0.2, 0.3, -0.3].forEach((x) => roachAt(x, 0.1)); },
  play() { const log = record('damage_taken'); step(60 * 5); return ok(dmgBy(log, 'zap').length === 3, { zapped: dmgBy(log, 'zap').length }); },
});
story('treasures/brick', {
  about: 'brick (Lego Brick): a dropped brick, three times the size, goes off when a bug steps on it and hurts every bug close by (not ones farther off).',
  setup() { setupFight({ bubbles: false, lash: false }); give('legoBrick'); },
  play() {
    const { gadgets } = G().run;
    step(60 * 4, () => gadgets.bricks[0]?.landed);
    const log = record('damage_taken');
    const b = gadgets.bricks[0];
    if (b) {
      const e = spawn('roach', b.m.position.clone(), { still: true, hp: 9999 }); e.pos.copy(b.m.position);
      spawn('roach', b.m.position.clone().add(V(0.015, 0, 0)), { still: true, hp: 9999 });   // close by: caught in the burst
      spawn('roach', b.m.position.clone().add(V(0.12, 0, 0)), { still: true, hp: 9999 });    // farther: not
    }
    step(5);
    return ok(!!b && b.m.scale.x === 3 && dmgBy(log, 'brick').length === 2, { bricks: gadgets.bricks.length, size: b?.m.scale.x, hits: dmgBy(log, 'brick').length });
  },
});
story('treasures/brick-falls', {
  about: 'brick (Lego Brick): one dropped while you are in the air falls to the floor under you instead of hanging there.',
  setup() { setupFight({ bubbles: false, lash: false }); give('legoBrick'); },
  play() {
    const { gadgets } = G().run, P = holdJelly();
    step(1);
    const floorY = P.position.y;
    P.position.y = floorY + 0.35;   // up near the top of a jump
    step(60 * 3, () => gadgets.bricks.length > 0);
    const b = gadgets.bricks[0];
    const startY = b?.m.position.y;
    step(2);
    const falling = b && !b.landed && b.m.position.y < startY;
    step(60);
    return ok(!!b && startY > floorY + 0.3 && falling && b.landed && Math.abs(b.m.position.y - floorY) < 0.01,
      { floorY, startY, y: b?.m.position.y, landed: b?.landed });
  },
});
story('treasures/brick-hurts-boss', {
  about: 'brick (Lego Brick): a boss that steps on a brick takes its hit, and so does an Elite in the burst: 600% Attack damage each.',
  setup() { setupFight({ bubbles: false, lash: false }); give('legoBrick'); },
  play() {
    const { gadgets } = G().run, { enemies } = G();
    step(60 * 4, () => gadgets.bricks.length > 0);
    step(60, () => gadgets.bricks[0]?.landed);
    const b = gadgets.bricks[0], hit = G().run.S.bubbleDamage * 6;
    const mk = (dx) => ({ position: b.m.position.clone().add(V(dx, 0, 0)), r: 0.02, dead: false, hp: 100, maxHp: 100, damage(a) { this.hp -= a; if (this.hp <= 0) this.dead = true; } });
    const boss = mk(0), elite = mk(0.01), bo = enemies.addProxy(boss), el = enemies.addProxy(elite); bo.boss = true;
    step(5);
    for (const x of [el, bo]) { x.dead = true; enemies.list.splice(enemies.list.indexOf(x), 1); enemies.byId.delete(x.id); }
    return ok([boss, elite].every((x) => Math.abs(100 - x.hp - hit) < 0.01), { hit, boss: boss.hp, elite: elite.hp });
  },
});
story('treasures/brick-hurts-vacuum', {
  about: 'brick (Lego Brick): the real Vacuum, rolling over a brick on the floor, loses Health.',
  setup() { startVacuum('charge'); give('legoBrick'); },
  play() {
    const { gadgets } = G().run, B = G().run.boss, hp = B.hp;
    const ef = G().run.mods.timed.flatMap((t) => t.effects).find((e) => e.kind === 'brick');
    const feet = B.position.clone();
    gadgets.fire(ef, { feet, center: feet.clone().setY(feet.y + 0.05), facing: 0, power: 1, mods: G().run.mods });
    step(60 * 2);
    return ok(B.hp < hp, { before: hp, after: B.hp });
  },
});
story('treasures/marble', {
  about: 'marble (Marble): a marble rolls out ahead of you and bowls through bugs.',
  setup() { setupFight({ bubbles: false, lash: false }); give('marble'); const P = G().player; const f = V(Math.sin(P.facing), 0, Math.cos(P.facing)); spawn('roach', P.position.clone().addScaledVector(f, 0.2), { still: true, hp: 9999 }); },
  play() { const log = record('damage_taken'); step(60 * 5); return ok(dmgBy(log, 'marble').length >= 1, { hits: dmgBy(log, 'marble').length }); },
});
story('treasures/orbit-lights', {
  about: 'orbit-lights (Fairy Lights): bulbs circle you and sting what they touch.',
  setup() { setupFight({ bubbles: false, lash: false }); give('fairyLights'); roachAt(0.1, 0); },
  play() { const log = record('damage_taken'); step(120); return ok(dmgBy(log, 'orbit-lights').length > 0, { stings: dmgBy(log, 'orbit-lights').length }); },
});
story('treasures/beam', {
  about: 'beam (Magnifying Glass): focused moonlight burns the nearest bug.',
  setup() { setupFight({ bubbles: false, lash: false }); give('magnifier'); roachAt(0.2, 0); },
  play() { const log = record('damage_taken'); step(60); return ok(dmgBy(log, 'beam').length >= 3, { burns: dmgBy(log, 'beam').length }); },
});
story('treasures/aura', {
  about: 'aura (Glow Stick): a glow of one size, moving or still, hits what is inside it for 40%, 60% and 80% of Attack damage a second by level, within 11, 12 and 14 cm.',
  setup() {},
  play() {
    const out = [];
    for (let n = 1; n <= 3; n++) {
      setupFight({ bubbles: false, lash: false }); for (let i = 0; i < n; i++) give('glowStick');
      const { run } = G(), g = run.gadgets, reach = (m) => m.scale.x * m.material.uniforms.uGrow.value, log = record('damage_taken'), bug = roachAt(0.06, 0), ctx = (moving) => ({ mods: run.mods, feet: G().player.position, center: G().player.position.clone().setY(G().player.position.y + 0.045), power: run.power, moving, pulse() {} });
      const sizes = []; for (const moving of [false, true]) { for (let i = 0; i < 240; i++) g.update(1 / 60, ctx(moving)); sizes.push(+run.mods.aura.radius.toFixed(3), +reach(g.aura).toFixed(3)); }
      out.push({ sizes, rate: +(dmgBy(log, 'aura').filter((d) => d.targetId === bug.id).reduce((s, d) => s + d.amount, 0) / run.S.bubbleDamage / 8).toFixed(2) });
    }
    return ok(out.every((o, i) => o.sizes.every((x) => x === [0.11, 0.12, 0.14][i]) && Math.abs(o.rate - [0.4, 0.6, 0.8][i]) < 0.06), out);
  },
});

story('treasures/level-up-card-shows-what-gets-better', {
  about: 'Every Treasure with levels, offered at each level after its first, gets the level-up card: a gem for each level with the one on offer waking, the old number struck out beside the gold new one, and light rising (more at the top level). A cost that grows is in the warning colour, never gold. Without the old numbers its words are exactly that level\'s. A first take has the gems and nothing else of it. Taking one names it and its new level with the gems, and its slot in the HUD lights up in gold.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  async play() {
    const { run } = G(), ui = run.ui, bad = [], own = {}, real = run.owned.count;
    const stop = stub(run.owned, 'count', (id) => own[id] ?? real.call(run.owned, id));
    let seen = 0;
    for (const t of TREASURES) for (let have = 0; have < t.levels.length; have++) {
      own[t.id] = have;
      ui.choose('A Treasure', '', [run.atNext(t)], () => {});
      const card = ui.modal.querySelector('.jf-card'), gems = [...card.querySelectorAll('.jf-gems i')], body = card.querySelector('.ui-card-body').cloneNode(true), up = have > 0;
      const gold = [...body.querySelectorAll('.jf-gain')].map((b) => b.textContent), old = [...body.querySelectorAll('.jf-was')].map((b) => b.textContent);
      for (const s of body.querySelectorAll('.jf-was')) { s.nextSibling.data = s.nextSibling.data.slice(1); s.remove(); }
      const good = body.textContent === t.levelText[have] && card.classList.contains('jf-up') === up && !!card.querySelector('.jf-rise') === up && (gold.length > 0) === up && old.every((x) => !gold.includes(x) || gold.length > 1)
        && gems.length === (t.levels.length > 1 ? t.levels.length : 0) && gems.filter((g) => g.classList.contains('on')).length === (gems.length ? have + 1 : 0) && card.classList.contains('jf-top') === (up && have + 1 === t.levels.length);
      if (!good) bad.push([t.id, have + 1, body.textContent, gold, old]);
      seen += up;
      delete own[t.id];
    }
    // what it costs is no gain: in the warning colour, its minus with it, and no stat said twice
    const cost = {};
    for (const id of ['chili', 'fangs', 'shotGlass', 'sugar']) {
      own[id] = 1;
      const t = run.atNext(TREASURES.find((x) => x.id === id)); delete own[id];
      ui.choose('A Treasure', '', [{ ...t, changes: [{ stat: 'range', from: 20, to: 15 }] }], () => {});
      cost[id] = [...ui.modal.querySelectorAll('.jf-pair')].filter((p) => p.querySelector('.jf-cost')).map((p) => p.textContent).join();
      if (ui.modal.querySelector('.jf-now')) bad.push([id, 'says a stat twice']);
    }
    stop?.();
    ui.close();
    const paid = cost.chili === '-30% -51%' && cost.fangs === '-5 -10' && cost.shotGlass === '25% 56%' && cost.sugar === '25% 56%';
    // a real take, from the chest to the HUD
    give('bobbyPin'); step(2);
    run.offer('A Treasure', '', [run.atNext(TREASURES.find((t) => t.id === 'bobbyPin'))]);
    const card = ui.modal.querySelector('.jf-card'), words = card.querySelector('.ui-card-body').textContent;
    stub(run, 'twin', () => false);
    card.click();
    const toast = ui.pop.textContent, lit = ui.pop.querySelectorAll('.jf-gems .on').length;
    step(50);
    const slot = run.hud.$('.items [data-id="bobbyPin"]').classList.contains('up');
    return ok(!bad.length && paid && seen > 100 && words === 'Attacks pierce up to 4 8 enemies.' && toast.includes('Bobby Pin') && toast.includes('Level 2') && !toast.includes('pierce') && lit === 2 && slot, { bad: bad.slice(0, 5), cost, seen, words, toast, lit, slot });
  },
});

story('treasures/tuned-level-effects', {
  about: 'At each level the tuned Cotton Ball, Rubber Duck, Whale Bath Toy, Guitar Pick, Bath Bomb and Sticky Note feed the requested damage, range, shove, cooldown, healing and mark bonuses into gameplay.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const got = [], want = [
      [2, .25, 2, 4, 1.5, .26, 3, .05, .1, 4, .25],
      [3, .28, 3, 3, 2, .3, 4.5, .07, .12, 5, .35],
      [4, .3, 4, 2.5, 2.5, .34, 5.5, .09, .14, 6, .45],
    ];
    for (let i = 0; i < 3; i++) {
      give('cottonBall', 'rubberDuck', 'whale', 'guitarPick', 'bathBomb', 'stickyNote');
      const M = G().run.mods, duck = M.squeaks[0], rings = M.timed.flatMap((t) => t.effects), chord = rings.find((e) => e.kind === 'ring' && e.look === 'chord'), bomb = rings.find((e) => e.kind === 'geyser');
      const of = (e) => e.dmg * 1.8;   // power is 1.8 x Attack damage
      got.push([of(M.landingShockwave), duck.radius, of(duck), duck.cooldown, M.landHeal.health, chord.radius, of(chord), chord.push, bomb.radius, of(bomb), M.hits.bubbles.markMore]);
    }
    return ok(got.every((row, i) => row.every((v, j) => Math.abs(v - want[i][j]) < 1e-3)), { got, want });
  },
});


story('treasures/element-damage-and-speed', {
  about: 'Base Ice hits for 2x at 0.285 m/s, Wind for 1.5x at 1.6 m/s, and Glitter splashes for 0.4x within 8 cm at 0.4 m/s; damage scales with Attack damage.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('ice', 'wind', 'glitter'); roachAt(0, -0.18); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, e = enemies.list[0];
    e.hp = e.maxHp = 10000;
    const near = roachAt(0.079, -0.18), far = roachAt(0.12, -0.18);
    const log = record('damage_taken'), results = [], close = (a, b) => Math.abs(a - b) < 1e-8;
    for (const D of [6, 12]) for (const [id, mult, speed] of [['ice', 2, 0.285], ['wind', 1.5, 1.6], ['glitter', 0.6, 0.4]]) {
      const stats = { ...run.S, bubbles: 1, bubbleSize: 1, bubbleDamage: D };
      B.elementVolley(id, run.mods.element[id], player.position.clone().add(V(0, 0.06, 0)), stats, run.mods);
      const b = B.list[B.list.length - 1];
      B.strike(b, e, run.mods);
      const hit = log.filter(d => d.targetId === e.id && d.source === 'bubble').at(-1);
      let splash = true;
      if (id === 'glitter') {
        b.hit.add(e); b.m.position.copy(enemies.center(e));
        near.pos.copy(e.pos).add(V(0.079, 0, 0)); far.pos.copy(e.pos).add(V(0.12, 0, 0));
        const start = log.length; B.splash(b); const hits = log.slice(start).filter(d => d.source === 'splash');
        splash = hits.some(d => d.targetId === near.id && close(d.amount, D * 0.4)) && !hits.some(d => d.targetId === far.id);
      }
      results.push({ id, D, damage: hit.amount, speed: b.speed, splash, pass: close(hit.amount, D * mult) && close(b.speed, speed) && splash });
      B.release(b, true); B.list.pop();
    }
    return ok(results.every(r => r.pass), { results });
  },
});

story('treasures/acid-vulnerability', {
  about: 'Acid puddles apply 30% vulnerability to their own ticks and other hits, expire normally, and do not weaken a stronger Sticky Note mark.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('acid'); roachAt(0, -0.18); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, e = enemies.list[0]; e.hp = e.maxHp = 10000;
    B.elementVolley('acid', run.mods.element.acid, player.position.clone().add(V(0, 0.06, 0)), run.S, run.mods);
    const b = B.list[B.list.length - 1]; b.m.position.copy(enemies.center(e)); b.hit.add(e); B.pop(b, e, run.S, run.mods);
    const p = B.puddles[0]; p.m.position.copy(e.pos); p.tick = 0;
    const before = e.hp; B.effects(1 / 60, run.S);
    const more = e.markMore, tick = before - e.hp;
    bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'bubble' }); const hit = before - tick - e.hp;
    bus.emit('status_applied', { targetId: e.id, status: 'mark', duration: 3, more: 0.5 });
    p.tick = 0; B.effects(1 / 60, run.S); const stronger = e.markMore;
    B.reset(); step(181);
    return ok(more === 0.3 && Math.abs(tick - 7 * 4.5 * 0.012 * 0.5 * 1.3) < 1e-8 && Math.abs(hit - 13) < 1e-8 && stronger === 0.5 && e.markT === 0, { more, tick, hit, stronger, expired: e.markT === 0 });
  },
});

// --- Risk of Rain-inspired finds (v407+)
story('treasures/execute', {
  about: 'execute (Pizza Cutter): a hit that leaves a bug under 15% of its Health finishes it off; one that leaves it above that does not.',
  setup() { setupFight({ lash: false, bubbles: false }); give('pizzaCutter'); roachAt(0.2, 0, { still: true }); roachAt(-0.2, 0, { still: true }); },
  play() {
    step(1);   // the run hands its treasures to the enemies on a frame
    const [a, b] = G().enemies.list;
    bus.emit('damage_taken', { targetId: a.id, amount: a.maxHp * 0.9, source: 'story' });   // left at 10%: sliced
    bus.emit('damage_taken', { targetId: b.id, amount: b.maxHp * 0.8, source: 'story' });   // left at 20%: lives
    return ok(a.dead && !b.dead, { sliced: a.dead, left: +(b.hp / b.maxHp).toFixed(2) });
  },
});
story('treasures/execute-elites', {
  about: 'execute (Pizza Cutter): an Elite dropped under 8% is finished off; the boss never is.',
  setup() { setupFight({ lash: false, bubbles: false }); give('pizzaCutter'); },
  play() {
    step(1);
    const { enemies } = G();
    const mk = (x) => ({ position: near(x, 0), r: 0.02, dead: false, hp: 100, maxHp: 100, damage(a) { this.hp -= a; if (this.hp <= 0) this.dead = true; } });
    const elite = mk(-0.3), boss = mk(0.3), e = enemies.addProxy(elite), bo = enemies.addProxy(boss); bo.boss = true;
    bus.emit('damage_taken', { targetId: e.id, amount: 95, source: 'story' });
    bus.emit('damage_taken', { targetId: bo.id, amount: 95, source: 'story' });
    for (const x of [e, bo]) { x.dead = true; enemies.list.splice(enemies.list.indexOf(x), 1); enemies.byId.delete(x.id); }
    return ok(elite.dead && !boss.dead && boss.hp === 5, { elite: elite.hp, boss: boss.hp });
  },
});
story('treasures/fresh-damage', {
  about: 'fresh-damage (Rolling Pin): a hit on a bug above 90% Health does 50% more; once it is lower, hits do the usual.',
  setup() { setupFight({ lash: false, bubbles: false }); give('rollingPin'); spawn('mantis', near(0.2, 0), { still: true }); },
  play() {
    step(1);
    const e = G().enemies.list[0], hp0 = e.hp;
    bus.emit('damage_taken', { targetId: e.id, amount: 25, source: 'story' });
    const first = hp0 - e.hp, hp1 = e.hp;
    bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'story' });   // now under 90%
    const second = hp1 - e.hp;
    return ok(Math.abs(first - 37.5) < 1e-9 && Math.abs(second - 10) < 1e-9, { first, second });
  },
});
story('treasures/hit-less', {
  about: 'hit-less (Thimble): a hit takes 1 less Health, never under 0.5, and a hit already under 0.5 is left as it is; level 2 takes 2 less, but never leaves under 25% of the hit.',
  setup() { setupFight({ hurt: true }); give('thimble'); },
  play() {
    const { run } = G(), took = (n) => { run.iFrames = 0; const h = run.health; bus.emit('damage_taken', { targetId: PLAYER, amount: n, source: 'story' }); return +(h - run.health).toFixed(6); };
    const big = took(4), small = took(1), tiny = took(0.3);
    give('thimble');
    const two = [took(4), took(8), took(2.4), took(1)];
    return ok(big === 3 && small === 0.5 && tiny === 0.3 && two.join() === '2,6,0.6,0.5', { big, small, tiny, two });
  },
});
story('treasures/boss-levels', {
  about: 'boss-levels (Fish Food): when an act\'s boss falls, 2 Treasures (4 at level 2) that can still level up each go up one; one at its top level does not.',
  setup() { setupFight({ lash: false, bubbles: false }); give('fishFood', 'fishFood'); give('rubberDuck'); give('whale'); give('whale'); give('whale'); give('thumbtack'); },
  play() {
    const { run } = G();
    run.feedTreasures(run.mods.bossLevels);
    const duck = run.owned.count('rubberDuck'), whale = run.owned.count('whale'), tack = run.owned.count('thumbtack');
    return ok(run.mods.bossLevels === 4 && duck === 2 && whale === 3 && tack === 1, { duck, whale, tack });
  },
});
story('treasures/free-levels-stop-at-the-top', {
  about: 'Bell\'s Favour (boss-levels) and Trade only level up: with nothing left to level, a Boss kill and a Trade change nothing, and Fish Food (needs-levels) is not offered. A real Boss kill says which went up after the "is beaten!" stamp, and the level goes on to the next act.',
  setup() { setupFight({ lash: false, bubbles: false }); },
  play() {
    const T = (id) => TREASURES.find((t) => t.id === id), out = {}, { run, hud } = G(), top = (id) => Array(T(id).levels.length).fill(id);
    const counts = () => [...run.owned].map((id) => id + run.owned.count(id)).join();
    out.bare = run.takeable(T('fishFood'));
    give(...top('fishFood'), ...top('coin'), 'feather', ...top('whale'));
    const was = counts(); run.feedTreasures(run.mods.bossLevels); run.trade(2);
    out.same = counts() === was; out.none = run.tradeable().length; out.full = run.takeable(T('fishFood'));
    run.owned.clear(); give(...top('whale')); out.full ||= run.takeable(T('fishFood')); give('rubberDuck'); out.offered = run.takeable(T('fishFood'));
    run.trade(2); out.traded = run.owned.count('rubberDuck');
    // a real Boss kill: the stamp first, then the line, and the level carried into the next act
    setupFight({ lash: false, bubbles: false });
    const said = [], waits = [], carry = run.carry;
    give(...top('fishFood'), ...top('coin'), 'rubberDuck');
    stub(run, 'dev', true); stub(hud, 'toast', (text) => said.push(text)); stub(run, 'later', (fn, ms) => waits.push([ms, fn]));
    stub(run, 'boss', { center: () => near(0.4, 0.4), dispose() {}, hp: 0, maxHp: 1 });
    run.onBossDead({ impact: false });
    const first = said.join('|');
    for (const [ms, fn] of waits) if (ms === 1200) fn();
    const last = said.at(-1), duck = run.owned.count('rubberDuck'), coins = run.owned.count('coin');
    try {
      run.carry = JSON.parse(JSON.stringify(run.carryOver())); run.start();
      out.kill = { first, last, duck, coins, carried: run.owned.count('rubberDuck') };
    } finally { run.carry = carry; }
    const k = out.kill;
    return ok(!out.bare && out.same && out.none === 0 && !out.full && out.offered && out.traded === 2
      && /is beaten!$/.test(k.first) && k.last === `Fish Food: ${T('rubberDuck').name} levels up!` && k.duck === 2 && k.coins === T('coin').levels.length && k.carried === 2, out);
  },
});
story('treasures/needs-next-act', {
  about: 'needs-next-act (Fish Food, Store Coupon): offered while another act follows, in both worlds; in the last act (the living room and its arena, or the Morrowstrand) no chest, reload, Trade or Boss pick can hold one.',
  setup() { setupFight({ lash: false, bubbles: false }); },
  play() {
    const { run } = G(), IDS = TREASURES.filter((t) => t.needsNextAct).map((t) => t.id), out = {};
    const world = (n) => Object.defineProperty(run, 'wild', { value: n, configurable: true });   // (which of the new world's acts this is; 0 in the apartment)
    try {
      for (const [name, act, wild] of [['act 3', 3, 0], ['act 4', 4, 0], ['new world 3', 3, 3], ['new world 4', 4, 4]]) {
        stub(run.stage, 'id', act); world(wild); run.owned.clear(); give('rubberDuck');   // (with a level to go: needs-levels)
       
        const ids = new Set(), deal = (list) => list.forEach((t) => ids.add(t.id));
        stub(run, 'offer', (_t, _s, list) => deal(list));
        for (let i = 0; i < 400; i++) run.pickTreasure('', '', i % 2 ? 'elite' : 'room');
        const chest = IDS.filter((id) => ids.has(id)); ids.clear();
        run.dealTreasures('', '', 'room', undefined, false, 0, [...IDS, 'lemon']);
        const owed = IDS.filter((id) => ids.has(id)); ids.clear();
        give('fishFood'); run.trade(20); const trade = [run.owned.count('fishFood') > TREASURES.find((t) => t.id === 'fishFood').levels.length];
        for (let i = 0; i < 20; i++) run.pickLegendary('', '');
        out[name] = { chest, owed, trade, boss: ids.size > 0 };
      }
    } finally { delete run.wild; }
    const all = (o) => o.chest.length === 2 && o.owed.length === 2 && !o.trade[0] && o.boss, none = (o) => !o.chest.length && !o.owed.length && !o.trade[0] && o.boss;
    return ok(IDS.join() === 'fishFood,storeCoupon' && all(out['act 3']) && none(out['act 4']) && all(out['new world 3']) && none(out['new world 4']), out);
  },
});
story('treasures/night-light', {
  about: 'night-light with while "lit": a Level-up plugs in a night-light where you are; inside its glow you get +40% Fire rate and +0.5 Health regen, outside it you don\'t; a 4th unplugs the oldest.',
  setup() { setupFight({ lash: false, bubbles: false, levels: true }); give('nightLight'); },
  play() {
    const undo = withWords('while "lit" "fire-rate" 40 percent=#true\nwhile "lit" "health-regen" 0.5');
    const { run } = G(), gadgets = run.gadgets, rate0 = run.S.fireRate, regen0 = run.S.regen;
    run.pendingLevels = 1; run.levelUp(); run.ui.close();
    step(2);
    const litRate = run.S.fireRate, litRegen = run.S.regen;
    gadgets.lamps[0].g.position.x += 0.6; step(2);   // the lamp, not the jelly, moves away (no furniture in the way)
    const awayRate = run.S.fireRate;
    for (let i = 0; i < 3; i++) gadgets.plugIn(player.position, run.mods.nightLight);
    undo();
    return ok(Math.abs(litRate - rate0 * 1.4) < 1e-6 && Math.abs(litRegen - regen0 - 0.5) < 1e-6 && Math.abs(awayRate - rate0) < 1e-6 && gadgets.lamps.length === 3,
      { rate0, litRate, awayRate, regen0, litRegen, lamps: gadgets.lamps.length });
  },
});
story('treasures/bounty', {
  about: 'bounty (Chore List): a far-off bug gets a gold target; clearing it adds 0.25 Attack damage for good, and clearing an unmarked bug adds nothing.',
  setup() { setupFight({ lash: false, bubbles: false }); give('choreList'); roachAt(0, -0.6, { still: true }); roachAt(0, -0.1, { still: true }); },
  play() {
    const { run, enemies } = G(), gadgets = run.gadgets, dmg0 = run.S.bubbleDamage;
    step(60 * 11, () => gadgets.bountyId != null);
    const marked = enemies.list.find((e) => e.id === gadgets.bountyId), other = enemies.list.find((e) => e !== marked);
    step(2);
    const M = gadgets.bountyMark;   // the in-world mark: a gold diamond and arrow over the bug
    const marks = M.visible && M.children.length === 2 && M.position.y > marked.pos.y && Math.hypot(M.position.x - marked.pos.x, M.position.z - marked.pos.z) < 1e-6;
    bus.emit('damage_taken', { targetId: other.id, amount: 999, source: 'story' });
    const afterOther = run.S.bubbleDamage;
    bus.emit('damage_taken', { targetId: marked.id, amount: 999, source: 'story' });
    const after = run.S.bubbleDamage;
    const row = bagRows(run).find((r) => r.id === 'choreList'), shown = row?.lines.map((l) => l.text).join('|');
    return ok(shown === '+0.25 / +5 Attack damage' && !!marked && marked.pos.distanceTo(G().player.position) > 0.4 && afterOther === dmg0 && Math.abs(after - dmg0 - 0.25) < 1e-9 && gadgets.bountyId === null && marks,
      { marks, marked: !!marked, dmg0, afterOther, after, shown });
  },
});
story('treasures/bounty-stops-at-its-cap', {
  about: 'bounty cap=5 (Chore List): level 1 stops paying at +5 Attack damage, and then no bug is marked; level 2 pays 0.5 a time, up to +10 in all.',
  setup() { setupFight({ lash: false, bubbles: false }); give('choreList'); },
  play() {
    const { run } = G(), g = run.gadgets, dmg0 = run.S.bubbleDamage, grew = () => +(run.S.bubbleDamage - dmg0).toFixed(6);
    // a marked bug dies `n` times over; `last`: what the last one paid
    const pay = (n) => { let last; for (let i = 0; i < n; i++) { const was = grew(); g.bountyId = 'marked'; run.onKill({ targetId: 'marked', pos: near(0.3, 0, 0.02), r: 0.02, xp: 0, elite: false }); last = +(grew() - was).toFixed(6); } return last; };
    const marks = () => { g.bountyBug = g.bountyId = null; g.t.bounty = 0.01; step(2); return !!g.bountyBug; };
    roachAt(0, -0.6, { still: true });
    pay(19); const nearly = grew(), marksYet = marks();
    pay(1); const full = grew(), marksFull = marks(), over = pay(1);
    const line = bagRows(run).find((r) => r.id === 'choreList').lines[0].text;
    give('choreList'); step(1);
    const marksAgain = marks(), second = pay(1);
    pay(40);
    return ok(nearly === 4.75 && marksYet && full === 5 && !marksFull && over === 0 && line === '+5 / +5 Attack damage (max)' && marksAgain && second === 0.5 && grew() === 10,
      { nearly, marksYet, full, marksFull, over, line, marksAgain, second, both: grew() });
  },
});
story('treasures/spare-change-stops-at-its-cap', {
  about: 'per most=15 (Spare Change): +3 Luck per Treasure opened, up to +45 a level, and the pause menu shows the capped number with no next step.',
  setup() { setupFight({ lash: false, bubbles: false }); G().run.chestsOpened = 0; give('spareChange'); },
  play() {
    const { run } = G(), at = (n) => { run.chestsOpened = n; return run.S.luck; }, luck0 = at(0);
    const got = [14, 15, 40].map((n) => at(n) - luck0), lines = bagRows(run).find((r) => r.id === 'spareChange').lines.map((l) => l.text);
    give('spareChange');
    const two = at(40) - luck0;
    return ok(got.join() === '42,45,45' && two === 90 && lines.length === 1 && lines[0].startsWith('Now: +45 Luck') && lines[0].endsWith('(max)'), { got, two, lines });
  },
});
story('treasures/ghosts', {
  about: 'ghosts (Glow-in-the-Dark Star): a cleared bug can rise as a glowing ghost that flies to another bug and slams it, then fades after 8 s.',
  setup() { setupFight({ lash: false, bubbles: false }); give('glowStar'); roachAt(0.1, -0.15, { still: true, hp: 9999 }); },
  play() {
    const { run } = G(), gadgets = run.gadgets, log = record('damage_taken');
    gadgets.ghost(near(-0.05, -0.15, 0.02), run.mods.ghosts);
    step(60 * 3, () => dmgBy(log, 'ghost').length > 0);
    const hits = dmgBy(log, 'ghost').length;
    step(60 * 8);
    return ok(hits > 0 && gadgets.ghosts.length === 0, { hits, left: gadgets.ghosts.length });
  },
});
// --- Megabonk-inspired (Chan, Nov 14): Pedometer, Bloody Fangs, Pocket Vacuum
story('treasures/distance-xp', {
  about: 'distance-xp (Pedometer): every 2 m you swim gives 1 XP straight away, so 4.2 m back and forth gives 2; standing still gives none, and a jump of more than 20 cm in one frame (a room change) counts as 20 cm.',
  setup() { setupFight({ lash: false, bubbles: false }); give('pedometer'); },
  play() {
    const { run, player } = G(), x0 = player.position.x;
    step(2);
    const still0 = run.purse;
    step(60);
    const still = run.purse - still0, p0 = run.purse;
    for (let i = 0; i < 42; i++) { player.position.x = x0 + (i % 2 ? 0 : 0.1); step(1); }
    const swum = run.purse - p0, p1 = run.purse;
    run.walked = 0; player.position.x += 5; step(1);
    const jumped = run.purse - p1;
    return ok(run.mods.distanceXp.xp === 1 && still === 0 && swum === 2 && jumped === 0, { still, swum, jumped, walked: run.walked });
  },
});
story('treasures/health-drain', {
  about: 'health-drain (Bloody Fangs): Health seeps away at 0.5 a second, but never below 25% of your max Health, and the Shield is left alone (a Tentacle jelly, which has one); it also gives +25% Move speed, +50% Fire rate and one more mid-air jump.',
  setup() { setupFight({ types: 'tentacle', lash: false, bubbles: false }); },
  play() {
    const { run } = G(), was = { speed: run.S.moveSpeed, rate: run.S.fireRate, jumps: run.mods.extraJumps };
    give('bloodyFangs'); run.health = run.S.health;
    step(1);
    const h0 = run.health, shield0 = run.shield.hp;
    step(240);
    const lost = +(h0 - run.health).toFixed(2), shieldSame = shield0 > 0 && run.shield.hp === shield0;
    run.health = run.S.health * 0.26; step(240);
    const floor = +(run.health / run.S.health).toFixed(3);
    const S = run.S, ok1 = Math.abs(S.moveSpeed - was.speed * 1.25) < 1e-6 && Math.abs(S.fireRate - was.rate * 1.5) < 1e-6 && run.mods.extraJumps === was.jumps + 1;
    return ok(Math.abs(lost - 2) < 0.05 && floor === 0.25 && shieldSame && ok1, { lost, floor, shieldSame, speed: S.moveSpeed, rate: S.fireRate, jumps: run.mods.extraJumps, was });
  },
});
story('treasures/pocket-vacuum', {
  about: 'on-attack every= + whirl dmg= (Pocket Vacuum): every 10th attack sets off a tornado at the nearest enemy (8th at level 2, 6th at level 3). It sucks two bugs 25 cm apart into a huddle (under 10 cm) within 2 s, hits what is in it for 50% Attack damage a second, an Elite too, which it doesn\'t pull, keeps to 3 at once and is gone after 4 s. With only an Elite about, it rises there.',
  setup() { setupFight({ lash: false, bubbles: false }); give('pocketVacuum'); },
  play() {
    const { run, enemies } = G(), Gd = run.gadgets, log = record('damage_taken'), got = [], pulled = record('knockback');
    const lone = enemies.addProxy({ position: near(0, -0.3), r: 0.03, damage: (n) => got.push(n) }), attack = (n) => { for (let i = 0; i < n; i++) run.attacked(); return Gd.whirls?.length || 0; };
    const none = attack(9), one = attack(1); step(62); const alone = got.length; Gd.whirls.length = 0; log.length = 0;
    const a = roachAt(0, -0.2), b = roachAt(0.25, -0.2);
    const capped = attack(50); Gd.whirls.length = 1;
    const d0 = b.pos.distanceTo(a.pos);
    step(120);
    const d1 = b.pos.distanceTo(a.pos), mine = dmgBy(log, 'whirl').filter((d) => d.targetId === a.id), rate = mine.reduce((n, d) => n + d.amount, 0) / run.S.bubbleDamage / 2;
    step(130);
    const gone = Gd.whirls.length === 0, levels = [];
    for (let k = 0; k < 2; k++) { give('pocketVacuum'); run.growCount.attack = 0; let n = 0; while (!attack(1) && n < 20) n++; levels.push(n + 1); Gd.whirls.length = 0; }
    return ok(none === 0 && one === 1 && alone >= 1 && capped === 3 && d1 < 0.1 && Math.abs(rate - 0.5) < 0.13 && gone && !pulled.some((k) => k.targetId === lone.id) && levels.join() === '8,6',
      { none, one, alone, capped, d0, d1, rate, gone, levels });
  },
});
story('treasures/on-attack', {
  about: 'on-attack counts once per attack for every jelly type: Normal\'s volley of bubbles, an Element shot (Fire) and a round of tentacle stings each count, a Tentacle round of 3 stings only once.',
  setup() {},
  play() {
    const counts = {};
    for (const type of ['normal', 'fire', 'tentacle']) {
      setupFight({ types: type });
      const { run } = G(), calls = spy(run, 'attacked'), strikes = spy(run.lash, 'strike');
      for (let i = 0; i < 3; i++) roachAt(0.05 + i * 0.02, -0.04);
      step(150);
      counts[type] = { attacks: calls.length, stings: strikes.length };
    }
    const T = counts.tentacle;
    return ok(counts.normal.attacks >= 2 && counts.fire.attacks >= 2 && T.attacks >= 2 && T.stings >= T.attacks * 2, counts);
  },
});
story('treasures/heal-on-crit', {
  about: 'heal-on-crit (Juice Box): each Crit gives back +1 Health at level 1, and 1.75 at level 4 (+0.25 a level).',
  setup() { setupFight({ lash: false }); give('juiceBox'); G().run.stats.bubbles = 1; roachAt(0, -0.12); },
  play() {
    const { run, enemies } = G(), e = enemies.list[0], home = e.pos.clone(), log = record('damage_taken'), real = Math.random;
    e.hp = e.maxHp = 1000;
    let h1, h2;
    try {
      Math.random = () => 0.01;
      run.health = 10;
      step(120, () => { e.pos.copy(home); return dmgBy(log, 'bubble').length > 0; });
      h1 = run.health;
      for (let i = 0; i < 3; i++) give('juiceBox');
      run.health = 10;
      const n1 = dmgBy(log, 'bubble').length;
      step(120, () => { e.pos.copy(home); return dmgBy(log, 'bubble').length > n1; });
      h2 = run.health;
    } finally { Math.random = real; }
    return ok(Math.abs(h1 - 11) < 1e-6 && Math.abs(h2 - 11.75) < 1e-6, { h1, h2 });
  },
});
story('treasures/xp-fraction-carries', {
  about: 'XP fractions carry between kills: ten Cockroaches (1 XP) give 10 XP, and 12 XP with a Lucky Penny (x1.2) instead of rounding to 10; a bug worth 0 XP drops nothing.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run, xpDrops } = G();
    const paid = (n, xp = 1) => {
      const log = spy(xpDrops, 'drop'); run.xpFrac = 0;
      for (let i = 0; i < n; i++) { juice.combo = 0; bus.emit('enemy_killed', { type: 'roach', pos: near(0.05, 0, 0.02), floor: G().player.position.y, r: 0.02, xp }); }
      return log.reduce((t, a) => t + a[2], 0);
    };
    const plain = paid(10);
    give('coin');
    const penny = paid(10), none = paid(10, 0);
    return ok(plain === 10 && penny === 12 && none === 0, { plain, penny, none });
  },
});
story('treasures/run-log-healing', {
  about: 'The run log counts Health by source: a hurt jelly logs healed, a full one logs overheal, and a dodged hit, a Thimble and the Shield log the damage that never landed.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run } = G(), real = Math.random;
    run.healed = {}; run.overheal = {}; run.prevented = {};
    run.health = run.S.health; run.heal(2, true, false, 'regen');
    const full = { healed: run.healed.regen || 0, overheal: run.overheal.regen || 0 };
    run.health = run.S.health - 1; run.heal(2, true, false, 'regen');
    const hurt = { healed: run.healed.regen, overheal: run.overheal.regen };
    run.stats.dodge = 100; run.S.dodge = 100; run.iFrames = 0;
    try { Math.random = () => 0; run.hit(1.5); } finally { Math.random = real; }
    return ok(full.healed === 0 && full.overheal === 2 && Math.abs(hurt.healed - 1) < 1e-6 && Math.abs(hurt.overheal - 3) < 1e-6 && Math.abs((run.prevented.dodge || 0) - 1.5) < 1e-6, { full, hurt, prevented: run.prevented });
  },
});
story('treasures/crit-damage', {
  about: 'crit-damage (Laser Pointer): offered with no other Crit source, it gives 10% Crit chance of its own and +100% Crit damage (3x, not 2x); Nail Clipper\'s 10% adds to it.',
  setup() { setupFight({ lash: false }); G().run.stats.bubbles = 1; roachAt(0, -0.12); },
  play() {
    const { run, enemies } = G(), e = enemies.list[0], home = e.pos.clone(), LP = CONTENT.treasures.find((t) => t.id === 'laserPointer');
    const alone = run.takeable(LP);
    give('laserPointer');
    const chance = +run.mods.hits.bubbles.crit?.chance.toFixed(4);
    const pop = run.S.bubbleDamage, log = record('damage_taken'), real = Math.random;
    let hit;
    try {
      Math.random = () => 0.01;
      step(120, () => { e.pos.copy(home); return dmgBy(log, 'bubble').length > 0; });
      hit = dmgBy(log, 'bubble')[0];
    } finally { Math.random = real; }
    give('nailClipper');
    const both = +run.mods.hits.bubbles.crit?.chance.toFixed(4);
    return ok(alone && chance === 0.1 && both === 0.2 && !!hit?.feedback?.crit && Math.abs(hit.amount - pop * 3) < 1e-6, { alone, chance, both, crit: hit?.feedback?.crit, amount: hit?.amount, want: pop * 3 });
  },
});
story('treasures/regen-mult', {
  about: 'regen-mult (Humidifier): doubles S.regen, doubles active healing (run.heal(2) -> +4), passive regen over 1 s heals 2 (not 4), and halves Shield refill time.',
  setup() { setupFight({ lash: false, bubbles: false }); },
  play() {
    const { run } = G();
    run.stats.regen = 1; run.stats.shield = 10; step(1);
    const regenBefore = run.S.regen, fillBefore = run.shield.fill;
    give('humidifier'); step(1);
    const regenAfter = run.S.regen, fillAfter = run.shield.fill;
    run.health = 10; run.heal(2); const afterHeal = run.health;
    run.health = 10; step(60); const passive = +(run.health - 10).toFixed(3);
    return ok(
      Math.abs(regenAfter - regenBefore * 2) < 1e-6
      && Math.abs(fillAfter - fillBefore / 2) < 1e-6
      && Math.abs(afterHeal - 14) < 1e-6
      && Math.abs(passive - 2) < 0.05,
      { regenBefore, regenAfter, fillBefore, fillAfter, afterHeal, passive },
    );
  },
});
story('treasures/espresso-cup-and-lucky-seven', {
  about: 'Espresso Cup (stack-buff "crit" with extra-stacks) caps at +45% Fire rate (3 stacks) at level 1 and +75% (5 stacks) at level 2; Lucky Seven (a Legendary) raises all 6 stats.',
  setup() { setupFight({ lash: false, bubbles: false }); },
  play() {
    const { run } = G(), base = run.stats.fireRate, rate = () => run.S.fireRate / base;
    give('espressoCup');
    for (let i = 0; i < 5; i++) run.buff('crit');
    const oneCopy = rate();
    give('espressoCup');
    for (let i = 0; i < 6; i++) run.buff('crit');
    const twoCopies = rate();
    setupFight({ lash: false, bubbles: false });
    const r2 = G().run;
    const before = { health: r2.S.health, fireRate: r2.S.fireRate, moveSpeed: r2.S.moveSpeed, dodge: r2.S.dodge, range: r2.S.range, crit: r2.mods.hits.bubbles.crit?.chance || 0 };
    give('luckySeven');
    const after = { health: r2.S.health, fireRate: r2.S.fireRate, moveSpeed: r2.S.moveSpeed, dodge: r2.S.dodge, range: r2.S.range, crit: r2.mods.hits.bubbles.crit?.chance || 0 };
    const sevenOk = Math.abs(after.health - (before.health + 7)) < 1e-6
      && Math.abs(after.fireRate - before.fireRate * 1.07) < 1e-6
      && Math.abs(after.moveSpeed - before.moveSpeed * 1.07) < 1e-6
      && Math.abs(after.dodge - 6) < 1e-6
      && Math.abs(after.range - before.range * 1.07) < 1e-6
      && Math.abs(after.crit - 0.07) < 1e-6 && CONTENT.treasures.find((t) => t.id === 'luckySeven').levels.length === 1;
    return ok(Math.abs(oneCopy - 1.45) < 1e-6 && Math.abs(twoCopies - 1.75) < 1e-6 && sevenOk, { oneCopy, twoCopies, before, after });
  },
});
story('treasures/close-damage', {
  about: 'close-damage (Reading Glasses): hits on bugs within 14 cm deal +30% damage per level; bugs farther away take normal damage.',
  setup() {
    setupFight({ lash: false, bubbles: false });
    give('readingGlasses');
    spawn('mantis', near(0.10, 0), { still: true });
    spawn('mantis', near(0.22, 0), { still: true });
  },
  play() {
    step(1);
    const [closeBug, farBug] = G().enemies.list;
    closeBug.hp = closeBug.maxHp = farBug.hp = farBug.maxHp = 1000;
    const hit = (e) => { const hp0 = e.hp; bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'story' }); return +(hp0 - e.hp).toFixed(6); };
    const close1 = hit(closeBug), far1 = hit(farBug);
    give('readingGlasses');
    step(1);
    const close2 = hit(closeBug), far2 = hit(farBug);
    return ok(close1 === 13 && far1 === 10 && close2 === 16 && far2 === 10, { close1, far1, close2, far2 });
  },
});
story('treasures/bleed-on-hit', {
  about: 'bleed-on-hit (Letter Opener): bubble hits on Normal jelly apply Bleed stacks capped at 5 (never 6), dealing 100% Attack damage a second per stack for 5 s; the chance is 1 in 10, 8, 6 and 4 by level.',
  setup() { setupFight({ lash: false }); give('letterOpener'); G().run.stats.bubbles = 1; roachAt(0, -0.12); },
  play() {
    const { run, enemies } = G(), e = enemies.list[0], home = e.pos.clone(), pop = run.S.bubbleDamage;
    e.hp = e.maxHp = 1000;
    const log = record('damage_taken'), real = Math.random;
    let firstStacks = 0, stackHistory = [], capped = 0, bleedTotal = 0, afterExpire = -1;
    try {
      Math.random = () => 0.01;
      // 1) Real bubble hit on Normal jelly applies 1 Bleed stack, then let it tick out over 5 s
      step(120, () => { e.pos.copy(home); return dmgBy(log, 'bubble').length > 0; });
      firstStacks = enemies.statuses.bleeding(e);
      // Move bug out of bubble range so only the 1 Bleed stack ticks for 5 s
      e.pos.copy(near(0, -1.5));
      step(310, () => { e.pos.copy(near(0, -1.5)); return false; });
      bleedTotal = dmgBy(log, 'venom').reduce((s, d) => s + d.amount, 0);
      afterExpire = enemies.statuses.bleeding(e);
      // 2) Verify stacking increments up to 5 and caps at 5 (never 6)
      for (let i = 0; i < 6; i++) {
        bus.emit('damage_taken', { targetId: e.id, amount: 1, source: 'bubble' });
        stackHistory.push(enemies.statuses.bleeding(e));
      }
      capped = enemies.statuses.bleeding(e);
    } finally { Math.random = real; }
    const expected = 5 * pop, odds = CONTENT.treasures.find((t) => t.id === 'letterOpener').levelText.map((t) => t.match(/1 in (\d+)/)[1]).join();
    return ok(
      firstStacks === 1 && odds === '10,8,6,4'
      && afterExpire === 0
      && bleedTotal >= expected * 0.9 && bleedTotal <= expected * 1.05
      && stackHistory.join(',') === '1,2,3,4,5,5'
      && capped === 5,
      { firstStacks, bleedTotal: +bleedTotal.toFixed(4), expected: +expected.toFixed(4), afterExpire, stackHistory, capped },
    );
  },
});
story('treasures/far-damage', {
  about: 'far-damage (Toy Telescope): hits on enemies more than 20 cm away deal +40% damage per level, up to 3 levels; closer ones take normal damage.',
  setup() {
    setupFight({ lash: false, bubbles: false });
    give('telescope');
    spawn('mantis', near(0.12, 0), { still: true });
    spawn('mantis', near(0.30, 0), { still: true });
  },
  play() {
    step(1);
    const [nearBug, farBug] = G().enemies.list;
    nearBug.hp = nearBug.maxHp = farBug.hp = farBug.maxHp = 1000;
    const hit = (e) => { const hp0 = e.hp; G().enemies._bonusAt = 0; bus.emit('damage_taken', { targetId: e.id, amount: 10, source: 'story' }); return +(hp0 - e.hp).toFixed(6); };
    const far1 = hit(farBug), near1 = hit(nearBug);
    give('telescope'); give('telescope');
    step(1);
    const far3 = hit(farBug), near3 = hit(nearBug);
    const T = CONTENT.treasures.find((t) => t.id === 'telescope');
    return ok(far1 === 14 && near1 === 10 && far3 === 22 && near3 === 10 && T.levels.length === 3 && T.rarity === 'common', { far1, near1, far3, near3, levels: T.levels.length });
  },
});
story('treasures/first-treasure-bonus', {
  about: 'first-treasure-bonus (Store Coupon): first Treasure opened each act chains a second pick, second Treasure does not, resets on new act, persists via progress/resumeAct, and resumes cleanly if pool is exhausted.',
  setup() { setupFight({ lash: false, bubbles: false }); give('storeCoupon'); },
  play() {
    const { run } = G(), offers = [], realOffer = run.offer.bind(run), realResume = run.resume.bind(run), realRoll = run.rollChest.bind(run);
    let resumed = 0;
    const cdBefore = run.cooldowns().storeCoupon;
    let cdAfter, count1, count2, countNewAct, savedOpened, restoredOpened;
    try {
      run.offer = (title, sub, left, then) => { offers.push(title); if (then) then(); };
      run.resume = () => { resumed++; };
      // 1st Treasure of the act -> chains a 2nd pick
      run.pickTreasure();
      count1 = offers.length;
      cdAfter = run.cooldowns().storeCoupon;
      // 2nd Treasure of the act -> only 1 pick
      run.pickTreasure();
      count2 = offers.length;
      // Persist and restore mid-act progress
      const prog = run.progress();
      savedOpened = prog.actTreasuresOpened;
      run.actTreasuresOpened = 0;
      run.resumeAct(prog);
      restoredOpened = run.actTreasuresOpened;
      // New act resets actTreasuresOpened -> chains again
      run.actTreasuresOpened = 0;
      run.pickTreasure();
      countNewAct = offers.length;
      // Exhausted pool on a chained bonus pick calls resume()
      run.rollChest = () => [];
      run.pickTreasure('Store Coupon!', 'Choose an extra treasure.', 'room', 0);
    } finally {
      run.offer = realOffer;
      run.resume = realResume;
      run.rollChest = realRoll;
    }
    return ok(
      cdBefore?.left === 0 && cdBefore?.spent === false
      && cdAfter?.left === 1 && cdAfter?.spent === true
      && count1 === 2
      && count2 === 3
      && savedOpened === 2 && restoredOpened === 2
      && countNewAct === 5
      && resumed === 1,
      { cdBefore, cdAfter, count1, count2, savedOpened, restoredOpened, countNewAct, resumed, offers },
    );
  },
});
story('treasures/elite-jump', {
  about: 'elite-jump and stack-buff "elite-kill" (Gold Medal): defeating an Elite grants +35% Move speed, +35% Fire rate (+70% at level 2) and +1 mid-air jump (still +1 at level 2) for 30 s, then all three expire.',
  setup() { setupFight({ lash: false, bubbles: false }); give('goldMedal'); },
  play() {
    const { run } = G(), baseSpeed = run.S.moveSpeed, baseRate = run.S.fireRate;
    const fakeElite = () => ({ kind: 'controller', name: 'Controller', spec: { kind: 'controller', area: 'couch' }, base: near(0, -0.3), r: 0.04 });
    run.eliteDefeated(fakeElite());
    const speed1 = run.S.moveSpeed / baseSpeed, rate1 = run.S.fireRate / baseRate, jumpT1 = run.eliteJumpT, jumps1 = run.mods.eliteJump?.jumps;
    give('goldMedal');
    run.eliteDefeated(fakeElite());
    const speed2 = run.S.moveSpeed / baseSpeed, rate2 = run.S.fireRate / baseRate, jumps2 = run.mods.eliteJump?.jumps;
    step(60 * 31);
    const speedAfter = run.S.moveSpeed / baseSpeed, rateAfter = run.S.fireRate / baseRate, jumpTAfter = run.eliteJumpT;
    return ok(
      Math.abs(speed1 - 1.35) < 1e-6 && Math.abs(rate1 - 1.35) < 1e-6 && jumpT1 > 29 && jumps1 === 1
      && Math.abs(speed2 - 1.7) < 1e-6 && Math.abs(rate2 - 1.7) < 1e-6 && jumps2 === 1
      && Math.abs(speedAfter - 1) < 1e-6 && Math.abs(rateAfter - 1) < 1e-6 && jumpTAfter === 0,
      { speed1, rate1, jumpT1, jumps1, speed2, rate2, jumps2, speedAfter, rateAfter, jumpTAfter },
    );
  },
});
story('treasures/still-heal', {
  about: 'still-heal (Damp Sponge): standing still for 2 s opens a floor zone healing 1 Health a second (2 at level 2), whatever your max Health, and Pot Lid skips offering it.',
  setup() { setupFight({ lash: false, bubbles: false }); give('dampSponge'); },
  play() {
    const { run } = G(), half = run.S.health * 0.5;
    run.health = half;
    step(90);   // 1.5 s standing still: not yet
    const early = run.gadgets.healZone.visible || run.health !== half;
    step(90);   // 3 s in all: 1 s of healing
    const open = run.gadgets.healZone.visible, healed1 = run.health - half;
    give('dampSponge');
    run.health = half;
    step(60);
    const healed2 = run.health - half;
    give('potLid');
    const skipped = !run.takeable(CONTENT.treasures.find((t) => t.id === 'dampSponge'));
    return ok(!early && open && Math.abs(healed1 - 1) < 0.1 && Math.abs(healed2 - 2) < 0.1 && skipped, { early, open, healed1, healed2, skipped });
  },
});
story('treasures/bomb-on-hit', {
  about: 'bomb-on-hit (Pop Rocks): bubble hit sticks a bomb to the bug that detonates after 1.5 s for 300% Attack damage to target and bugs close by; the 20th hit sticks it, not the 19th (if that hit kills, the next enemy hit gets it), and level 2 needs 15.',
  setup() { setupFight({ lash: false }); give('popRocks'); G().run.stats.bubbles = 1; roachAt(0, -0.12); roachAt(0.05, -0.12); },
  play() {
    const { run, enemies } = G(), [e0, e1] = enemies.list, pop = run.S.bubbleDamage;
    const h0 = e0.pos.clone(), h1 = e1.pos.clone();
    const p0 = near(0, -1.2), p1 = near(0.05, -1.2);
    e0.hp = e0.maxHp = 1000; e1.hp = e1.maxHp = 1000;
    const every1 = run.mods.bombOnHit.every; run.growCount.bomb = every1 - 2;   // the next hit is the 19th
    bus.emit('damage_taken', { targetId: e0.id, amount: 1, source: 'bubble' });
    const nineteenth = run.gadgets.stickyBombs.length;
    const log = record('damage_taken'), real = Math.random;
    let attached = 0, afterCount = -1;
    try {
      Math.random = () => 0;
      step(120, () => { e0.pos.copy(h0); e1.pos.copy(h1); return dmgBy(log, 'bubble').length > 0; });
      attached = run.gadgets.stickyBombs.length;
      // Move both bugs out of bubble range together so only the attached bomb detonates
      step(105, () => { e0.pos.copy(p0); e1.pos.copy(p1); return false; });
      afterCount = run.gadgets.stickyBombs.length;
    } finally { Math.random = real; }
    const bombHits = dmgBy(log, 'bomb-treasure');
    const hitIds = new Set(bombHits.map((d) => d.targetId));
    const expected = 3 * pop;
    const dmgOk = bombHits.length >= 2 && bombHits.every((d) => Math.abs(d.amount - expected) < 1e-6);
    // the 20th hit kills: the bomb waits for the next enemy hit
    e1.hp = 1; run.growCount.bomb = every1 - 1;
    bus.emit('damage_taken', { targetId: e1.id, amount: 5, source: 'bubble' });
    const none = e1.dead && run.gadgets.stickyBombs.length === 0;
    bus.emit('damage_taken', { targetId: e0.id, amount: 1, source: 'bubble' });
    const waited = none && run.gadgets.stickyBombs.length === 1;
    give('popRocks');
    const every2 = run.mods.bombOnHit.every;
    return ok(
      every1 === 20 && every2 === 15 && nineteenth === 0
      && attached === 1
      && afterCount === 0
      && hitIds.has(e0.id) && hitIds.has(e1.id)
      && dmgOk && waited,
      { waited, every1, every2, nineteenth, attached, afterCount, bombHits: bombHits.length, expected: +expected.toFixed(4) },
    );
  },
});
story('treasures/missile-on-hit', {
  about: 'missile-on-hit (Toy Rocket): bubble hit launches a homing rocket that steers to the bug and deals 250% Attack damage; every 10th hit fires one, every 8th at level 2.',
  setup() { setupFight({ lash: false }); give('toyRocket'); G().run.stats.bubbles = 1; roachAt(0, -0.14); },
  play() {
    const { run, enemies } = G(), e = enemies.list[0], pop = run.S.bubbleDamage;
    const home = e.pos.clone(), park = near(0.16, -0.38);
    e.hp = e.maxHp = 1000;
    const every1 = run.mods.missileOnHit.every; run.growCount.missile = every1 - 1;   // the next hit is the 10th
    const log = record('damage_taken'), real = Math.random;
    let spawned = 0, afterCount = -1;
    try {
      Math.random = () => 0;
      step(120, () => { e.pos.copy(home); return dmgBy(log, 'bubble').length > 0; });
      spawned = run.gadgets.rockets.length;
      // Park bug off-axis out of bubble range so the rocket must home to hit it
      step(150, () => { e.pos.copy(park); return dmgBy(log, 'missile-treasure').length > 0; });
      afterCount = run.gadgets.rockets.length;
    } finally { Math.random = real; }
    const hits = dmgBy(log, 'missile-treasure');
    const expected = 2.5 * pop;
    give('toyRocket');
    const every2 = run.mods.missileOnHit.every;
    return ok(
      every1 === 10 && every2 === 8
      && spawned >= 1
      && afterCount === 0
      && hits.length >= 1
      && hits[0].targetId === e.id
      && Math.abs(hits[0].amount - expected) < 1e-6,
      { every1, every2, spawned, afterCount, hits: hits.length, amount: hits[0]?.amount, expected: +expected.toFixed(4) },
    );
  },
});
story('treasures/cooldown-scale', {
  about: 'cooldown-scale (Pocket Watch): scales timed Treasure periods and reactive cooldowns by 0.75x (Guitar Pick fires every 3.75 s instead of 5 s, Rubber Duck resets in 3.0 s instead of 4.0 s) and keeps HUD cooldowns() normalized in [0, 1].',
  setup() {
    setupFight({ hurt: true, lash: false, bubbles: false });
    give('guitarPick');
    give('rubberDuck');
    give('pocketWatch');
    roachAt(0, -0.10);
  },
  play() {
    const { run, enemies } = G(), e = enemies.list[0], home = e.pos.clone();
    e.hp = e.maxHp = 1000;
    const scale = run.mods.cooldownScale;
    const cdInit = run.cooldowns();
    const initNorm = Object.values(cdInit).every((c) => c.left >= 0 && c.left <= 1);
    const log = record('damage_taken');
    // Wait for Guitar Pick's first chord (~5 * 0.6 * 0.75 = 2.25 s)
    let t1 = -1, t2 = -1;
    step(200, () => {
      e.pos.copy(home);
      if (dmgBy(log, 'ring').length >= 1) { t1 = run.t; return true; }
      return false;
    });
    // Wait for Guitar Pick's second chord (~3.75 s later, well before 5.0 s)
    step(260, () => {
      e.pos.copy(home);
      if (dmgBy(log, 'ring').length >= 2) { t2 = run.t; return true; }
      return false;
    });
    const period = +(t2 - t1).toFixed(3);
    // Trigger Rubber Duck (4 s base -> 3.0 s scaled cooldown)
    run.iFrames = 0;
    bus.emit('damage_taken', { targetId: PLAYER, amount: 1, source: 'story' });
    const duckCdAt = run.squeakCd[0], duckWait = +(duckCdAt - run.t).toFixed(3);
    const cdMid = run.cooldowns();
    const midNorm = Object.values(cdMid).every((c) => c.left >= 0 && c.left <= 1) && cdMid.rubberDuck?.left > 0.9;
    // Step 3.05 s (183 frames): Rubber Duck cooldown should now be expired (< 4.0 s)
    step(183, () => { e.pos.copy(home); return false; });
    const duckReadyAt3s = run.t >= duckCdAt;
    const cdAfter = run.cooldowns();
    const afterNorm = Object.values(cdAfter).every((c) => c.left >= 0 && c.left <= 1) && cdAfter.rubberDuck?.left === 0;
    return ok(
      Math.abs(scale - 0.75) < 1e-6
      && initNorm && midNorm && afterNorm
      && t1 > 0 && t2 > t1
      && Math.abs(period - 3.75) < 0.1
      && Math.abs(duckWait - 3.0) < 0.05
      && duckReadyAt3s,
      { scale, initNorm, midNorm, afterNorm, t1: +t1.toFixed(3), t2: +t2.toFixed(3), period, duckWait, duckReadyAt3s },
    );
  },
});
story('treasures/room-ping', {
  about: 'A Treasure turning up in the room plays its shimmer; while it waits it pings about every 5 s, quicker as it nears fading (never faster than 0.7 s), and its minimap mark carries how near it is to fading (0 to 1). One that waits for good never pings and has no breathing mark.',
  setup() { fresh({ treasures: false, elites: false, bubbles: false, lash: false }); },
  play() {
    const { run } = G(), stay = run.stage.treasures.stay, far = new THREE.Vector3(50, 50, 50);
    run.roomTreasures.forEach((t) => t.hide());
    const appear = spy(sfx, 'treasureAppear'), ping = spy(sfx, 'treasurePing');
    const chest = run.placeTreasure({ at: [3.2, 0, 3.0], y: 0, label: 'test' }, stay);
    const shimmer = appear.length === 1;
    const times = []; let t = 0, mid = null;
    while (chest.active && t < stay + 1) {
      const n = ping.length; chest.update(0.05, t, far); t += 0.05;
      if (ping.length > n) times.push(+t.toFixed(2));
      if (mid === null && t >= stay / 2) mid = run.markers().find((m) => m.kind === 'treasure')?.u;
    }
    const gaps = times.slice(1).map((x, i) => +(x - times[i]).toFixed(2));
    const firstGap = gaps[0], lastGap = gaps[gaps.length - 1];
    const quickens = gaps.every((g, i) => !i || g <= gaps[i - 1] + 0.06);
    // one that waits for good: no pings, no breathing mark
    const still = run.placeTreasure({ at: [3.5, 0, 1.8], y: 0, label: 'test' }, Infinity);
    const before = ping.length; for (let i = 0; i < 400; i++) still.update(0.05, i * 0.05, far);
    const quiet = ping.length === before, flat = run.markers().find((m) => m.kind === 'treasure' && m.x === still.pos.x)?.u === -1;
    return ok(shimmer && firstGap > 4 && firstGap < 5.2 && lastGap < 1.5 && lastGap >= 0.6 && quickens && mid > 0.4 && mid < 0.6 && quiet && flat, { shimmer, times, firstGap, lastGap, quickens, mid, quiet, flat });
  },
});
