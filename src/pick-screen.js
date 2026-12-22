// The jelly type pick screen (docs/jelly-types/spec-pick-screen.md): a two-column Spotlight + 2D
// Roster Grid for content/jellies.kdl. Left: the selected jelly's Spotlight (name, Favorite star,
// live 3D attack preview, six stat bars, diff chips, one line on the attack, and Play or unlock
// progress). Right: a scrollable 2D grid starting with a Random (?) roulette tile, then Favorites,
// remaining unlocked jellies, and locked jellies dimmed at the end.
//
// Each roster tile draws its element's shader over the jelly's shared still picture (pick-auras/), up to
// --pick-aura-fps a second; the shader bends that picture a little (bob, breath, sway) so no jelly is frozen. The Spotlight's live 3D
// attack preview (attack-preview.js) runs when settled and unlocked, and its animated element aura
// fills in while loading, on locked jellies, or when live preview is off. Reduce effects (juice.calm)
// keeps still/frozen frames and instant selection. Nothing here starts a run: Play calls onPlay(id).
import { CONTENT } from './content.js';
import { LOOK } from './look.js';
import { sfx, wantPacks } from './sfx.js';
import { esc } from './leaderboard.js';
import { art, icon } from './icons.js';
import { DeepEndSheet, DEEP_INTRO_KEY, deepExplainer, deepShown, trident } from './deep-end.js';
import { TeachCard } from './teach-card.js';
import { bestTrident, chosenSet, depthOf, depthRecords, TRIDENT_NAMES } from './depth.js';
import { TYPE_PICK, BAR_NAMES, BAR_SEGMENTS, barSegments, favJellies, lockProgress, markSeen, newJellies, openTypes, toggleFavJelly, typeBars, typeDetails, typeLock, typeShown } from './jelly-types.js';

const VIEWS = 8;   // views of the jelly that make one full turn: the portrait fades from one to the next
const PACK_REST = 250;   // ms the Spotlight rests on a type before its sound pack is asked for (browsing past a type fetches nothing)
const shortName = (name) => name.replace(/\s+Jelly$/i, '');

const CSS = `
#type-pick { position: fixed; inset: 0; z-index: 15; display: flex; flex-direction: column; overflow: hidden; overscroll-behavior: none; box-sizing: border-box;
  --accent: var(--ui-mint);
  padding: max(var(--ui-space-3), env(safe-area-inset-top, 0px)) max(var(--ui-space-4), env(safe-area-inset-right, 0px)) max(var(--ui-space-3), env(safe-area-inset-bottom, 0px)) max(var(--ui-space-4), env(safe-area-inset-left, 0px));
  background: radial-gradient(85% 75% at 24% 48%, color-mix(in srgb, var(--accent) 16%, transparent) 0%, transparent 65%),
    radial-gradient(120% 90% at 50% 0%, var(--menu-water-shallow) 0%, var(--menu-water-deep) 62%, var(--ui-deep) 100%);
  color: var(--ui-ink); font: 400 var(--ui-size-body)/1.4 var(--ui-font-text); }
#type-pick[hidden] { display: none; }
#type-pick header { flex: none; width: min(1480px, 100%); margin: 0 auto var(--ui-space-2); box-sizing: border-box; }
#type-pick .tp-headline { display: flex; align-items: center; gap: var(--ui-space-3); min-width: 0; }
#type-pick .tp-count { flex: none; font: 600 var(--ui-size-label)/1.2 var(--ui-font-text); color: var(--ui-ink-dim); white-space: nowrap; }
#type-pick .tp-main { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, 1.15fr); gap: var(--ui-space-4); width: min(1480px, 100%); margin: 0 auto; align-items: center; }
/* --- Spotlight (left column): beveled art-glass specimen showcase --- */
#type-pick .tp-spot {
  display: flex; flex-direction: column; align-self: center; max-height: 100%; box-sizing: border-box; min-height: 0; gap: var(--ui-space-3); padding: var(--ui-space-4);
  border: 2px solid color-mix(in srgb, var(--accent) 70%, transparent); border-radius: var(--ui-radius-m);
  background: url("./assets/ui/caustic-wash.webp") 0 0 / 220px repeat, linear-gradient(168deg, var(--ui-panel-raised), var(--ui-panel));
  border-image: url("./assets/ui/panel-glass.webp") 46 fill / 16px stretch;
  box-shadow: inset 0 1px 0 var(--ui-glass-spec), 0 16px 46px var(--ui-shade), 0 0 0 1px color-mix(in srgb, var(--accent) 45%, transparent), inset 0 0 42px color-mix(in srgb, var(--accent) 18%, transparent);
  touch-action: pan-y; user-select: none; -webkit-user-select: none;
}
#type-pick .tp-spot-head { display: flex; align-items: center; justify-content: space-between; gap: var(--ui-space-2); flex: none; }
#type-pick .tp-name { margin: 0; color: var(--accent); min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-shadow: 0 2px 10px var(--ui-shade); }
#type-pick .tp-fav { flex: none; color: var(--ui-ink-dim); }
#type-pick .tp-fav[aria-pressed="true"] { color: var(--ui-gold); border-color: color-mix(in srgb, var(--ui-gold) 65%, transparent); background: color-mix(in srgb, var(--ui-gold) 14%, var(--ui-glass)); }
#type-pick .tp-fav[aria-pressed="true"] .ui-icon { fill: currentColor; }
#type-pick .tp-body { flex: 1; min-height: 0; display: flex; align-items: center; gap: var(--ui-space-4); }
#type-pick .tp-art { --art: clamp(160px, min(24vw, 38vh), 320px); position: relative; flex: none; width: var(--art); height: var(--art);
  border-radius: var(--ui-radius-m); overflow: hidden; border: 2px solid color-mix(in srgb, var(--accent) 62%, var(--ui-glass-rim)); background: var(--ui-deep);
  box-shadow: inset 0 0 18px var(--ui-shade), 0 0 22px -6px color-mix(in srgb, var(--accent) 55%, transparent); }
/* a locked jelly is a black "?" card (typeShown): no portrait, bars, chips or text, only its goal */
#type-pick .tp-mark { display: none; position: absolute; inset: 0; place-items: center; color: var(--mark, #fff); font: 800 clamp(40px, 12vw, 120px)/1 var(--ui-font-display, var(--ui-font-text)); text-shadow: 0 0 22px color-mix(in srgb, var(--mark, #fff) 60%, transparent); pointer-events: none; }
#type-pick .tp-tile .tp-mark { font-size: 44px; }
#type-pick .tp-tile.locked .tp-mark, #type-pick .tp-spot.locked .tp-art .tp-mark { display: grid; }
#type-pick .tp-tile.locked .tp-thumb, #type-pick .tp-spot.locked .tp-art { background: #050709; }
#type-pick .tp-tile.locked img, #type-pick .tp-tile.locked canvas, #type-pick .tp-spot.locked .tp-art img, #type-pick .tp-spot.locked .tp-art canvas { display: none; }
#type-pick .tp-spot.locked .tp-bars, #type-pick .tp-spot.locked .tp-panel .tp-diff, #type-pick .tp-spot.locked .tp-about, #type-pick .tp-spot.locked .tp-fav { display: none; }
#type-pick .tp-art img, #type-pick .tp-thumb img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; -webkit-user-drag: none; }
#type-pick .tp-art img[hidden], #type-pick .tp-thumb img[hidden] { display: none; }
#type-pick .tp-art canvas, #type-pick .tp-thumb canvas { position: absolute; inset: 0; width: 100%; height: 100%; pointer-events: none; }
#type-pick .tp-art canvas[hidden] { display: none; }
#type-pick .tp-bars { flex: 1; min-width: 0; display: grid; gap: var(--ui-space-2); }
#type-pick .tp-bar { display: grid; grid-template-columns: 92px 1fr; align-items: center; gap: var(--ui-space-2); font: 600 var(--ui-size-label)/1.2 var(--ui-font-text); color: var(--ui-ink-dim); white-space: nowrap; }
#type-pick .tp-track { display: grid; grid-template-columns: repeat(${BAR_SEGMENTS}, 1fr); gap: 3px; height: 14px; }
#type-pick .tp-seg { border-radius: 4px; background: var(--ui-shade); border: 1px solid #ffffff16; }
#type-pick .tp-seg.on { background: linear-gradient(180deg, #d8fff7, var(--ui-mint) 55%, #2bb8a8); border-color: #ffffff55; box-shadow: 0 0 8px -2px var(--ui-mint); }
#type-pick .tp-panel { flex: none; display: flex; flex-direction: column; gap: var(--ui-space-2); }
#type-pick .tp-diff { display: flex; flex-wrap: wrap; gap: var(--ui-space-2); margin: 0; padding: 0; list-style: none; }
#type-pick .tp-diff:empty { display: none; }
#type-pick .tp-about { margin: 0; }
#type-pick .tp-play { display: flex; width: 100%; }
/* the Deep End chip (deep-end.js): its Depth and the icons of the Pressures on */
#type-pick .tp-go { display: flex; gap: var(--ui-space-2); }
#type-pick .tp-go .tp-play { flex: 1; width: auto; }
#type-pick .tp-deep { display: flex; flex: 0 1 auto; max-width: 50%; min-width: 0; gap: var(--ui-space-2); color: var(--ui-ink); white-space: nowrap; }
#type-pick .tp-deep .ui-icon { color: var(--trident-gold); }
#type-pick .tp-deep-on { margin-left: auto; letter-spacing: 1px; font-size: .9em; white-space: nowrap; overflow: hidden; }
#type-pick .tp-deep[hidden] { display: none; }
/* Play squeezes just before the run starts (confirm()); the start waits --pick-squeeze for it */
#type-pick .tp-play.tp-squeeze { animation: tp-squeeze calc(var(--pick-squeeze) * 1s) var(--ui-ease-settle) both; }
@keyframes tp-squeeze { to { transform: scale(.94, .88); } }
#type-pick .tp-goal { display: flex; align-items: center; justify-content: center; min-height: var(--ui-target); margin: 0; padding: 0 var(--ui-space-3); border: 1px dashed var(--ui-line); border-radius: var(--ui-radius-pill); color: var(--ui-ink-dim);
  background: linear-gradient(90deg, color-mix(in srgb, var(--mark, #fff) 30%, transparent) var(--p, 0%), transparent var(--p, 0%)); font-weight: 600; text-align: center; }
#type-pick .tp-play[hidden], #type-pick .tp-goal[hidden], #type-pick .tp-back[hidden] { display: none; }
/* --- Roster Grid (right column) --- */
#type-pick .tp-roster { max-height: 100%; min-height: 0; overflow-y: auto; overflow-x: hidden; overscroll-behavior: contain; padding: 8px; -webkit-overflow-scrolling: touch; }
#type-pick .tp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(124px, 1fr)); gap: var(--ui-space-3); align-content: start; }
#type-pick .tp-tile { position: relative; overflow: hidden; display: flex; flex-direction: column; align-items: center; gap: 6px; box-sizing: border-box; padding: 7px;
  min-width: var(--ui-target); min-height: var(--ui-target); border: 2px solid var(--ui-glass-rim); border-radius: var(--ui-radius-m);
  background: radial-gradient(100% 65% at 50% 0%, var(--ui-glass-caustic), transparent 65%), var(--ui-panel); color: var(--ui-ink);
  box-shadow: inset 0 1px 0 var(--ui-glass-spec), 0 6px 16px var(--ui-shade);
  font: 600 var(--ui-size-label)/1.2 var(--ui-font-text); cursor: pointer; touch-action: manipulation;
  transition: transform var(--ui-fast) var(--ui-ease-arrive), opacity var(--ui-fast) var(--ui-ease-settle), border-color var(--ui-fast), background-color var(--ui-fast); }
#type-pick .tp-tile:active { transform: translateY(2px) scale(1.03, .92); }
@media (hover: hover) {
  #type-pick .tp-grid:has(.tp-tile:hover) .tp-tile:not(:hover) { opacity: .82; }
  #type-pick .tp-tile:hover { transform: translateY(-3px) scale(1.03); border-color: var(--ui-mint); }
}
body.calm #type-pick .tp-tile { transition-property: opacity, border-color, background-color; }
body.calm #type-pick .tp-tile:hover, body.calm #type-pick .tp-tile:active { transform: none; }
#type-pick .tp-tile:focus-visible { outline: 2px solid var(--ui-mint); outline-offset: 2px; }
#type-pick .tp-tile.on { border-color: var(--tile-accent, var(--ui-mint)); background: color-mix(in srgb, var(--tile-accent, var(--ui-mint)) 16%, var(--ui-panel));
  box-shadow: 0 0 0 1px var(--tile-accent, var(--ui-mint)), 0 6px 18px color-mix(in srgb, var(--tile-accent, var(--ui-mint)) 28%, transparent); }
#type-pick .tp-tile.rolling { border-color: var(--ui-gold); box-shadow: 0 0 0 2px var(--ui-gold), 0 0 18px color-mix(in srgb, var(--ui-gold) 45%, transparent); transform: scale(1.04); }
#type-pick .tp-tile.locked { opacity: .9; }
/* a type that has won a Trident wears its best Trident's metal as its border, on its tile and in the Spotlight */
#type-pick .tp-tile.tri:not(.rolling) { border-color: var(--tri); }
#type-pick .tp-tile.tri:not(.on, .rolling) { box-shadow: inset 0 1px 0 var(--ui-glass-spec), 0 0 10px -2px color-mix(in srgb, var(--tri) 55%, transparent), 0 6px 16px var(--ui-shade); }
#type-pick .tp-spot.tri { box-shadow: inset 0 1px 0 var(--ui-glass-spec), 0 16px 46px var(--ui-shade), 0 0 0 2px var(--tri), 0 0 18px -2px color-mix(in srgb, var(--tri) 60%, transparent), inset 0 0 42px color-mix(in srgb, var(--accent) 18%, transparent); }
#type-pick .tp-thumb { position: relative; width: 100%; aspect-ratio: 1; border-radius: var(--ui-radius-s); overflow: hidden; background: var(--ui-deep); }
#type-pick .tp-tile-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#type-pick .tp-pip { position: absolute; z-index: 2; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--ui-scrim); pointer-events: none; }
#type-pick .tp-pip .ui-icon { width: 13px; height: 13px; }
#type-pick .tp-pip-fav { top: 4px; right: 4px; color: var(--ui-gold); }
#type-pick .tp-pip-fav .ui-icon { fill: currentColor; }
#type-pick .tp-pip-lock { bottom: 4px; right: 4px; color: var(--ui-ink); }
/* the best Trident this type has won (deep-end.js trident: the same drawing and metal everywhere) */
#type-pick .tp-pip-tri { bottom: 4px; left: 4px; width: 30px; height: 30px; }
#type-pick .tp-pip-tri .de-tri { width: 22px; height: 22px; }
/* the Spotlight's best Depth beside the name, with that Trident */
#type-pick .tp-best { display: flex; align-items: center; gap: 4px; flex: none; margin-left: auto; font: 600 var(--ui-size-label)/1 var(--ui-font-text); color: var(--ui-ink-dim); white-space: nowrap; }
#type-pick .tp-best .de-tri { width: 24px; height: 24px; }
#type-pick .tp-best b { color: var(--ui-ink); font-weight: 600; }
#type-pick .tp-best[hidden] { display: none; }
#type-pick .tp-pip[hidden] { display: none; }
#type-pick .tp-pip-new { top: 4px; left: 4px; width: auto; height: 20px; padding: 0 7px; border-radius: var(--ui-radius-pill); background: var(--ui-mint); color: #04201c; font: 800 12px/20px var(--ui-font-text); letter-spacing: .06em; text-transform: uppercase; }
#type-pick .tp-random .tp-thumb { display: grid; place-items: center; background: radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--ui-gold) 26%, transparent), var(--ui-deep) 74%); color: var(--ui-gold); }
#type-pick .tp-random .tp-thumb .ui-icon { width: 34%; height: 34%; min-width: 24px; min-height: 24px; }
#type-pick .tp-random { border-color: color-mix(in srgb, var(--ui-gold) 45%, var(--ui-line)); }
body.calm #type-pick .tp-tile, body.calm #type-pick .tp-tile.rolling { transition: none; transform: none; }
/* desktop screens: generous centered showcase with larger live preview, 2-column bars and bigger roster cards */
@media (min-width: 1100px) and (min-height: 620px) {
  #type-pick .tp-main { gap: var(--ui-space-5); }
  #type-pick .tp-spot { padding: var(--ui-space-5); gap: var(--ui-space-4); }
  #type-pick .tp-body { flex-direction: column; align-items: stretch; gap: var(--ui-space-3); }
  #type-pick .tp-art { --art: clamp(240px, min(26vw, 40vh), 360px); align-self: center; }
  #type-pick .tp-bars { grid-template-columns: 1fr 1fr; gap: var(--ui-space-2) var(--ui-space-4); }
  #type-pick .tp-grid { grid-template-columns: repeat(auto-fill, minmax(144px, 1fr)); gap: var(--ui-space-3); }
  #type-pick .tp-tile { padding: 8px; gap: 6px; font-size: var(--ui-size-body); }
}
/* a phone held sideways: tighten padding and art size so Spotlight + Roster Grid fit with zero overflow */
@media (max-height: 520px) {
  #type-pick { padding-top: var(--ui-space-2); padding-bottom: var(--ui-space-2); }
  #type-pick header { margin-bottom: var(--ui-space-1); min-height: var(--ui-target); }
  #type-pick h2 { font-size: var(--ui-size-heading); }
  #type-pick .tp-main { gap: var(--ui-space-3); align-items: stretch; }
  #type-pick .tp-spot { align-self: start; gap: var(--ui-space-2); padding: var(--ui-space-2) var(--ui-space-3); }
  #type-pick .tp-name { font-size: var(--ui-size-heading); }
  #type-pick .tp-body { gap: var(--ui-space-3); }
  #type-pick .tp-spot { overflow-y: auto; overscroll-behavior: contain; align-self: stretch; }
  #type-pick .tp-spot-head { min-height: var(--ui-target); }
  #type-pick .tp-body { flex: none; align-items: flex-start; }
  #type-pick .tp-art { --art: clamp(80px, calc(100vh - 250px), 164px); }
  #type-pick .tp-go { position: sticky; bottom: 0; }
  #type-pick .tp-deep-on { display: none; }
  #type-pick .tp-roster { align-self: stretch; }
  #type-pick .tp-bars { gap: 4px; }
  #type-pick .tp-bar { grid-template-columns: 84px 1fr; }
  #type-pick .tp-track { height: 11px; }
  #type-pick .tp-panel { gap: var(--ui-space-1); }
  #type-pick .tp-about { font-size: var(--ui-size-label); line-height: 1.3; }
  #type-pick .tp-grid { grid-template-columns: repeat(auto-fill, minmax(74px, 1fr)); gap: 6px; }
  #type-pick .tp-tile { padding: 4px; gap: 3px; }
}
/* portrait window/screen: Spotlight hugs its contents on top, Roster Grid below */
@media (max-aspect-ratio: 4/5) {
  #type-pick .tp-main { grid-template-columns: 1fr; grid-template-rows: auto 1fr; gap: var(--ui-space-3); align-items: stretch; }
  #type-pick .tp-spot { align-self: start; }
  #type-pick .tp-art { --art: clamp(112px, 28vw, 180px); }
  #type-pick .tp-grid { grid-template-columns: repeat(auto-fill, minmax(82px, 1fr)); }
}
`;

export class TypePicker {
  // calm: Reduce effects is on. look(): the player's jelly look, so portraits redraw when it changes.
  // portrait(id, turn): a data URL of the player's jelly as that type, turned `turn` radians (jelly-portrait.js), or null.
  // live: the Spotlight's moving picture (attack-preview.js AttackPreview), or null for still/aura portraits only.
  // painter (set after): draws element auras (pick-auras/painter.js) on Spotlight and one-shot tile snapshots.
  constructor({ calm = () => false, look = () => null, portrait = () => null, live = null } = {}) {
    Object.assign(this, { calm, look, portrait, live });
    this.liveFor = null;
    this.lookKey = null;
    this.ids = Object.keys(CONTENT.jellies);
    this.order = [...this.ids];   // current grid order: Favorites -> remaining unlocked -> locked
    this.frames = Object.fromEntries(this.ids.map((id) => [id, Array(VIEWS).fill(null)]));
    this.tileLit = Object.fromEntries(this.ids.map((id) => [id, false]));
    this.index = 0;               // index into this.ids of the selected jelly
    this.queue = []; this.spin = 0; this.swipe = null; this.wheel = 0; this.wheelAt = 0;
    this.roll = null;
    this.onPlay = null; this.onBack = null; this.raf = 0; this.last = 0;
    this.painter = null;
    this.auraT = 0; this.auraAt = -1;
  }

  mount(parent) {
    const root = this.root = document.createElement('div');
    root.id = 'type-pick';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Choose your jelly');
    root.innerHTML = `<style>${CSS}</style>
      <header class="ui-header">
        <div class="tp-headline"><button type="button" class="ui-btn ui-btn--icon tp-back" aria-label="Back">${icon('back')}</button><h2 class="ui-title">Choose your jelly</h2></div>
        <span class="tp-count" aria-hidden="true"></span>
      </header>
      <div class="tp-main">
        <section class="tp-spot ui-panel" aria-live="polite">
          <div class="tp-spot-head">
            <h3 class="ui-title tp-name"></h3>
            <span class="tp-best" role="img" hidden></span>
            <button type="button" class="ui-btn ui-btn--icon tp-fav" aria-label="Favorite" aria-pressed="false">${icon('star')}</button>
          </div>
          <div class="tp-body">
            <div class="tp-art">
              <img alt="" hidden><img alt="" hidden>
              <canvas class="tp-aura tp-spot-aura" aria-hidden="true"></canvas>
              <span class="tp-mark" aria-hidden="true">?</span>
            </div>
            <div class="tp-bars">${BAR_NAMES.map((n) => `<div class="tp-bar" role="meter" aria-label="${n}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50">${n}<span class="tp-track">${Array.from({ length: BAR_SEGMENTS }, () => '<i class="tp-seg"></i>').join('')}</span></div>`).join('')}</div>
          </div>
          <div class="tp-panel">
            <ul class="tp-diff"></ul>
            <p class="tp-about ui-text"></p>
            <div class="tp-go"><button type="button" class="ui-btn tp-deep" hidden></button><button type="button" class="ui-btn ui-btn--primary tp-play">Play</button></div>
            <p class="tp-goal" hidden></p>
          </div>
        </section>
        <section class="tp-roster" aria-label="Jelly roster">
          <div class="tp-grid">
            <button type="button" class="tp-tile tp-random" aria-label="Random jelly">
              <div class="tp-thumb">${icon('reroll')}</div>
              <span class="tp-tile-name">Random</span>
            </button>
            ${this.ids.map((id) => this.tileHtml(id)).join('')}
          </div>
        </section>
      </div>`;
    parent.appendChild(root);
    this.countEl = root.querySelector('.tp-count');
    this.back = root.querySelector('.tp-back');
    this.spot = root.querySelector('.tp-spot');
    this.nameEl = root.querySelector('.tp-name');
    this.bestEl = root.querySelector('.tp-best');
    this.favBtn = root.querySelector('.tp-fav');
    this.spotArt = root.querySelector('.tp-spot .tp-art');
    this.spotImgs = [...this.spotArt.querySelectorAll('img')];
    this.spotAura = this.spotArt.querySelector('.tp-spot-aura');
    this.barEls = [...root.querySelectorAll('.tp-spot .tp-bar')];
    this.panel = { diff: root.querySelector('.tp-diff'), about: root.querySelector('.tp-about'), play: root.querySelector('.tp-play'), goal: root.querySelector('.tp-goal'), deep: root.querySelector('.tp-deep') };
    this.deep = new DeepEndSheet();
    this.intro = new TeachCard({ z: 16 });   // the Deep End's first-time explainer (above this screen, 15)
    this.deep.mount(root);
    this.roster = root.querySelector('.tp-roster');
    this.grid = root.querySelector('.tp-grid');
    this.randomBtn = root.querySelector('.tp-random');
    this.tiles = this.ids.map((id) => root.querySelector(`.tp-tile[data-id="${id}"]`));
    this.auras = this.tiles.map((t) => t.querySelector('.tp-aura'));

    this.panel.play.addEventListener('click', () => this.confirm());
    this.panel.deep.addEventListener('click', () => this.openDeep());
    this.back.addEventListener('click', () => this.leave());
    this.favBtn.addEventListener('click', () => this.toggleFav());
    this.randomBtn.addEventListener('click', () => this.rollRandom());
    this.tiles.forEach((t, i) => t.addEventListener('click', () => { this.cancelRoll(); this.go(i); }));
    this.panel.play.addEventListener('animationend', () => this.panel.play.classList.remove('ui-pop'));
    // Swipe left/right on the Spotlight steps through the ordered roster casually
    this.spot.addEventListener('pointerdown', (e) => this.down(e));
    this.spot.addEventListener('pointerup', (e) => this.up(e));
    this.spot.addEventListener('pointercancel', () => { this.swipe = null; });
    this.spot.addEventListener('wheel', (e) => this.onWheel(e), { passive: false });
    this.roster.addEventListener('scroll', () => { if (this.isOpen) { this.auraAt = -1; this.kick(); } }, { passive: true });
    addEventListener('keydown', (e) => this.onKey(e), true);
    addEventListener('resize', () => { if (this.isOpen) this.measure(); });
  }

  tileHtml(id) {
    const J = CONTENT.jellies[id], S = typeShown(id);
    return `<button type="button" class="tp-tile" data-id="${id}" style="--tile-accent:${esc(S.lock ? S.mark : LOOK.color(`type-${id}`, '#8fd9ff'))}" aria-label="${esc(S.lock ? `Locked jelly: ${S.lock.goal}` : S.name)}">
      <div class="tp-thumb">
        <img alt="" hidden>
        <canvas class="tp-aura" data-aura="${esc(J.aura || '')}" aria-hidden="true"></canvas>
        <span class="tp-pip tp-pip-fav" hidden aria-hidden="true">${icon('star')}</span>
        <span class="tp-pip tp-pip-lock" hidden aria-hidden="true">${icon('lock')}</span>
        <span class="tp-pip tp-pip-new" hidden aria-hidden="true">New</span>
        <span class="tp-pip tp-pip-tri" hidden aria-hidden="true"></span>
        <span class="tp-mark" aria-hidden="true">?</span>
      </div>
      <span class="tp-tile-name">${esc(S.lock ? S.name : shortName(S.name))}</span>
    </button>`;
  }

  get isOpen() { return !!this.root && !this.root.hidden; }
  get centre() { return this.ids[this.index]; }
  get animated() { return !!this.live && !this.calm(); }

  stopLive() { this.live?.hide(); this.liveFor = null; }

  // Order tiles: Random (?) stays first, then Favorites (unlocked), remaining unlocked, locked at the end
  reorder() {
    const favs = favJellies(), fresh = newJellies();
    const unlocked = [], locked = [];
    for (const id of this.ids) (typeLock(id) ? locked : unlocked).push(id);
    const favUnlocked = unlocked.filter((id) => favs.has(id));
    const restUnlocked = unlocked.filter((id) => !favs.has(id));
    locked.sort((a, b) => lockProgress(typeLock(b)) - lockProgress(typeLock(a)));   // the goal nearest first
    this.order = [...favUnlocked, ...restUnlocked, ...locked];
    for (const id of this.order) {
      const i = this.ids.indexOf(id), t = this.tiles[i], S = typeShown(id), lock = !!S.lock;
      t.classList.toggle('locked', lock);
      const tri = lock ? null : bestTrident(id), pip = t.querySelector('.tp-pip-tri');
      t.setAttribute('aria-label', lock ? `Locked jelly: ${S.lock.goal}` : tri ? `${S.name}, ${TRIDENT_NAMES[tri]}` : S.name);
      pip.hidden = !tri;
      t.classList.toggle('tri', !!tri);
      if (tri) t.style.setProperty('--tri', `var(--trident-${tri})`); else t.style.removeProperty('--tri');
      if (tri && pip.dataset.k !== tri) { pip.dataset.k = tri; pip.innerHTML = trident(tri, true); }
      t.style.setProperty('--tile-accent', lock ? S.mark : LOOK.color(`type-${id}`, '#8fd9ff'));
      t.querySelector('.tp-tile-name').textContent = lock ? S.name : shortName(S.name);
      t.style.setProperty('--mark', S.mark);
      t.querySelector('.tp-pip-fav').hidden = !favs.has(id);
      t.querySelector('.tp-pip-lock').hidden = !lock;
      t.querySelector('.tp-pip-new').hidden = !fresh.includes(id);
      this.grid.appendChild(t);
    }
    this.countEl.textContent = `${unlocked.length} / ${this.ids.length} unlocked`;
    this.favBtn.setAttribute('aria-pressed', String(favs.has(this.centre)));
  }

  toggleFav() {
    if (!this.isOpen) return;
    sfx.tap();
    toggleFavJelly(this.centre);
    this.reorder();
    this.tiles[this.index].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  }

  // Show the pick screen with `start` selected in the Spotlight.
  open({ start = 'normal', onPlay, onBack = null }) {
    this.onPlay = onPlay; this.onBack = onBack;
    this.cancelRoll();
    // the player may have changed their look since the last time: draw every portrait & snapshot again
    const lookKey = JSON.stringify(this.look());
    if (lookKey !== this.lookKey) {
      this.lookKey = lookKey;
      for (const id of this.ids) { this.frames[id].fill(null); this.tileLit[id] = false; }
      this.root.querySelectorAll('.tp-art img, .tp-thumb img').forEach((img) => { img.hidden = true; delete img.dataset.v; });
      this.auras.forEach((c) => c.classList.remove('lit'));
      this.spotAura.classList.remove('lit');
    }
    this.root.hidden = false;
    this.back.hidden = !onBack;
    start = TYPE_PICK.reveal || newJellies().at(-1) || start;   // opens on the jelly just picked on a reveal, else the newest until it has been picked once
    TYPE_PICK.reveal = null;
    this.index = Math.max(0, this.ids.indexOf(start));
    this.spin = 0;
    this.reorder();
    this.measure();
    this.setCentre(this.index, true);
    this.queue = [];
    this.packAsk = null;   // (ask again: a run since may have let the pack go)
    this.want(this.index, true);
    for (const id of this.order) this.want(this.ids.indexOf(id), false);
    if (matchMedia('(pointer: fine)').matches) this.panel.play.focus({ preventScroll: true });
    this.last = performance.now();
    this.kick();
  }

  close() {
    this.intro.close();   // (the Deep End's first-time explainer never outlives the screen)
    this.root.hidden = true;
    if (this.deep.isOpen) this.deep.root.hidden = true;
    this.confirming = false;
    this.cancelRoll();
    clearTimeout(this.packTimer);
    this.panel.play.classList.remove('tp-squeeze');
    this.stopLive();
    this.live?.release();
    this.painter?.release();
    this.swipe = null;
  }

  // The Deep End (deep-end.js): a type that has won the game shows its Depth beside Play, and Play says it
  showDeep(id) {
    const P = this.panel, shown = !typeLock(id) && deepShown(id), set = shown ? chosenSet(id) : {}, depth = depthOf(set);
    P.deep.hidden = !shown;
    P.play.textContent = depth ? `Play · Depth ${depth}` : 'Play';
    if (!shown) return;
    const on = CONTENT.pressures.filter((p) => set[p.id]).map((p) => art('pressures', p.id, p.icon, true)).join('');
    P.deep.innerHTML = `${icon('trident')}<span>${depth ? `Depth ${depth}` : 'The Deep End'}</span>${on ? `<span class="tp-deep-on" aria-hidden="true">${on}</span>` : ''}`;
    P.deep.setAttribute('aria-label', depth ? `The Deep End: Depth ${depth}` : 'The Deep End');
    setTimeout(() => this.deepIntro(), 600);   // (once the screen has settled)
  }

  // The first Deep End chip this device sees: the picture dims round it and four lines say what it is (once, deep-end.js deepExplainer)
  deepIntro() {
    let seen = true;
    try { seen = !!localStorage.getItem(DEEP_INTRO_KEY); } catch {}
    if (seen || !this.isOpen || this.intro.open || this.deep.isOpen || this.panel.deep.hidden) return;
    this.intro.show({ id: 'deep', text: deepExplainer(), lit: [{ sel: '#type-pick .tp-deep' }], touch: matchMedia('(pointer: coarse)').matches, noSkip: true,
      onClose: () => { try { localStorage.setItem(DEEP_INTRO_KEY, '1'); } catch {} } });
  }

  openDeep() {
    if (!this.isOpen || this.deep.isOpen || !deepShown(this.centre)) return;
    sfx.tap();
    this.deep.open(this.centre, () => { this.showDeep(this.centre); this.panel.deep.focus({ preventScroll: true }); });
  }

  // The Play button / Enter: the button squeezes for --pick-squeeze, then the run starts (at once with Reduce effects)
  confirm() {
    if (this.confirming || !this.isOpen || typeLock(this.centre)) return;
    if (this.calm()) { this.play(); return; }
    this.confirming = true;
    this.panel.play.classList.add('tp-squeeze');
    setTimeout(() => { if (!this.confirming) return; this.confirming = false; if (!this.play()) this.panel.play.classList.remove('tp-squeeze'); }, LOOK.num('pick-squeeze', 0.08) * 1000);
  }

  // Play: start a run as the selected type. A locked type can't be played.
  play() {
    const id = this.centre;
    if (!this.isOpen || typeLock(id)) return false;
    sfx.tap();
    this.met(id);
    if (!this.calm()) { this.panel.play.classList.remove('ui-pop'); void this.panel.play.offsetWidth; this.panel.play.classList.add('ui-pop'); }
    this.close();
    this.onPlay?.(id);
    return true;
  }

  leave() {
    if (!this.isOpen || !this.onBack) return;
    this.close();
    this.onBack();
  }

  // Select jelly at index `i` in `this.ids`
  go(i) {
    i = Math.max(0, Math.min(this.ids.length - 1, Math.round(i)));
    this.setCentre(i);
    this.met(this.ids[i]);
    this.kick();
  }

  // an open jelly selected once is no longer New
  met(id) {
    if (typeLock(id)) return;
    markSeen(id);
    this.tiles[this.ids.indexOf(id)].querySelector('.tp-pip-new').hidden = true;
  }

  // Step through the grid's visible order (`this.order`) by `by`
  step(by) {
    this.cancelRoll();
    const pos = this.order.indexOf(this.centre);
    const next = Math.max(0, Math.min(this.order.length - 1, pos + by));
    this.go(this.ids.indexOf(this.order[next]));
  }

  gridCols() {
    const first = this.randomBtn.getBoundingClientRect().top;
    let cols = 1;
    for (const id of this.order) {
      if (Math.abs(this.tiles[this.ids.indexOf(id)].getBoundingClientRect().top - first) < 8) cols++;
      else break;
    }
    return Math.max(1, cols);
  }

  // --- Random (?) roulette across unlocked jellies ---------------------------------------------
  cancelRoll() {
    if (!this.roll) return;
    sfx.spinTick([]);
    this.tiles.forEach((t) => t.classList.remove('rolling'));
    this.roll = null;
  }

  rollRandom() {
    if (!this.isOpen) return;
    this.cancelRoll();
    const pool = this.order.filter((id) => !typeLock(id));
    if (!pool.length) return;
    const choices = pool.length > 1 ? pool.filter((id) => id !== this.centre) : pool;
    const target = choices[Math.floor(Math.random() * choices.length)];
    if (this.calm() || pool.length <= 1) {
      this.go(this.ids.indexOf(target));
      return;
    }
    const steps = Math.max(4, Math.round(LOOK.num('pick-roll-steps', 10)));
    const total = Math.max(0.2, LOOK.num('pick-roll-time', 0.58));
    const seq = [];
    for (let k = 0; k < steps - 1; k++) {
      const prev = seq[k - 1];
      const opts = pool.length > 1 ? pool.filter((id) => id !== prev) : pool;
      seq.push(opts[Math.floor(Math.random() * opts.length)]);
    }
    seq.push(target);
    // Quadratic ease-out hop timestamps so the roulette slows down right before landing
    const times = seq.map((_, k) => total * Math.pow((k + 1) / steps, 1.7));
    sfx.spinTick([times.slice(0, -1)]);
    this.roll = { seq, times, t: 0, at: -1, target };
    this.kick();
  }

  stepRoll(dt) {
    const r = this.roll;
    if (!r) return false;
    r.t += dt;
    let k = r.at;
    while (k + 1 < r.times.length && r.t >= r.times[k + 1]) k++;
    if (k !== r.at) {
      r.at = k;
      this.tiles.forEach((t) => t.classList.remove('rolling'));
      const id = r.seq[k];
      const idx = this.ids.indexOf(id);
      if (k >= r.seq.length - 1) {
        this.roll = null;
        sfx.spinStop(1);
        this.setCentre(idx, false, true);
        return false;
      }
      this.tiles[idx].classList.add('rolling');
    }
    return true;
  }

  // --- the Spotlight and its panel -------------------------------------------------------------
  setCentre(i, quiet = false, silent = false) {
    if (i === this.index && !quiet) return;
    if (i !== this.index) { this.spin = 0; if (!silent) sfx.tap(); this.stopLive(); }
    this.index = i;
    const id = this.ids[i], S = typeShown(id), lock = S.lock, P = this.panel;
    const accent = lock ? S.mark : LOOK.color(`type-${id}`, '#8fd9ff');
    this.root.style.setProperty('--accent', accent);
    this.spot.classList.toggle('locked', !!lock);
    this.spot.style.setProperty('--mark', S.mark);
    this.nameEl.textContent = S.name;
    if (lock) this.nameEl.setAttribute('aria-label', 'Locked jelly'); else this.nameEl.removeAttribute('aria-label');
    this.favBtn.setAttribute('aria-pressed', String(favJellies().has(id)));
    this.spotAura.dataset.aura = lock ? '' : CONTENT.jellies[id].aura || '';
    this.spotAura.classList.remove('lit');
    this.auraAt = -1;
    // Update the 6 stat bars in the Spotlight
    const bars = lock ? BAR_NAMES.map(() => 0) : typeBars(id);
    this.barEls.forEach((bar, k) => {
      const lit = barSegments(bars[k]);
      bar.setAttribute('aria-valuenow', String(Math.round(bars[k] * 100)));
      bar.querySelectorAll('.tp-seg').forEach((seg, s) => seg.classList.toggle('on', s < lit));
    });
    // Still portrait fallback immediately if already cached
    const f0 = this.frames[id][0];
    if (f0) {
      this.spotImgs[0].src = this.spotImgs[1].src = f0;
      this.spotImgs[0].hidden = this.spotImgs[1].hidden = false;
      this.spotImgs[1].style.opacity = 0;
      this.spotImgs[0].dataset.v = '0';
    } else {
      this.spotImgs[0].hidden = this.spotImgs[1].hidden = true;
    }
    this.tiles.forEach((t, k) => {
      t.classList.toggle('on', k === i);
      t.setAttribute('aria-pressed', String(k === i));
    });
    this.tiles[i].scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    P.diff.innerHTML = lock ? '' : typeDetails(id).map((t) => `<li class="ui-chip">${esc(t)}</li>`).join('');
    P.about.textContent = S.about;
    P.play.hidden = !!lock;
    this.showDeep(id);
    // the deepest this type has won, with its best Trident (nothing until it has won deeper than Depth 0)
    const rec = lock ? null : depthRecords()[id], tri = rec && bestTrident(id);
    this.bestEl.hidden = !rec?.best;
    this.spot.classList.toggle('tri', !!tri);
    if (tri) this.spot.style.setProperty('--tri', `var(--trident-${tri})`); else this.spot.style.removeProperty('--tri');
    this.bestEl.innerHTML = rec?.best ? `${tri ? trident(tri, true) : ''}<span>Best: <b>Depth ${rec.best}</b></span>` : '';
    this.bestEl.setAttribute('aria-label', rec?.best ? `${tri ? `${TRIDENT_NAMES[tri]}. ` : ''}Best: Depth ${rec.best}` : '');
    P.goal.hidden = !lock;
    P.goal.textContent = !lock ? '' : lock.need > 1 ? `${lock.goal}: ${lock.have}/${lock.need}` : lock.goal;
    P.goal.style.setProperty('--p', `${Math.round(lockProgress(lock) * 100)}%`);
    if (!lock) this.want(i, true);
  }

  // --- canvas sizing ---------------------------------------------------------------------------
  measure() {
    const dpr = Math.min(2, devicePixelRatio || 1);
    const spotPx = Math.round((this.spotArt.clientWidth || 180) * dpr);
    if (this.spotAura.width !== spotPx) this.spotAura.width = this.spotAura.height = spotPx;
    const thumbW = this.tiles[0]?.querySelector('.tp-thumb')?.clientWidth || 120;
    const tilePx = Math.min(256, Math.round(thumbW * dpr));
    this.auras.forEach((c, i) => {
      if (c.width !== tilePx) { c.width = c.height = tilePx; this.tileLit[this.ids[i]] = false; c.classList.remove('lit'); }
    });
    this.auraAt = -1;
  }

  // --- element auras: live on Spotlight (when AttackPreview isn't covering it) and visible tiles
  drawAuras(dt) {
    const calm = this.calm();
    this.auraT += calm ? 0 : dt;
    if (this.auraAt >= 0 && (calm || this.auraT - this.auraAt < 1 / LOOK.num('pick-aura-fps', 30))) return;
    this.auraAt = this.auraT;
    const t = calm ? 0.6 : this.auraT, strength = LOOK.num('pick-aura-strength', 1);
    const covered = this.liveFor && this.live?.canvas && !this.live.canvas.hidden;
    if (!covered) {
      const id = this.centre, kind = this.spotAura.dataset.aura, colour = LOOK.color(`type-${id}`, '#8fd9ff');
      let lit = false;
      try { lit = !typeLock(id) && !!this.painter?.has(kind) && !!this.frames[id][0] && this.painter.draw(this.spotAura, kind, this.look(), t + this.index * 0.37, colour, strength, calm); } catch (e) { console.warn('pick aura', e); }
      if (!lit) { this.spotAura.getContext('2d').clearRect(0, 0, this.spotAura.width, this.spotAura.height); if (calm && this.frames[id][0] !== '') this.auraAt = -1; }
      this.spotAura.classList.toggle('lit', lit);
    }
    const vr = this.roster.getBoundingClientRect();
    let pendingCalm = false;
    this.auras.forEach((c, i) => {
      const id = this.ids[i], kind = c.dataset.aura;
      if (!this.frames[id][0] || !this.painter?.has(kind) || typeLock(id)) return;
      if (calm && this.tileLit[id]) return;
      if (vr.height > 0) {
        const r = this.tiles[i].getBoundingClientRect();
        if (r.bottom < vr.top - 40 || r.top > vr.bottom + 40) return;
      }
      const colour = LOOK.color(`type-${id}`, '#8fd9ff');
      let lit = false;
      try { lit = this.painter.draw(c, kind, this.look(), t + i * 0.37, colour, strength, calm); } catch (e) { console.warn('pick tile aura', e); }
      if (lit) { this.tileLit[id] = true; c.classList.add('lit'); }
      else if (calm && this.frames[id][0] !== '') pendingCalm = true;
    });
    if (pendingCalm) this.auraAt = -1;
  }

  // --- portraits: drawn lazily one a frame -----------------------------------------------------
  want(i, first) {
    const id = this.ids[i], at = first ? 0 : this.queue.length;
    const views = first && !this.animated ? [...Array(VIEWS).keys()] : [0];
    const add = views.filter((v) => !this.frames[id][v] && !this.queue.some(([a, b]) => a === id && b === v)).map((v) => [id, v]);
    this.queue.splice(at, 0, ...add);
    if (this.isOpen) this.kick();
  }

  draw() {
    const [id, v] = this.queue.shift();
    if (this.frames[id][v]) return;
    const url = this.portrait(id, (v * 2 * Math.PI) / VIEWS) || '';
    this.frames[id][v] = url;
    if (v === 0 && url) {
      // Base view-0 portrait depends only on state.look: share it across all tiles on frame 1
      this.ids.forEach((other, idx) => {
        if (!this.frames[other][0]) this.frames[other][0] = url;
        const thumbImg = this.tiles[idx].querySelector('img');
        thumbImg.src = this.frames[other][0]; thumbImg.hidden = false;
      });
      this.spotImgs[0].src = this.spotImgs[1].src = this.frames[this.centre][0];
      this.spotImgs[0].hidden = this.spotImgs[1].hidden = false;
      this.spotImgs[1].style.opacity = 0;
      this.spotImgs[0].dataset.v = '0';
    }
  }

  showView(view, mix) {
    const f = this.frames[this.centre];
    if (!f[view]) return;
    const next = f[(view + 1) % VIEWS] || f[view];
    if (this.spotImgs[0].dataset.v !== String(view)) { this.spotImgs[0].src = f[view]; this.spotImgs[1].src = next; this.spotImgs[0].dataset.v = String(view); }
    this.spotImgs[1].style.opacity = mix;
  }

  // --- the frame loop: runs only while the screen is open --------------------------------------
  kick() { this.raf ||= requestAnimationFrame((t) => this.tick(t)); }

  tick(now) {
    this.raf = 0;
    if (!this.isOpen) return;
    const dt = Math.max(0, Math.min(0.1, (now - this.last) / 1000 || 0.016));
    this.last = now;
    const rolling = this.stepRoll(dt);
    this.drawAuras(dt);
    if (!rolling && this.queue.length) this.draw();
    // Spotlight live 3D attack preview (runs once settled and not in Reduce effects; locked jellies preview desaturated under the lock banner)
    if (!rolling && this.animated && this.liveFor !== this.centre && !typeLock(this.centre)) {
      this.liveFor = this.centre;
      this.live.show(this.centre, this.look(), this.spotArt);
    }
    // the selected type's sound pack, once the pick has rested a moment, so the run's first shots play recorded (sfx.js: nothing downloads before sound is on)
    if (!rolling && this.packAsk !== this.centre) {
      const id = this.packAsk = this.centre;
      clearTimeout(this.packTimer);
      if (!typeLock(id)) this.packTimer = setTimeout(() => { if (this.isOpen && this.centre === id) wantPacks(`jelly ${id}`); }, PACK_REST);
    }
    const live = !!this.liveFor && this.live.step(dt);
    const f = this.frames[this.centre], turning = !live && !typeLock(this.centre) && !this.calm() && !this.spotAura.classList.contains('lit') && f.every(Boolean);
    if (turning) {
      this.spin += dt / LOOK.num('pick-spin-step', 1.4);
      this.showView(Math.floor(this.spin) % VIEWS, this.spin % 1);
    }
    const needTile = this.ids.some((id) => !this.tileLit[id] && !typeLock(id) && this.frames[id][0] && this.painter?.has(CONTENT.jellies[id].aura || ''));
    if (rolling || turning || live || this.queue.length || needTile || !this.calm() || this.auraAt < 0) this.kick();
  }

  // --- Spotlight swipe, wheel & keyboard -------------------------------------------------------
  down(e) {
    if (e.button || e.target.closest?.('button')) return;
    this.swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
  }

  up(e) {
    const s = this.swipe;
    if (!s || e.pointerId !== s.id) return;
    this.swipe = null;
    const dx = e.clientX - s.x, dy = e.clientY - s.y;
    if (Math.abs(dx) >= 36 && Math.abs(dx) > Math.abs(dy) * 1.2) this.step(dx < 0 ? 1 : -1);
  }

  onWheel(e) {
    if (!this.isOpen) return;
    e.preventDefault();
    this.wheel += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(this.wheel) < 40 || e.timeStamp - this.wheelAt < 140) return;
    this.step(this.wheel > 0 ? 1 : -1);
    this.wheel = 0; this.wheelAt = e.timeStamp;
  }

  onKey(e) {
    if (!this.isOpen || e.repeat || this.deep.isOpen) return;   // the Deep End sheet takes the keys while it is open
    if (e.code === 'ArrowRight') this.step(1);
    else if (e.code === 'ArrowLeft') this.step(-1);
    else if (e.code === 'ArrowDown') this.step(this.gridCols());
    else if (e.code === 'ArrowUp') this.step(-this.gridCols());
    else if (e.code === 'Escape') this.leave();
    else if (e.code === 'Enter' && !e.target.closest?.('button')) this.confirm();
    else return;
    e.preventDefault();
    e.stopPropagation();
  }
}
