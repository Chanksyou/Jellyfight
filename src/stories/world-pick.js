// Stories: "Where will you wake?" (src/world-pick.js), the pick between the apartment and the new world after the jelly
// pick, and a new world run going on through its acts (src/stages.js WORLDS, src/run.js wildRun).
import { G, asNewPlayer, asPlayer, dismissStop, fresh, hintShown, near, ok, phone, step, story, stub, toWorld } from './kit.js';
import { bus } from '../events.js';
import { FirstRun, STOPS, isNewPlayer } from '../first-run.js';
import { SAVE_KEY, WILD_KEY, carried, forgetRun, goToWorld, keepRun, keepWild, keptRun, keptWild, nav, peekAction } from '../stages.js';
import { placeCard } from '../place-card.js';
import { juice } from '../juice.js';
import { FEATS_KEY, LIGHT, PEARLS_KEY, bank, buy, lifetime, needText, opened, unlocked, unlockedAwards } from '../cosmetics.js';
import { FOUND_KEY, isFound } from '../collection.js';
import { ACHIEVEMENTS_KEY, earnedAchievements } from '../achievements.js';
import { DEPTH_KEY, DEPTH_SET_KEY, choose, chosenSet, deepOpen, depthOf } from '../depth.js';
import { EASY_KEY } from '../easy.js';
import { typeLock } from '../jelly-types.js';
import { BEST_KEY } from '../leaderboard.js';
import { actScore } from '../score.js';

const over = () => document.getElementById('g-over'), sheet = () => over().querySelector('.menu-fresh');
const until = async (f) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 25)); return !!f(); };
const key = (code) => dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
const card = (id) => window.worlds.cards.find((c) => c.id === id).el;
// a world taken as a player does: a click on the card waiting only goes to it, one on the big card takes it
const take = (id) => { if (window.worlds.on !== id) card(id).click(); card(id).click(); };
const state = () => JSON.parse(sessionStorage.getItem('jellyrun.act') || 'null');
// from the title, Play and a jelly picked, as a returning player; f(again: the same once more, went: the addresses opened),
// then everything is put back. The mouse lock (desktop) is answered at once
async function picked(f) {
  const { mainMenu, picker, GAME, input } = G(), back = asPlayer(true), went = [], drag = input.drag;
  stub(juice, 'calm', true); stub(nav, 'open', (q) => went.push(q)); stub(nav, 'reload', () => went.push('reload')); input.drag = true;   // (Reduce effects: a card taken begins at once)
  const again = async () => { window.worlds?.close(); picker.close(); mainMenu.restore(); mainMenu.cancelLaunch(); mainMenu.show(); over().hidden = false; GAME.startRun(); picker.play(); return toWorld(); };
  try { await again(); return await f(again, went); } finally {
    window.worlds?.close(); picker.close(); back(); localStorage.removeItem(SAVE_KEY); localStorage.removeItem(WILD_KEY); forgetRun(); input.drag = drag;
    sheet().hidden = true; over().querySelector('.ui-scrim').hidden = true;
    mainMenu.restore(); mainMenu.cancelLaunch(); mainMenu.home = false; over().classList.remove('menu-home'); over().hidden = true;
  }
}

story('menu/where-will-you-wake', {
  about: 'The jelly pick leads to two cards, with Again, Little Light, the newest, on the left, tagged New and selected each time it opens: the big one, with Play. The apartment waits, smaller, on its right: a mouse over it changes nothing, a click, a swipe or the wheel goes to it without starting, and a second click takes it. The apartment starts the run here; Again, Little Light opens the jungle straight into play; Back goes to the jellies; the arrow keys move between the cards, and an Enter still held from the jelly pick takes neither.',
  setup() { fresh(); },
  play: () => picked(async (again, went) => {
    const W = window.worlds, { picker } = G();
    const shown = W.isOpen, covered = W.cards.every((c) => { const r = c.el.getBoundingClientRect(); return r.width > 200 && r.height > 150 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; });
    const wild = card('wild'), newest = W.on === 'wild' && document.activeElement === wild && wild.querySelector('.wp-new').textContent === 'New' && wild.querySelector('.wp-lead').textContent === 'The latest world. Start here.' && /New.*Start here/.test(wild.getAttribute('aria-label')) && !card('apartment').querySelector('.wp-new, .wp-lead');
    const width = (id) => card(id).getBoundingClientRect().width, shows = (id) => !!card(id).querySelector('.wp-play').offsetWidth;
    const big = card('wild').getBoundingClientRect().left < card('apartment').getBoundingClientRect().left && width('wild') > width('apartment') * 1.3 && shows('wild') && !shows('apartment');
    const mouse = (type, clientX) => card('apartment').dispatchEvent(new PointerEvent(type, { pointerType: 'mouse', movementX: 5, clientX, clientY: 300, bubbles: true }));
    mouse('pointerenter', 900); mouse('pointermove', 900); const hover = W.on;
    card('apartment').click(); const goes = W.isOpen && !W.chosen && W.on === 'apartment' && document.activeElement === card('apartment') && width('apartment') > width('wild') * 1.3 && shows('apartment') && !shows('wild');
    mouse('pointerdown', 500); mouse('pointerup', 700); card('apartment').click(); const drag = W.on === 'wild' && !W.chosen;
    W.root.dispatchEvent(new WheelEvent('wheel', { deltaY: 60 })); const wheel = W.on; W.root.dispatchEvent(new WheelEvent('wheel', { deltaY: -60 }));
    key('ArrowRight'); const right = W.on; key('ArrowLeft'); const left = W.on;
    const held = new KeyboardEvent('keydown', { code: 'Enter', repeat: true, bubbles: true, cancelable: true }); card('apartment').dispatchEvent(held);
    key('Escape'); const back = !W.isOpen && picker.isOpen;
    await again(); const anew = W.on; take('apartment'); const here = !W.isOpen && over().hidden && !went.length;
    await again(); take('wild'); const then = state();
    return ok(shown && covered && newest && big && hover === 'wild' && goes && drag && wheel === 'apartment' && anew === 'wild' && right === 'apartment' && left === 'wild' && held.defaultPrevented && back && here && /^\?jungle=\d+$/.test(went.join()) && then.world === 'jungle' && then.then?.continue && then.then.fresh && !then.carry,
      { shown, covered, newest, big, hover, goes, drag, wheel, anew, right, left, held: held.defaultPrevented, back, here, went, then });
  }),
});

story('first-run/play-opens-the-two-worlds', {
  about: 'A brand-new player\'s first Play shows the two worlds, with no jelly pick and Again, Little Light selected: Back is the title, the apartment starts their first run here, and Again, Little Light opens the jungle straight into play. Neither choice makes them any less new.',
  setup() { fresh(); },
  play: () => picked(async (again, went) => {
    const W = window.worlds, { picker, mainMenu, run, GAME } = G(), back = asPlayer(false);
    const open = async () => { W.close(); picker.close(); mainMenu.restore(); mainMenu.cancelLaunch(); mainMenu.show(); over().hidden = false; GAME.startRun(); const jellies = picker.isOpen; await toWorld(); return !jellies && !picker.isOpen && W.isOpen; };
    try {
      const shown = await open(), on = W.on; W.back.click(); const title = !W.isOpen && !picker.isOpen && mainMenu.home && !over().hidden;
      const there = await open(); take('wild'); const to = went.pop(), then = state();
      const twice = await open(); take('apartment'); const here = !W.isOpen && over().hidden && !went.length;
      run.start(); const first = run.firstRun.active && run.jelly === 'normal' && /apartment/.test(run.say.start) && isNewPlayer();
      return ok(shown && on === 'wild' && title && there && /^\?jungle=\d+$/.test(to) && then.then?.fresh && twice && here && first, { shown, on, title, there, to, then, twice, here, first });
    } finally { back(); }
  }),
});

phone('the-newest-world-comes-first', {
  about: 'On a phone too, Again, Little Light is the big card on the left. A tap on the apartment, or a swipe, goes to it without starting; a tap on the big card takes it. The second tap of a double tap on Play does nothing.',
  setup() { fresh(); },
  play: () => picked(async (again, went) => {
    const W = window.worlds, box = (id) => card(id).getBoundingClientRect(), a = box('wild'), b = box('apartment');
    const first = W.on === 'wild' && a.right <= b.left && a.width > b.width * 1.3 && b.right <= innerWidth;
    W.openedAt = performance.now(); card('apartment').click(); const early = W.on; W.openedAt = -1e4;
    const swipe = (from, to) => { const at = (type, clientX) => card('wild').dispatchEvent(new PointerEvent(type, { pointerType: 'touch', clientX, clientY: 200, bubbles: true })); at('pointerdown', from); at('pointerup', to); };
    swipe(400, 250); const on = W.on; swipe(250, 400); const back = W.on; swipe(300, 310); const still = W.on, open = W.isOpen && !W.chosen;
    W.root.dispatchEvent(new PointerEvent('pointerdown')); take('apartment'); const here = !W.isOpen && over().hidden && !went.length;
    await again(); take('wild'); const there = /^\?jungle=\d+$/.test(went.join());
    return ok(first && early === 'wild' && on === 'apartment' && back === 'wild' && still === 'wild' && open && here && there, { first, early, on, back, still, open, here, there, went });
  }),
});

story('wild/a-first-run-is-shown-how-to-play', {
  about: 'A brand-new player who picks Again, Little Light gets the same guided first run in the jungle, as the Normal jelly and with no Attack upgrade pick: an opening about the jungle (not the apartment), then the stops for swimming, XP, the first corrupted stump (right by them: 4 hits), the Treasure it leaves, jumping and the map, which says what the next one\'s mark is and that it stays. Picked up after a reload, it gets no second gift.',
  jungle: true,
  setup() { fresh(); },
  play() {
    const { run, teach } = G(), said = {};
    const real = asNewPlayer(() => { run.start(); return run.firstRun.active && run.jelly === 'normal'; });
    fresh({ elites: false, firstRun: true, stops: true, treasures: true }); run.startPicked = false;
    step(60 * 40, hintShown); const opening = hintShown(), noPick = !run.ui.open;   // (once the Elderbell has let it go)
    let gift = false;
    for (let i = 0; i < 60 * 100 && !said.blightMap; i++) {
      step(1); gift ||= run.blight.active && run.blight.gift;
      if (said.blight && run.blight.active && i % 30 === 0) run.enemies.applyDamage(run.blight.entry, 1, '#fff');
      for (const c of run.roomTreasures) if (said.treasure) c.hide();
      if (!said.xp && i % 300 === 0) bus.emit('enemy_killed', { targetId: 9999, pos: near(0.2, 0), r: 0.02, xp: 1 });
      if (teach.open) { const id = Object.keys(STOPS).find((k) => !run.firstRun.taught.has(k) && [].concat(STOPS[k].text(run.touch, k.startsWith('blight') ? run.blight.name : run.stage.treasures.stay)).join(' ') === teach.card.querySelector('.teach-text').textContent); said[id || 'other'] = teach.card.querySelector('.teach-text').textContent; dismissStop(); }
    }
    // the page reloaded now: the gift has come, so the next Treasure is no gift, and the map stays
    const M = JSON.parse(JSON.stringify(run.progress())); run.firstRun = new FirstRun(true); run.resumeAct(M);
    const again = run.firstRun.giftGiven && run.firstRun.mapShown;
    const order = Object.keys(said).join();
    return ok(real && noPick && /The Elderbell made you/.test(opening) && !/apartment/i.test(opening + Object.values(said)) && ['move', 'xp', 'blight', 'treasure', 'jump', 'blightMap'].every((k) => said[k]) && !said.other && gift && /stays until you break it/.test(said.blightMap) && again, { again, real, noPick, opening, order, said, gift });
  },
});

story('menu/each-world-keeps-its-own-run', {
  about: 'With a run kept in each world, the title offers the one played last. A world picked for a new run asks only about its own kept run, and Keep playing goes on with that one on the land it grew; Start fresh begins a new one there and leaves the other world\'s run alone.',
  setup() { fresh(); },
  play: () => picked(async (again, went) => {
    const W = window.worlds, { GAME } = G(), btn = over().querySelector('.resume'), press = (a) => sheet().querySelector(`[data-act="${a}"]`).click();
    keepRun(2, { level: 7, score: 900 }); await new Promise((r) => setTimeout(r, 5)); keepWild(77, { level: 9, score: 0 }, 'shore');
    await again(); GAME.showKept(); const last = btn.innerText, plain = sheet().hidden;
    take('wild'); const wild = !sheet().hidden && /Your run in the Salt Flats/.test(sheet().innerText) && !went.length;
    press('fresh-keep'); const on = went.pop(), to = state();
    await again(); take('wild'); press('fresh-go'); const anew = went.pop();
    await again(); take('apartment'); const home = !sheet().hidden && /Your act 2 run/.test(sheet().innerText);
    press('fresh-go'); const left = !keptRun() && keptWild()?.seed === 77 && over().hidden;
    return ok(/Continue in the Salt Flats/.test(last) && plain && wild && on === '?shore=77' && to.carry.level === 9 && /^\?jungle=/.test(anew) && home && left, { last, plain, wild, on, to, anew, home, left });
  }),
});

story('menu/the-world-cards-come-alive', {
  about: 'Both cards draw a moving picture (the photographs, their depth and the shaders load and build), and with Reduce effects each is drawn once and holds still.',
  setup() { fresh(); },
  play: () => picked(async () => {
    const W = window.worlds, lit = await until(() => W.cards.every((c) => c.drawn)), sum = (c) => { const d = c.ctx.getImageData(0, 0, c.canvas.width, c.canvas.height).data; let s = 0; for (let i = 0; i < d.length; i += 404) s = (s * 31 + d[i]) >>> 0; return s; };
    const still = W.cards.map(sum); await new Promise((r) => setTimeout(r, 200)); const holds = W.cards.every((c, i) => sum(c) === still[i]);
    const moved = W.cards.map((c, i) => { W.draw(c, 3.1); return sum(c) !== still[i]; });
    W.close(); const freed = W.cards.every((c) => !c.mat);
    return ok(lit && holds && moved.every(Boolean) && freed, { lit, holds, moved, freed });
  }),
});

// a real new world run under way on this page (wildRun: no Dev tools had a hand in it), grown a little; f(run, went), then as it was
async function wildRun(f) {
  const { run } = G(), back = asPlayer(true), went = [], was = sessionStorage.getItem('jellyrun.act'), carry = run.carry;
  stub(nav, 'open', (q) => went.push(q)); stub(nav, 'reload', () => went.push('reload'));
  try {
    run.carry = null; run.start(); run.startPicked = true;
    run.level = 9; run.stats.bubbleDamage += 5; run.stats.health += 11; run.owned.add('redEnvelope'); run.upgrades.push('kept-upgrade');
    return await f(run, went);
  } finally {
    run.ui.close(); G().picker.close(); back(); localStorage.removeItem(SAVE_KEY); localStorage.removeItem(WILD_KEY);
    if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
    run.carry = carry; run.resumed = false; run.start(); fresh();
  }
}
const button = (run, text) => [...run.ui.modal.querySelectorAll('button')].find((b) => text.test(b.textContent));

story('wild/the-jungle-leads-on-to-the-bog', {
  about: 'Its Boss beaten, a new world run goes straight on to act 2, the Acidic Bog, with no screen between: the bog\'s own card says in one small line how the jungle went. It is on land of its own, with everything the jelly has: level, stats, Treasures and Attack upgrades, and it is kept there to be gone on with. A run the Dev tools touched goes on too, but is never kept.',
  jungle: true,
  setup() { fresh(); },
  play: () => wildRun(async (run, went) => {
    const real = run.wildRun && run.act === 1; run.bossWon = true;
    const next = run.nextAct; run.t = 432; run.newAchievements = [{ name: 'Dust Settles' }]; run.actComplete(next); const shut = !run.ui.open;
    const to = went.pop(), c = state(), k = keptWild();
    const same = c.world === 'mire' && c.then.continue && c.carry.level === 9 && c.carry.stats.health === run.stats.health && c.carry.stats.bubbleDamage === run.stats.bubbleDamage && c.carry.owned.some(([id]) => id === 'redEnvelope') && c.carry.upgrades.includes('kept-upgrade');
    const keeps = k?.world === 'mire' && to === `?mire=${k.seed}` && k.carry.level === 9 && !keptRun();
    localStorage.removeItem(WILD_KEY); run.devRun(); run.actComplete(next);
    const card = document.getElementById('loading'), was = [card.className, card.dataset.place, card.hidden]; 
    sessionStorage.setItem('jellyrun.act', JSON.stringify({ ...state(), world: 'jungle' })); placeCard.open('mire'); const says = card.querySelector('.pc-behind').textContent; placeCard.fail(); card.querySelector('.place-card').remove(); [card.className, card.dataset.place, card.hidden] = was;
    const tools = !run.wildRun && /^\?mire=/.test(went.pop()) && !keptWild();
    return ok(real && shut && says === `7:12 · Level 9 · Score ${run.score().toLocaleString()} · Achievement: Dust Settles` && same && keeps && tools, { real, shut, says, to, same, keeps, tools });
  }),
});

story('wild/a-beaten-act-never-replaces-the-next', {
  about: 'The jungle\'s Boss beaten: the bog is kept, and the page goes on to that same bog. Whatever the jungle still plays or saves till the page has gone leaves the bog kept, on the same land.',
  jungle: true,
  setup() { fresh(); },
  play: () => wildRun(async (run, went) => {
    goToWorld('jungle', null, { carry: { ...run.carryOver(), score: 0, act1: true } }); run.carry = carried();   // (a tab gone on with: it has a copy of its own)
    went.length = 0; run.bossWon = true; run.bossTime = 40; run.actComplete(run.nextAct); const k = keptWild(), bog = k?.world === 'mire';
    const goes = went.join() === `?mire=${k.seed}` && !run.ui.open;
    step(4); run.keepProgress();   // (the page still up a moment, or closed there)
    const held = keptWild()?.world === 'mire' && keptWild().seed === k.seed && went.length === 1;
    return ok(bog && goes && held, { bog, goes, held, went, now: keptWild()?.world });
  }),
});

story('wild/a-run-is-picked-up-and-ends', {
  about: 'A new world run is kept as it is played and comes back where it stood, on the same land. Dying ends it: nothing is kept, the apartment\'s kept run is untouched, the summary shows the score, Run details shows Pearls, and Main menu goes back to the title, on the apartment\'s page.',
  jungle: true,
  setup() { fresh(); },
  play: () => wildRun(async (run, went) => {
    keepRun(2, { level: 7, score: 900 });
    run.t = 120; run.health = 20; run.keepProgress(); const k = keptWild(), kept = k?.world === 'jungle' && k.seed === G().APT.seed;
    run.carry = k.carry; run.resumed = false; run.start();
    const back = run.t === 120 && run.level === 9 && run.health === 20 && run.owned.has('redEnvelope') && run.startPicked && run.wildRun;
    run.die(); const open = await until(() => run.ui.open && button(run, /Try again/)), says = run.ui.modal.innerText;
    const gone = !keptWild() && keptRun()?.act === 2;
    button(run, /Run details/).click();
    const details = run.ui.modal.innerText;
    button(run, /^Back$/).click();
    button(run, /Main menu/).click(); const home = went.pop(), to = state();
    return ok(kept && back && open && gone && /Score/.test(says) && /Pearls/.test(details) && !/Dev run/.test(details) && home === '' && !to.world && !to.then && !to.carry, { kept, back, open, gone, says: says.slice(0, 200), details: details.slice(0, 200), home, to });
  }),
});

story('wild/retry-after-last-pulse', {
  about: 'Try again starts fresh in the jungle after the pearl reforms. The finished run is not carried over.',
  jungle: true,
  setup() { fresh(); },
  play: () => wildRun(async (run, went) => {
    run.die(); key('Space');
    button(run, /Try again/).click();
    const opened = await until(() => went.length), to = state();
    return ok(opened && went.length === 1 && /^\?jungle=/.test(went[0]) && to.world === 'jungle' && to.then?.fresh && to.then.continue && !to.carry, { went, to });
  }),
});

// what a run here saves, from an empty save: `rows` the run log's. Everything is put back after
async function saving(f) {
  const keys = [FEATS_KEY, PEARLS_KEY, FOUND_KEY, ACHIEVEMENTS_KEY, DEPTH_KEY, BEST_KEY, EASY_KEY], was = keys.map((k) => localStorage.getItem(k));
  try {
    return await wildRun(async (run) => {
      const rows = [], start = (carry, tools) => {
        keys.forEach((k) => localStorage.removeItem(k)); rows.length = 0;
        run.carry = carry; run.resumed = false; run.start(); run.startPicked = true; if (tools) run.devRun();
        stub(run, 'telemetryDisabled', false); stub(run, 'board', { runLog: {}, status: 'offline', saveRun: (row) => rows.push(row), keepBest: (e) => { localStorage.setItem(BEST_KEY, JSON.stringify(e)); return true; } });
        run.logStarted = !run.dev;
      };
      const saved = () => keys.filter((k) => (k === DEPTH_KEY ? deepOpen(run.jelly) : localStorage.getItem(k) !== null));   // (the Deep End's first read writes an empty record)
      return f(run, start, rows, saved);
    });
  } finally { keys.forEach((k, i) => (was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i]))); }
}
// an Elite and the Boss of this act beaten, as the fights end them
function beat(run) {
  const e = run.elites.list[0]; run.eliteDefeated(e); run.kills += 40; run.t = run.duration + 60; run.bossStartT = run.duration;
  run.boss = { center: () => run.player.position.clone(), dispose() {}, hp: 0, maxHp: 1, outro: 1e9 }; run.onBossDead({ impact: false, announced: true }); run.finishChallengeBoss();
  return e.kind;
}

for (const [world, act] of [['jungle', 1], ['coast', 4]]) story(`${world === 'jungle' ? 'wild' : world}/a-real-run-counts`, {
  about: `A real new world run counts as the apartment's does (act ${act}): its Elite and Boss are remembered, its Pearls are paid at the same rates, its log names its world and its own act, adds up to its score, and ${act === 4 ? 'its win opens the jelly type\'s Deep End' : 'its act 1 opens what act 1 opens'}. No Achievement about the apartment's own Bosses is given for it. The same with Dev tools${act === 4 ? ', or the act opened by its own address,' : ''} saves nothing.`,
  [world]: true,
  setup() { fresh(); },
  play: () => saving(async (run, start, rows, saved) => {
    const carry = () => (act === 1 ? null : { ...first, light: true, score: 9000, challenges: { ...first.challenges, eligible: true, bosses: [1, 2, 3], perfect: [] } });
    run.carry = null; run.start(); const first = run.carryOver();
    start(carry()); const real = !run.dev && run.wildRun, kind = beat(run);
    const early = act !== 4 || deepOpen(run.jelly); if (act === 4) { run.phase = 'won'; run.settleWin(); }   // (open as the Boss falls: a page closed during the ending keeps it)
    if (act === 4) run.bankRun(true); else run.flushFeats();   // (the end screen: the win was banked as the Boss fell, and is not again)
    run.recordRun(act === 4 ? 'won' : 'next-act');
    const L = lifetime(), row = rows.at(-1), d = row?.details || {}, boss = run.stage.boss.kind;
    const paid = 3 + 10 + 25 + 4 + (act === 4 ? 5 + 20 : 0);   // an Elite, a Boss and its first time, 41 bugs, a run ended and won
    const pearls = bank().pearls, counts = L[`elite_${kind}`] === 1 && L.elites === 1 && L.kills === 41 && isFound('bosses', boss) && isFound('elites', kind) && pearls === paid;
    const logged = row?.act === act && d.world === 'light' && row.outcome === (act === 4 ? 'won' : 'next-act') && row.score === run.score() && row.score - (run.carry?.score || 0) === actScore({ ...d.score, act, world: d.world, won: true, elites: d.elitesBeaten });
    const opens = act === 4 ? early && !!run.deepWin : typeLock('fire') === null && /the Vacuum/.test(needText({ boss: 'vacuum' }));
    const score = run.score(), own = Object.keys(earnedAchievements()), apart = !['dust-settles', 'plunged', 'bigger-boat', 'rough-crowd'].some((id) => own.includes(id));
    const quiet = [];
    for (const [c, tools] of [[carry(), true], ...(act === 4 ? [[null, false]] : [])]) { start(c, tools); beat(run); if (act === 4) { run.phase = 'won'; run.settleWin(); } run.flushFeats({ runs: 1, wins: 1 }); run.recordRun('won'); quiet.push([run.dev, rows.length, saved().join()]); }
    return ok(real && counts && logged && opens && apart && quiet.every(([dev, n, kept]) => dev && !n && !kept), { real, L, pearls: [pearls, paid], row: row && [row.act, row.outcome, row.score, score, d.world], opens, own, quiet });
  }),
});

story('wild/a-real-run-opens-its-looks', {
  about: 'The new world\'s cosmetics open by what a real run there does: beating an Elite puts its look up for sale, for Pearls, and beating the Tanglecrown gives the Tangled crown. The same run with Dev tools opens nothing.',
  jungle: true,
  setup() { fresh(); },
  play: () => saving(async (run, start) => {
    start(null, true); beat(run); run.flushFeats({ runs: 1 }); const tools = [...opened(), ...unlockedAwards()];
    start(null); const before = opened().length, kind = beat(run); run.flushFeats({ runs: 1 });
    const sale = opened(), due = Object.entries(LIGHT).flatMap(([key, ids]) => Object.entries(ids).filter(([, r]) => r.opens && Object.keys(r.opens).join() === `elite_${kind}`).map(([id]) => `${key}:${id}`));
    const [key, id] = sale[0]?.split(':') || [], poor = !buy(key, id); localStorage.setItem(PEARLS_KEY, JSON.stringify({ pearls: 999, bought: [] }));
    const bought = buy(key, id) && unlocked(key, id);
    return ok(!tools.length && !before && due.length && sale.join() === due.join() && poor && bought && unlocked('top', 'tanglecrown'), { kind, tools, before, sale, due, poor, bought });
  }),
});

story('wild/bad-night-counts', {
  about: 'The Deep End works the same in the new world: every Pressure chosen counts there in full, Bad Night too (its four Bosses each have one).',
  jungle: true,
  setup() { fresh(); },
  play: () => saving(async (run, start) => {
    start(null); const set = { hardBacks: 2, badNight: 4 }, old = localStorage.getItem(DEPTH_SET_KEY);
    localStorage.setItem(DEPTH_KEY, JSON.stringify({ v: 1, types: { [run.jelly]: { open: '2026-12-26T00:00:00.000Z', best: 0, paid: 0, tridents: {} } } })); choose(run.jelly, set);
    try {
      run.carry = null; run.start(); const at = [run.depth, JSON.stringify(run.pressures)];
      return ok(at.join() === '6,{"hardBacks":2,"badNight":4}' && depthOf(chosenSet(run.jelly)) === 6, { at, chosen: chosenSet(run.jelly) });
    } finally { if (old === null) localStorage.removeItem(DEPTH_SET_KEY); else localStorage.setItem(DEPTH_SET_KEY, old); }
  }),
});

story('wild/start-fresh-is-a-new-run', {
  about: 'With a kept run picked up behind the title (a reload of its page), Play, the same jelly, the same world and Start fresh begin a new run at level 1, not the old one again.',
  jungle: true,
  setup() { fresh(); },
  play: () => picked(async (again) => {
    const { run } = G(); run.carry = null; run.start(); run.startPicked = true; run.level = 9; run.t = 120; run.keepProgress();
    run.carry = keptWild().carry; run.resumed = false; run.start(); const old = run.level === 9 && run.t === 120;
    await again(); take('wild'); const asked = !sheet().hidden; sheet().querySelector('[data-act="fresh-go"]').click();
    const out = { old, asked, level: run.level, t: run.t, kept: !!keptWild(), playing: over().hidden }; fresh();
    return ok(old && asked && out.level === 1 && out.t === 0 && !out.kept && out.playing, out);
  }),
});

story('mire/a-reload-after-the-run-is-over', {
  about: 'An act 2 page reloaded once its run is over (nothing carried) offers the pick of a world like the title does, and Again, Little Light begins in the jungle. Its title offers a kept run too.',
  mire: true,
  setup() { fresh(); },
  play: () => picked(async (again, went) => {
    const { GAME } = G(); take('wild'); const to = went.pop();
    keepWild(77, { level: 9, score: 0 }, 'shore'); await again(); GAME.showKept(); const offers = !over().querySelector('.resume').hidden;
    return ok(/^\?jungle=\d+$/.test(to) && offers, { to, offers });
  }),
});

// what an Elite's death wakes in the land stays awake when the run is picked up
for (const [world, name] of [['shore', 'Salt Flats'], ['coast', 'Morrow Sands']]) story(`${world}/a-run-picked-up-finds-it-awake`, {
  about: `A run picked up in the ${name} with one Elite beaten finds that Elite gone and what it held back already let go, and the other two as they were, with no opening again. Walked into from the act before, it has its opening, and no pick after it. The act opened by its own address is only a visit, not a real run.`,
  [world]: true,
  setup() { fresh(); },
  play: () => wildRun(async (run) => {
    const J = G().APT.jungle, first = run.stage.elites[0], on = () => [...(J.waking || J.freeing)], carry = run.carryOver(), visit = !run.wildRun && !carry.light;
    J.sleep(); run.carry = { ...carry, light: true, mid: { ...run.progress(), t: 90, eliteLog: [[first.kind, 60]] } }; run.resumed = false; run.start(); G().GAME.step(1 / 60);
    const awake = on(), left = run.elites.list.map((e) => e.spec.kind), real = run.wildRun && run.act === (world === 'shore' ? 3 : 4);
    const again = J.opening.on || !run.startPicked; run.carry = { ...carry, light: true }; run.start(); G().GAME.step(1 / 60);
    const opens = J.opening.on, clock = run.t; let n = 0; while (J.opening.on && n++ < 600) G().GAME.step(1 / 60);
    const waits = run.t === clock; G().GAME.step(1 / 60); const asks = G().menus.open; J.sleep();
    return ok(!again && opens && waits && !asks && visit && real && awake.filter(Boolean).length === 1 && awake[first.top] && left.length === 2 && !left.includes(first.kind), { again, opens, waits, asks, real, awake, top: first.top, left });
  }),
});

story('world-pick/the-apartment-is-not-kept-behind', {
  about: 'Going to the new world puts a second entry for the apartment in the history and replaces that one, so Back still finds the apartment but the browser does not keep its whole page, and its graphics memory, behind the new world.',
  setup() { fresh(); },
  play() {
    const stop = new Error('stop'), calls = []; let went = null;
    stub(history, 'pushState', (...a) => { calls.push(a[2]); throw stop; });   // (stops it before the page goes)
    try { nav.open('?jungle=7'); } catch (e) { went = e; }
    return ok(went === stop && calls.length === 1 && calls[0] === location.href, { calls, stopped: went === stop });
  },
});
