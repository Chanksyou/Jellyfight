// Stories: what "Again, Little Light" remembers of its dead (src/deaths.js), its own words at a run's turns (src/world-words.js) and the
// pieces of its story (src/pieces.js). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, asPlayer, fresh, ok, step, story, stub } from './kit.js';
import { CONTENT } from '../content.js';
import { LOOK } from '../look.js';
import { bus } from '../events.js';
import { ELITE_SELF } from '../elites.js';
import { DEATHS_KEY, KEEP, KILLERS, BUGS, LINES, deaths, lineFor, pastSelves, reach, remember } from '../deaths.js';
import { PIECES, settlePieces, showPieces } from '../pieces.js';
import { HOMES_KEY } from '../coast-homes.js';
import { FOUND_KEY } from '../collection.js';
import { FEATS_KEY } from '../cosmetics.js';
import { wordsOf } from '../world-words.js';

const APARTMENT_WORDS = /dried out|polyp|apartment|\bact \d/i;
// with nothing remembered, found or won yet; then all of it as it was
async function anew(f) {
  const keys = ['jellyrun.act1deaths', DEATHS_KEY, HOMES_KEY, FOUND_KEY, FEATS_KEY], was = keys.map((k) => localStorage.getItem(k));
  keys.forEach((k) => localStorage.removeItem(k));
  try { return await f(); } finally { keys.forEach((k, i) => (was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i]))); }
}
const text = () => G().run.ui.modal.innerText;
// die to `by`, and wait for the end screen: what it says
async function die(by) {
  const { run } = G(); run.killedBy = { unit: by, source: by }; run.die();
  for (let i = 0; i < 100 && run.ui.modal.hidden; i++) await new Promise((r) => setTimeout(r, 50));
  return text();
}

story('wild/a-death-is-remembered', {
  about: 'Dying in the new world is kept: where, to what, and the jelly as it was; its end screen speaks this world\'s words with one line from the Elderbell, and names a piece it found. A dev run\'s death keeps nothing.',
  jungle: true,
  setup() { fresh(); },
  play: () => anew(async () => {
    const { run } = G(), back = asPlayer(true);
    try {
      localStorage.setItem(FOUND_KEY, '{"bosses":["tanglecrown"]}'); run.carry = null; run.start(); run.startPicked = true; const says = await die('tanglecrown'), d = deaths(), one = d.last[0];
      const kept = d.n === 1 && d.at.jungle === 1 && d.by.tanglecrown === 1 && one.jelly === run.jelly && /^#/.test(one.look?.color) && d.pieces.join() === 'lights';
      const words = says.includes(LINES[1]) && /Your light went out/.test(says) && /Put out by/.test(says) && /Seven lights/.test(says) && !APARTMENT_WORDS.test(says.replace(/Finish act \d/, ''));   // (a jelly type's own unlock is worded the same in both worlds)
      run.ui.close(); run.start(); const second = await die('roach'); run.ui.close();
      run.start(); run.devRun(); await die('roach'); const dev = deaths().n === 2;
      run.start(); run.selves = ['whole', 'broken']; run.carry = run.carryOver(); run.start(); const on = run.selves.join() === 'whole,broken'; run.carry = null;   // how the Bosses' dead were left goes on into the next act
      return ok(kept && words && second.includes(LINES[2]) && dev && on, { on,  kept, words, dev, says: says.slice(0, 200), second: second.slice(0, 80) });
    } finally { run.ui.close(); back(); run.start(); fresh(); }
  }),
});

story('wild/her-line-fits-what-put-you-out', {
  about: 'The Elderbell keeps what she says at set deaths; at any other, an Elite or a Boss has a line of its own every time, a bug its land\'s line the first time that kind does it, and the rest is always the first. Each fits on two lines of a phone.',
  jungle: true,
  setup() {},
  play: () => anew(() => {
    const at = (place, by) => lineFor(remember({ place, by, jelly: 'fire', look: null }), !!CONTENT.enemies[by]);
    const set = [at('jungle', 'veilcrane'), at('jungle', 'veilcrane')].join() === [LINES[1], LINES[2]].join();
    const elite = at('jungle', 'veilcrane') === KILLERS.veilcrane, boss = at('mire', 'underbell') === KILLERS.underbell, five = at('coast', 'farbell') === LINES[5];
    const bug = at('mire', 'housefly') === BUGS.mire, again = at('mire', 'housefly') === LINES[1], /* a hazard is no bug */ none = at('mire', 'sour') === LINES[1] && at('mire', null) === LINES[1] && lineFor(null, true) === LINES[1];
    const all = [...Object.values(KILLERS), ...Object.values(BUGS)], short = all.every((l) => l.length <= 60 && !APARTMENT_WORDS.test(l)) && new Set(all).size === 20;
    return ok(set && elite && boss && five && bug && again && none && short, { set, elite, boss, five, bug, again, none, short });
  }),
});

story('wild/a-boss-comes-and-goes-with-nothing-over-it', {
  about: 'While a new world\'s Boss comes for the jelly, goes, or the jelly dies, the Health, map, bars and thumb controls fade out and no pop-up opens; they are back for the fight. Its last words are one quiet line that goes by itself.',
  jungle: true, phone: true,
  setup() { fresh({ elites: false }); },
  play: async () => {
    const { run } = G(), toasts = [], at = (q) => +getComputedStyle(document.querySelector(q)).opacity, wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const seen = async () => { step(2); await wait(600); return [...['#hud .tl', '#hud .map', '#hud .boss', '#touch'].map(at)].map((v) => +v.toFixed(2)).join(); };
    stub(run.hud, 'toast', (t) => toasts.push(t));
    try {
      const before = await seen(); run.startBossIntro(); const comes = await seen(); step(60 * 12, () => run.phase === 'boss' && run.boss?.came); run.boss.damage = () => {}; const fight = await seen();
      stub(run, 'later', () => {}); run.onBossDead({ impact: false }); const goes = await seen(), line = document.querySelector('.farewell'), said = line?.textContent, by = line?.getAnimations()[0]?.effect.getTiming();
      fresh({ elites: false }); const after = await seen(); run.phase = 'dead'; const dead = await seen(); run.phase = 'explore';
      return ok(before === '1,1,1,1' && comes === '0,0,0,0' && fight === before && goes === comes && after === before && dead === comes && !toasts.length && said === run.stage.boss.falls && by?.duration > 2000, { before, comes, fight, goes, after, dead, toasts, said });
    } finally { document.querySelector('.farewell')?.remove(); fresh(); }
  },
});

story('wild/elites-and-bosses-are-freed', {
  about: 'In the new world a beaten Elite is itself again (herself, himself), and a Boss\'s name card says something else once it has put you out, and again once you have beaten it; as it falls it has words of its own.',
  jungle: true,
  setup() { fresh({ elites: false }); },
  play: () => anew(() => {
    const { run } = G(), B = run.stage.boss, cards = [], said = [], off = bus.on('title_card', (c) => cards.push(c.sub)), meet = () => { fresh({ elites: false }); run.startBossIntro(); step(60 * 12, () => run.phase === 'boss' && run.boss?.came); };
    try {
      meet(); remember({ place: 'jungle', by: B.kind, jelly: 'fire', look: null }); meet(); localStorage.setItem(FOUND_KEY, `{"bosses":["${B.kind}"]}`); meet();
      stub(run, 'later', () => {}); stub(run.hud, 'tells', (t) => said.push(t)); run.onBossDead();
      const freed = wordsOf(1).freed('The Wickmother', ELITE_SELF.wickmother, 'west north high ground');
      return ok(cards.join() === [B.line, B.lineLost, B.lineWon].join() && said.includes(B.falls) && /^The Wickmother is herself again\. /.test(freed), { cards, said, freed });
    } finally { off?.(); fresh(); }
  }),
});

story('wild/an-elite-heals-with-nothing-over-it', {
  about: 'In the new world no words come over an Elite while its color returns: about 4 s later one quiet line, low on the screen, says it is itself again and where the Treasure is.',
  jungle: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { run } = G(), toasts = [], line = () => document.querySelector('.farewell');
    try {
      stub(run.hud, 'toast', (t) => toasts.push(t)); run.eliteTreasure(run.player.position.clone(), 'It is itself again.', 2400);
      const e = line(), by = e?.getAnimations()[0], at = (ms) => { by.pause(); by.currentTime = ms; return +getComputedStyle(e).opacity; }, { delay, duration } = by?.effect.getTiming() || {};
      const out = { said: e?.textContent, toasts, delay, hidden: at(delay - 50), shown: at(delay + duration / 2) };
      run.startBossIntro(); out.clear = !line();
      return ok(out.clear && out.said === 'It is itself again.' && !toasts.length && delay >= 3000 && out.hidden === 0 && out.shown === 1, out);
    } finally { line()?.remove(); fresh(); }
  },
});

story('wild/last-pulse', {
  about: 'The first farewell lasts longer. Space or tap brings up the results once. Details and Back do not record another death, and a new run removes the light.',
  jungle: true,
  setup() { fresh({ elites: false }); },
  play: () => anew(() => {
    const { run } = G(), back = asPlayer(true), D = run.driedOut;
    try {
      run.start(); run.die();
      const first = D.pulse;
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
      const ended = first.settled && !D.jelly.visible && !!run.ui.modal.querySelector('.jf-pulse');
      const press = (word) => [...run.ui.modal.querySelectorAll('button')].find((b) => b.textContent.includes(word))?.click();
      press('Run details');
      const details = !!run.ui.modal.querySelector('.jf-stats');
      press('Back');
      const once = !!run.ui.modal.querySelector('.jf-pulse') && deaths().n === 1;
      run.ui.close(); run.start(); run.die();
      const next = D.pulse;
      window.dispatchEvent(new MouseEvent('click'));
      const quick = next.settled && (first.calm || next.duration < first.duration);
      run.ui.close(); run.start();
      const gone = !first.canvas.isConnected && !next.canvas.isConnected;
      return ok(ended && details && once && quick && gone, { ended, details, once, quick, gone });
    } finally { run.ui.close(); back(); run.start(); fresh(); }
  }),
});

story('wild/a-light-goes-out-over-still-water', {
  about: 'Behind the new world\'s death screen is its own night: still water in the colours of the land the jelly died in, the Elderbell\'s light over it, and the jelly gone to ash; drawn by the shader the title already built. A new run takes it away.',
  jungle: true, readback: true,
  setup() { fresh({ elites: false }); },
  play() {
    const { run, mainMenu } = G(), D = run.driedOut, U = D.land.material.uniforms, hex = (k) => '#' + U[k].value.getHexString();
    const program = (B) => { B.mesh.visible = true; renderer.compile(B.mesh, camera, scene); return renderer.properties.get(B.material).currentProgram; }, { renderer, scene, camera } = G().APT, title = program(mainMenu.water), same = !!title && program(D.land) === title && !mainMenu.water.material.uniforms.still.value;   // nothing is built at a death
    mainMenu.water.mesh.visible = D.land.mesh.visible = false;
    D.begin(); step(120); const at = U.bellAt.value;
    const own = D.land.mesh.visible && U.still.value > 0 && !U.cracks.value && document.body.classList.contains('light-out') && ['high', 'low', 'near'].every((k, i) => hex(['deep', 'shallow', 'ground'][i]) === LOOK.color(`place-jungle-${k}`, ''));
    // the bell is there: its middle is lighter than the same height across the sky, and so is its picture in the water
    const gl = renderer.getContext(), px = (x, y) => { const p = new Uint8Array(4); gl.readPixels(Math.round(x * gl.drawingBufferWidth), Math.round(y * gl.drawingBufferHeight), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, p); return p[0] + p[1] + p[2]; };
    G().gfx.render(); const H = U.horizon.value, up = px(at.x, H + at.y + 0.05), off = px(0.6, H + at.y + 0.05), down = px(at.x, H - at.y), downOff = px(0.6, H - at.y);
    run.start(); const gone = !D.land.mesh.visible && !document.body.classList.contains('light-out');
    return ok(own && up > off * 1.3 && down > downOff * 1.15 && same && gone, { own, up, off, down, downOff, same, gone });
  },
});

story('wild/your-dead-by-who-has-them', {
  about: 'The dead a Boss holds: those it killed first, then those who fell in its land, then the rest, newest first; no more than there are, and only the last few whole ones are kept.',
  setup() {},
  play: () => anew(() => {
    const none = pastSelves('underbell', 'mire', 4).length;
    for (const [place, by] of [['jungle', 'roach'], ['mire', 'underbell'], ['mire', 'housefly'], ['shore', 'stillclaw'], ['mire', 'underbell']]) remember({ place, by, jelly: 'fire', look: null });
    const order = pastSelves('underbell', 'mire', 4).map((d) => `${d.place}:${d.by}`).join(), all = pastSelves('underbell', 'mire').length;
    for (let i = 0; i < 20; i++) remember({ place: 'coast', by: 'farbell', jelly: 'ice', look: null });
    const s = deaths(); localStorage.setItem(DEATHS_KEY, '{"n":"x","last":[7,null],"by":[1]}'); const broken = pastSelves('underbell', 'mire').length === 0 && deaths().n === 0;
    return ok(none === 0 && order === 'mire:underbell,mire:underbell,mire:housefly,shore:stillclaw' && all === 5 && s.n === 25 && s.last.length === KEEP && broken, { none, order, all, n: s.n, kept: s.last.length, broken });
  }),
});

story('wild/pieces-are-earned-by-deeds', {
  about: 'With nothing done every piece is an empty place that shows its deed; dying earns none; each deed opens its own piece, once, and one done before the pieces were there counts too; the page reads a found one out and an empty one\'s deed, and Close goes back.',
  setup() {},
  play: () => anew(() => {
    const { run } = G(), first = settlePieces().length; let went = 0;
    showPieces(run.ui, () => went++); const M = run.ui.modal, empty = M.querySelectorAll('.pc-slot').length === PIECES.length && !M.querySelector('.pc-slot.found') && text().includes(PIECES[0].deed);
    M.querySelector('[data-back]').click();
    for (const [place, by] of [['jungle', 'tanglecrown'], ['shore', 'wrackhound'], ['shore', 'stillclaw']]) remember({ place, by, jelly: 'fire', look: null });
    reach('jungle'); const died = settlePieces().length; reach('mire'); const bog = settlePieces().map((p) => p.id).join();
    localStorage.setItem(FOUND_KEY, '{"bosses":["tanglecrown","stillclaw"],"elites":["wrackhound"]}'); const three = settlePieces().map((p) => p.id).sort().join(), again = settlePieces().length;
    localStorage.setItem(HOMES_KEY, '1'); localStorage.setItem(FOUND_KEY, '{"bosses":["underbell"]}');
    showPieces(run.ui, () => went++); const six = M.querySelectorAll('.pc-slot.found').length, fresh_ = M.querySelectorAll('.pc-slot.new').length, reads = text().includes('The same bell') && text().includes('Acidic Bog');
    M.querySelector(`.pc-slot[data-i="${PIECES.findIndex((p) => p.id === 'counted')}"]`).click(); const deed = text().includes('Reach the Morrow Sands.') && !text().includes('It counted');
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', cancelable: true })); if (went < 2) M.querySelector('[data-back]')?.click();
    return ok(!first && empty && !died && bog === 'crumbs' && three === 'ferry,lights,tired' && !again && six === 6 && fresh_ === 2 && reads && deed && went === 2, { first, empty, died, bog, three, again, six, fresh_, reads, deed, went });
  }),
});

story('wild/end-screen-shows-new-pieces', {
  about: 'On a phone held sideways, a death that found pieces says so in words, with each one\'s picture whole inside one button: the name of a single piece, the count of all of them. It opens the page at a new one, Escape comes back to it, Run details doesn\'t say it again, and a run that found none shows nothing.',
  jungle: true, phone: true,
  setup() { fresh({ elites: false }); },
  play: () => anew(async () => {
    const { run } = G(), M = run.ui.modal, back = asPlayer(true), found = () => M.querySelector('.jf-new-pieces'), press = (word) => [...M.querySelectorAll('button')].find((b) => b.textContent.includes(word)).click();
    const end = async (n) => { localStorage.setItem(DEATHS_KEY, JSON.stringify({ ...deaths(), pieces: PIECES.slice(n).map((p) => p.id) })); run.ui.close(); run.start(); await die('roach'); };
    const inside = () => { const q = found().getBoundingClientRect(); return q.height >= 44 && q.right <= innerWidth && [...found().querySelectorAll('img')].every((i) => { const r = i.getBoundingClientRect(); return r.width >= 36 && r.left >= q.left && r.right <= q.right && r.top >= q.top && r.bottom <= q.bottom; }); };
    try {
      run.carry = null; localStorage.setItem(HOMES_KEY, '1');
      localStorage.setItem(FOUND_KEY, JSON.stringify({ elites: Object.keys(CONTENT.elites), bosses: Object.keys(CONTENT.bosses) })); reach('coast');
      await end(1); const one = found().innerText.trim() === `New story piece found: ${PIECES[0].name}` && found().querySelectorAll('img').length === 1 && inside();
      await end(PIECES.length); const all = found().innerText.trim() === `New story pieces found: ${PIECES.length}` && found().querySelectorAll('img').length === PIECES.length && inside();
      found().click(); const reads = text().includes(PIECES[0].text) && M.querySelectorAll('.pc-slot.new').length === PIECES.length;
      dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', cancelable: true })); const again = !!found();
      press('Run details'); const once = !found() && !/story piece/i.test(text()) && [...M.querySelectorAll('button')].some((b) => b.textContent === 'Pieces');
      await end(0); const none = !found();
      return ok(one && all && reads && again && once && none, { one, all, reads, again, once, none });
    } finally { run.ui.close(); back(); run.start(); fresh(); }
  }),
});

story('wild/every-elite-has-a-piece', {
  about: 'Beating an Elite of the new world for the first time finds a piece of its own, each with its picture; and on the page every slot can be tapped, none over another.',
  setup() {},
  play: () => anew(async () => {
    const { run } = G(), kinds = ['jungle', 'mire', 'shore', 'coast'].flatMap((l) => PIECES.filter((p) => p.at === l && /^Beat/.test(p.deed)).map((p) => p.deed)), wild = Object.keys(CONTENT.elites).filter((k) => CONTENT.elites[k].test), got = [];
    for (const k of wild) { localStorage.setItem(FOUND_KEY, JSON.stringify({ elites: [k] })); const now = settlePieces(); got.push(now.filter((p) => p.deed === `Beat ${CONTENT.elites[k].name.replace('The', 'the')}.`).length === 1); }
    const drawn = (await Promise.all(PIECES.map((p) => fetch(`assets/ui/pieces/${p.id}.svg`).then((r) => r.ok)))).every(Boolean);
    showPieces(run.ui, () => {}); const at = [...run.ui.modal.querySelectorAll('.pc-slot')].map((b) => { const q = b.getBoundingClientRect(); return [q.x + q.width / 2, q.y + q.height / 2, q.width / 2]; });
    run.ui.modal.querySelector('[data-back]').click();
    const apart = at.every((p, i) => p[2] >= 21.9 && at.every((q, j) => j <= i || Math.hypot(p[0] - q[0], p[1] - q[1]) > p[2] + q[2]));
    return ok(wild.length === 12 && got.every(Boolean) && drawn && apart && kinds.length === 15, { wild, got, drawn, apart, kinds: kinds.length });
  }),
});

story('wild/the-one-you-fell-from-hangs-dark', {
  about: 'Each run falls from another lobe of the Elderbell\'s heart than the run before it, one of the two nearest to where it lands, and the last run\'s hangs dark. The first run finds none dark, and a dev run remembers nothing.',
  jungle: true,
  setup() { fresh({ elites: false }); },
  play: () => anew(() => {
    const { run, player, APT } = G(), B = APT.jungle.opening, dark = B.elder.uniforms.uSpent, seen = [];
    const open = (keep) => { run.start(); B.begin(player, true, G().world, keep); const at = [0, 1, 2, 3].map((i) => { const was = B.egg.clone(); B.hold(i); const d = B.egg.distanceTo(was); B.egg.copy(was); return d; }); B.finish(); return [at.indexOf(Math.min(...at)), dark.value]; };
    try {
      const dev = open(false), none = deaths().fell === null; for (let i = 0; i < 3; i++) seen.push(open(true));
      const [a, b] = B.near;
      return ok(a !== b && none && dev.join() === [a, -1].join() && seen.join(' ') === [[a, -1], [b, a], [a, b]].join(' '), { near: B.near, dev, none, seen });
    } finally { dark.value = -1; run.start(); fresh(); }
  }),
});

story('vocabulary/each-world-says-it-its-own-way', {
  about: 'The new world\'s words at a run\'s turns hold none of the apartment\'s, and the apartment\'s are as they always were.',
  setup() {},
  play() {
    const next = { id: 2, subtitle: 'The Acidic Bog' }, say = (w) => Object.values(w).map((v) => (typeof v === 'function' ? v(v.length === 2 ? 1 : next, 'The Living Jungle') : v)).join('\n');
    const wild = say(wordsOf(1)), home = say(wordsOf(0));
    return ok(!APARTMENT_WORDS.test(wild) && /You dried out\nBack to a polyp. Another run awaits.\n/.test(home) && /On to act 2 →/.test(home), { wild, home });
  },
});
