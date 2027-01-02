// Stories: how area hits and big moments look in the new world (src/wild-effects.js); the apartment keeps its flat ring.
// Looks only: reach and damage are proved by each effect's own story. Shared helpers are in ./kit.js.
import { bus } from '../events.js';
import { juice } from '../juice.js';
import { SPRITES, WAVES } from '../wild-effects.js';
import { G, V, fresh, give, holdJelly, near, ok, roachAt, spy, step, story, stub, tp, withElement } from './kit.js';

const flat = (fx) => fx.rings.filter((r) => r.alive).length;
const pal = (fx) => ({ flame: fx.wild.cols.bolt, edge: fx.wild.cols.bolt });
const all = (W, fx, at) => {
  W.slam(at, 0.1, W.cols.air); W.flash(at, at.y, 0.1, W.cols.air); W.geyser(at, 0.09); W.breath(at, V(1, 0, 0), 0.12, 0.6, pal(fx)); W.blaze(at, 0.1, pal(fx));
  W.skyBolt(at, at.y); W.spark(at, near(0.1, 0), W.cols.storm); W.ball(at, V(1, 0, 0), 0.05, 0.03); W.whirl(at, 0.1, 1); W.soap(at, 0, 8, 0.4, 0.2); W.crystals(at, 0.1, 2);
  W.spores(at, near(0.1, 0), W.cols.dust); W.moonbeam(at, 0.02, W.cols.air); W.tufts(at, 0.1, W.cols.fluff);
};
const ground = () => { fresh({ elites: false, bubbles: false, lash: false }); tp(0, G().APT.jungle.land.at(0, 0) + 0.01, 0, 0); holdJelly(); step(2); };

story('jungle/area-hits-are-waves-on-the-ground', {
  about: 'In the new world a friendly area hit (fx.ring with a kind) is a wave drawn exactly as wide as its reach, and it is gone when its time is up; a ring without a kind (an enemy\'s, or an indicator) is still the plain one.',
  jungle: true,
  setup: ground,
  play() {
    const { fx } = G().run.elites, W = fx.wild, at = near(0.1, 0), wrong = [];
    for (const kind of WAVES) {
      const before = flat(fx); fx.ring(at, 0x88ffee, 0.13, 0.3, kind);
      const w = W.live.at(-1);
      if (W.live.length !== 1 || Math.abs(w.m.scale.x - 0.13) > 1e-6 || flat(fx) !== before) wrong.push(kind);
      step(24); if (W.live.length) wrong.push(`${kind} stays`);
    }
    const before = flat(fx); fx.ring(at, 0xff3355, 0.13, 0.3);
    return ok(!wrong.length && flat(fx) === before + 1 && !W.live.length, { wrong, plain: flat(fx) - before });
  },
});

story('jungle/big-effects-stay-two-draws', {
  about: 'Every big effect of the new world at once, over and over: still one patch of waves and one batch of pieces, both at their limits and no more; Reduce effects throws fewer pieces but keeps the waves, for they are the reach; then all of it is gone.',
  jungle: true,
  setup: ground,
  play() {
    const { fx } = G().run.elites, W = fx.wild, at = near(0.1, 0), count = () => { const s = spy(W, 'sprite'); all(W, fx, at); return s.length; };
    const had = new Set(G().APT.scene.children);
    for (let i = 0; i < 12; i++) { all(W, fx, at); step(1); }
    const pieces = W.mesh.geometry.instanceCount, waves = W.live.length, more = G().APT.scene.children.filter((m) => !had.has(m) && m !== W.mesh && m.material !== W.ground.mat).length;   // (the waves share one material: src/batch.js draws them as one)
    W.clear(); stub(juice, 'calm', false); const full = count(), w1 = W.live.length;
    W.clear(); stub(juice, 'calm', true); const calm = count(), w2 = W.live.length;
    step(150);
    const gone = !W.live.length && !W.mesh.visible;
    return ok(pieces <= 320 && waves <= 32 && more === 0 && calm < full * 0.6 && w1 === w2 && gone, { pieces, waves, more, full, calm, w1, w2, gone, kinds: SPRITES.length });
  },
});

// every look with a method of its own, and what sets it off in play: a Treasure or an Attack upgrade, alone, with bugs round the jelly (and `go`, where its own timer doesn't)
const bugs = (d = 0.09) => { for (let a = 0; a < 5; a++) roachAt(Math.cos(a * 1.25) * d, Math.sin(a * 1.25) * d, { still: true, hp: 9999 }); };
const slay = () => bus.emit('damage_taken', { targetId: G().enemies.list[0].id, amount: 1e5, source: 'story' });
const LOOKS = {
  slam: { own: ['toyMouse'] }, geyser: { own: ['bathBomb'] }, moonbeam: { own: ['magnifier'] }, soap: { own: ['bubbleBath'], shoots: true },
  flash: { own: ['cameraFlash'], shoots: true, go: () => { G().run.flashT = 3; } }, crystals: { own: ['bathSalt'], go: slay },
  spores: { own: ['domino'], go: () => { const [e] = G().enemies.list; G().run.bubbles.ignite(e, 10, null); slay(); } },
  breath: { ups: ['fireBreath'], el: 'fire' }, skyBolt: { ups: ['overload'], el: 'lightning' }, ball: { ups: ['ballLightning'], el: 'lightning' }, whirl: { ups: ['cyclone'], el: 'wind' },
  blaze: { ups: ['slowBurn', 'inferno'], el: 'fire', go: () => { const { run, enemies } = G(), [e] = enemies.list; for (let i = 0; i < 3; i++) run.bubbles.ignite(e, 1, { ...run.mods.element.fire, burnStacks: 3, burnTime: 30 }); enemies.kill(e); } },
};
story('jungle/treasures-use-their-own-look', {
  about: 'In the new world each Treasure and Attack upgrade with a look of its own (LOOKS) shows it in play: the Hunting Beetle slams, Overload strikes from the sky, the Cyclone is a whirlwind…',
  jungle: true,
  setup: ground,
  play() {
    const missing = [];
    for (const [look, T] of Object.entries(LOOKS)) {
      fresh({ elites: false, bubbles: !!T.shoots, lash: false }); tp(0, G().APT.jungle.land.at(0, 0) + 0.01, 0, 0); holdJelly();
      const { run } = G(); give(...(T.own || [])); run.upgrades = T.ups || []; run._modsE = null; if (T.el) withElement(T.el); step(2);
      const calls = spy(run.elites.fx.wild, look); bugs(); step(2); T.go?.(); step(60 * 9, () => calls.length > 0);
      if (!calls.length) missing.push(look);
    }
    return ok(!missing.length, { missing });
  },
});

story('jungle/waves-clear-a-root', {
  about: 'Where a root or a ledge lies under an area hit, its wave lies over the top of it, flat to the slope, and none of its rim is buried (a cliff beside it: only so far); on plain ground the wave lies on the ground itself.',
  jungle: true,
  setup: ground,
  play() {
    const { fx } = G().run.elites, W = fx.wild, C = fx.crawl, R = 0.1, v = V(0, 0, 0); let over = 0, plain = 0, buried = 0, lifted = 0;
    for (let i = 0; i < 4000 && (over < 40 || plain < 40); i++) {
      const a = i * 2.4, d = 0.2 + i * 0.0006, x = Math.cos(a) * d, z = Math.sin(a) * d, at = V(x, C.at(x, z), z), bumpy = W.bumpy(at, R);
      if (bumpy ? over >= 40 : plain >= 40) continue;
      const m = W.wave(at, 0xffffff, R, 1, 'light'); m.updateMatrixWorld(true);
      if (!bumpy) { plain++; if (m.position.y - at.y > 0.002 || Math.abs(m.quaternion.x) + Math.abs(m.quaternion.z) > 1e-6) lifted++; }
      else if (m.position.y - at.y < R * 0.3) { over++; for (let k = 0; k < 16; k++) { v.set(Math.cos(k * Math.PI / 8), 0, Math.sin(k * Math.PI / 8)).applyMatrix4(m.matrixWorld); if (C.at(v.x, v.z) > v.y + 0.004) { buried++; break; } } }
      W.clear();
    }
    return ok(over >= 10 && plain === 40 && !lifted && buried <= over * 0.1, { over, plain, buried, lifted });
  },
});

story('treasures/the-apartment-keeps-its-rings', {
  about: 'In the apartment a friendly area hit is the flat ring it always was, and none of the new world\'s effects are even built.',
  setup() { fresh({ elites: false }); tp(3.2, 0.05, 3, 0); give('toyMouse'); roachAt(0.25, 0); },
  play() { const { fx } = G().run.elites, before = flat(fx); fx.ring(near(0.1, 0), 0x88ffee, 0.13, 0.3, 'light'); return ok(!fx.wild && flat(fx) === before + 1, { wild: !!fx.wild }); },
});
