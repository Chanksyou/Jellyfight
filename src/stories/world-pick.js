// Stories: "Where will you wake?" (src/world-pick.js), the pick between the apartment and the new world after the jelly
// pick, and a new world run going on through its acts (src/stages.js WORLDS, src/run.js wildRun).
import { G, asPlayer, fresh, ok, story, stub, toWorld } from './kit.js';
import { SAVE_KEY, WILD_KEY, forgetRun, keepRun, keepWild, keptRun, keptWild, nav, peekAction } from '../stages.js';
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
  about: 'The jelly pick leads to two cards. The apartment starts the run here; Again, Little Light opens the jungle straight into play; Back goes to the jellies; the arrow keys move between the cards, and an Enter still held from the jelly pick takes neither.',
  setup() { fresh(); },
  play: () => picked(async (again, went) => {
    const W = window.worlds, { picker } = G();
    const shown = W.isOpen, covered = W.cards.every((c) => { const r = c.el.getBoundingClientRect(); return r.width > 200 && r.height > 150 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; });
    key('ArrowRight'); const right = W.on; key('ArrowLeft'); const left = W.on;
    const held = new KeyboardEvent('keydown', { code: 'Enter', repeat: true, bubbles: true, cancelable: true }); W.cards[0].el.dispatchEvent(held);
    key('Escape'); const back = !W.isOpen && picker.isOpen;
    await again(); W.cards[0].el.click(); const here = !W.isOpen && over().hidden && !went.length;
    await again(); W.cards[1].el.click(); const then = state();
    return ok(shown && covered && right === 'wild' && left === 'apartment' && held.defaultPrevented && back && here && /^\?jungle=\d+$/.test(went.join()) && then.world === 'jungle' && then.then?.continue && then.then.fresh && !then.carry,
      { shown, covered, right, left, held: held.defaultPrevented, back, here, went, then });
  }),
});

story('menu/each-world-keeps-its-own-run', {
  about: 'With a run kept in each world, the title offers the one played last. A world picked for a new run asks only about its own kept run, and Keep playing goes on with that one on the land it grew; Start fresh begins a new one there and leaves the other world\'s run alone.',
  setup() { fresh(); },
  play: () => picked(async (again, went) => {
    const W = window.worlds, { GAME } = G(), btn = over().querySelector('.resume'), press = (a) => sheet().querySelector(`[data-act="${a}"]`).click();
    keepRun(2, { level: 7, score: 900 }); await new Promise((r) => setTimeout(r, 5)); keepWild(77, { level: 9, score: 0 }, 'shore');
    await again(); GAME.showKept(); const last = btn.innerText, plain = sheet().hidden;
    W.cards[1].el.click(); const wild = !sheet().hidden && /Your act 3 run/.test(sheet().innerText) && !went.length;
    press('fresh-keep'); const on = went.pop(), to = state();
    await again(); W.cards[1].el.click(); press('fresh-go'); const anew = went.pop();
    await again(); W.cards[0].el.click(); const home = !sheet().hidden && /Your act 2 run/.test(sheet().innerText);
    press('fresh-go'); const left = !keptRun() && keptWild()?.seed === 77 && over().hidden;
    return ok(/Continue act 3/.test(last) && /Paleshore/.test(last) && plain && wild && on === '?shore=77' && to.carry.level === 9 && /^\?jungle=/.test(anew) && home && left, { last, plain, wild, on, to, anew, home, left });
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
    run.level = 9; run.stats.bubbleDamage += 5; run.stats.health += 11; run.owned.add('goldRing'); run.upgrades.push('kept-upgrade');
    return await f(run, went);
  } finally {
    run.ui.close(); G().picker.close(); back(); localStorage.removeItem(SAVE_KEY); localStorage.removeItem(WILD_KEY);
    if (was === null) sessionStorage.removeItem('jellyrun.act'); else sessionStorage.setItem('jellyrun.act', was);
    run.carry = carry; run.resumed = false; run.start(); fresh();
  }
}
const button = (run, text) => [...run.ui.modal.querySelectorAll('button')].find((b) => text.test(b.textContent));

story('wild/the-jungle-leads-on-to-the-bog', {
  about: 'Its Boss beaten, a new world run goes on to act 2, the Sourmere, on land of its own, with everything the jelly has: level, stats, Treasures and Attack upgrades, and it is kept there to be gone on with. A run the Dev tools touched goes on too, but is never kept.',
  jungle: true,
  setup() { fresh(); },
  play: () => wildRun(async (run, went) => {
    const real = run.wildRun && run.act === 1; run.bossWon = true;
    const next = run.nextAct; run.actComplete(next); const says = run.ui.modal.innerText; button(run, /On to act 2/).click();
    const to = went.pop(), c = state(), k = keptWild();
    const same = c.world === 'mire' && c.then.continue && c.carry.level === 9 && c.carry.stats.health === run.stats.health && c.carry.stats.bubbleDamage === run.stats.bubbleDamage && c.carry.owned.some(([id]) => id === 'goldRing') && c.carry.upgrades.includes('kept-upgrade');
    const keeps = k?.world === 'mire' && to === `?mire=${k.seed}` && k.carry.level === 9 && !keptRun();
    localStorage.removeItem(WILD_KEY); run.devRun(); run.actComplete(next); button(run, /On to act 2/).click();
    const tools = !run.wildRun && /^\?mire=/.test(went.pop()) && !keptWild();
    return ok(real && /Act 1 complete/.test(says) && /The Sourmere/.test(says) && same && keeps && tools, { real, says: says.slice(0, 80), to, same, keeps, tools });
  }),
});

story('wild/a-run-is-picked-up-and-ends', {
  about: 'A new world run is kept as it is played and comes back where it stood, on the same land. Dying ends it: nothing is kept, the apartment\'s kept run is untouched, the end screen shows its score and its Pearls, and Try again begins a new run in the jungle.',
  jungle: true,
  setup() { fresh(); },
  play: () => wildRun(async (run, went) => {
    keepRun(2, { level: 7, score: 900 });
    run.t = 120; run.health = 20; run.keepProgress(); const k = keptWild(), kept = k?.world === 'jungle' && k.seed === G().APT.seed;
    run.carry = k.carry; run.resumed = false; run.start();
    const back = run.t === 120 && run.level === 9 && run.health === 20 && run.owned.has('goldRing') && run.startPicked && run.wildRun;
    run.die(); const open = await until(() => run.ui.open && button(run, /Try again/)), says = run.ui.modal.innerText;
    const gone = !keptWild() && keptRun()?.act === 2;
    button(run, /Try again/).click(); if (G().picker.isOpen) G().picker.play();
    const anew = went.pop(), to = state();
    return ok(kept && back && open && gone && /Score/.test(says) && /Pearls/.test(says) && !/Dev run/.test(says) && /^\?jungle=\d+$/.test(anew) && to.then?.fresh && !to.carry, { kept, back, open, gone, says: says.slice(0, 200), anew, to });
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
    run.flushFeats(act === 4 ? { runs: 1, wins: 1 } : {}); run.recordRun(act === 4 ? 'won' : 'next-act');
    const L = lifetime(), row = rows.at(-1), d = row?.details || {}, boss = run.stage.boss.kind;
    const paid = 3 + 10 + 25 + 4 + (act === 4 ? 5 + 20 : 0);   // an Elite, a Boss and its first time, 41 bugs, a run ended and won
    const pearls = bank().pearls, counts = L[`elite_${kind}`] === 1 && L.elites === 1 && L.kills === 41 && isFound('bosses', boss) && isFound('elites', kind) && pearls === paid;
    const logged = row?.act === act && d.world === 'light' && row.outcome === (act === 4 ? 'won' : 'next-act') && row.score === run.score() && row.score - (run.carry?.score || 0) === actScore({ ...d.score, act, won: true, elites: d.elitesBeaten });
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

story('wild/bad-night-adds-no-depth', {
  about: 'The Deep End works in the new world, but its Bosses have no Bad Night: a run there with it chosen leaves it out, so it is worth no Depth, score or Pearls. The other Pressures count in full, and the choice itself is kept for the apartment.',
  jungle: true,
  setup() { fresh(); },
  play: () => saving(async (run, start) => {
    start(null); const set = { hardBacks: 2, badNight: 4 }, old = localStorage.getItem(DEPTH_SET_KEY);
    localStorage.setItem(DEPTH_KEY, JSON.stringify({ v: 1, types: { [run.jelly]: { open: '2026-12-26T00:00:00.000Z', best: 0, paid: 0, tridents: {} } } })); choose(run.jelly, set);
    try {
      run.carry = null; run.start(); const at = [run.depth, JSON.stringify(run.pressures)];
      return ok(at.join() === '2,{"hardBacks":2}' && depthOf(chosenSet(run.jelly)) === 6, { at, chosen: chosenSet(run.jelly) });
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
    await again(); window.worlds.cards[1].el.click(); const asked = !sheet().hidden; sheet().querySelector('[data-act="fresh-go"]').click();
    const out = { old, asked, level: run.level, t: run.t, kept: !!keptWild(), playing: over().hidden }; fresh();
    return ok(old && asked && out.level === 1 && out.t === 0 && !out.kept && out.playing, out);
  }),
});

story('mire/a-reload-after-the-run-is-over', {
  about: 'An act 2 page reloaded once its run is over (nothing carried) offers the pick of a world like the title does, and Again, Little Light begins in the jungle. Its title offers a kept run too.',
  mire: true,
  setup() { fresh(); },
  play: () => picked(async (again, went) => {
    const { GAME } = G(); window.worlds.cards[1].el.click(); const to = went.pop();
    keepWild(77, { level: 9, score: 0 }, 'shore'); await again(); GAME.showKept(); const offers = !over().querySelector('.resume').hidden;
    return ok(/^\?jungle=\d+$/.test(to) && offers, { to, offers });
  }),
});

// what an Elite's death wakes in the land stays awake when the run is picked up
for (const [world, name] of [['shore', 'Paleshore'], ['coast', 'Morrowstrand']]) story(`${world}/a-run-picked-up-finds-it-awake`, {
  about: `A run picked up in the ${name} with one Elite beaten finds that Elite gone and what it held back already let go, and the other two as they were, with no opening again. Walked into from the act before, it has its opening, and no pick after it. The act opened by its own address is only a visit, not a real run.`,
  [world]: true,
  setup() { fresh(); },
  play: () => wildRun(async (run) => {
    const J = G().APT.jungle, first = run.stage.elites[0], on = () => [...(J.waking || J.freeing)], carry = run.carryOver(), visit = !run.wildRun && !carry.light;
    J.sleep(); run.carry = { ...carry, light: true, mid: { ...run.progress(), t: 90, eliteLog: [[first.kind, 60]] } }; run.resumed = false; run.start(); G().GAME.step(1 / 60);
    const awake = on(), left = run.elites.list.map((e) => e.spec.kind), real = run.wildRun && run.act === (world === 'shore' ? 3 : 4);
    const again = J.opening.on || !run.startPicked; run.carry = { ...carry, light: true }; run.start(); G().GAME.step(1 / 60);
    const opens = J.opening.on, clock = run.t; let n = 0; while (J.opening.on && n++ < 400) G().GAME.step(1 / 60);
    const waits = run.t === clock; G().GAME.step(1 / 60); const asks = G().menus.open; J.sleep();
    return ok(!again && opens && waits && !asks && visit && real && awake.filter(Boolean).length === 1 && awake[first.top] && left.length === 2 && !left.includes(first.kind), { again, opens, waits, asks, real, awake, top: first.top, left });
  }),
});
