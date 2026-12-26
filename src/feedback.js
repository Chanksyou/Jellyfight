// Hit feedback: the numbers, bursts, shakes, hit-stop and sounds that make an enemy getting
// hurt, frozen or killed land with weight. Nothing here changes the game; it only listens.
import * as THREE from 'three';
import { bus } from './events.js';
import { juice } from './juice.js';
import { sfx, queueKill, heardAt } from './sfx.js';
import { gutsOf } from './enemies.js';
import { LOOK } from './look.js';

let PRINT = null;   // the Prism kill's print of light (GlowPoints keep the colour object, so one shared)

export function wireFeedback(fx, isBurning = () => false) {
  bus.on('enemy_hit', ({ targetId, amount, color, pos, sound, feedback, lethal, heavy }) => {
    // the generic thud only where no sound of its own plays: an Element's hit has its own, a damage tick (poison, acid, venom, Frostbite, Burn) none
    if (!lethal && !feedback?.crit && !feedback?.element && !feedback?.tick && !feedback?.dot && sound !== 'fire' && sound !== 'fireball' && sound !== 'wind-collision') {
      heardAt(pos, () => (heavy && !feedback?.soft ? sfx.heavyHit() : sfx.hit()));
    }
    fx.number(pos, amount, color, 14, { targetId, ...feedback });
  });

  // an Elite or Boss taking the jelly's hit: a heavier thunk (rate-limited in sfx.js); a crit has its own weight, a tick or steady sting none
  bus.on('elite_hit', ({ sound, feedback }) => {
    if (!feedback?.crit && !feedback?.tick && !feedback?.dot && !feedback?.soft && sound !== 'fire' && sound !== 'fireball' && sound !== 'wind-collision') sfx.eliteHit();
  });
  // a direct hit on a hard-shelled bug: a soft chitin tick over the thud
  bus.on('enemy_hit', ({ shell, feedback }) => { if (shell && !feedback?.tick && !feedback?.dot && !feedback?.soft) sfx.shellTick(); });

  bus.on('enemy_frozen', ({ pos, r }) => {
    sfx.freeze();
    fx.number(pos.clone().setY(pos.y + r * 2), 'FROZEN', '#bff4ff', 14);
  });

  bus.on('enemy_killed', (k) => showKill(fx, isBurning, k));
}

// Decide the non-elemental comedic death cause from the killing hit metadata.
function killCause({ element, source, slam, sliced, trapped, crit, overkill }) {
  if (sliced) return 'slice';
  if (source === 'stomp' || source === 'brick') return 'pancake';
  if (element === 'wind' && slam) return 'wall-splat';
  if (element === 'lightning' || source === 'lightning' || source === 'static' || source === 'zap') return 'zap';
  if (source === 'tentacle') return 'whip';
  if (source === 'cradle' || source === 'marble' || source === 'wind-bowl') return 'bowl';
  if (trapped || (source === 'bubble' && !element && (crit || overkill > 0.6))) return 'balloon';
  return 'normal';
}

// A bug dying (an enemy_killed event): it bursts, real anatomical parts fly and bounce, the death
// reflects how it was killed, the screen kicks, and the game catches its breath for a beat.
export function showKill(fx, isBurning, { targetId, type, pos, floor: flyHeight, ground, r, silent, remains, chilled, element, dir, body, source, crit, overkill, slam, sliced, trapped }) {
  const floor = ground ?? flyHeight;   // the ground under it, not the height it died at
  const fire = isBurning(targetId);
  const ice = chilled && !fire;
  const sparkle = element === 'glitter' && !fire && !ice;
  const lit = element === 'prism' && !fire && !ice;
  const melt = (element === 'acid' || element === 'poison' || source === 'venom') && !fire && !ice && !!body;
  const blown = element === 'wind' && !slam && !fire && !ice && !!body;
  const own = fire || ice || sparkle || lit || melt || blown;   // dies its element's own way, with its own sound
  if (!own) fx.puff(pos, 0xe6ded0, r * 1.6);
  if (silent) return;
  if (fire && body) {
    fx.fireCorpse(body, r, floor);
    fx.splat(pos.clone().setY(floor), LOOK.color('beetle-scorch', '#2a1a12'), r * 1.6, 'scorch');
  }
  const big = r > 0.03;            // ant squads and mosquitoes land heavier than roaches
  const gutsColor = (gutsOf(type) || ['#d8c8a8'])[0];
  if (ice) {
    // it died chilled: it shatters into ice crystals plus frozen real bug parts
    fx.impact(pos, LOOK.color('ice-frost', '#9fe4ff'), r * 1.4, 10);
    fx.ice.shatter(pos, Math.round(LOOK.num('ice-shatter-shards', 18) * (big ? 1.4 : 1)), r * 0.32, 0.6, floor);
    fx.ice.bloom(pos.clone().setY(floor), Math.max(0.03, r * 2.4), 2);
    fx.puff(pos, 0xe8f8ff, r * 2, 0.5);
    if (remains) fx.deaths.ejectParts(remains, { mode: 'ice', mat: fx.deaths.frostMat, dir, count: big ? 3 : 2, splatColor: LOOK.color('ice-frost', '#9fe4ff') });
    sfx.iceShatter(big, true);
  } else if (melt) {
    // finished by acid or poison: its body turns to glowing goo and slumps into the floor while
    // one hero prop (shell/pushpin/eyes) bobs on top of the puddle before sinking last
    fx.acid.melt(body, floor);
    fx.acid.drops(pos, big ? 10 : 6, 0.25, floor, r * 0.25);
    fx.splat(pos.clone().setY(floor), LOOK.color('acid-spot', '#3aff00'), r * 1.5);
    fx.puff(pos, 0x9ab08a, r * 1.8, 0.6);
    if (remains) fx.deaths.ejectParts(remains, { mode: 'float-sink', dir, count: 1, splatColor: LOOK.color('acid-spot', '#3aff00') });
    sfx.acidMelt(big);
  } else if (blown) {
    // finished by wind: tumbles off along the gust while lightweight parts peel into the slipstream
    const way = dir?.lengthSq() > 1e-8 ? dir.clone() : pos.clone().set(Math.random() - 0.5, 0, Math.random() - 0.5).normalize();
    fx.wind.blowAway(body, way, r, floor);
    fx.wind.swirl(pos.clone().setY(floor), r * 2.2);
    fx.wind.streaks(pos, way, big ? 8 : 6, 1.2, r * 4);
    fx.wind.debris(pos.clone().setY(floor + 0.002), way, big ? 10 : 6, 0.35, floor);
    if (remains) fx.deaths.ejectParts(remains, { mode: 'slipstream', dir: way, count: 2, splatColor: gutsColor });
    sfx.windBlowAway(big);
  } else if (sparkle) {
    // finished by glitter: bursts into confetti flakes plus detached bug parts like a piñata
    fx.impact(pos, LOOK.color('glitter-pop', '#ff9ae8'), r * 1.4, 10);
    fx.glitter.burst(pos, Math.round(LOOK.num('glitter-death-flakes', 34) * (big ? 1.4 : 1)), Math.max(0.025, r * 2), floor);
    if (remains) fx.deaths.ejectParts(remains, { mode: 'pinata', dir, count: big ? 3 : 2, splatColor: LOOK.color('glitter-pop', '#ff9ae8') });
    sfx.glitterBurst(big);
  } else if (lit) {
    // finished by a Light Beam: overexposed, it shatters into crystal shards in the spectrum's tints thrown on
    // along the beam (the ice shards' own draw), leaving a soft print of light on the floor; a Crit kill throws more
    const way = dir?.lengthSq() > 1e-8 ? dir.clone().setY(0).normalize() : null;
    fx.impact(pos, LOOK.color('prism-crit', '#e8ffff'), r * (crit ? 1.8 : 1.3), crit ? 10 : 6);
    fx.ice.shatter(pos, Math.round(LOOK.num('prism-death-shards', 8) * (big ? 1.4 : 1) * (crit ? 1.5 : 1)), r * 0.26, 0.55, floor,
      LOOK.list('prism-shard-tints', ['#ffffff', '#a8f4ff', '#7fb8ff', '#b69cff']), way);
    fx.glow.emit(pos.clone().setY(floor + 0.002), PRINT ||= new THREE.Color(LOOK.color('prism-color', '#a8f4ff')), r * 3, r * 1.5, LOOK.num('prism-death-print', 0.6), 0.7);
    if (remains) fx.deaths.ejectParts(remains, { mode: 'pinata', dir: way, count: big ? 2 : 1, splatColor: LOOK.color('prism-color', '#a8f4ff') });
    sfx.prismDeath(big, crit);
  } else if (!fire) {
    const cause = killCause({ element, source, slam, sliced, trapped, crit, overkill });
    const hasBody = remains && fx.deaths.add({ ...remains, cause, dir, crit, overkill, splatColor: gutsColor });
    const chunks = hasBody ? (crit || overkill > 0.5 ? 7 : 4) : 10 + (big ? 6 : 0);
    fx.burst(pos, gutsOf(type) || ['#ffffff'], chunks, r * 0.28, crit ? 0.42 : 0.3, floor);
    // Cause-specific floor evidence & comedic audio
    if (cause === 'zap') {
      fx.impact(pos, LOOK.color('stunned', '#fff27a'), r * 1.5, 10);
      fx.splat(pos.clone().setY(floor), LOOK.color('beetle-scorch', '#2a1a12'), r * 1.5, 'scorch');
      sfx.deathZap(big);
    } else if (cause === 'pancake' || cause === 'wall-splat') {
      fx.splat(pos.clone().setY(floor), LOOK.color('bug-scuff', '#4a3c30'), r * 1.8, 'dust');
      sfx.deathPancake(big);
    } else if (cause === 'balloon') {
      fx.splat(pos.clone().setY(floor), LOOK.color('splat', '#9fd8ff'), r * 1.6, 'splash');
      sfx.deathPop(big);
    } else {
      queueKill(big, pos);
    }
    if (hasBody && fx.deaths.list.at(-1)?.fragments?.length) {
      sfx.partClatter(fx.deaths.list.at(-1).fragments.length);
    }
  }
  juice.feel(big ? 'kill-big' : 'kill');
}
