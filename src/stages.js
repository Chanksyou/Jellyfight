// The acts, in order, and which one this page plays. Moving on to the next act carries the run
// over (level, stats, treasures, score) in sessionStorage and reloads the page into it, so
// every system is built for that act's rooms from the start (src/run.js nextAct). An act can be
// played in two scenes (act 4: the living room, then through its `stageDoor` the concert arena):
// the second is the same reload, with `scene: 2` in the act's state.
import { STAGE1 } from './stage1.js';
import { STAGE2 } from './stage2.js';
import { STAGE3 } from './stage3.js';
import { STAGE4 } from './stage4.js';
import { EXPERIMENTS } from './experiments.js';

export const STAGES = [STAGE1, STAGE2, STAGE3, STAGE4];
export const APARTMENT = [...STAGES];   // the apartment's own acts, on every page (STAGES has a new world's act in it on that act's page)
const KEY = 'jellyrun.act';
// a test world stands in for an act on this page (boot.js ?jungle=1: jungle.js)
// Its areas are much bigger, so its scheduled Treasures wait this much longer than the apartment's (22 s -> 33 s)
export const WILD_STAY = 1.5;
// ... and turn up between a quarter and three quarters of the way across the map from the jelly (m; it is 7.2 across): going for one is a choice, not a detour
export const WILD_REACH = [1.8, 5.4];
export const useStage = (stage) => { STAGES[stage.id - 1] = stage; stage.treasures = { ...stage.treasures, stay: stage.treasures.stay * WILD_STAY, extra: stage.treasures.stay + 5, beyond: WILD_REACH[0], within: WILD_REACH[1] }; };   // (extra: s until a Wind-Up Key's own, as in the apartment)
// "Again, Little Light", the other game: its acts in order, each its own address (?jungle=1). One run goes through all four
// (run.js nextAct), begun from the pick of a world (world-pick.js). Such a run counts as the apartment's does (run.js wildRun): scored, paid in Pearls, and kept to be gone on with in a place of its own (keepWild).
// `kind`: its Boss in the Treasure book (collection.js)
// (code comments and docs also call the last three by their first names: the Sourmere, the Paleshore, the Morrowstrand)
export const WORLDS = [
  { id: 'jungle', place: 'The Living Jungle', name: 'Act 1: the Living Jungle', boss: 'The Tanglecrown', kind: 'tanglecrown' },
  { id: 'mire', place: 'The Acidic Bog', name: 'Act 2: the Acidic Bog', boss: 'The Underbell', kind: 'underbell' },
  { id: 'shore', place: 'The Salt Flats', name: 'Act 3: the Salt Flats', boss: 'The Stillclaw', kind: 'stillclaw' },
  { id: 'coast', place: 'The Morrow Sands', name: 'Act 4: the Morrow Sands', boss: 'The Farbell', kind: 'farbell' },
];
export const pageWorld = (x = EXPERIMENTS) => WORLDS.find((w) => x[w.id])?.id || null;   // the one this page's address opens, or null
export const LIGHT_OPEN = true;   // "Again, Little Light" is open to every player (the pick of a world is shown): what else belongs to it can ask this
export const wildAct = () => WORLDS.findIndex((w) => w.id === pageWorld()) + 1;   // which of its acts this page is (1 to 4), or 0 in the apartment

// The act's state lives in sessionStorage, or in window.name where storage is blocked (a
// sandboxed frame): both survive a reload in the same tab and end with it
// (`world`: the page it is for, so a run in one world is never read by a page of the other)
function load() {
  const here = (v) => (v && (v.world || null) === pageWorld() ? v : null);
  try { const v = sessionStorage.getItem(KEY); if (v) return here(JSON.parse(v)); } catch {}
  try { const v = JSON.parse(window.name || '{}'); if (v && v[KEY]) return here(v[KEY]); } catch {}
  return null;
}
function save(v, world = pageWorld()) {
  if (world) v = { ...v, world };
  try { sessionStorage.setItem(KEY, JSON.stringify(v)); return; } catch {}
  try { window.name = JSON.stringify({ [KEY]: v }); } catch {}
}

// The act to play now (1-based), and what the run brought with it from the act before (or null)
export function currentAct() { return Math.min(STAGES.length, Math.max(1, +(load()?.act) || 1)); }
// an act's stage data for a scene (1, or 2 for the other side of its stage door)
export const stageOf = (act, scene = 1) => { const s = STAGES[act - 1]; return scene === 2 && s?.stageDoor ? s.stageDoor.to : s; };
export const currentScene = () => (stageOf(currentAct(), load()?.scene)?.scene || 1);
export const currentStage = () => stageOf(currentAct(), load()?.scene);
export const carried = () => load()?.carry || null;

// how the page reloads (a story swaps it out to see where a run goes next without leaving the page)
export const nav = { reload: () => location.reload(), open: (query, instead = false) => { location[instead ? 'replace' : 'assign'](location.pathname + query); } };   // instead: Back doesn't come back to this page

// the clock in minutes after midnight as the card shows it: 120 is "2:00 AM"
export const clockText = (min) => `${Math.floor(min / 60) % 12 || 12}:${String(Math.round(min % 60)).padStart(2, '0')} ${min % 1440 < 720 ? 'AM' : 'PM'}`;

// Go to an act (with the run's carry, or none for a fresh run) and reload into it. `then`: what
// to do once it's loaded (the dev 1 on 1 picker: { duel: name }), read once with pendingAction();
// `scene`: 2 for the act's second scene
export function goToAct(act, carry = null, then = null, scene = 1) {
  save({ act, scene, carry, then });
  nav.reload();
}
// The same into a new world's act (WORLDS id), or out to the apartment's (null): another address. New land grows on each
// visit, and its number (`seed`) is in the address, so a reload comes back to the same land
export function goToWorld(world, then = null, { act = 1, scene = 1, carry = null, seed = 2 + Math.floor(Math.random() * 1e6) } = {}) {
  save({ act, scene, carry, then }, world);
  nav.open(world ? `?${world}=${seed}` : '', !!pageWorld());   // (from act to act of one run there is nothing to go Back to)
}
// A run kept on the device (localStorage) from the start of the act it reached, so a closed tab or a
// phone dropping the page can pick it up again: the act 1 menu offers "Continue act N". Written as
// the run moves on to the next act, gone when the run ends or a new one starts; kept up to date with
// the act's progress as it's played (keepAct).
export const SAVE_KEY = 'jellyrun.run';
export function keepRun(act, carry, scene = 1) { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ act, scene, carry, at: Date.now() })); } catch {} }
export function keptRun() {
  try {
    const v = JSON.parse(localStorage.getItem(SAVE_KEY));
    if (!(v && v.carry && STAGES[v.act - 1])) return null;
    if (v.carry.mid && !v.carry.mid.scene && STAGES[v.act - 1].stageDoor) delete v.carry.mid;   // kept in act 4's arena before it had a night: its room starts afresh (Run.start)
    return v;
  } catch { return null; }
}
export function forgetRun() {
  try { localStorage.removeItem(SAVE_KEY); } catch {}
  try {
    const v = JSON.parse(window.name || '{}');
    if (v?.[KEY]) { delete v[KEY]; window.name = JSON.stringify(v); }
  } catch {}
  save({ act: 1, carry: null, then: null });   // reloading must not resurrect the finished run either
}
// A later act's progress so far (Run.keepProgress: the act-start carry plus `mid`, where the act
// stands now), over the tab's copy and the kept run, so a reload or a dropped page picks the act up
// where it was instead of handing out a fresh one. A dev run's act never gets here.
export function keepAct(carry) {
  const v = load();
  if (!v?.carry) return;
  save({ ...v, carry });
  const k = keptRun();
  if (k && k.act === v.act && (k.scene || 1) === (v.scene || 1) && k.carry.logId === carry.logId) keepRun(k.act, carry, k.scene);
}
// A new world's run is kept in a place of its own, so neither world's run ever replaces the other's: `seed` is the land it
// grew, `at` when. Written every second in play and as the page goes (Run.keepProgress), and over the tab's copy like keepAct
export const WILD_KEY = 'jellyrun.wild';
export function keepWild(seed, carry, world = pageWorld()) {
  try { localStorage.setItem(WILD_KEY, JSON.stringify({ world, seed, carry, at: Date.now() })); } catch {}
  const v = load();
  if (v?.carry && world === pageWorld()) save({ ...v, carry });
}
export function keptWild() {
  try {
    const v = JSON.parse(localStorage.getItem(WILD_KEY)), i = WORLDS.findIndex((w) => w.id === v?.world);
    return i >= 0 && v.carry && v.seed > 0 ? { ...v, act: i + 1, place: WORLDS[i].place } : null;
  } catch { return null; }
}
export function forgetWild() {
  try { localStorage.removeItem(WILD_KEY); } catch {}
  save({ act: 1, carry: null, then: null });
}
// Go on with a kept run, from either world's page: the new world's (`wild`) or the apartment's
export function goOn(wild) {
  const k = wild ? keptWild() : keptRun();
  if (!k) return;
  if (wild) goToWorld(k.world, { continue: true }, { carry: k.carry, seed: k.seed });
  else if (pageWorld()) goToWorld(null, { continue: true }, k);
  else goToAct(k.act, k.carry, { continue: true }, k.scene);
}
// the same as pendingAction, without using it up (main.js shows a different loading screen for { continue: true })
export const peekAction = () => load()?.then || null;
export function pendingAction() {
  const v = load();
  if (!v?.then) return null;
  save({ ...v, then: null });
  return v.then;
}
