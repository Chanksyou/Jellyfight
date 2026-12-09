// Stories: the Deep End (src/depth.js, content/pressures.kdl, docs/heat-pact/design.md). Depth 0 must stay today's
// game, a Pressure moves only its own number, and a run's Pressures are read once and carried.
// Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { CONTENT, compileMods, compilePressures } from '../content.js';
import { parse } from '../kdl.js';
import { newMods, PRESSURE_WORDS, TREASURE_WORDS } from '../words.js';
import { DEPTH_KEY, DEPTH_SET_KEY, chosenSet, choose, cleanSet, depthOf, depthRecords, runPressures } from '../depth.js';
import { EASY_KEY } from '../easy.js';
import { G, STORIES, asNewPlayer, fresh, near, ok, spawn, step, story, tp } from './kit.js';
import { bus } from '../events.js';

// Play with this Deep End save (open: the types that have won; set: each type's choice), then put the real one back
function withDeep(open, set, fn) {
  const keys = [DEPTH_KEY, DEPTH_SET_KEY, EASY_KEY], was = keys.map((k) => localStorage.getItem(k));
  try {
    localStorage.removeItem(EASY_KEY);
    localStorage.setItem(DEPTH_KEY, JSON.stringify({ v: 1, types: Object.fromEntries(Object.entries(open).map(([id, best]) => [id, { open: '2026-12-09T00:00:00.000Z', best, paid: best, tridents: {} }])) }));
    localStorage.setItem(DEPTH_SET_KEY, JSON.stringify(set));
    return fn();
  } finally {
    keys.forEach((k, i) => (was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i])));
  }
}
const mods = (pressures) => JSON.stringify(compileMods(new Set(), [], [], null, pressures));
const fields = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [k, JSON.stringify(v)]));

// --- the four Pressure words
story('words/bug-health', {
  about: 'bug-health: with Hard Backs at rank 2 a bug the night sends out has 1.4 times the Health it would have (the act\'s toughness times 1.4).',
  setup() {},
  play() {
    return withDeep({ normal: 0 }, { normal: { hardBacks: 2 } }, () => {
      fresh({ waves: true, elites: false });
      const { run, enemies } = G();
      step(60 * 20, () => enemies.list.some((e) => !e.dead && e.type !== 'nest'));
      const e = enemies.list.find((x) => !x.dead && x.type !== 'nest'), want = (run.stage.toughness || 1) * 1.4;
      const scale = e && e.maxHp / e.T.hp;
      return ok(e && Math.abs(scale - want) < 1e-6 && run.mods.bugHealth === 1.4, { bug: e?.type, scale, want });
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
  about: 'boss-health: with Big Finish at rank 2 the act\'s Boss comes with 1.4 times its Health.',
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
    return ok(plain > 0 && Math.abs(big - plain * 1.4) <= 1, { plain, big });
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
    return ok(got.none === 0 && got.quick === 2 && got.mix === 5 && got.top === all && all >= 20, { ...got, all });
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
      localStorage.setItem(DEPTH_SET_KEY, JSON.stringify({ normal: { hardBacks: 99, madeUp: 2, soreSpots: 0, thinSkin: 1.5 } }));
      const recs = depthRecords(), set = chosenSet('normal');
      return ok(Object.keys(recs).join() === 'normal' && recs.normal.best === 0 && JSON.stringify(set) === '{"hardBacks":3}' && JSON.stringify(cleanSet(null)) === '{}', { recs, set });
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
    const notAWord = refuses('pressure "a" name="A" icon="x" text="t" {\n rank depth=1 text="t" {\n heal-on-kill 1\n }\n}');
    const dodge = refuses('pressure "a" name="A" icon="x" text="t" {\n rank depth=1 text="t" {\n stat dodge 5\n }\n}');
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
