// Sets up three.js, loads the baked apartment, then starts the game.
import './rename.js';   // first: moves old saves to their new names before anything reads them
import { reportError, reportDied, fatal, watchCanvas } from './errors.js';
import { visit } from './visit.js';
import { fromTag } from './source.js';
import * as THREE from 'three';
import { patchLegacyFalloff, scaleLightsOnRender } from './legacy-lighting.js';
import { loadApartment } from './apartment.js';
import { loadBakedAO } from './baked-ao.js';
import { loadBakedLight } from './baked-light.js';
import { loadSkylineAtlas } from './skyline.js';
import { IS_TOUCH, canGoFull, goFull } from './touch.js';
import { placeCard } from './place-card.js';
import { loadLook } from './look.js';
import { loadContent } from './content.js';
import { currentAct, currentStage, keptRun, peekAction, useStage } from './stages.js';
import { STAMP, serverStamp, reloadIfStale, reloadAfterFailure } from './fresh.js';
import { EXPERIMENTS, worldOf } from './experiments.js';
import { createWithFallback, showNoGraphics } from './gl-context.js';
import { rememberSave } from './cloud-save.js';

// The apartment's colors and lights were authored for three.js r128 conventions
THREE.ColorManagement.enabled = false;
patchLegacyFalloff(THREE);

const canvas = document.getElementById('c');
// The camera sits 2 mm from walls, which a normal depth buffer can't resolve (walls flicker).
// A reversed depth buffer can, at no cost, on any GPU with EXT_clip_control (Safari 17.4+ on
// iPhone, desktop Chrome). Without it: desktop uses log depth (slower, it turns off early depth
// tests) and phones a bigger near plane (main.js). Asked on a spare canvas, since a renderer
// can't switch afterwards.
const clipControl = (() => {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    const has = !!gl?.getExtension('EXT_clip_control');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();   // give the spare context back: browsers cap how many live at once
    return has;
  } catch { return false; }
})();
// Only Low draws straight to the screen; Medium and High draw into the composer (graphics.js) and
// put one finished picture on it, so multisampling the screen there is memory and bandwidth for
// nothing. The renderer can't change that later: a switch to Low draws without it until the next load.
const startTier = (() => { try { return localStorage.getItem('jellyrun.graphics'); } catch { return null; } })();   // graphics.js's STORE
let renderer;
try {
  // refused? ask for less (no high-performance GPU, no reversed or log depth, no multisampling) before giving up
  ({ renderer } = createWithFallback((o) => new THREE.WebGLRenderer({ canvas, ...o }), {
    antialias: startTier === 'low', powerPreference: 'high-performance',
    reversedDepthBuffer: clipControl, logarithmicDepthBuffer: !clipControl && !IS_TOUCH,
  }));
} catch (e) { reportError(e, 'graphics'); placeCard.fail(); showNoGraphics(e); await new Promise(() => {}); }
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, IS_TOUCH ? 1.5 : 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = EXPERIMENTS.tone === 'agx' ? THREE.AgXToneMapping : THREE.ACESFilmicToneMapping;
renderer.localClippingEnabled = true; // the shark crosses the quilt through its own floor plane
// Opaque pieces sorted by shader program before material (three sorts by material only), so materials
// sharing a program draw back to back: about a quarter fewer program switches in a crowd, same picture.
// (story engine/opaque-pieces-draw-grouped-by-program)
{
  const props = renderer.properties, pid = (m) => props.get(m).currentProgram?.id ?? 1e9;
  renderer.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder
    || pid(a.material) - pid(b.material) || a.material.id - b.material.id || a.z - b.z || a.id - b.id);
}
watchCanvas(canvas);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.002, 200);
// The picture is sized from the canvas as laid out on screen, not from innerWidth/innerHeight: Chrome on
// Android going fullscreen from a tab (the Play tap, main.js) can fire its resize while those still hold
// the size from before, which left the picture squeezed sideways for the whole run. The canvas being
// resized with no event after it (or a late one) is caught by watching the canvas itself, which then
// tells everything else that sizes from the window (graphics.js's buffers, the HUD) with a fresh resize.
const drawn = new THREE.Vector2();
function resize() {
  const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight;
  if (renderer.getSize(drawn).x === w && drawn.y === h && camera.aspect === w / h) return false;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  return true;
}
addEventListener('resize', resize);
new ResizeObserver(() => { if (resize()) dispatchEvent(new Event('resize')); }).observe(canvas);
resize();
// three's setViewOffset also sets the camera's shape (aspect) from the full size it's given, and clearing the
// offset leaves that shape behind. Its callers (the title, the creator, the win and death views) pass the window's
// size, which is just as stale at the Play tap: a first run, straight from the title into play, stayed squeezed
// (angled and zoomed out) until a pause. The offset is kept as asked; the shape is always the picture's.
const setViewOffset = camera.setViewOffset;
camera.setViewOffset = function (...args) {
  setViewOffset.apply(this, args);
  renderer.getSize(drawn);
  if (this.aspect !== drawn.x / drawn.y) { this.aspect = drawn.x / drawn.y; this.updateProjectionMatrix(); }
};

// The loading screen stays up until the game is ready to play, saying what it's doing. Loading
// blocks the page for seconds at a time (building the rooms, the graphics), so each step waits for
// the screen to show it first; the swimming jelly (index.html) moves on its own meanwhile.
const bar = document.querySelector('#loading .bar i'), said = document.querySelector('#loading p');
// Fade the loading screen out, then take it out of the page: faded but still there, its looping animations
// kept the compositor drawing a full-screen layer over the game every frame, for the whole session.
function hideLoading() {
  const el = document.getElementById('loading');
  bar.style.transition = ''; bar.style.transform = 'scaleX(1)';
  el.classList.add('gone');
  setTimeout(() => { el.hidden = true; el.querySelector('.place-card')?.remove(); }, el.classList.contains('place') ? 1000 : 450);   // after its .4 s fade (index.html), or .9 s (place-card.js, whose pictures are let go of)
}
const shown = () => new Promise((r) => { requestAnimationFrame(() => setTimeout(r)); setTimeout(r, 100); });   // (a hidden tab draws no frames)
window.JF_LOAD = {
  steps: [],
  marks: {},   // named moments of the wait (ms since the page opened), for the load split (field-perf.js loadSplit)
  mark(name) { this.marks[name] = Math.round(performance.now()); },
  hiddenMs: 0, settled: false,   // how long the page was hidden while loading (field-perf.js reports it); main.js sets `settled`
  // f: how far along the whole load is, 0 to 1
  // to, secs: the page is blocked for seconds, so the bar eases on toward `to` over `secs` on the compositor
  // (it parks just short of the next step's mark; the real step ending snaps it forward)
  at(f, text, to, secs) {
    if (to) {
      const now = new DOMMatrix(getComputedStyle(bar).transform).a;
      bar.style.transition = 'none';
      bar.style.transform = `scaleX(${Math.max(f, now)})`;
      void bar.offsetWidth;
      bar.style.transition = `transform ${secs}s cubic-bezier(.2, .6, .4, 1)`;
      bar.style.transform = `scaleX(${Math.max(to, f, now)})`;   // (never back down: a step that ends past its creep mark just stays)
    } else { bar.style.transition = ''; bar.style.transform = `scaleX(${f})`; }
    if (text && said.textContent !== text) { said.textContent = text; this.steps.push([text, f, performance.now()]); visit.beat(); }
    else if (this.steps.length) this.steps.at(-1)[1] = f;
  },
  step(f, text, to, secs) { this.at(f, text, to, secs); return shown(); },
};
const loading = window.JF_LOAD;
loading.steps.push([said.textContent, 0, performance.now()]);
let hiddenAt = document.hidden ? performance.now() : 0;
document.addEventListener('visibilitychange', () => {
  if (loading.settled) return;
  if (document.hidden) hiddenAt = performance.now();
  else if (hiddenAt) { loading.hiddenMs += performance.now() - hiddenAt; hiddenAt = 0; }
});
// A page that never said goodbye (no pagehide) while it was loading or a run was kept: a phone dropping the page from memory, found on its reload
try {
  const [before, was] = (sessionStorage.getItem('jf-alive') || '').split(':');
  if (before && (was || keptRun())) reportDied(before, was);
  sessionStorage.setItem('jf-alive', visit.id + ':loading');
  addEventListener('pagehide', () => { try { sessionStorage.removeItem('jf-alive'); } catch {} });
} catch {}
// which version the server has now, asked while the rest loads (fresh.js)
const server = serverStamp(), asked = STAMP ? Promise.resolve(STAMP.build) : server.then((s) => s?.build || null);   // asked: this page's build, as far as it can know
// an old page (a tab the phone brought back) reloads into the new version as soon as the server answers, before the game starts
const leaving = STAMP ? reloadIfStale(server) : Promise.resolve(false);
// the honest wait: a first visit, or the first after an update, downloads everything (main.js notes the build it loaded)
try {
  const seen = localStorage.getItem('jf-loaded-build'), first = document.querySelector('#loading .first');
  const line = (text) => { first.textContent = text; first.hidden = false; };
  if (placeCard.on) {}   // it has its own words, and its own tap
  else if (peekAction()?.continue && canGoFull()) {   // on to the next act: a tap while it loads brings full screen back, and the act then starts by itself (main.js diveIn)
    line('Tap for full screen');
    first.classList.add('tap');
    document.addEventListener('click', goFull, { once: true });
    document.addEventListener('fullscreenchange', () => { first.hidden = true; }, { once: true });
  } else if (!seen) line('First visit: about 20 seconds. Next time, about 3.');
  else asked.then((b) => { if (b && b !== seen) line('Updating to the new version: about 20 seconds. Then back to about 3.'); });
} catch {}
// the visit row (visit.js) wants the build before main.js can say it: the deploy's stamp, or on an unstamped page the server's
visit.set({ from: fromTag() });
asked.then((b) => { if (!b) return; let first = null; try { first = localStorage.getItem('jf-loaded-build') !== b ? 1 : 0; } catch {} visit.set({ build: b, first }); });
setTimeout(() => visit.beat(), 1500);   // still alive, on whatever step it is
// a browser with no restore code asks the server which backup it remembers (Safari's 7-day wipe), while the rest loads (cloud-save.js)
const remembered = rememberSave();
// main.js: the game, then its graphics prepared (warmUp); an old page reloads first
async function startGame() {
  await remembered;   // the save joined in before the game reads it
  if (await leaving) await new Promise(() => {});
  loading.mark('import0');
  const game = await import('./main.js');
  if (!STAMP && await reloadIfStale(server)) await new Promise(() => {});   // (an unstamped page knows its version only now)
  await game.ready;
}
try {
  if(new URLSearchParams(location.search).get('arena')==='act4'){
    await loadLook();
    const {startAct4Preview}=await import('./act4-preview.js');
    await startAct4Preview({scene,renderer,camera});
  }else if(currentStage().arena){
  // an act played in a built arena, not the apartment (act 4's concert): no rooms to load, and its
  // own lights as tuned (no apartment light scaling)
  await loadLook();
  const {buildAct4}=await import('./act4-arena.js'), stage=currentStage(), arena=buildAct4(scene);
  window.APT = { root: arena.root, plan: stage.plan, arena, doors: {}, scene, renderer, camera, lights: { rescan() {} }, load: async () => [] };
  await loadContent(undefined, worldOf(EXPERIMENTS));
  await loading.step(0.26, 'Building the stage…', 0.38, 8);
  await startGame();
  }else if((EXPERIMENTS.jungle||EXPERIMENTS.mire||EXPERIMENTS.shore||EXPERIMENTS.coast)&&currentAct()===1){
  // a test world in place of act 1's apartment, the jungle (jungle.js), the bog after it (mire.js), the shore after that (shore.js) or the coast at the end (coast.js): grown here, with next to nothing to download, and its own lights
  const {mire,shore,coast}=EXPERIMENTS, seed=coast||shore||mire||EXPERIMENTS.jungle;
  await loadLook();
  await loading.step(0.1, coast ? 'Coming down to the sea…' : shore ? 'Walking out over the salt…' : mire ? 'Following the river down…' : 'Growing the jungle…', 0.3, 3);
  await Promise.all([coast ? (await import('./coast.js')).loadCoast() : shore ? (await import('./shore.js')).loadShore() : null,
    EXPERIMENTS.scans !== 0 && (await import('./jungle-textures.js')).loadScans(...(coast ? ['coast'] : shore ? ['shore'] : mire ? ['land'] : ['land', 'jungle']))]);   // (photo scans of its ground)
  const build=coast ? (await import('./coast.js')).buildCoast : shore ? (await import('./shore.js')).buildShore : mire ? (await import('./mire.js')).buildMire : (await import('./jungle.js')).buildJungle, grown=seed === 1 ? 2 + Math.floor(Math.random() * 1e6) : seed, jungle=build(scene, grown);
  useStage(jungle.stage);
  const { landLight } = await import('./land-light.js');
  scene.environment = landLight(renderer, jungle.uniforms, !shore && !coast);
  window.APT = { root: jungle.root, plan: jungle.plan, jungle, seed: grown, doors: {}, scene, renderer, camera, lights: { rescan() {} }, load: async () => [] };
  await loadContent(undefined, worldOf(EXPERIMENTS), jungle.place);
  await jungle.bugs?.();   // its own bodies for them, once the bugs are read
  await startGame();
  }else{
  // only the rooms this act is played in (apartment.js; stages.js picks the act)
  const bakedAO = loadBakedAO(currentStage().id);   // its corner shadows (baked-ao.js), alongside
  const bakedLight = loadBakedLight(currentStage().id);   // and its shell's baked light (baked-light.js)
  const skylineAtlas = loadSkylineAtlas(IS_TOUCH || startTier === 'low' || renderer.capabilities.maxTextureSize < 4096);
  const lookReady = loadLook();                     // content/look.css: colours and render numbers
  const contentReady = loadContent(undefined, worldOf(EXPERIMENTS));               // content/*.kdl: the bugs and the waves
  const apt = await loadApartment(scene, renderer, (f) => (f >= 1 ? loading.at(0.18, 'Unpacking the apartment…', 0.24, 3) : loading.at(0.18 * f)), currentStage().parts, currentStage().id);
  apt.bakedAO = await bakedAO;
  apt.bakedLight = await bakedLight;
  apt.skylineAtlas = await skylineAtlas;
  const lights = scaleLightsOnRender(renderer, scene);
  window.APT = Object.assign(apt, { scene, renderer, camera, lights });
  await lookReady;
  await contentReady;
  await loading.step(0.26, 'Building the rooms…', 0.38, 8);
  await startGame();
  }
  if (placeCard.on) placeCard.over = hideLoading; else hideLoading();   // (the new world's card waits for its tap)
  visit.mark('ready');
  try { if (sessionStorage.getItem('jf-alive')) sessionStorage.setItem('jf-alive', visit.id); } catch {}
} catch (e) {
  // an old page is already on its way to the new one; anything else: fetch every file fresh and reload, once (fresh.js)
  if (await leaving) await new Promise(() => {});   // (what failed is only the old page stopping)
  reportError(e, 'loading');
  if (await reloadAfterFailure(server)) await new Promise(() => {});
  placeCard.fail();
  fatal(e, 'loading');
}
