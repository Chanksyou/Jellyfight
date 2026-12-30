// The living scene behind the new world's level-up and Treasure picks (ui.js, `wild-level` and `wild-pod`): the land the jelly
// stands in (place-card.js landScene), growth reaching in from the corners, and light. The choices grow in it: rows bud from a
// root, pods hang from a branch, and each icon sits in a bloom that opens (tools/pick-art.py draws these, a set for each land;
// PICK_CSS, in ui.js's style, puts them on the cards).
// It stands behind the modal, so it lives on while the reels become cards and through a reroll, and shows only while a wild pick does.
//   open(kind)              the land fades in as the pick opens (again while it is up: nothing)
//   send(rects, at)         over the choices, a light leaves the Underbell or the pod for each place, arriving `at` ms from now
//   burst(rect, tier, big)  a choice is revealed, or taken (big): the rarer, the more light
//   take()                  the reels are about to go: where the title and each choice stand is kept, and a pod's treasures lift off them
//   give(cards, at)         the cards are there: the title, the rows and the treasures glide from where they stood into their places
//   leave(rect, tier)       taken: its light bursts, and the land rushes past and melts into play
//   close()                 gone, whatever was going on
//   covers                  the scene hides the whole game: main.js needn't draw it
// In its first column, the one who gives: on a level-up the Underbell, seen from under her rim (tools/pick-underbell.mjs photographs the
// real one); on a Treasure pick the pod, whose petals open (tools/pick-pod.py cuts the painting into parts that move).
// Only transform and opacity move. Reduce effects: it only fades, and no light flies. Look values: `--wild-pick-*` in content/look.css.
import { LOOK } from './look.js';
import { landScene, plates } from './place-card.js';
import { pageWorld } from './stages.js';

const TIERS = ['common', 'rare', 'epic', 'legendary'], ART = './assets/ui/pick/';
// the pod's parts, back to front, and where each sits in the painting (x, y, width: tools/pick-pod.py prints them)
const POD = [504, 420], PARTS = { branch: [99, 70, 398], back: [99, 88, 87], small: [273, 137, 57], orb: [153, 144, 85], left: [35, 158, 200], right: [201, 84, 85] };
const under = (k) => `${ART}under-${k}.webp`, podPart = (k) => `${ART}pod-${k}.webp`;
const HERO = {
  level: `<img class="wp-bell" src="${under('bell')}" alt=""><i class="wp-heart"></i><img class="wp-arms" src="${under('arms')}" alt="">`,
  pod: Object.entries(PARTS).map(([k, [x, y, w]]) => `${k === 'orb' ? '<i class="wp-heart"></i>' : ''}<img class="pod-${k}" src="${podPart(k)}" alt="" style="left:${x / POD[0] * 100}%; top:${y / POD[1] * 100}%; width:${w / POD[0] * 100}%">`).join('')
    + [38, 45, 33, 41, 49].map((x, i) => `<i class="wp-spark" style="left:${x}%; --i:${i}"></i>`).join(''),
};
const kept = [];   // the art, decoded and held on to
const still = () => document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
const dot = (cls, x, y) => { const el = document.createElement('i'); el.className = cls; el.style.left = `${x}px`; el.style.top = `${y}px`; return el; };
const middle = (r) => [r.left + (r.width > 2 * r.height ? r.height * 0.6 : r.width / 2), r.top + r.height / 2];   // (a row's is where its icon sits)

export class WildPick {
  constructor(modal) { this.modal = modal; this.el = this.fx = null; this.flying = []; }

  // fetched and decoded before the first pick needs them
  static ready() { for (const src of [...plates(pageWorld()), ...['strand', 'root', 'spray', 'calyx'].map((k) => `${ART}${pageWorld()}-${k}.webp`), ...['bell', 'arms'].map(under), ...Object.keys(PARTS).map(podPart)]) { const im = new Image(); im.src = src; im.decode?.().catch(() => {}); kept.push(im); } }

  open(kind) {
    if (this.el?.dataset.kind === kind && !this.el.classList.contains('leave')) return;
    this.close();
    const el = this.el = document.createElement('div'), id = pageWorld();
    el.className = `wp${still() ? ' still' : ''}`; el.dataset.place = id; el.dataset.kind = kind; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = `<div class="pc-scene">${landScene(id)}</div><i class="wp-dark"></i><i class="wp-halo"></i>
      ${['a', 'b', 'c'].map((k) => `<span class="wp-spray wp-${k}"><img src="${ART}${id}-spray.webp" alt=""></span>`).join('')}<div class="wp-hero">${HERO[kind]}</div><i class="wp-flood"></i>`;
    this.modal.dataset.place = id;   // (the cards wear the land's art)
    this.modal.classList.remove('wp-leave');
    this.fx = dot('wp-fx', 0, 0); this.fx.dataset.place = id; this.fx.setAttribute('aria-hidden', 'true');   // (light flies over the choices, the land stands behind them)
    this.modal.classList.add('wp-new'); this.from = null; this.since = performance.now();
    this.modal.after(el, this.fx);
  }

  get covers() { return !!this.el && !this.el.classList.contains('leave') && performance.now() - this.since > 600 && !!this.modal.querySelector(':scope > :is(.wild-pod, .wild-level)'); }

  // where the light comes from: under the Underbell's bell or the pod's heart (in the modal's first column, or its top row held upright)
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

  take() {
    const root = this.modal.querySelector('.jf-spin'); if (!this.el || !root) return;
    this.modal.classList.remove('wp-new'); if (still()) return;   // (the title has faded in with the reels: not again with the cards)
    const box = (el) => el.getBoundingClientRect(), pod = this.el.dataset.kind === 'pod';
    this.from = { head: box(root.querySelector('h2')), rows: [...root.querySelectorAll('.sp-reel')].map((reel) => {
      const cell = reel.querySelector('.sp-cell.win'), orb = cell.firstElementChild, ic = cell.querySelector('.ic'); if (!pod) return { box: box(reel), ic: box(ic), rar: box(cell.querySelector('.r')), name: box(cell.querySelector('.nm')) };
      const r = box(orb), el = dot('wp-seed', 0, 0); el.style.cssText = `width:${r.width}px; height:${r.height}px; font-size:${getComputedStyle(ic).fontSize}; transform:translate(${r.left}px, ${r.top}px); --c:var(--ui-${cell.dataset.r})`;
      el.append(...Array.from(ic.childNodes, (n) => n.cloneNode(true))); this.fx.append(el); return { box: r, el };
    }) };
  }

  give(cards, at) {
    const from = this.from, head = this.modal.querySelector('h2'); this.from = null;
    if (!from || !this.el || still()) { head?.addEventListener('animationend', () => this.modal.classList.remove('wp-new'), { once: true }); return false; }   // (no reels before it: the title fades in with the rest, once)
    const D = LOOK.num('wild-pick-give', 420), ease = getComputedStyle(document.documentElement).getPropertyValue('--ui-ease-settle').trim() || 'ease-out'; head.classList.remove('ui-pop'); for (const c of cards) c.classList.remove('ui-enter');
    // (all measured before anything moves: one layout)
    const box = (el) => el?.getBoundingClientRect(), to = cards.map((c) => ({ box: box(c), icon: box(c.querySelector('.ui-card-icon')), rar: box(c.querySelector('.ui-card-rarity')), name: box(c.querySelector('.ui-card-name')) })), top = box(head);
    head.parentElement.classList.add('wp-gliding'); setTimeout(() => head.parentElement?.classList.remove('wp-gliding'), D + 60);   // (what glides isn't cut at the box's edge)
    const glide = (el, a, b, more = '') => { const x = a.left - b.left, y = a.top - b.top; if (el && Math.abs(x) + Math.abs(y) > 0.5) el.animate([{ transform: `translate(${x}px, ${y}px) ${more}` }, { transform: 'none' }], { duration: D, easing: ease }); };
    const mid = (r) => ({ left: r.left + r.width / 2, top: r.top + r.height / 2 }), less = (r, o) => ({ left: r.left - o.left, top: r.top - o.top });
    glide(head, mid(from.head), mid(top));
    cards.forEach((card, i) => {
      const f = from.rows[i], t = to[i]; if (!f) return; const icon = card.querySelector('.ui-card-icon');
      if (f.el) {      // a treasure sinks off its reel into the card that opens under it
        const k = t.icon.width / f.box.width, a = mid(f.box), b = mid(t.icon), w = f.box.width / 2, h = f.box.height / 2, put = (p, s) => `translate(${p.left - w}px, ${p.top - h}px) scale(${s})`;
        this.play(f.el, [{ transform: put(a, 1), opacity: 1 }, { transform: put(b, k), opacity: 1, offset: 0.8 }, { transform: put(b, k), opacity: 0 }], { duration: D * 1.25, delay: at[i], easing: ease, fill: 'both' });
        card.animate([{ opacity: 0, transform: 'translateY(14px) scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: D, delay: at[i], easing: ease, fill: 'backwards' });
        icon.animate([{ opacity: 0 }, { opacity: 0, offset: 0.6 }, { opacity: 1 }], { duration: D * 1.25, delay: at[i], fill: 'backwards' });
      } else {         // a row is already where it belongs: its words make room, its bloom opens
        glide(card, f.box, t.box);
        for (const [el, a, b] of [[icon, mid(f.ic), mid(t.icon)], [card.querySelector('.ui-card-rarity'), f.rar, t.rar], [card.querySelector('.ui-card-name'), f.name, t.name]]) if (a && b) glide(el, less(a, f.box), less(b, t.box));
        for (const el of card.querySelectorAll('.ui-card-body, .jf-dots, .jf-badges')) el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: D, delay: 80, fill: 'backwards' });
      }
    });
    return true;
  }

  leave(rect, tier) {
    if (!this.el) return;
    if (rect) this.burst(rect, tier, true);
    this.el.classList.add('leave'); this.fx.classList.add('leave'); this.modal.classList.add('wp-leave');
  }

  close() { this.el?.remove(); this.fx?.remove(); this.el = this.fx = null; this.flying = []; this.from = null; this.modal.classList.remove('wp-leave', 'wp-new'); }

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
/* (the Elderbell in the jungle's picture would show between the choices like a second jelly: the dark of the wood closes over it) */
.wp[data-place="jungle"] .pc-far > .pc-drift::after { content: ''; position: absolute; left: 34%; top: 27%; width: 32%; height: 33%; background: radial-gradient(closest-side, #06110f 62%, transparent); }
.wp[data-place="jungle"] :is(.pc-orb, .pc-ring) { display: none; }
.wp-dark { inset: 0; background: radial-gradient(75% 85% at 64% 52%, color-mix(in srgb, var(--wp-deep) 74%, transparent), color-mix(in srgb, var(--wp-deep) 42%, transparent) 60%, transparent), radial-gradient(95% 95% at 50% 50%, transparent 45%, #000b 100%); }
.wp-halo { width: min(40vw, 92vh); aspect-ratio: 1; left: var(--pick-x); top: var(--pick-y); translate: -50% -50%; border-radius: 50%; --lo: .5; --hi: .95; animation: pc-breathe 5.5s ease-in-out infinite;
  background: radial-gradient(circle, color-mix(in srgb, #59cfe8 42%, transparent), color-mix(in srgb, #59cfe8 13%, transparent) 36%, transparent 68%); }
.wp[data-kind="pod"] .wp-halo { background: radial-gradient(circle, color-mix(in srgb, #ffab4a 44%, transparent), color-mix(in srgb, #ffab4a 13%, transparent) 36%, transparent 68%); }
/* the one who gives, in the first column (--pick-*: ui.js). Its parts turn and swell about where they join, each a little after the last */
.wp-hero { left: var(--pick-x); top: var(--pick-y); width: var(--hero); translate: -50% -50%; animation: wp-drift 9s ease-in-out infinite alternate; }
.wp-hero > * { position: absolute; }
.wp-heart { border-radius: 50%; animation: wp-pulse 3.4s ease-in-out infinite; }
.wp[data-kind="level"] .wp-hero { --hero: min(calc(var(--pick-w) * 1.12), 98vh, 720px); aspect-ratio: 1; }
.wp-bell, .wp-arms { left: 0; top: 0; width: 100%; height: 100%; transform-origin: 46% 41%; }
.wp-bell { animation: wp-stroke 5.2s ease-in-out infinite; }
.wp-arms { animation: wp-trail 5.2s ease-in-out .3s infinite; }
.wp[data-kind="level"] .wp-heart { left: 16%; top: 14%; width: 64%; height: 64%; background: radial-gradient(circle, #a8fff0b8, #59cfe85c 32%, transparent 66%); }
.wp[data-kind="pod"] .wp-hero { --hero: min(calc(var(--pick-w) * 1.18), 118vh, 760px); aspect-ratio: 6 / 5; margin-left: calc(var(--hero) * .1); transform-origin: 90% 60%; }
.wp[data-kind="pod"] .wp-heart { left: 20.7%; top: 21.3%; width: 36%; aspect-ratio: 1; background: radial-gradient(circle, #ffd98aa8, #ffab4a4d 40%, transparent 68%); }
.pod-orb { animation: wp-wake 1.1s var(--ui-ease-settle) .1s backwards, wp-beat 3.4s ease-in-out infinite; }
.pod-left { --shut: 13deg; --wide: -3deg; transform-origin: 95.5% 82%; }
.pod-back { --shut: 11deg; --wide: -2.4deg; transform-origin: 146% 145%; }
.pod-right { --shut: -11deg; --wide: 2.8deg; transform-origin: 29% 90%; }
.pod-small { --shut: -14deg; --wide: 3.4deg; transform-origin: -82% 94%; }
:is(.pod-left, .pod-back, .pod-right, .pod-small) { animation: wp-part 1.25s cubic-bezier(.3, 1.25, .5, 1) .12s backwards, wp-petal 6.8s ease-in-out infinite; }
.pod-back { animation-delay: .2s, -.5s; } .pod-right { animation-delay: .16s, -.3s; } .pod-small { animation-delay: .24s, -.8s; }
.wp-spark { top: 42%; width: 7px; height: 7px; border-radius: 50%; opacity: 0; background: radial-gradient(circle, #fff6d8 0 20%, #ffb84e 42%, transparent 72%); animation: wp-rise calc(4.2s + var(--i) * .5s) linear calc(var(--i) * -1.7s) infinite; }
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
/* a treasure on its way from its reel to its card */
.wp-seed { left: 0; top: 0; box-sizing: border-box; display: flex; align-items: center; justify-content: center; line-height: 1; border-radius: 50%; border: 1px solid var(--c); background: radial-gradient(circle at 40% 30%, color-mix(in srgb, var(--wp-name) 30%, transparent), color-mix(in srgb, var(--c) 26%, #081216aa) 58%, color-mix(in srgb, var(--c) 46%, transparent)); box-shadow: inset 0 0 14px var(--c); }
.wp-seed > * { font-style: normal; }
.wp-mote { width: 14px; height: 14px; margin: -7px; border-radius: 50%; background: radial-gradient(circle, #fff 0 18%, var(--c) 36%, transparent 70%); }
/* taken: the growth draws back, the land rushes past and melts into play (the modal's outro is .64 s: ui.js) */
.wp.leave, .wp-fx.leave { opacity: 0; transition: opacity .34s .28s ease-in; }
:is(#loading, .wp).leave .pc-layer { transform: scale(var(--dive)); transition: transform .64s cubic-bezier(.4, 0, .8, .6); }
.wp.leave .wp-hero { scale: 1.12; opacity: 0; transition: scale .6s cubic-bezier(.4, 0, .8, .6), opacity .3s .2s; }
.wp.leave .wp-spray { translate: -45% -45%; opacity: 0; transition: translate .6s cubic-bezier(.4, 0, .8, .6), opacity .3s .26s; }
.wp.leave .wp-b { translate: 45% -45%; }
.wp.leave .wp-c { translate: 45% 45%; }
.jf-modal.wp-leave:has(> :is(.wild-pod, .wild-level)) { opacity: 0; transition: opacity .24s .36s ease-in; }
/* (only while it is still the pick in there: another screen may take the modal before the outro is over) */
.jf-modal.wp-leave > :is(.wild-pod, .wild-level) :is(h2, .sub, .ui-btn) { opacity: 0; transition: opacity .2s; }
@keyframes wp-in { from { opacity: 0; } }
@keyframes wp-come { from { transform: scale(1.14); } }
@keyframes wp-grow { from { translate: -22% -22%; opacity: 0; } }
@keyframes wp-drift { from { transform: translateY(1.2%) rotate(-1.4deg); } to { transform: translateY(-1.4%) rotate(1.2deg); } }
@keyframes wp-stroke { 0%, 100% { transform: none; } 22% { transform: scale(.955, 1.035); } 58% { transform: scale(1.018, .985); } }
@keyframes wp-trail { 0%, 100% { transform: none; } 22% { transform: scale(.97, .965) rotate(-.8deg); } 60% { transform: scale(1.01, 1.035) rotate(1.1deg); } }
@keyframes wp-pulse { 0%, 100% { opacity: .45; } 50% { opacity: 1; } }
@keyframes wp-beat { 0%, 100% { transform: none; } 50% { transform: scale(1.045); } }
@keyframes wp-wake { from { scale: .8; opacity: .4; } }
@keyframes wp-part { from { rotate: var(--shut); } }
@keyframes wp-petal { 0%, 100% { transform: none; } 50% { transform: rotate(var(--wide)); } }
@keyframes wp-rise { 0% { transform: translate(0, 30%) scale(.5); opacity: 0; } 15% { opacity: .95; } 70% { opacity: .7; } 100% { transform: translate(calc((var(--i) - 2) * 9px), min(-21vh, -90px)) scale(.7); opacity: 0; } }
@keyframes wp-sway { from { transform: rotate(-1.6deg); } to { transform: rotate(1.8deg); } }
:is(#loading, .wp).still :is(.pc-scene, .wp-spray > img, .wp-halo, .wp-hero, .wp-hero > *) { animation: none; }
.wp.still.leave .wp-hero { scale: none; }
:is(#loading, .wp).still.leave .pc-layer { transform: none; }
.wp.still.leave .wp-spray { translate: none; }
@media (orientation: portrait) { .wp-halo { width: 52vh; } .wp-dark { background: radial-gradient(95% 70% at 50% 64%, color-mix(in srgb, var(--wp-deep) 80%, transparent), transparent), radial-gradient(95% 95% at 50% 50%, transparent 45%, #000b 100%); } }

/* --- the picks themselves, over that scene --- */
.jf-modal:has(> :is(.wild-pod, .wild-level)) { background: none; }
@media (prefers-reduced-motion: no-preference) {
  body:not(.calm) :is(.wild-pod, .wild-level) .jf-card .ui-card-icon::before { animation: wp-open .62s var(--ui-ease-arrive) calc(var(--d, 0ms) + 90ms) backwards; }
}
@media (prefers-reduced-motion: no-preference) { body:not(.calm) .jf-modal :is(.wild-pod, .wild-level) .jf-pick::before { animation: wp-in .7s var(--ui-ease-settle) backwards; } }
@keyframes wp-open { from { transform: rotate(-75deg) scale(.25); opacity: 0; } }
/* the odds, on dark glass so the land stays behind them */
.jf-modal .jf-spin:is(.wild-pod, .wild-level) .sp-luck { border-radius: 14px; padding: 6px 18px; background: color-mix(in srgb, var(--wp-deep) 78%, transparent); }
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
.jf-modal .wild-pod .jf-pick::before { content: ''; position: absolute; z-index: 1; pointer-events: none; left: -3%; right: -3%; top: calc(12px - var(--branch) / 2); height: var(--branch); --branch: clamp(58px, 9vw, 130px); background: var(--wp-strand) center / 100% 100% no-repeat; }
.jf-modal .wild-pod .jf-pick .ui-card:nth-child(even) { z-index: 2; }
.jf-modal .wild-level .jf-pick::before { content: ''; position: absolute; z-index: 1; pointer-events: none; top: -9%; bottom: -9%; left: calc(clamp(24px, 3vw, 46px) - var(--root) * .5); width: var(--root); --root: clamp(56px, 6vw, 88px); background: var(--wp-root) center / 100% 100% no-repeat; }
.jf-modal .wild-level .jf-pick .ui-card:nth-child(even) { z-index: 2; }
.jf-modal .wild-level :is(.ui-card, .sp-cell > div) { column-gap: clamp(20px, 2.2vw, 30px); }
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
/* four rows on a phone */
@media (max-height: 520px) { .jf-modal .wild-level:has(.ui-card:nth-child(4)) .ui-card { padding-block: 0; } }
/* a row that rolls is the card it becomes: the glass stands still and only what is written on it runs past, going under at its edges */
.jf-modal .jf-spin.wild-level .sp-reel { --rarity: var(--c, var(--wp-name)); border: 1px solid color-mix(in srgb, var(--rarity) 44%, transparent); border-radius: 60px 20px 20px 60px; box-shadow: inset 0 1px 0 #ffffff24, 0 8px 22px #0007;
  background: radial-gradient(38% 160% at 7% 50%, color-mix(in srgb, var(--rarity) 32%, transparent), transparent), linear-gradient(90deg, color-mix(in srgb, var(--wp-deep) 80%, #0d3238), color-mix(in srgb, var(--wp-deep) 86%, transparent) 62%, color-mix(in srgb, var(--wp-deep) 52%, transparent)); }
.jf-modal .jf-spin.wild-level .sp-cell > div { background: none; border: 0; border-radius: 0; box-shadow: none; }
.jf-modal .jf-spin.wild-level .sp-reel::after { display: block; background: linear-gradient(var(--wp-deep), transparent 34% 66%, var(--wp-deep)); transition: opacity .2s; }
.jf-modal .jf-spin.wild-level .landed::after { opacity: 0; }
.jf-modal .jf-spin.wild-pod .sp-reel { background: color-mix(in srgb, var(--wp-deep) 72%, transparent); border-inline-color: color-mix(in srgb, var(--wp-glow) 50%, transparent); }
.jf-modal .jf-spin.wild-pod .sp-reel::after { background: linear-gradient(var(--wp-deep), transparent 34% 66%, var(--wp-deep)); }
.jf-modal .jf-spin.wild-pod .sp-cell > div { background: radial-gradient(circle at 40% 30%, color-mix(in srgb, var(--wp-name) 30%, transparent), color-mix(in srgb, var(--c) 26%, #081216aa) 58%, color-mix(in srgb, var(--c) 46%, transparent)); }
/* from the reels to the cards and back (a reroll): the title and the glass stay, all else only fades. What moves, moves in give() */
.jf-modal .jf-spin:is(.wild-pod, .wild-level).ui-enter, .jf-modal .wild-level.ui-leave { animation: none; }
.jf-modal .jf-spin:is(.wild-pod, .wild-level) :is(.sp-sign p, .sp-cab, .sp-foot), .jf-modal :is(.wild-pod, .wild-level) > :is(.sub, .btns, .jf-skip), .jf-modal.wp-new :is(.wild-pod, .wild-level) h2 { animation: ui-fade-in .34s var(--ui-ease-settle) backwards; }
.jf-modal :is(.wild-pod, .wild-level) h2.ui-pop { animation: none; }
.jf-modal.wp-new :is(.wild-pod, .wild-level) h2.ui-pop { animation: ui-fade-in .34s var(--ui-ease-settle) backwards; }
.jf-modal .wild-level.ui-leave > :is(.sub, .jf-pick, .btns) { animation: ui-fade-out var(--ui-fast) var(--ui-ease-leave) both; }
.jf-modal .jf-spin:is(.wild-pod, .wild-level).sp-leaving :is(.sp-sign, .sp-luck, .sp-foot) { transform: none; }
.jf-modal .jf-spin:is(.wild-pod, .wild-level).sp-leaving .sp-sign { opacity: 1; }
.jf-modal .jf-spin:is(.wild-pod, .wild-level) .sp-sign p { transition: opacity .13s; }
.jf-modal .jf-spin:is(.wild-pod, .wild-level).sp-leaving .sp-sign p { opacity: 0; }
.jf-modal .jf-spin:is(.wild-pod, .wild-level).sp-leaving .sp-cell.win > div { transition: none; transform: none; }
.jf-modal .jf-spin.wild-pod .sp-cab { transition: opacity .13s; }
.jf-modal .jf-spin.wild-pod.sp-leaving .sp-cab { opacity: 0; }   /* (its treasures are already off the reels: take()) */

.jf-modal > .wp-gliding.wp-gliding { overflow: visible; }
/* taken: the one swells a little, inside its own room; the rest go out where they are */
@media (prefers-reduced-motion: no-preference) { body:not(.calm) .jf-modal :is(.wild-pod, .wild-level) .jf-pick .jf-card.jf-won { animation-name: wp-won; } }
.jf-modal :is(.wild-pod, .wild-level) .jf-pick .jf-card.jf-burn { animation-name: ui-fade-out; }
@keyframes wp-won { 40% { transform: scale(1.022); } }
.jf-modal :is(.wild-level, .wild-pod) h2 { text-shadow: 0 0 .5em color-mix(in srgb, var(--wp-glow) 80%, transparent), 0 .06em .4em #000; }
.jf-modal :is(.wild-level, .wild-pod) :is(h2, .sub) { position: relative; z-index: 3; }
.jf-modal .wild-pod .sub.sub { margin-bottom: clamp(16px, 3vw, 40px); }   /* (clear of the branch) */
.jf-modal :is(.wild-level, .wild-pod) .sub { text-shadow: 0 0 .4em #000, 0 0 1em #000; }
`;
