// The Deep End (docs/heat-pact/design.md): a jelly type that has won the whole game may choose Pressures
// (content/pressures.kdl) for its next runs. Their ranks add up to the run's Depth. Depth 0 is the whole game:
// a type that has not won, an Easy run and a First run always play at 0.
//
//   jellyrun.depth     { v: 1, types: { <jelly>: { open: ISO date, best, paid, tridents: { bronze: ISO date, … } } } }
//   jellyrun.depthSet  { <jelly>: { <pressure id>: rank } }   each type's current choice
//
// A missing, broken or wrong-shaped value reads as empty, and unknown Pressures or ranks past the top are dropped,
// so an old save plays at Depth 0 and never errors. Both keys are jellyrun.*, so cloud save carries them.
import { CONTENT } from './content.js';
import { BEST_KEY } from './leaderboard.js';

export const DEPTH_KEY = 'jellyrun.depth', DEPTH_SET_KEY = 'jellyrun.depthSet';

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const read = (key) => { try { return obj(JSON.parse(localStorage.getItem(key))); } catch { return {}; } };
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };

// every type's record: { <jelly>: { open, best, paid, tridents } }, only the well-formed ones
export function depthRecords() {
  const out = {};
  for (const [id, r] of Object.entries(obj(oldWin().types))) {
    if (!CONTENT.jellies[id] || typeof obj(r).open !== 'string') continue;
    out[id] = { open: r.open, best: Math.max(0, r.best | 0), paid: Math.max(0, r.paid | 0), tridents: obj(r.tridents) };
  }
  return out;
}
export const deepOpen = (jelly) => !!depthRecords()[jelly];

// a choice made safe: known Pressures only, each rank a whole number from 1 to its top
export function cleanSet(set) {
  const out = {};
  for (const p of CONTENT.pressures) { const r = obj(set)[p.id]; if (Number.isInteger(r) && r >= 1) out[p.id] = Math.min(r, p.ranks.length); }
  return out;
}
// a type's current choice (what the Deep End sheet shows)
export const chosenSet = (jelly) => cleanSet(read(DEPTH_SET_KEY)[jelly]);
export function choose(jelly, set) {
  const all = read(DEPTH_SET_KEY);
  all[jelly] = cleanSet(set);
  write(DEPTH_SET_KEY, all);
}

// the Depth of a choice: each Pressure's ranks up to the one chosen
export const depthOf = (set) => CONTENT.pressures.reduce((n, p) => n + p.ranks.slice(0, set?.[p.id] | 0).reduce((k, r) => k + r.depth, 0), 0);

// The Pressures a run starting now plays with: only an open type's, never Easy or a First run (Chan, Dec 9: Easy
// mode can't be used for a Depth run). Read once as the run begins and carried with it (run.js).
export const runPressures = (jelly, { easy = false, firstRun = false } = {}) => (easy || firstRun || !deepOpen(jelly) ? {} : chosenSet(jelly));


// Wins from before the Deep End: no record says which type won, except your best run (jellyrun.best). The first read
// of a save with no Deep End record opens that run's type if it was a win; every other type opens on its next win.
function oldWin() {
  if (!Object.keys(CONTENT.jellies).length) return {};   // before content loads nothing can be read (and nothing is written)
  try { if (localStorage.getItem(DEPTH_KEY) !== null) return read(DEPTH_KEY); } catch { return {}; }
  const best = read(BEST_KEY), d = { v: 1, types: {} };
  if (best.won === true && CONTENT.jellies[best.jelly]) d.types[best.jelly] = { open: new Date().toISOString(), best: 0, paid: 0, tridents: {} };
  write(DEPTH_KEY, d);
  return d;
}

// The payout (fixed by Chan: score and Pearls, nothing else): each Depth adds 5% to the score and the Pearls a run
// earns, all the way to the deepest Depth (src/score.js depthBonus). First clears: 10 Pearls for each Depth a type newly wins at, to 20.
export const FIRST_CLEAR = { pearls: 10, most: 20 };
export const TRIDENTS = ['bronze', 'silver', 'gold'];
export const TRIDENT_NAMES = { bronze: 'Bronze Trident', silver: 'Silver Trident', gold: 'Gold Trident' };

// A full win (run.js won: all four Bosses from act 1, not a dev run, not Easy) with `jelly` at `depth`: opens the
// type's Deep End if it wasn't, raises its best, earns the Tridents its Depth reaches and pays the first-clear Pearls.
// What changed: { opened, tridents: [ids newly earned], pearls, from, to } (from..to: the Depths newly cleared)
export function deepWin(jelly, depth) {
  const d = oldWin(), types = d.types = obj(d.types), at = new Date().toISOString();
  const had = types[jelly], r = { open: at, best: 0, paid: 0, ...obj(had), tridents: { ...obj(had?.tridents) } };
  const opened = typeof had?.open !== 'string';
  if (opened) r.open = at;
  const T = CONTENT.tridents, tridents = TRIDENTS.filter((k) => depth >= T[k] && !r.tridents[k]);
  for (const k of tridents) r.tridents[k] = at;
  const paid = Math.max(0, r.paid | 0), to = Math.min(depth, FIRST_CLEAR.most), pearls = Math.max(0, to - paid) * FIRST_CLEAR.pearls;
  r.best = Math.max(r.best | 0, depth);
  r.paid = Math.max(paid, to);
  types[jelly] = r;
  d.v = 1;
  write(DEPTH_KEY, d);
  return { opened, tridents, pearls, from: paid + 1, to };
}
// the best Trident a type holds, or null
export const bestTrident = (jelly) => { const t = depthRecords()[jelly]?.tridents || {}; return [...TRIDENTS].reverse().find((k) => t[k]) || null; };
