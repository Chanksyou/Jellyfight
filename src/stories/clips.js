// Clips: short vertical scenes for social posts, played in the real game. Each one is a story too (`clips/<name>`),
// so a game change that breaks a scene fails Game checks; `node tools/clips.mjs` films them (frames + sound, ffmpeg).
// A clip: setup() reaches the state through the game's own systems (like any story), the game plays on until
// ready() says the moment is about to start (the pre-roll, played but not filmed), then `secs` seconds are filmed
// with `keys` held, and check() says the moment really happened. The camera is one a player can reach with the
// mouse and wheel (camera.js minPitch..maxPitch, minDistance..maxDistance; `camera` an object or a function of the
// state the pre-roll left). No numbers are changed.
import { G, fresh, ok, story, stub } from './kit.js';

export const FPS = 30, STEPS = 2;   // filmed at 30 frames a second, the game stepped at 1/60 like every story
export const CLIPS = {};

// `keys`: [[from second, [held keys], jump?]] over the filmed seconds; `still`: seconds of a planned freeze (a blackout)
function clip(name, c) {
  CLIPS[name] = c;
  story(`clips/${name}`, {
    about: c.about, act: c.act, scene: c.scene,
    setup() {},
    async play() {
      await clipStart(name);
      for (let i = 0; i < c.secs * FPS; i++) await clipFrame(name, i);
      return c.check();
    },
  });
}

// one game step (the filming tool swaps in one that keeps the sound in lockstep and waits for it)
export const tick = { step: () => G().GAME.step(1 / 60) };

// the setup and the pre-roll: returns the pre-roll's length in steps
export async function clipStart(name) {
  const c = CLIPS[name], { tpc, input } = G();
  c.setup();
  let n = 0;
  const most = (c.prerollMax || 10) * 60;
  while (!c.ready()) {
    if (n >= most) throw new Error(`clips/${name}: its moment never came (ready() still false after ${most / 60} s of pre-roll)`);
    await tick.step(); n++;
  }
  input.keys = new Set();
  for (const [k, v] of Object.entries(typeof c.camera === 'function' ? c.camera() : c.camera)) stub(tpc, k, v);   // (put back after the story)
  return n;
}
// frame i of the filmed seconds: the keys held then, and 1/30 s of play
export async function clipFrame(name, i) {
  const c = CLIPS[name], { input, menus, tpc } = G(), t = i / FPS;
  const k = (c.keys || []).filter((x) => x[0] <= t).pop();
  input.keys = new Set(k?.[1] || []);
  if (k && k[2] && Math.abs(k[0] - t) < 1e-6) input.jumpQueued = true;
  for (let s = 0; s < STEPS; s++) {
    if (menus.open) document.querySelector('.jf-card')?.click();   // a pick that opens is taken, as a player would
    await tick.step();
  }
  if (c.orbit) tpc.yaw += c.orbit / (c.secs * FPS);   // a slow turn, what dragging the mouse does
}

// --- the scenes

clip('vacuum-charge', {
  about: 'The Vacuum fight (act 1 Boss): filming starts as its charge Warning lights up, and the fight goes on for 12 s with the jelly bubbling it (its Health goes down).',
  secs: 12,
  // behind the jelly, looking at the Vacuum
  camera: () => { const { player: P, run } = G(), B = run.boss.position; return { pitch: 0.62, distance: 0.9, yaw: Math.atan2(P.position.x - B.x, P.position.z - B.z) }; },
  setup() { fresh({ hurt: true, bubbles: true }); G().run.startBossIntro(); },
  // the fight has started and the Vacuum is winding up its first charge
  ready() { const B = G().run.boss; return !!B && B.state === 'charge' && !B.locked; },
  keys: [[0, []], [0.5, [], true], [1.5, ['KeyA']], [3, ['KeyD']], [5, ['KeyW', 'KeyA']], [6.5, [], true], [7, ['KeyS']], [9, ['KeyD'], true], [10.5, []]],
  check() {
    const { run } = G();
    return ok(run.phase === 'boss' && run.boss && run.boss.hp < run.boss.maxHp, { phase: run.phase, hp: run.boss?.hp, max: run.boss?.maxHp });
  },
});
