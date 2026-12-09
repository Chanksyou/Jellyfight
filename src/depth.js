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

export const DEPTH_KEY = 'jellyrun.depth', DEPTH_SET_KEY = 'jellyrun.depthSet';

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const read = (key) => { try { return obj(JSON.parse(localStorage.getItem(key))); } catch { return {}; } };
const write = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };

// every type's record: { <jelly>: { open, best, paid, tridents } }, only the well-formed ones
export function depthRecords() {
  const out = {};
  for (const [id, r] of Object.entries(obj(read(DEPTH_KEY).types))) {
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

// Which Pressures the sheet shows: the highest Depth any type has won reveals them, for every type on the save
export const deepestWon = () => Math.max(0, ...Object.values(depthRecords()).map((r) => r.best));
export const shownPressures = () => { const d = deepestWon(); return CONTENT.pressures.filter((p) => p.from <= d); };
