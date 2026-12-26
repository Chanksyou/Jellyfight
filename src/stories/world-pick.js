// Stories: "Where will you wake?" (src/world-pick.js), the pick between the apartment and the new world after the jelly pick.
import { G, asPlayer, fresh, ok, story, stub } from './kit.js';
import { EXPERIMENTS } from '../experiments.js';
import { SAVE_KEY, forgetRun, keepRun, nav, peekAction } from '../stages.js';
import { juice } from '../juice.js';

const over = () => document.getElementById('g-over'), until = async (f) => { for (let i = 0; i < 200 && !f(); i++) await new Promise((r) => setTimeout(r, 25)); return !!f(); };
const key = (code) => dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true }));
// from the title, Play and a jelly picked, as a returning player; f(what the jelly pick led to), then everything is put back
async function picked(on, f) {
  const { mainMenu, picker, GAME } = G(), back = asPlayer(true);
  stub(EXPERIMENTS, 'worlds', on ? 1 : null); stub(juice, 'calm', true);   // (Reduce effects: a card taken begins at once)
  const again = async () => { picker.close(); mainMenu.restore(); mainMenu.cancelLaunch(); mainMenu.show(); over().hidden = false; GAME.startRun(); picker.play(); if (on) await until(() => window.worlds?.isOpen); if (window.worlds) window.worlds.openedAt = -1e4; };
  try { await again(); return await f(again); } finally {
    window.worlds?.close(); picker.close(); back(); localStorage.removeItem(SAVE_KEY); forgetRun();
    mainMenu.restore(); mainMenu.cancelLaunch(); mainMenu.home = false; over().classList.remove('menu-home'); over().hidden = true;
  }
}

story('menu/the-new-world-is-not-offered-to-players', {
  about: 'A normal player\'s jelly pick starts the run in the apartment at once: "Where will you wake?" shows only with ?worlds=1 or the Dev tools open.',
  setup() { fresh(); },
  play: () => picked(false, () => ok(!window.worlds?.isOpen && over().hidden, { open: window.worlds?.isOpen, title: !over().hidden })),
});

story('menu/where-will-you-wake', {
  about: 'With ?worlds=1 the jelly pick leads to two cards. The apartment starts the run here; Again, Little Light opens the jungle straight into play and leaves a kept apartment run alone; Back goes to the jellies; the arrow keys move between the cards, and an Enter still held from the jelly pick takes neither.',
  setup() { fresh(); },
  play: () => picked(true, async (again) => {
    const W = window.worlds, { picker } = G(), went = []; stub(nav, 'open', (q) => went.push(q));
    const shown = W.isOpen && over().querySelector('.menu-fresh').hidden, covered = W.cards.every((c) => { const r = c.el.getBoundingClientRect(); return r.width > 200 && r.height > 150 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; });
    key('ArrowRight'); const right = W.on; key('ArrowLeft'); const left = W.on;
    const held = new KeyboardEvent('keydown', { code: 'Enter', repeat: true, bubbles: true, cancelable: true }); W.cards[0].el.dispatchEvent(held);
    key('Escape'); const back = !W.isOpen && picker.isOpen;
    await again(); W.cards[0].el.click(); const here = !W.isOpen && over().hidden && !went.length;
    await again(); keepRun(2, { level: 7, score: 900 }); W.cards[1].el.click(); const then = peekAction();
    return ok(shown && covered && right === 'wild' && left === 'apartment' && held.defaultPrevented && back && here && went.join() === '?jungle=1&worlds=1' && then?.continue && then.fresh && !!localStorage.getItem(SAVE_KEY),
      { shown, covered, right, left, held: held.defaultPrevented, back, here, went, then });
  }),
});

story('menu/the-world-cards-come-alive', {
  about: 'Both cards draw a moving picture (the photographs, their depth and the shaders load and build), and with Reduce effects each is drawn once and holds still.',
  setup() { fresh(); },
  play: () => picked(true, async () => {
    const W = window.worlds, lit = await until(() => W.cards.every((c) => c.drawn)), sum = (c) => { const d = c.ctx.getImageData(0, 0, c.canvas.width, c.canvas.height).data; let s = 0; for (let i = 0; i < d.length; i += 404) s = (s * 31 + d[i]) >>> 0; return s; };
    const still = W.cards.map(sum); await new Promise((r) => setTimeout(r, 200)); const holds = W.cards.every((c, i) => sum(c) === still[i]);
    const moved = W.cards.map((c, i) => { W.draw(c, 3.1); return sum(c) !== still[i]; });
    W.close(); const freed = W.cards.every((c) => !c.mat);
    return ok(lit && holds && moved.every(Boolean) && freed, { lit, holds, moved, freed });
  }),
});
