// Stories: jelly type unlocks, the Treasure book's Jellies page and what an older save holds
// (docs/jelly-types/spec-meta.md, src/jelly-types.js typeLock). Each plays with its own save (kit.js
// asPlayer) and puts the real one back. Shared helpers are in ./kit.js.
import { CONTENT } from '../content.js';
import { STAGES } from '../stages.js';
import { TREASURES } from '../stats.js';
import { typeLock, openTypes, newJellies, seenJellies, SEEN_JELLIES_KEY, TYPE_PICK } from '../jelly-types.js';
import { lifetime } from '../cosmetics.js';
import { discover } from '../collection.js';
import { FirstRun, deathHint, TYPE_HINTS } from '../first-run.js';
import { ACHIEVEMENTS } from '../achievements.js';
import { G, V, asPlayer, fresh, ok, story, stub } from './kit.js';
import { Leaderboard } from '../leaderboard.js';

const LOCKED_AT_START = ['fire', 'lightning', 'ice', 'poison', 'wind', 'glitter', 'summoner', 'prism', 'plunder', 'tentacle'];
// a beaten Elite, as elites.js hands it to the run
const elite = (kind) => ({ kind, name: kind, spec: { kind, area: 'test' }, base: V(3.2, 0, 3), r: 0.04 });
// the act's boss beaten, without its fight (the run's real onBossDead: the Treasure book notes it)
function beatBoss(run) {
  stub(run, 'boss', { center: () => V(0, 0, 0) }); stub(run, 'later', () => {});
  run.onBossDead({ impact: false });
}
const modal = () => G().run.ui.modal;

story('types/unlock-finish-act-1-opens-fire', {
  about: 'With jelly types on, a fresh save has Normal only, every other card showing its goal; beating act 1\'s boss in a run that counts opens the Fire jelly for good (and nothing else), and the end-of-run screen names it with the other unlocks.',
  setup() {},
  play() {
    const { run } = G(), back = asPlayer(false);
    try {
      fresh({ types: 'normal' });
      const start = openTypes();
      const goals = Object.fromEntries(LOCKED_AT_START.map((id) => [id, typeLock(id)?.goal]));
      const allLocked = start.length === 1 && start[0] === 'normal' && goals.fire === 'Finish act 1' && goals.ice === 'Defeat 3 Elites' && goals.tentacle === 'Finish act 4';
      run.dev = false;   // as after release, when a jelly type's run counts
      beatBoss(run);
      const after = openTypes(), fire = !typeLock('fire') && after.length === 2;
      stub(run, 'board', null); stub(run, 'jellyFace', () => null);
      run.phase = 'dead';
      run.endRun('You dried out', 'dead', 'Try again');
      const row = modal().textContent, named = /Unlocked\s*Fire Jelly/.test(row);
      fresh({ types: 'normal' });   // a later run: still open
      const kept = !typeLock('fire') && !!typeLock('lightning');
      return ok(allLocked && fire && named && kept, { start, goals, after, named, kept });
    } finally { back(); G().menus.close(); }
  },
});

story('types/unlock-elites-count-across-runs', {
  about: 'Elites beaten count toward the Ice jelly (3), Glitter (6) and Wind (9) across every run, not one run: two in one run and one in the next opens Ice; the locked card\'s progress counts them.',
  setup() {},
  play() {
    const { run } = G(), back = asPlayer(false);
    try {
      fresh({ types: 'normal' }); run.dev = false;
      run.eliteDefeated(elite('mug')); run.eliteDefeated(elite('kettle'));
      const two = typeLock('ice');
      fresh({ types: 'normal' }); run.dev = false;   // the next run
      run.eliteDefeated(elite('controller'));
      const opened = !typeLock('ice'), glitter = typeLock('glitter');
      return ok(two?.have === 2 && two.need === 3 && opened && glitter?.have === 3 && glitter.need === 6 && lifetime().elites === 3, { two, opened, glitter });
    } finally { back(); }
  },
});

story('types/dev-run-unlocks-nothing', {
  about: 'A dev run (dev tools unlocked) beating Elites and a boss opens no jelly type and counts nothing toward one.',
  setup() {},
  play() {
    const { run } = G(), back = asPlayer(false);
    try {
      fresh({ types: 'normal' });
      run.devRun();
      const dev = run.dev;
      for (const kind of ['mug', 'kettle', 'controller']) run.eliteDefeated(elite(kind));
      beatBoss(run);
      const open = openTypes();
      return ok(dev && open.length === 1 && open[0] === 'normal' && lifetime().elites === 0, { dev, open, elites: lifetime().elites });
    } finally { back(); }
  },
});

story('types/book-has-jellies-page', {
  about: 'The Treasure book opens on a Jellies page: all eleven types, locked ones as a "?" with their goal; each open type\'s Attack upgrades follow, a found one shown; the Treasures page has no Element, Element upgrade, Power Bank or retired Treasure and takes the former evolutions in (not retired ones); there is no Evolutions page.',
  setup() {},
  play() {
    const { run } = G(), back = asPlayer(true, { feats: { elites: 3 } });
    try {
      discover('upgrades', 'permafrost');
      fresh({ types: 'normal' });
      const shown = [];
      stub(run.ui, 'book', (title, sections) => shown.push(sections));
      run.showBook(() => {});
      const S = shown[0], titles = S.map((s) => s.title), jellies = S[0];
      const cards = jellies.title === 'Jellies' && jellies.items.length === 11;
      const normal = jellies.items.find((i) => i.id === 'normal'), ice = jellies.items.find((i) => i.id === 'ice'), fire = jellies.items.find((i) => i.id === 'fire');
      const locks = normal.found && ice.found && !fire.found && fire.locked === 'Finish act 1' && fire.name === '???' && !/Fire/.test(fire.text + fire.icon);
      const iceUps = S.find((s) => /Ice Jelly: Attack upgrades/.test(s.title));
      const upgrade = iceUps?.items.length === CONTENT.upgrades.filter((u) => u.jelly === 'ice').length && iceUps.items.find((i) => i.id === 'permafrost').found && !S.some((s) => /Fire Jelly/.test(s.title));   // a locked jelly's upgrades stay hidden
      const T = S.find((s) => s.title === 'Treasures'), ids = new Set(T.items.map((i) => i.id));
      const gone = TREASURES.filter((t) => t.retired).every((t) => !ids.has(t.id)) && !ids.has('powerBank');
      const evos = CONTENT.evolutions.every((e) => ids.has(e.id) !== !!e.retired) && !titles.includes('Evolutions');
      // drawn: a locked type is a silhouette with its goal
      Object.getPrototypeOf(run.ui).book.call(run.ui, 'book', S, () => {});
      const drawn = modal().querySelectorAll('.jf-book-grid button.locked').length === 9 && /Finish act 1/.test(modal().textContent);
      G().menus.close(); run.ui.close();
      return ok(cards && locks && upgrade && gone && evos && drawn, { titles, cards, locks, upgrade, gone, evos, drawn });
    } finally { back(); }
  },
});

story('types/old-save-with-retired-treasure-loads', {
  about: 'A saved run that names a Treasure the game no longer has (or, with jelly types on, an Element or another retired one) loads without error and simply drops it, and one with more copies than the Treasure now has levels comes in at its top level; the rest of what it carried stays.',
  setup() {},
  play() {
    const { run } = G();
    fresh({ types: 'fire' });
    const carry = { ...run.carryOver(), owned: [['redEnvelope', 2], ['thimble', 5], ['notATreasureAnyMore', 1], ['luckyCat', 1], ['paperclipChain', 1]], evolved: ['goneEvolution'], upgrades: ['slowBurn', 'goneUpgrade'] };
    stub(run, 'carry', carry);
    let error = null;
    try { run.start(); run.refreshHud(); } catch (e) { error = e.message; }
    const kept = run.owned.count('redEnvelope') === 2 && run.owned.count('thimble') === 2 && !run.owned.has('notATreasureAnyMore') && !run.owned.has('luckyCat') && !run.owned.has('paperclipChain');   // a retired Treasure
    const lists = run.evolved.length === 0 && run.upgrades.join() === 'slowBurn';
    return ok(!error && kept && lists, { error, owned: [...run.owned], evolved: run.evolved, upgrades: run.upgrades });
  },
});

story('types/player-text-without-elements', {
  about: 'A first run keeps its opening tip; the death hints are the type ones; Pack Light and One of Everything say nothing about Elements.',
  setup() {},
  play() {
    const F = new FirstRun(true);
    const first = /attacks bugs within Range on its own/.test(F.playHint) && F.active && !new FirstRun(false).active;
    const hints = Array.from({ length: 200 }, () => deathHint(true));
    const noElement = hints.every((h) => !/Element/.test(h)) && TYPE_HINTS.every((h) => hints.includes(h));
    const texts = ACHIEVEMENTS.map((a) => a.typesText || a.text);
    const words = texts.every((t) => !/Element|evolutions are separate|Bubble/.test(t));
    return ok(first && noElement && words, { first, noElement, texts });
  },
});

const pickText = () => document.querySelector('#type-pick').innerText;
const shown = (el) => !!el && getComputedStyle(el).display !== 'none' && el.getClientRects().length > 0;

story('types/locked-card-hides-the-jelly', {
  about: 'On a fresh save the pick screen shows every locked jelly as a black "?" tile named "???" (read aloud as "Locked jelly: <goal>"): no portrait, aura, stat bars, chips or attack line, no real name anywhere in the screen, and selecting one does not start a live preview or offer Play.',
  setup() {},
  play() {
    const { picker } = G(), back = asPlayer(true, { feats: { elites: 0 }, book: { bosses: [] } });
    try {
      fresh({ types: 'normal' });
      picker.open({ start: 'fire', onPlay() {}, onBack() {} });
      const root = document.querySelector('#type-pick');
      const locked = [...root.querySelectorAll('.tp-tile.locked')];
      const tiles = locked.length === 10 && locked.every((t) => /^Locked jelly: /.test(t.getAttribute('aria-label')) && shown(t.querySelector('.tp-mark')) && !shown(t.querySelector('img')) && !shown(t.querySelector('canvas')));
      const spot = picker.spot, card = spot.classList.contains('locked') && picker.nameEl.textContent === '???' && shown(spot.querySelector('.tp-mark'))
        && !shown(picker.panel.about) && !shown(spot.querySelector('.tp-bars')) && !picker.panel.diff.children.length && !shown(picker.panel.play) && !shown(picker.spotImgs[0]);
      const leak = /Fire|Lightning|Poison|Tentacle|Glitter|Wind|Prism|Plunder|Summoner|Ice/.test(pickText());
      picker.tick(picker.last + 16);
      const quiet = picker.liveFor === null;
      const goals = /Finish act 1/.test(picker.panel.goal.textContent);
      picker.close();
      return ok(tiles && card && !leak && quiet && goals, { tiles, card, leak, quiet, goal: picker.panel.goal.textContent });
    } finally { back(); picker.close(); }
  },
});

story('types/locked-card-shows-goal-and-progress', {
  about: 'A locked jelly\'s card shows only its goal and how far you are ("Defeat 6 Elites: 4/6") with a bar filled that far; locked tiles sort nearest goal first, and the "?" takes the jelly\'s own colour (or white when --mystery-tint is 0).',
  setup() {},
  play() {
    const { picker } = G(), back = asPlayer(true, { feats: { elites: 4 }, book: { bosses: [] } });
    try {
      fresh({ types: 'normal' });
      picker.open({ start: 'glitter', onPlay() {}, onBack() {} });
      const text = picker.panel.goal.textContent, bar = picker.panel.goal.style.getPropertyValue('--p');
      const order = picker.order.filter((id) => typeLock(id)), first = order[0];
      const ratios = order.map((id) => typeLock(id).have / typeLock(id).need);
      const sorted = ratios.every((x, i) => !i || ratios[i - 1] >= x);
      const mark = picker.spot.style.getPropertyValue('--mark');
      picker.close();
      return ok(text === 'Defeat 6 Elites: 4/6' && bar === '67%' && sorted && first === 'glitter' && mark.toLowerCase() === '#ff9ae8', { text, bar, order, mark });
    } finally { back(); picker.close(); }
  },
});

story('types/book-hides-locked-jellies', {
  about: 'The Treasure book\'s Jellies page draws a locked jelly as a "?" tile with its goal, and tapping it names no jelly; its Attack upgrades section is not listed until it opens.',
  setup() {},
  play() {
    const { run } = G(), back = asPlayer(true, { feats: { elites: 0 }, book: { bosses: [] } });
    try {
      fresh({ types: 'normal' });
      run.showBook(() => {});
      const text = modal().textContent, tiles = [...modal().querySelectorAll('.jf-book-grid button.locked')];
      const said = tiles.every((b) => /^\?\?\?: /.test(b.dataset.say));
      const hidden = !/Fire|Lightning|Glitter|Prism|Plunder|Tentacle/.test(text) && !/Attack upgrades/.test(text.replace(/Normal Jelly: Attack upgrades/, ''));
      run.ui.close();
      return ok(tiles.length === 10 && said && hidden, { n: tiles.length, said, hidden });
    } finally { back(); }
  },
});

story('types/board-hides-locked-tabs', {
  about: 'The leaderboard has a tab only for the jelly types you have opened (with Champions and All always there); a locked one has none.',
  setup() {},
  play() {
    const { run } = G(), back = asPlayer(true, { feats: { elites: 3 }, book: { bosses: [] } });
    const B = { season: 1, mine: null, ready: Promise.resolve(), open() {}, load() {}, view: () => ({ note: '', rows: [], cls: '' }) };
    const realBoard = run.board;
    try {
      fresh({ types: 'normal' });
      let tabs = [];
      stub(run.ui, 'board', (o) => { tabs = o.tabs.map((t) => t.id); }); stub(run.ui, 'boardBody', () => {});
      run.board = B; run.endView = 'board';
      run.showTabs(() => {});
      return ok(tabs.join() === 'champions,all,normal,ice', { tabs });
    } finally { run.board = realBoard; run.endView = null; back(); }
  },
});

story('types/champions-list-names-no-locked-jelly', {
  about: 'The leaderboard\'s Champions list shows a jelly the player has not unlocked as "?" and "???" (with or without a champion), and still names the open ones; the All tab still names every jelly a run was played with.',
  setup() {},
  play() {
    const back = asPlayer(true, { feats: { elites: 3 }, book: { bosses: [] } });
    try {
      fresh({ types: 'normal' });
      const B = new Leaderboard(); B.status = 'live'; B.id = 'me';
      const row = (jelly, name) => ({ id: name, name, jelly, score: 1000, won: true, acts: 4, clean: 0 });
      B.tabs.set('champions', { top: [row('fire', 'Zed'), row('ice', 'Ann')], mine: null });
      B.tabs.set('all', { top: [row('fire', 'Zed')], mine: null });
      const types = Object.entries(CONTENT.jellies).map(([id, j]) => ({ id, name: j.name, icon: j.icon, locked: !!typeLock(id) }));
      const text = (tab) => B.view(tab, { face: null, types }).rows.map((r) => r[0]).join(' ').replace(/<[^>]+>/g, ' ');
      const champs = text('champions'), all = text('all');
      const hidden = !/Fire|Lightning|Wind|Glitter|Prism|Plunder|Tentacle|Summoner|Poison/.test(champs) && /Ice Jelly/.test(champs) && /Normal Jelly/.test(champs) && /\?\?\?/.test(champs) && /Zed/.test(champs);
      return ok(hidden && /Fire Jelly/.test(all), { champs, all });
    } finally { back(); }
  },
});

// --- the reveal (ui.award) and the New pip -------------------------------------------------------
const award = () => document.querySelector('.jf-award');
// a save that has met only Normal, as a player who has not yet seen what they unlock
const metNormal = () => localStorage.setItem(SEEN_JELLIES_KEY, JSON.stringify(['normal']));
function endNow(run) {
  stub(run, 'board', null); stub(run, 'boss', null); stub(run, 'jellyFace', () => 'data:image/gif;base64,R0lGODlhAQABAAAAACw=');
  run.phase = 'dead';
  run.endRun('You dried out', 'dead', 'Try again');
}

story('types/unlock-reveal-shows-the-new-jelly', {
  about: 'The run that opens a jelly ends with a reveal over the end screen before its tally: a black "?" card that turns to show the jelly with its name and one attack line, a "Play as ... next" button and Continue. Nothing shows during play.',
  setup() {},
  play() {
    const { run } = G(), back = asPlayer(true, { feats: { elites: 0 }, book: { bosses: [] } });
    try {
      metNormal(); fresh({ types: 'normal' }); run.dev = false;
      beatBoss(run);
      const during = !award();
      endNow(run);
      const el = award(), text = el?.textContent || '';
      const shown = !!el && el.classList.contains('jelly') && !!el.querySelector('.q') && !!el.querySelector('img') && /New jelly unlocked/.test(text) && /Fire Jelly/.test(text)
        && text.includes(CONTENT.jellies.fire.about) && /Play as Fire Jelly next/.test(text) && /Continue/.test(text);
      for (let i = 0; i < 5 && award(); i++) award().querySelector('[data-next]').click();   // any golden awards the boss earned follow the jelly
      const gone = !award();
      run.ui.close();
      return ok(during && shown && gone, { during, shown, gone, text });
    } finally { back(); G().menus.close(); run.ui.award([]); }
  },
});

story('types/unlock-reveal-play-as-picks-and-carries-on', {
  about: '"Play as Fire Jelly next" on a reveal picks that jelly for the next run (remembered, no longer New) and moves on to the next reveal and then the end screen with its buttons; it starts no run, so the run in progress ends as it was and the next pick screen opens on that jelly.',
  setup() {},
  play() {
    const { run, picker } = G(), back = asPlayer(true, { feats: { elites: 2 }, book: { bosses: [] } });
    try {
      metNormal(); fresh({ types: 'normal' }); run.dev = false;
      run.eliteDefeated(elite('mug')); beatBoss(run);   // Fire (the boss) leads, then Ice (third Elite): content order
      endNow(run);
      const first = award()?.textContent || '';
      const was = run.jelly;
      award().querySelector('[data-play]').click();
      const second = award()?.textContent || '';   // the Ice reveal follows
      for (let i = 0; i < 5 && award(); i++) award().querySelector('[data-next]').click();
      const end = modal().textContent, buttons = [...modal().querySelectorAll('button')].map((b) => b.textContent.trim());
      const picked = TYPE_PICK.start === 'fire' && localStorage.getItem('jellyrun.jelly') === 'fire' && !newJellies().includes('fire') && newJellies().includes('ice');
      picker.open({ start: 'normal', onPlay() {}, onBack() {} });
      const first2 = picker.centre; picker.close();   // the end screen's Play opens on the jelly picked on the reveal
      picker.open({ start: 'normal', onPlay() {}, onBack() {} });
      const opensOn = first2 === 'fire' && picker.centre === 'ice';   // later, the newest unmet jelly leads again
      picker.close();
      return ok(/Fire Jelly/.test(first) && /Ice Jelly/.test(second) && picked && run.jelly === was && /Unlocked/.test(end) && buttons.some((t) => /Try again/.test(t)) && opensOn, { first, second, picked, buttons, opensOn });
    } finally { back(); localStorage.removeItem('jellyrun.jelly'); G().menus.close(); run.ui.award([]); }
  },
});

story('types/two-unlocks-reveal-in-turn', {
  about: 'Two jellies opened in one run are revealed one after the other ("1 of N", then "2 of N", golden awards after them), each with its own Continue.',
  setup() {},
  play() {
    const { run } = G(), back = asPlayer(true, { feats: { elites: 2 }, book: { bosses: [] } });
    try {
      metNormal(); fresh({ types: 'normal' }); run.dev = false;
      run.eliteDefeated(elite('mug')); beatBoss(run);   // the third Elite opens Ice, the boss opens Fire
      endNow(run);
      const first = award()?.textContent || '';
      award().querySelector('[data-next]').click();
      const second = award()?.textContent || '';
      for (let i = 0; i < 5 && award(); i++) award().querySelector('[data-next]').click();
      return ok(/1 of \d/.test(first) && /Fire Jelly/.test(first) && /2 of \d/.test(second) && /Ice Jelly/.test(second) && !award(), { first, second });
    } finally { back(); G().menus.close(); run.ui.award([]); }
  },
});

story('types/new-pip-clears-when-selected', {
  about: 'An open jelly the player has not met carries a New pip and the pick screen opens on it; selecting it once clears the pip for good.',
  setup() {},
  play() {
    const { picker } = G(), back = asPlayer(true, { feats: { elites: 0 }, book: { bosses: [STAGES[0].boss.kind] } });
    try {
      metNormal(); fresh({ types: 'normal' });
      picker.open({ start: 'normal', onPlay() {}, onBack() {} });
      const pip = (id) => !picker.tiles[picker.ids.indexOf(id)].querySelector('.tp-pip-new').hidden;
      const opened = picker.centre === 'fire' && pip('fire') && !pip('normal') && newJellies().join() === 'fire';
      picker.go(picker.ids.indexOf('normal')); picker.go(picker.ids.indexOf('fire'));
      const cleared = !pip('fire') && newJellies().length === 0;
      picker.close(); picker.open({ start: 'normal', onPlay() {}, onBack() {} });
      const stays = picker.centre === 'normal' && !pip('fire');
      picker.close();
      return ok(opened && cleared && stays, { opened, cleared, stays });
    } finally { back(); picker.close(); }
  },
});

story('types/old-save-gets-no-reveal', {
  about: 'A save from before the reveal that already holds some jellies counts them as met on its first run: no New pip, the pick screen opens where it was, and a run that opens nothing shows no reveal.',
  setup() {},
  play() {
    const { run, picker } = G(), back = asPlayer(true, { feats: { elites: 3 }, book: { bosses: [STAGES[0].boss.kind] } });
    try {
      localStorage.removeItem(SEEN_JELLIES_KEY);
      fresh({ types: 'normal' }); run.dev = false;   // the run's start reads the save
      const met = ['normal', 'fire', 'ice'].every((id) => seenJellies().has(id)) && newJellies().length === 0;
      endNow(run);
      const quiet = !award();
      run.ui.close();
      picker.open({ start: 'normal', onPlay() {}, onBack() {} });
      const still = picker.centre === 'normal' && [...picker.root.querySelectorAll('.tp-pip-new')].every((p) => p.hidden);
      picker.close();
      return ok(met && quiet && still, { met, quiet, still });
    } finally { back(); picker.close(); G().menus.close(); }
  },
});
