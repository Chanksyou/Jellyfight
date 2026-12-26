// The Deep End sheet (docs/heat-pact/design.md §7b-7c; the approved mockup is its look): a jelly type that has won
// the whole game chooses its Pressures here. Opened from the pick screen's Depth chip (pick-screen.js), it fills the
// screen on a phone and floats as a card on a desktop. Header: the type, its Depth, the score and Pearls bonus and
// how far the next Trident is. Left: a sounding line to the deepest Depth with the three Tridents and the jelly
// sinking. Then two columns of five Pressures, each a row of icon, name, the rank in short words, rank bubbles,
// − and +cost. Every change is saved at once (depth.js choose); Clear all can be undone until the next change.
// The water behind deepens with Depth (--depth-* in content/look.css); marine snow drifts from Depth 12.
// Keys: ↑ ↓ move between Pressures, ← → between columns, − + change the rank, Esc closes.
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { esc } from './leaderboard.js';
import { art, icon } from './icons.js';
import { easyChosen } from './easy.js';
import { picksType } from './first-run.js';
import { choose, chosenSet, deepOpen, depthOf, depthRecords, FIRST_CLEAR, TRIDENTS } from './depth.js';
import { depthBonus, DEPTH_PAID_TO, DEPTH_STEP } from './score.js';

// The pick screen shows the Deep End for a type only once that type has won, never in Easy mode or a first run
export const deepShown = (jelly) => picksType() && !easyChosen() && deepOpen(jelly);

// The first time a Deep End chip shows (pick-screen.js: once per device, DEEP_INTRO_KEY), a dimmed explainer: what it is,
// what you choose, what it pays and the Tridents. Every number is read from the code and content, not typed here.
export const DEEP_INTRO_KEY = 'jellyrun.deepIntro';
export function deepExplainer() {
  const P = CONTENT.pressures, T = CONTENT.tridents, e = P[0], ex = e ? `${e.name}: ${e.ranks[0].text.charAt(0).toLowerCase()}${e.ranks[0].text.slice(1).replace(/\.$/, '')}` : '';
  return [
    'The Deep End makes this jelly\'s runs harder on purpose. It is off in Easy mode, and Depth 0 is the normal game.',
    `Turn on Pressures (${P.length} to choose from, like ${ex}). Each rank adds Depth.`,
    `Each Depth adds ${Math.round(DEPTH_STEP * 100)}% to your score and Pearls, up to Depth ${DEPTH_PAID_TO}. Winning at a new best Depth pays ${FIRST_CLEAR.pearls} Pearls for each new Depth, up to Depth ${FIRST_CLEAR.most}.`,
    `Win at Depth ${T.bronze}, ${T.silver} and ${T.gold} to earn a ${METAL.bronze}, ${METAL.silver} and ${METAL.gold} Trident for this jelly type.`,
  ];
}

// the trident drawn solid (earned) or as an outline (still to earn), in its metal's colour
const TRI = '<path d="M12 2l2.2 3.6H13V13h3.2c1 0 1.8-.8 1.8-1.8V7.4h-1.3L19 4l2.3 3.4H20v3.8A3.8 3.8 0 0 1 16.2 15H13v7h-2v-7H7.8A3.8 3.8 0 0 1 4 11.2V7.4H2.7L5 4l2.3 3.4H6v3.8c0 1 .8 1.8 1.8 1.8H11V5.6H9.8z"/>';
// Everywhere a Trident shows (the sheet, a roster tile, the Spotlight, Trophies, the win screen) it is this drawing in the
// same metal, so Gold on Fire Jelly looks the same in all of them. Its look is page-wide (TRI_CSS), added on first use.
export const trident = (kind, solid, style = '') => { triStyle(); return `<svg class="de-tri${solid ? ' de-tri--won' : ''}" style="--metal:var(--trident-${kind});${style}" viewBox="0 0 24 24" aria-hidden="true">${TRI}</svg>`; };
// The win screen's moment (run.js endRun): each newly earned Trident rises through a column of bubbles into its row and
// glows once as it settles, with one low chime (ui.js message plays data-chime as the row arrives). A tap that skips the
// score's count-up skips it too; Reduce effects: it fades in, nothing moves.
export const tridentRise = (kinds) => `<span class="de-rise" data-chime="trident">${kinds.map((k, i) => `<span class="de-rise-one" style="--k:${i}">${trident(k, true)}</span>`).join('')}${[18, 46, 30, 64, 8, 54].map((x, i) => `<i style="--x:${x}%;--b:${i}"></i>`).join('')}</span>`;
const TRI_CSS = `
.de-tri { fill: none; stroke: var(--metal); stroke-width: 1.1; opacity: .75; }
.de-tri--won { fill: var(--metal); stroke: none; opacity: 1; filter: drop-shadow(0 0 5px color-mix(in srgb, var(--metal) 66%, transparent)); }
.de-rise { position: relative; display: inline-flex; gap: 2px; vertical-align: middle; margin-right: 4px; }
.de-rise-one { position: relative; display: grid; animation: de-rise 1.2s var(--ui-ease-arrive) calc(var(--d, 0ms) + 120ms + var(--k) * 140ms) backwards; }
.de-rise-one::before { content: ''; position: absolute; inset: -10px; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--ui-gold) 55%, transparent), transparent 65%); opacity: 0;
  animation: de-glow 1.4s var(--ui-ease-settle) calc(var(--d, 0ms) + 1000ms + var(--k) * 140ms); pointer-events: none; }
.de-rise .de-tri { width: 26px; height: 26px; }
.de-rise i { position: absolute; left: var(--x); bottom: -4px; width: 5px; height: 5px; border-radius: 50%; border: 1px solid #c9fff4cc; box-sizing: border-box; opacity: 0;
  animation: de-bub 1.1s var(--ui-ease-settle) calc(var(--d, 0ms) + var(--b) * 90ms); pointer-events: none; }
.de-rise i:nth-of-type(even) { width: 3px; height: 3px; }
@keyframes de-rise { 0% { transform: translateY(46px) scale(.7); opacity: 0; } 55% { opacity: 1; } 80% { transform: translateY(-3px) scale(1.04); } 100% { transform: none; } }
@keyframes de-bub { 0% { transform: translateY(30px); opacity: 0; } 30% { opacity: .9; } 100% { transform: translateY(-26px); opacity: 0; } }
@keyframes de-glow { 0%, 100% { opacity: 0; transform: scale(.6); } 35% { opacity: 1; transform: scale(1); } }
@keyframes de-fade { from { opacity: 0; } }
.jf-hold .de-rise-one, .jf-hold .de-rise-one::before, .jf-hold .de-rise i { animation-play-state: paused; }
.jf-done .de-rise-one, .jf-done .de-rise-one::before, .jf-done .de-rise i { animation: none; }
body.calm .de-rise i, body.calm .de-rise-one::before { display: none; }
body.calm .de-rise-one { animation-name: de-fade; }
@media (prefers-reduced-motion: reduce) { .de-rise i, .de-rise-one::before { display: none; } .de-rise-one { animation-name: de-fade; } }
`;
function triStyle() {
  if (typeof document === 'undefined' || document.getElementById('de-tri-css')) return;
  const s = document.createElement('style');
  s.id = 'de-tri-css'; s.textContent = TRI_CSS;
  document.head.appendChild(s);
}
const JELLY = '<svg class="de-me" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 16 0c0 1.1-.9 1.6-2 1.6H6c-1.1 0-2-.5-2-1.6z"/><path class="de-me-arms" d="M7.5 15c0 2-1 2.5-1 4.5M12 15c0 2.5 1 3 0 6M16.5 15c0 2 1 2.5 1 4.5"/><circle cx="9.5" cy="10.5" r="1"/><circle cx="14.5" cy="10.5" r="1"/></svg>';
const METAL = { bronze: 'Bronze', silver: 'Silver', gold: 'Gold' };

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a, b, k) => `rgb(${hex(a).map((v, i) => Math.round(v * (1 - k) + hex(b)[i] * k)).join(',')})`;
const ramp = (t, s, m, a) => (t < 0.5 ? mix(s, m, t * 2) : mix(m, a, (t - 0.5) * 2));

const CSS = `
#deep-end { position: fixed; inset: 0; z-index: 5; display: grid; place-items: center; color: var(--ui-ink); font: 400 13px/1.3 var(--ui-font-text); --t: 0; }
#deep-end[hidden] { display: none; }
#deep-end .de-water, #deep-end .de-rays, #deep-end .de-snow, #deep-end .de-vig { position: absolute; inset: 0; pointer-events: none; }
#deep-end .de-water { transition: background var(--ui-slow) var(--ui-ease-settle); }
#deep-end .de-rays { background: conic-gradient(from 168deg at 30% -20%, transparent 0 4deg, color-mix(in srgb, var(--ui-mint) 19%, transparent) 6deg, transparent 9deg 14deg, #9be8ff26 17deg, transparent 21deg 27deg, color-mix(in srgb, var(--ui-mint) 13%, transparent) 30deg, transparent 34deg),
  radial-gradient(70% 45% at 40% 0%, #56f0ff3a, transparent 70%); opacity: calc(1 - var(--t) * 1.15); transition: opacity var(--ui-slow) var(--ui-ease-settle); }
#deep-end .de-snow i { position: absolute; border-radius: 50%; background: #dff6ff; }
#deep-end .de-snow { animation: de-drift 40s linear infinite; }
@keyframes de-drift { from { transform: translateY(-2%); } to { transform: translateY(2%); } }
#deep-end .de-vig { background: radial-gradient(120% 90% at 50% 40%, transparent 55%, #000c 100%); opacity: calc(.25 + var(--t) * .6); }
#deep-end .de-sheet { position: relative; display: flex; flex-direction: column; box-sizing: border-box; width: min(1000px, calc(100vw - 48px)); height: min(560px, calc(100vh - 48px));
  padding: 18px 22px; border-radius: 20px; border: 1px solid var(--ui-line); background: #0a17298c; box-shadow: 0 30px 80px #000a, inset 0 1px 0 #ffffff22; }
#deep-end header { display: flex; align-items: center; gap: 14px; height: var(--ui-target); flex: none; }
#deep-end h2 { margin: 0; font: 600 22px/1 var(--ui-font-display); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
#deep-end h2 small { font: 500 .7em var(--ui-font-display); color: var(--ui-ink-dim); }
#deep-end .de-depth { margin-left: auto; display: flex; align-items: baseline; gap: 6px; font: 600 13px var(--ui-font-text); color: var(--ui-ink-dim); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; }
#deep-end .de-depth b { font: 600 30px/1 var(--ui-font-display); color: var(--ui-ink); letter-spacing: 0; text-shadow: 0 0 18px color-mix(in srgb, var(--ui-mint) 40%, transparent); }
#deep-end .de-pill { padding: 6px 12px; border-radius: 999px; background: color-mix(in srgb, var(--ui-gold) 12%, transparent); border: 1px solid color-mix(in srgb, var(--ui-gold) 33%, transparent); color: var(--ui-gold); font: 600 12.5px var(--ui-font-text); white-space: nowrap; }
#deep-end .de-next { display: flex; align-items: center; gap: 5px; font: 500 12.5px var(--ui-font-text); color: var(--ui-ink-dim); white-space: nowrap; }
#deep-end .de-next .de-tri { width: 16px; height: 16px; }
#deep-end main { flex: 1; display: flex; gap: 10px; min-height: 0; margin: 4px 0; }
#deep-end .de-line { position: relative; width: 56px; flex: none; }
#deep-end .de-track { position: absolute; left: 24px; top: 14px; bottom: 14px; width: 2px; border-radius: 2px; background: linear-gradient(#b4ecff66, #b4ecff22); }
#deep-end .de-tick { position: absolute; left: 20px; width: 10px; height: 1px; background: #b4ecff55; }
#deep-end .de-tick.minor { left: 22px; width: 6px; opacity: .45; }
#deep-end .de-line .de-tri { position: absolute; left: 6px; width: 20px; height: 20px; transform: translateY(-50%); }
#deep-end .de-num { position: absolute; left: 6px; width: 20px; text-align: center; font: 600 9.5px var(--ui-font-text); color: var(--ui-ink-dim); transform: translateY(9px); }
#deep-end .de-me { position: absolute; left: 28px; width: 28px; height: 28px; transform: translateY(-50%); fill: var(--ui-mint); filter: drop-shadow(0 0 8px color-mix(in srgb, var(--ui-mint) 80%, transparent));
  transition: top var(--ui-slow) var(--ui-ease-settle); }
#deep-end .de-me circle { fill: var(--ui-deep); }
#deep-end .de-me-arms { fill: none; stroke: var(--ui-mint); stroke-width: 1.4; stroke-linecap: round; }
#deep-end .de-cols { flex: 1; display: grid; grid-template-columns: 1fr 1fr; grid-auto-flow: column; grid-template-rows: repeat(var(--de-rows, 5), 1fr); gap: 6px 10px; min-width: 0; }
#deep-end .de-row { display: flex; align-items: center; gap: 9px; padding: 0 10px 0 14px; border-radius: 14px; border: 1px solid #b4ecff2e; min-width: 0;
  background: linear-gradient(180deg, #16304fd9, #0d1f38d9); box-shadow: inset 0 1px 0 #ffffff1f; transition: border-color var(--ui-fast), box-shadow var(--ui-fast); }
#deep-end .de-row.on { border-color: color-mix(in srgb, var(--ui-mint) 47%, transparent); box-shadow: inset 0 1px 0 #ffffff26, inset 0 0 22px color-mix(in srgb, var(--ui-mint) 12%, transparent), 0 0 14px color-mix(in srgb, var(--ui-mint) 8%, transparent); }
#deep-end .de-ico { font-size: 20px; width: 26px; text-align: center; flex: none; }
#deep-end .de-txt { flex: 1; min-width: 0; }
#deep-end .de-name { font: 600 16px/1.15 var(--ui-font-display); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#deep-end .de-eff { font: 500 13px/1.25 var(--ui-font-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#deep-end .de-eff span { color: var(--ui-ink-dim); font-weight: 400; }
#deep-end .de-row:not(.on) .de-eff { color: var(--ui-ink-dim); }
#deep-end .de-short { display: none; }
#deep-end .de-rank { display: flex; flex-direction: column; align-items: center; gap: 3px; flex: none; width: 44px; }
#deep-end .de-bub { display: flex; gap: 4px; }
#deep-end .de-bub i { width: 11px; height: 11px; box-sizing: border-box; border-radius: 50%; border: 1.5px solid #b4ecff77; }
#deep-end .de-bub i.f { border-color: #c9fff4; background: radial-gradient(circle at 35% 30%, #fff, var(--ui-mint) 45%, #2fb9a5); box-shadow: 0 0 8px color-mix(in srgb, var(--ui-mint) 67%, transparent); }
#deep-end .de-rank small { font: 600 10.5px var(--ui-font-text); color: var(--ui-ink-dim); }
#deep-end .de-btn { width: var(--ui-target); height: var(--ui-target); flex: none; padding: 0; border-radius: 12px; border: 1px solid var(--ui-line); background: #9be8ff1a; color: var(--ui-ink);
  display: grid; place-items: center; font: 600 20px/1 var(--ui-font-display); box-shadow: inset 0 1px 0 #ffffff26; cursor: pointer; touch-action: manipulation; }
#deep-end .de-btn.up { background: linear-gradient(180deg, color-mix(in srgb, var(--ui-mint) 20%, transparent), color-mix(in srgb, var(--ui-mint) 8%, transparent)); border-color: color-mix(in srgb, var(--ui-mint) 53%, transparent); font-size: 15px; color: #d9fff8; }
#deep-end .de-btn[aria-disabled="true"] { opacity: .32; cursor: default; }
#deep-end .de-btn:focus-visible, #deep-end footer .ui-btn:focus-visible { outline: 2px solid var(--ui-mint); outline-offset: 2px; }
#deep-end footer { display: flex; align-items: center; gap: 12px; min-height: 40px; flex: none; }
#deep-end footer .ui-btn { min-height: 40px; }
#deep-end .de-hint { flex: 1; min-width: 0; font: 400 12px/1.3 var(--ui-font-text); color: var(--ui-ink-dim); }
#deep-end .de-done { margin-left: auto; padding-inline: 30px; }
@media (hover: hover) and (prefers-reduced-motion: no-preference) {
  #deep-end .de-btn:not([aria-disabled="true"]):hover { border-color: color-mix(in srgb, var(--ui-mint) 67%, transparent); }
}
/* a phone held sideways (or any small window): the sheet fills the screen; past five rows a column the rows scroll under
   the fixed header and footer (Chan's call for more than ten Pressures), every − and + still 44 px */
@media (max-height: 520px), (max-width: 760px) {
  #deep-end { grid-template-rows: minmax(0, 1fr); }
  #deep-end .de-sheet { width: 100%; height: 100%; border-radius: 0; border: 0; box-shadow: none; background: transparent;
    padding: max(8px, env(safe-area-inset-top, 0px)) max(16px, env(safe-area-inset-right, 0px)) max(8px, env(safe-area-inset-bottom, 0px)) max(16px, env(safe-area-inset-left, 0px)); }
  #deep-end h2 { font-size: 19px; }
  #deep-end main { gap: 4px; }
  #deep-end .de-name { font-size: 14.5px; }
  #deep-end .de-eff { font-size: 11.5px; letter-spacing: -.01em; }
  #deep-end .de-short { display: inline; }
  #deep-end .de-long { display: none; }
  #deep-end .de-row { gap: 7px; padding: 0 6px 0 8px; }
  #deep-end .de-ico { width: 22px; font-size: 18px; }
  #deep-end .de-rank { width: 36px; }
  #deep-end .de-cols { grid-template-rows: repeat(var(--de-rows, 5), minmax(50px, 1fr)); overflow-y: auto; overscroll-behavior: contain; scroll-padding: 6px; }
}
/* a narrow portrait phone: one column that scrolls */
@media (max-width: 600px) and (min-height: 521px) {
  #deep-end header { flex-wrap: wrap; height: auto; gap: 6px 12px; }
  #deep-end .de-line { display: none; }
  #deep-end .de-cols { grid-template-columns: 1fr; grid-auto-flow: row; grid-template-rows: none; grid-auto-rows: 56px; overflow-y: auto; }
}
body.calm #deep-end .de-snow { animation: none; }
@media (prefers-reduced-motion: reduce) { #deep-end .de-snow { animation: none; } #deep-end .de-me { transition: none; } }
`;

export class DeepEndSheet {
  constructor() { this.jelly = null; this.set = {}; this.undo = null; this.says = ''; this.onClose = null; }
  get isOpen() { return !!this.root && !this.root.hidden; }

  mount(parent) {
    const root = this.root = document.createElement('div');
    root.id = 'deep-end';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-labelledby', 'de-title');
    root.innerHTML = `<style>${CSS}</style>
      <div class="de-water"></div><div class="de-rays"></div><div class="de-snow"></div><div class="de-vig"></div>
      <div class="de-sheet">
        <header>
          <h2 id="de-title"></h2>
          <div class="de-depth" aria-live="polite">Depth <b></b></div>
          <div class="de-pill"></div>
          <div class="de-next"></div>
          <button type="button" class="ui-btn ui-btn--icon de-close" aria-label="Close">${icon('close')}</button>
        </header>
        <main><div class="de-line" aria-hidden="true"></div><div class="de-cols"></div></main>
        <footer>
          <button type="button" class="ui-btn de-clear"></button>
          <p class="de-hint"></p>
          <button type="button" class="ui-btn ui-btn--primary de-done">Done</button>
        </footer>
      </div>`;
    parent.appendChild(root);
    const $ = (s) => root.querySelector(s);
    this.el = { water: $('.de-water'), snow: $('.de-snow'), title: $('#de-title'), depth: $('.de-depth b'), pill: $('.de-pill'), next: $('.de-next'),
      line: $('.de-line'), cols: $('.de-cols'), clear: $('.de-clear'), hint: $('.de-hint'), done: $('.de-done') };
    this.el.cols.innerHTML = CONTENT.pressures.map((p) => `<div class="de-row" data-id="${p.id}" title="${esc(p.text)}">
        <div class="de-ico" aria-hidden="true">${art('pressures', p.id, p.icon, true)}</div>
        <div class="de-txt"><div class="de-name">${esc(p.name)}</div><div class="de-eff"></div></div>
        <div class="de-rank" aria-hidden="true"><div class="de-bub">${p.ranks.map(() => '<i></i>').join('')}</div><small></small></div>
        <button type="button" class="de-btn down" data-step="-1">−</button>
        <button type="button" class="de-btn up" data-step="1"></button>
      </div>`).join('');
    this.rows = [...this.el.cols.children];
    this.el.cols.style.setProperty('--de-rows', Math.ceil(this.rows.length / 2));   // two columns, the first half (rounded up) on the left
    this.el.cols.addEventListener('click', (e) => {
      const b = e.target.closest('.de-btn');
      if (b) this.step(b.closest('.de-row').dataset.id, +b.dataset.step);
    });
    root.querySelector('.de-close').addEventListener('click', () => this.close());
    this.el.done.addEventListener('click', () => this.close());
    this.el.clear.addEventListener('click', () => this.clearAll());
    addEventListener('keydown', (e) => this.onKey(e), true);
  }

  open(jelly, onClose = null) {
    this.jelly = jelly; this.onClose = onClose; this.undo = null; this.says = '';
    this.set = chosenSet(jelly);
    this.root.hidden = false;
    this.render();
    this.rows[0].querySelector('.up').focus({ preventScroll: true });
  }

  close() {
    if (!this.isOpen) return;
    this.root.hidden = true;
    sfx.tap();
    this.onClose?.();
  }

  // one rank up (+1) or down (-1); saved at once
  step(id, by) {
    const p = CONTENT.pressures.find((x) => x.id === id), r = (this.set[id] | 0) + by;
    if (!p || r < 0 || r > p.ranks.length) return;
    if (r) this.set[id] = r; else delete this.set[id];
    this.says = r ? p.ranks[r - 1].text : '';   // (what the rank just picked does, in the footer)
    this.undo = null;
    this.save();
  }

  // Clear all turns every Pressure off; the button then offers Undo until the next change (no confirm box)
  clearAll() {
    this.says = '';
    if (this.undo) { this.set = this.undo; this.undo = null; }
    else if (depthOf(this.set)) { this.undo = { ...this.set }; this.set = {}; }
    else return;
    this.save();
  }

  save() {
    choose(this.jelly, this.set);
    sfx.tap();
    this.render();
  }

  render() {
    const { el, set, jelly } = this, depth = depthOf(set), T = CONTENT.tridents, got = depthRecords()[jelly]?.tridents || {};
    const t = Math.min(depth, DEPTH_PAID_TO) / DEPTH_PAID_TO, name = CONTENT.jellies[jelly]?.name || jelly;
    // the water: shallow → mid → abyss as Depth goes to 20
    const c = (k, f) => LOOK.color(k, f);
    const top = ramp(t, c('depth-shallow', '#1b6f84'), c('depth-mid', '#0b2c5c'), c('depth-abyss', '#02060f'));
    const bot = ramp(t, c('depth-shallow-floor', '#06162e'), c('depth-mid-floor', '#040b1c'), c('depth-abyss-floor', '#010205'));
    this.root.style.setProperty('--t', t.toFixed(3));
    el.water.style.background = `radial-gradient(130% 100% at 45% -10%, ${top} 0%, ${bot} 100%)`;
    const snowAt = LOOK.num('depth-snow-at', 12), flakes = depth >= T.gold ? 46 : depth >= snowAt ? 22 : 0;
    if (el.snow.childElementCount !== flakes) {
      let r = 7; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
      el.snow.innerHTML = Array.from({ length: flakes }, () => { const z = 1 + rnd() * 2.2; return `<i style="left:${rnd() * 100}%;top:${rnd() * 100}%;width:${z}px;height:${z}px;opacity:${0.12 + rnd() * 0.3}"></i>`; }).join('');
    }
    // the header
    el.title.innerHTML = `The Deep End <small>· ${esc(name)}</small>`;
    el.depth.textContent = depth;
    el.pill.textContent = `Score and Pearls ×${+depthBonus(depth).toFixed(2)}`;
    const next = TRIDENTS.find((k) => depth < T[k]);
    el.next.innerHTML = next ? `${trident(next, true)}${T[next] - depth} more for ${METAL[next]}` : `${trident('gold', true)}Gold Depth`;
    // the sounding line: down to the deepest Depth, a Trident at each of its Depths (solid once earned), the jelly at this Depth
    const most = depthOf(Object.fromEntries(CONTENT.pressures.map((p) => [p.id, p.ranks.length])));
    const y = (d) => `calc(14px + (100% - 28px) * ${(Math.min(d, most) / most).toFixed(4)})`;
    let h = '<div class="de-track"></div>';
    for (let d = 0; d <= most; d += 2) h += `<div class="de-tick${d % 6 ? ' minor' : ''}" style="top:${y(d)}"></div>`;
    for (const k of TRIDENTS) h += `${trident(k, !!got[k], `top:${y(T[k])}`)}<div class="de-num" style="top:${y(T[k])}">${T[k]}</div>`;
    el.line.innerHTML = h + JELLY.replace('<svg ', `<svg style="top:${y(depth)}" `);
    // the rows
    CONTENT.pressures.forEach((p, i) => {
      const row = this.rows[i], r = set[p.id] | 0, n = p.ranks.length, topped = r === n, R = p.ranks;
      row.classList.toggle('on', r > 0);
      const nx = !topped && R[r].next, after = nx ? `<span class="de-short"> → ${esc(nx)}</span><span class="de-long"> · next ${esc(nx)}</span>` : '';
      row.querySelector('.de-eff').innerHTML = r ? `${esc(R[r - 1].short)}${after}` : `Off <span>· ${esc(R[0].short)}</span>`;
      row.querySelectorAll('.de-bub i').forEach((b, k) => b.classList.toggle('f', k < r));
      row.querySelector('.de-rank small').textContent = `${r}/${n}`;
      const down = row.querySelector('.down'), up = row.querySelector('.up');
      down.setAttribute('aria-disabled', String(!r));
      down.setAttribute('aria-label', r ? `${p.name}: lower to rank ${r - 1} of ${n}` : `${p.name} is off`);
      up.setAttribute('aria-disabled', String(topped));
      up.innerHTML = topped ? icon('check') : `+${R[r].depth}`;
      up.setAttribute('aria-label', topped ? `${p.name}: at its top rank` : `${p.name}: raise to rank ${r + 1} of ${n}, ${R[r].short}, Depth +${R[r].depth}`);
    });
    // the footer: Clear all (or Undo just after it) and one line; the rank just picked in full, or where the choice is kept; the first open teaches what this is
    el.clear.innerHTML = this.undo ? `${icon('undo')}Undo` : 'Clear all';
    el.clear.setAttribute('aria-disabled', String(!this.undo && !depth));
    el.hint.textContent = this.says ? this.says : depth ? `Saved for ${name}. Other jelly types keep their own.`
      : 'Turn on Pressures to make this jelly\'s runs harder. Deeper runs pay more score and Pearls.';
  }

  onKey(e) {
    if (!this.isOpen) return;
    const rows = this.rows, at = rows.indexOf(document.activeElement?.closest?.('.de-row')), half = Math.ceil(rows.length / 2);
    const side = document.activeElement?.classList?.contains('down') ? '.down' : '.up';
    const go = (i) => rows[Math.max(0, Math.min(rows.length - 1, i))].querySelector(side).focus();
    if (e.code === 'Escape') this.close();
    else if (e.code === 'ArrowDown') go(at < 0 ? 0 : at + 1);
    else if (e.code === 'ArrowUp') go(at < 0 ? 0 : at - 1);
    else if (e.code === 'ArrowRight' && at >= 0) go(at < half ? at + half : at);
    else if (e.code === 'ArrowLeft' && at >= 0) go(at >= half ? at - half : at);
    else if ((e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') && at >= 0) this.step(rows[at].dataset.id, 1);
    else if ((e.key === '-' || e.code === 'NumpadSubtract') && at >= 0) this.step(rows[at].dataset.id, -1);
    else if (e.code === 'Tab') { this.trap(e); e.stopImmediatePropagation(); return; }
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();   // the pick screen listens on window too: one key does one thing (Esc closes only the sheet)
  }

  // focus stays inside the sheet while it is open
  trap(e) {
    const f = [...this.root.querySelectorAll('button')], i = f.indexOf(document.activeElement);
    if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
  }
}
