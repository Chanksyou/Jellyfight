// "Where will you wake?": after the jelly pick (or at once, on a first run), the player picks which game to play it in. Two cards, each a window
// into its own world: the apartment (the game as it has always been) and "Again, Little Light" (the jungle and the lands
// after it, stages.js WORLDS), the newest: it comes first and is
// the one selected as the screen opens. The selected card is the big one, with Play on it; the other waits, smaller, beside it
// (below, on a tablet held upright) until a tap, a swipe, the wheel or the keys go to it. The pictures are world-pick-shader.js: a photograph and its depth for each, so nothing of
// either world is loaded to show them; until a shader is built, or with the graphics chip gone, the photograph shows.
//
// This file and its pictures are loaded only as the jelly pick opens, or with a new player's title (main.js loadWorlds).
import * as THREE from 'three';
import { LOOK } from './look.js';
import { sfx } from './sfx.js';
import { icon } from './icons.js';
import { drawToCard } from './pick-auras/painter.js';
import { PLATES, VERTEX, FRAGMENT } from './world-pick-shader.js';

// every word on the screen
export const WORDS = {
  title: 'Where will you wake?', play: 'Play',
  apartment: { name: 'Escape the Apartment', line: 'Everything in here is bigger than you.' },
  wild: { name: 'Again, Little Light', tag: 'New', lead: 'The latest world. Start here.', line: 'Something ancient is calling you.' },
};
const IDS = ['wild', 'apartment'], NEWEST = 'wild', DIR = './assets/ui/worlds/', SETTLE = 350;   // ms a tap is let go for as the screen opens: the second of a double tap on Play

const CSS = `
#world-pick { position: fixed; inset: 0; z-index: 16; display: flex; flex-direction: column; overflow: hidden; overscroll-behavior: none; box-sizing: border-box; isolation: isolate; user-select: none; -webkit-user-select: none;
  padding: max(var(--ui-space-3), env(safe-area-inset-top, 0px)) max(var(--ui-space-4), env(safe-area-inset-right, 0px)) max(var(--ui-space-4), env(safe-area-inset-bottom, 0px)) max(var(--ui-space-4), env(safe-area-inset-left, 0px));
  background: linear-gradient(270deg, var(--worlds-warm) 0%, var(--worlds-between) 36%, var(--worlds-dark) 51%); color: var(--ui-ink); }
#world-pick[hidden] { display: none; }
#world-pick header { position: relative; flex: none; display: grid; grid-template-columns: var(--ui-target) 1fr var(--ui-target); align-items: center; width: min(1480px, 100%); margin: 0 auto var(--ui-space-3); }
#world-pick h2 { text-align: center; font-size: calc(var(--ui-size-title) * 1.15); text-shadow: 0 2px 18px #000a; }
#world-pick .wp-cards { flex: 1; min-height: 0; position: relative; width: min(1480px, 100%); max-height: 860px; margin: auto; transition: transform var(--ui-mid) var(--ui-ease-settle); }
/* both cards are laid out at the big size, one after the other: 58% each, 2% between. The one waiting is drawn at 40/58 of it, and the row slides so that the two always fill the screen */
#world-pick .wp-card { position: absolute; top: 0; left: 0; width: 58%; height: 100%; margin: 0; padding: 0; border: 0; color: inherit; background: none; text-align: center; cursor: pointer; touch-action: none; -webkit-tap-highlight-color: transparent; outline: none;
  transition: transform var(--ui-mid) var(--ui-ease-settle), opacity var(--ui-mid) var(--ui-ease-settle); }
#world-pick .wp-art { position: absolute; inset: 0; overflow: hidden; }
#world-pick .wp-art img, #world-pick .wp-art canvas { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
#world-pick .wp-art canvas { opacity: 0; transition: opacity var(--ui-slow) linear; }
#world-pick .wp-art canvas.lit { opacity: 1; }
#world-pick .wp-words { position: absolute; inset: auto 0 0; display: flex; flex-direction: column; align-items: center; gap: .3em; padding: 0 var(--ui-space-4) clamp(12px, 4.5%, 34px); pointer-events: none; }
#world-pick .wp-name { display: block; text-wrap: balance; }
#world-pick .wp-word { display: inline-block; white-space: nowrap; }
#world-pick .wp-line { display: block; }

/* the apartment: a chunky toy window, a little crooked, its name bouncing in a letter at a time */
#world-pick .wp-apartment { left: 60%; }
#world-pick .wp-apartment .wp-art { border: 5px solid var(--worlds-frame); border-radius: 26px; background: var(--worlds-warm); box-shadow: 0 5px 0 var(--worlds-frame-deep), 0 18px 40px #0009; }
#world-pick .wp-apartment .wp-art::after { content: ""; position: absolute; inset: 0; background: linear-gradient(0deg, #2b0f14f2 0%, #2b0f14b8 20%, transparent 42%); box-shadow: inset 0 0 0 3px #0004, inset 0 0 46px #2b0f1499; border-radius: 20px; }
#world-pick .wp-apartment .wp-name { font: 600 clamp(23px, 3.5vw, 52px)/1 var(--ui-font-display); letter-spacing: -.01em; color: var(--worlds-cream); text-shadow: 0 .05em 0 var(--worlds-frame-deep), 0 .12em .3em #000b; }
#world-pick .wp-apartment .wp-line { font: 500 clamp(13px, 1.35vw, 19px)/1.25 var(--ui-font-display); color: #ffe3bf; text-shadow: 0 1px 4px #000c; }
#world-pick .wp-apartment i { display: inline-block; font-style: normal; animation: wp-drop .55s var(--ui-ease-arrive) both; animation-delay: calc(120ms + var(--i) * 26ms); }
@keyframes wp-drop { from { transform: translateY(-1.1em) rotate(-14deg) scale(.6); opacity: 0; } }
@keyframes wp-hop { 40% { transform: translateY(-.2em) rotate(4deg); } }

/* the new world: no frame at all. The picture goes dark at its edges into the dark round it, and its name comes up like breath */
#world-pick .wp-wild .wp-art::after { content: ""; position: absolute; inset: -2px; background: linear-gradient(0deg, var(--worlds-dark) 3%, color-mix(in srgb, var(--worlds-dark) 72%, transparent) 21%, transparent 46%); box-shadow: inset 0 0 34px 26px var(--worlds-dark), inset 0 0 110px 26px color-mix(in srgb, var(--worlds-dark) 70%, transparent); }
#world-pick .wp-wild .wp-name { position: relative; font: italic 400 clamp(24px, 3.5vw, 54px)/1.05 var(--worlds-serif); letter-spacing: .025em; color: var(--worlds-pale); text-shadow: 0 0 1.1em #000; }
#world-pick .wp-wild .wp-name::after { content: attr(data-name); position: absolute; inset: 0; color: transparent; text-shadow: 0 0 .5em var(--worlds-glow), 0 0 1.3em var(--worlds-glow); opacity: .2; animation: wp-beat 5.2s linear infinite; }
#world-pick .wp-wild .wp-line { font: italic 400 clamp(14px, 1.4vw, 20px)/1.3 var(--worlds-serif); letter-spacing: .02em; color: var(--worlds-mist); }
#world-pick .wp-wild .wp-art :is(img, canvas) { clip-path: inset(2px); }   /* (well under the dark round it, or its edge shows as a hairline while the card is scaled up) */
#world-pick .wp-new { min-height: 24px; border-color: transparent; background: var(--worlds-glow); color: var(--worlds-dark); box-shadow: 0 0 14px -2px var(--worlds-glow); }
#world-pick .wp-wild .wp-word { animation: wp-breath 1.5s ease-out both; animation-delay: calc(300ms + var(--i) * 340ms); }
#world-pick .wp-wild .wp-line { animation: wp-breath 1.6s ease-out 1.5s both; }
#world-pick .wp-wild .wp-lead { color: var(--worlds-pale); animation-delay: .3s; }
@keyframes wp-breath { from { opacity: 0; transform: translateY(.18em); } }
@keyframes wp-beat { 0% { opacity: .2; } 5% { opacity: 1; } 45%, 100% { opacity: .2; } }

/* the one selected (.on) is big and has Play; the other waits */
#world-pick .wp-card:not(.on) { transform: scale(.69); opacity: .62; }
#world-pick .wp-wild { transform-origin: 100% 50%; }
#world-pick .wp-apartment { transform-origin: 0 50%; }
#world-pick .wp-cards:has(.wp-apartment.on) { transform: translateX(-18%); }
#world-pick .wp-card:not(.on) .wp-words { transform: scale(1.3); transform-origin: 50% 100%; }   /* (as easy to read as the big one's) */
#world-pick .wp-wild .wp-art { border-radius: 26px; transition: box-shadow var(--ui-mid); }
#world-pick .wp-wild.on .wp-art { box-shadow: 0 0 0 2px var(--worlds-glow), 0 0 34px -4px var(--worlds-glow); }
#world-pick .wp-card:not(.on) .wp-art { border-color: var(--worlds-frame-deep); }
#world-pick .wp-play { min-height: 40px; margin-top: .35em; font-style: normal; }
#world-pick .wp-card:not(.on) .wp-play, #world-pick .wp-card.on .wp-go { display: none; }
#world-pick .wp-go { position: absolute; top: 24%; left: 50%; margin: -32px; width: 64px; height: 64px; pointer-events: none; }
#world-pick .wp-apartment .wp-go .ui-icon { transform: rotate(180deg); }
#world-pick .wp-apartment.on i { animation: wp-drop .55s var(--ui-ease-arrive) both, wp-hop .5s var(--ui-ease-float); animation-delay: calc(120ms + var(--i) * 26ms), calc(var(--i) * 22ms); }   /* (wp-drop stays listed, or it would play again as the card is left) */
#world-pick .wp-apartment:focus-visible .wp-art { outline: 3px solid var(--ui-mint); outline-offset: 3px; }
#world-pick .wp-wild:focus-visible .wp-art { outline: 3px solid var(--ui-mint); outline-offset: 3px; }
#world-pick .wp-veil { position: absolute; inset: 0; z-index: 3; pointer-events: none; opacity: 0; }
#world-pick.chosen .wp-card { transition: none; }
#world-pick.chosen .wp-words, #world-pick.chosen header { opacity: 0; transition: opacity var(--ui-mid) linear; }

@media (max-aspect-ratio: 1/1) { #world-pick .wp-card { width: 100%; height: 58%; } #world-pick .wp-apartment { left: 0; top: 60%; transform-origin: 50% 0; } #world-pick .wp-wild { transform-origin: 50% 100%; } #world-pick .wp-cards:has(.wp-apartment.on) { transform: translateY(-18%); } #world-pick .wp-apartment .wp-go .ui-icon { transform: rotate(-90deg); } #world-pick .wp-wild .wp-go .ui-icon { transform: rotate(90deg); } #world-pick { background: linear-gradient(0deg, var(--worlds-warm) 0%, var(--worlds-between) 36%, var(--worlds-dark) 51%); } #world-pick .wp-name { font-size: clamp(26px, 6vw, 52px) !important; } }
@media (max-height: 520px) { #world-pick .wp-wild .wp-line:not(.wp-lead) { display: none; } #world-pick .wp-wild .wp-words { gap: .15em; padding-bottom: 8px; } #world-pick { padding-top: var(--ui-space-1); padding-bottom: var(--ui-space-3); } #world-pick header { margin-bottom: var(--ui-space-1); } #world-pick h2 { font-size: var(--ui-size-title); } }

/* Reduce effects: fades only */
#world-pick.calm .wp-cards { transition: none; }
#world-pick.calm .wp-card { transition-property: opacity; }
#world-pick.calm :is(i, .wp-word, .wp-line, .wp-name)::after, #world-pick.calm :is(i, .wp-word, .wp-line) { animation: none !important; }
`;

export class WorldPicker {
  // renderer: the game's. calm: Reduce effects is on.
  constructor(renderer, { calm = () => false } = {}) {
    Object.assign(this, { renderer, calm });
    this.scene = new THREE.Scene(); this.camera = new THREE.OrthographicCamera();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.eye = new THREE.Vector2(); this.aim = new THREE.Vector2(); this.raf = 0; this.time = 0; this.turn = 0;
    renderer.domElement.addEventListener?.('webglcontextrestored', () => { this.unload(); if (this.isOpen) this.preload(); });
  }

  get isOpen() { return !!this.root && !this.root.hidden; }

  mount(parent) {
    let n = 0;
    const letters = (w) => [...w].map((l) => `<i style="--i:${n++}">${l}</i>`).join('');
    const words = (id) => WORDS[id].name.split(' ').map((w, i) => `<span class="wp-word" style="--i:${i}">${id === 'apartment' ? letters(w) : w}</span>`).join(' ');
    const root = this.root = document.createElement('div');
    root.id = 'world-pick'; root.hidden = true;
    root.setAttribute('role', 'dialog'); root.setAttribute('aria-label', WORDS.title);
    root.innerHTML = `<style>${CSS}</style>
      <header><button type="button" class="ui-btn ui-btn--icon wp-back" aria-label="Back">${icon('back')}</button><h2 class="ui-title">${WORDS.title}</h2></header>
      <div class="wp-cards">${IDS.map((id) => `<button type="button" class="wp-card wp-${id}" data-world="${id}" aria-label="${WORDS[id].name}. ${WORDS[id].tag ? `${WORDS[id].tag}. ${WORDS[id].lead} ` : ''}${WORDS[id].line}">
        <span class="wp-art"><img alt="" src="${DIR}${PLATES[id].color}"><canvas aria-hidden="true"></canvas></span>
        <span class="wp-words" aria-hidden="true">${WORDS[id].tag ? `<span class="ui-chip wp-new">${WORDS[id].tag}</span>` : ''}<span class="wp-name" data-name="${WORDS[id].name}">${words(id)}</span>${WORDS[id].lead ? `<span class="wp-line wp-lead">${WORDS[id].lead}</span>` : ''}<span class="wp-line">${WORDS[id].line}</span><span class="ui-btn ui-btn--primary wp-play">${WORDS.play}</span></span><span class="ui-btn ui-btn--icon wp-go" aria-hidden="true">${icon('back')}</span></button>`).join('')}</div>
      <div class="wp-veil"></div>`;
    parent.appendChild(root);
    this.veil = root.querySelector('.wp-veil'); this.back = root.querySelector('.wp-back');
    this.cards = IDS.map((id) => { const el = root.querySelector(`.wp-${id}`), canvas = el.querySelector('canvas'); return { id, el, canvas, ctx: canvas.getContext('2d', { alpha: false }), wake: 0.7, push: 0, mat: null, ready: false, drawn: false }; });
    this.back.addEventListener('click', () => this.leave());
    for (const c of this.cards) {
      c.el.addEventListener('click', () => { if (this.swiped || performance.now() - this.openedAt < SETTLE) return; if (this.on === c.id) this.choose(c.id); else this.mark(c.id); });
      c.el.addEventListener('focus', () => { if (c.el.matches(':focus-visible')) this.mark(c.id); });
    }
    // a swipe, or the wheel, goes to the other card; the click a mouse's drag ends in takes nothing
    root.addEventListener('pointerdown', (e) => { this.swiped = false; this.from = [e.clientX, e.clientY]; });
    root.addEventListener('pointerup', (e) => { const [x, y] = this.from || [e.clientX, e.clientY]; this.from = null; this.swiped = this.scroll(x - e.clientX, y - e.clientY, 36); setTimeout(() => { this.swiped = false; }); });
    root.addEventListener('pointercancel', () => { this.from = null; });
    root.addEventListener('wheel', (e) => { this.scroll(e.deltaX, e.deltaY, 8); }, { passive: true });
    root.addEventListener('pointermove', (e) => { this.aim.set(e.clientX / innerWidth - 0.5, 0.5 - e.clientY / innerHeight); });
    addEventListener('keydown', (e) => this.onKey(e), true);
    addEventListener('resize', () => { if (this.isOpen) this.measure(); });
  }

  // the pictures and shaders, asked for while the jelly is still being picked
  preload() {
    if (this.cards[0].mat || this.renderer.getContext().isContextLost?.()) return;
    const load = (file) => new Promise((done, fail) => { if (!file) return done(null); new THREE.TextureLoader().load(DIR + file, (t) => { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; done(t); }, undefined, fail); });
    for (const c of this.cards) {
      const P = PLATES[c.id], u = (value) => ({ value });
      const mat = c.mat = new THREE.ShaderMaterial({ name: `world card ${c.id}`, vertexShader: VERTEX, fragmentShader: FRAGMENT[c.id], depthTest: false, depthWrite: false,
        uniforms: { uColor: u(null), uDepth: u(null), uBug: u(null), uTime: u(0), uWake: u(0.7), uPush: u(0), uNear: u(P.near), uTan: u(Math.tan(P.fov * Math.PI / 360)), uEye: u(new THREE.Vector2()), uMid: u(new THREE.Vector2(...P.mid)), uCrop: u(new THREE.Vector4(0, 0, 1, 1)), uBell: u(new THREE.Vector4(...(P.bell || [0, 0, 1, 1]))), uBellAt: u(P.bellAt || 1) } });
      this.quad.material = mat;
      const R = this.renderer, was = R.getRenderTarget(); let built;
      try { R.setRenderTarget(null); built = Promise.resolve(R.compileAsync?.(this.scene, this.camera)).catch(() => {}); } finally { R.setRenderTarget(was); }
      Promise.all([load(P.color), load(P.depth), load(P.bug), built]).then(([color, depth, bug]) => {
        if (c.mat !== mat) { for (const t of [color, depth, bug]) t?.dispose(); return; }   // (let go of while it loaded)
        Object.assign(mat.uniforms, { uColor: u(color), uDepth: u(depth), uBug: u(bug) }); c.ready = true; this.kick();
      }, (e) => console.warn('world card', c.id, e));   // the photograph stays
    }
  }

  unload() {
    for (const c of this.cards) {
      if (c.mat) { for (const k of ['uColor', 'uDepth', 'uBug']) c.mat.uniforms[k].value?.dispose(); c.mat.dispose(); }
      c.mat = null; c.ready = c.drawn = false; c.canvas.classList.remove('lit');
    }
  }

  open({ onPick, onBack }) {
    Object.assign(this, { onPick, onBack });
    clearTimeout(this.going); for (const a of this.moves || []) a.cancel(); this.moves = [];
    this.chosen = null; this.time = 0; this.openedAt = performance.now();
    this.root.classList.remove('chosen'); this.root.classList.toggle('calm', !!this.calm());
    this.root.hidden = false;
    for (const c of this.cards) { c.wake = 0.7; c.push = 0; c.drawn = false; c.el.style.zIndex = c.el.style.transformOrigin = ''; }
    this.on = NEWEST; this.mark(NEWEST); this.preload(); this.measure();   // (on already: no sound)
    this.last = performance.now(); this.kick();
  }

  close() {
    if (!this.root) return;
    clearTimeout(this.going);
    this.root.hidden = true; this.chosen = null;
    cancelAnimationFrame(this.raf); this.raf = 0;
    this.unload();
  }

  leave() { if (!this.isOpen || this.chosen) return; sfx.tap(); this.close(); this.onBack?.(); }

  // on to the next card or back to the first, if (x, y) is further than `least`
  scroll(x, y, least) { const d = Math.abs(x) > Math.abs(y) ? x : y; if (Math.abs(d) < least) return false; this.mark(IDS[+(d > 0)]); return true; }

  // the card selected: the big one, and the one Enter takes
  mark(id) {
    if (this.chosen) return;
    if (id !== this.on) sfx.tap();
    this.on = id;
    for (const c of this.cards) { c.el.classList.toggle('on', c.id === id); c.el.setAttribute('aria-pressed', c.id === id); }
    if (matchMedia('(pointer: fine)').matches) this.cards.find((c) => c.id === id).el.focus({ preventScroll: true });
  }

  // A card taken: it opens over the whole screen and the eye goes into it, then the game begins (at once with Reduce effects)
  choose(id) {
    if (!this.isOpen || this.chosen || performance.now() - this.openedAt < SETTLE) return;
    this.mark(id); this.chosen = id; this.root.classList.add('chosen');
    if (id === 'wild') sfx.elderTouch(1); else sfx.pick();
    const done = () => { const go = this.onPick; this.close(); go?.(id); };
    if (this.calm()) return done();
    const c = this.cards.find((k) => k.id === id), other = this.cards.find((k) => k !== c), r = c.el.getBoundingClientRect(), ms = LOOK.num('worlds-dive', 0.8) * 1000;
    const k = Math.max(innerWidth / r.width, innerHeight / r.height) * 1.12, x = innerWidth / 2 - r.left - r.width / 2, y = innerHeight / 2 - r.top - r.height / 2;
    c.el.style.zIndex = 2; c.el.style.transformOrigin = 'center';
    this.veil.style.background = `var(--worlds-${id === 'wild' ? 'dark' : 'warm'})`;
    this.moves = [
      c.el.animate([{}, { transform: `translate(${x}px, ${y}px) scale(${k})` }], { duration: ms, easing: id === 'wild' ? 'cubic-bezier(.5, 0, .3, 1)' : 'cubic-bezier(.5, -.25, .3, 1)', fill: 'forwards' }),
      other.el.animate([{}, { opacity: 0, transform: 'scale(.9)' }], { duration: ms * 0.4, easing: 'ease-in', fill: 'forwards' }),
      this.veil.animate([{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration: ms, fill: 'forwards' }),
    ];
    this.going = setTimeout(done, ms);
  }

  onKey(e) {
    if (!this.isOpen) return;
    const arrow = /^Arrow(Left|Right|Up|Down)$/.test(e.code), press = ['Enter', 'NumpadEnter', 'Space'].includes(e.code);
    if (arrow) this.mark(IDS[+/Right|Down/.test(e.code)]);
    else if (e.code === 'Escape') this.leave();
    else if (!press || !e.repeat) { if (press || e.code === 'Tab') e.stopPropagation(); return; }   // Enter still held from the jelly pick chooses nothing
    e.preventDefault(); e.stopPropagation();
  }

  measure() {
    const dpr = Math.min(LOOK.num('worlds-sharpness', 1.5), devicePixelRatio || 1);
    for (const c of this.cards) {
      const w = Math.max(2, Math.round(c.el.clientWidth * dpr)), h = Math.max(2, Math.round(c.el.clientHeight * dpr));
      if (c.canvas.width === w && c.canvas.height === h) continue;
      c.canvas.width = w; c.canvas.height = h; c.drawn = false; c.canvas.classList.remove('lit');
    }
    this.kick();
  }

  kick() { if (this.isOpen) this.raf ||= requestAnimationFrame((t) => this.tick(t)); }

  // One card a frame, turn about, each up to --worlds-fps times a second. Reduce effects: each once, and no more
  tick(now) {
    this.raf = 0;
    if (!this.isOpen) return;
    const dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000)), calm = !!this.calm();
    this.last = now; this.time += dt;
    this.root.classList.toggle('calm', calm);
    this.eye.lerp(this.aim, 1 - Math.exp(-dt * 4));
    for (const c of this.cards) {
      const to = this.chosen ? +(c.id === this.chosen) : c.id === this.on ? 1 : 0.4;
      c.wake += (to - c.wake) * (1 - Math.exp(-dt * 6)); c.push += ((this.chosen === c.id ? 0.55 : this.on === c.id ? 0.07 : 0) - c.push) * (1 - Math.exp(-dt * (this.chosen ? 3 : 5)));
    }
    if (calm) { for (const c of this.cards) if (!c.drawn) this.draw(c, 1.6, true); if (this.cards.some((c) => c.ready && !c.drawn)) this.kick(); return; }
    const c = this.cards[this.turn ^= 1];
    if (now - (c.at || 0) >= 1000 / LOOK.num('worlds-fps', 30) - 4) { c.at = now; this.draw(c, this.time); }
    this.kick();
  }

  draw(c, t, still = false) {
    const R = this.renderer, gl = R.domElement, { width: w, height: h } = c.canvas;
    if (!c.ready || R.getContext().isContextLost?.()) return false;
    const u = c.mat.uniforms, want = w / h, plate = 4 / 3, room = 0.95;   // (a little of the picture is kept back at its edges, for the eye to move into)
    const cw = room * Math.min(1, want / plate), ch = room * Math.min(1, plate / want);
    u.uCrop.value.set((1 - cw) / 2, (1 - ch) * (want > plate ? 0.42 : 0.5), cw, ch);
    u.uTime.value = t; u.uWake.value = still ? 0.8 : c.wake; u.uPush.value = still ? 0 : c.push;
    const sway = LOOK.num('worlds-sway', 0.05);
    if (still) u.uEye.value.set(0, 0); else u.uEye.value.set(sway * (0.6 * Math.sin(t * 0.33 + (c.id === 'wild' ? 2 : 0)) + 1.3 * this.eye.x), sway * 0.6 * (0.5 * Math.sin(t * 0.27) + this.eye.y));
    this.quad.material = c.mat;
    const k = Math.min(1, gl.width / w, gl.height / h);
    drawToCard(R, c.ctx, Math.floor(w * k), w, (corner) => { corner(); R.render(this.scene, this.camera); }, Math.floor(h * k), h);
    if (!c.drawn) { c.drawn = true; c.canvas.classList.add('lit'); }
    return true;
  }
}
