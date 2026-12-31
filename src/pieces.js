// The pieces of what happened in "Again, Little Light": small found pictures with two or three lines each, in the voice of something in that
// world. Each is earned by one deed (something beaten or reached, never a death), shown on its empty place, and they come out of order: the player works out what happened when.
// A run's new ones are shown on its end screen (run.js endRun, `piecesFound`); the page is `showPieces`, from there and from the title's Trophies.
// Which are found is kept with the deaths (deaths.js `pieces`). A new one is one entry here and its picture, assets/ui/pieces/<id>.svg.
import { deaths, saveDeaths } from './deaths.js';
import { isFound } from './collection.js';
import { WORLDS } from './stages.js';
import { icon } from './icons.js';
import { esc } from './leaderboard.js';
import { sfx } from './sfx.js';

const homeOnce = () => { try { return +localStorage.getItem('jellyrun.homes') > 0; } catch { return false; } };   // (coast-homes.js: a win at sea)
const beat = (elite) => () => isFound('elites', elite);
// an Elite's each, land by land: the outer ring
const ELITES = [
  { id: 'beat', at: 'jungle', name: 'A slower beat', deed: 'Beat the Veilcrane.', text: 'It stamps a slower beat, so that it cannot hear hers.', got: beat('veilcrane') },
  { id: 'thief', at: 'jungle', name: 'The thief', deed: 'Beat the Lampback.', text: 'It has one word for you, and the word is thief. It is not wrong.', got: beat('lampback') },
  { id: 'fault', at: 'jungle', name: 'The fault', deed: 'Beat the Loomwalker.', text: 'It mends the same thread every night. Every night the fault comes back, a little brighter.', got: beat('loomwalker') },
  { id: 'still', at: 'mire', name: 'Held still', deed: 'Beat the Barrowback.', text: 'Something small once fell asleep on its back. It has held still ever since.', got: beat('barrowback') },
  { id: 'lit', at: 'mire', name: 'Kept lit', deed: 'Beat the Wickmother.', text: 'She keeps every one of them burning. She can no longer tell which are hers.', got: beat('wickmother') },
  { id: 'lamp', at: 'mire', name: 'The lamp', deed: 'Beat the Gloamwing.', text: 'It circled the great light until the great light went dim. Then it found you.', got: beat('gloamwing') },
  { id: 'ferry', at: 'shore', name: 'The ferry', deed: 'Beat the Wrackhound.', text: 'It carries the fallen away before they can be called again. Nobody asked it to. Nobody has thanked it.', got: beat('wrackhound') },
  { id: 'crack', at: 'shore', name: 'Every crack', deed: 'Beat the Saltwright.', text: 'It was asked to keep the cracks open. Then someone else asked it to shut them.', got: beat('saltwright') },
  { id: 'shells', at: 'shore', name: 'Left for the small', deed: 'Beat the Shellwarden.', text: 'She used to leave them out for whoever was growing. Nothing on this shore has grown since.', got: beat('shellwarden') },
  { id: 'dawn', at: 'coast', name: 'The swallowed dawn', deed: 'Beat the Nightmantle.', text: 'It was afraid of the morning. There has not been one since.', got: beat('nightmantle') },
  { id: 'hurt', at: 'coast', name: 'Every hurt', deed: 'Beat the Holdfast.', text: 'It has kept every hurt it was ever given. It can show you each one.', got: beat('holdfast') },
  { id: 'pearls', at: 'coast', name: 'Pearls', deed: 'Beat the Broodkeeper.', text: 'Every egg is alive. He will not let one hatch. He has seen what is out there.', got: beat('broodkeeper') },
];
// the outer ring, the inner one, and the last is their middle. `at`: the land, or the open sea
export const PIECES = [
  ...ELITES,
  { id: 'lights', at: 'jungle', name: 'Seven lights', deed: 'Beat the Tanglecrown.', text: 'It does not eat them. It holds them the way it held the tree.', got: () => isFound('bosses', 'tanglecrown') },
  { id: 'crumbs', at: 'mire', name: 'Crumbs', deed: 'Reach the Acidic Bog.', text: 'Nothing has come down to her whole in a very long time. Only crumbs. Only you.', got: (d) => d.reached.some((id) => id !== 'jungle') || d.at.mire > 0 || isFound('bosses', 'underbell') || ['barrowback', 'wickmother', 'gloamwing'].some((e) => isFound('elites', e)) },
  { id: 'bell', at: 'mire', name: 'The same bell', deed: 'Beat the Underbell.', text: 'She turned over, and hung still, and for a moment you were home. The same bell. The same beat.', got: () => isFound('bosses', 'underbell') },
  { id: 'tired', at: 'shore', name: 'Tired', deed: 'Beat the Stillclaw.', text: 'The crab asked none of them. It only saw how tired they were.', got: () => isFound('bosses', 'stillclaw') },
  { id: 'counted', at: 'coast', name: 'Counted', deed: 'Reach the Morrow Sands.', text: 'It counted the others as they arrived. It called that keeping them safe.', got: (d) => d.reached.includes('coast') },
  { id: 'open', at: null, name: 'Open water', deed: 'Swim out to sea.', text: 'Nobody is counting, out here.', got: homeOnce },
];

// those earned since it was last asked, kept from now on
export function settlePieces() {
  const d = deaths(), fresh = PIECES.filter((p) => !d.pieces.includes(p.id) && p.got(d));
  if (fresh.length) { d.pieces.push(...fresh.map((p) => p.id)); saveDeaths(d); }
  return fresh;
}
// whether there is anything to look at yet: a death out there, or a piece
export const piecesOpen = () => { const d = deaths(); return d.n > 0 || d.pieces.length > 0 || PIECES.some((p) => p.got(d)); };

const CSS = `
.jf-modal .jf-pieces { width: min(760px, 94vw); }
.pc-body { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: var(--ui-space-4); align-items: center; }
.pc-ring { position: relative; width: 100%; max-width: 400px; aspect-ratio: 1; max-height: min(58vh, 400px); margin: auto; }
.pc-ring::before { content: ""; position: absolute; inset: 10%; border-radius: 50%; border: 1px solid var(--piece-line); }
/* the inner ring */
.pc-ring::after { content: ""; position: absolute; inset: 29.2%; border-radius: 50%; border: 1px solid var(--piece-line); }
.pc-slot { z-index: 1; position: absolute; left: calc(50% + var(--x) * 40%); top: calc(50% + var(--y) * 40%); width: 18%; min-width: 44px; aspect-ratio: 1; transform: translate(-50%, -50%); padding: 0; border-radius: 50%; border: 1px solid var(--piece-line); background: var(--piece-dark); color: var(--ui-ink-dim); font: italic 400 var(--ui-size-body)/1 var(--worlds-serif); cursor: pointer; overflow: hidden; }
.pc-slot.mid { width: 21%; }
.pc-slot img { display: block; width: 100%; height: 100%; }
.pc-slot.found { border-color: var(--piece-light); box-shadow: 0 0 14px color-mix(in srgb, var(--piece-light) 35%, transparent); }
.pc-slot.new { animation: pcNew 2.4s var(--ui-ease-float) infinite alternate; }
@keyframes pcNew { from { opacity: .65; } to { opacity: 1; } }
.pc-slot[aria-pressed="true"] { outline: 2px solid var(--piece-light); outline-offset: 3px; }
.pc-read { display: grid; justify-items: center; gap: var(--ui-space-2); text-align: center; }
.pc-read img, .pc-none { width: min(200px, 32vh); aspect-ratio: 1; border-radius: 50%; }
.pc-none { display: grid; place-items: center; box-sizing: border-box; border: 1px dashed var(--piece-line); color: var(--ui-ink-dim); font: italic 400 calc(var(--ui-size-title) * 1.3)/1 var(--worlds-serif); }
.pc-read small { color: var(--ui-ink-dim); font-size: var(--ui-size-label); }
.pc-read h3 { margin: 0; text-align: center; font: italic 400 var(--ui-size-title)/1.1 var(--worlds-serif); }
.pc-read p { margin: 0; min-height: 4.2em; font: italic 400 calc(var(--ui-size-body) * 1.1)/1.4 var(--worlds-serif); text-wrap: balance; }
.pc-read p.deed { font: 400 var(--ui-size-body)/1.4 var(--ui-font-text); color: var(--ui-ink-dim); }
@media (max-aspect-ratio: 1/1) { .pc-body { grid-template-columns: 1fr; } }
@media (max-height: 520px) { .jf-modal .jf-pieces { max-height: 96vh; } .pc-ring { width: min(100%, max(64vh, 264px)); max-height: none; } .pc-read { gap: var(--ui-space-1); } .pc-read img, .pc-none { width: 27vh; } .pc-read p { min-height: 4.2em; } }
body.calm .pc-slot.new { animation: none; }
@media (prefers-reduced-motion: reduce) { .pc-slot.new { animation: none; } }
`;
const picture = (p) => `assets/ui/pieces/${p.id}.svg`;
// a run's new ones, as the inside of the end screen's button that opens the page (its look: end-screen.js .jf-new-pieces)
export const piecesFound = (list) => `<span>New story piece${list.length > 1 ? `s found: <b>${list.length}</b>` : ` found: <b>${esc(list[0].name)}</b>`}</span><span class="jf-new-pics">${list.map((p) => `<i><img src="${picture(p)}" alt=""></i>`).join('')}</span>`;
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV', 'XV', 'XVI', 'XVII', 'XVIII'];

// The page, over `ui`'s modal (ui.js): the ring, and beside it the piece picked. fresh: ids just found, the first of them open
export function showPieces(ui, back, fresh = []) {
  fresh = [...new Set([...fresh, ...settlePieces().map((p) => p.id)])];
  const have = new Set(deaths().pieces), M = ui.modal, outer = ELITES.length, inner = PIECES.length - 1 - outer;
  const first = PIECES.findIndex((p) => fresh.includes(p.id)), start = first >= 0 ? first : Math.max(0, PIECES.findIndex((p) => have.has(p.id)));
  const slot = (p, i) => { const mid = i === outer + inner, out = i < outer, a = (out ? i / outer : (i - outer) / inner) * 2 * Math.PI - Math.PI / 2, far = mid ? 0 : out ? 1 : 0.52, on = have.has(p.id);
    return `<button class="pc-slot${mid ? ' mid' : ''}${on ? ' found' : ''}${fresh.includes(p.id) ? ' new' : ''}" data-i="${i}" style="--x:${(Math.cos(a) * far).toFixed(3)};--y:${(Math.sin(a) * far).toFixed(3)}" aria-pressed="false" aria-label="${esc(on ? p.name : `Not found yet. ${p.deed}`)}">${on ? `<img src="${picture(p)}" alt="">` : ROMAN[i]}</button>`; };
  ui._gen++;
  if (!document.getElementById('jf-pieces-css')) document.head.append(Object.assign(document.createElement('style'), { id: 'jf-pieces-css', textContent: CSS }));
  M.innerHTML = `<section class="ui-panel jf-book jf-sheet jf-pieces" aria-label="Pieces">
    <div class="jf-head"><div class="ui-header"><h2>Pieces <small class="jf-found">${have.size} of ${PIECES.length} found</small></h2><button class="ui-btn ui-btn--ghost ui-btn--icon jf-x" data-back aria-label="Close">${icon('close')}</button></div></div>
    <div class="jf-scroll"><div class="pc-body"><div class="pc-ring">${PIECES.map(slot).join('')}</div><div class="pc-read" aria-live="polite"></div></div></div></section>`;
  const read = (i) => {
    const p = PIECES[i], on = have.has(p.id), land = WORLDS.find((w) => w.id === p.at)?.place || 'The open sea';
    M.querySelectorAll('.pc-slot').forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)));
    M.querySelector('.pc-read').innerHTML = on ? `<img src="${picture(p)}" alt=""><small>${land}</small><h3>${esc(p.name)}</h3><p>${esc(p.text)}</p>` : `<div class="pc-none" aria-hidden="true">${ROMAN[i]}</div><small>${land}</small><h3>Not found yet</h3><p class="deed">${esc(p.deed)}</p>`;
  };
  const leave = () => { ui.close(); back(); };
  read(start);
  M.hidden = false;
  M.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if ('back' in b.dataset) { sfx.uiBack(); leave(); } else { sfx.tap(); read(+b.dataset.i); } };
  ui.keyHandler = (e) => { if (e.code === 'Escape') { e.preventDefault(); leave(); } };
  M.querySelector('.pc-slot[aria-pressed="true"]').focus({ preventScroll: true });
}
