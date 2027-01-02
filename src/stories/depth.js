// Stories: the Deep End (src/depth.js, content/pressures.kdl, docs/heat-pact/design.md). Depth 0 must stay today's
// game, a Pressure moves only its own number, and a run's Pressures are read once and carried.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { CONTENT, NIGHT_KEYS, NIGHT_SOONER, compileBosses, compileMods, compilePressures, withBadNight } from '../content.js';
import { parse } from '../kdl.js';
import { newMods, PRESSURE_WORDS, TREASURE_WORDS } from '../words.js';
import { DEPTH_KEY, DEPTH_SET_KEY, bestTrident, chosenSet, choose, cleanSet, deepOpen, deepWin, depthOf, depthRecords, runPressures } from '../depth.js';
import { BEST_KEY } from '../leaderboard.js';
import { PEARLS_KEY } from '../cosmetics.js';
import { depthBonus } from '../score.js';
import { DEEP_INTRO_KEY } from '../deep-end.js';
import { EASY_KEY } from '../easy.js';
import { G, NIGHT_ATTACKS, STORIES, bellFight, startBell, startStill, startTangle, startUnder, stillFight, tangleFight, underFight, underHold, clogAgain, clogFight, holdJelly, record, sharkFight, asNewPlayer, asPlayer, fresh, near, ok, phone, spawn, step, story, stub, tp, toWorld } from './kit.js';
import { typeLock } from '../jelly-types.js';
import { bus } from '../events.js';
import { TYPES } from '../enemies.js';
import { sheetHtml } from '../pause-summary.js';

// Play with this Deep End save (open: the types that have won; set: each type's choice), then put the real one back
// f(), then `end` once it is done, now or when what it awaits is
function thenEnd(fn, end) { let r; try { r = fn(); } catch (e) { end(); throw e; } if (r?.then) return r.finally(end); end(); return r; }
function withDeep(open, set, fn) {
  const keys = [DEPTH_KEY, DEPTH_SET_KEY, EASY_KEY], was = keys.map((k) => localStorage.getItem(k));
  return thenEnd(() => {
    localStorage.removeItem(EASY_KEY);
    // open: { <jelly>: best } or { <jelly>: { best, tridents } }
    const rec = (v) => ({ open: '2026-12-09T00:00:00.000Z', best: typeof v === 'number' ? v : v.best, paid: typeof v === 'number' ? v : v.best, tridents: v.tridents || {} });
    localStorage.setItem(DEPTH_KEY, JSON.stringify({ v: 1, types: Object.fromEntries(Object.entries(open).map(([id, v]) => [id, rec(v)])) }));
    localStorage.setItem(DEPTH_SET_KEY, JSON.stringify(set));
    return fn();
  }, () => keys.forEach((k, i) => (was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i]))));
}
const mods = (pressures) => JSON.stringify(compileMods(new Set(), [], [], null, pressures));
const fields = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, JSON.stringify(v)]));

// --- the four Pressure words
story('words/bug-health', {
  about: 'bug-health: with Hard Backs at rank 2 a bug the night sends out has 1.5 times the Health it would have (the act\'s toughness times 1.5).',
  setup() {},
  play() {
    return withDeep({ normal: 0 }, { normal: { hardBacks: 2 } }, () => {
      fresh({ waves: true, elites: false });
      const { run, enemies } = G();
      step(60 * 20, () => enemies.list.some((e) => !e.dead && e.type !== 'nest'));
      const e = enemies.list.find((x) => !x.dead && x.type !== 'nest'), want = (run.stage.toughness || 1) * 1.5;
      const scale = e && e.maxHp / e.T.hp;
      return ok(e && Math.abs(scale - want) < 1e-6 && run.mods.bugHealth === 1.5, { bug: e?.type, scale, want });
    });
  },
});

story('words/elite-health', {
  about: 'elite-health: with Tough Furniture at rank 2 every Elite of the act has 1.5 times its Health; the same save at Depth 0 leaves them as they were.',
  setup() {},
  play() {
    const hp = (set) => withDeep({ normal: 0 }, { normal: set }, () => { fresh(); return G().run.elites.list.map((e) => e.maxHp); });
    const plain = hp({}), tough = hp({ toughFurniture: 2 });
    const want = plain.map((h) => Math.round(h * 1.5)), near = tough.every((h, i) => Math.abs(h - want[i]) <= 1);
    return ok(plain.length > 0 && tough.length === plain.length && near, { plain, tough, want });
  },
});

story('words/boss-health', {
  about: 'boss-health: with Big Finish at rank 2 the act\'s Boss comes with 1.5 times its Health.',
  setup() {},
  play() {
    const boss = (set) => withDeep({ normal: 0 }, { normal: set }, () => {
      fresh({ elites: false });
      const { run, menus } = G();
      run.startBossIntro();
      step(60 * 8, () => { if (menus.open) document.querySelector('.jf-card')?.click(); return run.phase === 'boss' && run.boss; });
      return run.boss?.maxHp;
    });
    const plain = boss({}), big = boss({ bigFinish: 2 });
    return ok(plain > 0 && Math.abs(big - plain * 1.5) <= 1, { plain, big });
  },
});

story('words/fewer-rerolls', {
  about: 'fewer-rerolls: with No Take-Backs an act starts with no level-up reroll instead of one; never fewer than none.',
  setup() {},
  play() {
    const rerolls = (set) => withDeep({ normal: 0 }, { normal: set }, () => { fresh(); return G().run.rerolls; });
    const plain = rerolls({}), none = rerolls({ noTakeBacks: 1 });
    const floor = newMods(); PRESSURE_WORDS['fewer-rerolls'].make([3])(floor);
    return ok(plain === 1 && none === 0 && floor.fewerRerolls === 3, { plain, none });
  },
});

story('words/bug-guard', {
  about: 'bug-guard: a guarded roach takes no damage from its first direct hit (its shell loses a ring and "Blocked" shows) and full damage from the next; a Burn tick or a poison tick neither is blocked nor removes a guard; a blocked hit never reaches the status or bonus checks (so it cannot shatter a frozen bug or pop a bonus sign). With Brush-Off at rank 2 a bug the night sends out comes with 2 guards.',
  setup() {},
  play() {
    fresh({ elites: false }); tp(3.2, 0.05, 3.0, 0);
    const { enemies } = G(), hit = (e, amount, feedback) => bus.emit('damage_taken', { targetId: e.id, amount, source: 'story', feedback });
    const a = spawn('roach', near(0, -0.2), { still: true, hp: 9999 });
    enemies.guard(a, 1);
    const shell = a.root.userData.guard.visible;
    hit(a, 10); const first = 9999 - a.hp, left = a.guards, gone = !a.root.userData.guard.visible;
    hit(a, 10); const second = 9999 - a.hp;
    const b = spawn('roach', near(0.1, -0.2), { still: true, hp: 9999 });
    enemies.guard(b, 2);
    hit(b, 5, { dot: true }); hit(b, 5, { tick: true });
    const ticks = { dealt: 9999 - b.hp, guards: b.guards, rings: b.root.userData.guard.children.filter((c, i) => i && c.visible).length };
    const c = spawn('roach', near(-0.1, -0.2), { still: true, hp: 9999 });
    enemies.guard(c, 1);
    const sm = enemies.statusMore, sign = enemies.bonusSign; let checked = 0;
    enemies.statusMore = (...a) => { checked++; return sm.apply(enemies, a); };
    enemies.bonusSign = (...a) => { checked++; return sign.apply(enemies, a); };
    try { hit(c, 10); } finally { enemies.statusMore = sm; enemies.bonusSign = sign; }
    const night = withDeep({ normal: 0 }, { normal: { brushOff: 2 } }, () => {
      fresh({ waves: true, elites: false });
      step(60 * 20, () => enemies.list.some((e) => !e.dead && e.type !== 'nest'));
      const e = enemies.list.find((x) => !x.dead && x.type !== 'nest');
      return { guards: e?.guards, nest: enemies.list.filter((x) => x.type === 'nest').every((x) => !x.guards) };
    });
    return ok(shell && first === 0 && left === 0 && gone && second === 10 && ticks.dealt === 10 && ticks.guards === 2 && ticks.rings === 2 && night.guards === 2 && night.nest && checked === 0 && c.guards === 0,
      { shell, first, left, gone, second, ticks, checked, night });
  },
});

// --- Depth's guards
story('depth/each-pressure-moves-only-its-knob', {
  about: 'Every Pressure at every rank changes exactly one field of the run\'s combined effects, and no Pressure reaches a Warning, a windup or the no-hurt time (those are not in the combined effects at all).',
  setup() {},
  play() {
    const base = fields(newMods()), problems = [];
    for (const p of CONTENT.pressures) p.ranks.forEach((_, i) => {
      const m = fields(JSON.parse(mods({ [p.id]: i + 1 }))), moved = Object.keys(base).filter((k) => m[k] !== base[k]);
      if (moved.length !== 1) problems.push(`${p.id} rank ${i + 1} moves ${moved.join(', ') || 'nothing'}`);
    });
    return ok(!problems.length && CONTENT.pressures.length >= 9, { problems, pressures: CONTENT.pressures.length });
  },
});

story('depth/totals-add-up', {
  about: 'A choice\'s Depth is each Pressure\'s rank costs added up to the rank chosen: none is 0, Quick Legs at rank 1 is 2, everything at its top is the sum of every rank.',
  setup() {},
  play() {
    const top = Object.fromEntries(CONTENT.pressures.map((p) => [p.id, p.ranks.length]));
    const all = CONTENT.pressures.reduce((n, p) => n + p.ranks.reduce((k, r) => k + r.depth, 0), 0);
    const got = { none: depthOf({}), quick: depthOf({ quickLegs: 1 }), mix: depthOf({ hardBacks: 2, thinSkin: 2 }), top: depthOf(top) };
    return ok(got.none === 0 && got.quick === 2 && got.mix === 4 && got.top === all && all >= 20, { ...got, all });
  },
});

story('depth/zero-is-todays-game', {
  about: 'With no Deep End save, an empty one or a broken one, a run plays exactly as before the Deep End: no Pressures, the same combined effects, Elite Health, rerolls and run log as a run built without it.',
  setup() {},
  play() {
    const keys = [DEPTH_KEY, DEPTH_SET_KEY], was = keys.map((k) => localStorage.getItem(k)), seen = [];
    const look = () => {
      fresh();
      const { run } = G();
      return JSON.stringify({ p: run.pressures, m: JSON.stringify(run.mods) === JSON.stringify(compileMods(run.owned, run.evolved, run.upgrades, run.attack ? run.jelly : null)), e: run.elites.hpScale === (run.stage.eliteHp || 1), r: run.rerolls, c: Object.keys(run.carryOver().pressures).length });
    };
    try {
      for (const [d, s] of [[null, null], ['{}', '{}'], ['{"v":1,"types":[]}', '"fire"'], ['not json', '{"normal":{"hardBacks":"3"}}']]) {
        keys.forEach((k, i) => { const v = [d, s][i]; if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); });
        seen.push(look());
      }
    } finally { keys.forEach((k, i) => (was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i]))); }
    const want = JSON.stringify({ p: {}, m: true, e: true, r: 1, c: 0 });
    return ok(seen.every((v) => v === want), { seen, want });
  },
});

story('depth/carried-through-acts', {
  about: 'A run reads its Pressures once as it begins: changing the choice mid-run changes nothing, and the next act gets the run\'s own Pressures from its carry, not the new choice.',
  setup() {},
  play() {
    return withDeep({ normal: 0 }, { normal: { hardBacks: 1 } }, () => {
      fresh();
      const { run } = G(), began = { ...run.pressures }, carry = run.carryOver();
      choose('normal', { soreSpots: 3 });
      step(2);
      const stays = { ...run.pressures };
      run.carry = carry; run.start();
      const next = { ...run.pressures };
      run.carry = null; run.start();
      const fresher = { ...run.pressures };
      const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
      return ok(same(began, { hardBacks: 1 }) && same(stays, began) && same(next, began) && same(fresher, { soreSpots: 3 }), { began, stays, next, fresher });
    });
  },
});

story('depth/one-type-never-leaks', {
  about: 'Whether the Deep End is open and what is chosen are each jelly type\'s own: an open type\'s Pressures never reach a type that has not won, and one type\'s choice never changes another\'s.',
  setup() {},
  play() {
    return withDeep({ normal: 4 }, { normal: { hardBacks: 1 }, fire: { soreSpots: 2 } }, () => {
      const fireClosed = runPressures('fire'), normal = runPressures('normal');
      choose('fire', { thinSkin: 1 });
      const normalAfter = chosenSet('normal'), fireSet = chosenSet('fire');
      return ok(!Object.keys(fireClosed).length && normal.hardBacks === 1 && JSON.stringify(normalAfter) === '{"hardBacks":1}' && fireSet.thinSkin === 1 && !fireSet.soreSpots, { fireClosed, normal, normalAfter, fireSet });
    });
  },
});

story('depth/old-save-plays-at-zero', {
  about: 'A save from another build reads safely: an unknown jelly type, an entry with no open date, unknown Pressures and ranks past the top are dropped, and nothing throws.',
  setup() {},
  play() {
    const keys = [DEPTH_KEY, DEPTH_SET_KEY], was = keys.map((k) => localStorage.getItem(k));
    try {
      localStorage.setItem(DEPTH_KEY, JSON.stringify({ v: 1, types: { normal: { open: 'x', best: 'lots' }, ghost: { open: 'x' }, fire: { best: 9 } } }));
      localStorage.setItem(DEPTH_SET_KEY, JSON.stringify({ normal: { hardBacks: 99, bigOnes: 2, madeUp: 2, soreSpots: 0, thinSkin: 1.5 } }));
      const recs = depthRecords(), set = chosenSet('normal');
      return ok(Object.keys(recs).join() === 'normal' && recs.normal.best === 0 && JSON.stringify(set) === '{"hardBacks":4}' && JSON.stringify(cleanSet(null)) === '{}', { recs, set });
    } finally { keys.forEach((k, i) => (was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i]))); }
  },
});

story('depth/never-in-easy-mode', {
  about: 'Easy mode can\'t be used for a Depth run (Chan, Dec 9): with Easy on, an open type with Pressures chosen still starts at Depth 0.',
  setup() {},
  play() {
    return withDeep({ normal: 0 }, { normal: { hardBacks: 3, soreSpots: 1 } }, () => {
      localStorage.setItem(EASY_KEY, 'on');
      fresh();
      const { run } = G(), easy = { easy: run.easy, p: { ...run.pressures } };
      localStorage.removeItem(EASY_KEY);
      fresh();
      const deep = { easy: run.easy, p: { ...run.pressures } };
      return ok(easy.easy && !Object.keys(easy.p).length && !deep.easy && deep.p.hardBacks === 3, { easy, deep });
    });
  },
});

story('depth/invisible-in-first-run', {
  about: 'A First run never plays with Pressures, whatever the save holds.',
  setup() {},
  play() {
    return withDeep({ normal: 0 }, { normal: { hardBacks: 3 } }, () => {
      const first = asNewPlayer(() => { fresh(); return { ...G().run.pressures }; });
      return ok(!Object.keys(first).length && !Object.keys(runPressures('normal', { firstRun: true })).length, { first });
    });
  },
});

story('content/pressures-allow-list', {
  about: 'content/pressures.kdl loads; a Pressure may use only the Pressure words (a treasure word like heal-on-kill, or stat dodge, is refused with the file and line); each Pressure word is documented, used, and has its words/ story if it is a word of its own.',
  setup() {},
  play() {
    const refuses = (text) => { try { compilePressures(parse(`tridents bronze=4 silver=8 gold=12\n${text}`, 'test.kdl'), 'test.kdl'); return ''; } catch (e) { return e.message; } };
    const notAWord = refuses('pressure "a" name="A" icon="x" text="t" {\n rank depth=1 text="t" short="s" next="n" {\n heal-on-kill 1\n }\n}');
    const dodge = refuses('pressure "a" name="A" icon="x" text="t" {\n rank depth=1 text="t" short="s" next="n" {\n stat dodge 5\n }\n}');
    const noDepth = refuses('pressure "a" name="A" icon="x" text="t" {\n rank text="t" {\n bug-health 2\n }\n}');
    const used = new Set(CONTENT.pressures.flatMap((p) => p.ranks.flatMap((r) => r.vocabulary))), problems = [];
    for (const [w, def] of Object.entries(PRESSURE_WORDS)) {
      if (!def.doc) problems.push(`${w}: no doc`);
      if (!used.has(w)) problems.push(`${w}: no Pressure uses it`);
      if (def !== TREASURE_WORDS[w] && w !== 'stat' && !STORIES['words/' + w]) problems.push(`${w}: no words/${w} story`);
    }
    return ok(/test\.kdl:4: "heal-on-kill" is not a Pressure word/.test(notAWord) && /stat must be one of health, luck/.test(dodge) && /depth=/.test(noDepth) && !problems.length && CONTENT.tridents.gold > CONTENT.tridents.bronze,
      { notAWord, dodge, noDepth, problems });
  },
});

// --- 1b: opening, Tridents, the payout
const won = () => ({ eligible: true, awarded: false, bosses: [1, 2, 3, 4] });
story('depth/full-win-only', {
  about: 'Only a full win opens a jelly type\'s Deep End, earns a Trident or pays first-clear Pearls: not a death, a dev run, an Easy run, a run not begun at act 1, or a win before the last act.',
  setup() {},
  play() {
    return withDeep({}, {}, () => {
      fresh();
      const { run } = G(), tries = {};
      const at = (label, set, act = 4) => { run.deepWin = null; run.dev = false; run.easy = false; run.bossWon = true; run.challenges = { ...run.challenges, ...won() }; set(); run.settleDeep(act); tries[label] = !!run.deepWin || deepOpen('normal'); };
      at('died', () => { run.bossWon = false; });
      at('dev', () => { run.dev = true; });
      at('easy', () => { run.easy = true; });
      at('not from act 1', () => { run.challenges.eligible = false; });
      at('three Bosses', () => { run.challenges.bosses = [2, 3, 4]; });
      at('act 3', () => {}, 3);
      const nothing = Object.values(tries).every((v) => !v);
      run.dev = false; run.easy = false; run.deepWin = null; run.bossWon = true; run.challenges = { ...run.challenges, ...won() }; run.settleDeep(4);
      return ok(nothing && run.deepWin?.opened && deepOpen('normal'), { tries, win: run.deepWin });
    });
  },
});

story('depth/tridents-and-first-clears', {
  about: 'A win at Depth 17 earns Bronze and Silver together and pays 10 Pearls for each Depth newly won; a later win at Depth 9 earns and pays nothing new; a win at Depth 26 earns Gold and pays only up to Depth 20.',
  setup() {},
  play() {
    return withDeep({}, {}, () => {
      const a = deepWin('fire', 17), b = deepWin('fire', 9), c = deepWin('fire', 26), r = depthRecords().fire, other = depthRecords().normal;
      return ok(a.opened && a.tridents.join() === 'bronze,silver' && a.pearls === 170 && !b.opened && !b.tridents.length && b.pearls === 0
        && c.tridents.join() === 'gold' && c.pearls === 30 && r.best === 26 && r.paid === 20 && bestTrident('fire') === 'gold' && !other, { a, b, c, r });
    });
  },
});

story('depth/bonus-on-score-and-pearls', {
  about: 'Each Depth adds 5% to the run\'s score and Pearls, all the way to the deepest Depth (36, x2.8), not stopping at 20; a run\'s ending Pearls are not raised; Depth 0 earns exactly as before.',
  setup() {},
  play() {
    const keys = [PEARLS_KEY], was = keys.map((k) => localStorage.getItem(k));
    try {
      fresh();
      const { run } = G(), earned = (depth, n, plain) => { run.depth = depth; run.depthPearls = 0; run.pearls = 0; run.earn(n, plain); return run.pearls; };
      const got = { zero: earned(0, 20), d8: earned(8, 20), d30: earned(30, 20), ending: earned(8, 5, true), d4frac: earned(4, 3) };
      const bonus = [depthBonus(0), depthBonus(8), depthBonus(20), depthBonus(30), depthBonus(36), depthBonus(40)].map((b) => +b.toFixed(2));
      run.depth = 0;
      return ok(got.zero === 20 && got.d8 === 28 && got.d30 === 50 && got.ending === 5 && got.d4frac === 3 && bonus.join() === '1,1.4,2,2.5,2.8,2.8', { got, bonus });
    } finally { keys.forEach((k, i) => (was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i]))); }
  },
});

story('depth/old-win-opens-its-type', {
  about: 'A save from before the Deep End opens the type of its best run if that run was a win, once; a best that was a death opens nothing.',
  setup() {},
  play() {
    const keys = [DEPTH_KEY, BEST_KEY], was = keys.map((k) => localStorage.getItem(k));
    try {
      localStorage.removeItem(DEPTH_KEY); localStorage.setItem(BEST_KEY, JSON.stringify({ score: 40000, jelly: 'fire', won: true }));
      const opened = deepOpen('fire') && !deepOpen('normal');
      localStorage.removeItem(DEPTH_KEY); localStorage.setItem(BEST_KEY, JSON.stringify({ score: 9000, jelly: 'ice', won: false }));
      const dead = !Object.keys(depthRecords()).length;
      return ok(opened && dead, { opened, dead });
    } finally { keys.forEach((k, i) => (was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i]))); }
  },
});

story('depth/reload-keeps-the-runs-pressures', {
  about: 'A later act picked up after a reload (its kept progress) plays with the run\'s own Pressures and Depth, not the choice as it stands now.',
  setup() {},
  play() {
    return withDeep({ normal: 0 }, { normal: { hardBacks: 2 } }, () => {
      fresh();
      const { run } = G(), now = run.carryOver();
      choose('normal', {});
      run.carry = { ...now, mid: { ...run.progress(), now } }; run.resumed = false; run.start();
      const back = { p: { ...run.pressures }, depth: run.depth };
      run.carry = null; run.start();
      return ok(back.p.hardBacks === 2 && back.depth === 2 && !Object.keys(run.pressures).length, { back, after: run.pressures });
    });
  },
});

phone('depth/deep-end-summary', {
  about: 'On a phone, a Deep run\'s end screen shows its score with the Depth bonus, a Depth row with its multiplier, the Deep End opening and a Trident earned.',
  setup() {},
  play() {
    const back = asPlayer(true), keep = localStorage.getItem('jellyrun.achievements');   // the end screen adds to the lifetime feats and Pearls: put them back after
    try { return withDeep({}, {}, () => {
      fresh();
      const { run } = G();
      run.pressures = { hardBacks: 4, soreSpots: 4, quickLegs: 2, brushOff: 1, leanPickings: 1 }; run.depth = depthOf(run.pressures);
      run.bossWon = true; run.challenges = { ...run.challenges, ...won() }; run.settleDeep(4);
      run.phase = 'won';
      run.endRun('Run complete', '', 'Play again', { parts: true });
      const text = document.querySelector('.jf-modal')?.textContent || '', submit = [...document.querySelectorAll('.jf-modal button')].some((b) => /Submit score/.test(b.textContent));
      // the Tridents earned rise into their row (deep-end.js tridentRise), solid, in their metals, with their chime
      const rise = document.querySelector('.jf-modal .de-rise[data-chime="trident"]'), metals = [...(rise?.querySelectorAll('.de-tri--won') || [])].map((t) => t.style.getPropertyValue('--metal'));
      run.phase = 'explore'; G().run.ui.close();
      return ok(/Depth 16/.test(text) && /×1\.8/.test(text) && /The Deep End/.test(text) && /Silver Trident/.test(text) && metals.join() === 'var(--trident-bronze),var(--trident-silver)', { text: text.slice(0, 400), submit, metals });
    }); } finally { back(); if (keep === null) localStorage.removeItem('jellyrun.achievements'); else localStorage.setItem('jellyrun.achievements', keep); }
  },
});

// --- the pick screen's Depth chip and the Deep End sheet (src/deep-end.js)
const D12 = { hardBacks: 2, soreSpots: 1, quickLegs: 1, brushOff: 1, leanPickings: 1, thinSkin: 2, noTakeBacks: 1 };   // the approved mockup's Depth 12
const ALL = () => Object.fromEntries(CONTENT.pressures.map((p) => [p.id, p.ranks.length]));
// the pick screen open on `jelly` as a returning player with this Deep End save
function onPick(open, set, fn, { jelly = 'normal', player = {} } = {}) {
  const back = asPlayer(true, player), { picker } = G();
  return thenEnd(() => withDeep(open, set, () => {
      stub(picker, 'portrait', () => '');
      picker.open({ start: jelly, onPlay: () => {}, onBack: () => {} });   // as the game opens it: Esc there would leave
      picker.setCentre(picker.ids.indexOf(jelly), true);
      return fn(picker, picker.panel, picker.deep);
    }), () => { picker.deep.close(); picker.close(); back(); });
}
const key = (code, k = code) => (document.activeElement || document.body).dispatchEvent(new KeyboardEvent('keydown', { code, key: k, bubbles: true, cancelable: true }));

story('depth/first-unlock-explainer', {
  about: 'The first time a Deep End chip shows on this device, the pick screen dims round it with four lines (what it is, Pressures, the 5% score and Pearls per Depth up to Depth 20 with 10 Pearls per newly cleared Depth, the Trident Depths from content). A press after its 0.7 s guard closes it, it is saved for good and never opens again; a type with no Deep End never shows it.',
  setup() {},
  play() {
    localStorage.removeItem(DEEP_INTRO_KEY);
    try {
      const none = onPick({}, {}, (p) => { p.deepIntro(); return p.intro.open; });
      const T = CONTENT.tridents;
      return onPick({ normal: 0 }, {}, (p) => {
        p.deepIntro();
        const open = p.intro.open, text = p.intro.card.textContent, holes = (p.intro.path.getAttribute('d').match(/M/g) || []).length - 1, noSkip = p.intro.card.querySelector('.teach-skip').hidden;
        const press = () => { for (const type of ['pointerdown', 'pointerup']) p.intro.el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 4, pointerType: 'touch' })); };
        press();                                              // inside the guard: ignored
        const guarded = p.intro.open;
        p.intro.tick(1); press();
        const closed = !p.intro.open, saved = localStorage.getItem(DEEP_INTRO_KEY) === '1';
        p.deepIntro();
        const again = p.intro.open;
        const facts = text.includes('5% to your score and Pearls') && text.includes('Depth 20') && text.includes('10 Pearls') && text.includes(`Depth ${T.bronze}, ${T.silver} and ${T.gold}`);
        return ok(!none && open && holes === 1 && noSkip && facts && guarded && closed && saved && !again, { none, open, holes, noSkip, facts, guarded, closed, saved, again, text });
      });
    } finally { localStorage.removeItem(DEEP_INTRO_KEY); G().picker.intro.close(); }
  },
});

story('depth/locked-type-shows-nothing', {
  about: 'On the pick screen a type that has not won the whole game shows no Depth chip and Play says just "Play"; a locked type shows none even with a Deep End record.',
  setup() {},
  play() {
    const unwon = onPick({}, {}, (_, P) => ({ chip: !P.deep.hidden, play: P.play.textContent }));
    const ids = Object.keys(CONTENT.jellies), player = { feats: {}, book: { bosses: [] } };
    const back = asPlayer(true, player), locked = ids.find((id) => typeLock(id)); back();
    const lockedChip = locked && onPick({ [locked]: 0 }, { [locked]: { hardBacks: 1 } }, (_, P) => !P.deep.hidden, { jelly: locked, player });
    return ok(!unwon.chip && unwon.play === 'Play' && !!locked && lockedChip === false, { unwon, locked, lockedChip });
  },
});

story('depth/hidden-in-easy', {
  about: 'With Easy mode on, an open type shows no Depth chip, Play says just "Play" and the sheet cannot open: Easy runs never play deep.',
  setup() {},
  play() {
    return onPick({ normal: 0 }, { normal: { hardBacks: 2 } }, (picker, P, sheet) => {
      const before = !P.deep.hidden;
      localStorage.setItem(EASY_KEY, 'on');
      picker.showDeep('normal'); picker.openDeep();
      return ok(before && P.deep.hidden && P.play.textContent === 'Play' && !sheet.isOpen, { before, chip: !P.deep.hidden, play: P.play.textContent, sheet: sheet.isOpen });
    });
  },
});

story('depth/play-shows-depth', {
  about: 'An open type at Depth 4 shows "Depth 4" with its Pressures\' icons on the chip and "Play · Depth 4" on Play; raising a Pressure in the sheet updates both when it closes, and Play then starts a run at the new Depth even if a run was already readied.',
  setup() {},
  play() {
    const { GAME, mainMenu, run } = G();
    return onPick({ normal: 0 }, { normal: { hardBacks: 2, quickLegs: 1 } }, async (picker, P, sheet) => {
      const first = { chip: P.deep.textContent, play: P.play.textContent };
      P.deep.click();
      const opened = sheet.isOpen;
      sheet.rows.find((r) => r.dataset.id === 'bigFinish').querySelector('.up').click();
      sheet.close();
      const after = { chip: P.deep.textContent, play: P.play.textContent, saved: chosenSet('normal').bigFinish };
      // the title's Play readies a run before the pick; a changed Deep End starts it again
      picker.close(); fresh(); mainMenu.home = true;
      try { GAME.startRun(); picker.play(); await toWorld('apartment'); } finally { mainMenu.home = false; }
      const ran = { depth: run.depth, jelly: run.jelly };
      return ok(/Depth 4/.test(first.chip) && first.chip.includes('🐞💨') && first.play === 'Play · Depth 4' && opened
        && /Depth 5/.test(after.chip) && after.chip.includes('👑') && after.play === 'Play · Depth 5' && after.saved === 1 && ran.depth === 5, { first, opened, after, ran });
    });
  },
});

story('depth/sheet-keyboard', {
  about: 'The Deep End sheet works from the keys alone: ↓ moves to the next Pressure, → to the same place in the other column, + and − change the focused rank, Esc closes it back to the Depth chip with the pick screen still open.',
  setup() {},
  play() {
    return onPick({ normal: 0 }, {}, (picker, P, sheet) => {
      P.deep.click();
      key('ArrowDown'); const row1 = document.activeElement.closest('.de-row')?.dataset.id;
      key('Equal', '+');
      key('ArrowRight'); const right = document.activeElement.closest('.de-row')?.dataset.id;
      key('Equal', '+'); key('Equal', '+'); key('Minus', '-'); key('Minus', '-'); key('Equal', '+');   // its top is rank 1: the second + does nothing, the second − neither
      key('Escape');
      const set = chosenSet('normal');
      const across = CONTENT.pressures[1 + Math.ceil(CONTENT.pressures.length / 2)];   // the left column holds the first half, rounded up
      return ok(row1 === 'soreSpots' && right === across.id && across.ranks.length === 1 && set.soreSpots === 1 && set[right] === 1 && !sheet.isOpen && picker.isOpen && document.activeElement === P.deep,
        { row1, right, set, sheet: sheet.isOpen, picker: picker.isOpen, focus: document.activeElement?.className });
    });
  },
});

story('depth/clear-all-undo', {
  about: 'Clear all turns every Pressure off at once with no confirm box and the button becomes Undo, which puts them all back; any other change after it takes the Undo away.',
  setup() {},
  play() {
    return onPick({ normal: 0 }, { normal: D12 }, (picker, P, sheet) => {
      P.deep.click();
      const btn = sheet.el.clear;
      btn.click(); const cleared = { depth: depthOf(chosenSet('normal')), says: btn.textContent.trim() };
      btn.click(); const undone = { depth: depthOf(chosenSet('normal')), says: btn.textContent.trim() };
      btn.click(); sheet.rows[0].querySelector('.up').click(); const later = { depth: depthOf(chosenSet('normal')), says: btn.textContent.trim() };
      return ok(cleared.depth === 0 && cleared.says === 'Undo' && undone.depth === 12 && undone.says === 'Clear all' && later.depth === 1 && later.says === 'Clear all', { cleared, undone, later });
    });
  },
});

story('depth/sheet-deepens', {
  about: 'The sheet\'s water darkens with Depth (--t 0, 1/3, 1 at Depth 0, 12 and the deepest, 36), marine snow drifts from Depth 12 (more past the Gold Trident), the jelly sinks down the sounding line, earned Tridents are solid, and the header shows the bonus (×2.8 at the deepest Depth, not ×2) and the next Trident.',
  setup() {},
  play() {
    const at = (set, tridents = {}) => onPick({ normal: 0 }, { normal: set }, (picker, P, sheet) => {
      const d = JSON.parse(localStorage.getItem(DEPTH_KEY)); d.types.normal.tridents = tridents; localStorage.setItem(DEPTH_KEY, JSON.stringify(d));
      P.deep.click();
      const el = sheet.el;
      return { t: +sheet.root.style.getPropertyValue('--t'), snow: el.snow.childElementCount, water: el.water.style.background, me: parseFloat(getComputedStyle(el.line.querySelector('.de-me')).top),
        pill: el.pill.textContent, next: el.next.textContent, won: el.line.querySelectorAll('.de-tri--won').length };
    });
    const a = at({}), b = at(D12, { bronze: '2026-12-09' }), c = at(ALL(), { bronze: '1', silver: '1', gold: '1' });
    return ok(a.t === 0 && Math.abs(b.t - 12 / 36) < 0.01 && c.t === 1 && a.snow === 0 && b.snow > 0 && c.snow > b.snow && a.water !== b.water && b.water !== c.water && a.me < b.me && b.me < c.me
      && a.pill === 'Score and Pearls ×1' && b.pill === 'Score and Pearls ×1.6' && c.pill === 'Score and Pearls ×2.8' && a.next === '8 more for Bronze' && b.next === '4 more for Silver' && c.next === 'Gold Depth'
      && a.won === 0 && b.won === 1 && c.won === 3, { a, b, c });
  },
});

phone('depth/sheet-fits', {
  about: 'On a phone held sideways the Deep End sheet at its deepest fills the screen with every Pressure: the header and footer stay on screen, the page never scrolls, only the rows scroll (past five a column), every row\'s text fits without cutting off, every button is at least 44 px, and the last row scrolls fully into view.',
  setup() {},
  play() {
    return onPick({ normal: 0 }, { normal: ALL() }, (picker, P, sheet) => {
      P.deep.click();
      const H = innerHeight, W = innerWidth, problems = [];
      const cols = sheet.el.cols;
      for (const b of sheet.root.querySelectorAll('header button, footer button')) { const r = b.getBoundingClientRect(); if (r.bottom > H + 0.5 || r.right > W + 0.5 || r.top < -0.5) problems.push(`off screen: ${b.textContent || b.getAttribute('aria-label')}`); }
      for (const b of sheet.root.querySelectorAll('.de-btn')) { const r = b.getBoundingClientRect(); if (r.width < 44 || r.height < 44) problems.push(`small: ${b.getAttribute('aria-label')}`); if (r.right > W + 0.5) problems.push(`off screen: ${b.getAttribute('aria-label')}`); }
      for (const e of sheet.root.querySelectorAll('.de-eff, .de-name, h2')) if (e.scrollWidth > e.clientWidth + 1) problems.push(`cut: ${e.textContent}`);
      if (document.scrollingElement.scrollHeight > H + 1 || sheet.root.scrollHeight > H + 1) problems.push('the page scrolls');
      const c = cols.getBoundingClientRect();
      sheet.rows.at(-1).querySelector('.up').focus();   // the last row (keys or a swipe) comes fully into the rows' view
      const last = sheet.rows.at(-1).getBoundingClientRect();
      if (last.bottom > c.bottom + 0.5 || last.top < c.top - 0.5) problems.push('last row not reachable');
      return ok(!problems.length && sheet.rows.length === CONTENT.pressures.length, { problems, W, H, scrolls: cols.scrollHeight > cols.clientHeight + 1 });
    });
  },
});

// --- where Tridents and Depth show outside the sheet: roster tiles, the Spotlight, Trophies, the pause screen
story('depth/roster-tridents', {
  about: 'A type that has won at Depth 18 shows a solid gold Trident pip on its roster tile (named for screen readers) and "Best: Depth 18" with that Trident beside its name in the Spotlight, and its tile and the Spotlight wear its best Trident\'s metal as their border (silver for a type whose best is silver); a type that has only won at Depth 0 shows none of it.',
  setup() {},
  play() {
    const look = (open) => onPick(open, {}, (picker) => {
      const t = picker.tiles[picker.ids.indexOf('normal')], pip = t.querySelector('.tp-pip-tri');
      const border = (el) => el.classList.contains('tri') ? el.style.getPropertyValue('--tri') : '';
      return { pip: !pip.hidden, metal: pip.querySelector('.de-tri--won')?.style.getPropertyValue('--metal') || '', label: t.getAttribute('aria-label'), best: picker.bestEl.hidden ? '' : picker.bestEl.textContent, bestTri: !!picker.bestEl.querySelector('.de-tri--won'),
        tile: border(t), spot: border(picker.spot), colour: getComputedStyle(t).getPropertyValue('--tri').trim(), want: getComputedStyle(t).getPropertyValue('--trident-gold').trim() };
    });
    const gold = look({ normal: { best: 18, tridents: { bronze: '1', silver: '1', gold: '1' } } }), zero = look({ normal: 0 });
    const silver = look({ normal: { best: 16, tridents: { bronze: '1', silver: '1' } } });
    return ok(gold.pip && gold.metal === 'var(--trident-gold)' && /Gold Trident/.test(gold.label) && gold.best === 'Best: Depth 18' && gold.bestTri
      && gold.tile === 'var(--trident-gold)' && gold.spot === 'var(--trident-gold)' && !!gold.want && gold.colour === gold.want
      && silver.tile === 'var(--trident-silver)' && silver.spot === 'var(--trident-silver)'
      && !zero.pip && !zero.best && !/Trident/.test(zero.label) && !zero.tile && !zero.spot, { gold, silver, zero });
  },
});

story('depth/trophies-tridents', {
  about: 'Trophies shows a Tridents button only once some type\'s Deep End is open; its grid has every jelly type (locked ones as "?"), each with its three Tridents, solid where earned, and its best Depth.',
  setup() {},
  play() {
    const { run } = G(), btn = document.querySelector('[data-act="tridents"]'), menu = document.querySelector('[data-act="trophies"]'), shut = () => document.querySelector('.menu-trophies [data-act="sheet-close"]').click();
    const shown = (open) => withDeep(open, {}, () => { menu.click(); const v = !btn.hidden; shut(); return v; });
    const none = shown({}), some = shown({ normal: 0 });
    const back = asPlayer(true);
    try {
      const grid = withDeep({ normal: { best: 13, tridents: { bronze: '1', silver: '1' } } }, {}, () => {
        run.showTridents(() => {});
        const cards = [...document.querySelectorAll('.jf-tridents article')], normal = cards.find((c) => /Normal Jelly/.test(c.textContent));
        const r = { cards: cards.length, won: normal?.querySelectorAll('.de-tri--won').length, all: normal?.querySelectorAll('.de-tri').length, text: normal?.textContent.trim(), sub: document.querySelector('.jf-tridents .sub')?.textContent };
        run.ui.close();
        return r;
      });
      return ok(!none && some && grid.cards === Object.keys(CONTENT.jellies).length && grid.won === 2 && grid.all === 3 && /Best: Depth 13/.test(grid.text) && /^2\/33 earned/.test(grid.sub), { none, some, grid });
    } finally { back(); }
  },
});

story('depth/pause-shows-depth', {
  about: 'The pause screen of a Deep run shows its Depth and the Pressures chosen (icons with their ranks, named for screen readers) on one line; a Depth 0 run\'s pause screen has no such line.',
  setup() {},
  play() {
    fresh();
    const { run } = G(), plain = sheetHtml(run);
    run.pressures = { hardBacks: 2, noTakeBacks: 1 }; run.depth = depthOf(run.pressures);
    const el = new DOMParser().parseFromString(sheetHtml(run), 'text/html').querySelector('.pz-deep'), line = el?.textContent || '', label = el?.getAttribute('aria-label') || '';
    run.pressures = {}; run.depth = 0;
    return ok(!/pz-deep/.test(plain) && /Depth 3/.test(line) && line.includes('🐞2') && label === 'Depth 3: Hard Backs 2, No Take-Backs', { line, label });
  },
});

story('words/tough-bugs-keep-the-gap', {
  about: 'A Big One is an ordinary bug to everything but its size and numbers: while another bug\'s attack gap is running it holds its bite like any bug (and bites once it is free), and its kill does not count as an Elite.',
  setup() {},
  play() {
    let kills = [];
    const trial = (gapAt) => {
      fresh({ hurt: true, elites: false, bubbles: false, lash: false }); tp(3.2, 0.05, 3.0, 0); G().run.S.dodge = 0;
      kills = record('enemy_killed');   // (after fresh, which drops the story's listeners)
      const { enemies } = G(), e = enemies.spawn('mosquito', near(0, -0.15, 0.05), 1, 'big');
      e.biteCd = 0.2;
      let bit = false;
      step(90, () => { enemies.gapAt = gapAt; enemies.gapBy = -1; bit ||= e.state === 'windup'; return bit; });
      const out = { big: !!e.big, elite: !!e.elite, bit };
      enemies.applyDamage(e, 1e4); step(2);
      return out;
    };
    const held = trial(Infinity), free = trial(-Infinity), last = kills.at(-1);
    return ok(held.big && !held.elite && !held.bit && free.bit && last && last.elite === false, { held, free, killedAsElite: last?.elite });
  },
});

// --- Bad Night (Phase 5): a Boss's bad-night block in content/bosses.kdl, one Boss a rank
const vacuumNight = (set, fn) => withDeep({ normal: 0 }, { normal: set }, () => {
  fresh({ bubbles: false, lash: false, hurt: false });
  const { run, menus } = G();
  run.startBossIntro();
  step(60 * 8, () => { if (menus.open) document.querySelector('.jf-card')?.click(); return run.phase === 'boss' && run.boss; });
  step(180);
  return fn(run.boss, G());
});

story('bosses/bad-night-vacuum', {
  about: 'Bad Night rank 1: the Vacuum sends 6 lanternflies in place of 4, spread evenly round it with a tether to each, and can raise its shield twice a fight; the plain fight still sends 4 once, and its numbers in content/bosses.kdl are untouched.',
  setup() {},
  play() {
    const fight = (set) => vacuumNight(set, (V, { enemies }) => {
      const dome = V.def.skills.flies;
      let raised = 0, most = 0, gap = 360, tethered = true;
      for (let k = 0; k < 14; k++) {
        for (const e of [...V.guards]) enemies.applyDamage(e, 1e4);
        step(2);
        V.pick();
        if (V.state !== 'flies') continue;
        raised++; V.launch(); V.toChase();
        most = Math.max(most, V.guards.length);
        const p = V.holder.position, angs = V.guards.map((e) => Math.atan2(e.leapAt.x - p.x, e.leapAt.z - p.z)).sort((a, b) => a - b);
        angs.forEach((a, i) => { gap = Math.min(gap, ((i ? a - angs[i - 1] : a + Math.PI * 2 - angs.at(-1)) * 180) / Math.PI); });
        step(60);   // the flies have landed (and it does not launch again itself)
        const A = V.tethers.geometry.attributes.position;
        V.guards.forEach((e, i) => { tethered &&= Math.hypot(A.getX(i * 2 + 1) - e.pos.x, A.getZ(i * 2 + 1) - e.pos.z) < 0.03; });
      }
      return { count: dome.count, max: dome.max, raised, shields: V.shields, most, gap: Math.round(gap), tethered, windup: dome.windup };
    });
    const plain = fight({}), bad = fight({ badNight: 1 }), kept = CONTENT.bosses.vacuum.skills.flies;
    const works = plain.most === 4 && plain.raised === 1 && plain.shields === 1 && bad.most === 6 && bad.raised === 2 && bad.shields === 2 && bad.gap >= 45 && bad.tethered
      && bad.windup === plain.windup && kept.count === 4 && kept.max === 1;
    return ok(works, { plain, bad, kept: { ...kept } });
  },
});

story('bosses/bad-night-keeps-every-warning', {
  about: 'Of what a Boss does in its plain fight, a Bad Night only raises how many (NIGHT_KEYS), or brings an `every` in beats down to a whole beat, 1 at least (NIGHT_SOONER): every other number, each windup, lock, tell, Warning, time, speed and size, is the plain fight\'s, and content/bosses.kdl refuses a bad-night block that lowers a number or names any other key.',
  setup() {},
  play() {
    const changed = [], nights = [];
    for (const def of Object.values(CONTENT.bosses)) {
      if (!def.badNight) continue;
      nights.push(def.id);
      const bad = withBadNight(def);
      for (const [s, v] of Object.entries(def.skills)) for (const [k, n] of Object.entries(v)) {
        const v = bad.skills[s][k], sooner = NIGHT_SOONER.includes(k);
        if (!NIGHT_KEYS.includes(k) && !sooner && v !== n) changed.push(`${def.id} ${s} ${k}`);
        if (!sooner && v < n) changed.push(`${def.id} ${s} ${k} lower`);
        if (sooner && v !== n && !(Number.isInteger(v) && v >= 1 && v <= n)) changed.push(`${def.id} ${s} ${k} not a whole beat`);
      }
    }
    const refuse = (block) => { try { compileBosses(parse(`boss "x" icon="x" hp=1 contact=1 {\n flies windup=1 count=4\n bad-night {\n ${block}\n }\n}`, 'test.kdl')); return ''; } catch (e) { return e.message; } };
    const refused = { windup: refuse('flies windup=1.2'), shield: refuse('flies shield=40'), lower: refuse('flies count=3'), unknown: refuse('spin count=6'), fine: refuse('flies count=6') };
    const works = !changed.length && nights.includes('vacuum') && /raises only how many/.test(refused.windup) && /raises only how many/.test(refused.shield) && /only raises/.test(refused.lower) && /no "spin"/.test(refused.unknown) && refused.fine === '';
    return ok(works, { changed, nights, refused });
  },
});

story('bosses/bad-night-adds-an-attack', {
  about: 'attack "<name>" in a bad-night block is one the Boss has on a Bad Night only: its numbers join that night\'s skills and no plain fight\'s. A name the fight already has, or a setting that is not a number, is refused. Every one there is has its place on the attack scoreboard (NIGHT_ATTACKS).',
  setup() {},
  play() {
    const problems = [], extra = {};
    for (const def of Object.values(CONTENT.bosses)) {
      const own = Object.keys(def.badNight || {}).filter((s) => !def.skills[s]); if (own.length) extra[def.id] = own;
      for (const s of own) if (!withBadNight(def).skills[s]) problems.push(`${def.id} ${s} missing on its night`);
      if (own.sort().join() !== Object.keys(NIGHT_ATTACKS[def.id] || {}).sort().join()) problems.push(`${def.id}: ${own} against NIGHT_ATTACKS`);
    }
    const make = (block) => { try { return compileBosses(parse(`boss "x" icon="x" hp=1 contact=1 {\n flies windup=1 count=4\n bad-night {\n ${block}\n }\n}`, 'test.kdl')).x; } catch (e) { return e.message; } };
    const fine = make('attack "crush" windup=1 dmg=7'), bad = withBadNight(fine).skills, refused = [make('attack "flies" count=6'), make('attack "crush" dmg="big"'), make('attack dmg=7')];
    return ok(!problems.length && !fine.skills.crush && bad.crush.dmg === 7 && bad.flies.count === 4 && /already has one/.test(refused[0]) && /must be a number/.test(refused[1]) && /takes a name/.test(refused[2]), { problems, extra, refused });
  },
});

// The new world's four: act N's Boss joins at rank N, as the apartment's does. `play` counts what its raised attacks do, once plain and once on that rank
const wildNight = (kind, act, world, about, play) => story('bosses/bad-night-' + kind, {
  about: `Bad Night rank ${act} in the new world: ${about} The rank below leaves it plain, and the plain fight's numbers in content/bosses.kdl are untouched.`,
  [world]: true,
  setup() {},
  play() {
    const kept = JSON.stringify(CONTENT.bosses[kind].skills), night = (rank) => withDeep({ normal: 0 }, { normal: rank ? { badNight: rank } : {} }, () => { const got = play(CONTENT.bosses[kind], rank === act); const { run } = G(); return { depth: run.depth, on: run.mods.badNight.includes(kind), ...got }; });
    const plain = night(act - 1), bad = night(act);
    return ok(!plain.on && plain.depth === act - 1 && plain.fits && bad.on && bad.depth === act && bad.fits && JSON.stringify(CONTENT.bosses[kind].skills) === kept, { plain, bad });
  },
});
const nightOf = (def, bad) => (bad ? withBadNight(def) : def).skills;

wildNight('tanglecrown', 1, 'jungle', 'the Tanglecrown strikes 4 times in a row in place of 3 and its tail falls 4 times in place of 3, one more of each once it has shed; and it does its Stranglehold twice in its first 75 s, each time at the first chance it has once one is due, which it never does in the plain fight.', (def, bad) => {
  const S = nightOf(def, bad), B = tangleFight(), got = {};
  for (const name of ['strike', 'fell']) {
    startTangle(name, B); let most = 0; step(60 * 14, () => { most = Math.max(most, B.nth); return B.state === 'stalk'; }); got[name] = most;
    B.shedDone = true; got[name + 'Angry'] = B.times(B.skill(name)); B.shedDone = false;
  }
  const C = tangleFight(), { choose } = C, holds = []; let was = '', late = 0; C.choose = function (...a) { late += this.strangles(); return choose.apply(this, a); }; C.def = G().run.mods.badNight.includes('tanglecrown') ? withBadNight(def) : def;
  step(60 * 75, (f) => { if (C.state !== was && (was = C.state) === 'strangle') holds.push(+(f / 60).toFixed(1)); return holds.length > 1; });
  got.holds = holds; got.late = late; const held = holds.length === (bad ? 2 : 0) && !late;      // (how long its own attacks take goes by the roll: what it may not do is begin another while one is due)
  return { ...got, fits: held && got.strike === S.strike.times && got.fell === S.fell.times && got.strikeAngry === S.strike.rawTimes && got.fellAngry === S.fell.rawTimes && S.strike.times === (bad ? 4 : 3) && S.fell.times === (bad ? 4 : 3) };
});

wildNight('underbell', 2, 'mire', 'the Underbell brings down 5 arms in place of 4, all home again within a breath, and calls 12 sleeping bugs in place of 8; and she ends her first combo, and not her second, with Taken Back, which she never does in the plain fight.', (def, bad) => {
  const S = nightOf(def, bad), B = startUnder('fall'), marks = new Set(); let secs = 0;
  step(60 * 12, () => { for (const w of B.warn) if (w.floor.material.shape === 'strip') marks.add(w); secs = Math.max(secs, B.state === 'fall' ? B.st : 0); return B.state !== 'fall'; });
  const C = underFight(); let came = 0; const was = C.wake8.bind(C); stub(C, 'wake8', () => { was(); came = C.queue.length; });
  C.go('tear'); step(60 * 12, () => came);
  const E = underFight(), go = E.go, ends = []; E.def = G().run.mods.badNight.includes('underbell') ? withBadNight(def) : def; underHold(E, 0.62, 0.4); E.go = function (s) { if (s === 'limp' || s === 'takeback') ends.push(s); return go.call(this, s); }; E.goOn(); step(60 * 60, () => ends.filter((s) => s === 'limp').length > 1);
  return { arms: marks.size, secs: +secs.toFixed(2), came, ends: ends.join(' '), fits: ends.join(' ') === (bad ? 'takeback limp limp' : 'limp limp') && marks.size === (bad ? 5 : 4) && marks.size === S.fall.times && secs < S.breath.first && came === (bad ? 12 : 8) };
});

wildNight('stillclaw', 3, 'shore', 'the Stillclaw keeps up to 7 pieces of salt standing in place of 6, and throws 7 in place of 5 when it throws everything; and within 25 s of its first blow, and again within 75 s of that, it does Dead Still, which it never does in the plain fight.', (def, bad) => {
  const B = stillFight(); for (let i = 0; i < 10; i++) { B.salt.put([{ x: Math.sin(i) * 0.9 - 0.1, z: Math.cos(i) * 0.9 }, { x: Math.sin(i) * 0.9 + 0.1, z: Math.cos(i) * 0.9 }]); step(2); }
  const stand = B.salt.standing.length, C = startStill('throwing', { d: 0.95, a: 0.2 }), marks = new Set();
  step(60 * 16, () => { for (const w of C.warn) marks.add(w); return C.state !== 'throwing'; });
  const D = startStill('rest', { d: 0.95 }), looks = []; let was = ''; delete D.next; D.def = G().run.mods.badNight.includes('stillclaw') ? withBadNight(def) : def; step(60 * 100, (f) => { if (D.state !== was && (was = D.state) === 'stare') looks.push(+(f / 60).toFixed(1)); return looks.length > 1; });
  return { stand, thrown: marks.size, looks, fits: stand === (bad ? 7 : 6) && marks.size === (bad ? 7 : 5) && (bad ? looks[0] < 25 && looks[1] - looks[0] < 75 : !looks.length) };
});

wildNight('farbell', 4, 'coast', 'the Farbell grabs with 5 arms in a row in place of 4, 8 in place of 7 once the others stand up, each with an arm of its own, and lets 14 lights fall in place of 12; and it does Two of You twice in its first 76 s, each time before it rests again once one is due, which it never does in the plain fight.', (def, bad) => {
  const arms = (part) => { const B = startBell('grasp', { part }), on = new Set(); let lent = 0; step(60 * 10, () => { for (const q of B.strikes) if (q.what === 'grasp') on.add(q); const own = B.strikes.map((q) => q.arm).filter(Boolean); lent += own.length - new Set(own).size; return B.state !== 'grasp'; }); return lent ? -1 : on.size; };
  const first = arms(1), second = arms(2), C = startBell('drowned'); let falls = 0; const drop = C.fall.bind(C); stub(C, 'fall', (...a) => { falls++; return drop(...a); });
  step(60 * 14, () => C.state !== 'drowned');
  const D = bellFight(), { go } = D, twos = []; let was = '', late = 0; D.go = function (s) { late += s === 'rest' && this.twos(); return go.call(this, s); }; D.def = G().run.mods.badNight.includes('farbell') ? withBadNight(def) : def; D.goOn(); step(60 * 76, (f) => { if (D.state !== was && (was = D.state) === 'two') twos.push(+(f / 60).toFixed(1)); return twos.length > 1; });
  return { first, second, falls, twos, late, fits: twos.length === (bad ? 2 : 0) && !late && first === (bad ? 5 : 4) && second === (bad ? 8 : 7) && falls === (bad ? 14 : 12) };
});

story('words/bad-night', {
  about: 'bad-night: a rank lists its Bosses, each once, in the run\'s combined effects; naming a Boss with no bad-night block in content/bosses.kdl is a mistake caught when the Pressures load.',
  setup() {},
  play() {
    const m = newMods();
    PRESSURE_WORDS['bad-night'].make(['vacuum'])(m); PRESSURE_WORDS['bad-night'].make(['vacuum'])(m);
    const plain = JSON.parse(mods({})).badNight, picked = JSON.parse(mods({ badNight: 1 })).badNight;
    let bad = '';
    try { PRESSURE_WORDS['bad-night'].make(['nobody']); } catch (e) { bad = e.message; }
    return ok(m.badNight.join() === 'vacuum' && plain.length === 0 && picked.join() === 'vacuum,tanglecrown' && /no bad-night block/.test(bad), { once: m.badNight, plain, picked, bad });
  },
});

story('bosses/bad-night-clog', {
  act: 2,
  about: 'Bad Night rank 2: the Clog leaps 4 times in place of 3 (the ring wave still rolls from the last slam) and combs 4 waves of hair in place of 3, each with the plain fight\'s crouch, landing lock and comb windup; the Vacuum stays on its Bad Night too.',
  setup() {},
  play() {
    const fight = (set) => withDeep({ normal: 0 }, { normal: set }, () => {
      const run = G().run, was = run.carry;   // a later act takes its Pressures from what act 1 carried
      run.carry = { ...was, pressures: set };
      try {
      const B = clogFight(), S = B.def.skills, got = { vacuum: G().run.mods.badNight.includes('vacuum') };
      clogAgain(B, 'pinball', 0.75);
      let lastK = 0, waved = 0;
      step(60 * 8, () => { if (B.pin && B.pin.k > lastK) lastK = B.pin.k; if (B.wave && lastK) waved = lastK; return B.state === 'chase' && lastK >= S.pinball.count; });
      got.leaps = lastK; got.waveAfter = waved;
      clogAgain(B, 'comb', 0.75);
      let waves = 0;
      step(60 * 6, () => { if (B.comb) waves = Math.max(waves, B.comb.wave + 1); return B.state === 'chase'; });
      got.combs = waves;
      got.keep = [S.pinball.windup, S.pinball.lock, S.pinball.air, S.comb.windup, S.comb.next].join();
      return got;
      } finally { run.carry = was; }
    });
    const plain = fight({}), bad = fight({ badNight: 2 });
    return ok(plain.leaps === 3 && plain.combs === 3 && bad.leaps === 4 && bad.combs === 4 && bad.waveAfter === 4 && bad.keep === plain.keep && bad.vacuum && !plain.vacuum, { plain, bad });
  },
});

story('bosses/bad-night-shark', {
  act: 3,
  about: 'Bad Night rank 3: the Great White One dives 5 times in place of 4 (a pool from each) and keeps up to 8 pools in place of 6, its illusion too, every windup, track and tell as in the plain fight; the Vacuum and the Clog stay on their Bad Nights.',
  setup() {},
  play() {
    const fight = (set) => withDeep({ normal: 0 }, { normal: set }, () => {
      const run = G().run, was = run.carry;
      run.carry = { ...was, pressures: set };
      try {
        const B = sharkFight({ hurt: false }); holdJelly();
        const S = B.def.skills, got = { both: ['vacuum', 'clog'].every((b) => run.mods.badNight.includes(b)), ghost: B.ghost?.def === B.def };
        let pools = 0; const was = B.pool.bind(B); stub(B, 'pool', (...a) => { pools++; return was(...a); });
        B.begin('dive');
        step(60 * 20, () => B.phase === 'rest');
        got.dives = B.repeats; got.pools = pools; got.max = S.pools.max;
        got.keep = [S.dive.windup, S.dive.track, S.dive.tell, S.dive.active].join();
        return got;
      } finally { run.carry = was; }
    });
    const plain = fight({}), bad = fight({ badNight: 3 });
    return ok(plain.dives === 4 && plain.pools === 4 && plain.max === 6 && bad.dives === 5 && bad.pools === 5 && bad.max === 8 && bad.ghost && bad.both && bad.keep === plain.keep, { plain, bad });
  },
});
