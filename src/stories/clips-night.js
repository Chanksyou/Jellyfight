// Clips for the trailer, second half (src/stories/clips.js has the first): the Elites, the Bosses of acts 1 to 4,
// the stage, the end card plate. Same rules as there: a pilot plays the jelly like a player (never a held key script),
// the camera stays inside CONFIG.camera's range, nothing hits the jelly, and each scene is also the story `clips/<name>`.
// Filmed wide (and, for some, portrait) by `node tools/clips.mjs <name> --wide --no-music`; the cut list is
// tools/trailer-cut.json, which names each scene. `camera` is a function of `wide`.
import { bus, PLAYER } from '../events.js';
import { TeleMaterial } from '../vfx.js';
import { G, V, fresh, give, near, offs, ok, spawn, step, stub, tp } from './kit.js';
import { CLIPS, clip, steer } from './clips.js';
import { CORNERS } from '../encore-laser.js';
import { showForceField } from '../forcefield.js';
import { buildCharacter, drawnBigger, normalizeLook } from '../character.js';

// a hit on the jelly from `source` counts here (a scene's check wants none)
const countHits = (c, ...sources) => { c.hits = 0; offs.push(bus.on('damage_taken', (d) => { if (d.targetId === PLAYER && !d.drain && (!sources.length || sources.includes(d.source))) { c.hits++; c.by = (c.by || '') + ' ' + d.source + ':' + d.amount + '@' + (G().run.boss?.clock ?? 0).toFixed(1); } })); };
const elite = (kind) => G().run.elites.list.find((e) => e.kind === kind);
const away = (a, b) => Math.atan2(a.x - b.x, a.z - b.z);   // the yaw that looks from `a` to `b` is this + pi: the camera sits behind the jelly
// the floor circles an Elite has drawn that are filling now: [x, z, r, progress]
const circles = () => G().APT.scene.children.filter((o) => o.visible && o.material instanceof TeleMaterial && o.material.shape !== 'strip' && o.material.progress > 0.02)
  .map((o) => [o.position.x, o.position.z, o.scale.x, o.material.progress]);

// A player's dance round an Elite: keeps about `want` m from it, on its platform, swings to the other side every
// `swap` s (a ball aimed where you are heading finds nothing), steps out of a filling circle, and hops one it is
// stuck in. Returns the pilot(dt) for a scene.
function dance(kind, { want = 0.32, swap = 0.55, turn = 2.5, hop = true, clip: owner = {} } = {}) {
  const st = { wx: 0, wz: 0, side: 1, left: 0, hopT: 0, clip: owner };
  return (dt) => {
    const { player, input } = G(), e = elite(kind), P = player.position, W = e.spec.wake, B = e.base;
    st.left -= dt; st.hopT -= dt;
    if (st.left <= 0) { st.side *= -1; st.left = swap; }
    const out = Math.hypot(P.x - B.x, P.z - B.z) || 1, ox = (P.x - B.x) / out, oz = (P.z - B.z) / out;
    const ring = circles();
    let best = null, score = -Infinity;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, wx = Math.sin(a), wz = Math.cos(a), x = P.x + wx * 0.12, z = P.z + wz * 0.12;
      const d = Math.hypot(x - B.x, z - B.z);
      const edge = W ? Math.min(x - W.min[0], W.max[0] - x, z - W.min[2], W.max[2] - z) : 1;
      let s = -Math.abs(d - want) * 5 - Math.max(0, 0.08 - edge) * 25 + (wx * st.wx + wz * st.wz) * 0.15
        + (wx * -oz + wz * ox) * st.side * 0.5;   // round it, to the side it is swinging to
      for (const [cx, cz, cr, pr] of ring) { const g = Math.hypot(x - cx, z - cz); if (g < cr + 0.04) s -= 4 + pr * 6; }
      if (s > score) { score = s; best = [wx, wz]; }
    }
    [st.wx, st.wz] = best;
    if (hop && player.grounded && st.hopT <= 0 && ring.some(([cx, cz, cr, pr]) => pr > 0.6 && Math.hypot(P.x - cx, P.z - cz) < cr + 0.01)) { input.jumpQueued = true; st.hopT = 0.7; }
    if (hop && onBeat(st.clip, dt) && player.grounded) input.jumpQueued = true;   // and it hops on the beat as it goes
    steer(best[0], best[1], away(P, B), turn, dt);
  };
}

// an Elite scene: act 1's (or act 4's) Elite starts attack `atk`; filming begins as it winds up
// bugs out round the jelly, a few every 0.3 s, `n` in all (weak ones: the jelly's attack pops them as they come)
function swarm(c, dt, types, n, { r = 0.3, dy = 0.04, hp = 24, per = 3 } = {}) {
  c.swarmT = (c.swarmT || 0) + dt; c.sent ||= 0;
  while (c.sent < n && c.swarmT >= Math.floor(c.sent / per) * 0.3) {
    const a = c.sent * 2.4 + 0.7, d = r * (0.8 + 0.12 * (c.sent % 4));
    spawn(types[c.sent % types.length], near(Math.sin(a) * d, Math.cos(a) * d, dy), { hp }); c.sent++;
  }
}
const kills = (c) => { c.kills = 0; offs.push(bus.on('enemy_killed', () => { c.kills++; })); };
// a customised jelly for this scene: a look as the character creator saves it (character.js OPTIONS), on top of the player's own; put back after
export function wear(look) {
  const { player, run } = G(), was = player.avatar.look, put = (l) => player.setAvatar(drawnBigger(buildCharacter(normalizeLook(l), run.cfg.height)));
  put({ ...was, ...look }); offs.push(() => put(was));
}
// a camera move a player's mouse and wheel can make: from the first filmed frame, distance and pitch ease from [a, b] over `secs`
function move(c, dt, secs, dist, pitch) {
  const { tpc } = G();
  if (!c.rolling) return;   // (the pre-roll leaves the camera alone: the film tool sets the scene's camera as filming starts)
  c.moveT = (c.moveT || 0) + dt;
  const u = Math.min(1, (c.moveT || 0) / secs), k = u * u * (3 - 2 * u);
  if (dist) tpc.distance = dist[0] + (dist[1] - dist[0]) * k;
  if (pitch) tpc.pitch = pitch[0] + (pitch[1] - pitch[0]) * k;
}
// true once per beat of the trailer's music (128 BPM), counted from the first filmed frame: the jelly's hops take off on the beat
const BEAT = 60 / 128;
function onBeat(c, dt) {
  if (!c.rolling) return false;
  c.beatT = (c.beatT ?? 0) + dt;
  const n = Math.floor(c.beatT / BEAT + 1e-6);
  if (n === c.beatN) return false;
  c.beatN = n; return true;
}
const GEAR = ['guitarPick', 'bubbleWand', 'lemon', 'chili', 'trophy'];   // Treasures whose effects show

function eliteScene(name, { kind, at, atk = 0, act, scene, about, secs = 2, camera, ready, check, want, swap, up = 0.05, hop = true, jelly = null, ups = [], look = null, bugs = ['roach', 'ants', 'spider'], swarmR = 0.36 }) {
  clip(name, {
    about, secs, act, scene, loop: false, camera,
    setup() {
      fresh({ types: jelly });   // (the jelly attacks: its type's attack, Attack upgrades and Treasures. Staged: with a crowd on the platform the jelly cannot be hurt in these shots, as in most stories)
      G().run.upgrades.push(...ups); give(...GEAR); if (look) wear(look);
      kills(this);
      if (act === 4) stub(G().run, 'song', null);   // (act 4: the run counts its own beats at the act's tempo, as the filming clock does not drive the song)
      tp(at[0], at[1] + up, at[2], 0);
      const e = elite(kind); e.next = atk; e.cool = 0; e.hp = e.maxHp *= 20;   // (it outlasts the shot)
      countHits(this); this.fired = this.struck = 0;
      this.pilotFn = dance(kind, { want, swap, hop, clip: this });
    },
    piloting() { return true; },
    pilot(dt) {
      const e = elite(kind); this.fired = Math.max(this.fired || 0, e.fired || 0); this.struck = Math.max(this.struck || 0, e.struckN || 0);   // (the Elite forgets both when it goes back to idle)
      swarm(this, dt, bugs, 12, { hp: 8, r: swarmR }); this.pilotFn(dt); move(this, dt, secs, [0.8, 0.42], [0.85, 0.45]);   // the camera pushes in and down
    },
    ready: ready || (() => { const e = elite(kind); return e.state === 'windup' && e.stateT > 0.1; }),
    check() { const e = elite(kind); return check({ state: e.state, fired: Math.max(this.fired || 0, e.fired || 0), struckN: Math.max(this.struck || 0, e.struckN || 0) }, this); },
  });
}
// behind the jelly, low, looking at the Elite; `wide` frames more room round them
const behind = (kind, d = 0.5, pitch = 0.5) => (wide) => {
  const e = elite(kind), P = G().player.position;
  return { pitch, distance: wide ? d : d * 0.85, yaw: away(P, e.base) };
};

eliteScene('elite-kettle', {
  kind: 'kettle', look: { body: 'lion', color: '#ff5a4e', accent: '#ffd23a', top: 'chef' }, jelly: 'fire', ups: ['wildfire', 'fireBreath'], at: [4.5, 0.91, 3.45], atk: 0, about: 'The Kettle (act 1 Elite) charges its steam ball and fires three at the swimming jelly, which keeps changing direction round the counter while its fire burns the bugs coming at it. Staged: the jelly cannot be hurt.',
  camera: behind('kettle', 0.52, 0.5), swap: 0.45,
  check(e, c) { return ok((e.fired || 0) >= 1 && c.kills >= 1, { fired: e.fired, state: e.state, hits: c.hits, by: c.by, kills: c.kills }); },
});

eliteScene('elite-controller', {
  kind: 'controller', hop: false, look: { body: 'box', color: '#ffd23a', accent: '#6b6bff', eyes: 'pixelshades', top: 'headset' }, jelly: 'lightning', ups: ['conductor', 'chainReaction'], at: [1.62, 0.61, 4.47], atk: 0, about: 'The Controller (act 1 Elite) lays its four button symbols round the jelly; the jelly swims out and hops one as it fills, its lightning arcing through the bugs round it. Staged: the jelly cannot be hurt.',
  camera: behind('controller', 0.5, 0.55), swap: 0.75, want: 0.28,
  // (its symbols are laid as filming starts: ready() waits for the windup. Whether one has gone off by the end depends on the roll: the jelly's lightning can stun the Controller out of it)
  check(e, c) { return ok(c.kills >= 1, { fired: e.fired, state: e.state, hits: c.hits, by: c.by, kills: c.kills }); },
});
eliteScene('elite-mug', {
  kind: 'mug', look: { body: 'moon', color: '#4fb3ff', accent: '#f4efe6', finish: 'frost', top: 'beanie', topColor: '#ff6fb5' }, jelly: 'ice', ups: ['shatterShards', 'icicleLance'], at: [0.62, 0.78, 2.95], atk: 0, about: 'The Mug (act 1 Elite) lobs coffee at the jelly; the jelly swims out of the circles and freezes the bugs round it. Staged: the jelly cannot be hurt.',
  camera: behind('mug', 0.5, 0.5), swap: 0.5,
  check(e, c) { return ok(c.kills >= 1, { state: e.state, hits: c.hits, by: c.by, kills: c.kills }); },
});
// act 4: the Singing Bowl's rim ring, filmed from two beats before the strike so the strike lands on the third beat of
// the shot (128 BPM: a bar is 1.875 s) and the ring rolls out over the rest
eliteScene('elite-bowl', {
  kind: 'bowl', swarmR: 0.18, look: { body: 'crystal', color: '#b77bff', accent: '#ff6fb5', finish: 'opal', top: 'tiara' }, jelly: 'prism', ups: ['splitSpectrum', 'crystalWeb'], at: [3.17, 0.48, 1.275], atk: 0, act: 4, about: 'The Singing Bowl (act 4 Elite) rings its rim on the bar: the jelly, on the lounge chair, hops the ring wall as it rolls out; filming starts two beats before the first strike; its light beam cuts the bugs round it. Staged: the jelly cannot be hurt.',
  camera: behind('bowl', 0.45, 0.5), swap: 0.7, want: 0.3,
  ready() { const e = elite('bowl'), E = G().run.elites; return !!e.strikes && e.strikes[0] - E.beat <= 2 && e.strikes[0] - E.beat > 1.9; },
  check(e, c) { return ok(c.kills >= 1 && e.struckN >= 1, { struck: e.struckN, hits: c.hits, by: c.by, kills: c.kills }); },
});

// --- Bosses
const bossBehind = (d = 0.6, pitch = 0.55) => (wide) => { const { player: P, run } = G(); return { pitch, distance: wide ? d : d * 0.85, yaw: away(P.position, run.boss.position) }; };

// the Vacuum's suction: the charge scene's pilot and camera, filmed from the moment the suction starts
const charge = CLIPS['vacuum-charge'];
clip('vacuum-suction', {
  ...charge, about: "The Vacuum (act 1 Boss) pulls with suction rings and then spins; the same pilot as vacuum-charge keeps the jelly circling close and hopping the brushes. Filming starts as the suction does. At most 2 hits.", secs: 4, loop: false,
  setup() { charge.setup.call(this); this.forced = false; },
  ready() { const B = G().run.boss; if (B && !this.forced) { B.next = 1; this.forced = true; } return !!B && B.state === 'suction' && B.stateT > 0.1; },   // (its first turn is the charge, its second the suction)
});

// the picture only: the arena's force field is not drawn (its walls still hold the jelly in)
const noField = () => G().run.bossWalls?.forEach((m) => { if (m.userData.field) showForceField(m.userData.field, false); });

// the Vacuum loses its temper: a close-up as it drops under half Health, sparks off its lid and the ring turning orange,
// then its faster attacks; the charge scene's pilot, the camera low and close and pushing in
clip('vacuum-angry', {
  about: 'The Vacuum (act 1 Boss) drops under half Health and enrages: sparks, a whirling lidar, its ring goes orange, and it attacks twice as fast. A low close-up: the jelly darts and hops round it 30 cm out. Staged: the arena force field is not drawn and the jelly cannot be hurt.',
  secs: 3.75, loop: false, prerollMax: 12,
  camera: () => { const { player: P, run } = G(); return { pitch: 0.45, distance: 0.26, yaw: away(P.position, run.boss.position) }; },
  setup() { fresh({}); G().run.startBossIntro(); Object.assign(this, { forced: false, a: 0, hopT: 0, side: 1, sideT: 0 }); },
  piloting() { return G().run.phase === 'boss' && !!G().run.boss; },
  ready() { const B = G().run.boss; if (!B || B.rise < 1) return false; if (!this.forced) { this.forced = true; noField(); B.hp = B.maxHp * 0.49; } return !!B.wasAngry; },
  pilot(dt) {
    const { run, player, input } = G(), B = run.boss.position, P = player.position;
    this.sideT -= dt; this.hopT -= dt;
    if (this.sideT <= 0) { this.sideT = 0.7; this.side *= -1; }   // it swings one way round it, then back
    const out = Math.hypot(P.x - B.x, P.z - B.z) || 1, ox = (P.x - B.x) / out, oz = (P.z - B.z) / out, pull = (0.32 - out) * 4;
    if (onBeat(this, dt) && player.grounded) input.jumpQueued = true;   // a hop on every beat
    steer(ox * pull - oz * this.side, oz * pull + ox * this.side, away(P, B), 2.5, dt);
  },
  check() { const B = G().run.boss, d = Math.hypot(G().player.position.x - B.position.x, G().player.position.z - B.position.z); return ok(B.wasAngry && d < 0.6, { angry: B.wasAngry, d, state: B.state }); },
});

// act 3: the Great White One's dive. The fin slides under the quilt to where the jelly is (it follows 1 s), a Warning
// fills, and it bursts out; four times. A pilot swims clear of the fin and out of the burst circle.
clip('quilt-fin', {
  about: 'The Great White One (act 3 Boss) dives: only its fin shows, sliding under the quilt after the jelly, then it bursts out where the jelly was; the jelly keeps moving and takes no hit over 7.5 s.',
  secs: 7.5, act: 3, loop: false, prerollMax: 20,
  camera: bossBehind(0.45, 0.5),   // (not the fight's own high view (setup drops it): a low one a player can reach)
  setup() {
    fresh({ hurt: true, bubbles: false, lash: false, elites: false });
    const { run, menus } = G();
    run.startBossIntro();
    step(60 * 6, () => { if (menus.open) document.querySelector('.jf-card')?.click(); return run.phase === 'boss' && run.boss?.ready; });
    const { tpc } = G(); tpc.fight = null; tpc.fightK = 0;
    Object.assign(this, { wx: 0, wz: 0, started: false, marks: null, clock: 0, ph: null });
    countHits(this); wear({ color: '#ff6fb5', accent: '#f4efe6', eyes: 'snorkel', top: 'sharkfin' });
  },
  piloting() { return G().run.phase === 'boss' && !!G().run.boss; },
  ready() { const B = G().run.boss; if (!this.started) { this.started = true; B.begin('dive'); } return B.state === 'dive' && B.phase === 'track'; },
  pilot(dt) { { const B = G().run.boss; if (this.rolling) { this.clock = (this.clock || 0) + dt; if (B.phase !== this.ph) { this.ph = B.phase; (this.marks ||= []).push(B.phase + '@' + this.clock.toFixed(2)); } } }
    move(this, dt, 3.75, [0.9, 0.45], [1.0, 0.5]);   // a crane down to the water as the fin comes
   
    const { run, player } = G(), B = run.boss, P = player.position, A = run.stage.boss, F = B.position;
    const ring = B.warning?.floor ? [[B.target.x, B.target.z, B.def.skills.dive.radius]] : [];
    let best = null, score = -Infinity;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, wx = Math.sin(a), wz = Math.cos(a), x = P.x + wx * 0.2, z = P.z + wz * 0.2;
      const wall = Math.min(x - A.arenaMin[0], A.arenaMax[0] - x, z - A.arenaMin[2], A.arenaMax[2] - z);
      const d = Math.hypot(x - F.x, z - F.z);
      let s = Math.min(d, 0.6) * 4 - Math.max(0, 0.12 - wall) * 30 + (wx * this.wx + wz * this.wz) * 0.3;
      for (const [cx, cz, cr] of ring) { const o = Math.hypot(x - cx, z - cz); if (o < cr + 0.12) s -= 40 + (cr + 0.12 - o) * 100; }
      if (s > score) { score = s; best = [wx, wz]; }
    }
    [this.wx, this.wz] = best;
    steer(best[0], best[1], away(P, F), 2.0, dt);
  },
  check() { const B = G().run.boss; return ok(this.hits === 0 && (B.repeats || 0) >= 1 && !!this.marks, { hits: this.hits, by: this.by, marks: this.marks, repeats: B.repeats, state: B.state }); },
});

// act 2: the Clog's second acid phase: the tub is full of acid, the ducks circle the whirlpool, and the jelly rides them
clip('duck-ride', {
  about: 'The Clog (act 2 Boss), second acid phase: the acid swirls and the four rubber ducks circle; the jelly hops onto the duck that is not being targeted, rides it, and hops to the next one; it takes no hit from the acid or the hair chunks.',
  secs: 3.75, act: 2, loop: false, prerollMax: 20,
  camera: () => { const { player: P, run } = G(); return { pitch: 0.62, distance: 0.6, yaw: away(P.position, run.boss.mid) }; },
  setup() {
    fresh({ hurt: true, bubbles: false, lash: false });
    const { run, menus } = G();
    run.startBossIntro();
    step(60 * 6, () => { if (menus.open) document.querySelector('.jf-card')?.click(); return run.phase === 'boss' && run.boss?.rise >= 1; });
    const B = run.boss; B.acidDone = 1; B.hp = B.maxHp * 0.24;   // its second acid phase begins (the whirlpool)
    Object.assign(this, { hop: 0 });
    countHits(this); wear({ body: 'egg', color: '#8ee07a', accent: '#ffd23a', top: 'duck' });
  },
  piloting() { const B = G().run.boss; return !!B?.acid && B.acid.phase === 'volley'; },
  ready() { const B = G().run.boss; return B.state === 'acid' && B.acid.phase === 'volley' && B.acid.round >= 1 && B.acid.next > 0.4; },
  pilot(dt) {
    const { run, player, input } = G(), B = run.boss, P = player.position, A = B.acid, i = A.safe >= 0 ? A.safe : 0, d = B.ducks[i], D = d.g.position;
    const top = d.y + B.duckTop, dist = Math.hypot(P.x - D.x, P.z - D.z);
    this.hop -= dt;
    const aboard = Math.abs(P.y - top) < 0.03 && dist < B.duckL * 0.35;
    if (!aboard && dist < 0.13 && player.grounded && this.hop <= 0) { input.jumpQueued = true; this.hop = 0.7; }
    steer(aboard ? 0 : D.x - P.x, aboard ? 0 : D.z - P.z, away(P, B.mid), 2.5, dt);
  },
  check() { const B = G().run.boss; return ok(this.hits === 0 && !!B.acid, { hits: this.hits, phase: B.acid?.phase }); },
});

// the end card's plate: the title screen's jelly, bobbing in the dark water (the menu's own animation; the page's text is
// hidden by the film tool, the logo goes on in the cut)
clip('title-jelly', {
  about: 'The title screen: the player\'s jelly hangs in the menu\'s dark water and bobs on its own (no HUD, no menu text in the film). Filmed for 5.6 s.',
  secs: 5.7, loop: false, still: 0, camera: {},
  setup() {
    fresh({ elites: false });
    const { mainMenu: menu } = G();
    menu.show(); menu.overlay.hidden = false;
  },
  ready() { return G().mainMenu.home && !G().mainMenu.overlay.hidden; },
  check() { const m = G().mainMenu; return ok(m.home && !m.overlay.hidden, { home: m.home }); },
});

// the last frame: the Vacuum's ring light blinks on in the dark. The Vacuum stands still in its arena with its ring off,
// the jelly (out of its way) looks at it; the ring comes on with a flash, as the game lights it, and settles blue.
clip('button', {
  about: 'The act 1 Vacuum waits, its ring light off, in front of the jelly; at 0.5 s the ring blinks on (a flash, then its blue) and the Vacuum stays still. No attack runs.',
  secs: 2, loop: false, prerollMax: 12,
  camera: () => { const { player: P, run } = G(); return { pitch: 0.45, distance: 0.2, yaw: away(P.position, run.boss.position) }; },
  setup() {
    fresh({ hurt: true, bubbles: false, lash: false });
    G().run.startBossIntro();
    this.t = 0; this.frozen = false;
  },
  piloting() { return false; },
  ready() {
    const B = G().run.boss;
    if (!B || B.rise < 1) return false;
    stub(B, 'update', () => ({ push: null })); stub(B, 'setLight', () => {}); B.ringMat.emissiveIntensity = 0;   // (it stands as it is, ring off)
    noField();
    stub(G().gfx.renderer, 'toneMappingExposure', G().gfx.renderer.toneMappingExposure * 0.3);   // the room goes dark for the last frame (the picture only)
    tp(B.position.x + Math.sin(B.heading) * 0.4, 0.05, B.position.z + Math.cos(B.heading) * 0.4);   // in front of it, close
    return true;
  },
  pilot(dt) {
    const B = G().run.boss;
    this.t += dt;
    const on = this.t >= 0.5, flash = on ? Math.max(0, 1 - (this.t - 0.5) / 0.25) : 0;
    B.ringMat.color.setHex(0x4ab8ff); B.ringMat.emissive.setHex(0x4ab8ff);
    B.ringMat.emissiveIntensity = on ? 2 + 7 * flash : 0;
  },
  check() { const B = G().run.boss; const d = B.position.distanceTo(G().player.position); return ok(B.ringMat.emissiveIntensity >= 2 && B.hp === B.maxHp && d < 0.8, { ring: B.ringMat.emissiveIntensity, d, at: [G().player.position.x, G().player.position.z], boss: [B.position.x, B.position.z, B.heading] }); },
});

// act 4's stage (the Encore's arena): the disco ball drops and throws 32 light spots that wheel for 3 beats, stop, flash and
// strike on the 4th; the jelly weaves between the spots where they will stop. Filmed from the show's second beat (2 s; a bar is
// 1.875 s at 128 BPM), so the strike lands on the shot's fourth beat. The two DJs stay out of the frame (the camera looks at the floor and the ball);
// the Encore's recorded song is never loaded (run.song is off, the fight keeps its own clock) and the film tool checks that.
clip('stage-lasers', {
  about: 'The Encore\'s stage (act 4, scene 2), set 2: the disco ball drops and its 32 spots wheel, stop and strike on the fourth beat; the jelly weaves between where they stop and takes no hit. The song is off.',
  secs: 2, act: 4, scene: 2, loop: false, prerollMax: 20,
  camera: () => { const P = G().player.position; return { pitch: 0.5, distance: 0.34, yaw: Math.atan2(P.x - 0, P.z - 0.3) }; },   // (not the fight's own high view (setup drops it): low, behind the jelly from the floor's side, the ball ahead, the booth off to the left)
  setup() {
    fresh({ hurt: true, bubbles: false, lash: false, elites: false });
    const { run } = G();
    stub(run, 'song', null);   // (the Encore's recording is never loaded or played)
    step(60 * 3, () => run.phase === 'boss' && run.boss);
    const B = run.boss;
    B.opens = {}; B.hold = null; B.guardT = 0; B.opening = false; B.hp = B.maxHp * 0.74;
    B.disco.visit(Math.ceil(B.clock / 4) * 4 + 8);
    const { tpc } = G(); tpc.fight = null; tpc.fightK = 0;
    stub(B, 'slot', () => false);   // (no DJ solo starts)
    B.floor.reset(); stub(B.floor, 'update', () => {});   // (the floor waves rest for this shot: the ball's spots and the lasers play)
    tp(-0.3, 0.01, 0.52);   // on the floor beside the ball, with room behind for the camera inside the rail
    Object.assign(this, { c: -1, cyc: '', goal: null, spots: [] });
    countHits(this); wear({ body: 'gem', color: '#6b6bff', accent: '#ff6fb5', pattern: 'mirror', eyes: 'shades', finish: 'neon' });
  },
  piloting() { const B = G().run.boss; return !!B && B.disco.show != null; },
  ready() { const D = G().run.boss.disco; return D.show != null && D.beat - D.show >= 1 && D.beat - D.show < 1.1; },   // a beat into the show: the strike lands on the shot's fourth beat
  pilot(dt) { move(this, dt, 2, [0.6, 0.3], [0.8, 0.5]);   // a push in under the ball
   
    const { run, player } = G(), D = run.boss.disco, P = player.position, u = Math.max(0, D.beat - D.show), c = Math.floor(u / 4);
    if (c !== this.c) {   // where this cycle's spots stop (and strike)
      this.c = c; this.goal = null; this.spots = [];
      const t = D.turn(c * 4 + 3);
      for (let i = 0; i < 32; i++) { const q = D.spot(i, t, V(0, 0, 0)); if (q) this.spots.push([q.x, q.z]); }
    }
    // the laser planes aimed by now: [corner x, z, across x, z] (each sweeps 10 cm to its side over a beat)
    const L = run.boss.lasers, beams = L.casts.filter((k) => k.on && D.beat < k.at + 1.2).map((k) => { const [cx, cz] = CORNERS[k.corner], { nx, nz } = L.line(k, 0); return [cx, cz, nx, nz, k.at]; });
    const key = c + '|' + beams.map((b) => b[4]).join();
    if (key !== this.cyc || !this.goal) {   // the gap nearest home that no stopped spot and no laser covers (home swaps sides each 4 beats, so the jelly keeps weaving)
      this.cyc = key;
      let far = Infinity; const hx = -0.3 + (c % 2 ? 0.12 : -0.12);
      for (let gx = -0.6; gx <= 0; gx += 0.03) for (let gz = 0.42; gz <= 0.64; gz += 0.03) {   // (past the stage flames' reach)
        if (this.spots.some(([sx, sz]) => Math.hypot(gx - sx, gz - sz) < D.spotR + 0.07)) continue;
        if (beams.some(([cx, cz, nx, nz]) => { const a = (gx - cx) * nx + (gz - cz) * nz; return a > -0.08 && a < 0.18; })) continue;
        const d = Math.hypot(gx - hx, gz - 0.52);
        if (d < far) { far = d; this.goal = [gx, gz]; }
      }
    }
    this.goal ??= [P.x, P.z];
    const gx = this.goal[0] - P.x, gz = this.goal[1] - P.z, gd = Math.hypot(gx, gz), best = gd > 0.02 ? [gx / gd, gz / gd] : [0, 0];
    if (onBeat(this, dt) && player.grounded) G().input.jumpQueued = true;   // it hops on the beat
    steer(best[0], best[1], Math.atan2(P.x - 0, P.z - 0.3), 2.0, dt);
  },
  check() { const D = G().run.boss.disco; const P = G().player.position; return ok(this.hits === 0 && D.show != null && Math.hypot(P.x + 0.3, P.z - 0.52) < 0.4, { hits: this.hits, by: this.by, show: D.show, beat: D.beat, at: [P.x, P.z] }); },
});

// "Multiple jelly types": the Lightning Jelly with a high Fire rate and a long Range, its arcs chaining through a crowd
clip('lightning-storm', {
  about: 'Trailer: the Lightning Jelly with 4x Fire rate, 2.5x Range, four Lightning Attack upgrades and Treasures darts and hops across the bathroom floor (act 2) while 40 bugs of five kinds come at it; its arcs chain through them (at least 15 die in 3.75 s).',
  secs: 3.75, act: 2, loop: false, music: false,
  home: [0.95, 6.45], reach: [0.2, 0.25], crowd: 0.42,
  camera: () => ({ pitch: 0.6, distance: 0.75 }),
  setup() {
    fresh({ elites: false, types: 'lightning' }); tp(this.home[0], (this.up || 0) + 0.05, this.home[1], 0);
    const { run } = G();
    run.upgrades.push('conductor', 'chainReaction', 'overcharge', 'surge'); give(...GEAR);
    run.stats.fireRate *= 4; run.stats.range *= 2.5;
    Object.assign(this, { a: 0, dartT: 0, yaw: 0 }); kills(this); wear({ body: 'comb', color: '#ffd23a', accent: '#4fb3ff', eyes: 'glasses3d', top: 'propeller' });
  },
  piloting() { return true; },
  ready() { return this.kills >= 3; },
  pilot(dt) { move(this, dt, 3.75, [0.45, 0.9], [0.5, 0.75]);   // a pull back as the storm spreads
   
    const P = G().player.position;
    swarm(this, dt, ['roach', 'ants', 'mosquito', 'spider', 'housefly'], 40, { r: this.crowd, hp: 30, per: 5 });
    // darts between points round the floor (a new one on every beat, across the middle) and hops as it turns
    if (onBeat(this, dt)) { this.a += 2.5; if (G().player.grounded) G().input.jumpQueued = true; }
    const x = this.home[0] + Math.sin(this.a) * this.reach[0], z = this.home[1] + Math.cos(this.a) * this.reach[1];
    steer(x - P.x, z - P.z, this.yaw = (this.yaw ?? 0) + dt * 0.5, 1.6, dt);
  },
  check() { return ok(this.kills >= 15, { kills: this.kills, sent: this.sent }); },
});

// "Become overpowered": the same Lightning Jelly far into a run, 8x Fire rate and 3x Range, every Lightning Attack upgrade it can stack and
// a shelf of area Treasures all going off, in the middle of a crowd of 90 that keeps coming
clip('overpowered', {
  ...CLIPS['lightning-storm'],
  about: 'Trailer: an overpowered build mid-fight on the sofa seat (act 1). The Lightning Jelly with 8x Fire rate, 3x Range, eight Lightning Attack upgrades and ten area Treasures (Guitar Pick, Bath Bomb, Bath Salt, Ice Cube, TV Remote, Marble and more) darts and hops on the beat while 90 bugs of six kinds pour in; at least 40 die in 3.75 s. Filming starts once 12 are already dead.',
  prerollMax: 15, act: undefined,
  home: [2.0, 1.55], reach: [0.42, 0.07], crowd: 0.4, up: 0.51,   // along the sofa seat
  setup() {
    fresh({ elites: false, types: 'lightning' }); tp(this.home[0], this.up + 0.05, this.home[1], 0);
    const { run } = G();
    run.upgrades.push('conductor', 'chainReaction', 'overcharge', 'surge', 'stormCell', 'ballLightning', 'overload', 'staticCharge');
    give(...GEAR, 'bathSalt', 'bathBomb', 'iceCube', 'remote', 'marble', 'guitarPick', 'guitarPick');
    run.stats.fireRate *= 8; run.stats.range *= 3;
    Object.assign(this, { a: 0, dartT: 0, yaw: 0 }); kills(this); wear({ body: 'crystal', color: '#b77bff', accent: '#ffd23a', eyes: 'nova', top: 'goldcrown', finish: 'neon' });
  },
  ready() { return this.kills >= 12; },
  pilot(dt) {
    move(this, dt, 3.75, [0.5, 0.9], [0.5, 0.8]);
    const P = G().player.position;
    swarm(this, dt, ['roach', 'ants', 'mosquito', 'spider', 'housefly', 'beetle'], 90, { r: this.crowd, hp: 30, per: 8 });
    if (onBeat(this, dt)) { this.a += 2.5; if (G().player.grounded) G().input.jumpQueued = true; }
    const x = this.home[0] + Math.sin(this.a) * this.reach[0], z = this.home[1] + Math.cos(this.a) * this.reach[1];
    steer(x - P.x, z - P.z, this.yaw = (this.yaw ?? 0) + dt * 0.5, 1.6, dt);
  },
  check() { return ok(this.kills >= 40, { kills: this.kills, sent: this.sent }); },
});

// an air shot: the Fire Jelly takes the hall vent and fights flying bugs all the way up its arc, landing on the sideboard
clip('vent-fight', {
  about: 'Trailer: the Fire Jelly with 5x Fire rate, 2x Range and Treasures steps on the hall vent by the sideboard (act 2) and rides it 0.8 m up to the sideboard top while House flies, Mosquitoes and Dragonflies come at it in the air; it kills them on the way up (3.75 s). Staged: the jelly cannot be hurt here.',
  secs: 3.75, act: 2, loop: false, music: false, prerollMax: 12,
  camera: () => ({ pitch: 0.45, distance: 0.6, yaw: -Math.PI / 2 }),   // from the middle of the hall, looking at the sideboard
  setup() {
    fresh({ elites: false, types: 'fire' }); const v = this.v = G().traversal.vents[2];
    tp(v.x - 0.4, 0.06, v.z, 0); give(...GEAR);
    const { run } = G(); run.stats.fireRate *= 5; run.stats.range *= 2;
    Object.assign(this, { top: 0, yaw: Math.PI / 2 }); kills(this); wear({ body: 'lantern', color: '#ff7a3a', accent: '#ffe27a', eyes: 'angry', top: 'horns' });
  },
  piloting() { return true; },
  ready() { return this.kills >= 2; },
  pilot(dt) {
    const { player, tpc } = G(), P = player.position, v = this.v;
    this.top = Math.max(this.top, P.y);
    swarm(this, dt, ['housefly', 'mosquito', 'dragonfly'], 36, { r: 0.3, dy: 0.12, hp: 20, per: 4 });
    if (!this.rolling) return steer(Math.sin(this.swarmT * 4) * 0.1, 0, tpc.yaw, 0, dt);   // fights on the floor until the film starts
    move(this, dt, 3.75, [0.6, 0.8], [0.45, 0.6]);
    if (this.top < 0.3) steer(v.x - P.x, v.z - P.z, tpc.yaw, 0, dt); else steer(v.land[0] - P.x, v.land[2] - P.z, tpc.yaw + dt * 0.3, 1, dt);
  },
  check() { const P = G().player.position; return ok(this.kills >= 8 && P.y > 0.7, { kills: this.kills, y: P.y, top: this.top }); },
});

// a calm opener: the empty bedroom from far back, the jelly alone on top of the bed, bouncing along the quilt toward the pillows
clip('roam-bed', {
  about: 'Trailer: the quiet bedroom (act 3, no bugs, no Elites), seen from far back and low: the jelly alone on top of the bed, swimming along the quilt and hopping on every other beat (3.75 s).',
  secs: 3.75, act: 3, loop: false, music: false,
  camera: () => ({ pitch: 0.5, distance: 0.9, yaw: Math.PI * 0.85 }),
  setup() { fresh({ elites: false }); tp(0.25, 0.7, 9.45, 0); this.n = 0; },
  piloting() { return true; },
  ready() { return ++this.n > 30; },
  pilot(dt) {
    const { player, input, tpc } = G(), P = player.position;
    if (onBeat(this, dt) && this.beatN % 2 === 0 && player.grounded) input.jumpQueued = true;
    steer(-0.45 - P.x, 10.2 - P.z, tpc.yaw + (this.rolling ? dt * 0.12 : 0), 1, dt);   // across the quilt, the camera drifting round
  },
  check() { const P = G().player.position; return ok(P.y > 0.55 && Math.abs(P.x) < 0.95 && P.z > 9.1, { at: [P.x, P.y, P.z] }); },
});

// "Collect Treasures": the jelly hops up to a golden chest on the living room floor, it strains, pops open
clip('treasure-pickup', {
  about: 'Trailer: the jelly swims and hops up to a golden Treasure chest on the living room floor (act 1, no bugs); the chest strains and pops open in a gold burst (3.75 s; the pick screen that follows is left out).',
  secs: 3.75, loop: false, music: false,
  camera: () => ({ pitch: 0.5, distance: 0.3, yaw: Math.PI / 2 }),   // side on: the jelly comes in from one side, the chest stays in view
  setup() {
    fresh({ elites: false }); tp(3.2, 0.05, 2.75, 0);
    const { run } = G(), y = run.openSpot([3.2, 0.05, 3.2]).y ?? 0;
    this.chest = run.placeTreasure(V(3.2, y, 3.2), Infinity, Math.PI);
    stub(run, 'pickTreasure', () => { this.taken = true; });
    this.n = 0; this.opened = false; wear({ body: 'moon', color: '#ff8ad0', accent: '#ffe27a', eyes: 'sparkle', top: 'bow' });
  },
  piloting() { return true; },
  ready() { return ++this.n > 30; },
  pilot(dt) {
    const { player, input, tpc } = G(), P = player.position, d = Math.hypot(3.2 - P.x, 3.2 - P.z);
    if (this.chest.opening !== null) this.opened = true;
    if (!this.rolling) return steer(0, 0, tpc.yaw, 0, dt);   // waits for the camera, then goes
    move(this, dt, 1.4, [0.3, 0.24], [0.5, 0.48]);
    if (onBeat(this, dt) && player.grounded && d > 0.2) input.jumpQueued = true;
    if (this.opened) steer(d < 0.14 ? P.x - 3.2 : 0, d < 0.14 ? P.z - 3.2 : 0, tpc.yaw, 0, dt);   // a step back so the pop isn't under it
    else steer(3.2 - P.x, 3.2 - P.z, tpc.yaw, 0, dt);
  },
  check() { return ok(this.opened && !!this.taken, { opened: this.opened, taken: !!this.taken }); },
});

// the trailer's thumbnail: one frame to pick from. The jelly close and low, facing the camera, the enraged Vacuum looming right behind it
clip('thumbnail', {
  about: 'The trailer thumbnail (a still is taken from it): the jelly close to the camera and facing it, the enraged act 1 Vacuum right behind, ring orange. Staged: the Vacuum is held still once enraged, the arena force field is not drawn, and the jelly cannot be hurt.',
  secs: 1, loop: false, music: false, prerollMax: 14, still: 1,
  camera: () => { const { player: P, run } = G(); return { pitch: 0.45, distance: 0.2, yaw: away(P.position, run.boss.position) }; },
  setup() { fresh({ bubbles: false, lash: false }); G().run.startBossIntro(); },
  piloting() { return true; },
  ready() {
    const B = G().run.boss;
    if (!B || B.rise < 1) return false;
    if (!this.forced) { this.forced = true; noField(); B.hp = B.maxHp * 0.49; }
    if (!B.wasAngry) return false;
    stub(B, 'update', () => ({ push: null }));
    const x = B.position.x + Math.sin(B.heading) * 0.27, z = B.position.z + Math.cos(B.heading) * 0.27;
    tp(x, 0.05, z, B.heading);   // in front of it, its back to the Vacuum
    return true;
  },
  pilot() { const { player: P, run } = G(); if (run.boss?.wasAngry) P.facing = away(P.position, run.boss.position) + (this.turn || 0); },   // faces the camera
  check() { const B = G().run.boss; return ok(B.wasAngry && B.position.distanceTo(G().player.position) < 0.6, { angry: B.wasAngry }); },
});

// every scene here: `rolling` from the first filmed frame (move() waits for it), reset by its setup
for (const c of Object.values(CLIPS)) if (!c.moves) {
  c.moves = true;
  const { setup, ready } = c;
  c.setup = function () { this.rolling = false; this.moveT = 0; this.sent = 0; this.swarmT = 0; this.beatT = 0; this.beatN = -1; return setup.call(this); };
  c.ready = function () { const r = ready.call(this); if (r) this.rolling = true; return r; };
}
