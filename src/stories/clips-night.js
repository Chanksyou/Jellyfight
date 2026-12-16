// Clips for the trailer, second half (src/stories/clips.js has the first): the Elites, the Bosses of acts 1 to 4,
// the stage, the end card plate. Same rules as there: a pilot plays the jelly like a player (never a held key script),
// the camera stays inside CONFIG.camera's range, nothing hits the jelly, and each scene is also the story `clips/<name>`.
// Filmed wide (and, for some, portrait) by `node tools/clips.mjs <name> --wide --no-music`; the cut list is
// tools/trailer-cut.json, which names each scene. `camera` is a function of `wide`.
import { bus, PLAYER } from '../events.js';
import { TeleMaterial } from '../vfx.js';
import { G, V, fresh, offs, ok, step, stub, tp } from './kit.js';
import { CLIPS, clip, steer } from './clips.js';
import { CORNERS } from '../encore-laser.js';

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
function dance(kind, { want = 0.32, swap = 0.55, turn = 2.5, hop = true } = {}) {
  const st = { wx: 0, wz: 0, side: 1, left: 0, hopT: 0 };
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
    steer(best[0], best[1], away(P, B), turn, dt);
  };
}

// an Elite scene: act 1's (or act 4's) Elite starts attack `atk`; filming begins as it winds up
function eliteScene(name, { kind, at, atk = 0, act, scene, about, secs = 2, camera, ready, check, want, swap, up = 0.05, hop = true }) {
  clip(name, {
    about, secs, act, scene, loop: false, camera,
    setup() {
      fresh({ hurt: true, bubbles: false, lash: false });
      if (act === 4) stub(G().run, 'song', null);   // (act 4: the run counts its own beats at the act's tempo, as the filming clock does not drive the song)
      tp(at[0], at[1] + up, at[2], 0);
      const e = elite(kind); e.next = atk; e.cool = 0;
      countHits(this);
      this.pilotFn = dance(kind, { want, swap, hop });
    },
    piloting() { return true; },
    pilot(dt) { this.pilotFn(dt); },
    ready: ready || (() => { const e = elite(kind); return e.state === 'windup' && e.stateT > 0.1; }),
    check() { const e = elite(kind); return check(e, this); },
  });
}
// behind the jelly, low, looking at the Elite; `wide` frames more room round them
const behind = (kind, d = 0.5, pitch = 0.5) => (wide) => {
  const e = elite(kind), P = G().player.position;
  return { pitch, distance: wide ? d : d * 0.85, yaw: away(P, e.base) };
};

eliteScene('elite-kettle', {
  kind: 'kettle', at: [4.5, 0.91, 3.45], atk: 0, about: 'The Kettle (act 1 Elite) charges its steam ball and fires three at the swimming jelly, which keeps changing direction round the counter; the balls burst in gusts and none hit.',
  camera: behind('kettle', 0.52, 0.5), swap: 0.45,
  check(e, c) { return ok((e.fired || 0) >= 1 && c.hits === 0, { fired: e.fired, hits: c.hits }); },
});

eliteScene('elite-controller', {
  kind: 'controller', at: [1.62, 0.61, 4.47], atk: 0, about: 'The Controller (act 1 Elite) lays its four button symbols round the jelly; the jelly swims out of one and hops another as it fills, and none hit.',
  camera: behind('controller', 0.5, 0.55), swap: 0.6, want: 0.28,
  check(e, c) { return ok(c.hits === 0 && (e.fired || 0) >= 1, { fired: e.fired, hits: c.hits }); },
});
eliteScene('elite-mug', {
  kind: 'mug', at: [0.62, 0.78, 2.95], atk: 0, about: 'The Mug (act 1 Elite) lobs coffee at the jelly; each lob lands in a circle the jelly has already swum out of, and none hit.',
  camera: behind('mug', 0.5, 0.5), swap: 0.5,
  check(e, c) { return ok(c.hits === 0, { state: e.state, hits: c.hits }); },
});
// act 4: the Singing Bowl's rim ring, filmed from two beats before the strike so the strike lands on the third beat of
// the shot (128 BPM: a bar is 1.875 s) and the ring rolls out over the rest
eliteScene('elite-bowl', {
  kind: 'bowl', at: [3.17, 0.48, 1.275], atk: 0, act: 4, about: 'The Singing Bowl (act 4 Elite) rings its rim on the bar: the jelly, on the lounge chair, hops the ring wall as it rolls out; filming starts two beats before the first strike. No hits.',
  camera: behind('bowl', 0.45, 0.5), swap: 0.7, want: 0.3,
  ready() { const e = elite('bowl'), E = G().run.elites; return !!e.strikes && e.strikes[0] - E.beat <= 2 && e.strikes[0] - E.beat > 1.9; },
  check(e, c) { return ok(c.hits === 0 && e.struckN >= 1, { struck: e.struckN, hits: c.hits }); },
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
    Object.assign(this, { wx: 0, wz: 0, started: false });
    countHits(this);
  },
  piloting() { return G().run.phase === 'boss' && !!G().run.boss; },
  ready() { const B = G().run.boss; if (!this.started) { this.started = true; B.begin('dive'); } return B.state === 'dive' && B.phase === 'track'; },
  pilot(dt) {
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
  check() { const B = G().run.boss; return ok(this.hits === 0 && (B.repeats || 0) >= 1, { hits: this.hits, by: this.by, cam: [G().tpc.currentDistance, G().tpc.distance, G().tpc.viewPitch, !!G().tpc.fight, G().tpc.fightK], repeats: B.repeats, state: B.state }); },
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
    countHits(this);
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
    countHits(this);
  },
  piloting() { const B = G().run.boss; return !!B && B.disco.show != null; },
  ready() { const D = G().run.boss.disco; return D.show != null && D.beat - D.show >= 1 && D.beat - D.show < 1.1; },   // a beat into the show: the strike lands on the shot's fourth beat
  pilot(dt) {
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
    steer(best[0], best[1], Math.atan2(P.x - 0, P.z - 0.3), 2.0, dt);
  },
  check() { const D = G().run.boss.disco; const P = G().player.position; return ok(this.hits === 0 && D.show != null && Math.hypot(P.x + 0.3, P.z - 0.52) < 0.4, { hits: this.hits, by: this.by, show: D.show, beat: D.beat, at: [P.x, P.z] }); },
});
