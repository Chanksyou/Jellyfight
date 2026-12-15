// Stories: a player's first run. Shared helpers are in ./kit.js; src/stories.js imports this file in order.

import { bus } from '../events.js';
import { FirstRun, TAUGHT_KEY, isNewPlayer, PLAYED_KEY, markPlayed } from '../first-run.js';
import { BEST_KEY } from '../leaderboard.js';
import { G, asNewPlayer, dismissStop, firstMinute, fresh, hintShown, hitJelly, mapShown, modalTitle, near, ok, pickFirstCard, spawn, step, story, stub, tp } from './kit.js';

// --- a player's first run (first-run.js): systems arrive one at a time
story('first-run/no-element-pick-at-start', {
  about: 'On a player\'s first run nothing opens on the first frame: no Element pick, just the jelly swimming among roaches while its bubbles fire on their own.',
  setup() { fresh({ elites: false, firstRun: true }); tp(3.2, 0.05, 3.0, 0); spawn('roach', near(0, -0.2), { still: true, hp: 9999 }); },
  play() {
    const { menus, run } = G();
    let blown = 0;
    const was = run.bubbles.onBlow; run.bubbles.onBlow = () => { blown++; was(); };
    step(60 * 3);
    run.bubbles.onBlow = was;
    return ok(!menus.open && run.startPicked && blown > 0, { menu: menus.open, title: modalTitle(), blown });
  },
});
story('first-run/auto-attack-tip-at-start', {
  about: 'A player\'s first run opens with four short lines for 5 s (midnight, a 9 cm jellyfish, survive until dawn), then one tip for a few seconds: attacks are automatic. Other runs never show either.',
  setup() { fresh({ elites: false, firstRun: true }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    step(2);
    const opening = /^Midnight\.[\s\S]*9 cm jellyfish[\s\S]*Survive until dawn\.$/.test(hintShown());
    step(60 * 6);
    const shown = hintShown();
    step(60 * 8);
    const gone = !/attacks bugs within Range on its own/.test(hintShown());
    fresh({ elites: false }); G().run.startPicked = false; step(2); pickFirstCard(); step(50);   // another run's start: no tip
    const other = /attacks bugs within Range on its own/.test(hintShown());
    return ok(/^Your jelly attacks bugs within Range on its own\.$/.test(shown) && opening && gone && !other, { shown, gone, other });
  },
});
story('first-run/health-hint-on-first-hit', {
  about: 'On a player\'s first run, the first hit shows one plain line about the Health bar for a few seconds; later hits don\'t show it again, and other runs never do.',
  setup() { fresh({ elites: false, firstRun: true, hurt: true }); tp(3.2, 0.05, 3.0, 0); G().run.startPicked = true; },
  play() {
    step(2);
    const before = hintShown();
    hitJelly(); step(2);
    const shown = hintShown();
    step(60 * 6);
    const gone = !/Health/.test(hintShown());
    hitJelly(); step(2);
    const again = /Health/.test(hintShown());
    // another run: never
    fresh({ elites: false, hurt: true }); tp(3.2, 0.05, 3.0, 0);
    hitJelly(); step(2);
    const other = /Health/.test(hintShown());
    return ok(!/Health/.test(before) && /That's your Health, top left\. Run out and the run ends\./.test(shown) && gone && !again && !other, { before, shown, gone, again, other });
  },
});
story('first-run/minimap-with-the-first-treasure', {
  about: 'On a player\'s first run the minimap is hidden until the first Treasure appears in the room (scheduled, or left by an Elite), then stays; other runs show it from the start.',
  setup() { fresh({ elites: false, firstRun: true }); tp(3.2, 0.05, 3.0, 0); G().run.startPicked = true; },
  play() {
    const { run } = G();
    step(5);
    const hiddenAtStart = !mapShown();
    run.dropTreasure(near(0.3, 0)); step(3);               // an Elite's Treasure counts as the first
    const shownWithChest = mapShown();
    run.roomTreasures.forEach((t) => t.hide()); step(60 * 3);
    const stays = mapShown();
    // a scheduled one also counts
    fresh({ elites: false, firstRun: true, treasures: true }); tp(3.2, 0.05, 3.0, 0); G().run.startPicked = true;
    step(5);
    const hiddenAgain = !mapShown();
    step(60 * 16, () => run.roomTreasures.some((t) => t.active));
    const shownWithScheduled = mapShown();
    // another run: shown from the start
    fresh({ elites: false }); step(3);
    const other = mapShown();
    return ok(hiddenAtStart && shownWithChest && stays && hiddenAgain && shownWithScheduled && other,
      { hiddenAtStart, shownWithChest, stays, hiddenAgain, shownWithScheduled, other });
  },
});
story('first-run/opens-on-the-room', {
  about: 'A first run opens with the camera further back and higher, easing to the normal view in about 2 s; any camera input cuts it short; Reduce effects and returning players get the normal view from the first frame.',
  setup() { fresh({ elites: false, firstRun: true }); tp(3.2, 0.05, 3.0, 0); },
  play() {
    const T = () => G().run.tpc, d = () => T().currentDistance, normal = T().distance;
    step(3);
    const start = d(), high = T().viewPitch;
    step(60 * 1);
    const mid = d();
    step(60 * 2);
    const end = d(), settled = Math.abs(end - normal) < 0.02;
    // input cuts it short
    fresh({ elites: false, firstRun: true }); tp(3.2, 0.05, 3.0, 0); step(20);
    const before = d();
    for (let i = 0; i < 20; i++) T().update(1 / 60, { x: 0.01, y: 0, wheel: 0 }, G().run.player.position);
    const cut = Math.abs(d() - T().distance) < 0.02;
    // Reduce effects and a returning player: normal from the start
    document.body.classList.add('calm');
    fresh({ elites: false, firstRun: true }); tp(3.2, 0.05, 3.0, 0); step(3);
    const calm = Math.abs(d() - T().distance) < 0.02;
    document.body.classList.remove('calm');
    fresh({ elites: false }); step(3);
    const other = Math.abs(d() - T().distance) < 0.02;
    return ok(start > normal + 1 && mid < start && mid > normal && settled && before > normal + 0.1 && cut && calm && other, { normal, start, mid, end, before, cut, calm, other, high });
  },
});
story('first-run/gift-treasure-by-the-jelly', {
  about: 'A player\'s first scheduled Treasure turns up on the floor within about 0.7 m of the jelly, in view with a line saying so, and is still there a minute in; a returning player\'s waits somewhere else and fades after its 22 s.',
  setup() { fresh({ elites: false, firstRun: true, treasures: true }); tp(3.2, 0.05, 3.0, 0); G().run.startPicked = true; },
  play() {
    const { run } = G(), P = run.player.position;
    step(60 * 16, () => run.roomTreasures.some((t) => t.active));
    const c = run.roomTreasures.find((t) => t.active);
    const dist = c ? Math.hypot(c.pos.x - P.x, c.pos.z - P.z) : -1, kept = c && !c.timed && Math.abs(c.pos.y - P.y) < 0.06;
    step(60 * 50);
    const still = run.roomTreasures.some((t) => t.active && !t.timed);
    fresh({ elites: false, treasures: true }); tp(3.2, 0.05, 3.0, 0); G().run.startPicked = true;
    step(60 * 16, () => G().run.roomTreasures.some((t) => t.active));
    const r = G().run.roomTreasures.find((t) => t.active), timed = !!r?.timed;
    step(60 * 25);
    const gone = !G().run.roomTreasures.some((t) => t.active);
    return ok(c && dist > 0.25 && dist < 0.7 && kept && still && timed && gone, { dist, kept, still, timed, gone });
  },
});
story('first-run/the-first-minute', {
  about: 'A player\'s first minute, in order: swimming among roaches with bubbles firing on their own (no menu, no minimap), the Health hint on the first hit, then the first Treasure with the minimap at its first scheduled time.',
  setup() {},
  play: firstMinute,
});
// --- the stops (teach-card.js, first-run.js): the game freezes, dims, lights one thing and says one line, once
const stopText = () => G().teach.card.querySelector('.teach-text').textContent;
const holes = () => (G().teach.path.getAttribute('d').match(/M/g) || []).length - 1;   // (the first M is the dim itself)
const press = (el, id = 9) => { for (const type of ['pointerdown', 'pointerup']) el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: id, pointerType: 'touch' })); };
const kill = (xp = 3) => bus.emit('enemy_killed', { targetId: 9999, pos: near(0.2, 0), r: 0.02, xp });
const stopRun = (taught = []) => { fresh({ elites: false, firstRun: true, stops: true }); tp(3.2, 0.05, 3.0, 0); taught.forEach((id) => G().run.firstRun.taught.add(id)); };
story('first-run/move-stop', {
  about: 'A first run freezes about 5 s in, once the opening lines are done: the picture dims round the jelly and one line says how to swim. It ignores input for 0.7 s, a press that began before that or a thumb already down does not close it, then a fresh press does; the game then carries on, the stop is saved for good and never comes again.',
  setup() { stopRun(); },
  play() {
    const { run, teach } = G();
    step(60 * 4);
    const early = teach.open;
    step(60 * 3, () => teach.open);
    const opened = teach.open, t0 = run.t;
    const text = stopText(), lit = holes();
    press(teach.el);                                      // too early: ignored
    const guarded = teach.open;
    teach.el.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 3, pointerType: 'touch' }));   // a thumb that was already down lets go
    const held = teach.open;
    step(60);
    const frozen = run.t === t0;
    const closed = dismissStop();
    step(60);
    const moved = run.t > t0;
    const saved = localStorage.getItem(TAUGHT_KEY), fresh1 = new FirstRun(true);
    step(60 * 20);
    return ok(!early && opened && frozen && /That's you\. Swim with W\sA\sS\sD/.test(text) && lit === 1 && guarded && held && closed && moved && saved === 'move' && fresh1.taught.has('move') && !teach.open && run.firstRun.log.length === 1,
      { early, opened, frozen, text, lit, guarded, held, closed, moved, saved, log: run.firstRun.log });
  },
});
story('first-run/xp-stop', {
  about: 'A first run\'s first XP droplet freezes the game: the droplet and the XP bar are lit with one line on what XP does. Closing it saves it for good; the next droplet and other runs show nothing. The opening tip is shortened to the one on attacking.',
  setup() { stopRun(['move']); },
  play() {
    const { run, teach } = G();
    const tip = run.firstRun.playHint;
    kill(); step(2);
    const opened = teach.open, text = stopText(), lit = holes();
    const closed = dismissStop();
    step(60 * 9); kill(); step(2);
    const again = teach.open;
    fresh({ elites: false }); kill(); step(2);
    const other = teach.open;
    return ok(opened && /^Bugs drop XP\. Swim over it to fill this bar and level up\.$/.test(text) && lit === 2 && closed && !again && !other && tip === 'Your jelly attacks bugs within Range on its own.', { opened, text, lit, closed, again, other, tip });
  },
});
story('first-run/skip-tips', {
  about: 'Skip tips on a stop closes it and turns every other stop (the two Spin explainers too) off for good (this run and later ones).',
  setup() { stopRun(); },
  play() {
    const { run, teach } = G();
    step(60 * 8, () => teach.open);
    step(60);
    press(teach.el.querySelector('.teach-skip'));
    const closed = !teach.open, skipped = run.firstRun.skipped, saved = localStorage.getItem(TAUGHT_KEY).split(',').length;
    kill(); step(60 * 3);
    return ok(closed && skipped && saved === 7 && !teach.open, { closed, skipped, saved });
  },
});
story('first-run/treasure-stop', {
  about: 'A first run\'s first Treasure freezes the game with the Treasure lit and one line on how to take it, in place of the toast; it waits 8 played seconds after a pick or another stop, and is still on the floor afterwards.',
  setup() { fresh({ elites: false, firstRun: true, stops: true, treasures: true }); tp(3.2, 0.05, 3.0, 0); G().run.startPicked = true; G().run.firstRun.taught.add('move'); G().run.firstRun.taught.add('xp'); },
  play() {
    const { run, teach } = G();
    step(60 * 14); run.firstRun.picked(run.t);         // a pick closed just before the Treasure was due
    step(60 * 3);
    const waited = !run.roomTreasures.some((c) => c.active) && !teach.open;
    step(60 * 8, () => teach.open);
    const opened = teach.open, text = stopText(), lit = holes(), noToast = run.treasureLine === null, at = run.t;
    const closed = dismissStop();
    step(60 * 3);
    const there = run.roomTreasures.some((c) => c.active && !c.timed);
    return ok(waited && opened && /^A Treasure\. Touch it to choose 1 of 3\./.test(text) && lit === 1 && noToast && closed && there && at >= 22, { waited, opened, text, lit, noToast, closed, there, at });
  },
});
story('first-run/jump-stop', {
  about: 'A first run shows how to jump once, about 12 s in and after the Treasure stop (or 40 s in at the latest); a jelly that has already jumped is not told, other runs never are. A phone says Tap Jump, a desktop Press Space.',
  setup() { stopRun(['move', 'xp', 'treasure']); },
  play() {
    const { run, teach } = G();
    step(60 * 11);
    const early = teach.open;
    step(60 * 2, () => teach.open);
    const opened = teach.open, desk = stopText();
    dismissStop();
    // a phone's words
    stopRun(['move', 'xp', 'treasure']); run.touch = true;
    step(60 * 14, () => teach.open);
    const phone = stopText(); run.touch = false; dismissStop();
    // it jumped on its own first
    stopRun(['move', 'xp', 'treasure']); run.player.onJump(); step(60 * 20);
    const knew = !teach.open;
    // no Treasure stop yet: it waits for 40 s
    stopRun(['move', 'xp']); step(60 * 30);
    const waits = !teach.open;
    step(60 * 12, () => teach.open);
    const late = teach.open;
    dismissStop();
    fresh({ elites: false }); step(60 * 20);
    return ok(!early && opened && /^Press Space to jump\. Hold it to jump higher\.$/.test(desk) && /^Tap Jump to jump/.test(phone) && knew && waits && late && !teach.open, { early, opened, desk, phone, knew, waits, late });
  },
});
story('first-run/map-stop', {
  about: 'A first run\'s first Treasure to race for (the second, 75 s in; the first is the gift) freezes the game with the minimap lit and one line on gold Treasures and red Elites, after its usual toast; the run log records each stop shown (id, seconds up, whether Skip tips closed it); returning players see nothing.',
  setup() { stopRun(['move', 'xp', 'treasure', 'jump']); },
  play() {
    const { run, teach } = G(), rows = [];
    fresh({ elites: false, firstRun: true, stops: true, treasures: true }); tp(3.2, 0.05, 3.0, 0); run.startPicked = true;
    ['move', 'xp', 'treasure', 'jump'].forEach((id) => run.firstRun.taught.add(id));
    stub(run, 'telemetryDisabled', false);
    stub(run, 'board', { runLog: {}, saveRun: (row) => rows.push(row) });
    step(60 * 74);
    const early = teach.open;
    step(60 * 3, () => teach.open);
    const opened = teach.open, text = stopText(), lit = holes(), toast = !!run.treasureLine;
    const closed = dismissStop();
    step(60); run.recordRun('in-progress');
    const stops = rows.at(-1)?.details?.stops;
    fresh({ elites: false, treasures: true }); tp(3.2, 0.05, 3.0, 0); G().run.startPicked = true;
    step(60 * 78);
    const other = teach.open;
    return ok(!early && opened && /^Gold on the map is a Treasure\. You have 22 s\. Red diamonds are Elites/.test(text) && lit === 1 && toast && closed && JSON.stringify(stops) === '[["map",1,0]]' && !other, { early, opened, text, lit, toast, closed, stops, other });
  },
});
story('first-run/who-is-new', {
  about: 'A player is new until a run of theirs ends (dried out, or the boss beaten); one with a saved best score is not new; a new run (as after a reload) keeps them new.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G();
    stub(run.ui, 'choose', () => {});                     // the metamorphosis pick
    const r = asNewPlayer(() => {
      const fresh0 = isNewPlayer();
      run.start();
      const active = run.firstRun.active, still = isNewPlayer();
      run.die();
      const afterDeath = isNewPlayer();
      localStorage.removeItem(PLAYED_KEY);
      run.start(); run.metamorph();                       // the boss beaten
      const afterBoss = isNewPlayer();
      localStorage.removeItem(PLAYED_KEY); localStorage.setItem(BEST_KEY, JSON.stringify({ score: 10 }));
      const withBest = isNewPlayer();
      localStorage.removeItem(BEST_KEY); markPlayed();
      const marked = isNewPlayer();
      return { fresh0, active, still, afterDeath, afterBoss, withBest, marked };
    });
    return ok(r.fresh0 && r.active && r.still && !r.afterDeath && !r.afterBoss && !r.withBest && !r.marked, r);
  },
});
story('first-run/dev-runs-dont-count', {
  about: 'The dev modes (1 on 1, fight the boss) never run in first-run mode, and dying in one doesn\'t use up a new player\'s first run.',
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G();
    const r = asNewPlayer(() => {
      run.startDuel(run.duelChoices().find((p) => !p.elite && !p.act) || run.duelChoices()[0]);
      const duelActive = run.firstRun.active;
      run.die();
      const stillNew = isNewPlayer();
      run.start(); run.devRun(); run.startBossIntro();
      const bossActive = run.firstRun.active;
      return { duelActive, stillNew, bossActive };
    });
    G().menus.close();
    return ok(!r.duelActive && r.stillNew && !r.bossActive, r);
  },
});
story('first-run/gift-line-back-after-level-2', {
  about: 'A first run\'s first Treasure (right by the jelly) and Level 2 in the same second: once the card is picked, the Treasure\'s own line comes back once.',
  setup() { fresh({ elites: false, firstRun: true, treasures: true, levels: true }); tp(3.2, 0.05, 3.0, 0); G().run.startPicked = true; G().run.t = 12; },
  play() {
    const { run, menus } = G(), seen = [];
    stub(run.hud, 'toast', (text) => { if (/Treasure appeared/.test(text)) seen.push(text); });
    step(60 * 4, () => run.t >= 14.99);   // the opening look at the room settles first (giftSpot reads the camera)
    run.pendingLevels = 1;
    step(1);
    const covered = menus.open && seen.length === 1;
    for (let i = 0; i < 120 && menus.open; i++) { document.querySelector('.jf-modal .jf-card')?.click(); step(1); }
    step(60 * 4);
    return ok(covered && seen.length === 2 && seen[1] === 'A Treasure appeared right by you. Touch it!', { covered, seen });
  },
});
