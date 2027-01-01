// Full-screen choices and messages: level-up cards, treasure reveal, metamorphosis, run end.
import { wildBody } from './wild-bodies.js';
import { STAT_INFO, cardText, FOCUS_EVERY, isFocus, focused, focusTipDue, FOCUS_TIP } from './stats.js';
import { esc } from './leaderboard.js';
import { sfx } from './sfx.js';
import { art, icon, rewardFrame } from './icons.js';
import { Spin } from './spin-screen.js';
import { WildPick, PICK_CSS } from './wild-pick.js';
import { flipFromRects } from './ui-juice.js';

// How hard a pick card wears its rarity (treasure-pick-screen plan, step 2): the whole
// card washes and glows in the kit's rarity colour, harder the rarer it is — [inner glow %, background wash %].
// Cards that set neither (level-up cards) keep the original 18% glow and no wash.
const TIER_TINT = { Common: [18, 0], Rare: [26, 6], Epic: [36, 12], Legendary: [48, 20] };
const TIERS = Object.keys(TIER_TINT);
const calm = () => document.body.classList.contains('calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
// A number in card text, with its sign and unit: "+20%", "8 s", "22 cm", "×2"
const NUM = /(?<![\w.])[+×−]?\d+(?:[.,]\d+)*(?:\s?(?:%|cm|s|m)(?!\w))?/g;
// text made safe for HTML, with every number in a <b> (the kit shows it in mint)
const hi = (text) => { let out = '', at = 0; for (const m of String(text).matchAll(NUM)) { out += esc(text.slice(at, m.index)) + `<b>${esc(m[0])}</b>`; at = m.index + m[0].length; } return out + esc(text.slice(at)); };
// One pick card (the kit's .ui-card): its frame and label by rarity (the label says it, so colour is never
// the only sign), tint, wash, the Legendary sheen and its deal-in delay (ms). A pick that isn't a rarity (an
// Attack upgrade) wears mint. icon: artwork; badges: HTML for the top (count, New!, Focus x2); foot: HTML for the bottom; three of a
// kind made it a rarity better (the spin says so). Everything is centred: badges on top, foot (the Focus dots) at the bottom
const tierCard = ({ i, tier, icon: ic, frame = '', name, body, badges = '', foot = '', d, cls = '' }) => {
  const [tint, wash] = TIER_TINT[tier?.name] || [18, 0], rarity = TIERS.includes(tier?.name) ? tier.name.toLowerCase() : '';
  return `<button class="ui-card jf-card ui-enter${tier?.name === 'Legendary' ? ' jf-sheen' : ''}${cls}" data-i="${i}" data-rarity="${rarity}" style="--d:${calm() ? 0 : d}ms; --tint:${tint}%; --wash:${wash}%${rarity ? '' : '; --rarity:var(--ui-mint)'}">
    <span class="jf-card-glint" aria-hidden="true"></span><span class="jf-badges">${badges}</span><span class="ui-card-icon ic${frame}">${ic}</span>${tier ? `<span class="ui-card-rarity rar">${esc(tier.name)}</span>` : ''}<span class="ui-card-name">${name}</span>
    <span class="ui-card-body">${body}</span>${foot}</button>`;
};
// What a Treasure you already have does at its next level, beside what it does now (`was`): each number that changes is the old one
// struck out and the new one lit (`jf-gain`, which lands a beat after its card), and a number only the new level has is lit alone.
// A cost that grows (a minus, or a number before the words `cost` names) is not a gain: it lands in the warning colour instead.
// The two texts are matched word by word, any number matching any number, so a level that says more still pairs the right ones
const PARTS = new RegExp(`(?<=^|\\s)-\\d+%?|${NUM.source}|[^\\s\\d]+|\\s+|\\d`, 'g'), isNum = (w) => /\d/.test(w);
export const gains = (was, text, cost = null) => {
  const a = was.match(PARTS).filter((w) => w.trim()), b = text.match(PARTS), same = (x, y) => x === y || (isNum(x) && isNum(y));
  const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));   // the longest match of what is left of both
  for (let i = a.length; i-- > 0;) for (let j = b.length; j-- > 0;) L[i][j] = same(a[i], b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  let i = 0;
  const costs = (w, j) => w[0] === '-' || (!!cost && b.slice(j + 1).join('').trimStart().startsWith(cost));
  return b.map((w, j) => {
    while (i < a.length && !same(a[i], w) && L[i + 1][j] >= L[i][j + 1] && L[i + 1][j] === L[i][j]) i++;
    const old = i < a.length && same(a[i], w) ? a[i++] : null;
    return !isNum(w) ? esc(w) : old === w ? `<b>${esc(w)}</b>` : `<span class="jf-pair">${old ? `<s class="jf-was">${esc(old)}</s> ` : ''}<b class="jf-gain${costs(w, j) ? ' jf-cost' : ''}">${esc(w)}</b></span>`;
  }).join('');
};
// A Treasure's levels as gems: the ones you have lit, the one on offer (or just gained) waking, the rest empty
const gems = (at, top) => `<span class="jf-gems" role="img" aria-label="Level ${at} of ${top}">${Array.from({ length: top }, (_, k) => `<i class="${k < at - 1 ? 'on' : k === at - 1 ? 'on next' : ''}"></i>`).join('')}</span>`;
const levelName = (at, top) => `<span class="jf-lv">Level ${at}${at === top ? ' (max)' : ''}</span>`;
// The light in a card that levels a Treasure up: it wells up from the card's foot, with more sparks the nearer the level is to the top
const rise = (at, top) => `<span class="jf-rise" aria-hidden="true">${Array.from({ length: Math.round(4 + 6 * at / top) }, (_, k) => `<i style="--x:${(k * 61.8 + 9) % 92 + 4}%; --k:${k}"></i>`).join('')}</span>`;
const rewardArt = (t) => art(t.evolution ? 'evolutions' : t.upgrade ? 'upgrades' : 'treasures', t.id, t.icon);
// A treasure pick card's "Dodge 30% → 45%" lines (run.statChanges): the stats it changes, now and after
const changeLines = (list) => (list || []).map((c) => { const f = STAT_INFO[c.stat].fmt, show = (v) => (c.stat === 'bubbles' ? `${v}` : f(v)); return `<br><span class="jf-now">${art('stats', c.stat, STAT_INFO[c.stat].icon, true)} ${STAT_INFO[c.stat].name} ${show(c.from)} → <b>${show(c.to)}</b></span>`; }).join('');
const BEAT = 300;     // a level-up's beat (ms) before the first card is dealt (when no spin plays)
const COUNT = 0.7;    // an end screen's tally: seconds a number counts up
const DEAL_MAX = 360; // a deal or a cascade of rows is over inside this many ms (the skill's staggers stay under 400)
// A motion token from look.css (--ui-fast, --ui-stagger…) as a number of ms (read when a motion starts, never per frame)
export const tok = (name, fallback) => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || fallback;
export const stagger = () => tok('--ui-stagger', 60);
// When each card is dealt (ms), the rarest last: a rarer card waits longer, equals keep their order. `tiers` are tier names
export const dealDelays = (tiers, beat = 0) => {
  const s = stagger(), order = tiers.map((t, i) => [Math.max(0, TIERS.indexOf(t)), i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), at = [];
  order.forEach(([, i], rank) => { at[i] = beat + Math.min(rank * s, DEAL_MAX); });
  return at;
};

const CSS = `
/* New World rewards: where things stand (--pick-*: the first column, and the middle of what stands in it). How they look, and the land behind them: wild-pick.js. */
:root { --pick-w: min(31vw, 480px); --pick-in: env(safe-area-inset-left, 0px); --pick-x: calc(var(--pick-in) + var(--pick-w) / 2); --pick-y: 46vh; }
@media (min-height: 521px) and (orientation: landscape) { :root { --pick-w: min(36vw, 650px); --pick-in: max(0px, (100vw - 1760px) / 2); } }
@media (orientation: portrait) { :root { --pick-w: min(100vw, 52vh); --pick-x: 50vw; --pick-y: min(13.5vh, 170px); } }
.jf-modal:has(> :is(.wild-pod,.wild-level)) {
  grid-template-columns: var(--pick-w) minmax(0, 1fr);
  overflow: hidden;
  grid-template-rows: minmax(0, 1fr);
}
.jf-modal:has(> :is(.wild-pod,.wild-level))::before {
  content: ''; width: 100%; height: 100%; min-height: 0;
}
.jf-modal > :is(.wild-pod,.wild-level) { --accent: #9debe8; min-width: 0; max-height: 100%; overflow-x: hidden; overflow-y: auto; box-sizing: border-box; padding: 12px 0; }
.jf-modal > .wild-pod { --accent: #dfdcff; }
.jf-modal .wild-pod .jf-pick .ui-card-name { color: #e7f6ff; }
.jf-modal > :is(.wild-level,.wild-pod):is(.jf-spin,:has(.jf-pick)) h2 { font: italic 400 clamp(22px, 4.3vmin, 44px)/1.12 var(--worlds-serif, Georgia, serif); color: var(--wp-name); }
.jf-modal :is(.wild-level,.wild-pod) .sub { font-family: Georgia,serif; font-style: italic; color: #e1ece8; }
.jf-modal :is(.wild-level,.wild-pod) .ui-card {
  background: radial-gradient(ellipse at 50% 0%,color-mix(in srgb,var(--rarity) 14%,transparent),transparent 75%), linear-gradient(165deg,#10233bd9,#0a1026ed);
  border: 1px solid color-mix(in srgb,var(--rarity) 42%,#6489bf44); border-image: none; border-radius: 56px 56px 6px 6px;
  padding: 12px 8px; box-shadow: none; gap: 5px;
}
.jf-modal :is(.wild-level,.wild-pod) .ui-card:is(:focus-visible,.ui-aim,.jf-won) { border-color: var(--accent); box-shadow: inset 0 0 20px color-mix(in srgb,var(--accent) 20%,transparent); }
@media (hover: hover) {
  .jf-modal :is(.wild-level,.wild-pod) .ui-card:hover { border-color: var(--accent); }
}
.jf-modal :is(.wild-level,.wild-pod) .ui-card-name { font-family: Georgia, serif; font-weight: normal; line-height: 1.1; color: #fff1d4; overflow-wrap: anywhere; }
.jf-modal :is(.wild-level,.wild-pod) .ui-btn::before { display: none; }
.jf-modal :is(.wild-level,.wild-pod) .ui-btn { border: 1px solid color-mix(in srgb,var(--accent) 50%,transparent); border-image: none; background: #051514a8; color: var(--accent); border-radius: 6px; box-shadow: none; }
.jf-modal .wild-level .ui-card {
  flex: auto; min-height: 0; display: grid; grid-template-columns: auto 1fr auto;
  grid-template-areas: "icon rarity badge" "icon name dots" "icon body dots";
  text-align: left; gap: 2px 14px; padding: 10px 16px; border-radius: 4px;
  background: linear-gradient(100deg,#123639cc,#07191acc); border-color: #4e96955c; border-left: 2px solid var(--rarity);
}
.wild-level .ui-card-icon { grid-area: icon; }
.wild-level .ui-card-name { grid-area: name; }
.wild-level .ui-card-body { grid-area: body; }
.wild-level .ui-card-rarity { grid-area: rarity; }
.wild-level .jf-badges { grid-area: badge; min-height: 0; }
.wild-level .jf-dots { grid-area: dots; padding: 0; margin: 0; }
.wild-level .jf-dots i { transform: rotate(45deg); border-radius: 1px; }
.wild-level .jf-cat-slot { flex: 0 0 34px; }
.wild-level .jf-cat-slot span { font-size: 24px; bottom: 2px; }
.wild-level .jf-cat-slot i { bottom: 5px; }
.wild-pod .jf-badges { order: 1; min-height: 0; }   /* under the name, over what it does */
.wild-pod .ui-card-body { order: 2; }
.wild-pod .jf-badges:empty { display: none; }
/* The reels and the choices stand in the same places, so nothing moves far as one becomes the other: a level-up's rows are its cards
   (--row, --icon, --glyph, --name), a pod's reels stand over theirs, and the Luck row and the line under it give way to the buttons. */
.jf-modal > :is(.wild-pod,.wild-level):is(.jf-spin,:has(.jf-pick)) { --row: clamp(54px,16.4vh,72px); --icon: 54px; --glyph: 44px; --name: var(--ui-size-title-s, 18px); --row-pad: 22px; width: 97%; }
.jf-modal > .wild-level:is(.jf-spin,:has(.jf-pick)) { max-width: 610px; }
.jf-modal > .wild-level.wild-level:is(:has(.ui-card:nth-child(4)),:has(.sp-reel:nth-child(4))) { --row: clamp(50px,13.7vh,58px); --icon: 44px; --glyph: 34px; }
.jf-modal :is(.wild-level,.wild-pod) :is(.sp-sign p,.sub) { margin: 4px 0 6px; min-height: 0; font: italic var(--ui-size-body)/1.2 Georgia,serif; }
.jf-modal :is(.wild-level,.wild-pod) :is(.jf-pick,.sp-reels) { padding: 4px; gap: clamp(6px,1.2vmin,14px); }
.jf-modal .wild-level :is(.jf-pick,.sp-reels) { flex-direction: column; padding-left: clamp(24px,3vw,46px); padding-right: 14px; }
.jf-modal .wild-level .jf-pick .ui-card { min-height: var(--row); }
.jf-modal .wild-level .ui-card-icon { width: var(--icon); height: var(--icon); font-size: var(--glyph); }
.jf-modal .wild-level .ui-card-name { font-size: var(--name); }
.jf-modal .wild-level .btns { min-height: 62px; margin-top: 0; align-items: center; }
.jf-modal .jf-spin:is(.wild-pod,.wild-level) { display: block; }
.jf-modal .jf-spin:is(.wild-pod,.wild-level) :is(.sp-sign,.sp-cab,.sp-luck) { border: 0; background: none; box-shadow: none; padding: 0; }
.jf-modal .jf-spin:is(.wild-pod,.wild-level) :is(.sp-lever,.sp-bulbs,.bub,.clover,.sp-payline,.bar) { display: none; }
.jf-modal .jf-spin:is(.wild-pod,.wild-level) .sp-cab { width: 100%; flex-direction: column-reverse; gap: 0; }
.jf-modal .jf-spin:is(.wild-pod,.wild-level) .sp-reels { align-self: stretch; justify-content: center; }
.jf-modal .jf-spin:is(.wild-pod,.wild-level) .sp-luck { flex: none; align-self: center; flex-direction: row; align-items: center; gap: 18px; min-height: 40px; }
.jf-modal .jf-spin:is(.wild-pod,.wild-level) .sp-luck .num { font-size: 18px; }
.jf-modal .jf-spin:is(.wild-pod,.wild-level) .sp-odds { grid-auto-flow: column; gap: 14px; margin: 0; }
.jf-modal .jf-spin:is(.wild-pod,.wild-level) .sp-odd { justify-content: center; }
.jf-modal .jf-spin:is(.wild-pod,.wild-level) .sp-foot { height: 22px; min-height: 0; }
.jf-modal .jf-spin.wild-level { --cell: var(--row); }
.jf-modal .jf-spin.wild-level .sp-reel { flex: none; width: 100%; height: var(--row); box-sizing: border-box; }
.jf-modal .jf-spin.wild-level .sp-strip { top: calc(-1 * var(--row) - 1px); }
.jf-modal .jf-spin.wild-level .sp-cell { padding: 0; }
.jf-modal .jf-spin.wild-level .sp-cell > div { grid-template-columns: auto minmax(0,1fr); justify-items: start; padding: 0 var(--row-pad); opacity: 1; transform: none; }
.jf-modal .jf-spin.wild-level .sp-cell .ic { width: var(--icon); text-align: center; font-size: var(--glyph); }
.jf-modal .jf-spin.wild-level .sp-cell .nm { font: 400 var(--name)/1.1 Georgia,serif; color: #fff1d4; }
.jf-modal .jf-spin.wild-level .sp-cell .nm b { font-weight: inherit; }
.jf-modal .jf-spin.wild-level .fast .sp-cell .ic { grid-row: span 2; transform: none; opacity: .9; }
.jf-modal .jf-spin.wild-level .fast .sp-cell .r { display: block; opacity: .5; }
.jf-modal .jf-spin.wild-level .fast .sp-cell .nm { display: -webkit-box; opacity: .5; }
.jf-modal .jf-spin.wild-level .sp-cell .up { top: 50%; right: 16px; }
.jf-modal .jf-spin.wild-pod { --cell: min(10.5vw,19vh,140px); }
.jf-modal .wild-pod .sp-reel { flex: 0 1 330px; width: auto; border-radius: 0; box-shadow: none; clip-path: inset(0 calc(50% - var(--cell) * .56) round var(--cell)); }
.jf-modal .jf-spin.wild-pod .sp-strip { top: 0; }
.jf-modal .jf-spin.wild-pod .sp-cell { display: grid; justify-items: center; }
.jf-modal .jf-spin.wild-pod .sp-cell > div { width: calc(var(--cell) - 6px); display: flex; justify-content: center; border: 1px solid var(--c); border-radius: 50%; }
.jf-modal .jf-spin.wild-pod .fast .sp-cell :is(div,.ic) { transform: none; opacity: .92; }
.jf-modal .jf-spin.wild-pod .sp-cell:not(.win) > div { box-shadow: none; }
.jf-modal .jf-spin.wild-pod .sp-cell .ic { font-size: calc(var(--cell) * .58); }
.jf-modal .jf-spin.wild-pod .sp-cell :is(.nm,.r,.up) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.jf-modal .jf-spin.wild-pod .sp-reel.landed .sp-cell.win > div { box-shadow: inset 0 0 14px var(--c); }
.jf-modal .jf-spin.wild-pod .sp-reel.up .sp-cell.win > div { border-color: var(--ui-gold); box-shadow: inset 0 0 0 2px var(--ui-gold),inset 0 0 18px var(--ui-gold); }
.jf-modal .jf-spin.wild-pod .sp-reel.landed .sp-cell.win .ic { opacity: 1; }
.jf-modal .jf-spin.wild-pod .rolling .ic { opacity: .55; }
@media (min-height: 521px) and (orientation: landscape) {
  .jf-modal:has(> :is(.wild-pod,.wild-level)) { padding-inline: var(--pick-in); }
  .jf-modal > div:is(.wild-level,.wild-pod):is(.jf-spin,:has(.jf-pick)) { --row: clamp(104px,12vh,134px); --icon: 68px; --glyph: 54px; --name: clamp(20px,1.55vw,30px); width: calc(100% - 2 * var(--ui-space-5)); }
  .jf-modal > div.wild-pod:is(.jf-spin,:has(.jf-pick)) { max-width: 1110px; }
  .jf-modal > div.wild-level:is(.jf-spin,:has(.jf-pick)) { max-width: min(860px,56vw); }
  .jf-modal > div.wild-level.wild-level:is(:has(.ui-card:nth-child(4)),:has(.sp-reel:nth-child(4))) { --row: clamp(84px,12vh,134px); }
  .jf-modal :is(.wild-level,.wild-pod) :is(.sp-sign p,.sub) { margin: var(--ui-space-2) 0 12px; font-size: clamp(17px,1.2vw,22px); }
  .jf-modal :is(.wild-level,.wild-pod) :is(.jf-pick,.sp-reels) { padding: 18px clamp(20px,2vw,38px); }
  .jf-modal .wild-level :is(.jf-pick,.sp-reels) { padding-left: clamp(24px,3vw,46px); }
  .jf-modal .wild-pod .ui-card-name { font-size: var(--name); }
  @media (hover: hover) and (prefers-reduced-motion: no-preference) {
    body:not(.calm) .jf-modal .wild-level .ui-card:is(:hover,.ui-aim) { transform: translateY(-3px) scale(1.022); }
  }
  .jf-modal .wild-pod .ui-card { flex-basis: 330px; min-height: min(39vh,420px); padding: 24px 14px; gap: 9px; }
  .jf-modal .wild-pod .ui-card-icon { width: 84px; height: 84px; font-size: 68px; }
  .jf-modal .wild-level .ui-card { padding: clamp(8px,1.6vh,26px) 22px; }
  .jf-modal :is(.wild-level,.wild-pod) .ui-card-body { font-size: max(var(--ui-size-body),17px); }
}
@keyframes podRise { from { translate: 0 10px; opacity: 0; } }
@media (prefers-reduced-motion: no-preference) {
  body:not(.calm) .wild-pod .sp-reel { animation: podRise var(--ui-slow) var(--ui-ease-settle) backwards; }
}
@media (max-height: 520px) {
  .jf-modal .wild-level .ui-card { padding: 2px 10px 2px 22px; gap: 0 10px; }
  .jf-modal .wild-pod .ui-card { padding: 8px 6px; gap: 3px; border-radius: 34px 34px 5px 5px; }
  .jf-modal .wild-level .ui-card-body { line-height: 1.1; }
}
@media (orientation: portrait) {
  .jf-modal:has(> :is(.wild-pod,.wild-level)) { grid-template-columns: 100%; grid-template-rows: min(27vh,340px) minmax(0,1fr); }
  .jf-modal > div:is(.wild-level,.wild-pod):is(.jf-spin,:has(.jf-pick)) { --row: clamp(72px,10vh,110px); width: 98%; }
  .jf-modal .wild-pod .jf-pick { flex-wrap: wrap; }
  .jf-modal .wild-pod .ui-card { flex-basis: 30%; padding: 12px 6px; }
  .jf-modal .wild-pod .jf-pick:has(> :nth-child(4)) .ui-card { flex-basis: 45%; }
  .jf-modal .jf-spin.wild-pod { --cell: min(23vw,13vh,120px); }
}
.jf-modal { position: fixed; inset: 0; display: grid; place-items: center; box-sizing: border-box; background: var(--ui-scrim); z-index: 30;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  font-family: var(--ui-font-text); color: var(--ui-ink); text-align: center; animation: jfIn var(--ui-fast) var(--ui-ease-settle); }
.jf-modal[hidden] { display: none; }
@keyframes jfIn { from { opacity: 0; } }
.jf-modal h2 { margin: 0; font: 600 var(--ui-size-title)/1.1 var(--ui-font-display); text-shadow: 0 2px 10px var(--ui-shade); text-wrap: balance; }
.jf-modal .sub { margin: var(--ui-space-2) 0 var(--ui-space-5); color: var(--ui-ink-dim); font-size: var(--ui-size-body); }
.jf-modal small { font-size: var(--ui-size-label); }
.jf-hint { position: relative; max-width: min(420px, calc(100vw - 32px)); margin: var(--ui-space-1) auto var(--ui-space-4); padding: var(--ui-space-3) var(--ui-space-4); border-radius: var(--ui-radius-m); text-align: left; font-size: var(--ui-size-body); line-height: 1.35;
  background: var(--ui-panel-raised); border: 1px solid var(--ui-line); }
/* one card for every pick (the kit's .ui-card): its rarity frame, label and tint come from data-rarity */
.jf-skip { margin: var(--ui-space-4) 0 0; text-align: center; }
.jf-cards { display: flex; gap: var(--ui-space-4); justify-content: center; align-items: stretch; padding: 0 var(--ui-space-4); }
.jf-cards .ui-card {
  flex: 0 1 280px; min-width: 0; align-content: start; padding-top: var(--ui-space-4); text-align: left; overflow: hidden;
  background:
    url("./assets/ui/caustic-wash.webp") 0 0 / 220px repeat,
    radial-gradient(120% 70% at 50% 0%, color-mix(in srgb, var(--rarity) 28%, transparent), transparent 65%),
    linear-gradient(168deg, color-mix(in srgb, var(--rarity) var(--wash, 0%), var(--ui-panel-raised)), color-mix(in srgb, var(--rarity) var(--wash, 0%), var(--ui-deep))) var(--ui-deep);
  box-shadow: inset 0 1px 0 var(--ui-glass-spec), 0 12px 28px var(--ui-shade), inset 0 0 42px color-mix(in srgb, var(--rarity) var(--tint, 18%), transparent), 0 0 24px -8px var(--rarity);
}
/* Balatro-style compositor-only specular glint layer tracked by ui-juice.js (transform + opacity only) */
.jf-card-glint {
  position: absolute; left: -35%; top: -45%; width: 70%; height: 190%; pointer-events: none; opacity: 0;
  background: linear-gradient(90deg, transparent, #ffffff44 45%, color-mix(in srgb, var(--rarity) 35%, #ffffff40) 58%, transparent);
  transform: translate3d(var(--glint-x, 0px), var(--glint-y, 0px), 0) rotate(22deg);
  transition: opacity var(--ui-fast) ease;
}
/* Sibling staging & 3D specular glass tilt while deliberating (desktop hover + keyboard focus) */
@media (hover: hover) {
  .jf-pick:has(.ui-card:is(:hover, .ui-aim)) .ui-card:not(:hover, .ui-aim) { transform: scale(.975); opacity: .76; }
  .jf-cards .ui-card:is(:hover, .ui-aim) {
    z-index: 2;
    transform: perspective(900px) translateY(-8px) scale(1.035) rotateX(var(--card-rx, 0deg)) rotateY(var(--card-ry, 0deg));
    box-shadow: inset 0 1px 0 var(--ui-glass-spec), 0 18px 36px var(--ui-shade), inset 0 0 48px color-mix(in srgb, var(--rarity) var(--tint, 18%), transparent), 0 0 36px -2px var(--rarity);
  }
  .jf-cards .ui-card:is(:hover, .ui-aim) .jf-card-glint { opacity: .72; }
  .jf-cards .ui-card:is(:hover, .ui-aim) .ui-card-icon { transform: translateY(-3px) scale(1.12); }
}
.jf-pick:has(.ui-card:focus-visible) .ui-card:not(:focus-visible) { transform: scale(.975); opacity: .76; }
.jf-cards .ui-card:focus-visible .jf-card-glint { opacity: .65; }
.jf-cards .ui-card-icon { width: 54px; height: 54px; font-size: 44px; }
.jf-cards .ui-card b { white-space: nowrap; }   /* "10 s" stays on one line */
.jf-cards .ui-card-name b { color: var(--ui-mint); font-weight: inherit; }
.jf-cards .ui-card-body { color: var(--ui-ink); }
.jf-card.ui-enter { animation-fill-mode: backwards; animation-delay: var(--d, 0ms); }
.jf-sheen { overflow: hidden; }
/* the Legendary sheen: a pre-painted strip slid across the card (transform only) */
.jf-sheen::before { content: ''; position: absolute; top: 0; bottom: 0; left: 0; width: 60%; pointer-events: none; animation: jfSheen 3.6s var(--ui-ease-float) infinite;
  background: linear-gradient(115deg, transparent 20%, color-mix(in srgb, var(--rarity) 28%, #ffffff22) 50%, transparent 80%); transform: translateX(-110%); }
@keyframes jfSheen { 0% { transform: translateX(-110%); } 42%, 100% { transform: translateX(230%); } }
/* count / New! in the card's top corner, and the number key that picks it */
.jf-now { display: inline-block; margin-top: var(--ui-space-1); font: 600 var(--ui-size-label)/1.3 var(--ui-font-text); font-variant-numeric: tabular-nums; color: var(--ui-ink); }
.jf-badges { display: flex; gap: var(--ui-space-1); align-items: center; justify-content: center; }
.jf-badges { min-height: 20px; }   /* an empty badge row still holds its place, so every card's icon sits at the same height */

.jf-dots { display: flex; gap: 5px; justify-content: center; margin-top: auto; padding-top: var(--ui-space-2); }
.jf-dots i { width: 9px; height: 9px; border-radius: 50%; border: 1px solid var(--ui-mint); box-sizing: border-box; opacity: .55; }
.jf-dots i.on { background: radial-gradient(circle at 35% 30%, #ffffff, var(--ui-mint) 65%); box-shadow: 0 0 8px var(--ui-mint); opacity: 1; }
.jf-was { opacity: .55; margin-right: 4px; }
/* Black Cat (card-choices -1): the third card's place stays empty; the first time, a black cat walks across it (transform only).
   Reduce effects: it fades in and out where it stands */
.jf-cat-slot { flex: 0 1 280px; min-width: 0; position: relative; overflow: hidden; border: 2px dashed color-mix(in srgb, var(--ui-ink-dim) 40%, transparent); border-radius: var(--ui-radius-m); opacity: .6; }
.jf-cat-slot span, .jf-cat-slot i { position: absolute; left: 0; right: 0; bottom: var(--ui-space-3); text-align: center; font-style: normal; line-height: 1; }
.jf-cat-slot span { font-size: 40px; filter: drop-shadow(0 0 6px #ffe27a99); opacity: 0; }
.jf-cat-slot i { font-size: 18px; opacity: .35; filter: grayscale(1); }
.jf-cat-slot.walk span { animation: jfCatWalk 2.2s var(--ui-ease-float, ease-in-out) var(--ui-mid) both; }
@keyframes jfCatWalk {
  0% { opacity: 1; transform: translateX(-100%) scaleX(-1); }
  20% { transform: translate(-60%, -4px) scaleX(-1); } 30% { transform: translate(-40%, 0) scaleX(-1); }
  42%, 58% { transform: translate(0, 0) scaleX(-1); }   /* it stops in the middle and looks at you */
  70% { transform: translate(40%, -4px) scaleX(-1); } 80% { transform: translate(60%, 0) scaleX(-1); }
  99% { opacity: 1; } 100% { opacity: 0; transform: translateX(100%) scaleX(-1); }
}
/* the new world's Omen Moth flies across instead, its wings beating (the picture is narrower and wider again) */
.jf-cat-slot.moth.walk span { animation-name: jfMothFly; }
@keyframes jfMothFly {
  0% { opacity: 0; transform: translate(-55%, 0); }
  10% { opacity: 1; transform: translate(-40%, -4px) scaleX(.45); }
  20% { transform: translate(-30%, -1px); }
  30% { transform: translate(-16%, -4px) scaleX(.45); }
  38%, 58% { transform: translate(0, -2px); }
  48% { transform: translate(0, -4px) scaleX(.65); }
  68% { transform: translate(14%, -4px) scaleX(.45); }
  78% { transform: translate(28%, -1px); }
  90% { opacity: 1; transform: translate(40%, -4px) scaleX(.45); }
  100% { opacity: 0; transform: translate(55%, 0); }
}
body.calm .jf-cat-slot.walk span { animation: jfCatFade 1.6s ease var(--ui-mid) both; transform: none; }
@media (prefers-reduced-motion: reduce) { .jf-cat-slot.walk span { animation: jfCatFade 1.6s ease var(--ui-mid) both; transform: none; } }
@keyframes jfCatFade { 0%, 100% { opacity: 0; } 25%, 75% { opacity: 1; } }
.jf-focus-tag { padding: 2px 8px; border-radius: var(--ui-radius-pill); color: var(--ui-ink); font: 700 var(--ui-size-label)/1.3 var(--ui-font-text);
  background: linear-gradient(90deg, #ff8fa8 0%, #ffd27a 25%, #a3f5d5 50%, #8fc8ff 75%, #d3a3ff 100%); color: #14101f; opacity: .95; }
/* Focus card: a rainbow border whose gradient keeps turning (an animated angle, one small card); Reduce effects leaves it still */
@property --focus-a { syntax: '<angle>'; inherits: true; initial-value: 0deg; }
.jf-cards:has(.jf-focus) { animation: jfFocusTurn 4s linear infinite; }   /* the angle lives on the row, so the card's own deal-in animation is left alone */
.jf-cards .ui-card.jf-focus { border: 3px solid transparent; border-image: none;
  background: url("./assets/ui/caustic-wash.webp") 0 0 / 220px repeat padding-box,
    linear-gradient(168deg, color-mix(in srgb, var(--rarity) var(--wash, 0%), var(--ui-panel-raised)), color-mix(in srgb, var(--rarity) var(--wash, 0%), var(--ui-deep))) padding-box,
    conic-gradient(from var(--focus-a), #ff8fa8, #ffd27a, #a3f5d5, #8fc8ff, #d3a3ff, #ff8fa8) border-box; }
@keyframes jfFocusTurn { to { --focus-a: 360deg; } }
body.calm .jf-cards:has(.jf-focus) { animation: none; }
@media (prefers-reduced-motion: reduce) { .jf-cards:has(.jf-focus) { animation: none; } }
/* a pick card reads as one centred column: badges, icon, rarity, name, numbers, then the Focus dots */
.jf-cards .ui-card { display: flex; flex-direction: column; align-items: center; justify-content: flex-start; text-align: center; gap: var(--ui-space-1); }
.jf-cards .ui-card-body { margin-top: 0; }
.jf-modal > div:has(> .jf-pick) { width: calc(100% - 2 * var(--ui-space-5)); max-width: calc(3 * 280px * var(--pick-scale, 1) + 4 * var(--ui-space-4)); }   /* a pick fills the screen's width (the cards flex down to fit), not just its words */
/* a phone held sideways: the pick takes the room it has (look.css --pick-scale / --pick-text-scale; desktop leaves both at 1) */
.jf-pick .ui-card-icon { width: calc(54px * var(--pick-scale, 1)); height: calc(54px * var(--pick-scale, 1)); font-size: calc(44px * var(--pick-scale, 1)); }
.jf-pick .ui-card-rarity { font-size: calc(var(--ui-size-label) * var(--pick-text-scale, 1)); }
.jf-pick .ui-card-name { font-size: calc(var(--ui-size-heading) * var(--pick-scale, 1)); }
.jf-pick .ui-card-body, .jf-pick .jf-now { font-size: calc(var(--ui-size-body) * var(--pick-text-scale, 1)); }
.jf-pick .jf-dots i { width: calc(9px * var(--pick-scale, 1)); height: calc(9px * var(--pick-scale, 1)); }
.jf-pick .ui-card { min-height: var(--pick-card-min, 0px); }
.jf-modal:has(.jf-pick) h2 { font-size: calc(var(--ui-size-title) * var(--pick-text-scale, 1)); }
.jf-modal:has(.jf-pick) .sub { margin-bottom: var(--pick-gap, var(--ui-space-5)); }
.jf-modal:has(.jf-pick) .btns .ui-btn, .jf-modal:has(.jf-pick) .jf-skip .ui-btn { min-height: calc(var(--ui-target) * var(--pick-text-scale, 1)); font-size: calc(var(--ui-size-body) * var(--pick-text-scale, 1)); }
.jf-card .jf-new { padding: 2px 8px; border-radius: var(--ui-radius-pill); background: var(--ui-gold); color: var(--ui-gold-ink); font: 700 var(--ui-size-label)/1.3 var(--ui-font-text); }
.jf-pick .jf-card::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; opacity: 0; }
/* the picked card swells while a glow layer (its rarity, pre-painted) fades in and out; the others drop away under a dark ember tint.
   Only transform and opacity move: no filter or shadow is animated (they repaint every frame on a phone) */
.jf-pick .jf-card.jf-won { animation: jfWon var(--ui-slow) var(--ui-ease-arrive); }
.jf-pick .jf-card.jf-won::after { box-shadow: inset 0 0 60px color-mix(in srgb, var(--rarity) 45%, transparent); animation: jfGlow var(--ui-slow) var(--ui-ease-settle); }
@keyframes jfWon { 40% { transform: scale(1.06); } }
@keyframes jfGlow { 40% { opacity: 1; } }
.jf-pick .jf-card.jf-burn { animation: jfBurn var(--ui-fast) var(--ui-ease-leave) forwards; pointer-events: none; }
.jf-pick .jf-card.jf-burn::after { background: color-mix(in srgb, var(--ui-boss) 30%, var(--ui-deep)); animation: jfBurnTint var(--ui-fast) var(--ui-ease-leave) forwards; }
@keyframes jfBurn { to { opacity: 0; transform: translateY(12px) scale(.97); } }
@keyframes jfBurnTint { to { opacity: .75; } }
/* a Treasure you have, offered again at its next level (choose: was): light wells up from the card's foot and sparks rise through it
   (more of both the nearer the top level), its gems say how far it has come, and the numbers that get better are gold beside the old.
   (A stat's own before and after line would say the same again, so these cards leave it out.)
   The light lies over the card's own back and under its words. Only transform and opacity move */
.jf-gems { display: inline-flex; gap: 3px; vertical-align: middle; }
.jf-gems i { position: relative; width: 13px; height: 16px; clip-path: polygon(50% 0, 100% 36%, 50% 100%, 0 36%); background: color-mix(in srgb, var(--ui-gold) 30%, var(--ui-deep)); }
.jf-gems i.on { background: linear-gradient(115deg, #fff6d6 0 28%, var(--ui-gold) 29% 62%, var(--ui-gold-deep) 63%); }
.jf-up .jf-gems i.next::after { content: ''; position: absolute; inset: 0; background: #fffbe9; opacity: 0; animation: jfGem 1.8s ease-in-out infinite; }
@keyframes jfGem { 0%, 100% { opacity: 0; } 50% { opacity: .85; } }
.jf-lv { color: var(--ui-gold); font: 700 calc(var(--ui-size-label) * var(--pick-text-scale, 1))/1.3 var(--ui-font-text); white-space: nowrap; }
.jf-cards .jf-gain { display: inline-block; color: var(--ui-gold); animation: jfGain var(--ui-slow) var(--ui-ease-arrive) calc(var(--d, 0ms) + var(--treasure-up-wait, 420ms)) backwards; }
@keyframes jfGain { from { opacity: 0; transform: translateY(70%) scale(.6); } 55% { opacity: 1; transform: scale(1.25); } }
.jf-cards .jf-gain.jf-cost { color: var(--ui-boss); }
.jf-pair { white-space: nowrap; }
.jf-pair .jf-was { margin: 0; opacity: .75; }
.jf-cards .jf-up .ui-card-body { text-shadow: 0 1px 3px var(--ui-shade), 0 0 5px var(--ui-shade); }
.jf-cards .jf-up { isolation: isolate; }
.jf-modal .jf-up .ui-card-icon { box-shadow: 0 0 0 2px var(--ui-gold), 0 0 20px 3px color-mix(in srgb, var(--ui-gold) 65%, transparent); }
.jf-modal .wild-pod .jf-up .ui-card-icon::after { background: radial-gradient(circle, color-mix(in srgb, var(--ui-gold) 80%, transparent), transparent 66%); opacity: 1; }
.jf-rise { position: absolute; z-index: -1; inset: 0; overflow: hidden; border-radius: inherit; pointer-events: none; }
.jf-rise::before { content: ''; position: absolute; inset: 0; background: radial-gradient(46% 20% at 50% 102%, #fff3c4cc, transparent), radial-gradient(95% 62% at 50% 104%, color-mix(in srgb, var(--treasure-up-light, #ff9d2e) 62%, transparent), transparent); opacity: .7; animation: jfWell 3.2s ease-in-out infinite; }
.jf-top .jf-rise::before { background: radial-gradient(60% 20% at 50% 103%, #fff3c4cc, transparent), radial-gradient(115% 92% at 50% 104%, color-mix(in srgb, var(--treasure-up-light, #ff9d2e) 72%, transparent), transparent); }
@keyframes jfWell { 0%, 100% { opacity: .5; } 50% { opacity: .95; } }
.jf-rise i { position: absolute; left: var(--x); top: 100%; height: 100%; width: 7px; margin-left: -3px; opacity: 0; animation: jfSpark calc(2.6s + var(--k) * .17s) linear calc(var(--k) * -.83s) infinite; }
.jf-rise i::before { content: ''; display: block; height: 7px; border-radius: 50%; background: radial-gradient(circle, #fff8dc 0 22%, var(--ui-gold) 40%, transparent 72%); }
@keyframes jfSpark { 0% { transform: none; opacity: 0; } 15% { opacity: .95; } 60% { opacity: .6; } 100% { transform: translateY(-92%) scale(.5); opacity: 0; } }
/* taken: the light fills the card, its new gem catches, and the icon charges in a ring before it flies (flyIcon) */
.jf-pick .jf-up.jf-won::after { box-shadow: inset 0 0 70px color-mix(in srgb, var(--ui-gold) 65%, transparent); }
.jf-pick .jf-up.jf-won .jf-rise::before { animation: jfSurge var(--ui-slow) var(--ui-ease-settle) both; transform-origin: 50% 100%; }
@keyframes jfSurge { from { transform: none; } to { transform: scale(1.3, 1.6); opacity: 1; } }
.jf-won.jf-up .jf-gems .next, .jf-pop.jf-up .jf-gems .next { animation: jfGain var(--ui-slow) var(--ui-ease-arrive) .2s backwards; }
.jf-charge { position: absolute; inset: -45%; border-radius: 50%; border: 3px solid var(--ui-gold); box-sizing: border-box; background: radial-gradient(circle, color-mix(in srgb, var(--ui-gold) 55%, transparent), transparent 66%); z-index: -1; animation: jfCharge var(--treasure-up-charge, 200ms) ease-in backwards, jfChargeOut var(--ui-mid) ease-out var(--treasure-up-charge, 200ms) forwards; }
@keyframes jfCharge { from { transform: scale(1.9); opacity: 0; } }
@keyframes jfChargeOut { to { transform: scale(1.5); opacity: 0; } }
body.calm :is(.jf-gain, .jf-gems .next), body.calm .jf-rise::before, body.calm .jf-gems .next::after { animation: none !important; }   /* (an :is() takes no ::before) */
body.calm .jf-rise i { display: none; }
@media (prefers-reduced-motion: reduce) {
  .jf-gain, .jf-gems .next, .jf-rise::before, .jf-gems .next::after { animation: none !important; }
  .jf-rise i { display: none; }
}
/* the picked icon, flying to its slot in the HUD (flyIcon): a new Treasure's own slot waits empty until it lands */
.jf-flyer { position: fixed; left: 0; top: 0; z-index: 40; display: grid; place-items: center; pointer-events: none; will-change: transform; }
#hud .items span.pop.jf-landing { opacity: 0; }
.jf-btn-in { animation: jfRow var(--ui-mid) var(--ui-ease-arrive) both; }
/* reduced motion (the device setting, or Reduce effects): the deal-in and the title only fade (the kit's
   .ui-enter / .ui-pop), the sheen and the won / burn outro stand still (the pick closes at once) */
body.calm .jf-sheen::before, body.calm .jf-pick .jf-card.jf-burn, body.calm .jf-pick .jf-card.jf-won, body.calm .jf-pick .jf-card::after { animation: none; }
body.calm .jf-btn-in { animation-name: ui-fade-in; }
body.calm .jf-card-glint { display: none; }
body.calm :is(.jf-pick:has(.ui-card:is(:hover, .ui-aim)) .ui-card:not(:hover, .ui-aim), .jf-pick:has(.ui-card:focus-visible) .ui-card:not(:focus-visible), .jf-cards .ui-card:is(:hover, .ui-aim)) { transform: none; }
@media (prefers-reduced-motion: reduce) {
  .jf-sheen::before, .jf-pick .jf-card.jf-burn, .jf-pick .jf-card.jf-won, .jf-pick .jf-card::after { animation: none; }
  .jf-btn-in { animation-name: ui-fade-in; }
  .jf-card-glint { display: none; }
  .jf-pick:has(.ui-card:is(:hover, .ui-aim)) .ui-card:not(:hover, .ui-aim), .jf-pick:has(.ui-card:focus-visible) .ui-card:not(:focus-visible), .jf-cards .ui-card:is(:hover, .ui-aim) { transform: none; }
}
/* the end screens tally (tick): rows arrive one by one and numbers count up. The real number stays
   in the page (only hidden while it counts), so what the screen says is always the final one */
.jf-tally .jf-stats > * { animation: jfRow var(--ui-mid) var(--ui-ease-settle) backwards; animation-delay: var(--d, 0ms); }
.jf-tally.jf-done .jf-stats > * { animation: none; }
@keyframes jfRow { from { opacity: 0; transform: translateY(6px); } }
.jf-count.run { position: relative; -webkit-text-fill-color: transparent; }
.jf-count.run::after { content: attr(data-shown); position: absolute; right: 0; top: 0; white-space: nowrap; -webkit-text-fill-color: currentColor; }
.jf-best.on { display: inline-block; animation: jfBest var(--ui-slow) var(--ui-ease-arrive); }
@keyframes jfBest { from { transform: scale(2.4) rotate(-8deg); opacity: 0; } }
/* a golden award earned (award): your jelly wearing it, on turning gold rays, before the score */
.jf-award { position: fixed; inset: 0; z-index: 32; display: grid; place-items: center; box-sizing: border-box;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  background: radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--ui-gold) 22%, var(--ui-deep)), var(--ui-deep) 62%);
  font-family: var(--ui-font-text); color: var(--ui-ink); text-align: center; animation: jfIn var(--ui-mid) var(--ui-ease-settle); }
.jf-award > div { display: grid; justify-items: center; gap: var(--ui-space-2); padding: var(--ui-space-4); }
.jf-award .eyebrow { margin: 0; font: 700 var(--ui-size-label)/1.3 var(--ui-font-text); letter-spacing: .16em; text-transform: uppercase; color: var(--ui-gold); }
.jf-award h2 { margin: 0; font: 600 var(--ui-size-title)/1.1 var(--ui-font-display); text-shadow: 0 3px 14px var(--ui-shade); }
.jf-award .for { margin: 0; color: var(--ui-ink-dim); font-size: var(--ui-size-body); }
.jf-award .face { position: relative; width: 190px; height: 190px; display: grid; place-items: center; margin: 6px 0 8px; }
.jf-award .face::before { content: ''; position: absolute; inset: -40px; border-radius: 50%; animation: jfRays 12s linear 2;   /* two slow turns, then still */
  background: repeating-conic-gradient(color-mix(in srgb, var(--ui-gold) 33%, transparent) 0 10deg, transparent 10deg 30deg); -webkit-mask: radial-gradient(circle, #000 30%, transparent 70%); mask: radial-gradient(circle, #000 30%, transparent 70%); }
/* a foil glint sweeping round the award's disc: a turning circle stays inside its own edge, so the rays behind aren't clipped */
.jf-award .face::after { content: ''; position: absolute; inset: 20px; border-radius: 50%; pointer-events: none; background: linear-gradient(115deg, transparent 16%, var(--ui-award-foil) 26%, transparent 36%); opacity: 0; animation: jfFoil var(--ui-frame-sheen-time) var(--ui-slow) ease-in-out 2; }
@keyframes jfFoil { 15% { opacity: 1; } 70% { opacity: 1; } 100% { transform: rotate(1turn); opacity: 0; } }
.jf-award.jelly .face::after { content: none; }
body.calm .jf-award .face::after { animation: none; opacity: 0; }
@media (prefers-reduced-motion: reduce) { .jf-award .face::after { animation: none; opacity: 0; } }
.jf-award .face img { position: relative; width: 150px; height: 150px; border-radius: 50%; box-shadow: 0 0 0 3px var(--ui-gold), 0 0 40px color-mix(in srgb, var(--ui-gold) 55%, transparent); animation: jfRise var(--ui-slow) var(--ui-ease-arrive) var(--ui-fast) backwards; }
@keyframes jfRays { to { transform: rotate(1turn); } }
@keyframes jfRise { from { transform: translateY(30px) scale(.6); opacity: 0; } }
/* a new jelly (award with jelly): a black "?" card turns edge-on and the jelly rises in its colour (transform and opacity only; Reduce effects shows the jelly at once) */
.jf-award.jelly { background: radial-gradient(circle at 50% 42%, color-mix(in srgb, var(--mark) 22%, var(--ui-deep)), var(--ui-deep) 62%); }
.jf-award.jelly .eyebrow { color: var(--mark); }
.jf-award.jelly .face::before { background: repeating-conic-gradient(color-mix(in srgb, var(--mark) 33%, transparent) 0 10deg, transparent 10deg 30deg); }
.jf-award.jelly .face img { box-shadow: 0 0 0 3px var(--mark), 0 0 40px color-mix(in srgb, var(--mark) 55%, transparent); animation-delay: calc(var(--ui-mid) * 2); }
.jf-award .face .q { position: absolute; z-index: 1; width: 150px; height: 150px; border-radius: 50%; display: grid; place-items: center; background: #050709; color: var(--mark); font: 800 84px/1 var(--ui-font-display);
  box-shadow: 0 0 0 3px var(--mark), 0 0 40px color-mix(in srgb, var(--mark) 55%, transparent); animation: jfFlip var(--ui-mid) var(--ui-ease-settle) var(--ui-mid) forwards; }
@keyframes jfFlip { to { transform: scaleX(0); opacity: 0; } }
body.calm .jf-award .face .q { display: none; }
@media (prefers-reduced-motion: reduce) { .jf-award .face .q { display: none; } }
.jf-award .btns { display: flex; gap: var(--ui-space-3); flex-wrap: wrap; justify-content: center; margin-top: var(--ui-space-3); }
/* the title pops in, the award fades in and the face rises; with reduced motion nothing moves */
body.calm .jf-tally .jf-stats > *, body.calm .jf-best.on, body.calm .jf-award, body.calm .jf-award .face::before, body.calm .jf-award .face img { animation: none; }
@media (prefers-reduced-motion: reduce) { .jf-tally .jf-stats > *, .jf-best.on, .jf-award, .jf-award .face::before, .jf-award .face img { animation: none; } }
/* panels: the end screens and the leaderboard (message), the Treasure book and the Achievements list */
.jf-panel { width: min(560px, 94vw); max-height: 100%; overflow-y: auto; }
.jf-panel > .ui-header { justify-content: center; }
.jf-panel > .ui-header > :first-child { text-align: center; }
.jf-panel .sub { margin: 0 0 var(--ui-space-3); }
/* the Treasure book and the Achievements list: one panel (.jf-sheet) whose header and footer stay put and whose middle scrolls */
.jf-book { width: min(900px, 100%); max-height: 92dvh; overflow-y: auto; box-sizing: border-box; }
.jf-sheet { display: flex; flex-direction: column; overflow: hidden; padding-bottom: 0; }
.jf-sheet .jf-head .ui-header { margin: 0; }
.jf-sheet .jf-head .ui-header > :first-child { display: flex; align-items: center; gap: var(--ui-space-2); text-align: left; }
.jf-sheet .jf-head .sub { margin: 0 0 var(--ui-space-2); font-size: var(--ui-size-label); color: var(--ui-ink-dim); text-align: left; }
.jf-sheet .jf-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: var(--ui-space-1) 0; }
.jf-sheet .jf-info { margin: 0 0 var(--ui-space-2); padding: var(--ui-space-2) var(--ui-space-3); background: var(--ui-deep); border-radius: var(--ui-radius-s); font-size: var(--ui-size-label); line-height: 1.4; color: var(--ui-ink-dim); text-align: left; }
.jf-modal .jf-sheet .btns { flex: none; margin: var(--ui-space-3) calc(-1 * var(--ui-space-4)) 0; max-width: none; padding: var(--ui-space-3); background: var(--ui-panel-raised); border-top: 1px solid var(--ui-line); }
.jf-sheet .btns .ui-btn { font-size: var(--ui-size-body); }
.jf-sheet .btns .ui-btn:disabled { opacity: 1; color: var(--ui-ink-dim); background: var(--ui-shade); cursor: default; }   /* Share with nothing to share: dim, still readable (4.5:1) */
.jf-tabs { flex: none; align-self: flex-start; max-width: 100%; overflow-x: auto; margin: 0 0 var(--ui-space-2); }
.jf-tabs > button { flex: none; padding: 0 var(--ui-space-3); }
.jf-sheet h3 { margin: var(--ui-space-3) 0 var(--ui-space-2); font: 500 var(--ui-size-heading)/1.2 var(--ui-font-display); text-align: left; }
.jf-sheet h3:first-child { margin-top: 0; }
.jf-sheet h3 small { color: var(--ui-ink-dim); font-weight: 600; }
.jf-book .say { flex: none; margin: var(--ui-space-2) 0 var(--ui-space-3); padding: var(--ui-space-2) var(--ui-space-3); min-height: 2.6em; box-sizing: border-box; font-size: var(--ui-size-label); line-height: 1.35; background: var(--ui-deep); border-radius: var(--ui-radius-s); text-align: left; }
.jf-book-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(92px, 1fr)); gap: var(--ui-space-2); }
.jf-book-grid .ui-tile { width: 100%; min-width: 0; min-height: 72px; align-content: start; padding: var(--ui-space-2) var(--ui-space-1); text-align: center; background: color-mix(in srgb, var(--c, var(--ui-line)) 12%, var(--ui-panel-raised)); border: 2px solid var(--c, var(--ui-line)); }
.jf-book-grid .ui-tile .ic { font-size: 26px; line-height: 1.1; }
.jf-book-grid .ui-tile:disabled { cursor: default; border-color: var(--ui-line); background: var(--ui-shade); color: var(--ui-ink-dim); }
.jf-book-grid .ui-tile:disabled .ui-icon { color: var(--ui-ink-dim); opacity: .45; }   /* not found yet: a dim silhouette of its section's icon, and where to find it */
.jf-book .jf-found { font-size: var(--ui-size-label); font-weight: 600; color: var(--ui-ink-dim); margin-left: var(--ui-space-2); }
.jf-book-grid .ui-tile.tint:disabled { border-color: color-mix(in srgb, var(--c) 55%, var(--ui-line)); background: color-mix(in srgb, var(--c) 8%, var(--ui-shade)); font-size: var(--ui-size-label); }
.jf-book-grid .ui-tile.tint:disabled .ui-icon { color: var(--c); opacity: .5; }
.jf-book-grid .ui-tile.locked { border-style: dashed; color: var(--ui-ink-dim); }
.jf-book-grid .ui-tile.locked .ic { color: var(--c); font-weight: 800; }   /* a locked jelly type: a "?" in its colour */
.jf-stats .jf-depth { display: inline-flex; align-items: center; gap: 3px; margin-right: 6px; font-size: .62em; color: var(--ui-ink-dim); vertical-align: middle; }
.jf-stats .jf-depth .de-tri { width: 1.5em; height: 1.5em; }
/* Trophies' Tridents (tridents): one deep-water card per jelly type, its three Tridents (outline until earned) and its best Depth */
.jf-tridents .tri-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr)); gap: var(--ui-space-2); text-align: left; }
.jf-tridents article.ui-panel { padding: var(--ui-space-3); border-radius: var(--ui-radius-m); box-shadow: inset 0 1px 0 #ffffff1a; border-color: #b4ecff2e;
  background: linear-gradient(180deg, color-mix(in srgb, var(--depth-mid) 70%, transparent), color-mix(in srgb, var(--depth-abyss) 80%, transparent)); }
.jf-tridents article.open { border-color: color-mix(in srgb, var(--accent) 55%, transparent); }
.jf-tridents article h3 { display: flex; align-items: center; gap: var(--ui-space-2); margin: 0 0 var(--ui-space-2); font-size: var(--ui-size-body); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.jf-tridents .tri-ico { flex: none; width: 1.6em; height: 1.6em; display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--accent) 22%, transparent); font: 700 .95em/1 var(--ui-font-display); color: var(--accent); }
.jf-tridents article.locked { opacity: .7; }
.jf-tridents article.locked .tri-ico { background: #050709; }
.jf-tridents .tri-row { display: flex; gap: var(--ui-space-2); margin-bottom: var(--ui-space-1); }
.jf-tridents .tri-row .de-tri { width: 30px; height: 30px; }
.jf-tridents .tri-row .de-tri:not(.de-tri--won) { opacity: .4; }
/* Ticket stubs: a plain keepsake slot per jelly type, torn-ticket edge; a Gold Stub in gold */
.jf-stubs .stub-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(190px, 100%), 1fr)); gap: var(--ui-space-2); text-align: left; }
.jf-stubs article.ui-panel { padding: var(--ui-space-3); border-radius: var(--ui-radius-m); box-shadow: none; border: 1px dashed #b4ecff2e; }
.jf-stubs article.won { border-style: solid; border-color: color-mix(in srgb, var(--accent) 55%, transparent); }
.jf-stubs article.gold { border-color: var(--ui-gold); background: color-mix(in srgb, var(--ui-gold) 10%, transparent); }
.jf-stubs article h3 { display: flex; align-items: center; gap: var(--ui-space-2); margin: 0 0 var(--ui-space-1); font-size: var(--ui-size-body); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.jf-stubs .stub-ico { flex: none; width: 1.6em; height: 1.6em; display: grid; place-items: center; border-radius: 50%; background: color-mix(in srgb, var(--accent) 22%, transparent); font: 700 .95em/1 var(--ui-font-display); color: var(--accent); }
.jf-stubs article p { margin: 0; font-size: var(--ui-size-label); line-height: 1.45; color: var(--ui-ink-dim); }
.jf-stubs article.gold small { color: var(--ui-gold); font-weight: 700; }
.jf-tridents article p { font-size: var(--ui-size-label); line-height: 1.4; margin: 0; color: var(--ui-ink-dim); }
.jf-tridents article p b { color: var(--ui-ink); }
.jf-achievements .challenges { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr)); gap: var(--ui-space-2); text-align: left; }
.jf-achievements article.ui-panel { padding: var(--ui-space-3); border-radius: var(--ui-radius-m); background: var(--ui-glass); box-shadow: none; }
.jf-achievements article.earned { border-color: var(--ui-mint); background: color-mix(in srgb, var(--ui-mint) 8%, transparent); }
.jf-achievements article h3 { display: flex; align-items: center; gap: var(--ui-space-2); margin: 0 0 var(--ui-space-1); font-size: var(--ui-size-body); }
.jf-achievements article h3 .ui-icon { color: var(--ui-mint); }
.jf-achievements article h3 .jf-dot { width: .9em; height: .9em; flex: none; box-sizing: border-box; border: 2px solid var(--ui-ink-dim); border-radius: 50%; margin: 0 .17em; }
.jf-achievements article p { font-size: var(--ui-size-label); line-height: 1.4; margin: 0 0 var(--ui-space-1); color: var(--ui-ink-dim); }
.jf-achievements article small { display: block; color: var(--ui-mint); line-height: 1.4; }
.jf-share-note { flex-basis: 100%; margin: 0; font-size: var(--ui-size-label); color: var(--ui-ink-dim); text-align: center; }
.jf-modal .btns { margin-top: var(--ui-space-5); display: flex; flex-wrap: wrap; gap: var(--ui-space-3); justify-content: center; max-width: min(760px, 94vw); margin-left: auto; margin-right: auto; }
.jf-modal .btns .ui-btn--primary { font-size: var(--ui-size-heading); }
.jf-modal .btns .jf-key { color: var(--ui-ink-dim); font-size: var(--ui-size-label); }
.jf-stats { margin: var(--ui-space-1) auto 0; display: grid; align-items: center; grid-template-columns: auto auto; gap: var(--ui-space-1) var(--ui-space-5); text-align: left; font-size: var(--ui-size-body); }
.jf-stats > span { color: var(--ui-ink-dim); }
.jf-stats b { text-align: right; font-variant-numeric: tabular-nums; }
.jf-stats small { font-weight: 600; color: var(--ui-ink-dim); }
.jf-stats .jf-lockq { display: inline-block; width: 56px; height: 56px; line-height: 56px; margin-right: var(--ui-space-3); border-radius: 50%; text-align: center; vertical-align: middle; font-weight: 700; font-size: 30px; background: var(--ui-shade); box-shadow: 0 0 0 2px currentColor; }
.jf-stats .jf-unlock { width: 56px; height: 56px; border-radius: 50%; vertical-align: middle; margin-right: var(--ui-space-3); box-shadow: 0 0 0 2px var(--ui-gold), 0 4px 14px var(--ui-shade); }
/* the leaderboard: big rows, each player's own jelly by their name */
.jf-empty { margin: var(--ui-space-2) 0 var(--ui-space-1); color: var(--ui-ink-dim); }
.jf-empty .ui-icon { width: 44px; height: 44px; opacity: .6; }
.jf-board { width: min(760px, 94vw); max-height: 100dvh; overflow-y: auto; padding: var(--ui-space-4); box-sizing: border-box; }
.jf-board .jf-stats { font-size: 22px; gap: 10px 36px; width: 100%; grid-template-columns: minmax(0, 1fr) auto; }
.jf-board .jf-stats > span { display: flex; align-items: center; gap: var(--ui-space-3); min-width: 0; color: var(--ui-ink); }
.jf-board .jf-stats > b { align-self: center; font-size: 24px; }
.jf-board .jf-rank { font-style: normal; min-width: 1.6em; }
.jf-board .jf-rank[data-place] { font-weight: 700; color: var(--ui-gold); }
.jf-board .jf-rank[data-place="2"] { color: var(--ui-silver); }
.jf-board .jf-rank[data-place="3"] { color: var(--ui-bronze); }
.jf-board .jf-jelly { width: var(--board-jelly-size, 80px); height: var(--board-jelly-size, 80px); border-radius: 50%; box-shadow: 0 0 0 2px var(--ui-line), 0 4px 14px var(--ui-shade); flex: none; }
.jf-board .jf-who { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 14em; }
.jf-board .jf-who .jf-sub { display: block; font-weight: 500; color: var(--ui-ink-dim); overflow: hidden; text-overflow: ellipsis; }
.jf-board .jf-who .jf-world { color: var(--board-world-apartment, #ffd9a0); white-space: normal; }   /* never cut short: it wraps */
.jf-board .jf-who .jf-world[data-world="light"] { color: var(--board-world-light, #8ff0dc); }
.jf-board .jf-gap { color: var(--ui-ink-dim); letter-spacing: .3em; padding-left: .6em; }
.jf-board-tabs { flex: none; display: flex; max-width: 100%; overflow-x: auto; margin: 0 auto var(--ui-space-2); scrollbar-width: none; justify-content: flex-start; }
.jf-board-tabs::-webkit-scrollbar { display: none; }
.jf-board-tabs > button { flex: none; padding: 0 var(--ui-space-3); font-size: var(--ui-size-body); }
.jf-board .jf-season { margin-left: var(--ui-space-2); vertical-align: middle; }
.jf-board.jf-tabbed { width: min(980px, 94vw); display: flex; flex-direction: column; overflow: hidden; }
.jf-board.jf-tabbed .jf-board-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; }
.jf-board.jf-tabbed .btns { flex: none; }
.jf-board .jf-sec { font: 700 var(--ui-size-label)/1.3 var(--ui-font-text); letter-spacing: .16em; text-transform: uppercase; color: var(--ui-gold); }
.jf-board-body.jf-fade { animation: ui-fade-in var(--ui-mid) var(--ui-ease-settle) both; }
.jf-champs .jf-type-ic, .jf-past .jf-type-ic { font-style: normal; font-size: 1.3em; flex: none; width: 1.4em; text-align: center; }
.jf-champs .jf-jelly, .jf-past .jf-jelly { width: var(--board-champion-jelly-size, 56px); height: var(--board-champion-jelly-size, 56px); }
.jf-champs .jf-nobody, .jf-champs .jf-none { color: var(--ui-ink-dim); }
@media (min-width: 640px) { .jf-champs .jf-stats { grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr) auto; column-gap: var(--ui-space-4); } }
@media (min-width: 701px) and (min-height: 521px) { .jf-champs .jf-stats { font-size: 19px; column-gap: var(--ui-space-3); } .jf-champs .jf-stats > b { font-size: 20px; } }   /* two columns on a desktop: room for a type, how it ended and its world */
.jf-score { font-size: 1.5em; color: var(--ui-gold); }
.jf-name { box-sizing: border-box; min-height: var(--ui-target); font: 600 16px var(--ui-font-text); width: 11em; max-width: 100%; padding: 6px 10px; border-radius: var(--ui-radius-s); border: 1px solid var(--ui-line); background: var(--ui-glass); color: var(--ui-ink); text-align: right; }
.jf-name::placeholder { color: var(--ui-ink-dim); }
/* the end screens' beta bubble (a corner button), and the feedback box it opens (run.showFeedback) */
.jf-modal .jf-beta { position: fixed; top: max(12px, env(safe-area-inset-top)); left: max(12px, env(safe-area-inset-left)); z-index: 1; box-sizing: border-box; min-height: var(--ui-target); max-width: min(250px, 44vw);
  font: 600 var(--ui-size-label)/1.3 var(--ui-font-text); text-align: left; color: var(--ui-ink); cursor: pointer; padding: var(--ui-space-2) var(--ui-space-3); border-radius: var(--ui-radius-m) var(--ui-radius-m) var(--ui-radius-m) 4px;
  background: var(--ui-panel); border: 1px solid var(--ui-epic); box-shadow: 0 6px 18px var(--ui-shade); }
@media (max-height: 500px) { .jf-modal .jf-beta { top: max(8px, env(safe-area-inset-top)); left: max(8px, env(safe-area-inset-left)); max-width: 200px; } }
@media (hover: hover) { .jf-modal .jf-beta:hover { border-color: var(--ui-ink); } }
.jf-modal .jf-beta:focus-visible { outline: 2px solid var(--ui-mint); outline-offset: 2px; }
.jf-feedback { display: block; box-sizing: border-box; width: min(460px, calc(100vw - 32px)); margin: var(--ui-space-3) auto 0; padding: 10px var(--ui-space-3); resize: vertical;
  font: 16px/1.4 var(--ui-font-text); border-radius: var(--ui-radius-s); border: 1px solid var(--ui-line); background: var(--ui-glass); color: var(--ui-ink); }
.jf-feedback::placeholder { color: var(--ui-ink-dim); }
.jf-feedback:focus, .jf-name:focus { outline: 2px solid var(--ui-gold); outline-offset: 1px; }
/* a notice never shows behind a pick or a dialog (the pick just taken, on its way out, is neither) */
body:has(.jf-modal:not([hidden])):not(:has(.jf-won, .jf-burn)) :is(.jf-pop, #hud .toast) { visibility: hidden; }
/* the Treasure you just took, as a toast (the kit's .ui-toast, kept apart from the HUD's) */
.jf-pop { position: fixed; left: 50%; top: 16%; translate: -50% 0; z-index: 25; border-color: var(--ui-gold); border-radius: var(--ui-radius-m); padding: var(--ui-space-3) var(--ui-space-4); gap: var(--ui-space-3); pointer-events: none; max-width: 90vw; }
.jf-pop[hidden] { display: none; }
.jf-pop .ic { font-size: 38px; line-height: 1; }
.jf-pop b { display: block; font: 500 var(--ui-size-heading)/1.2 var(--ui-font-display); }
.jf-pop .jf-lvline { display: flex; align-items: center; gap: 6px; }
.jf-pop span:not(.ic, .jf-lv) { color: var(--ui-ink-dim); font-size: var(--ui-size-body); }
.jf-pop .jf-twin { display: block; color: var(--ui-gold); font-weight: 600; }   /* Twin Cherries: one more copy */
.jf-evolution-heading p { margin: 0; font: 700 var(--ui-size-label)/1.3 var(--ui-font-text); letter-spacing: .16em; text-transform: uppercase; color: var(--ui-gold); }
/* a phone held sideways (iPhone Safari leaves ~340 px): title, tabs and Close share one row so the grid gets the height */
@media (max-height: 520px) {
  .jf-book.jf-sheet { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; grid-template-rows: auto minmax(0, 1fr) auto; column-gap: var(--ui-space-3); padding: var(--ui-space-2) var(--ui-space-3); }
  .jf-book .jf-head, .jf-book .jf-head .ui-header { display: contents; }
  .jf-book .jf-head h2 { grid-column: 1; align-self: center; }
  .jf-book .jf-x { grid-column: 3; grid-row: 1; }
  .jf-book .jf-tabs { grid-column: 2; grid-row: 1; justify-self: end; align-self: center; margin: 0; }
  .jf-book .jf-scroll { grid-column: 1 / -1; grid-row: 2; }
  .jf-book .say { grid-column: 1 / -1; grid-row: 3; margin: var(--ui-space-1) 0 var(--ui-space-2); }
  .jf-book-grid .ui-tile { min-height: 64px; }
  /* Achievements has more than the Treasure book: its count line and Share/Back footer take their own rows, so nothing lands on the cards */
  .jf-achievements { grid-template-rows: auto minmax(0, 1fr) auto auto auto; }
  .jf-achievements [data-info] { grid-column: 2; grid-row: 1; justify-self: end; }
  .jf-achievements .jf-head .sub { grid-column: 1 / -1; grid-row: 3; margin: var(--ui-space-1) 0 0; }
  .jf-achievements .jf-info { grid-column: 1 / -1; grid-row: 4; margin: var(--ui-space-1) 0 0; }
  .jf-modal .jf-achievements .btns { grid-column: 1 / -1; grid-row: 5; margin: var(--ui-space-2) calc(-1 * var(--ui-space-3)) 0; padding: var(--ui-space-2) var(--ui-space-3); gap: var(--ui-space-2) var(--ui-space-3); }
}
@media (max-height: 520px), (max-width: 700px) {
  .jf-modal > div { max-height: 100%; overflow-y: auto; padding: 10px 0; box-sizing: border-box; }
  .jf-modal > .jf-panel { padding: var(--ui-space-4); }
  .jf-modal .sub { margin: 2px 0 10px; }
  .jf-cards { gap: var(--ui-space-2); flex-wrap: nowrap; padding: 0 var(--ui-space-2); }
  .jf-cards .ui-card { padding: var(--ui-space-3); }
  .jf-cards .ui-card-icon { width: calc(44px * var(--pick-scale, 1)); height: calc(44px * var(--pick-scale, 1)); font-size: calc(37px * var(--pick-scale, 1)); }
  .jf-modal .btns { margin-top: 10px; }
  .jf-modal .btns .jf-key { display: none; }
  .jf-stats .jf-unlock { width: 40px; height: 40px; }
  .jf-stats .jf-lockq { width: 40px; height: 40px; line-height: 40px; font-size: 22px; }
  .jf-board .jf-stats { font-size: 16px; gap: 6px 20px; }
  .jf-board .jf-stats > b { font-size: 17px; }
  .jf-board .jf-jelly { width: var(--board-jelly-size-phone, 56px); height: var(--board-jelly-size-phone, 56px); }
  .jf-champs .jf-jelly, .jf-past .jf-jelly { width: var(--board-champion-jelly-size-phone, 44px); height: var(--board-champion-jelly-size-phone, 44px); }
  .jf-champs .jf-stats { gap: 4px 12px; }
  .jf-board.jf-tabbed { padding: var(--ui-space-3) var(--ui-space-4); }
  .jf-board.jf-tabbed .ui-header { margin-bottom: var(--ui-space-1); }
  .jf-board.jf-tabbed .btns { margin-top: var(--ui-space-2); }
  .jf-board.jf-tabbed .jf-board-body .sub { margin: 0 0 var(--ui-space-1); }
  .jf-pop { top: 12%; padding: var(--ui-space-2) var(--ui-space-3); }
  .jf-award .face { width: 120px; height: 120px; margin: 2px 0 4px; }
  .jf-award .face img, .jf-award .face .q { width: 100px; height: 100px; }
  .jf-award .face::after { inset: 10px; }
  .jf-award .face .q { font-size: 56px; }
  .jf-pop .ic { font-size: 28px; }
}
`;

// the Treasure book's unfound tiles: a dim icon for the section, and where its things turn up
const WHERE = { Treasures: ['star', 'Find in a run'], Elites: ['shield', 'Beat an Elite'], Bosses: ['trophy', 'Beat a Boss'], Upgrades: ['medal', 'After a Boss'] };
// a title without the emoji run.js still puts in front of it (the screens draw an icon of their own)
const bare = (t) => t.replace(/^[\p{Extended_Pictographic}\uFE0F\s]+/u, '');

export class UI {
  constructor(parent) {
    const style = document.createElement('style');
    style.textContent = CSS + (wildBody() ? PICK_CSS : '');
    parent.appendChild(style);
    this.modal = document.createElement('div');
    this.modal.className = 'jf-modal';
    this.modal.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse' || this.spinning || this._arm > 0) return;
      const b = e.target.closest('button');
      if (b && !b.disabled && !b.contains(e.relatedTarget)) sfx.uiHover();
    });
    this.modal.hidden = true;
    // A second thumb gets pointer events but no click while the joystick thumb stays down.
    this.modal.addEventListener('pointerup', (e) => {
      if (e.pointerType === 'touch' && !e.isPrimary && this.picking) { if (this.spinning) this.spinning.tap(); else if (!(this._arm > 0)) this.modal.onclick?.(e); }
    });
    // while the reward spin plays, a tap or click anywhere lands the reels (or skips to the cards) and nothing else
    // (and for a moment after it hands over, so a late tap meant to skip doesn't pick a card)
    this.modal.addEventListener('click', (e) => { if (this.spinning || this._arm > 0) { e.stopImmediatePropagation(); this.spinning?.tap(); } }, true);
    this.spinOn = true;    // the reward spin plays before level-up and chest cards (off in stories unless fresh({ spin: true }))
    this._spin = null;
    this._arm = 0;         // seconds the fresh cards ignore taps after a spin hands over
    parent.appendChild(this.modal);
    this.scene = wildBody() ? new WildPick(this.modal) : null;   // the land behind the new world's picks
    if (this.scene) setTimeout(WildPick.ready, 4000);   // (after the start, which has enough to fetch)
    this.pop = document.createElement('div');
    this.pop.className = 'ui-toast jf-pop';
    this.pop.hidden = true;
    parent.appendChild(this.pop);
    this.keyHandler = null;
    this._gen = 0;         // bumped on every modal render/close, so a pick outro never hides a newer modal
    this._outro = 0;       // seconds of pick outro left (counted down by tick, on the game's clock)
    this._outroGen = 0;
    this._awardShown = 0;
    addEventListener('keydown', (e) => {
      // an award's reveal takes Enter, Space and Escape first: Continue
      if (this.awardEl && ['Enter', 'Space', 'Escape'].includes(e.code)) { e.preventDefault(); this.awardEl.querySelector('[data-next]').click(); return; }
      // the spin takes Space (lands the reels, then skips to the cards); number keys and R wait for the cards
      if (!this.modal.hidden && this.spinning) { if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) this.spinning.tap(); } return; }
      if (!this.modal.hidden && this.keyHandler) this.keyHandler(e);
    });
  }

  get open() { return !this.modal.hidden; }
  get picking() { return this.open && (!!this.spinning || !!this.modal.querySelector('.jf-pick')); }
  // the reward spin playing now, if a newer screen hasn't replaced it
  get spinning() { if (this._spin && this._spinGen !== this._gen) this.dropSpin(); return this._spin; }
  // a spin closed or replaced before it handed over: its ticking stops with it
  dropSpin() { if (this._spin) sfx.spinTick([]); this._spin = null; }
  get closing() { return this._outro > 0 && this._outroGen === this._gen; }

  close() {
    this._outro = 0;
    this._tally = null;
    this.dropSpin();
    this._arm = 0;
    this.award([]);
    this._gen++;
    this.modal.hidden = true;
    this.modal.innerHTML = '';
    this.scene?.close();
    this.keyHandler = null;
    this.modal.classList.remove('jf-evolution');
  }

  evolution(evo, skip) {
    this.close();
    this.modal.classList.add('jf-evolution');
    this.modal.innerHTML = `<div class="jf-evolution-heading"><p>Metamorphosis</p><h2>${esc(evo.name)}</h2></div><div class="jf-evolution-footer"><p>${esc(evo.text)}</p><button type="button" class="ui-btn">Skip animation</button></div>`;
    this.modal.hidden = false;
    const button = this.modal.querySelector('button');
    this.modal.onclick = e => { if (e.target.closest('button')) skip(); };
    this.keyHandler = e => { if (['Escape', 'Enter', 'Space'].includes(e.code)) { e.preventDefault(); skip(); } };
    button.focus({ preventScroll: true });
    return this._gen;
  }

  // cards: from rollCards(); stats: current stats; onPick(card); onReroll() -> new cards or null
  // to: where the won card's icon flies (the HUD's level badge, a DOMRect). The cards deal in after a
  // beat (run.levelUp's ding) and leave like a treasure pick's (outro).
  // spin: { first, rollOne, odds, luck } (run.levelUp): the reward spin plays before the cards (first:
  // not for cards a reload owes) and again on a reroll, the cards dealt the moment it hands over
  // cat: { walk } when card-choices took a card away (Black Cat): an empty slot holds the third card's place, and the
  // first time a black cat walks across it (walk), with a meow
  levelUp(level, cards, stats, rerolls, onPick, onReroll, to = null, spin = null, picks = {}, cat = null) {
    const gen = ++this._gen;
    this.dropSpin();
    this._arm = 0;
    let out = false, walk = !!cat?.walk;   // the cat walks the first time the cards show, not again on a reroll
    const focusTip = focusTipDue(Object.fromEntries(cards.map((c) => [c.stat, picks[c.stat] || 0])));   // once ever, kept through a reroll
    const render = (beat, fromRects = null) => {
      const at = dealDelays(cards.map((c) => c.rarity?.name), beat);
      this.dealSound(at, cards.map((c) => c.rarity?.name));   // (what reads the page's styles goes before what changes them: one layout)
      this.modal.innerHTML = `<div class="jf-level${wildBody() ? ' wild-level' : ''}"><h2 class="ui-pop">Level ${level}!</h2><p class="sub">${focusTip ? FOCUS_TIP : spin?.hint ? 'Choose an upgrade. It lasts the whole run.' : 'Choose an upgrade.'}</p>
        <div class="jf-cards jf-pick">${cards.map((c, i) => {
          const info = STAT_INFO[c.stat], n = picks[c.stat] || 0, focus = isFocus(n), shown = focus ? focused(c) : c;
          const [head, ...more] = cardText(shown).split(' · ');   // (the Attacks card's "· 20% less damage each" goes under its name)
          const dots = `<span class="jf-dots" aria-label="${focus ? 'Focus pick' : `${n % FOCUS_EVERY} of ${FOCUS_EVERY} toward Focus`}">${Array.from({ length: FOCUS_EVERY }, (_, k) => `<i${focus || k < n % FOCUS_EVERY ? ' class="on"' : ''}></i>`).join('')}</span>`;
          return tierCard({ i, tier: c.rarity, icon: art('stats', c.stat, info.icon), name: (focus ? `<s class="jf-was">${esc(cardText(c).split(' ')[0])}</s> ` : '') + hi(head), body: [...more, `now ${info.fmt(stats[c.stat])}`].map(hi).join('<br>'), foot: dots, d: at[i],
            badges: focus ? '<span class="jf-focus-tag">Focus x2</span>' : '', cls: focus ? ' jf-focus' : '' });
        }).join('')}${cat && cards.length < 3 ? `<div class="jf-cat-slot${walk ? ' walk' : ''}${wildBody() ? ' moth' : ''}" aria-hidden="true"><span>${art('treasures', 'blackCat', '')}</span><i>${wildBody() ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><path d="M12 8Q5 1 1 5Q2 13 9 13Q4 15 6 20Q10 21 12 15Q14 21 18 20Q20 15 15 13Q22 13 23 5Q19 1 12 8Z"/></svg>' : '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor"><circle cx="4" cy="10" r="2.5"/><circle cx="9" cy="5" r="2.5"/><circle cx="15" cy="5" r="2.5"/><circle cx="20" cy="10" r="2.5"/><path d="M5 18Q12 3 19 18Q20 23 12 20Q4 23 5 18Z"/></svg>'}</i></div>` : ''}</div>
        <div class="btns jf-btn-in"><button class="ui-btn" data-act="reroll" ${rerolls > 0 ? '' : 'disabled'}>${icon('reroll')} Reroll (${rerolls}) <span class="jf-key">[R]</span></button></div></div>`;
      this.handOver(fromRects, at);
      if (walk) setTimeout(() => { if (gen === this._gen) sfx.catMeow(); }, tok('--ui-mid', 240) + 950);   // as it stops in the middle
      walk = false;
    };
    const pick = (i) => { const c = cards[i]; if (!c || out) return; out = true; this.outro(gen, i, to); onPick(c); };
    const spins = spin && this.spinOn;
    const play = (lead) => this.spin({ ...spin, hint: lead ? null : spin.hint, explain: lead ? null : spin.explain, kind: 'levelup', title: `Level ${level}!`, offer: cards, lead, done: (fromRects) => render(0, fromRects),
      cell: (c) => ({ icon: art('stats', c.stat, STAT_INFO[c.stat].icon), name: hi(cardText(c).split(' · ')[0]) }) });
    const reroll = () => {
      if (rerolls <= 0 || out) return;
      rerolls--;
      cards = onReroll();
      if (!spins) { render(0); return; }
      this.modal.firstElementChild?.classList.add('ui-leave');   // the cards leave, then the spin plays with the new roll
      play(tok('--ui-fast', 120));
    };
    this.modal.hidden = false;
    this.scene?.open('level');
    if (spins && spin.first) play(0);
    else render(calm() ? 0 : BEAT);
    this.modal.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.act === 'reroll') reroll();
      else pick(+b.dataset.i);
    };
    this.keyHandler = (e) => {
      if (/^Digit[1-9]$/.test(e.code)) pick(+e.code.slice(-1) - 1);
      if (e.code === 'KeyR') reroll();
    };
  }

  // choices: [{ icon, name, text, tier?, at?, was?, levels? }] — the pick screen's order (plan step 1):
  // name, the big icon, the rarity written out, what it does, and its levels as gems (`at`: the one on offer).
  // `was` (what it does now: run.atNext) makes it a level-up's card: numbers that get better, light rising, a charge as it's taken
  // slot(choice) -> { to: DOMRect, done?() } | null: where the won card's icon lands in the HUD (measured once, as it's picked), else the toast's spot
  // spin: { kind, rollOne, odds, luck } (run.pickTreasure): the reward spin plays before the cards
  // onSkip: a Skip button under the cards (Legendary and Attack upgrade picks, any Treasure pick with Price Tag); skipText: its words
  // actions: more buttons under the cards (run.treasureActions: Re-spin, Trade, Gamble), [{ id, label, key, disabled, run(done) }];
  // run(done) either deals a new pick (a Re-spin) or ends this one with done(i): the outro, i the won card (-1 none, 'all' every one)
  choose(title, sub, choices, onPick, slot = null, spin = null, onSkip = null, actions = null, skipText = null) {
    const gen = ++this._gen, pod = wildBody() && (spin?.kind === 'treasure' || choices.some((c) => !c.upgrade && !c.evolution));
    this.dropSpin();
    this._arm = 0;
    const render = (fromRects = null) => {
      const at = dealDelays(choices.map((c) => c.tier?.name));
      this.dealSound(at, choices.map((c) => c.tier?.name));
      this.modal.innerHTML = `<div${pod ? ' class="wild-pod"' : ''}><h2 class="ui-pop">${title}</h2><p class="sub">${sub}</p>
        <div class="jf-cards jf-pick">${choices.map((c, i) => tierCard({ i, tier: c.tier, icon: rewardArt(c), frame: rewardFrame(c), name: esc(c.name), body: (c.was ? gains(c.was, c.text, c.cost) : hi(c.text) + changeLines(c.changes)), d: at[i], cls: c.was ? ` jf-up${c.at === c.levels.length ? ' jf-top' : ''}` : '', foot: c.was ? rise(c.at, c.levels.length) : '',
          badges: `${c.fresh && !c.was ? '<span class="jf-new">New!</span>' : ''}${c.at && c.levels.length > 1 ? gems(c.at, c.levels.length) + (c.was ? levelName(c.at, c.levels.length) : '') : ''}` })).join('')}</div>${actions?.length ? `<div class="btns jf-pick-actions jf-btn-in">${actions.map((a) => `<button type="button" class="ui-btn" data-act="${a.id}" ${a.disabled ? 'disabled' : ''}>${esc(a.label)} <span class="jf-key">[${a.key}]</span></button>`).join('')}</div>` : ''}${onSkip ? `<p class="jf-skip jf-btn-in"><button type="button" class="ui-btn" data-skip>${esc(skipText || 'Skip')}</button></p>` : ''}</div>`;
      this.handOver(fromRects, at);
    };
    this.modal.hidden = false;
    if (pod) this.scene.open('pod');
    if (spin && this.spinOn) this.spin({ ...spin, title: bare(title), offer: choices, done: render, cell: (t) => ({ icon: rewardArt(t), name: esc(t.name) }) });
    else render();
    let out = false;
    const pick = (i) => {
      const c = choices[i];
      if (!c || out) return;
      out = true;
      const land = slot?.(c);
      this.outro(gen, i, land?.to, land?.done);
      onPick(c);   // resume can capture the mouse during this click, before user activation expires
    };
    const skip = () => {
      if (out || !onSkip) return;
      out = true;
      this.outro(gen, -1);   // every card drops away
      onSkip();
    };
    const act = (id) => {
      const a = actions?.find((x) => x.id === id);
      if (!a || a.disabled || out) return;
      a.run((i) => { out = true; this.outro(gen, i); });
    };
    this.modal.onclick = (e) => { const b = e.target.closest('button'); if (b) { if (b.dataset.skip !== undefined) skip(); else if (b.dataset.act) act(b.dataset.act); else pick(+b.dataset.i); } };
    this.keyHandler = (e) => {
      if (/^Digit[1-9]$/.test(e.code)) pick(+e.code.slice(-1) - 1);
      const a = actions?.find((x) => e.code === `Key${x.key}`);
      if (a) act(a.id);
    };
  }

  // The reward spin (spin-screen.js) in the modal; o.done draws the cards once it hands over
  // (if the machine ever fails, the cards come straight up rather than leave the modal stuck)
  spin(o) {
    const done = (fromRects) => { this._spin = null; this._arm = 0.25; o.done(fromRects); };
    this._spinGen = this._gen;
    try { this._spin = new Spin(this.modal, { wild: wildBody(), scene: this.scene, calm: calm(), ...o, done }); } catch (e) { console.error(e); done(); }
  }

  // the fresh cards take over from the reels: in the new world they grow where the reels stood (wild-pick.js give), elsewhere they fly out of them
  handOver(fromRects, at) {
    const cards = [...this.modal.querySelectorAll('.jf-pick .ui-card')];
    if (!this.scene?.give(cards, at) && fromRects && !wildBody()) flipFromRects(cards, fromRects, at);
  }

  // A whoosh per card as it's dealt (`at`: when each is, ms), then a chord as big as the rarest card's rarity
  dealSound(at, tiers) {
    at.forEach((ms) => sfx.deal(calm() ? 0 : ms / 1000));
    sfx.reveal(Math.max(0, ...tiers.map((t) => TIERS.indexOf(t))), calm() ? 0 : (Math.max(0, ...at) + stagger()) / 1000);
  }

  // A pick resolves at once (the game flows on exactly as before), but the modal stays up for one
  // beat so the moment can land: the won card pulses, its icon flies up (to `to`, else to where the
  // treasure toast appears; `done` runs as it lands), and the unpicked cards drop away
  outro(gen, i, to, done) {
    const cards = [...this.modal.querySelectorAll('.jf-card')];
    const lit = cards[i]?.querySelector('.ui-card-icon').getBoundingClientRect();
    this.flyIcon(cards[i], to, done);   // (measures the card, so before anything about it changes)
    cards.forEach((el, j) => el.classList.add(j === i || i === 'all' ? 'jf-won' : 'jf-burn'));
    this.scene?.leave(lit, cards[i]?.dataset.rarity);
    sfx.pick();
    const ups = cards.filter((el) => el.matches('.jf-won.jf-up'));
    if (ups.length) sfx.treasureLevel(Math.max(...ups.map((el) => el.querySelectorAll('.jf-gems .on').length)));
    if (cards.length > 1 && i !== 'all') sfx.burn();
    // the outro runs on the game's clock (tick, from GAME.step), not a wall timer:
    // a wall timer can't fire while the story harness steps the game synchronously
    this._outroGen = gen;
    this._outro = document.body.classList.contains('calm') ? 0.01 : 0.64;
  }

  // Count down a pick outro, and run an end screen's tally; called every GAME.step from main.js.
  // Closes the modal when an outro ends — unless a newer modal has replaced this one meanwhile (gen check).
  tick(dt) {
    if (this._arm > 0) this._arm -= dt;
    const sp = this.spinning;
    if (sp) try { sp.tick(dt * 1000); } catch (e) { console.error(e); if (this._spin === sp) sp.o.done(); }
    if (this._outro > 0 && (this._outro -= dt) <= 0) {
      this._outro = 0;
      if (this._gen === this._outroGen) this.close();
    }
    const T = this._tally;
    if (!T || this.awardEl) return;          // (it waits for an award's reveal to be dismissed)
    T.t += dt;
    let counting = false;
    for (const c of T.counts) {
      if (c.done) continue;
      const k = Math.min(1, Math.max(0, (T.t - c.start) / COUNT)), e = 1 - Math.pow(1 - k, 3);
      c.el.dataset.shown = c.pre + Math.round(c.from + (c.n - c.from) * e).toLocaleString();
      if (k > 0 && k < 1) counting = true;
      if (k === 1) {
        c.done = true;
        c.el.classList.remove('run');
        if (c === T.counts[0]) { sfx.counted(); this.modal.querySelector('.jf-best')?.classList.add('on'); }
      }
    }
    if (counting) sfx.count(Math.min(1, T.t / (T.end || 1)));
    if (T.counts.every((c) => c.done)) this._tally = null;
  }

  // An end screen's numbers count up and its rows arrive one by one (message adds the stagger);
  // a tap on the screen (not a button) skips to the end. Reduce motion: everything at once
  tally(root) {
    this._tally = null;
    const counts = [...root.querySelectorAll('.jf-count')];
    if (!counts.length || calm()) return;
    root.classList.add('jf-tally');
    this._tally = { t: 0, counts: counts.map((el) => {
      const row = el.closest('[style*="--d"]'), start = row ? parseFloat(row.style.getPropertyValue('--d')) / 1000 : 0;
      const from = +el.dataset.from || 0, pre = el.dataset.pre || '';
      el.classList.add('run');
      el.dataset.shown = pre + from.toLocaleString();
      return { el, n: +el.dataset.n, from, pre, start, done: false };
    }) };
    this._tally.end = Math.max(...this._tally.counts.map((c) => c.start)) + COUNT;
  }

  // the end of a tally, now
  skipTally() {
    if (!this._tally) return;
    this._tally.t = 1e3;
    this.modal.firstElementChild?.classList.add('jf-done');
  }

  // A copy of the won card's icon, flown to the treasure toast's spot (top centre), or to `to` (a DOMRect: a slot in the HUD).
  // It's one element moved by transform alone (the card's own box measured once, scaled and carried to the target): up and over
  // in an arc, then in with a little overshoot. Reduce effects: no flight, `done` runs at once
  flyIcon(card, to = null, done = null) {
    const ic = card?.querySelector('.ic');
    if (!ic || calm()) { done?.(); return null; }
    const r = ic.getBoundingClientRect(), el = document.createElement('span'), end = to || new DOMRect(innerWidth / 2 - r.width * 0.325, innerHeight * 0.13 - r.height * 0.325, r.width * 0.65, r.height * 0.65);
    el.className = 'jf-flyer';
    el.setAttribute('aria-hidden', 'true');
    el.append(...Array.from(ic.childNodes, (node) => node.cloneNode(true)));
    el.style.cssText = `width:${r.width}px; height:${r.height}px; font-size:${getComputedStyle(ic).fontSize}`;
    // the flight: from the icon's centre to the target's, scaled about its centre to the target's size, along a curve
    // (a quadratic whose middle is pulled up) sampled into a few keyframes
    const at = (x, y, k) => `translate(${x - r.width / 2}px, ${y - r.height / 2}px) scale(${k})`;
    const x0 = r.left + r.width / 2, y0 = r.top + r.height / 2, x1 = end.left + end.width / 2, y1 = end.top + end.height / 2, k1 = Math.max(0.25, end.width / r.width);
    const cx = (x0 + x1) / 2, cy = Math.min(y0, y1) - Math.max(40, Math.abs(y1 - y0) * 0.5);   // the control point: above both ends
    const path = [0, 0.25, 0.5, 0.75, 1].map((t) => ({ offset: t, transform: at((1 - t) ** 2 * x0 + 2 * (1 - t) * t * cx + t * t * x1, (1 - t) ** 2 * y0 + 2 * (1 - t) * t * cy + t * t * y1, 1 + (k1 - 1) * t) }));
    // a Treasure going up a level charges first: it swells where it is, in a ring of light, then goes
    const charge = card.classList.contains('jf-up') ? tok('--treasure-up-charge', 200) : 0, ms = tok('--ui-mid', 240) + tok('--ui-fast', 120);
    if (charge) {
      el.insertAdjacentHTML('beforeend', '<i class="jf-charge"></i>');
      path[0].transform = at(x0, y0, 1.35);
      el.animate([{ transform: at(x0, y0, 1) }, { transform: path[0].transform }], { duration: charge, easing: 'ease-out', fill: 'forwards' });
    }
    const ease = getComputedStyle(document.documentElement).getPropertyValue('--ui-ease-arrive').trim() || 'ease-out';
    document.body.appendChild(el);
    const fin = () => { if (el.isConnected) { el.remove(); done?.(); } };
    const a = el.animate(path, { duration: ms, delay: charge, easing: ease, fill: 'forwards' });
    a.onfinish = fin;
    setTimeout(fin, charge + ms + 80);   // (a hidden tab never finishes an animation)
    return a;
  }

  // rows: [[label, value]], buttons: [{ label, go, enter?, onClick }] (Enter presses the `enter` one, else the `go` one)
  // cls: a class for this dialog (the leaderboard's 'jf-board' lays its rows out big)
  // A value with a <span class="jf-count" data-n> in it counts up (tally)
  achievements(items, onBack, onTop = null) {
    this._gen++;
    const count = items.filter(a => a.earned).length;
    this.modal.innerHTML = `<section class="ui-panel jf-book jf-sheet jf-achievements" aria-label="Achievements">
      <div class="jf-head"><div class="ui-header"><h2>${icon('medal')} Achievements</h2><button class="ui-btn ui-btn--ghost ui-btn--icon" data-info aria-expanded="false" aria-label="About achievements">${icon('info')}</button><button class="ui-btn ui-btn--ghost ui-btn--icon jf-x" data-back aria-label="Close">${icon('close')}</button></div><p class="sub">${count}/${items.length} earned · The first five are earned mid-run; the rest need a full four-boss win.</p>
      <p class="jf-info" hidden>Earned achievements stay on this browser. Shields and Dodge are allowed; healing never erases Health lost.${onTop ? ` ${count ? 'Share your earned total with the achievement leaderboard.' : 'Earn an achievement to share your total with the leaderboard.'}` : ''}</p></div>
      <div class="jf-scroll"><div class="challenges">${items.map(a => `<article class="ui-panel ${a.earned ? 'earned' : ''}">
        <h3>${a.earned ? icon('check') : '<span class="jf-dot"></span>'} ${esc(a.name)}</h3><p>${esc(a.text)}</p>
        ${a.print ? `<p class="print-reward">${a.earned ? "Unlocked" : "Unlocks"} ${esc(a.print)} in Colors → Prints</p>` : ''}
        ${a.earned ? `<small>Earned · ${esc(new Date(a.earned).toLocaleDateString())}</small>` : ''}</article>`).join('')}</div></div>
      <div class="btns">${onTop ? `<button class="ui-btn" data-share ${count ? '' : 'disabled'}>${icon('share')} Share achievements</button><button class="ui-btn" data-top>${icon('trophy')} Top 5 players</button>` : ''}<button class="ui-btn ui-btn--primary go">${icon('back')} Back</button>${onTop && !count ? '<p class="jf-share-note">Earn one to share your total.</p>' : ''}</div></section>`;
    this.modal.hidden = false;
    const back = () => { this.close(); onBack(); };
    this.modal.onclick = e => {
      const button = e.target.closest('button');
      if (button?.disabled) return;
      if (button?.matches('[data-info]')) { const info = this.modal.querySelector('.jf-info'); info.hidden = !info.hidden; button.setAttribute('aria-expanded', String(!info.hidden)); }
      else if (button?.matches('[data-top], [data-share]')) { this.close(); onTop(); }
      else if (button) back();
    };
    this.keyHandler = e => { if (e.code === 'Escape') { e.preventDefault(); back(); } };   // Enter activates the focused button natively
    this.modal.querySelector('.btns button:not(:disabled)').focus({ preventScroll: true });
  }

  // Trophies' Tridents (run.showTridents): each jelly type's three Tridents and the deepest it has won. items:
  // [{ name, icon, accent, locked, open, best, tris (the three drawn, deep-end.js trident), earned }]
  tridents(items, onBack) {
    this._gen++;
    const got = items.reduce((n, t) => n + t.earned, 0);
    this.modal.innerHTML = `<section class="ui-panel jf-book jf-sheet jf-tridents" aria-label="Tridents">
      <div class="jf-head"><div class="ui-header"><h2>${icon('trident')} Tridents</h2><button class="ui-btn ui-btn--ghost ui-btn--icon jf-x" data-back aria-label="Close">${icon('close')}</button></div>
      <p class="sub">${got}/${items.length * 3} earned · A full win at Depth 6, 12 or 18 earns that jelly type's Bronze, Silver or Gold. Kept on this device.</p></div>
      <div class="jf-scroll"><div class="tri-grid">${items.map((t) => `<article class="ui-panel${t.locked ? ' locked' : ''}${t.open ? ' open' : ''}" style="--accent:${esc(t.accent)}">
        <h3><span class="tri-ico" aria-hidden="true">${t.locked ? '?' : art('jellies', t.id, t.icon, true)}</span>${esc(t.name)}</h3>
        ${t.locked ? '<p>Not unlocked yet.</p>' : `<div class="tri-row">${t.tris}</div><p>${t.best ? `Best: <b>Depth ${t.best}</b>` : t.open ? 'Won at Depth 0. Its Deep End is open.' : 'Win the whole game with it to open its Deep End.'}</p>`}</article>`).join('')}</div></div>
      <div class="btns"><button class="ui-btn ui-btn--primary go">${icon('back')} Back</button></div></section>`;
    this.modal.hidden = false;
    const back = () => { this.close(); onBack(); };
    this.modal.onclick = (e) => { if (e.target.closest('button')) { sfx.uiBack(); back(); } };
    this.keyHandler = (e) => { if (e.code === 'Escape') { e.preventDefault(); back(); } };
    this.modal.querySelector('.btns button').focus({ preventScroll: true });
  }

  // Trophies' Ticket stubs (run.showStubs): [{ name, icon, accent, stub: { day, time, depth, gold } | null }], one per jelly type
  stubs(items, onBack) {
    this._gen++;
    const got = items.filter((t) => t.stub).length;
    this.modal.innerHTML = `<section class="ui-panel jf-book jf-sheet jf-stubs" aria-label="Ticket stubs">
      <div class="jf-head"><div class="ui-header"><h2>${icon('trophy')} Ticket stubs</h2><button class="ui-btn ui-btn--ghost ui-btn--icon jf-x" data-back aria-label="Close">${icon('close')}</button></div>
      <p class="sub">${got}/${items.length} kept · Beat the Encore with a jelly type to keep its stub. Get through every solo without a hit for a Gold Stub. Kept on this device.</p></div>
      <div class="jf-scroll"><div class="stub-grid">${items.map((t) => `<article class="ui-panel${t.stub ? ' won' : ''}${t.stub?.gold ? ' gold' : ''}" style="--accent:${esc(t.accent)}">
        <h3><span class="stub-ico" aria-hidden="true">${art('jellies', t.id, t.icon, true)}</span>${esc(t.name)}</h3>
        ${t.stub ? `<p>${esc(t.stub.day)} · <b>${esc(t.stub.time)}</b>${t.stub.depth ? ` · Depth ${t.stub.depth}` : ''}</p>${t.stub.gold ? '<p><small>Gold Stub</small></p>' : ''}` : '<p>No stub yet.</p>'}</article>`).join('')}</div></div>
      <div class="btns"><button class="ui-btn ui-btn--primary go">${icon('back')} Back</button></div></section>`;
    this.modal.hidden = false;
    const back = () => { this.close(); onBack(); };
    this.modal.onclick = (e) => { if (e.target.closest('button')) { sfx.uiBack(); back(); } };
    this.keyHandler = (e) => { if (e.code === 'Escape') { e.preventDefault(); back(); } };
    this.modal.querySelector('.btns button').focus({ preventScroll: true });
  }

  // buttons: [{ label, onClick(values), go?, enter?, corner?, cls? }]; a corner one sits apart, top left (the beta bubble)
  // hold: ms the rows wait before they start arriving (a death lets its jelly finish drying out first)
  message(title, sub, rows, buttons, cls = '', hint = '', hold = 0) {
    this._gen++;
    const board = cls.includes('jf-board');   // the leaderboards: a plain title, and an icon over a board with nothing on it yet
    const s = stagger(), d = (i) => hold + Math.min(i * s, DEAL_MAX);   // when row i arrives (the tally counts each up from there)
    this.modal.innerHTML = `<div class="ui-panel jf-panel ${cls}"><div class="ui-header"><h2>${board ? bare(title) : title}</h2></div>${board && !rows.length ? `<div class="jf-empty">${icon('trophy')}</div>` : ''}${sub ? `<p class="sub">${sub}</p>` : ''}
      ${hint ? `<p class="jf-hint">${icon('info')} ${esc(hint)}</p>` : ''}
      ${rows.length ? `<div class="jf-stats">${rows.map(([k, v], i) => `<span style="--d:${d(i)}ms">${k}</span><b style="--d:${d(i)}ms">${v}</b>`).join('')}</div>` : ''}
      <div class="btns">${buttons.map((b, i) => (b.corner ? '' : `<button data-i="${i}" class="ui-btn${b.go ? ' ui-btn--primary go' : ''}${b.cls ? ` ${b.cls}` : ''}">${b.label}</button>`)).join('')}</div>
      ${buttons.map((b, i) => (b.corner ? `<button data-i="${i}" class="jf-beta">${b.label}</button>` : '')).join('')}</div>`;
    this.modal.hidden = false;
    this.tally(this.modal.firstElementChild);
    // a row's sound (data-chime: an sfx name) plays as that row arrives (the Deep End's Trident rising, deep-end.js)
    const gen = this._gen;
    // (a golden award's reveal over it holds the row's moment, jf-hold, until it is dismissed)
    const chime = (c, ms, held = false) => setTimeout(() => { if (this._gen !== gen || !c.isConnected) return; if (this.awardEl) chime(c, 200, true); else if (held) chime(c, 900); else sfx[c.dataset.chime]?.(); }, ms);
    for (const c of this.modal.querySelectorAll('[data-chime]')) chime(c, (parseFloat(c.closest('[style*="--d"]')?.style.getPropertyValue('--d')) || 0) + 900);
    this.modal.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) { this.skipTally(); return; }
      sfx.tap();
      const btn = buttons[+b.dataset.i], vals = this.values();
      this.close();
      btn.onClick(vals);
    };
    this.keyHandler = (e) => {
      if (e.code !== 'Enter' || e.target?.tagName === 'TEXTAREA') return;
      // Let Enter activate a focused result button, including Run details, instead of restarting.
      if (e.target?.closest?.('.light-out .jf-end-dead button, .jf-new-pieces')) return;
      const btn = buttons.find((b) => b.enter) || buttons.find((b) => b.go) || buttons[0], vals = this.values();
      this.close(); btn.onClick(vals);
    };
    if (!matchMedia('(pointer: coarse)').matches) this.modal.querySelector('input, textarea')?.focus({ preventScroll: true });   // not on phones: it would pop the keyboard up
  }

  // The leaderboard with a tab for each board (run.showBoard, on the game's own site): tabs [{ id, label, name? }]
  // (name: what a screen reader says for an icon-only tab), buttons as in message(); season: the chip by the title (none without it). The tab strip stays put while
  // boardBody() swaps what is under it.
  board({ title, season, tabs, active, buttons, onTab, cls = '' }) {
    this._gen++;
    this.modal.innerHTML = `<div class="ui-panel jf-panel jf-board jf-tabbed ${cls}"><div class="ui-header"><h2>${bare(title)}${season ? ` <span class="ui-chip jf-season">Season ${season}</span>` : ''}</h2></div>
      <div class="ui-seg jf-board-tabs" role="group" aria-label="Boards">${tabs.map((t) => `<button data-tab="${esc(t.id)}" aria-pressed="${t.id === active}"${t.name ? ` aria-label="${esc(t.name)}" title="${esc(t.name)}"` : ''}>${t.label}</button>`).join('')}</div>
      <div class="jf-board-body"></div>
      <div class="btns">${buttons.map((b, i) => `<button data-i="${i}" class="ui-btn${b.go ? ' ui-btn--primary go' : ''}">${b.label}</button>`).join('')}</div></div>`;
    this.modal.hidden = false;
    this.modal.querySelector('[aria-pressed="true"]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    this.modal.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      sfx.tap();
      if ('tab' in b.dataset) { if (b.getAttribute('aria-pressed') !== 'true') onTab(b.dataset.tab); return; }
      const btn = buttons[+b.dataset.i], vals = this.values();
      this.close();
      btn.onClick(vals);
    };
    this.keyHandler = (e) => { if (e.code === 'Escape') { e.preventDefault(); const btn = buttons.find((b) => b.go) || buttons[0]; this.close(); btn.onClick({}); } };
  }

  // Mark a tab as the one showing
  setTab(id) { this.modal.querySelectorAll('[data-tab]').forEach((t) => t.setAttribute('aria-pressed', String(t.dataset.tab === id))); }

  // What is under the tabs: a note and rows [[label, value]]; fade: a tab change fades it in (opacity only)
  boardBody(note, rows, { cls = '', fade = false } = {}) {
    const el = this.modal.querySelector('.jf-board-body');
    if (!el) return;
    el.className = `jf-board-body ${cls}`;
    el.innerHTML = `${note ? `<p class="sub">${note}</p>` : ''}${rows.length ? `<div class="jf-stats">${rows.map(([k, v]) => `<span>${k}</span><b>${v}</b>`).join('')}</div>` : ''}`;
    if (fade) { void el.offsetWidth; el.classList.add('jf-fade'); }
  }

  // Golden awards earned (run.endRun), each revealed in turn over the end screen before its tally:
  // [{ name, need, face (a picture of your jelly wearing it), wear() }]. Wear it now puts it on.
  award(list) {
    this.awardEl?.remove();
    this.modal.classList.toggle('jf-hold', !!list.length);
    if (!list.length) { this.awardEl = null; this._awardShown = 0; return; }
    const [a, ...rest] = list, el = document.createElement('div');
    el.className = a.jelly ? 'jf-award jelly' : 'jf-award';
    if (a.jelly) el.style.setProperty('--mark', a.mark);
    el.setAttribute('role', 'dialog');
    el.innerHTML = `<div><p class="eyebrow">${a.jelly ? 'New jelly unlocked' : 'Golden award unlocked'}${list.length + this._awardShown > 1 ? ` · ${this._awardShown + 1} of ${list.length + this._awardShown}` : ''}</p>
      <div class="face">${a.jelly ? '<span class="q" aria-hidden="true">?</span>' : ''}${a.face ? `<img src="${a.face}" alt="">` : ''}</div>
      <h2>${esc(a.name)}</h2><p class="for">${esc(a.need)}</p>
      <div class="btns">${a.jelly ? `<button class="ui-btn" data-play>Play as ${esc(a.name)} next</button>` : '<button class="ui-btn" data-wear>Wear it now</button>'}<button class="ui-btn ui-btn--primary go" data-next>Continue</button></div></div>`;
    this.modal.parentNode.appendChild(el);
    this.awardEl = el;
    sfx.award();
    const next = () => { this._awardShown++; this.award(rest); };
    el.onclick = (e) => {
      const b = e.target.closest('button');
      if (b && 'play' in b.dataset) { sfx.tap(); a.play(); next(); }   // picks it for the next run and carries on: the end screen and its Submit are still to come
      else if (b && 'wear' in b.dataset) { sfx.tap(); a.wear(); b.disabled = true; b.innerHTML = `${icon('check')} Wearing it`; }
      else if (b) { sfx.tap(); next(); }
    };
    el.querySelector('[data-next]').focus({ preventScroll: true });
  }

  // The Treasure book (run.showBook): sections [{ title, items: [{ icon, name, text, color?, found, locked? }] }].
  // The sections are tabs (every jelly's Attack upgrades share one). Tap a found one to read what it does;
  // an unfound one is a dim silhouette of its section's icon and where to find it.
  // recent: Treasures found last, newest first, shown above the Treasures page. Unfound ones with a rarity colour are tinted by it.
  book(title, sections, onBack, recent = []) {
    this._gen++;
    const key = (s) => (s.title.includes(': ') ? 'Upgrades' : s.title), tabs = [...new Set(sections.map(key))];
    const cell = (it, s) => (it.found
      ? `<button class="ui-tile" data-say="${esc(`${it.name}: ${it.text}`)}" style="--c:${it.color || 'var(--ui-mint)'}"><span class="ic">${art(it.kind, it.artId || it.id, it.icon, true)}</span><span>${esc(it.name)}</span></button>`
      : it.locked ? `<button class="ui-tile locked" style="--c:${it.color || 'var(--ui-line)'}" aria-label="${esc(`Locked jelly: ${it.locked}`)}" data-say="${esc(`${it.name}: ${it.locked}`)}"><span class="ic">${it.icon}</span><span>${esc(it.locked)}</span></button>`   // locked: a silhouette with its goal
        : `<button class="ui-tile${it.rarity ? ' tint' : ''}" disabled aria-label="Not found yet"${it.rarity ? ` style="--c:${it.color}"` : ''}>${icon((WHERE[key(s)] || WHERE.Treasures)[0])}<span>${it.rarity ? `${it.rarity}<br>` : ''}${(WHERE[key(s)] || WHERE.Treasures)[1]}</span></button>`);
    const all = sections.filter((s) => s.title !== 'Jellies').flatMap((s) => s.items), have = all.filter((it) => it.found).length;
    const recentRow = (t) => (t === 'Treasures' && recent.length ? `<h3>Recently found</h3><div class="jf-book-grid jf-recent">${recent.map((it) => cell(it, { title: 'Treasures' })).join('')}</div>` : '');
    this.modal.innerHTML = `<div class="ui-panel jf-book jf-sheet"><div class="jf-head"><div class="ui-header"><h2>${icon('book')} ${bare(title)} <small class="jf-found">${have} of ${all.length} found</small></h2><button class="ui-btn ui-btn--ghost ui-btn--icon jf-x" data-back aria-label="Close">${icon('close')}</button></div></div>
      <div class="ui-seg jf-tabs" role="group" aria-label="Sections">${tabs.map((t, i) => `<button data-tab="${i}" aria-pressed="${!i}">${t}</button>`).join('')}</div>
      <div class="jf-scroll">${tabs.map((t, i) => `<div data-pane="${i}"${i ? ' hidden' : ''}>${recentRow(t)}${sections.filter((s) => key(s) === t).map((s) => `<h3>${s.title} <small>${s.items.filter((it) => it.found).length} / ${s.items.length}</small></h3><div class="jf-book-grid">${s.items.map((it) => cell(it, s)).join('')}</div>`).join('')}</div>`).join('')}</div>
      <p class="say" aria-live="polite">Select a discovery to read more.</p></div>`;
    this.modal.hidden = false;
    const back = () => { this.close(); onBack(); };
    this.modal.onclick = (e) => {
      const b = e.target.closest('button');
      if (b) sfx.tap();
      if (b?.dataset.say) this.modal.querySelector('.say').textContent = b.dataset.say;
      else if (b && 'tab' in b.dataset) {
        this.modal.querySelectorAll('[data-tab]').forEach((t) => t.setAttribute('aria-pressed', String(t === b)));
        this.modal.querySelectorAll('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== b.dataset.tab; });
        this.modal.querySelector('.jf-scroll').scrollTop = 0;
      } else if (b && 'back' in b.dataset) back();
    };
    this.keyHandler = (e) => { if (e.code === 'Escape' || (e.code === 'Enter' && !e.target.closest?.('button'))) back(); };
  }

  // what's typed into the dialog's named inputs: { name: value }
  values() { return Object.fromEntries([...this.modal.querySelectorAll('input[name], textarea[name]')].map((i) => [i.name, i.value])); }

  // twin: Twin Cherries gave one more level (the pop names it)
  treasure(t, count = 1, twin = false) {
    const top = t.levels?.length, amount = top > 1 ? `<span class="jf-lvline">${gems(count, top)} ${levelName(count, top)}</span>` : '';
    this.pop.innerHTML = `<span class="ic${rewardFrame(t)}">${rewardArt(t)}</span><div><b>${t.name}</b>${amount}${twin ? `<span class="jf-twin">${art('treasures', 'twinCherries', '🍒', true)} Twin Cherries: 1 more level!</span>` : ''}</div>`;
    this.pop.classList.toggle('jf-up', count > 1);
    this.pop.classList.remove('ui-pop'); void this.pop.offsetWidth; this.pop.classList.add('ui-pop');   // (replays the pop for a second pick)
    this.pop.hidden = false;
    clearTimeout(this._popT);
    this._popT = setTimeout(() => { this.pop.hidden = true; }, 3600);
  }
}
