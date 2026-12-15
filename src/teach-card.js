// A first run's stop card (first-run.js decides when and what to say): the game stands still (main.js
// menuOpen), the picture dims with a hole round what is lit, and one short line says what it is.
//   - the dim is one SVG with round or rounded holes (no canvas filter, no light, no shader); a room point
//     is projected to the screen once, when the card opens (and again if the window changes size)
//   - input is ignored for `--teach-guard` seconds; then a fresh press (a pointerdown that began after the
//     guard, closed by its pointerup or click; or a new key) closes it. A thumb already down does nothing
//   - Skip tips closes it and turns the rest off
//   - it sits under the pause menu (z-index 9) and over the touch controls, so Escape and Pause still work
//   - Reduce effects (body.calm, or the OS): a plain fade, no pulse
import { LOOK } from './look.js';
import { esc } from './leaderboard.js';

const CSS = `
.teach { position: fixed; inset: 0; z-index: 9; touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; opacity: 0; transition: opacity var(--ui-mid) linear; }
.teach.on { opacity: 1; }
.teach[hidden] { display: none; }
.teach-dim { position: absolute; inset: 0; width: 100%; height: 100%; fill: var(--teach-dim, #02060ed1); fill-rule: evenodd; }
.teach-ring { position: absolute; left: 0; top: 0; box-sizing: border-box; border: 3px solid var(--ui-mint); border-radius: 50%; pointer-events: none; }
.teach-ring i { position: absolute; inset: -3px; border: 3px solid var(--ui-mint); border-radius: inherit; animation: teach-pulse 1.4s var(--ui-ease-float) infinite; will-change: transform, opacity; }
@keyframes teach-pulse { from { transform: scale(1); opacity: .8; } to { transform: scale(1.3); opacity: 0; } }
body.calm .teach-ring i { animation: none; opacity: 0; }
@media (prefers-reduced-motion: reduce) { .teach-ring i { animation: none; opacity: 0; } }
.teach-card { position: absolute; left: 50%; translate: -50% 0; width: min(var(--teach-card-width, 360px), calc(100vw - 32px)); display: flex; flex-direction: column; align-items: center; gap: var(--ui-space-2); text-align: center; }
.teach-card.bottom { bottom: max(var(--ui-space-4), env(safe-area-inset-bottom)); }
.teach-card.top { top: max(var(--ui-space-4), env(safe-area-inset-top)); }
.teach-text { margin: 0; font: 600 var(--ui-size-heading)/1.3 var(--ui-font-text); text-wrap: balance; }
.teach-go { margin: 0; font: 600 var(--ui-size-label)/1.3 var(--ui-font-text); color: var(--ui-ink-dim); opacity: 0; transition: opacity var(--ui-mid) linear; }
.teach-go.ready { opacity: 1; }
.teach-skip { min-height: var(--ui-target); }
.teach-line { display: block; }
.teach-line + .teach-line { margin-top: var(--ui-space-2); }
.teach-skip[hidden] { display: none; }
.teach-card.beside { translate: none; }
.teach-card.beside.top { top: max(var(--ui-space-4), env(safe-area-inset-top)); }
.teach-card.long { width: min(var(--teach-long-width, 520px), calc(100vw - 32px)); }
.teach-card.long .teach-text { font: 500 var(--ui-size-body)/1.4 var(--ui-font-text); text-align: left; text-wrap: pretty; }
`;

// the box the card sits beside, when the spec asks (the first lit selector's)
const spec_first = (spec) => spec?.beside && document.querySelector(spec.lit?.find((l) => l.sel)?.sel)?.getBoundingClientRect();
const pad = (r, n) => ({ x: r.left - n, y: r.top - n, w: r.width + n * 2, h: r.height + n * 2 });

export class TeachCard {
  // camera: projects a room point (a THREE.Vector3) to the screen; parent: where the card is added
  constructor({ camera, parent = document.body, z = 9 }) {
    this.camera = camera;
    this.el = document.createElement('div');
    this.el.className = 'teach';
    this.el.hidden = true;
    this.el.style.zIndex = this.z0 = z;   // (the type pick screen, 15, sets it above itself)
    this.el.setAttribute('role', 'dialog');
    this.el.setAttribute('aria-modal', 'true');
    this.el.innerHTML = `<style>${CSS}</style><svg class="teach-dim" aria-hidden="true"><path/></svg><div class="teach-rings"></div>
      <div class="teach-card ui-panel"><p class="teach-text"></p><p class="teach-go"></p><button type="button" class="ui-btn ui-btn--ghost teach-skip">Skip tips</button></div>`;
    parent.appendChild(this.el);
    this.path = this.el.querySelector('path');
    this.rings = this.el.querySelector('.teach-rings');
    this.card = this.el.querySelector('.teach-card');
    this.go = this.el.querySelector('.teach-go');
    this.spec = null;
    this.t = 0;          // real seconds this card has been up (main.js ticks it)
    this.down = null;    // the press that began after the guard: { skip }
    this.el.addEventListener('pointerdown', (e) => { if (this.armed) this.down = { skip: !!e.target.closest('.teach-skip') }; });
    const up = (e) => {
      const d = this.down; this.down = null;
      if (d && d.skip === !!e.target.closest('.teach-skip')) this.close({ skip: d.skip });
    };
    this.el.addEventListener('pointerup', up);
    this.el.addEventListener('click', up);   // (a captured mouse sends pointerdown and click only: menu-cursor.js)
    addEventListener('keydown', (e) => {
      if (!this.open || document.getElementById('g-over')?.hidden === false) return;   // (the pause menu's own keys, Enter on Resume, are its own)
      if (e.code === 'Escape' || e.ctrlKey || e.metaKey || e.altKey || /^(Shift|Control|Alt|Meta)/.test(e.code)) return;   // Escape still pauses
      e.stopImmediatePropagation();   // the key that closes it does nothing else (no jump from Space)
      if (!e.repeat && this.armed) this.close();
    }, true);
    addEventListener('resize', () => { if (this.open) this.layout(); });
  }

  get open() { return !this.el.hidden; }
  get armed() { return this.open && this.t >= LOOK.num('teach-guard', 0.7); }

  // spec: { id, text (a line, or a list of them), lit: [{ sel, round } | { at: Vector3 }], touch, noSkip (no Skip tips button), z (over the default), beside (the card sits right of the first lit box instead of over it: the Spin's Luck panel), onClose({ seconds, skip }) }
  show(spec) {
    this.spec = spec; this.t = 0; this.down = null;
    this.el.style.zIndex = spec.z ?? this.z0;   // (a spin explainer sits above the modal)
    const lines = [].concat(spec.text);
    this.card.querySelector('.teach-text').innerHTML = lines.map((l) => `<span class="teach-line">${esc(l)}</span>`).join('');
    this.card.classList.toggle('long', lines.length > 1);   // an explainer: smaller type, wider card, a gap between its lines
    this.card.querySelector('.teach-skip').hidden = !!spec.noSkip;
    this.go.textContent = spec.touch ? 'Tap to continue' : 'Click or press a key';
    this.go.classList.remove('ready');
    this.el.hidden = false;
    this.layout();
    void this.el.offsetWidth;   // (so the fade in runs from 0)
    this.el.classList.add('on');
  }

  // each frame while it is up (the game itself is frozen)
  tick(dt) {
    if (!this.open) return;
    this.t += dt;
    if (this.armed) this.go.classList.add('ready');
  }

  close({ skip = false } = {}) {
    if (!this.open) return;
    const { spec, t } = this;
    this.el.hidden = true; this.el.classList.remove('on'); this.spec = null; this.down = null;
    spec.onClose?.({ seconds: t, skip });
  }

  // the dim's holes and the rings, from what is lit now
  layout() {
    const W = innerWidth, H = innerHeight, R = LOOK.num('teach-hole', 56);
    let d = `M0 0H${W}V${H}H0Z`, lowest = 0;
    this.rings.textContent = '';
    for (const l of this.spec.lit || []) {
      let c = null;   // a circle { x, y, r } or a rounded box { x, y, w, h }
      if (l.sel) {
        const r = document.querySelector(l.sel)?.getBoundingClientRect();
        if (!r || !r.width) continue;
        c = l.round ? { x: r.left + r.width / 2, y: r.top + r.height / 2, r: Math.max(r.width, r.height) / 2 + 8 } : pad(r, 8);
      } else if (l.at) {
        const v = l.at.clone().project(this.camera);
        if (v.z > 1) continue;
        c = { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H, r: R };
      }
      if (!c) continue;
      if (c.r) {
        d += `M${c.x - c.r} ${c.y}a${c.r} ${c.r} 0 1 0 ${c.r * 2} 0a${c.r} ${c.r} 0 1 0 ${-c.r * 2} 0Z`;
        this.ring(c.x - c.r, c.y - c.r, c.r * 2, c.r * 2, '50%');
        lowest = Math.max(lowest, c.y);
      } else {
        const r = Math.min(c.h / 2, 14);
        d += `M${c.x + r} ${c.y}h${c.w - r * 2}a${r} ${r} 0 0 1 ${r} ${r}v${c.h - r * 2}a${r} ${r} 0 0 1 ${-r} ${r}h${-(c.w - r * 2)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(c.h - r * 2)}a${r} ${r} 0 0 1 ${r} ${-r}Z`;
        this.ring(c.x, c.y, c.w, c.h, `${r}px`);
        lowest = Math.max(lowest, c.y + c.h / 2);
      }
    }
    this.path.setAttribute('d', d);
    const low = lowest > H * 0.5;   // something lit sits in the lower half: the card goes on top, out of its way
    const first = spec_first(this.spec);
    this.card.classList.toggle('beside', !!first);
    this.card.style.cssText = first ? `left: ${first.right + 14}px; width: ${Math.min(520, W - first.right - 28)}px;` : '';
    this.card.classList.toggle('top', low);
    this.card.classList.toggle('bottom', !low);
  }

  ring(x, y, w, h, radius) {
    const e = document.createElement('div');
    e.className = 'teach-ring';
    e.style.cssText = `transform: translate(${x}px, ${y}px); width: ${w}px; height: ${h}px; border-radius: ${radius};`;
    e.appendChild(document.createElement('i'));
    this.rings.appendChild(e);
  }
}
