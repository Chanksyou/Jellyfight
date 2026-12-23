import { juice } from '../juice.js';
import { TIMED_WORDS } from '../words.js';
import { sfx, unlock as unlockAudio, loadPack, audio } from '../sfx.js';
import { G, V, dmgBy, ok, record, roachAt, setupFight, spy, step, story, stub, withElement } from './kit.js';

story('attack/fire-feedback', {
  about: 'A fireball keeps its original damage and burn ticks, makes one contact cue per real hit, and clears on reset. Cosmetic launch and flame animation do not add damage or delay the shot.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('fire'); roachAt(0, -0.18); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, S = run.S, M = run.mods;
    const P = M.element.fire, origin = player.position.clone().add(V(0, 0.06, 0)), e = enemies.list[0];
    let contacts = 0;
    const hit = B.looks.fireHit.bind(B.looks);
    stub(B.looks, 'fireHit', (...args) => { contacts++; hit(...args); });
    const log = record('damage_taken');
    B.elementVolley('fire', P, origin, S, M);
    const immediate = B.list.length === 1 && B.list[0].t === 0;
    const expectedHit = S.bubbleDamage * P.dmg, expectedBurnTick = S.bubbleDamage * 4.5 * 0.17 * P.burn * 0.5;
    for (let i = 0; i < 210; i++) { B.fly(1 / 60, S, M); B.effects(1 / 60, S); }
    const hits = dmgBy(log, 'bubble'), burns = dmgBy(log, 'fire');
    const expired = B.burning.size === 0;
    B.ignite(e, 10, P); B.reset();
    return ok(immediate && contacts === 1 && hits.length === 1 && Math.abs(hits[0].amount - expectedHit) < 1e-8 && burns.length === 6 && burns.every(x => Math.abs(x.amount - expectedBurnTick) < 1e-8) && expired && !B.list.length && !B.burning.size,
      { immediate, contacts, directHits: hits.length, burnTicks: burns.length, expectedHit, expectedBurnTick, expired, resetClear: !B.list.length && !B.burning.size });
  },
});

story('attack/fire-miss', {
  about: 'A fireball that expires without touching an enemy has no contact flash, impact sound, splash, or damage.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('fire'); step(2); },
  play() {
    const { run, player } = G(), B = run.bubbles;
    let contacts = 0, sounds = 0;
    stub(B.looks, 'fireHit', () => { contacts++; }); stub(sfx, 'fire', () => { sounds++; });
    const log = record('damage_taken');
    B.blow(player.position.clone().add(V(0, 0.06, 0)), null, { dir: V(1, 0, 0), size: 1, dmg: 3.6, tint: 'fire', elems: ['fire'], ep: run.mods.element.fire, pierce: 1, range: 0.03 });
    for (let i = 0; i < 90; i++) B.fly(1 / 60, run.S, run.mods);
    return ok(!contacts && !sounds && !log.length && !B.list.length && !B.burning.size, { contacts, sounds, damageEvents: log.length, remaining: B.list.length });
  },
});

// --- the Fire jelly's Attack upgrades show (looks only: every number here is the one it was before)
story('attack/fire-blue-flame', {
  about: 'Blue Flame (a Fire attack with burn=2): its fireball, launch, contact, burning flames, death and its hit and Burn numbers are all blue-white, while a plain Fire attack stays orange. The hit and each Burn tick do exactly what they did.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('fire'); roachAt(0, -0.18); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, S = run.S, L = B.looks, e = enemies.list[0];
    const origin = player.position.clone().add(V(0, 0.06, 0)), out = {};
    for (const burn of [1, 2]) {
      B.reset(); B.burning.clear();
      const P = { ...run.mods.element.fire, burn }, launches = spy(L, 'fireLaunch'), hits = spy(L, 'fireHit'), flames = spy(L, 'fireBurn'), glows = spy(B.fx.glow, 'emit'), log = record('damage_taken');
      B.elementVolley('fire', P, origin, S, run.mods);
      const look = B.list[0]?.m.userData.look;
      for (let i = 0; i < 120; i++) { B.fly(1 / 60, S, run.mods); B.effects(1 / 60, S); }
      const hit = dmgBy(log, 'bubble')[0], tick = dmgBy(log, 'fire')[0];
      const cols = new Set(glows.map((g) => g[1]));
      out[burn] = { blueGlow: cols.has(L.fireBlue.flame) && cols.has(L.fireBlue.core), orangeGlow: cols.has(L.fire.flame) || cols.has(L.fire.core), look, launchBlue: launches[0]?.[2], hitBlue: hits[0]?.[4], flameBlue: flames.at(-1)?.[2]?.blue, hitColor: hit?.color, tickColor: tick?.color,
        hitOk: Math.abs(hit?.amount - S.bubbleDamage * P.dmg) < 1e-8, tickOk: Math.abs(tick?.amount - S.bubbleDamage * 4.5 * 0.17 * burn * 0.5) < 1e-8 };
    }
    let deaths = 0, blueDeath; const D = L.fireDeath.bind(L); stub(L, 'fireDeath', (p, r, blue) => { deaths++; blueDeath = blue; D(p, r, blue); });
    B.ignite(e, 1, { ...run.mods.element.fire, burn: 2 }); enemies.kill(e); B.effects(1 / 60, S);
    const blueText = L.fireBlue.text, O = out[1], Bl = out[2];
    const orange = O.orangeGlow && !O.blueGlow && O.look === 'fire' && !O.launchBlue && !O.hitBlue && !O.flameBlue && O.hitColor !== blueText && O.tickColor === '#ffa65a';
    const blue = Bl.blueGlow && !Bl.orangeGlow && Bl.look === 'fireBlue' && Bl.launchBlue && Bl.hitBlue && Bl.flameBlue && Bl.hitColor === blueText && Bl.tickColor === blueText && deaths === 1 && blueDeath;
    B.reset();
    return ok(orange && blue && O.hitOk && O.tickOk && Bl.hitOk && Bl.tickOk && L.parts.fireBlue.length === L.parts.fire.length, { out, deaths, blueDeath });
  },
});

story('attack/fire-stacks-and-stoke', {
  about: 'Slow Burn: a bug with more Burn stacks licks flame faster and bigger, and each stack past the first circles it as an ember (brighter at its 3rd, ready for Inferno). Stoke: its flames grow toward white-hot as the burn-ramp climbs and flare once when it tops out. The Burn ticks are unchanged.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('fire'); roachAt(0, -0.18); roachAt(0.3, -0.18); step(2); },
  play() {
    const { run, enemies } = G(), B = run.bubbles, S = run.S, L = B.looks, [a, b] = enemies.list;
    const P = { ...run.mods.element.fire, burnStacks: 3, burnTime: 30 };
    B.burning.clear();
    B.ignite(a, 1, P); B.ignite(b, 1, P); B.ignite(b, 1, P); B.ignite(b, 1, P);   // a: 1 stack, b: 3
    const flames = spy(L, 'fireBurn'), held = spy(B.fx.glow, 'hold'), launches = spy(L, 'fireLaunch'), log = record('damage_taken');
    const ramp = { ...run.mods, burnRamp: { step: 0.3, most: 1.8 } };
    for (let i = 0; i < 60; i++) B.effects(1 / 60, S, ramp);
    const onA = flames.filter((f) => f[2].stacks === 1).length, onB = flames.filter((f) => f[2].stacks === 3).length;
    const embers = held.length >= 60 * 2;   // b's two circling embers (and their glow), every frame
    for (let i = 0; i < 60 * 6; i++) B.effects(1 / 60, S, ramp);
    const lastRamp = flames.at(-1)[2].ramp, flares = launches.length;
    const glows = spy(B.fx.glow, 'emit'); B.ignite(b, 1, P); for (let i = 0; i < 30; i++) B.effects(1 / 60, S, ramp);
    const once = launches.length === flares, hot = glows.some((g) => g[1] === L.fire.stoke.at(-1)[0]);   // a re-hit at full Stoke doesn't flare again; its flames burn white-hot
    const ticks = dmgBy(log, 'fire').filter((d) => d.targetId === a.id), lastTick = ticks.at(-1).amount, expected = 0.17 * 0.5 * (S.burnDamage ?? 1) * (1 + 1.8);
    B.burning.clear();
    return ok(onB > onA * 1.4 && embers && lastRamp > 0.99 && flares === 2 && once && hot && Math.abs(lastTick - expected) < 1e-8, { onA, onB, held: held.length, lastRamp, flares, once, hot, lastTick, expected });
  },
});

story('attack/fire-wildfire-and-flare-up', {
  about: 'Wildfire: a bug that dies Burning shows its spread, a ring out to 12 cm and a streak of flame to each bug it lights (an unraised spread that lights nothing shows no ring; Reduce effects shows neither, the Burn still spreads). Flare Up: a hit on a Burning bug makes every other Burning bug flare up big, with a whoosh.',
  setup() { setupFight({ bubbles: false, lash: false }); withElement('fire'); roachAt(0, -0.18); roachAt(0.1, -0.18); roachAt(0.4, -0.18); step(2); },
  play() {
    const { run, enemies } = G(), B = run.bubbles, S = run.S, L = B.looks, [a, b, far] = enemies.list;
    B.treasureLooks ||= { streak() {} };
    const rings = spy(B.fx, 'ring'), streaks = spy(B.treasureLooks, 'streak');
    B.burning.clear();
    B.ignite(a, 1, { ...run.mods.element.fire, spread: 0.12, spreadMore: 1.5 });
    enemies.kill(a); B.effects(1 / 60, S);
    const wild = rings.some((r) => Math.abs(r[2] - 0.12) < 1e-9) && streaks.length === 1 && B.burning.has(b) && !B.burning.has(far);
    rings.length = 0;
    B.burning.clear(); B.ignite(far, 1, run.mods.element.fire); enemies.kill(far); B.effects(1 / 60, S);
    const plainQuiet = rings.length === 0;
    B.burning.clear(); const d = roachAt(0.6, -0.18), d2 = roachAt(0.65, -0.18); stub(juice, 'calm', true);   // Reduce effects: no ring or streak, the spread still happens
    B.ignite(d, 1, { ...run.mods.element.fire, spread: 0.12 }); enemies.kill(d); B.effects(1 / 60, S); juice.calm = false;
    const calmQuiet = rings.length === 0 && streaks.length === 1 && B.burning.has(d2);
    B.burning.clear(); B.ignite(b, 1, run.mods.element.fire);
    const c = spawnBurning(B, run);
    const launches = spy(L, 'fireLaunch'), whoosh = []; let flights = 0; stub(sfx, 'fireLaunch', () => { flights++; }); stub(sfx, 'fireFlare', (...x) => { whoosh.push(x); });
    B.refreshBurns(b);
    const flared = launches.length === 1 && Math.abs(launches[0][1] - c.r * 1.1) < 1e-9 && whoosh.length === 1 && !flights;   // a one-shot flare, never the fireball's flight voice
    B.burning.clear();
    return ok(wild && plainQuiet && calmQuiet && flared, { wild, plainQuiet, calmQuiet, flared, rings: rings.length, streaks: streaks.length });
  },
});
const spawnBurning = (B, run) => { const e = roachAt(-0.1, -0.18); B.ignite(e, 1, run.mods.element.fire); return e; };

story('attack/element-feel', {
  about: 'Lightning, ice, acid and glitter each complete the Attack Feel chain: energy gathers at the bell over the last fifth of the timer (the shot still leaves on time); on the frame it leaves, the bell squeezes, a launch flash and the element\'s launch sound; a hit lands with its own contact effect and hit sound, once; a shot that hits nothing makes neither. Lightning\'s chain draws a bolt to each bug it jumps to, and a stunned bug crackles while the stun lasts.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); roachAt(0.06, -0.24); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, origin = player.position.clone().add(V(0, 0.06, 0)), out = {};
    const n = {}, spy = (o, k) => { const fn = o[k].bind(o); stub(o, k, (...a) => { n[k] = (n[k] || 0) + 1; return fn(...a); }); };
    spy(player.avatar, 'pulse'); spy(B.looks, 'gather'); spy(B.looks, 'launch'); spy(B.looks, 'contact'); spy(B.looks, 'strike'); spy(sfx, 'elementLaunch'); spy(sfx, 'elementHit');
    for (const el of ['lightning', 'ice', 'acid', 'glitter']) {
      withElement(el);
      B.reset(); for (const k in n) n[k] = 0;
      const M = run.mods, P = M.element[el];
      B.elTimers[el] = 0.85; Object.getPrototypeOf(B).update.call(B, 1 / 60, origin, run.S, M, false, { kind: el, hit: 1 });   // gathering, not yet fired (the setup stubs update)
      const gathered = n.gather > 0 && !B.list.length;
      B.reset(); for (const k in n) n[k] = 0;
      B.elementVolley(el, P, origin, run.S, M);
      const released = n.pulse === 1 && n.launch === 1 && n.elementLaunch === 1 && B.list.length >= 1;
      const bolts0 = n.strike || 0;
      for (let i = 0; i < 90 && B.list.length; i++) { B.fly(1 / 60, run.S, M); B.effects(1 / 60, run.S); }
      const landed = n.contact === 1 && n.elementHit === 1, chained = el !== 'lightning' || n.strike - bolts0 >= 1;
      const stunned = el !== 'lightning' || enemies.list.some((e) => e.stunT > 0);
      B.reset(); for (const k in n) n[k] = 0;
      B.blow(origin, null, { dir: V(1, 0, 0), size: 1, dmg: 1, tint: el, elems: [el], ep: P, pierce: 1, range: 0.03 });
      for (let i = 0; i < 90 && B.list.length; i++) B.fly(1 / 60, run.S, M);
      const missQuiet = !n.contact && !n.elementHit;
      out[el] = { gathered, released, landed, chained, stunned, missQuiet };
    }
    return ok(Object.values(out).every((o) => Object.values(o).every(Boolean)), out);
  },
});

story('attack/lightning-chain', {
  about: 'Lightning\'s chain only ever joins bugs it really hits: each jump draws a flickering bolt to a bug that takes the bolt\'s damage and is stunned, each jump\'s zap a step higher than the last, a far bug out of chain range gets none; the bolts flicker out within a moment and a reset clears them.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); roachAt(0.07, -0.25); roachAt(-0.06, -0.3); roachAt(0.8, 0.8); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, origin = player.position.clone().add(V(0, 0.06, 0));
    withElement('lightning');
    const jumps = [], pitches = [], log = record('damage_taken');
    const zap = B.zap.bind(B); stub(B, 'zap', (from, to, k) => { jumps.push(to.clone()); return zap(from, to, k); });
    stub(sfx, 'chainZap', (k) => { pitches.push(k); });
    B.elementVolley('lightning', run.mods.element.lightning, origin, run.S, run.mods);
    for (let i = 0; i < 90 && B.list.length; i++) { B.fly(1 / 60, run.S, run.mods); B.effects(1 / 60, run.S); }
    const bolted = dmgBy(log, 'lightning').map((d) => d.targetId), far = enemies.list[3];
    const honest = jumps.length >= 2 && jumps.every((to) => enemies.list.some((e) => bolted.includes(e.id) && enemies.center(e).distanceTo(to) < 1e-6));
    const stunned = enemies.list.filter((e) => bolted.includes(e.id)).every((e) => e.stunT > 0), farUntouched = !bolted.includes(far.id) && !(far.stunT > 0);
    const live = B.looks.live.length;
    for (let i = 0; i < 30; i++) B.fly(1 / 60, run.S, run.mods);
    const faded = B.looks.live.length === 0;
    B.looks.strike(origin, origin.clone().add(V(0, 0, -0.1))); B.reset();
    const climbing = pitches.every((k, i) => k === i);
    return ok(honest && stunned && farUntouched && live > 0 && faded && !B.looks.live.length && climbing, { jumps: jumps.length, bolted: bolted.length, honest, stunned, farUntouched, live, faded, pitches });
  },
});

story('attack/lightning-recorded-sounds', {
  about: 'Lightning\'s recorded sounds (the jelly-lightning sound pack: a launch, chain zaps that its hits share, and a kill, several takes each) load once audio unlocks, and a lightning shot chaining through three bugs plays them on live audio without an error.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); roachAt(0.07, -0.25); roachAt(-0.06, -0.3); step(2); },
  async play() {
    unlockAudio();
    const loaded = await loadPack('jelly-lightning');
    const { run, player } = G(), B = run.bubbles, origin = player.position.clone().add(V(0, 0.06, 0));
    withElement('lightning');
    const log = record('damage_taken');
    B.elementVolley('lightning', run.mods.element.lightning, origin, run.S, run.mods);
    for (let i = 0; i < 90 && B.list.length; i++) { B.fly(1 / 60, run.S, run.mods); B.effects(1 / 60, run.S); }
    await new Promise((r) => setTimeout(r, 300));
    const chained = dmgBy(log, 'lightning').length;
    return ok(loaded && !!audio() && chained >= 2, { loaded, audio: !!audio(), chained });
  },
});

story('attack/lightning-sounds-quieter', {
  about: 'Every lightning sound (launch, hit, chain zap, the Encore\'s heavy strike) plays at 0.7 of its mixed loudness, recorded or synthesized (a recording within its 0 to -3 dB dice, lifted by their mean), and the sound after it is back to full.',
  setup() { setupFight({ bubbles: false, lash: false }); step(2); },
  async play() {
    unlockAudio();
    const loaded = (await loadPack('jelly-lightning')) && (await loadPack('lightning')), { ctx } = audio();
    await new Promise((r) => setTimeout(r, 400));   // past each sound's repeat gap and any voices still ringing
    let peak = 0;
    const make = ctx.createGain.bind(ctx);
    stub(ctx, 'createGain', () => {
      const g = make(), ramp = g.gain.exponentialRampToValueAtTime.bind(g.gain);
      let ramped = false;   // a synthesized sound ramps to its loudness; a recorded one sets it
      g.gain.exponentialRampToValueAtTime = (v, t) => { ramped = true; peak = Math.max(peak, v); return ramp(v, t); };
      queueMicrotask(() => { if (!ramped) peak = Math.max(peak, g.gain.value); });
      return g;
    });
    const loudest = async (play) => { await new Promise((r) => setTimeout(r, 160)); peak = 0; play(); await Promise.resolve(); return +peak.toFixed(4); };   // apart, so none plays as a quick repeat
    const got = {
      launch: await loudest(() => sfx.elementLaunch('lightning')), hit: await loudest(() => sfx.elementHit('lightning')),
      chain: await loudest(() => sfx.chainZap(0)), big: await loudest(() => sfx.lightningBig()),
      after: await loudest(() => sfx.elementHit('ice')),
    };
    // The takes have different mastered levels. Check the family trim against each role's mix.
    const packs = await (await fetch('/assets/audio/packs.json')).json();
    const trimmed = (name) => packs[name === 'big' ? 'lightning' : 'jelly-lightning'].roles['lightning-' + name].vol * 0.7;
    const want = { launch: trimmed('launch'), hit: trimmed('chain') * 1.25, chain: trimmed('chain'), big: trimmed('big'), after: 0.3 };
    const mean = Math.sqrt((1 - 10 ** -0.3) / (0.3 * Math.LN10)), dice = [10 ** -0.15 / mean - 1e-3, 1 / mean + 1e-3];   // the attack recordings' level dice (sfx.js vary)
    const fits = (k) => (k === 'after' ? Math.abs(got[k] - want[k]) < 1e-3 : got[k] / want[k] >= dice[0] && got[k] / want[k] <= dice[1]);
    return ok(loaded && Object.keys(want).every(fits), { loaded, got, want });
  },
});

story('attack/acid-puddle-feel', {
  about: 'Acid lands as a living puddle: it splats in (spreading past its size, then settling), bubbles and fumes while it lasts, bites a bug standing in it with a sizzle (still +30% damage taken and its ticks), dries up over its last moments (shrinking and darkening) and is gone at the end of its life; its mesh is reused by the next puddle.',
  setup() { setupFight({ bubbles: false, lash: false }); roachAt(0, -0.18); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, e = enemies.list[0];
    withElement('acid');
    const n = { live: 0, bite: 0, sizzle: 0 }, spy = (o, k, key) => { const fn = o[k].bind(o); stub(o, k, (...a) => { n[key]++; return fn(...a); }); };
    spy(B.looks, 'puddleLive', 'live'); spy(B.looks, 'acidBite', 'bite'); spy(sfx, 'acidSizzle', 'sizzle');
    const log = record('damage_taken');
    B.elementVolley('acid', run.mods.element.acid, player.position.clone().add(V(0, 0.06, 0)), run.S, run.mods);
    for (let i = 0; i < 90 && B.list.length; i++) { B.fly(1 / 60, run.S, run.mods); B.effects(1 / 60, run.S); }
    const P = B.puddles[0];
    if (!P) return ok(false, { puddle: false });
    let peak = 0, dried = 0;
    const mesh = P.m;
    for (let i = 0; i < 60 * 6 && B.puddles.includes(P); i++) {
      B.effects(1 / 60, run.S);
      peak = Math.max(peak, P.m.scale.x / P.r);
      dried = Math.max(dried, P.m.material.uniforms.uDry.value);
    }
    const gone = !B.puddles.includes(P) && !mesh.parent, ticks = dmgBy(log, 'acid').length;
    B.elementVolley('acid', run.mods.element.acid, player.position.clone().add(V(0, 0.06, 0)), run.S, run.mods);
    for (let i = 0; i < 90 && B.list.length; i++) { B.fly(1 / 60, run.S, run.mods); B.effects(1 / 60, run.S); }
    const reused = B.puddles[0]?.m === mesh;
    return ok(peak > 1.05 && n.live > 0 && n.bite > 0 && ticks > 0 && dried > 0.9 && gone && reused, { peak: +peak.toFixed(2), ...n, ticks, dried: +dried.toFixed(2), gone, reused, softened: e.markT > 0 });
  },
});

story('attack/sound-stops-without-hold', {
  about: 'Browsers without AudioParam.cancelAndHoldAtTime (Firefox) can still cut a fireball\'s flight sound and the wind charge short: stopping them throws nothing and fades to silence.',
  setup() { setupFight({ bubbles: false, lash: false }); step(2); },
  async play() {
    unlockAudio();
    const loaded = await loadPack('jelly-fire');   // the fireball's flight takes
    await new Promise((r) => setTimeout(r, 100));   // past the repeat gaps
    const proto = AudioParam.prototype, hold = Object.getOwnPropertyDescriptor(proto, 'cancelAndHoldAtTime');
    delete proto.cancelAndHoldAtTime;
    const errors = [];
    try {
      const fire = sfx.fireLaunch(1), wind = sfx.windCharge(0.5);
      for (const [name, stop] of [['fire', fire], ['fireNow', fire], ['wind', wind]]) {
        try { if (typeof stop !== 'function') throw new Error('no stop'); stop(name === 'fireNow'); } catch (e) { errors.push(`${name}: ${e.message}`); }
      }
    } finally { if (hold) Object.defineProperty(proto, 'cancelAndHoldAtTime', hold); }
    return ok(loaded && !errors.length && !!audio(), { loaded, errors });
  },
});

// --- Fanned Flames, Inferno and Fire Breath show (looks and sound only: who is hit, for how much, and who Burns is as before)
const glowOf = (glow, size) => glow.filter((c) => c[2] === size).map((c) => c[1].getHexString());   // the colours of the glows of one size
const hex = (c) => c.getHexString();

story('attack/fire-fanned-flames-landing', {
  about: 'Fanned Flames: a landing from a jump draws a ring of flame out to its real 8 cm reach (over nothing too), throws embers off it, licks flame on each bug it lights and whooshes; a step down shows nothing; with Blue Flame all of it is blue; Low graphics keeps the ring and the whoosh, drops the embers; Reduce effects keeps the ring (it is the reach) and drops the embers. Which bugs catch fire and the Burn they get are unchanged.',
  setup() { setupFight({ bubbles: false, lash: false }); G().run.upgrades = ['fannedFlames']; withElement('fire'); roachAt(0.04, 0); roachAt(0.3, 0); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, L = B.looks, fx = run.fx, [a, far] = enemies.list, fire = run.mods.element.fire, out = {};
    const rings = spy(fx, 'ring'), launches = spy(L, 'fireLaunch'), glow = spy(fx.glow, 'emit'), flare = spy(sfx, 'fireFlare'), ignites = spy(B, 'ignite');
    const land = (name, drop, { burn = 1, low = false, calm = false } = {}) => {
      B.burning.clear(); fire.burn = burn; juice.calm = calm; fx.low = () => low;
      for (const l of [rings, launches, glow, flare, ignites]) l.length = 0;
      player.onLand(drop);
      const F = L.firePalette(burn >= 1.8);
      out[name] = { rings: rings.length, ringR: rings[0]?.[2], ringHex: rings[0]?.[1], edge: F.edge.getHex(), embers: glowOf(glow, 0.006), launches: launches.map((l) => [l[2], l[1]]), r: a.r * 0.7,
        ignited: ignites.map((i) => i[0] === a && Math.abs(i[1] - run.power * 2.5) < 1e-9 && i[2] === fire), burning: [B.burning.has(a), B.burning.has(far)], flare: flare.length, palette: [hex(F.ember), hex(F.flame)] };
    };
    try {
      land('orange', 0.1); land('blue', 0.1, { burn: 2 }); land('step', 0.01); land('empty', 0.1); land('low', 0.1, { low: true }); land('calm', 0.1, { calm: true });
    } finally { juice.calm = false; fx.low = () => false; fire.burn = 1; B.burning.clear(); }
    const o = out.orange, b = out.blue, st = out.step;
    const shown = (x, blue) => x.rings === 1 && Math.abs(x.ringR - 0.08) < 1e-9 && x.ringHex === x.edge && x.embers.length === 6 && x.embers.every((c) => x.palette.includes(c))
      && x.launches.length === 1 && x.launches[0][0] === blue && Math.abs(x.launches[0][1] - x.r) < 1e-9 && x.ignited.length === 1 && x.ignited[0] && x.burning[0] && !x.burning[1] && x.flare === 1;
    return ok(shown(o, false) && shown(b, true) && o.palette[0] !== b.palette[0] && o.edge !== b.edge
      && !st.rings && !st.embers.length && !st.flare && !st.ignited.length
      && out.low.rings === 1 && out.low.embers.length === 0 && out.low.flare === 1 && out.calm.rings === 1 && out.calm.embers.length === 0 && out.calm.ignited[0], out);
  },
});

story('attack/fire-inferno-ring', {
  about: 'Inferno (a ring look="fire"): a bug with 3 Burn stacks dying bursts a ring of flame out to 10 cm with a flash, a burst of fire at the middle, embers thrown across it and a boom, orange or blue with Blue Flame; Low graphics drops the embers. Another ring look draws none of it. The ring still stings bugs within 10 cm for 2x Attack damage, once, and nothing past it.',
  setup() { setupFight({ bubbles: false, lash: false }); G().run.upgrades = ['slowBurn', 'inferno']; withElement('fire'); step(2); },
  play() {
    const { run, enemies } = G(), B = run.bubbles, L = B.looks, fx = run.fx, fire = run.mods.element.fire, out = {};
    const rings = spy(fx, 'ring'), deaths = spy(L, 'fireDeath'), glow = spy(fx.glow, 'emit'), boom = spy(sfx, 'fireDeath'), feel = spy(juice, 'feel'), log = record('damage_taken');
    const round = (name, { burn = 1, low = false } = {}) => {
      B.burning.clear(); fire.burn = burn; fx.low = () => low;
      enemies.clear();
      const v = roachAt(0, -0.02), n = roachAt(0.06, -0.02), f = roachAt(0.4, -0.02);
      for (const l of [rings, deaths, glow, boom, feel, log]) l.length = 0;
      for (let i = 0; i < 3; i++) B.ignite(v, 1, { ...fire, burnStacks: 3, burnTime: 30 });
      enemies.kill(v);
      const F = L.firePalette(burn >= 1.8), hits = log.filter((d) => d.source === 'ring');
      out[name] = { rings: rings.filter((r) => Math.abs(r[2] - 0.1) < 1e-9).map((r) => r[1] === (burn >= 1.8 ? F.flame.getHex() : 0xff8a3a)),
        deaths: deaths.filter((d) => Math.abs(d[1] - 0.1 * 0.45) < 1e-9).map((d) => d[2]), embers: glowOf(glow, 0.007).length, boom: boom.length, big: feel.some((x) => x[0] === 'hit-big'),
        hits: hits.map((d) => [d.targetId === n.id, Math.abs(d.amount - run.power * 1.1111) < 1e-9]), far: hits.some((d) => d.targetId === f.id) };
    };
    try { round('orange'); round('blue', { burn: 2 }); round('low', { low: true }); } finally { fx.low = () => false; fire.burn = 1; B.burning.clear(); }
    // the plain look draws none of it
    const ef = TIMED_WORDS.ring.make([0.1], { ...TIMED_WORDS.ring.props, color: '#ff8a3a' });
    rings.length = 0; deaths.length = 0;
    run.gadgets.fire(ef, { feet: run.player.position.clone(), center: run.player.position.clone().setY(run.player.position.y + 0.04), facing: 0, power: run.power, mods: run.mods });
    const plain = !deaths.length;
    const good = (x, blue) => x.rings.length === 1 && x.rings[0] && x.deaths.length === 1 && x.deaths[0] === blue && x.boom >= 1 && x.big && x.hits.length === 1 && x.hits[0][0] && x.hits[0][1] && !x.far;
    return ok(good(out.orange, false) && good(out.blue, true) && out.orange.embers === 12 && out.low.embers === 0 && good(out.low, false) && plain, { out, plain });
  },
});

story('attack/fire-breath-edges', {
  about: 'Fire Breath: two crisp flame streaks mark the cone\'s two sides, 70 degrees apart and 90% of its 12 cm out, so its shape reads in a crowd; the whole breath (launch, licks, contacts, streaks) is blue with Blue Flame; Reduce effects drops the streaks. The bugs it hits, their damage and Burn are unchanged.',
  setup() { setupFight({ bubbles: false, lash: false }); G().run.upgrades = ['fireBreath']; withElement('fire'); roachAt(0, 0.07); step(2); },
  play() {
    const { run, player, enemies } = G(), B = run.bubbles, L = B.looks, gad = run.gadgets, fire = run.mods.element.fire, e = enemies.list[0], out = {};
    const ef = run.mods.timed.find((T) => T.effects[0].kind === 'cone').effects[0];
    const center = player.position.clone().setY(player.position.y + 0.04), ctx = { center, power: run.power, facing: 0, mods: run.mods, pulse() {} };
    const streaks = [], drawn = gad.looks.streak.bind(gad.looks); stub(gad.looks, 'streak', (a, b, ...rest) => { streaks.push([a.clone(), b.clone(), ...rest]); return drawn(a, b, ...rest); });
    const launch = spy(L, 'fireLaunch'), burns = spy(L, 'fireBurn'), hits = spy(L, 'fireHit'), log = record('damage_taken');
    const breathe = (name, { burn = 1, calm = false } = {}) => {
      B.burning.clear(); fire.burn = burn; juice.calm = calm;
      for (const l of [streaks, launch, burns, hits, log]) l.length = 0;
      gad.cone(ef, ctx);
      const edges = streaks.filter((x) => x[2] === L.firePalette(burn >= 1.8).flame);
      const dirs = edges.map((x) => x[1].clone().sub(x[0]));
      out[name] = { edges: edges.length, reach: dirs.map((d) => +d.length().toFixed(4)), angle: dirs.length === 2 ? +(dirs[0].angleTo(dirs[1]) * 180 / Math.PI).toFixed(1) : null, width: edges[0]?.[3], life: edges[0]?.[4],
        blue: [launch[0]?.[2], burns.every((b) => b[2].blue === (burn >= 1.8)), hits[0]?.[4]], dmg: log.filter((d) => d.source === 'cone').map((d) => [d.targetId === e.id, Math.abs(d.amount - run.power * ef.dmg) < 1e-9]), burning: B.burning.has(e) };
    };
    try { breathe('orange'); breathe('blue', { burn: 2 }); breathe('calm', { calm: true }); } finally { juice.calm = false; fire.burn = 1; B.burning.clear(); }
    const good = (x, blue) => x.edges === 2 && x.reach.every((r) => Math.abs(r - ef.range * 0.9) < 1e-3) && Math.abs(x.angle - ef.angle) < 0.5 && x.blue[0] === blue && x.blue[1] && x.blue[2] === blue && x.dmg.length === 1 && x.dmg[0][0] && x.dmg[0][1] && x.burning;
    return ok(good(out.orange, false) && good(out.blue, true) && out.calm.edges === 0 && out.calm.dmg.length === 1 && out.orange.life === 0.16, out);
  },
});
