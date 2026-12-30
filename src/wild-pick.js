// The living scene behind the new world's level-up and Treasure picks (ui.js, `wild-level` and `wild-pod`): the land the jelly
// stands in (place-card.js landScene), growth reaching in from the corners, and light. The choices grow in it: rows bud from a
// root, pods hang from a branch, and each icon sits in a bloom that opens (tools/pick-art.py draws these, a set for each land;
// PICK_CSS, in ui.js's style, puts them on the cards).
// It stands behind the modal, so it lives on while the reels become cards and through a reroll, and shows only while a wild pick does.
//   open(kind)              the land fades in as the pick opens (again while it is up: nothing)
//   send(rects, at)         over the choices, a light leaves the jelly or the pod for each place, arriving `at` ms from now
//   burst(rect, tier, big)  a choice is revealed, or taken (big): the rarer, the more light
//   leave(rect, tier)       taken: its light bursts, and the land rushes past and melts into play
//   close()                 gone, whatever was going on
// Only transform and opacity move. Reduce effects: it only fades, and no light flies. Look values: `--wild-pick-*` in content/look.css.
import { LOOK } from './look.js';
import { landScene, plates } from './place-card.js';
import { pageWorld } from './stages.js';

const TIERS = ['common', 'rare', 'epic', 'legendary'], ART = './assets/ui/pick/';
const still = () => document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const dot = (cls, x, y) => { const el = document.createElement('i'); el.className = cls; el.style.left = `${x}px`; el.style.top = `${y}px`; return el; };
const middle = (r) => [r.left + (r.width > 2 * r.height ? r.height * 0.6 : r.width / 2), r.top + r.height / 2];   // (a row's is where its icon sits)

export class WildPick {
  constructor(modal) { this.modal = modal; this.el = this.fx = null; this.flying = []; }

  // fetched and decoded before the first pick needs them
  static ready() { for (const src of [...plates(pageWorld()), ...['strand', 'root', 'spray', 'calyx'].map((k) => `${ART}${pageWorld()}-${k}.webp`), `${ART}bell.webp`, `${ART}pod.webp`]) new Image().src = src; }

  open(kind) {
    if (this.el?.dataset.kind === kind && !this.el.classList.contains('leave')) return;
    this.close();
    const el = this.el = document.createElement('div'), id = pageWorld();
    el.className = `wp${still() ? ' still' : ''}`; el.dataset.place = id; el.dataset.kind = kind; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<div class="pc-scene">${landScene(id)}</div><i class="wp-dark"></i><i class="wp-halo"></i>
      ${['a', 'b', 'c'].map((k) => `<span class="wp-spray wp-${k}"><img src="${ART}${id}-spray.webp" alt=""></span>`).join('')}<i class="wp-flood"></i>`;
    this.modal.dataset.place = id;   // (the cards wear the land's art)
    this.modal.classList.remove('wp-leave');
    this.fx = dot('wp-fx', 0, 0); this.fx.dataset.place = id; this.fx.setAttribute('aria-hidden', 'true');   // (light flies over the choices, the land stands behind them)
    this.modal.after(el, this.fx);
  }

  // where the light comes from: the jelly's bell or the pod's heart (ui.js draws it in the modal's first column, or its top row held upright)
  heart() {
    const cs = getComputedStyle(this.modal), col = parseFloat(cs.gridTemplateColumns), row = parseFloat(cs.gridTemplateRows), up = innerHeight > innerWidth;
    return [(parseFloat(cs.paddingLeft) || 0) + col / 2, up ? row / 2 : innerHeight * 0.46];
  }

  send(rects, at) {
    if (!this.el || still()) return;
    const [x0, y0] = this.heart(), fly = LOOK.num('wild-pick-fly', 520), trail = LOOK.num('wild-pick-trail', 6);
    this.flying = rects.map((r, i) => {
      const [x1, y1] = middle(r), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2 + (i % 2 ? 1 : -1) * innerHeight * 0.16 - 20;
      const keys = Array.from({ length: 9 }, (_, k) => { const t = k / 8, u = 1 - t; return { transform: `translate(${u * u * x0 + 2 * u * t * cx + t * t * x1}px, ${u * u * y0 + 2 * u * t * cy + t * t * y1}px) scale(${0.55 + 0.6 * Math.sin(t * Math.PI)})`, opacity: k === 0 ? 0 : k === 8 ? 0.2 : 1 }; });
      return Array.from({ length: trail }, (_, k) => {
        const el = dot('wp-orb', 0, 0); el.style.setProperty('--s', 1 - k / (trail + 1));
        this.fx.append(el);
        return this.play(el, keys, { duration: fly, delay: Math.max(0, at[i] - fly) + k * 26, easing: 'cubic-bezier(.45, 0, .7, .9)', fill: 'both' });
      });
    });
  }

  burst(rect, tier, big = false) {
    if (!big) this.flying.shift()?.forEach((a) => a.finish());   // (stopped early: its light is home too)
    if (!this.el || still() || !rect?.width) return;
    const n = Math.max(0, TIERS.indexOf(tier)), [x, y] = middle(rect), size = Math.min(rect.width, rect.height * 1.5) * (big ? 1.5 : 1);
    const put = (cls, keys, opts) => { const el = dot(cls, x, y); el.style.setProperty('--c', `var(--ui-${TIERS[n]})`); el.style.setProperty('--w', `${size}px`); this.fx.append(el); this.play(el, keys, opts); return el; };
    put('wp-bloom', [{ transform: 'scale(.3)', opacity: 0 }, { opacity: 0.4 + n * 0.14, offset: 0.2 }, { transform: `scale(${1.5 + n * 0.35})`, opacity: 0 }], { duration: 620 + n * 130, easing: 'ease-out' });
    put('wp-ring', [{ transform: 'scale(.25)', opacity: 0.9 }, { transform: `scale(${1.25 + n * 0.25})`, opacity: 0 }], { duration: 560 + n * 90, easing: 'cubic-bezier(.1, .7, .3, 1)' });
    if (n > 1) put('wp-rays', [{ transform: 'rotate(0) scale(.4)', opacity: 0 }, { opacity: 0.9, offset: 0.25 }, { transform: `rotate(${n * 16}deg) scale(${1.1 + n * 0.3})`, opacity: 0 }], { duration: 900 + n * 220, easing: 'ease-out' });
    for (let i = 0, count = LOOK.list('wild-pick-motes', ['5', '8', '13', '20'])[n] * (big ? 1.6 : 1); i < count; i++) {
      const a = i * 2.4 + n, far = size * (0.45 + 0.5 * ((i * 0.618) % 1)) * (1 + n * 0.12), dx = Math.cos(a) * far, dy = Math.sin(a) * far * 0.75;
      put('wp-mote', [{ transform: 'translate(0, 0) scale(.4)', opacity: 1 }, { transform: `translate(${dx}px, ${dy}px) scale(1)`, opacity: 1, offset: 0.45, easing: 'ease-in-out' }, { transform: `translate(${dx * 1.15 + 8 * Math.sin(i)}px, ${dy - 26 - 12 * (i % 3)}px) scale(.2)`, opacity: 0 }],
        { duration: 760 + (i % 5) * 110 + n * 120, easing: 'cubic-bezier(.1, .8, .3, 1)' });
    }
    if (n > 1 || big) {
      const f = this.el.querySelector('.wp-flood'); f.style.setProperty('--c', `var(--ui-${TIERS[n]})`); f.style.setProperty('--x', `${x}px`); f.style.setProperty('--y', `${y}px`);
      f.animate([{ opacity: 0 }, { opacity: LOOK.num('wild-pick-flood', 0.34) * (n / 3 + (big ? 0.35 : 0)), offset: 0.18 }, { opacity: 0 }], { duration: 700 + n * 200, easing: 'ease-out' });
    }
  }

  leave(rect, tier) {
    if (!this.el) return;
    if (rect) this.burst(rect, tier, true);
    this.el.classList.add('leave'); this.fx.classList.add('leave'); this.modal.classList.add('wp-leave');
  }

  close() { this.el?.remove(); this.fx?.remove(); this.el = this.fx = null; this.flying = []; this.modal.classList.remove('wp-leave'); }

  play(el, keys, opts) { const a = el.animate(keys, opts); a.onfinish = a.oncancel = () => el.remove(); return a; }
}

const at = (id) => `.jf-modal[data-place="${id}"], .wp[data-place="${id}"], .wp-fx[data-place="${id}"]`;
export const PICK_CSS = `
${['jungle', 'mire', 'shore', 'coast'].map((id) => `${at(id)} { ${['strand', 'root', 'calyx'].map((k) => `--wp-${k}: url("${ART}${id}-${k}.webp");`).join(' ')} --wp-glow: var(--place-${id}-glow); --wp-name: var(--place-${id}-name); --wp-deep: var(--place-${id}-near); }`).join('\n')}
.wp { position: fixed; inset: 0; z-index: 29; overflow: hidden; pointer-events: none; background: var(--place-night); animation: wp-in .42s var(--ui-ease-settle) backwards; }
.jf-modal:not(:has(> :is(.wild-pod, .wild-level))) ~ :is(.wp, .wp-fx) { display: none; }
.wp-fx { position: fixed; inset: 0; z-index: 31; overflow: hidden; pointer-events: none; }
.wp > *, .wp-fx > * { position: absolute; }
:is(#loading, .wp) > .pc-scene { animation: wp-come 1.1s var(--ui-ease-settle) backwards; }
@media (max-height: 520px) { .wp { --sky: .5; } }
.wp-dark { inset: 0; background: radial-gradient(75% 85% at 64% 52%, color-mix(in srgb, var(--wp-deep) 74%, transparent), color-mix(in srgb, var(--wp-deep) 42%, transparent) 60%, transparent), radial-gradient(95% 95% at 50% 50%, transparent 45%, #000b 100%); }
.wp-halo { left: 0; top: 0; width: min(40vw, 92vh); aspect-ratio: 1; translate: calc(18vw - 50%) calc(46vh - 50%); border-radius: 50%; --lo: .5; --hi: .95; animation: pc-breathe 5.5s ease-in-out infinite;
  background: radial-gradient(circle, color-mix(in srgb, #59cfe8 42%, transparent), color-mix(in srgb, #59cfe8 13%, transparent) 36%, transparent 68%); }
.wp[data-kind="pod"] .wp-halo { background: radial-gradient(circle, color-mix(in srgb, #ffab4a 44%, transparent), color-mix(in srgb, #ffab4a 13%, transparent) 36%, transparent 68%); }
/* growth from the corners, each swaying at its own pace; it grows in from outside the screen */
.wp-spray { width: var(--w); }
.wp-spray > img { display: block; width: 100%; height: auto; transform-origin: 0 0; animation: wp-grow 1.1s var(--ui-ease-settle) backwards, wp-sway 9s ease-in-out infinite alternate; }
.wp-a { --w: min(40vw, 76vh); left: -4vw; top: -5vh; }
.wp-b { --w: min(34vw, 62vh); right: -3vw; top: -6vh; scale: -1 1; }
.wp-c { --w: min(30vw, 56vh); right: -3vw; bottom: -6vh; scale: -1 -1; }
.wp-b > img { animation-duration: 1.3s, 11s; animation-delay: .06s, -4s; }
.wp-c > img { animation-duration: 1.4s, 13s; animation-delay: .1s, -7s; }
.wp-flood { inset: 0; opacity: 0; background: radial-gradient(circle at var(--x, 60%) var(--y, 50%), var(--c, #fff), transparent 72%); }
.wp-orb { width: calc(30px * var(--s)); height: calc(30px * var(--s)); margin: calc(-15px * var(--s)); border-radius: 50%; background: radial-gradient(circle, #fff 0 14%, color-mix(in srgb, var(--wp-glow) 85%, #fff) 26%, color-mix(in srgb, var(--wp-glow) 40%, transparent) 46%, transparent 70%); }
.wp-bloom, .wp-rays, .wp-ring { width: var(--w); height: var(--w); margin: calc(var(--w) / -2); border-radius: 50%; }
.wp-bloom { background: radial-gradient(circle, color-mix(in srgb, var(--c) 70%, #fff), color-mix(in srgb, var(--c) 45%, transparent) 30%, transparent 68%); }
.wp-ring { border: 1.5px solid color-mix(in srgb, var(--c) 70%, #fff); box-sizing: border-box; box-shadow: 0 0 18px var(--c), inset 0 0 18px var(--c); }
.wp-rays { background: repeating-conic-gradient(from 8deg, color-mix(in srgb, var(--c) 60%, transparent) 0 4deg, transparent 13deg 22deg, color-mix(in srgb, var(--c) 34%, transparent) 26deg, transparent 33deg 45deg); -webkit-mask: radial-gradient(circle, #000, transparent 68%); mask: radial-gradient(circle, #000, transparent 68%); }
.wp-mote { width: 14px; height: 14px; margin: -7px; border-radius: 50%; background: radial-gradient(circle, #fff 0 18%, var(--c) 36%, transparent 70%); }
/* taken: the growth draws back, the land rushes past and melts into play (the modal's outro is .64 s: ui.js) */
.wp.leave, .wp-fx.leave { opacity: 0; transition: opacity .34s .28s ease-in; }
:is(#loading, .wp).leave .pc-layer { transform: scale(var(--dive)); transition: transform .64s cubic-bezier(.4, 0, .8, .6); }
.wp.leave .wp-spray { translate: -45% -45%; opacity: 0; transition: translate .6s cubic-bezier(.4, 0, .8, .6), opacity .3s .26s; }
.wp.leave .wp-b { translate: 45% -45%; }
.wp.leave .wp-c { translate: 45% 45%; }
.jf-modal.wp-leave:has(> :is(.wild-pod, .wild-level)) { opacity: 0; transition: opacity .24s .36s ease-in; }
/* (only while it is still the pick in there: another screen may take the modal before the outro is over) */
.jf-modal.wp-leave > :is(.wild-pod, .wild-level) :is(h2, .sub, .ui-btn) { opacity: 0; transition: opacity .2s; }
@keyframes wp-in { from { opacity: 0; } }
@keyframes wp-come { from { transform: scale(1.14); } }
@keyframes wp-grow { from { translate: -22% -22%; opacity: 0; } }
@keyframes wp-sway { from { transform: rotate(-1.6deg); } to { transform: rotate(1.8deg); } }
:is(#loading, .wp).still :is(.pc-scene, .wp-spray > img, .wp-halo) { animation: none; }
:is(#loading, .wp).still.leave .pc-layer { transform: none; }
.wp.still.leave .wp-spray { translate: none; }
@media (orientation: portrait) { .wp-halo { width: 52vh; translate: calc(50vw - 50%) calc(14vh - 50%); } .wp-dark { background: radial-gradient(95% 70% at 50% 64%, color-mix(in srgb, var(--wp-deep) 80%, transparent), transparent), radial-gradient(95% 95% at 50% 50%, transparent 45%, #000b 100%); } }

/* --- the picks themselves, over that scene --- */
.jf-modal:has(> :is(.wild-pod, .wild-level)) { background: none; }
.jf-modal:has(> :is(.wild-pod, .wild-level))::before { background: url("${ART}bell.webp") center 42% / auto min(68%, 460px) no-repeat; }
.jf-modal:has(> .wild-pod)::before { background: url("${ART}pod.webp") 58% 44% / min(118%, 700px) auto no-repeat; -webkit-mask: linear-gradient(90deg, #000 78%, transparent 99%); mask: linear-gradient(90deg, #000 78%, transparent 99%); }
@media (prefers-reduced-motion: no-preference) {
  body:not(.calm) .jf-modal:has(> .wild-level)::before { animation: wp-swim 5.5s ease-in-out infinite alternate; }
  body:not(.calm) .jf-modal:has(> .wild-pod)::before { transform-origin: 90% 60%; animation: wp-hang 6.5s ease-in-out infinite alternate; }
  body:not(.calm) :is(.wild-pod, .wild-level) .jf-card .ui-card-icon::before { animation: wp-open .62s var(--ui-ease-arrive) calc(var(--d, 0ms) + 90ms) backwards; }
}
@media (prefers-reduced-motion: no-preference) { body:not(.calm) .jf-modal :is(.wild-pod, .wild-level) .jf-pick::before { animation: wp-in .7s var(--ui-ease-settle) backwards; } }
@keyframes wp-swim { from { transform: translateY(2.2%) rotate(-2.5deg) scale(.98, 1.02); } to { transform: translateY(-2.6%) rotate(2deg) scale(1.02, .98); } }
@keyframes wp-hang { from { transform: rotate(-1deg); } to { transform: rotate(1.2deg); } }
@keyframes wp-open { from { transform: rotate(-75deg) scale(.25); opacity: 0; } }
/* the odds, on dark glass so the land stays behind them */
.jf-modal .jf-spin:is(.wild-pod, .wild-level) .sp-luck { border-radius: 14px; background: color-mix(in srgb, var(--wp-deep) 78%, transparent); box-shadow: 0 0 0 10px color-mix(in srgb, var(--wp-deep) 78%, transparent); }
@media (min-height: 521px) and (orientation: landscape) { .jf-modal .jf-spin.wild-level .sp-luck { padding: 0 18px; box-shadow: none; } }
.jf-modal .jf-spin.wild-pod .sp-payline { border-color: color-mix(in srgb, var(--wp-glow) 55%, transparent); box-shadow: 0 0 22px -4px color-mix(in srgb, var(--wp-glow) 60%, transparent); }
.jf-modal .jf-spin.wild-pod .sp-payline::before { border-left-color: var(--wp-glow); filter: none; }
.jf-modal .jf-spin.wild-pod .sp-payline::after { border-right-color: var(--wp-glow); filter: none; }
/* each icon in its bloom */
.jf-modal :is(.wild-pod, .wild-level) .ui-card-icon { position: relative; isolation: isolate; border: 0; box-shadow: none; background: radial-gradient(circle, color-mix(in srgb, var(--rarity) 34%, #03090c) 20%, #03090ce6 56%, transparent 70%); }
.jf-modal :is(.wild-pod, .wild-level) .ui-card-icon::before { content: ''; position: absolute; z-index: -1; inset: -34%; background: var(--wp-calyx) center / contain no-repeat; }
.jf-modal :is(.wild-pod, .wild-level) .ui-card-icon::after { content: ''; position: absolute; z-index: -2; inset: -62%; border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--rarity) 62%, transparent), transparent 66%); opacity: .8; }
/* the cards: dark water in glass, lit from the bloom, edged in its rarity */
.jf-modal :is(.wild-pod, .wild-level) .jf-pick { position: relative; isolation: isolate; }
.jf-modal .wild-pod .jf-pick .ui-card:not(.jf-focus) { background: radial-gradient(90% 46% at 50% 14%, color-mix(in srgb, var(--rarity) 30%, transparent), transparent), linear-gradient(180deg, color-mix(in srgb, var(--wp-deep) 72%, #10283acc), color-mix(in srgb, var(--wp-deep) 94%, transparent)); border: 1px solid color-mix(in srgb, var(--rarity) 58%, transparent); border-radius: 50% 50% 22px 22px / 92px 92px 22px 22px; box-shadow: inset 0 1px 0 #ffffff2e, inset 0 0 34px color-mix(in srgb, var(--rarity) 16%, transparent), 0 14px 30px #0009; }
.jf-modal .wild-level .jf-pick .ui-card:not(.jf-focus) { background: radial-gradient(38% 160% at 7% 50%, color-mix(in srgb, var(--rarity) 32%, transparent), transparent), linear-gradient(90deg, color-mix(in srgb, var(--wp-deep) 80%, #0d3238), color-mix(in srgb, var(--wp-deep) 86%, transparent) 62%, color-mix(in srgb, var(--wp-deep) 52%, transparent)); border: 1px solid color-mix(in srgb, var(--rarity) 44%, transparent); border-radius: 60px 20px 20px 60px; box-shadow: inset 0 1px 0 #ffffff24, 0 8px 22px #0007; }
.jf-modal :is(.wild-pod, .wild-level) .jf-pick .ui-card:not(.jf-focus):is(:focus-visible, .ui-aim, .jf-won) { border-color: color-mix(in srgb, var(--rarity) 60%, #fff); }
@media (hover: hover) { .jf-modal :is(.wild-pod, .wild-level) .jf-pick .ui-card:not(.jf-focus):hover { border-color: color-mix(in srgb, var(--rarity) 60%, #fff); } }
/* what they grow on, woven over one and under the next */
.jf-modal .wild-pod .jf-pick::before { content: ''; position: absolute; z-index: 1; pointer-events: none; left: -3%; right: -3%; top: calc(6px - var(--branch) / 2); height: var(--branch); --branch: clamp(76px, 10vw, 150px); background: var(--wp-strand) center / 100% 100% no-repeat; }
.jf-modal .wild-pod .jf-pick .ui-card:nth-child(even) { z-index: 2; }
.jf-modal .wild-level .jf-pick::before { content: ''; position: absolute; z-index: 1; pointer-events: none; top: -9%; bottom: -9%; left: calc(clamp(24px, 3vw, 46px) - var(--root) * .5); width: var(--root); --root: clamp(56px, 6vw, 88px); background: var(--wp-root) center / 100% 100% no-repeat; }
.jf-modal .wild-level .jf-pick .ui-card:nth-child(even) { z-index: 2; }
.jf-modal .wild-level .jf-pick { padding-left: clamp(24px, 3vw, 46px); }
.jf-modal .wild-level .ui-card { padding-left: 22px; column-gap: clamp(20px, 2.2vw, 30px); }
/* a pod's icon hangs clear of the words */
.jf-modal .wild-pod .ui-card-icon { margin-top: 8px; margin-bottom: 8px; }
@media (max-height: 520px) {
  .jf-modal .wild-pod .ui-card-icon { margin: 0 0 4px; }
  .jf-modal .wild-pod .jf-pick .ui-card:not(.jf-focus) { box-shadow: inset 0 1px 0 #ffffff2e, inset 0 0 34px color-mix(in srgb, var(--rarity) 16%, transparent); }   /* (a shadow would be cut at the edge of the scrolling column) */
}
.jf-modal .wild-pod .ui-card-icon::before { inset: -20%; }
.jf-modal .wild-pod .ui-card-icon::after { inset: -46%; }
/* a Focus card keeps its rainbow edge, in the same shape as the rest */
.jf-modal .wild-level .jf-pick .jf-focus { border-radius: 60px 20px 20px 60px; }
/* four rows and the Reroll on a phone */
@media (max-height: 520px) {
  .jf-modal .wild-level:has(.ui-card:nth-child(4)) { padding-block: 4px; }
  .jf-modal .wild-level:has(.ui-card:nth-child(4)) .ui-card { padding-block: 1px; row-gap: 0; }
  .jf-modal .wild-level:has(.ui-card:nth-child(4)) .ui-card-icon { width: 44px; height: 44px; font-size: 34px; }
  .jf-modal .wild-level:has(.ui-card:nth-child(4)) .jf-pick { gap: 4px; padding-block: 2px; }
}
/* the rows while they roll wear the same glass */
.jf-modal .jf-spin.wild-level .sp-reel { border-radius: 60px 20px 20px 60px; box-shadow: none; }
.jf-modal .jf-spin.wild-level .sp-cell > div { border: 1px solid color-mix(in srgb, var(--c) 44%, transparent); border-radius: 60px 20px 20px 60px; padding-left: 22px; background: radial-gradient(38% 160% at 7% 50%, color-mix(in srgb, var(--c) 32%, transparent), transparent), linear-gradient(90deg, color-mix(in srgb, var(--wp-deep) 80%, #0d3238), color-mix(in srgb, var(--wp-deep) 86%, transparent) 62%, color-mix(in srgb, var(--wp-deep) 52%, transparent)); }
.jf-modal .jf-spin.wild-pod .sp-reel { background: color-mix(in srgb, var(--wp-deep) 72%, transparent); border-inline-color: color-mix(in srgb, var(--wp-glow) 50%, transparent); }
.jf-modal .jf-spin.wild-pod .sp-reel::after { background: linear-gradient(var(--wp-deep), transparent 39% 61%, var(--wp-deep)); }
.jf-modal .jf-spin.wild-pod .sp-cell > div { background: radial-gradient(circle at 40% 30%, color-mix(in srgb, var(--wp-name) 30%, transparent), color-mix(in srgb, var(--c) 26%, #081216aa) 58%, color-mix(in srgb, var(--c) 46%, transparent)); }
.jf-modal :is(.wild-level, .wild-pod) h2 { font-family: var(--worlds-serif, Georgia, serif); font-style: italic; color: var(--wp-name); text-shadow: 0 0 .5em color-mix(in srgb, var(--wp-glow) 80%, transparent), 0 .06em .4em #000; }
.jf-modal :is(.wild-level, .wild-pod) :is(h2, .sub) { position: relative; z-index: 3; }
.jf-modal :is(.wild-level, .wild-pod) .sub { text-shadow: 0 0 .4em #000, 0 0 1em #000; }
`;
