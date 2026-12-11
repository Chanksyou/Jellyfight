// What the Encore remembers between fights (localStorage `jellyrun.encore`, backed up by cloud-save.js):
// how many times it was beaten, each jelly type's wins and last and best fight time, and the callouts it
// showed last fight. Its callouts (bosses.kdl `lines`) are marquee banners on its title cards, never
// words from the DJs: one as the fight opens, one at the first bow, picked from this run and the save.
export const ENCORE_KEY = 'jellyrun.encore';
// a returning player (a saved best score, leaderboard.js BEST_KEY), who may have beaten the Encore before it remembered
export const veteran = (store = globalThis.localStorage) => { try { return !!store?.getItem('jellyrun.best'); } catch { return false; } };

export function encoreMemory(store = globalThis.localStorage) {
  try { const m = JSON.parse(store?.getItem(ENCORE_KEY)); return m && typeof m === 'object' ? m : {}; } catch { return {}; }
}
const save = (m, store) => { try { store?.setItem(ENCORE_KEY, JSON.stringify(m)); } catch {} };
// the Encore beaten by jelly type `type` in `secs` s, at Depth `depth`, `gold` if every solo of it was got through
// without a hit. Its Ticket stub keeps that type's fastest win (its day, time and Depth); a gold win makes it a Gold Stub for good
export function rememberWin(type, secs, store = globalThis.localStorage, { depth = 0, gold = false, easy = false, day = new Date().toLocaleDateString('en-CA') } = {}) {
  const m = encoreMemory(store), t = ((m.types ||= {})[type] ||= {});
  m.wins = (m.wins | 0) + 1; t.wins = (t.wins | 0) + 1; t.last = Math.round(secs);
  t.best = Math.min(t.best ?? Infinity, Math.round(secs));
  // (an Easy mode win counts for the callouts but earns no stub, as it posts no score: the player's local day)
  if (!easy && (!t.stub || Math.round(secs) < t.stub.secs)) t.stub = { day, secs: Math.round(secs), depth: depth | 0 };
  if (gold && !easy) t.gold = true;
  save(m, store);
  return m;
}
// the Ticket stubs: { <jelly type>: { day, secs, depth, gold } } for each type that has beaten the Encore
export const ticketStubs = (store = globalThis.localStorage) => Object.fromEntries(Object.entries(encoreMemory(store).types || {}).filter(([, t]) => t.stub).map(([id, t]) => [id, { ...t.stub, gold: !!t.gold }]));
// the callouts shown this fight, so the next fight picks others
export function rememberSaid(lines, store = globalThis.localStorage) { const m = encoreMemory(store); m.said = lines; save(m, store); }

// 92 -> "1:32"
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
// this fight's two callouts [opening, first bow] from `lines` (bosses.kdl: { first, again, type, best, last, any }
// lists of templates), for jelly type `type` (its name `typeName`) and the memory `m`: the opening about who is
// back (first, again) or who this is (type); the bow about their times (best, last) or the night (any).
// `veteran`: the save shows play from before this memory was kept (a saved best score), so no first-time line:
// the type's or the night's instead. Never a line shown last fight, while another can be picked
export function callouts(lines, { type, typeName = '', m = {}, veteran = false, random = Math.random }) {
  if (!lines) return [null, null];
  const t = m.types?.[type] || {}, said = new Set(m.said || []);
  const fill = (s) => s.replace('{type}', typeName.toUpperCase()).replace('{n}', `#${(m.wins | 0) + 1}`).replace('{best}', clock(t.best ?? 0)).replace('{last}', clock(t.last ?? 0));
  const pool = (...needs) => needs.flatMap((k) => (lines[k] || []).map(fill));
  const pick = (list, not) => { const fresh = list.filter((l) => !said.has(l) && l !== not), from = fresh.length ? fresh : list.filter((l) => l !== not); return from.length ? from[Math.floor(random() * from.length) % from.length] : null; };
  const open = pick(pool(...(m.wins ? ['again'] : veteran ? [] : ['first']), ...(typeName ? ['type'] : veteran && !m.wins ? ['any'] : [])));
  const bow = pick(pool(...(t.best != null && typeName ? ['best', 'last'] : []), 'any'), open);
  return [open, bow];
}
