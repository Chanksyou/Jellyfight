// Stories: what "Again, Little Light" remembers of its dead (src/deaths.js), its own words at a run's turns (src/world-words.js) and the
// pieces of its story (src/pieces.js). Shared helpers are in ./kit.js; src/stories.js imports this file in order.
import { G, asPlayer, fresh, ok, story } from './kit.js';
import { DEATHS_KEY, KEEP, LINES, deaths, pastSelves, remember } from '../deaths.js';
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
      run.carry = null; run.start(); run.startPicked = true; const says = await die('tanglecrown'), d = deaths(), one = d.last[0];
      const kept = d.n === 1 && d.at.jungle === 1 && d.by.tanglecrown === 1 && one.jelly === run.jelly && /^#/.test(one.look?.color) && d.pieces.join() === 'lights';
      const words = says.includes(LINES[1]) && /Your light went out/.test(says) && /Put out by/.test(says) && /Seven lights/.test(says) && !APARTMENT_WORDS.test(says);
      run.ui.close(); run.start(); const second = await die('roach'); run.ui.close();
      run.start(); run.devRun(); await die('roach'); const dev = deaths().n === 2;
      run.start(); run.selves = ['whole', 'broken']; run.carry = run.carryOver(); run.start(); const on = run.selves.join() === 'whole,broken'; run.carry = null;   // how the Bosses' dead were left goes on into the next act
      return ok(kept && words && second.includes(LINES[2]) && dev && on, { on,  kept, words, dev, says: says.slice(0, 200), second: second.slice(0, 80) });
    } finally { run.ui.close(); back(); run.start(); fresh(); }
  }),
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
  about: 'With nothing done every piece is an empty place that shows its deed; each deed opens its own piece, once; the page reads a found one out and an empty one\'s deed, and Close goes back.',
  setup() {},
  play: () => anew(() => {
    const { run } = G(), first = settlePieces().length; let went = 0;
    showPieces(run.ui, () => went++); const M = run.ui.modal, empty = M.querySelectorAll('.pc-slot').length === PIECES.length && !M.querySelector('.pc-slot.found') && text().includes(PIECES[0].deed);
    M.querySelector('[data-back]').click();
    for (const [place, by] of [['mire', 'roach'], ['jungle', 'tanglecrown'], ['shore', 'wrackhound'], ['shore', 'stillclaw']]) remember({ place, by, jelly: 'fire', look: null });
    const four = settlePieces().map((p) => p.id).sort().join(), again = settlePieces().length;
    localStorage.setItem(HOMES_KEY, '1'); localStorage.setItem(FOUND_KEY, '{"bosses":["underbell"]}');
    showPieces(run.ui, () => went++); const six = M.querySelectorAll('.pc-slot.found').length, fresh_ = M.querySelectorAll('.pc-slot.new').length, reads = text().includes('The same bell') && text().includes('Sourmere');
    M.querySelector(`.pc-slot[data-i="${PIECES.findIndex((p) => p.id === 'counted')}"]`).click(); const deed = text().includes('Reach the Morrowstrand.') && !text().includes('It counted');
    dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', cancelable: true })); if (went < 2) M.querySelector('[data-back]')?.click();
    return ok(!first && empty && four === 'crumbs,ferry,lights,tired' && !again && six === 6 && fresh_ === 2 && reads && deed && went === 2, { first, empty, four, again, six, fresh_, reads, deed, went });
  }),
});

story('vocabulary/each-world-says-it-its-own-way', {
  about: 'The new world\'s words at a run\'s turns hold none of the apartment\'s, and the apartment\'s are as they always were.',
  setup() {},
  play() {
    const next = { id: 2, subtitle: 'The Sourmere' }, say = (w) => Object.values(w).map((v) => (typeof v === 'function' ? v(v.length === 2 ? 1 : next, 'The Living Jungle') : v)).join('\n');
    const wild = say(wordsOf(1)), home = say(wordsOf(0));
    return ok(!APARTMENT_WORDS.test(wild) && /You dried out\nBack to a polyp. Another run awaits.\n/.test(home) && /On to act 2 →/.test(home), { wild, home });
  },
});
