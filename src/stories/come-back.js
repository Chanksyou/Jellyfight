// Reasons to play another run: the death screen (how close it came, your best, the unlock you're
// nearest, Try again first), the Treasure book (collection.js: what you've found across runs) and a
// run kept across a closed tab (stages.js: Continue act N).
import { FEATS_KEY, GOAL, PEARLS_KEY, nextAward, unlockedAwards } from '../cosmetics.js';
import { FOUND_KEY, KINDS, isFound } from '../collection.js';
import { openTypes } from '../jelly-types.js';
import { EVOLUTIONS, TREASURES } from '../stats.js';
import { CONTENT } from '../content.js';
import { SAVE_KEY, STAGES, carried, currentAct, keepRun, keptRun, nav, peekAction } from '../stages.js';
import { G, V, act4, asPlayer, encoreFight, fresh, ok, spy, step, story, stub, toWorld } from './kit.js';

// run fn with these localStorage keys emptied, then put back what was there
function withEmpty(keys, fn) {
  const saved = keys.map((k) => localStorage.getItem(k));
  try { keys.forEach((k) => localStorage.removeItem(k)); return fn(); }
  finally { keys.forEach((k, i) => (saved[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, saved[i]))); }
}
// every act's boss beaten and 15 Elites: no jelly type left to unlock (jelly-types.js typeLock)
const allOpen = (feats = {}) => { localStorage.setItem(FEATS_KEY, JSON.stringify({ ...feats, elites: 15 })); localStorage.setItem(FOUND_KEY, JSON.stringify({ bosses: STAGES.map((st) => st.boss.kind) })); const { run } = G(); run.awardsBefore = unlockedAwards(); run.typesBefore = openTypes(); };   // as if open before this run, so no reveal screen
const modal = () => document.querySelector('.jf-modal');
// a board that takes any score and remembers a best of 9,999 (leaderboard.js's shape)
const fakeBoard = (posts) => ({ status: 'online', localBest: { score: 9999 }, mine: null, mineOf: () => null, keepBest: () => false, qualifies: () => true, cutoff: () => 0, post: (e) => { posts.push(e); return new Promise(() => {}); } });

story('end/death-pulls-you-back', {
  about: 'Dying shows how close it came (the boss\'s time still to come, or its Health left), your best score, and the unlock you\'re nearest (a picture of your jelly wearing it) with how far along you are; Try again is the big button, and Enter still submits the score.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, menus } = G();
    return withEmpty([FEATS_KEY, FOUND_KEY], () => {
      allOpen({ runs: 3, wins: 0, kills: 812 });
      const posts = [];
      stub(run, 'board', fakeBoard(posts));
      // before the boss: its time still to come
      run.t = run.duration - 42;
      run.phase = 'dead';
      run.endRun('You dried out', 'dead', 'Try again');
      const text = modal().innerText;
      const btns = [...modal().querySelectorAll('.btns button')];
      const bn = run.stage.boss.name, row = (t, l, v) => new RegExp(`${l}\\s*${v}`).test(t);
      const away = row(text, 'Time to', `${bn.replace(/^The /, 'the ')} · 0:42`) && !/So close/.test(text);
      const best = /Your best\s*9,999/.test(text);
      const unlock = /Next unlock\s*Golden laurel · 812 of 1,000 bugs/.test(text);
      const pictured = /^data:image/.test(modal().querySelector('.jf-stats .jf-unlock')?.src || '');   // your jelly wearing it
      const order = /Try again/.test(btns[0]?.textContent) && btns[0].classList.contains('go') && btns.some((b) => /Submit score/.test(b.textContent) && !b.classList.contains('go'));
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter' }));
      const entered = posts.length === 1;
      menus.close();
      // in the boss fight: its Health left
      stub(run, 'boss', { hp: 380, maxHp: 1000 });
      run.endRun('You dried out', 'dead', 'Try again');
      const left = row(modal().innerText, 'Health left', `${bn} · 38%`) && !/So close/.test(modal().innerText);
      menus.close();
      return ok(away && best && unlock && pictured && order && entered && left, { away, best, unlock, pictured, order, entered, left, text: text.slice(0, 300) });
    });
  },
});

story('end/death-names-the-nearest-jelly-goal', {
  about: 'A death names the locked jelly type nearest to opening as its "?" with only the requirement: "Finish act 1" for a player with nothing beaten, "Defeat N Elites · K to go" within 3 Elites, a tracked Wardrobe goal wins over it, and with no jelly in reach the Next unlock cosmetic row returns. A locked jelly\'s name never shows.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, menus } = G();
    return withEmpty([FEATS_KEY, FOUND_KEY, GOAL], () => {
      stub(run, 'board', fakeBoard([]));
      const die = () => { run.t = run.duration - 42; run.phase = 'dead'; run.endRun('You dried out', 'dead', 'Try again'); const t = modal().innerText, q = modal().querySelector('.jf-lockq')?.textContent; menus.close(); return { t, q }; };
      localStorage.setItem(FEATS_KEY, JSON.stringify({ runs: 3, kills: 812 }));
      const a = die(), act = /Next jelly\s*\?\s*Finish act 1/.test(a.t) && a.q === '?' && !/Fire Jelly|Next unlock/.test(a.t);
      localStorage.setItem(FOUND_KEY, JSON.stringify({ bosses: [STAGES[0].boss.kind] }));
      localStorage.setItem(FEATS_KEY, JSON.stringify({ runs: 3, kills: 812, elites: 1 }));
      const b = die(), elites = /Next jelly\s*\?\s*Defeat 3 Elites\s*· 2 to go/.test(b.t) && !/Ice Jelly/.test(b.t);
      const n = nextAward(); localStorage.setItem(GOAL, n.key + ':' + n.id);
      const c = die(), tracked = /Wardrobe/.test(c.t) && !/Next jelly/.test(c.t);
      localStorage.removeItem(GOAL);
      allOpen({ runs: 3, kills: 812 });
      const d = die(), fallback = /Next unlock/.test(d.t) && !/Next jelly/.test(d.t);
      return ok(act && elites && tracked && fallback, { act, elites, tracked, fallback, a: a.t.slice(0, 300), b: b.t.slice(0, 300), c: c.t.slice(0, 300) });
    });
  },
});

story('end/so-close-is-a-real-near-miss', {
  about: 'The recap says "So close" only for a death in the last 15 s before the boss arrives or with the boss at 10% Health or less; an early death says "Time to <boss>" with the time left, and a boss fight above 10% says the boss\'s Health left.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, menus } = G();
    const bn = run.stage.boss.name, text = () => modal().innerText;
    const die = () => { run.phase = 'dead'; run.endRun('You dried out', 'dead', 'Try again'); const t = text(); menus.close(); return t; };
    return withEmpty([FEATS_KEY], () => {
      stub(run, 'board', fakeBoard([]));
      run.t = run.duration - 200; const t1 = die(), early = new RegExp(`Time to\\s*${bn.replace(/^The /, 'the ')} · 3:20`).test(t1) && !/So close/.test(t1);
      run.t = run.duration - 10; const t2 = die(), ten = /So close\s*\S.* · 0:10/.test(t2);
      stub(run, 'boss', { hp: 500, maxHp: 1000 }); const t3 = die(); const half = new RegExp(`Health left\\s*${bn} · 50%`).test(t3) && !/So close/.test(t3);
      stub(run, 'boss', { hp: 80, maxHp: 1000 }); const t4 = die(); const low = new RegExp(`So close\\s*${bn} had 8% Health left`).test(t4);
      return ok(early && ten && half && low, { early, ten, half, low, t2: t2.slice(0, 200) });
    });
  },
});

story('end/first-recap-points-at-the-attack-pick', {
  about: 'A first run\'s recap has one line, "Next run: Choose how your attack grows", where Next unlock would be; a returning player\'s recap keeps Next unlock and has no such line.',
  setup() { fresh({ elites: false, firstRun: true }); },
  play() {
    const { run, menus } = G();
    return withEmpty([FEATS_KEY, FOUND_KEY], () => {
      allOpen({ runs: 3, wins: 0, kills: 812 });
      stub(run, 'board', fakeBoard([]));
      const die = () => { run.t = run.duration - 42; run.phase = 'dead'; run.endRun('You dried out', 'dead', 'Try again'); const t = modal().innerText; menus.close(); return t; };
      const first = die(), hooked = /Next run\s*Choose how your attack grows/.test(first) && !/Next unlock/.test(first);
      run.firstRun.active = false;
      const later = die(), kept = /Next unlock/.test(later) && !/Next run/.test(later);
      return ok(hooked && kept, { hooked, kept, first: first.slice(0, 300) });
    });
  },
});

story('book/finds-are-recorded', {
  about: 'A Treasure picked for the first time wears New! on its card, goes in the Treasure book and is listed on the end screen; the next time it\'s offered it isn\'t new. The book counts what\'s found and shows what a found one does when tapped; unfound ones stay ?. A dev run records nothing.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, menus } = G();
    return withEmpty([FOUND_KEY, FEATS_KEY], () => {
      const t = TREASURES.find((x) => x.id === 'lemon'), other = TREASURES.find((x) => x.id === 'bobbyPin');
      const pick = () => { modal().querySelector('.jf-card').click(); step(60); };
      run.offer('Pick', '', [t]);
      const newBadge = !!modal().querySelector('.jf-card .jf-new');
      pick();
      const recorded = isFound('treasures', 'lemon') && run.newFinds.some((n) => n.kind === 'treasures' && n.id === t.id && n.label === t.name);
      run.offer('Pick', '', [t]);
      const notNewAgain = !modal().querySelector('.jf-card .jf-new');
      pick();
      const once = run.newFinds.length === 1;
      // the book
      run.showBook(() => {});
      const text = modal().textContent;
      const count = new RegExp(`Treasures\\s*1 / ${TREASURES.filter((x) => !x.retired).length + CONTENT.evolutions.filter((x) => !x.retired).length}`).test(text);
      const cell = [...modal().querySelectorAll('.jf-book-grid button')].find((b) => b.textContent.includes(t.name));
      cell?.click();
      const reads = modal().querySelector('.say').textContent.includes(t.text);
      const unfound = modal().querySelectorAll('.jf-book-grid button:disabled').length > 50;
      modal().querySelector('[data-back]').click();
      const closed = !menus.open;
      // The end screen lists a new find next to a legacy label from a carried run.
      run.newFinds.push('🍒 Twin Cherries');
      stub(run, 'board', null);
      run.phase = 'dead';
      run.endRun('You dried out', 'dead', 'Try again');
      const listed = /New in your book\s*Lemon Slice, Twin Cherries/.test(modal().innerText)
        && [...modal().querySelectorAll('.ui-art')].some((el) => el.parentElement.textContent.includes(t.name));
      menus.close();
      // a dev run records nothing
      run.dev = true;
      run.offer('Pick', '', [other]);
      const devBadge = !!modal().querySelector('.jf-card .jf-new');
      pick();
      run.dev = false;
      const devSkipped = !isFound('treasures', 'bobbyPin');
      return ok(newBadge && recorded && notNewAgain && once && count && reads && unfound && closed && listed && !devBadge && devSkipped,
        { newBadge, recorded, notNewAgain, once, count, reads, unfound, closed, listed, devBadge, devSkipped });
    });
  },
});

story('book/progress-recent-and-rarity', {
  about: 'The Treasure book header says how many are found of the total, a Recently found row lists the last Treasures found newest first, and an unfound Treasure tile names its rarity in its colour.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G();
    return withEmpty([FOUND_KEY, FEATS_KEY], () => {
      ['lemon', 'bobbyPin', 'twinCherries'].forEach((id) => run.found('treasures', id));
      run.showBook(() => {});
      const head = modal().querySelector('.jf-found')?.textContent || '';
      const header = /^3 of \d+ found$/.test(head);
      const names = [...modal().querySelectorAll('.jf-recent button')].map((b) => b.textContent);
      const order = names.length === 3 && ['Twin Cherries', 'Bobby Pin', 'Lemon Slice'].every((n, i) => names[i].includes(n));
      const tinted = [...modal().querySelectorAll('.ui-tile.tint:disabled')].some((b) => /Common|Rare|Epic|Legendary/.test(b.textContent));
      return ok(header && order && tinted, { head, names, tinted });
    });
  },
});

story('book/every-entry-has-its-own-icon', {
  about: 'With everything found, every Treasure book entry (Treasures, evolutions, Elites, bosses; the Attack upgrades and Jellies pages aside) shows an icon of its own: none blank, none shared.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, menus } = G();
    return withEmpty([FOUND_KEY], () => {
      const calls = spy(run.ui, 'book');
      run.showBook(() => {});
      // find everything, then open it again
      const all = Object.fromEntries(KINDS.map((k) => [k, []]));
      for (const sec of calls[0][1]) {
        const base = sec.title === 'Treasures' ? 'treasures' : sec.title === 'Elites' ? 'elites' : sec.title === 'Bosses' ? 'bosses' : null;
        if (base) for (const it of sec.items) all[it.kind || base].push(it.id);   // (the Jellies page is judged by what is unlocked, not found)
      }
      all.upgrades.push(...CONTENT.upgrades.map((u) => u.id));   // (a locked jelly's Attack upgrades are not listed until it opens, which finding the bosses does)
      localStorage.setItem(FOUND_KEY, JSON.stringify(all));
      run.showBook(() => {});
      const upgradeNames = [...CONTENT.upgrades, ...Object.values(CONTENT.jellies)].map((u) => u.name);   // Attack upgrades and jelly types may share emoji: judged apart
      const cells = [...modal().querySelectorAll('.jf-book-grid:not(.jf-recent) button:not(.locked)')].filter((b) => !upgradeNames.some((n) => b.textContent.endsWith(n)));
      const icons = cells.map((b) => b.querySelector('.ic').textContent.replace(/\uFE0F/g, '').trim());
      menus.close();
      const allFound = cells.length > 80 && cells.every((b) => !b.disabled);
      const blank = cells.filter((b, i) => !icons[i] || icons[i] === 'undefined').map((b) => b.textContent);
      const shared = cells.filter((b, i) => icons.indexOf(icons[i]) !== i).map((b) => b.textContent);
      return ok(allFound && !blank.length && !shared.length, { entries: cells.length, allFound, blank, shared });
    });
  },
});

story('menu/treasure-book', {
  about: 'The main menu\'s 📖 Treasure book opens the book over the menu; Back returns to the menu.',
  setup() { fresh({ elites: false }); },
  play() {
    const over = document.querySelector('#g-over');
    over.hidden = false;
    over.querySelector('[data-act="book"]').click();
    const opened = over.hidden && /Treasure book/.test(modal().innerText) && !modal().hidden;
    modal().querySelector('[data-back]').click();
    const back = !over.hidden && modal().hidden;
    over.hidden = true;
    return ok(opened && back, { opened, back });
  },
});

story('menu/continue-a-kept-run', {
  about: 'Moving on to the next act keeps the run on the device; the act 1 menu then shows Continue act 2 (with its level and score) above Play, and it reloads into act 2 with the run carried. The run ending forgets it, and a dev run keeps nothing.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, menus, GAME } = G();
    const over = document.querySelector('#g-over'), btn = over.querySelector('.resume');
    const was = sessionStorage.getItem('jellyrun.act');
    let reloads = 0;
    stub(nav, 'reload', () => { reloads++; });
    try {
      return withEmpty([SAVE_KEY], () => {
        const none = (GAME.showKept(), btn.hidden);
        run.level = 7;
        run.actComplete(STAGES[1]);
        [...modal().querySelectorAll('.btns button')].find((b) => /On to act 2/.test(b.textContent)).click();
        menus.close();
        const k = keptRun(), kept = k?.act === 2 && k.carry.level === 7;
        GAME.showKept();
        const shown = !btn.hidden && /Continue act 2/.test(btn.textContent) && /Level 7/.test(btn.textContent) && btn.nextElementSibling === over.querySelector('.play');
        sessionStorage.removeItem('jellyrun.act');
        btn.click();
        const went = JSON.parse(sessionStorage.getItem('jellyrun.act') || 'null');
        const continues = reloads === 2 && went?.act === 2 && went.carry?.level === 7 && went.then?.continue;
        stub(run, 'board', null);
        run.phase = 'dead';
        run.endRun('You dried out', 'dead', 'Try again');
        menus.close();
        const forgotten = !keptRun();
        GAME.showKept();
        const hidden = btn.hidden;
        run.dev = true;
        run.actComplete(STAGES[1]);
        [...modal().querySelectorAll('.btns button')].find((b) => /On to act 2/.test(b.textContent)).click();
        menus.close();
        run.dev = false;
        const devKeepsNothing = !keptRun();
        return ok(none && kept && shown && continues && forgotten && hidden && devKeepsNothing, { none, kept, shown, continues, forgotten, hidden, devKeepsNothing, label: btn.textContent, went });
      });
    } finally {
      if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
    }
  },
});


story('menu/finished-runs-cannot-continue', {
  about: 'Death and victory erase the saved checkpoint and the tab carry before delayed end screens; returning to the menu cannot offer the finished run again. Unfinished runs remain resumable.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { run, GAME } = G(), over = document.querySelector('#g-over'), btn = over.querySelector('.resume');
    const was = sessionStorage.getItem('jellyrun.act');
    const saved = localStorage.getItem(SAVE_KEY), oldName = window.name;
    const seed = () => {
      keepRun(2, { level: 7 });
      sessionStorage.setItem('jellyrun.act', JSON.stringify({ act: 2, carry: { level: 7 }, then: { continue: true } }));
      window.name = JSON.stringify({ 'jellyrun.act': { act: 2, carry: { level: 7 } } });
      GAME.showKept();
    };
    const cleared = () => !keptRun() && !carried() && currentAct() === 1 && !peekAction() && !JSON.parse(window.name || '{}')['jellyrun.act']?.carry;
    stub(run, 'later', () => {});   // check before any delayed score screen can clear the save
    try {
      seed();
      const unfinished = !!keptRun() && !btn.hidden;
      run.die();
      const death = cleared();
      over.hidden = true;
      run.onMainMenu();
      await Promise.resolve();   // the menu's visibility observer refreshes Continue
      const menu = btn.hidden;
      seed();
      run.pendingLevels = 0;
      run.won();
      const victory = cleared() && run.victory.active;
      run.victory.cancel();
      seed();
      stub(run, 'stage', STAGES.at(-1));
      stub(run, 'boss', { center: () => run.player.position.clone() });
      run.onBossDead({ impact: false });
      const finalBoss = cleared();
      return ok(unfinished && death && menu && victory && finalBoss, { unfinished, death, menu, victory, finalBoss });
    } finally {
      run.victory.cancel();
      window.name = oldName;
      if (saved === null) localStorage.removeItem(SAVE_KEY); else localStorage.setItem(SAVE_KEY, saved);
      if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
      GAME.showKept();
      over.hidden = true;
    }
  },
});


story('act2/finished-run-main-menu-reloads-act-one', {
  act: 2,
  about: 'Ending a later act clears its checkpoint immediately; Main menu reloads Act 1 instead of restarting the old carried run in the current scene.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), was = sessionStorage.getItem('jellyrun.act');
    let reloads = 0;
    stub(nav, 'reload', () => { reloads++; });
    stub(run, 'later', () => {});
    try {
      return withEmpty([SAVE_KEY], () => {
        keepRun(2, { level: 7 });
        run.die();
        run.onMainMenu();
        return ok(reloads === 1 && !keptRun() && !carried() && currentAct() === 1, { reloads, checkpoint: keptRun(), carry: carried(), act: currentAct() });
      });
    } finally {
      if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
    }
  },
});

story('act2/reload-picks-up-the-act', {
  act: 2,
  about: 'Reloading a later act part way through comes back to the act as it stood (its clock, Health, kills, level, Treasures, a beaten Elite staying beaten, its chest still waiting, the same level-up cards still owed), never a fresh act with full Health; the run ending, or a dev run, keeps nothing to come back to.',
  setup() { fresh(); },
  play() {
    const { run } = G(), was = sessionStorage.getItem('jellyrun.act'), wasCarry = run.carry;
    stub(run, 'later', () => {});
    try {
      return withEmpty([SAVE_KEY], () => {
        // the act as it began: carried from act 1
        const start = { ...run.carryOver(), level: 4, score: 5000, logId: 'reload-story' };
        sessionStorage.setItem('jellyrun.act', JSON.stringify({ act: 2, carry: start, then: null }));
        keepRun(2, start);
        run.carry = start;
        // part way through: hurt, stronger, an Elite beaten and its chest left on the floor, cards open
        const t = TREASURES.find((x) => x.id === 'lemon').id, beat = run.stage.elites[0].kind;
        Object.assign(run, { t: 150, kills: 40, level: 6 });
        run.owned.add(t);
        run.health = 7;
        run.eliteLog.push([beat, 120]);
        run.placeTreasure(run.player.position.clone(), Infinity, 0);
        run.choosingCard = true;
        run.cardsOnOffer = [{ stat: 'regen', rarity: { id: 'rare' }, amount: 1 }];
        run.keepProgress();
        const kept = keptRun()?.carry?.mid?.t === 150 && carried()?.mid?.health === 7;
        // the reload: the page builds the run again from what the tab kept
        run.carry = carried();
        run.resumed = false;
        run.start();
        const back = run.t === 150 && run.health === 7 && run.kills === 40 && run.level === 6 && run.owned.has(t);
        const earlier = run.carry.score === 5000 && run.score() > 5000;
        const eliteStaysBeaten = !run.elites.list.some((e) => e.kind === beat);
        const chest = run.roomTreasures.filter((c) => c.active).length === 1;
        const cards = run.pendingLevels === 1 && run.owedCards[0]?.[0]?.stat === 'regen' && run.owedCards[0][0].rarity.id === 'rare';
        // a dev run writes nothing; dying forgets the act
        run.dev = true; run.t = 10; run.keepProgress(); run.dev = false;
        const devNothing = carried()?.mid?.t === 150;
        run.die();
        const gone = !keptRun() && !carried();
        return ok(kept && back && earlier && eliteStaysBeaten && chest && cards && devNothing && gone,
          { kept, back, earlier, eliteStaysBeaten, chest, cards, devNothing, gone, t: run.t, health: run.health, kills: run.kills });
      });
    } finally {
      run.carry = wasCarry; run.resumed = false;
      if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
    }
  },
});


// --- Reloads keep a run once, and only once (stages.js keepAct, Run.progress) ---
// the page reloading: the run is built again from what the tab kept (as act2/reload-picks-up-the-act)
function reloadRun(run) { run.carry = carried(); run.resumed = false; run.start(); }
const offered = () => [...document.querySelectorAll('.jf-modal .jf-card')].length;

story('act2/reload-with-a-treasure-pick-open-offers-the-same-pick', {
  act: 2,
  about: 'Reloading while a chest\'s Treasure pick is on screen comes back with that same pick (the same Treasures, not a fresh roll, its Re-spins used still used, a Store Coupon\'s extra pick still to come) once the act is back; taking one and reloading again offers nothing more, and the Treasure is kept once. A chest still opening when the page goes comes back as a chest.',
  setup() { fresh(); },
  play() {
    const { run } = G(), was = sessionStorage.getItem('jellyrun.act'), wasCarry = run.carry;
    stub(run, 'later', () => {});
    try {
      return withEmpty([SAVE_KEY], () => {
        const start = { ...run.carryOver(), level: 4, score: 5000, logId: 'reload-pick-story' };
        sessionStorage.setItem('jellyrun.act', JSON.stringify({ act: 2, carry: start, then: null }));
        keepRun(2, start);
        run.carry = start;
        // a chest touched and opening when the page goes
        const chest = run.placeTreasure(run.player.position.clone().add(V(0.3, 0, 0)), Infinity, 0);
        chest.opening = 0.05;
        run.keepProgress();
        reloadRun(run);
        const chestBack = run.roomTreasures.filter((c) => c.active && c.opening === null).length === 1;
        // the pick on screen when the page goes
        run.roomTreasures.forEach((c) => c.hide());
        run.pickTreasure('A Treasure!', 'Choose a Treasure.', 'room');
        const ids = run.offerLog.at(-1)[2].slice().sort().join();
        const opened = run.chestsOpened;
        run.keepProgress();
        run.ui.close();
        reloadRun(run);
        step(3);
        const again = run.ui.open && offered() > 0 && run.offerLog.at(-1)[2].slice().sort().join() === ids;
        const notCountedTwice = run.chestsOpened === opened;
        const pick = run.offerLog.at(-1)[2][0];
        document.querySelector('.jf-modal .jf-card')?.click();
        run.ui.close();
        const kept = run.owned.count(pick) >= 1;
        run.keepProgress();
        reloadRun(run);
        step(3);
        const once = !run.ui.open && run.owned.count(pick) === kept * 1;
        // a Store Coupon's first pick, Re-spun once, on screen when the page goes: its spin count and the extra pick come back too
        run.treasureMore = 1;
        run.dealTreasures('A Treasure!', 'Choose a Treasure.', 'room', run.couponNext('room', 1), false, 1);
        run.keepProgress();
        reloadRun(run);
        step(3);
        const spunKept = run.ui.open && run.treasureOnOffer?.spun === 1 && run.treasureOnOffer?.more === 1;
        document.querySelector('.jf-modal .jf-card')?.click();
        const coupon = run.ui.open && run.treasureOnOffer?.title === 'Store Coupon!';
        return ok(chestBack && again && notCountedTwice && kept && once && spunKept && coupon, { chestBack, again, notCountedTwice, kept, once, spunKept, coupon, ids, opened, now: run.chestsOpened });
      });
    } finally {
      run.ui.close(); run.carry = wasCarry; run.resumed = false;
      if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
    }
  },
});

story('act2/reload-during-the-act-change-goes-on-once', {
  act: 2,
  about: 'Moving on to act 3 keeps the run for act 3 straight away (the tab and the device), without the act 2 progress in it: reloading then, even twice, comes into act 3 once with the same level, score and Treasures, never back into act 2 and never with act 2\'s clock.',
  setup() { fresh(); },
  play() {
    const { run, menus } = G(), was = sessionStorage.getItem('jellyrun.act'), wasCarry = run.carry;
    let reloads = 0;
    stub(nav, 'reload', () => { reloads++; });
    stub(run, 'later', () => {});
    try {
      return withEmpty([SAVE_KEY], () => {
        const start = { ...run.carryOver(), level: 4, score: 5000, logId: 'reload-change-story' };
        sessionStorage.setItem('jellyrun.act', JSON.stringify({ act: 2, carry: start, then: null }));
        keepRun(2, start);
        run.carry = start;
        Object.assign(run, { t: 150, level: 6 });
        run.keepProgress();
        run.actComplete(STAGES[2]);
        [...modal().querySelectorAll('.btns button')].find((b) => /On to act 3/.test(b.textContent)).click();
        menus.close();
        const read = () => ({ act: currentAct(), carry: carried(), kept: keptRun() });
        const first = read();
        const second = read();   // a second reload reads the same: nothing was used up
        const goesOn = reloads === 1 && first.act === 3 && first.kept?.act === 3 && first.carry?.level === 6 && first.kept.carry.level === 6;
        const noOldClock = !first.carry?.mid && !first.kept?.carry?.mid;
        const same = JSON.stringify(first) === JSON.stringify(second);
        return ok(goesOn && noOldClock && same, { goesOn, noOldClock, same, act: first.act, kept: first.kept?.act, level: first.carry?.level });
      });
    } finally {
      run.carry = wasCarry; run.resumed = false;
      if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
    }
  },
});

story('menu/new-run-asks-before-replacing-a-kept-run', {
  about: 'With a run kept (Continue act 2), a new run in that world asks first, once the jelly and the world are picked ("Start a new run? Your act 2 run will be replaced."). Closing that, Back from the jelly pick, or a mouse lock the browser refuses all leave the kept run there; it goes only once the new run is really in play. Keep playing continues it.',
  setup() { fresh({ elites: false }); },
  async play() {
    const { mainMenu, picker } = G(), over = document.getElementById('g-over'), canvas = document.querySelector('canvas');
    const sheet = over.querySelector('.menu-fresh'), was = sessionStorage.getItem('jellyrun.act'), saved = localStorage.getItem(SAVE_KEY), back = asPlayer(true);
    let lockedBy = null, reloads = 0;
    Object.defineProperty(document, 'pointerLockElement', { configurable: true, get: () => lockedBy });
    stub(canvas, 'requestPointerLock', () => Promise.reject(new Error('refused')));
    stub(nav, 'reload', () => { reloads++; });
    const title = () => { picker.close(); mainMenu.show(); over.hidden = false; };
    const press = (sel) => over.querySelector(sel).click();
    try {
      {   // (withEmpty puts keys back before an await finishes)
        keepRun(2, { level: 7, score: 900 });
        title();
        const pickWorld = async () => { press('.play'); picker.play(); await toWorld('apartment'); };
        await pickWorld();
        const asked = !sheet.hidden && /Your act 2 run will be replaced/.test(sheet.textContent) && !picker.isOpen;
        press('.menu-fresh [data-act="sheet-close"]');
        const closed = sheet.hidden && !!keptRun();
        press('.play');
        const picking = picker.isOpen;
        picker.leave();   // Back from the jelly pick
        const backKeeps = !!keptRun() && !picker.isOpen;
        await pickWorld(); press('[data-act="fresh-go"]');
        await new Promise((r) => setTimeout(r, 0));
        const refusedKeeps = !!keptRun() && !over.querySelector('.lock-msg').hidden;
        lockedBy = canvas; document.dispatchEvent(new Event('pointerlockchange'));   // the lock lands: the new run is in play
        const goneInPlay = !keptRun();
        // Keep playing goes on with the kept run
        lockedBy = null;
        keepRun(2, { level: 7, score: 900 });
        title();
        await pickWorld(); press('[data-act="fresh-keep"]');
        const went = JSON.parse(sessionStorage.getItem('jellyrun.act') || 'null');
        const keeps = reloads === 1 && went?.act === 2 && went.then?.continue && sheet.hidden;
        return ok(asked && closed && picking && backKeeps && refusedKeeps && goneInPlay && keeps, { asked, closed, picking, backKeeps, refusedKeeps, goneInPlay, keeps });
      }
    } finally {
      if (saved === null) localStorage.removeItem(SAVE_KEY); else localStorage.setItem(SAVE_KEY, saved);
      delete document.pointerLockElement;
      back(); picker.close();
      if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
      sheet.hidden = true; over.querySelector('.ui-scrim').hidden = true; over.querySelector('.lock-msg').hidden = true;
      mainMenu.restore(); mainMenu.cancelLaunch(); mainMenu.home = false; over.classList.remove('menu-home'); over.hidden = true;
    }
  },
});

story('menu/title-says-when-the-browser-isnt-saving', {
  about: 'When the browser refuses to save (storage blocked, or full part way through a visit), the title says "This browser isn\'t saving progress" the next time it shows, once a tab; it goes once a run is in play.',
  setup() { fresh({ elites: false }); },
  play() {
    const { mainMenu } = G(), over = document.getElementById('g-over'), warn = over.querySelector('.save-warn');
    const seen = sessionStorage.getItem('jellyrun.saveWarned'), real = Storage.prototype.setItem;
    sessionStorage.removeItem('jellyrun.saveWarned');
    try {
      warn.hidden = true;
      mainMenu.show(); over.hidden = false;
      const fine = warn.hidden;   // saving works: nothing said
      over.hidden = true;
      Storage.prototype.setItem = function (k, v) { if (this === localStorage) throw new Error('QuotaExceededError'); return real.call(this, k, v); };
      over.hidden = false;
      return Promise.resolve().then(() => {   // the menu's visibility observer runs showKept
        const said = !warn.hidden && getComputedStyle(warn).display !== 'none';
        return ok(fine && said, { fine, said });
      }).finally(() => { Storage.prototype.setItem = real; });
    } finally {
      if (seen === null) sessionStorage.removeItem('jellyrun.saveWarned'); else sessionStorage.setItem('jellyrun.saveWarned', seen);
      setTimeout(() => { warn.hidden = true; mainMenu.restore(); mainMenu.home = false; over.classList.remove('menu-home'); over.hidden = true; }, 0);
    }
  },
});

// --- Act 1 keeps its place too (Run.keepProgress with no carry: the device's kept run, Continue act 1) ---
// the page reloaded and Continue act 1 pressed: the act comes back from the kept run
function continueAct1(run) {
  const k = keptRun();
  sessionStorage.setItem('jellyrun.act', JSON.stringify({ act: 1, scene: 1, carry: k.carry, then: { continue: true } }));
  run.carry = carried(); run.resumed = false; run.start();
}

story('menu/act-1-reload-picks-up-once', {
  about: 'Act 1 keeps its place like the later acts: a reload part way through offers Continue act 1 on the title, which comes back to the same clock, Health, level, Treasures, rerolls and owed level-up cards, in the same run (its run log id); once only: Try again after it is a new run. A dev run and a guided first run keep nothing.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run, GAME, mainMenu } = G(), was = sessionStorage.getItem('jellyrun.act'), over = document.getElementById('g-over'), btn = over.querySelector('.resume');
    stub(run, 'later', () => {});
    try {
      return withEmpty([SAVE_KEY], () => {
        const nothingYet = (run.keepProgress(), !keptRun());   // not under way yet: nothing kept
        run.logStarted = true;
        const t = TREASURES.find((x) => x.id === 'lemon').id, logId = run.logId;
        Object.assign(run, { t: 90, kills: 12, level: 3, rerolls: 0 });
        run.owned.add(t); run.health = 5;
        run.choosingCard = true;
        run.cardsOnOffer = [{ stat: 'regen', rarity: { id: 'rare' }, amount: 1 }];
        run.keepProgress();
        const k = keptRun(), kept = k?.act === 1 && k.carry.score === 0 && k.carry.mid?.t === 90;
        run.choosingCard = false;
        mainMenu.show(); over.hidden = false; GAME.showKept();
        const offered = !btn.hidden && /Continue act 1/.test(btn.textContent) && /Level 3/.test(btn.textContent);
        mainMenu.home = false; over.classList.remove('menu-home', 'menu-launching'); GAME.showKept();   // the pause menu in act 1: the save exists, the button stays off
        const notInPause = getComputedStyle(btn).display === 'none';
        mainMenu.restore(); over.hidden = true;
        continueAct1(run);
        const back = run.t === 90 && run.health === 5 && run.level === 3 && run.kills === 12 && run.owned.has(t) && run.rerolls === 0 && run.logId === logId;
        const cards = run.pendingLevels === 1 && run.owedCards[0]?.[0]?.stat === 'regen';
        const scoreOnce = !run.scoreParts().some(([k2]) => k2 === 'Earlier acts');
        run.start();   // Try again
        const fresh1 = run.t === 0 && !run.carry && run.level === 1 && run.logId !== logId;
        localStorage.removeItem(SAVE_KEY);
        run.logStarted = true; run.dev = true; run.keepProgress(); run.dev = false;
        const devNothing = !keptRun();
        const fr = run.firstRun; run.firstRun = { ...fr, active: true }; run.keepProgress(); run.firstRun = fr;
        const firstRunNothing = !keptRun();
        return ok(nothingYet && kept && offered && notInPause && back && cards && scoreOnce && fresh1 && devNothing && firstRunNothing,
          { nothingYet, kept, offered, notInPause, back, cards, scoreOnce, fresh1, devNothing, firstRunNothing, t: run.t });
      });
    } finally {
      run.carry = null; run.resumed = false;
      if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
      GAME.showKept();
    }
  },
});

story('menu/act-1-reload-cannot-deal-a-new-first-upgrade', {
  about: 'Reloading act 1 while the run\'s first Attack upgrade pick is on screen offers the same three upgrades again, never a fresh three; once one is taken a reload offers none, and the run has it once.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), was = sessionStorage.getItem('jellyrun.act');
    stub(run, 'later', () => {});
    try {
      return withEmpty([SAVE_KEY], () => {
        run.logStarted = true;
        run.pickUpgrade(null, () => run.resume());
        const ids = run.offerLog.at(-1)[2].slice().sort().join();
        run.keepProgress();
        continueAct1(run);
        step(3);
        const again = run.ui.open && run.offerLog.at(-1)[0] === 'upgrade' && run.offerLog.at(-1)[2].slice().sort().join() === ids;
        document.querySelector('.jf-modal .jf-card')?.click();
        run.ui.close();
        const took = run.upgrades.length === 1 ? run.upgrades[0] : null;
        run.keepProgress();
        continueAct1(run);
        step(3);
        const once = !run.ui.open && run.upgrades.length === 1 && run.upgrades[0] === took;
        return ok(again && !!took && once, { again, took, once, ids, upgrades: run.upgrades });
      });
    } finally {
      run.ui.close(); run.carry = null; run.resumed = false;
      if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
    }
  },
});

// --- A beaten Boss stays beaten (Run.bossFell, backToWin): the page closed before the next act loads ---
// Plays `go(run, turn, back)` with the run's delayed steps in hand: turn() lets the ones due happen and steps the game, back() is the page
// closed and Continue pressed. Bugs' and Boss's work is left out: `beat(run)` is the Boss at 0 Health with its win announced
const beat = (run) => { run.level = 40; stub(run, 'boss', { update: () => ({}), center: () => run.player.position.clone(), hp: 0, maxHp: 1, dispose() {} }); run.phase = 'boss'; run.t = run.duration + 40; run.bossStartT = run.duration; run.onBossDead({ impact: false, announced: true }); };
function afterBoss(go) {
  const { run } = G(), was = sessionStorage.getItem('jellyrun.act'), wasCarry = run.carry, due = [], keys = [FEATS_KEY, FOUND_KEY, PEARLS_KEY], had = keys.map((k) => localStorage.getItem(k));
  stub(run, 'later', (f) => due.push(f)); stub(run.evolutionReveal, 'begin', (e, b, done) => done?.());   // (a metamorphosis is over at once)
  const turn = () => { for (let i = 0; i < 6; i++) { due.splice(0).forEach((f) => f()); step(4); } };
  const back = () => {
    due.length = 0; run.ui.close();
    if (run.act === 1) return continueAct1(run);
    sessionStorage.removeItem('jellyrun.act');   // (a new tab)
    const k = keptRun(); sessionStorage.setItem('jellyrun.act', JSON.stringify({ act: k.act, scene: 1, carry: k.carry, then: { continue: true } }));
    reloadRun(run);
  };
  try { return withEmpty([SAVE_KEY], () => { run.logStarted = true; return go(run, turn, back); }); } finally {
    run.ui.close(); run.carry = wasCarry; run.resumed = false; keys.forEach((k, i) => (had[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, had[i])));
    if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
  }
}
const dealt = (run) => run.offerLog.at(-1)?.[2].slice().sort().join();
const take = () => modal().querySelector('.jf-card').click();

for (const [act, name] of [[1, 'menu/a-beaten-boss-stays-beaten'], [2, 'act2/a-beaten-boss-stays-beaten']]) story(name, {
  act: act > 1 ? act : undefined,
  about: 'A page closed any time after the Boss falls (as the cat comes to finish it, on the Legendary pick, on the Attack upgrade pick, on the "Act complete" screen) never fights that Boss again: Continue comes back to the same pick with the same cards, with the Boss\'s XP, score and Clean play, each pick taken once and the Boss paid for once, and from the "Act complete" screen on to the next act.',
  setup() { fresh({ elites: false }); },
  play: () => afterBoss((run, turn, back) => {
    if (act > 1) { const start = { ...run.carryOver(), score: 5000, logId: 'boss-story' }; sessionStorage.setItem('jellyrun.act', JSON.stringify({ act, carry: start, then: null })); keepRun(act, start); run.carry = start; }
    Object.assign(run, { kills: 12, level: 40, xp: 0, taken: 3 });   // (level 40: the Boss's XP is no level-up)
    run.keepProgress();
    const purse = run.purse;
    // closed as the Boss falls, its win not shown yet
    stub(run, 'boss', { center: () => run.player.position.clone(), hp: 0, maxHp: 1, dying: true, dispose() {} });
    Object.assign(run, { phase: 'boss', t: run.duration + 40, bossStartT: run.duration }); run.bossFell();
    const score = run.score(), pearls = JSON.parse(localStorage.getItem(PEARLS_KEY))?.pearls, at = { score, pearls };
    back();
    const won = run.bossWon && run.phase === 'boss' && run.score() === score && run.kills === 12 && run.taken === 3;
    turn();
    const xp = run.purse - purse, gift = run.ui.open && run.offerLog.at(-1)[0] === 'legendary', cards = dealt(run);
    // closed on the Legendary pick: the same three, one offer in the run log, and an Achievement earned still to be named
    run.newAchievements = [{ id: 'x', name: 'Dust Settles' }]; run.keepProgress(); back(); turn();
    const sameGift = run.offerLog.at(-1)[0] === 'legendary' && dealt(run) === cards && run.purse - purse === xp && run.offerLog.filter((o) => o[0] === 'legendary').length === 1;
    const owned = () => [...run.owned].length + run.evolved.length, had = owned();
    take(); turn();
    const upgrade = run.offerLog.at(-1)[0] === 'upgrade', three = dealt(run);
    // closed on the Attack upgrade pick: the same three, and no second Legendary
    back(); turn();
    const sameUpgrade = run.offerLog.at(-1)[0] === 'upgrade' && dealt(run) === three && owned() === had + 1;
    take(); turn();
    const done = /complete/i.test(modal()?.innerText || '') && /Dust Settles/.test(modal().innerText), k = keptRun();
    run.keepProgress();   // (the page going)
    const next = keptRun()?.act === act + 1 && !k.carry.mid && k.carry.upgrades.length === 1 && k.carry.score === run.score() && owned() === had + 1;
    // the tab reloaded on that screen: the screen again, nothing to pick
    const tab = act === 1 || (() => { run.ui.close(); reloadRun(run); turn(); return /complete/i.test(modal()?.innerText || '') && run.upgrades.length === 1 && keptRun().act === act + 1; })();
    // its button, reloaded or not, once the run has gone on in another tab: on with that one, not back to the start of the act
    const on = (() => { const went = []; stub(nav, 'reload', () => went.push(carried()?.level)); keepRun(act + 1, { ...keptRun().carry, level: 44 }); modal().querySelector('.jf-panel button.go, .btns button').click(); return went.join() === '44' && keptRun().carry.level === 44; })();
    const paidOnce = JSON.parse(localStorage.getItem(PEARLS_KEY)).pearls - pearls <= 1 && run.challenges.bosses.filter((b) => b === act).length === 1;   // (1: the 12 bugs)
    return ok(won && xp >= 30 && gift && sameGift && upgrade && sameUpgrade && done && next && tab && on && paidOnce, { at, won, xp, gift, cards, sameGift, upgrade, three, sameUpgrade, done, next, tab, on, paidOnce, pearls: localStorage.getItem(PEARLS_KEY), kept: k?.act });
  }),
});

act4('the-win-counts-as-the-encore-starts-to-fall', {
  about: 'The Encore\'s fall takes seconds, and the run is won before it: a page closed during it has the Boss beaten, the Achievements that opened, the win, its Pearls and your best score, and no kept run to fight it again. The end screen adds none of it twice.',
  setup() {},
  play() {
    const B = encoreFight({ beat: 10 }), { run } = G(), settled = spy(run, 'settleWin'), bests = [], back = asPlayer(true);
    stub(run, 'board', { ...fakeBoard([]), keepBest: (e) => { const best = e.score > Math.max(0, ...bests); bests.push(e.score); return best; } });
    try { return withEmpty([SAVE_KEY, FEATS_KEY, PEARLS_KEY], () => {
      const feat = () => { const f = JSON.parse(localStorage.getItem(FEATS_KEY) || '{}'); return [f.runs || 0, f.wins || 0].join(); };
      keepRun(4, run.carryOver());
      B.damage(B.hp + 1); step(3);
      const falling = !!B.falling && !B.dead, now = { won: run.bossWon, settled: settled.length, kept: !!keptRun(), counted: run.challenges.bosses.filter((b) => b === 4).length };
      const banked = feat(), best = bests.slice(), pearls = run.pearls, time = run.bossTime;
      run.flushFeats(); run.keepProgress(); const still = !keptRun();   // (the page going)
      step(60 * 8, () => run.bossDeadT); const dead = run.bossDeadT, same = run.bossTime === time;
      run.phase = 'won'; run.endRun('Run complete', '', 'Again', { parts: true });
      const end = { feats: feat(), pearls: run.pearls, best: /new best/i.test(modal().innerText), top: Math.max(...bests) }; run.ui.close();
      return ok(falling && now.won && now.settled === 1 && !now.kept && now.counted === 1 && still && dead && same && banked === '1,1' && best.length === 1 && best[0] > 0 && pearls > 0 && end.feats === '1,1' && end.pearls === pearls && end.best && end.top === best[0],
        { falling, now, still, dead, same, banked, best, pearls, end });
    }); } finally { back(); }
  },
});

story('menu/a-metamorphosis-cut-short-is-taken-once', {
  about: 'A page closed while the metamorphosis of an evolution from the Boss\'s Legendary pick plays comes back with the evolution and on to the Attack upgrade pick, never to a second Legendary.',
  setup() { fresh({ elites: false }); },
  play: () => afterBoss((run, turn, back) => {
    beat(run); turn();
    const evo = EVOLUTIONS.find((e) => run.forAttack(e)); stub(run.evolutionReveal, 'begin', () => {});   // (it never gets to its end)
    run.dealLegendary('x', 'x', () => {}, [evo], [evo]); modal().querySelector('.jf-card').click();
    back(); turn();
    const kind = run.offerLog.at(-1)?.[0];
    return ok(run.evolved.join() === evo.id && kind === 'upgrade' && run.ui.open, { evolved: run.evolved, kind });
  }),
});
