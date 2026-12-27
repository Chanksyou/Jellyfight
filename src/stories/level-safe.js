// The safe moment after a level-up pick (run.js levelUp, cfg.levelSafe in config.js; shown by the Hand Mirror's shell, gadgets.js mirrorState).
import { PLAYER, bus } from '../events.js';
import { G, ok, setupFight, step, story } from './kit.js';

const setup = () => { setupFight({ hurt: true, levels: true, bubbles: false, lash: false }); const { run } = G(); run.stats.dodge = run.stats.regen = 0; run.health = 20; run.iFrames = 0; step(1); };
const pick = () => { for (let i = 0; i < 300 && G().run.choosingCard; i++) { document.querySelector('.jf-modal .jf-card')?.click(); step(1); } };   // (the first taps stop the spin)
const hurts = (drain = false) => { const { run } = G(), was = run.health; bus.emit('damage_taken', { targetId: PLAYER, amount: 1, source: 'story', drain }); return run.health < was; };
const openCards = (n) => { G().run.pendingLevels = n; step(1); };
const played = () => { const { run } = G(); run.stats.dodge = run.stats.shield = 0; step(120, () => !G().menus.open); };   // (whichever cards came first, none of them takes a hit for it)

story('level-safe/nothing-hurts-for-a-second-after-the-last-pick', {
  about: 'Two level-ups owed: the safe second starts as the fight moves again after the last pick. A hit, a touch and a drain (acid) all miss, a shell shows it, and both hurt again once it ends.',
  setup,
  play() {
    const { run, menus, gadgets = run.gadgets } = G(), safe = run.cfg.levelSafe;
    openCards(2); pick(); step(120, () => run.choosingCard); pick();
    const held = menus.open && run.levelSafeT === safe;   // the cards are still leaving: none of it is spent
    played(); step(1);
    const full = run.levelSafeT > safe - 0.05, shell = gadgets.mirrorShell.visible && !gadgets.mirrorShards.visible;
    const was = run.health;
    bus.emit('damage_taken', { targetId: PLAYER, amount: 1, source: 'story', from: 1, contact: true, touch: true, body: true });
    const touched = run.health < was, early = hurts() || hurts(true);
    step(Math.floor(60 * (safe - 0.15)));
    const late = hurts() || hurts(true), fading = gadgets.mirrorShell.visible && gadgets.mirrorShell.children[1].material.opacity < 0.5;
    step(12);
    const gone = !gadgets.mirrorShell.visible, drained = hurts(true), hit = hurts();
    return ok(held && full && shell && !touched && !early && !late && fading && gone && drained && hit, { held, full, shell, touched, early, late, fading, gone, drained, hit });
  },
});

story('level-safe/never-shortens-a-longer-safe-time', {
  about: 'A level-up pick while the jelly already can\'t be hurt for 3 s leaves those 3 s as they are.',
  setup,
  play() {
    const { run } = G();
    openCards(1); const open = run.choosingCard; run.iFrames = 3; pick(); played();
    const kept = run.iFrames;
    step(90);
    return ok(open && !run.choosingCard && run.levelSafeT === 0 && kept > 2.9 && !hurts(), { kept, left: run.iFrames });
  },
});
