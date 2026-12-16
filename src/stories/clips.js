// Clips: short vertical scenes for social posts, played in the real game. Each one is a story too (`clips/<name>`),
// so a game change that breaks a scene fails Game checks; `node tools/clips.mjs` films them (frames + sound, ffmpeg).
// A clip: setup() reaches the state through the game's own systems (like any story), the game plays on until
// ready() says the moment is about to start (the pre-roll, played but not filmed), then `secs` seconds are filmed
// with `keys` held, and check() says the moment really happened. The camera is one a player can reach with the
// mouse and wheel (camera.js minPitch..maxPitch, minDistance..maxDistance; `camera` an object or a function of the
// state the pre-roll left and of `wide`, true when filmed 16:9). No numbers are changed.
import { bus, PLAYER } from '../events.js';
import { G, fresh, offs, ok, story, stub } from './kit.js';

export const FPS = 30, STEPS = 2;   // filmed at 30 frames a second, the game stepped at 1/60 like every story
export const CLIPS = {};

// `keys`: [[from second, [held keys], jump?]] over the filmed seconds; `still`: seconds of a planned freeze (a blackout);
// `hud: true` keeps the game's HUD in the film; `music: false` films the effects and room tone only
export function clip(name, c) {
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
    if (c.pilot && c.piloting?.()) c.pilot(1 / 60);   // the player plays the pre-roll too
    await tick.step(); n++;
  }
  input.keys = new Set();
  for (const [k, v] of Object.entries(typeof c.camera === 'function' ? c.camera(innerWidth > innerHeight) : c.camera)) stub(tpc, k, v);   // (put back after the story)
  return n;
}
// The jelly steered the way a player's keys do: the keys (W A S D, eight ways, relative to the camera) closest to
// world direction (wx, wz), and the camera turned toward `yaw` no faster than `turn` rad/s (a mouse drag)
export function steer(wx, wz, yaw, turn, dt) {
  const { input, tpc } = G();
  if (yaw !== undefined) { const d = Math.atan2(Math.sin(yaw - tpc.yaw), Math.cos(yaw - tpc.yaw)); tpc.yaw += Math.max(-turn * dt, Math.min(turn * dt, d)); }
  const keys = new Set();
  if (Math.hypot(wx, wz) > 1e-3) {
    const f = -Math.sin(tpc.yaw) * wx - Math.cos(tpc.yaw) * wz, r = Math.cos(tpc.yaw) * wx - Math.sin(tpc.yaw) * wz;
    const a = Math.round(Math.atan2(r, f) / (Math.PI / 4)), dir = ((a % 8) + 8) % 8;   // 0 = ahead, 2 = right…
    if ([7, 0, 1].includes(dir)) keys.add('KeyW');
    if ([1, 2, 3].includes(dir)) keys.add('KeyD');
    if ([3, 4, 5].includes(dir)) keys.add('KeyS');
    if ([5, 6, 7].includes(dir)) keys.add('KeyA');
  }
  input.keys = keys;
}

// frame i of the filmed seconds: the keys held then (or the scene's `pilot`, a player reading the fight), and 1/30 s of play
export async function clipFrame(name, i) {
  const c = CLIPS[name], { input, menus, tpc } = G(), t = i / FPS;
  const k = (c.keys || []).filter((x) => x[0] <= t).pop();
  if (!c.pilot) input.keys = new Set(k?.[1] || []);
  if (k && k[2] && Math.abs(k[0] - t) < 1e-6) input.jumpQueued = true;
  for (let s = 0; s < STEPS; s++) {
    if (menus.open) document.querySelector('.jf-card')?.click();   // a pick that opens is taken, as a player would
    if (c.pilot) c.pilot(1 / 60);
    await tick.step();
  }
  if (c.orbit) tpc.yaw += c.orbit / (c.secs * FPS);   // a slow turn, what dragging the mouse does
}

// --- the scenes

clip('vacuum-charge', {
  about: 'The Vacuum fight (act 1 Boss): filming starts as its charge Warning lights up; a pilot plays the jelly (circling, hopping the charge, out of the suction) for 12 s, and the Vacuum loses Health while the jelly takes at most 2 hits from it (the pre-roll\'s included).',
  secs: 12,
  // behind the jelly, looking at the Vacuum, close enough that the jelly reads
  camera: () => { const { player: P, run } = G(), B = run.boss.position; return { pitch: 0.6, distance: 0.75, yaw: Math.atan2(P.position.x - B.x, P.position.z - B.z) }; },
  setup() {
    fresh({ hurt: true, bubbles: true }); G().run.startBossIntro();
    Object.assign(this, { wx: 0, wz: 0, hop: 0, jumpAt: 0.15 });
    this.hits = 0; offs.push(bus.on('damage_taken', (d) => { if (d.targetId === PLAYER && d.source === 'boss' && !d.drain) this.hits++; }));
  },
  piloting() { return G().run.phase === 'boss' && !!G().run.boss; },
  // the fight has started and the Vacuum is winding up a charge (its first, or the next)
  ready() { const B = G().run.boss; return !!B && B.state === 'charge' && !B.locked && B.stateT > 0.5; },
  // a player's read of the fight: of 16 ways to go, the one that keeps about 0.45 m off it (further while it sucks),
  // off a charge's lane, away from the arena's low walls, and close to the way it was already going; a hop as its
  // brushes or a spin come by
  pilot(dt) {
    const { run, player, input } = G(), B = run.boss, P = player.position, A = run.stage.boss;
    const want = B.state === 'suction' ? 0.65 : 0.45, hx = Math.sin(B.heading), hz = Math.cos(B.heading);
    let best = null, score = -Infinity;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, wx = Math.sin(a), wz = Math.cos(a), x = P.x + wx * 0.15, z = P.z + wz * 0.15;
      const bx = x - B.position.x, bz = z - B.position.z, d = Math.hypot(bx, bz);
      const wall = Math.min(x - A.arenaMin[0], A.arenaMax[0] - x, z - A.arenaMin[2], A.arenaMax[2] - z);
      let s = -Math.abs(d - want) * 4 - Math.max(0, 0.25 - wall) * 12 + (wx * this.wx + wz * this.wz) * 0.25;
      if (B.state === 'charge' && bx * hx + bz * hz > 0 && Math.abs(bx * hz - bz * hx) < B.r * 1.5) s -= 8;   // in front, inside the lane
      if (s > score) { score = s; best = [wx, wz]; }
    }
    [this.wx, this.wz] = best;
    const d = Math.hypot(P.x - B.position.x, P.z - B.position.z);
    this.hop -= dt;
    const ramming = B.state === 'charge' && B.locked && d - B.r < this.jumpAt;   // its lane tracks you while it winds up: hop it as it comes
    if ((ramming || ((B.state === 'brushes' || B.state === 'spin') && d < 0.38)) && player.grounded && this.hop <= 0) { input.jumpQueued = true; this.hop = 0.6; }
    steer(best[0], best[1], Math.atan2(P.x - B.position.x, P.z - B.position.z), 2.5, dt);
  },
  check() {
    const { run } = G();
    return ok(run.phase === 'boss' && run.boss && run.boss.hp < run.boss.maxHp && this.hits <= 2, { phase: run.phase, hp: run.boss?.hp, max: run.boss?.maxHp, hitsTaken: this.hits });
  },
});
