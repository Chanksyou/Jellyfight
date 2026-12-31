// Stories: act 4's arena, the Encore's concert (stage4.js ENCORE, act4-arena.js, encore.js): the
// act's second scene, behind the living room's stage door (night4.js plays the room). tests/run.mjs
// opens these on an act-4 page opened in the arena with the shark's run carried. There is no night
// here: the fight starts straight away, and beating the Encore wins the run. Shared helpers are in
// ./kit.js; src/stories.js imports this file in order.

import * as THREE from 'three';
import { CONTENT } from '../content.js';
import { G, act4, encoreFight, everyAttack, fresh, ok, record, step, stub } from './kit.js';

act4('the-encore-fight-starts-straight-away', {
  about: 'Act 4 has no night to explore: the run goes straight into the Encore\'s fight in the concert arena (no "Time\'s up!"), with its Health bar up, its set playing and no bugs waiting.',
  setup() {},
  play() {
    const { run, hud } = G(), toasts = [];
    stub(hud, 'toast', (t) => toasts.push(t));
    const B = encoreFight();
    step(30);
    const health = CONTENT.bosses.encore.hp * (run.stage.bossHp ?? 1);
    return ok(run.stage.id === 4 && run.phase === 'boss' && B?.constructor.name === 'Encore' && B.hp === health && !toasts.some((t) => /Time's up/.test(t)) && B.beat > 0,
      { act: run.stage.id, phase: run.phase, boss: B?.constructor.name, hp: B?.hp, health, beat: B?.beat, toasts });
  },
});

act4('loading-music-cannot-disable-its-attacks', {
  about: 'A recording that never finishes loading cannot stop the Encore: its opening shield expires, floor waves and lasers fire, then (in set 2) disco strikes join in.',
  setup() {},
  play() {
    const B = encoreFight({ guard: true, hurt: false });
    stub(B, 'song', { beat: () => null });
    B.hp = B.maxHp * 0.7;   // set 2, so its disco ball visits
    let floor = 0, laser = 0, disco = 0;
    for (const [system, method, count] of [[B.floor, 'cast', () => floor++], [B.lasers, 'cast', () => laser++], [B.disco, 'strike', () => disco++]]) {
      const real = system[method];
      stub(system, method, function (...args) { count(); return real.apply(this, args); });
    }
    step(60 * 70);
    return ok(!B.shielded && floor > 10 && laser > 10 && disco > 0,
      { shielded: B.shielded, beat: B.beat, floor, laser, disco });
  },
});

act4('missing-music-continues-from-the-last-audible-beat', {
  about: 'When the audio clock becomes unavailable, the boss keeps time from its last audible beat rather than rewinding and waiting for old attacks to catch up.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false });
    let beat = 180;
    stub(B, 'song', { beat: () => beat });
    step(1);
    const before = B.beat;
    beat = undefined;
    step(60 * 5);
    return ok(B.beat > before + 10 && B.beat < before + 11, { before, after: B.beat });
  },
});

act4('restarting-music-reschedules-the-set', {
  about: 'If a music track restarts behind the fight clock, fresh floor waves and lasers get their full wind-up and fire within the next few bars, without waiting for the old song position.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false });
    stub(B, 'slot', () => {});                                       // (no solo: it would rest the lasers)
    let beat = 180;
    stub(B, 'song', { beat: () => beat });
    step(1);
    let floor = 0, laser = 0;
    const cast = B.floor.cast, fire = B.lasers.cast;
    stub(B.floor, 'cast', function (...a) { floor++; return cast.apply(this, a); });
    stub(B.lasers, 'cast', function (...a) { laser++; return fire.apply(this, a); });
    beat = 0;
    step(60 * 8, () => { beat += 128 / 60 / 60; });
    return ok(floor >= 3 && laser >= 3, { floor, laser, beat: B.beat });
  },
});

act4('music-recovery-never-releases-an-unwarned-attack', {
  about: 'Recovering music in the last instant of a disco cycle skips that stale strike; later attacks resume with their full warning/travel.',
  setup() {},
  play() {
    const B = encoreFight({ hurt: false });
    B.hp = B.maxHp * 0.7;   // set 2, so its disco ball visits
    stub(B, 'slot', () => {});
    let beat = 180, strikes = 0;
    stub(B, 'song', { beat: () => beat });
    step(1);
    const strike = B.disco.strike;
    stub(B.disco, 'strike', function (c, player, skip) { if (!skip) strikes++; return strike.call(this, c, player, skip); });
    beat = 167.9; step(1);
    step(20, () => { beat += 128 / 60 / 60; });
    const noStaleStrike = strikes === 0;
    step(60 * 30, () => { beat += 128 / 60 / 60; });
    return ok(noStaleStrike && strikes > 0, { noStaleStrike, strikes });
  },
});

act4('it-calls-no-bugs', {
  about: 'The Encore fights alone: well past bar 8 (beat 32), where it used to call stag beetles, nothing joins the fight and its force field stays down, so hits keep landing.',
  setup() {},
  play() {
    const B = encoreFight({ beat: 28 }), { enemies } = G();
    stub(B, 'slot', () => false);                                   // (no solo: its hits are halved)
    let most = 0, shielded = false;
    step(60 * 8, () => { most = Math.max(most, enemies.alive); shielded ||= B.shielded; });
    const hp = B.hp; B.damage(50);
    return ok(B.beat > 36 && most === 0 && !shielded && B.hp === hp - 50, { beat: B.beat, most, shielded, hp: B.hp });
  },
});

act4('at-half-health-its-booth-shorts-out', {
  about: 'Bring the Encore to half Health and its booth shorts out in a short cut scene: the game holds (the jelly stays put, the HUD hides, hits do nothing), the camera cuts in on the booth, and sparks and smoke burst out of it while its panels flicker. Then the fight plays on: it keeps sparking, and its disco ball comes down for good, striking every 4 beats.',
  setup() {},
  play() {
    const B = encoreFight({ beat: 10 }), { fx, player, hud, APT } = G(), camera = APT.camera;
    step(30);
    let sparks = 0;
    const impact = fx.impact;
    fx.impact = function (...a) { sparks++; return impact.apply(this, a); };
    try {
      B.damage(B.hp - B.maxHp * 0.49);
      step(2);
      const at = player.position.clone(), hp = B.hp, booth = B.booth.getCenter(new THREE.Vector3());
      const inCut = !!B.cut && B.broken && hud.el.hidden && camera.position.distanceTo(booth) < 1.1, cut = { on: !!B.cut, hud: hud.el.hidden, cam: +camera.position.distanceTo(booth).toFixed(2) };
      B.damage(100);
      const immune = B.hp === hp;
      let frames = step(60 * 6, () => !B.cut);
      step(2);
      const held = player.position.distanceTo(at) < 1e-6, during = sparks, back = !B.cut && !hud.el.hidden;
      // after: the disco ball down for good, striking every 4 beats; the booth still sparking
      let strikes = 0, up = 0;
      const strike = B.disco.strike;
      B.disco.strike = function (...a) { strikes++; return strike.apply(this, a); };
      sparks = 0;
      step(60 * 9, () => { if (B.disco.stayFrom != null && B.beat > B.disco.stayFrom && !B.disco.hanger.visible) up++; });
      B.disco.strike = strike;
      return ok(inCut && immune && held && during >= 8 && back && frames < 60 * 6 && B.disco.stayFrom != null && up === 0 && strikes >= 3 && sparks >= 2,
        { inCut, cut, immune, held, during, back, cutFrames: frames, stay: B.disco.stayFrom, up, strikes, after: sparks });
    } finally { fx.impact = impact; }
  },
});

act4('after-shorting-out-it-reboots-behind-its-force-field', {
  about: 'Once the short-out cut scene ends the Encore reboots behind its force field for 10 s (bosses.kdl meltdown `guard`): hits bounce off as SHIELDED, its Health bar counts the reboot down, and its set keeps playing; when the 10 s are up the field shatters and hits land again.',
  setup() {},
  play() {
    const B = encoreFight({ beat: 10 }), { run } = G(), bars = record('boss_health');
    step(30);
    B.damage(B.hp - B.maxHp * 0.49);
    step(60 * 6, () => !B.cut); step(2);
    const guard = B.guardT, hp = B.hp;
    B.damage(100);
    const blocked = B.hp === hp && B.shielded && B.field.visible;
    const text = bars.at(-1)?.shieldText || '';
    const beat0 = B.beat;
    step(60 * 5);
    const playing = B.beat > beat0 + 4 && B.shielded;           // its set plays on while it's shielded
    step(60 * 5.5);
    step(2);
    B.damage(100);
    const lands = B.hp === hp - 100 && !B.shielded && B.guardT === 0;
    return ok(Math.abs(guard - (CONTENT.bosses.encore.skills.meltdown.guard ?? 10)) < 0.1 && blocked && /rebooting/.test(text) && playing && lands && run.phase === 'boss',
      { guard, blocked, text, playing, lands, hp: B.hp });
  },
});

act4('the-fight-opens-behind-its-force-field', {
  about: 'The Encore\'s fight opens with its force field up for 7.5 s, 4 bars (bosses.kdl start `guard`): a bright blue dome over its whole booth, hits bounce off it, its Health bar reads "warming up" and counts down, and its set plays all the while; then the field shatters and hits land.',
  setup() {},
  play() {
    const B = encoreFight({ guard: true }), bars = record('boss_health');
    const guard = B.guardT, hp = B.hp;
    step(30);
    B.damage(100);
    const blocked = B.hp === hp && B.shielded && B.field.visible, text = bars.at(-1)?.shieldText || '';
    // the dome stands out round the booth: past its sides, its front and its top (not hidden inside it)
    const box = new THREE.Box3().setFromObject(B.arenaView.boss.root), f = B.field, inside = (x, y, z) => ((x - f.position.x) / f.scale.x) ** 2 + ((y - f.position.y) / f.scale.y) ** 2 + ((z - f.position.z) / f.scale.z) ** 2 <= 1;
    const mx = (box.min.x + box.max.x) / 2, mz = (box.min.z + box.max.z) / 2, low = box.min.y + 0.01;
    const covers = inside(box.min.x, low, mz) && inside(box.max.x, low, mz) && inside(mx, low, box.max.z) && inside(mx, box.max.y, mz);
    step(60 * (CONTENT.bosses.encore.skills.start.guard + 0.5));
    step(2);
    B.damage(100);
    const lands = B.hp === hp - 100 && !B.shielded;
    return ok(Math.abs(guard - 7.5) < 0.1 && blocked && covers && /warming up/.test(text) && B.beat > 16 && lands, { guard, blocked, covers, text, beat: B.beat, lands });
  },
});

act4('beating-the-encore-plays-its-defeat', {
  about: 'At 0 Health the Encore goes down in its own scene: its set stops and the music cuts out, the camera pulls back on the stage (the HUD hidden, the game held, no more hits landing), explosions climb over the booth, its panels die and the DJs slump over their decks, one last blow-out, and only then is it beaten.',
  setup() {},
  play() {
    const B = encoreFight({ beat: 10 }), { run, hud, fx } = G(), M = B.arenaView.boss;
    step(20);
    let bursts = 0; const impact = fx.impact; fx.impact = function (...a) { bursts++; return impact.apply(this, a); };
    try {
      B.damage(B.hp + 1);
      step(3);
      const falling = !!B.falling && !!B.cut && !B.dead && hud.el.hidden && run.musicState().song === null;
      const hp = B.hp; B.damage(50); const immune = B.hp === hp;
      step(Math.round(60 * B.falling.length * 0.8));
      const slumped = M.heads.every((h) => h.rotation.x > 0.3), dark = !B.dead;
      step(60 * 2, () => B.dead);
      step(2);
      return ok(falling && immune && slumped && dark && B.dead && run.bossDeadT && bursts >= 6, { falling, immune, slumped, dark, dead: B.dead, won: run.bossDeadT, bursts });
    } finally { fx.impact = impact; }
  },
});

act4('winning-swims-the-jelly-home-then-the-score', {
  about: 'After the Encore\'s defeat the run is won with no more metamorphosis: one "You won!" heading over the sea, where the player\'s own jelly swims away home; Continue (after a moment) brings up the score, with its name box and Submit because it makes the top 10, and it posts to the Leaderboard as a win.',
  setup() {},
  async play() {
    const B = encoreFight({ beat: 10 }), { run, menus, APT } = G();
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const modal = () => document.querySelector('.jf-modal');
    let posted = null;
    stub(run, 'board', { status: 'online', mine: null, keepBest: () => false, qualifies: () => true, cutoff: () => 0, post: (e) => { posted = e; return Promise.resolve({ posted: true }); } });
    B.damage(B.hp + 1);
    step(60 * 6, () => run.bossDeadT);
    step(5);
    await wait(2500);
    const V = run.victory, banner = document.querySelector('.jf-victory')?.innerText || '';
    const sea = V.active && APT.camera.layers.mask === 1 << 30 && !modal()?.innerText.includes('Metamorphosis');
    const waits = !!document.querySelector('.jf-victory button')?.hidden;
    const startY = V.body.position.y;
    step(60 * 2);
    const swims = V.body.position.y > startY, ready = !document.querySelector('.jf-victory button').hidden;
    document.querySelector('.jf-victory button').click();
    const end = modal()?.innerText || '';
    const entry = !!modal()?.querySelector('input[name="player"]');
    [...modal().querySelectorAll('button')].find((b) => /Submit score/.test(b.textContent))?.click();
    await wait(50);
    menus.close();
    return ok(!banner.includes('Congratulations') && (banner.match(/You won/g) || []).length === 1 && /brought the house down/.test(banner) && sea && waits && swims && ready && /Run complete/.test(end) && !end.includes('brought the house down') && entry && posted?.won,
      { banner: banner.slice(0, 120), sea, waits, swims, ready, end: end.slice(0, 120), entry, posted: !!posted });
  },
});

act4('a-score-off-the-top-10-is-not-entered', {
  about: 'A winning score that would not make the top 10 gets no name box or Submit on the end screen, just a line saying so (and what #10 has); one that would, gets them.',
  setup() {},
  async play() {
    fresh({ hurt: false });
    const { run, menus } = G(), modal = () => document.querySelector('.jf-modal');
    stub(run, 'board', { status: 'online', mine: null, mineOf: () => null, keepBest: () => false, qualifies: () => false, cutoff: () => 99999, post: () => Promise.resolve({ posted: true }) });
    run.endRun('🏆 You won!', 'won', 'Play again');
    const low = modal()?.innerText || '', lowEntry = !!modal()?.querySelector('input[name="player"]'), lowSubmit = /Submit score/.test(low);
    menus.close();
    stub(run.board, 'qualifies', () => true);
    run.endRun('🏆 You won!', 'won', 'Play again');
    const highEntry = !!modal()?.querySelector('input[name="player"]');
    menus.close();
    return ok(!lowEntry && !lowSubmit && /not enough for the top 10/.test(low) && /99,999/.test(low) && highEntry, { lowEntry, lowSubmit, low: low.slice(0, 160), highEntry });
  },
});

act4('every-attack-is-listed', {
  about: 'Every Encore attack the game has is on the attack list (kit.js EVERY_ATTACK), and nothing listed is missing from the game.',
  setup() { encoreFight(); },
  play() { return everyAttack(4); },
});

act4('through-the-stage-door-the-fight-starts-with-the-act-carried', {
  about: 'Come through the living room\'s stage door, the arena picks the act up where the room left it: the act\'s clock, Health, kills and score go on (nothing lost or counted twice), then the Encore\'s fight starts straight away with no "Time\'s up!".',
  setup() { fresh(); },
  play() {
    const { run, hud } = G(), toasts = [], was = run.carry, resumed = run.resumed;
    stub(hud, 'toast', (t) => toasts.push(t));
    // the room as it stood at the door (what run.throughStageDoor sends)
    run.t = 186; run.health = 61; run.kills = 52;
    const mid = { ...run.progress(), scene: 2, chests: [], treasureTimesLeft: [], bonusTreasureAt: [], recentTreasureSpots: [] }, score = run.score();
    try {
      run.carry = { ...was, mid }; run.resumed = false;
      run.start();
      const back = Math.abs(run.t - 186) < 0.01 && run.health === 61 && run.kills === 52 && run.score() === score;
      step(150);
      return ok(back && run.phase === 'boss' && run.boss?.constructor.name === 'Encore' && !toasts.some((t) => /Time's up/.test(t)),
        { back, t: run.t, health: run.health, kills: run.kills, score: run.score(), was: score, phase: run.phase, toasts });
    } finally { run.carry = was; run.resumed = resumed; }
  },
});
