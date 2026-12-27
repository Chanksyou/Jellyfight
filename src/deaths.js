// What "Again, Little Light" remembers of its dead (the story: a soldier remade after every death). Every death of a run that counts
// is kept in this browser (DEATHS_KEY, backed up like the rest): how many, where, to what, and the last few whole: the jelly type and
// look, so that the dead a Boss holds can be the player's own (`pastSelves`). Never a dev run's, never the apartment's.
//
//   { n, at: { mire: 2 }, by: { tanglecrown: 1 }, last: [{ t, place, by, jelly, look }], reached: ['coast'], pieces: ['lights'] }
//
// `last` is newest first. `by` is the bug, Elite or Boss that landed the last hit (run.killedBy.unit).

export const DEATHS_KEY = 'jellyrun.deaths';
export const KEEP = 14;                    // whole ones kept: as many as the Farbell's crowd (farbell.js MOST)

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
// a save as it should be, whatever was in it
const tidy = (v) => {
  const s = isObj(v) ? v : {}, count = (o) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).map(([k, n]) => [k, n | 0]).filter(([, n]) => n > 0)), ids = (l) => (Array.isArray(l) ? l.filter((x) => typeof x === 'string') : []);
  return { n: Math.max(0, s.n | 0), at: count(s.at), by: count(s.by), last: (Array.isArray(s.last) ? s.last : []).filter((d) => isObj(d) && Number.isFinite(d.t) && typeof d.jelly === 'string').slice(0, KEEP), reached: ids(s.reached), pieces: ids(s.pieces) };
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
  return { n: Math.max(x.n, y.n), at: most(x.at, y.at), by: most(x.by, y.by), last, reached: [...new Set([...x.reached, ...y.reached])], pieces: [...new Set([...x.pieces, ...y.pieces])] };
}

// What the Elderbell says as it makes you again, by how many times you have died: the one line on the new world's death screen.
// Each new thing it says is said once, at its death; between them it is always the first.
export const LINES = { 1: 'Again, little light.', 2: 'I have another. I always have another.', 5: 'That one I felt.', 10: 'Do you count them? I do.', 20: 'If you stop, it is my turn.' };
export const lineFor = (n) => LINES[n] || LINES[1];
