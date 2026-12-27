// The new world's own loading screen: "Again, Little Light" plays each act as a page of its own (stages.js WORLDS), and while
// a land loads this card stands over #loading with the place's name, waiting for one tap. That tap is what the browser wants
// before it lets sound start (an iPhone forgets it at every page load) and gives Android its full screen back, so an act's sung
// opening (opening-voice.js) is always heard. A phone's tap counts at any time; a mouse can only be locked by a fresh
// click, so a desktop's counts once the land is ready.
//
// boot.js opens it and gives it what takes the loading screen away (`over`); main.js diveIn says when the land is ready (`ready`)
// and closes it as play starts, or as the browser refuses the mouse (the menu under it then says what to do).
// index.html hides the apartment's own loading picture before this file is in. Colours: `--place-*` in content/look.css.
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
    box.insertAdjacentHTML('afterbegin', `<button type="button" class="place-card"><span class="pc-scene" aria-hidden="true"><i class="pc-sky"></i><i class="pc-glow"></i>${land(id)}<i class="pc-mist"></i><i class="pc-mist pc-low"></i>${motes()}<i class="pc-dark"></i></span>
      <span class="pc-words"><span class="pc-game">Again, Little Light</span><span class="pc-name">${place}</span><span class="pc-hint"></span></span></button>`);
    const card = box.firstElementChild;
    hint = card.querySelector('.pc-hint');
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
    start();
  },
  close() { if (!this.on) return; off(); this.over?.(); },
  // loading failed: the message (errors.js, gl-context.js) speaks, and nothing invites a tap
  fail() { if (!this.on) return; off(); box.querySelector('.place-card').disabled = true; hint.textContent = ''; },
};

function off() { placeCard.on = false; for (const el of hushed) el.inert = false; hushed = []; }
function tap() {
  if (!placeCard.on) return;
  sfx?.unlock();
  if (IS_TOUCH) goFull(); else if (!go) return;
  tapped = true;
  say(); placeCard.begin();
}
function say() {
  hint.textContent = tapped ? 'Waking…' : IS_TOUCH ? 'Tap to wake' : go ? 'Click to wake' : '';
  if (go) box.querySelector('p').textContent = `${WORLDS.find((w) => w.id === box.dataset.place).place} is ready. ${hint.textContent}`;   // (out of sight by now: read out)
}

// --- the picture: a dark land in three flat layers of its own plants and stones, drawn once ---------------------------
const W = 1600, H = 900, n = (v) => Math.round(v);
function land(id) {
  let seed = 7;
  const r = (a = 1, b = 0) => { seed = (seed * 16807) % 2147483647; return b + (a - b) * (seed / 2147483647); };   // (the same land every time)
  const many = (k, f) => Array.from({ length: k }, (_, i) => f(i, i / (k - 1))).join('');
  const line = (d, w) => `<path d="${d}" stroke-width="${w}"/>`;
  // a bare tree: each limb forks into two thinner ones
  const limb = (x, y, a, len, w) => {
    if (w < 1) return '';
    const X = x + Math.cos(a) * len, Y = y + Math.sin(a) * len, bend = r(0.25, -0.25) * len;
    return line(`M${n(x)} ${n(y)}Q${n((x + X) / 2 + bend)} ${n((y + Y) / 2)} ${n(X)} ${n(Y)}`, w.toFixed(1)) + limb(X, Y, a - r(0.7, 0.2), len * r(0.82, 0.6), w * 0.62) + limb(X, Y, a + r(0.8, 0.2), len * r(0.82, 0.6), w * 0.55);
  };
  // a fern's frond: a bowed stem, its leaflets shorter to the tip
  const frond = (x, y, dx, dy) => {
    const at = (t) => [x + dx * t, y - dy * (2 * t - 1.25 * t * t)]; let d = `M${x} ${y}`, leaves = '';
    for (let i = 1; i <= 22; i++) {
      const t = i / 22, [X, Y] = at(t), l = 62 * Math.sin(Math.PI * (0.12 + 0.88 * t)) + 4, s = Math.sign(dx);
      d += `L${n(X)} ${n(Y)}`; leaves += `M${n(X)} ${n(Y)}q${n(s * l * 0.5)} ${n(-l * 0.5)} ${n(s * l * 0.75)} ${n(-l)}M${n(X)} ${n(Y)}q${n(s * l * 0.5)} ${n(l * 0.25)} ${n(s * l * 0.6)} ${n(l * 0.85)}`;
    }
    return line(d, 5) + line(leaves, 5.5);
  };
  const trunk = (x, w, foot) => `<path class="full" d="M${n(x - w)} 0C${n(x - w * 0.7)} 380 ${n(x - w * 0.8)} ${foot - 170} ${n(x - w * 2.6)} ${foot}H${n(x + w * 2.6)}C${n(x + w * 0.8)} ${foot - 170} ${n(x + w * 0.6)} 380 ${n(x + w)} 0Z"/>`;
  const blade = (x, y, h, lean) => `M${n(x)} ${y}Q${n(x + lean * 0.2)} ${n(y - h * 0.6)} ${n(x + lean)} ${n(y - h)}`;
  const ground = (d) => `<path class="full" d="${d}V${H}H0Z"/>`;
  const { far, near, lit = '' } = {
    jungle: () => ({
      far: many(11, (i, t) => trunk(60 + t * 1480 + r(50, -50), r(20, 9), 770)) + ground('M0 740Q420 690 800 742T1600 730'),
      near: trunk(80, 74, 880) + trunk(1540, 92, 890) + ground('M0 850Q300 800 700 868T1600 836')
        + many(17, (i, t) => { const x = 20 + t * 1560 + r(30, -30), h = 210 + 260 * Math.abs(t - 0.5) * 2 * r(1, 0.4), s = r(16, -16); return line(`M${n(x)} 0Q${n(x + s)} ${n(h / 2)} ${n(x + s / 2)} ${n(h)}`, 2.5) + line(many(9, (j, u) => { const y = h * (0.25 + 0.75 * u), k = j % 2 ? 1 : -1; return `M${n(x + s * u * 0.7)} ${n(y)}q${k * 9} 2 ${k * 13} 17`; }), 5); })
        + frond(150, 900, 330, 205) + frond(110, 900, 150, 290) + frond(330, 905, 260, 110) + frond(1440, 900, -340, 190) + frond(1490, 900, -170, 300) + frond(1270, 905, -230, 95),
      lit: many(26, () => { const x = r(1600), y = r(850, 748); return `<circle cx="${n(x)}" cy="${n(y)}" r="${r(3, 1).toFixed(1)}"/>`; }),
    }),
    mire: () => {
      const trees = many(6, (i) => limb([170, 330, 560, 1130, 1310, 1490][i], 604, -1.57 + r(0.22, -0.22), [112, 70, 46, 54, 92, 122][i], [15, 9, 6, 7, 12, 16][i])) + '<path class="full" d="M0 604V584Q190 560 380 592T760 598Q1000 590 1180 586T1600 572V604Z"/>';
      const reeds = (x0, side) => many(34, (i, t) => { const x = x0 + side * (t * t * 430), h = (330 - 230 * t) * r(1.1, 0.6), lean = side * r(70, 10); return line(blade(x, 905, h, lean), 4) + (i % 4 === 0 ? line(`M${n(x + lean * 0.86)} ${n(905 - h * 0.93)}l${n(lean * 0.13)} ${n(-h * 0.14)}`, 13) : ''); });
      return { far: `${trees}<g class="mirrored">${trees}</g>`, near: reeds(-10, 1) + reeds(1610, -1), lit: many(12, (i) => `<ellipse cx="${n(800 + r(150, -150) * (1 + i * 0.12))}" cy="${n(622 + i * i * 1.9)}" rx="${n(r(130, 40))}" ry="1.3"/>`) };
    },
    shore: () => {
      // the salt's plates, seen across the flat: a jittered honeycomb laid down towards the horizon
      const spot = {}, at = (u, v) => (spot[`${u},${v}`] ||= (() => { const z = 0.75 + (v + r(0.22, -0.22)) * 0.36, x = (u + r(0.22, -0.22)) * 0.62; return [n(800 + x * 330 / z), n(590 + 250 / z)]; })());
      let plates = ''; for (let v = 0; v < 24; v++) for (let u = -26; u < 26; u++) { const a = at(u, v), odd = (u + v) & 1; plates += `M${a}L${at(u + 1, v)}`; if (odd) plates += `M${a}L${at(u, v + 1)}`; }
      const shard = (x, h, w, lean) => `<path class="full" d="M${n(x - w)} 606L${n(x + lean - w * 0.5)} ${n(606 - h * 0.86)}L${n(x + lean)} ${n(606 - h)}L${n(x + w + lean * 0.4)} ${n(606 - h * 0.6)}L${n(x + w)} 606Z"/>`;
      const rib = (x, h, s) => `<path class="full" d="M${x} 860C${n(x - s * h * 0.42)} ${n(860 - h * 0.45)} ${n(x - s * h * 0.2)} ${n(860 - h * 0.95)} ${n(x + s * h * 0.42)} ${n(860 - h)}C${n(x - s * h * 0.08)} ${n(860 - h * 0.86)} ${n(x - s * h * 0.26)} ${n(860 - h * 0.45)} ${n(x + s * h * 0.09)} 860Z"/>`;
      return { far: many(9, (i, t) => shard(90 + t * 300, r(150, 30) * (1.2 - t * 0.8), r(17, 7), r(26, -26))) + many(11, (i, t) => shard(1130 + t * 420, r(210, 40) * (0.3 + t * 0.8), r(20, 7), r(30, -30))) + '<path class="full" d="M0 612V598Q420 606 800 604T1600 594V612Z"/>',
        near: many(6, (i) => rib(1130 + i * 88, 215 + i * 46, 1)) + ground('M0 892Q500 872 980 868T1600 842'), lit: line(plates, 1.6) };
    },
    coast: () => ({
      far: [[205, 190, 58], [298, 104, 38], [92, 84, 44], [1372, 238, 72], [1470, 140, 44], [1560, 84, 52]].map(([x, h, w]) => `<path class="full" d="M${x - w * 1.25} 582L${n(x - w * 0.8)} ${n(582 - h * 0.55)}L${n(x - w * 0.74)} ${n(582 - h * 0.9)}Q${n(x - w * 0.2)} ${n(582 - h * 1.06)} ${n(x + w * 0.5)} ${582 - h}L${n(x + w * 0.72)} ${n(582 - h * 0.62)}L${n(x + w * 0.95)} ${n(582 - h * 0.4)}L${n(x + w * 1.4)} 582Z"/>`).join(''),
      near: ground('M0 806Q240 800 470 846T980 884T1600 838') + many(46, (i, t) => { const x = t * 430; return line(blade(x, 838, r(190, 60) * (1.1 - t * 0.7), r(90, 24)), 3.4); }) + many(22, (i, t) => line(blade(1600 - t * 230, 862, r(120, 40) * (1.1 - t * 0.6), -r(66, 14)), 3.4)),
      lit: many(30, (i) => { const y = 588 + i * i * 0.27, w = r(230, 40) * (0.4 + i * 0.045), x = 800 + r(1, -1) * (180 + i * 26); return line(`M${n(x - w)} ${n(y)}q${n(w * 0.5)} ${(-1 - i * 0.12).toFixed(1)} ${n(w)} 0t${n(w)} 0`, (0.8 + i * 0.05).toFixed(1)); }) + '<circle class="star" cx="1035" cy="250" r="3"/>',
    }),
  }[id]();
  return `<svg class="pc-land" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice"><g class="far">${far}</g><g class="lit">${lit}</g></svg><svg class="pc-land pc-near" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMax slice"><g class="near">${near}</g></svg>`;
}
// small lights rising, each on its own slow clock
const motes = () => Array.from({ length: 12 }, (_, i) => `<b style="left:${(i * 37 + 9) % 97}%;top:${46 + (i * 23) % 44}%;--s:${2 + i % 3}px;animation-delay:${-i * 1.7}s;animation-duration:${9 + i % 5 * 1.6}s"></b>`).join('');

const COLOURS = WORLDS.map(({ id }) => `#loading[data-place="${id}"] { ${['high', 'low', 'floor', 'far', 'near', 'glow', 'name'].map((k) => `--pc-${k}: var(--place-${id}-${k});`).join(' ')} }`).join('\n');
const CSS = `
${COLOURS}
#loading.place:not([hidden]) { --pc-serif: var(--worlds-serif, Palatino, Georgia, serif); --pc-up: .328; display: block; }   /* (--pc-up: how far up the drawing, ${W} by ${H} and always as wide or as tall as the screen, its horizon is) */
#loading[data-place="coast"] { --pc-up: .353; }
#loading .place-card { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; padding: 0; border: 0; overflow: hidden; background: none; color: var(--pc-name); font-family: var(--pc-serif); cursor: pointer; touch-action: manipulation; -webkit-tap-highlight-color: transparent; outline: none; }
#loading .place-card:disabled { cursor: default; }
#loading .pc-scene { position: absolute; inset: 0; container-type: size; animation: pc-fade 1.4s ease-out both; }
#loading .pc-scene > i { position: absolute; }
#loading .pc-scene > * { --pc-edge: calc(100% - var(--pc-up) * max(100cqh, 56.25cqw)); }
#loading .pc-sky { inset: 0; background: linear-gradient(180deg, var(--pc-high) 0%, var(--pc-low) var(--pc-edge), var(--pc-floor) calc(var(--pc-edge) + 3px), var(--pc-near) 100%); }
#loading[data-place="jungle"] .pc-sky { background: linear-gradient(180deg, var(--pc-high) 0%, var(--pc-low) 62%, var(--pc-near) 100%); }
#loading .pc-glow { inset: 0; opacity: .8; animation: pc-breathe 7s var(--ui-ease-float, ease-in-out) infinite; }
#loading[data-place="jungle"] .pc-glow { background: radial-gradient(38% 46% at 50% 78%, var(--pc-glow) 0%, transparent 100%); }
#loading[data-place="mire"] .pc-glow { background: radial-gradient(circle at 50% calc(var(--pc-edge) - 5vmin), var(--pc-glow) 0 4.6vmin, color-mix(in srgb, var(--pc-glow) 42%, transparent) 6.4vmin, transparent 48vmin); }
#loading[data-place="shore"] .pc-glow { background: radial-gradient(circle at 74% 21%, var(--pc-glow) 0 2.8vmin, color-mix(in srgb, var(--pc-glow) 26%, transparent) 4.2vmin, transparent 42vmin), linear-gradient(180deg, transparent calc(var(--pc-edge) - 18%), color-mix(in srgb, var(--pc-glow) 30%, transparent) var(--pc-edge), transparent calc(var(--pc-edge) + 3px)); }
#loading[data-place="coast"] .pc-glow { background: radial-gradient(62% 25% at 50% var(--pc-edge), var(--pc-glow) 0%, color-mix(in srgb, var(--pc-glow) 38%, transparent) 42%, transparent 100%); }
#loading .pc-land { position: absolute; inset: 0; width: 100%; height: 100%; fill: none; stroke-linecap: round; stroke-linejoin: round; }
#loading .pc-land .full { stroke: none; fill: currentColor; }
#loading .pc-land g { stroke: currentColor; }
#loading .pc-land .far { color: var(--pc-far); }
#loading .pc-land .near { color: var(--pc-near); }
#loading .pc-land .lit { color: var(--pc-glow); opacity: .42; }
#loading .pc-land .lit :is(circle, ellipse) { stroke: none; fill: currentColor; }
#loading[data-place="shore"] .pc-land .lit { opacity: .2; }
#loading .pc-land .mirrored { transform: translateY(1208px) scaleY(-1); opacity: .4; }
#loading .pc-mist { left: -30%; right: -30%; top: 48%; height: 34%; background: radial-gradient(50% 50% at 34% 50%, color-mix(in srgb, var(--pc-low) 60%, transparent), transparent), radial-gradient(40% 40% at 72% 58%, color-mix(in srgb, var(--pc-low) 50%, transparent), transparent); animation: pc-drift 26s var(--ui-ease-float, ease-in-out) infinite alternate; }
#loading .pc-low { top: 66%; opacity: .7; animation-duration: 34s; animation-direction: alternate-reverse; }
#loading .pc-scene b { position: absolute; width: var(--s); height: var(--s); border-radius: 50%; background: var(--pc-name); box-shadow: 0 0 calc(var(--s) * 3) var(--pc-glow); opacity: 0; animation: pc-rise 10s linear infinite; }
#loading .pc-dark { inset: 0; background: radial-gradient(34% 14% at 50% 81%, #0006, transparent), radial-gradient(75% 85% at 50% 50%, transparent 40%, #000a 100%), linear-gradient(0deg, #0009, transparent 26%); }
#loading .pc-words { position: absolute; inset: 0; display: block; text-align: center; }
#loading .pc-words > span { position: absolute; left: max(16px, env(safe-area-inset-left, 0px)); right: max(16px, env(safe-area-inset-right, 0px)); display: block; text-shadow: 0 0 .5em #000a, 0 0 1.6em #000; }
#loading .pc-game { top: 22%; font: italic 400 clamp(15px, 1.7vw, 24px)/1.2 var(--pc-serif); letter-spacing: .14em; opacity: .74; animation: pc-dim 1.6s ease-out .1s backwards; }
#loading .pc-name { top: calc(22% + clamp(26px, 3.4vw, 50px)); font: italic 400 clamp(38px, 7.6vw, 116px)/1.05 var(--pc-serif); letter-spacing: .02em; text-wrap: balance; animation: pc-wake 1.8s var(--ui-ease-settle, ease-out) .3s backwards; }
#loading .pc-hint { bottom: max(17%, 58px); min-height: 1.3em; font: italic 400 clamp(19px, 1.9vw, 27px)/1.3 var(--pc-serif); letter-spacing: .05em; animation: pc-breathe 3.6s var(--ui-ease-float, ease-in-out) infinite; }
#loading .place-card:focus-visible .pc-hint { text-shadow: 0 0 .5em #000a, 0 0 .9em var(--pc-glow); }
/* what the loading says, thin and quiet under it all; gone once the land is ready */
#loading.place > div { position: absolute; left: 0; right: 0; bottom: max(14px, env(safe-area-inset-bottom, 0px)); pointer-events: none; transition: opacity var(--ui-slow, .4s); }
#loading.place.ready > div { opacity: 0; }
#loading.place .bar { width: min(240px, 44vw); height: 1px; border: 0; border-radius: 0; box-shadow: none; background: color-mix(in srgb, var(--pc-name) 18%, transparent); }
#loading.place .bar i { background: var(--pc-name); }
#loading.place .bar::after { display: none; }
#loading.place p { margin: 7px 0 0; color: var(--pc-name); opacity: .62; font: italic 400 14px/1.3 var(--pc-serif); letter-spacing: .03em; text-shadow: 0 0 6px #000; }
#loading.place .turn b { font: italic 400 17px/1.3 var(--pc-serif); color: var(--pc-name); }
#loading.place .turn span { display: none; }
@keyframes pc-fade { from { opacity: 0; } }
@keyframes pc-dim { from { opacity: 0; } }
@keyframes pc-wake { from { opacity: 0; transform: translateY(.14em); } }
@keyframes pc-breathe { 0%, 100% { opacity: .68; } 50% { opacity: 1; } }
@keyframes pc-drift { from { transform: translateX(-7%); } to { transform: translateX(7%); } }
@keyframes pc-rise { 0% { opacity: 0; transform: translate(0, 24px); } 30% { opacity: .75; } 70% { opacity: .4; } 100% { opacity: 0; transform: translate(14px, -70px); } }
/* Reduce effects: it only fades */
#loading.still .pc-mist { animation: none; }
#loading.still .pc-scene b { animation-name: pc-glint; }
#loading.still .pc-name { animation-name: pc-dim; }
@keyframes pc-glint { 0%, 100% { opacity: 0; } 50% { opacity: .6; } }
`;

const world = pageWorld(), then = world && peekAction();
if (then?.continue && (carried() || then.fresh)) placeCard.open(world);   // on into an act (main.js `continuing`)
else box.classList.remove('place');
