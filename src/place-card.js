// The new world's own loading screen: "Again, Little Light" plays each act as a page of its own (stages.js WORLDS), and while
// a land loads this card stands over #loading with the place's name, waiting for one tap. That tap is what the browser wants
// before it lets sound start (an iPhone forgets it at every page load) and gives Android its full screen back, so an act's sung
// opening (opening-voice.js) is always heard. A phone's tap counts at any time; a mouse can only be locked by a fresh
// click, so a desktop's counts once the land is ready.
//
// boot.js opens it and gives it what takes the loading screen away (`over`); main.js diveIn says when the land is ready (`ready`)
// and closes it as play starts, or as the browser refuses the mouse (the menu under it then says what to do).
// index.html hides the apartment's own loading picture before this file is in, and asks for the land's pictures. Colours: `--place-*` in content/look.css.
// Only transform and opacity move: loading holds the page for seconds at a time, and those go on without it.
import { WORLDS, carried, pageWorld, peekAction } from './stages.js';
import { IS_TOUCH, goFull } from './touch.js';

const box = document.getElementById('loading');
let tapped = false, go = null, hint = null, sfx = null, hushed = [];

export const placeCard = {
  on: false,
  over: null,   // takes the loading screen away, once the land is ready under it

  open(world) {
    const { id, place } = WORLDS.find((w) => w.id === world);
    Object.assign(this, { on: true, over: null }); tapped = false; go = null;
    if (!document.getElementById('place-card-css')) document.head.insertAdjacentHTML('beforeend', `<style id="place-card-css">${CSS}</style>`);
    let still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    try { still ||= localStorage.getItem('jellyrun.calm') === 'on'; } catch {}   // (main.js CALM_KEY: it isn't here to say so yet)
    box.classList.add('place'); box.classList.toggle('still', still); box.dataset.place = id;
    box.querySelector('.place-card')?.remove();
    box.insertAdjacentHTML('afterbegin', `<button type="button" class="place-card"><span class="pc-scene" aria-hidden="true">${land(id)}<i class="pc-dark"></i></span>
      <span class="pc-words"><span class="pc-game">Again, Little Light</span><span class="pc-name">${letters(place)}</span><span class="pc-hint"></span></span></button>`);
    const card = box.firstElementChild;
    hint = card.querySelector('.pc-hint'); jelly(card);
    card.addEventListener('click', tap);   // (Enter and Space click a button too)
    card.focus({ preventScroll: true });
    say();
    import('./sfx.js').then((m) => { sfx = m; if (tapped) m.unlock(); });   // (not at the top: the apartment's start would wait for it)
  },
  // the land is ready: `start` begins the act, inside the tap when it is still to come
  ready(start) {
    go = start;
    hushed = [...document.body.children].filter((el) => el !== box && el.id !== 'c' && !el.inert); hushed.forEach((el) => { el.inert = true; });   // Tab stays off the menu under it
    box.classList.add('ready'); box.querySelector('.place-card').focus({ preventScroll: true }); say(); this.begin();
  },
  // on into the act, once it is both tapped and ready. A phone held upright is covered (main.js `upright`, which asks again once it is turned): the opening waits to be seen
  begin() {
    if (!tapped || !go || document.body.classList.contains('upright')) return;
    const start = go; go = null;
    box.querySelector('.place-card').classList.add('dive');   // (a phone's act starts under it at once; a desktop's once the mouse is the game's)
    start();
  },
  close() {
    if (!this.on) return;
    off(); box.querySelector('.place-card').classList.add('dive'); this.over?.();
    const next = WORLDS[WORLDS.findIndex((w) => w.id === box.dataset.place) + 1];
    if (next) setTimeout(() => plates(next.id).forEach((src) => { new Image().src = src; }), 20000);   // the next land's pictures, kept ready while this one is played
  },
  // loading failed: the message (errors.js, gl-context.js) speaks, and nothing invites a tap
  fail() { if (!this.on) return; off(); box.querySelector('.place-card').disabled = true; hint.textContent = ''; },
};

function off() { placeCard.on = false; for (const el of hushed) el.inert = false; hushed = []; }
function tap(e) {
  if (!placeCard.on) return;
  ripple(e);
  sfx?.unlock();
  if (IS_TOUCH) goFull(); else if (!go) return;
  tapped = true;
  say(); placeCard.begin();
}
// a ring of light where it was touched (Enter and Space: over the jelly)
function ripple({ detail, clientX, clientY }) {
  const at = document.createElement('i'), r = box.getBoundingClientRect(); at.className = 'pc-tap'; at.onanimationend = () => at.remove();
  at.style.left = detail ? `${clientX - r.left}px` : '50%'; at.style.top = detail ? `${clientY - r.top}px` : '60%';
  box.querySelector('.pc-scene').append(at);
}
function say() {
  hint.textContent = tapped ? 'Waking…' : IS_TOUCH ? 'Tap to wake' : go ? 'Click to wake' : '';
  if (go) box.querySelector('p').textContent = `${WORLDS.find((w) => w.id === box.dataset.place).place} is ready. ${hint.textContent}`;   // (out of sight by now: read out)
}

// --- the picture: the land itself, photographed in the game and cut into layers by distance (tools/place-plates.mjs) that slide past
// each other as the camera drifts in, with its own light and creatures between them, and the player's jelly swimming into it --------
const DIR = './assets/ui/places/', plates = (id) => ['far', 'mid', 'near'].map((k) => `${DIR}${id}-${k}.webp`);
const SWIM = 18;   // frames in jelly.webp, one stroke
const LOOK_KEY = 'jellyrun.look.v2';   // (main.js: it isn't here to say so yet)
const some = (k, f) => Array.from({ length: k }, (_, i) => f(i, (a, b, n = 1) => a + (b - a) * ((i * 0.618 * n + n * 0.37) % 1))).join('');   // k of them, evenly strewn: r(a, b, n) is this one's n-th number
const spot = (cls, x, y, more = '') => `<i class="${cls}" style="left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;${more}"></i>`;
const stars = (top) => some(3, (g) => `<i class="pc-stars" style="animation-delay:${-g * 1.9}s;animation-duration:${4.6 + g * 1.7}s;background-image:${Array.from({ length: 9 }, (_, i) => { const k = i + g * 9; return `radial-gradient(circle at ${(k * 61.8 + 4) % 100}% ${(k * 38.2 + 7) % 100}%, #fff 0 .09em, transparent .16em)`; }).join()};height:${top}%"></i>`);
// what lives in each land: behind its middle layer (`back`) and in front of it (`fore`), in % of the picture
const LIFE = {
  jungle: {
    back: () => spot('pc-orb', 50, 49, '--d:44%;--o:.6') + some(2, (i) => spot('pc-ring', 50, 49, `animation-delay:${i * 3}s`)) + some(4, (i, r) => spot('pc-shaft', 14 + i * 23, 0, `--lean:${r(-12, 10)}deg;--w:${r(5, 11, 2)}%;animation-delay:${-i * 2.7}s`)),
    fore: () => some(14, (i, r) => spot('pc-fly', r(3, 97), r(44, 92, 2), `--s:${r(4, 9, 3)}px;animation-delay:${-i * 1.3}s,${-i * 0.9}s;animation-duration:${r(9, 15, 4)}s,${r(2.6, 5, 5)}s`)),
  },
  mire: {
    back: () => spot('pc-orb', 53, 49, '--d:58%;--o:.55'),
    fore: () => some(5, (i, r) => spot('pc-fly pc-wisp', 10 + i * 19, r(52, 78, 2), `--s:${r(10, 17, 3)}px;animation-delay:${-i * 3.1}s,${-i * 1.7}s;animation-duration:${r(16, 24, 4)}s,${r(5, 8, 5)}s`)) + some(8, (i, r) => spot('pc-fly', r(3, 97), r(50, 95, 2), `--s:${r(3, 5, 3)}px;animation-delay:${-i * 1.3}s,${-i * 0.9}s;animation-duration:${r(10, 16, 4)}s,${r(3, 5, 5)}s`)),
  },
  shore: {
    back: () => stars(40) + spot('pc-orb', 37, 47, '--d:52%;--o:.5') + spot('pc-fall', 66, 8),
    fore: () => some(6, (i, r) => spot('pc-gust', 0, r(56, 94, 2), `--w:${r(26, 52, 3)}%;animation-delay:${-i * 1.9}s;animation-duration:${r(7, 12, 4)}s`)) + some(10, (i, r) => spot('pc-glint', r(4, 96), r(66, 96, 2), `animation-delay:${-i * 0.83}s`)),
  },
  coast: {
    back: () => stars(34) + spot('pc-orb pc-star', 14.8, 32.6, '--d:26%;--o:.9') + some(7, (i, r) => spot('pc-glint pc-sea', r(30, 70), r(68, 73, 2), `animation-delay:${-i * 0.9}s`)),
    fore: () => some(3, (i) => spot('pc-bird', 0, 40 + i * 3.4, `animation-delay:${-6 - i * 1.4}s`)) + some(5, (i, r) => spot('pc-gust', 0, r(72, 96, 2), `--w:${r(24, 44, 3)}%;animation-delay:${-i * 2.3}s;animation-duration:${r(9, 14, 4)}s`)),
  },
};
const layer = (k, inside) => `<span class="pc-layer pc-${k}"><span class="pc-drift">${inside}</span></span>`, img = (src) => `<img src="${src}" alt="" draggable="false">`;
function land(id) {
  const [far, mid, near] = plates(id).map(img), { back, fore } = LIFE[id];
  return layer('far', far + back()) + '<i class="pc-mist"></i>' + layer('mid', mid + fore()) + '<span class="pc-me"><span class="pc-swims"><i class="pc-halo"></i><span class="pc-body"></span></span></span><i class="pc-mist pc-low"></i>' + layer('near', near) + '<i class="pc-veil"></i><i class="pc-wake"></i>';
}
// the player's own jelly, in the colour it wears: it joins the picture once its frames are here
function jelly(card) {
  let tint = null; try { tint = JSON.parse(localStorage.getItem(LOOK_KEY))?.color; } catch {}
  if (!/^#[0-9a-f]{6}$/i.test(tint || '')) tint = null;
  const me = card.querySelector('.pc-me'), pic = new Image(); if (tint) me.style.setProperty('--pc-me', tint);
  pic.onload = () => {
    const c = Object.assign(document.createElement('canvas'), { width: pic.width, height: pic.height }), g = c.getContext('2d'); g.drawImage(pic, 0, 0);
    if (tint) { g.globalCompositeOperation = 'color'; g.fillStyle = tint; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(pic, 0, 0); }
    me.querySelector('.pc-body').append(c); me.classList.add('in');
  };
  pic.src = `${DIR}jelly.webp`;
}
const letters = (name) => { let i = 0; return name.split(' ').map((w) => `<span class="pc-word">${[...w].map((c) => `<span style="animation-delay:${(0.35 + i++ * 0.05).toFixed(2)}s">${c}</span>`).join('')}</span>`).join(' '); };

const COLOURS = WORLDS.map(({ id }) => `#loading[data-place="${id}"] { ${['high', 'low', 'near', 'glow', 'name'].map((k) => `--pc-${k}: var(--place-${id}-${k});`).join(' ')} }`).join('\n');
const CSS = `
${COLOURS}
#loading.place:not([hidden]) { --pc-serif: var(--worlds-serif, Palatino, Georgia, serif); display: block; }
#loading.place { transition: opacity .9s ease-in; }   /* it melts into the act's opening (boot.js hideLoading waits as long) */
#loading .place-card { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; overflow: hidden; background: none; color: var(--pc-name); font-family: var(--pc-serif); cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; outline: none; }
#loading .place-card:disabled { cursor: default; }
#loading .pc-scene { position: absolute; inset: 0; overflow: hidden; container-type: size; background: linear-gradient(180deg, var(--pc-high) 0%, var(--pc-low) 60%, var(--pc-near) 100%); animation: pc-fade 1.4s ease-out both; }
#loading .pc-scene :is(i, img, canvas) { position: absolute; pointer-events: none; }
/* each layer is the picture's own shape (16 by 9), as wide or as tall as it takes to fill the screen; what stands in it is placed in % of it */
#loading .pc-layer { --pw: max(100cqw, 177.8cqh); position: absolute; width: var(--pw); height: calc(var(--pw) * .5625); left: calc((100cqw - var(--pw)) / 2); top: calc((100cqh - var(--pw) * .5625) * var(--sky, .62)); font-size: calc(var(--pw) / 100); transform-origin: 50% 56%; transition: transform 1s cubic-bezier(.5, 0, .85, .5); }
#loading .pc-drift { position: absolute; inset: 0; transform-origin: 50% 56%; animation: pc-in 22s var(--ui-ease-float, ease-in-out) infinite alternate; }
#loading .pc-drift > img { inset: 0; width: 100%; height: 100%; }
#loading .pc-far { --z0: 1.02; --z1: 1.045; --x: .35%; --dive: 1.25; }
#loading .pc-mid { --z0: 1.03; --z1: 1.1; --x: .9%; --dive: 1.9; }
#loading .pc-near { --z0: 1.06; --z1: 1.21; --x: 2%; --dive: 3.4; }
#loading .place-card.dive .pc-layer { transform: scale(var(--dive)); }
/* light and creatures */
#loading .pc-orb { width: var(--d); aspect-ratio: 1; margin: calc(var(--d) / -2) 0 0 calc(var(--d) / -2); border-radius: 50%; background: radial-gradient(circle, color-mix(in srgb, var(--pc-glow) 62%, transparent), color-mix(in srgb, var(--pc-glow) 20%, transparent) 32%, transparent 70%); --lo: calc(var(--o) * .35); --hi: var(--o); animation: pc-breathe 5.5s var(--ui-ease-float, ease-in-out) infinite; }
#loading .pc-star { background: linear-gradient(90deg, transparent 12%, #fff9 50%, transparent 88%) center / 100% .12em no-repeat, linear-gradient(0deg, transparent 22%, #fff9 50%, transparent 78%) center / .12em 100% no-repeat, radial-gradient(circle, #fff 0 1.5%, color-mix(in srgb, var(--pc-glow) 50%, transparent) 5%, transparent 60%); }
#loading .pc-ring { width: 34%; aspect-ratio: 2.1; margin: -8% 0 0 -17%; border-radius: 50%; box-shadow: 0 0 1.2em color-mix(in srgb, var(--pc-glow) 70%, transparent), inset 0 0 1.2em color-mix(in srgb, var(--pc-glow) 60%, transparent); opacity: 0; animation: pc-ring 6s ease-out infinite; }
#loading .pc-shaft { width: var(--w); height: 74%; background: linear-gradient(180deg, color-mix(in srgb, var(--pc-name) 26%, transparent), transparent); -webkit-mask: linear-gradient(90deg, transparent, #000, transparent); mask: linear-gradient(90deg, transparent, #000, transparent); transform: rotate(var(--lean)); transform-origin: 50% 0; --lo: .12; --hi: .62; animation: pc-breathe 8s ease-in-out infinite; }
#loading .pc-stars { left: 0; width: 100%; top: 0; --lo: .15; --hi: .95; animation: pc-breathe 5s ease-in-out infinite; }
#loading .pc-fall { width: 13%; height: .16em; border-radius: 1em; background: linear-gradient(90deg, #fff, transparent); opacity: 0; animation: pc-fall 11s 3s ease-in infinite backwards; }
#loading .pc-fly { width: var(--s); height: var(--s); border-radius: 50%; background: radial-gradient(circle, #fff 0 14%, color-mix(in srgb, var(--pc-spark, var(--pc-name)) 80%, transparent) 30%, transparent 70%); scale: 2; --lo: .05; --hi: 1; animation: pc-wander 12s var(--ui-ease-float, ease-in-out) infinite, pc-breathe 4s ease-in-out infinite; }
#loading[data-place="mire"] .pc-scene { --pc-spark: #7fe9cf; }
#loading .pc-wisp { scale: 3.4; --lo: .1; --hi: .8; }
#loading .pc-gust { width: var(--w); height: 1.7em; border-radius: 50%; background: radial-gradient(50% 50%, color-mix(in srgb, var(--pc-name) 24%, transparent), transparent); opacity: 0; animation: pc-gust 9s linear infinite; }
#loading .pc-glint { width: 1.5em; aspect-ratio: 1; margin: -.75em; background: linear-gradient(90deg, transparent, #fff 50%, transparent) center / 100% .09em no-repeat, linear-gradient(0deg, transparent, #fff 50%, transparent) center / .09em 100% no-repeat; opacity: 0; animation: pc-twinkle 5.2s ease-in-out infinite; }
#loading .pc-sea { width: 5em; aspect-ratio: 12; background: radial-gradient(50% 50%, color-mix(in srgb, var(--pc-glow) 80%, #fff), transparent); }
#loading .pc-bird { width: 1.5em; height: .5em; background: var(--pc-near); clip-path: polygon(0 0, 28% 14%, 50% 70%, 72% 14%, 100% 0, 74% 34%, 50% 100%, 26% 34%); opacity: 0; animation: pc-bird 26s linear infinite; }
#loading .pc-mist { left: -30%; right: -30%; top: 46%; height: 34%; background: radial-gradient(50% 50% at 34% 50%, color-mix(in srgb, var(--pc-low) 48%, transparent), transparent), radial-gradient(40% 40% at 72% 58%, color-mix(in srgb, var(--pc-low) 40%, transparent), transparent); animation: pc-drift 24s var(--ui-ease-float, ease-in-out) infinite alternate; }
#loading .pc-low { top: 68%; opacity: .75; animation-duration: 31s; animation-direction: alternate-reverse; }
/* the player's jelly, on its way in; it goes on ahead as the act starts */
#loading .pc-me { --h: 25cqh; --pc-me: #2ff0c4; position: absolute; left: 50%; top: 49%; width: calc(var(--h) * .8); height: var(--h); margin-left: calc(var(--h) * -.4); opacity: 0; transition: opacity 1.2s ease-out, transform 1s cubic-bezier(.5, 0, .85, .5); }
#loading .pc-me.in { opacity: 1; }
#loading .place-card.dive .pc-me { transform: translateY(-8cqh) scale(.3); }
#loading .pc-swims { position: absolute; inset: 0; animation: pc-bob 6.8s var(--ui-ease-float, ease-in-out) infinite alternate; }
#loading .pc-body { position: absolute; inset: 0; overflow: hidden; }
#loading .pc-body canvas { left: 0; top: 0; height: 100%; width: ${SWIM * 100}%; animation: pc-swim 1.7s steps(${SWIM}) infinite; }
#loading .pc-halo { inset: -45% -60%; border-radius: 50%; background: radial-gradient(closest-side, color-mix(in srgb, var(--pc-me) 42%, transparent), color-mix(in srgb, var(--pc-me) 12%, transparent) 45%, transparent); --lo: .5; --hi: 1; animation: pc-breathe 1.7s ease-in-out infinite; }
/* the land wakes: dark at first, it lightens as it loads, and swells with light when it is ready */
#loading .pc-veil { inset: 0; background: #000; opacity: .1; animation: pc-veil 8s ease-out backwards; transition: opacity .9s ease-out; }
#loading.ready .pc-veil { animation: none; opacity: 0; }
#loading .pc-wake { inset: 0; background: radial-gradient(60% 60% at 50% 58%, color-mix(in srgb, var(--pc-glow) 75%, #fff), transparent); opacity: 0; }
#loading.ready .pc-wake { animation: pc-flood 1.8s ease-out; }
#loading .pc-tap { width: 90px; height: 90px; margin: -45px; border-radius: 50%; border: 2px solid var(--pc-name); box-shadow: 0 0 22px var(--pc-glow), inset 0 0 22px var(--pc-glow); opacity: 0; animation: pc-tap .9s ease-out; }
#loading .pc-dark { inset: 0; background: radial-gradient(44% 22% at 50% 27%, #0006, transparent), radial-gradient(26% 10% at 50% 81%, #0007, transparent), radial-gradient(85% 95% at 50% 50%, transparent 55%, #0008 100%), linear-gradient(0deg, #0009, transparent 20%); }
#loading .pc-words { position: absolute; inset: 0; display: block; text-align: center; transition: opacity .35s; }
#loading .place-card.dive .pc-words { opacity: 0; }
#loading .pc-words > span { position: absolute; left: max(16px, env(safe-area-inset-left, 0px)); right: max(16px, env(safe-area-inset-right, 0px)); display: block; text-shadow: 0 0 .5em #000a, 0 0 1.6em #000; }
#loading .pc-game { top: 15%; font: italic 400 clamp(15px, 1.7vw, 24px)/1.2 var(--pc-serif); letter-spacing: .14em; opacity: .84; animation: pc-dim 1.6s ease-out .1s backwards; }
#loading .pc-words > .pc-name { top: calc(15% + clamp(26px, 3.4vw, 50px)); font: italic 400 clamp(38px, 7.6vw, 116px)/1.05 var(--pc-serif); letter-spacing: .02em; text-wrap: balance; text-shadow: 0 0 .12em #0009, 0 0 .55em color-mix(in srgb, var(--pc-glow) 75%, transparent), 0 .04em .9em #000; }
#loading .pc-word, #loading .pc-word > span { display: inline-block; }
#loading .pc-word { white-space: nowrap; }
#loading .pc-word > span { animation: pc-letter 1.3s var(--ui-ease-settle, ease-out) backwards; }
#loading .pc-hint { bottom: max(17%, 58px); min-height: 1.3em; font: italic 400 clamp(21px, 2.1vw, 30px)/1.3 var(--pc-serif); letter-spacing: .05em; --lo: .6; --hi: 1; animation: pc-breathe 2.6s var(--ui-ease-float, ease-in-out) infinite; }
#loading .place-card:focus-visible .pc-hint { text-shadow: 0 0 .5em #000a, 0 0 .9em var(--pc-glow); }
/* what the loading says, thin and quiet under it all; gone once the land is ready */
#loading.place > div { position: absolute; left: 0; right: 0; bottom: max(14px, env(safe-area-inset-bottom, 0px)); pointer-events: none; transition: opacity var(--ui-slow, .4s); }
#loading.place.ready > div { opacity: 0; }
#loading.place .bar { width: min(300px, 44vw); height: 2px; border: 0; border-radius: 2px; box-shadow: 0 0 12px color-mix(in srgb, var(--pc-glow) 45%, transparent); background: color-mix(in srgb, var(--pc-name) 20%, transparent); }
#loading.place .bar i { background: linear-gradient(90deg, var(--pc-glow), var(--pc-name)); }
#loading.place .bar::after { display: none; }
#loading.place p { margin: 7px 0 0; color: var(--pc-name); opacity: .72; font: italic 400 14px/1.3 var(--pc-serif); letter-spacing: .03em; text-shadow: 0 0 6px #000; }
#loading.place .turn b { font: italic 400 17px/1.3 var(--pc-serif); color: var(--pc-name); }
#loading.place .turn span { display: none; }
@keyframes pc-fade { from { opacity: 0; } }
@keyframes pc-dim { from { opacity: 0; } }
@keyframes pc-letter { from { opacity: 0; transform: translateY(.3em) scale(1.12); } }
@keyframes pc-breathe { 0%, 100% { opacity: var(--lo); } 50% { opacity: var(--hi); } }
@keyframes pc-in { from { transform: translateX(calc(var(--x) * -1)) scale(var(--z0)); } to { transform: translateX(var(--x)) scale(var(--z1)); } }
@keyframes pc-ring { 0% { opacity: 0; transform: scale(.5); } 12% { opacity: .75; } 100% { opacity: 0; transform: scale(2.6); } }
@keyframes pc-drift { from { transform: translateX(-9%); } to { transform: translateX(9%); } }
@keyframes pc-wander { 0%, 100% { transform: translate(0, 0); } 22% { transform: translate(26px, -22px); } 48% { transform: translate(-8px, -44px); } 74% { transform: translate(-30px, -14px); } }
@keyframes pc-gust { 0% { opacity: 0; transform: translateX(-120%); } 25%, 70% { opacity: 1; } 100% { opacity: 0; transform: translateX(400%); } }
@keyframes pc-twinkle { 0%, 72%, 100% { opacity: 0; transform: scale(.3); } 86% { opacity: .9; transform: scale(1); } }
@keyframes pc-fall { 0% { opacity: 0; transform: rotate(-24deg) translateX(0); } 2% { opacity: .9; } 7%, 100% { opacity: 0; transform: rotate(-24deg) translateX(-190%); } }
@keyframes pc-bird { 0% { opacity: 0; transform: translateX(-10cqw); } 8%, 80% { opacity: .8; } 100% { opacity: 0; transform: translate(115cqw, -9cqh); } }
@keyframes pc-bob { from { transform: translate(-10%, 6%) rotate(6deg); } to { transform: translate(10%, -8%) rotate(19deg); } }
@keyframes pc-swim { to { transform: translateX(-100%); } }
@keyframes pc-veil { from { opacity: .62; } }
@keyframes pc-flood { 0% { opacity: 0; } 22% { opacity: .5; } 100% { opacity: 0; } }
@keyframes pc-tap { 0% { opacity: .9; transform: scale(.2); } 100% { opacity: 0; transform: scale(3); } }
/* a phone on its side is short: the name moves up and the land down, clear of each other */
@media (max-height: 520px) { #loading.place { --sky: .28; } #loading .pc-game { top: 9%; } #loading .pc-words > .pc-name { top: calc(9% + 22px); } #loading .pc-me { top: 53%; } #loading .pc-hint { bottom: max(14%, 50px); } }
/* Reduce effects: it only fades */
#loading.still :is(.pc-drift, .pc-mist, .pc-swims, .pc-body canvas) { animation: none; }
#loading.still .pc-fly { animation: pc-breathe 5s ease-in-out infinite; }
#loading.still :is(.pc-ring, .pc-gust, .pc-fall, .pc-bird, .pc-glint, .pc-tap, .pc-wake) { display: none; }
#loading.still .pc-word > span { animation-name: pc-dim; }
#loading.still .place-card.dive :is(.pc-layer, .pc-me) { transform: none; }
`;

const world = pageWorld(), then = world && peekAction();
if (then?.continue && (carried() || then.fresh)) placeCard.open(world);   // on into an act (main.js `continuing`)
else box.classList.remove('place');
