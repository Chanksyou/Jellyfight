// The shared kit for the stories (src/stories/<area>.js): the helpers every area uses, STORIES and
// the `story` / `act2` / `act3` / `phone` ways to add one. src/stories.js imports the areas in order.
import { loadScans } from '../jungle-textures.js';
import * as THREE from 'three';
import { bus, PLAYER } from '../events.js';
import { ENEMY_WORDS, elementParams } from '../words.js';
import { CONTENT, withBadNight } from '../content.js';
import { PUFF, SPREAD } from '../spray.js';
import { BASE_STATS, xpToNext } from '../stats.js';
import { FirstRun, PLAYED_KEY, TAUGHT_KEY } from '../first-run.js';
import { DEATHS_KEY } from '../deaths.js';
import { SEEN_JELLIES_KEY, TYPE_PICK } from '../jelly-types.js';
import { BEST_KEY } from '../leaderboard.js';
import { FEATS_KEY, PEARLS_KEY } from '../cosmetics.js';
import { FOUND_KEY } from '../collection.js';
import { STAGES } from '../stages.js';
import { hostile, TeleMaterial, VolumeMaterial } from '../vfx.js';
import { juice } from '../juice.js';
import { LOOK } from '../look.js';
import { audio, cueLog, freeVoices, loadPack, setMuted, sfx, takeFrom, unlock, wantPacks } from '../sfx.js';
import { ATTACKS as ELITE_ATTACKS } from '../elites.js';
import { ATTACKS as VACUUM_ATTACKS } from '../vacuum.js';
import { ATTACKS as CLOG_ATTACKS } from '../clog.js';
import { ATTACKS as SHARK_ATTACKS } from '../shark.js';
import { ATTACKS as ENCORE_ATTACKS } from '../encore.js';
import { ARENA } from '../farbell-tide.js';

// Call before each step of a story that may run past 180 s: the Boss would come then, and a well Elite goes with it
export const stayNight = () => { const { run } = G(); run.t = Math.min(run.t, 170); };

export const BASE_FIRE_RATE = BASE_STATS.fireRate;
export const G = () => window;                       // main.js puts the game objects on window
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const r3 = (v) => [v.x, v.y, v.z].map((n) => +n.toFixed(3));
const patched = [];
// replace a method for this story only (fresh() puts every one back)
export function stub(obj, key, fn) {
  patched.push([obj, key, Object.prototype.hasOwnProperty.call(obj, key), obj[key]]);
  obj[key] = fn;
}
// Play as a returning (or a first-time) player with this save, until back() (the returned function)
// puts the real one back: whether they've played, their lifetime feats (cosmetics.js) and their Treasure
// book (collection.js). A returning player has every jelly type open (jelly-types.js typeLock) unless
// the story gives its own feats or book; a first-time player has nothing
export function asPlayer(returning, { feats = null, book = null } = {}) {
  const keys = [PLAYED_KEY, BEST_KEY, FEATS_KEY, FOUND_KEY, PEARLS_KEY, SEEN_JELLIES_KEY], was = keys.map((k) => localStorage.getItem(k));
  keys.forEach((k) => localStorage.removeItem(k));
  if (returning) {
    localStorage.setItem(PLAYED_KEY, '1');
    if (!feats && !book) { feats = { elites: 15 }; book = { bosses: STAGES.map((st) => st.boss.kind) }; }
  }
  if (feats) localStorage.setItem(FEATS_KEY, JSON.stringify(feats));
  if (book) localStorage.setItem(FOUND_KEY, JSON.stringify(book));
  return () => keys.forEach((k, i) => (was[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, was[i])));
}
// "Where will you wake?" opens a moment after the jelly pick's Play: wait for it, and take a world ('apartment', 'wild') if one is named
export async function toWorld(id = null) {
  for (let i = 0; i < 200 && !window.worlds?.isOpen; i++) await new Promise((r) => setTimeout(r, 25));
  window.worlds.openedAt = -1e4;   // (past the moment it lets a double tap go)
  if (id) { const { calm } = window.worlds; window.worlds.calm = () => true; window.worlds.choose(id); window.worlds.calm = calm; }
}
// stub obj[key] with a pass-through that logs each call's arguments in the returned list
export function spy(obj, key) { const log = [], real = obj[key]; stub(obj, key, function (...a) { log.push(a); return real.apply(this, a); }); return log; }
export const offs = [];
// record every payload of a bus event during this story (stopped by fresh/restore)
export function record(type) { const log = []; offs.push(bus.on(type, (p) => log.push(p))); return log; }
export function restore() {
  while (offs.length) offs.pop()();
  while (patched.length) {
    const [obj, key, own, old] = patched.pop();
    if (own) obj[key] = old; else delete obj[key];
  }
}
// A clean run with the noise switched off: no waves, no scheduled treasures, no level-ups, no dying
// (each can be turned back on), the reward spin off, and the start pick skipped. types: '<id>'
// starts the run as that type (src/jelly-types.js); left out, Normal.
export function fresh({ waves = false, treasures = false, hurt = false, levels = false, elites = true, bubbles = true, lash = true, firstRun = false, stops = false, types = null, spin = false, weather = false } = {}) {   // stops: a first run's stop cards (first-run.js) are on; else they are skipped
  const { run, menus, enemies, mainMenu } = G();
  restore();
  freeVoices();   // every recorded voice free (sfx.js)
  TYPE_PICK.start = types || 'normal';
  mainMenu.restore(); mainMenu.cancelLaunch();
  window.worlds?.close();
  mainMenu.home = false;
  mainMenu.overlay.classList.remove('menu-home');   // stories enter gameplay without the title transition
  document.getElementById('g-over').hidden = true;   // the game doesn't step behind the pause menu
  menus.close();
  run.start();
  G().teach.close();   // (a card left open by the last story)
  run.bubbles.hit = 1;   // (nor does the last story's jelly type weigh on shots fired before the first step: bubbles.update sets it)
  G().input.jumpQueued = false; G().player.jumpBuffered = 0;   // (nor does a hop the last story asked for come in this one)
  // the Paleshore's tide and lightning come by the shore's clock, which runs on from story to story: they stay away, unless the story is about them
  if (!weather) for (const { tide, bolt, thins } of G().APT.jungle?.parts || []) { if (thins) { tide.clear(); stub(tide, 'start', () => {}); } if (bolt) { bolt.clear(); stub(bolt, 'pick', () => null); } }
  G().APT.jungle?.rise?.reset();      // (the ground the Stillclaw's fight lifted lies as it was: the game puts it back at the first step, which a story that only reads the land never takes)
  G().APT.jungle?.holdBack?.(!weather);   // (and the coast's hazards: coast.js)
  localStorage.removeItem(TAUGHT_KEY);
  if (run.stage.id === 1) stub(run.stage, 'power', 1);   // stories check exact damage: act 1 takes 80% (stage1.js power), proved by act1/hits-take-80-percent
  for (const k of ['bugPower', 'bossPower']) if (run.stage[k]) stub(run.stage, k, 1);   // (and the new world's bugs and Bosses hit as their act's do, proved by */bugs-are-act-Ns)
  run.firstRun = new FirstRun(firstRun);   // a player's first run, or (by default) any other run
  run.firstRun.skipped = firstRun && !stops;   // (its stop cards stay out of the way of stories about other things)
  G().touch.setTurnHint(firstRun);         // the camera-turn hint (touch.js) as a new player sees it, else gone
  run.startPicked = !firstRun;          // the start pick is skipped, unless the story is about it
  run.ventHinted = true;                // the first-vent line (run.js) is off, unless the story is about it
  menus.close();
  if (!spin) stub(menus, 'spinOn', false);   // the reward spin (spin-screen.js) is off, so picks open as they always have
  if (!waves) stub(run, 'spawnWaves', () => {});
  if (!treasures) stub(run, 'scheduleTreasures', () => {});   // elites' chests still work
  if (!hurt) stub(run, 'hurt', () => {});
  if (!levels) stub(run, 'levelUp', () => {});
  if (!bubbles) stub(run.bubbles, 'update', () => {});
  if (!lash) stub(run.lash, 'update', () => {});
  const shower = G().APT.jungle?.rain; if (shower) { shower.clear(); shower.wait = Infinity; }   // (it rains only in the stories about rain)
  const sigh = G().APT.jungle?.sigh; if (sigh) { sigh.still(); sigh.wait = Infinity; }     // (nor does the bog's Underbell let a deep breath go: mire-air.js)
  enemies.clear();
  if (!elites) run.elites.clear();
  else run.elites.start(run.stage.elites);
}
// play() as someone who has died like this before, newest first: a list of [jelly type, bell's colour, arms' colour, { by, place }] (deaths.js). The real memory is put back after
export function withDead(list, play) {
  const was = localStorage.getItem(DEATHS_KEY);
  localStorage.setItem(DEATHS_KEY, JSON.stringify({ n: list.length, last: list.map(([jelly, color, accent, more], i) => ({ t: 1000 - i, place: 'jungle', by: null, jelly, look: { color, accent }, ...more })) }));
  try { return play(); } finally { if (was === null) localStorage.removeItem(DEATHS_KEY); else localStorage.setItem(DEATHS_KEY, was); }
}
// put the jelly somewhere (feet on the ground below) and face the camera along yaw
export function tp(x, y, z, yaw) {
  const { world, player, tpc } = G();
  world.focus(V(x, y, z), 1);
  world._focusAge = Infinity;
  player.spawn(V(x, y, z));
  player.snapToGround(0.3);
  tpc.snapTo(player.position);
  if (yaw !== undefined) tpc.yaw = yaw;
}
// step the game n frames; `until(i)` stops it early the first frame it returns anything truthy
export const step = (n, until) => { for (let i = 0; i < n; i++) { G().GAME.step(1 / 60); if (until && until(i)) return i; } return n; };
// the chest a beaten Elite left goes: a story that walks the jelly about there would open it, and its pick stops the game
export const noChests = () => { for (const t of G().run.roomTreasures) t.hide(); };
// hold keys for some seconds (jumpEvery: queue a jump every n frames); picks any card that opens
export function sim(secs, keys = [], jumpEvery = 0) {
  const { input, menus, player } = G();
  input.keys = new Set(keys);
  step(Math.round(secs * 60), (i) => {
    if (jumpEvery && i % jumpEvery === 0) input.jumpQueued = true;
    if (menus.open) document.querySelector('.jf-card')?.click();
  });
  input.keys = new Set();
  return { pos: r3(player.position), grounded: player.grounded };
}
export const spawn = (type, at, { still = false, hp } = {}) => {
  const e = G().enemies.spawn(type, at);
  e.spawnT = 1;
  if (still) e.hold = true;           // its behaviour words don't run: it just stands there
  if (hp) e.hp = e.maxHp = hp;
  return e;
};
export const ok = (pass, info = {}) => ({ ok: !!pass, info });
// Build and draw one of each kind, as a load that warms them does (main.js warmUp warms only the page's
// own act): its shaders compile, and its first model build (which draws on Math.random) is behind it
export function prebuilt(kinds) {
  const { enemies, batcher, GAME } = G();
  const es = kinds.map((k) => enemies.spawn(k, near(0, 0.3)));
  batcher.sync(); GAME.render();
  es.forEach((e) => enemies.kill(e, true));
  enemies.list = enemies.list.filter((e) => !es.includes(e));
}

// The apartment holds still (static-batch.js freeze): a piece moved without markMoved keeps stale
// matrices, drawn and solid where it was. The runner checks this after every story; it names the
// first such piece (or its nearest named parent), or returns ''.
const _still = new THREE.Matrix4();
const sameMatrix = (a, b) => a.elements.every((v, i) => Math.abs(v - b.elements[i]) < 1e-5 * Math.max(1, Math.abs(v)));
export function stillMismatch() {
  const root = G().APT?.root;
  if (!root?.userData.frozen) return '';
  let bad = null;
  const { statics } = G();
  statics.sync();   // as a frame would: a piece moved with markMoved takes its batch copy along; one moved without it doesn't
  for (const b of statics.batches) for (const p of b.pieces) if (!bad && p.inBatch && !sameMatrix(p.mesh.matrixWorld, p.matrix)) bad = p.mesh;
  root.traverse((o) => {
    if (bad) return;
    if (o.matrixAutoUpdate && !sameMatrix(_still.compose(o.position, o.quaternion, o.scale), o.matrix)) bad = o;
    else if (!sameMatrix(o.parent ? _still.multiplyMatrices(o.parent.matrixWorld, o.matrix) : o.matrix, o.matrixWorld)) bad = o;
  });
  const { world, player } = G();   // and the collision world never kept a piece's old place (collision.js focus re-checks frozen pieces only after markMoved)
  if (!bad && world) { world.focus(player.position, 0); world.colliders.forEach((m, i) => { if (!bad && !sameMatrix(world.sweepBounds[i].matrix, m.matrixWorld)) bad = m; }); }
  let named = bad;
  while (named && !named.name) named = named.parent;
  return bad ? named?.name || bad.type : '';
}
// spy on an attack's feedback for this story (after fresh()): every juice.feel step, where each
// fx.impact and fx.splat went, and which sfx voices played
export function feelSpy(fx = G().run.elites.fx) {
  const log = { feels: [], impacts: [], splats: [], sounds: [] };
  const spy = (obj, key, put) => { const f = obj[key]; stub(obj, key, function (...a) { put(...a); return f.apply(this, a); }); };
  spy(juice, 'feel', (k) => log.feels.push(k));
  spy(fx, 'impact', (p) => log.impacts.push(p.clone()));
  spy(fx, 'splat', (p) => log.splats.push(p.clone()));
  for (const [k, f] of Object.entries(sfx)) if (typeof f === 'function') spy(sfx, k, () => log.sounds.push(k));
  // an impact within `d` m of `p` (seen from index `from` on)
  log.near = (p, d = 0.06, from = 0) => log.impacts.slice(from).some((q) => q.distanceTo(p) < d);
  return log;
}
export const STORIES = {};
export const story = (name, s) => { STORIES[name] = s; };

// how often `cue` plays as an Elite is hit: with no hits (2 s), on one hit, and in 5 s of a hit every 4 frames, at each frame
// rate; then again after its fight starts over
export function hurtCues(start, cue) {
  const { GAME } = G(), out = {};
  for (const fps of [60, 30, 'again']) {
    const e = start(null); if (fps === 'again') { e.brain.hurtAt = 1e3; e.brain.reset(); } e.cool = 1e9; e.hp = e.maxHp = 1e9; const log = cueLog(() => 0), run = (secs, every) => { const n = log.length; for (let i = 0; i < secs * (fps === 30 ? 30 : 60); i++) { if (every && i % every === 0) e.damage(1); GAME.step(fps === 30 ? 1 / 30 : 1 / 60); } return log.slice(n).filter((x) => x.cue === cue).length; };
    step(fps === 'again' ? 200 : 0); out[fps] = [run(2, 0), run(1, 1e9), run(5, 4)]; cueLog(null);
  }
  return { ...out, good: Object.values(out).every(([none, one, many]) => none === 0 && one === 1 && many >= 7 && many <= 10) };
}

// ------------------------------------------------------------------ shared by more than one area
// collapsing onto the jelly. The tour: the act's start, every vent's landing spot (the raised
// fixtures where the elites are) and the nearest wall or furniture in 8 directions from the
// start, at 16 headings each; then a slow full turn at each spot for sudden jumps.
export function cameraSpots(extra = []) {
  const { traversal, run, world } = G(), s = run.stage.start, spots = [[s[0], 0.05, s[2]], ...extra];
  for (const v of traversal.vents) spots.push([v.land[0], v.land[1] + 0.05, v.land[2]]);
  const o = V(s[0], 0.03, s[2]);
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4, d = V(Math.sin(a), 0, Math.cos(a)), h = world.castAll(o, d, 3);
    if (h && h.distance > 0.15) spots.push([o.x + d.x * (h.distance - 0.07), 0.05, o.z + d.z * (h.distance - 0.07)]);
  }
  return spots;
}
export function cameraTour(spots) {
  const { tpc, world, APT } = G(), cam = tpc.camera.position, last = V(0, 0, 0), toCam = V(0, 0, 0), seen = new Set();
  G().GAME.compile();   // (whatever an earlier story left in the scene is built first: only the tour's own are counted, as attack/wind-gust-feel does)
  const F = tpc.fight, want = F ? [F.pitch, F.distance] : [tpc.pitch, tpc.distance], before = new Set(APT.renderer.info.programs);
  let moved = 0, blocked = 0, jumps = 0, maxJump = 0, views = 0, pulled = 0;
  // the shaders the room and what the camera fades in it use (its see-through copies): not a jelly model an earlier
  // story left outside the room, nor a preview's or portrait's that finishes building meanwhile
  const props = APT.renderer.properties, used = new Set(), mine = (o) => { if (o.material) for (const m of [].concat(o.material)) { const p = props.get(m).currentProgram; if (p) used.add(p); } };
  const use = () => { APT.root.traverse(mine); for (const m of tpc.over) mine(m); };
  for (const p of spots) {
    for (let k = 0; k < 16; k++) {
      // build the shaders this view needs (see-through copies included) without drawing it: in a
      // software GPU, 240 queued draws became a minutes-long stall a story or two later (#7)
      tp(...p, (k * Math.PI) / 8); step(30); G().batcher.sync(); G().GAME.compile(); use(); views++;
      // moved: anything but a wall's clearance (tpc.pull) or the kitchen's steeper tilt (tpc.lift) changed the view (a fight view: eased in)
      if (Math.abs(cam.distanceTo(tpc.focus) - want[1] + tpc.pull) > 1e-3 || Math.abs(tpc.viewPitch - Math.min(tpc.cfg.maxPitch, want[0] + tpc.cfg.fixtureLift * tpc.lift)) > 1e-3) moved++;
      if (tpc.pull > 1e-3) pulled++;
      for (const m of tpc.over) seen.add(m.name);
      const len = toCam.subVectors(cam, tpc.focus).length();
      if (world.cast(tpc.focus, toCam.normalize(), len, tpc.over)) blocked++;   // something solid left between the jelly and the camera
    }
    tp(...p, 0); step(20); last.copy(cam);
    for (let i = 0; i < 240; i++) {
      tpc.yaw += (Math.PI * 2) / 240;
      const was = tpc.pull;
      tpc.update(1 / 60, { x: 0, y: 0, wheel: 0 }, G().player.position);
      const j = cam.distanceTo(last); last.copy(cam);
      const snap = j - Math.abs(tpc.pull - was);   // what the wall's clearance doesn't account for
      if (snap > 0.05) jumps++;   // a snap: turning moves it under 2 cm a frame
      maxJump = Math.max(maxJump, snap);
    }
  }
  const newShaders = APT.renderer.info.programs.filter((p) => !before.has(p) && used.has(p)).length;
  return { views, moved, pulled, blocked, jumps, maxJump: +maxJump.toFixed(3), newShaders, seeThrough: [...seen] };
}
// Turn fast, flick about, jump, move and ride a vent at `spots`, watching how far in the camera moves each frame
// (cameraTour leaves that out). `free`: steps past the glide's cap with no wall where the lens was; `late`: the most
// a wall moved it at once on a steady turn (`lateFlick`: on a flick); `crossed`: frames with a wall between the jelly and the lens; `cuts`: a new place not framed at once.
export const cameraGlide = (spots) => ({
  about: 'Turning at up to 7 rad/s, flicking the view about, jumping and swimming beside walls, doors and furniture, the camera glides in ahead of what is about to be in the way: no more than --camera-clear-speed a frame, unless a wall is reached sooner than that, and never over 12 cm at once on a steady turn; a jump alone moves it no faster than a glide. The lens never crosses a wall, floor or ceiling, on a vent ride too, and a teleport beside a wall is framed on its first frame.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { tpc, world, player, input, traversal } = G(), c = tpc.cfg, cam = tpc.camera.position, none = { x: 0, y: 0, wheel: 0 };
    const cap = c.clearSpeed / 60 + 0.01, dir = V(0, 0, 0), side = V(0, 0, 0), up = V(0, 0, 0), end = V(0, 0, 0), m = c.clearMargin;
    const s = { frames: 0, glided: 0, free: 0, late: 0, lateFlick: 0, crossed: 0, cuts: 0, bump: 0, rode: 0 };
    let last = null;
    const wallAt = (far) => {   // a wall within the lens' margin at this distance
      side.crossVectors(dir, V(0, 1, 0)).normalize(); up.crossVectors(side, dir);
      for (let i = 0; i < 5; i++) {
        end.copy(dir).multiplyScalar(far + m);
        if (i) end.addScaledVector(side, i & 1 ? m : -m).addScaledVector(up, i & 2 ? m : -m);
        const len = end.length();
        if (world.cast(tpc.focus, end.multiplyScalar(1 / len), len, tpc.keep, true)) return true;
      }
      return false;
    };
    const look = (kind) => {
      const dist = dir.subVectors(cam, tpc.focus).length(); dir.multiplyScalar(1 / dist);
      s.frames++;
      if (dist > c.clearMin + 1e-3 && world.cast(tpc.focus, dir, dist, tpc.keep, true)) s.crossed++;
      if (last !== null) {
        const came = last - dist;
        if (came > 0.005) s.glided++;
        if (came > cap) { if (!wallAt(last)) s.free++; else if (kind === 'turn') s.late = Math.max(s.late, came); else if (kind === 'flick') s.lateFlick = Math.max(s.lateFlick, came); }
        if (kind === 'jump') s.bump = Math.max(s.bump, Math.abs(came));
      }
      last = dist;
    };
    const turn = (by, kind) => { tpc.yaw += by; tpc.update(1 / 60, none, player.position); look(kind); };
    for (const p of spots()) {
      for (const yaw of [0, 1.6, 3.1, 4.7]) {
        last = null; tp(...p, yaw);
        tpc.update(1 / 60, none, player.position); look('cut');
        for (let i = 0; i < 6; i++) { tpc.update(1 / 60, none, player.position); if (last - dir.subVectors(cam, tpc.focus).length() > cap) s.cuts++; look('cut'); }
        for (let i = 0; i < 20; i++) step(1);
        last = null; input.jumpQueued = true;
        for (let i = 0; i < 70; i++) { step(1); look('jump'); }
      }
      for (const w of [3, 7, -4, -7]) for (let i = 0; i < 400 / Math.abs(w); i++) turn(w / 60, 'turn');
      for (let k = 0; k < 8; k++) for (let i = 0; i < 26; i++) turn(i < 12 ? (k % 3 ? 0.15 : -0.17) : 0, 'flick');
      for (const [i, key] of ['KeyW', 'KeyA', 'KeyS', 'KeyD'].entries()) {
        input.keys = new Set([key]); input.jumpQueued = true;
        for (let j = 0; j < 45; j++) { tpc.yaw += 0.06 * (i & 1 ? 1 : -1); step(1); look('move'); }
      }
      input.keys = new Set();
    }
    const v = traversal.vents[0];
    if (v) {
      last = null; tp(v.x + 0.14, v.y + 0.01, v.z); step(20); player.position.set(v.x, v.y + 0.005, v.z);
      for (let i = 0; i < 200; i++) { step(1); if (player.flight) { s.rode++; tpc.yaw += 0.05; } look('move'); }
    }
    for (const k of ['late', 'lateFlick', 'bump']) s[k] = +s[k].toFixed(3);
    return ok(s.glided > 30 && !s.free && !s.crossed && !s.cuts && s.late < 0.12 && s.lateFlick < 0.35 && s.bump < cap && (!v || s.rode > 10), s);
  },
});
// Swim at a closed gap from the open floor (`from`: [x, z] starts, `yaw` facing it), jumping now and then; `inside(pos)`
// says where the jelly must never get. Then the camera, turned each `look` way, stays clear of the lens (`clear` m from the jelly).
export const keptOut = ({ about, from, yaw, inside, look, clear = 0.3 }) => ({
  about,
  setup() { fresh({ elites: false }); },
  play() {
    const { player, tpc, input } = G(), got = [];
    let near = Infinity;
    for (const [x, z] of from) for (const jumpEvery of [0, 25]) {
      tp(x, 0.05, z, yaw);
      input.keys = new Set(['KeyW']);
      step(180, (i) => { if (jumpEvery && i % jumpEvery === 0) input.jumpQueued = true; if (inside(player.position)) got.push(r3(player.position)); });
      input.keys = new Set();
      for (const y of [].concat(look)) { tpc.yaw = y; step(40); near = Math.min(near, tpc.camera.position.distanceTo(player.position)); }
    }
    return ok(!got.length && near > clear, { got: got.slice(0, 4), near: +near.toFixed(3) });
  },
});
// the kitchen's toe kick, closed in act 1 and act 4 (the same room)
export const toeKick = () => keptOut({
  about: 'The jelly can\'t swim under the kitchen cabinets (their 6 cm toe kick, along the counter from the corner to the fridge): its middle gets no more than 1 cm past the cabinet fronts, even jumping, so bugs can reach it there and the cabinet front never fills the screen.',
  from: [[4.1, 0.7], [4.1, 1.2], [4.1, 1.6], [4.1, 2.5], [4.1, 3.4], [4.1, 4.0], [4.1, 4.2]], yaw: -Math.PI / 2, look: [-1.22, -Math.PI / 2, -2],
  inside: (p) => p.x > 4.356 && p.z > 0.6 && p.z < 4.25 && p.y < 0.1,
});
// a jump tapped (let go after 0.1 s), again and again, from the bottom of a sink at `at`, pushing each of 8 ways: out over the `rim` every time
export const tapOutOfSink = (name, at, rim, inside) => ({
  about: `From the bottom of the ${name} sink, tapping jump while pushing at its side gets the jelly out, whichever way it pushes (but not into something standing on the rim): a tap against something isn't cut short.`,
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { input, player, tpc } = G(), stuck = [];
    for (const [x, y, z, skip] of at) for (let k = 0; k < 8; k++) {
      if (k === skip) continue;
      tp(x, y, z, k * Math.PI / 4); input.keys = new Set(['KeyW']);
      let out = false;
      step(60 * 6, (i) => { tpc.yaw = k * Math.PI / 4; if (i % 40 === 0) { input.jumpQueued = true; input.keys.add('Space'); } if (i % 40 === 6) input.keys.delete('Space'); return out = !inside(player.position) && player.position.y > rim - 0.02; });
      input.keys = new Set();
      if (!out) stuck.push([x, z, k]);
    }
    return ok(!stuck.length, { stuck });
  },
});
export const kitchenSinkTap = () => tapOutOfSink('kitchen', [[4.646, 0.81, 1.855], [4.77, 0.81, 1.64, 6]], 0.94, (p) => p.x > 4.466 && p.x < 4.826 && p.z > 1.585 && p.z < 2.125);   // the middle, and the corner under the pitcher's spout (not heading 6 there: straight at the pitcher itself, which is solid)
// a held jump hard against the kitchen cabinets goes as high as one in the open
export const jumpAtCabinets = () => ({
  about: 'Hard against the kitchen cabinets, a jump reaches its full height: the jelly doesn\'t tuck under the lip of the doors and hit its head.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { input, player, tpc } = G(), up = [];
    for (const z of [1.6, 1.9, 2.5, 2.9, 3.7]) {
      tp(4.1, 0.05, z, -Math.PI / 2); input.keys = new Set(['KeyW']);
      step(60, () => { tpc.yaw = -Math.PI / 2; });
      const y = player.position.y; let top = y;
      input.jumpQueued = true; input.keys.add('Space');
      step(40, () => { top = Math.max(top, player.position.y); });
      input.keys = new Set(); up.push(+(top - y).toFixed(3));
    }
    return ok(up.every((h) => h > 0.17), { up });
  },
});
// `under`: a piece of furniture the jelly gets underneath on the tour, which it should see through
export const cameraStory = (extra, under) => ({
  about: `The camera keeps the tilt and distance you asked for at every spot and heading, no snaps while turning, except where a wall, floor or ceiling would be in the way (then it comes in along the same view: camera/stays-inside-the-shell). Furniture that blocks the view fades out instead (the ${under.replace(/_\d+$/, '').replace(/_/g, ' ').toLowerCase()} over the jelly), with no shader built on the spot, and turns solid again once clear.`,
  setup() { fresh({ elites: false }); },
  play() {
    const { tpc, run } = G(), spots = cameraSpots(extra), now = cameraTour(spots);
    // back out in the open, whatever faded is solid again, on its own material
    const s = run.stage.start;
    tp(s[0], 0.05, s[2], 0); step(60);
    const restored = [...tpc._fades.keys()].every((m) => tpc.over.has(m)) && tpc._fades.size <= tpc.over.size;
    return ok(now.moved === 0 && now.blocked === 0 && now.jumps === 0 && now.newShaders === 0 && now.seeThrough.includes(under) && restored, { spots: spots.length, ...now, restored });
  },
});
// Hard against each named door leaf with the camera on the leaf's far side, at three headings: the leaf isn't drawn, but is still solid
export const cameraBehindDoors = (ids) => ({
  about: 'With the jelly hard against a shut door and the camera turned to the door\'s side, the lens stops 16 cm from the jelly, which is past the thin leaf: the leaf is not drawn from there (its dark back filled the screen black), it stays solid, and it is drawn again as before once the camera turns back into the room. A door the lens is not behind is always drawn.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { tpc, world, statics, APT } = G(), rows = [], pitch = tpc.pitch, drawn = (node) => {
      statics.sync();
      let n = 0;
      node.traverse((o) => { if (o.isMesh && (o.layers.mask === 1 || statics.batches.some((b) => b.pieces.some((p) => p.mesh === o && p.inBatch)))) n++; });
      return n;
    };
    for (const id of ids) {
      const node = APT.doors[id].node, leaf = new THREE.Box3().setFromObject(node.children.find((o) => o.isMesh) || node), at = leaf.getCenter(V(0, 0, 0));
      const into = at.x < 2.6 ? 1 : -1, face = into > 0 ? leaf.max.x : leaf.min.x, toDoor = V(-into, 0, 0), all = drawn(node);   // the hall is between the two rows of doors
      for (const turn of [-0.6, 0, 0.6]) {
        tp(face + into * 0.03, 0.05, at.z, (-into * Math.PI) / 2 + turn); tpc.pitch = 0.5; step(20);
        const past = (at.x - tpc.camera.position.x) * into, behind = drawn(node);
        const solid = world.cast(tpc.focus, toDoor, 0.05)?.mesh.parent === node, others = Object.values(APT.doors).filter((d) => d.node !== node).every((d) => drawn(d.node) > 0 || !d.node.visible);
        tpc.yaw += Math.PI; step(40);
        rows.push({ id, turn, past: +past.toFixed(3), all, behind, solid, others, good: past > 0.03 && behind === 0 && solid && others && drawn(node) === all && all > 0 });
      }
    }
    tpc.pitch = pitch;
    return ok(rows.every((r) => r.good), { rows });
  },
});
// Right in a room's corner ([x, z, yaw], the camera on the corner's side): the walls whose backs stand between the lens and the jelly aren't drawn
export const cameraInCorners = (corners) => ({
  about: 'With the jelly in a room\'s corner and the camera turned to the corner, the lens is behind a wall (its back filled the screen): every piece of the shell whose back is between the lens and the jelly is not drawn, the floor stays, and all of it is drawn again once the camera turns back into the room.',
  setup() { fresh({ elites: false, bubbles: false, lash: false }); },
  play() {
    const { tpc, world } = G(), pitch = tpc.pitch, rows = [], dir = V(0, 0, 0);
    for (const [x, z, yaw] of corners) {
      tp(x, 0.05, z, yaw); tpc.pitch = 0.45; step(20);
      const lens = tpc.camera.position, far = dir.subVectors(tpc.focus, lens).length(), through = new Set(), backs = [];
      dir.normalize();
      for (let h; (h = world.cast(lens, dir, far, through, true)); through.add(h.mesh)) if (h.normal.dot(V(0, 0, 0).subVectors(tpc.focus, h.point)) < 0) backs.push(h.mesh);
      const off = [...tpc._backs], hidden = backs.every((m) => off.includes(m) && m.userData.concealed !== undefined);
      const floor = off.every((m) => new THREE.Box3().setFromObject(m).getSize(V(0, 0, 0)).y > 2);   // walls only
      tpc.yaw += Math.PI; step(40);
      const back = !tpc._backs.size && off.every((m) => m.userData.concealed === undefined);
      rows.push({ x, z, backs: backs.length, off: off.map((m) => m.name), hidden, floor, back, good: backs.length > 0 && hidden && floor && back });
    }
    tpc.pitch = pitch;
    return ok(rows.every((r) => r.good), { rows });
  },
});
// On open hills: a whole turn at the foot of every steep bank there is room at, at the lowest tilt, at the usual one and in a fight's view,
// then a walk into some of them with the view turning. (On the shore the ground alone counts: its towers fade before the lens.) `world`: the test world it plays in ('jungle', 'mire', 'shore' or 'coast')
export const cameraOnHills = (world) => ({
  about: 'Turning all the way round at the foot of a bank, beside a Heartroot or against the map\'s edge, at the lowest tilt, the usual one and in a fight\'s view, and walking into banks as the view turns: the lens is never under the ground (from beneath it isn\'t drawn, and the whole map is seen through), no piece of the ground stops being drawn, and the view never tilts more than 0.3 rad in a frame.',
  [world]: true,
  setup() { fresh({ bubbles: false, elites: false }); },
  play() {
    const { APT, tpc, player, input } = G(), J = APT.jungle, { at, slope } = J.land, top = (x, z) => (world === 'shore' || world === 'coast' ? at(x, z) : J.crawl.at(x, z)), rise = (x, z) => J.crawl.rise(x, z), lens = tpc.camera.position, own = tpc.pitch, none = { x: 0, y: 0, wheel: 0 };
    // (the shore's salts and the coast's rocks thin out before the lens, so there the land itself is what it has to keep over)
    const feet = [], seen = { feet: 0, roots: 0, turns: 0, under: 0, holes: 0, tilted: 0, jump: 0 }, ring = (r, f) => Array.from({ length: 16 }, (_, i) => f(Math.cos(i * Math.PI / 8) * r, Math.sin(i * Math.PI / 8) * r));
    for (let x = -3.52; x <= 3.53; x += 0.32) for (let z = -3.52; z <= 3.53; z += 0.32) {
      if (slope(x, z) <= 0.8 && Math.max(...ring(0.045, (a, b) => rise(x + a, z + b))) < 0.004 && Math.max(...ring(0.2, (a, b) => at(x + a, z + b))) - at(x, z) > 0.2) feet.push([x, z]);
    }
    // and beside the Heartroots, on open ground just clear of them
    for (const h of J.hearts || []) for (let i = 0; i < 8; i++) {
      const cos = Math.cos(i * Math.PI / 4), sin = Math.sin(i * Math.PI / 4);
      for (let r = h.r; r < 0.5; r += 0.01) { const x = h.x + cos * r, z = h.z + sin * r; if (Math.max(...ring(0.045, (a, b) => rise(x + a, z + b)), rise(x, z)) < 0.004) { if (slope(x, z) <= 0.8) { feet.push([x, z]); seen.roots++; } break; } }
    }
    const look = (was) => { seen.under += lens.y < top(lens.x, lens.z); seen.holes += tpc._backs.size > 0; if (was !== null) seen.jump = Math.max(seen.jump, Math.abs(tpc.viewPitch - was)); return tpc.viewPitch; };
    try {
      for (const [pitch, fight] of [[tpc.cfg.minPitch, null], [own, null], [own, { distance: 0.92, pitch: 0.55, ahead: 0.3 }]]) for (const [x, z] of feet) {
        tp(x, at(x, z) + 0.01, z, 0); tpc.pitch = pitch; tpc.fight = fight; tpc.fightK = fight ? 1 : 0; seen.turns++;
        for (let i = 0, was = null; i < 90; i++) { tpc.yaw = i / 90 * Math.PI * 2; tpc.update(1 / 60, none, player.position); was = look(was); seen.tilted = Math.max(seen.tilted, tpc.viewPitch - (fight ? fight.pitch : pitch)); }
      }
      tpc.endFight(); tpc.pitch = tpc.cfg.minPitch;
      for (const [x, z] of feet.filter((_, i) => i % Math.ceil(feet.length / 6) === 0)) {
        tp(x, at(x, z) + 0.01, z, 0); input.keys = new Set(['KeyW']); let was = null;
        step(90, (i) => { tpc.yaw += 0.05; if (i % 30 === 0) input.jumpQueued = true; was = look(was); });
      }
      seen.feet = feet.length;
      return ok(feet.length > 12 && (seen.roots > 12 || world !== 'jungle') && seen.tilted > 0.3 && !seen.under && !seen.holes && seen.jump < 0.3, seen);
    } finally { input.keys = new Set(); tpc.endFight(); tpc.pitch = own; }
  },
});
export const modalTitle = () => document.querySelector('.jf-modal h2')?.textContent || '';
export const pickFirstCard = () => document.querySelector('.jf-modal .jf-card')?.click();
export const hintShown = () => { const h = document.querySelector('#hud .hint'); return h && h.classList.contains('on') ? h.textContent : ''; };
export const hitJelly = (n = 1) => { G().run.iFrames = 0; bus.emit('damage_taken', { targetId: PLAYER, amount: n, source: 'story' }); };
export const mapShown = () => { const m = document.querySelector('#hud .map'); return !!m && !m.hidden && getComputedStyle(m).display !== 'none'; };
// The whole first minute of a player's first run, played like a player would (desktop and phone):
// the real waves run, cards are taken as they come, and the story records when each thing first
// happens, then checks the order: moving only at first (no menu, no minimap), the Health hint on
// the first hit, then the first Treasure at its first scheduled time, with the minimap. Plenty of
// Health, so the minute can't end early.
export function firstMinute() {
  fresh({ elites: false, firstRun: true, waves: true, treasures: true, levels: true, hurt: true });
  tp(3.2, 0.05, 3.0, 0);
  const { run, menus, enemies } = G(), T = {};
  run.stats.health = run.health = 500;
  spawn('roach', near(0, -0.2), { hp: 9999 });            // in range from the start, for the bubbles
  let blown = 0;
  const was = run.bubbles.onBlow; run.bubbles.onBlow = () => { blown++; was(); };
  for (let i = 0; i < 60 * 90 && !T.treasure; i++) {
    G().GAME.step(1 / 60);
    const t = +run.t.toFixed(2);
    if (t < 5) { if (menus.open || mapShown() || enemies.list.some((e) => e.type !== 'roach')) T.busyEarly = t; }
    if (t >= 6 && !T.hint && !run.firstRun.hitHintShown) hitJelly();          // no roach reached us yet: a hit
    if (T.hint === undefined && /That's your Health/.test(hintShown())) T.hint = t;
    if (menus.open) pickFirstCard();
    if (T.map === undefined && mapShown()) T.map = t;
    if (run.roomTreasures.some((x) => x.active)) T.treasure = t;
  }
  run.bubbles.onBlow = was;
  menus.close();
  const due = run.stage.treasures.at[0];
  const good = T.busyEarly === undefined && blown > 0 && T.hint !== undefined
    && Math.abs(T.treasure - due) <= 0.1 && Math.abs(T.map - T.treasure) <= 0.1;
  return ok(good, { ...T, due, blown });
}
// a first run's stop card (teach-card.js): press it like a thumb or a click would, past its guard. True if it closed
export function dismissStop() {
  const t = G().teach;
  step(60);
  for (const type of ['pointerdown', 'pointerup']) t.el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9, pointerType: 'touch' }));
  return !t.open;
}
// play as a brand-new player for a moment: no record of a finished run, no saved best (put back after)
export function asNewPlayer(fn) {
  const keys = [PLAYED_KEY, BEST_KEY, TAUGHT_KEY], saved = keys.map((k) => localStorage.getItem(k));
  try { keys.forEach((k) => localStorage.removeItem(k)); return fn(); }
  finally { keys.forEach((k, i) => (saved[i] === null ? localStorage.removeItem(k) : localStorage.setItem(k, saved[i]))); }
}
// bugs walk at one steady pace (no bursts, rushes or sways: the chase word's rhythms) until the next fresh(): for a story that times a walk
export const steadyBugs = () => stub(LOOK, 'vars', { ...LOOK.vars, 'bug-rhythm-from': '99' });   // (a new vars object: LOOK keeps what it has read per object)
export const near = (dx, dz, dy = 0) => G().player.position.clone().add(V(dx, dy, dz));
export const give = (...ids) => { for (const id of ids) G().run.owned.add(id); };
// Engine stories drive an Element directly (the game fires them only as a jelly type's attack): its base numbers into the run's mods
export const withElement = (...ids) => { const m = G().run.mods; for (const id of ids) m.element[id] ||= elementParams(id); };
export const evolve = (id) => { G().run.evolved.push(id); };   // take an evolution (content/evolutions.kdl)
export const dmgBy = (log, source) => log.filter((d) => d.source === source && d.targetId !== PLAYER);
export const roachAt = (dx, dz, opts = { still: true, hp: 9999 }) => spawn('roach', near(dx, dz), opts);
export const setupFight = (opts = {}) => { fresh({ elites: false, ...opts }); tp(3.2, 0.05, 3.0, 0); };
// that dome over the floor circle, both filling to the moment it lands
const MUG_AT = [0.62, 0.78, 2.95];
export function startCoffeeLob() {
  fresh({ bubbles: false, lash: false });
  tp(MUG_AT[0], MUG_AT[1] + 0.05, MUG_AT[2], 0);
  const e = G().run.elites.list.find((x) => x.kind === 'mug');
  e.next = 0; e.cool = 0;
}
// the Warning meshes in the scene over a landing spot: its floor shape and its volume
export function warningsAt(to) {
  const near = (o) => Math.hypot(o.position.x - to.x, o.position.z - to.z) < 0.01;
  const kids = G().APT.scene.children.filter(near);
  return { floor: kids.find((o) => o.material instanceof TeleMaterial), volume: kids.find((o) => o.material instanceof VolumeMaterial) };
}
// hold the jelly still where it is put (its own update is switched off for this story)
// spy on the --feel-* steps (juice.feel) and on the named sfx voices while a story steps (they
// still play): feels lists the steps, n[voice] each call's first argument (true when none)
export function feelVoices(...sounds) {
  const feels = [], n = Object.fromEntries(sounds.map((k) => [k, []]));
  const feel = juice.feel.bind(juice); stub(juice, 'feel', (k) => { feels.push(k); feel(k); });
  for (const k of sounds) { const real = sfx[k].bind(sfx); stub(sfx, k, (...a) => { n[k].push(a[0] ?? true); real(...a); }); }
  return { feels, n };
}
export function holdJelly() { const { player } = G(); stub(player, 'update', () => {}); player.velocity.set(0, 0, 0); return player; }
// Controller stories: four low floor symbols and a dome rumble.
export const CONTROLLER_AT = [1.62, 0.61, 4.47];
export const JUMP_FEET = 0.12;   // feet 12 cm up: a jelly near the top of its jump (body 12 to 21 cm)
export function startController(atk, { hurt = false } = {}) {
  fresh({ bubbles: false, lash: false, hurt });
  tp(CONTROLLER_AT[0], CONTROLLER_AT[1] + 0.05, CONTROLLER_AT[2], 0);
  const e = G().run.elites.list.find((x) => x.kind === 'controller');
  e.next = atk; e.cool = 0;
  return e;
}
// Kettle stories: its steam ball is fired at where you are once it has charged and bursts there in gusts (floor Blasts: step out); its boiling drops land as small floor Blasts (jump them)
const KETTLE_AT = [4.5, 0.91, 3.45];
export const theKettle = () => G().run.elites.list.find((x) => x.kind === 'kettle');
export function startKettle(atk) {
  fresh({ bubbles: false, lash: false });
  tp(KETTLE_AT[0], KETTLE_AT[1] + 0.05, KETTLE_AT[2], 0);
  const e = theKettle();
  e.next = atk; e.cool = 0;
}
// are low walls (2 cm: jump them), and its spin's dust clumps are Shots at mixed heights
const VAC_JELLY = [3.6, 0, 3.6];   // in front of where it powers on, 50 cm away
export function startVacuum(attack, at = VAC_JELLY) {
  fresh({ bubbles: false, lash: false });
  G().run.startBossIntro();
  step(180);
  tp(at[0], at[1] + 0.05, at[2], 0);
  const B = G().run.boss;
  B.heading = Math.atan2(at[0] - B.position.x, at[2] - B.position.z);
  B.state = attack; B.stateT = { charge: 1.0, brushes: 1.4, spin: 2.2 }[attack]; B.prevT = B.stateT; B.locked = false;
  return B;
}
// every hit the Vacuum lands from now on (not the suction's drain)
export function bossHits() { const b = []; offs.push(bus.on('damage_taken', (d) => { if (d.source === 'boss' && !d.drain) b.push(d); })); return b; }
// the Warnings showing in the scene: floor shapes and volumes (the Vacuum hides its own, never removes them)
export function shownWarnings() {
  // (the sun's line, a hazard's Warning that always shows, is no attack's; the batcher's instanced copies are of marks counted already, and stay as last drawn until the next frame)
  const shown = (o) => o.visible && !o.isInstancedMesh && o.material?.opacity > 0 && o !== G().run.sunrise?.vol;
  const kids = G().APT.scene.children.filter(shown);
  return { floor: kids.filter((o) => o.material instanceof TeleMaterial), volume: kids.filter((o) => o.material instanceof VolumeMaterial) };
}
// start an attack again from where the Vacuum powers on, with the jelly held on the floor `away` m in front
export function againVacuum(B, attack, away = 0.5) {
  B.position.set(...G().run.stage.boss.drain);
  const player = G().player;
  player.position.set(B.position.x, B.position.y, B.position.z + away); player.grounded = true; player.velocity.set(0, 0, 0);
  B.heading = 0;
  B.knock = 0; B.state = attack; B.stateT = { charge: 1.0, brushes: 1.4, spin: 2.2 }[attack]; B.prevT = B.stateT; B.locked = false;
  return player;
}
export const act2 = (name, s) => story('act2/' + name, { act: 2, ...s });
// the Soap Dispenser on the vanity (elites.js): you land beside it off the vanity vent
export const soapElite = () => G().run.elites.alive.find((e) => e.kind === 'soap');
export const besideSoap = () => tp(1.5, 0.9, 5.47, 0);
// and the bubble ring drifts out at mixed heights: floor level (jump them) and jump height (stay down)
export function startSoap(atk, { angry = false } = {}) {
  fresh({ bubbles: false, lash: false }); besideSoap();
  const e = soapElite(); if (angry) e.hp = e.maxHp * 0.4;
  e.next = atk; e.cool = 0;
  return e;
}
// the Wall Clock over the cubby bench (elites.js, clock-model.js): the bench vent lands you below it
export const hallClock = () => G().run.elites.list.find((e) => e.kind === 'clock');
export const onBench = (x = 2.06, z = 7.5) => tp(x, 0.5, z, 0);
// the Wall Clock's attacks in 3D: start one with the jelly held where it stands on the bench
export function startClock(atk, { x = 2.0, z = 7.42, angry = false } = {}) {
  fresh({ hurt: true, bubbles: false, lash: false }); onBench(x, z);
  const e = hallClock(), player = holdJelly();
  if (angry) e.hp = e.maxHp * 0.4;
  step(90); step(400, () => e.state === 'idle');   // (it may have started one of its own coming down)
  e.cool = 0; e.next = atk;
  return { e, player, bench: player.position.y };
}
// the Cream Whipper by the hall's far corner at the front door (elites.js, whipper-model.js)
export const whipper = () => G().run.elites.alive.find((e) => e.kind === 'whipper');
export const byDoor = () => tp(2.95, 0.02, 8.3, 0);   // where its 1 on 1 puts you (stage2.js stand)
// the balloon's Warning as the scene holds it: its floor circle (and a volume, which it shouldn't have)
export function balloonWarning(B) { return warningsAt(B.m.position); }
export const startBalloon = () => { fresh({ bubbles: false, lash: false }); byDoor(); const e = whipper(); e.cool = 0; e.next = 0; };
export const startPiping = () => { fresh({ bubbles: false, lash: false }); byDoor(); const e = whipper(); e.cool = 0; e.next = 1; };
// act 3's Alligator on the pillows at the head of the bed (elites.js kind 'croc', croc-model.js):
// start one of its attacks with the jelly held on the bed in front of it (x, z), facing it
export const croc = () => G().run.elites.list.find((e) => e.kind === 'croc');
export const onBed = (x = -0.1, z = 9.75) => tp(x, 0.75, z, 0);
export function startCroc(atk, { x = -0.1, z = 10.2, angry = false } = {}) {
  fresh({ hurt: true, bubbles: false, lash: false }); onBed(x, z);
  const e = croc(), player = holdJelly();
  e.cool = 99;
  if (angry) e.hp = e.maxHp * 0.5;
  step(60);                                         // awake, and turned to face the jelly
  e.cool = 0; e.next = atk;
  return { e, player, bed: player.position.y };
}
// act 3's Bull on the changing table (elites.js kind 'bull', bull-model.js): the dresser on the
// bedroom's north wall, its top 1.146 m up. Start one of its attacks with the jelly held on the
// table top east of it (x, z), facing it
export const bull = () => G().run.elites.list.find((e) => e.kind === 'bull');
export const onTable = (x = -0.5, z = 8.36) => tp(x, 1.2, z, 0);
export function startBull(atk, { x = -0.6, z = 8.36, angry = false } = {}) {
  fresh({ hurt: true, bubbles: false, lash: false }); onTable(x, z);
  const e = bull(), player = holdJelly();
  e.cool = 99;
  if (angry) e.hp = e.maxHp * 0.5;
  step(60);                                         // awake, and turned to face the jelly
  e.cool = 0; e.next = atk;
  return { e, player, table: player.position.y };
}
// act 3's Latticework Coffer on the vanity desk (elites.js kind 'coffer', coffer-model.js): the
// desk in the bedroom's north-west corner, its top 0.78 m up. Start one of its attacks with the
// jelly held on the open strip of the desk top south of it (x, z), facing it
export const coffer = () => G().run.elites.list.find((e) => e.kind === 'coffer');
export const onDesk = (x = -1.52, z = 8.95) => tp(x, 0.83, z, 0);
export function startCoffer(atk, { x = -1.52, z = 8.8, angry = false, hold = true } = {}) {
  fresh({ hurt: true, bubbles: false, lash: false }); onDesk(x, z);
  const e = coffer(), player = hold ? holdJelly() : G().player;
  e.cool = 99;
  if (angry) e.hp = e.maxHp * 0.5;
  step(60);                                         // awake, up on its legs and turned to face the jelly
  e.cool = 0; e.next = atk;
  return { e, player, desk: player.position.y };
}
// act 4's Singing Bowl on the lounge chair in the living room (elites.js kind 'bowl', bowl-model.js):
// the chair's seat 0.435 m up. Start one of its attacks with the jelly held on the seat in front of
// it (x, z), facing it, on the run's own beat (no song)
export const bowl = () => G().run.elites.list.find((e) => e.kind === 'bowl');
export const onChair = (x = 3.17, z = 1.275) => tp(x, 0.48, z, 0);   // (yaw 0: the camera behind the jelly, looking at the bowl)
export function startBowl(atk, { x = 3.17, z = 1.275, angry = false, hold = true } = {}) {
  fresh({ hurt: true, bubbles: false, lash: false }); onChair(x, z);
  stub(G().run, 'song', null);
  const e = bowl(), player = hold ? holdJelly() : G().player;
  e.cool = 99;
  if (angry) e.hp = e.maxHp * 0.5;
  step(60);                                         // awake, and turned to face the jelly
  e.cool = 0; e.next = atk;
  return { e, player, seat: player.position.y };
}
// act 4's Mushroom Pillow on the sofa seat (elites.js kind 'pillow', pillow-model.js): the seat 0.51 m
// up. Start one of its attacks with the jelly held on the seat (x, z: its stand point by default,
// 48 cm from it toward the vent's landing), facing it, on the run's own beat (no song)
export const pillow = () => G().run.elites.list.find((e) => e.kind === 'pillow');
export const onSofa = (x = 1.215, z = 1.70) => tp(x, 0.53, z, Math.atan2(x - 1.196, z - 1.46));   // (the camera behind the jelly, looking along the seat at the pillow)
export function startPillow(atk, { x = 1.215, z = 1.70, angry = false, hold = true } = {}) {
  fresh({ hurt: true, bubbles: false, lash: false }); onSofa(x, z);
  stub(G().run, 'song', null);
  const e = pillow(), player = hold ? holdJelly() : G().player;
  e.cool = 99;
  if (angry) e.hp = e.maxHp * 0.5;
  step(60);                                         // awake, and turned to face the jelly
  e.cool = 0; e.next = atk;
  return { e, player, seat: player.position.y };
}
// act 4's Headphones on the kitchen counter by the stove (elites.js kind 'headphones', headphones-model.js):
// the counter top 0.94 m up. Start one of its attacks with the jelly on the counter (x, z: its stand point by default,
// 40 cm from it toward the vent's landing), facing it, on the run's own beat (no song). Its waves
// shove, so the jelly isn't held unless asked
export const headphones = () => G().run.elites.list.find((e) => e.kind === 'headphones');
export const onCounter = (x = 4.57, z = 2.65) => tp(x, 0.99, z, Math.atan2(x - 4.62, z - 2.85));   // (the camera behind the jelly, looking at the headphones)
export function startHeadphones(atk, { x = 4.57, z = 2.65, angry = false, hold = false } = {}) {
  fresh({ hurt: true, bubbles: false, lash: false }); onCounter(x, z);
  stub(G().run, 'song', null);
  const e = headphones(), player = hold ? holdJelly() : G().player;
  e.cool = 99;
  if (angry) e.hp = e.maxHp * 0.5;
  step(60);                                         // awake, and turned to face the jelly
  e.cool = 0; e.next = atk;
  return { e, player, top: player.position.y };
}
// the Clog (clog.js): straight into the boss fight in the tub
// the Veilcrane on its high ground (jungle.js): `at` is where the jelly stands, [across, toward the middle] in metres from its spot
export const crane = () => G().run.elites.list.find((e) => e.kind === 'veilcrane');
// a spot on high ground `i` (jungle.js land.tops), [across, toward the middle] in metres from its middle
// how far out of (X, Z) a piece of it reaches, a cloud of dust with its spread
export const reach = (p, X, Z) => Math.hypot(p.x - X, p.z - Z) + (p.kind === PUFF ? p.size * SPREAD : 0);
// everything the bog's or the shore's spray (spray.js) has thrown since it had thrown `n`: what each piece is, where it starts and comes down, how big it is, how long it flies; and whether its shader built
export function flung(n = 0) {
  const S = G().APT.jungle.spray, most = S.from.count, out = [];
  for (let k = Math.max(n, S.thrown - most); k < S.thrown; k++) { const i = k % most; out.push({ kind: S.tint.getW(i), x0: S.from.getX(i), z0: S.from.getZ(i), x: S.to.getX(i), y: S.to.getY(i), z: S.to.getZ(i), secs: S.to.getW(i), size: S.how.getX(i) }); }
  return out;
}
export const builds = (name) => { const P = G().APT.renderer.info.programs.filter((p) => p.name === name); return P.length > 0 && P.every((p) => !p.diagnostics || p.diagnostics.runnable); };
export function topSpot(i, x, z) {
  const J = G().APT.jungle, T = J.land.tops[i], a = Math.atan2(-T.x, -T.z), X = T.x + Math.cos(a) * x + Math.sin(a) * z, Z = T.z - Math.sin(a) * x + Math.cos(a) * z;
  return V(X, J.land.at(X, Z) + 0.01, Z);
}
export const craneSpot = (x, z) => topSpot(0, x, z);
export function startCrane(atk, { at = [0, 0.32], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false }); ownBeat();
  const e = crane(), P = craneSpot(...at);
  tp(P.x, P.y, P.z, Math.atan2(P.x - e.base.x, P.z - e.base.z));
  if (hold) holdJelly();
  e.cool = 1e9; step(100);                                             // it has seen you
  if (angry) { e.hp = e.maxHp * 0.6; step(160); }
  e.next = ELITE_ATTACKS.veilcrane.indexOf(atk); e.cool = atk ? 0 : 1e9;
  return e;
}
// the Barrowback on the Sourmere's steepest high ground (mire.js, barrowback.js): `at` as for the Veilcrane. It picks its own attacks; `atk` makes the next one that
export const barrow = () => G().run.elites.list.find((e) => e.kind === 'barrowback');
export const barrowSpot = (x, z) => topSpot(barrow().spec.top, x, z);
export function startBarrow(atk, { at = [0, 0.3], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false });
  const e = barrow(), P = barrowSpot(...at);
  tp(P.x, P.y, P.z, Math.atan2(P.x - e.base.x, P.z - e.base.z));
  if (hold) holdJelly();
  e.cool = 1e9; step(200);                                             // it has seen you, and got up out of the mound
  if (angry) { e.hp = e.maxHp * 0.6; step(200); }
  e.brain.force = atk; e.cool = atk ? 0 : 1e9;
  return e;
}
// the Wrackhound on the Paleshore's high ground with a mirror on it (shore.js, wrackhound.js): `at` as for the Veilcrane. It picks its own attacks; `atk` makes the next one that
export const hound = () => G().run.elites.list.find((e) => e.kind === 'wrackhound');
export const houndSpot = (x, z) => topSpot(hound().spec.top, x, z);
export function startHound(atk, { at = [0, 0.35], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false }); ownBeat();
  const e = hound(), P = houndSpot(...at);
  tp(P.x, P.y, P.z, Math.atan2(P.x - e.base.x, P.z - e.base.z));
  if (hold) holdJelly();
  e.cool = 1e9; step(200);                                             // it has seen you, and put down what it was carrying
  if (angry) { e.hp = e.maxHp * 0.6; step(200); }
  e.brain.force = atk; e.cool = atk ? 0 : 1e9;
  return e;
}
// The real player's jump: hopper(at, hold) presses jump at each time in `at` (s) and holds it `hold` s; call what it gives back once a frame with the time now
export function hopper(at, hold) {
  const { input } = G(); let k = 0, off = null;
  return (t) => { if (off !== null && t >= off) { input.keys = new Set(); off = null; } if (k < at.length && t >= at[k]) { k++; off = t + hold; input.jumpQueued = true; input.keys = new Set(['Space']); } };
}
// how high it carries a free jelly standing on level ground, frame by frame, held for each of `holds` frames: [{ hold, up, down, land }], the frames it is over `clear` m from, till, and is back on the ground
export function jumps(clear, holds = [1, 2, 4, 6, 9, 12, 16, 20, 25, 30, 36, 42, 50, 60, 90]) {
  const { player, APT, input } = G(), L = APT.jungle.land;
  return holds.map((hold) => {
    step(30); const P = player.position, high = [], hop = hopper([0], hold / 60); for (let n = 0; n < 130; n++) { hop(n / 60); step(1); high.push(P.y - L.at(P.x, P.z)); } input.keys = new Set();
    const up = high.findIndex((y) => y > clear); let down = up; while (high[down] > clear) down++; let land = down; while (high[land] > 0.003) land++; return { hold, up, down, land, top: Math.max(...high) };
  });
}
// blows `gap` s apart, each hurting under the `clear` those jumps were measured at for `wide` s: the least time on the ground (s) between any jump that clears one, whenever it is
// pressed and however long it is held, and the last moment to press the next
export const spare = (rows, gap, wide = 0) => { const tap = Math.max(...rows.map((r) => r.up)); return Math.min(...rows.filter((r) => r.down - r.up > wide * 60).map((r) => gap - (r.land - r.up + tap) / 60)); };
// the run counts its own beats from here: a song playing in the page (once a story has turned the sound on) keeps real time, not the story's
export const ownBeat = () => stub(G().run, 'song', null);
// how many frames it is from the nearest beat of the act's song
export const offBeat = () => { const { beat, bpm } = G().run, f = beat % 1; return Math.min(f, 1 - f) * 3600 / bpm; };
// the Gloamwing on the wider of the bog's other high grounds (gloamwing.js): `at` as for the Veilcrane. It picks its own attacks; `atk` makes the next one that
export const gloam = () => G().run.elites.list.find((e) => e.kind === 'gloamwing');
export const gloamSpot = (x, z) => topSpot(gloam().spec.top, x, z);
export function startGloam(atk, { at = [0, 0.4], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false });
  const e = gloam(), P = gloamSpot(...at);
  tp(P.x, P.y, P.z, Math.atan2(P.x - e.base.x, P.z - e.base.z));
  if (hold) holdJelly();
  e.cool = 1e9; step(200);                                             // it has seen you, and is off its reeds
  if (angry) { e.hp = e.maxHp * 0.6; step(200); }
  e.brain.force = atk; e.cool = atk ? 0 : 1e9;
  return e;
}
// the Wickmother on the last of the Sourmere's high grounds (wickmother.js): `at` as for the Veilcrane. It picks its own attacks; `atk` makes the next one that
export const wick = () => G().run.elites.list.find((e) => e.kind === 'wickmother');
export const wickSpot = (x, z) => topSpot(wick().spec.top, x, z);
export function startWick(atk, { at = [0, 0.3], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false });
  const e = wick(), P = wickSpot(...at);
  tp(P.x, P.y, P.z, Math.atan2(P.x - e.base.x, P.z - e.base.z));
  if (hold) holdJelly();
  e.cool = 1e9; step(200);                                             // she has seen you, and uncurled
  if (angry) { e.hp = e.maxHp * 0.6; step(200); }
  e.brain.force = atk; e.cool = atk ? 0 : 1e9;
  return e;
}
// the Saltwright on the Paleshore's high ground of dry plates (saltwright.js): `at` as for the Veilcrane. It picks its own attacks; `atk` makes the next one that
export const salty = () => G().run.elites.list.find((e) => e.kind === 'saltwright');
export const saltSpot = (x, z) => topSpot(salty().spec.top, x, z);
export function startSalty(atk, { at = [0, 0.35], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false }); ownBeat();
  const e = salty(), P = saltSpot(...at);
  tp(P.x, P.y, P.z, Math.atan2(P.x - e.base.x, P.z - e.base.z));
  if (hold) holdJelly();
  e.cool = 1e9; step(150);                                             // it has seen you, and got up off the salt
  if (angry) { e.hp = e.maxHp * 0.6; step(180); }
  e.brain.force = atk; e.cool = atk ? 0 : 1e9;
  return e;
}
// the Nightmantle in the Morrowstrand's great dune (nightmantle.js): `at` as for the Veilcrane. It picks its own attacks; `atk` makes the next one that
export const manta = () => G().run.elites.list.find((e) => e.kind === 'nightmantle');
export const mantaSpot = (x, z) => topSpot(manta().spec.top, x, z);
export function startManta(atk, { at = [0, 0.4], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false }); ownBeat();
  const e = manta(), P = mantaSpot(...at);
  tp(P.x, P.y, P.z, Math.atan2(P.x - e.base.x, P.z - e.base.z));
  if (hold) holdJelly();
  e.cool = 1e9; step(200);                                             // it has seen you, and is up out of the sand
  if (angry) { e.hp = e.maxHp * 0.6; step(200); }
  e.brain.force = atk; e.cool = atk ? 0 : 1e9;
  return e;
}

// The Holdfast, on the Morrowstrand's Black Stair, with the jelly up there with it: at [x, z] m from its spot, z toward the middle of the map
export const holdfast = () => G().run.elites.list.find((e) => e.kind === 'holdfast');
export const holdSpot = (x, z) => topSpot(holdfast().spec.top, x, z);
export function startHoldfast(atk, { at = [0, 0.5], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false }); ownBeat(); const e = holdfast(), P = holdSpot(...at);
  tp(P.x, P.y, P.z, Math.atan2(P.x - e.base.x, P.z - e.base.z)); if (hold) holdJelly();
  e.cool = 1e9; step(130); if (angry) { e.hp = e.maxHp * 0.6; step(160); } e.brain.turnAt = 1e9; if (atk === 'hold') fillCrest(e);
  e.brain.force = atk; e.cool = atk ? 0 : 1e9; return e;
}
// what it keeps, as full as it gets: every hit dealt from where the jelly is now, or from each of `from` ([x, z] world) in turn
export function fillCrest(e, from = null) { const b = e.brain, S = e.def.skills.hold, most = b.need(S), was = [b.px, b.pz]; for (let i = b.full; i < most; i++) { if (from) { const p = from[Math.floor(i / most * from.length)]; b.px = p[0] - b.home.x; b.pz = p[1] - b.home.z; } b.keptAt = -9; b.keep(); } [b.px, b.pz] = was; }
// the Lampback on the third high ground, where the Kettle stood (lampback.js): `at` as for the Veilcrane. It picks its own attacks; `atk` makes the next one that
export const lamp = () => G().run.elites.list.find((e) => e.kind === 'lampback');
export const lampSpot = (x, z) => topSpot(2, x, z);
export function startLamp(atk, { at = [0, 0.22], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false }); ownBeat();
  const e = lamp(), P = lampSpot(...at);
  tp(P.x, P.y, P.z, Math.atan2(P.x - e.base.x, P.z - e.base.z));
  if (hold) holdJelly();
  e.cool = 1e9; step(150);                                             // it has seen you, and got over the start
  if (angry) { e.hp = e.maxHp * 0.6; step(200); }
  e.brain.force = atk; e.cool = atk ? 0 : 1e9;
  return e;
}
// the Loomwalker on the second high ground (loomwalker.js): `at` as for the Veilcrane. It picks its own attacks; `atk` makes the next one that
export const loom = () => G().run.elites.list.find((e) => e.kind === 'loomwalker');
export const loomSpot = (x, z) => topSpot(1, x, z);
export function startLoom(atk, { at = [0, 0.3], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false }); ownBeat();
  const e = loom(), P = loomSpot(...at);
  tp(P.x, P.y, P.z, Math.atan2(P.x - e.base.x, P.z - e.base.z));
  if (hold) holdJelly();
  e.cool = 1e9; step(130);                                             // it has seen you, and got over the start
  if (angry) { e.hp = e.maxHp * 0.6; step(160); }
  e.brain.force = atk; e.cool = atk ? 0 : 1e9;
  return e;
}
// the Shellwarden on the Paleshore's stepped high ground (shellwarden.js): `at` as for the Veilcrane. It picks its own attacks; `atk` makes the next one that ('long': the long Reach)
export const warden = () => G().run.elites.list.find((e) => e.kind === 'shellwarden');
export const wardenSpot = (x, z) => topSpot(warden().spec.top, x, z);
export function startWarden(atk, { at = [0, 0.4], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false }); ownBeat();
  const e = warden(), P = wardenSpot(...at);
  tp(P.x, P.y, P.z, Math.atan2(P.x - e.base.x, P.z - e.base.z));
  if (hold) holdJelly();
  e.cool = 1e9; step(170);                                             // she has seen you, and is up on her arms
  if (angry) { e.hp = e.maxHp * 0.6; step(160); }
  e.brain.force = atk; e.cool = atk ? 0 : 1e9;
  return e;
}
// the Broodkeeper on the Morrowstrand's Comb (broodkeeper.js): `at` is [along his wall, inland of the middle of his ground] in m. `atk` makes the next one that
export const brood = () => G().run.elites.list.find((e) => e.kind === 'broodkeeper');
export const broodSpot = (x, z) => { const { home, wall: W, jungle } = brood().brain, X = home.x - W.ox * z + W.oz * x, Z = home.z - W.oz * z - W.ox * x; return V(X, jungle.land.at(X, Z) + 0.001, Z); };
export function startBrood(atk, { at = [0, 0.35], angry = false, hold = true, bubbles = false } = {}) {
  fresh({ bubbles, lash: false }); ownBeat();
  const e = brood(), P = broodSpot(...at), W = e.brain.wall;
  tp(P.x, P.y, P.z, Math.atan2(-W.ox, -W.oz));
  if (hold) holdJelly();
  e.cool = 1e9; step(150);                                             // he has seen you, and called out
  if (angry) { e.hp = e.maxHp * 0.6; step(160); }
  e.brain.force = atk; e.cool = atk ? 0 : 1e9;
  return e;
}
export const clogFight = () => {
  fresh({ hurt: true, bubbles: false, lash: false });
  const { run, menus } = G();
  run.startBossIntro();
  step(60 * 6, () => { if (menus.open) document.querySelector('.jf-card')?.click(); return run.phase === 'boss' && run.boss?.rise >= 1; });
  return run.boss;
};
export const clogAttack = (B, name, P) => {
  if (P) tp(...P, 0);
  B.state = 'chase'; B.stateT = 0;
  B.next = (B.angry ? CLOG_ATTACKS.angry : CLOG_ATTACKS.calm).indexOf(name); B.hop = null; B.lift = 0;
};
// start a Clog attack with the jelly held still (feet `up` m over the tub floor) at x on the drain's line
export function clogAgain(B, name, x, up = 0) {
  B.position.copy(B.drain); B.knock = 0; B.heading = Math.PI / 2;
  const player = holdJelly();
  player.position.set(x, B.floor + up, B.drain.z); player.grounded = !up;
  clogAttack(B, name);
  return player;
}
// warns with, and one story per act starts every one in turn. A Warning before a Blast, a lane, a
// ring, a half slab or a cone shows its floor shape with its volume over it, filling together, and
// both go after the hit; starting any attack builds no new shader. An attack the game has (elites.js
// ATTACKS, vacuum.js / clog.js ATTACKS) that isn't listed here fails its act's story, so a new one
// has to say what it warns with.
//   volume  a floor Warning with its volume over it
//   floor   a floor Warning with no volume (the Cream Whipper's balloon, by the owner's call)
//   sweep   a volume with no floor Warning (the Vacuum's brushes, by decision): it must show
//   shot    a Warning (if any) before Shots: no volume, the Shots are what you watch
//   hazard  a floor hazard (spec #22, Out of Scope): it only hurts while you stand in it
//   none    no Warning: it lets bugs out, or it is the one attack that always hits (the Coffer's tongue)
const eliteOf = (kind) => G().run.elites.list.find((x) => x.kind === kind);
const held = (start) => () => { start(); holdJelly(); };
const atVacuum = (a) => () => { const B = startVacuum(a); holdJelly(); againVacuum(B, a, 0.4); };
const atClog = (a) => () => {
  const B = clogFight();
  if (a === 'spray') { B.acidDone = 1; B.hp = B.maxHp * 0.4; }
  clogAgain(B, a, 0.75);
  if (a === 'spray') { B.state = 'spray'; B.stateT = 1.0; B.prevT = 1.0; }
};
export const EVERY_ATTACK = {
  1: {
    controller: { barrage: { is: 'volume', start: held(() => startController(0)) }, rumble: { is: 'volume', start: held(() => startController(1)) }, arrow: { is: 'none' }, drift: { is: 'volume', start: held(() => startController(3)) } },
    mug: { coffee: { is: 'volume', start: held(startCoffeeLob) }, spill: { is: 'volume', start: held(() => { startCoffeeLob(); G().run.elites.list.find((x) => x.kind === 'mug').next = 1; }) }, stir: { is: 'volume', start: held(() => { startCoffeeLob(); G().run.elites.list.find((x) => x.kind === 'mug').next = 2; }) } },
    kettle: { 'steam-ball': { is: 'volume', start: held(() => startKettle(0)) }, 'boil-dry': { is: 'volume', start: held(() => startKettle(1)) }, whistle: { is: 'volume', start: held(() => startKettle(2)) } },
    vacuum: {
      charge: { is: 'volume', start: atVacuum('charge') }, brushes: { is: 'sweep', start: atVacuum('brushes') }, spin: { is: 'shot', start: atVacuum('spin') },
      suction: { is: 'hazard' }, flies: { is: 'none' }, dump: { is: 'none' },
    },
  },
  2: {
    soap: { 'bubble-trap': { is: 'floor', start: held(() => startSoap(0)), during: () => G().run.elites.traps.some((b) => b.loose && !b.dead), end: () => { const E = G().run.elites, soap = E.list.find((x) => x.kind === 'soap'); soap.cool = 1e9; step(60 * 4, () => soap.state === 'idle'); soap.cool = 1e9; for (const B of E.traps) B.dead = true; step(60 * 6, () => !E.traps.length && !E.slicks.length); } }, 'bubble-ring': { is: 'shot', start: held(() => startSoap(1)) } },
    clock: { sweep: { is: 'volume', start: () => startClock(0) }, wreath: { is: 'shot', start: () => startClock(1) }, hour: { is: 'volume', start: () => startClock(2, { angry: true }) } },
    whipper: { balloon: { is: 'floor', start: held(startBalloon) }, piping: { is: 'volume', start: held(startPiping) } },
    clog: {
      lash: { is: 'volume', start: atClog('lash') }, snare: { is: 'volume', start: atClog('snare') }, roll: { is: 'volume', start: atClog('roll') }, spray: { is: 'shot', start: atClog('spray') },
      pinball: { is: 'volume', start: atClog('pinball') }, comb: { is: 'volume', start: atClog('comb') },
      shed: { is: 'none' },
      // the acid phase: its chunks' Warnings ride on the ducks; ended once they've shown
      acid: { is: 'volume', start: () => { const B = clogFight(); holdJelly(); B.hp = B.maxHp * 0.74; }, end: () => { const B = G().run.boss; B.endAcid(); B.toChase(); B.stateT = 1e9; } },
    },
  },
  3: {
    shark: Object.fromEntries([...new Set([...SHARK_ATTACKS.calm,...SHARK_ATTACKS.angry])].map(name=>[name,{
      is:'volume',start(){const b=sharkFight();holdJelly();if(name==='tornado')b.hp=b.maxHp*.84;b.begin(name);},
      during:()=>G().run.boss?.state===name&&G().run.boss?.phase!=='rest',
      end(){const b=G().run.boss;b.recover();b.clearHazards();b.state='idle';b.elapsed=-1e9;},
    }]).concat([['pools',{is:'hazard'}]])),
    // the Alligator on the pillows (elites.js): its frost balls' Blasts, its tail slams' ring walls, its pounce's Blast
    croc: { volley: { is: 'volume', start: () => startCroc(0) }, 'tail-slam': { is: 'volume', start: () => startCroc(1) }, pounce: { is: 'volume', start: () => startCroc(2) } },
    // the Bull on the changing table (elites.js): its rush's Blast, its spiral's Shots (a circle
    // Warning first, like the Soap Dispenser's bubble ring), its little bulls' lanes
    bull: { rush: { is: 'volume', start: () => startBull(0) }, spiral: { is: 'shot', start: () => startBull(1) }, minis: { is: 'volume', start: () => startBull(2) } },
    // the Coffer on the vanity desk (elites.js): its accordion strikes' Blasts, its jewels' Blasts. Its
    // tongue has no Warning: it can't be dodged, by the owner's call (docs/adr/0001)
    coffer: { accordion: { is: 'volume', start: () => startCoffer(0) }, tongue: { is: 'none' }, jewels: { is: 'volume', start: () => startCoffer(2) } },
  },
  4: {
    // the Encore (encore.js): every attack on its song's beat, each proven by its own encore/* story.
    // Floor waves have no Warning by decision (you watch the wave come: docs/adr/0001); a laser's
    // Warning is its faint floor line, a disco spot's its flash; the stage edge is a hazard
    // The silver DJ's records: a floor strip and the lane over it, from a solo booked on the next bar but one
    // The duet's Wall of sound: the floor strip and the slab over it (and a white strip behind the record),
    // behind one record booked to land on the next bar but one
    encore: { floor: { is: 'none' }, laser: { is: 'none' }, disco: { is: 'none' }, contact: { is: 'hazard' },
      records: { is: 'volume', scene: 2, start: () => { const B = G().run.boss; B.slot('silver', Math.ceil((B.beat ?? B.clock) / 4) * 4 + 4); },
        during: () => G().run.boss.records.casts.some((c) => c.warn), end: () => G().run.boss.stopActs() },
      // the gold DJ's flame lanes: from the second bar of a solo, each lane's floor strip and its volume
      pyro: { is: 'volume', scene: 2, start: () => { const B = G().run.boss; B.slot('gold', Math.ceil((B.beat ?? B.clock) / 4) * 4 + 4); },
        during: () => G().run.boss.pyro.warnings.some((w) => w.band.visible), end: () => G().run.boss.stopActs() },
      wall: { is: 'volume', scene: 2, start: () => { const B = G().run.boss, at = Math.ceil((B.beat ?? B.clock) / 4) * 4 + 4; B.wall.cast(at, at + 8, [B.records.cast(at, { from: () => B.hand('silver'), target: () => B.jellyAt(), stand: 99, face: 0 })]); },
        during: () => G().run.boss.wall.w?.state === 'warn', end: () => G().run.boss.stopActs() },
      // the Mashup: the records' Warnings and the flame lanes', both DJs out
      mashup: { is: 'volume', scene: 2, start: () => { const B = G().run.boss; B.slot('mashup', Math.ceil((B.beat ?? B.clock) / 4) * 4 + 4); },
        during: () => G().run.boss.pyro.warnings.some((w) => w.band.visible) || G().run.boss.records.casts.some((c) => c.warn), end: () => G().run.boss.stopActs() } },
    // the room's sun (sunrise.js): a floor hazard, its Warning always showing on its line
    sun: { light: { is: 'hazard' } },
    // the Singing Bowl on the lounge chair (elites.js), in the room: its rim rings' Warning (a disc and
    // the low ring wall over it), its hum's (a rectangle over the seat and the slab over it, all but a safe circle)
    bowl: { ring: { is: 'volume', scene: 1, start: () => startBowl(0) }, hum: { is: 'volume', scene: 1, start: () => startBowl(1) } },
    // the Mushroom Pillow on the sofa (elites.js), in the room: its spore spots' Warnings (a circle and
    // the column over each) and its Fairy ring's (a circle and the column over each of its eight caps)
    pillow: { spores: { is: 'volume', scene: 1, start: () => startPillow(0) }, fairy: { is: 'volume', scene: 1, start: () => startPillow(1) } },
    // the Headphones on the kitchen counter (elites.js), in the room: its shove waves' Warning (a white strip
    // and the lane over it) and its Stereo's (a floor square and the slab over it)
    headphones: { shove: { is: 'volume', scene: 1, start: () => startHeadphones(0, { hold: true }) }, stereo: { is: 'volume', scene: 1, start: () => startHeadphones(1, { hold: true }) } },
  },
};
// the Sourmere's own (src/mire.js; checked by mire/<kind>-every-attack-warns)
EVERY_ATTACK.mire = {
  barrowback: Object.fromEntries(ELITE_ATTACKS.barrowback.map((name) => [name, { is: 'volume', start: () => startBarrow(name) }])),
  gloamwing: Object.fromEntries(ELITE_ATTACKS.gloamwing.map((name) => [name, { is: 'volume', start: () => startGloam(name) }])),
  wickmother: Object.fromEntries(ELITE_ATTACKS.wickmother.map((name) => [name, { is: 'volume', start: () => startWick(name) }])),
  // and its Boss, the Underbell (underbell.js; checked by mire/underbell-every-attack-warns). Sting's seeds are Shots; the Kept mark the way they will swim themselves (mire/underbell-kept-swim-your-way)
  underbell: { ...Object.fromEntries(['fall', 'drum', 'toll', 'sting', 'close', 'spokes', 'drop', 'reach', 'pulse', 'hold'].map((name) => [name, { is: name === 'sting' ? 'shot' : 'volume', start: () => startUnder(name) }])), keep: { is: 'none' } },
};
// The Underbell's fight (the Sourmere's Boss), the night's end played through to it, and on to its second or third part; then she waits for the story to pick
export function underFight({ hurt = false, part = 1, ...more } = {}) {
  fresh({ bubbles: false, lash: false, elites: false, hurt, ...more }); const { run } = G(); run.t = run.duration - 0.001; step(60 * 6, () => run.phase === 'boss' && run.boss);
  const B = run.boss; B.wait = () => {}; const next = B.next; B.next = () => B.go('wait'); step(60 * 3, () => B.state === 'wait');
  for (const [n, way] of [[2, 'tear'], [3, 'settle']]) if (part >= n) { B.go(way); step(60 * 12, () => B.part === n && B.state === 'wait'); B.queue.length = 0; for (const e of B.walkers.splice(0)) G().enemies.kill(e, true); }
  B.goOn = () => { delete B.next; if (B.next !== next) B.next = next; B.next(); };
  return B;
}
// one of her attacks begun, the jelly held `d` m from her middle on bearing `a` (0: +z), as in the part of the fight it belongs to
export function startUnder(name, { d, a = 0.4, ...more } = {}) {
  const part = ['spokes', 'drop', 'reach'].includes(name) ? 2 : ['keep', 'pulse', 'hold'].includes(name) ? 3 : 1, B = underFight({ part, ...more });
  underHold(B, d ?? [0.62, 0.9, 0.5][part - 1], a); B.go(name); return B;
}
// The Underbell on a Bad Night, her first combo of `part` thrown at a jelly that goes round her at a walk, and Taken Back begun
export function startBack(part = 1, n = 0) {      // (`n`: which of that part's combos she takes back)
  const B = underFight({ part }); B.def = withBadNight({ ...B.def, badNight: CONTENT.bosses.underbell.badNight }); const d = [0.62, 0.9, 0.5][part - 1]; underHold(B, d, 0.4);
  B.round = { part, n: 0 }; B.combo = Object.values(B.def.combos)[part - 1][n].slice(); B.thrown.length = 0;
  B.goOn(); step(60 * 30, (f) => { const a = 0.4 + f / 60 * 0.42 / d, x = Math.sin(a) * d, z = Math.cos(a) * d; tp(x, B.floorAt(x, z) + 0.01, z); return B.state === 'takeback'; }); step(1); return B;
}
export function underHold(B, d, a = 0) { const x = Math.sin(a) * d, z = Math.cos(a) * d; tp(x, B.floorAt(x, z) + 0.01, z); return holdJelly(); }
// the Paleshore's own (src/shore.js; checked by shore/<kind>-every-attack-warns)
EVERY_ATTACK.shore = {
  wrackhound: Object.fromEntries(ELITE_ATTACKS.wrackhound.map((name) => [name, { is: 'volume', start: () => startHound(name) }])),
  saltwright: Object.fromEntries(ELITE_ATTACKS.saltwright.map((name) => [name, { is: 'volume', start: () => startSalty(name) }])),
  shellwarden: Object.fromEntries(ELITE_ATTACKS.shellwarden.map((name) => [name, { is: 'volume', start: () => startWarden(name) }])),
  // and its Boss, the Stillclaw (stillclaw.js; checked by shore/stillclaw-every-attack-warns)
  stillclaw: Object.fromEntries(['set', 'flick', 'sidle', 'growl', 'gate', 'over', 'leap', 'offer', 'throwing'].map((name) => [name, { is: 'volume', start: () => startStill(name) }]).concat(['wind', 'lightning', 'fire', 'ice', 'poison', 'prism'].map((name) => [name, { is: 'volume',
    // (what the jellies it wears do: laid over its own attacks, so the state of the Boss says nothing)
    start: () => { const B = stillFight(), W = B.worn; W.deal([name, ...['wind', 'fire', 'ice', 'poison'].filter((n) => n !== name).slice(0, 2)]); W.light(); step(70); W.wait = 1e9; stillHold(B, 0.8, 0.1); step(10); W.begin(name, W.jellies[0]); },
    during: () => G().run.boss.worn.cast?.name === name, end: () => step(60 * 12, () => !G().run.boss.worn.cast) }]))),
};
// the Morrowstrand's own (src/coast.js; checked by coast/<kind>-every-attack-warns)
Object.assign(EVERY_ATTACK.coast ||= {}, {
  // the Nightmantle's: its stars are Shots
  nightmantle: Object.fromEntries(ELITE_ATTACKS.nightmantle.map((name) => [name, { is: name === 'nightfall' ? 'shot' : 'volume', start: () => startManta(name) }])),
});
Object.assign(EVERY_ATTACK.coast ||= {}, { holdfast: Object.fromEntries(ELITE_ATTACKS.holdfast.map((name) => [name, { is: 'volume', start: () => startHoldfast(name, { angry: name === 'climb' }) }])) });
// The Stillclaw's fight (the Paleshore's Boss), the night's end played through to it, and on to its second or third part; then it waits for the story to pick (B.goOn() lets it choose again)
export function stillFight({ hurt = false, part = 1, ...more } = {}) {
  fresh({ bubbles: false, lash: false, elites: false, hurt, ...more }); const { run } = G(); run.t = run.duration - 0.001; step(60 * 9, () => run.phase === 'boss' && run.boss);
  const B = run.boss; B.wait = () => {}; const next = B.next; B.next = () => B.go('wait'); step(60 * 3, () => B.state === 'wait');
  for (const [n, way] of [[2, 'wear'], [3, 'grip']]) if (part >= n) { B.go(way); step(60 * 12, () => B.part === n && B.state === 'wait'); }
  B.goOn = () => { delete B.next; if (B.next !== next) B.next = next; B.next(); };
  return B;
}
// the jelly held `d` m in front of it (`a`: rad round from straight ahead), and one of its attacks begun
export function stillHold(B, d, a = 0) { const w = B.model.face + a, x = B.at.x + Math.sin(w) * d, z = B.at.z + Math.cos(w) * d; tp(x, B.y0 + 0.01, z); return holdJelly(); }
export function startStill(name, { d = 0.6, a = 0, part = name === 'offer' || name === 'throwing' ? 3 : name === 'gate' || name === 'over' || name === 'leap' ? 2 : 1, salt = name === 'flick' ? 1 : name === 'growl' ? 3 : 0, night = '', extra = 0, ...more } = {}) {      // (`night`: with its Bad Night's numbers. `extra`: how often it strikes once more than it always does: 0 never, 2 always)
  const B = stillFight({ part, ...more }), f = B.model.face; if (night) B.def = withBadNight(B.def); B.worn.lit = false; B.worn.stop(); stillHold(B, d, a); B.salt.clear();      // (its own attack alone: what it wears keeps still)
  { const S = B.def.skills; stub(S.set, 'twice', extra); stub(S.sidle, 'more', extra); stub(S.leap, 'hops', extra); }
  for (let i = 0; i < salt; i++) { const w = f + 0.9 + i * 1.7, x = B.at.x + Math.sin(w) * 0.62, z = B.at.z + Math.cos(w) * 0.62; B.salt.put([{ x: x - 0.12, z }, { x, z: z + 0.03 }, { x: x + 0.12, z }]); }
  if (salt) step(30); B.go(name); return B;
}
// the Morrowstrand's Broodkeeper (src/coast.js; checked by coast/broodkeeper-every-attack-warns)
Object.assign(EVERY_ATTACK.coast ||= {}, { broodkeeper: Object.fromEntries(ELITE_ATTACKS.broodkeeper.map((name) => [name, { is: 'volume', start: () => startBrood(name) }])) });
// The Farbell's fight (the Morrowstrand's Boss), the night's end played through to it, and on to its second, third or last part; then it waits for the story to pick (B.goOn() lets it choose again; the last part, inside it, goes on by itself)
export function bellFight({ hurt = false, part = 1, ...more } = {}) {
  fresh({ bubbles: false, lash: false, elites: false, hurt, ...more }); ownBeat(); const { run } = G();      // (from the first: the beat it begins on is never the speakers')
  run.t = run.duration - 0.001; step(60 * 14, () => run.phase === 'boss' && run.boss);
  const B = run.boss; B.wait = (dt) => { if (B.part < 3) B.grounded(dt); }; const next = B.next; B.next = () => B.go('wait'); step(60 * 9, () => B.state === 'wait');
  for (const [n, way] of [[2, 'call'], [3, 'stands']]) if (part >= n) { B.go(way); step(60 * 12, () => B.part === n && B.state === 'wait'); }
  if (part > 3) { B.go('swallow'); step(60 * 4, () => B.inside_); }
  B.goOn = () => { delete B.next; if (B.next !== next) B.next = next; B.next(); };
  return B;
}
// its end: inside it, the last hit
export function beatBell(B) {
  if (!B.inside_) { B.go('swallow'); step(60 * 4, () => B.inside_); } const P = G().player.position; step(60 * 2, () => B.open_); B.hp = B.left(3) * B.maxHp / B.skill('bars').hits; tp(0, B.y0 + 0.01, 0.3); step(1); B.damage(1); return P;
}
const BELL_PART = { rush: 2, rank: 2, among: 2, toll: 3, march: 3, drowned: 3, undertow: 3, longwave: 3, swallow: 3, inside: 4 };
// the jelly held at (x, z), and one of its attacks begun, itself `d` m the other way from the middle (parts 1 and 2)
export function startBell(name, { x = 0, z = 0.9, d = 0.7, part = BELL_PART[name] || 1, B = bellFight({ part }) } = {}) {      // (`B`: the same fight again, not a new one)
  B.waves.clear(); B.callOff(); B.arms.clear(); B.last = {}; if (part < 3) { const r = Math.hypot(x, z) || 1; B.at.set(-x / r * d, B.y0, -z / r * d); B.model.face = Math.atan2(x - B.at.x, z - B.at.z); } tp(x, B.y0 + 0.01, z); holdJelly(); B.go(name); return B;
}
Object.assign(EVERY_ATTACK.coast ||= {}, {
  // the Boss, the Farbell (farbell.js; checked by coast/farbell-every-attack-warns). What it throws is Shots, by itself and from the crowd
  farbell: Object.fromEntries(['volley', 'skip', 'drop', 'lash', 'grasp', 'rush', 'rank', 'among', 'toll', 'march', 'drowned', 'undertow', 'longwave', 'swallow', 'inside'].map((name) => [name, { is: name === 'volley' || name === 'among' ? 'shot' : 'volume', start: () => (name === 'inside' ? bellFight({ part: 4 }) : startBell(name)) }])),
});
// the test jungle's own Elites (src/jungle.js; checked by veilcrane/every-attack-warns and lampback/every-attack-warns)
EVERY_ATTACK.jungle = { veilcrane: Object.fromEntries(ELITE_ATTACKS.veilcrane.map((name) => [name, { is: 'volume', start: () => startCrane(name) }])),
  lampback: Object.fromEntries(ELITE_ATTACKS.lampback.map((name) => [name, { is: 'volume', start: () => startLamp(name) }])),
  loomwalker: Object.fromEntries(ELITE_ATTACKS.loomwalker.map((name) => [name, { is: 'volume', start: () => startLoom(name, { at: name === 'tune' ? [0, 0.4] : name === 'snap' ? [0, 0.16] : [0, 0.3] }) }])),
  // and its Boss, the Tanglecrown (tanglecrown.js; checked by tanglecrown/every-attack-warns)
  tanglecrown: Object.fromEntries(['strike', 'coil', 'noose', 'fell', 'sweep', 'charge', 'slam', 'spit', 'burrow'].map((name) => [name, { is: name === 'spit' ? 'shot' : 'volume', start: () => startTangle(name, tangleFight(), name === 'strike'), ...(name === 'slam' && { end: () => step(60 * 6) }) }])) };
// What a Boss does on a Bad Night only (`attack "<name>"` in its bad-night block), by Boss: apart from EVERY_ATTACK, so the plain fight's stories never begin it.
// Checked by bosses/bad-night-adds-an-attack; each goes off in its own Boss's stories
export const NIGHT_ATTACKS = { tanglecrown: { strangle: { is: 'volume', start: () => startStrangle(), end: () => step(60 * 20, () => G().run.boss.state !== 'strangle') } },
  underbell: { takeback: { is: 'volume', start: () => startBack(), end: () => step(60 * 20, () => G().run.boss.state !== 'takeback') } } ,
  stillclaw: { stare: { is: 'volume', start: () => startStill('stare', { d: 0.9, night: true }), end: () => step(60 * 30, () => G().run.boss.state !== 'stare') } },
  farbell: { two: { is: 'volume', start: () => startTwo(), end: () => step(60 * 30, () => G().run.boss.state !== 'two') } } };
// where to go in Two of You, for one that knows: out of what has shown for `late` s or more, here and (turned round the middle) over there, by the shortest way that is free
export function twoKnows(B, late = 0.25, go = swim) {
  const { player } = G(), P = player.position, O = B.A.mid, by = player.cfg.radius + 0.015, far = ARENA - player.cfg.radius - 0.01; if (B.state !== 'two' || !O) return go(0, 0); const on = B.strikes.filter((q) => q.w && q.t >= late);
  const inside = (w, x, z) => { const u = x - w.x, v = z - w.z, s = Math.sin(w.yaw), c = Math.cos(w.yaw), a = u * s + v * c; return w.shape === 'strip' ? a > -by && a < w.len + by && Math.abs(u * c - v * s) < w.width / 2 + by : Math.hypot(u, v) < w.r + by; };
  const marked = (x, z) => on.some((q) => inside(q.w, x, z) || inside(q.w, 2 * O.x - x, 2 * O.z - z)), bad = (x, z) => marked(x, z) || Math.hypot(x, z) > far || Math.hypot(2 * O.x - x, 2 * O.z - z) > far || Math.hypot(x - O.x, z - O.z) < 0.12;
  if (!marked(P.x, P.z)) { B.wayOut = null; return go(0, 0); } const to = B.wayOut; if (to && !bad(to[0], to[1])) { const x = to[0] - P.x, z = to[1] - P.z, l = Math.hypot(x, z); if (l > 0.01) return go(x / l, z / l); }      // (it keeps to the way it chose while that is free)
  for (let d = 0.03; d < 0.6; d += 0.03) for (let i = 0; i < 24; i++) { const u = Math.sin(i * Math.PI / 12), v = Math.cos(i * Math.PI / 12), x = P.x + u * d, z = P.z + v * d; if (!bad(x, z)) { B.wayOut = [x + u * 0.02, z + v * 0.02]; return go(u, v); } } go(0, 0);
}
// The Farbell on a Bad Night, in its first part or its second, and Two of You begun
export function startTwo({ part = 1, ...more } = {}) { const B = bellFight({ part }); B.def = withBadNight(B.def); return startBell('two', { part, B, ...more }); }
// The Tanglecrown on a Bad Night, off the taproot, the jelly swimming round it: and its Stranglehold begun
export function startStrangle(B = tangleFight(), raw = false) {
  B.def = withBadNight({ ...B.def, badNight: CONTENT.bosses.tanglecrown.badNight }); B.shedDone = raw; uncoil(B); B.combo = []; B.go('strangle'); return B;
}
// The Tanglecrown's fight (the test jungle's Boss), straight in: roots, fade, its Hollow, and its rise skipped; the jelly held `d` m in front of its head
export function tangleFight({ hurt = false } = {}) {
  fresh({ bubbles: false, lash: false, elites: false, hurt });
  const { run } = G();
  run.startBossIntro();
  step(60 * 4, () => run.phase === 'boss' && run.boss);
  const B = run.boss;
  step(60 * 12, () => B.state === 'stalk');
  B.def = { ...B.def, skills: { ...B.def.skills, stalk: { ...B.def.skills.stalk, time: 1e9, angryTime: 1e9 } } };   // (it waits for the story to pick)
  return B;
}
// the jelly `d` m out in front of its head (or, `behind`, of where its tail begins to rise)
export function tangleHold(B, d = 0.45, behind = false) {
  const { player } = G(), p = B.model.points, h = behind ? 88 : 0, a = behind ? B.tailWay(h) : B.look;
  const x = p[h * 3] + Math.sin(a) * d, z = p[h * 3 + 2] + Math.cos(a) * d;
  tp(x, B.floor + 0.05, z); holdJelly(); return player;
}
// off the taproot and stretched out over the floor, after a jelly that swims round it; `till`: what to wait for then
export function uncoil(B, till = () => !B.wound) {
  const C = B.C, P = G().player.position; let x = P.x - C.x, z = P.z - C.z;
  step(60 * 40, (f) => { const t = f / 60, a = t * 0.35 + Math.sin(t * 0.6) * 1.4, d = 0.95 + 0.45 * Math.sin(t * 0.37), dx = Math.sin(a) * d - x, dz = Math.cos(a) * d - z, l = Math.hypot(dx, dz) || 1, go = Math.min(l, 0.007); x += dx / l * go; z += dz / l * go; tp(C.x + x, B.floor + 0.05, C.z + z); return t > 7 && till(); });
}
// one of its attacks begun as it would begin it in a fight: the jelly where that attack suits
// (`straight`: its neck not bent far round first; from one that is, a strike can fall short of a jelly that stays)
// (`clear`: none of its own coils on the floor ahead of it, which it would go up over)
export function startTangle(name, B = tangleFight(), straight = false, clear = false) {
  // (at its tail: wherever round it the jelly would have it lash out)
  const across = name === 'sweep', tail = across || name === 'fell', p = B.model.points, at = { x: 0, z: 0 };
  const free = () => { if (B.wound) return false; const a = B.tailWay(94); for (const o of [0, 0.7, -0.7, 1.2, -1.2]) { at.x = p[282] + Math.sin(a + o) * 0.7; at.z = p[284] + Math.cos(a + o) * 0.7; if (Math.hypot(at.x - B.C.x, at.z - B.C.z) < 1.55 && B.tailFree(at, across)) return true; } return false; };
  const d = name === 'strike' ? 0.45 : 0.6, ahead = new B.pos.constructor(), room = () => { if (B.wound) return false; ahead.x = p[0] + Math.sin(B.look) * d; ahead.z = p[2] + Math.cos(B.look) * d; return Math.hypot(ahead.x - B.C.x, ahead.z - B.C.z) < 1.35 && (!/strike|slam|charge/.test(name) || B.roomFor(name, ahead)) && (!/coil|noose|burrow/.test(name) || B.ringsRound(ahead, ...(name === 'burrow' ? [1.4, 0.55, 0.1] : B[name + 'In']()))) && (!straight || Math.cos(B.look - B.neckYaw()) > 0.7) && (!clear || !B.liesAhead(0.9)); };   // (not out past the wall)
  uncoil(B, tail ? free : room);
  if (tail) { tp(at.x, B.floor + 0.05, at.z); holdJelly(); } else tangleHold(B, d);
  if (name === 'burrow') B.shedDone = true;
  B.combo = []; B.go(name);   // (by itself, not the middle of a combo)
  return B;
}
// swims it, with the real controls, along (x, z), or stops it
export const swim = (x, z) => { const { input, tpc } = G(); input.keys = new Set(x || z ? ['KeyW'] : []); if (x || z) tpc.yaw = Math.atan2(-x, -z); };
export const hop = () => { G().input.jumpQueued = true; };
// which Boss this act has (run.js BOSSES: the Clog's kind is 'hair')
const bossKind = () => ({ vacuum: 'vacuum', shark: 'shark', encore: 'encore', tanglecrown: 'tanglecrown', underbell: 'underbell', stillclaw: 'stillclaw', farbell: 'farbell' })[G().run.stage.boss.kind] || 'clog';
// the attacks the game has this act: each fighting Elite's, and the Boss's (calm and angry)
function attacksInGame(act) {
  const { run } = G(), out = {}, boss = bossKind(), A = { vacuum: VACUUM_ATTACKS, clog: CLOG_ATTACKS, shark: SHARK_ATTACKS, encore: ENCORE_ATTACKS }[boss];
  for (const e of run.elites.list) out[e.kind] = [...ELITE_ATTACKS[e.kind]];
  out[boss] = [...new Set([...A.calm, ...A.angry, ...(A.always || [])])];   // (`always`: not a turn, the shark's pools)
  if (STAGES[act - 1].sun) out.sun = ['light'];   // an act whose room has a sun (act 4), in either of its scenes
  // Bugs that warn (a behaviour word with a hostile `color`; none do now) are checked in act 3, listed
  // under `bugs` in EVERY_ATTACK
  const warning = act === 3 ? Object.entries(CONTENT.enemies).filter(([, T]) => warnsWith(T).length).map(([id]) => id) : [];
  if (warning.length) out.bugs = warning;
  return out;
}
// the behaviour words a Bug warns with: those drawn in a hostile colour (src/words.js `color`)
const warnsWith = (T) => T.vocabulary.filter((w) => ENEMY_WORDS[w]?.props && 'color' in ENEMY_WORDS[w].props);
// Elite and Boss Shots in flight
const shotsFlying = () => { const { run } = G(), els = run.elites; return els.bullets.length + els.soapBubbles.length + els.thrown.length + (run.boss?.shots?.length || 0) + els.list.reduce((n, e) => n + (e.brain?.shots?.length || 0), 0); };
// each volume showing, with the floor Warning under it (same spot, same fill), if there is one
// (a curved floor strip carries a chain of lane volumes along it: each stands on the strip's centre line)
export function volumePairs() {
  const w = shownWarnings(), at = (f, v) => Math.hypot(f.position.x - v.position.x, f.position.z - v.position.z) < 0.01 || (f.material.shape === 'strip' && stripLine(f).some((c) => Math.hypot(c.x - v.position.x, c.z - v.position.z) < 0.01));
  const under = (v) => (f) => at(f, v) && Math.abs(f.material.progress - v.material.progress) < 1e-6;
  return w.volume.map((v) => [v, w.floor.find(under(v))]);
}
// start one attack; check its Warning as it shows and fills, the shaders, and that it's gone after
export function checkAttack(who, name, a) {
  const { APT, batcher, run } = G(), r = {};
  // what the scene already shows is built first, so only what the attack adds counts (a story
  // before this one can leave something not yet drawn, like a jelly rebuilt in the creator)
  batcher.sync(); G().GAME.compile();
  const programs = new Set(APT.renderer.info.programs);   // (counted by which, not how many: three can release an unused one mid-attack)
  a.start();
  const boss = who === bossKind() ? run.boss : null, e = boss || a.during ? null : eliteOf(who);
  const shows = {
    volume: () => volumePairs().some(([, f]) => f && f.material.progress > 0.05),
    floor: () => { const w = shownWarnings(); return w.floor.some((f) => f.material.progress > 0.05) && !w.volume.length; },
    sweep: () => shownWarnings().volume.length > 0,
    shot: () => shotsFlying() > 0,
  }[a.is];
  // while this attack is the one going (not the next one after it)
  const during = a.during || (boss ? () => boss.state === name : () => e.state === 'windup' && ELITE_ATTACKS[who][e.attack] === name);
  // (an Elite's Shots fly as its attack ends: those count once it has started)
  const now = a.is === 'shot' ? () => started && shows() : () => during() && shows();
  const compile = () => { batcher.sync(); G().GAME.compile(); };
  let started = false, warned = false;
  step(60 * 8, () => {
    if (during()) started = true;
    if (!warned && during() && shownWarnings().floor.length) { warned = true; compile(); }   // its floor Warning, as soon as it shows
    return now() || (a.is !== 'shot' && started && !during());
  });
  r.shown = now();
  compile();   // and with its volume, or its Shots
  r.newShaders = APT.renderer.info.programs.filter((p) => !programs.has(p)).length;
  if (a.is === 'volume') {
    // every volume showing sits over its floor Warning, and the two fill on together
    const p1 = volumePairs(), was = p1.map(([v]) => v.material.progress);
    step(6);
    r.volumes = p1.length;
    r.filling = p1.length > 0 && p1.every(([v, f], i) => f && f.parent && v.parent && Math.abs(f.material.progress - v.material.progress) < 1e-6 && v.material.progress > was[i]);
  }
  // after the hit: keep it from starting another, let what's in flight land, then nothing shows
  if (boss && a.end) a.end(); else if (boss) { step(60 * 16, () => boss.state !== name);      // (no attack is longer)
    boss.stateT = 1e9; } else if (e) { step(60 * 14, () => e.state === 'idle'); e.cool = 1e9; } else { step(60 * 8, () => !during()); a.end(); }
  const els = run.elites;
  step(60 * 10, () => !els.blobs.length && !els.steams.length && !els.balloons.length && !els.rings.length && !shotsFlying());
  step(20);
  const w = shownWarnings();
  r.gone = !w.floor.length && !w.volume.length; if (!r.gone) r.left = w.floor.map((o) => [o.material.kind, o.material.progress, o.position.toArray().map((v) => +v.toFixed(2))]);
  return r;
}
export function everyAttack(act) {
  const listed = EVERY_ATTACK[act], inGame = attacksInGame(act), out = {}, bad = [];
  for (const [who, names] of Object.entries(inGame)) for (const n of names) if (!listed[who]?.[n]) bad.push(`${who} ${n}: not listed`);
  for (const [who, attacks] of Object.entries(listed)) {
    for (const [name, a] of Object.entries(attacks)) {
      if (a.scene && a.scene !== (G().run.stage.scene || 1)) continue;   // it's in the act's other scene
      if (!inGame[who]?.includes(name)) { bad.push(`${who} ${name}: not in the game`); continue; }
      if (!a.start) continue;   // a floor hazard, or no Warning
      const r = out[`${who} ${name}`] = checkAttack(who, name, a);
      if (!(r.shown && r.newShaders === 0 && r.gone && (a.is !== 'volume' || r.filling))) bad.push(`${who} ${name}`);
    }
  }
  return ok(!bad.length, { bad, ...out });
}
// run as if the Clog was just beaten (tests/run.mjs)
export const act3 = (name, s) => story('act3/' + name, { act: 3, ...s });
// run as if the shark was just beaten: act 4, the Encore's concert arena (tests/run.mjs)
// act 4 in its arena, the scene behind the living room's stage door (tests/run.mjs plays these on an act 4 page opened there)
export const act4 = (name, s) => story('act4/' + name, { act: 4, scene: 2, ...s });
// act 4's night in the living room, its first scene
export const night4 = (name, s) => story('night4/' + name, { act: 4, ...s });
// the Encore (encore.js): an act with no night goes straight into its fight; `beat`: where its set starts
// (guard: keep its opening force field, bosses.kdl start `guard`; most stories start past it)
// (`opens`: each stage opens on its set-piece, its Health held till it bows, as in play; off by default so a story
// can play the solo it wants from the start)
export const encoreFight = ({ beat = 0, guard = false, opens = false, ...opts } = {}) => {
  fresh({ hurt: true, bubbles: false, lash: false, elites: false, ...opts });
  const { run } = G();
  step(60 * 3, () => run.phase === 'boss' && run.boss);
  if (run.boss) { run.boss.song = null; run.boss.clock = beat; }   // (its own tempo clock: a recording that happens to be playing in the page keeps real time, not the story's)
  if (run.boss && !opens) { run.boss.opens = {}; run.boss.hold = null; }
  if (run.boss && !guard) { run.boss.guardT = 0; run.boss.opening = false; }
  return run.boss;
};
// the Great White One (shark.js): straight into the boss fight on the bed
export const sharkFight = (opts = {}) => {
  fresh({ hurt: true, bubbles: false, lash: false, elites: false, ...opts });
  const { run, menus } = G();
  run.startBossIntro();
  step(60 * 9, () => { if (menus.open) document.querySelector('.jf-card')?.click(); return run.phase === 'boss' && run.boss?.ready; });
  return run.boss;
};
// Where the Boss and the jelly are on screen in the fight view (pixels from the top): both in frame,
// the middle of the Boss below the top HUD band (the boss bar and the intro toast), and the jelly
// near the middle like in the Vacuum fight, not down at the bottom edge (within the middle 30-75%)
export const bossFrame = (B) => {
  const { APT, player } = G(), cv = APT.renderer.domElement.getBoundingClientRect();
  APT.camera.updateMatrixWorld();
  const px = (p) => { const q = p.clone().project(APT.camera); return { x: Math.round((q.x + 1) / 2 * cv.width), y: Math.round((1 - q.y) / 2 * cv.height), z: q.z }; };
  const c = B.center(), top = px(c.clone().setY(c.y + B.r * 1.5)), heart = px(c), jelly = px(player.position);
  const bottom = (sel) => { const el = document.querySelector(sel); return el && !el.hidden ? Math.round(el.getBoundingClientRect().bottom - cv.top) : 0; };
  const hud = Math.max(bottom('#hud .boss'), bottom('#hud .toast'));
  const inside = (p) => p.x > 0 && p.x < cv.width && p.y > 0 && p.y < cv.height && p.z < 1;
  const mid = jelly.y > cv.height * 0.3 && jelly.y < cv.height * 0.75;
  return { good: inside(heart) && inside(jelly) && mid && heart.y > hud && hud > 0, heartTop: top.y, hud, heart: [heart.x, heart.y], jelly: [jelly.x, jelly.y], screen: [Math.round(cv.width), Math.round(cv.height)] };
};
// a floor strip's centre line as drawn, in the world: the middle of each row across it, from its start
export function stripLine(f) {
  f.updateWorldMatrix(true, false);
  const p = f.geometry.attributes.position, out = [];
  for (let i = 0; i + 1 < p.count; i += 2) out.push(V(0, 0, 0).fromBufferAttribute(p, i).add(V(0, 0, 0).fromBufferAttribute(p, i + 1)).multiplyScalar(0.5).applyMatrix4(f.matrixWorld));
  return out;
}
export const phone = (name, s) => story('phone/' + name, { phone: true, ...s });

// a pool laid on the ground (ground-look.js drape): the furthest any of its points is from what is under it (m), how high it reaches from its lowest point to its highest,
// and the shortest and the longest of its spokes, in its radius
export function poolGap(m) {
  const P = m.geometry.attributes.position, v = V(0, 0, 0), n = 41, rim = P.count - n, W = G().run.world; let gap = 0, lo = Infinity, hi = -Infinity, least = 1, most = 0;
  m.updateWorldMatrix(true, false);
  for (let i = 0; i < P.count; i++) {
    v.fromBufferAttribute(P, i).applyMatrix4(m.matrixWorld); lo = Math.min(lo, v.y); hi = Math.max(hi, v.y);
    const h = W.castAll(v.clone().setY(v.y + 0.02), V(0, -1, 0), 0.1); gap = Math.max(gap, h ? Math.abs(v.y - h.point.y) : 1);
    if (i >= rim) { const d = Math.hypot(P.getX(i), P.getZ(i)); least = Math.min(least, d); most = Math.max(most, d); }
  }
  return { gap: +gap.toFixed(4), rise: +(hi - lo).toFixed(3), least: +least.toFixed(2), most: +most.toFixed(2) };
}
// for a land whose ground wears photo scans (src/jungle-textures.js GRIT): they came down, the ground draws them, and each is as light as the next, with slopes of its own
// All a land's scenery leans to one quiet tone (look.css --<land>-calm) and nothing that fights, hurts or is to be picked up does. spots: where to look from ([x, z, yaw])
// a land's soft lights on High: `one` is a light that must be among those looked at
export const softLights = (land, one) => ({
  about: "No soft light here hides High's corner shadows over its whole square: an additive one writes how strong it is as its alpha, not 1 all over.",
  [land]: true, setup() { fresh(); },
  play() {
    const bad = [], seen = []; G().APT.jungle.root.traverse((o) => { const m = o.material; if (!m?.isShaderMaterial || m.blending !== THREE.AdditiveBlending) return; seen.push(m.name); if (!m.premultipliedAlpha || /gl_FragColor = vec4\([^;]*, 1\.0\);/.test(m.fragmentShader)) bad.push(m.name); });
    return ok(seen.includes(one) && !bad.length, { bad, seen });
  },
});
export const calmScenery = (land, spots) => ({
  about: `The ${land}'s scenery is at least a fifth less colourful than it was painted (look.css --${land}-calm) and its lights and darks sit closer together (--${land}-soft), so that what fights stands out: the bugs in the same picture look as they did, and no sleeping Elite's body has it.`,
  [land]: true, readback: true,
  setup() { fresh({ bubbles: false, lash: false }); },
  play() {
    const { APT, gfx, tpc, player, enemies, batcher, run } = G(), M = APT.jungle, L = M.land, gl = APT.renderer.getContext(), w = gl.drawingBufferWidth, h = gl.drawingBufferHeight, dial = new Set(), soft = new Set(), seen = [], bug = [], ground = [];
    M.root.traverse((o) => { for (const m of [o.material].flat()) { const c = m?.uniforms?.uCalm; if (c?.value.w) { dial.add(c); soft.add(m.uniforms.uGentle); } } });
    const [calm] = dial, set = calm?.value.w, loud = [M.uniforms.uCalm, M.sower.uniforms.uCalm, ...run.elites.alive.map((e) => e.brain.model.uniforms.uCalm)].map((c) => c?.value.w), gentle = M.uniforms.uGentle.value;
    const [even] = soft, was = even?.value, pitch = tpc.pitch;
    if (dial.size !== 1 || soft.size !== 1) return ok(false, { dial: dial.size, soft: soft.size });
    const shot = () => { batcher.sync(); gfx.render(); const px = new Uint8Array(w * h * 4); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px); return px; };
    const far = (a, b, k) => Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]), hue = (a, k) => Math.max(a[k], a[k + 1], a[k + 2]) - Math.min(a[k], a[k + 1], a[k + 2]), middle = (v) => v.sort((a, b) => a - b)[v.length >> 1] ?? 0;
    for (const [x, z, yaw] of spots) {
      tp(x, L.at(x, z) + 0.01, z, yaw + Math.PI); player.facing = yaw; tpc.pitch = 0.4; step(20);
      const who = [['roach', -0.45, 0.3], ['ladybug', 0.3, 0.36], ['spider', -0.8, 0.46], ['beetle', 0.6, 0.45]].map(([kind, a, r]) => { const X = x + Math.sin(yaw + a) * r, Z = z + Math.cos(yaw + a) * r; return spawn(kind, V(X, Math.max(L.at(X, Z), M.level?.(X, Z) ?? -9) + 0.01, Z), { still: true, hp: 9999 }); });
      step(20); const on = shot(); calm.value.w = even.value = 0; const off = shot(); for (const e of who) e.root.visible = false; const none = shot(); calm.value.w = set; const hard = shot(); even.value = was;
      const hues = [0, 0], lit = [[], []], light = (a, k) => a[k] * 0.3 + a[k + 1] * 0.6 + a[k + 2] * 0.1, spread = (v) => { v.sort((a, b) => a - b); return v[Math.floor(v.length * 0.9)] - v[Math.floor(v.length * 0.1)]; };
      for (let k = 0; k < w * h * 4; k += 4) { const d = far(off, none, k); if (d > 60) bug.push(far(on, off, k)); else if (d < 6) { ground.push(far(on, off, k)); hues[0] += hue(on, k); hues[1] += hue(off, k); lit[0].push(light(on, k)); lit[1].push(light(hard, k)); } }
      enemies.clear(); seen.push({ less: +(1 - hues[0] / hues[1]).toFixed(3), closer: +(1 - spread(lit[0]) / spread(lit[1])).toFixed(3), of: bug.length });
    }
    tpc.pitch = pitch;
    const own = middle(bug), land_ = middle(ground);      // (over every spot: where leaves cross a bug a few of its pixels are theirs)
    return ok(gentle === 0 && loud.length === 5 && loud.every((v) => v === 0) && seen.every((s) => s.less > 0.2 && s.closer > 0.1 && s.of > 30) && own < land_ / 2, { set, loud, seen, own, land: land_ });
  },
});
export const scannedGround = (land, material, many) => ({
  about: `The ${land}'s ground wears ${many === 1 ? 'a photo scan' : `${many} photo scans`} close up, evened out so that from afar it is as light as it was.`,
  [land]: true,
  setup() { fresh({ bubbles: false }); },
  play() {
    let worn; G().APT.scene.traverse((o) => { for (const m of [o.material].flat()) if (m?.name === material) worn ||= m.uniforms.uGrit.value.image; });
    const one = worn.width * worn.height * 4, seen = Array.from({ length: worn.depth }, (_, q) => { let light = 0, steep = 0; for (let k = q * one; k < (q + 1) * one; k += 4) { light += worn.data[k + 2]; steep += (worn.data[k] - 128) ** 2; } return { light: Math.round(light * 4 / one), steep: Math.round(Math.sqrt(steep * 4 / one)) }; });
    return ok(loadScans.has(land) && worn.depth === many && seen.every((q) => Math.abs(q.light - 127) < 8 && q.steep > 5), { came: loadScans.has(land), seen });
  },
});

// A story about a sound that has recordings laid over it (recorded.js) comes twice: as it is until its pack is in, and with it in (`-recorded`). `role`: one that the pack has.
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const until = async (is) => { for (let i = 0; i < 200 && !is(); i++) await wait(50); return is(); };
export const letGo = async (...roles) => { setMuted(false); await Promise.race([wantPacks(), wait(3000)]); return until(() => !roles.some((r) => takeFrom(r))); };   // (let go of, in or still on its way, if a fight had asked for it; while sound is asleep no pack ever finishes, hence the race)
export const fetchPacks = async (...packs) => { setMuted(false); unlock(); await until(() => audio()?.ctx.state === 'running'); return (await Promise.all(packs.map((p) => loadPack(p)))).every(Boolean); };
export function bareAndRecorded(name, pack, role, def) {
  story(name, { ...def, body: def.play, async play() { return await letGo(role) ? def.play() : ok(false, { bare: false }); } });
  story(name + '-recorded', { ...def, body: def.play, about: 'With its recordings in: ' + def.about, async play() { return await fetchPacks(pack) ? def.play() : ok(false, { loaded: false }); } });
}
