// Jelly types (content/jellies.kdl): what a run starts as (docs/jelly-types/spec-core.md). Every run is a
// type; a first-time player's is Normal, a returning player picks (pick-screen.js) and the pick is TYPE_PICK.start.
import { CONTENT } from './content.js';
import { BASE_STATS, STAT_INFO } from './stats.js';
import { found } from './collection.js';
import { lifetime } from './cosmetics.js';
import { APARTMENT, WORLDS } from './stages.js';
import { LOOK } from './look.js';

export const TYPE_PICK = { start: 'normal',
  // the jelly picked on an unlock's reveal, which the next pick screen opens on: kept in the tab, as Try again can load another page
  get reveal() { try { return sessionStorage.getItem('jellyrun.reveal'); } catch { return null; } },
  set reveal(id) { try { if (id) sessionStorage.setItem('jellyrun.reveal', id); else sessionStorage.removeItem('jellyrun.reveal'); } catch {} },
};
export const LAST_JELLY_KEY = 'jellyrun.jelly';
export const FAV_JELLIES_KEY = 'jellyrun.favJellies';

// Last jelly picked across sessions (falls back to Normal if missing or locked)
export function savedJelly() {
  try {
    const id = localStorage.getItem(LAST_JELLY_KEY);
    return id && CONTENT.jellies[id] && !typeLock(id) ? id : 'normal';
  } catch { return 'normal'; }
}
export function saveJelly(id) {
  try { if (CONTENT.jellies[id]) localStorage.setItem(LAST_JELLY_KEY, id); } catch {}
}

// Starred favorite jellies (pinned to the front of the pick screen's roster grid)
export function favJellies() {
  try {
    const raw = JSON.parse(localStorage.getItem(FAV_JELLIES_KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.filter((id) => CONTENT.jellies[id]) : []);
  } catch { return new Set(); }
}
export function toggleFavJelly(id) {
  const favs = favJellies();
  const on = !favs.has(id);
  if (on) favs.add(id); else favs.delete(id);
  try { localStorage.setItem(FAV_JELLIES_KEY, JSON.stringify([...favs])); } catch {}
  return on;
}

// Jelly types the player has met: shown in a reveal or picked once (the pick screen's "New" pip is an open type not in
// here). The first read on a save that has none marks every open type, so an older save gets no reveal for what it owns
// (run.start reads it before any run can unlock one).
export const SEEN_JELLIES_KEY = 'jellyrun.seenJellies';
export function seenJellies() {
  try {
    const raw = JSON.parse(localStorage.getItem(SEEN_JELLIES_KEY));
    if (Array.isArray(raw)) return new Set(raw);
  } catch {}
  const all = new Set(openTypes());
  try { localStorage.setItem(SEEN_JELLIES_KEY, JSON.stringify([...all])); } catch {}
  return all;
}
export function markSeen(id) {
  const seen = seenJellies();
  if (seen.has(id)) return;
  seen.add(id);
  try { localStorage.setItem(SEEN_JELLIES_KEY, JSON.stringify([...seen])); } catch {}
}
// the open types not met yet, in content order
export const newJellies = () => { const seen = seenJellies(); return openTypes().filter((id) => !seen.has(id)); };

// The jelly a new run starts as
export const startingJelly = () => (CONTENT.jellies[TYPE_PICK.start] ? TYPE_PICK.start : 'normal');

// A run's starting stats: Normal's (BASE_STATS) with the type's stat lines on top
export const jellyStats = (id) => ({ ...BASE_STATS, ...(CONTENT.jellies[id]?.stats || {}) });

// The run's one attack (spec-core.md): the jelly's attack= and hit= (content/jellies.kdl)
export const jellyAttack = (id) => {
  const J = CONTENT.jellies[id] || CONTENT.jellies.normal;
  return { kind: J.attack, hit: J.hit };
};

// The pick screen's six bars (docs/jelly-types/spec-pick-screen.md), each 0 to 1 from the type's level-1
// stats, so they can't drift from the real values. Normal sits at 0.5 on every bar: bar = value / (2 x
// Normal's value), capped at 1. The Tentacle jelly is measured on the same scale (its 11 cm reach
// against Normal's 30 cm range makes its Range bar honestly short); its Area is Attacks out of 6.
export const BAR_NAMES = ['Attack damage', 'Fire rate', 'Range', 'Area', 'Toughness', 'Mobility'];
const barValues = (id) => {
  const J = CONTENT.jellies[id], s = jellyStats(id), melee = J.attack === 'tentacle';
  return [
    s.bubbleDamage * J.hit,
    s.fireRate,
    melee ? s.reach : s.range,
    melee ? s.bubbles / 3 : s.bubbleSize * (J.area ? 1.5 : 1),   // the Tentacle jelly's is Attacks out of 6 (halved below)
    (s.health + s.shield + 20 * s.regen) / (1 - s.dodge / 100),
    s.moveSpeed * Math.sqrt(s.jumpHeight),
  ];
};
export const typeBars = (id) => {
  const normal = barValues('normal'), v = barValues(id);
  return v.map((x, i) => Math.min(1, x / (2 * normal[i])));
};

// A bar drawn as 10 segments: how many are lit (at least one, so a short bar still shows)
export const BAR_SEGMENTS = 10;
export const barSegments = (bar) => Math.max(1, Math.round(bar * BAR_SEGMENTS));

// What a type changes that the bars fold together or leave out, as a difference from Normal (only what
// differs): "+5 Shield", "Pierce +1", "+10 Luck", "Dodge 5%", "Jump height 120%"
const DETAIL_STATS = ['shield', 'regen', 'dodge', 'jumpHeight', 'luck', 'pierce'];
export const typeDetails = (id) => {
  const s = jellyStats(id);
  return DETAIL_STATS.filter((k) => s[k] !== BASE_STATS[k]).map((k) => {
    const I = STAT_INFO[k];
    return k === 'shield' || k === 'luck' ? `+${I.fmt(s[k] - BASE_STATS[k])} ${I.name}` : `${I.name} ${I.fmt(s[k])}`;
  });
};

// Is a type open to pick? null, or what unlocks it: { goal, have, need } (docs/jelly-types/spec-meta.md).
// Read from what the save already keeps, so an unlock is for good and an older save gets its at once:
// unlock-act=N is the Treasure book's beaten bosses (collection.js), act N's Boss in either world; unlock-elites=N the
// lifetime Elite count (cosmetics.js). Neither counts a dev run (run.js), so a dev run unlocks nothing.
export const actCleared = (n, beaten = found().bosses) => Array.isArray(beaten) && [APARTMENT[n - 1]?.boss.kind, WORLDS[n - 1]?.kind].some((k) => k && beaten.includes(k));
export function typeLock(id) {
  const U = CONTENT.jellies[id]?.unlock;
  if (!U) return null;
  if (U.act) {
    return actCleared(U.act) ? null : { goal: `Finish act ${U.act}`, have: 0, need: 1 };
  }
  const have = lifetime().elites;
  return have >= U.elites ? null : { goal: `Defeat ${U.elites} Elites`, have, need: U.elites };
}
// The locked type nearest to opening, if one more act or a few more Elites would do it: { id, goal, left }
// (left: Elites still to go, 0 for an act type), or null. The death screen shows it as its "?" card.
// An act type is in reach when it is the only act in 1..N not yet beaten; one act weighs about 3 Elites.
export function nearestLock() {
  const beaten = found().bosses, did = (n) => actCleared(n, beaten);
  let best = null;
  for (const [id, J] of Object.entries(CONTENT.jellies)) {
    const lock = typeLock(id);
    if (!lock) continue;
    const U = J.unlock, acts = U.act ? Array.from({ length: U.act }, (_, i) => i + 1).filter((n) => !did(n)).length : 0;
    const left = U.act ? 0 : lock.need - lock.have, cost = U.act ? acts * 3 : left;
    if (U.act ? acts > 1 : left > 3) continue;
    if (!best || cost < best.cost) best = { id, goal: lock.goal, left, cost };
  }
  return best && { id: best.id, goal: best.goal, left: best.left };
}
// How far a locked type's goal is met, 0 to 1 (the "?" cards sort nearest first and fill a bar with it)
export const lockProgress = (lock) => (lock ? Math.min(1, lock.have / lock.need) : 1);
// What any screen may show of a type: its name, icon and about text, or a mask while it is locked, so a
// locked jelly stays a surprise (the "?" cards: pick screen, Treasure book). `lock` is typeLock's answer.
export function typeShown(id) {
  const J = CONTENT.jellies[id], lock = typeLock(id);
  const mark = LOOK.num('mystery-tint', 1) ? LOOK.color(`type-${id}`, '#8fd9ff') : '#ffffff';   // the "?" in the jelly's colour, or plain white
  return lock ? { lock, name: '???', icon: '?', about: '', mark } : { lock: null, name: J.name, icon: J.icon, about: J.about, mark };
}
// the types open now, in content order
export const openTypes = () => Object.keys(CONTENT.jellies).filter((id) => !typeLock(id));

