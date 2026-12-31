// What "Again, Little Light" remembers of its dead (the story: a soldier remade after every death). Every death of a run that counts
// is kept in this browser (DEATHS_KEY, backed up like the rest): how many, where, to what, and the last few whole: the jelly type and
// look, so that the dead a Boss holds can be the player's own (`pastSelves`). Never a dev run's, never the apartment's.
//
//   { n, at: { mire: 2 }, by: { tanglecrown: 1 }, last: [{ t, place, by, jelly, look }], reached: ['coast'], pieces: ['lights'], fell: 2 }
//
// `last` is newest first. `by` is the bug, Elite or Boss that landed the last hit (run.killedBy.unit). `fell`: which lobe of the Elderbell's heart the last run fell from (jungle-birth.js).

export const DEATHS_KEY = 'jellyrun.deaths';
export const KEEP = 14;                    // whole ones kept: as many as the Farbell's crowd (farbell.js MOST)

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// a save as it should be, whatever was in it
const tidy = (v) => {
  const s = isObj(v) ? v : {}, count = (o) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).map(([k, n]) => [k, n | 0]).filter(([, n]) => n > 0)), ids = (l) => (Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []);
  return { n: Math.max(0, s.n | 0), at: count(s.at), by: count(s.by), last: (Array.isArray(s.last) ? s.last : []).filter((d) => isObj(d) && Number.isFinite(d.t) && typeof d.jelly === 'string').slice(0, KEEP), reached: ids(s.reached), pieces: ids(s.pieces), fell: [0, 1, 2, 3].includes(s.fell) ? s.fell : null };
};
export function deaths() { try { return tidy(JSON.parse(localStorage.getItem(DEATHS_KEY))); } catch { return tidy(null); } }
export function saveDeaths(s) { try { localStorage.setItem(DEATHS_KEY, JSON.stringify(s)); } catch {} }

// a death: { place (its id in stages.js WORLDS), by, jelly, look }. Returns the memory with it in
export function remember({ place, by, jelly, look }) {
  const s = deaths();
  s.n++; s.at[place] = (s.at[place] || 0) + 1; if (by) s.by[by] = (s.by[by] || 0) + 1;
  s.last = [{ t: Date.now(), place, by: by || null, jelly, look: look || null }, ...s.last].slice(0, KEEP);
  saveDeaths(s);
  return s;
}
// a land come to for the first time
export function reach(place) { const s = deaths(); if (!s.reached.includes(place)) { s.reached.push(place); saveDeaths(s); } }

// a run begins: which of the heart's lobes it falls from. `near`: the two nearest to where it lands, the nearer first; never the one the last run fell from.
// Returns { from, dark: the last run's, or null }. keep false (a dev run): nothing is remembered
export function fallFrom(near, keep = true) {
  const s = deaths(), dark = s.fell, from = near[0] === dark ? near[1] : near[0];
  if (keep) { s.fell = from; saveDeaths(s); }
  return { from, dark };
}

// The player's own dead a Boss holds (its `kind`, and its land's id: stages.js WORLDS), at most `most`: those it killed first, then those who fell in its
// land, then the rest, newest first in each. Fewer than `most` (none, before a first death) leaves the others as nobody's.
// `last`: the very last to die comes before them all.
export function pastSelves(kind, place, most = KEEP, last = false) {
  const rank = (d, i) => (last && !i ? -1 : d.by === kind ? 0 : d.place === place ? 1 : 2);
  return deaths().last.map((d, i) => [rank(d, i), i, d]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, most).map(([, , d]) => d);
}

// two saves of it joined (cloud-save.js): the higher counts, both sides' finds, the newest whole deaths of either
export function joinDeaths(a, b) {
  const x = tidy(a), y = tidy(b), most = (p, q) => Object.fromEntries([...new Set([...Object.keys(p), ...Object.keys(q)])].map((k) => [k, Math.max(p[k] || 0, q[k] || 0)]));
  const last = [...new Map([...x.last, ...y.last].map((d) => [d.t, d])).values()].sort((p, q) => q.t - p.t).slice(0, KEEP);
  return { n: Math.max(x.n, y.n), at: most(x.at, y.at), by: most(x.by, y.by), last, reached: [...new Set([...x.reached, ...y.reached])], pieces: [...new Set([...x.pieces, ...y.pieces])], fell: x.fell ?? y.fell };
}

// What the Elderbell says as it makes you again: the one line on the new world's death screen. By how many times you have died (LINES: each
// said once, at its death); else by what put you out: an Elite's or a Boss's own line (KILLERS), or, the first time that kind of bug does, its land's (BUGS).
// Between them it is always the first.
export const LINES = { 1: 'Again, little light.', 2: 'I have another. I always have another.', 5: 'That one I felt.', 10: 'Do you count them? I do.', 20: 'If you stop, it is my turn.' };
export const KILLERS = {
  veilcrane: 'It was only dancing. It used to dance for me.',
  lampback: 'Did it call you a thief? Don\'t listen.',
  loomwalker: 'It thinks you are a mistake. I made you carefully.',
  tanglecrown: 'It will hold you gently. That is the trouble with it.',
  barrowback: 'You took it for a hill. It was a kind one, once.',
  wickmother: 'She was lighting the way for her young. You were in it.',
  gloamwing: 'It only wanted to be near your light. So do I.',
  underbell: 'You were so close to her. Did she sound like me?',
  wrackhound: 'It carried you off before I could call. It always tries.',
  saltwright: 'It shuts every crack I could reach you through.',
  shellwarden: 'She had a shell picked out for you.',
  stillclaw: 'It thinks you are resting. I need you awake.',
  nightmantle: 'It eats what it is afraid of. You were very bright.',
  holdfast: 'It has kept every hurt it was given. It let you feel one.',
  broodkeeper: 'He counts his. I count mine.',
  farbell: 'That was my first. What did it tell you?',
};
export const BUGS = {   // by land (stages.js WORLDS)
  jungle: 'They were mine once. They will be again.',
  mire: 'The water turned, and they turned with it.',
  shore: 'They keep everything out there. They can\'t keep you.',
  coast: 'You were nearly at the sea. I could hear it.',
};
// `s` is the memory with this death in it (remember), or null for a run that isn't kept. `bug`: whether a bug did it, not a hazard
export function lineFor(s, bug) {
  const by = s?.last[0]?.by;
  return LINES[s?.n] || KILLERS[by] || (bug && s?.by[by] === 1 && BUGS[s.last[0].place]) || LINES[1];
}
