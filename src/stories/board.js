// The leaderboard screen on the game's own site: a tab for Champions, All and each jelly type, a board kept
// for each type (worker/index.js), your own row always shown. Fixtures stand in for the Worker's answers.
import { Leaderboard } from '../leaderboard.js';
import { G, asPlayer, fresh, ok, story } from './kit.js';
import { DEPTH_KEY } from '../depth.js';

const LOOKS = [{ body: 'moon', color: '#ff5fa2', accent: '#ffd23a' }, { body: 'lion', color: '#4dff7a', accent: '#1f6b3a' }, { body: 'box', color: '#6aa9ff', accent: '#fff' }];
const TYPES = ['normal', 'fire', 'lightning', 'ice', 'poison', 'wind', 'glitter'];   // tentacle is left empty on purpose
const row = (i, jelly, score, extra = {}) => ({ name: 'Jelly ' + i, jelly, score, acts: 4, clean: 0, won: true, look: LOOKS[i % 3], at: 1000 + i, ...extra });
const list = (jelly, n, top = 50000, extra = {}) => Array.from({ length: n }, (_, i) => row(i, jelly, top - i * 100, i === 0 ? extra : {}));

// What the Worker answers for each tab (see its top-of-file note): me is 'me'
export const fixture = () => ({
  champions: { season: 1, tab: 'champions', mine: null, top: TYPES.map((t, i) => row(i, t, 40000 + i * 1000, t === 'ice' ? { id: 'me', name: 'Chan', clean: 3 } : { won: i % 2 === 0, acts: 3 })) },
  all: { season: 1, tab: 'all', mine: { ...row(0, 'ice', 57300, { id: 'me', name: 'Chan', clean: 3 }), place: 1 }, top: [row(0, 'ice', 57300, { id: 'me', name: 'Chan', clean: 3 }), row(1, 'normal', 55120, { clean: 1 }), row(2, 'fire', 48200, { won: false, acts: 4 })] },
  ice: { season: 1, tab: 'ice', mine: { ...row(0, 'ice', 57300, { id: 'me', name: 'Chan', clean: 3 }), place: 1 }, top: [row(0, 'ice', 57300, { id: 'me', name: 'Chan', clean: 3 }), row(1, 'ice', 55120, { clean: 1 }), row(2, 'ice', 48200, { won: false, acts: 4 }), row(3, 'ice', 37900, { won: false, acts: 3 }), row(4, 'ice', 24650, { won: false, acts: 2 })] },
  fire: { season: 1, tab: 'fire', mine: null, top: list('fire', 3, 41000) },
  lightning: { season: 1, tab: 'lightning', mine: null, top: list('lightning', 10, 52000) },
  normal: { season: 1, tab: 'normal', mine: null, top: [] },
});

// A fetch that answers from `boards`, noting what was asked (and every post)
export function fakeWorker(boards) {
  const log = { gets: [], posts: [] };
  const real = window.fetch;
  window.fetch = async (url, opts = {}) => {
    const u = String(url);
    if (!u.startsWith('api/scores')) return Response.json({});
    if (opts.method === 'POST') { log.posts.push(JSON.parse(opts.body)); return Response.json({ posted: true }); }
    const q = new URL(u, 'http://x/').searchParams, tab = (q.get('board') === 'deep' ? 'deep:' : '') + (q.get('tab') || 'all'), past = q.get('season');   // the Deep End's board: 'deep:<tab>'
    log.gets.push(past ? `s${past}-${tab}` : tab);
    return Response.json(boards[past ? `s${past}-${tab}` : tab] || { season: past ? +past : 1, tab, top: [], mine: null });
  };
  return { log, restore() { window.fetch = real; } };
}

// Season 1 as it ended, for a board that is now on season 2: what ?season=1 answers
export const pastFixture = () => ({
  's1-champions': { season: 1, tab: 'champions', mine: null, top: [row(0, 'ice', 51000, { name: 'Frost' }), row(1, 'fire', 44000, { won: false, acts: 3 }), row(2, 'normal', 30000, { won: false, acts: 2 })] },
  's1-all': { season: 1, tab: 'all', mine: null, top: [row(0, 'ice', 51000, { name: 'Frost' }), row(1, 'fire', 44000, { won: false, acts: 3 }), row(2, 'normal', 30000, { won: false, acts: 2 })] },
});

// A web Leaderboard with its tabs already in (a screen opens in one step: nothing waits for a read)
export function webBoard(boards) {
  const realClaude = window.claude;
  delete window.claude;
  const B = new Leaderboard();
  window.claude = realClaude;
  B.web = true; B.status = 'live'; B.id = 'me'; B.canWrite = true; B.season = 1; B.ready = Promise.resolve(true);
  for (const [tab, d] of Object.entries(boards)) B.tabs.set(tab, { top: d.top, mine: d.mine, visit: B.visit });
  B.mine = boards.all.mine;
  return B;
}

const modal = () => document.querySelector('.jf-modal');
const tabBtn = (id) => modal().querySelector(`.jf-board-tabs [data-tab="${id}"]`);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const rowsText = () => [...modal().querySelectorAll('.jf-stats > span')].map((e) => e.innerText.replace(/\s+/g, ' ').trim());

// Open the board on a fake Worker; run `fn`, then put everything back
async function withBoard(boards, fn) {
  const { run } = G(), realBoard = run.board, worker = fakeWorker(boards), player = asPlayer(true);   // a returning player: every jelly's tab is there
  try {
    delete window.claude;
    const B = run.board = new Leaderboard(); await B.ready; B.id = 'me';   // the fixtures' own rows carry this id
    return await fn({ run, B, worker });
  } finally {
    run.board.onChange = null; run.endView = null; run.board = realBoard; worker.restore(); player();
    run.ui.close();
  }
}

story('board/tabs-switch-and-champions-show-every-type', {
  about: 'The leaderboard opens on Champions: a row for each jelly type with a season chip and a note saying how many you hold; a type nobody has played says Nobody yet. Tabs run Champions, All, then one for each jelly type; choosing one shows that board, with Won or the act reached and acts untouched on a second line, and All naming each run\'s type.',
  setup() { fresh({ elites: false }); },
  async play() {
    return withBoard(fixture(), async ({ run, B, worker }) => {
      run.showBoard(() => {});
      await wait(150);
      const tabs = [...modal().querySelectorAll('.jf-board-tabs button')].map((b) => b.dataset.tab);
      const opened = tabBtn('champions').getAttribute('aria-pressed') === 'true';
      const champs = rowsText();
      const note = modal().querySelector('.jf-board-body .sub')?.innerText || '';
      const chip = modal().querySelector('.jf-season')?.innerText || '';
      const empty = champs.length === 11 && /Nobody yet/.test(champs[10]) && /Tentacle Jelly/.test(champs[10]);
      tabBtn('all').click(); await wait(150);
      const all = rowsText();
      tabBtn('ice').click(); await wait(150);
      const ice = rowsText();
      const iceTab = tabBtn('ice');
      return ok(tabs.join() === 'champions,all,normal,fire,lightning,ice,poison,wind,glitter,summoner,prism,plunder,tentacle' && opened && chip === 'Season 1' && /You hold 1 of 11/.test(note) && empty
        && /Chan/.test(champs[3]) && /Ice Jelly · Won/.test(champs[3]) && iceTab.getAttribute('aria-pressed') === 'true' && iceTab.getAttribute('aria-label') === 'Ice Jelly'
        && all.length === 3 && /Ice Jelly · Won · 3 acts untouched/.test(all[0]) && /Normal Jelly · Won · 1 act untouched/.test(all[1]) && /Fire Jelly · Reached act 4/.test(all[2])
        && ice.length === 5 && /^1\. Chan \(you\) Won · 3 acts untouched/.test(ice[0]) && /Reached act 2/.test(ice[4]) && !/Ice Jelly/.test(ice[0])
        && /Your best with Ice Jelly: 57,300 \(#1\)/.test(modal().querySelector('.jf-board-body .sub').innerText) && worker.log.gets.includes('ice'),
      { tabs, opened, chip, note, champs, all, ice, gets: worker.log.gets });
    });
  },
});

story('board/own-row-stays-when-outside-the-top-10', {
  about: 'When your own row is not in a board\'s top 10 it is pinned under the list with its real place; when it is in the top 10 it stays in place and nothing is added.',
  setup() { fresh({ elites: false }); },
  async play() {
    const boards = fixture();
    boards.lightning = { season: 1, tab: 'lightning', top: list('lightning', 10, 52000), mine: { ...row(0, 'lightning', 9000, { id: 'me', name: 'Chan', won: false, acts: 2 }), place: 14 } };
    return withBoard(boards, async ({ run }) => {
      run.showBoard(() => {}, 'lightning');
      await wait(150);
      const out = rowsText(), pinned = /^14\. Chan \(you\) Reached act 2/.test(out[out.length - 1]) && out.length === 12 && !out.slice(0, 10).some((t) => /\(you\)/.test(t));
      tabBtn('ice').click(); await wait(150);
      const inside = rowsText(), once = inside.length === 5 && inside.filter((t) => /\(you\)/.test(t)).length === 1;
      return ok(pinned && once && tabBtn('lightning').getAttribute('aria-pressed') === 'false', { out, inside });
    });
  },
});

story('board/submit-is-offered-by-jelly-type', {
  about: 'A run is held against its own jelly type\'s board: a Fire run that makes the Fire top 10 is offered Submit score and posts even when your Ice run scores more, a run that cannot make its type\'s top 10 is told so, and the end screen\'s Leaderboard opens on that type\'s tab.',
  setup() { fresh({ elites: false }); },
  async play() {
    const boards = fixture();
    return withBoard(boards, async ({ run, B, worker }) => {
      const finish = async (jelly) => {
        run.jelly = jelly; run.t = run.duration;   // the whole night: a score of a few thousand
        run.endRun('Finished', '', 'Again'); await wait(250);
        return { text: modal().innerText, submit: [...modal().querySelectorAll('button')].some((b) => /Submit score/.test(b.textContent)), score: run.score() };
      };
      // Fire's board has room, and your best Ice run (57,300) is not Fire's
      const fire = await finish('fire');
      await B.load('ice');   // the Ice board, as the board screen would have read it
      const rules = { fireQualifies: B.qualifies(fire.score, 'fire'), iceBlocks: !B.qualifies(fire.score, 'ice'), ranks: B.rank('ice') === 1 && B.rank('fire') === null };
      const posted = await B.post({ score: fire.score, season: 1, jelly: 'fire', name: 'Chan' });
      // Lightning's board is full of bigger scores
      run.ui.close();
      const lightning = await finish('lightning');
      const tooLow = !lightning.submit && /not enough for the top 10 with this jelly type/.test(lightning.text) && B.cutoff('lightning') === 51100;
      // the Leaderboard button opens on the run's type
      [...modal().querySelectorAll('button')].find((b) => /Leaderboard/.test(b.textContent)).click(); await wait(150);
      const opensOn = tabBtn('lightning').getAttribute('aria-pressed') === 'true';
      return ok(fire.submit && rules.fireQualifies && rules.iceBlocks && rules.ranks && posted.posted && worker.log.posts.length === 1 && worker.log.posts[0].jelly === 'fire' && tooLow && opensOn,
        { fire: fire.submit, rules, posted, posts: worker.log.posts.length, tooLow, opensOn });
    });
  },
});

story('board/past-seasons-keep-the-old-champions', {
  about: 'While the board is on Season 1 there is no Past seasons button. On Season 2 the button opens a page with a tab for Season 1 showing its Champions (a row for each type that had one) and the top 3 of All, read once from the Worker with the season in the request; Back returns to the board on the tab it came from.',
  setup() { fresh({ elites: false }); },
  async play() {
    const first = await withBoard(fixture(), async ({ run }) => {
      run.showBoard(() => {}); await wait(100);
      return [...modal().querySelectorAll('.btns button')].some((b) => /Past seasons/.test(b.textContent));
    });
    const now = Object.fromEntries(Object.entries(fixture()).map(([k, d]) => [k, { ...d, season: 2 }]));   // the Worker has moved on
    const boards = { ...now, ...pastFixture() };
    return withBoard(boards, async ({ run, B, worker }) => {
      run.showBoard(() => {}, 'all'); await wait(150);
      const button = [...modal().querySelectorAll('.btns button')].find((b) => /Past seasons/.test(b.textContent));
      button?.click(); await wait(250);
      const title = modal().querySelector('h2')?.innerText || '', tabs = [...modal().querySelectorAll('.jf-board-tabs button')].map((b) => b.innerText);
      const rows = rowsText(), heads = [...modal().querySelectorAll('.jf-sec')].map((e) => e.innerText);
      const asked = worker.log.gets.filter((g) => g.startsWith('s1-')).sort().join();
      [...modal().querySelectorAll('.btns button')].find((b) => /Back/.test(b.textContent)).click(); await wait(150);
      const back = tabBtn('all')?.getAttribute('aria-pressed') === 'true';
      return ok(first === false && !!button && /Past seasons/.test(title) && !/Season 2/.test(title) && tabs.join() === 'Season 1' && heads.join().toLowerCase() === 'champions,top 3'
        && rows.length === 8 && /Normal Jelly · Reached act 2/.test(rows[1]) && /Frost Ice Jelly · Won/.test(rows[3]) && /^1\. Frost/.test(rows[5]) && /^3\. Jelly 2/.test(rows[7])
        && asked === 's1-all,s1-champions' && back, { first, title, tabs, heads, rows, asked, back });
    });
  },
});

// --- the Deep End's board (worker/index.js deep_board; docs/heat-pact/design.md §5)
// Play with this Deep End record (open: { <jelly>: best }), then put the real one back
async function withDepth(open, fn) {
  const was = localStorage.getItem(DEPTH_KEY);
  localStorage.setItem(DEPTH_KEY, JSON.stringify({ v: 1, types: Object.fromEntries(Object.entries(open).map(([id, best]) => [id, { open: '2026-12-09', best, paid: best, tridents: {} }])) }));
  try { return await fn(); } finally { if (was === null) localStorage.removeItem(DEPTH_KEY); else localStorage.setItem(DEPTH_KEY, was); }
}
const deepFixture = () => ({ ...fixture(),
  'deep:champions': { season: 1, tab: 'champions', mine: null, top: [row(0, 'fire', 62000, { depth: 18, name: 'Abyss' }), row(1, 'normal', 30000, { depth: 4, won: false, acts: 3 })] },
  'deep:all': { season: 1, tab: 'all', mine: null, top: [row(0, 'fire', 62000, { depth: 18, name: 'Abyss' })] } });
const buttonsText = () => [...modal().querySelectorAll('.btns button')].map((b) => b.textContent.trim());

story('board/deep-switch-hidden-without-a-win', {
  about: 'A save with no Deep End open sees one leaderboard and no switch; once a jelly type\'s Deep End is open the board offers The Deep End, which opens the same tabs on the Deep End\'s board, on deeper water, each row with its Depth and the Trident its win earned, and a Leaderboard button goes back.',
  setup() { fresh({ elites: false }); },
  async play() {
    return withBoard(deepFixture(), async ({ run, worker }) => {
      const was = localStorage.getItem(DEPTH_KEY);
      localStorage.setItem(DEPTH_KEY, JSON.stringify({ v: 1, types: {} }));
      let none;
      try { run.showBoard(() => {}); await wait(150); none = buttonsText(); } finally { if (was === null) localStorage.removeItem(DEPTH_KEY); else localStorage.setItem(DEPTH_KEY, was); }
      return withDepth({ normal: 0 }, async () => {
        run.showBoard(() => {}); await wait(150);
        const plain = buttonsText();
        [...modal().querySelectorAll('.btns button')].find((b) => /The Deep End/.test(b.textContent)).click(); await wait(200);
        const deep = { title: modal().querySelector('h2')?.textContent || '', cls: !!modal().querySelector('.jf-board.jf-deep'), rows: rowsText(), values: [...modal().querySelectorAll('.jf-stats > b')].map((b) => b.textContent.trim()),
          gold: modal().querySelectorAll('.jf-stats .de-tri--won').length, buttons: buttonsText() };
        [...modal().querySelectorAll('.btns button')].find((b) => /Leaderboard/.test(b.textContent)).click(); await wait(150);
        const back = modal().querySelector('h2')?.textContent || '';
        return ok(!none.some((t) => /Deep End/.test(t)) && plain.some((t) => /The Deep End/.test(t)) && /The Deep End/.test(deep.title) && deep.cls
          && worker.log.gets.includes('deep:champions') && deep.values.some((v) => /Depth 18/.test(v) && /62,000/.test(v)) && deep.gold === 1 && !deep.buttons.some((t) => /Past seasons/.test(t))
          && /Leaderboard/.test(back), { none, plain, deep, back, gets: worker.log.gets });
      });
    });
  },
});

story('board/deep-run-posts-to-the-deep-board', {
  about: 'A Deep End run\'s end screen offers Submit score against its type\'s Deep End board, and posts the score with its Depth bonus and its Depth; its Leaderboard button opens the Deep End\'s board.',
  setup() { fresh({ elites: false }); },
  async play() {
    return withBoard(deepFixture(), async ({ run, B, worker }) => withDepth({ fire: 0 }, async () => {
      run.jelly = 'fire'; run.t = run.duration; run.pressures = { hardBacks: 2, quickLegs: 1 }; run.depth = 4;
      try {
        run.endRun('Finished', '', 'Again'); await wait(250);
        const base = run.score(), submit = [...modal().querySelectorAll('button')].find((b) => /Submit score/.test(b.textContent));
        submit?.click(); await wait(300);
        const post = worker.log.posts[0];
        run.ui.close(); run.endRun('Finished', '', 'Again'); await wait(200);
        [...modal().querySelectorAll('button')].find((b) => /Leaderboard/.test(b.textContent)).click(); await wait(150);
        const opens = /The Deep End/.test(modal().querySelector('h2')?.textContent || '') && worker.log.gets.includes('deep:fire');
        return ok(!!submit && post?.depth === 4 && post.score === Math.round(base * 1.2) && post.jelly === 'fire' && opens, { submit: !!submit, post, base, opens, gets: worker.log.gets });
      } finally { run.pressures = {}; run.depth = 0; }
    }));
  },
});

// A name someone else has (a first run left empty is sent as Guest): the end screen says so under the Name box,
// scrolls that box into sight and puts the cursor in it, and the score posts under the next name typed
const takenNameStory = {
  about: 'When Submit score is refused because the name is in use, the end screen says so under the Name box (not cut off beside the score), scrolls the box into view with the cursor in it, and the score posts once another name is typed.',
  setup() { fresh({ elites: false }); },
  async play() {
    const boards = fixture();
    boards.all = { ...boards.all, mine: null, top: boards.all.top.filter((r) => r.id !== 'me') };   // a first-time player: no name on the board yet
    return withBoard(boards, async ({ run, B, worker }) => {
      B.mine = null;
      const oldName = localStorage.getItem('jellyrun.name'), names = [];
      localStorage.removeItem('jellyrun.name');
      const fake = window.fetch;
      window.fetch = async (url, opts = {}) => {
        if (String(url).startsWith('api/scores') && opts.method === 'POST') {
          const { name } = JSON.parse(opts.body); names.push(name);
          if (name === 'Guest') return Response.json({ posted: false, why: 'taken' }, { status: 409 });
        }
        return fake(url, opts);
      };
      const submit = () => [...modal().querySelectorAll('button')].find((b) => /Submit score/.test(b.textContent)).click();
      try {
        run.jelly = 'normal'; run.t = run.duration;
        run.endRun('Finished', '', 'Again'); await wait(250);
        submit();
        for (let i = 0; i < 40 && !modal().querySelector('.jf-taken'); i++) await wait(100);
        const box = modal().querySelector('input[name="player"]'), note = modal().querySelector('.jf-taken');
        const scroller = modal().querySelector('.jf-end-body') || modal().querySelector('.jf-panel'), view = scroller.getBoundingClientRect(), at = box?.getBoundingClientRect();
        const told = !!note && /already in use/.test(note.textContent) && note.parentElement === box?.parentElement && !/couldn't post/.test(modal().innerText);
        const inSight = !!at && at.top >= view.top - 1 && at.bottom <= view.bottom + 1;
        const focused = document.activeElement === box || matchMedia('(pointer: coarse)').matches;   // a phone shows it; the keyboard comes up on a tap
        if (box) box.value = 'Black';
        submit();
        for (let i = 0; i < 40 && !/on the leaderboard/.test(modal().innerText); i++) await wait(100);
        const posted = names.join() === 'Guest,Black' && /on the leaderboard/.test(modal().innerText) && localStorage.getItem('jellyrun.name') === 'Black';
        return ok(told && inSight && focused && posted, { told, inSight, focused, posted, names, posts: worker.log.posts.length });
      } finally {
        if (oldName === null) localStorage.removeItem('jellyrun.name'); else localStorage.setItem('jellyrun.name', oldName);
      }
    });
  },
};
story('board/taken-name-points-at-the-name-box', takenNameStory);
story('phone/taken-name-points-at-the-name-box', { ...takenNameStory, phone: true });
