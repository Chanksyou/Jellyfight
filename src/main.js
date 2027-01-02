// Jelly Run: wires the game together on top of the baked apartment (src/boot.js loads it).
import { inAppBrowser, chromeLink } from './in-app.js';
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { World } from './collision.js';
import { Player } from './player.js';
import { ThirdPersonCamera, view } from './camera.js';
import { Input } from './input.js';
import { Graphics, CHOICES, GRADE, gradeContrast, loadN8AO } from './graphics.js';
import { FramePacer, FrameGovernor, titlePixelRatio } from './pacing.js';
import { LightSlots } from './light-slots.js';
import { EXPERIMENTS } from './experiments.js';
import { setLite, liteOn } from './lite-materials.js';
import { recoverGpu } from './gpu-recovery.js';
import { buildCharacter, normalizeLook, drawnBigger } from './character.js';
import { TestKit } from './test-kit.js';
import { BalanceEditor } from './balance-editor.js';
import { Creator } from './creator.js';
import { MainMenu } from './main-menu.js';
import { ADORNMENTS } from './words.js';
import { Hud, inPoly } from './hud.js';
import { the } from './world-words.js';
import { piecesOpen, showPieces } from './pieces.js';
import { APARTMENT, LIGHT_OPEN, STAGES, WORLDS, clockText, nav, currentStage, carried, forgetRun, forgetWild, goOn, goToAct, goToWorld, keptRun, keptWild, pageWorld, pendingAction, peekAction, stageOf, wildAct } from './stages.js';
import { prepareApartment, addStageWalls, Traversal, meshesNamed } from './traversal.js';
import { updateForceFields } from './forcefield.js';
import { addBathroomDetails } from './bathroom.js';
import { dressSet, DRESSED } from './set-dressing.js';
import { FloorMirror } from './mirror.js';
import { addDendi } from './cat.js';
import { createBossBanner } from './boss-banner.js';
import { Enemies, TYPES, FLASH } from './enemies.js';
import { BugNav } from './bug-nav.js';
import { juice } from './juice.js';
import { addSkyline } from './skyline.js';
import { addRain } from './rain.js';
import { FloorLight } from './floor-light.js';
import { Powered } from './powered.js';
import { applyLayout, applyVentLayout, LayoutEditor } from './layout.js';
import { unlock as unlockAudio, unlockOnGesture, setMuted, isMuted, isKeyMuted, fadeOut, setSoundLevel, setMusicLevel, LEVELS, audio, skips, sfx, warnDip, canSoundOnSilent, soundOnSilent, soundX, listenFrom } from './sfx.js';
import { Music } from './music.js';
import { Ambience } from './ambience.js';
import { bus } from './events.js';
import { SongTrack, TRACKS, fetchTrack, recordingOf, synthFor, isBed } from './song-track.js';
import { OpeningVoice } from './opening-voice.js';
import { jellyPortrait } from './jelly-portrait.js';
import { AuraPainter } from './pick-auras/painter.js';
import { Leaderboard, esc } from './leaderboard.js';
import { reportError, fatal, enableDebug } from './errors.js';
import { BAKED_AO, shadeWithBakedAO } from './baked-ao.js';
import { BAKED_LIGHT, followGlow, setBakedLight } from './baked-light.js';
import { mapPieces } from './piece-light.js';
import { wireFeedback } from './feedback.js';
import { shareUrl } from './source.js';
import { VERSIONS } from './versions.js';
import { batcher, HIDDEN } from './batch.js';
import { StaticBatches, freeze } from './static-batch.js';
import { LOOK } from './look.js';
import { AirLight } from './air-light.js';
import { Clock, GameplaySystem, LayoutSystem, TouchSystem, AvatarSystem, InputSystem, CameraSystem, ShadowSystem, HudSystem, DebugSystem, RenderSystem } from './systems.js';

const BUILD = 'v1443';   // shown in the corner of the main screen, so you can tell which version is running
window.JF_BUILD = BUILD;
import { Lash } from './combat.js';
import { XpDrops } from './pickups.js';
import { Fx } from './fx.js';
import { LandingMarks } from './landing-mark.js';
import { UI } from './ui.js';
import { initUiJuice } from './ui-juice.js';
import { Run, makeBoss, stageBugs, DEV_KEY, devSession } from './run.js';
import { progressCode, takeProgress, hasBackup, undoProgress } from './move-progress.js';
import { CloudSave, showCode, keepStorage, welcome } from './cloud-save.js';
import { price, feats } from './cosmetics.js';
import { creditsHtml } from './credits.js';
import { navStore } from './nav-store.js';
import { devSheetHtml, initDevPanel } from './dev-panel.js';
import { TYPE_PICK, savedJelly, saveJelly } from './jelly-types.js';
import { TypePicker } from './pick-screen.js';
import { AttackPreview } from './attack-preview.js';
import { picksType } from './first-run.js';
import { CONTENT } from './content.js';
import { sheetHtml, whereHtml, statSnapshot } from './pause-summary.js';
import { icon } from './icons.js';
import { easyChosen, chooseEasy } from './easy.js';
import { depthRecords, runPressures } from './depth.js';
import { ticketStubs } from './encore-memory.js';
import { FieldPerf, COLD, loadFacts, loadSplit, gpuName } from './field-perf.js';
import { accelHint, softwareRenderer } from './gl-context.js';
import { visit } from './visit.js';
import { Ambient, AMBIENT, FIRM } from './ambient.js';
import { readMist, setMist, updateMist } from './mist.js';
import { TouchControls, IS_TOUCH, canGoFull, goFull } from './touch.js';
import { placeCard } from './place-card.js';
import { MenuCursor } from './menu-cursor.js';
import { TeachCard } from './teach-card.js';
import { WarmLater } from './warm-later.js';

const APT = window.APT;
const { scene, renderer, camera } = APT;
batcher.scene = scene;
Object.assign(soundX, { bubblesynth: !!EXPERIMENTS.bubblesynth, room: !!EXPERIMENTS.room });   // the sound experiments (experiments.js)
const stage = currentStage();          // act 1, or a later act the run moved on to (stages.js)
const LOOK_KEY = 'jellyrun.look.v2';   // v2: the fluorescent jelly is the new default

// --- Saved character (the creator is optional, under C) ----------------------------
let savedLook = null;
try { savedLook = JSON.parse(localStorage.getItem(LOOK_KEY)); } catch {}

// What the frame systems share (systems.js)
const state = { mode: 'play', look: normalizeLook(savedLook), layout: null, debug: false };

// --- Pause menu ---------------------------------------------------------------------
const ui = document.createElement('div');
ui.id = 'game-ui';
ui.innerHTML = `
<style>
  #game-ui { display: none; }
  body.game #game-ui { display: block; }
  #g-over { position: fixed; inset: 0; display: grid; place-items: center; background: var(--ui-scrim, #0b1622b8); color: var(--ui-ink, #e8f4f8);
    text-align: center; font-family: var(--ui-font-text, system-ui, sans-serif); z-index: 10; }
  #g-over[hidden], #g-over [hidden] { display: none !important; }
  /* Pausing keeps browser zoom blocked, while the Treasure bag can still scroll. */
  #g-over:not(.menu-home) { touch-action: pan-y; }
  /* the main screen (and the pause menu) shows just itself: the HUD waits behind it */
  /* opacity, not visibility: Chrome on some Windows PCs left the Health bar undrawn after the HUD came back from visibility: hidden (fixed by pausing again) */
  #g-over:not([hidden]) ~ #hud { opacity: 0; }
  #g-over > .menu-col { box-sizing: border-box; width: min(100%, 880px); max-height: 100%; overflow-y: auto; display: flex; flex-direction: column; align-items: center; gap: var(--ui-space-3);
    padding: max(var(--ui-space-3), env(safe-area-inset-top)) max(var(--ui-space-4), env(safe-area-inset-right)) max(var(--ui-space-3), env(safe-area-inset-bottom)) max(var(--ui-space-4), env(safe-area-inset-left)); }
  #g-over > .menu-col > * { flex-shrink: 0; }   /* a tall menu scrolls; it never squeezes its pieces */
  /* what shows when: the title (home, or launching into the run) and the act's loading screen, or the pause menu (look.css has the title's layout) */
  #g-over:is(.menu-home, .menu-launching, .cont) .pause-only { display: none; }
  #g-over:not(.menu-home):not(.menu-launching) .home-only { display: none; }
  #g-over:not(:is(.menu-home, .menu-launching, .cont)) .title-only { display: none; }
  /* the version, in the corner of the title (and the act's loading screen) */
  #g-over .ver-box { position: absolute; z-index: 1;   /* over the title's jelly and its greeting */ right: max(12px, env(safe-area-inset-right)); bottom: max(10px, env(safe-area-inset-bottom)); }
  #g-over .ver { display: block; margin: -19px -12px -10px; padding: 19px 12px 10px; border: 0; background: none; cursor: pointer;   /* a finger-sized target round the same small text */
    font: 600 var(--ui-size-label)/1.3 var(--ui-font-text); color: var(--ui-ink); text-shadow: 0 1px 6px var(--ui-shade); }
  /* the last 5 versions: while the mouse is on the version, or after a tap (.open) */
  #g-over .ver-log { visibility: hidden; opacity: 0; transition: opacity var(--ui-fast), visibility var(--ui-fast); position: absolute; right: 0; bottom: 100%; box-sizing: border-box; width: min(340px, 100vw - 24px); margin: 0 0 var(--ui-space-2); padding: var(--ui-space-3) var(--ui-space-4);
    display: grid; grid-template-columns: auto 1fr; gap: var(--ui-space-2) var(--ui-space-3); text-align: left; font: 400 var(--ui-size-label)/1.35 var(--ui-font-text);
    color: var(--ui-ink); background: var(--ui-panel); border: 1px solid var(--ui-line); border-radius: var(--ui-radius-m); }
  #g-over .ver-log dt { font-weight: 600; color: var(--ui-ink-dim); }
  #g-over .ver-log dd { margin: 0; }
  #g-over .ver-box.open .ver-log, #g-over .ver:focus-visible + .ver-log { visibility: visible; opacity: 1; }
  @media (hover: hover) { #g-over .ver:hover + .ver-log { visibility: visible; opacity: 1; } }
  #g-over .cont-note { margin: 0; color: var(--ui-ink-dim); font: 400 var(--ui-size-heading)/1.3 var(--ui-font-text); }
  #g-over:not(.cont) .cont-note { display: none; }
  #g-over .save-warn, #g-over .welcome-back { margin: 0; max-width: 420px; color: var(--ui-ink-dim); font-size: var(--ui-size-label); }
  /* the mouse couldn't be captured (lockPointer): Try again or Drag to look */
  #g-over .lock-msg { max-width: 420px; padding: var(--ui-space-3) var(--ui-space-4); }
  #g-over .lock-msg p { margin: 0; }
  #g-over .lock-msg .row { margin: var(--ui-space-3) 0; }
  #g-over .lock-msg .lock-how { color: var(--ui-ink-dim); font-size: var(--ui-size-label); }
  body.drag-look canvas { cursor: grab; }
  body.drag-look canvas:active { cursor: grabbing; }
  /* the pause menu */
  #g-over .pause-title { margin: 0; }
  #g-over .pause-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--ui-space-3); }
  #g-over .pause-resume { min-width: 200px; min-height: 56px; }
  /* the pause menu is a character sheet (pause-summary.js): title row, a card for who you are and what you can do, a card for what you carry */
  #g-over:not(:is(.menu-home, .menu-launching, .cont)) > .menu-col { width: min(100%, 960px); justify-content: center; min-height: 100%; }
  #g-over .pz-face { --face: 92px; }
  #g-over .pz-cards { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--ui-space-3); text-align: left; align-items: stretch; }
  #g-over .pz-card { box-sizing: border-box; display: flex; flex-direction: column; gap: var(--ui-space-3); min-width: 0; }
  /* who you are: face, name, Health, XP */
  #g-over .pz-id { display: flex; align-items: center; gap: var(--ui-space-3); }
  #g-over .pz-face { position: relative; flex: none; width: var(--face); height: var(--face); border-radius: 50%;
    background: radial-gradient(circle at 50% 38%, #9be8ff55, #2a6f9a33 55%, transparent 72%), var(--ui-glass);
    box-shadow: inset 0 0 0 2px var(--ui-glass-rim), inset 0 6px 14px #ffffff30, 0 0 26px #56f0ff3a; }
  #g-over .pz-face img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border-radius: 50%; }
  #g-over .pz-face::after { content: ''; position: absolute; inset: 0; border-radius: 50%; box-shadow: inset 0 0 0 2px var(--ui-glass-rim), inset 0 6px 14px #ffffff26; }
  #g-over .pz-lv { position: absolute; right: -4px; bottom: -4px; min-width: 30px; height: 30px; box-sizing: border-box; padding: 0 6px; display: grid; place-items: center; border-radius: 15px;
    background: linear-gradient(180deg, #ffe7a0, var(--ui-gold)); color: var(--ui-gold-ink); font: 600 16px/1 var(--ui-font-display); box-shadow: 0 2px 0 var(--ui-gold-deep), 0 4px 10px var(--ui-shade); }
  #g-over .pz-vitals { flex: 1; min-width: 0; display: grid; gap: 6px; }
  #g-over .pz-name { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; font: 600 var(--ui-size-heading)/1.1 var(--ui-font-display); }
  #g-over .pz-name span { font: 600 var(--ui-size-label)/1 var(--ui-font-text); color: var(--ui-ink-dim); }
  #g-over .pz-deep { display: flex; align-items: center; gap: 6px; min-width: 0; font: 500 var(--ui-size-label)/1.2 var(--ui-font-text); color: var(--ui-ink-dim); white-space: nowrap; }
  #g-over .pz-deep .ui-icon { flex: none; width: 15px; height: 15px; color: var(--trident-gold); }
  #g-over .pz-deep b { flex: none; color: var(--ui-ink); font-weight: 600; }
  #g-over .pz-deep span { display: flex; gap: 7px; min-width: 0; overflow: hidden; }
  #g-over .pz-deep i { font-style: normal; white-space: nowrap; }
  #g-over .pz-deep sub { vertical-align: baseline; margin-left: 1px; font: 700 .85em/1 var(--ui-font-text); color: var(--ui-ink); }
  #g-over .pz-xp { display: grid; grid-template-columns: 1fr auto; align-items: center; gap: 8px; font: 500 var(--ui-size-label)/1 var(--ui-font-text); color: var(--ui-ink-dim); }
  #g-over .pz-xp .ui-bar { height: 8px; }
  /* what you can do: one tile per stat, the number first */
  #g-over .pz-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; overflow-y: auto; min-height: 0; align-content: start; }   /* a long list scrolls inside its card */
  #g-over .pz-stat { display: grid; grid-template-columns: auto 1fr; align-items: center; gap: 3px 4px; padding: 7px 5px 8px 7px; border-radius: 14px; background: #9be8ff12; box-shadow: inset 0 1px 0 #ffffff14; min-width: 0; }
  #g-over .pz-stat i { width: 30px; height: 30px; display: grid; place-items: center; border-radius: 50%; font-style: normal; font-size: 26px; background: radial-gradient(circle at 35% 25%, #ffffff3a, transparent 60%), var(--tint); }
  #g-over .pz-stat[data-g="a"] { --tint: #ffd46c33; } #g-over .pz-stat[data-g="b"] { --tint: #7ef7df2e; } #g-over .pz-stat[data-g="c"] { --tint: #d99cff33; }
  #g-over .pz-stat b { font: 600 19px/1.1 var(--ui-font-display); color: var(--ui-ink); }
  #g-over .pz-stat em { justify-self: end; padding: 3px 6px; border-radius: 999px; background: #7ef7df24; font: 700 12px/1 var(--ui-font-text); font-style: normal; color: var(--ui-mint); }
  #g-over .pz-stat b, #g-over .pz-stat span { grid-column: 1 / -1; }
  #g-over .pz-stat span { font: 500 var(--ui-size-label)/1.15 var(--ui-font-text); color: var(--ui-ink-dim); white-space: nowrap; }
  /* what you carry: a shelf to browse, one Treasure read at a time */
  #g-over .pz-h { display: flex; align-items: baseline; justify-content: space-between; margin: 0; font: 600 var(--ui-size-heading)/1.1 var(--ui-font-display); }
  #g-over .pz-h small { font: 600 var(--ui-size-label)/1 var(--ui-font-text); color: var(--ui-ink-dim); }
  #g-over .pz-ups { display: flex; flex-wrap: wrap; gap: 6px; padding: 4px 4px 6px; margin: -4px; }
  #g-over .pz-shelf { display: flex; flex-wrap: wrap; align-content: flex-start; gap: 6px; overflow-y: auto; flex: 1 1 0; min-height: 108px; padding: 4px 4px 6px; margin: -4px; }   /* never less than two rows of icons: the card grows to fit it, and a long bag scrolls here */
  #g-over .pz-t { transition: transform var(--ui-fast) var(--ui-ease-arrive); position: relative; width: 46px; height: 46px; padding: 0; display: grid; place-items: center; font-size: 34px; border-radius: 14px; cursor: pointer; color: inherit;
    background: radial-gradient(circle at 30% 20%, #ffffff2e, transparent 55%), color-mix(in srgb, var(--r) 16%, #0b1830); border: 1.5px solid color-mix(in srgb, var(--r) 55%, transparent); box-shadow: inset 0 1px 0 var(--ui-glass-spec); }
  #g-over :is(.pz-t, .pz-detail)[data-r="common"] { --r: var(--ui-common); } #g-over :is(.pz-t, .pz-detail)[data-r="rare"] { --r: var(--ui-rare); }
  #g-over :is(.pz-t, .pz-detail)[data-r="upgrade"] { --r: var(--ui-mint); } #g-over :is(.pz-t, .pz-detail)[data-r="epic"] { --r: var(--ui-epic); } #g-over :is(.pz-t, .pz-detail)[data-r="legendary"] { --r: var(--ui-legendary); }
  #g-over .pz-t sub { position: absolute; right: -4px; bottom: -4px; min-width: 18px; height: 18px; padding: 0 4px; box-sizing: border-box; display: grid; place-items: center; border-radius: 9px; background: var(--ui-ink); color: #0b1830; font: 700 12px/1 var(--ui-font-text); }
  #g-over .pz-t[aria-pressed="true"] { transform: translateY(-3px) scale(1.06); border-color: var(--ui-mint); box-shadow: 0 0 0 2px var(--ui-mint), 0 8px 18px #7ef7df40, inset 0 1px 0 var(--ui-glass-spec); }
  #g-over .pz-detail { box-sizing: border-box; flex: none; height: 144px; overflow-y: auto; margin-top: auto; display: grid; grid-template-columns: auto 1fr; column-gap: var(--ui-space-3); align-items: start; padding: var(--ui-space-3); border-radius: var(--ui-radius-m); background: #9be8ff12; box-shadow: inset 0 1px 0 #ffffff14; }
  #g-over .pz-detail > i { font-style: normal; font-size: 34px; line-height: 1; }
  #g-over .pz-detail .n { display: flex; align-items: center; gap: 8px; font: 600 var(--ui-size-body)/1.3 var(--ui-font-text); }
  #g-over .pz-detail .tag { padding: 2px 8px; border-radius: 999px; font: 600 var(--ui-size-label)/1.3 var(--ui-font-text); color: var(--r); background: color-mix(in srgb, var(--r) 16%, transparent); }
  #g-over .pz-detail p { margin: 3px 0 0; font: 400 var(--ui-size-body)/1.4 var(--ui-font-text); color: var(--ui-ink-dim); }
  #g-over .pz-detail .g { margin-top: 5px; font: 600 var(--ui-size-label)/1.4 var(--ui-font-text); color: var(--ui-mint); }
  #g-over .pz-top { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: var(--ui-space-3); }
  #g-over .pz-where { display: flex; align-items: center; gap: var(--ui-space-3); }
  #g-over .pz-where .ui-chip { min-height: 32px; font-size: var(--ui-size-body); }
  #g-over .pz-top .pause-actions { flex-wrap: nowrap; gap: var(--ui-space-2); }
  #g-over .pz-top .pause-resume { order: 3; min-width: 168px; min-height: 48px; }
  /* the sheet deals itself in, then a stat that moved since the last pause rings once (transform and opacity only; Reduce effects: a fade) */
  #g-over .pz-card.ui-enter, #g-over .pz-stat.ui-enter { animation-delay: calc(var(--i, 0) * var(--ui-stagger)); }
  #g-over .pz-stat { position: relative; }
  #g-over .pz-stat.changed::after { content: ''; position: absolute; inset: 0; border-radius: 14px; pointer-events: none; box-shadow: inset 0 0 0 2px var(--ui-mint), 0 0 14px color-mix(in srgb, var(--ui-mint) 40%, transparent); opacity: 0;
    animation: pz-ring calc(var(--ui-slow) * 3) var(--ui-ease-settle) calc(var(--ui-mid) + var(--i, 0) * var(--ui-stagger)); }
  @keyframes pz-ring { 0% { opacity: 0; transform: scale(.94); } 25% { opacity: 1; transform: scale(1.03); } 100% { opacity: 0; transform: scale(1.08); } }
  @keyframes pz-ring-fade { 0%, 100% { opacity: 0; } 25% { opacity: 1; } }
  body.calm #g-over .pz-stat.changed::after { animation-name: pz-ring-fade; }
  @media (prefers-reduced-motion: reduce) { #g-over .pz-stat.changed::after { animation-name: pz-ring-fade; } #g-over .pz-t[aria-pressed="true"] { transform: none; } }
  body.calm #g-over .pz-t[aria-pressed="true"] { transform: none; }
  #g-over .pz-none { margin: 0; color: var(--ui-ink-dim); font: 400 var(--ui-size-body)/1.4 var(--ui-font-text); }
  #g-over .pz-detail .g u { display: block; height: 5px; margin-top: 3px; border-radius: 3px; background: var(--ui-shade); overflow: hidden; }
  #g-over .pz-detail .g u::after { content: ''; display: block; height: 100%; width: calc(var(--k) * 100%); background: var(--ui-mint); }
  @media (max-height: 500px) {
    #g-over > .menu-col { gap: var(--ui-space-2); padding-top: 10px; padding-bottom: 10px; justify-content: flex-start; }
    #g-over .pz-cards { height: calc(100dvh - 76px); }
    #g-over .pz-card { min-height: 0; overflow: hidden; }
    #g-over .pz-top .pause-actions .ui-btn { min-height: 44px; }
    #g-over .keys { display: none; }
    #g-over .pz-card { gap: var(--ui-space-2); padding: 12px; }
    #g-over .pz-h { font-size: var(--ui-size-body); }
    #g-over .pz-face { --face: 68px; }
    #g-over .pz-stat { padding: 5px 7px 6px; gap: 1px 4px; }
    #g-over .pz-stat i { width: 24px; height: 24px; font-size: 21px; }
    #g-over .pz-stat b { font-size: 17px; }
    #g-over .pz-t { width: 44px; height: 44px; }
    #g-over .pz-shelf { min-height: 58px; }   /* one row always shows; the description box below gives way first */
    #g-over .pz-detail { flex: 0 1 112px; min-height: 64px; height: auto; padding: 10px 12px; }   /* the same box for every Treasure: the shelf above never changes height (a long text scrolls in it) */
    #g-over .pz-detail > i { font-size: 28px; }
    #g-over .pz-detail p { font-size: var(--ui-size-label); }
  }
  #g-over .keys { color: var(--ui-ink-dim); font-size: var(--ui-size-label); line-height: 1.9; }
  #g-over kbd { background: var(--ui-glass); border: 1px solid var(--ui-line); border-radius: 4px; padding: 1px 6px; font: inherit; }
  #g-over .touch-only { display: none; }
  body.touch #g-over .touch-only { display: block; }
  body.touch #g-over .desk-only { display: none; }
  /* iPhones can't go full screen from the page: point them at Add to Home Screen (manifest.webmanifest) */
  #g-over .home-tip { display: flex; align-items: center; gap: var(--ui-space-2); padding: 0 0 0 var(--ui-space-3); border-radius: var(--ui-radius-m); background: var(--ui-panel); border: 1px solid var(--ui-line); font: 400 var(--ui-size-label)/1.3 var(--ui-font-text); }
  #g-over.cont .home-tip { display: none; }
  #g-over .app-note { display: flex; flex-direction: column; gap: var(--ui-space-2); max-width: 420px; padding: var(--ui-space-3); border-radius: var(--ui-radius-m); background: var(--ui-panel); border: 1px solid var(--ui-line); font: 400 var(--ui-size-label)/1.3 var(--ui-font-text); }
  #g-over.cont .app-note, #g-over .app-note[hidden] { display: none; }
  #g-over .app-note .row { display: flex; gap: var(--ui-space-2); flex-wrap: wrap; }
  #g-over .home-tip svg { width: 15px; height: 18px; vertical-align: -3px; }
  #g-over .home-tip button { min-width: var(--ui-target); min-height: var(--ui-target); background: none; border: 0; color: var(--ui-ink-dim); font-size: 20px; cursor: pointer; }
  /* Settings (and the Trophies chooser): sheets inside the menu, over its own scrim */
  #g-over .ui-sheet { text-align: left; }
  #g-over .set-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: var(--ui-space-3) var(--ui-space-5); }
  #g-over .set-row { display: flex; align-items: center; justify-content: space-between; gap: var(--ui-space-3); }
  #g-over .set-row .ui-label { color: var(--ui-ink); }
  #g-over .set-easy { grid-column: 1 / -1; }
  #g-over .set-easy p { margin: var(--ui-space-1) 0 0; color: var(--ui-ink-dim); }
  #g-over .set-move, #g-over .set-cloud { margin-top: var(--ui-space-3); }
  #g-over .set-move p, #g-over .set-cloud p { margin: var(--ui-space-1) 0 0; color: var(--ui-ink-dim); }
  #g-over .set-cloud .cloud-code { color: var(--ui-ink); font: 700 var(--ui-size-heading)/1.3 ui-monospace, Menlo, monospace; letter-spacing: .06em; user-select: all; -webkit-user-select: all; }
  #g-over .set-move input, #g-over .set-cloud input { flex: 1 1 160px; font: max(16px, var(--ui-size-body)) var(--ui-font-text); /* 16 px or iPhone zooms in on tap */ min-height: var(--ui-target); box-sizing: border-box; padding: 0 var(--ui-space-3); border-radius: var(--ui-radius-s); border: 1px solid var(--ui-line); background: var(--ui-shade); color: var(--ui-ink); }
  #g-over .set-ver { margin: var(--ui-space-3) 0 0; text-align: center; color: var(--ui-ink-dim); font: 600 var(--ui-size-label)/1.3 var(--ui-font-text); }
  #g-over .trophy-btns { display: grid; gap: var(--ui-space-2); }
  #g-over .trophy-btns .ui-btn { justify-content: flex-start; min-height: 56px; }
  #g-over .trophy-btns .ui-btn[hidden] { display: none; }
  #g-over .career { display: grid; grid-template-columns: 1fr auto; gap: var(--ui-space-1) var(--ui-space-3); margin: var(--ui-space-3) 0 0; font: 600 var(--ui-size-label)/1.3 var(--ui-font-text); }
  #g-over .career dt { color: var(--ui-ink-dim); }
  #g-over .career dd { margin: 0; text-align: right; }
  #g-over .credits { margin: var(--ui-space-3) 0 0; font: 500 var(--ui-size-label)/1.4 var(--ui-font-text); }
  #g-over .credits dt { margin-top: var(--ui-space-3); font: 600 var(--ui-size-label)/1.3 var(--ui-font-text); color: var(--ui-ink-dim); }
  #g-over .credits dd { margin: var(--ui-space-1) 0 0; }
  #g-over .row { display: flex; flex-wrap: wrap; gap: var(--ui-space-2); justify-content: center; align-items: center; margin-top: var(--ui-space-3); }
  /* dev tools: one Dev button; the password opens the rest */
  #g-over .dev-lock, #g-over .dev-btn, #g-over #g-fps { display: none; }
  #g-over.dev-reveal .dev-btn { display: inline-flex; }   /* tapping the version 5 times */
  #g-over.dev-open #g-fps { display: inline; }
  #g-over.dev-ask .dev-lock { display: flex; }
  #g-over.dev-open .dev-btn { display: inline-flex; }
  #g-over.dev-open .dev-lock { display: none; }
  #g-over .menu-dev .ui-seg[aria-label="Group"] { display: flex; }
  #g-over .menu-dev .ui-seg[aria-label="Group"] > button { flex: 1; }
  #g-over .dev-pane { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: var(--ui-space-3); margin-top: var(--ui-space-3); }
  #g-over .dev-pane[hidden] { display: none; }
  #g-over .dev-lock input { font: var(--ui-size-body) var(--ui-font-text); width: 150px; min-height: var(--ui-target); box-sizing: border-box; padding: 0 var(--ui-space-3); border-radius: var(--ui-radius-s); border: 1px solid var(--ui-line); background: var(--ui-shade); color: var(--ui-ink); }
  #g-over .dev-lock input.wrong { border-color: var(--ui-boss); }
  /* the 3, 2, 1 when a phone run resumes: over the held game, under the pause menu */
  #g-count { position: fixed; inset: 0; z-index: 90; display: flex; align-items: center; justify-content: center; pointer-events: none; font: 800 28vmin/1 var(--ui-font-display, var(--ui-font-text)); color: var(--ui-ink); text-shadow: 0 .02em .12em rgba(0, 0, 0, .55); will-change: transform, opacity; }
  #g-count[hidden] { display: none; }
  /* phones play sideways only: held upright, the game is covered until it's turned (iOS can't lock orientation) */
  #g-turn { display: none; position: fixed; inset: 0; z-index: 100; flex-direction: column; align-items: center; justify-content: center; gap: var(--ui-space-3);
    background: var(--ui-deep, #0b1622); color: var(--ui-ink); padding: var(--ui-space-5); text-align: center; }
  #g-turn p { margin: 0; }
  #g-turn .ui-text { color: var(--ui-ink-dim); }
  #g-turn .turn-lock { max-width: 320px; margin-top: var(--ui-space-3); }
  #g-turn .turn-lock[hidden] { display: none; }
  #g-turn .ph { width: 44px; height: 76px; margin-bottom: var(--ui-space-2); box-sizing: border-box; border: 4px solid var(--ui-mint); border-radius: 10px; animation: g-turn 2.8s var(--ui-ease-float) infinite; }
  @keyframes g-turn { 0%, 25% { transform: rotate(0); } 60%, 100% { transform: rotate(-90deg); } }
  /* reduced motion: the phone is already on its side and only fades */
  @keyframes g-turn-fade { 0%, 100% { opacity: 1; } 50% { opacity: .45; } }
  @media (prefers-reduced-motion: reduce) { #g-turn .ph { transform: rotate(-90deg); animation: g-turn-fade 2.4s var(--ui-ease-float) infinite; } }
  body.calm #g-turn .ph { transform: rotate(-90deg); animation: g-turn-fade 2.4s var(--ui-ease-float) infinite; }
  body.upright #g-turn { display: flex; }
</style>
<div id="g-over"><div class="menu-col">
  <h1 class="ui-display title-only">Jelly Run</h1>
  <header class="pz-top pause-only">
    <div class="pz-where"><h2 class="ui-title pause-title">Paused</h2><span class="ui-chip pz-boss" hidden></span></div>
    <div class="pause-actions">
      <button class="ui-btn" data-act="settings">${icon('gear')}Settings</button>
      <button class="ui-btn" data-act="main-menu">${icon('home')}Main menu</button>
      <button class="ui-btn ui-btn--primary pause-resume">${icon('play')}Resume</button>
    </div>
  </header>
  <p class="cont-note"></p>
  <details class="menu-help home-only">
    <summary class="ui-btn ui-btn--ghost"><span class="menu-help-icon" aria-hidden="true">${icon('info')}</span>How to play</summary>
    <p class="menu-loop ui-text">Move and dodge while your jelly attacks automatically. Collect XP to level up, choose upgrades, and find Treasures. Survive the countdown, beat the Boss, and grow into the next act.</p>
  </details>
  <div class="menu-links home-only"><button class="ui-btn ui-btn--ghost" data-act="feedback">${icon('heart')}Send feedback</button><button class="ui-btn ui-btn--ghost" data-act="share-game">${icon('share')}Share Jelly Run</button></div>
  <p class="save-warn ui-text home-only" role="status" hidden>This browser isn't saving progress. Unlocks and runs will be gone when the page closes.</p>
  <p class="welcome-back ui-text home-only" role="status" hidden>Your progress is restored from its backup.</p>
  <button class="resume home-only ui-btn ui-btn--primary" hidden></button>
  <button class="play ui-btn ui-btn--primary title-only">Play</button>
  <div class="app-note home-only" role="status" hidden><span class="app-note-text"></span><div class="row"><button class="ui-btn" data-act="copy-link">Copy link</button><button class="ui-btn" data-act="open-chrome" hidden>Open in Chrome</button><button class="ui-btn ui-btn--ghost" data-act="app-note" aria-label="Hide this notice">Got it</button></div></div>
  <div class="app-note soft-note home-only" role="status" hidden><span class="app-note-text"></span><div class="row"><button class="ui-btn" data-act="soft-note">Play anyway</button></div></div>
  <div class="lock-msg ui-panel" role="alert" hidden>
    <p class="ui-text">The browser didn't let the game use the mouse.</p>
    <div class="row"><button class="ui-btn ui-btn--primary" data-act="lock-retry">Try again</button><button class="ui-btn" data-act="lock-drag">Drag to look</button></div>
    <p class="ui-text lock-how">Drag to look: hold a mouse button and move to turn the camera. <kbd>Esc</kbd> pauses.</p>
  </div>
  <div class="menu-tiles home-only">
    <button class="ui-tile" data-act="book">${icon('book')}Treasure book</button>
    <button class="ui-tile" data-act="trophies">${icon('trophy')}Trophies</button>
    <button class="ui-tile" data-act="creator">${icon('palette')}Change your look</button>
  </div>
  <div class="pz-cards pause-only"></div>
  <div class="home-tip" hidden><span>Full screen: tap Share <svg viewBox="0 0 15 18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M7.5 1v11M3.5 5l4-4 4 4M5 8H1.5v9h12V8H10"/></svg> then <b>Add to Home Screen</b></span><button data-act="home-tip" aria-label="Hide this tip">×</button></div>
  <div class="keys pause-only">
    <div class="touch-only">Left thumb move &nbsp;·&nbsp; right thumb look &nbsp;·&nbsp; jump button</div>
    <div class="desk-only"><kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> move &nbsp; <kbd>Mouse</kbd> look &nbsp; <kbd>Space</kbd> jump &nbsp; <kbd>Esc</kbd> pause</div>
  </div>
</div>
<div class="ver-box title-only"><button class="ver" aria-expanded="false" aria-describedby="ver-log">Version ${BUILD.replace(/^v/, '')}</button>
  <dl class="ver-log" id="ver-log">${VERSIONS.map(([v, s]) => `<dt>${v.slice(1)}</dt><dd>${esc(s)}</dd>`).join('')}</dl></div>
<button class="ui-btn ui-btn--icon menu-gear home-only" data-act="settings" aria-label="Settings">${icon('gear')}</button>
<div class="ui-scrim" hidden></div>
<section class="ui-sheet menu-settings" role="dialog" aria-modal="true" aria-label="Settings" hidden>
  <div class="ui-header"><h2>Settings</h2><button class="ui-btn ui-btn--icon" data-act="sheet-close" aria-label="Close">${icon('close')}</button></div>
  <div class="set-grid"></div>
  <div class="set-cloud">
    <div class="set-row"><span class="ui-label">Cloud save</span><button class="ui-btn" data-act="cloud-copy">Copy code</button></div>
    <p class="cloud-code" aria-label="Your restore code"></p>
    <p class="ui-text cloud-note">Your progress is backed up to this code, and this browser remembers it too. Screenshot it or write it down: on a new or wiped phone, type it here to get your progress back.</p>
    <p class="ui-text cloud-state" aria-live="polite"></p>
    <div class="row"><input name="cloud-code" placeholder="Restore code" autocomplete="off" autocapitalize="characters" spellcheck="false"><button class="ui-btn" data-act="cloud-in">Restore</button></div>
  </div>
  <div class="set-move">
    <div class="set-row"><span class="ui-label">Move progress</span><button class="ui-btn" data-act="move-copy">Copy code</button></div>
    <p class="ui-text">Safari and the home-screen app keep separate progress on a phone. Copy a code in one, then paste it in the other.</p>
    <div class="row"><input name="move-code" placeholder="Paste a code" autocomplete="off" autocapitalize="off" spellcheck="false"><button class="ui-btn" data-act="move-in">Use code</button></div>
    <div class="row"><button class="ui-btn ui-btn--ghost" data-act="move-undo" hidden>Undo last code</button></div>
  </div>
  <button class="ui-btn" data-act="install" hidden>${icon('install')}Install app</button>
  <div class="row dev-lock"><input type="password" name="dev-pass" placeholder="Dev password" autocomplete="off"><button class="ui-btn" data-act="dev-unlock">Unlock</button></div>
  <div class="row"><button class="ui-btn ui-btn--ghost" data-act="feedback">Send feedback</button><button class="ui-btn ui-btn--ghost" data-act="credits">Credits</button></div>
  <div class="row"><button class="ui-btn ui-btn--ghost dev-btn" data-act="dev">${icon('lock')}Dev</button></div>
  <p class="set-ver">Version ${BUILD.replace(/^v/, '')}<span id="g-fps"></span></p>
</section>
${devSheetHtml(icon)}
<section class="ui-sheet menu-fresh" role="dialog" aria-modal="true" aria-label="Start a new run?" hidden>
  <div class="ui-header"><h2>Start a new run?</h2><button class="ui-btn ui-btn--icon" data-act="sheet-close" aria-label="Close">${icon('close')}</button></div>
  <p class="ui-text">Your <span class="fresh-act"></span> will be replaced. Everything you've unlocked is kept.</p>
  <div class="row"><button class="ui-btn ui-btn--primary" data-act="fresh-keep">Keep playing</button><button class="ui-btn" data-act="fresh-go">Start fresh</button></div>
</section>
<section class="ui-sheet menu-credits" role="dialog" aria-modal="true" aria-label="Credits" hidden>
  <div class="ui-header"><h2>Credits</h2><button class="ui-btn ui-btn--icon" data-act="sheet-close" aria-label="Close">${icon('close')}</button></div>
  <dl class="credits">${creditsHtml()}</dl>
</section>
<section class="ui-sheet menu-trophies" role="dialog" aria-modal="true" aria-label="Trophies" hidden>
  <div class="ui-header"><h2>Trophies</h2><button class="ui-btn ui-btn--icon" data-act="sheet-close" aria-label="Close">${icon('close')}</button></div>
  <div class="trophy-btns"><button class="ui-btn" data-act="achievements">${icon('medal')}Achievements</button><button class="ui-btn" data-act="tridents" hidden>${icon('trident')}Tridents</button><button class="ui-btn" data-act="stubs" hidden>${icon('ticket')}Ticket stubs</button><button class="ui-btn" data-act="pieces" hidden>${icon('book')}Pieces</button><button class="ui-btn" data-act="board">${icon('trophy')}Leaderboard</button></div>
  <dl class="career" aria-label="Career totals" hidden></dl>
</section></div>
<div id="g-count" aria-hidden="true" hidden></div>
<div id="g-turn" role="alert"><div class="ph"></div><p class="ui-title">Turn your phone sideways</p><p class="ui-text">Jelly Run plays in landscape</p><p class="ui-text turn-lock" hidden></p></div>`;
document.body.appendChild(ui);
const overlay = ui.querySelector('#g-over');
// a phone's frame-rate cap: look.css's default (60) unless the player picked the other in the menu
const FPS_STORE = 'jellyrun.fps', FPS_CHOICES = [30, 60];
let phoneFps = LOOK.num('phone-fps', 60);
try { const f = +localStorage.getItem(FPS_STORE); if (FPS_CHOICES.includes(f)) phoneFps = f; } catch {}
// Settings' Text size (Normal or Large): ui-kit.css scales every kit size on html[data-text-size="large"]
const TEXT_KEY = 'jellyrun.textSize';
let textSize = 'normal';
try { if (localStorage.getItem(TEXT_KEY) === 'large') textSize = 'large'; } catch {}
document.documentElement.dataset.textSize = textSize;

const plan = APT.plan.filter(([name]) => stage.rooms.includes(name));
const hud = new Hud(plan, stage.doorways);
hud.mount(ui);
const fx = new Fx(scene, camera);
listenFrom(camera);   // hits and kills are heard from the bug's side of the screen (sfx.js heardAt)
fx.mount(ui);
const menus = new UI(ui);
initUiJuice();
const creator = new Creator({
  photograph: l => jellyPortrait(renderer,l,{size:960,room:1.52,turn:0.5-camSys.spin}),
  portrait: l => jellyPortrait(renderer,l,{size:112,room:1.22,turn:0.5}),
  onChange: (look, key) => {
    if (key === 'name') {
      state.look = normalizeLook(look);
      player.avatar.look[key] = state.look[key];
    } else applyLook(look);
    if (!juice.calm && key !== 'name' && key !== 'mood') {
      if (key === 'mouth' || key === 'eyes') player.avatar.joy();
      else if (key === 'top') player.avatar.land(0.6);
      else player.avatar.pulse(0.45);
    }
  },
  onFrame: key => {
    camSys.focusLook(key);
    mainMenu.previewRoom = key === 'run';
    mainMenu.previewMood = key === 'mood';
    mainMenu.previewTime = 0.12;
  },
  onDone: l => {
    if (JSON.stringify(player.avatar.look) !== JSON.stringify(l)) applyLook(l);
    saveLook(l); warmLook();
    closeCreator();
  },
  onCancel: l => { applyLook(l); closeCreator(); },
  onPreview: (l, hop) => showLook(l, hop && !juice.calm),
  // a piece just bought or claimed: the jelly cheers and does a short happy spin (none under Reduce effects)
  onBought: () => { if (juice.calm) return; player.avatar.joy(); mainMenu.happy = LOOK.num('creator-buy-spin', 0.7); },
});
creator.mount(ui);
// the jelly type pick screen (pick-screen.js), shown by the title's Play while jelly types are switched on
TYPE_PICK.start = savedJelly();
const picker = new TypePicker({ calm: () => juice.calm, look: () => state.look, portrait: (id, turn) => jellyPortrait(renderer, state.look, { turn, room: LOOK.num('pick-portrait-room', 1.3) }), live: new AttackPreview(renderer, () => gfx.quality) });
picker.mount(ui);
// "Where will you wake?", the pick between the apartment and the new world (world-pick.js), after the jelly's. Its file and
// pictures load only as the jelly pick opens (a first-time player has none: once the title is up). A new world's later act opened on purpose (?shore=1) plays that act; one
// reloaded after its run was over (its address has the land's own number, and nothing is carried) picks a world as the title does
let worlds = null, worldsWait = false;
const strayed = () => wildAct() > 1 && !run.carry && APT.seed === EXPERIMENTS[pageWorld()] && !devSession();
const worldsOpen = () => LIGHT_OPEN && stage.id === 1 && (wildAct() < 2 || strayed());
async function loadWorlds() {
  if (worlds) return worlds;
  const { WorldPicker } = await import('./world-pick.js');
  if (!worlds) { worlds = new WorldPicker(renderer, { calm: () => juice.calm || fx.reducedMotion.matches }); worlds.mount(ui); window.worlds = worlds; }
  return worlds;
}
const picking = () => picker.isOpen || !!worlds?.isOpen;   // a pick screen covers the whole game

// --- World --------------------------------------------------------------------------
const ARENA = APT.arena || null;       // an act in a built arena (act 4's concert: boot.js), not the apartment
const JUNGLE = APT.jungle || null, BUILT = ARENA || JUNGLE;   // act 1's test jungle (?jungle=1: jungle.js), and either kind of place that isn't the apartment
if (!BUILT) await applyLayout(APT.root, stage.id);   // your saved furniture edits for this act (dev layout editor), copies and props too
// Night: the room is lit by its own lamps (warm pools, dark corners). The image-based fill the
// apartment ships with brightened everything to daylight, so it's turned almost all the way
// down; a faint warm haze gives the far side of the room some depth.
// Each act can set its own mood: `--<name>-act<n>` in look.css wins over `--<name>` (the fill, the sky, the haze
// and the colour grade).
const place = JUNGLE ? 'jungle' : `act${stage.id}`;
const actNum = (n, d) => LOOK.num(`${n}-${place}`, LOOK.num(n, d));
const actColor = (n, d) => LOOK.color(`${n}-${place}`, LOOK.color(n, d));
scene.environmentIntensity = actNum('night-fill', 0.12);
BAKED_AO.uniforms.liteEnv.value = scene.environmentIntensity * LOOK.num('lite-env', 1);
scene.background = new THREE.Color(ARENA ? LOOK.color('arena-background', '#030611') : actColor('night-sky', '#05060c'));
scene.fog = ARENA ? new THREE.FogExp2(LOOK.color('arena-background', '#030611'), LOOK.num('arena-haze', 0.3))
  : new THREE.FogExp2(actColor('haze-color', '#0c0604'), actNum('haze', 0.14));
readMist(actNum, actColor, !!BUILT || EXPERIMENTS.mist === 0);   // the ground mist over the rooms' floors (mist.js); the arena has none
if (!ARENA) {
  GRADE.gain.set(actColor('grade-gain', '#ffffff')); GRADE.lift.set(actColor('grade-lift', '#000000')); GRADE.sat = actNum('grade-sat', 1);
  GRADE.shadow.set(actColor('grade-shadow', '#ffffff')); GRADE.highlight.set(actColor('grade-highlight', '#ffffff')); GRADE.split = actNum('grade-split', 0); GRADE.grain = actNum('grade-grain', 0);
  gradeContrast(LOOK.nums(`grade-darks-${place}`, [0.03, 1]), actNum('grade-mids', 1));
  GRADE.far = actNum('dof-far', 0); GRADE.farRamp = actNum('dof-far-ramp', 1); GRADE.farBlur = actNum('dof-far-blur', 1);
}
// A stage with a `sky` (act 4's dawn) reads `--<sky>-*` from look.css instead of the night's values: each
// at the night's first clock minute, and `-late` at its last. setNight (below) moves them along.
const SKY = !BUILT && stage.sky || null;
const SKY_STEP = { fill: 0, haze: 0, sky: new THREE.Color(), hazeColor: new THREE.Color(), mistColor: new THREE.Color(), mistLate: new THREE.Color() };
function skyNow(t) {
  const mix = (n, d) => LOOK.num(`${SKY}-${n}`, d) + (LOOK.num(`${SKY}-${n}-late`, d) - LOOK.num(`${SKY}-${n}`, d)) * t;
  const tint = (out, n) => out.set(LOOK.color(`${SKY}-${n}`, '#000000')).lerp(new THREE.Color(LOOK.color(`${SKY}-${n}-late`, '#000000')), t);
  SKY_STEP.fill = mix('fill', 0.12); SKY_STEP.haze = mix('haze', 0.14);
  BAKED_LIGHT.uniforms.lbDayK.value = mix('daylight', 0);   // act 4's baked daylight picture (baked-light.js)
  tint(SKY_STEP.sky, 'sky'); tint(SKY_STEP.hazeColor, 'haze-color');
  scene.environmentIntensity = SKY_STEP.fill;
  BAKED_AO.uniforms.liteEnv.value = SKY_STEP.fill * LOOK.num('lite-env', 1);
  scene.background.copy(SKY_STEP.sky);
  scene.fog.density = SKY_STEP.haze; scene.fog.color.copy(SKY_STEP.hazeColor);
  setMist(mix('mist', 0), SKY_STEP.mistColor.set(LOOK.color(`${SKY}-mist-color`, '#000000')).lerp(SKY_STEP.mistLate.set(LOOK.color(`${SKY}-mist-color-late`, '#000000')), t));   // the mist thins and warms with the dawn
}
if (!BUILT) dressSet(scene, APT.root, { tvScreensaver: !!stage.tvScreensaver && EXPERIMENTS.ambient !== 0 });   // detailed TV / soundbar / shower curtain replace the flat baked ones
prepareApartment(APT, stage);
if (!BUILT) APT.lightMapped = mapPieces(APT.root, APT.bakedLight && BAKED_LIGHT.meta);   // the big pieces' own light maps (piece-light.js), before the collision world and the batches take their vertices
const world = new World(scene, { staticScene: true });
// the arena's invisible solids (its continuous floor, the jump-safe rails, the Encore's stage) collide
if (BUILT) for (const m of BUILT.solids) if (m.userData.noCollide) world.addCollider(m, false);
addStageWalls(world, stage, scene);
if (stage.details === 'bathroom') {   // after the collision world: decoration only
  addBathroomDetails(scene);
  const wide = stage.boss.set?.stretch?.[0]?.z[1];
  if (wide) addBathroomDetails(scene, wide).visible = false;   // the widened tub's, shown for the fight (boss-set.js)
}
// Dendi the cat (src/cat.js): he shows up for the boss finish (see the scene below), then goes
// back. A stage with a `cat` (acts 1 and 4: on the cat scratcher) has him asleep there all
// night; elsewhere, and with ?ambient=0, he waits hidden.
const catHome = !BUILT && EXPERIMENTS.ambient !== 0 ? stage.cat : null;
const dendi = addDendi(scene, catHome ? new THREE.Vector3(...catHome.at) : new THREE.Vector3(), catHome?.yaw || 0,
  { hidden: !catHome, asleep: !!catHome, calm: () => juice.calm || fx.reducedMotion.matches });
if (catHome) world.addCollider(dendi.collider, false);
if (APT.bakedAO || APT.bakedLight || stage.sun) [APT.root, ...scene.children.filter((o) => DRESSED.includes(o.name) || o.userData.standInOf)].forEach(shadeWithBakedAO);   // corners shadowed from the bake (baked-ao.js), the set dressing's stand-ins too: Low and Medium skip N8AO; the patch also lights a stage's sun and the shell's baked light (baked-light.js)
const raining = !!stage.rain && !BUILT && EXPERIMENTS.ambient !== 0;   // rain on the windows (rain.js): act 1 only
if (raining) addRain(APT.root);   // (after the bake's patch, which it wraps)
const statics = new StaticBatches(scene, camera, IS_TOUCH ? FIRM : null);   // the furniture drawn a material at a time (static-batch.js)
const ambient = new Ambient(() => juice.calm, Object.keys(stage.doors || {}).filter((id) => typeof stage.doors[id] === 'number').map((id) => 'door-' + id), (x, z) => plan.some(([, poly]) => inPoly(x, z, poly)));   // plants that sway, glasses that shiver, ornaments, doors and bottles (ambient.js): marked before the batches copy their vertices; ajar doors drift
bus.on('stir', ({ kind, name, pos, k }) => { if (kind === 'key') return sfx.keyTap(); if (kind === 'hinge') sfx.doorRattle(k); ambience?.stir(name, pos, ambListener); });   // a door's rattle, the wind chime's notes
if (!BUILT) { ambient.mark(APT.root); scene.children.filter((o) => DRESSED.includes(o.name) || o.userData.standInOf).forEach((o) => ambient.mark(o)); statics.add(APT.root); freeze(APT.root); }   // the furniture holds still: no matrix work each frame (movers call markMoved)
const floorLight = !BUILT && EXPERIMENTS.ambient !== 0 ? new FloorLight(APT.root, stage.floorLight, () => ambient.calm(), () => AMBIENT.uniforms.ambientTime.value) : null;   // the screens' and the night light's pools on the floor (floor-light.js)
const powered = !BUILT && EXPERIMENTS.ambient !== 0 && (stage.status?.length || stage.smoke?.length) ? new Powered(APT.root, stage, { calm: () => ambient.calm(), low: () => gfx.quality === 'low' }) : null;   // the little lights on what is plugged in, the smoke off what burns (powered.js)
const cityTime = APT.skylineAtlas && addSkyline(scene, [1.5, 5.5], APT.skylineAtlas, { haze: raining ? LOOK.num('rain-haze', 0.09) : 0 });
function setNight(minutes) {
  cityTime?.(minutes);
  if (SKY) skyNow(THREE.MathUtils.clamp((minutes - stage.clock[0]) / (stage.clock[1] - stage.clock[0]), 0, 1));
}
setNight(stage.clock[0]);

applyVentLayout(stage.vents, stage.id);   // vents moved in the layout editor (baked, then your own)
const traversal = new Traversal(scene, stage);
const input = new Input(renderer.domElement);
const player = new Player(world, CONFIG.player);
if (JUNGLE) player.hills = JUNGLE.ground || JUNGLE.land.at;   // steep ground stops it (player.js footing); the Boss's Hollow has its own floor
scene.add(player.mesh);
const tpc = new ThirdPersonCamera(camera, world, CONFIG.camera);
tpc.hills = stage.hills || null;
tpc.conceal = (node, on) => statics.conceal(node, on);
// the processor drawing instead of a graphics card (acceleration off): start on Low, say so on the title (showGpuNote).
// (not in the test browser, which always draws in software)
const SOFT = !navigator.webdriver && softwareRenderer(gpuName(renderer.getContext()));
const START_TIER = SOFT ? 'low' : IS_TOUCH ? 'medium' : 'high';
const bakedContacts = !!APT.bakedAO || !!JUNGLE || !!(ARENA && IS_TOUCH);
if (Graphics.wantsAO(START_TIER, bakedContacts)) await loadN8AO();   // (a phone in a baked room never does; a desktop on Low or Medium loads it once Play works)
const gfx = new Graphics(renderer, scene, camera, START_TIER, bakedContacts, EXPERIMENTS.shimmer ? traversal.air.heatScene : null);   // phones start on Medium so Low is a choice, not a default
fx.low = () => gfx.quality === 'low';
fx.ground = (p) => world.groundBelow(p);   // remains that fall past a table's edge land on the floor below (death-remains.js)
fx.hitBetween = (a, b) => world.hitBetween(a, b);   // and bounce off walls and furniture sides on the way
fx.cue.watch(player, world);   // the off-screen Shot edge cue measures against the jelly and the walls (shot-cue.js)
picker.painter = new AuraPainter(renderer, () => gfx.quality);   // the pick screen's side cards drawn in shaders
// Phones light the room with a few shared lights instead of every lamp (light-slots.js). Made
// before the shaders are built (warmUp) so they're built for this light count, once.
const slotCount = BUILT ? 0 : IS_TOUCH ? (EXPERIMENTS.lights ?? LOOK.num('phone-lights', 6)) : LOOK.num('desktop-lights', 0);   // the arena has no lamps
const lightSlots = slotCount > 0 ? new LightSlots(scene, slotCount, { fade: LOOK.num('light-fade', 0.5), reach: LOOK.num('light-reach', 1.5) }) : null;
if (lightSlots) APT.lights.rescan();
const air = BUILT ? null : new AirLight(scene, stage, { low: () => gfx.quality === 'low', calm: () => juice.calm });   // lamp halos and dust in the light (air-light.js)
window.air = air;
const enemies = new Enemies(scene, world, fx);
if (JUNGLE) enemies.crawl = fx.crawl = fx.ice.crawl = JUNGLE.crawl;   // on its hills every walking bug holds on to any slope (bug-crawl.js)
if (JUNGLE) fx.landing = new LandingMarks(fx, world, JUNGLE);   // the wet mark the jelly lands in there
if (!ARENA) {
  enemies.nav = new BugNav(world, plan, stage, enemies.crawl);   // the bugs' floor map (bug-nav.js): built during the warm-up below
  // kept in the browser between visits (nav-store.js), but not by stories and the bench (each starts from a built map), a dev tab or the layout editor
  if (!JUNGLE && !['story', 'stories', 'bench'].some((k) => new URLSearchParams(location.search).has(k)) && !devSession() && !peekAction()?.layout) enemies.nav.store = navStore(stage.id);
}
const lash = new Lash(scene, enemies, fx);
{ const glass = scene.getObjectByName('Floor mirror glass'); if (glass) gfx.mirror = new FloorMirror(glass, { gfx, enemies, statics, rooms: [APT.root, ...scene.children.filter((o) => DRESSED.includes(o.name) || o.userData.standInOf)] }); }   // act 3's bedroom mirror, live on High and Medium (mirror.js)
lash.getRig = () => player.avatar?.tentacles || null;
const xpDrops = new XpDrops(scene, world);

function showLook(l, hop) {
  player.setAvatar(drawnBigger(buildCharacter(normalizeLook(l), CONFIG.player.height)));
  if (hop) player.avatar.land(1.2);
}
function applyLook(l, hop) {
  state.look = normalizeLook(l);
  showLook(state.look, hop);
}
function saveLook(l) {
  try { localStorage.setItem(LOOK_KEY, JSON.stringify(l)); } catch {}
}
applyLook(state.look);
// a new look's shaders, and its Mirage's, are built here behind the menu, not when a Mirage first stands in a run
function warmLook() { run.mirage.prepare(); GAME.compile(); }

// A song with a recording (song-track.js TRACKS: the Encore's) only ever plays that recording, loaded once
// audio starts (silent if the file won't load: Chan wants no other track there); its beat is what a boss on
// the beat reads (`song`)
const tracks = {};
if (stage.arena) for (const name in TRACKS) if (!isBed(TRACKS[name])) fetchTrack(TRACKS[name]).catch(() => {});   // the file downloads while the act loads (not the acts' beds)
// It loads once sound is on: a phone reloaded into the arena makes its audio before the tap that turns it
// on, and decoding into that silent context could hang (song-track.js `wait` tries it again).
function trackFor(name) {
  const A = audio(), T = TRACKS[name];
  if (!A || !T || (!tracks[name] && A.ctx.state !== 'running')) return null;
  if (!tracks[name]) { const t = tracks[name] = { track: new SongTrack(A.ctx, A.music, T), state: 'loading' }; t.track.load().then((ok) => { t.state = ok ? 'ready' : 'failed'; t.track.loaded?.then(() => { t.state = 'ready'; }); }); }   // (a decode that lands after load() gave up still plays)
  return tracks[name];
}
// The run's beat source: loading or unavailable audio lets the boss (and the run) keep its own time.
// With no recording playing, it is the synthesized song's (act 4's "Sunrise Set").
// Only a recording knows its breakdown and drop.
const song = {
  playing: null,
  beat() { if (audio()?.ctx.state !== 'running') return undefined; const t = this.playing; if (!t) return music?.beatNow() ?? undefined; if (t.state === 'loading') return null; return t.state === 'ready' ? (t.track.beatNow() ?? null) : undefined; },
  quiet(b) { return this.playing?.state === 'ready' && this.playing.track.quiet(b); },
  drop(b) { return this.playing?.state === 'ready' && this.playing.track.drop(b); },
  // from beat `at` (a bar line ahead), the recording jumps to its bar `name` (song-track.js `seeks`); the beat counts on
  seek(at, name) { return this.playing?.state === 'ready' && this.playing.track.seek(at, name); },
};
const run = new Run({
  scene, stage, plan, world, player, cfg: CONFIG.player, enemies, lash, xpDrops, gfx,
  traversal, hud, ui: menus, fx, tpc, input, setNight, touch: IS_TOUCH, apartment: APT.root,
  carry: carried(),                    // a later act: the run so far (stages.js)
  seed: APT.seed,                      // a new world's: which land it grew (boot.js)
  arena: ARENA, song,                  // act 4's built arena and the song its boss plays to (encore.js)
});
wireFeedback(fx, targetId => {
  for (const [enemy, burn] of run.bubbles.burning) if (enemy.id === targetId && burn.t > 0) return true;
  return false;
});

// The leaderboard (leaderboard.js): runs post their score when they end; the pause menu shows it
const board = new Leaderboard();
// only the game's own site keeps feedback: the buttons wait hidden until the board says it is on that site
overlay.querySelectorAll('[data-act="feedback"]').forEach((b) => { b.hidden = true; });
Promise.resolve(board.ready).then(() => { if (board.web) overlay.querySelectorAll('[data-act="feedback"]').forEach((b) => { b.hidden = false; }); }, () => {});
run.board = board;
run.onFirstMove = () => visit.mark('move');   // the visit row's last step (visit.js)
run.telemetryDisabled = ['story', 'stories', 'bench'].some((k) => new URLSearchParams(location.search).has(k));
addEventListener('online', () => { void board.runLog?.flush(); });
// the end-of-run screen's Try again and the pause menu's Main menu: back to act 1's menu (a later act reloads into act 1, the new world into the apartment's)
run.onMainMenu = () => {
  if (run.wild) { run.keepProgress(); goToWorld(null); return; }
  if (stage.id > 1) { goToAct(1); return; }
  run.start();
  mainMenu.show();
  if (document.pointerLockElement) document.exitPointerLock();
  overlay.hidden = false;
};
run.playerBody = () => state.look.body;
addEventListener('pagehide', () => { run.flushFeats(); run.recordRun('in-progress'); run.keepProgress(); });   // a reload comes back to this act as it stands
run.playerLook = () => state.look;
run.onWear = (key, id) => { applyLook({ ...state.look, [key]: id }); saveLook(state.look); warmLook(); };   // an award's reveal: Wear it now
run.shareFace = (look) => jellyPortrait(renderer, look, { size: 768 });   // the share card's big one, drawn on its tap (share-card.js)
run.jellyFace = (look) => jellyPortrait(renderer, look);   // each player's jelly by their score (leaderboard, jelly-portrait.js)

// Desktop plays with the mouse locked to the game; phones use on-screen controls
if (IS_TOUCH) {
  document.body.classList.add('touch');
  tpc.distance = LOOK.num('camera-distance-phone', 0.595);
}
input.touchOnly = IS_TOUCH;
// The browser can refuse the lock (Chrome just after Escape, a page inside another page) or never answer: then the
// menu says so and offers Try again, or Drag to look (no capture: the camera turns while a mouse button is held)
const lockMsg = overlay.querySelector('.lock-msg'), DRAG_KEY = 'jellyrun.dragLook', LOCK_WAIT_MS = 1000;
let lockTry = 0, lockWait = 0;
const lockRefused = (t) => { if (t === lockTry && !document.pointerLockElement && !overlay.hidden) { lockMsg.hidden = false; placeCard.close(); } };   // only the latest try's answer counts
function lockPointer() {
  if (input.drag) return;
  const t = ++lockTry, canvas = renderer.domElement;
  clearTimeout(lockWait);
  lockMsg.hidden = true;
  if (!canvas.requestPointerLock) return lockRefused(t);
  lockWait = setTimeout(() => lockRefused(t), LOCK_WAIT_MS);
  try { canvas.requestPointerLock()?.catch?.(() => lockRefused(t)); } catch { lockRefused(t); }
}
document.addEventListener('pointerlockerror', () => lockRefused(lockTry));
function dragLook() {
  input.drag = true;
  document.body.classList.add('drag-look');
  lockTry++; clearTimeout(lockWait); lockMsg.hidden = true;   // a late answer to the last try is ignored
  try { sessionStorage.setItem(DRAG_KEY, '1'); } catch {}   // the next act (a page reload) plays the same way
}
try { if (sessionStorage.getItem(DRAG_KEY) && !IS_TOUCH) { input.drag = true; document.body.classList.add('drag-look'); } } catch {}
function play() {
  unlockAudio();
  visit.mark('play');
  if (!IS_TOUCH && !input.drag) { lockPointer(); return; }
  overlay.hidden = true;
  mainMenu.launch();
  inPlay();
  goFull();
}
// The title's Play. A returning player picks a jelly type (pick-screen.js), then a world (world-pick.js); a first-time
// player's run is Normal (first-run.js), so they pick only the world. Pausing mid-run and Play resumes as before.
// A run kept from another visit (Continue act N) is asked about first, and only let go once the new run is really
// in play (inPlay): a Back, a cancelled pick or a mouse lock that never came leaves it there to continue.
let forgetOnPlay = false, freshGo = null;   // freshGo: what Start fresh begins, once the jelly and the world are picked
function inPlay() {
  placeCard.close();
  saveWarn.hidden = welcomeBack.hidden = true;
  if (!forgetOnPlay) return;
  forgetOnPlay = false;
  if (JUNGLE) forgetWild(); else forgetRun();
  showKept();
}
function startRun(fresh = false) {
  if (worldsWait) return;   // the pick of a world is on its way
  const begin = (fresh = false) => { if (fresh && wildAct() < 2) forgetOnPlay = true; play(); endContinue(); tellSilent(); };   // fresh: a new run from the title (not a Resume, nor a run picked up). A later act opened by its own address replaces no kept run
  if (stage.id !== 1 || !mainMenu.home || overlay.classList.contains('cont')) return begin();
  // a run kept in the world picked is asked about, once it's known which: each world keeps its own
  const kept = (wild, go = null) => {
    const k = wild ? keptWild() : keptRun();
    if (!k || fresh) return false;
    freshGo = go; sheets.fresh.dataset.world = wild ? 'wild' : 'apartment';
    sheets.fresh.querySelector('.fresh-act').textContent = wild ? `run in ${the(k.place)}` : `act ${k.act} run`; openSheet('fresh');
    return true;
  };
  if (!worldsOpen() && wildAct() < 2 && kept(!!JUNGLE)) return;
  const choose = (id) => { TYPE_PICK.start = id; if (picksType()) saveJelly(id); if (run.resumed || run.jelly !== id || JSON.stringify(run.pressures) !== JSON.stringify(runPressures(id, { easy: easyChosen() }))) run.start(); begin(true); };   // a kept run picked up behind the title, a new type, or its Deep End changed since this run was readied: start it again
  const wake = (id, onBack) => {   // a world, then: this page's starts the run here, the other is another page that goes straight into play
    TYPE_PICK.start = id; if (picksType()) saveJelly(id);
    worldsWait = true;
    const take = (world) => {
      const wild = world === 'wild', go = () => ((wild ? wildAct() === 1 : !JUNGLE) ? choose(id) : goToWorld(wild ? 'jungle' : null, { continue: true, fresh: true }));
      if (!kept(wild, go)) go();
    };
    loadWorlds().then((W) => { worldsWait = false; picker.close(); W.open({ onBack, onPick: take }); },
      () => { worldsWait = false; take(JUNGLE ? 'wild' : 'apartment'); });   // the screen wouldn't load: the world this page is
  };
  if (!picksType()) { if (worldsOpen()) wake('normal', () => {}); else choose('normal'); return; }   // (Back from the worlds is the title)
  const pick = () => picker.open({ start: TYPE_PICK.start, onPlay: worldsOpen() ? (id) => wake(id, pick) : choose, onBack: () => {} });
  if (worldsOpen()) loadWorlds().then((W) => W.preload(), () => {});
  pick();
}
function pause() {
  if (menus.open || state.mode !== 'play') return;
  mainMenu.cancelLaunch();
  countStop();
  openVoice?.stop();   // (its tail too, past the opening)
  input.dragging = false;   // Drag to look: a button held as the menu opens doesn't turn the camera after Resume
  overlay.hidden = false;
}
// As on the gameplay controls, cancel native two-thumb gestures on iOS.
// Keep single touches native so menu buttons and scrolling continue to work.
overlay.addEventListener('touchstart', (e) => {
  if (!overlay.classList.contains('menu-home') && e.touches.length > 1 && e.cancelable) e.preventDefault();
}, { passive: false });
const touch = new TouchControls(input, { onPause: pause });
touch.mount(ui);
// on an iPhone in the browser (not already opened from the home screen), say how to play full screen
// a browser that keeps nothing (storage blocked, a private window that's full): said on the title once a tab, so lost progress
// is no surprise; tested at load and each time the title shows (showKept), so storage that fills up mid-visit is caught too
const saveWarn = overlay.querySelector('.save-warn');
function checkSaving() {
  try { localStorage.setItem('jellyrun.probe', '1'); localStorage.removeItem('jellyrun.probe'); return; } catch {}
  let seen = false; try { seen = !!sessionStorage.getItem('jellyrun.saveWarned'); sessionStorage.setItem('jellyrun.saveWarned', '1'); } catch {}
  if (!seen) saveWarn.hidden = false;
}
checkSaving();
// in another app's browser (Instagram…): a notice that doesn't block play; hidden for the rest of the session once dismissed
// the title's Share: the share sheet where there is one, else the tagged link copied
async function shareGame(btn) {
  const url = shareUrl('share-title');
  try { if (navigator.share) { await navigator.share({ title: 'Jelly Run', text: 'A jellyfish roguelike in a real apartment.', url }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
  try { await navigator.clipboard.writeText(url); btn.lastChild.textContent = 'Link copied'; } catch { btn.lastChild.textContent = 'Copy: jellyrun.org'; }
}
const appNote = overlay.querySelector('.app-note'), APP_URL = 'https://jellyrun.org';
function showAppNote(ua = navigator.userAgent) {
  const app = inAppBrowser(ua);
  let off = false; try { off = !!sessionStorage.getItem('jellyrun.appNote'); } catch {}
  appNote.hidden = !app || off;
  if (!app) return;
  appNote.querySelector('.app-note-text').textContent = `You're in ${app}'s browser. Progress saved here stays here. Open jellyrun.org in Safari or Chrome for full screen and a kept save.`;
  appNote.querySelector('[data-act="open-chrome"]').hidden = !chromeLink(ua);
}
showAppNote();
// the browser draws on the processor (SOFT): said on every visit until acceleration is on; Play anyway hides it for this page
const gpuNote = overlay.querySelector(".soft-note");
function showGpuNote(soft = SOFT, ua = navigator.userAgent) {
  gpuNote.hidden = !soft;
  if (soft) gpuNote.querySelector('.app-note-text').textContent = `Your browser isn't using your graphics card, so Jelly Run will run slowly. ${accelHint(ua)}`;
}
showGpuNote();
// a save the server remembered came back (cloud-save.js rememberSave, or the page loaded again for it below): said on the title once
const welcomeBack = overlay.querySelector('.welcome-back');
function sayWelcome() {
  try { welcomeBack.hidden = !(welcome.back || sessionStorage.getItem('jellyrun.welcomeBack')); sessionStorage.removeItem('jellyrun.welcomeBack'); } catch {}
}
sayWelcome();
const homeTip = overlay.querySelector('.home-tip'), HOME_TIP_KEY = 'jellyrun.homeTip';
let homeTipOff = false; try { homeTipOff = localStorage.getItem(HOME_TIP_KEY) === 'off'; } catch {}
homeTip.hidden = !/iPhone|iPod/.test(navigator.userAgent) || navigator.standalone || matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || homeTipOff;
// where the browser can install the game as an app (Chrome, Edge: manifest.webmanifest), offer it on the title screen too;
// Chrome's own install bar still shows, and the button goes once the game is installed or the offer is used
const installBtn = overlay.querySelector('[data-act="install"]');
let installOffer = null;
addEventListener('beforeinstallprompt', (e) => { installOffer = e; installBtn.hidden = false; });
addEventListener('appinstalled', () => { installOffer = null; installBtn.hidden = true; });
// held upright: the turn-sideways cover goes over everything and the run holds still under it, so nothing
// hits the jelly unseen. A phone is a touch screen whose short side is under 600 px, read from the screen,
// not the page: iOS can keep the page at its landscape width after the phone turns back upright.
const turnLock = ui.querySelector('#g-turn .turn-lock');
const lockLine = (ua = navigator.userAgent) => /iPhone|iPad|iPod/.test(ua) ? 'Still upright? Swipe down from the top right corner and tap the rotation lock to turn it off.'
  : /Android/.test(ua) ? 'Still upright? Swipe down from the top and turn on Auto-rotate.' : 'Still upright? Turn off your phone\'s rotation lock.';
const portrait = matchMedia('(orientation: portrait)');
const upright = {
  test: null,   // stories hold the phone one way or the other (phone/held-upright-...)
  get matches() {
    if (this.test !== null) return this.test;
    const type = screen.orientation?.type;
    return IS_TOUCH && Math.min(screen.width, screen.height) < 600 && (type ? type.startsWith('portrait') : portrait.matches);
  },
  on: false,     // as last read: the frame loop asks every frame
  hintMs: 4000,  // upright this long with no turn: the cover says how to switch rotation lock off
  update() {
    if (this.matches === this.on) return;
    document.body.classList.toggle('upright', this.on = !this.on);
    visit.upright(this.on);
    if (this.on) pause(); else placeCard.begin();   // (the new world's card, tapped while it was upright)
    this.arm();
  },
  arm() {   // (also at load: a phone that opens upright gets the line too)
    clearTimeout(this.hint); turnLock.hidden = true;
    if (this.on) this.hint = setTimeout(() => { turnLock.textContent = lockLine(); turnLock.hidden = false; }, this.hintMs);
  },
};
document.body.classList.toggle('upright', upright.on = upright.matches);   // the title is already up
upright.arm();
visit.upright(upright.on);
const turned = () => upright.update();
screen.orientation?.addEventListener?.('change', turned);
portrait.addEventListener('change', turned);
addEventListener('resize', turned);
window.upright = upright;
upright.lockLine = lockLine;
run.onResume = () => { if (!IS_TOUCH && document.pointerLockElement !== renderer.domElement) lockPointer(); };   // a pick keeps the mouse held: asking again would show the browser's banner again

// --- Modes: 'play' (paused while a menu is up), 'creator' and 'layout' --------------
const mainMenu = new MainMenu({ overlay, player, camera, gfx, scene, height: CONFIG.player.height, calm: () => juice.calm, board,
  onPoke: () => { unlockAudio(); sfx.pop(); },
});
board.onChange = () => mainMenu.refreshGreeting();
if (stage.id !== 1 || (wildAct() > 1 && carried()) || peekAction()?.continue || peekAction()?.duel || peekAction()?.roam || peekAction()?.boss || peekAction()?.layout) {
  mainMenu.home = false; overlay.classList.remove('menu-home');
}
let bossScene = null;
// A phone's Resume holds the run still for 3, 2, 1 (thumbs may already rest on the controls); picks don't
const countEl = document.getElementById('g-count'), count = { left: 0, shown: 0 };
function countStart() {
  count.total = count.left = LOOK.num('resume-countdown', 1.5); count.shown = 0;
  countEl.textContent = ''; countEl.hidden = false;   // (no stale number for a frame)
}
function countStop() { count.left = 0; countEl.hidden = true; }
function countTick(dt) {
  if (count.left <= 0) return;
  if (!overlay.hidden) return countStop();
  count.left = Math.max(0, count.left - dt);
  if (count.left <= 0) return countStop();
  const n = Math.ceil(count.left / (count.total / 3));
  if (n === count.shown) return;
  count.shown = n; countEl.textContent = n; sfx.countBeat(n);
  const fade = juice.calm || fx.reducedMotion.matches, ms = count.total / 3 * 1000;
  countEl.animate(fade ? [{ opacity: 0 }, { opacity: 1, offset: .2 }, { opacity: 1, offset: .75 }, { opacity: 0 }]
    : [{ opacity: 0, transform: 'scale(1.5)' }, { opacity: 1, transform: 'scale(1)', offset: .25 }, { opacity: 1, transform: 'scale(.92)', offset: .75 }, { opacity: 0, transform: 'scale(.8)' }], { duration: ms, easing: fade ? 'linear' : 'cubic-bezier(.34, 1.5, .64, 1)' });
}
const controlsCovered = () => upright.on || picking() || !!bossScene || mainMenu.launching || !overlay.hidden || kit.open || tuner.open || state.mode === 'creator' || state.mode === 'layout';
// a first run's stop card (teach-card.js): the game stands still under it like under a pick, and a held thumb keeps its stick (touch's own list leaves it out)
const teach = new TeachCard({ camera });
run.teach = teach;
const menuOpen = () => controlsCovered() || menus.open || count.left > 0 || teach.open;
// Picks keep the mouse held (each new hold shows the browser's "has control of your cursor" banner) and draw their own cursor
const menuCursor = new MenuCursor({ canvas: renderer.domElement, input, active: () => (menus.open && !menus.closing) || teach.open });

// --- Frame systems, in the order they run (systems.js) ---------------------------------
const camSys = new CameraSystem({ state, camera, tpc, input, player, gfx, playerHeight: CONFIG.player.height, dom: renderer.domElement });
const systems = {
  traversal,
  fx,
  layout: new LayoutSystem({ state }),
  // Keep captured thumbs alive beneath pick cards; gameplay still pauses until the cards close.
  touch: new TouchSystem({ state, touch, run, menuOpen: () => controlsCovered() || (menus.open && !menus.picking) || run.victory.active, opening: () => !!JUNGLE?.opening?.on, isTouch: IS_TOUCH }),
  gameplay: new GameplaySystem({ state, run, menuOpen }),
  avatar: new AvatarSystem({ state, player, menuOpen: () => menuOpen() && !run.victory.boss }),
  input: new InputSystem({ state, input, menuOpen }),
  camera: camSys,
  shadow: new ShadowSystem({ state, scene, world, player, cfg: CONFIG.player, enemies, arena: !!ARENA, moon: JUNGLE?.uniforms?.uMoonDir?.value, ground: JUNGLE?.land?.at }),
  hud: new HudSystem({ state, hud, player, tpc, run }),
  debug: new DebugSystem({ state, hud, player, run, enemies, xpDrops, gfx, extra: () => pacingReadout() }),
  render: new RenderSystem({ gfx, statics, phone: IS_TOUCH }),
};

followGlow(systems.shadow.glow);   // the jelly's glow stays live on the baked shell (baked-light.js)

// Dev layout editor: move the furniture around (layout.js)
let layoutChanged = false;
function openLayout() {
  run.disqualifyChallenges();
  const layout = state.layout ||= new LayoutEditor({ root: APT.root, camera, dom: renderer.domElement, world, statics, scene, traversal, act: stage.id, acts: STAGES.filter((s) => !s.arena).map((s) => s.id),   // (act 4: its room; the arena behind its stage door is built, with no furniture)
    onAct: (n) => goToAct(n, null, { layout: true }) });
  window.layout = layout;
  layout.onChange = () => { layoutChanged = true; world._focusAge = Infinity; };
  layout.onDone = closeLayout;
  layoutChanged = false;
  tpc.unfadeAll();   // what the camera saw through is solid again while you edit (and a copy takes its own material)
  state.mode = 'layout';
  input.enabled = false;
  if (document.pointerLockElement) document.exitPointerLock();
  overlay.hidden = true;
  hud.el.hidden = true;
  touch.show(false);
  layout.target.copy(player.position);
  layout.open();
}
function closeLayout() {
  state.layout.close();
  state.mode = 'play';
  input.enabled = true;
  hud.el.hidden = false;
  // things placed on furniture need checking again (treasure spots, the player's footing)
  if (layoutChanged) { run.spots = null; run.start(); }
  tpc.snapTo(player.position);
  overlay.hidden = false;
}

function openCreator() {
  mainMenu.restore();
  state.mode = 'creator';
  input.enabled = false;
  if (document.pointerLockElement) document.exitPointerLock();
  overlay.hidden = true;
  hud.el.hidden = true;
  touch.show(false);   // no thumb ring over the creator
  creator.open(state.look);
  camSys.setCreatorView();
}
function closeCreator() {
  mainMenu.restore();
  state.mode = 'play';
  input.enabled = true;
  creator.close();
  mainMenu.previewRoom = false;
  mainMenu.refreshWardrobe();
  hud.el.hidden = false;
  camSys.clearCreatorView();
  tpc.snapTo(state.follow || player.position);
  overlay.hidden = false;
}

// --- The frame loop -------------------------------------------------------------------
// Reversed or log depth lets the camera sit 2 mm from a wall without flicker (boot.js). A phone
// without reversed depth gets a 5 mm near plane instead.
const deepDepth = renderer.capabilities.reversedDepthBuffer || renderer.capabilities.logarithmicDepthBuffer;
camera.near = deepDepth ? CONFIG.camera.near : 0.005;
camera.updateProjectionMatrix();
document.body.classList.add('game');
// Bring in more of the apartment (a later act's rooms: stage.parts, apartment.js) and make it
// part of the world: solid, with the layout editor's edits applied, on the minimap
async function loadRooms(parts, onProgress) {
  const added = await APT.load(parts, onProgress);
  if (!added.length) return added;
  lightSlots?.rescan();               // the new rooms' lamps share the same slots
  air?.rescan();                      // and glow
  const made = await applyLayout(APT.root, stage.id);   // (and copies of the new rooms' furniture)
  APT.lightMapped += mapPieces(APT.root, APT.bakedLight && BAKED_LIGHT.meta);
  world.addObjects([...added, ...made]);
  [...added, ...made].forEach((o) => { ambient.mark(o); statics.add(o); });
  // the new rooms' see-through copies and GPU uploads, as warmUp does for the first ones
  const box = new THREE.Box3();
  added.forEach((o) => box.expandByObject(o));
  const seeThrough = tpc.seeThroughWarmers(box);
  seeThrough.forEach((m) => scene.add(m));
  try { await prepareGraphics(nextTask); uploadAll(); } catch (e) { reportError(e, 'preparing graphics'); }
  seeThrough.forEach((m) => scene.remove(m));   // not disposed: that would throw the built shaders away
  return added;
}

// The soundtrack (music.js): which song and how intense comes from the run; muffled behind menus.
// It starts once audio is unlocked, and the 🎵 button turns it off.
const MUSIC_KEY = 'jellyrun.music', SOUND_KEY = 'jellyrun.sound';
// Sound and Music levels (Off, Low, Medium, Full): what an older save's 'on' was is Full
const savedLevel = (key) => { try { const v = localStorage.getItem(key); return v in LEVELS ? v : v === 'off' ? 'off' : 'full'; } catch { return 'full'; } };
let music = null, musicLevel = savedLevel(MUSIC_KEY), soundLevel = savedLevel(SOUND_KEY), musicOn = musicLevel !== 'off';
setMusicLevel(musicLevel); setSoundLevel(soundLevel);
// Sound on silent (Settings, iPhones only): Off follows the silent switch, On plays anyway (sfx.js soundOnSilent)
const SILENT_KEY = 'jellyrun.silent', SILENT_TOLD_KEY = 'jellyrun.silent-told';
let silentOn = false;
try { silentOn = localStorage.getItem(SILENT_KEY) === 'on'; } catch {}
soundOnSilent(silentOn);
const silentAsks = () => IS_TOUCH && canSoundOnSilent();   // a phone whose browser lets the page choose (iPhone Safari)
// a player who may be on silent hears nothing and may never look in Settings: tell them once, at their first Play.
// The note waits for play itself (noteSilent, each frame): the run's opening pick covers the HUD at Play, and a first run opens on its tips.
let silentPending = false;
function tellSilent() {
  if (!silentAsks() || silentOn) return false;
  try { if (localStorage.getItem(SILENT_TOLD_KEY)) return false; localStorage.setItem(SILENT_TOLD_KEY, '1'); } catch { return false; }
  return (silentPending = true);
}
function noteSilent(playing) {
  if (!silentPending || !playing) return false;
  silentPending = false;
  hud.toast('Phone on silent? Turn on Sound on silent in Settings.', 4000);
  return true;
}
Object.assign(warnDip, { level: LOOK.num('warning-dip', 0.71), attack: LOOK.num('warning-dip-attack', 0.03), hold: LOOK.num('warning-dip-hold', 0.15), release: LOOK.num('warning-dip-release', 0.32) });
// Browsers hold sound until the page is first clicked, tapped or typed on: that first gesture, anywhere (the title too,
// or the page an act change reloaded into), turns sound and music on at the saved levels.
unlockOnGesture();
// Reduce effects: no screen shake, a softer hurt glow (juice.calm). Follows the device's own reduced-motion
// setting (Auto), or the Settings row's On.
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
function setCalm(on) {
  juice.calm = on;
  if (on) { juice.trauma = juice.bloom = juice.fov = juice.fovV = 0; juice.kick.x = juice.kick.y = juice.kick.z = juice.kickV.x = juice.kickV.y = juice.kickV.z = 0; }
  document.body.classList.toggle('calm', on);
}
const CALM_KEY = 'jellyrun.calm';
let calmPick = 'auto';
try { calmPick = localStorage.getItem(CALM_KEY) === 'on' ? 'on' : 'auto'; } catch {}
const applyCalm = () => setCalm(calmPick === 'on' || reducedMotion.matches);
applyCalm();
reducedMotion.addEventListener?.('change', applyCalm);
// camera speed and Invert Y (camera.js view)
const VIEW_KEY = 'jellyrun.view', SPEEDS = { slow: 0.6, normal: 1, fast: 1.5 };
let lookSpeed = 'normal';
try { const L = JSON.parse(localStorage.getItem(VIEW_KEY) || '{}'); if (L.speed in SPEEDS) lookSpeed = L.speed; view.invertY = !!L.invert; } catch {}
view.speed = SPEEDS[lookSpeed];
const saveView = () => { try { localStorage.setItem(VIEW_KEY, JSON.stringify({ speed: lookSpeed, invert: view.invertY })); } catch {} };
let bossLoop = false;
function updateMusic(dt) {
  const A = audio();
  if (!A) return;
  const st = musicOn ? run.musicState() : { song: null, intensity: 0 };
  if (stage.arena) for (const name in TRACKS) if (!isBed(TRACKS[name])) trackFor(name);   // start decoding the act's recording early
  // the song's own recording (the Encore's), or the act's bed (acts 1 to 3: st.track), loaded the first time it's asked for
  const recName = recordingOf(st);
  const rec = recName ? trackFor(recName) : null, ready = rec?.state === 'ready', bed = isBed(TRACKS[recName]);
  if (ready && bed && !bossLoop && stage.boss?.track) { bossLoop = true; trackFor(stage.boss.track); }   // the act's bed has played: now fetch and decode its Boss's loop, ready before the fight
  for (const name in tracks) if (tracks[name] !== rec) tracks[name].track.stop();
  song.playing = bed && !ready ? null : rec;   // a bed keeps time once it plays; until then the act's synthesized song does
  rec?.track.hush(!!st.hush); rec?.track.muffle(st.muffle ?? 0);   // (before play: a bed that starts under an end screen starts hushed, not at full level)
  if (ready) rec.track.play(run.boss?.music === st.song ? run.boss.clock : 0);   // (a boss that kept its own beat while it loaded: the song picks up there)
  const under = menuOpen() || run.paused || !!openVoice?.leads;   // (the voice over an act's opening sings above it)
  rec?.track.duck(under);
  const synthSong = synthFor(st, ready);   // a bed's drums on its beat, or the act's song while it loads
  if (!music && synthSong) music = new Music(A.ctx, A.music);
  if (music) {
    music.play(synthSong, st.fade, bed && ready ? rec.track.zero() : undefined);   // a recorded song is never swapped for a synthesized one
    music.duck(under || !!st.hush);
    music.suck(!!st.suck);   // the Vacuum sucking drags the music through a dub filter
    music.update(dt, st.intensity);
  }
}

// The room tone (ambience.js): the act's bed and a few one-shots near their pieces, under the music. It plays through
// the master like every effect, so the Sound setting is its volume, and it stops in the Encore's arena.
let ambience = null;
const ambListener = { x: 0, z: 0, rx: 1, rz: 0 };
function updateAmbience(dt) {
  if (!ambience) { const A = audio(); if (!A) return; ambience = new Ambience(A.ctx, A.master); window.ambience = ambience; }
  ambListener.x = player.position.x; ambListener.z = player.position.z;
  ambListener.rx = Math.cos(tpc.yaw); ambListener.rz = -Math.sin(tpc.yaw);   // the camera's right, along the floor
  ambience.update(dt, run.ambienceState(), ambListener, isMuted(), powered);
}

// --- The boss finish --------------------------------------------------------
// Gameplay holds while Dendi approaches, winds up and finishes the doomed boss.
// Both camera cuts happen under black; rewards wait until the return fade ends.
const blackout = document.createElement('div');
blackout.className = 'boss-fade';
blackout.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;pointer-events:none;z-index:60;';
document.body.appendChild(blackout);
const bossBanner = createBossBanner();
const sceneRay = new THREE.Raycaster();
sceneRay.layers.enable(HIDDEN);   // the apartment's batched pieces (static-batch.js)
const _impulseDir = new THREE.Vector3(), _pawPos = new THREE.Vector3();
const smoothBoss = (x) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };
function startBossScene(boss) {
  const short = juice.calm || fx.reducedMotion.matches, scale = short ? .35 : 1;
  run.bossFell();   // won already, whatever becomes of the page while the cat is at it
  const bossName = run.stage?.boss?.name || boss.name || boss.arena?.name || 'Boss';
  bossScene = {
    boss, bossName, t: 0, phase: 'break', smacked: false, short,
    victorySounded: false, hopT: 0, hopPulsed: false, walkedDur: 0,
    breakHold: short ? 0.12 : LOOK.num('cat-scene-break-hold', 0.35),
    fade: LOOK.num('cat-scene-fade', .55) * (short ? .35 : .72),
    walk: short ? 0 : LOOK.num('cat-scene-walk', 1.8),
    watch: LOOK.num('cat-scene-watch', .7) * scale,
    strike: short ? .25 : LOOK.num('cat-scene-strike', .5),
    aftermath: LOOK.num('cat-scene-aftermath', 1.8) * scale,
    playerAt: player.position.clone(), yaw: tpc.yaw, view: tpc.fight, hudHidden: hud.el.hidden,
    baseDist: 0, baseTilt: 0, playerBaseY: player.position.y,
  };
  hud.el.hidden = true;
  run.bubbles.silenceAttacks();
  music?.duck(true);
  sfx.bossBreak();
  if (!short) { juice.fovKick(-LOOK.num('feel-fov-break', 2.0)); juice.bloomPulse(LOOK.num('bloom-pulse-boss', 0.65)); }
  const bc = boss.center();
  fx.impact(bc, '#ffe8a3', 0.12, short ? 4 : 16);
  fx.ring(bc, '#ffe8a3', 0.35, 0.35);
  bossBanner.showBreak(bossName, short);
  bossBanner.setLetterbox(true, short);
}
function restoreBossView(S) {
  bossBanner.clear();
  dendi.setTarget(null);
  dendi.endScene();
  music?.duck(false);
  player.position.copy(S.playerAt); player.mesh.position.copy(S.playerAt);
  tpc.yaw = S.yaw; tpc.fight = S.view; tpc.snapTo(player.position);
}
function stepBossScene(dt) {
  const S = bossScene;
  if (run.boss !== S.boss || run.phase !== 'boss') {
    // A restart owns its new player/camera transform; never restore the old run over it.
    blackout.style.opacity = '0'; bossBanner.clear(); dendi.setTarget(null); dendi.endScene(); music?.duck(false);
    hud.el.hidden = state.mode === 'creator' || S.hudHidden; bossScene = null; return;
  }
  input.consumeMouse();
  if (!overlay.hidden || run.paused || state.mode !== 'play') return;
  juice.update(dt);
  S.t += dt;
  const B = S.boss;
  const next = phase => { S.phase = phase; S.t = 0; };
  if (S.phase === 'break') {
    if (S.t >= S.breakHold) next('out');
  } else if (S.phase === 'out') {
    blackout.style.opacity = String(Math.min(1, S.t / S.fade));
    if (S.t >= S.fade) {
      bus.emit('moment', 'fade');
      // behind the black: clear break callout (keep letterbox), place cat beside boss
      bossBanner.clear();
      bossBanner.setLetterbox(true, S.short);
      const c = B.center(), hp = B.holder.position;
      const dir = new THREE.Vector3(player.position.x - c.x, 0, player.position.z - c.z);
      if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); dir.normalize();
      const catPos = new THREE.Vector3(c.x + dir.x * (B.r + 0.16), B.floor ?? hp.y, c.z + dir.z * (B.r + 0.16));
      // A short surface-checked path fits the tub and bed too: no walking through walls or off edges.
      const down = new THREE.Vector3(0,-1,0), ground = world.castAll(catPos.clone().add(new THREE.Vector3(0,.3,0)),down,.6);
      if (ground && ground.normal?.y > .55) catPos.y = ground.point.y + .002;
      const from = catPos.clone(), at = catPos.clone(), path = [catPos.clone()], hit = {normal:new THREE.Vector3(),point:new THREE.Vector3()};
      if (!S.short) for (let distance = .025; distance <= LOOK.num('cat-scene-approach', .45); distance += .025) {
        at.copy(catPos).addScaledVector(dir, distance);
        const floor = world.castAll(at.clone().setY(from.y+.2), down, .4);
        if (!floor || floor.normal?.y < .55 || Math.abs(floor.point.y-from.y) > .08) break;
        at.y = floor.point.y + .002;
        if (world.sweepSphere(from.clone().add(new THREE.Vector3(0,.15,0)), at.clone().sub(from), .1, hit)) break;
        from.copy(at); path.unshift(at.clone());
      }
      S.catFrom = from; S.catTo = catPos; S.catPath = path;
      dendi.placeForSmack(catPos, Math.atan2(c.x - catPos.x, c.z - catPos.z));
      dendi.group.position.copy(from);
      dendi.setTarget(c);
      // the jelly in front of the pair and the camera behind it, side-on, so the cat and the boss stand left and
      // right in the frame (the player's own camera angle left him off-screen or showed only his back). Of a few
      // angles round the pair, the first whose jelly and camera are both inside the arena with nothing of the
      // apartment between them (a camera outside the arena ends up in a wall)
      const A = B.arena, mid = new THREE.Vector3((c.x + catPos.x) / 2, player.position.y, (c.z + catPos.z) / 2);
      const far = LOOK.num('cat-scene-distance', 1.2);
      const inside = (x, z, m = 0) => !A.arenaMin || (x > A.arenaMin[0] - m && x < A.arenaMax[0] + m && z > A.arenaMin[2] - m && z < A.arenaMax[2] + m);
      const side = Math.atan2(dir.z, -dir.x);
      let view = null;
      // (lower first; a small arena like the bathtub only fits a camera looking down into it)
      for (const tilt of [LOOK.num('cat-scene-tilt', 0.6), 1.0, 1.3]) for (const turn of view ? [] : [0, Math.PI, 0.5, -0.5, Math.PI + 0.5, Math.PI - 0.5, 1, -1]) {
        const yaw = side + turn, sx = Math.sin(yaw), sz = Math.cos(yaw), back = Math.cos(tilt) * far;
        const jx = mid.x + sx * 0.3, jz = mid.z + sz * 0.3;
        if (!inside(jx, jz) || !inside(jx + sx * back, jz + sz * back, 0.1)) continue;
        sceneRay.set(new THREE.Vector3(jx, mid.y + tpc.cfg.height, jz), new THREE.Vector3(sx * Math.cos(tilt), Math.sin(tilt), sz * Math.cos(tilt))); sceneRay.far = far;
        if (sceneRay.intersectObject(APT.root, true).some((h) => h.object.visible && h.object.isMesh)) continue;
        view = { yaw, tilt, x: jx, z: jz }; break;
      }
      view ||= { yaw: side, tilt: 1.3, x: mid.x + Math.sin(side) * 0.3, z: mid.z + Math.cos(side) * 0.3 };
      player.position.set(view.x, player.position.y, view.z);
      player.mesh.position.copy(player.position);   // (gameplay, which moves the model with it, waits during the scene)
      S.baseDist = far;
      S.baseTilt = view.tilt;
      S.playerBaseY = player.position.y;
      tpc.yaw = view.yaw;
      // pulled back to fit a 26 cm cat and the boss: a fight view (camera.js), handed back after
      tpc.fight = { distance: far, pitch: view.tilt, ahead: 0 };
      tpc.fightK = 1;
      tpc.snapTo(player.position);
      next('in');
    }
  } else if (S.phase === 'in') {
    blackout.style.opacity = String(Math.max(0, 1 - S.t / S.fade));
    if (S.t >= S.fade) {
      if (S.walk && S.catPath.length > 1) { S.walkedDur = S.walk; dendi.approach(S.catPath, S.walk); S.footstep = 0; next('walk'); }
      else { S.walkedDur = 0; next('watch'); }
    }
  } else if (S.phase === 'walk') {
    const step = Math.floor(S.t / .3125);
    if (step > S.footstep) { S.footstep = step; sfx.catStep(); }
    if (!S.short && tpc.fight) {
      const dolly = LOOK.num('cat-scene-dolly', 0.22);
      const k = smoothBoss(S.t / Math.max(0.001, S.walkedDur + S.watch));
      tpc.fight.distance = S.baseDist * (1 - dolly * k);
      tpc.fight.pitch = S.baseTilt;
    }
    if (S.t >= S.walk) next('watch');
  } else if (S.phase === 'watch') {
    if (!S.short && tpc.fight) {
      const dolly = LOOK.num('cat-scene-dolly', 0.22);
      const k = smoothBoss((S.walkedDur + S.t) / Math.max(0.001, S.walkedDur + S.watch));
      tpc.fight.distance = S.baseDist * (1 - dolly * k);
      tpc.fight.pitch = S.baseTilt;
    }
    if (S.t >= S.watch) { dendi.beginSmack(.25 / S.strike); sfx.catWind(); next('smack'); }
  } else if (S.phase === 'smack') {
    if (!S.short && tpc.fight) {
      const dolly = LOOK.num('cat-scene-dolly', 0.22);
      const heroTilt = LOOK.num('cat-scene-hero-tilt', -0.14);
      const dolDist = S.baseDist * (1 - dolly);
      const heroPitch = Math.max(0.18, S.baseTilt + heroTilt);
      if (S.t < S.strike) {
        const k = smoothBoss(S.t / Math.max(0.001, S.strike));
        tpc.fight.distance = dolDist;
        tpc.fight.pitch = S.baseTilt + (heroPitch - S.baseTilt) * k;
      } else {
        const post = S.t - S.strike;
        if (post < 0.08) {
          const p = smoothBoss(post / 0.08);
          tpc.fight.distance = dolDist * (1 - 0.08 * p);
          tpc.fight.pitch = heroPitch;
        } else {
          const p = smoothBoss((post - 0.08) / Math.max(0.001, S.aftermath - 0.08));
          tpc.fight.distance = dolDist * (0.92 + 0.20 * p);
          tpc.fight.pitch = heroPitch + (S.baseTilt - heroPitch) * p;
        }
      }
    }
    if (!S.smacked && S.t >= S.strike) {
      _impulseDir.copy(B.center()).sub(dendi.group.position).setY(0);
      if (_impulseDir.lengthSq() < 1e-6) _impulseDir.set(1, 0, 0); else _impulseDir.normalize();
      B.die(_impulseDir); S.smacked = true;
      if (!S.short) { juice.feel('boss-kill'); juice.slow(...LOOK.list('boss-kill-slow', [0.7, 0.25]).map(Number)); }
      sfx.catImpact();
      const c = dendi.bones.legFR2.getWorldPosition(_pawPos);
      const color = LOOK.color('cat-scene-impact-color', '#fff0c9');
      const ringRadius = LOOK.num('cat-scene-ring-radius', 0.42);
      const ringColor = LOOK.color('cat-scene-ring-color', '#ffe8a3');
      const celebrateColors = LOOK.list('cat-scene-celebrate-colors', ['#ffe8a3', '#ffffff', '#7ef6ff']);
      fx.impact(c, color, LOOK.num('cat-scene-impact-size', 0.11), S.short ? 4 : 22);
      fx.ring(c, '#ffffff', ringRadius * 0.65, 0.32);
      fx.ring(c, ringColor, ringRadius, 0.55);
      fx.burst(c, celebrateColors, S.short ? 4 : 26, 0.007, 0.42, S.catTo.y);
      bossBanner.showVictory(S.bossName, S.short);
    }
    if (!S.victorySounded && S.t >= S.strike + (S.short ? 0.10 : 0.32)) {
      S.victorySounded = true;
      sfx.bossVictory();
    }
    if (!S.short && S.t > S.strike + 0.25) {
      if (!S.hopPulsed) { S.hopPulsed = true; player.avatar?.pulse?.(0.85); }
      S.hopT += dt;
      const hop = S.hopT < 0.35 ? Math.sin((S.hopT / 0.35) * Math.PI) * 0.07
        : S.hopT < 0.65 ? Math.sin(((S.hopT - 0.35) / 0.30) * Math.PI) * 0.045 : 0;
      player.mesh.position.y = S.playerBaseY + hop;
    }
    if (S.t >= S.strike + S.aftermath) { bossBanner.clear(); next('exit'); }
  } else if (S.phase === 'exit') {
    blackout.style.opacity = String(Math.min(1, S.t / S.fade));
    if (S.t >= S.fade) { bus.emit('moment', 'fade'); restoreBossView(S); next('return'); }
  } else if (S.phase === 'return') {
    blackout.style.opacity = String(Math.max(0, 1 - S.t / S.fade));
    if (S.t >= S.fade) {
      hud.el.hidden = S.hudHidden; bossScene = null;
      run.onBossDead({ impact: false, announced: true });
    }
  }
  B.update(dt, player);              // attack-free waiting and the boss's death animation only
}

// A boss's own cut scene (encore.js at half Health: its booth shorts out). While the boss has a
// `cut` ({ t, length, from, to, look }), gameplay holds, the HUD hides and the camera eases from `from`
// to `to` looking at `look`; the boss plays the scene in its own update. Then back to the fight's view
let bossCut = null;
function stepBossCut(dt) {
  const B = run.boss, C = B?.cut;
  if (!C || run.phase !== 'boss' || !bossCut) {
    if (bossCut) endBossCut();
    return false;
  }
  input.consumeMouse(); input.consumeJump(); if (C.yaw !== undefined) bossCut.yaw = C.yaw;
  if (!overlay.hidden || run.paused || state.mode !== 'play' || menuOpen()) { C.step?.(0); return true; }   // (menuOpen: the turn-your-phone cover and the count after a pause too; a step of 0: it waits, and a press on the menu is not one to hurry it)
  juice.update(dt);
  if (C.step) { if (!C.step(dt)) B.cut = null; }     // (a way out of the land after it, which plays itself: run.js leavesLand)
  else B.update(dt, player);
  if (B.over && !B.cut) { endBossCut(); B.over(); }   // its last scene, and the run's: on to the end at once, with no frame of play between
  return true;
}
function endBossCut() { hud.el.hidden = bossCut.hudHidden; if (bossCut.yaw !== undefined && run.phase === 'boss') tpc.yaw = bossCut.yaw; tpc.snapTo(player.position); bossCut = null; }
// (after the follow camera's own update, which this frame's shot replaces)
function frameBossCut() {
  const C = bossCut && run.boss?.cut;
  if (!C) return;
  const k = Math.min(1, C.t / C.length), e = k * k * (3 - 2 * k);
  camera.position.lerpVectors(C.from, C.to, e).add(juice.offset(cutShake));
  camera.lookAt(C.look);
  gfx.focus = camera.position.distanceTo(C.look);
}
const cutShake = new THREE.Vector3();

// How an act of the new world opens: a flight over it, and the jelly comes in as it left the last (act-opening.js, act-arrival.js); in the jungle the Elderbell lets it go
// (jungle-birth.js). Until it's there the run isn't stepped, so its clock, the bugs and
// every attack wait, and the HUD hides; the opening pick, which the run's first step opens, comes after it
let openHid = null;
const openVoice = JUNGLE?.opening ? new OpeningVoice(`./assets/audio/opening-${stage.bed}.mp3`) : null;   // the voice that calls over it
function beginOpening() {
  if (run.opened || run.startPicked || run.phase !== 'explore' || state.mode !== 'play' || menuOpen()) return;
  run.opened = true; if (JUNGLE.opening.comes) JUNGLE.opening.comes.fx = fx; JUNGLE.opening.begin(player, juice.calm, world, !run.dev); openVoice.stop();
}
function stepOpening(dt, holds) {
  const O = JUNGLE.opening;
  if (O.on && (run.phase !== 'explore' || !run.opened)) { O.finish(); openVoice.stop(); }
  if (O.on) O.step(holds && !menuOpen() && state.mode === 'play' ? dt : 0, player);
  openVoice.follow(isMuted() ? null : audio(), O);
  state.follow = O.on ? O.follow : null;
  if (O.on) { openHid ??= hud.el.hidden; hud.el.hidden = true; input.consumeJump(); }   // (the Space that hurried it is no hop)
  if (!O.on && openHid !== null) { hud.el.hidden = openHid; openHid = null; }
}

const GAME = {
  stage,            // the act (and scene) this page loaded and warmed (stories may swap run.stage)
  loadRooms,
  step(dt) {
    updateMusic(dt);
    updateAmbience(dt);
    countTick(dt);
    teach.tick(dt);          // a first run's stop card counts its guard on it (the pick screen's own explainer too)
    picker.intro.tick(dt);
    if (picking()) return;   // the pick screen covers the whole game and renders its own preview
    systems.traversal.update(dt, { pixelRatio: gfx.drawnRatio, low: gfx.quality === 'low', calm: juice.calm });
    systems.fx.update(dt);
    run.gadgets.animate(dt,!bossScene && state.mode==='play' && !run.polypT && (run.phase==='explore'||run.phase==='boss'));
    systems.layout.update(dt);
    systems.touch.update(dt);
    if (!bossScene && !bossCut && run.phase === 'boss' && run.boss?.cut) { bossCut = { hudHidden: hud.el.hidden }; hud.el.hidden = true; if (run.boss.falling) run.bossFell(); }
    if (JUNGLE?.opening) beginOpening();
    const opens = JUNGLE?.opening?.on;
    if (bossScene) stepBossScene(dt); else if (!(bossCut && stepBossCut(dt)) && !opens) systems.gameplay.update(dt);
    if (JUNGLE?.opening) stepOpening(dt, opens);
    document.body.classList.toggle('in-scene', !!(bossCut || opens || run.inScene));   // (the controls fade away: hud.js, touch.js)
    menus.tick(dt);          // the pick screen's outro runs on this clock
    menuCursor.update();     // a pick under a held mouse points with its own cursor
    if (!bossScene && run.phase === 'boss' && run.boss?.dying && !run.boss.dead) {
      if (dendi) startBossScene(run.boss); else run.boss.die();   // a stage with no cat: it just dies
    }
    dendi?.tick(bossScene && (!overlay.hidden || run.paused || state.mode !== 'play') ? 0 : dt, player.position);
    updateForceFields(player.position, camera.position,dt);   // (where the camera was last frame)
    systems.avatar.update(dt);
    systems.input.update(dt);
    systems.camera.update(dt);
    fx.cue.update(dt);       // after the Shots moved and the camera turned, so a cue is never a frame behind (shot-cue.js)
    frameBossCut();
    if (JUNGLE?.opening?.on && state.mode === 'play') gfx.focus = JUNGLE.opening.frame(camera, player);
    mainMenu.update(dt, !overlay.hidden && state.mode === 'play', state.mode === 'creator');
    run.evolutionReveal.update(dt);   // the portrait animates while gameplay and menus hold the run still
    run.victory.update(dt);           // the ending: the jelly swimming home to the sea
    run.driedOut.update(dt);          // behind the death screen: the jelly dried out on the land
    lightSlots?.update(dt, player.position);
    ambient.update(dt, player.position, player.velocity.length(), player.grounded ? player.groundMesh : null);
    updateMist(dt, juice.calm, traversal.vents, traversal.air, renderer);   // (after ambient.update: the mist follows its wake)
    floorLight?.update();
    powered?.update(dt, { pixelRatio: gfx.drawnRatio });
    systems.shadow.update(dt);
    JUNGLE?.update((run.paused || menuOpen()) && !run.victory.boss ? 0 : dt, { player, bugs: enemies.list, elites: run.elites.alive, camera, color: systems.shadow.glow.color, low: gfx.quality === 'low', high: gfx.quality === 'high' && !IS_TOUCH, slow: governor.struggling, renderer, glow: fx.glow, drawn: gfx.frameInfo.triangles });
    air?.update(dt, renderer, camera, IS_TOUCH && gfx.quality === 'medium' && (enemies.alive >= 10 || enemies.glowPools?.pools.length >= 6));
    systems.hud.update(dt);
    systems.debug.update(dt);
  },
  render() { systems.render.update(); },
  // build what the scene needs for the graphics in use (stories count new shaders with it)
  compile() { const was = renderer.getRenderTarget(); renderer.setRenderTarget(drawnInto()); try { return renderer.compile(scene, camera, scene); } finally { renderer.setRenderTarget(was); } },
};
window.GAME = GAME;
window.mainMenu = mainMenu;
window.picker = picker;
GAME.startRun = startRun;
GAME.tellSilent = tellSilent;
GAME.noteSilent = noteSilent;

// --- Menus + keys ---------------------------------------------------------------
// Settings: each row is a segmented choice (kit .ui-seg); syncSettings shows what is on now
const settingsGrid = overlay.querySelector('.set-grid');
const segRow = (label, attr, choices) => `<div class="set-row"><span class="ui-label">${label}</span><div class="ui-seg" role="group" aria-label="${label}">${choices.map(([v, text]) => `<button type="button" ${attr}="${v}" aria-pressed="false">${text}</button>`).join('')}</div></div>`;
const LEVEL_CHOICES = [['off', 'Off'], ['low', 'Low'], ['medium', 'Medium'], ['full', 'Full']];
settingsGrid.innerHTML = segRow('Sound', 'data-sound', LEVEL_CHOICES) + segRow('Sound on silent', 'data-silent', [['off', 'Off'], ['on', 'On']]) + segRow('Music', 'data-music', LEVEL_CHOICES)
  + segRow('Graphics', 'data-q', CHOICES.map((q) => [q, q[0].toUpperCase() + q.slice(1)])) + (IS_TOUCH ? segRow('Frame rate', 'data-fps', FPS_CHOICES.map((f) => [f, f])) : '')
  + segRow('Camera speed', 'data-cam', [['slow', 'Slow'], ['normal', 'Normal'], ['fast', 'Fast']]) + segRow('Invert Y', 'data-inv', [['off', 'Off'], ['on', 'On']])
  + segRow('Text size', 'data-text', [['normal', 'Normal'], ['large', 'Large']]) + segRow('Reduce effects', 'data-calm', [['auto', 'Auto'], ['on', 'On']])
  + `<div class="set-easy">${segRow('Easy mode', 'data-easy', [['off', 'Off'], ['on', 'On']])}<p class="ui-text">From your next run: you do 2x damage, take 50% less and earn 50% fewer Pearls. No leaderboard score.</p></div>`;
function syncSettings() {
  settingsGrid.querySelector('[data-silent]').closest('.set-row').hidden = !silentAsks();
  const now = { sound: soundLevel, silent: silentOn ? 'on' : 'off', music: musicLevel, cam: lookSpeed, inv: view.invertY ? 'on' : 'off', calm: calmPick, q: gfx.choice, fps: String(phoneFps), text: textSize, easy: easyChosen() ? 'on' : 'off' };
  for (const b of settingsGrid.querySelectorAll('button')) { const [k, v] = Object.entries(b.dataset)[0]; b.setAttribute('aria-pressed', String(now[k] === v)); }
}
syncSettings();
// Move progress (src/move-progress.js): copy this browser's save as a code, or take one and reload with it
const moveNote = overlay.querySelector('.set-move p'), moveInput = overlay.querySelector('[name="move-code"]');
async function copyProgress() {
  const code = progressCode();
  try { await navigator.clipboard.writeText(code); moveNote.textContent = 'Code copied. Paste it in the other one.'; }
  catch { moveInput.value = code; moveInput.select(); moveNote.textContent = 'Copy the code in the box, then paste it in the other one.'; }
}
const moveUse = overlay.querySelector('[data-act="move-in"]'), moveUndo = overlay.querySelector('[data-act="move-undo"]');
const askUse = (on) => { moveUse.dataset.sure = on ? '1' : ''; moveUse.textContent = on ? 'Replace progress here? Tap again' : 'Use code'; };
try { moveUndo.hidden = !hasBackup(); } catch {}
moveInput.addEventListener('input', () => askUse(false));
// Use code replaces everything here, so it asks to be tapped twice (and Undo last code keeps what it replaced)
function useProgress() {
  if (!moveInput.value.trim()) { moveNote.textContent = 'Paste a code in the box first.'; return; }
  if (!moveUse.dataset.sure) { askUse(true); return; }
  askUse(false);
  try { takeProgress(moveInput.value); location.reload(); }
  catch (e) { moveNote.textContent = e instanceof SyntaxError || e.name === 'InvalidCharacterError' ? 'That code is broken: copy it again.' : e.message + '.'; }
}
function undoLastCode() {
  try { undoProgress(); location.reload(); } catch (e) { moveNote.textContent = 'Nothing to undo.'; }
}
// Cloud save (src/cloud-save.js): backs this browser's progress up under its restore code on load, when a
// menu opens (at most every 30 s) and as the page goes away; Restore joins a backup into what is here
let cloud = null;
try { cloud = new CloudSave(localStorage, undefined, (k) => price(...k.split(':'))); } catch {}
GAME.cloud = cloud;
GAME.sayWelcome = sayWelcome;   // (stories)
// a remembered backup found only now (the read before loading was missed) joins in on the title or while loading, never
// mid-run, and the page loads again so the game reads it (and nothing still held from before writes over it)
if (cloud) cloud.mayJoin = () => !document.getElementById('loading')?.hidden || (mainMenu.home && !overlay.hidden);
const cloudState = overlay.querySelector('.cloud-state'), cloudInput = overlay.querySelector('[name="cloud-code"]'), cloudUse = overlay.querySelector('[data-act="cloud-in"]');
function showCloud(note = null) {
  if (!cloud) { cloudState.textContent = 'Cloud save needs this browser to keep data.'; return; }
  overlay.querySelector('.cloud-code').textContent = showCode(cloud.code);
  const at = new Date(cloud.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  cloudState.textContent = note || { ok: `Backed up at ${at}.`, offline: 'Not backed up yet: no connection.', away: 'Backups work on jellyrun.org.' }[cloud.state] || 'Backing up…';
}
let cloudTried = 0;
function backUp(force = false) {
  if (!cloud || (!force && performance.now() - cloudTried < 30000)) return;
  cloudTried = performance.now();
  void cloud.sync().then(() => {
    showCloud();
    if (cloud.joined) { try { sessionStorage.setItem('jellyrun.welcomeBack', '1'); } catch {} location.reload(); }
  });
}
setTimeout(() => { backUp(true); void keepStorage(); }, 3000);   // after loading, not during it
addEventListener('pagehide', () => cloud?.flush());
document.addEventListener('visibilitychange', () => { if (document.hidden) cloud?.flush(); });
const askRestore = (on) => { cloudUse.dataset.sure = on ? '1' : ''; cloudUse.textContent = on ? 'Join that backup here? Tap again' : 'Restore'; };
cloudInput.addEventListener('input', () => askRestore(false));
async function copyCloudCode() {
  if (!cloud) return;
  try { await navigator.clipboard.writeText(showCode(cloud.code)); showCloud('Code copied. Keep it somewhere safe.'); }
  catch { showCloud('Write the code down or take a screenshot.'); }
}
// Restore asks to be tapped twice; it keeps everything here too (and Undo last code puts this save back)
async function restoreCloud() {
  if (!cloud) return;
  if (!cloudInput.value.trim()) { showCloud('Type a restore code in the box first.'); return; }
  if (!cloudUse.dataset.sure) { askRestore(true); return; }
  askRestore(false);
  showCloud('Restoring…');
  try { await cloud.restore(cloudInput.value); location.reload(); }
  catch (e) { showCloud(e.message + '.'); }
}
// the sheets over the menu (Settings, Trophies), under one scrim
const scrim = overlay.querySelector('.ui-scrim'), sheets = { settings: overlay.querySelector('.menu-settings'), trophies: overlay.querySelector('.menu-trophies'), credits: overlay.querySelector('.menu-credits'), fresh: overlay.querySelector('.menu-fresh'), dev: overlay.querySelector('.menu-dev') };
function openSheet(name) {
  for (const [k, el] of Object.entries(sheets)) { el.hidden = k !== name; el.classList.toggle('ui-enter', k === name); }
  scrim.hidden = !name; scrim.classList.toggle('ui-enter', !!name);
  if (name === 'settings') { syncSettings(); showCloud(); }
  if (name === 'trophies') sheets.trophies.querySelector('[data-act="tridents"]').hidden = !Object.keys(depthRecords()).length;   // only once some jelly type's Deep End is open
  if (name === 'trophies') sheets.trophies.querySelector('[data-act="stubs"]').hidden = !Object.keys(ticketStubs()).length;   // only once the Encore has been beaten
  if (name === 'trophies') sheets.trophies.querySelector('[data-act="pieces"]').hidden = !piecesOpen();   // only once the new world has been died in, or a piece found
  if (name === 'trophies') showCareer();
  sheets[name]?.querySelector('button')?.focus({ preventScroll: true });
}
// Trophies' career totals: what this browser has played, from the lifetime totals and the saved best (cosmetics.js feats), nothing new tracked
function showCareer() {
  const f = feats(), el = sheets.trophies.querySelector('.career'), n = (x) => x.toLocaleString('en-US');
  const rows = [['Runs', f.runs], ['Runs won', f.wins], ['Bugs beaten', f.kills], ['Elites beaten', f.elites], ['Best score (this device)', f.bestScore], ['Best Level', f.bestLevel], ['Most bugs in a run', f.bestKills]];
  el.hidden = !f.runs && !f.bestScore;
  el.innerHTML = rows.map(([k, v]) => `<dt>${k}</dt><dd>${n(v)}</dd>`).join('');
}
scrim.addEventListener('click', () => openSheet(null));
// a page reload for an act change lets the sound die away first (a harness that swaps nav.reload out skips the wait)
const reloadNow = nav.reload;
nav.reload = () => { fadeOut(0.4); setTimeout(reloadNow, 400); };
// the pause menu's Main menu leaves the run: it asks to be tapped twice
const leaveBtn = overlay.querySelector('[data-act="main-menu"]');
function askLeave(on) { leaveBtn.dataset.sure = on ? '1' : ''; leaveBtn.lastChild.textContent = on ? 'Leave this run? Tap again' : 'Main menu'; }
// whenever the pause menu opens, it draws the character sheet: who you are, your stats, and the Treasures you carry as they stand (pause-summary.js, treasure-bag.js)
const sheet = overlay.querySelector('.pz-cards'), bossChip = overlay.querySelector('.pz-boss');
let shownAt = 0;
let seenStats = null, seenRun = null;   // the stats as the last pause of this run showed them: tiles that moved since pulse
new MutationObserver(() => {
  if (overlay.hidden) { openSheet(null); askLeave(false); lockMsg.hidden = true; return; }
  shownAt = performance.now();
  backUp();
  let face = '';
  try { face = run.jellyFace(run.playerLook()) || ''; } catch {}   // the jelly's cached still (jelly-portrait.js)
  // only a real pause counts for the pulse: the title and the act's loading screen open this same overlay, and must not use up what changed
  const paused = !overlay.matches('.menu-home, .menu-launching, .cont');
  if (seenRun !== run.logId) { seenRun = run.logId; seenStats = null; }
  sheet.innerHTML = sheetHtml(run, { face, name: CONTENT.jellies[run.jelly]?.name || 'Jelly', seen: paused ? seenStats : null });
  if (paused) seenStats = statSnapshot(run);
  bossChip.innerHTML = whereHtml(run); bossChip.hidden = !bossChip.innerHTML;
  showKept();
}).observe(overlay, { attributes: true, attributeFilter: ['hidden'] });
overlay.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  // the tap that paused (the Pause button sits where Resume does) ends as a click on the menu it just opened: not a Resume
  if (e.isTrusted && b.classList.contains('pause-resume') && performance.now() - shownAt < 400) return;
  sfx.tap();
  if (b.classList.contains('resume')) goOn(b.dataset.world === 'wild');
  else if (b.classList.contains('play') || b.classList.contains('pause-resume')) { startRun(); if (IS_TOUCH && b.classList.contains('pause-resume') && overlay.hidden) countStart(); }
  else if (b.dataset.pick != null) {   // the Treasure shelf: read one at a time
    for (const t of sheet.querySelectorAll('.pz-t')) t.setAttribute('aria-pressed', String(t === b));
    sheet.querySelectorAll('.pz-detail').forEach((d, i) => { d.hidden = i !== +b.dataset.pick; });
  }
  else if (b.dataset.q) { gfx.setQuality(b.dataset.q); governor.restart(); field.reset(); syncSettings(); }
  else if (b.dataset.fps) { setFps(+b.dataset.fps); syncSettings(); }
  else if (b.dataset.sound) {
    unlockAudio(); soundLevel = b.dataset.sound; setSoundLevel(soundLevel);
    try { localStorage.setItem(SOUND_KEY, soundLevel); } catch {}
    syncSettings();
  }
  else if (b.dataset.silent) {
    silentOn = b.dataset.silent === 'on'; soundOnSilent(silentOn);
    try { localStorage.setItem(SILENT_KEY, b.dataset.silent); } catch {}
    syncSettings();
  }
  else if (b.dataset.cam) { lookSpeed = b.dataset.cam; view.speed = SPEEDS[lookSpeed]; saveView(); syncSettings(); }
  else if (b.dataset.inv) { view.invertY = b.dataset.inv === 'on'; saveView(); syncSettings(); }
  else if (b.dataset.calm) {
    calmPick = b.dataset.calm;
    try { if (calmPick === 'on') localStorage.setItem(CALM_KEY, 'on'); else localStorage.removeItem(CALM_KEY); } catch {}
    applyCalm(); syncSettings();
  }
  else if (b.dataset.music) {
    unlockAudio();
    musicLevel = b.dataset.music; musicOn = musicLevel !== 'off'; setMusicLevel(musicLevel);
    try { localStorage.setItem(MUSIC_KEY, musicLevel); } catch {}
    syncSettings();
  }
  else if (b.dataset.easy) { chooseEasy(b.dataset.easy === 'on'); syncSettings(); }
  else if (b.dataset.text) {
    textSize = b.dataset.text;
    document.documentElement.dataset.textSize = textSize;
    try { localStorage.setItem(TEXT_KEY, textSize); } catch {}
    syncSettings();
  }
  else if (b.dataset.act === 'cloud-copy') copyCloudCode();
  else if (b.dataset.act === 'cloud-in') restoreCloud();
  else if (b.dataset.act === 'move-copy') copyProgress();
  else if (b.dataset.act === 'move-in') useProgress();
  else if (b.dataset.act === 'move-undo') undoLastCode();
  else if (b.dataset.act === 'settings') openSheet('settings');
  else if (b.dataset.act === 'trophies') openSheet('trophies');
  else if (b.dataset.act === 'credits') openSheet('credits');
  else if (b.dataset.act === 'feedback') {   // the beta box from the title or the pause menu's Settings: the box sits over the menu; Back closes it
    const screen = overlay.matches('.menu-home, .menu-launching, .cont') ? 'title' : 'pause';
    openSheet(null);
    run.showFeedback(() => {}, { build: BUILD, won: false, score: screen === 'pause' ? run.score() : 0, screen });
  }
  else if (b.dataset.act === 'share-game') shareGame(b)
  else if (b.dataset.act === 'sheet-close') openSheet(null);
  else if (b.dataset.act === 'main-menu') {
    if (leaveBtn.dataset.sure) { askLeave(false); run.onMainMenu(); } else { askLeave(true); setTimeout(() => askLeave(false), 4000); }
  }
  else if (b.dataset.act === 'dev') {
    if (overlay.classList.contains('dev-open')) openSheet('dev');
    else { overlay.classList.add('dev-ask'); overlay.querySelector('[name="dev-pass"]').focus(); }
  }
  else if (b.dataset.act === 'dev-unlock') unlockDev();
  else if (b.dataset.act === 'install') { installOffer?.prompt(); installOffer = null; installBtn.hidden = true; }
  else if (b.dataset.act === 'fresh-keep') { openSheet(null); goOn(sheets.fresh.dataset.world === 'wild'); }
  else if (b.dataset.act === 'fresh-go') { openSheet(null); const go = freshGo; freshGo = null; if (go) go(); else startRun(true); }
  else if (b.dataset.act === 'lock-retry') lockPointer();
  else if (b.dataset.act === 'lock-drag') { dragLook(); play(); }
  else if (b.dataset.act === "soft-note") { gpuNote.hidden = true; if (!playBtn.disabled) playBtn.click(); }
  else if (b.dataset.act === 'app-note') { appNote.hidden = true; try { sessionStorage.setItem('jellyrun.appNote', '1'); } catch {} }
  else if (b.dataset.act === 'open-chrome') location.href = chromeLink();
  else if (b.dataset.act === 'copy-link') (navigator.clipboard?.writeText(APP_URL) ?? Promise.reject()).then(() => { b.textContent = 'Copied'; }, () => { b.textContent = APP_URL; });
  else if (b.dataset.act === 'home-tip') { homeTip.hidden = true; try { localStorage.setItem(HOME_TIP_KEY, 'off'); } catch {} }
  else if (b.dataset.act === 'creator') openCreator();
  else if (b.dataset.act === 'board') { openSheet(null); overlay.hidden = true; run.showBoard(() => { overlay.hidden = false; }); }
  else if (b.dataset.act === 'achievements') { openSheet(null); overlay.hidden = true; run.showAchievements(() => { overlay.hidden = false; }); }
  else if (b.dataset.act === 'tridents') { openSheet(null); overlay.hidden = true; run.showTridents(() => { overlay.hidden = false; }); }
  else if (b.dataset.act === 'stubs') { openSheet(null); overlay.hidden = true; run.showStubs(() => { overlay.hidden = false; }); }
  else if (b.dataset.act === 'pieces') { openSheet(null); overlay.hidden = true; showPieces(menus, () => { overlay.hidden = false; }); }
  else if (b.dataset.act === 'book') { overlay.hidden = true; run.showBook(() => { overlay.hidden = false; }); }
});
// dev: every lamp (a phone's shared light slots) dark or lit again. The light count changes, so
// every lit shader rebuilds once: a stall a player never sees, since it's only here.
let lampsOn = true;
function toggleLamps() {
  lampsOn = !lampsOn;
  scene.traverse((o) => { if (o.isPointLight && (lightSlots ? o.userData.slot : o.userData.lamp)) o.visible = lampsOn; });
  if (air) air.on = lampsOn;
  return lampsOn;
}
GAME.toggleLamps = toggleLamps;   // the phone bench's lamps-off replay (bench.js)
const kit = new TestKit(document.body);
const tuner = new BalanceEditor(document.body);
initDevPanel(sheets.dev, {
  overlay, run, kit, tuner, openSheet, play, endContinue, openLayout, enableDebug,
  passOn: (pass) => (pass === 'nav' ? !!enemies.nav?.view : pass === 'lamps' ? lampsOn : pass === 'bake' ? BAKED_LIGHT.on : pass === 'overdraw' ? gfx.overdraw : !gfx.off.has(pass)),
  togglePass: (pass) => (pass === 'nav' ? enemies.nav?.show(scene, !enemies.nav.view) : pass === 'lamps' ? toggleLamps() : pass === 'bake' ? setBakedLight(!BAKED_LIGHT.on) : pass === 'overdraw' ? (gfx.overdraw = !gfx.overdraw) : gfx.toggle(pass)),
});
window.kit = kit;       // stories drive them (dev/test-kit, dev/balance-editor)
window.tuner = tuner;
window.dendi = dendi;   // stories check on the cat (models/dendi-*)
// Dev tools (layout editor, boss and 1-on-1 fights, test kit, the other act, diagnostics) wait behind one
// 🔒 Dev button. The Worker checks the password (its DEV_PASSWORD secret), so it isn't in the page's source.
// On a plain local file server (no Worker) any password opens them.
// Unlocking makes every run in this tab a dev run (run.js devSession): it never reaches the leaderboard or run log.
async function unlockDev() {
  const box = overlay.querySelector('[name="dev-pass"]'), pass = box.value.trim();
  let open = false;
  try {
    const r = await fetch('api/dev', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pass }) });
    const a = await r.json();
    open = !!a.open;
    if (a.why === 'slow') { box.value = ''; box.placeholder = 'Wait 3 s, then try again'; return; }
    if (a.why === 'unset') { box.value = ''; box.classList.add('wrong'); box.placeholder = 'No dev password set on the server'; return; }
  } catch {   // no Worker answering: only your own computer's file server opens without one
    open = ['localhost', '127.0.0.1'].includes(location.hostname);
  }
  if (!open) { box.value = ''; box.classList.add('wrong'); box.placeholder = 'Wrong password'; box.focus(); return; }
  overlay.classList.remove('dev-ask');
  overlay.classList.add('dev-open');
  try { sessionStorage.setItem(DEV_KEY, '1'); } catch {}
  run.devRun();   // the run in progress stops counting too
  openSheet('dev');
}
// Players never see the Dev button: five quick taps on the version bring it up (the fps readout shows once unlocked)
let verTaps = 0, verTimer = 0;
for (const ver of overlay.querySelectorAll('.ver, .set-ver')) ver.addEventListener('click', () => {
  clearTimeout(verTimer); verTimer = setTimeout(() => { verTaps = 0; }, 1500);
  if (++verTaps >= 5) overlay.classList.add('dev-reveal');
});
// a tap on the title's version keeps its list of the last 5 versions open; a tap anywhere else, or Escape, closes it
const verBox = overlay.querySelector('.ver-box');
const openVersions = (on) => { verBox.classList.toggle('open', on); verBox.firstElementChild.setAttribute('aria-expanded', on); };
overlay.addEventListener('click', (e) => {
  if (!e.target.closest('.ver, .set-ver')) verTaps = 0;   // a tap elsewhere ends the five quick taps
  openVersions(!!e.target.closest('.ver-log') || (!!e.target.closest('.ver') && !verBox.classList.contains('open')));
});
overlay.querySelector('[name="dev-pass"]').addEventListener('keydown', (e) => { if (e.key === 'Enter') unlockDev(); });
try { if (sessionStorage.getItem(DEV_KEY)) overlay.classList.add('dev-open'); } catch {}   // still open after a reload into the other act
document.addEventListener('pointerlockchange', () => {
  if (state.mode !== 'play' || IS_TOUCH) return;
  const locked = document.pointerLockElement === renderer.domElement;
  if (input.drag) { if (locked) document.exitPointerLock(); return; }   // Drag to look: a lock that lands late is let go, and never pauses
  if (locked) { lockTry++; clearTimeout(lockWait); lockMsg.hidden = true; inPlay(); }
  overlay.hidden = locked || menus.open || run.phase === 'dead' || run.phase === 'won';   // a finished run shows its end screen, not the pause menu
  if (locked) mainMenu.launch();
  else mainMenu.cancelLaunch();
});
addEventListener('keydown', (e) => {
  if (e.repeat || e.target.closest?.('input, textarea, select')) return;
  if (e.code === 'Escape' && !scrim.hidden) { openSheet(null); return; }
  if (e.code === 'Escape') { openVersions(false); overlay.querySelector('.ver').blur(); }   // (a focused version shows its list too)
  if (e.code === 'Escape' && input.drag && scrim.hidden && overlay.hidden && run.phase !== 'dead' && run.phase !== 'won') pause();   // no capture to let go of: Escape pauses itself
  if (e.code === 'KeyC' && state.mode === 'play' && !menus.open && !overlay.hidden && !placeCard.on) openCreator();
  else if (e.code === 'Escape' && state.mode === 'creator') creator.cancel();
  if (e.code === 'KeyM') {
    if (soundLevel === 'off') hud.toast('Sound is Off in Settings');
    else { setMuted(!isKeyMuted()); syncSettings(); hud.toast(isKeyMuted() ? 'Sound off (M turns it back on)' : 'Sound on'); }
  }   // said, so a stray M never reads as the sound breaking
  if (e.code === 'F3') { e.preventDefault(); state.debug = !state.debug; hud.setDebug(''); }
});

// Build every game material's GPU program now, behind the menu, instead of the moment each
// thing first appears. With the apartment's many lights these programs are big, and building
// several mid-game stalled phones for long enough that the browser reset the GPU.
const playBtn = overlay.querySelector('.play');
let warming = true;   // no frames drawn meanwhile: a frame would build every program it sees at once
// ?soon=1 (experiments.js): Play works once what the title shows is built; the rest is built while the game stands still
const SOON = EXPERIMENTS.soon === 1;
const later = new WarmLater({ renderer, scene, camera, drawnInto: () => drawnInto(), target: () => gfx.sceneTarget() });
GAME.later = later;
async function warmUp() {
  JF_LOAD.mark('warm0');
  playBtn.disabled = true;
  playBtn.textContent = 'Loading…';
  const mapped = enemies.nav?.build(nextTask);   // alongside the shaders building (the GPU's work leaves the CPU free)
  const P = player.position;
  // every bug this act can send (run.js stageBugs), and four more to wear the frost, the chill, the hit flash and the acid melt
  const kinds = stageBugs(stage), wear = kinds[0] || Object.keys(TYPES)[0];
  enemies.warmed = kinds;
  const temp = [...kinds, wear, wear, wear, wear].map((t, i) => {
    const e = enemies.spawn(t, P.clone().add(new THREE.Vector3(0.03 * i, 0.01, 0.06)));
    e.mesh.scale.setScalar(e.baseScale);
    e.face.scale.setScalar(e.baseScale);
    return e;
  });
  const heaps = temp.map((e) => e.root.getObjectByName('mound')).filter(Boolean);
  xpDrops.drop(P.clone(), 1, 1);
  const tentacles = [lash.mesh(), lash.mesh()];
  tentacles[1].material = lash.goldMat;
  tentacles.forEach((m) => { m.position.copy(P); m.scale.set(0.002, 0.05, 0.002); });
  fx.puff(P.clone(), 0xffffff, 0.01, 1);
  fx.ring(P.clone(), 0xffffff, 0.05, 1);
  fx.wild?.warm(P);
  fx.burst(P.clone().setY(P.y + 0.02), ['#ffffff'], 2);
  fx.splat(P.clone(), 0xffffff, 0.01, 'ink');   // the floor marks' painted sheet (every shape shares its shader)
  if (fx.landing) { fx.landing.throw(P, 1, 0.01); fx.landing.mark(P, 0.02); fx.landing.stone(P, 0.02); }   // the wet marks and drops of a landing
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.005), FLASH);
  flash.position.copy(P).setY(P.y + 0.02);
  scene.add(flash);
  const ashWarm = new THREE.Mesh(flash.geometry, fx.fireAshMat);
  ashWarm.position.copy(P).setY(P.y + 0.02);
  scene.add(ashWarm); batcher.track(ashWarm);   // fire / lightning ash, instanced
  run.gadgets.warm(true, P.clone().setY(P.y + 0.02));
  run.shield.group.visible = true;                       // prepare the Shield's shell before anything gives one
  run.shield.group.scale.setScalar(0.001);
  run.mirage.prepare(); run.mirage.group.visible = true;
  run.fireTrail.warm(true, P.clone().setY(P.y + 0.002));
  run.tether.warm(true, P.clone().setY(P.y + 0.02));
  run.wake.warm(true, P.clone().setY(P.y + 0.002));
  run.turrets.warm(true, P.clone().setX(P.x + 0.05));
  enemies.glowPools.warm(true, P.clone().setY(P.y + 0.002));   // a firefly's glowing pool and its Warning
  enemies.gasBells.warm(true, P.clone().setY(P.y + 0.002));   // a gas bell's Warning (a crane fly's is the same two shaders)
  enemies.prismBalls.warm(true, P.clone().setY(P.y + 0.02));
  if (APT.jungle?.place === 'coast') { enemies.sandDevils.warm(true, P.clone().setY(P.y + 0.002)); enemies.snapBubbles.warm(true, P.clone().setY(P.y + 0.002)); heaps.forEach((m) => { m.visible = true; }); }   // the coast's own two, and the sand a Mantis shrimp digs into
  enemies.energyBalls.warm(true, P.clone().setY(P.y + 0.02));   // a stag beetle's ball   // a butterfly's bolt and its Warning
  const warmAdorn = ADORNMENTS.map(k => run.adorn.piece(k).group);
  warmAdorn.forEach(g => { g.visible = true; });
  run.evolutionReveal.warm(true);
  run.elites.warm(true, P.clone().setY(P.y + 0.03), [...(stage.elites || []), ...(stage.decor || [])].map((s) => s.kind));   // this act's Elites only
  run.roomTreasures[0].show(P.clone(), 22);                // a treasure's chest and its timer ring
  run.blight?.show(P.clone(), 0, { quiet: true });          // and what the corruption grows over it (blights.js)
  const warmBubbles = [run.bubbles.mesh(), run.bubbles.mesh(run.bubbles.tint.gold)];   // the soap film (one program, one batch)
  warmBubbles.forEach((m) => { m.position.copy(P).setY(P.y + 0.03); m.scale.setScalar(0.01); });
  const warmLooks = run.bubbles.looks.warm(P.clone().setY(P.y + 0.03));   // every element projectile
  const warmBeam = run.bubbles.beams.warm(P.clone().setY(P.y + 0.03));   // the Prism Jelly's Light Beam (one program, one batch)
  const warmNode = run.bubbles.beams.node(P.clone());                    // and its crystals (Crystal Web, Afterimage)
  const warmFx = [new THREE.Mesh(run.bubbles.puddleGeo, run.bubbles.acidMat)];
  warmFx.forEach((m) => { m.position.copy(P); scene.add(m); });
  const [frozen, chilled, flashed, melted] = temp.slice(-4);
  frozen.markT = frozen.freezeT = 1;            // Sticky Note and Ice Cube looks (also warms enemies.frostMat instanced)
  enemies.markLook(frozen, 0);
  chilled.slowT = chilled.chillT = 1;           // the slow ring and a chilled bug's ice crown
  enemies.markLook(chilled, 0);
  flashed.mesh.traverse((o) => { if (o.isMesh) o.material = FLASH; });   // the hit flash / zap strobe, instanced
  melted.mesh.traverse((o) => { if (o.isMesh) o.material = fx.acid.gooMat; });   // an acid-finished bug melting (acid-looks.js)
  // this act's boss (not in a scene before its stage door: the boss is through it, in the next scene's page)
  const warmBoss = stage.stageDoor || stage.openEnd ? null : makeBoss(stage.boss, scene, enemies, fx, world, { arena: ARENA, toughness: stage.toughness });
  warmBoss?.warm?.(true);                         // (and what only shows mid-fight: the Clog's acid)
  // every model's shadow shape, drawn once from above (shadow-shapes.js): this act's bugs, its Elites and its boss
  systems.shadow.buildShapes(renderer, { looks: enemies.looks, models: kinds.map((t) => ({ name: TYPES[t].model || t, r: TYPES[t].r })), proxies: [...enemies.list.filter((e) => e.proxy).map((e) => e.proxy), warmBoss] });
  const spit = new THREE.Mesh(enemies.shotGeo, enemies.shotMat);
  spit.position.copy(P).setY(P.y + 0.03);
  scene.add(spit);
  batcher.sync();                                // build the instanced batches so they compile too
  // furniture the camera sees through, as the see-through copies it will swap in (camera.js)
  // (and what the boss fight keeps faint though it doesn't collide: the Clog's shower curtain)
  const seeThrough = tpc.seeThroughWarmers(null, (stage.boss.seeThrough || []).flatMap((n) => meshesNamed(scene, n)));
  seeThrough.forEach((m) => scene.add(m));
  shelve();
  const prepared = async (only) => {
    try {
      JF_LOAD.mark('prep0');
      await prepareGraphics((f) => JF_LOAD.step(0.4 + 0.38 * f, 'Preparing the graphics…', 0.76, 12), only);
      JF_LOAD.mark('prep1');
      await JF_LOAD.step(0.78, 'Almost ready…', 0.96, 9);
      JF_LOAD.mark('up0');
      uploadAll(false, !only);
      JF_LOAD.mark('up1');
    } catch (e) {
      reportError(e, 'preparing graphics');
    }
  };
  if (!SOON) await prepared();
  seeThrough.forEach((m) => scene.remove(m));   // not disposed: that would throw the built shaders away
  run.gadgets.warm(false);
  run.shield.update(0);
  run.mirage.group.visible = false;
  run.fireTrail.warm(false);
  run.tether.warm(false);
  run.wake.warm(false);
  run.turrets.warm(false);
  enemies.glowPools.warm(false);
  enemies.gasBells.warm(false);
  enemies.prismBalls.warm(false); enemies.sandDevils.warm(false); enemies.snapBubbles.warm(false); heaps.forEach((m) => { m.visible = false; });
  enemies.energyBalls.warm(false);
  run.evolutionReveal.warm(false);
  warmAdorn.forEach(g => { g.visible = false; });
  run.elites.warm(false);
  run.roomTreasures[0].hide(); run.blight?.hide();
  warmBubbles.forEach((m) => { m.visible = false; run.bubbles.pool.push(m); });
  warmLooks.forEach((m) => run.bubbles.looks.release(m));
  if (warmBeam) run.bubbles.beams.drop(warmBeam);
  run.bubbles.beams.unnode(warmNode);
  warmFx.forEach((m) => scene.remove(m));
  // (its materials stay: disposing them would throw away the shaders just built, and act 4's arena
  // starts its real Encore at once, which then built them mid-fight)
  const disposeMaterial = THREE.Material.prototype.dispose;
  THREE.Material.prototype.dispose = () => {};
  try { warmBoss?.dispose(); } finally { THREE.Material.prototype.dispose = disposeMaterial; }
  scene.remove(flash);
  scene.remove(ashWarm);
  scene.remove(spit);
  temp.forEach((e) => enemies.kill(e, true));
  enemies.list = enemies.list.filter((e) => !temp.includes(e));   // keep the elites run.start() registered
  xpDrops.clear();
  fx.clear();
  tentacles.forEach((m) => { m.visible = false; m.material = lash.mat; lash.pool.push(m); });
  // ?soon=1: with the warm-up's things gone, build only what the title shows (the scene as it is); the
  // shelf, which holds everything warmUp showed, is built while the game stands still (warm-later.js)
  if (SOON) {
    batcher.sync();   // the emptied batches hide (a batch shows only while it has something to draw)
    await prepared(true);
  }
  // Warm the composer's passes (N8AO, DOF, bloom) once on the clean scene with culling & HIDDEN restored
  if (gfx.composer) {
    await JF_LOAD.step(0.98, 'Almost ready…');
    JF_LOAD.mark('comp0');
    const mask = camera.layers.mask;
    camera.layers.enable(0);
    try { gfx.render(); } catch (e) { reportError(e, 'preparing graphics'); } finally { camera.layers.mask = mask; }
    JF_LOAD.mark('comp1');
  }
  JF_LOAD.mark('map0');
  await mapped;
  JF_LOAD.mark('map1');
  playBtn.disabled = false;
  playBtn.textContent = 'Play';
  warming = false;
  if (SOON) {   // what the opening built and drew is left out
    const shown = new Set(standIns(new THREE.Group(), true).children.map((p) => p.userData.warmKey));
    later.start(shelf.children.filter((p) => !shown.has(p.userData.warmKey)));
  }
}

// renderer.compileAsync, a few programs at a time: the GPU builds them all in the background, and
// each is waited for in turn (getUniforms waits for its build), handing the page back every 40 ms
// so the loading screen moves and says how far along it is. Where the browser lacks
// KHR_parallel_shader_compile that wait is the build itself, which compileAsync would leave to the
// first frame, all at once.
// Only for what is drawn: Low draws to the screen (tone mapped), Medium/High into the composer's
// render target (linear, no tone mapping), and each needs its own program for every material.
// Switching between them in the pause menu prepares the other set then (retier), from the scene
// and the shelf of what warmUp showed.
async function prepareGraphics(progress, only = false) {
  const lite = gfx.quality === 'low' || EXPERIMENTS.lite === 1;   // Low's plain materials (lite-materials.js)
  if (lite !== liteOn()) tpc.unfadeAll();   // a fade puts back the material it took, from the other set
  setLite(lite, { scene, shelf, apartment: APT.root, batches: statics.batches });
  gfx.mirror?.attach(!lite);   // the floor mirror's live glass: Low never shows it (mirror.js)
  const programs = new Set(), was = renderer.getRenderTarget(), layers = camera.layers.mask;
  try {
    camera.layers.enable(0);   // as uploadAll draws it: the home portrait may have isolated its own layer
    renderer.setRenderTarget(drawnInto());
    for (const root of only ? [standIns(new THREE.Group(), true)] : [scene, shelf]) for (const m of renderer.compile(root, camera, scene)) programs.add(renderer.properties.get(m).currentProgram);
  } finally {
    renderer.setRenderTarget(was);
    camera.layers.mask = layers;
  }
  const waiting = [...programs], total = waiting.length || 1;
  while (waiting.length) {
    const until = performance.now() + 40;
    for (let i = 0; i < waiting.length && performance.now() < until; ) {
      const program = waiting[i];
      if (program && !program.isReady()) { i++; continue; }   // don't head-of-line block behind one slow shader
      program?.getUniforms();
      waiting.splice(i, 1);
    }
    await progress(1 - waiting.length / total);
  }
}

const nextTask = () => new Promise((r) => setTimeout(r));
const tiny = new THREE.WebGLRenderTarget(4, 4);   // stands in for the composer's: the same shaders
const drawnInto = () => (gfx.composer ? tiny : null);

// One stand-in per material and kind of mesh warmUp showed, kept so the other graphics set can be
// prepared after those things have left the scene (a bug type, the boss, an evolution's look).
const shelf = new THREE.Group();
const shelve = () => standIns(shelf);
// (shown: only what a frame can draw now, on the game's layer or the title portrait's: ?soon=1's opening)
const SHOWN = new THREE.Layers();
SHOWN.enable(30);
function standIns(into, shown = false) {
  const seen = new Set();
  scene[shown ? 'traverseVisible' : 'traverse']((o) => {
    if (!(o.isMesh || o.isPoints || o.isLine || o.isSprite) || o.isBatchedMesh || (shown && !o.layers.test(SHOWN))) return;
    const g = o.geometry, shape = g ? [Object.keys(g.attributes), Object.keys(g.morphAttributes), g.attributes.color?.itemSize] : '';
    for (const m of [].concat(o.material || [])) {
      const key = `${m.uuid}|${o.type}|${!!o.isInstancedMesh}|${!!o.instanceColor}|${!!o.morphTexture}|${shape}`;   // (an InstancedMesh's type is 'Mesh': a batch shares its pieces' material, and needs its own program)
      if (seen.has(key)) continue;
      seen.add(key);
      let p;
      if (o.isInstancedMesh) {
        p = new THREE.InstancedMesh(g, m, 1);
        if (o.instanceColor) p.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(3), 3);
        p.morphTexture = o.morphTexture;
      } else if (o.isSkinnedMesh) { p = new THREE.SkinnedMesh(g, m); p.bind(o.skeleton, o.bindMatrix); }
      else if (o.isSprite) p = new THREE.Sprite(m);
      else p = new (o.isPoints ? THREE.Points : o.isLineSegments ? THREE.LineSegments : o.isLineLoop ? THREE.LineLoop : o.isLine ? THREE.Line : THREE.Mesh)(g, m);
      p.userData.warmKey = key;
      into.add(p);
    }
  });
  return into;
}

// Graphics switched between Low and Medium/High: build the other set behind the menu before play goes on
let playLabel = null, retiers = 0;
gfx.onRetarget = () => {
  if (!retiers++) playLabel = playBtn.textContent;
  warming = true;
  playBtn.disabled = true;
  playBtn.textContent = 'Preparing graphics…';
  gfx.ready = (gfx.ready || Promise.resolve()).then(retier);
};
gfx.onRewarm = () => uploadAll(true);   // Medium <-> High: the room and the passes into High's buffers or back
async function retier() {
  warming = true;
  later.stop();   // the scene and the whole shelf are built here
  try {
    await prepareGraphics(nextTask);
    uploadAll(true);
  } catch (e) {
    reportError(e, 'preparing graphics');
  }
  if (--retiers) return;   // another switch is queued behind this one
  playBtn.disabled = false;
  playBtn.textContent = playLabel;
  warming = false;
}

// Put every texture and mesh on the GPU now. Otherwise each goes up the first time it comes into
// view, and a turn of the camera that brings in a corner of the room stalls a phone for a frame.
function uploadAll(gamePasses = false, hidden = true) {
  const cameraMask = camera.layers.mask;
  const seenTex = new Set();
  scene.traverse((o) => {
    for (const m of [].concat(o.material || [])) for (const k in m) {
      const t = m[k];
      if (t?.isTexture && !seenTex.has(t)) { seenTex.add(t); renderer.initTexture(t); }
    }
  });
  const culled = [];
  scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
  statics.showAll();   // and the furniture batches' pieces out of view
  // Drawn into the buffer play really draws the room into (its format and smoothing), not a stand-in:
  // a GPU readies each kind of surface per buffer kind, and a vent ride that lifted the camera over
  // furniture it had never drawn there paid for all of it in one long frame. Only a 4 by 4 corner.
  const was = renderer.getRenderTarget(), target = gfx.sceneTarget();
  const clip = target && { test: target.scissorTest, rect: target.scissor.clone() };
  try {
    camera.layers.enable(0);   // the home portrait may already have isolated its own layer
    if (hidden) camera.layers.enable(HIDDEN);   // and the batched pieces' own meshes, drawn by themselves when the camera fades one (static-batch.js; ?soon=1's opening leaves them to warm-later.js)
    if (target) { target.scissorTest = true; target.scissor.set(0, 0, 4, 4); }
    else { renderer.setScissorTest(true); renderer.setScissor(0, 0, 4, 4); }   // Low: the screen, under the loading screen or menu
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    gfx.warmTransparency();            // the see-through things into N8AO's own buffers for them, where it draws
    gfx.mirror?.warm(scene, camera);   // and the room into the floor mirror's picture buffer
  } finally {
    if (clip) { target.scissorTest = clip.test; target.scissor.copy(clip.rect); } else renderer.setScissorTest(false);
    renderer.setRenderTarget(was);
    culled.forEach((o) => { o.frustumCulled = true; });
    camera.layers.mask = cameraMask;
  }
  // Composer passes (N8AO, DOF, bloom) run after culling & HIDDEN are restored, never on duplicate off-screen geometry
  if (gamePasses && gfx.composer) {
    camera.layers.enable(0);
    try { gfx.render(); } finally { camera.layers.mask = cameraMask; }
  }
}

overlay.hidden = false;
// On from the act before (run.actComplete): no main menu, just the act's name while it loads,
// then straight into it. Phones start on their own, unless full screen needs a tap first (diveIn); desktop needs one click to lock the mouse.
// The same for a new run sent here by the pick of a world (`fresh`: startRun)
const continuing = !!peekAction()?.continue && (!!carried() || !!peekAction().fresh);
const titleEl = overlay.querySelector('h1');
if (continuing) {
  overlay.classList.add('cont');
  titleEl.textContent = JUNGLE ? WORLDS[wildAct() - 1].place : `Act ${stage.id} · ${clockText(stage.clock[0])}`;
  overlay.querySelector('.cont-note').textContent = JUNGLE ? '' : stage.subtitle;
}
// a run kept from a closed tab (stages.js): the act 1 menu offers to pick it up at the act it reached
const keptScore = (k) => ` · Score ${(+(k.carry.mid?.now.score ?? k.carry.score) || 0).toLocaleString()}`;
function showKept() {
  if (mainMenu.home && !overlay.hidden) checkSaving();
  // a run kept in each world: the title offers the one played last (the other is asked about once its world is picked)
  const on = !continuing && worldsOpen(), kept = on ? keptRun() : null, wild = on ? keptWild() : null;
  const k = wild && !(kept?.at > wild.at) ? wild : kept, btn = overlay.querySelector('.resume');
  btn.hidden = !k;
  btn.dataset.world = k && k === wild ? 'wild' : 'apartment';
  if (k && k === wild) btn.innerHTML = `Continue in ${the(k.place)}<small>Level ${k.carry.mid?.now.level ?? k.carry.level}${keptScore(k)}</small>`;
  else if (k) btn.innerHTML = `Continue act ${k.act}<small>${(k.act === 1 ? APARTMENT[0] : stageOf(k.act, k.scene)).subtitle} · Level ${k.carry.mid?.now.level ?? k.carry.level}${keptScore(k)}</small>`;
}
showKept();
if (!continuing && worldsOpen() && !picksType()) loadWorlds().catch(() => {});   // their Play opens it at once
GAME.showKept = showKept;
GAME.showAppNote = showAppNote;
GAME.showGpuNote = showGpuNote;
function endContinue() {
  if (!overlay.classList.contains('cont')) return;
  overlay.classList.remove('cont');
  titleEl.textContent = 'Jelly Run';
}
// The next act is ready. A phone starts by itself when it's full screen already (a tap while it loaded, boot.js) or can't
// be; else the act waits for a tap, so it never plays between the browser's bars until a pause and Resume.
function diveIn() {
  if (placeCard.on) return placeCard.ready(() => startRun());   // the new world's own card has the tap (place-card.js)
  const go = () => { if (overlay.classList.contains('cont')) { play(); endContinue(); } };
  if (IS_TOUCH && !canGoFull()) return go();
  playBtn.textContent = IS_TOUCH ? 'Tap to dive in' : 'Click to dive in';
  if (IS_TOUCH) document.addEventListener('fullscreenchange', go, { once: true });   // a tap beside the button, or one as the load ended
}
GAME.diveIn = diveIn;
// Stories (src/stories.js, areas in src/stories/): index.html?story=<name> opens one live; index.html?stories lists them
const storyParams = new URLSearchParams(location.search);
export const ready = warmUp().then(() => {
  if (Graphics.highAO(bakedContacts)) {   // a pick of High later then finds it here (on a phone in a baked room no tier draws it: never fetched)
    if (window.requestIdleCallback) requestIdleCallback(() => loadN8AO(), { timeout: 4000 }); else setTimeout(loadN8AO, 2000);
  }
  field.loadMs = performance.now();   // since navigation start: how long until Play worked
  const first = firstOfBuild(), gl = renderer.getContext(), made = enemies.nav?.made;
  field.load = loadFacts(JF_LOAD.steps, JF_LOAD.hiddenMs, first,
    performance.getEntriesByType('resource').filter((e) => e.name.startsWith(location.origin) && /\.(js|css|glb|json|kdl|mp3|png|jpg|webp|woff2)(\?|$)/.test(e.name)),
    // where the wait went, and what the phone offers (the Safari GPU name is only "Apple GPU"); the visit row (visit.js) carries it too
    { split: loadSplit(JF_LOAD.marks), programs: renderer.info.programs?.length ?? 0, parallel: !!gl.getExtension('KHR_parallel_shader_compile'),
      gpu: String(gpuName(gl) || '').slice(0, 60), ...(made ? { map: made.how, mapMs: Math.round(made.ms) } : {}), ...(EXPERIMENTS.soon !== null ? { soon: EXPERIMENTS.soon } : {}), ...(SOFT ? { soft: 1 } : {}) });
  visit.set({ first, load: field.load });
  JF_LOAD.settled = true;
  // the dev 1 on 1 picker reloaded into this act to fight an elite here: set that fight up
  const then = pendingAction();
  if (then?.continue && continuing) diveIn();
  if (then?.duel) { const pick = run.duelChoices().find((p) => p.name === then.duel); if (pick) run.startDuel(pick); }
  if (then?.roam) { const pick = run.roamChoices().find((p) => p.name === then.roam); if (pick) run.startRoam(pick); }
  if (then?.boss) { const pick = run.bossChoices().find((p) => p.name === then.boss); if (pick) run.startBossFight(pick); }
  if (then?.layout) openLayout();   // the layout editor's act buttons reload into the act with it open
  if (storyParams.has('bench')) { import('./bench.js').then((B) => B.offer()); return; }   // index.html?bench: the phone bench
  if (!storyParams.has('story') && !storyParams.has('stories')) return;
  import('./stories.js').then((S) => (storyParams.has('story') ? S.mount(storyParams.get('story')) : S.list()));
});

// How often and how sharp (pacing.js): phones cap at 60 fps by default, also on a 120 Hz screen (Settings offers 30,
// the cooler pick for a long run),
// everything draws slowly behind a menu, and the governor lowers the pixel ratio when frames run
// long and raises it back with headroom.
const pacer = new FramePacer({ fps: IS_TOUCH ? phoneFps : LOOK.num('desktop-fps', 0), menuFps: LOOK.num('menu-fps', 20) });
// ?msaa=2|4 (src/experiments.js) trades pixels for smooth edges: a phone then draws at most --msaa-pixel-ratio
const maxRatio = Math.min(devicePixelRatio || 1, IS_TOUCH ? LOOK.num('phone-pixel-ratio', 1.5) : LOOK.num('desktop-pixel-ratio', 2),
  IS_TOUCH && EXPERIMENTS.msaa ? LOOK.num('msaa-pixel-ratio', 1.25) : Infinity);
// a desktop drawing in software (SOFT) may go under pixel ratio 1, and starts there: every pixel costs the processor
const minRatio = SOFT && !IS_TOUCH ? LOOK.num('soft-min-pixel-ratio', 0.5) : Math.min(maxRatio, LOOK.num('min-pixel-ratio', 1));
const startRatio = SOFT && !IS_TOUCH ? Math.min(maxRatio, LOOK.num('soft-pixel-ratio', 0.75)) : maxRatio;
const governor = new FrameGovernor({ fps: pacer.fps || 60, scale: startRatio, max: maxRatio, min: Math.min(minRatio, startRatio) });
gfx.setRatio(startRatio, maxRatio);
// the player's frame-rate pick (phones only): the governor now aims for it
function setFps(f) {
  phoneFps = pacer.fps = f;
  field.reset();
  governor.restart(f);
  try { localStorage.setItem(FPS_STORE, String(f)); } catch {}
}
const field = new FieldPerf();
// Was the graphics chip done with this frame well within the time we aim for? Asked only while frames run long: if it was,
// the browser sets the pace, not the pixels (pacing.js). A late timer (a busy page) says nothing.
let fence = null, quick = null;
function askGpu(from) {
  const gl = renderer.getContext();
  if (fence || !(fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0))) return;
  gl.flush();
  setTimeout(() => {
    if (performance.now() - from <= governor.base) quick = gl.getSyncParameter(fence, gl.SYNC_STATUS) === gl.SIGNALED;
    gl.deleteSync(fence); fence = null;
  }, 0.75 * governor.base - (performance.now() - from));
}
function adapt(ms) {
  const c = governor.sample(ms, lastWork, quick);
  quick = null;
  if (c?.scale) gfx.setRatio(c.scale, maxRatio);
  field.sample(ms, governor.base, governor.scale, run.t);
  if (c?.scale) field.mark('resize');   // (after the sample: this frame's own cost shows in the next interval)
}
// what a long frame is put down to (field-perf.js CAUSES)
bus.on('vent_ride', () => field.mark('vent'));
bus.on('enemy_killed', ({ silent }) => { if (!silent) field.mark('kill'); });
bus.on('elite_defeated', () => field.mark('elite'));
bus.on('moment', (name) => field.mark(name));
// what the run log sends with each act summary (run.js recordRun): frame numbers and the Settings picks, nothing else
run.fieldReset = () => field.reset(COLD);
run.fieldNumbers = () => ({
  perf: field.summary({ tier: gfx.quality, cap: pacer.fps || 0, dpr: Math.round(devicePixelRatio * 100) / 100, w: innerWidth, h: innerHeight, lost: gpu.restores, ...skips() }),
  settings: { graphics: gfx.choice, fps: IS_TOUCH ? phoneFps : 0, text: textSize, easy: easyChosen(), music: musicOn, sound: !isMuted(), calm: juice.calm, calmOs: reducedMotion.matches },
});
function pacingReadout() {
  const g = governor, last = g.log[g.log.length - 1];
  return `${gfx.quality} | cap ${pacer.fps || 'none'} | aim ${(1000 / g.target).toFixed(0)} fps`
    + (lightSlots ? ` | lamps ${lightSlots.lit().length}/${lightSlots.lamps.length}` : '')
    + (last ? ` | last: ${last.why} ${last.scale}` : '');
}
window.pacing = { pacer, governor, lightSlots, field, skips };

// The graphics chip resetting (iOS backgrounding, out of GPU memory): pause, rebuild, resume
const gpu = recoverGpu({ renderer, scene, camera, gfx, prepare: () => { later.stop(); return prepareGraphics(nextTask); }, pause: () => { if (document.pointerLockElement) document.exitPointerLock(); pause(); } });
// iOS can lose the context while the page is hidden without telling the page: check on return
// and leaving the game (another tab or app, the phone locked) pauses it, so nothing hits the jelly unseen
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    run.recordRun('in-progress');
    run.keepProgress();   // a phone may drop the page while it's away
    run.bubbles.silenceAttacks();
    if (run.phase !== 'dead' && run.phase !== 'won') pause();   // a finished run keeps its end screen
  }
  if (!document.hidden && renderer.getContext().isContextLost() && !gpu.lost) {
    renderer.domElement.dispatchEvent(new Event('webglcontextlost', { cancelable: true }));
  }
  if (!document.hidden) void board.runLog?.flush();
});

// has this BUILD loaded in this browser before (field-perf.js `load.first`: 1 = no, 0 = yes, null = can't tell)
function firstOfBuild() {
  try {
    const first = localStorage.getItem('jf-loaded-build') !== BUILD;
    localStorage.setItem('jf-loaded-build', BUILD);
    return first ? 1 : 0;
  } catch { return null; }
}

const clock = new Clock();
let lastFrame = 0, lastWork = 0, frameFails = 0, holding = false, heldSince = 0;
const DEAD_FRAMES = 120;
// The title and "Change your look" show the jelly close up: no focus blur on it, and on a desktop
// it draws up to --title-pixel-ratio (never past --title-max-width pixels across) at full frame rate.
const titleView = () => state.mode === 'creator' || ((mainMenu.home || mainMenu.launching) && !overlay.hidden && state.mode === 'play');
let titleRatio = 0;
function sharpenTitle(title) {
  if (gfx.dof) gfx.dof.uniforms.strength.value = title ? 0 : tpc.fight?.blur ?? 1;   // (`blur`: a Boss who stands far off and is meant to be seen)
  // (not in the test browser: its software GPU pays for every pixel)
  const want = title && !IS_TOUCH && !navigator.webdriver && gfx.quality !== 'low'
    ? titlePixelRatio(innerWidth, LOOK.num('title-pixel-ratio', 2), LOOK.num('title-max-width', 3840)) : 0;
  if (want === titleRatio) return;
  titleRatio = want;
  gfx.setRatio(want || governor.scale, want || maxRatio);
}
// One animation frame. The governor's pixel-ratio change goes in before the frame is drawn:
// resizing the canvas clears it, so a change made after drawing showed as a whole black frame.
GAME.frame = (now) => {
  input.frameAt = performance.now();
  if (warming) return;
  const covered = !overlay.hidden || menus.open || kit.open;
  const title = titleView();
  pacer.menuFps = title ? LOOK.num(IS_TOUCH ? 'title-fps-phone' : 'title-fps-desktop', IS_TOUCH ? 30 : 60) : LOOK.num('menu-fps', 20);
  sharpenTitle(title);
  let playing = !covered && state.mode === 'play' && !run.paused;
  // ?soon=1: the rest of the warm-up is built while the game stands still; the run's first moving frame (after its
  // first step, which opens the opening pick, or the first of an act's opening) waits for it, so nothing is built during play
  // (a build that never finishes can't keep the run waiting: past --soon-hold-max what is left is built when first drawn)
  if (holding && now - heldSince > LOOK.num('soon-hold-max', 20) * 1000) later.stop();
  const warm = later.pending && (!playing || run.startPicked || run.opened), held = warm && playing;
  if (held && !holding) heldSince = now;
  if (held) playing = false;
  if (held !== holding) { holding = held; if (held) { hud.toast('Getting ready…', 60000); openVoice?.stop(); } else hud.untoast(); }   // (an act's opening stands still too: its voice picks up where it is)
  const hidden = !!menus.scene?.covers;                         // a new world's pick stands over the whole game (wild-pick.js): only its own pictures draw,
  const due = pacer.due(now, covered && !menus.closing && !(hidden && menus.spinning));   // so its reels are kept time with at full rate; and play comes back at full rate as a pick ends
  if (playing) field.callback(now, !due); else field.rest();
  noteSilent(playing && !(count.left > 0) && run.startPicked && !(run.hintT > 0) && !run.hintAfter);   // once the opening pick and tips are done
  if (!due) return;
  if (warm) {   // on a frame that is drawn: on Low its corner of the screen is drawn over at once (warm-later.js)
    later.tick(held ? 60 : 30, !picking() && !hidden);
    if (later.failed) { reportError(later.failed, 'preparing graphics'); later.failed = null; }
  }
  const t0 = playing ? performance.now() : 0;
  const ms = now - lastFrame;
  lastFrame = now;
  const dt = clock.tick(now);
  try {
    if (playing) adapt(ms);
    if (!held) GAME.step(dt);
    if (!picking() && !hidden) GAME.render();   // the pick screen covers the whole game: only its own pictures draw
    lastWork = playing ? performance.now() - t0 : 0;   // the script time of the frame whose interval comes next
    if (playing) field.work(lastWork);
    if (playing && governor.wondering) askGpu(t0);
    frameFails = 0;
  } catch (e) {
    // one bad frame is reported and the game goes on; the same failure 120 frames running (2 s at 60) means the loop is dead
    if (++frameFails >= DEAD_FRAMES) fatal(e, 'frame'); else reportError(e, 'frame');
  }
};
renderer.setAnimationLoop((now) => GAME.frame(now));

// Handy for poking at things from the browser console
Object.assign(window, { teach, pacer, batcher, statics, ambient, floorLight, powered, THREE, touch, player, world, tpc, input, gfx, hud, run, enemies, lash, shadows: systems.shadow, xpDrops, traversal, menus, fx, gpu, kit });
