// Clips: short vertical scenes for social posts and the trailer, played in the real game by `node tools/clips.mjs`
// (frames + sound, ffmpeg), which fails a scene whose check() says its moment didn't happen. They live outside the
// game: not stories, not in Game checks, not served by the site. A scene's rolls are seeded by the name `clips/<name>`.
// A clip: setup() reaches the state through the game's own systems (like any story), the game plays on until
// ready() says the moment is about to start (the pre-roll, played but not filmed), then `secs` seconds are filmed
// with `keys` held, and check() says the moment really happened. The camera is one a player can reach with the
// mouse and wheel (camera.js minPitch..maxPitch, minDistance..maxDistance; `camera` an object or a function of the
// state the pre-roll left and of `wide`, true when filmed 16:9). No numbers are changed.
import { bus, PLAYER } from '/src/events.js';
import { G, fresh, give, near, offs, ok, spawn, spy, stub, tp, V } from '/src/stories/kit.js';
import { TREASURES, xpToNext } from '/src/stats.js';
import { CONTENT } from '/src/content.js';
import { CONFIG } from '/src/config.js';
import { showForceField } from '/src/forcefield.js';
import { buildCharacter, normalizeLook, drawnBigger } from '/src/character.js';
const CONTENT_NAME = (id) => CONTENT.enemies[id]?.name || id;

export const FPS = 30, STEPS = 2;   // filmed at 30 frames a second, the game stepped at 1/60 like every story
export const CLIPS = {};

// `keys`: [[from second, [held keys], jump?]] over the filmed seconds; `still`: seconds of a planned freeze (a blackout);
// `hud: true` keeps the game's HUD in the film; `music: false` films the effects and room tone only
export function clip(name, c) {
  CLIPS[name] = c;
}

// one game step (the filming tool swaps in one that keeps the sound in lockstep and waits for it)
export const tick = { step: () => G().GAME.step(1 / 60) };

// the setup and the pre-roll: returns the pre-roll's length in steps
export async function clipStart(name) {
  const c = CLIPS[name], { tpc, input } = G();
  c.filmT = c.lastBeat = undefined;   // (the film's clock: none in the pre-roll)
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
    if (menus.open && !menus._spin) document.querySelector('.jf-card')?.click();   // a pick that opens is taken, as a player would (once its reward spin is done)
    c.filmT = t + s / 60;
    if (c.pilot) c.pilot(1 / 60);
    await tick.step();
  }
  if (c.orbit) tpc.yaw += c.orbit / (c.secs * FPS);   // a slow turn, what dragging the mouse does
}

// --- the scenes

const VACUUM = {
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
};
clip('vacuum-charge', VACUUM);

// --- the trailer's scenes (docs/agents/map/tools.md, "The trailer"): real play filmed 16:9 with `--wide --no-music`,
// cut to bars of 128 BPM (1.875 s) by tools/trailer.mjs. Not loops, no HUD unless a scene asks, the jelly takes no hit.
export const BAR = 1.875;
// `look`: the jelly in a player's own customised look for this film (character.js OPTIONS), put back after the story
export const trailer = (name, c) => clip(name, { loop: false, music: false, ...c, ...(c.look && { setup() { c.setup.call(this); dress(c.look); } }) });
export function dress(look) {
  const { player } = G(), was = player.avatar.look, put = (l) => player.setAvatar(drawnBigger(buildCharacter(normalizeLook(l), CONFIG.player.height)));
  put({ ...was, ...look }); offs.push(() => put(was));
}
// looks players make, one per film so no two shots in a row share one
export const LOOKS = [
  { body: 'lion', color: '#ff5a4e', accent: '#ffd23a', top: 'crown', eyes: 'shades', pattern: 'stars', finish: 'neon' },
  { body: 'moon', color: '#b77bff', accent: '#4fb3ff', top: 'witch', eyes: 'stars', pattern: 'galaxy', finish: 'opal' },
  { body: 'crystal', color: '#37c6a8', accent: '#f4efe6', top: 'halo', eyes: 'big', pattern: 'glass', finish: 'glass' },
  { body: 'egg', color: '#ffa23a', accent: '#ff6fb5', top: 'chef', eyes: 'googly', pattern: 'spots', finish: 'gummy' },
  { body: 'nettle', color: '#ff6fb5', accent: '#ffd23a', top: 'partyhat', eyes: 'hearts', pattern: 'hearts', finish: 'pearl' },
  { body: 'gem', color: '#4fb3ff', accent: '#8ee07a', top: 'propeller', eyes: 'pixelshades', pattern: 'zigzag', finish: 'frost' },
  { body: 'box', color: '#8ee07a', accent: '#2a2a33', top: 'cowboy', eyes: 'angry', pattern: 'tabby', finish: 'gilded' },
  { body: 'lantern', color: '#ffd23a', accent: '#ff5a4e', top: 'horns', eyes: 'cyclops', pattern: 'lava', finish: 'obsidian' },
];
let dressed = 0;
const nextLook = () => LOOKS[dressed++ % LOOKS.length];
// a camera behind the jelly's way of travel, low and close (inside CONFIG.camera's range), eased by steer()
export const behind = (pitch, distance) => ({ pitch, distance });
// waypoints as a player's swim: head for the next one (keys), camera turning toward the heading no faster than a drag; true when the last is reached
// The trailer's beat (128 BPM) counted from the first filmed frame, so a shot cut on a beat keeps its hops on the music:
// on the step a beat starts, its number (else null); null in the pre-roll
export const BEAT = 60 / 128;
export function onBeat(c) {
  if (c.filmT === undefined) return null;
  const k = Math.floor(c.filmT / BEAT + 1e-6);
  if (k === c.lastBeat) return null;
  c.lastBeat = k; return k;
}
export function swim(pts, dt, { turn = 2.2, jump = 0, reach = 0.12 } = {}) {
  const { player, input } = G(), P = player.position;
  while (pts.length > 1 && Math.hypot(pts[0][0] - P.x, pts[0][1] - P.z) < reach) pts.shift();
  const [tx, tz] = pts[0], dx = tx - P.x, dz = tz - P.z, d = Math.hypot(dx, dz);
  steer(dx / (d || 1), dz / (d || 1), Math.atan2(dx, dz) + Math.PI, turn, dt);   // (yaw: the camera looks along -z of its yaw, so behind the jelly)
  if (jump && player.grounded && (swim.hop = (swim.hop || 0) - dt) <= 0) { input.jumpQueued = true; swim.hop = jump; }
  return pts.length === 1 && d < reach;
}

trailer('living-room-swim', {
  look: nextLook(),
  about: 'Trailer: the jelly swims out from under the couch and across the living room floor, the camera low and far behind it, the furniture towering (3.75 s, two bars).',
  secs: 2 * BAR,
  camera: () => behind(0.5, 0.9),
  setup() { fresh({ elites: false }); tp(1.8, 0.05, 1.9, Math.atan2(0.4, 0.7) + Math.PI); Object.assign(this, { pts: [[2.2, 2.6], [3.0, 3.1], [3.2, 3.9]], start: V(1.8, 0, 1.9) }); },
  ready() { return true; },
  pilot(dt) { swim(this.pts, dt); },
  check() { const P = G().player.position; return ok(Math.hypot(P.x - this.start.x, P.z - this.start.z) > 1.2, { at: [P.x, P.z].map((n) => +n.toFixed(2)) }); },
});

// the cold open: the Vacuum, angry, close up
trailer('cold-open', {
  ...VACUUM,
  about: 'Trailer cold open: close on the Vacuum as it ENRAGES (below half Health) and comes at the jelly, which dodges and hops it; the camera high and close so the arena\'s force field isn\'t behind it (7.5 s, no HUD, the default jelly).',
  secs: 4 * BAR,
  // close and looking down on it: the Vacuum and the floor fill the picture, not the arena's walls
  camera: () => ({ ...VACUUM.camera(), pitch: 0.85, distance: 0.42 }),
  // the film opens as it chases, about to cross half Health (a fight's middle, reached in setup: no numbers change)
  ready() { const B = G().run.boss; if (!(B && B.state === 'chase' && B.stateT < 1.6)) return false; B.hp = B.maxHp * B.def.skills.enrage.at - 1;
    G().run.bossWalls.forEach((m) => { if (m.userData.field) showForceField(m.userData.field, false); });   // (the arena's force field out of the picture, as Chan asked: its walls still stop the jelly)
    return true;
  },
  check() { const r = VACUUM.check.call(this), B = G().run.boss; return ok(r.ok && B.wasAngry, { ...r.info, enraged: !!B.wasAngry }); },
});

// bugs out of cover round the jelly, as the waves send them: `n` of `types` at 0.45 to 0.9 m, a few every 0.4 s
function crowd(c, types, n, perWave = 4) {
  const { enemies, player } = G();
  c.t = (c.t || 0);
  if (c.sent >= n || c.t < (c.sent / perWave) * 0.4) return;
  for (let i = 0; i < perWave && c.sent < n; i++, c.sent++) {
    const a = c.sent * 2.4 + 0.7, r = 0.45 + 0.1 * (c.sent % 5), e = spawn(types[c.sent % types.length], near(Math.sin(a) * r, Math.cos(a) * r));
    e.hold = false;
  }
}
// the jelly fights like a player: darts to a new spot every half second or so (away from the nearest bug, never far
// from `centre`), hops on every beat of the trailer's music (again in mid-air with Pen Spring), the camera turning after it
export function skirmish(c, dt, centre, r = 0.3) {
  const { player, input, enemies } = G(), P = player.position;
  c.dart = (c.dart ?? 0) - dt;
  if (c.dart <= 0 || !c.to || Math.hypot(c.to[0] - P.x, c.to[1] - P.z) < 0.05) {
    let near = null, best = Infinity;
    for (const e of enemies.list) { const d = Math.hypot(e.pos.x - P.x, e.pos.z - P.z); if (!e.dead && d < best) { best = d; near = e; } }
    let a = Math.random() * Math.PI * 2;
    if (near && best < 0.3) a = Math.atan2(P.x - near.pos.x, P.z - near.pos.z) + (Math.random() - 0.5) * 1.6;   // break away from it
    const d = 0.15 + Math.random() * 0.2;
    let x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d;
    const k = Math.hypot(x - centre[0], z - centre[1]); if (k > r) { x = centre[0] + (x - centre[0]) * r / k; z = centre[1] + (z - centre[1]) * r / k; }
    c.to = [x, z]; c.dart = 0.4 + Math.random() * 0.4;
  }
  swim([c.to], dt, { turn: 2.5, reach: 0.03 });
  if (onBeat(c) !== null) input.jumpQueued = true;   // a hop on every beat (a mid-air hop when it's still up)
}
const kills = (c) => { c.kills = 0; offs.push(bus.on('enemy_killed', () => { c.kills++; })); };

trailer('first-fight', {
  look: nextLook(),
  about: 'Trailer: the first fight. Cockroaches and Ants come in round the jelly, its bubbles pop them and XP flies in; the HUD stays (5.6 s).',
  secs: 3 * BAR, hud: true,
  camera: () => behind(0.55, 0.75),
  setup() { fresh({ elites: false }); tp(3.2, 0.05, 3.0, 0); loadout(); Object.assign(this, { sent: 0, t: 0, yaw0: undefined }); kills(this); },
  ready() { return true; },
  pilot(dt) { this.t += dt; crowd(this, ['roach', 'roach', 'ants'], 10); skirmish(this, dt, [3.2, 3.0], 0.35); moves(this, this.t, 3 * BAR, 'sweep'); },
  check() { return ok(this.kills >= 3, { kills: this.kills }); },
});

trailer('vent-treasure', {
  look: nextLook(),
  about: 'Trailer: the jelly steps on the vent by the coffee table, rides it up, and walks to a Treasure chest on the table top; the pick opens (7.5 s).',
  secs: 4 * BAR,
  camera: () => behind(0.6, 0.8),
  setup() {
    fresh({ elites: false }); const v = G().traversal.vents[1];
    tp(v.x + 0.5, 0.05, v.z + 0.35, Math.atan2(-0.5, -0.35) + Math.PI);
    G().run.placeTreasure(V(2.05, 0.46, 2.2), Infinity, 0.6);
    Object.assign(this, { pts: [[v.x, v.z]], phase: 0 }); this.taken = spy(G().run, 'treasureOpened');
  },
  ready() { return true; },
  pilot(dt) {
    const { player } = G(), v = G().traversal.vents[1];
    if (this.phase === 0 && player.position.y > 0.2) { this.phase = 1; this.pts = [[2.2, 2.3], [2.05, 2.2]]; }
    swim(this.pts, dt, { reach: this.phase ? 0.04 : 0.02 });
  },
  check() { return ok(this.phase === 1 && this.taken.length === 1, { phase: this.phase, taken: this.taken.length }); },
});

trailer('slot-spin', {
  look: nextLook(),
  about: 'Trailer: a Treasure chest\'s reward spin lands three Commons and one of them rolls on to a Rare, and the pick is taken; the HUD stays (1.9 s).',
  secs: BAR, hud: true,
  camera: () => behind(0.6, 0.8),
  setup() {
    fresh({ elites: false, spin: true }); tp(3.2, 0.05, 3.0, 0);
    const three = TREASURES.filter((t) => t.rarity === 'common' && G().run.takeable(t)).slice(0, 3);
    stub(G().run, 'rollChest', () => [...three]);
    G().run.pickTreasure();
  },
  ready() { return true; },
  pilot() {},
  check() { return ok(!!document.querySelector('.jf-modal') || G().menus.open === false, { open: G().menus.open }); },
});

trailer('stacked-wave', {
  look: nextLook(),
  about: 'Trailer: Normal Jelly with stacked Attack upgrades and Treasures clears a wave of 20 and levels up; the HUD stays (5.6 s).',
  secs: 3 * BAR, hud: true,
  camera: () => behind(0.55, 0.85),
  setup() {
    fresh({ elites: false, levels: true }); tp(3.2, 0.05, 3.0, 0);
    loadout();
    Object.assign(this, { sent: 0, t: 0, yaw0: undefined, lv: false, level: G().run.level }); kills(this);
  },
  ready() { return true; },
  pilot(dt) {
    const { run } = G(); this.t += dt;
    crowd(this, ['roach', 'ants', 'roach'], 20, 10); skirmish(this, dt, [3.2, 3.0], 0.4); moves(this, this.t, 3 * BAR, 'crane');
    if (!this.lv && this.kills >= 6) { this.lv = true; run.gainXp(Math.max(1, Math.ceil(xpToNext(run.level) - run.xp))); }
  },
  check() { return ok(this.kills >= 6 && G().run.level > this.level, { kills: this.kills, level: G().run.level, was: this.level }); },
});

// one jelly type: it stands at the same spot, a line of 6 bugs in front, and its attack goes at them
for (const type of ['fire', 'lightning', 'ice', 'poison', 'wind', 'glitter', 'prism', 'tentacle']) {
  trailer(`type-${type}`, {
    about: `Trailer: the ${type} jelly's attack against a line of six Cockroaches in front of it (1.9 s, one bar).`,
    secs: BAR,
    camera: (wide) => behind(0.55, wide ? 0.7 : 0.55),
    setup() {
      fresh({ elites: false, types: type }); tp(3.2, 0.05, 3.0, 0);
      this.n = 0; this.bugs = [0, 1, 2, 3, 4, 5].map((i) => spawn('roach', near(0.02 * (i % 2 ? 1 : -1), -(type === 'tentacle' ? 0.08 + 0.04 * i : 0.2 + 0.1 * i)), { still: true, hp: 4 }));
    },
    ready() { return ++this.n > 45; },   // (the attack has found its first bug)
    pilot() { G().input.keys = new Set([Math.floor(G().run.t * 2) % 2 ? 'KeyA' : 'KeyD']); },   // a slow sway, about the same spot
    check() { const dead = this.bugs.filter((e) => e.hp <= 0 || e.dead).length, hit = this.bugs.filter((e) => e.hp < e.maxHp || e.dead).length; return ok(dead >= 1 && hit >= (type === 'poison' ? 1 : 2), { dead, hit }); },   // (some types hurt over time: one dead, two touched (the Poison shot is one bug at a time))
  });
}

// Camera moves a player makes with the mouse and wheel, inside CONFIG.camera's range: `spin` rad/s round the jelly,
// pitch and distance eased from the first to the second value over the filmed seconds
export const MOVES = {
  sweep: { spin: 0.9, pitch: [0.5, 0.5], dist: [0.88, 0.5] },    // a low orbit that pushes in
  crane: { spin: 0.35, pitch: [1.15, 0.55], dist: [0.9, 0.6] },  // from high above down to the jelly's level
  whip: { spin: -1.4, pitch: [0.62, 0.47], dist: [0.62, 0.45] },  // a fast turn round it, close
  pull: { spin: 0.5, pitch: [0.5, 0.85], dist: [0.4, 0.9] },     // close on the jelly, pulling out to show the crowd
  top: { spin: 0.7, pitch: [1.25, 0.95], dist: [0.8, 0.6] },     // looking down from above, turning: for tight rooms, where a low camera sees through walls
};
// put the camera where `move` has it `t` s into a `secs` s film (after the pilot's steer, which only nudges the yaw)
export function moves(c, t, secs, move) {
  const { tpc } = G(), m = MOVES[move], k = Math.min(1, t / secs), e = k * k * (3 - 2 * k);
  c.yaw0 ??= tpc.yaw;
  tpc.yaw = c.yaw0 + m.spin * t;
  tpc.pitch = m.pitch[0] + (m.pitch[1] - m.pitch[0]) * e;
  tpc.distance = m.dist[0] + (m.dist[1] - m.dist[0]) * e;
}
// A run's worth of Treasures you can see working (orbiting lights, chords, bombs, marbles, the glow stick…), given through the
// game's own Treasure list, and two Attack upgrades: what a jelly late in a good run has
export function loadout() {
  const { run } = G();
  run.upgrades.push('popcorn', 'doubleBubble');
  give('penSpring', 'fairyLights', 'glowStick', 'guitarPick', 'bathBomb', 'marble', 'legoBrick', 'remote', 'iceCube', 'trophy', 'magnifier', 'rollerSkate', 'lemon', 'lemon', 'chili', 'bubbleWand', 'thumbtack');
}
// the bugs of each act, as content/waves.kdl sends them
const ACT_BUGS = { 1: ['roach', 'ants', 'mosquito', 'lanternfly'], 2: ['housefly', 'spider', 'millipede', 'ladybug'], 3: ['dragonfly', 'mantis', 'beetle'], 4: ['firefly', 'butterfly', 'cicada'] };
// a fight in act `act`: `n` of `kinds` come out round the jelly, a few at a time, and go for it with their real attacks; the
// jelly, loaded with Treasures, kites round and fights back; filmed once they're in (after `wait` s)
function brawl(name, { act, kinds, n, about, secs = 2 * BAR, wait = 1.25, camera = behind(0.5, 0.65), per = 3, r = 0.25, move = null, at = null }) {
  trailer(name, {
    about, act, secs, camera: () => camera, look: nextLook(),
    setup() {
      fresh({ elites: false }); const s = at ? [at[0], 0, at[1]] : G().run.stage.start; tp(s[0], (s[1] || 0) + 0.05, s[2], 0); loadout();
      Object.assign(this, { sent: 0, t: 0, n: 0, ft: 0, yaw0: undefined, c: [s[0], s[2]], a: undefined }); this.hits = 0; kills(this);
      offs.push(bus.on('enemy_hit', (d) => { if (G().enemies.list.some((e) => e.id === d.targetId && kinds.includes(e.type))) this.hits++; }));
    },
    piloting() { return true; },
    ready() { return ++this.n > wait * 60; },
    pilot(dt) {
      this.t += dt; crowd(this, kinds, n, per); skirmish(this, dt, this.c, r + 0.1);
      if (move && this.n > wait * 60) { moves(this, this.ft, secs, move); this.ft += dt; }   // (filming)
    },
    check() { return ok(this.hits >= 3, { hits: this.hits, kills: this.kills }); },
  });
}
// act 2's hall is narrow: a tighter circle and a higher, closer camera so the walls and the plant stand don't fill the view
// act 2's hall is tight: looked down on from above, so the camera isn't behind walls and cupboards (faded see-through);
// act 4 fights in the open living room, away from the stage door's force field
const ROOM = { 2: { camera: behind(1.2, 0.7), r: 0.15, move: 'top' }, 4: { at: [3.2, 3.0] } };
const MOVE_OF = ['sweep', 'crane', 'whip', 'pull'], HORDE_MOVE = { 1: 'sweep', 2: 'crane', 3: 'whip', 4: 'pull' };
let nth = 0;
for (const [act, kinds] of Object.entries(ACT_BUGS)) {
  brawl(`horde-act${act}`, { act: +act, kinds, n: 16, per: 4, secs: 3 * BAR, wait: act === '1' ? 2.4 : 1.6, camera: behind(0.6, 0.85), r: 0.3, move: HORDE_MOVE[act], ...ROOM[act],
    about: `Trailer: a horde of act ${act}'s bugs (${kinds.map(CONTENT_NAME).join(', ')}) round a jelly loaded with Treasures; it kites and clears them (5.6 s).` });
  for (const kind of kinds) if (kind !== 'roach' && kind !== 'ants')
    brawl(`bug-${kind}`, { act: +act, kinds: [kind], n: 5, move: MOVE_OF[nth++ % 4], ...ROOM[act], about: `Trailer: five ${CONTENT_NAME(kind)}s come at a jelly loaded with Treasures in act ${act}, with their real attacks, and it fights back (3.75 s).` });
}

// Calm wide shots for the trailer's opening bars: the jelly (the default look) swims and hops through an empty room along
// `pts`, the camera at the far end of the wheel's range and low so the room shows, drifting slowly round from `yaw`
function roam(name, { act, about, pts, yaw, drift = 0.12, pitch = 0.5 }) {
  trailer(name, {
    about, act, secs: 2 * BAR,
    camera: () => ({ pitch, distance: 0.9, yaw }),
    setup() { fresh({ elites: false }); const [x, z] = pts[0]; tp(x, 0.05, z, yaw); Object.assign(G().tpc, { pitch, distance: 0.9 }); Object.assign(this, { left: pts.slice(1).map((p) => [...p]), t: 0, n: 0, from: [x, z] }); },
    ready() { return ++this.n > 45; },   // (the camera has eased out to where it starts)
    pilot(dt) { swim(this.left, dt, { reach: 0.08 }); { const b = onBeat(this); if (b !== null && b % 2 === 0) G().input.jumpQueued = true; } this.t += dt; G().tpc.yaw = yaw + drift * this.t; },   // a hop every other beat
    check() { const P = G().player.position; return ok(Math.hypot(P.x - this.from[0], P.z - this.from[1]) > 0.5, { at: [+P.x.toFixed(2), +P.z.toFixed(2)] }); },
  });
}
roam('roam-bedroom', { act: 3, yaw: Math.PI / 2, pts: [[0.95, 8.75], [0.4, 8.85], [-0.3, 8.8], [-0.9, 8.75]],
  about: 'Trailer: the bedroom seen from its door, looking in; the jelly swims and hops in across the empty room (3.75 s).' });
roam('roam-livingroom', { act: 1, yaw: Math.PI / 4, pts: [[4.0, 3.7], [3.5, 3.1], [3.1, 2.5], [2.9, 2.1]],
  about: 'Trailer: the empty living room at midnight, the jelly swimming and hopping across it toward the sofa (3.75 s).' });
roam('roam-hall', { act: 2, yaw: 0, pts: [[2.75, 8.4], [2.75, 7.4], [2.7, 6.4], [2.7, 5.6]],
  about: 'Trailer: down the empty hallway, the jelly swimming and hopping toward the living room (3.75 s).' });

// a land of the new world: its page is its own address (`query`)
clip('seed-to-treasure', {
  query: '?jungle=7', prerollMax: 17, loop: false, music: false, secs: 10,
  about: 'The jungle: a ball of gold light leaves the Elderbell, beats its way down a root and past the jelly, and the corruption closes over the Treasure where it ends (10 s).',
  camera: () => behind(0.62, 0.95),
  setup() {
    fresh({ elites: false, treasures: true }); const { run, APT } = G(), J = APT.jungle;
    tp(0.89, J.land.at(0.89, 0.12) + 0.01, 0.12, 0); run.t = 50; run.treasureTimesLeft = [65]; G().tpc.yaw = Math.atan2(0.89, 0.12) + 0.1;
    run.sown = { spot: run.spots.reduce((a, b) => (Math.hypot(b.at[0] - 3, b.at[2] - 0.7) < Math.hypot(a.at[0] - 3, a.at[2] - 0.7) ? b : a)), at: 0 };   // (one of the land's own places, on the far side of the jelly from her) this.sent = J.sower.sent;
  },
  ready() { return G().APT.jungle.sower.sent > this.sent; },
  pilot(dt) {   // the player sees it go by, turns after it and follows
    const { run, player, APT } = G(), S = APT.jungle.sower, P = player.position, to = (run.blight.active ? run.blight.pos : null) || (S.on ? S.head(this.head ||= V(0, 0, 0)) : null);
    if (!to) return steer(0, 0, undefined, 0, dt);
    const x = to.x - P.x, z = to.z - P.z, go = S.t > 3.6 ? 1 : 0; steer(x * go, z * go, Math.atan2(-x, -z), 1.5, dt);
  },
  check() { const b = G().run.blight; return ok(b.active || b.hp < 4, { stands: b.active }); },
});

// what the corruption grows over a Treasure: the jelly comes up to it and breaks it with its own attack; its bugs come out, and the Treasure is left
for (const world of ['jungle', 'mire', 'shore', 'coast']) clip(`corrupted-${world}`, {
  query: `?${world}=7`, loop: false, secs: 8,
  about: `The ${world}: the jelly swims up to what the corruption grew over a Treasure and breaks it in four hits; out come its bugs, and the Treasure stays (8 s).`,
  camera: () => behind(0.5, 1.15),
  setup() {
    fresh({ elites: false, treasures: true }); const { run, APT, tpc } = G(), at = run.spots.filter((p) => Math.hypot(p.at[0], p.at[2]) > 1.2 && Math.hypot(p.at[0], p.at[2]) < 3)[2], x = at.at[0] + 0.62, z = at.at[2] + 0.3;
    tp(x, APT.jungle.land.at(x, z) + 0.01, z, 0); tpc.yaw = Math.atan2(0.62, 0.3); run.t = 30; run.treasureTimesLeft = [30]; run.sown = { spot: at, at: 30 };
  },
  ready: () => G().run.blight.active,
  pilot(dt) { const { run, player } = G(), b = run.blight, P = player.position, x = b.position.x - P.x, z = b.position.z - P.z, d = Math.hypot(x, z), go = b.hp && d > 0.32 ? 0.7 : b.hp ? 0 : d < 0.6 ? -0.8 : 0; steer(x / d * go, z / d * go, undefined, 0, dt); },
  check() { const { run } = G(); return ok(!run.blight.active && run.roomTreasures.some((t) => t.active), { hits: 4 - run.blight.hp }); },
});

// ... and in the lands after: it comes in over the edge along the Elderbell's root, and on into the land (10 s each)
for (const [world, along, on] of [['mire', 2.4, 2.4], ['shore', 2.2, 2.4], ['coast', 2.2, 2.4]]) clip(`seed-to-treasure-${world}`, {
  query: `?${world}=7`, prerollMax: 17, loop: false, music: false, secs: 10,
  about: `The ${world}: a ball of gold light comes in along the Elderbell's root, beats its way past the jelly, and the corruption closes over the Treasure where it stops (10 s).`,
  camera: () => behind(0.62, 0.95),
  setup() {
    fresh({ elites: false, treasures: true }); const { run, APT } = G(), J = APT.jungle, way = J.sower.roads[0], i = way.S.findIndex((s) => s > along), [x, z] = way.line[i], [a, b] = way.line[Math.max(0, i - 20)], l = Math.hypot(x - a, z - b), X = x + (z - b) / l * 0.3, Z = z - (x - a) / l * 0.3;
    tp(X, J.land.at(X, Z) + 0.01, Z, 0); run.t = 50; run.treasureTimesLeft = [65]; G().tpc.yaw = Math.atan2(X - a, Z - b); this.sent = J.sower.sent; this.seen = false;
    const to = [X + (x - a) / l * on, Z + (z - b) / l * on], off = (s) => Math.hypot(s.at[0] - to[0], s.at[2] - to[1]); run.sown = { spot: run.spots.reduce((p, q) => (off(q) < off(p) ? q : p)), at: 0 };
  },
  ready() { const S = G().APT.jungle.sower; return S.sent > this.sent && Math.hypot(S.head(this.head ||= V(0, 0, 0)).x - G().player.position.x, this.head.z - G().player.position.z) < 1; },
  pilot(dt) {
    const { run, player, APT } = G(), S = APT.jungle.sower, P = player.position, pod = run.blight.active || run.blight.hp ? run.blight.pos : null, to = pod || (S.on ? S.head(this.head ||= V(0, 0, 0)) : null);
    this.seen ||= !!pod; if (!to) return steer(0, 0, undefined, 0, dt);
    const x = to.x - P.x, z = to.z - P.z, go = pod || (S.t * S.speed > along + 0.6) ? 1 : 0; steer(x * go, z * go, Math.atan2(-x, -z), 1.5, dt);
  },
  check() { return ok(this.seen, { treasure: this.seen }); },   // (the jelly may have it by now)
});
