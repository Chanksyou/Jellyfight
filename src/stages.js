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
const KEY = 'jellyrun.act';
// a test world stands in for an act on this page (boot.js ?jungle=1: jungle.js)
export const useStage = (stage) => { STAGES[stage.id - 1] = stage; };
// The new world's acts, hidden test worlds each opened by its own address (?jungle=1), for the dev panel: `boss` once it has one
export const WORLDS = [
  { id: 'jungle', name: 'Act 1: the Living Jungle', boss: 'The Tanglecrown' },
  { id: 'mire', name: 'Act 2: the Sourmere', boss: 'The Underbell' },
  { id: 'shore', name: 'Act 3: the Paleshore', boss: 'The Stillclaw' },
  { id: 'coast', name: 'Act 4: the Morrowstrand', boss: 'The Farbell' },
];
export const pageWorld = (x = EXPERIMENTS) => WORLDS.find((w) => x[w.id])?.id || null;   // the one this page's address opens, or null

// The act's state lives in sessionStorage, or in window.name where storage is blocked (a
// sandboxed frame): both survive a reload in the same tab and end with it
function load() {
  try { const v = sessionStorage.getItem(KEY); if (v) return JSON.parse(v); } catch {}
  try { const v = JSON.parse(window.name || '{}'); if (v && v[KEY]) return v[KEY]; } catch {}
  return null;
}
function save(v) {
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
export const nav = { reload: () => location.reload(), open: (query) => { location.href = location.pathname + query; } };

// the clock in minutes after midnight as the card shows it: 120 is "2:00 AM"
export const clockText = (min) => `${Math.floor(min / 60) % 12 || 12}:${String(Math.round(min % 60)).padStart(2, '0')} ${min % 1440 < 720 ? 'AM' : 'PM'}`;

// Go to an act (with the run's carry, or none for a fresh run) and reload into it. `then`: what
// to do once it's loaded (the dev 1 on 1 picker: { duel: name }), read once with pendingAction();
// `scene`: 2 for the act's second scene
export function goToAct(act, carry = null, then = null, scene = 1) {
  save({ act, scene, carry, then });
  nav.reload();
}
// The same into a new world's act (WORLDS id), or out to the apartment's (null): another address. A new one grows on each visit
export function goToWorld(world, then = null, act = 1, scene = 1) {
  save({ act, scene, carry: null, then });
  const q = [world && `${world}=1`, EXPERIMENTS.worlds && 'worlds=1'].filter(Boolean).join('&');
  nav.open(q && `?${q}`);
}
// A run kept on the device (localStorage) from the start of the act it reached, so a closed tab or a
// phone dropping the page can pick it up again: the act 1 menu offers "Continue act N". Written as
// the run moves on to the next act, gone when the run ends or a new one starts; kept up to date with
// the act's progress as it's played (keepAct).
export const SAVE_KEY = 'jellyrun.run';
export function keepRun(act, carry, scene = 1) { try { localStorage.setItem(SAVE_KEY, JSON.stringify({ act, scene, carry })); } catch {} }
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
// the same, without using it up (main.js shows a different loading screen for { continue: true })
export const peekAction = () => load()?.then || null;
export function pendingAction() {
  const v = load();
  if (!v?.then) return null;
  save({ ...v, then: null });
  return v.then;
}
