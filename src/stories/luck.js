// Stories: the Luck Treasures (content/treasures.kdl, "Luck" at its end) and their words: grow-on-kills elite=#true
// look="envelope" (Red Envelope), crit-per-luck (Pressed Clover), card-choices -1 (Black Cat); their looks are
// src/luck-looks.js.
import { bus } from '../events.js';
import { sfx } from '../sfx.js';
import { threeOfAKind, TREASURES } from '../stats.js';
import { bagRows } from '../treasure-bag.js';
import { compileTreasures } from '../content.js';
import { parse } from '../kdl.js';
import { G, give, near, ok, roachAt, setupFight, spy, step, story, stub } from './kit.js';

const mistake = (src) => { try { compileTreasures(parse(`treasure "x" name="X" icon="x" text="x" {\n${src}\n}`, 't.kdl'), 't.kdl'); return null; } catch (e) { return e.message; } };
const luck = () => +G().run.S.luck.toFixed(3);
const bagLines = (id) => (bagRows(G().run).find((r) => r.id === id)?.lines || []).map((l) => l.text);
const fakeElite = (at) => ({ kind: 'mug', name: 'The Mug', spec: { kind: 'mug', area: 'test' }, base: at, r: 0.04 });

story('treasures/red-envelope', {
  about: 'grow-on-kills "luck" 4 kills=1 elite=#true look="envelope" (Red Envelope): each Elite beaten (a high-ground one or a bug Elite) adds 4 Luck for the rest of the run, copies add, a plain kill adds nothing; one envelope (for all copies) pops up where the Elite fell, flies into the jelly and "+8 🍀" (two copies) shows as it lands, with a paper flick and a bell; the pause menu says the next one comes with the next Elite; an unknown look is a mistake.',
  setup() { setupFight({ bubbles: false, lash: false }); give('redEnvelope', 'redEnvelope'); },
  async play() {
    const { run } = G(), { gadgets } = run, flick = spy(sfx, 'envelopeFlick'), bell = spy(sfx, 'envelopeBell'), nums = spy(run.fx, 'number');
    step(2);
    const l0 = luck();
    run.onKill({ targetId: null, pos: near(0.1, 0, 0.02), r: 0.02, xp: 0, elite: false });
    const plain = luck() - l0;
    run.eliteDefeated(fakeElite(near(0.3, 0)));
    const high = +(luck() - l0).toFixed(3);
    const env = gadgets.luck.envelopes.find((m) => m.visible), flying = !!env;
    step(6);
    const rose = env ? env.position.y - run.player.position.y : 0;
    run.onKill({ targetId: null, pos: near(-0.2, 0.1, 0.02), r: 0.03, xp: 0, elite: true });
    const bug = +(luck() - l0).toFixed(3);
    step(70);
    const landed = gadgets.luck.envelopes.every((m) => !m.visible), shown = nums.filter((a) => a[1] === '+8 🍀').length;
    const lines = bagLines('redEnvelope');
    return ok(plain === 0 && high === 8 && bug === 16 && flying && rose > 0.05 && landed && shown === 2 && flick.length >= 2 && bell.length >= 2
      && lines.some((t) => /next Elite/.test(t)) && !!mistake('grow-on-kills "luck" 4 look="fog"'), { plain, high, bug, flying, rose: +rose.toFixed(3), landed, shown, flicks: flick.length, bells: bell.length, lines });
  },
});

story('treasures/crit-per-luck', {
  about: 'crit-per-luck every=10 most=0.15 (Pressed Clover): +1% Crit chance per 10 Luck, up to +15%, following Luck live (up and down); it adds to Nail Clipper\'s and keeps 3x Crits; with no Luck it is not offered (needs-stat), and owning it lets Lucky Cat be offered (a chance); each Crit shows a small green leaf; the pause menu shows what Luck gives now.',
  setup() { setupFight({ bubbles: false, lash: false }); },
  play() {
    const { run } = G(), { gadgets } = run, T = TREASURES.find((t) => t.id === 'pressedClover');
    run.stats.luck = 0;
    const offeredAt0 = run.takeable(T);
    run.stats.luck = 20;
    const offeredAt20 = run.takeable(T);
    give('pressedClover');
    const chance = () => { run.S; return +run.mods.hits.bubbles.crit.chance.toFixed(4); };
    run.stats.luck = 80; const at80 = chance();
    run.stats.luck = 400; const atCap = chance();
    run.stats.luck = 30; const down = chance();
    const mult = run.mods.hits.bubbles.crit.mult, tentacles = run.mods.hits.tentacles.crit.chance, chancy = run.mods.chancy;
    const lines = bagLines('pressedClover');
    give('nailClipper');
    const withClipper = chance();
    const leaf = spy(gadgets.luck, 'clover'), e = roachAt(0.1, 0);
    step(1);
    bus.emit('damage_taken', { targetId: e.id, amount: 5, source: 'bubble', feedback: { crit: true } });
    bus.emit('damage_taken', { targetId: e.id, amount: 5, source: 'bubble', feedback: {} });
    return ok(!offeredAt0 && offeredAt20 && at80 === 0.08 && atCap === 0.15 && down === 0.03 && mult === 3 && +tentacles.toFixed(4) === 0.03 && chancy
      && withClipper === 0.11 && leaf.length === 1 && lines.some((t) => /\+3% Crit chance, from 30 Luck/.test(t)) && !!mistake('crit-per-luck every=0'),
    { offeredAt0, offeredAt20, at80, atCap, down, mult, withClipper, leaves: leaf.length, lines });
  },
});

story('treasures/black-cat', {
  about: 'stat luck 75 + card-choices -1 (Black Cat): +75 Luck, and a level-up offers 2 cards, not 3 (Notebook puts it back to 3; never under 2); 2 cards are never three of a kind; the level-up screen holds an empty third slot, and the first time a black cat walks across it with a meow (only transform and opacity move; Reduce effects: a fade).',
  setup() { setupFight({ bubbles: false, lash: false, levels: true }); },
  async play() {
    const { run } = G(), wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const l0 = luck();
    give('blackCat');
    const gained = +(luck() - l0).toFixed(3), two = run.rollLevelUp().length;
    const same = [0, 1].map(() => ({ stat: 'luck', rarity: { id: 'common', name: 'Common' }, amount: 10 }));
    const notThree = threeOfAKind(same).every((c) => !c.upgraded);
    stub(run, 'onResume', () => {});
    const meow = spy(sfx, 'catMeow');
    run.pendingLevels = 1; run.levelUp();
    const slot = document.querySelector('.jf-modal .jf-cat-slot'), cards = document.querySelectorAll('.jf-modal .jf-pick .jf-card').length;
    const walks = !!slot?.classList.contains('walk'), anim = slot?.querySelector('span').getAnimations()[0];
    const props = new Set((anim?.effect.getKeyframes() || []).flatMap((f) => Object.keys(f)).filter((k) => !['offset', 'computedOffset', 'easing', 'composite'].includes(k)));
    await wait(1500);
    const meowed = meow.length;
    document.querySelector('.jf-modal .jf-pick .jf-card')?.click();
    step(5);
    run.pendingLevels = 1; run.levelUp();
    const again = document.querySelector('.jf-modal .jf-cat-slot'), walksAgain = !!again?.classList.contains('walk');
    document.querySelector('.jf-modal .jf-pick .jf-card')?.click();
    give('notebook');
    const withNotebook = run.rollLevelUp().length;
    return ok(gained === 75 && two === 2 && notThree && cards === 2 && !!slot && walks && [...props].every((p) => p === 'transform' || p === 'opacity') && meowed === 1 && !!again && !walksAgain && withNotebook === 3 && !!mistake('card-choices 0'),
      { gained, two, cards, walks, props: [...props], meowed, walksAgain, withNotebook });
  },
});
