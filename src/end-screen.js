// The look of the end screens (act complete, death, the score after a win): the kit's panel (ui.js message)
// laid out in two columns wherever the screen is wide, so a phone on its side sees every button, plus a
// kit tile for each Treasure taken and a few chips for the run's time, Level and bugs. Built from --ui-*
// tokens and the kit's pieces (src/ui-kit.css); run.js calls these from endRun and actComplete.
import { art, icon } from './icons.js';
import { esc } from './leaderboard.js';
import { TREASURES, EVOLUTIONS } from './stats.js';
import { stagger } from './ui.js';
import { bagRows } from './treasure-bag.js';

const CSS = `
.light-out .jf-modal:has(.jf-pulse) {
  background: linear-gradient(90deg,transparent 0%,#02081818 28%,#030d20b8 54%,#040918eb);
  padding-left: 40vw;
}
.light-out .jf-modal .jf-panel.jf-pulse {
  max-width: 100%; width: min(96%,760px); background: none; border: 0; box-shadow: none;
  padding: clamp(12px,3vh,40px) 10px; border-radius: 0; animation: ui-fade-in var(--ui-slow) var(--ui-ease-settle) both;
}
.light-out .jf-pulse .jf-end-body { display: block; margin: 0; padding: 0 4px; overflow-x: hidden; }
.light-out .jf-pulse .ui-header { margin: 0; min-height: 0; }
.light-out .jf-pulse .ui-header h2 { color: #f2faff; font: 400 clamp(30px,4vw,64px)/1.14 Georgia,serif; text-shadow: 0 0 32px #79dfff44; }
.light-out .jf-pulse .jf-said { color: #b1cada; font: italic clamp(17px,1.5vw,24px)/1.4 Georgia,serif; }
.light-out .jf-pulse .sub { margin: 8px 0 0; }
.jf-place { color: #96e7e5; text-transform: uppercase; font-size: var(--ui-size-label); letter-spacing: .22em; margin: 0 0 1.1em; }
.jf-cause { margin: clamp(12px,2.8vh,32px) auto; color: #b8c5d5; }
.jf-cause b { font-weight: 500; color: #ffb9b5; }
.jf-memory { display: grid; grid-template-columns: repeat(3,1fr); padding: clamp(12px,2.7vh,30px) 0; margin: auto;
  border-block: 1px solid #96ddd338; max-width: 570px; font-size: var(--ui-size-label); letter-spacing: .1em; text-transform: uppercase; color: #a5c4d4; }
.jf-memory > span + span { border-left: 1px solid #96ddd332; }
.jf-memory b { display: block; font: 400 clamp(24px,2.7vw,44px)/1.2 Georgia,serif; margin-top: 5px; color: #e4ffff; letter-spacing: 0; }
.jf-result { margin: clamp(12px,2.5vh,26px) auto; color: #abced5; }
.jf-result b { color: #e4ffff; margin-left: 6px; }
.light-out .jf-pulse .jf-tiles { justify-content: center; max-height: none; }
.light-out .jf-pulse .btns { gap: 8px; margin-top: clamp(12px,2vh,24px); }
.light-out .jf-pulse .ui-btn { background: #08192788; color: #cbdfed; border: 1px solid #95cbd350; border-radius: 5px; box-shadow: none; text-shadow: none; font: 500 max(15px,var(--ui-size-body))/1.2 var(--ui-font-text); padding-inline: clamp(10px,1.6vw,26px); }
.light-out .jf-pulse .ui-btn::before { display:none; }
.light-out .jf-pulse .ui-btn.go { color: #08242d; background: #a6eeea; border-color: #c4fcff; box-shadow: 0 0 26px #8eeaec22; }
.light-out .jf-pulse .ui-btn:is(:focus-visible,.ui-aim) { outline: 2px solid white; outline-offset: 2px; }
@media (hover:hover) { .light-out .jf-pulse .ui-btn:hover { border-color: white; box-shadow: 0 0 20px #92ddff40; } }
/* the same words over the last sea at dawn (victory.js dawn): they come slowly, over a shade only as dark as it takes to read them */
.dawn .jf-modal:has(.jf-pulse) { background: linear-gradient(90deg,transparent 22%,#0b182a66 48%,#08132499); animation: ui-fade-in 2.4s ease-out both; }
.dawn .jf-pulse .ui-header h2 { text-shadow: 0 0 30px #ffd9a455, 0 1px 10px #0a1626aa; }
.dawn .jf-pulse .jf-said, .dawn .jf-pulse :is(.jf-memory, .jf-result) { color: #dfe6ee; }
.dawn .jf-pulse .jf-place { color: #ffe0b4; }
.dawn .jf-pulse .jf-memory { border-color: #ffe0b455; }
@media (orientation:portrait) {
  .light-out .jf-modal:has(.jf-pulse) { padding: 26vh 0 env(safe-area-inset-bottom); background: linear-gradient(transparent,#030919c7 39%,#030919fa); }
  .light-out .jf-pulse .ui-header h2 { font-size: clamp(28px,8vw,52px); }
}
@media (max-height:520px) and (orientation:landscape) {
  .light-out .jf-modal:has(.jf-pulse) { padding-left: 33vw; }
  .light-out .jf-pulse :is(.jf-place,.sub,.jf-result,.jf-cause) { margin: 5px 0; }
  .light-out .jf-pulse .jf-memory { padding: 6px 0; }
  .light-out .jf-pulse .btns { margin-top: 6px; }
  .light-out .jf-pulse .ui-btn { padding-inline: 9px; font-size: 14px; }
}
/* the panel's words and numbers scroll if they must; its buttons stay put under them */
.jf-modal .jf-panel.jf-end { display: grid; grid-template-rows: minmax(0, 1fr) auto; overflow: hidden; }
.jf-end-body { min-height: 0; overflow-y: auto; margin: -2px; padding: 2px; }
.jf-end > .btns { margin-top: var(--ui-space-3); }
.jf-end .jf-stats > span { white-space: nowrap; }
/* wide screens (a phone on its side, a desktop): words and chips on the left, the numbers on the right */
@media (min-aspect-ratio: 4/3) {
  .jf-modal .jf-panel.jf-end { width: min(780px, 94vw); }
  .jf-end-body { display: grid; grid-template-columns: minmax(0, 4fr) minmax(0, 5fr); column-gap: var(--ui-space-5); align-items: start; }
  .jf-end-right > .jf-stats { width: 100%; margin: 0; grid-template-columns: auto minmax(0, 1fr); gap: var(--ui-space-1) var(--ui-space-4); }
  .jf-end-right > .jf-chips { justify-content: flex-start; margin: var(--ui-space-3) 0 0; }
  .jf-end-left > .jf-hint { max-width: none; margin: 0 0 var(--ui-space-3); padding: var(--ui-space-2) var(--ui-space-3); }
  /* a death: narrower, so the jelly lying dried out beside it (dried-out.js) shows */
  .jf-modal .jf-panel.jf-end-dead { width: min(640px, 94vw); }
  /* its labels wrap before its values do, so "The Vacuum was 4:20 away" stays one line ("Next unlock" sits on two beside the unlock's face) */
  .jf-end-dead .jf-end-right > .jf-stats { grid-template-columns: fit-content(80px) minmax(0, 1fr); }
  .jf-end-dead .jf-stats > span { white-space: normal; }
  .jf-end-dead .jf-tiles { max-height: 100px; }
}
/* a phone on its side (a death's numbers are the longest list): the chips join the words on the left so the numbers have the
   whole right column (not at Large text, where the words are the taller side), and their labels stay on one line ("Dried out by", "Hurt most by", "Next unlock") */
@media (min-aspect-ratio: 4/3) and (max-height: 520px) {
  html:not([data-text-size="large"]) .jf-end-dead .jf-end-body { grid-template-columns: minmax(0, 3fr) minmax(0, 4fr); grid-template-rows: auto 1fr; column-gap: var(--ui-space-4); }
  html:not([data-text-size="large"]) .jf-end-dead .jf-end-right { display: contents; }
  html:not([data-text-size="large"]) .jf-end-dead .jf-end-left { grid-column: 1; grid-row: 1; }
  html:not([data-text-size="large"]) .jf-end-dead .jf-end-right > .jf-stats { grid-column: 2; grid-row: 1 / span 2; grid-template-columns: auto minmax(0, 1fr); align-content: start; row-gap: 2px; }
  html:not([data-text-size="large"]) .jf-end-dead .jf-end-right > .jf-chips { grid-column: 1; grid-row: 2; justify-content: center; gap: var(--ui-space-1); margin: 0; }
  html:not([data-text-size="large"]) .jf-end-dead .jf-chips .ui-chip { padding-inline: var(--ui-space-2); }
  html:not([data-text-size="large"]) .jf-end-dead .jf-stats > span { white-space: nowrap; }
  html:not([data-text-size="large"]) .jf-end-dead .jf-stats > :is(b, div) { min-width: 0; }
  html:not([data-text-size="large"]) .jf-end-dead .jf-stats small { white-space: normal; }
  html:not([data-text-size="large"]) .jf-end-dead .jf-stats { align-items: center; line-height: 1.25; }
}
/* the beta bubble sits in the top corner: on a short screen the panel starts below it */
@media (max-height: 520px) { .jf-modal:has(.jf-end > .jf-beta) { padding-top: max(56px, env(safe-area-inset-top)); } }
.jf-end h2 { display: flex; align-items: center; justify-content: center; gap: var(--ui-space-3); }
.jf-end h2 > .ui-icon { color: var(--ui-gold); }
.jf-end .sub { margin-bottom: var(--ui-space-3); }
.jf-said { font: italic 400 calc(var(--ui-size-body) * 1.25)/1.35 var(--worlds-serif); color: var(--ui-ink); }   /* what the Elderbell says at a death (deaths.js) */
.jf-end .jf-stats small { white-space: nowrap; }   /* "· win a run" stays one piece */
.jf-end .jf-stats .jf-wrap { white-space: normal; }
.jf-end .jf-stats .jf-taken { display: block; margin-top: 4px; text-align: right; color: var(--ui-ink); }   /* a name in use: said under the Name box */
.jf-end .jf-stats .ui-icon { margin-right: var(--ui-space-1); color: var(--ui-mint); }
/* the story pieces a run found (pieces.js piecesFound): one button, its pictures overlapping more the more there are */
.jf-modal .jf-end .ui-btn.jf-new-pieces { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: var(--ui-space-1) var(--ui-space-3); width: fit-content; max-width: 100%; margin: 0 auto var(--ui-space-3); padding-block: var(--ui-space-2); }
.jf-new-pieces b { color: var(--piece-light); }
.jf-new-pics { display: flex; min-width: 0; max-width: 100%; }
.jf-new-pics i { flex: 0 1 44px; min-width: 0; }
.jf-new-pics i:last-child { flex-shrink: 0; }
.jf-new-pics img { display: block; box-sizing: border-box; width: 40px; height: 40px; border-radius: 50%; border: 1px solid var(--piece-light); background: var(--piece-dark); }
@media (max-height: 520px) and (orientation: landscape) { .light-out .jf-pulse .ui-btn.jf-new-pieces { flex-wrap: nowrap; margin-bottom: 4px; padding-block: 1px; white-space: nowrap; } .light-out .jf-pulse .jf-tiles { margin-bottom: 0; } }
/* the one stamp of an act cleared: a molten-gold blown-glass seal slams down beside the heading */
.jf-stamp {
  display: inline-grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 50%;
  background: radial-gradient(circle at 32% 26%, #fff8d6, var(--ui-gold) 48%, #d47b0c 100%);
  color: var(--ui-gold-ink);
  box-shadow: inset 0 2px 2px #ffffffaa, 0 3px 0 var(--ui-gold-deep), 0 0 0 4px color-mix(in srgb, var(--ui-gold) 35%, transparent), 0 0 18px color-mix(in srgb, var(--ui-gold) 55%, transparent);
  animation: jfStamp var(--ui-slow) var(--ui-ease-arrive) var(--ui-fast) backwards;
}
.jf-stamp .ui-icon { width: 26px; height: 26px; color: inherit; stroke-width: 3; }
@keyframes jfStamp { from { transform: scale(2.4) rotate(-16deg); opacity: 0; } 55% { opacity: 1; } 75% { transform: scale(.92) rotate(3deg); } }
.jf-chips, .jf-tiles { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--ui-space-2); margin: 0 0 var(--ui-space-3); }
/* the Treasures taken, a few rows at most (a long list scrolls) */
.jf-tiles { max-height: 124px; overflow-y: auto; padding: 2px; }
.jf-tile { min-width: 44px; min-height: 44px; padding: var(--ui-space-1); position: relative; font-size: 22px; line-height: 1; animation: ui-pop var(--ui-slow) var(--ui-ease-arrive) backwards; animation-delay: var(--d, 0ms); }
.jf-tile small { position: absolute; right: 2px; bottom: 1px; padding: 0 3px; border-radius: var(--ui-radius-pill); background: var(--ui-shade); color: var(--ui-ink); font: 700 var(--ui-size-label)/1.2 var(--ui-font-text); }
.jf-tile.jf-evo { border-color: var(--ui-gold); }
.jf-tile[aria-pressed="true"] { outline: 2px solid var(--ui-mint); outline-offset: 1px; }
/* what the Treasure hovered (or tapped, on a phone) does, read the way the pause screen reads it */
.jf-tip { margin: 0 0 var(--ui-space-3); padding: var(--ui-space-2) var(--ui-space-3); border-radius: var(--ui-radius-m); background: #9be8ff12; box-shadow: inset 0 1px 0 #ffffff14; text-align: left; font: 400 var(--ui-size-body)/1.35 var(--ui-font-text); color: var(--ui-ink-dim); }
.jf-tip b { color: var(--ui-ink); font-weight: 600; }
.jf-tip small { margin-left: 6px; color: var(--ui-mint); font: 600 var(--ui-size-label)/1.3 var(--ui-font-text); }
.jf-tip p { margin: 2px 0 0; }
body.calm .jf-stamp, body.calm .jf-tile { animation-name: ui-fade-in; }
@media (prefers-reduced-motion: reduce) { .jf-stamp, .jf-tile { animation-name: ui-fade-in; } }
`;

// once, the first time an end screen is drawn
export function endStyles() {
  if (document.getElementById('jf-end-css')) return;
  const el = document.createElement('style');
  el.id = 'jf-end-css';
  el.textContent = CSS;
  document.head.appendChild(el);
}

// the gold seal that goes before an act's "complete" heading (message puts the title in an h2 as HTML)
export const stamp = () => `<span class="jf-stamp">${icon('check')}</span>`;

// What each damage source is called. A source is a word the game sends with a hit (a Treasure's, an Element's, a
// jelly's own attack); one not listed here shows in plain words ("fire-trail" -> "Fire trail")
export const SOURCE_NAMES = { bubble: 'Bubbles', tentacle: 'Tentacles', splash: 'Splashes', 'wind-collision': 'Wind crash', 'wind-bowl': 'Wind bowl', sour: 'Sour water' };
// sources that are a Treasure's own: shown by that Treasure's name, in this world's words (content/worlds/)
const SOURCE_TREASURES = {
  'bomb-treasure': 'bathBomb', 'missile-treasure': 'toyRocket', 'toy-mouse': 'toyMouse', cradle: 'newtonsCradle', swatter: 'flySwatter', swat: 'racket',
  tether: 'tetherCurrent', wake: 'bioWake', marble: 'marble', brick: 'legoBrick', 'orbit-lights': 'fairyLights', flash: 'cameraFlash', squeak: 'rubberDuck',
};
export const sourceName = (k) => SOURCE_NAMES[k] ?? TREASURES.find((t) => t.id === SOURCE_TREASURES[k])?.name;
const plain = (k) => { const t = String(k).replace(/[-_]+/g, ' ').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };

// The three sources that dealt the most damage this act, as "Bubbles 54% · Fire 30% · Cat Toy Mouse 9%" (run.dealt)
export function topDamage(dealt, n = 3) {
  const all = Object.entries(dealt || {}).filter(([, v]) => v > 0), sum = all.reduce((a, [, v]) => a + v, 0);
  if (!sum) return '';
  return all.sort((a, b) => b[1] - a[1]).slice(0, n)
    .map(([k, v]) => `${esc(sourceName(k) || plain(k))} ${Math.round((100 * v) / sum)}%`).join(' · ');
}

const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// What a run has to show for itself: its time, Level and bugs as chips, and, with `tiles`, a kit tile for each
// evolution and Treasure it has (with its level above 1), put in the screen above its numbers
export function dressEnd(modal, run, { tiles = true, memorial = null } = {}) {
  const panel = modal.querySelector('.jf-panel');
  if (!panel) return;
  const div = (cls, html = '') => Object.assign(document.createElement('div'), { className: cls, innerHTML: html });
  const left = div('jf-end-left'), body = div('jf-end-body');
  left.append(...panel.querySelectorAll(':scope > .ui-header, :scope > .sub, :scope > .jf-hint'));
  const chips = div('jf-chips', `<span class="ui-chip">${icon('clock')} ${clock(run.t)}</span><span class="ui-chip">${icon('star')} Level ${run.level}</span><span class="ui-chip">${run.kills.toLocaleString()} bugs</span>`);
  // a death's chips go under the numbers, so the hint and the Treasures keep the left column's room
  const dead = panel.classList.contains('jf-end-dead'), right = div('jf-end-right');
  right.append(...panel.querySelectorAll(':scope > .jf-stats'));
  if (memorial) {
    const { place, killer, shown, record, best } = memorial;
    left.prepend(div('jf-place', esc(place)));
    if (killer) left.append(div('jf-cause', esc(run.say.by) + ' <b>' + esc(killer) + '</b>'));
    left.append(div('jf-memory', [[run.phase === 'dead' ? 'Survived' : 'Time', clock(run.t)], ['Level', run.level], ['Bugs', run.kills.toLocaleString()]]
      .map(([label, value]) => '<span>' + label + '<b>' + value + '</b></span>').join('')));
    const personal = best ? ' &nbsp; · &nbsp; New best!' : record ? ' &nbsp; · &nbsp; Best <b>' + record.toLocaleString() + '</b>' : '';
    left.append(div('jf-result', 'Score <b>' + shown.toLocaleString() + '</b>' + personal));
  } else (dead ? right : left).append(chips);
  left.append(...panel.querySelectorAll('.jf-new-pieces'));   // still one of message's buttons, by its data-i
  // every evolution and Treasure taken, as the pause screen's shelf lists them (name, Level, what it does)
  const list = tiles ? bagRows(run).map((x) => ({ ...x, n: x.evolution ? 1 : run.owned.count(x.id) })) : [];
  const s = stagger();   // the tiles arrive one after another, all within a third of a second
  if (list.length) {
    const row = div('jf-tiles', list.map((x, i) => `<button type="button" class="ui-tile jf-tile${x.evolution ? ' jf-evo' : ''}" style="--d:${Math.min(i * s, 360)}ms" data-t="${i}" aria-pressed="false" aria-label="${esc(x.name)}${x.tag ? ` ${esc(x.tag)}` : ''}">${art(x.evolution ? 'evolutions' : 'treasures', x.id, x.icon, true)}${x.n > 1 ? `<small>${x.n}</small>` : ''}</button>`).join(''));
    const tip = div('jf-tip');
    tip.hidden = true; tip.setAttribute('aria-live', 'polite');
    // hover on a computer, a tap on a phone, or keyboard focus: shows that one's details under the row
    const show = (e) => {
      const b = e.target.closest?.('.jf-tile');
      if (!b) return;
      const x = list[+b.dataset.t];
      row.querySelectorAll('.jf-tile').forEach((t) => t.setAttribute('aria-pressed', String(t === b)));
      tip.innerHTML = `<b>${esc(x.name)}</b>${x.tag ? `<small>${esc(x.tag)}</small>` : ''}<p>${esc(x.text)}</p>`;
      tip.hidden = false;
      // a phone on its side has the row near the bottom of a scrolling panel: bring the words up into view
      if (e.type !== 'pointerover') tip.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    };
    row.addEventListener('pointerover', show);
    row.addEventListener('click', (e) => { e.stopPropagation(); show(e); });   // not one of the screen's buttons (ui.js message)
    row.addEventListener('focusin', show);
    left.append(row, tip);
  }
  body.append(left, right);
  panel.querySelector(':scope > .btns').before(body);
}
