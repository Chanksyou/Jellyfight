// On-screen HUD: health, level and XP, the boss countdown and night clock, treasures,
// minimap of the real floor plan, boss bar, hints, toasts.
import { bus } from './events.js';
import { LOOK } from './look.js';
import { juice } from './juice.js';
import { art, icon, rewardFrame } from './icons.js';

// Colours, type and spacing are the UI kit's (--ui-* in content/look.css, src/ui-kit.css: .ui-bar, .ui-toast).
// Text over the floor wears --hud-outline, so it reads on wood, tile and rug alike.
const CSS = `
#hud { position: fixed; inset: 0; pointer-events: none; font: 600 var(--ui-size-body)/1.3 var(--ui-font-text); color: var(--ui-ink);
  --hud-outline: 0 0 2px var(--ui-deep), 0 0 2px var(--ui-deep), 0 1px 3px var(--ui-deep); }
#hud .combo { position: absolute; right: calc(env(safe-area-inset-right, 0px) + 18px); top: 38%; text-align: right; color: var(--combo-t0, #ffd85a); text-shadow: var(--hud-outline); pointer-events: none; }
#hud .combo[data-tier="1"] { color: var(--combo-t1, #70f6ff); text-shadow: var(--hud-outline), 0 0 14px var(--combo-t1, #70f6ff); }
#hud .combo[data-tier="2"] { color: var(--combo-t2, #ff9a3c); text-shadow: var(--hud-outline), 0 0 18px var(--combo-t2, #ff9a3c); }
#hud .combo[data-tier="3"] { color: var(--combo-t3, #ff6ef0); text-shadow: var(--hud-outline), 0 0 22px var(--combo-t3, #ff6ef0); }
#hud .combo[hidden] { display: none; }
#hud .combo b { display: block; font: 600 44px/1 var(--ui-font-display); transform-origin: right center; }
#hud .combo span { font: 700 var(--ui-size-label) var(--ui-font-text); }
#hud .combo i { display: block; height: 4px; margin-top: 4px; border-radius: 2px; background: currentColor; transform-origin: right; }
#hud .combo.punch b { animation: var(--punch, jf-punch) var(--ui-mid) var(--ui-ease-arrive); }
#hud .combo.again { --punch: jf-punch-again; }
@keyframes jf-punch { 0% { transform: scale(1.6) rotate(-6deg); } 100% { transform: scale(1) rotate(0); } }
@keyframes jf-punch-again { 0% { transform: scale(1.6) rotate(-6deg); } 100% { transform: scale(1) rotate(0); } }
body.touch #hud .combo { top: 30%; right: calc(env(safe-area-inset-right, 0px) + 12px); } body.touch #hud .combo b { font-size: 34px; }

/* vitals: the level ring, the Health bar with its number (and the Shield's bar after it), a thin XP bar under it */
#hud .tl { position: absolute; left: calc(env(safe-area-inset-left, 0px) + 18px); top: calc(env(safe-area-inset-top, 0px) + 16px); display: grid; grid-template-columns: auto 1fr; gap: 0 12px; align-items: center; width: 340px; }
#hud .lvl {
  position: relative; grid-row: span 2; box-sizing: border-box; width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center;
  font: 600 22px/1 var(--ui-font-display);
  background: radial-gradient(circle at 32% 24%, var(--ui-glass-spec), transparent 48%), radial-gradient(circle at 50% 80%, var(--ui-glass-caustic), transparent 62%), var(--ui-panel-raised);
  border: 3px solid var(--ui-xp); box-shadow: inset 0 1px 2px var(--ui-glass-spec), 0 0 14px -4px var(--ui-xp), 0 4px 12px var(--ui-shade);
  color: var(--ui-ink); font-variant-numeric: tabular-nums; text-shadow: 0 1px 3px var(--ui-shade);
}
/* the bars are the kit's .ui-bar (blown-glass capillary tube); the HUD sets their sizes */
#hud .bar { height: 20px; box-shadow: inset 0 2px 5px var(--ui-shade), 0 4px 12px var(--ui-shade); }
#hud .bar > i { transition: transform var(--ui-fast) ease-out; }
#hud .moist.low { --fill: var(--hp-critical-color); --fill-lo: #9c162b; }
#hud .player-health { position: relative; min-width: 0; transform-origin: center; }
#hud .player-health .hp-fill { transition: transform var(--ui-fast) ease-out; }
#hud .player-health .hp-trail { position: absolute; inset: 0; background: var(--hp-trail-color); transform-origin: left; transition: transform var(--hp-drain) ease-out; }
/* the liquid edge rides a full-width track moved by translateX (the fill's own share), so it never moves by left */
#hud .player-health .hp-edge-track { position: absolute; inset: 0; transition: transform var(--ui-fast) ease-out; pointer-events: none; }
#hud .player-health .hp-edge { position: absolute; left: 0; top: 50%; width: 10px; height: 110%; border-radius: 50%; background: radial-gradient(circle, #ffffff, var(--ui-mint) 65%, transparent); opacity: .7; transform: translate(-50%, -50%); }
/* glows are pre-painted layers whose opacity moves (a box-shadow that changes repaints every frame on a phone):
   .hp-glow breathes at low Health, .hp-flash flashes once (healing mint, going low red; --flash) */
#hud .player-health :is(.hp-glow, .hp-flash) { position: absolute; inset: 0; border-radius: var(--ui-radius-pill); opacity: 0; pointer-events: none; }
#hud .player-health .hp-glow { box-shadow: 0 0 0 2px var(--hp-critical-color), 0 0 12px var(--hp-critical-color); }
#hud .player-health .hp-flash { box-shadow: 0 0 0 2px var(--flash, var(--hp-heal-color)), 0 0 16px var(--flash, var(--hp-heal-color)); }
#hud .player-health .hp-warning { display: none; position: absolute; left: 7px; top: 50%; transform: translateY(-50%); font: 800 var(--ui-size-label)/1 var(--ui-font-text); text-shadow: var(--hud-outline); }
#hud .player-health .low .hp-warning { display: block; }
#hud .player-health.critical .hp-glow { animation: jf-hp-breathe var(--hp-breathe) var(--ui-ease-float) infinite alternate; }
#hud .hp-delta { position: absolute; right: -40px; top: 0; width: 36px; font: 800 var(--ui-size-body)/20px var(--ui-font-text); font-variant-numeric: tabular-nums; text-shadow: var(--hud-outline); color: var(--hp-trail-color); }
#hud .hp-delta.heal { color: var(--hp-heal-color); }
#hud .hp-delta[hidden] { display: none; }
@keyframes jf-hp-breathe { from { opacity: .4; } to { opacity: 1; } }
/* Bloody Fangs: while Health seeps away the bar's rim beats once a second in the bleed red (opacity only; still when calm) */
#hud .player-health.draining:not(.critical) .hp-glow { box-shadow: 0 0 0 1px var(--hp-drain-color), 0 0 8px var(--hp-drain-color); animation: jf-hp-drain var(--hp-drain-beat) var(--ui-ease-float) infinite; }
@keyframes jf-hp-drain { 0%, 100% { opacity: .15; } 18% { opacity: .75; } }
body.calm #hud .player-health.draining:not(.critical) .hp-glow { animation: none; opacity: .4; }
@media (prefers-reduced-motion: reduce) { #hud .player-health.draining:not(.critical) .hp-glow { animation: none; opacity: .4; } }
/* Reduce effects: nothing squashes or slides (bars and the edge jump to their value), the low-Health glow holds still */
body.calm #hud .player-health, body.calm #hud .hp-delta, body.calm #hud .hp-edge { transform: none !important; }
body.calm #hud .hp-edge { transform: translate(-50%, -50%) !important; }
body.calm #hud :is(.bar > i, .hp-trail, .hp-edge-track) { transition: none !important; }
body.calm #hud .player-health.critical .hp-glow { animation: none; opacity: .7; }
@media (prefers-reduced-motion: reduce) {
  #hud .player-health, #hud .hp-delta { transform: none !important; }
  #hud .player-health .hp-edge { transform: translate(-50%, -50%) !important; }
  #hud :is(.bar > i, .hp-trail, .hp-edge-track) { transition: none !important; }
  #hud .player-health.critical .hp-glow { animation: none; opacity: .7; }
}
#hud .hpn { position: absolute; z-index: 1; right: 9px; top: 50%; transform: translateY(-50%); font: 700 var(--ui-size-label)/1 var(--ui-font-text); font-variant-numeric: tabular-nums; text-shadow: var(--hud-outline); }
/* the Shield: its own bar right after Health's, a little longer for every point of Shield (setShield) */
#hud .vit { position: relative; display: flex; gap: 3px; min-width: 0; }
#hud .vit .player-health { flex: 1; }
#hud .shield-bar { flex: none; max-width: 45%; }
#hud .shield-bar[hidden] { display: none; }
#hud .shield-bar > i { overflow: hidden; transition: transform var(--ui-fast) linear; }
/* charging: a light strip sweeps along what's refilled (inside the fill, so it squeezes with it) */
#hud .shield-bar.charging > i::after { content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, transparent 30%, var(--ui-ink) 50%, transparent 70%);
  transform: translateX(-100%); animation: jf-shield-charge calc(var(--ui-slow) * 1.5) linear infinite; will-change: transform; }
@keyframes jf-shield-charge { to { transform: translateX(100%); } }
/* the Shield's flash (broken red, full white; --flash): an inset glow, since the bar clips what's outside it */
#hud .shield-bar .sh-flash { position: absolute; inset: 0; border-radius: inherit; opacity: 0; pointer-events: none;
  box-shadow: inset 0 0 0 2px var(--flash, var(--ui-ink)), inset 0 0 10px var(--flash, var(--ui-ink)); }
#hud .shn { position: absolute; z-index: 1; inset: 0; display: grid; place-items: center; font: 800 var(--ui-size-label)/1 var(--ui-font-text); color: var(--ui-deep); }
#hud .shield-bar.empty .shn { color: var(--ui-ink); text-shadow: var(--hud-outline); }
@media (prefers-reduced-motion: reduce) { #hud .shield-bar.charging > i::after { animation: none; opacity: 0; } }
body.calm #hud .shield-bar.charging > i::after { animation: none; opacity: 0; }
#hud .xp { height: 11px; margin-top: 6px; }
#hud .xp-flash { position: absolute; inset: 0; background: var(--ui-ink); opacity: 0; pointer-events: none; }
/* Treasures taken: beveled smoked-glass specimen tiles, with how many in a badge on its corner */
#hud .items { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 5px; margin-top: 10px; }
#hud .items span {
  position: relative; box-sizing: border-box; width: 34px; height: 34px; display: grid; place-items: center; font-size: 22px;
  background: radial-gradient(circle at 30% 20%, #ffffff26, transparent 55%), var(--ui-panel);
  border: 1px solid var(--ui-glass-rim); border-radius: 10px;
  box-shadow: inset 0 1px 0 var(--ui-glass-spec), 0 3px 8px var(--ui-shade);
}
#hud .items span b { font-weight: 400; }
#hud .items .ui-art { display: block; font-size: 1.25em; }
#hud .toast .ui-art { font-size: 1.2em; }
#hud .items sub { position: absolute; right: -5px; bottom: -5px; z-index: 1; box-sizing: border-box; min-width: 18px; padding: 0 4px; border-radius: var(--ui-radius-pill);
  background: var(--ui-deep); border: 1px solid var(--ui-line); font: 700 var(--ui-size-label)/15px var(--ui-font-text); font-variant-numeric: tabular-nums; text-align: center; color: var(--ui-ink); }
/* a timed treasure: a clock face over it. The dark wedge is the wait still to go, sweeping away
   clockwise from 12; while it waits the icon is greyed, and it lights up when it's ready or going off */
#hud .items span.timed::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
  background: conic-gradient(var(--ui-scrim) calc(var(--cd, 0) * 1turn), transparent 0); }
#hud .items span.timed.wait b { filter: grayscale(1) brightness(.8); }
#hud .items span.timed:not(.wait) { border-color: var(--ui-mint); box-shadow: 0 0 10px var(--ui-mint); }
#hud .items span.timed.spent b { filter: grayscale(1) brightness(.5); }
#hud .items span.timed.spent { border-color: var(--ui-line); box-shadow: none; }
#hud .items span.ui-legendary:not(.spent) { border-color: var(--ui-gold); border-radius: 50%; }
#hud .items span.ui-evolution:not(.spent) { border-color: var(--ui-mint); border-radius: 45% 16%; }
/* Hold the arrival until the flying icon lands. A stack only lifts the count. */
#hud .items span::before { content: ''; position: absolute; inset: 0; border-radius: inherit; opacity: 0; pointer-events: none; box-shadow: 0 0 0 3px var(--ui-ink), 0 0 16px var(--ui-mint); }
#hud .items span.pop:where(:not(.jf-landing)) { animation: jf-pop var(--ui-mid) var(--ui-ease-settle); }
#hud .items span.pop:where(:not(.jf-landing))::before { animation: jf-glow var(--ui-slow) ease-out; }
#hud .items :where(span:not(.jf-landing)) sub.bump { animation: jf-bump var(--ui-mid) var(--ui-ease-arrive); }
#hud .items span.up::before { box-shadow: 0 0 0 3px var(--ui-gold), 0 0 22px 4px var(--ui-gold); }   /* a level up lands in gold */
#hud .items span.up:where(:not(.jf-landing)) { animation: jf-pop var(--ui-mid) var(--ui-ease-settle); }
#hud .items span.up:where(:not(.jf-landing))::before { animation: jf-glow calc(2 * var(--ui-slow)) ease-out; }
@keyframes jf-pop { from { transform: scale(.72, .86); } 45% { transform: scale(1.1, .94); } 72% { transform: scale(.98, 1.06); } }
@keyframes jf-bump { from { transform: translateY(-3px) scale(1.28); } to { transform: none; } }
@keyframes jf-glow { from { opacity: 1; } to { opacity: 0; } }
/* top centre: how long until the boss, and the night's time and boss under it */
#hud .tc { position: absolute; left: 50%; top: calc(env(safe-area-inset-top, 0px) + 12px); transform: translateX(-50%); text-align: center; white-space: nowrap; text-shadow: var(--hud-outline); }
#hud .clock { font: 700 24px/1 var(--ui-font-text); font-variant-numeric: tabular-nums; }
#hud .clock.dry { color: var(--ui-boss); }   /* the boss is almost here */
#hud .easy-badge { display: inline-block; margin-top: 4px; padding: 2px var(--ui-space-3); border-radius: var(--ui-radius-pill); background: var(--ui-scrim); border: 1px solid var(--ui-mint); color: var(--ui-mint); font: 700 var(--ui-size-label)/1.3 var(--ui-font-text); letter-spacing: .04em; text-transform: uppercase; }
#hud .easy-badge[hidden] { display: none; }
#hud .stage { margin-top: 4px; font: 600 var(--ui-size-body)/1.2 var(--ui-font-text); letter-spacing: .02em; color: var(--ui-ink); }   /* full ink and body size: it sits on the bright room (final look) */
/* a boss's or an Elite's name and Health (hot, like everything hostile), under the clock */
#hud .boss { position: absolute; left: 50%; top: calc(env(safe-area-inset-top, 0px) + 116px); transform: translateX(-50%); width: min(460px, 70vw); text-align: center; }
#hud .boss .bar { height: 14px; }
#hud .boss .who { position: relative; width: fit-content; margin-inline: auto; }
#hud .boss .mark { position: absolute; left: 100%; bottom: -3px; width: 28px; height: 28px; margin-left: 3px; background: center / contain no-repeat; }   /* Marked (Sticky Note): it takes extra damage. Right of the name: your Treasures are on its left */
/* a Boss with a bar for each of its parts: a mark for each, and a last bar cut in pieces, a hit each */
#hud .boss .bars { display: flex; justify-content: center; gap: 7px; margin-top: 5px; }
#hud .boss .bars:empty { display: none; }
#hud .boss .bars i { width: 7px; height: 7px; transform: rotate(45deg); background: var(--ui-boss); box-shadow: 0 0 0 1px #0009; }
#hud .boss .bars i.now { background: #fff; }
#hud .boss .bars i.gone { background: none; box-shadow: 0 0 0 1px #fff6; }
#hud .boss .bar.cells::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(90deg, #000c 0 2px, transparent 2px calc(100% / var(--cells))); background-position: -1px 0; }
#hud .boss.shield .bar { --fill: var(--ui-epic); border-color: var(--ui-epic); }   /* shielded (the Vacuum's lanternflies): nothing gets through */
#hud .boss.exposed .bar { --fill: var(--ui-gold); border-color: var(--ui-gold); }   /* exposed (the Encore bowing): hits do more */
/* banked (the Encore's Health held at a stage's gate): the damage waiting to land, a gold run just left of the fill's end */
#hud .boss .bar > b { position: absolute; inset: 0; transform-origin: left; transform: scaleX(0); background: linear-gradient(90deg, #fff6, var(--ui-gold)); transition: transform var(--ui-fast) var(--ui-ease-settle); }
#hud .elite { position: absolute; left: 50%; top: calc(env(safe-area-inset-top, 0px) + 66px); transform: translateX(-50%); width: min(320px, 56vw); text-align: center; }
#hud .elite .bar { height: 12px; }
#hud :is(.boss, .elite) .nm { margin-bottom: 4px; font: 700 var(--ui-size-label)/1.2 var(--ui-font-text); letter-spacing: .1em; text-shadow: var(--hud-outline); }
#hud .map { position: absolute; right: calc(env(safe-area-inset-right, 0px) + 18px); bottom: calc(env(safe-area-inset-bottom, 0px) + 18px); width: min(285px, 40vh); height: min(285px, 40vh); }   /* a short window shrinks it, so it never fills the corner (the HUD zoom applies on top, so a short window ends near 27%) */
#hud .hint { text-align: center; position: absolute; left: 50%; bottom: calc(env(safe-area-inset-bottom, 0px) + 60px); transform: translateX(-50%); padding: 6px 14px; border: 1px solid var(--ui-line); border-radius: var(--ui-radius-pill);
  background: var(--ui-panel); box-shadow: 0 4px 16px var(--ui-shade); opacity: 0; transition: opacity var(--ui-mid); }
#hud .hint.on { opacity: 1; }
/* the one line said over the last act's last scene (farbell-home.js), when all of #hud is away */
.farewell { position: fixed; left: 50%; bottom: calc(env(safe-area-inset-bottom, 0px) + 7vh); width: min(620px, 62vw); transform: translateX(-50%); z-index: 8; pointer-events: none; text-align: center; text-wrap: balance;
  color: var(--ui-ink); font: 500 var(--ui-size-title)/1.25 var(--ui-font-display); text-shadow: 0 1px 3px #04101ccc, 0 0 18px #04101c99; opacity: 0; transition: opacity .7s; }
.farewell.on { opacity: 1; }
/* a scene: everything but the words said over it and the dark fades away */
#hud > :is(.tl, .tc, .boss, .elite, .map) { transition: opacity var(--ui-slow); }
body.in-scene #hud > :not(.card, .toast, .veil) { opacity: 0; }
#hud kbd { background: var(--ui-glass-strong); border: 1px solid var(--ui-line); border-radius: 4px; padding: 0 5px; font: inherit; }
/* a note in the middle of the screen: the kit's .ui-toast, on one line */
#hud .toast { position: absolute; left: 50%; top: 24%; transform: translateX(-50%); display: block; max-width: 92vw; overflow: hidden; white-space: nowrap; text-overflow: ellipsis;
  font: 600 var(--ui-size-heading)/1.3 var(--ui-font-text); opacity: 0; transition: opacity var(--ui-mid); }
#hud .toast.on { opacity: 1; }
/* a boss cleared: the toast stamps in, big and gold (toast(text, ms, 'stamp')) */
#hud .toast.stamp { top: 28%; overflow: visible; font: 600 40px/1.1 var(--ui-font-display); color: var(--ui-gold); background: none; border-color: transparent; box-shadow: none;
  text-shadow: 0 3px 0 var(--ui-gold-deep), var(--hud-outline), 0 6px 22px var(--ui-deep); }
#hud .toast.stamp.on { animation: jf-stamp var(--ui-slow) var(--ui-ease-arrive); }
@keyframes jf-stamp { 0% { transform: translateX(-50%) scale(2.2) rotate(-4deg); opacity: 0; } 55% { opacity: 1; } 100% { transform: translateX(-50%) scale(1) rotate(0); } }
/* a title card (card(title, sub)): the fight's stage name stamped wide, a line under it; transform and opacity only, a fade under Reduce effects */
#hud .card { position: absolute; left: 50%; top: 36%; transform: translateX(-50%); width: max-content; max-width: 92vw; text-align: center; pointer-events: none; opacity: 0; transition: opacity var(--ui-slow); }
#hud .card b { display: block; font: 600 52px/1 var(--ui-font-display); letter-spacing: .14em; color: #fff; text-shadow: 0 3px 0 var(--ui-deep), var(--hud-outline), 0 0 26px var(--ui-xp); }
#hud .card i { display: inline-block; margin-bottom: 8px; padding: 3px 12px; border: 2px solid var(--ui-gold); border-radius: 4px; font: 700 var(--ui-size-label)/1.2 var(--ui-font-text); font-style: normal; letter-spacing: .16em; color: var(--ui-gold); background: var(--ui-panel); box-shadow: 0 0 14px var(--ui-gold-deep); }
#hud .card [hidden] { display: none; }
#hud .card span { display: block; margin-top: 6px; font: 600 var(--ui-size-body)/1.3 var(--ui-font-text); text-shadow: var(--hud-outline); }
#hud .card.on { opacity: 1; transition: opacity var(--ui-fast); }
#hud .card.on b { animation: jf-card var(--ui-slow) var(--ui-ease-arrive); }
@keyframes jf-card { from { transform: scaleX(1.6); opacity: 0; } to { transform: scaleX(1); opacity: 1; } }
body.calm #hud .card.on b { animation: none; }
/* a level-up: the ring pops and a gold ring leaves the jelly (levelDing) before the cards deal */
#hud .lvl::after { content: ''; position: absolute; inset: 0; border-radius: 50%; opacity: 0; pointer-events: none; box-shadow: 0 0 30px var(--ui-xp); }
#hud .lvl.ding { animation: jf-ding var(--ui-slow) var(--ui-ease-arrive); }
#hud .lvl.ding::after { animation: jf-glow var(--ui-slow) ease-out; }
@keyframes jf-ding { from { transform: scale(1.9); } to { transform: scale(1); } }
.jf-ding-ring { position: fixed; z-index: 31; width: 90px; height: 90px; margin: -45px 0 0 -45px; border-radius: 50%; border: 4px solid var(--ui-xp); box-shadow: 0 0 24px var(--ui-xp), inset 0 0 18px var(--ui-xp);
  pointer-events: none; animation: jf-ring var(--ui-slow) ease-out forwards; }
@keyframes jf-ring { from { transform: scale(.25); opacity: 1; } to { transform: scale(3.2); opacity: 0; } }
/* reduced motion: nothing scales or turns; the toast fades (its transition), a Treasure going off and the combo glow instead */
body.calm #hud .toast.stamp.on, body.calm #hud .lvl.ding { animation: none; }
body.calm #hud .items span:is(.pop, .up)::before, body.calm #hud :is(.items span.pop, .items span.up, .items sub.bump, .combo.punch b) { animation: none; }
@media (prefers-reduced-motion: reduce) {
  #hud .toast.stamp.on, #hud .lvl.ding, #hud .combo.punch b, #hud .card.on b { animation: none; }
  #hud .items span:is(.pop, .up)::before, #hud :is(.items span.pop, .items span.up, .items sub.bump) { animation: none; }
}
#hud .hurt { position: absolute; inset: 0; box-shadow: inset 0 0 120px 30px #ff6a20; opacity: 0; transition: opacity var(--ui-slow); }
#hud .hurt.on { opacity: .5; transition: none; }
body.calm #hud .hurt.on { opacity: .25; }
/* Snooze Button's colour drain on Low graphics (Medium and High grey the frame itself): a cold veil, opacity only */
#hud .veil { position: absolute; inset: 0; box-shadow: inset 0 0 160px 60px #2a3242; background: #3a4252; opacity: 0; pointer-events: none; }
#hud .debug { position: absolute; left: calc(env(safe-area-inset-left, 0px) + 18px); bottom: calc(env(safe-area-inset-bottom, 0px) + 14px); font: 12px/1.4 ui-monospace, monospace; white-space: pre; text-shadow: var(--hud-outline); opacity: .8; }
/* phones: smaller, and keep the bottom corners free for the thumbs */
@media (max-height: 520px), (max-width: 700px) {
  #hud .tl { left: calc(env(safe-area-inset-left, 0px) + 10px); top: calc(env(safe-area-inset-top, 0px) + 8px); width: 235px; gap: 0 8px; }
  #hud .lvl { width: 38px; height: 38px; font-size: 18px; border-width: 2.5px; }
  #hud .bar { height: 17px; }
  #hud .hpn { right: 7px; }
  #hud .hp-delta { line-height: 17px; }
  #hud .xp { height: 7px; margin-top: 5px; }
  #hud .items { margin-top: 8px; gap: 5px; }
  #hud .items span { width: 28px; height: 28px; font-size: 18px; }
  #hud .tc { top: calc(env(safe-area-inset-top, 0px) + 6px); }
  body:has(.jf-modal .jf-pick) #hud .tc { visibility: hidden; }   /* a level-up or Treasure pick's title sat on the clock */
  #hud .clock { font-size: 19px; }
  #hud .stage { margin-top: 2px; }
  #hud .boss { top: calc(env(safe-area-inset-top, 0px) + 70px); }
  #hud .toast { top: 28%; padding: 6px 14px; font-size: var(--ui-size-body); }
  #hud .toast.stamp { font-size: 26px; }
  #hud .card { top: 41%; }
  #hud .card b { font-size: 32px; }
  #hud .hint { bottom: calc(env(safe-area-inset-bottom, 0px) + 16px); }
}
body.touch #hud .map { top: calc(env(safe-area-inset-top, 0px) + 60px); bottom: auto; right: calc(env(safe-area-inset-right, 0px) + 10px); width: 135px; height: 135px; }
body.touch #hud .hint { bottom: calc(env(safe-area-inset-bottom, 0px) + 124px); }
`;

export class Hud {
  constructor(plan, doorways = []) {
    this.plan = plan; // [[name, [[x, z], ...]], ...] for the rooms in this stage
    this.doorways = doorways;   // [[x0, z0, x1, z1], ...]: where two of them meet through a wall (stage.doorways)
    bus.on('boss_marked', ({ on, face }) => {
      const m = this.$('.boss .mark'); m.hidden = !on;
      if (on && !m.style.backgroundImage) m.style.backgroundImage = `url(${face})`;   // the bugs' own skull
    });
    bus.on('boss_health', ({ name, hp, maxHp, shielded, shieldText, exposed, tag, banked, bars, cells }) => { this.setBoss(name, hp / maxHp, shielded, shieldText, exposed, tag, (banked || 0) / maxHp); this.setBars(bars, cells); });
    bus.on('toast', ({ text, ms }) => this.toast(text, ms));   // a system's note (the Encore's)
    bus.on('title_card', ({ title, sub, ms, marquee }) => this.card(title, sub, ms, marquee));   // a fight's title card (the Encore's stages)
    bus.on('xp_collected', ({ amount }) => this.pulseXp(amount));
    this.el = document.createElement('div');
    this.el.id = 'hud';
    this.el.innerHTML = `<style>${CSS}</style>
      <div class="tl">
        <div class="lvl"></div>
        <div class="vit"><div class="player-health" role="progressbar" aria-label="Health"><div class="bar ui-bar moist" data-kind="health"><em class="hp-trail"></em><i class="hp-fill"></i><b class="hp-edge-track" aria-hidden="true"><b class="hp-edge"></b></b><span class="hp-warning" aria-hidden="true">!</span><span class="hpn"></span></div><b class="hp-glow" aria-hidden="true"></b><b class="hp-flash" aria-hidden="true"></b></div><div class="bar ui-bar shield-bar" data-kind="shield" role="progressbar" aria-label="Shield" hidden><i></i><em class="sh-flash" aria-hidden="true"></em><span class="shn"></span></div><span class="hp-delta" aria-hidden="true" hidden></span></div>
        <div class="bar ui-bar xp" data-kind="xp" role="progressbar" aria-label="XP"><i></i><em class="xp-flash" aria-hidden="true"></em></div>
        <div class="items"></div>
      </div>
      <div class="tc"><div class="clock"></div><div class="stage"></div><div class="easy-badge" hidden>Easy mode</div></div>
      <div class="boss" hidden><div class="who"><span class="mark" hidden></span><div class="nm"></div></div><div class="bar ui-bar" data-kind="boss"><i></i><b></b></div><div class="bars" aria-hidden="true"></div></div>
      <div class="elite" hidden><div class="nm"></div><div class="bar ui-bar" data-kind="boss"><i></i></div></div>
      <canvas class="map"></canvas>
      <div class="hint"></div><div class="toast ui-toast" role="status"></div><div class="card" role="status"><i></i><b></b><span></span></div><div class="hurt"></div><div class="veil"></div><div class="debug" hidden></div>
      <div class="combo" hidden><b></b><span>combo</span><i></i></div>`;
    this._els = new Map();
    this.$ = (s) => {
      let el = this._els.get(s);
      if (!el) { el = this.el.querySelector(s); if (el) this._els.set(s, el); }
      return el;
    };
    this.map = this.$('.map');
    this.ctx = this.map.getContext('2d');
    this.room = undefined;
    this.cache = {};
    this.reduced = matchMedia('(prefers-reduced-motion: reduce)');
    this.hpNodes = Object.fromEntries(['player-health', 'moist', 'hp-fill', 'hp-trail', 'hp-edge-track', 'hp-edge', 'hp-glow', 'hp-flash', 'hp-delta'].map(k => [k, this.$('.' + k)]));
    this.hpLook = {
      hold: LOOK.num('hp-trail-hold', 200), drain: LOOK.num('hp-trail-drain', 400),
      recoil: LOOK.num('hp-recoil-time', 180), group: LOOK.num('hp-number-time', 650),
      heal: LOOK.num('hp-heal-time', 350), strength: LOOK.num('hp-recoil-max', 0.11),
    };
    // the motion tokens (content/look.css top block), for the animations started from here
    this.ui = { fast: LOOK.num('ui-fast', 120), mid: LOOK.num('ui-mid', 240), slow: LOOK.num('ui-slow', 480),
      settle: LOOK.vars['ui-ease-settle'] || 'ease-out', leave: LOOK.vars['ui-ease-leave'] || 'ease-in' };
    for (const [key, value] of Object.entries({
      'hp-trail-color': LOOK.color('hp-trail', '#ffc0a0'), 'hp-heal-color': LOOK.color('hp-heal', '#9dffd9'),
      'hp-critical-color': LOOK.color('hp-critical', '#ff7068'), 'hp-drain-color': LOOK.color('bleed', '#ff2a4a'), 'hp-drain-beat': LOOK.num('fangs-beat', 1) + 's', 'hp-drain': this.hpLook.drain + 'ms',
      'hp-breathe': LOOK.num('hp-breathe-time', 1400) + 'ms',
    })) this.el.style.setProperty('--' + key, value);
    this.resetHealth();
    // the minimap's colours: the kit's (look.css --ui-*), read once
    this.mapLook = { deep: LOOK.color('ui-deep', '#0b1622'), ink: LOOK.color('ui-ink', '#e8f4f8'), you: LOOK.color('ui-mint', '#a3f5d5'),
      treasure: LOOK.color('ui-gold', '#ffd46c'), elite: LOOK.color('ui-boss', '#ff6a55'), boss: LOOK.color('ui-boss', '#ff6a55'), exit: LOOK.color('ui-mint', '#a3f5d5'),
      blight: paler(LOOK.color('jungle-corrupt', '#ff1a0c'), 0.35), bounty: LOOK.color('bounty', '#ffd23a'), wanted: LOOK.color('wanted-color', '#4de0c8') };
    const pts = plan.flatMap(([, poly]) => poly);
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
    this.bounds = { x0: Math.min(...xs), x1: Math.max(...xs), z0: Math.min(...zs), z1: Math.max(...zs) };
  }

  mount(parent) {
    parent.appendChild(this.el);
    addEventListener('resize', () => this.fit());
    this.fit();
  }

  // The HUD grows and shrinks with the window: one scale (CSS zoom on the whole HUD) from the window
  // against a base size (content/look.css --hud-base-*), kept within --hud-scale-min/max. Phones and
  // small windows keep their own layout (the small-screen rules below and body.touch) at 1.
  fit() {
    const w = innerWidth, h = innerHeight;
    const small = document.body.classList.contains('touch') || h <= 520 || w <= 700;
    const s = small ? 1 : Math.min(LOOK.num('hud-scale-max', 1.75), Math.max(LOOK.num('hud-scale-min', 0.85),
      Math.min(w / LOOK.num('hud-base-width', 1600), h / LOOK.num('hud-base-height', 900))));
    this.scale = Math.round(s * 100) / 100;
    this.el.style.zoom = this.scale === 1 ? '' : String(this.scale);
    this.touch = document.body.classList.contains('touch');
    this.mapPx = 0;   // (the minimap's size is read again on the next draw)
    this.mapAt = undefined;
  }

  set(key, sel, fn) { // only touch the DOM when a value changes
    const v = fn();
    if (this.cache[key] === v) return;
    this.cache[key] = v;
    this.$(sel).innerHTML = v;
  }

  // kill combo: a big number that punches up on every kill, with a draining timer bar and heat tiers
  setCombo(n, frac, bonus) {
    const c = this.$('.combo');
    c.hidden = n < 3;
    if (n < 3) { this.cache.combo = 0; c.dataset.tier = '0'; return; }
    if (this.cache.combo !== n) {
      this.cache.combo = n;
      c.querySelector('b').textContent = `x${n}`;
      c.querySelector('span').textContent = bonus > 1.01 ? `combo · +${Math.round((bonus - 1) * 100)}% XP` : 'combo';
      c.dataset.tier = n >= 50 ? '3' : n >= 25 ? '2' : n >= 10 ? '1' : '0';
      c.classList.add('punch'); c.classList.toggle('again');   // a kill plays the twin animation, which starts it over without laying out the page
    }
    c.querySelector('i').style.transform = `scaleX(${frac})`;
  }

  // Bloody Fangs: Health seeping away (run.js drain)
  setDraining(on) { if (this.cache.draining !== on) { this.cache.draining = on; this.hpNodes['player-health'].classList.toggle('draining', on); } }
  // Snooze Button's colour drain on Low: 0..1
  setVeil(k) { k = Math.round(k * 50) / 50; if (this.cache.veil !== k) { this.cache.veil = k; this.$('.veil').style.opacity = String(k * 0.6); } }

  resetHealth() {
    clearTimeout(this.hpTrailTimer); clearTimeout(this.hpNumberTimer);
    for (const a of Object.values(this.hpAnimations || {})) a.cancel();
    this.hpAnimations = {}; this.hpGroup = null; this.hpTrailTimer = null; this.hpTrailFrac = 0; this.hpDamage = 0; this.hpLastKick = -Infinity; this.hpLastHeal = -Infinity;
    delete this.cache.hp; delete this.cache.hpMax;
    this.hpNodes['hp-delta'].hidden = true;
    this.hpNodes.moist.classList.remove('low'); this.hpNodes['player-health'].classList.remove('critical'); this.$('.hurt').classList.remove('on');
  }

  healthAnimate(key, node, frames, duration, easing = 'ease-out') {
    this.hpAnimations[key]?.cancel();
    if (juice.calm || this.reduced.matches) return;
    this.hpAnimations[key] = node.animate(frames, { duration, easing });
  }

  // a one-off glow: a pre-painted layer (its colour in --flash) fades out
  flash(key, node, color, duration) {
    node.style.setProperty('--flash', color);
    this.healthAnimate(key, node, [{ opacity: 1 }, { opacity: 0 }], duration);
  }

  healthNumber(amount, healing, now) {
    const node = this.hpNodes['hp-delta'], group = this.hpGroup;
    const fresh = !group || group.healing !== healing || now - group.at > this.hpLook.group;
    if (fresh) this.hpGroup = { healing, total: 0, at: now };
    this.hpGroup.total += amount; this.hpGroup.at = now;
    const total = this.hpGroup.total;
    node.hidden = false; node.classList.toggle('heal', healing);
    const text = (healing ? '+' : '−') + (total < 0.1 ? '<0.1' : total < 1 ? total.toFixed(1) : String(Math.round(total)));
    if (node.textContent !== text) node.textContent = text;
    if (fresh) this.healthAnimate('number', node, [{ opacity: 0.3, transform: 'translateY(5px)' }, { opacity: 1, transform: 'translateY(0)' }], this.hpLook.recoil);
    clearTimeout(this.hpNumberTimer);
    this.hpNumberTimer = setTimeout(() => { node.hidden = true; this.hpGroup = null; }, this.hpLook.group);
  }

  // seep: Health is seeping away (Bloody Fangs): a small loss is no hit, so no hurt flash, kick or number (the bar's draining beat shows it)
  setHealth(v, max, { heal = true, seep = false } = {}) {
    v = Math.max(0, Math.min(max, v));
    const N = this.hpNodes, frac = max > 0 ? v / max : 0, now = performance.now();
    const initial = this.cache.hp === undefined || max !== this.cache.hpMax;
    const previous = this.cache.hp, delta = initial ? 0 : v - previous;
    if (!initial && delta === 0) return;   // don't interrupt a healing transition on the next HUD frame
    if (initial) this.resetHealth();
    const seeping = seep && delta < 0 && delta > -0.1;
    if (seeping && this.hpTrailFrac > frac && !this.hpTrailTimer) { this.hpTrailFrac = frac; N['hp-trail'].style.transitionDuration = '0ms'; N['hp-trail'].style.transform = `scaleX(${frac})`; }
    if (delta < -0.01 && !seeping) {
      const h = this.$('.hurt');
      h.classList.add('on');
      requestAnimationFrame(() => requestAnimationFrame(() => h.classList.remove('on')));
    }
    if (delta < 0 && !seeping) {
      this.healthNumber(-delta, false, now); this.hpDamage -= delta;
      if (this.hpTrailFrac < previous / max) {
        this.hpTrailFrac = previous / max;
        N['hp-trail'].style.transitionDuration = '0ms'; N['hp-trail'].style.transform = `scaleX(${this.hpTrailFrac})`;
      }
      if (!this.hpTrailTimer) {
        this.hpTrailTimer = setTimeout(() => {
          N['hp-trail'].style.transitionDuration = this.hpLook.drain + 'ms';
          this.hpTrailFrac = this.cache.hp / this.cache.hpMax;
          N['hp-trail'].style.transform = `scaleX(${this.hpTrailFrac})`;
          this.hpTrailTimer = null;
        }, this.hpLook.hold);
      }
      if (now - this.hpLastKick >= this.hpLook.recoil) {
        // a hit squashes the bar flat and it settles back, no wobble (hostile: the settle curve)
        this.healthAnimate('kick', N['player-health'], [{ transform: `scaleY(${1 - this.hpLook.strength})` }, { transform: 'scaleY(1)' }], this.ui.fast, this.ui.settle);
        this.healthAnimate('edge', N['hp-edge'], [{ transform: 'translate(-50%, -50%) scale(1.5, .7)' }, { transform: 'translate(-50%, -50%) scale(1)' }], this.hpLook.recoil);
        this.hpDamage = 0; this.hpLastKick = now;
      }
    } else if (delta > 0 && heal) {
      this.hpDamage = 0;
      this.healthNumber(delta, true, now);
      if (!this.hpLastHeal || now - this.hpLastHeal > this.hpLook.heal) {
        this.flash('glow', N['hp-flash'], 'var(--hp-heal-color)', this.hpLook.heal);
        this.healthAnimate('edge', N['hp-edge'], [{ transform: 'translate(-50%, -50%) scale(1.6, .8)' }, { transform: 'translate(-50%, -50%) scale(1)' }], this.hpLook.heal);
        this.hpLastHeal = now;
      }
    }
    if (initial || (delta > 0 && heal)) {
      clearTimeout(this.hpTrailTimer); this.hpTrailTimer = null;
      this.hpTrailFrac = frac;
      N['hp-trail'].style.transitionDuration = '0ms'; N['hp-trail'].style.transform = `scaleX(${frac})`;
    }
    N['hp-fill'].style.transitionDuration = delta > 0 ? this.hpLook.recoil + 'ms' : '0ms';
    N['hp-fill'].style.transform = `scaleX(${frac})`;
    N['hp-edge-track'].style.transitionDuration = delta > 0 ? this.hpLook.recoil + 'ms' : '0ms';
    N['hp-edge-track'].style.transform = `translateX(${frac * 100}%)`; N['hp-edge'].hidden = frac <= 0;
    const low = v > 0 && frac < 0.3;
    if (low && !N.moist.classList.contains('low') && !initial) this.flash('glow', N['hp-flash'], 'var(--hp-critical-color)', this.hpLook.heal);
    N.moist.classList.toggle('low', low); N['player-health'].classList.toggle('critical', low);
    N['player-health'].setAttribute('aria-valuenow', String(v));
    N['player-health'].setAttribute('aria-valuemin', '0'); N['player-health'].setAttribute('aria-valuemax', String(max));
    this.cache.hp = v; this.cache.hpMax = max;
    this.set('hpText', '.hpn', () => `${Math.ceil(v)}`);
  }

  // The Shield bar (shield.js): hidden until the jelly has any Shield, then as long as
  // --shield-bar-base px plus --shield-bar-per px for every point of it. state is what just
  // happened: 'broken' (a shake and a red flash), 'charging' (a shimmer while it refills), 'full' (a glow)
  setShield({ hp, max, state, charging }) {
    const bar = this.shieldBar ||= this.$('.shield-bar');
    bar.hidden = !(max > 0);
    if (bar.hidden) return;
    if (this.cache.shMax !== max) {
      this.cache.shMax = max;
      bar.style.width = LOOK.num('shield-bar-base', 14) + LOOK.num('shield-bar-per', 3) * max + 'px';
      bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(Math.round(max)));
    }
    bar.querySelector('i').style.transform = `scaleX(${hp / max})`;
    bar.classList.toggle('charging', charging);
    bar.classList.toggle('empty', hp <= 0);
    bar.setAttribute('aria-valuenow', String(Math.ceil(hp)));
    this.set('shText', '.shn', () => `${Math.ceil(hp)}`);
    const glow = bar.querySelector('.sh-flash');
    if (state === 'broken') {
      this.healthAnimate('shield', bar, [{ transform: 'translateX(-3px)' }, { transform: 'translateX(3px)', offset: 0.3 }, { transform: 'translateX(0)' }], this.ui.mid, this.ui.settle);
      this.flash('shieldGlow', glow, 'var(--hp-critical-color)', this.ui.mid);
    }
    if (state === 'full') this.flash('shieldGlow', glow, 'var(--ui-ink)', this.ui.slow);
  }

  // At a level-up the XP bar empties quickly (the leave curve) and then fills to the new level's share.
  setXp(level, xp, need, purse) {
    const fill = this.xpFill ||= this.$('.xp i');
    this.xpFrac = Math.min(1, xp / need);
    const up = this.cache.lvl !== undefined && level > +this.cache.lvl;
    if (up && !(juice.calm || this.reduced.matches)) {
      fill.style.transition = `transform ${this.ui.fast}ms ${this.ui.leave}`; fill.style.transform = 'scaleX(0)'; this.xpShown = 0;
      clearTimeout(this.xpRefill);
      this.xpRefill = setTimeout(() => { this.xpRefill = null; fill.style.transition = ''; this.xpShown = this.xpFrac; fill.style.transform = `scaleX(${this.xpFrac})`; }, this.ui.fast);
    }
    if (!this.xpRefill && this.xpShown !== this.xpFrac) { this.xpShown = this.xpFrac; fill.style.transform = `scaleX(${this.xpFrac})`; }
    this.set('lvl', '.lvl', () => `${level}`);
    this.$('.lvl').title = `Level ${level} · ${xp} / ${need} XP`;
    const bar = this.$('.xp');
    bar.setAttribute('aria-valuemin', '0'); bar.setAttribute('aria-valuemax', String(need)); bar.setAttribute('aria-valuenow', String(xp));
  }

  resetXp() { this.xpAnimation?.cancel(); this.xpFlash?.cancel(); this.xpAnimation = this.xpFlash = null; }

  pulseXp(amount) {
    if (juice.calm || this.reduced.matches) { this.resetXp(); return; }
    if (this.xpAnimation?.playState === 'running') return;
    const duration = LOOK.num('xp-bar-time', 180);
    this.xpAnimation = this.$('.xp').animate([{ transform: `scaleY(${LOOK.num('xp-bar-pulse', 1.35)})` }, { transform: 'scaleY(1)' }], { duration, easing: 'ease-out' });
    this.xpFlash = this.$('.xp-flash').animate([{ opacity: amount >= 5 ? 0.8 : 0.4 }, { opacity: 0 }], { duration, easing: 'ease-out' });   // it brightens: a light layer fades
  }

  // A Treasure new to the row pops in; one taken again bumps its count (not the first fill of a row)
  setItems(items) {
    const before = this.cache.items;
    this.set('items', '.items', () => items.map((t) => `<span class="${rewardFrame(t)}" data-id="${t.id}" title="${t.name}: ${t.text}"><b>${art(t.evolution ? 'evolutions' : 'treasures', t.id, t.icon, true)}${t.count > 1 ? `<sub>${t.count}</sub>` : ''}</b></span>`).join(''));
    if (this.cache.items === before) return;
    this.cd = {};     // new spans: draw every face again
    const was = this.itemCounts, now = this.itemCounts = {};
    for (const el of this.$('.items').children) {
      const id = el.dataset.id, sub = el.querySelector('sub'), n = sub ? parseInt(sub.textContent.replace(/\D/g, ''), 10) || 1 : 1;
      now[id] = n;
      if (!was) continue;
      if (!(id in was)) el.classList.add('pop');
      else if (n > was[id]) { sub?.classList.add('bump'); el.classList.add('up'); }
    }
  }

  // cds: Run.cooldowns() — for each timed item, the share of its wait still to go, and whether a
  // once-only effect is spent. Only touches a span when what it shows changes.
  setCooldowns(cds) {
    const was = (this.cd ||= {});
    for (const el of this.$('.items').children) {
      const id = el.dataset.id, c = cds[id], prev = was[id];
      const left = c ? Math.round(c.left * 50) / 50 : -1, spent = !!c?.spent;
      if (prev && prev.left === left && prev.spent === spent) continue;
      el.classList.toggle('timed', !!c);
      el.classList.toggle('wait', left > 0 && !spent);
      el.classList.toggle('spent', spent);
      el.style.setProperty('--cd', c ? String(left) : '0');
      // Pulse when it fires without forcing layout to restart the arrival animation.
      if (prev && prev.left >= 0 && prev.left < 0.15 && left > 0.85 && !spent && !juice.calm && !this.reduced.matches) {
        el.animate({ transform: ['scale(1)', 'scale(1.13)', 'scale(1)'] }, { duration: this.ui.mid, easing: this.ui.settle });
      }
      was[id] = { left, spent };
    }
  }

  setClock(text, dry) {
    this.set('clock', '.clock', () => text);
    this.$('.clock').classList.toggle('dry', dry);
  }
  setEasy(on) { this.$('.easy-badge').hidden = !on; }
  setStage(text) { this.set('stage', '.stage', () => text); }

  // shielded: the bar turns purple and says so (the Vacuum's lanternflies); exposed: it turns gold and
  // says so (the Encore bowing: hits do more); tag: a word after the name (the Encore's solo, bow, duet);
  // banked: a share of Health held back at a gate, waiting to land, shown as a gold run eating into the fill from its end
  setBoss(name, frac, shielded = false, shieldText = 'SHIELDED', exposed = false, tag = null, banked = 0) {
    const b = this.$('.boss');
    b.hidden = name == null;
    if (name == null) return;
    b.classList.toggle('shield', shielded);
    b.classList.toggle('exposed', !shielded && !!exposed);
    this.set('bossName', '.boss .nm', () => (shielded ? `${name.toUpperCase()} · ${shieldText}` : tag ? `${name.toUpperCase()} · ${tag}` : name.toUpperCase()));
    this.$('.boss i').style.transform = `scaleX(${Math.max(0, frac)})`;
    const bk = Math.min(Math.max(0, banked), Math.max(0, frac));
    this.$('.boss .bar > b').style.transform = `translateX(${(Math.max(0, frac) - bk) * 100}%) scaleX(${bk})`;
  }

  // a Boss with a Health bar for each of its parts: `bars` [which, of how many], a mark for each under the bar; `cells`: its bar in so many pieces, a hit each (0: whole)
  setBars(bars, cells = 0) {
    this.set('bossBars', '.boss .bars', () => (bars ? Array.from({ length: bars[1] }, (_, i) => `<i class="${i + 1 < bars[0] ? 'gone' : i + 1 === bars[0] ? 'now' : ''}"></i>`).join('') : ''));
    const b = this.$('.boss .bar'); b.classList.toggle('cells', cells > 0); b.style.setProperty('--cells', cells || 1);
  }

  // the elite you're fighting (null: none)
  setElite(name, frac) {
    const b = this.$('.elite');
    b.hidden = name == null;
    if (name == null) return;
    this.set('eliteName', '.elite .nm', () => `${icon('star')} ${name.toUpperCase()}`);
    this.$('.elite i').style.transform = `scaleX(${Math.max(0, frac)})`;
  }

  hint(html) {
    const h = this.$('.hint');
    if (html) this.set('hint', '.hint', () => html);
    h.classList.toggle('on', !!html);
  }

  // kind 'stamp': big and gold, stamped in (a boss cleared)
  toast(text, ms = 1800, kind = '', treasures = []) {
    const t = this.$('.toast');
    t.textContent = text;
    const prefix = kind === 'clock' ? icon('clock') : treasures.map((item) => art('treasures', item.id, '', true)).join('');
    if (prefix) t.insertAdjacentHTML('afterbegin', prefix + ' ');
    t.classList.remove('on');
    t.classList.toggle('stamp', kind === 'stamp');
    void t.offsetWidth;   // restart the stamp's animation
    t.classList.add('on');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.remove('on'), ms);
  }

  // One quiet line low on the screen, over a scene; `ms`: it comes and goes by itself in that long, after `wait` (else whoever asked shows and removes it)
  tells(text, ms = 0, wait = 0) {
    document.querySelector('.farewell')?.remove();
    if (!text) return null;
    const e = document.createElement('div');
    e.className = 'farewell'; e.setAttribute('role', 'status'); e.textContent = text;
    document.body.appendChild(e);
    if (ms) e.animate([{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 1, offset: 0.8 }, { opacity: 0 }], { duration: ms, delay: wait }).onfinish = () => e.remove();
    return e;
  }

  untoast() { clearTimeout(this._toastT); this.$('.toast').classList.remove('on'); }

  // A title card: a big heading and a line under it, in and out over `ms`; `marquee`: a banner callout over the heading
  card(title, sub = '', ms = 2400, marquee = null) {
    const c = this.$('.card');
    c.querySelector('b').textContent = title; c.querySelector('span').textContent = sub; c.querySelector('i').textContent = marquee || '';
    for (const el of c.children) el.hidden = !el.textContent;
    c.classList.remove('on'); void c.offsetWidth; c.classList.add('on');
    clearTimeout(this._cardT);
    this._cardT = setTimeout(() => c.classList.remove('on'), ms);
  }

  // A level-up lands (run.levelUp): the badge pops, and a gold ring leaves the jelly at (x, y) on screen
  levelDing(x, y) {
    if (juice.calm || this.reduced.matches) return;
    const lvl = this.$('.lvl');
    lvl.classList.remove('ding'); void lvl.offsetWidth; lvl.classList.add('ding');
    const ring = document.createElement('div');
    ring.className = 'jf-ding-ring';
    ring.style.left = `${x}px`; ring.style.top = `${y}px`;
    document.body.appendChild(ring);
    ring.addEventListener('animationend', () => ring.remove());
    setTimeout(() => ring.remove(), 900);   // (animationend never fires on a hidden tab)
  }

  setDebug(text) {
    const d = this.$('.debug');
    d.hidden = !text;
    if (text) d.textContent = text;
  }

  // the minimap on or off (a player's first run hides it until the first Treasure: first-run.js)
  showMap(on) { if (this.map.hidden === !on) return; this.map.hidden = !on; this.mapAt = undefined; }

  // Is the minimap due a redraw? It repaints at --map-fps (a canvas up to 855 px square is a lot to clear
  // and fill every frame), at once when what it marks changes, and when it was just shown. Reading the
  // clock here, not in update(), keeps the draw itself plain.
  mapDue(markers) {
    const now = performance.now(), last = this.mapMarks || (this.mapMarks = []);
    let changed = last.length !== markers.length || this.mapAt === undefined;
    for (let i = 0; !changed && i < markers.length; i++) {
      const a = last[i], b = markers[i];
      changed = a.kind !== b.kind || a.x !== b.x || a.y !== b.y || a.z !== b.z;
    }
    let fps = LOOK.num('map-fps', 15);
    for (const m of markers) if (m.u >= 0) { fps = Math.max(fps, LOOK.num('map-breath-fps', 30)); break; }   // a breathing Treasure mark needs smoother frames
    if (!changed && now - this.mapAt < 1000 / Math.max(1, fps)) return false;
    this.mapAt = now;
    if (changed) { last.length = markers.length; for (let i = 0; i < markers.length; i++) { const m = markers[i]; const a = last[i] || (last[i] = {}); a.kind = m.kind; a.x = m.x; a.y = m.y; a.z = m.z; } }
    return true;
  }

  // The minimap: a glass disc centred on you and turned so up is where the camera looks (the way
  // "forward" moves you). The rooms are outlines; marks only for what's worth going to, each its own
  // shape so colour isn't the only clue: a chest (gold square), an Elite (hot diamond), the boss (a big
  // hot dot), the way out (a mint door). One past the edge waits on the rim, pointing the way, with a
  // small arrow when it's well above or below you. You are a mint arrow. A bug a Treasure or jelly needs killed has its
  // own mark: a gold target ring (Chore List) or a teal compass star (Wanted).
  // markers: [{ kind: 'treasure' | 'blight' | 'elite' | 'boss' | 'exit' | 'bounty' | 'wanted', x, y, z, color? }]
  update(pos, facing, cameraYaw, markers = []) {
    if (this.map.hidden) return;
    if (!this.mapDue(markers)) return;
    const c = this.map, g = this.ctx, C = this.mapLook;
    const dpr = Math.min(LOOK.num('map-max-dpr', 2), devicePixelRatio || 1);
    if (this.touch !== document.body.classList.contains('touch')) this.fit();   // (a touch device is only known after the HUD mounts)
    const css = (this.mapPx ||= c.clientWidth || 285) * (this.scale || 1);   // drawn at its zoomed size, so it stays sharp
    const W = Math.round(css * dpr);
    if (c.width !== W) { c.width = c.height = W; this.mapCone = null; this.planPath = null; }
    const b = this.bounds, R = W / 2, TAU = Math.PI * 2;
    // the whole room fits across the map; centred on you, the far side of it can run off the edge
    const s = W / Math.max(b.x1 - b.x0, b.z1 - b.z0);
    const X = (x) => (x - b.x0) * s, Z = (z) => (z - b.z0) * s;
    const u = W / 190;                                    // scale for sizes, so small maps stay readable
    // turn so the camera's forward, (-sin yaw, -cos yaw) on the floor, points up
    const turn = -Math.PI / 2 - Math.atan2(-Math.cos(cameraYaw), -Math.sin(cameraYaw));
    const cs = Math.cos(turn), sn = Math.sin(turn), px = X(pos.x), pz = Z(pos.z);
    const out = this._pt || (this._pt = { x: 0, y: 0, d: 0 });
    const toMap = (x, z) => { const dx = X(x) - px, dz = Z(z) - pz; out.x = R + dx * cs - dz * sn; out.y = R + dx * sn + dz * cs; out.d = Math.hypot(dx, dz); return out; };
    if (!this.planPath) {
      const path = new Path2D(), floor = new Path2D(), walls = new Path2D(), jambs = new Path2D(), e = 1.5 * u;
      for (const [, poly] of this.plan) { poly.forEach(([x, z], k) => (k ? path.lineTo(X(x), Z(z)) : path.moveTo(X(x), Z(z)))); path.closePath(); }
      // a doorway: its floor across the wall joins the rooms, their outlines open there, and a jamb closes each side
      floor.addPath(path);
      walls.rect(-W * 10, -W * 10, W * 20, W * 20);
      for (const [x0, z0, x1, z1] of this.doorways) {
        const a = X(x0), b = Z(z0), w = X(x1) - a, h = Z(z1) - b, across = w < h;   // the short side crosses the wall
        floor.rect(a, b, w, h);
        if (across) { walls.rect(a - e, b, w + 2 * e, h); jambs.moveTo(a, b); jambs.lineTo(a + w, b); jambs.moveTo(a, b + h); jambs.lineTo(a + w, b + h); }
        else { walls.rect(a, b - e, w, h + 2 * e); jambs.moveTo(a, b); jambs.lineTo(a, b + h); jambs.moveTo(a + w, b); jambs.lineTo(a + w, b + h); }
      }
      this.planPath = path; this.planFloor = floor; this.planWalls = walls; this.planJambs = jambs;
    }

    // the glass: dark water, the rooms' outlines on it, a light rim and a sheen across the top
    g.clearRect(0, 0, W, W);
    g.save();
    g.beginPath(); g.arc(R, R, R - u, 0, TAU);
    g.globalAlpha = 0.62; g.fillStyle = C.deep; g.fill();
    g.clip();
    g.translate(R, R); g.rotate(turn); g.translate(-px, -pz);
    g.globalAlpha = 0.1; g.fillStyle = C.ink; g.fill(this.planFloor);
    g.globalAlpha = 0.75; g.lineWidth = 1.5 * u; g.lineJoin = 'round'; g.lineCap = 'square'; g.strokeStyle = C.ink; g.stroke(this.planJambs);
    g.clip(this.planWalls, 'evenodd'); g.stroke(this.planPath);   // (everywhere but the doorways)
    g.restore();
    g.strokeStyle = C.ink;
    g.globalAlpha = 0.6; g.lineWidth = 2 * u; g.beginPath(); g.arc(R, R, R - 2 * u, 0, TAU); g.stroke();
    g.globalAlpha = 0.2; g.lineWidth = 3 * u; g.lineCap = 'round'; g.beginPath(); g.arc(R, R, R - 6 * u, -0.9 * Math.PI, -0.62 * Math.PI); g.stroke();
    g.globalAlpha = 1;

    // the marks, outlined in the water's colour so they read over a wall
    const still = juice.calm || this.reduced.matches;
    const pulse = still ? 0.3 : 0.25 + 0.2 * Math.sin(performance.now() / 250), rim = R - 9 * u;
    g.lineWidth = 1.5 * u; g.lineJoin = 'round'; g.strokeStyle = C.deep;
    for (const m of markers) {
      const kind = MARK_SIZE[m.kind] ? m.kind : 'treasure', color = m.color || C[kind];
      const p = toMap(m.x, m.z);
      if (p.d > rim) { p.x = R + (p.x - R) * rim / p.d; p.y = R + (p.y - R) * rim / p.d; }
      const x = p.x, y = p.y; let r = MARK_SIZE[kind] * u * (kind === 'treasure' ? LOOK.num('map-treasure-scale', 1.33) : 1);
      g.fillStyle = color;
      let grow = 1;
      if (kind === 'treasure' && m.u >= 0) {   // a Treasure that will fade: it breathes, faster as its time runs out, with a ring spreading from it each breath
        const ease = still ? 0.5 : 0.5 - 0.5 * Math.cos(performance.now() / 1000 * LOOK.num('map-breath-rate', 0.5) * TAU);   // one steady slow breath, 0..1 and back (a fixed rate: a rate that moves with u makes the phase jump)
        grow = 1 + LOOK.num('map-breath-size', 0.2) * ease;
        r *= LOOK.num('map-breath-mark', 1.3);
        g.globalAlpha = Math.min(0.9, (0.3 + 0.35 * ease) * (1 + m.u * 0.5)); g.beginPath(); g.arc(x, y, r * 2.6 * grow, 0, TAU); g.fill();
        g.globalAlpha = 1;
      }
      else if (kind !== 'elite') { g.globalAlpha = pulse; g.beginPath(); g.arc(x, y, r * 2.2, 0, TAU); g.fill(); g.globalAlpha = 1; }   // a soft glow: worth going to
      r *= grow;
      g.beginPath();
      if (kind === 'treasure') g.roundRect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6, r * 0.35);
      else if (kind === 'elite') { g.moveTo(x, y - r); g.lineTo(x + r, y); g.lineTo(x, y + r); g.lineTo(x - r, y); g.closePath(); }
      else if (kind === 'exit') g.roundRect(x - r * 0.6, y - r, r * 1.2, r * 2, [r * 0.6, r * 0.6, r * 0.15, r * 0.15]);
      else if (kind === 'bounty') { g.arc(x, y, r, 0, TAU); g.moveTo(x + r * 0.32, y); g.arc(x, y, r * 0.32, 0, TAU, true); }   // a target: a ring round a hole
      else if (kind === 'wanted') { for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 - Math.PI / 2, d = k % 2 ? r * 0.5 : r * 1.15; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); }   // a four-point compass star
      else if (kind === 'blight') { for (let k = 0; k < 14; k++) { const a = k * Math.PI / 7 - Math.PI / 2, d = k % 2 ? r * 0.62 : r * 1.2; g[k ? 'lineTo' : 'moveTo'](x + Math.cos(a) * d, y + Math.sin(a) * d); } g.closePath(); }   // thorns, round a gold dot: a Treasure the corruption has grown over
      else g.arc(x, y, r, 0, TAU);
      g.fill(); g.stroke();
      if (kind === 'blight') { g.fillStyle = C.treasure; g.beginPath(); g.arc(x, y, r * 0.42, 0, TAU); g.fill(); g.stroke(); }
      const dy = m.y - pos.y;
      if (Math.abs(dy) > 0.15) {   // well above (pointing up) or below you
        const a = dy > 0 ? -1 : 1, ty = y - r - 5 * u;
        g.beginPath(); g.moveTo(x, ty + a * 3 * u); g.lineTo(x + 3.2 * u, ty - a * 2 * u); g.lineTo(x - 3.2 * u, ty - a * 2 * u); g.closePath();
        g.fillStyle = C.ink; g.fill(); g.stroke();
      }
    }

    // you: a soft view cone (always up: it's where the camera looks) and an arrow for the way the jelly faces
    if (!this.mapCone) {
      this.mapCone = g.createRadialGradient(R, R, 0, R, R, 34 * u);
      this.mapCone.addColorStop(0, C.you + '50'); this.mapCone.addColorStop(1, C.you + '00');
    }
    g.fillStyle = this.mapCone;
    g.beginPath(); g.moveTo(R, R); g.arc(R, R, 34 * u, -Math.PI / 2 - 0.5, -Math.PI / 2 + 0.5); g.closePath(); g.fill();
    g.save();
    g.translate(R, R);
    g.rotate(turn + Math.atan2(Math.cos(facing), Math.sin(facing)));
    g.beginPath();
    g.moveTo(9 * u, 0); g.lineTo(-5.5 * u, -6 * u); g.lineTo(-2 * u, 0); g.lineTo(-5.5 * u, 6 * u); g.closePath();
    g.fillStyle = C.you; g.fill();
    g.lineWidth = 1.5 * u; g.strokeStyle = C.deep; g.stroke();
    g.restore();
    this.mapTurn = turn;
  }

}

// a mark's size on the minimap (x the map's scale): a chest, an Elite, the boss, the way out, a Chore List target, a Wanted bug
const paler = (hex, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + 255 * k).toString(16).padStart(2, '0')).join('');   // (a land's corruption, light enough to read on the map's dark glass)
const MARK_SIZE = { treasure: 3.6, blight: 7.4, elite: 5, boss: 5.5, exit: 5, bounty: 5, wanted: 5.8 };

function inPoly(x, z, P) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
  }
  return c;
}
export { inPoly };
