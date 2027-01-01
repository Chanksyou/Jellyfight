// Stories: evolution words. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { bus, PLAYER } from '../events.js';
import { newMods, TREASURE_WORDS, TIMED_WORDS } from '../words.js';
import { CONTENT, isRemoved, compileTreasures } from '../content.js';
import { balanceGroups, applyBalance, toggleRemoved, resetBalance } from '../balance-editor.js';
import { BASE_STATS, xpToNext, rollCards } from '../stats.js';
import { parse } from '../kdl.js';
import { drawScale } from '../character.js';
import { G, STORIES, dmgBy, evolve, fresh, give, near, ok, record, restore, roachAt, setupFight, spawn, step, story, stub } from './kit.js';

// --- evolutions (content/evolutions.kdl): one story per word they brought
story('treasures/venom', {
  about: 'venom (Stinging Nettle, the Tentacle jelly\'s upgrade): each tentacle sting adds a Bleed stack (up to 5) that bleeds 25% of your Tentacle damage a second per stack.',
  setup() { setupFight({ types: 'tentacle', bubbles: false }); G().run.upgrades.push('stingingNettle'); roachAt(0.09, 0); },
  play() {
    const { run } = G(), e = G().enemies.list[0], log = record('damage_taken');
    step(60 * 6);
    const venom = dmgBy(log, 'venom'), stacks = run.lash.venom.get(e)?.stacks;
    return ok(venom.length > 5 && stacks === 5 && run.mods.hits.tentacles.venom?.dps === 0.25, { ticks: venom.length, stacks });
  },
});
story('treasures/polyps', {
  about: 'polyps (Man o\' War): two polyps circle the jelly and each blows a bubble with yours, at 30% damage; max Health is 15% lower.',
  setup() { setupFight({ lash: false }); evolve('manOWar'); G().run.stats.bubbles = 1; roachAt(0, -0.15); },
  play() {
    const { run } = G(), B = run.bubbles;
    let blown = 0; const orig = B.blow.bind(B); stub(B, 'blow', (...a) => { blown++; return orig(...a); });
    B.timer = 1; step(1);
    restore();                                                   // (stops records too: record after)
    const log = record('damage_taken');
    step(60 * 3, () => dmgBy(log, 'bubble').length >= 3);
    const hits = dmgBy(log, 'bubble').map((d) => +d.amount.toFixed(2)), full = run.S.bubbleDamage;
    return ok(blown === 3 && hits.some((h) => Math.abs(h - full * 0.3) < 0.01) && Math.abs(run.S.health - BASE_STATS.health * 0.85) < 1e-9 && run.adorn.pieces.polyps?.group.visible, { blown, hits, health: run.S.health });
  },
});
story('treasures/rebirth', {
  about: 'rebirth (Immortal Jelly): a killing blow makes you a polyp instead: you can\'t be hurt or attack for 5 s, then bloom back with full Health. Once an act: the next killing blow is the end.',
  setup() { setupFight({ hurt: true }); evolve('immortal'); },
  play() {
    const { run } = G(), hit = (n) => { run.iFrames = 0; bus.emit('damage_taken', { targetId: PLAYER, amount: n, source: 'story' }); };
    hit(999);
    const polyp = run.polypT > 0 && run.phase !== 'dead' && Math.abs(run.player.avatar.root.scale.x - 0.45 * drawScale()) < 1e-6;
    hit(999);                                                    // can't be hurt as a polyp
    const safe = run.phase !== 'dead';
    step(60 * 5 + 10);
    const bloomed = run.polypT === 0 && run.health === run.S.health && Math.abs(run.player.avatar.root.scale.x - drawScale()) < 1e-6;
    step(90); hit(999);
    return ok(polyp && safe && bloomed && run.phase === 'dead', { polyp, safe, bloomed, phase: run.phase });
  },
});
story('treasures/no-regen', {
  about: 'no-regen revived=#true (Immortal Jelly): Health regen works as usual until rebirth first saves you; from then on it does nothing, even from a card.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); evolve('immortal'); G().run.stats.regen = 1; G().run.health = 5; },
  play() {
    const { run } = G();
    step(120);
    const before = run.health;                                   // still regenerating before any revive
    run.iFrames = 0; bus.emit('damage_taken', { targetId: PLAYER, amount: 999, source: 'story' });
    step(60 * 5 + 10);                                           // a polyp, then bloom
    run.health = 5; step(120);
    return ok(before > 5 && run.reborn && run.S.regen === 0 && run.health === 5, { before, reborn: run.reborn, regen: run.S.regen, health: run.health });
  },
});
story('treasures/dash', {
  about: 'every + dash (Moon Jelly): every 2 s the jelly surges (+120% Move speed for 0.35 s); a bug it surges through is stung once and shoved aside, one farther off isn\'t, and no ring goes off round it.',
  setup() { setupFight({ bubbles: false, lash: false }); evolve('moonJelly'); roachAt(0.03, 0); roachAt(0.3, 0.3); },
  play() {
    const { run, enemies } = G(), [near, far] = enemies.list, log = record('damage_taken'), at = near.pos.clone();
    let surge = 0;
    step(60 * 3, () => { if (run.dashT > 0) surge = Math.max(surge, run.S.moveSpeed); return run.dashT === 0 && surge > 0; });
    const stung = dmgBy(log, 'surge');
    return ok(stung.length === 1 && stung[0].targetId === near.id && near.pos.distanceTo(at) > 0.01 && !dmgBy(log, 'ring').length && Math.abs(surge - BASE_STATS.moveSpeed * 2.2) < 1e-6,
      { stung: stung.map((d) => d.targetId), far: far.id, moved: near.pos.distanceTo(at), surge });
  },
});
story('treasures/touch-sting', {
  about: 'touch-sting (Lion\'s Mane): bugs touching the jelly are stung four times a second; ones a little farther off aren\'t. +60% max Health.',
  setup() { setupFight({ bubbles: false, lash: false }); evolve('lionsMane'); roachAt(0.035, 0); roachAt(0.15, 0); },
  play() {
    const { run, enemies } = G(), [close, far] = enemies.list, log = record('damage_taken');
    step(61);
    const stings = dmgBy(log, 'touch');
    return ok(stings.length === 4 && stings.every((d) => d.targetId === close.id) && Math.abs(run.S.health - BASE_STATS.health * 1.6) < 1e-9, { stings: stings.map((d) => (d.targetId === far.id ? 'far' : 'close')), health: run.S.health });
  },
});
story('treasures/while-rooted', {
  about: 'while "rooted" (Upside-down Jelly): standing still for a second adds 80% Fire rate, 1 Health a second and 1 pierce; moving takes them away. Fronds grow on the floor while rooted.',
  setup() { setupFight({ lash: false }); evolve('upsideDown'); },
  play() {
    const { run, player } = G(), b = run.stats;
    step(30);
    const early = run.S.fireRate;
    step(60);
    const rooted = [run.S.fireRate, run.S.regen, run.S.pierce];
    const fronds = run.adorn.pieces.fronds?.group.visible;
    run.stillT = 0; player.speed = 0.1;                          // it moves
    const moving = run.S.fireRate;
    const near = (a, c) => Math.abs(a - c) < 1e-6;
    return ok(near(early, b.fireRate) && near(rooted[0], b.fireRate + BASE_STATS.fireRate * 0.8) && near(rooted[1], b.regen + 1) && rooted[2] === 1 && near(moving, b.fireRate) && fronds,
      { early, rooted, moving, fronds });
  },
});
story('treasures/adorn', {
  about: 'adorn: an evolution adds its piece on top of the jelly, and the player\'s own model is untouched (same meshes before and after).',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run, player } = G(), count = () => { let n = 0; player.avatar.root.traverse(() => n++); return n; };
    const before = count(), avatar = player.avatar;
    evolve('lionsMane'); step(2);
    const mane = run.adorn.pieces.mane?.group.visible;
    return ok(mane && player.avatar === avatar && count() === before, { mane, sameAvatar: player.avatar === avatar, before, after: count() });
  },
});
story('evolutions/one-of-each-and-carried', {
  about: 'The metamorphosis offers 3 evolutions you don\'t have yet; the one you pick goes with the run into the next act (and shows in the HUD).',
  setup() { setupFight(); },
  play() {
    const { run } = G();
    run.evolved.push('lionsMane');
    let offered = [];
    stub(run.ui, 'choose', (t, s, choices) => { offered = choices.map((c) => c.id); });
    run.metamorph();
    restore();
    const carry = run.carryOver();
    return ok(offered.length === 3 && !offered.includes('lionsMane') && carry.evolved.includes('lionsMane'), { offered, carried: carry.evolved });
  },
});
story('dev/test-kit', {
  about: 'The dev test kit: a new test run has no waves and you can\'t die; + and − add and take away Treasures, levels and evolutions; it spawns a pack to try them on; the game holds still while it\'s open.',
  setup() { fresh(); },
  play() {
    const { run } = G(), kit = window.kit, tap = (sel) => kit.el.querySelector(sel).click();
    kit.show(run, {});
    tap('[data-k="new"]');
    const calm = run.devCalm && run.devGod;
    const row = (id, k) => tap(`.row[data-id="${id}"] [data-k="${k}"]`);
    row('lemon', 'plus'); row('lemon', 'plus'); row('lemon', 'minus');
    row('bobbyPin', 'plus'); row('bobbyPin', 'plus');
    row('lionsMane', 'plus');
    const t0 = run.t; G().GAME.step(1 / 60); const held = run.t === t0;
    tap('[data-k="pack"]');
    const bugs = G().enemies.list.filter((e) => e.type === 'roach').length;
    run.health = 1; run.iFrames = 0; bus.emit('damage_taken', { targetId: PLAYER, amount: 50, source: 'story' });
    const alive = run.health >= 1 && run.phase !== 'dead';
    const got = { lemon: run.owned.count('lemon'), pin: run.owned.count('bobbyPin'), evolved: [...run.evolved] };
    kit.hide();
    return ok(calm && got.lemon === 1 && got.pin === 2 && got.evolved.join() === 'lionsMane' && held && bugs === 10 && alive, { calm, ...got, held, bugs, alive });
  },
});
story('dev/test-kit-stats', {
  about: 'The test kit\'s Stats tab gives level-up cards at the chosen tier and flat Attack damage and Fire rate, and takes them away again.',
  setup() { fresh(); },
  play() {
    const { run } = G(), kit = window.kit, tap = (sel) => kit.el.querySelector(sel).click();
    kit.show(run, {});
    tap('[data-k="new"]');
    tap('[data-f="stats"]');
    const row = (key, stat, k) => tap(`[data-stat="${stat}"][data-key="${key}"] [data-k="${k}"]`);
    const d0 = run.S.bubbleDamage, f0 = run.S.fireRate, h0 = run.S.health;
    row('flat', 'bubbleDamage', 'statPlus'); row('flat', 'fireRate', 'statPlus');
    const flat = run.S.bubbleDamage - d0 === 5 && Math.abs(run.S.fireRate - f0 - 1) < 1e-6;
    tap('[data-tier="2"]');
    row('card', 'health', 'statPlus');
    const epic = run.S.health - h0 === 7;
    row('card', 'health', 'statMinus'); row('flat', 'bubbleDamage', 'statMinus'); row('flat', 'fireRate', 'statMinus');
    const back = run.S.health === h0 && run.S.bubbleDamage === d0 && Math.abs(run.S.fireRate - f0) < 1e-6;
    row('flat', 'bubbleDamage', 'statPlus'); tap('[data-k="resetStats"]');
    const reset = run.S.bubbleDamage === d0;
    kit.hide();
    return ok(flat && epic && back && reset, { flat, epic, back, reset });
  },
});
story('dev/tools-mid-run-stop-it-counting', {
  about: 'Opening the test kit or the tuner on a run in progress makes it a dev run: it no longer goes to the run log, earns Pearls or can be submitted to the leaderboard.',
  setup() { fresh(); },
  play() {
    const { run } = G();
    const before = run.dev;
    window.kit.show(run, {}); window.kit.hide();
    const afterKit = run.dev;
    run.start();
    const fresh2 = run.dev;
    window.tuner.show(run, {}); window.tuner.hide();
    const afterTuner = run.dev;
    run.start();
    return ok(!before && afterKit && !fresh2 && afterTuner, { before, afterKit, fresh2, afterTuner });
  },
});
story('dev/balance-editor', {
  about: 'The dev balance editor: a new number for a bug, a treasure or a boss recompiles the content at once: the next bug spawns with the new Health (one already alive keeps its own), a treasure you hold applies its new numbers, a boss skill the boss is fighting with takes its new number, an elite skill takes its new number, the XP curve and a card amount change what the next level-up offers, removing an elite or a card takes it out of the run and the offers, the panel lists every bug, treasure, boss, elite and level-up with its numbers, and Reset puts the file values back and restores everything removed.',
  setup() { fresh(); },
  play() {
    const { run } = G(), S = () => run.S, groups = balanceGroups();
    const field = (kind, id, label) => groups.find((g) => g.kind === kind && g.id === id).fields.find((f) => f.label === label);
    const panel = window.tuner; panel.show(run, {});
    const rows = panel.el.querySelectorAll('.row').length;
    const described = panel.el.querySelector('.row[data-id="coffeeBean"]').textContent.includes('+15% Fire rate. On a level-up');
    panel.hide();
    const first = spawn('roach', near(0.3, 0), { still: true });
    const hp0 = first.hp, base = CONTENT.enemies.roach.hp;   // as shipped, whatever it is tuned to
    field('bug', 'roach', 'hp').set(12); applyBalance(run);
    const second = spawn('roach', near(-0.3, 0), { still: true });
    give('coffeeBean');
    const fr1 = S().fireRate;
    field('treasure', 'coffeeBean', 'stat fire-rate').set(50); applyBalance(run);
    const fr2 = S().fireRate;
    const bossDmg0 = CONTENT.bosses.vacuum.skills.charge.dmg;
    field('boss', 'vacuum', 'charge dmg').set(9); applyBalance(run);
    const bossDmg1 = CONTENT.bosses.vacuum.skills.charge.dmg;
    const mugDmg0 = CONTENT.elites.mug.skills.coffee.dmg;
    field('elite', 'mug', 'coffee dmg').set(5); applyBalance(run);
    const mugDmg1 = CONTENT.elites.mug.skills.coffee.dmg;
    const xp0 = xpToNext(8);
    field('levelup', 'xp', 'growth').set(2); applyBalance(run);
    const xp1 = xpToNext(8), first0 = xpToNext(1);
    field('levelup', 'xp', 'level 1 to 2').set(6); applyBalance(run);
    const first1 = xpToNext(1);
    const card0 = CONTENT.levelups.cards.bubbleDamage.amounts[1];
    field('levelup', 'bubbleDamage', 'rare').set(40); applyBalance(run);
    const card1 = CONTENT.levelups.cards.bubbleDamage.amounts[1];
    toggleRemoved(groups.find((g) => g.removeKey === 'elite:mug'));
    toggleRemoved(groups.find((g) => g.removeKey === 'card:health'));
    const mugRemoved = isRemoved('elite', 'mug');
    let healthOffered = false;
    for (let i = 0; i < 300 && !healthOffered; i++) healthOffered = rollCards(S(), 3).some((c) => c.stat === 'health');
    resetBalance(run);
    const third = spawn('roach', near(0, 0.3), { still: true });
    const fr3 = S().fireRate;
    const bossDmg2 = CONTENT.bosses.vacuum.skills.charge.dmg;
    const restored = !isRemoved('elite', 'mug') && !isRemoved('card', 'health')
      && CONTENT.elites.mug.skills.coffee.dmg === 3 && xpToNext(8) === xp0 && xpToNext(1) === first0 && CONTENT.levelups.cards.bubbleDamage.amounts[1] === card0;
    return ok(rows > 100 && described && hp0 === base && second.hp === 12 && first.hp === base && fr2 > fr1 && Math.abs(fr3 - fr1) < 1e-9 && third.hp === base && bossDmg0 === 4 && bossDmg1 === 9 && bossDmg2 === 4
      && mugDmg0 === 3 && mugDmg1 === 5 && xp0 === 80 && xp1 === 140 && first0 === 3 && first1 === 6 && card0 === 18 && card1 === 40 && mugRemoved && !healthOffered && restored,
      { rows, described, hp0, second: second.hp, first: first.hp, fr1, fr2, fr3, third: third.hp, bossDmg0, bossDmg1, bossDmg2, mugDmg0, mugDmg1, xp0, xp1, first0, first1, card0, card1, mugRemoved, healthOffered, restored });
  },
});
story('dev/balance-editor-groups', {
  about: 'The balance editor groups what is live: no Evolutions tab (they are Legendary Treasures, under Treasures), Jelly types holds each type\'s starting stats and its 12 Attack upgrades (Fire, Ice, Lightning, Poison, Wind, Glitter, Summoner, Prism, Plunder, Tentacle and Normal), and an upgrade number typed in changes what the Attack upgrade does at once: Fire\'s Slow Burn raises how many Burns stack.',
  setup() { fresh(); },
  play() {
    const groups = balanceGroups(), panel = window.tuner; panel.show(G().run, {});
    const chips = [...panel.el.querySelectorAll('.chips:not(.subs) button')].map((b) => b.textContent);
    const click = (sel) => panel.el.querySelector(sel).click();
    click('[data-f="jelly"]'); click('[data-s="fire"]');
    const fireRows = [...panel.el.querySelectorAll('.row')].map((r) => r.dataset.id);
    click('[data-f="treasure"]'); click('[data-s="legendary"]');
    const legendary = [...panel.el.querySelectorAll('.row')].map((r) => r.dataset.id);
    click('[data-f="all"]');
    panel.hide();
    const perType = Object.keys(CONTENT.jellies).map((id) => groups.filter((g) => g.kind === 'upgrade' && g.sub === id).length);
    const start = groups.find((g) => g.kind === 'jelly' && g.id === 'fire');
    const hit = start.fields.find((f) => f.label === 'hit'), hp = start.fields.find((f) => f.label === 'stat health');
    const burn = groups.find((g) => g.kind === 'upgrade' && g.id === 'slowBurn').fields.find((f) => f.label === 'element-up burnStacks');
    const before = CONTENT.upgrades.find((u) => u.id === 'slowBurn');
    burn.set(5); hit.set(0.7); hp.set(25); applyBalance(G().run);
    const mods = CONTENT.jellies.fire;
    const live = mods.hit === 0.7 && mods.stats.health === 25;
    resetBalance(G().run);
    return ok(!chips.includes('Evolutions') && chips.includes('Jelly types') && perType.length === 11 && perType.every((n) => n === 12)
      && fireRows.length === 13 && fireRows[0] === 'fire' && fireRows.includes('slowBurn') && legendary.includes('cinder') && !!burn && !!hit && !!hp && live
      && CONTENT.jellies.fire.hit === 0.75 && before.id === 'slowBurn',
      { chips, perType, fireRows, legendary: legendary.length, burn: !!burn, live, hit: CONTENT.jellies.fire.hit });
  },
});
story('dev/balance-editor-hints', {
  about: 'Every number of every bug, treasure, jelly type and Attack upgrade in the balance editor has a short note on what it does (from its word\'s doc, or the file\'s own key), and tapping a number in an open row shows that note in the row\'s one hint line: Cockroach chase speed says it walks at you at that many m/s.',
  setup() { fresh(); },
  play() {
    const groups = balanceGroups().filter((g) => ['bug', 'treasure', 'jelly', 'upgrade'].includes(g.kind));
    const bare = groups.flatMap((g) => g.fields.filter((f) => !f.hint).map((f) => `${g.id} ${f.label}`));
    const panel = window.tuner; panel.show(G().run, {});
    panel.el.querySelector('.row[data-id="roach"] .head').click();
    const row = panel.el.querySelector('.row[data-id="roach"]');
    const before = row.querySelector('.hint').textContent;
    const input = [...row.querySelectorAll('.fld')].find((l) => l.textContent.startsWith('chase speed')).querySelector('input');
    input.focus();
    const after = row.querySelector('.hint').textContent, bold = row.querySelector('.hint b')?.textContent;
    panel.hide();
    return ok(groups.length > 50 && !bare.length && /tap a number/i.test(before) && /walks at you at speed m\/s/i.test(after) && bold === 'speed',
      { groups: groups.length, bare: bare.slice(0, 8), before, after, bold });
  },
});
story('hud/treasure-timers', {
  about: 'Treasures show big in the HUD, and a timed one wears a clock face: Guitar Pick (every 5 s) greys out and its dark wedge shrinks as the chord comes round, lighting up when it goes off; Snooze Button stays lit until it saves you, then greys out for good; one with no timer (Lemon Slice) has no face.',
  setup() { setupFight({ hurt: true, bubbles: false, lash: false }); give('guitarPick', 'snooze', 'lemon'); },
  play() {
    const { run } = G(), span = (id) => document.querySelector(`#hud .items span[data-id="${id}"]`), cd = (id) => +span(id).style.getPropertyValue('--cd');
    step(2);
    const big = span('lemon').offsetWidth >= 26;   // (its layout size: a Treasure just taken is still popping in)
    const a = cd('guitarPick'); step(60); const b = cd('guitarPick');
    const counting = span('guitarPick').classList.contains('wait') && b < a;
    step(60 * 5, () => cd('guitarPick') > 0.9);                      // it went off: the wait starts over
    const went = cd('guitarPick') > 0.9;
    const snoozeReady = span('snooze').classList.contains('timed') && !span('snooze').classList.contains('wait');
    run.health = 1; run.iFrames = 0; bus.emit('damage_taken', { targetId: PLAYER, amount: 5, source: 'story' }); step(2);
    const spent = span('snooze').classList.contains('spent');
    const plain = !span('lemon').classList.contains('timed');
    return ok(big && counting && went && snoozeReady && spent && plain, { big, a, b, counting, went, snoozeReady, spent, plain });
  },
});
// the jelly types' shared words (docs/jelly-types, phase P3): built and proven ahead of the Attack
// upgrades that will use them; take each off this list once something does
const WAITING = new Set(['status-taken']);   // status-damage and on-kill-of: Fire's Attack upgrades (P6); nth-attack and stack-buff: Tentacle's (P7)
story('vocabulary/every-treasure-word-documented-used-and-proven', {
  about: 'Every treasure word has a description, is used by some treasure (or is one of the jelly types\' shared words still waiting for its Attack upgrades), and has a treasures/ story.',
  setup() {},
  play() {
    const users = [...CONTENT.treasures, ...CONTENT.evolutions, ...CONTENT.upgrades, ...Object.values(CONTENT.jellies)];   // evolutions, Attack upgrades and a jelly type's own kit use the same words
    const used = new Set(users.flatMap((t) => t.vocabulary));
    const usedTimed = new Set();
    for (const t of users) for (const fx of t.effects) { const m = newMods(); try { fx(m); } catch {} for (const T of [...m.timed, ...m.onHurt, ...m.killsOf]) for (const ef of T.effects) usedTimed.add(ef.kind); }
    const problems = [];
    for (const [w, def] of Object.entries(TREASURE_WORDS)) {
      if (!def.doc) problems.push(`${w}: no doc`);
      if (!used.has(w) && !WAITING.has(w)) problems.push(`${w}: no treasure uses it`);
      if (!STORIES['treasures/' + w]) problems.push(`${w}: no treasures/${w} story`);
    }
    for (const [w, def] of Object.entries(TIMED_WORDS)) {
      if (!def.doc) problems.push(`${w}: no doc`);
      if (!usedTimed.has(w)) problems.push(`${w}: no treasure uses it`);
      if (!STORIES['treasures/' + w]) problems.push(`${w}: no treasures/${w} story`);
    }
    return ok(!problems.length && CONTENT.treasures.length >= 40, { problems, treasures: CONTENT.treasures.length });
  },
});
story('content/treasure-mistakes-are-caught', {
  about: 'A typo in treasures.kdl names the file, line and problem, and so does breaking a level rule (levels= on a treasure that writes its levels out, more than 5, a Legendary with 2, an unknown rarity, a text silent about what each level gives).',
  setup() {},
  play() {
    const tryIt = (src) => { try { compileTreasures(parse(src, 'test.kdl'), 'test.kdl'); return null; } catch (e) { return e.message; } };
    const unknown = tryIt('treasure "x" name="X" icon="x" text="x" {\n    pierce 3\n    sparkle\n}');
    const block = tryIt('treasure "x" name="X" icon="x" text="x" {\n    every 5 {\n        explode\n    }\n}');
    // the level rules
    const levelled = tryIt('treasure "x" name="X" icon="x" text="{1|2}" levels=2 {\n    pierce 3\n    level 2 text="y" {\n        pierce 4\n    }\n}');
    const tooMany = tryIt('treasure "x" name="X" icon="x" text="x" levels=6 {\n    pierce 3\n}');
    const legendStack = tryIt('treasure "x" name="X" icon="x" text="x" rarity="legendary" levels=2 {\n    pierce 3\n}'.replace('text="x"', 'text="{1|2}"'));
    const silent = tryIt('treasure "x" name="X" icon="x" text="x" levels=2 {\n    pierce 3\n}'), short = tryIt('treasure "x" name="X" icon="x" text="{1|2}" levels=3 {\n    pierce 3\n}');
    const badTier = tryIt('treasure "x" name="X" icon="x" text="x" rarity="mythic" {\n    pierce 3\n}');
    const fine = tryIt('treasure "x" name="X" icon="x" text="+{3|6|9|12|15}" levels=5 {\n    pierce 3\n}');
    const rules = /writes its levels out/.test(levelled) && /from 1 to 5/.test(tooMany) && /Legendary, so it has one level/.test(legendStack) && /what each gives/.test(silent) && /3 numbers/.test(short)
      && /rarity= must be one of common, rare, epic, legendary/.test(badTier) && fine === null;
    const good = /test\.kdl:3: unknown word "sparkle"/.test(unknown) && /test\.kdl:3: unknown word "explode"/.test(block) && rules;
    return ok(good, { unknown, block, levelled, tooMany, legendStack, silent, short, badTier, fine });
  },
});
